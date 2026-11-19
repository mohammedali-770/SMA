# Cross-references: DBM-07

- `operations_health_summary()` from 20260722100000 is superseded by
  20260723090000:808; the effective health logic is
  `operations_health_snapshot_internal()` (last defined in 20261016120000).
  That body still carries this file's cron snapshot (:175-283),
  account-deletion block (:286-346), push, email and OTP blocks and the
  attention builder. F-DBM-07-001 (order-integrity count uses `greatest`),
  F-DBM-07-002 (account-deletion fault counted twice) and F-DBM-07-003 (stale
  `whatsappSend.ts:71,62` citation) are effective there; the package holding
  20261016120000 should not re-raise them as new.
- The 4-arg `operations_health_overall_state` is still installed and unused
  (F-DBM-07-005); the 5-arg overload from 20260807150000 is the one called.
- The per-job `cron.job_run_details` laterals introduced here are the scans
  20261001120000 measured and mitigated by pruning (F-DBM-07-006). The package
  for 20261001120000 should confirm its prune keeps the newest success and
  newest terminal run per job, which these laterals depend on.
- Client: `src/lib/operationsHealthApi.ts` calls `operations_health_summary`;
  `src/components/admin/OperationsHealthPanel.tsx:194` renders
  `attention[].count` as "Count".
