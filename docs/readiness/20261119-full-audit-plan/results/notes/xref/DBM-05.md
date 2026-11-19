# Cross-references: DBM-05

For later packages. Each line is something read in this package that another
package has to confirm or rely on.

- `pos_sync_status_matches` (20260721120000:839) is the effective predicate;
  `pos_failed` matches only `blocked`/`dead_letter`. With
  20260813143000's `normalize_manual_pos_sync_notification` a non-final
  failure's event is superseded (F-DBM-05-001). The DBM package holding
  20260813143000 and the EFL/push-dispatch packages should check the same
  path from their side.
- `reap_stale_lazywait_syncs` (20260721120000:467) is the effective reaper and
  is called only by `supabase/functions/lazywait-sync/index.ts:147` with
  `STALE_SYNC_TIMEOUT_MINUTES` / `MAX_POS_ATTEMPTS`. Its sweep includes
  cancelled orders (F-DBM-05-003); the only guard is
  `supabase/functions/push-dispatch/index.ts:610-615`, which needs its deploy
  state checked in the live phase.
- `record_lazywait_sync` effective at 20260721130000:22; called from
  lazywait-sync with the patches at index.ts:446-713. The request and response
  JSON the worker passes are stored in `integration_sync_logs` unchanged by the
  function; whether they carry customer personal data is for the EFL package.
- `claim_pos_sync_notification` leaves a row `processing` with no lease expiry
  if the dispatcher dies after the claim; push-dispatch package to check
  whether anything ever releases it.
- `invoke_lazywait_sync_processor` reads
  `integration_settings.secret_config->>'sync_trigger_secret'` and sends it to
  `lazywait-sync` as `x-sync-secret`; the worker side of that comparison is in
  the EFL package. `invoke_account_deletion_processor` sends Vault
  `account_deletion_process_secret` as `x-process-secret` to
  `account-delete-scheduler`, verified by
  `verify_account_deletion_process_secret` (DBM-04's runtime file).
- `lazywait_requeue_eligibility` is mirrored by `src/lib/lazywaitRequeue.ts`
  (console); the effective SQL is 20260827120000:107 (7 arguments), not this
  package's 6-argument version.
- `pos_next_attempt_at` (immutable, calls `now()`) disagrees by one slot with
  `computePosNextAttempt` in `supabase/functions/_shared/lazywait.ts:363`
  (F-DBM-05-002); harmless while 20260813143000 nulls the schedule.
- `lazywait_sync_scheduler_test.sql` is quarantined in
  `.github/sql-ci/known-failing.txt` (fails at its line 280); SQH/DBT packages.
