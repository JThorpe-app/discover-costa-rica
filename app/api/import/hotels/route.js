import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * app/api/import/hotels/route.js
 *
 * Admin-only. Every request is checked against Supabase Auth before any
 * work happens — see lib/admin-auth.js. Unauthorised requests get 403 and
 * the handler never runs, so no database call is made on their behalf.
 *
 * Env:
 *   NEXT_PUBLIC_SUPABASE_URL         browser-safe
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY    browser-safe
 *   SUPABASE_SERVICE_ROLE_KEY        SERVER ONLY — never NEXT_PUBLIC_
 *
 * The service-role client is created inside requireAdmin() and returned
 * only after the admin check passes, which makes it structurally hard to
 * use it on an unauthenticated path.
 */

export const runtime = "nodejs";
export const maxDuration = 60;

const CHUNK = 100;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const NUMERIC = {
  rating: "float", review_count: "int", price_from: "int",
  latitude: "float", longitude: "float", sort_order: "int",
};
const BOOLEAN = ["featured", "published"];

/** Columns the importer is allowed to write. Anything else in the CSV is ignored. */
const WRITABLE = [
  "slug", "name", "rating", "review_count", "price_from", "price_currency",
  "hero_image", "description", "long_description", "address", "latitude",
  "longitude", "website_url", "booking_url", "phone", "featured",
  "sort_order", "published",
];

const isEmpty = (v) => v === null || v === undefined || String(v).trim() === "";

function coerce(field, raw) {
  const v = String(raw).trim();
  if (BOOLEAN.includes(field)) {
    if (/^(true|1|yes|y)$/i.test(v)) return true;
    if (/^(false|0|no|n)$/i.test(v)) return false;
    throw new Error(`${field} must be true or false, got "${v}"`);
  }
  if (NUMERIC[field]) {
    const n = Number(v);
    if (Number.isNaN(n)) throw new Error(`${field} must be a number, got "${v}"`);
    return NUMERIC[field] === "int" ? Math.round(n) : n;
  }
  return v;
}

