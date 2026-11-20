# DBT-15 cross-references (suite to migration map, unexercised objects)

## Suites to migrations

| Suite                                              | Migrations it claims to cover                                                    | Effective objects it calls (last defining migration)                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operations_alerts_digest_test.sql`                | 20260723090000 (header); also exercises 20260723120000, 20260723140000, 20260903120000 | `operations_health_snapshot_internal` (20261016120000), `operations_health_summary` (20260723090000), `operations_alerts_derive` (20260914120000), `operations_alerts_evaluate` (20260723090000), `operations_digest_generate` (20260903120000), `operations_digest_preview` (20260723090000), `operations_alert_settings_update` (20260903120000), `operations_alerts_outbox_for_event` (20260913120000), `operations_alerts_sanitize_evidence`, `operations_alerts_safe_int`, `operations_digest_list`, `operations_alerts_list`, `operations_alert_timeline`, `operations_alerts_admin_summary`, `operations_alert_settings_get` (all 20260723090000) |
| `operations_automation_cron_health_test.sql`       | 20260723140000, 20260820150000                                                   | `operations_health_summary`, `operations_health_snapshot_internal` (20261016120000), `operations_alerts_derive` (20260914120000)                                                                                                                                                                                                                                                                                                              |
| `operations_digest_external_delivery_line_test.sql` | 20260915120000                                                                  | `operations_digest_build` (20260915120000)                                                                                                                                                                                                                                                                                                                                                                                                   |

## Objects these suites reach only shallowly or not at all

- `operations_alerts_outbox_for_event` email arm and recovery pairing: never
  reached here (`external_dispatch_enabled` is false throughout). Covered, if
  at all, by `operations_alert_email_dispatch_test.sql` (another package).
- `operations_alerts_list`, `operations_alert_timeline`: only the customer
  denial path (case B :167-170); no positive call asserts their output.
- `operations_alerts_admin_summary`, `operations_alert_settings_get`: called
  as staff with no assertion on the result (:190-191).
- Six scheduled cron jobs are not on the health allowlist at all
  (F-DBT-15-006): `admin-push-dispatch`, `loyalty-expiry`,
  `operational-history-prune`, `operations-alert-dispatch`,
  `otp-retention-sweep`, `payment-refund-worker`.
- Staleness-window boundaries are tested at interior points only (3/12/20 min
  for the 15 min evaluator window, 90/125/140 min for the 130 min digest
  window); the exact boundary comparison (`<` vs `<=`) is not pinned.

## Harness notes relevant to these suites

- Case C of `operations_alerts_digest_test.sql` needs `test.dblink_conninfo`;
  without it the case prints `SKIP CONCURRENCY` via `raise notice` and passes.
  `run.sh` (:152-166) supplies it, and the case ran in this audit
  (`CONCURRENCY OK`).
- The cron suites write `cron.job` and `cron.job_run_details` directly, which
  works on the harness as the superuser; it says nothing about pg_cron's own
  scheduling.
