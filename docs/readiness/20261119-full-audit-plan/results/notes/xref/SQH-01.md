# Cross-references from SQH-01

For the packages that audit `supabase/tests/*` (DBT), the Lazywait functions
(EFL) and the migrations (DBM).

- **DBT, `lazywait_sync_scheduler_test.sql:28-37`.** Its hermetic
  `net.http_post(url, headers, body, timeout_milliseconds)` is a different
  signature from bootstrap's pg_net-shaped one, so it creates an overload and
  makes the driver's named call ambiguous. Together with the updatable vault
  stub view, this is why the suite is quarantined. It passes in full once both
  are corrected (F-SQH-01-001).
- **DBT, `lazywait_mapping_test.sql:100`.** `products.total = 1` assumes an
  empty catalog. `run.sh` loads `supabase/seed.sql` (four products) first. It
  passes in full once the seed products are removed (F-SQH-01-002). This is the
  only test of `lazywait_mapping_status`, which `src/lib/api.ts` calls.
- **DBT, `server_input_bounds_test.sql:780`.** It builds its own dblink
  conninfo rather than reading `test.dblink_conninfo`. It fails in a sandbox
  where the OS user does not match the role (F-SQH-01-008).
- **DBT, eight suites paste the production `jwt_has_aal2()` body**; all copies
  match `20260810142000_staff_mfa_aal2.sql:29` today (F-SQH-01-006). Every
  other suite runs with AAL2 forced true by `harness.sql:61-67`.
- **DBM, `20260710140000_whatsapp_otp.sql:74-76`.** On re-apply it drops
  `integration_settings_provider_type_check` and then fails to re-add it.
  Production never re-applies it; recorded for the idempotence lens
  (F-SQH-01-003).
- **DBM/EFP, `payment-refund-worker`.** `supabase/config.toml:102-105` says
  the cron job "stays off until the owner re-enables it". On the CI template the
  job row is `active = true` with schedule `*/5 * * * *`, because the stub's
  `cron.schedule` always sets `active = true`. Whether Production's job is off,
  or the driver gates itself, is for the payment and migration packages to
  confirm.
- **EF matrix.** `supabase/config.toml` declares all 24 function directories.
  13 have `verify_jwt = false`: payment-webhook, lazywait-sync,
  lazywait-webhook, push-dispatch, whatsapp-webhook, auth-send-sms-whatsapp,
  payment-return, payment-refund, payment-admin-test-return,
  account-delete-process, account-delete-scheduler, operations-alert-dispatch,
  admin-push-dispatch. CIW-01's matrix note already lists the deploy flags
  derived from this file.
