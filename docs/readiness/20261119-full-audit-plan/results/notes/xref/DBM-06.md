# Cross-references from DBM-06

- `lazywait_sync_health_summary()` (20260721150000) is the only definition and
  is called dynamically by every `operations_health_snapshot_internal`
  version, effective `20261016120000_refund_retry_backoff.sql:1292-1293`, which
  passes `overall_state` through unchanged as the `lazywait` card. Its
  zero-grace `due_without_success_since` rule makes that card `degraded` for
  about a minute after every new order (F-DBM-06-004). Packages auditing the
  operations alerts (`operations_alerts_derive*`) should judge the warning
  noise there.
- `order_integrity_watchdog()` effective body is `20261016120000`; packages
  auditing that file should know R3-R6, R8-R11 and steps (b)-(d) are carried
  verbatim from 20260721170000, including F-DBM-06-001 (step (a) overwrites
  `safe_details`), F-DBM-06-003 (R4 currency) and F-DBM-06-007 (reference
  fingerprints).
- The five staff/admin RPCs are still defined only in 20260721170000. The
  console calls them from `src/lib/api.ts:1440-1468`; the acknowledge button
  sends no note (`src/components/admin/OrderIntegrityPanel.tsx:78`). The web
  console packages should check that the panel never offers a note field that
  would be lost.
- `order_integrity_config` has no write path other than direct service-role
  SQL (F-DBM-06-005). Any document telling an operator to add an exclusion
  should be checked for whether it records who did it.
- `order_integrity_alert_outbox` has no consumer anywhere (F-DBM-06-006).
- Tests that exercise this package: `supabase/tests/order_integrity_watchdog_test.sql`
  (effective watchdog and the five RPCs), `supabase/tests/order_integrity_stranded_health_test.sql`,
  `supabase/tests/lazywait_sync_health_summary_test.sql`. Both main suites
  passed in the recorded run (`results/dynamic/sql-ci-run.log`; only
  `server_input_bounds_test.sql` failed there, not this package's).
