#!/usr/bin/env node
/**
 * scripts/enrich-descriptions.mjs — Stage 3 CLI (thin wrapper over lib/enrich/descriptions.mjs)
 *
 *   node scripts/enrich-descriptions.mjs                 # dry run
 *   node scripts/enrich-descriptions.mjs --apply
 *   node scripts/enrich-descriptions.mjs --apply --dest manuel-antonio --limit 20
 *   node scripts/enrich-descriptions.mjs --apply --force # re-generate even where a status exists
 *
 * Writes original copy from database facts only — it never sees website text.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY
 */

import { runDescriptions } from "../lib/enrich/descriptions.mjs";
import { getAnthropic } from "../lib/enrich/anthropic.mjs";
import { has, val, requireEnv, serviceClient, resolveDestinationId, writeReportCsv } from "../lib/enrich/cli.mjs";

const env = requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY"]);
const apply = has("--apply");

const supabase = serviceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const anthropic = getAnthropic();

console.log(`\nDescription generation — ${apply ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

const destinationId = await resolveDestinationId(supabase, val("--dest"));

const { stats, report, checked, total } = await runDescriptions({
  supabase,
  anthropic,
  destinationId,
  apply,
  force: has("--force"),
  limit: val("--limit") ? Number(val("--limit")) : undefined,
  log: (m) => console.log(m),
});

const reportPath = writeReportCsv({
  prefix: "descriptions-skipped",
  columns: ["slug", "name", "city", "status", "reason"],
  rows: report,
});

console.log(`
────────────────────────────────────────────
  In table            ${total}
  Checked              ${checked}
  Generated            ${stats.generated}
  Fields filled        ${stats.fieldsFilled}
  Insufficient facts   ${stats.insufficient}
  Errors               ${stats.errors}
────────────────────────────────────────────`);
if (reportPath) console.log(`\n  Report: ${reportPath}`);
if (!apply) console.log(`\n  Dry run — nothing was written. Re-run with --apply.`);
console.log("");
