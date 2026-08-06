-- =====================================================================
-- 006_reconcile_facts_columns.sql
--
-- Reconciles a schema drift on the hotels table. A divergent draft of 004
-- was applied to some environments, naming two Stage 2 columns differently
-- from the committed 004_content_enrichment.sql and the code in
-- lib/enrich/facts.mjs:
--
--     drifted name        committed / code name
--     ----------------    ----------------------
--     site_content_hash   facts_source_hash
--     facts_checked_at    facts_extracted_at
--
-- Stage 2 selects/writes facts_source_hash and facts_extracted_at, so on a
-- drifted database it fails ("column does not exist"). This migration renames
-- the drifted columns back to the committed names, preserving their data.
--
-- Each rename is guarded: it runs only when the drifted column exists AND the
-- target does not. So it is safe to run on:
--   - a drifted database (renames apply),
--   - a correct database where 004 was applied as written (no-op),
--   - a re-run (no-op).
-- If BOTH names somehow exist, it leaves them untouched and raises a notice
-- rather than failing — that needs a human to merge the data.
--
-- Run after 005_places_terms_compliance.sql.
-- =====================================================================

do $$
begin
  -- site_content_hash -> facts_source_hash
  if exists (select 1 from information_schema.columns
             where table_name = 'hotels' and column_name = 'site_content_hash')
     and not exists (select 1 from information_schema.columns
                     where table_name = 'hotels' and column_name = 'facts_source_hash')
  then
    alter table hotels rename column site_content_hash to facts_source_hash;
    raise notice 'renamed hotels.site_content_hash -> facts_source_hash';
  elsif exists (select 1 from information_schema.columns
                where table_name = 'hotels' and column_name = 'site_content_hash')
  then
    raise notice 'both site_content_hash and facts_source_hash exist — left untouched, needs manual merge';
  end if;

  -- facts_checked_at -> facts_extracted_at
  if exists (select 1 from information_schema.columns
             where table_name = 'hotels' and column_name = 'facts_checked_at')
     and not exists (select 1 from information_schema.columns
                     where table_name = 'hotels' and column_name = 'facts_extracted_at')
  then
    alter table hotels rename column facts_checked_at to facts_extracted_at;
    raise notice 'renamed hotels.facts_checked_at -> facts_extracted_at';
  elsif exists (select 1 from information_schema.columns
                where table_name = 'hotels' and column_name = 'facts_checked_at')
  then
    raise notice 'both facts_checked_at and facts_extracted_at exist — left untouched, needs manual merge';
  end if;
end $$;

-- Backfill the comment 004 would have set, now that the column carries the
-- committed name (comments don't travel with a rename).
comment on column hotels.facts_source_hash is
  'SHA-256 of the website text last extracted from. Same hash on re-run means the page is unchanged and Stage 2 is skipped. The text itself is never stored.';
