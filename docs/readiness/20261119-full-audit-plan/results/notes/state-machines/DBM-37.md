# State machines: DBM-37

## POS sync state (`orders.lazywait_sync_state`), transitions added or guarded

From `supabase/migrations/20261015120000_cancelled_order_followups.sql`.

| From                                                         | To                                                                                                                                                                                                                       | Made by                                                                   | Guard                                                                                                                                                                                                                                         | Lock                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `syncing`, no ref, no attempt marker, `status = 'cancelled'` | `blocked` / `sync_blocked_reason = 'order_cancelled'`, `sync_last_error = 'order_cancelled_before_send'`, `sync_next_attempt_at = null`, `sync_status = 'failed'`; one `skipped` log row; gate answers `order_cancelled` | `begin_lazywait_create_attempt` (service role, called by `lazywait-sync`) | after the ref check (ref present -> `already_synced` / `ref_present_unverified`), the `syncing` check (-> `invalid_state`), and the marker check (same token -> `ready_to_send`, other token -> `invalid_state`); before both deadline checks | `select … for update` on the order row |
| `syncing`, not cancelled                                     | unchanged state, marker + token stamped, `ready_to_send`                                                                                                                                                                 | same                                                                      | as before                                                                                                                                                                                                                                     | same                                   |
| any state, `status = 'cancelled'`                            | no change; P0001 `order_cancelled: …`                                                                                                                                                                                    | `requeue_lazywait_order` (authenticated, `is_admin()` first)              | after admin gate and row lock, before `lazywait_requeue_eligibility`                                                                                                                                                                          | `for update`                           |

Exits from `blocked` / `order_cancelled`: none automatic. The customer resend
(`request_customer_pos_resend`) refuses `status = 'cancelled'` before its
eligibility; the admin Retry refuses it; the reaper does not touch `blocked`;
the claims skip cancelled orders (since `20261012120000`). It is a terminal
parked state by design. `pos_confirmation_channel_active` still returns true
for it (only `delivery_schema_unconfirmed` is excluded), so `order_refund_due`
could in principle consider it, but only with retry count at the limit, which
a cancelled parked order does not reach through this path.

Residual window, not a defect of this file: a cancellation that commits after
the gate answered `ready_to_send` (marker stamped) is still sent; the gate is
the last database check before the POST.

## Data-subject export

`export_my_data()` is read-only; it writes no state.
