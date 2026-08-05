/**
 * lib/enrich/descriptions.mjs — Stage 3: description generation
 *
 * Writes original short/long descriptions and a meta_description using ONLY
 * the verified facts already in the database. This module imports nothing
 * from Stage 2's fetch path and is passed nothing but database columns — the
 * scraped website text does not exist by the time this runs (Stage 2
 * discarded it). That separation is deliberate: it makes copying a hotel's
 * marketing copy structurally impossible, not merely discouraged.
 *
 * Never overwrites a non-empty column, never touches a locked column. So a
 * hotel that already has hand-written copy keeps it; Stage 3 only fills gaps
 * (commonly just meta_description).
 */

import { buildPatch, isEmpty } from "./guard.mjs";
import { structuredCall } from "./anthropic.mjs";

/* The only columns Stage 3 reads — all database facts. No page text. */
const FACT_COLUMNS = [
  "name",
  "setting",
  "adults_only",
  "spa_available",
  "parking",
  "pet_policy",
  "check_in_time",
  "check_out_time",
  "room_types",
  "dining_options",
  "price_from",
  "price_currency",
  "description",
  "long_description",
  "meta_description",
];

const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    description: { type: "string", description: "One or two sentences (~40 words). A concise, factual overview." },
    long_description: { type: "string", description: "2–3 short paragraphs of original prose grounded in the facts." },
    meta_description: { type: "string", description: "A search-result summary, 155 characters or fewer." },
  },
  required: ["description", "long_description", "meta_description"],
};

const GENERATE_SYSTEM = `You write original, factual descriptions for a Costa Rica travel guide.

Rules:
- Use ONLY the facts in the fact sheet provided. Do not invent amenities, room types, views, awards, or claims not present.
- Write original prose. Do not produce marketing superlatives that the facts don't support ("world-class", "unrivalled", "paradise").
- If the facts are sparse, write a shorter, honest description rather than padding with invention.
- meta_description must be 155 characters or fewer.
- Neutral, informative tone suitable for a guidebook.`;

/* Build the fact sheet the model sees — a plain list derived from DB columns. */
function factSheet(hotel) {
  const lines = [`Name: ${hotel.name}`];
  if (hotel.city?.name) lines.push(`Town: ${hotel.city.name}`);
  if (!isEmpty(hotel.setting)) lines.push(`Setting: ${hotel.setting}`);
  if (hotel.adults_only === true) lines.push("Adults-only: yes");
  if (hotel.spa_available === true) lines.push("Spa: yes");
  if (!isEmpty(hotel.parking)) lines.push(`Parking: ${hotel.parking}`);
  if (!isEmpty(hotel.pet_policy)) lines.push(`Pet policy: ${hotel.pet_policy}`);
  if (!isEmpty(hotel.check_in_time)) lines.push(`Check-in: ${hotel.check_in_time}`);
  if (!isEmpty(hotel.check_out_time)) lines.push(`Check-out: ${hotel.check_out_time}`);
  if (!isEmpty(hotel.room_types)) lines.push(`Room types: ${hotel.room_types.join(", ")}`);
  if (!isEmpty(hotel.dining_options)) lines.push(`Dining: ${hotel.dining_options.join(", ")}`);
  if (!isEmpty(hotel.price_from)) lines.push(`From: ${hotel.price_from} ${hotel.price_currency ?? "USD"} per night`);
  return lines.join("\n");
}

/* How many real, non-name facts we have. Below the floor we don't invent. */
function factSignals(hotel) {
  let n = 0;
  if (!isEmpty(hotel.setting)) n++;
  if (hotel.adults_only === true) n++;
  if (hotel.spa_available === true) n++;
  if (!isEmpty(hotel.parking)) n++;
  if (!isEmpty(hotel.pet_policy)) n++;
  if (!isEmpty(hotel.check_in_time)) n++;
  if (!isEmpty(hotel.room_types)) n++;
  if (!isEmpty(hotel.dining_options)) n++;
  return n;
}

const MIN_SIGNALS = 2;

/* ==================================================================== */
/* LOAD + FILTER                                                        */
/* ==================================================================== */

