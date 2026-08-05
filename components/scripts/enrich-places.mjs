#!/usr/bin/env node
/**
 * scripts/enrich-places.mjs
 *
 * Fills missing contact and location data on the hotels table from Google
 * Places, and writes a report of everything it could not match confidently.
 *
 *   npm i @supabase/supabase-js
 *   psql < migrations/002_places_enrichment.sql
 *
 *   node scripts/enrich-places.mjs                    # dry run — writes nothing
 *   node scripts/enrich-places.mjs --apply            # write to Supabase
 *   node scripts/enrich-places.mjs --apply --retry-failed
 *   node scripts/enrich-places.mjs --apply --city quepos --limit 10
 *   node scripts/enrich-places.mjs --apply --force    # re-check matched rows too
 *
 * Environment:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY    (service role — RLS blocks anon writes)
 *   GOOGLE_MAPS_API_KEY          (Places API New enabled, key restricted)
 *
 * Three guarantees:
 *   1. Never overwrites. Only columns that are null or empty get written.
 *   2. Idempotent. Matched rows are skipped on re-run; a second pass with
 *      no new data makes zero API calls and zero writes.
 *   3. Dry run by default. Nothing is written without --apply.
 */

import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/* ==================================================================== */
/* CONFIG                                                               */
/* ==================================================================== */

const CONFIG = {
  // Match thresholds. Raise MIN_SCORE if you see wrong matches; lower it
  // if too much lands in the report. 0.72 is deliberately conservative —
  // a missed hotel costs a manual lookup, a wrong match puts another
  // business's phone number on your site.
  MIN_SCORE: 0.72,
  // A second candidate within this margin of the winner means "ambiguous":
  // two plausible hotels with similar names. Sent to the report, not written.
  AMBIGUITY_MARGIN: 0.08,
  MAX_DISTANCE_KM: 25,

  // Search is restricted to this box so a name like "Hotel California"
  // can't match Los Angeles.
  BOUNDS: {
    low:  { latitude: 9.20, longitude: -84.30 },
    high: { latitude: 9.55, longitude: -83.95 },
  },

  CITY_CENTERS: {
    "manuel-antonio": { lat: 9.3920, lng: -84.1500 },
    quepos:           { lat: 9.4316, lng: -84.1616 },
    uvita:            { lat: 9.1610, lng: -83.7370 },
    dominical:        { lat: 9.2530, lng: -83.8620 },
  },

  CONCURRENCY: 3,
  DELAY_MS: 220,          // polite pacing between requests
  MAX_RETRIES: 3,

  // Google's rating is a third-party signal. Kept in its own columns by
  // default so it can't be confused with your editorial rating.
  WRITE_RATING_TO_HOTELS: false,

  REPORT_DIR: "./reports",
};

/* ==================================================================== */
/* ARGS + ENV                                                           */
/* ==================================================================== */

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const val = (flag) => {
  const i = argv.indexOf(flag);
  return i > -1 ? argv[i + 1] : undefined;
};

