/**
 * lib/enrich/places.mjs — Stage 1: Google Places enrichment
 *
 * The confident-match logic that used to live in scripts/enrich-places.mjs.
 * It now lives here so a single implementation backs both the admin API
 * route and the CLI wrapper — the button and the script can't drift apart.
 *
 * For each hotel: search Google Places by name + city, score candidates by
 * name similarity adjusted for distance and place type, and fill only the
 * contact/location columns that are currently empty. Ambiguous or
 * low-confidence matches are never written — they go to the report for a
 * human. Idempotent via the places_* columns from migration 002.
 */

import { buildPatch, isEmpty } from "./guard.mjs";

/* ==================================================================== */
/* CONFIG                                                               */
/* ==================================================================== */

export const PLACES_CONFIG = {
  // A missed hotel costs a manual lookup; a wrong match puts another
  // business's phone number on the site. 0.72 is deliberately conservative.
  MIN_SCORE: 0.72,
  AMBIGUITY_MARGIN: 0.08,
  MAX_DISTANCE_KM: 25,

  // Search box, so "Hotel California" can't match Los Angeles.
  BOUNDS: {
    low: { latitude: 9.2, longitude: -84.3 },
    high: { latitude: 9.55, longitude: -83.95 },
  },

  CITY_CENTERS: {
    "manuel-antonio": { lat: 9.392, lng: -84.15 },
    quepos: { lat: 9.4316, lng: -84.1616 },
    uvita: { lat: 9.161, lng: -83.737 },
    dominical: { lat: 9.253, lng: -83.862 },
  },

  CONCURRENCY: 3,
  DELAY_MS: 220,
  MAX_RETRIES: 3,
};

/* ==================================================================== */
/* MATCHING                                                             */
/* ==================================================================== */

function normalizeName(name) {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(
      /\b(hotel|hostel|resort|spa|lodge|inn|villas?|suites?|cabinas|by the sea|boutique|beachfront|rainforest|manuel antonio|quepos|costa rica)\b/g,
      " "
    )
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function diceSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bigrams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      out.set(g, (out.get(g) ?? 0) + 1);
    }
    return out;
  };
  const A = bigrams(a);
  const B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const [g, n] of A) shared += Math.min(n, B.get(g) ?? 0);
  const total =
    [...A.values()].reduce((x, y) => x + y, 0) + [...B.values()].reduce((x, y) => x + y, 0);
  return (2 * shared) / total;
}

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function scoreCandidate(hotel, place) {
  const ours = normalizeName(hotel.name);
  const theirs = normalizeName(place.displayName?.text ?? "");
  let score = diceSimilarity(ours, theirs);

  if (ours && ours === theirs) score = Math.max(score, 0.95);
  if (ours && theirs && (theirs.includes(ours) || ours.includes(theirs))) {
    score = Math.max(score, 0.85);
  }

  const center = PLACES_CONFIG.CITY_CENTERS[hotel.city_slug];
  let distanceKm = null;
  if (center && place.location) {
    distanceKm = haversineKm(center, {
      lat: place.location.latitude,
      lng: place.location.longitude,
    });
    if (distanceKm > PLACES_CONFIG.MAX_DISTANCE_KM) score = 0;
    else if (distanceKm > 12) score -= 0.12;
    else if (distanceKm < 3) score += 0.04;
  }

  const types = place.types ?? [];
  const isLodging = types.some((t) =>
    ["lodging", "hotel", "resort_hotel", "bed_and_breakfast", "guest_house", "hostel", "motel", "cottage", "inn"].includes(t)
  );
  if (!isLodging) score -= 0.25;
  if (place.businessStatus && place.businessStatus !== "OPERATIONAL") score -= 0.35;

  return { score: Math.max(0, Math.min(1, score)), distanceKm, isLodging };
}

/* ==================================================================== */
/* GOOGLE PLACES                                                        */
/* ==================================================================== */