async function loadHotels(supabase, { destinationId } = {}) {
  let q = supabase
    .from("hotels")
    .select(
      "id, slug, description_status, locked_fields, " + FACT_COLUMNS.join(", ") + ", city:cities(slug, name)"
    )
    .order("sort_order")
    .order("id"); // stable tiebreak — the offset cursor needs a deterministic order
  if (destinationId) q = q.eq("destination_id", destinationId);
  const { data, error } = await q;
  if (error) throw new Error(`Supabase read failed: ${error.message}`);
  return data ?? [];
}

function shouldProcess(hotel, { force }) {
  if (force) return true;
  return !hotel.description_status; // null = never tried
}

/* ==================================================================== */
/* RUN — one bounded batch                                              */
/* ==================================================================== */

const rowFor = (h) => ({ slug: h.slug, name: h.name, city: h.city?.slug ?? null });

async function markStatus(supabase, id, status) {
  await supabase
    .from("hotels")
    .update({ description_status: status, description_generated_at: new Date().toISOString() })
    .eq("id", id);
}

function clampMeta(s) {
  const t = String(s ?? "").trim();
  if (t.length <= 160) return t;
  // Trim to the last word boundary under 160.
  return t.slice(0, 160).replace(/\s+\S*$/, "").trim();
}

export async function runDescriptions({ supabase, anthropic, destinationId, apply = false, force = false, limit, offset = 0, log }) {
  const hotels = await loadHotels(supabase, { destinationId });
  const total = hotels.length;
  const start = Math.max(0, offset || 0);
  const window = limit ? hotels.slice(start, start + limit) : hotels.slice(start);
  const nextOffset = start + window.length;
  const remaining = total - nextOffset;

  const stats = { generated: 0, insufficient: 0, errors: 0, fieldsFilled: 0, skipped: 0 };
  const report = [];

  for (const hotel of window) {
    // Skip already-generated rows — cursor still advances past them.
    if (!shouldProcess(hotel, { force })) {
      stats.skipped++;
      continue;
    }

    if (factSignals(hotel) < MIN_SIGNALS) {
      stats.insufficient++;
      report.push({
        ...rowFor(hotel),
        status: "insufficient_facts",
        reason: "Too few verified facts to write a grounded description — run Stage 2 first",
      });
      if (apply) await markStatus(supabase, hotel.id, "insufficient_facts");
      continue;
    }

    let out;
    try {
      out = await structuredCall(anthropic, {
        system: GENERATE_SYSTEM,
        user: `Fact sheet:\n${factSheet(hotel)}`,
        schema: OUTPUT_SCHEMA,
        maxTokens: 1600,
      });
    } catch (err) {
      stats.errors++;
      report.push({ ...rowFor(hotel), status: "error", reason: err.message.slice(0, 160) });
      if (apply) await markStatus(supabase, hotel.id, "error");
      continue;
    }

    const candidates = {
      description: isEmpty(out.description) ? null : out.description.trim(),
      long_description: isEmpty(out.long_description) ? null : out.long_description.trim(),
      meta_description: isEmpty(out.meta_description) ? null : clampMeta(out.meta_description),
    };
    const { patch, skipped } = buildPatch(hotel, candidates, hotel.locked_fields);
    const filled = Object.keys(patch);

    stats.generated++;
    stats.fieldsFilled += filled.length;

    log?.(
      `  ✓ ${hotel.name}` +
        (filled.length ? ` — filling ${filled.join(", ")}` : " — nothing to fill (all present or locked)") +
        (skipped.length ? ` — keeping ${skipped.join(", ")}` : "")
    );

    if (apply) {
      const { error } = await supabase
        .from("hotels")
        .update({ ...patch, description_status: "generated", description_generated_at: new Date().toISOString() })
        .eq("id", hotel.id);
      if (error) {
        stats.errors++;
        report.push({ ...rowFor(hotel), status: "error", reason: `Write failed: ${error.message}` });
      }
    }
  }

  return { stats, report, checked: window.length, remaining, nextOffset, total };
}
