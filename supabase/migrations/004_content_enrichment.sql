-- =====================================================================
-- 004_content_enrichment.sql
--
-- Columns for the three-stage hotel content enrichment pipeline. Each
-- stage is idempotent and gated by a status column, exactly like the
-- Places columns in 002_places_enrichment.sql.
--
--   Stage 1  Google Places   → contact + location (columns already in 002)
--   Stage 2  Website facts   → structured facts extracted by an LLM
--   Stage 3  Descriptions    → original copy written from DB facts only
--
-- Two rules every stage honours, enforced in application code
-- (lib/enrich/guard.js) and supported by the columns below:
--
--   1. Never overwrite a non-empty value.
--   2. Never touch a column named in `locked_fields` — the escape hatch
--      for anything an editor has curated by hand.
--
-- Run after 003_admin_users.sql, before the first Stage 2/3 pass.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Curation lock. A jsonb array of column names an editor has claimed,
-- e.g. '["description","phone"]'. Every enrichment stage skips these,
-- so hand-written copy and corrected facts survive every re-run.
-- ---------------------------------------------------------------------
alter table hotels
  add column if not exists locked_fields jsonb not null default '[]'::jsonb;

comment on column hotels.locked_fields is
  'Column names no enrichment stage may write, e.g. ["description","phone"]. The manual-override escape hatch — checked in addition to the never-overwrite-non-empty rule.';

-- ---------------------------------------------------------------------
-- Stage 2 — structured facts extracted from the hotel's own website.
-- Facts only: times, policies, room and dining types, setting. The
-- scraped page text is NEVER stored — only the hash below, so an
-- unchanged page is skipped on re-run.
-- ---------------------------------------------------------------------
alter table hotels
  add column if not exists check_in_time   text,
  add column if not exists check_out_time  text,
  add column if not exists room_types      jsonb not null default '[]'::jsonb, -- ["Deluxe Ocean View", "Garden Bungalow"]
  add column if not exists dining_options  jsonb not null default '[]'::jsonb, -- ["On-site restaurant", "Poolside bar"]
  add column if not exists parking         text,   -- 'free' | 'paid' | 'street' | 'none' | free text
  add column if not exists pet_policy      text,
  add column if not exists setting         text,   -- 'beachfront' | 'rainforest' | 'hillside' | free text
  add column if not exists adults_only     boolean,  -- null = unknown, distinct from false
  add column if not exists spa_available   boolean;  -- null = unknown, distinct from false

-- Provenance / idempotency for Stage 2.
alter table hotels
  add column if not exists facts_source_hash  text,          -- SHA-256 of the extracted page text
  add column if not exists facts_extracted_at timestamptz,
  add column if not exists facts_status       text;
      -- 'extracted' | 'unchanged' | 'no_website' | 'blocked_by_robots'
      -- | 'fetch_error' | 'no_facts' | 'error'

comment on column hotels.facts_source_hash is
  'SHA-256 of the website text last extracted from. Same hash on re-run means the page is unchanged and Stage 2 is skipped. The text itself is never stored.';
comment on column hotels.facts_status is
  'Outcome of the last Stage 2 attempt. Only hotels with a website_url and not already extracted (or whose page changed) are processed.';

-- ---------------------------------------------------------------------
-- Stage 3 — original descriptions written from the verified facts in
-- this table ONLY. This stage never sees website text; that separation
-- is what makes copying marketing copy structurally impossible.
--
-- description / long_description already exist (001_schema.sql).
-- meta_description is new on hotels (destinations and articles have it).
-- ---------------------------------------------------------------------
alter table hotels
  add column if not exists meta_description text;  -- under 160 chars, for search results

alter table hotels
  add column if not exists description_status       text,  -- 'generated' | 'insufficient_facts' | 'error'
  add column if not exists description_generated_at timestamptz;

comment on column hotels.meta_description is
  'Search-result summary under 160 characters. Written by Stage 3 from database facts only.';
comment on column hotels.description_status is
  'Outcome of the last Stage 3 attempt. Stage 3 reads only DB fact columns, never scraped page text.';

-- ---------------------------------------------------------------------
-- Indexes on the status columns so a batch run can cheaply find the
-- rows still needing work.
-- ---------------------------------------------------------------------
create index if not exists hotels_facts_status_idx       on hotels (facts_status);
create index if not exists hotels_description_status_idx  on hotels (description_status);
