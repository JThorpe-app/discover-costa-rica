-- =====================================================================
-- 002_places_enrichment.sql
--
-- Columns the enrichment script needs to be idempotent. Without these it
-- can't tell "already checked, no match" from "never checked", and every
-- run re-queries (and re-bills) the same rows.
--
-- Run before the first enrichment pass.
-- =====================================================================

alter table hotels
  add column if not exists google_place_id     text,
  add column if not exists google_rating       numeric(2,1),
  add column if not exists google_review_count integer,
  add column if not exists places_checked_at   timestamptz,
  add column if not exists places_match_score  numeric(4,3),
  add column if not exists places_status       text;
      -- 'matched' | 'no_match' | 'low_confidence' | 'ambiguous' | 'error'

comment on column hotels.google_place_id is
  'Google Place ID. Present means matched — the script skips these on re-run.';
comment on column hotels.places_status is
  'Outcome of the last enrichment attempt. Non-matched rows are retried only with --retry-failed.';

create unique index if not exists hotels_google_place_id_key
  on hotels (google_place_id) where google_place_id is not null;
create index if not exists hotels_places_status_idx
  on hotels (places_status);

-- Optional: keep Google's rating separate from your own editorial rating.
-- If you'd rather Google's rating populate hotels.rating directly, set
-- WRITE_RATING_TO_HOTELS = true in the script instead.