// Only the fields we either store (id, location, websiteUri) or use transiently
// for scoring and the human-review report (displayName, types, businessStatus,
// formattedAddress, googleMapsUri). Google's rating, review count and phone are
// no longer requested — we don't store them.
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress", // shown in the review CSV to help a human verify a match; not stored
  "places.location",
  "places.websiteUri",
  "places.googleMapsUri", // review-CSV link; not stored
  "places.businessStatus",
  "places.types",
].join(",");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchText(query, apiKey, log) {
  const body = {
    textQuery: query,
    maxResultCount: 5,
    locationRestriction: { rectangle: PLACES_CONFIG.BOUNDS },
    languageCode: "en",
  };

  for (let attempt = 1; attempt <= PLACES_CONFIG.MAX_RETRIES; attempt++) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) return (await res.json()).places ?? [];

    if (res.status === 429 || res.status >= 500) {
      const wait = 2 ** attempt * 500;
      log?.(`  ${res.status} — retrying in ${wait}ms`);
      await sleep(wait);
      continue;
    }
    const text = await res.text();
    throw new Error(`Places ${res.status}: ${text.slice(0, 300)}`);
  }
  throw new Error("Places API: retries exhausted");
}

/* ==================================================================== */
/* WRITE — never overwrites, honours locked_fields                     */
/* ==================================================================== */

function buildPlacesPatch(hotel, place, score) {
  // Maps Platform terms: of the Google-sourced fields, we may only store the
  // website URL and coordinates (cacheable 30 days) here — plus place_id as
  // provenance below. Rating, review count, address and phone are NOT stored;
  // Stage 2 fills address/phone from the hotel's own website.
  const candidates = {
    website_url: place.websiteUri ?? null,
    latitude: place.location?.latitude ?? null,
    longitude: place.location?.longitude ?? null,
  };

  const { patch, skipped } = buildPatch(hotel, candidates, hotel.locked_fields);

  // Stamp coordinate age only when we actually wrote coordinates this run, so
  // the timestamp reflects the stored values (never-overwrite may have kept
  // older ones). Makes the 30-day staleness window visible.
  if (patch.latitude != null || patch.longitude != null) {
    patch.coords_fetched_at = new Date().toISOString();
  }

  // Provenance always updates — it's the idempotency record, not content.
  patch.google_place_id = place.id;
  patch.places_match_score = Number(score.toFixed(3));
  patch.places_status = "matched";
  patch.places_checked_at = new Date().toISOString();

  return { patch, skipped };
}

/* ==================================================================== */
/* LOAD + FILTER                                                        */
/* ==================================================================== */

async function loadHotels(supabase, { destinationId, city } = {}) {
  let q = supabase
    .from("hotels")
    .select(
      "id, slug, name, website_url, latitude, longitude, google_place_id, places_status, locked_fields, city:cities(slug, name)"
    )
    .order("sort_order")
    .order("id"); // stable tiebreak — the offset cursor needs a deterministic order

  if (destinationId) q = q.eq("destination_id", destinationId);
  if (city) q = q.eq("cities.slug", city);

  const { data, error } = await q;
  if (error) throw new Error(`Supabase read failed: ${error.message}`);
  return (data ?? []).map((h) => ({ ...h, city_slug: h.city?.slug ?? null }));
}

function shouldProcess(hotel, { force, retryFailed }) {
  if (force) return true;
  if (hotel.google_place_id) return false; // already matched
  if (hotel.places_status && !retryFailed) return false; // already tried, no match
  return true;
}

/* ==================================================================== */
/* RUN — one bounded batch                                              */
/* ==================================================================== */

const rowFor = (h) => ({ slug: h.slug, name: h.name, city: h.city_slug });

async function markStatus(supabase, id, status, score) {
  await supabase
    .from("hotels")
    .update({
      places_status: status,
      places_match_score: score ? Number(score.toFixed(3)) : null,
      places_checked_at: new Date().toISOString(),
    })
    .eq("id", id);
}

async function pool(items, size, worker) {
  const queue = [...items];
  const runners = Array.from({ length: size }, async () => {
    while (queue.length) {
      await worker(queue.shift());
      await sleep(PLACES_CONFIG.DELAY_MS);
    }
  });
  await Promise.all(runners);
}

/**
 * Process one window of the hotel list and return a summary. The window is
 * positional — `hotels.slice(offset, offset + limit)` over a stable order —
 * so the caller advances by `nextOffset` and the cursor moves regardless of
 * whether anything was written. That makes dry runs (and --force) terminate:
 * `remaining` counts positions left, not rows still lacking a DB status.
 * Within the window, already-done rows are skipped cheaply (no API call).
 * Writes happen only when `apply` is true.
 */
