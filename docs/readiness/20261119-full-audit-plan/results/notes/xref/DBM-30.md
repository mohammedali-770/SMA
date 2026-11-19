# Cross-references: DBM-30

- `verify_operations_alert_dispatch_signature` in
  `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:104`
  has the same `abs(extract(epoch from (now() - v_when))) > 600` line outside
  the cast guard as `verify_admin_push_dispatch_signature` (F-DBM-30-003). Not
  executed here; the package owning that file should probe `'infinity'`.
- `supabase/functions/admin-push-dispatch/index.ts:255-268` selects every
  `admin_push_subscriptions` row with no role filter; the Edge Function package
  should weigh F-DBM-30-001 there.
- `supabase/functions/admin-push-dispatch/index.ts:148-160` maps any error from
  the verifier RPC to 401, which is what keeps F-DBM-30-003 from becoming a 500.
- The driver counts claimable rows with a literal `attempt_count < 3`
  (`20260928_120000:661`) while the Edge Function passes its own
  `p_max_attempts`, if any, to claim and finalize; the Edge Function package
  should confirm it passes 3 or omits the argument.
- `.github/sql-ci/bootstrap.sql` models a default ACL that grants `arwdDxt` on
  new tables to anon and authenticated (clone `pg_default_acl`); the
  TRUNCATE/TRIGGER/REFERENCES cleanup in `20260929_120000` is point in time and
  is held only by `supabase/tests/db_advisor_hardening_test.sql` CASE 6 for
  future tables.
