#!/usr/bin/env node
/**
 * scripts/enrich-facts.mjs — Stage 2 CLI (thin wrapper over lib/enrich/facts.mjs)
 *
 *   node scripts/enrich-facts.mjs                       # dry run
 *   node scripts/enrich-facts.mjs --apply
 *   node scripts/enrich-facts.mjs --apply --dest manuel-antonio --limit 20
 *   node scripts/enrich-facts.mjs --apply --force       # re-fetch even matched pages
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY
 */

import { runFacts } from "../lib/enrich/facts.mjs";
import { getAnthropic } from "../lib/enrich/anthropic.mjs";
import { has, val, requireEnv, serviceClient, resolveDestinationId, writeReportCsv } from "../lib/enrich/cli.mjs";

const env = requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY"]);
const apply = has("--apply");

const supabase = serviceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const anthropic = getAnthropic();

console.log(`\nWebsite fact extraction — ${apply ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

const destinationId = await resolveDestinationId(supabase, val("--dest"));

const { stats, report, checked, total } = await runFacts({
  supabase,
  anthropic,
  destinationId,
  apply,
  force: has("--force"),
  limit: val("--limit") ? Number(val("--limit")) : undefined,
  log: (m) => console.log(m),
});

const reportPath = writeReportCsv({
  prefix: "facts-skipped",
  columns: ["slug", "name", "city", "status", "reason"],
  rows: report,
});

console.log(`
────────────────────────────────────────────
  In table          ${total}
  Checked            ${checked}
  Extracted          ${stats.extracted}
  Fields filled      ${stats.fieldsFilled}
  Unchanged          ${stats.unchanged}
  No facts           ${stats.noFacts}
  Blocked (robots)   ${stats.blocked}
  Fetch errors       ${stats.fetchErrors}
  Errors             ${stats.errors}
────────────────────────────────────────────`);
if (reportPath) console.log(`\n  Report: ${reportPath}`);
if (!apply) console.log(`\n  Dry run — nothing was written. Re-run with --apply.`);
console.log("");
