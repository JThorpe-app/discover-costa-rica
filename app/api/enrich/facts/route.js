import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { runFacts } from "@/lib/enrich/facts.mjs";
import { getAnthropic } from "@/lib/enrich/anthropic.mjs";

/**
 * app/api/enrich/facts/route.js — Stage 2, admin-only.
 *
 * Fetches each hotel's website (robots-aware), extracts structured facts with
 * Claude, and discards the page text — only the hash and facts persist. One
 * bounded batch per request; `remaining` drives the caller's loop.
 *
 * Env: SUPABASE_SERVICE_ROLE_KEY (via requireAdmin), ANTHROPIC_API_KEY.
 */

export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_LIMIT = 8; // page fetch + LLM per hotel — keep the batch small

export async function POST(request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { destinationSlug, limit = DEFAULT_LIMIT, dryRun = false, force = false, offset = 0 } = body;
  if (!destinationSlug) {
    return NextResponse.json({ error: "Send { destinationSlug }." }, { status: 400 });
  }

  const { data: destination, error: destErr } = await supabase
    .from("destinations")
    .select("id, slug, name")
    .eq("slug", destinationSlug)
    .single();
  if (destErr || !destination) {
    return NextResponse.json({ error: `Destination "${destinationSlug}" not found.` }, { status: 404 });
  }

  let anthropic;
  try {
    anthropic = getAnthropic();
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 503 });
  }

  try {
    const result = await runFacts({
      supabase,
      anthropic,
      destinationId: destination.id,
      apply: !dryRun,
      force,
      limit: Math.min(Number(limit) || DEFAULT_LIMIT, 20),
      offset: Math.max(0, Number(offset) || 0),
    });
    console.log(
      `[enrich:facts] ${user.email ?? user.id} → ${destination.slug}: ${result.checked} checked, ${result.stats.extracted} extracted, ${result.remaining} remaining`
    );
    return NextResponse.json({ stage: "facts", destination: destination.name, apply: !dryRun, ...result });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}
