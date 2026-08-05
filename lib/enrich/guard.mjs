/**
 * lib/enrich/guard.mjs
 *
 * The single place every enrichment stage decides whether it may write a
 * value. Two rules, enforced here so all three stages behave identically
 * (and so the admin button and the CLI script can't drift apart):
 *
 *   1. Never overwrite. A column that already holds a value is left alone.
 *   2. Never touch a locked column. `hotels.locked_fields` is a jsonb array
 *      of column names an editor has claimed by hand; those are untouchable
 *      even if currently empty.
 *
 * Authored as .mjs so it loads unchanged in Node (the CLI scripts) and in
 * Next.js (the API routes).
 */

/** Empty means "nothing here yet": null, blank string, [], or {}. `false` and `0` are real values. */
export function isEmpty(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return false;
}

/**
 * Build the patch of content columns a stage is allowed to write.
 *
 *   const { patch, skipped } = buildPatch(hotel, candidates, hotel.locked_fields);
 *
 * `candidates` is { column: value }. A candidate is written only when it has
 * a value, the column isn't locked, and the column is currently empty.
 * Provenance/status columns are NOT content — each stage adds those to the
 * update itself, after calling this.
 */
export function buildPatch(row, candidates, lockedFields = []) {
  const locked = new Set(Array.isArray(lockedFields) ? lockedFields : []);
  const patch = {};
  const skipped = [];

  for (const [field, value] of Object.entries(candidates)) {
    if (value === null || value === undefined) continue; // nothing to offer
    if (locked.has(field)) {
      skipped.push(`${field} (locked)`);
      continue;
    }
    if (!isEmpty(row[field])) {
      skipped.push(field); // already populated — authoritative, leave it
      continue;
    }
    patch[field] = value;
  }

  return { patch, skipped };
}
