# Cross-references from DBT-10

- **SQH-01.** `lazywait_sync_scheduler_test.sql` passes in full on a clone once
  the vault view is non-updatable and bootstrap's pg_net-shaped
  `net.http_post` overload is dropped. This confirms F-SQH-01-001: no other
  change is needed to un-quarantine it.
- **DBM (20260721120000, reaper).** `reap_stale_lazywait_syncs` branch (c)
  still computes a fixed retry slot and reports `requeued`. Since 20260813143000
  the trigger `aa_normalize_known_pos_failure_for_manual_resend` nulls that slot,
  and `claim_lazywait_sync_batch` claims `pending` only, so the computation is
  dead and the summary key is misleading (F-DBT-10-001).
- **DBM (20260721150000, health summary).** It counts `failed` as worker-due
  (F-DBT-10-008). This is separate from the no-grace rule in F-DBM-06-004.
- **DBT, sibling suites.** `cancelled_order_followups_test.sql` CASE 7 is the
  only suite that detects removal of the requeue eligibility gate.
  `lazywait_confirmation_lifecycle_test.sql` CASE 5 and
  `cancelled_orders_guard_test.sql` CASE 7 are the only ones that detect loss
  of the reaper's deadline sweep. No suite detects
  `may_have_sent` returning NULL (F-DBT-10-003).
- **Pattern for every DBT package.** A suite that sets
  `session_replication_role = replica` for fixtures and does not reset it runs
  the function under test with production triggers off. Check where each suite
  resets it.
