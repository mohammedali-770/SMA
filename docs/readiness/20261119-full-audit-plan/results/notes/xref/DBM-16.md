# Cross-references: DBM-16

- The `branch_availability` card's ledger test ignores `safe_error_code`, so
  the sweeper's benign `overlap_skipped` row raises `sweep_failing`
  (F-DBM-16-002). Whoever audits the effective snapshot
  (`20261016120000_refund_retry_backoff.sql:2006`) and the effective sweeper
  (`20260923120000_branch_variant_availability.sql:399`) should carry it.
- Untimed delivery pauses and area disables are not in `untimed_closures` and
  are counted in `paused_branches`/`disabled_areas` (F-DBM-16-003); still so at
  `20261016120000:1959` and `:2160`.
- The console card `src/components/admin/view/health/HealthSystemCard.tsx:177-182`
  renders closed items, sizes, options and overdue restores only, not
  `paused_branches`, `disabled_areas` or `untimed_closures`. For the console
  package.
- The alert arm's evidence lacks `disabled_areas`, still so in the effective
  arm `20260925120000_health_card_variant_coverage.sql:1450-1458`
  (F-DBM-16-006).
- Comments "(evaluator + digest)" for the automation rollup are stale in the
  effective snapshot too (`20261016120000:1180`, `:2247`) (F-DBM-16-004).
