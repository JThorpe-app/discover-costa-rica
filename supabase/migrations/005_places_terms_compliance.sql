-- =====================================================================
-- 005_places_terms_compliance.sql
--
-- Narrows what Stage 1 persists from Google Places to satisfy the Maps
-- Platform terms. Of the Google-sourced fields, only three may be stored:
--
--   google_place_id   permanent (an identifier, not content)
--   website_url       the hotel's own URL — used to reach their site in Stage 2
--   latitude/longitude  coordinates, cacheable for up to 30 days
--
-- Google's rating, review count, business address and phone are no longer
-- written (Stage 2 will fill address/phone from the hotel's own website).
-- A one-off script — scripts/clear-google-content.mjs — clears any of those
-- already stored.
--
-- This migration adds a timestamp so coordinate staleness is visible. It does
-- not enforce the 30-day limit yet — that's a later change.
-- =====================================================================

alter table hotels
  add column if not exists coords_fetched_at timestamptz;

comment on column hotels.coords_fetched_at is
  'When latitude/longitude were last fetched from Google Places. Google permits caching coordinates for up to 30 days; this makes their age visible. Enforcement of the limit is deferred.';

-- Existing coordinates were fetched at places_checked_at time. Backfill an
-- honest timestamp so their age is visible right away — many may already
-- exceed 30 days.
update hotels
   set coords_fetched_at = places_checked_at
 where latitude is not null
   and coords_fetched_at is null
   and places_checked_at is not null;
