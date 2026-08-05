/**
 * lib/enrich/facts.mjs — Stage 2: website fact extraction
 *
 * For hotels that already have a website_url (usually from Stage 1), fetch
 * the site — respecting robots.txt — and ask Claude to extract STRUCTURED
 * FACTS ONLY into the fact columns from migration 004.
 *
 * Two things make this safe and cheap to re-run:
 *   - The page text is hashed (SHA-256) and the hash stored. On re-run an
 *     unchanged page is skipped with zero LLM cost.
 *   - The scraped text is DISCARDED the moment extraction returns. Only the
 *     hash and the extracted facts persist — the raw marketing copy never
 *     touches the database. Stage 3 therefore cannot see it.
 *
 * Never overwrites a non-empty column, never touches a locked column.
 */

import { createHash } from "node:crypto";
import { buildPatch, isEmpty } from "./guard.mjs";
import { structuredCall } from "./anthropic.mjs";

const CRAWLER_UA = "DiscoverCostaRicaBot/1.0 (+https://discovercostarica.example)";
const FETCH_TIMEOUT_MS = 12000;
const MAX_TEXT_CHARS = 40000; // cap what we send to the model — plenty for a hotel site

/* The fact columns, and the shape the model must return. Structured outputs
   guarantees the response validates against this — no defensive parsing. */
const FACT_FIELDS = [
  "check_in_time",
  "check_out_time",
  "room_types",
  "dining_options",
  "parking",
  "pet_policy",
  "setting",
  "adults_only",
  "spa_available",
];

const FACTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    check_in_time: { type: ["string", "null"], description: "e.g. '15:00' or '3:00 PM'. null if not stated." },
    check_out_time: { type: ["string", "null"] },
    room_types: { type: "array", items: { type: "string" }, description: "Named room/accommodation types, e.g. 'Deluxe Ocean View'." },
    dining_options: { type: "array", items: { type: "string" }, description: "On-site dining, e.g. 'Restaurant', 'Poolside bar'." },
    parking: { type: ["string", "null"], description: "e.g. 'free', 'paid', 'street', 'none'. null if not stated." },
    pet_policy: { type: ["string", "null"] },
    setting: { type: ["string", "null"], description: "e.g. 'beachfront', 'rainforest', 'hillside'. null if not stated." },
    adults_only: { type: ["boolean", "null"], description: "true only if the site clearly states adults-only. null if unknown." },
    spa_available: { type: ["boolean", "null"] },
  },
  required: FACT_FIELDS,
};

const EXTRACT_SYSTEM = `You extract structured facts from a hotel's own website.

Rules:
- Extract ONLY facts explicitly stated on the page. Do not infer, guess, or embellish.
- Do not copy marketing sentences. Return short factual values only.
- Use null (or an empty array) for anything the page does not clearly state.
- Booleans are true only on explicit evidence; otherwise null (unknown), never false-by-assumption.`;

/* ==================================================================== */
/* FETCH — robots-aware, discards text after hashing                    */
/* ==================================================================== */

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": CRAWLER_UA, Accept: "text/html" },
    });
  } finally {
    clearTimeout(t);
  }
}

/**
 * Minimal robots.txt check for our UA. Reads the `*` and named-agent groups,
 * returns false if any matching Disallow prefixes the target path. Fails
 * open only on a network error fetching robots.txt itself (no robots = allowed).
 */
