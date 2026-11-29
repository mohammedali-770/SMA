# WLB-06 cross-references

For later packages; each item was checked on a local chain clone at the pinned
commit.

- `src/lib/opsApi.ts` calls 14 RPCs (13 writes plus `branch_reference_reveal`).
  Each one's identity arguments on the chain match the `p_*` names the client
  sends. Owners of those migrations: the argument names are a client contract
  that no test pins (F-WLB-06-008).
- `src/lib/operationsAlertsApi.ts` calls 7 RPCs: `operations_alerts_admin_summary`,
  `operations_alerts_list`, `operations_alert_timeline`, `operations_digest_list`,
  `operations_digest_preview` and `operations_alert_settings_get` (all
  `is_staff()`), plus `operations_alert_settings_update` (`is_admin()`). The
  client ignores `dispatch_language` and `dispatch_min_severity`
  (F-WLB-06-003). WAD packages owning `OperationsAlertsPanel.tsx`: its copy at
  :244 and :563 hard-codes "critical".
- `src/lib/operationsHealthApi.ts` mirrors the job allowlist and system ids of
  `operations_health_snapshot_internal` (latest definition
  in the `refund_retry_backoff` migration, dated 2026-10-16). They are identical today: 10
  ids, 6 jobs.
- **For the DBM or X packages that own the health snapshot (not a finding of
  this package): the allowlist monitors 6 of the 12 cron jobs on the chain.**
  `cron.job` holds `account-deletion-processor`, `admin-push-dispatch`,
  `branch-availability-sweep`, `lazywait-sync`, `loyalty-expiry`,
  `operational-history-prune`, `operations-alert-dispatch`,
  `operations-alerts-evaluator`, `operations-digest-generator`,
  `order-integrity-watchdog`, `otp-retention-sweep` and `payment-refund-worker`.
  The snapshot body names none of `operations-alert-dispatch`,
  `payment-refund-worker` or `operations_alert_outbox`; a grep of the extracted
  body for those three terms counts 0, and the same grep counts known positives
  such as `lazywait-sync`. A dead alert-email dispatcher or refund worker
  therefore reads healthy on the Health page. This is the "monitor that
  enumerates its subjects by name" pattern of CLAUDE.md §8. Whether the
  refund worker should be monitored while the payment freeze (§6) holds is an
  owner question.
- `HealthSystemCard.tsx:252` indexes a total Record by the server's id with no
  fallback (F-WLB-06-004). The WAD or WCO package owning it should check it
  together with this one.
- `orderIntegrityTriage.ts` mirrors `order_integrity_acknowledge_incident`
  (`is_admin()`, status `open`) and `order_integrity_suppress_incident`
  (`is_admin()`, `open` or `acknowledged`, future `p_until`, reason required)
  exactly.
