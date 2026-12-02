-- ---------------------------------------------------------------------------
-- The test-harness contract the suites were written against.
--
-- Ten of the suites impersonate a caller with test.* GUCs. The harness is
-- applied AFTER the migration chain so it can replace auth/current-user helpers
-- only inside the throwaway CI database.
-- ---------------------------------------------------------------------------

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- auth.uid() — test impersonation first, then the two PostgREST claim shapes.
-- ---------------------------------------------------------------------------
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      nullif(current_setting('test.auth_uid',          true), ''),
      nullif(current_setting('request.jwt.claim.sub',  true), ''),
      nullif(auth.jwt() ->> 'sub', '')
    ),
    ''
  )::uuid;
$$;

-- ---------------------------------------------------------------------------
-- current_app_role() — one role-impersonation override point.
-- ---------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.user_role
language sql stable security definer set search_path = public
as $$
  select case
    when nullif(current_setting('test.auth_uid', true), '') is not null
      or nullif(current_setting('test.is_admin', true), '') is not null
      or nullif(current_setting('test.is_staff', true), '') is not null then
      case
        when coalesce(nullif(current_setting('test.is_admin', true), '')::boolean, false)
          then 'admin'::public.user_role
        when coalesce(nullif(current_setting('test.is_staff', true), '')::boolean, false)
          then 'accountant'::public.user_role
        else 'customer'::public.user_role
      end
    else
      (select p.role from public.profiles p where p.id = auth.uid())
  end;
$$;

-- ---------------------------------------------------------------------------
-- Staff MFA harness override.
--
-- Production `is_admin()` / `is_staff()` now require jwt_has_aal2(). Existing
-- SQL suites are unit/integration tests for authorization logic and use test.*
-- role impersonation rather than constructing real MFA JWTs. In this disposable
-- database only, treat that impersonation as already MFA-complete so those tests
-- continue exercising the same role contracts. The dedicated staff-MFA suite
-- tests the pure AAL predicate separately.
--
-- SWITCHABLE SINCE 2026-12-01 (audit item 16). This used to be a constant
-- `select true`, which made the AAL2 half of every admin and staff gate
-- unkillable in CI: removing `and public.jwt_has_aal2()` from is_admin() or
-- is_staff() changed no suite's outcome (dynamic/mutants.md, caveat 1). A suite
-- can now set `test.aal2` to 'false' to act as a caller who has not completed
-- the second factor. Unset, it is still true, so every existing suite sees
-- exactly what it saw before.
-- ---------------------------------------------------------------------------
create or replace function public.jwt_has_aal2()
returns boolean
language sql stable
set search_path = public
as $$
  select coalesce(nullif(current_setting('test.aal2', true), '')::boolean, true);
$$;

-- ---------------------------------------------------------------------------
-- Staff pinned-factor harness override (20261203120000).
--
-- Production is_admin() / is_staff() also require the caller's authenticator
-- to be the one an administrator confirmed. Suites that impersonate a role
-- with test.* or JWT claims have no factors at all, so — exactly as for
-- jwt_has_aal2() above — the condition is switchable and defaults to true:
-- set test.factor_pinned to 'false' to act as an unconfirmed caller. The real
-- predicate, staff_factor_pinned_for(uuid), is NOT replaced, so a suite can
-- restore the production body of staff_factor_pinned() and test it for real
-- (staff_mfa_pinned_factor_test.sql does).
-- ---------------------------------------------------------------------------
create or replace function public.staff_factor_pinned()
returns boolean
language sql stable
security definer
set search_path = public
as $$
  select coalesce(nullif(current_setting('test.factor_pinned', true), '')::boolean, true);
$$;

-- ---------------------------------------------------------------------------
-- vault.create_secret / vault.update_secret MOVED TO bootstrap.sql.
--
-- They used to live here, which was fine while only the SUITES called them.
-- `20260928120000_admin_push_closure_notifications` creates its own trigger
-- secret at apply time — generated inside Postgres so the value never crosses
-- the wire — so the MIGRATION CHAIN now needs them too, and this file is loaded
-- after the chain has already run.
-- ---------------------------------------------------------------------------
