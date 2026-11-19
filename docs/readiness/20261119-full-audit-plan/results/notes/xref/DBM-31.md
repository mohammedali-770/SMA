# Cross-references: DBM-31

- The prune's keep set in `20261001120000_prune_operational_run_history.sql`
  is coupled to the sort keys of its readers. Any later change to these must
  be re-checked against it: `operations_health_snapshot_internal` cron
  lateral joins (effective copy `20261016120000_refund_retry_backoff.sql:1371-1392`:
  `start_time desc`; `end_time desc` where not null; succeeded `end_time desc`),
  `order_integrity_health_summary` (`started_at desc, id desc`; decisive
  filter; success `completed_at desc nulls last`),
  `operations_alerts_admin_summary` and `operations_alert_settings_get`
  (`kind`, `started_at desc`). All matched at fe53628. A reader that counts
  runs over a window longer than 14 days (pg_cron) or 30 days (ledgers) would
  silently change meaning; none exists at fe53628.
- `branch_delivery_requests.requested_by` is nullable from `20261002120000`
  on. `cancel_branch_delivery_request` gates on `is_admin() or
  is_branch_operator(branch)` (not on `requested_by`), so a request whose
  requester was deleted can still be cancelled by an operator or admin.
- The four actor keys are indexed later by `20261017120000_advisor_fixes.sql`
  (lines 111-114, 292-295), which also asserts they are single-column keys.
- Package DBT owners: `supabase/tests/prune_operational_run_history_test.sql`
  and `supabase/tests/staff_account_deletion_test.sql` are the paired suites;
  both pass on the chain (`results/dynamic/sql-ci-run.log:402,436`).
