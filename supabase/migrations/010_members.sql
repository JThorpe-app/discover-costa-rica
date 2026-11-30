-- =====================================================================
-- 010_members.sql
--
-- Members area: members, member_trips, playbook (one row) and
-- member_settings (key/value: the contact details under "Reach us").
--
-- Records are managed in the Supabase Table Editor (service role). From
-- the site, a signed-in member can only READ:
--   - their own members row,
--   - their own trips, minus internal_notes,
--   - the playbook, and only while their membership is active,
--   - member_settings, whether active or lapsed.
-- Nothing is writable from the client. Visitors who are not signed in can
-- read nothing.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Members
-- ---------------------------------------------------------------------
create table if not exists members (
  id             uuid primary key default gen_random_uuid(),
  auth_user_id   uuid unique references auth.users(id) on delete set null,
  name           text not null check (char_length(btrim(name)) between 1 and 200),
  email          text not null check (
                   char_length(email) <= 320
                   and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
                 ),
  phone          text check (phone is null or char_length(phone) <= 40),
  status         text not null default 'active' check (status in ('active', 'lapsed')),
  joined_on      date not null default current_date,
  renews_on      date,
  application_id uuid references membership_applications(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create unique index if not exists members_email_key on members (lower(email));

comment on table members is
  'Three Keys members. Add rows in the Table Editor; auth_user_id fills itself when the member first confirms their email by magic link.';
comment on column members.status is
  'active: full access. lapsed: keeps their own trips, loses the playbook, sees a lapsed notice.';

-- ---------------------------------------------------------------------
-- 2. Trips
-- ---------------------------------------------------------------------
create table if not exists member_trips (
  id             uuid primary key default gen_random_uuid(),
  member_id      uuid not null references members(id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 200),
  starts_on      date,
  ends_on        date,
  status         text not null default 'planning' check (status in ('planning', 'confirmed', 'past')),
  itinerary_md   text,
  internal_notes text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create index if not exists member_trips_member_idx on member_trips (member_id, starts_on);

comment on column member_trips.itinerary_md is
  'Member-facing itinerary, rendered from markdown on /members.';
comment on column member_trips.internal_notes is
  'Staff only (dietary requirements, what was comped). Members cannot read this column.';

-- ---------------------------------------------------------------------
-- 3. Playbook: exactly one row (id is always true). Edit body_md in the
--    Table Editor; no deploy needed.
-- ---------------------------------------------------------------------
create table if not exists playbook (
  id         boolean primary key default true check (id),
  body_md    text not null default '',
  updated_at timestamptz not null default now()
);

insert into playbook (id) values (true) on conflict (id) do nothing;

comment on table playbook is
  'One row. body_md is the members'' playbook, shown on /members to active members.';

-- ---------------------------------------------------------------------
-- 4. Member settings: key/value rows, editable without a deploy. Kept out
--    of playbook so lapsed members, who lose the playbook, can still
--    reach us.
-- ---------------------------------------------------------------------
create table if not exists member_settings (
  key        text primary key check (key in ('whatsapp', 'contact_email')),
  value      text check (value is null or char_length(value) <= 320),
  updated_at timestamptz not null default now()
);

comment on table member_settings is
  'Contact details under Reach us on /members. whatsapp is hidden on the page until it looks like a phone number (7+ digits).';

-- Seed. "[number coming]" is a placeholder and stays hidden.
insert into member_settings (key, value) values
  ('whatsapp', '[number coming]'),
  ('contact_email', 'jimmy@wandervest.world')
on conflict (key) do nothing;

-- updated_at upkeep (set_updated_at() is defined in 001).
drop trigger if exists trg_members_updated on members;
create trigger trg_members_updated before update on members
  for each row execute function set_updated_at();
drop trigger if exists trg_member_trips_updated on member_trips;
create trigger trg_member_trips_updated before update on member_trips
  for each row execute function set_updated_at();
drop trigger if exists trg_playbook_updated on playbook;
create trigger trg_playbook_updated before update on playbook
  for each row execute function set_updated_at();
drop trigger if exists trg_member_settings_updated on member_settings;
create trigger trg_member_settings_updated before update on member_settings
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 5. Linking a sign-in to a member, by CONFIRMED email only.
--    The site's sign-in action creates accounts (service role) only for
--    emails that have a members row, already confirmed and with no
--    password, so the only way in is a magic link sent to that inbox.
-- ---------------------------------------------------------------------
-- a) A user confirms their email, or changes it.
create or replace function link_member_to_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.email_confirmed_at is not null then
    update public.members
       set auth_user_id = new.id
     where auth_user_id is null
       and lower(email) = lower(new.email);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_link_member on auth.users;
create trigger on_auth_user_link_member
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function link_member_to_auth_user();

-- b) A member row is added (or its email edited) after the person already
--    has a confirmed account. Editing the email unlinks the old account.
create or replace function link_new_member_to_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and lower(new.email) is distinct from lower(old.email) then
    new.auth_user_id := null;
  end if;
  if new.auth_user_id is null then
    select u.id into new.auth_user_id
      from auth.users u
     where lower(u.email) = lower(new.email)
       and u.email_confirmed_at is not null
     limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_members_link on members;
create trigger trg_members_link
  before insert or update of email on members
  for each row execute function link_new_member_to_auth_user();

revoke all on function link_member_to_auth_user() from public, anon, authenticated;
revoke all on function link_new_member_to_auth_user() from public, anon, authenticated;

-- Backfill: members whose confirmed account already exists.
update members m
   set auth_user_id = u.id
  from auth.users u
 where m.auth_user_id is null
   and lower(u.email) = lower(m.email)
   and u.email_confirmed_at is not null;

-- ---------------------------------------------------------------------
-- 6. Access. Supabase grants new public tables to anon and authenticated
--    by default, so revoke everything, then grant SELECT back to signed-in
--    users only. RLS narrows that to their own rows.
-- ---------------------------------------------------------------------
alter table members      enable row level security;
alter table member_trips enable row level security;
alter table playbook        enable row level security;
alter table member_settings enable row level security;

revoke all on members, member_trips, playbook, member_settings from anon, authenticated;
grant select on members, playbook, member_settings to authenticated;
-- Column list, not the table: internal_notes is left out, so a member's
-- query for it (or for *) is refused.
grant select (id, member_id, title, starts_on, ends_on, status, itinerary_md, created_at, updated_at)
  on member_trips to authenticated;

drop policy if exists "member reads self" on members;
create policy "member reads self" on members
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

drop policy if exists "member reads own trips" on member_trips;
create policy "member reads own trips" on member_trips
  for select to authenticated
  using (exists (
    select 1 from members m
     where m.id = member_trips.member_id
       and m.auth_user_id = (select auth.uid())
  ));

drop policy if exists "active members read playbook" on playbook;
create policy "active members read playbook" on playbook
  for select to authenticated
  using (exists (
    select 1 from members m
     where m.auth_user_id = (select auth.uid())
       and m.status = 'active'
  ));

drop policy if exists "members read settings" on member_settings;
create policy "members read settings" on member_settings
  for select to authenticated
  using (exists (
    select 1 from members m
     where m.auth_user_id = (select auth.uid())
  ));

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- Promote an applicant (run by hand, with their application id):
--
--   insert into members (name, email, phone, application_id)
--   select name, email, phone, id
--     from membership_applications
--    where id = '<application id>';
-- ---------------------------------------------------------------------
