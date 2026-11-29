-- =====================================================================
-- 008_three_keys.sql
--
-- Three Keys membership:
--   1. hotels.three_keys_member — which properties appear on /membership.
--   2. membership_applications — submissions from the /membership form.
--
-- Applications are write-only from the site. Visitors can insert a row
-- but cannot read any row back, including their own. Read them in the
-- Supabase dashboard (Table Editor) or with the service role key.
-- No select/update/delete policy exists, on purpose.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Member properties
-- ---------------------------------------------------------------------
alter table hotels
  add column if not exists three_keys_member boolean not null default false;

comment on column hotels.three_keys_member is
  'Shown in the Properties section of /membership when true (and published).';

update hotels
   set three_keys_member = true
 where slug = 'layan-hotel-and-spa';

-- ---------------------------------------------------------------------
-- 2. Applications
-- ---------------------------------------------------------------------
create table if not exists membership_applications (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 200),
  email       text not null check (
                char_length(email) <= 320
                and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
              ),
  destination text check (destination is null or char_length(destination) <= 200),
  notes       text check (notes is null or char_length(notes) <= 4000),
  status      text not null default 'new'
                check (status in ('new', 'reviewing', 'invited', 'declined')),
  created_at  timestamptz not null default now()
);

create index if not exists membership_applications_created_idx
  on membership_applications (created_at desc);

comment on table membership_applications is
  'Three Keys applications from /membership. Reviewed manually; a payment link is sent by hand. status: new → reviewing → invited | declined.';

alter table membership_applications enable row level security;

-- Insert only. The WITH CHECK pins status to 'new' so a visitor cannot
-- submit a row that arrives pre-approved.
drop policy if exists "public apply" on membership_applications;
create policy "public apply" on membership_applications
  for insert to anon, authenticated
  with check (status = 'new');

-- Grants are separate from RLS. Without the insert grant the form fails
-- with 42501 regardless of the policy above. Select is revoked so the
-- table can't be read even if a select policy is added by mistake later.
-- RLS does not cover truncate, references or trigger, so those are revoked
-- as well.
grant insert on membership_applications to anon, authenticated;
revoke select, update, delete on membership_applications from anon, authenticated;
revoke truncate, references, trigger on membership_applications from anon, authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- Verify. The SQL editor can report "no rows" after DDL/UPDATE even when
-- it worked, so check with SELECTs. Expect: Layan row with true; the
-- table, RLS on, and one insert policy.
-- ---------------------------------------------------------------------
select slug, name, published, three_keys_member
  from hotels
 where three_keys_member;

select c.relname, c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p
         where p.tablename = 'membership_applications') as policies
  from pg_class c
 where c.relname = 'membership_applications';

select grantee, privilege_type
  from information_schema.role_table_grants
 where table_name = 'membership_applications'
   and grantee in ('anon', 'authenticated')
 order by grantee, privilege_type;
