-- =====================================================================
-- 003_admin_users.sql
--
-- Two ways to grant admin access. Either is sufficient; the auth guard
-- checks both.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Option A — a role claim in app_metadata.
--
-- app_metadata can only be written with the service role key, so a user
-- cannot grant themselves a role. (user_metadata CAN be written by the
-- user with their own token — never put a role there.)
--
-- Run from a server-side script, not the browser:
--
--   const admin = createClient(URL, SERVICE_ROLE_KEY);
--   await admin.auth.admin.updateUserById(userId, {
--     app_metadata: { role: 'admin' }
--   });
--
-- Or in the Supabase dashboard: Authentication → Users → the user →
-- Raw App Meta Data → {"role": "admin"}
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- Option B — an admin_users table. Easier to audit and to revoke, and it
-- keeps the grant in the database where you can see it.
-- ---------------------------------------------------------------------
create table if not exists admin_users (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text,
  role        text not null default 'admin' check (role in ('admin','editor')),
  granted_by  uuid references auth.users(id),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  note        text
);

create index if not exists admin_users_active_idx
  on admin_users (user_id) where revoked_at is null;

comment on table admin_users is
  'Grants admin access to the import tools. Revoke by setting revoked_at, not by deleting — the row is the audit trail.';

-- RLS on, with no policies at all: the anon and authenticated roles can
-- read nothing. Only the service role (which bypasses RLS) sees this table,
-- and only from lib/admin-auth.js. A user cannot enumerate admins or
-- discover whether they are one.
alter table admin_users enable row level security;

-- Grant an admin:
--   insert into admin_users (user_id, email, role, note)
--   select id, email, 'admin', 'Site owner'
--   from auth.users where email = 'you@example.com';

-- Revoke (keeps the history):
--   update admin_users set revoked_at = now() where email = 'someone@example.com';

-- Who currently has access:
--   select email, role, granted_at from admin_users where revoked_at is null;
