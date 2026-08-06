#!/usr/bin/env node
/**
 * scripts/clear-google-content.mjs — one-off Maps Platform terms cleanup.
 *
 * Stage 1 previously wrote Google-sourced rating, review count, address and
 * phone into the hotels table. Google's terms don't permit warehousing that
 * content, so this clears it from rows Stage 1 matched (google_place_id set),
 * skipping any of those columns an editor has locked. place_id, website and
 * coordinates are retained (permitted) and are never touched.
 *
 * The seed CSV left address/phone/rating/review_count blank, so every value in
 * these columns came from Google — there is no hand-entered data to lose. The
 * locked_fields check protects anything curated by hand afterwards.
 *
 *   node scripts/clear-google-content.mjs            # dry run — counts only
 *   node scripts/clear-google-content.mjs --apply    # write nulls
 *   node scripts/clear-google-content.mjs --apply --dest manuel-antonio
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */

import { has, val, requireEnv, serviceClient, resolveDestinationId } from "../lib/enrich/cli.mjs";

const COLUMNS = ["address", "phone", "google_rating", "google_review_count"];

const env = requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
const apply = has("--apply");
const supabase = serviceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

console.log(`\nClear Google-sourced content — ${apply ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

const destinationId = await resolveDestinationId(supabase, val("--dest"));

let q = supabase
  .from("hotels")
  .select("id, slug, address, phone, google_rating, google_review_count, locked_fields")
  .not("google_place_id", "is", null);
if (destinationId) q = q.eq("destination_id", destinationId);

const { data: hotels, error } = await q;
if (error) {
  console.error("Read failed:", error.message);
  process.exit(1);
}

const isEmpty = (v) => v === null || v === undefined || String(v).trim() === "";
const counts = Object.fromEntries(COLUMNS.map((c) => [c, 0]));
const lockedSkips = Object.fromEntries(COLUMNS.map((c) => [c, 0]));
let rowsToClear = 0;
let rowsWritten = 0;

for (const h of hotels ?? []) {
  const locked = new Set(Array.isArray(h.locked_fields) ? h.locked_fields : []);
  const patch = {};
  for (const c of COLUMNS) {
    if (isEmpty(h[c])) continue;
    if (locked.has(c)) {
      lockedSkips[c]++;
      continue;
    }
    patch[c] = null;
    counts[c]++;
  }
  if (!Object.keys(patch).length) continue;
  rowsToClear++;
  if (apply) {
    const { error: uErr } = await supabase.from("hotels").update(patch).eq("id", h.id);
    if (uErr) {
      console.error(`  ! ${h.slug}: ${uErr.message}`);
      continue;
    }
    rowsWritten++;
  }
}

console.log(`Matched rows scanned (google_place_id set): ${hotels?.length ?? 0}`);
console.log(`Rows with values to clear:                   ${rowsToClear}\n`);
console.log("Per-column values to clear:");
for (const c of COLUMNS) {
  const locked = lockedSkips[c] ? `   (+${lockedSkips[c]} skipped — locked)` : "";
  console.log(`  ${c.padEnd(20)} ${counts[c]}${locked}`);
}
console.log("");
if (apply) console.log(`Done — cleared values on ${rowsWritten} row(s).`);
else console.log("Dry run — nothing was written. Re-run with --apply to clear.");
console.log("");
