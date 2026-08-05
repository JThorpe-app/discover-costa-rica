import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { runDescriptions } from "@/lib/enrich/descriptions.mjs";
import { getAnthropic } from "@/lib/enrich/anthropic.mjs";

/**
 * app/api/enrich/descriptions/route.js — Stage 3, admin-only.
 *
 * Writes original descriptions and a meta_description from database facts
 * only — this route never touches website text. One bounded batch per
 * request; `remaining` drives the caller's loop.
 *
 * Env: SUPABASE_SERVICE_ROLE_KEY (via requireAdmin), ANTHROPIC_API_KEY.
 */

export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_LIMIT = 10; // one LLM generation per hotel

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
    const result = await runDescriptions({
      supabase,
      anthropic,
      destinationId: destination.id,
      apply: !dryRun,
      force,
      limit: Math.min(Number(limit) || DEFAULT_LIMIT, 25),
      offset: Math.max(0, Number(offset) || 0),
    });
    console.log(
      `[enrich:descriptions] ${user.email ?? user.id} → ${destination.slug}: ${result.checked} checked, ${result.stats.generated} generated, ${result.remaining} remaining`
    );
    return NextResponse.json({ stage: "descriptions", destination: destination.name, apply: !dryRun, ...result });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}
