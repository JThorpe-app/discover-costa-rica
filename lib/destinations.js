import { createClient } from "@supabase/supabase-js";

/**
 * The only place the app resolves a destination, builds an image URL, or
 * picks a translation. Components receive plain props and know none of it.
 *
 * Public reads use the anon key. Row level security limits results to
 * published rows, which is exactly what a visitor should see.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Without this the failure is "supabaseUrl is required", which tells a
  // deployer nothing about what to do next.
  throw new Error(
    "Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and " +
      "NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local locally, or in Project Settings " +
      "→ Environment Variables on Vercel. Both are on the Supabase dashboard under " +
      "Settings → API."
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

export const BRAND = {
  name: "Discover Costa Rica",
  shortName: "Discover",
};

export const DEFAULT_LOCALE = "en";
export const LOCALES = ["en", "es"];

/** Translated field with English fallback. Adding a language = a new jsonb key. */
export function t(row, field, locale = DEFAULT_LOCALE) {
  if (!row) return "";
  if (locale !== DEFAULT_LOCALE) {
    const translated = row.translations?.[locale]?.[field];
    if (translated) return translated;
  }
  return row[field] ?? "";
}

export function localize(row, fields, locale = DEFAULT_LOCALE) {
  if (!row) return row;
  const out = { ...row };
  for (const field of fields) out[field] = t(row, field, locale);
  return out;
}

/* ------------------------------------------------------------------ */
/* Images — the database stores storage paths; URLs are built here.    */
/* Switching CDN or bucket later is a change to this function only.    */
/* ------------------------------------------------------------------ */
const BUCKET = "media";

export function imageUrl(path, transform) {
  if (!path) return null;
  if (path.startsWith("http")) return path; // legacy row, tolerated
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path, {
    transform: transform
      ? { width: transform.width, quality: transform.quality ?? 75, resize: "cover" }
      : undefined,
  });
  return data.publicUrl;
}

export const galleryUrls = (gallery = [], transform) =>
  gallery.map((item) => ({ ...item, url: imageUrl(item.path, transform) }));

/* ------------------------------------------------------------------ */
/* Resolution                                                          */
/* ------------------------------------------------------------------ */
export async function getDestinationBySlug(slug, locale = DEFAULT_LOCALE) {
  const { data, error } = await supabase
    .from("destinations")
    .select("*, country:countries(slug, name, iso2)")
    .eq("slug", slug)
    .eq("published", true)
    .single();
  if (error || !data) return null;
  return {
    ...localize(data, ["name", "description", "tagline", "meta_title", "meta_description"], locale),
    heroUrl: imageUrl(data.hero_image, { width: 2400 }),
  };
}

export async function getPublishedDestinations() {
  const { data } = await supabase
    .from("destinations")
    .select("id, slug, name, hero_image, description, featured, translations")
    .eq("published", true)
    .order("sort_order");
  return data ?? [];
}

export async function getCities(destinationId) {
  const { data } = await supabase
    .from("cities")
    .select("id, slug, name, description, featured, translations")
    .eq("destination_id", destinationId)
    .eq("published", true)
    .order("sort_order");
  return data ?? [];
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */
const PLACE_TABLES = ["hotels", "restaurants", "beaches", "tours"];
const CONTENT_TABLES = [...PLACE_TABLES, "wildlife", "itineraries", "articles"];

export async function getContent(table, destinationId, options = {}) {
  if (!CONTENT_TABLES.includes(table)) throw new Error(`Unknown content table: ${table}`);
  const {
    cityId, featuredOnly = false, limit, orderBy = "sort_order", locale = DEFAULT_LOCALE,
  } = options;

  let query = supabase
    .from(table)
    .select(PLACE_TABLES.includes(table) ? "*, city:cities(slug, name)" : "*")
    .eq("destination_id", destinationId)
    .eq("published", true)
    .order(orderBy);

  if (cityId) query = query.eq("city_id", cityId);
  if (featuredOnly) query = query.eq("featured", true);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) {
    console.error(`getContent(${table})`, error.message);
    return [];
  }
  return (data ?? []).map((row) =>
    localize(row, ["name", "title", "description", "summary", "excerpt"], locale)
  );
}

/** Hotels carry amenities and need image URLs resolved. */
function shapeHotel(h, locale) {
  return {
    ...h,
    heroUrl: imageUrl(h.hero_image, { width: 1200 }),
    gallery: galleryUrls(h.gallery, { width: 1600 }),
    amenities: (h.hotel_amenities ?? []).map((r) => ({
      ...r.amenities,
      label: t(r.amenities, "label", locale),
    })),
  };
}

export async function getHotels(destinationId, options = {}) {
  const { cityId, featuredOnly = false, limit, locale = DEFAULT_LOCALE } = options;

  let query = supabase
    .from("hotels")
    .select("*, city:cities(slug, name), hotel_amenities(amenities(key, label, icon, translations))")
    .eq("destination_id", destinationId)
    .eq("published", true)
    .order("sort_order");

  if (cityId) query = query.eq("city_id", cityId);
  if (featuredOnly) query = query.eq("featured", true);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) {
    console.error("getHotels", error.message);
    return [];
  }
  return (data ?? [])
    .map((h) => localize(h, ["name", "description", "long_description"], locale))
    .map((h) => shapeHotel(h, locale));
}

export async function getHotelBySlug(destinationId, slug, locale = DEFAULT_LOCALE) {
  const { data, error } = await supabase
    .from("hotels")
    .select("*, city:cities(slug, name), hotel_amenities(amenities(key, label, icon, translations))")
    .eq("destination_id", destinationId)
    .eq("slug", slug)
    .eq("published", true)
    .single();
  if (error || !data) return null;
  return shapeHotel(
    localize(data, ["name", "description", "long_description"], locale),
    locale
  );
}

/**
 * Three Keys member properties, across every published destination.
 * Each row carries destinationSlug so a card can link to its detail page.
 */
export async function getThreeKeysHotels(locale = DEFAULT_LOCALE) {
  const { data, error } = await supabase
    .from("hotels")
    .select(
      "*, city:cities(slug, name), destination:destinations(slug), hotel_amenities(amenities(key, label, icon, translations))"
    )
    .eq("published", true)
    .eq("three_keys_member", true)
    .order("sort_order");
  if (error) {
    console.error("getThreeKeysHotels", error.message);
    return [];
  }
  return (data ?? []).map((h) => {
    const dest = Array.isArray(h.destination) ? h.destination[0] : h.destination;
    return {
      ...shapeHotel(localize(h, ["name", "description", "long_description"], locale), locale),
      destinationSlug: dest?.slug ?? null,
    };
  });
}