export async function runPlaces({
  supabase,
  googleApiKey,
  destinationId,
  apply = false,
  force = false,
  retryFailed = false,
  city,
  limit,
  offset = 0,
  log,
}) {
  if (!googleApiKey) throw new Error("GOOGLE_MAPS_API_KEY is not set on the server.");

  const hotels = await loadHotels(supabase, { destinationId, city });
  const total = hotels.length;
  const start = Math.max(0, offset || 0);
  const window = limit ? hotels.slice(start, start + limit) : hotels.slice(start);
  const nextOffset = start + window.length;
  const remaining = total - nextOffset;

  // Skip already-done rows within the window without spending an API call.
  const processable = window.filter((h) => shouldProcess(h, { force, retryFailed }));

  const stats = {
    matched: 0,
    noMatch: 0,
    lowConfidence: 0,
    ambiguous: 0,
    errors: 0,
    fieldsFilled: 0,
    alreadyComplete: 0,
    skipped: window.length - processable.length,
  };
  const report = [];

  async function processHotel(hotel) {
    const cityName = hotel.city?.name ?? hotel.city_slug ?? "";
    const query = `${hotel.name}, ${cityName}, Costa Rica`;

    let places;
    try {
      places = await searchText(query, googleApiKey, log);
    } catch (err) {
      stats.errors++;
      report.push({ ...rowFor(hotel), status: "error", reason: err.message.slice(0, 180) });
      if (apply) await markStatus(supabase, hotel.id, "error", null);
      return;
    }

    if (!places.length) {
      stats.noMatch++;
      report.push({ ...rowFor(hotel), status: "no_match", reason: "No results in the search area" });
      if (apply) await markStatus(supabase, hotel.id, "no_match", null);
      return;
    }

    const scored = places
      .map((p) => ({ place: p, ...scoreCandidate(hotel, p) }))
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    const runnerUp = scored[1];

    if (best.score < PLACES_CONFIG.MIN_SCORE) {
      stats.lowConfidence++;
      report.push({
        ...rowFor(hotel),
        status: "low_confidence",
        reason: `Best candidate scored ${best.score.toFixed(2)} (threshold ${PLACES_CONFIG.MIN_SCORE})`,
        candidate: best.place.displayName?.text,
        candidate_address: best.place.formattedAddress,
        candidate_url: best.place.googleMapsUri,
      });
      if (apply) await markStatus(supabase, hotel.id, "low_confidence", best.score);
      return;
    }

    if (runnerUp && best.score - runnerUp.score < PLACES_CONFIG.AMBIGUITY_MARGIN) {
      stats.ambiguous++;
      report.push({
        ...rowFor(hotel),
        status: "ambiguous",
        reason: `Two close candidates (${best.score.toFixed(2)} vs ${runnerUp.score.toFixed(2)}) — needs a human`,
        candidate: best.place.displayName?.text,
        candidate_address: best.place.formattedAddress,
        candidate_url: best.place.googleMapsUri,
        alternate: runnerUp.place.displayName?.text,
        alternate_url: runnerUp.place.googleMapsUri,
      });
      if (apply) await markStatus(supabase, hotel.id, "ambiguous", best.score);
      return;
    }

    const { patch, skipped } = buildPlacesPatch(hotel, best.place, best.score);
    const filled = Object.keys(patch).filter(
      (k) => !["google_place_id", "places_match_score", "places_status", "places_checked_at"].includes(k)
    );

    stats.matched++;
    stats.fieldsFilled += filled.length;
    if (!filled.length) stats.alreadyComplete++;

    log?.(
      `  ✓ ${hotel.name} → ${best.place.displayName?.text} (${best.score.toFixed(2)})` +
        (filled.length ? ` — filling ${filled.join(", ")}` : " — nothing to fill") +
        (skipped.length ? ` — keeping ${skipped.join(", ")}` : "")
    );

    if (apply) {
      const { error } = await supabase.from("hotels").update(patch).eq("id", hotel.id);
      if (error) {
        stats.errors++;
        report.push({ ...rowFor(hotel), status: "error", reason: `Write failed: ${error.message}` });
      }
    }
  }

  await pool(processable, PLACES_CONFIG.CONCURRENCY, processHotel);

  return { stats, report, checked: window.length, remaining, nextOffset, total };
}

export const _internals = { normalizeName, diceSimilarity, haversineKm, scoreCandidate, isEmpty };
