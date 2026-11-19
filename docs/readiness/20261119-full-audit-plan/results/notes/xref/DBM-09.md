# Cross-references: DBM-09

- `operations_health_snapshot_internal()` from this package is superseded;
  last defined in `20261016120000_refund_retry_backoff.sql`. Its per-cadence
  job rule (15 and 130 minutes) survives there. Auditors of the later
  definitions: F-DBM-09-001 (pg_cron status only, never `operations_alert_runs`)
  and F-DBM-09-005 (join on `jobname` only) apply to the effective body.
- `operations_alerts_derive(jsonb, jsonb)` from this package is superseded;
  last defined in `20260914120000_platform_rollup_suppression.sql`. The per-job
  block (severity follows `critical`) now lives in
  `operations_alerts_derive_pre_stranded`, last defined in
  `20260925120000_health_card_variant_coverage.sql`. F-DBM-09-002 applies there.
- `operations_alerts_evaluate()` (20260723090000:1544) and
  `operations_digest_generate()` (effective 20260903120000:268) trap all errors
  and return a `failed` JSON; pg_cron then logs `succeeded`. Whoever audits
  those packages: this is the callee half of F-DBM-09-001.
- The activation file's guard on `operations_alert_outbox_v1_dormancy` makes a
  replay fail after `20260903120000:166` drops the constraint (F-DBM-09-003).
- The two cron jobs this package schedules are never rescheduled by a later
  migration. `20261001120000_prune_operational_run_history.sql:130` later prunes
  `cron.job_run_details`, which this package's snapshot scans three times per
  allowlisted job on every evaluation; before that prune existed the table had
  no retention in the chain.
- Paired suites: `supabase/tests/operations_automation_cron_health_test.sql`
  (439 lines) and `supabase/tests/operations_alerts_activation_test.sql`
  (261 lines). Both pass on a chain clone; neither is in
  `.github/sql-ci/known-failing.txt`. The cron health suite seeds only
  `cron.job_run_details` (line 33), so the F-DBM-09-001 case is untested.
