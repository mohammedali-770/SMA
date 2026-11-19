# Cross-references: DBM-15

- `operations_health_snapshot_internal` allowlist (`20260820150000:196-204`) is
  still six jobs in the effective body `20261016120000`. Not observed:
  `payment-refund-worker` (`20260729090000:274`), `operations-alert-dispatch`
  (`20260903130000:233`), `loyalty-expiry` (`20260909120000:307`),
  `otp-retention-sweep` (`20260911120000:105`), `admin-push-dispatch`
  (`20260928120000:771`), `operational-history-prune` (`20261001120000:214`).
  F-DBM-15-001. Packages owning those files and the refunds and monitoring
  cross audits should pick this up.
- For the refund cross audit: a pending refund with `attempt_count = 0` raises no
  `REFUND_STUCK` (`20261016120000:972-973,995`), and the refund invoker's
  fail-closed preflight returns without calling the worker while pg_cron records
  success (comment on `invoke_payment_refund_processor`, `20261003120000`). A dead
  or preflight-blocked refund worker therefore appears to have no signal anywhere
  in the health snapshot. Not verified against console views outside it.
- `src/components/admin/view/health/healthView.ts:143-150` labels
  `OPERATIONS_AUTOMATION_JOBS_*` as "alerts evaluator / daily digest", but the
  rollup also carries the sweeper since this file (F-DBM-15-003). The console
  package should note it.
- The exception-path fallback job array is a second copy of the allowlist with no
  suite coverage (F-DBM-15-004). Every later redefinition repeats it.
- The rollback footer `20260820150000:998-1003` is missing from the
  `docs/MIGRATIONS.md:3828-3845` "Do not follow it" warning (F-DBM-15-005).
