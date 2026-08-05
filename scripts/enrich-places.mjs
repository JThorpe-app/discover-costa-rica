#!/usr/bin/env node
/**
 * scripts/enrich-places.mjs — Stage 1 CLI (thin wrapper)
 *
 * The matching logic now lives in lib/enrich/places.mjs and is shared with
 * the admin API route (app/api/enrich/places). This script is just the CLI
 * skin: parse flags, build a service-role client, run one full pass, write
 * the unmatched report.
 *
 *   node scripts/enrich-places.mjs                     # dry run — writes nothing
 *   node scripts/enrich-places.mjs --apply             # write to Supabase
 *   node scripts/enrich-places.mjs --apply --retry-failed
 *   node scripts/enrich-places.mjs --apply --city quepos --limit 10
 *   node scripts/enrich-places.mjs --apply --dest manuel-antonio
 *   node scripts/enrich-places.mjs --apply --force     # re-check matched rows too
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_MAPS_API_KEY
 */

import { runPlaces } from "../lib/enrich/places.mjs";
import { has, val, requireEnv, serviceClient, resolveDestinationId, writeReportCsv } from "../lib/enrich/cli.mjs";

const env = requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GOOGLE_MAPS_API_KEY"]);
const apply = has("--apply");

const supabase = serviceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

console.log(`\nGoogle Places enrichment — ${apply ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

const destinationId = await resolveDestinationId(supabase, val("--dest"));

const { stats, report, checked, total } = await runPlaces({
  supabase,
  googleApiKey: env.GOOGLE_MAPS_API_KEY,
  destinationId,
  apply,
  force: has("--force"),
  retryFailed: has("--retry-failed"),
  city: val("--city"),
  limit: val("--limit") ? Number(val("--limit")) : undefined,
  log: (m) => console.log(m),
});

const reportPath = writeReportCsv({
  prefix: "places-unmatched",
  columns: ["slug", "name", "city", "status", "reason", "candidate", "candidate_address", "candidate_url", "alternate", "alternate_url"],
  rows: report,
});

console.log(`
────────────────────────────────────────────
  In table          ${total}
  Checked            ${checked}
  Matched            ${stats.matched}
  Fields filled      ${stats.fieldsFilled}
  Already complete   ${stats.alreadyComplete}
  Low confidence     ${stats.lowConfidence}
  Ambiguous          ${stats.ambiguous}
  No match           ${stats.noMatch}
  Errors             ${stats.errors}
────────────────────────────────────────────`);
if (reportPath) console.log(`\n  Report: ${reportPath}`);
if (!apply) console.log(`\n  Dry run — nothing was written. Re-run with --apply.`);
console.log("");
