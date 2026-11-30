-- =====================================================================
-- 012_trip_requests.sql
--
-- "Tell us when you're coming" on /members. A member sends either exact
-- dates (arrival + departure) or just a month. Requests are written by a
-- server action with the service role after it has checked the member's
-- session, and read on /admin/requests. Members have no direct access:
-- nothing here is readable or writable with the anon or member key.
-- =====================================================================

create table if not exists trip_requests (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references members(id) on delete cascade,
  arrives_on    date,
  departs_on    date,
  travel_month  date,           -- first day of the month, when the days aren't set yet
  notes         text check (notes is null or char_length(notes) <= 2000),
  status        text not null default 'new' check (status in ('new', 'handled')),
  trip_id       uuid references member_trips(id) on delete set null,
  emailed_at    timestamptz,    -- when the notification email went out; null = it failed
  handled_at    timestamptz,
  handled_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),

  -- Exactly one of: a date range (departure after arrival), or a month.
  constraint trip_requests_dates_or_month check (
    (arrives_on is not null and departs_on is not null and departs_on > arrives_on and travel_month is null)
    or
    (arrives_on is null and departs_on is null and travel_month is not null
      and travel_month = date_trunc('month', travel_month)::date)
  )
);

comment on table trip_requests is
  'Dates (or a month) a member sent from /members. Handled in /admin/requests.';

create index if not exists trip_requests_member_idx on trip_requests (member_id, created_at desc);
create index if not exists trip_requests_status_idx on trip_requests (status, created_at desc);

alter table trip_requests enable row level security;
-- No policies: with RLS on and no grants, only the service role can touch it.
revoke all on trip_requests from anon, authenticated;

notify pgrst, 'reload schema';

-- Verify: no privileges for anon or authenticated (expect zero rows).
select grantee, privilege_type
  from information_schema.role_table_grants
 where table_name = 'trip_requests'
   and grantee in ('anon', 'authenticated');
