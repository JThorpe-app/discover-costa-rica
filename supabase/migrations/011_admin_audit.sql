-- =====================================================================
-- 011_admin_audit.sql
--
-- 1. Record who approved or declined an application, and when.
-- 2. Record when a member was last sent an invite.
-- 3. Visitors may insert only the form's own columns. The table-level
--    insert grant from 008 would also let a visitor set decided_at /
--    decided_by (and any future column) on their own application.
-- =====================================================================

alter table membership_applications
  add column if not exists decided_at timestamptz,
  add column if not exists decided_by uuid references auth.users(id) on delete set null;

comment on column membership_applications.decided_at is
  'When an admin approved (status invited) or declined the application.';
comment on column membership_applications.decided_by is
  'The admin who decided. Set by /admin/applications.';

alter table members
  add column if not exists invited_at timestamptz;

comment on column members.invited_at is
  'When the last sign-in invite was sent from /admin.';

-- Column-level insert grant: exactly what the /membership form sends.
-- status falls to its default ('new', which the insert policy requires);
-- sms_consent_at and sms_opted_out are set by the 009 trigger.
revoke insert on membership_applications from anon, authenticated;
grant insert (name, email, destination, notes, phone, sms_consent)
  on membership_applications to anon, authenticated;

notify pgrst, 'reload schema';

-- Verify: the anon/authenticated insert grant is column-level only.
select grantee, column_name
  from information_schema.column_privileges
 where table_name = 'membership_applications'
   and grantee in ('anon', 'authenticated')
   and privilege_type = 'INSERT'
 order by grantee, column_name;
