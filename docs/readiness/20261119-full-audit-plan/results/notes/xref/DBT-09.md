# DBT-09 cross-references (Lazywait POS-sync suites)

Suite to function map, from the calls in each file, with what the effective
definition on the template clone is and which branches stay untested.

| Suite                                      | Functions called                                                                                                                                                                                                                         | Untested here                                                                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lazywait_confirmation_lifecycle_test.sql` | `claim_lazywait_sync_batch`, `record_lazywait_sync`, `reap_stale_lazywait_syncs`, `list_pos_confirmation_required`, plus the deadline-stamping trigger on `orders`                                                                       | attempt ceiling (`dead_letter` by attempts), admin payload shape of `list_pos_confirmation_required`                                                                                                                                      |
| `lazywait_delivery_sync_test.sql`          | `set_lazywait_initial_sync` (trigger, via insert), `confirm_order_payment`, `lazywait_requeue_eligibility`                                                                                                                               | none found beyond F-DBT-09-002                                                                                                                                                                                                            |
| `lazywait_fencing_test.sql`                | `begin_lazywait_create_attempt`, `claim_pos_sync_notification`, `finalize_pos_sync_notification`, `release_pos_sync_notification`, `validate_pos_sync_notification_before_send`, `pos_sync_status_matches`, `lazywait_pos_ref_is_usable` | `begin_lazywait_create_attempt` branch `pos_sync_deadline_at is null -> invalid_state`; `order_cancelled` branch (covered by `cancelled_order_followups_test.sql`, DBT package of that file); `pos_retrying` past-deadline (F-DBT-09-004) |
| `lazywait_mapping_test.sql`                | `set_lazywait_mapping`, `clear_lazywait_mapping`, `lazywait_mapping_status`                                                                                                                                                              | everything after line 100 in CI, because the suite is quarantined (F-DBT-09-001)                                                                                                                                                          |
| `lazywait_presend_concurrency_test.sql`    | `validate_pos_sync_notification_before_send` across two dblink backends                                                                                                                                                                  | none                                                                                                                                                                                                                                      |

Notes for other packages:

- For SQH-01: `.github/sql-ci/harness.sql:61` defines `jwt_has_aal2()` as
  `select true`, so every `is_admin()` / `is_staff()` denial in these suites
  proves only the role half. `auth.uid()` reads `test.auth_uid`, then
  `request.jwt.claim.sub`, then `auth.jwt()->>'sub'`.
- For the DBM package owning `begin_lazywait_create_attempt` (last defined in
  the 2026-10-15 `cancelled_order_followups` migration): the token guard accepts a
  whitespace-only token (F-DBT-09-007).
- For the EF package owning `supabase/functions/lazywait-sync/index.ts`: line
  157 sums `reaped.recovered_synced ?? 0` and `reaped.requeued ?? 0`, so a
  renamed reaper key reads as zero (see F-DBT-09-002, mutant M2).
- Effective EXECUTE (template clone): the worker RPCs
  (`begin_lazywait_create_attempt`, `claim_lazywait_sync_batch`,
  `claim/finalize/release/validate_pos_sync_notification*`,
  `record_lazywait_sync`, `reap_stale_lazywait_syncs`, `pos_sync_status_matches`,
  `confirm_order_payment`) are closed to both `anon` and `authenticated`;
  `set/clear_lazywait_mapping`, `lazywait_mapping_status`,
  `list_pos_confirmation_required`, `lazywait_requeue_eligibility` and
  `lazywait_pos_ref_is_usable` are executable by `authenticated` only. No suite
  in this package asserts these grants; they run as the superuser.
- The lock-order claim at `lazywait_fencing_test.sql:217-224` matches the
  effective bodies: `claim_pos_sync_notification` and
  `validate_pos_sync_notification_before_send` lock `orders` FOR UPDATE, then
  the `notification_log` row FOR UPDATE; finalize and release update only
  `notification_log`; `begin_lazywait_create_attempt` locks only `orders`.
