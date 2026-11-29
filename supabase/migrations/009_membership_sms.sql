-- =====================================================================
-- 009_membership_sms.sql
--
-- Phone number and SMS consent on membership_applications.
--
--   phone           optional, loosely validated, at most 40 characters.
--   sms_consent     true only when the applicant ticked the (never
--                   pre-checked, never required) consent box.
--   sms_consent_at  when consent was given. Set by the database, not the
--                   browser: visitors insert with the anon key, so a
--                   client-supplied timestamp could not evidence anything.
--   sms_opted_out   set when the member replies STOP. Always false on a
--                   new application.
-- =====================================================================

alter table membership_applications
  add column if not exists phone          text,
  add column if not exists sms_consent    boolean not null default false,
  add column if not exists sms_consent_at timestamptz,
  add column if not exists sms_opted_out  boolean not null default false;

-- Loose: digits, spaces and + ( ) . - / x, with at least 7 digits.
alter table membership_applications
  drop constraint if exists membership_applications_phone_check;
alter table membership_applications
  add constraint membership_applications_phone_check check (
    phone is null or (
      char_length(phone) <= 40
      and phone ~ '^[0-9 +().\-/xX]+$'
      and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 7
    )
  );

-- Consent needs a number to text, and a recorded time.
alter table membership_applications
  drop constraint if exists membership_applications_sms_consent_check;
alter table membership_applications
  add constraint membership_applications_sms_consent_check check (
    not sms_consent or (phone is not null and sms_consent_at is not null)
  );

comment on column membership_applications.phone is
  'Optional phone from /membership. Loosely validated; up to 40 characters.';
comment on column membership_applications.sms_consent is
  'Applicant ticked the SMS consent box on /membership (unchecked by default, not required).';
comment on column membership_applications.sms_consent_at is
  'When SMS consent was given. Set by trg_membership_applications_sms on insert.';
comment on column membership_applications.sms_opted_out is
  'Member replied STOP or otherwise opted out. Do not text when true.';

-- On insert from the site, the server decides the consent time and the
-- opt-out flag, whatever the client sent.
create or replace function membership_applications_sms_defaults()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.sms_consent_at := case when new.sms_consent then now() else null end;
  new.sms_opted_out  := false;
  return new;
end;
$$;

drop trigger if exists trg_membership_applications_sms on membership_applications;
create trigger trg_membership_applications_sms
  before insert on membership_applications
  for each row execute function membership_applications_sms_defaults();

-- The table-level insert grant from 008 already covers the new columns.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- Verify. Expect the four columns, both checks and the trigger.
-- ---------------------------------------------------------------------
select column_name, data_type, is_nullable, column_default
  from information_schema.columns
 where table_name = 'membership_applications'
   and column_name in ('phone', 'sms_consent', 'sms_consent_at', 'sms_opted_out')
 order by column_name;

select conname
  from pg_constraint
 where conrelid = 'membership_applications'::regclass
   and conname like 'membership_applications_%_check'
 order by conname;

select tgname
  from pg_trigger
 where tgrelid = 'membership_applications'::regclass
   and not tgisinternal;
