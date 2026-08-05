/**
 * lib/enrich/cli.mjs — shared plumbing for the enrichment CLI scripts.
 *
 * CLI-only: creates the service-role Supabase client from process.env and
 * writes CSV reports to disk. The Next API routes never import this file —
 * they get their service-role client from requireAdmin() and return the
 * report as JSON instead. The stage logic itself lives in places/facts/
 * descriptions.mjs and is shared by both surfaces.
 */

import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const argv = process.argv.slice(2);
export const has = (flag) => argv.includes(flag);
export const val = (flag) => {
  const i = argv.indexOf(flag);
  return i > -1 ? argv[i + 1] : undefined;
};

export function requireEnv(names) {
  const out = {};
  for (const name of names) {
    const v = process.env[name];
    if (!v) {
      console.error(`Missing environment variable: ${name}`);
      process.exit(1);
    }
    out[name] = v;
  }
  return out;
}

export function serviceClient(url, key) {
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function resolveDestinationId(supabase, slug) {
  if (!slug) return undefined;
  const { data, error } = await supabase.from("destinations").select("id").eq("slug", slug).single();
  if (error || !data) {
    console.error(`Destination "${slug}" not found.`);
    process.exit(1);
  }
  return data.id;
}

const esc = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function writeReportCsv({ dir = "./reports", prefix, columns, rows }) {
  if (!rows.length) return null;
  const csv = [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\n");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const path = `${dir}/${prefix}-${stamp}.csv`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, csv, "utf8");
  return path;
}