async function robotsAllows(targetUrl) {
  let origin;
  let path;
  try {
    const u = new URL(targetUrl);
    origin = u.origin;
    path = u.pathname || "/";
  } catch {
    return { allowed: false, reason: "invalid website URL" };
  }

  let body;
  try {
    const res = await fetchWithTimeout(`${origin}/robots.txt`);
    if (res.status === 404) return { allowed: true }; // no robots.txt → allowed
    if (!res.ok) return { allowed: true }; // treat unreadable robots as permissive
    body = await res.text();
  } catch {
    return { allowed: true };
  }

  // Collect Disallow rules for our UA and for '*'.
  const lines = body.split(/\r?\n/).map((l) => l.replace(/#.*$/, "").trim());
  let applies = false;
  const disallows = [];
  for (const line of lines) {
    const [rawKey, ...rest] = line.split(":");
    if (!rest.length) continue;
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      const ua = value.toLowerCase();
      applies = ua === "*" || CRAWLER_UA.toLowerCase().includes(ua);
    } else if (key === "disallow" && applies && value) {
      disallows.push(value);
    }
  }

  const blocked = disallows.some((rule) => path.startsWith(rule));
  return blocked ? { allowed: false, reason: `robots.txt disallows ${path}` } : { allowed: true };
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

/* ==================================================================== */
/* LOAD + FILTER                                                        */
/* ==================================================================== */

async function loadHotels(supabase, { destinationId } = {}) {
  let q = supabase
    .from("hotels")
    .select(
      "id, slug, name, website_url, facts_status, facts_source_hash, locked_fields, " +
        FACT_FIELDS.join(", ") +
        ", city:cities(slug, name)"
    )
    .order("sort_order")
    .order("id"); // stable tiebreak — the offset cursor needs a deterministic order
  if (destinationId) q = q.eq("destination_id", destinationId);
  const { data, error } = await q;
  if (error) throw new Error(`Supabase read failed: ${error.message}`);
  return data ?? [];
}

/** Only hotels with a website, not already extracted (unless forced). */
function shouldProcess(hotel, { force }) {
  if (!hotel.website_url) return false;
  if (force) return true;
  return !hotel.facts_status; // null = never tried
}

/* ==================================================================== */
/* RUN — one bounded batch                                              */
/* ==================================================================== */

const rowFor = (h) => ({ slug: h.slug, name: h.name, city: h.city?.slug ?? null });

async function markStatus(supabase, id, status, hash) {
  const update = { facts_status: status, facts_extracted_at: new Date().toISOString() };
  if (hash) update.facts_source_hash = hash;
  await supabase.from("hotels").update(update).eq("id", id);
}

export async function runFacts({ supabase, anthropic, destinationId, apply = false, force = false, limit, offset = 0, log }) {
  const hotels = await loadHotels(supabase, { destinationId });
  const total = hotels.length;
  const start = Math.max(0, offset || 0);
  const window = limit ? hotels.slice(start, start + limit) : hotels.slice(start);
  const nextOffset = start + window.length;
  const remaining = total - nextOffset;

  const stats = { extracted: 0, unchanged: 0, blocked: 0, fetchErrors: 0, noFacts: 0, errors: 0, fieldsFilled: 0, skipped: 0 };
  const report = [];

  for (const hotel of window) {
    // Skip already-done rows (no website, or already extracted) — cursor still advanced.
    if (!shouldProcess(hotel, { force })) {
      stats.skipped++;
      continue;
    }

    // 1. robots.txt
    let robots;
    try {
      robots = await robotsAllows(hotel.website_url);
    } catch (err) {
      stats.errors++;
      report.push({ ...rowFor(hotel), status: "error", reason: err.message.slice(0, 160) });
      continue;
    }
    if (!robots.allowed) {
      stats.blocked++;
      report.push({ ...rowFor(hotel), status: "blocked_by_robots", reason: robots.reason });
      if (apply) await markStatus(supabase, hotel.id, "blocked_by_robots", null);
      continue;
    }

    // 2. fetch the page
    let html;
    try {
      const res = await fetchWithTimeout(hotel.website_url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      html = await res.text();
    } catch (err) {
      stats.fetchErrors++;
      report.push({ ...rowFor(hotel), status: "fetch_error", reason: (err.message || "fetch failed").slice(0, 160) });
      if (apply) await markStatus(supabase, hotel.id, "fetch_error", null);
      continue;
    }

    // 3. hash — skip unchanged pages with zero LLM cost
    const text = htmlToText(html).slice(0, MAX_TEXT_CHARS);
    const hash = sha256(text);
    if (!force && hotel.facts_source_hash === hash) {
      stats.unchanged++;
      report.push({ ...rowFor(hotel), status: "unchanged", reason: "Page unchanged since last extraction" });
      if (apply) await markStatus(supabase, hotel.id, "unchanged", hash);
      continue;
    }

    // 4. extract facts — the ONLY place the text is used; it is discarded after.
    let facts;
    try {
      facts = await structuredCall(anthropic, {
        system: EXTRACT_SYSTEM,
        user: `Hotel: ${hotel.name} (${hotel.city?.name ?? ""})\n\nWebsite text:\n${text}`,
        schema: FACTS_SCHEMA,
        maxTokens: 1500,
      });
    } catch (err) {
      stats.errors++;
      report.push({ ...rowFor(hotel), status: "error", reason: err.message.slice(0, 160) });
      if (apply) await markStatus(supabase, hotel.id, "error", hash);
      continue;
    }
    // (text goes out of scope here and is never persisted)

    const candidates = {};
    for (const f of FACT_FIELDS) {
      const v = facts[f];
      candidates[f] = isEmpty(v) ? null : v;
    }
    const { patch, skipped } = buildPatch(hotel, candidates, hotel.locked_fields);
    const filled = Object.keys(patch);

    const status = filled.length || Object.values(candidates).some((v) => v !== null) ? "extracted" : "no_facts";
    if (status === "no_facts") stats.noFacts++;
    else stats.extracted++;
    stats.fieldsFilled += filled.length;

    log?.(
      `  ✓ ${hotel.name}` +
        (filled.length ? ` — filling ${filled.join(", ")}` : " — nothing new to fill") +
        (skipped.length ? ` — keeping ${skipped.join(", ")}` : "")
    );

    if (apply) {
      const { error } = await supabase
        .from("hotels")
        .update({
          ...patch,
          facts_source_hash: hash,
          facts_extracted_at: new Date().toISOString(),
          facts_status: status,
        })
        .eq("id", hotel.id);
      if (error) {
        stats.errors++;
        report.push({ ...rowFor(hotel), status: "error", reason: `Write failed: ${error.message}` });
      }
    }
  }

  return { stats, report, checked: window.length, remaining, nextOffset, total };
}
