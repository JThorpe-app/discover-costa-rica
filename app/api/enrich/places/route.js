import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { runPlaces } from "@/lib/enrich/places.mjs";

/**
 * app/api/enrich/places/route.js — Stage 1, admin-only.
 *
 * Same auth discipline as the import route: requireAdmin() runs first, and
 * the service-role client it returns is the only one used. Processes ONE
 * bounded batch per request (batching keeps each call under the serverless
 * timeout) and returns `remaining` so the caller loops until it hits 0.
 *
 * Env: SUPABASE_SERVICE_ROLE_KEY (via requireAdmin), GOOGLE_MAPS_API_KEY.
 */

export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_LIMIT = 20;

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

  const { destinationSlug, limit = DEFAULT_LIMIT, dryRun = false, force = false, retryFailed = false, offset = 0 } = body;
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

  const googleApiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!googleApiKey) {
    return NextResponse.json({ error: "GOOGLE_MAPS_API_KEY is not configured on the server." }, { status: 503 });
  }

  try {
    const result = await runPlaces({
      supabase,
      googleApiKey,
      destinationId: destination.id,
      apply: !dryRun,
      force,
      retryFailed,
      limit: Math.min(Number(limit) || DEFAULT_LIMIT, 50),
      offset: Math.max(0, Number(offset) || 0),
    });
    console.log(
      `[enrich:places] ${user.email ?? user.id} → ${destination.slug}: ${result.checked} checked, ${result.stats.matched} matched, ${result.remaining} remaining`
    );
    return NextResponse.json({ stage: "places", destination: destination.name, apply: !dryRun, ...result });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}