export async function POST(request) {
  /* ---------------- auth gate ----------------
     Runs before parsing the body: an unauthorised caller should not be
     able to make the server do work, not even JSON parsing. */
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { destinationSlug, rows, dryRun = false } = body;
  if (!destinationSlug || !Array.isArray(rows) || !rows.length) {
    return NextResponse.json(
      { error: "Send { destinationSlug, rows: [...] }." },
      { status: 400 }
    );
  }
  if (rows.length > 5000) {
    return NextResponse.json({ error: "Split files over 5,000 rows." }, { status: 400 });
  }

  /* ---------------- resolve the destination, cities and amenities ---------------- */
  const { data: destination, error: destErr } = await supabase
    .from("destinations")
    .select("id, slug, name")
    .eq("slug", destinationSlug)
    .single();

  if (destErr || !destination) {
    return NextResponse.json(
      { error: `Destination "${destinationSlug}" not found.` },
      { status: 404 }
    );
  }

  const [{ data: cities }, { data: amenities }, { data: existing }] = await Promise.all([
    supabase.from("cities").select("id, slug").eq("destination_id", destination.id),
    supabase.from("amenities").select("id, key"),
    supabase.from("hotels").select("id, slug").eq("destination_id", destination.id),
  ]);

  const cityBySlug = new Map((cities ?? []).map((c) => [c.slug, c.id]));
  const amenityByKey = new Map((amenities ?? []).map((a) => [a.key, a.id]));
  const existingSlugs = new Set((existing ?? []).map((h) => h.slug));

  /* ---------------- validate and normalise ---------------- */
  const prepared = [];
  const errors = [];
  const warnings = [];
  const seenSlugs = new Set();
  let skipped = 0;

  rows.forEach((raw, i) => {
    const line = i + 2; // matches the spreadsheet, header counted
    const slug = String(raw.slug ?? "").trim();
    const name = String(raw.name ?? "").trim();
    const citySlug = String(raw.city_slug ?? "").trim();

    const rowErrors = [];
    if (!slug) rowErrors.push("slug is required");
    else if (!SLUG_RE.test(slug)) rowErrors.push(`slug "${slug}" must be lowercase letters, numbers and hyphens`);
    else if (seenSlugs.has(slug)) rowErrors.push(`duplicate slug "${slug}" within this file`);
    if (!name) rowErrors.push("name is required");
    if (!citySlug) rowErrors.push("city_slug is required");
    else if (!cityBySlug.has(citySlug)) {
      rowErrors.push(`city "${citySlug}" does not exist in ${destination.name}`);
    }

    const heroImage = String(raw.hero_image ?? "").trim();
    if (heroImage && /^https?:/i.test(heroImage)) {
      rowErrors.push("hero_image must be a storage path, not a URL");
    }

    /* Build the payload from non-empty cells ONLY.
       A blank cell means "leave whatever is there alone" — otherwise a
       re-import would wipe the website, phone and coordinates that the
       Places enrichment script filled in. */
    const record = {};
    for (const field of WRITABLE) {
      const value = raw[field];
      if (isEmpty(value)) continue;
      try {
        record[field] = coerce(field, value);
      } catch (err) {
        rowErrors.push(err.message);
      }
    }

    if (rowErrors.length) {
      skipped++;
      errors.push({ line, slug: slug || "(no slug)", name: name || "(no name)", messages: rowErrors });
      return;
    }

    seenSlugs.add(slug);

    // Amenities are a join table, handled after the upsert.
    const amenityKeys = String(raw.amenities ?? "")
      .split("|")
      .map((k) => k.trim())
      .filter(Boolean);
    const unknown = amenityKeys.filter((k) => !amenityByKey.has(k));
    if (unknown.length) {
      warnings.push({ line, slug, message: `Unknown amenit${unknown.length > 1 ? "ies" : "y"} ignored: ${unknown.join(", ")}` });
    }

    prepared.push({
      record: { ...record, destination_id: destination.id, city_id: cityBySlug.get(citySlug) },
      amenityIds: amenityKeys.filter((k) => amenityByKey.has(k)).map((k) => amenityByKey.get(k)),
      hasAmenityColumn: raw.amenities !== undefined,
      isUpdate: existingSlugs.has(slug),
      slug,
      line,
    });
  });

  const wouldInsert = prepared.filter((p) => !p.isUpdate).length;
  const wouldUpdate = prepared.filter((p) => p.isUpdate).length;

  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      destination: destination.name,
      imported: wouldInsert,
      updated: wouldUpdate,
      skipped,
      errors,
      warnings,
    });
  }

  /* ---------------- upsert ----------------
     Rows are grouped by their exact set of columns before writing.
     PostgREST normalises a batch to the union of all keys and fills the
     gaps with defaults — so mixing a row that has `phone` with one that
     doesn't would null out the second hotel's phone number. Grouping by
     key signature is what prevents that. */
  const groups = new Map();
  for (const item of prepared) {
    const signature = Object.keys(item.record).sort().join("|");
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(item);
  }

  let imported = 0;
  let updated = 0;
  const written = new Map(); // slug -> hotel id

  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i += CHUNK) {
      const batch = group.slice(i, i + CHUNK);
      const { data, error } = await supabase
        .from("hotels")
        .upsert(batch.map((b) => b.record), {
          onConflict: "destination_id,slug",
          ignoreDuplicates: false,
        })
        .select("id, slug");

      if (error) {
        skipped += batch.length;
        errors.push({
          line: batch[0].line,
          slug: `${batch.length} row(s) from line ${batch[0].line}`,
          name: "",
          messages: [error.message],
        });
        continue;
      }

      for (const row of data ?? []) written.set(row.slug, row.id);
      for (const item of batch) {
        if (item.isUpdate) updated++;
        else imported++;
      }
    }
  }

  /* ---------------- amenities ----------------
     Only touched for rows that actually supplied an amenities column, so
     a CSV without that column leaves existing amenities intact. */
  const withAmenities = prepared.filter((p) => p.hasAmenityColumn && written.has(p.slug));
  if (withAmenities.length) {
    const hotelIds = withAmenities.map((p) => written.get(p.slug));

    const { error: delErr } = await supabase
      .from("hotel_amenities")
      .delete()
      .in("hotel_id", hotelIds);
    if (delErr) {
      errors.push({ line: 0, slug: "", name: "", messages: [`Amenity reset failed: ${delErr.message}`] });
    } else {
      const links = withAmenities.flatMap((p) =>
        p.amenityIds.map((amenity_id) => ({ hotel_id: written.get(p.slug), amenity_id }))
      );
      for (let i = 0; i < links.length; i += 500) {
        const { error: insErr } = await supabase
          .from("hotel_amenities")
          .insert(links.slice(i, i + 500));
        if (insErr) {
          errors.push({ line: 0, slug: "", name: "", messages: [`Amenity write failed: ${insErr.message}`] });
          break;
        }
      }
    }
  }

  console.log(
    `[import] ${user.email ?? user.id} → ${destination.slug}: ${imported} inserted, ${updated} updated, ${skipped} skipped`
  );

  return NextResponse.json({
    destination: destination.name,
    imported,
    updated,
    skipped,
    errors,
    warnings,
    amenityLinksWritten: withAmenities.length,
    importedBy: user.email ?? user.id,
  });
}

/* Anything other than POST is refused outright — no probing for behaviour. */
export async function GET() {
  return NextResponse.json({ error: "Method not allowed." }, { status: 405 });
}