const OPTS = {
  apply: has("--apply"),
  force: has("--force"),
  retryFailed: has("--retry-failed"),
  city: val("--city"),
  limit: val("--limit") ? Number(val("--limit")) : undefined,
  verbose: has("--verbose"),
};

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_MAPS_API_KEY } = process.env;
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_MAPS_API_KEY })) {
  if (!v) {
    console.error(`Missing environment variable: ${k}`);
    process.exit(1);
  }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

/* ==================================================================== */
/* MATCHING                                                             */
/* ==================================================================== */

/** Strip the noise words that make hotel names look different when they aren't. */
function normalizeName(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(hotel|hostel|resort|spa|lodge|inn|villas?|suites?|cabinas|by the sea|boutique|beachfront|rainforest|manuel antonio|quepos|costa rica)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Dice coefficient over character bigrams — tolerant of word order and typos. */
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
  const total = [...A.values()].reduce((x, y) => x + y, 0) + [...B.values()].reduce((x, y) => x + y, 0);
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

/**
 * Confidence = name similarity, adjusted for distance and place type.
 * A perfect name match 40km away is not the same hotel; a lodging-typed
 * result 500m from the town centre with a decent name is.
 */
function scoreCandidate(hotel, place) {
  const ours = normalizeName(hotel.name);
  const theirs = normalizeName(place.displayName?.text ?? "");
  let score = diceSimilarity(ours, theirs);

  // exact match after normalisation is worth locking in
  if (ours && ours === theirs) score = Math.max(score, 0.95);
  // one name fully contained in the other ("Gaia" vs "Gaia Hotel and Reserve")
  if (ours && theirs && (theirs.includes(ours) || ours.includes(theirs))) {
    score = Math.max(score, 0.85);
  }

  const center = CONFIG.CITY_CENTERS[hotel.city_slug];
  let distanceKm = null;
  if (center && place.location) {
    distanceKm = haversineKm(center, {
      lat: place.location.latitude,
      lng: place.location.longitude,
    });
    if (distanceKm > CONFIG.MAX_DISTANCE_KM) score = 0;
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

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.websiteUri",
  "places.internationalPhoneNumber",
  "places.googleMapsUri",
  "places.businessStatus",
  "places.types",
].join(",");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchText(query) {
  const body = {
    textQuery: query,
    maxResultCount: 5,
    locationRestriction: { rectangle: CONFIG.BOUNDS },
    languageCode: "en",
  };

  for (let attempt = 1; attempt <= CONFIG.MAX_RETRIES; attempt++) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) return (await res.json()).places ?? [];

    // 429 and 5xx are worth retrying; 4xx otherwise is a real problem.
    if (res.status === 429 || res.status >= 500) {
      const wait = 2 ** attempt * 500;
      if (OPTS.verbose) console.log(`  ${res.status} — retrying in ${wait}ms`);
      await sleep(wait);
      continue;
    }
    const text = await res.text();
    throw new Error(`Places ${res.status}: ${text.slice(0, 300)}`);
  }
  throw new Error("Places API: retries exhausted");
}

/* ==================================================================== */
/* WRITE — never overwrites                                             */
/* ==================================================================== */

const isEmpty = (v) => v === null || v === undefined || String(v).trim() === "";

/**
 * Builds the patch from fields that are currently empty ONLY.
 * This is what makes re-runs safe: anything you've edited by hand is
 * treated as authoritative and left alone.
 */
function buildPatch(hotel, place, score) {
  const patch = {};
  const skipped = [];

  const candidates = {
    website_url: place.websiteUri ?? null,
    phone: place.internationalPhoneNumber ?? null,
    latitude: place.location?.latitude ?? null,
    longitude: place.location?.longitude ?? null,
    address: place.formattedAddress ?? null,
    google_rating: place.rating ?? null,
    google_review_count: place.userRatingCount ?? null,
  };

  if (CONFIG.WRITE_RATING_TO_HOTELS) {
    candidates.rating = place.rating ?? null;
    candidates.review_count = place.userRatingCount ?? null;
  }

  for (const [field, value] of Object.entries(candidates)) {
    if (value === null || value === undefined) continue;
    if (isEmpty(hotel[field])) patch[field] = value;
    else skipped.push(field);
  }

  // Provenance always updates — that's the idempotency record, not content.
  patch.google_place_id = place.id;
  patch.places_match_score = Number(score.toFixed(3));
  patch.places_status = "matched";
  patch.places_checked_at = new Date().toISOString();

  return { patch, skipped };
}

/* ==================================================================== */
/* MAIN                                                                 */
/* ==================================================================== */

async function loadHotels() {
  let q = supabase
    .from("hotels")
    .select(
      "id, slug, name, city_slug:city_id, website_url, booking_url, phone, latitude, longitude, address, rating, review_count, google_place_id, places_status, city:cities(slug, name)"
    )
    .order("sort_order");

  if (OPTS.city) q = q.eq("cities.slug", OPTS.city);
  if (OPTS.limit) q = q.limit(OPTS.limit);

  const { data, error } = await q;
  if (error) throw new Error(`Supabase read failed: ${error.message}`);

  return (data ?? []).map((h) => ({ ...h, city_slug: h.city?.slug ?? null }));
}

function shouldProcess(hotel) {
  if (OPTS.force) return true;
  if (hotel.google_place_id) return false;                       // already matched
  if (hotel.places_status && !OPTS.retryFailed) return false;    // already tried, no match
  return true;
}

async function processHotel(hotel, stats, report) {
  const cityName = hotel.city?.name ?? hotel.city_slug ?? "";
  const query = `${hotel.name}, ${cityName}, Costa Rica`;

  let places;
  try {
    places = await searchText(query);
  } catch (err) {
    stats.errors++;
    report.push({ ...rowFor(hotel), status: "error", reason: err.message.slice(0, 180) });
    if (OPTS.apply) await markStatus(hotel.id, "error", null);
    return;
  }

  if (!places.length) {
    stats.noMatch++;
    report.push({ ...rowFor(hotel), status: "no_match", reason: "Places returned no results in the search area" });
    if (OPTS.apply) await markStatus(hotel.id, "no_match", null);
    return;
  }

  const scored = places
    .map((p) => ({ place: p, ...scoreCandidate(hotel, p) }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  const runnerUp = scored[1];

  if (best.score < CONFIG.MIN_SCORE) {
    stats.lowConfidence++;
    report.push({
      ...rowFor(hotel),
      status: "low_confidence",
      reason: `Best candidate scored ${best.score.toFixed(2)} (threshold ${CONFIG.MIN_SCORE})`,
      candidate: best.place.displayName?.text,
      candidate_address: best.place.formattedAddress,
      candidate_url: best.place.googleMapsUri,
    });
    if (OPTS.apply) await markStatus(hotel.id, "low_confidence", best.score);
    return;
  }

  if (runnerUp && best.score - runnerUp.score < CONFIG.AMBIGUITY_MARGIN) {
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
    if (OPTS.apply) await markStatus(hotel.id, "ambiguous", best.score);
    return;
  }

  const { patch, skipped } = buildPatch(hotel, best.place, best.score);
  const filled = Object.keys(patch).filter(
    (k) => !["google_place_id", "places_match_score", "places_status", "places_checked_at"].includes(k)
  );

  stats.matched++;
  stats.fieldsFilled += filled.length;
  if (!filled.length) stats.alreadyComplete++;

  console.log(
    `  ✓ ${hotel.name}\n    → ${best.place.displayName?.text} (${best.score.toFixed(2)}, ${best.distanceKm?.toFixed(1)}km)` +
      (filled.length ? `\n    → filling: ${filled.join(", ")}` : "\n    → nothing to fill") +
      (skipped.length ? `\n    → keeping existing: ${skipped.join(", ")}` : "")
  );

  if (OPTS.apply) {
    const { error } = await supabase.from("hotels").update(patch).eq("id", hotel.id);
    if (error) {
      stats.errors++;
      report.push({ ...rowFor(hotel), status: "error", reason: `Write failed: ${error.message}` });
    }
  }
}

const rowFor = (h) => ({ slug: h.slug, name: h.name, city: h.city_slug });

async function markStatus(id, status, score) {
  await supabase
    .from("hotels")
    .update({
      places_status: status,
      places_match_score: score ? Number(score.toFixed(3)) : null,
      places_checked_at: new Date().toISOString(),
    })
    .eq("id", id);
}

/** Small concurrency pool — no extra dependency. */
async function pool(items, size, worker) {
  const queue = [...items];
  const runners = Array.from({ length: size }, async () => {
    while (queue.length) {
      const item = queue.shift();
      await worker(item);
      await sleep(CONFIG.DELAY_MS);
    }
  });
  await Promise.all(runners);
}

function writeReport(report, stats) {
  if (!report.length) return null;
  const columns = [
    "slug", "name", "city", "status", "reason",
    "candidate", "candidate_address", "candidate_url", "alternate", "alternate_url",
  ];
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [
    columns.join(","),
    ...report.map((r) => columns.map((c) => esc(r[c])).join(",")),
  ].join("\n");

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const path = `${CONFIG.REPORT_DIR}/places-unmatched-${stamp}.csv`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, csv, "utf8");
  return path;
}

async function main() {
  console.log(`\nGoogle Places enrichment — ${OPTS.apply ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

  const hotels = await loadHotels();
  const queue = hotels.filter(shouldProcess);

  console.log(`${hotels.length} hotels in table · ${queue.length} to check · ${hotels.length - queue.length} skipped (already matched or checked)\n`);
  if (!queue.length) {
    console.log("Nothing to do. Re-run with --force to re-check matched rows, or --retry-failed for previous misses.\n");
    return;
  }

  const stats = {
    matched: 0, noMatch: 0, lowConfidence: 0, ambiguous: 0,
    errors: 0, fieldsFilled: 0, alreadyComplete: 0,
  };
  const report = [];

  await pool(queue, CONFIG.CONCURRENCY, (h) => processHotel(h, stats, report));

  const reportPath = writeReport(report, stats);

  console.log(`
────────────────────────────────────────────
  Checked            ${queue.length}
  Matched            ${stats.matched}
  Fields filled      ${stats.fieldsFilled}
  Already complete   ${stats.alreadyComplete}
  Low confidence     ${stats.lowConfidence}
  Ambiguous          ${stats.ambiguous}
  No match           ${stats.noMatch}
  Errors             ${stats.errors}
────────────────────────────────────────────`);

  if (reportPath) console.log(`\n  Report: ${reportPath}`);
  if (!OPTS.apply) console.log(`\n  Dry run — nothing was written. Re-run with --apply.`);

  console.log(`
  Note: booking_url is never populated. Google Places has no booking-link
  field, and Google Maps URLs are not booking URLs. Add those by hand or
  from an affiliate feed.
`);
}

main().catch((err) => {
  console.error("\nFailed:", err.message);
  process.exit(1);
});
