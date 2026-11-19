# State machines: DBM-20

## POS sync state (`orders.lazywait_sync_state`), as these files define it

| From | To | Where | Who | Lock |
| --- | --- | --- | --- | --- |
| (insert) | `awaiting_payment` | `set_lazywait_initial_sync`, 20260827120000:56-59: online and not paid, any order type | BEFORE INSERT trigger | row being inserted |
| (insert) | `pending` (`sync_next_attempt_at = now()`) | 20260827120000:60-64: cash, or already paid, pickup **and delivery** since this file | BEFORE INSERT trigger | row being inserted |
| `awaiting_payment` | `pending` | `confirm_order_payment`, 20260827120000:250-253 (superseded by 20261003120000) | service_role | `for update` at :222 |
| `failed`, `blocked`, `dead_letter`, `skipped` | `pending` | `requeue_lazywait_order`, 20260827120000:179-187 (superseded by 20261015120000), only when `lazywait_requeue_eligibility` answers `requeued` | admin at AAL2 | `for update` at :156 |

`blocked` with `sync_blocked_reason = 'delivery_schema_unconfirmed'` has no
exit by design. Eligibility refuses it by name (20260827120000:123), and the
watchdog excludes it from R1 (20260827130000:166). The reason can no longer be
produced: the trigger no longer sets it. The four historical rows named in
20260827130000:30 are the whole population.

The cancelled-order gap in both transitions above is F-DBM-20-005.

## Checkout session (`checkout_sessions.status`), zero-total path

| From | To | Where |
| --- | --- | --- |
| `pending_payment` (past `expires_at`) | `expired` | 20260826110000:74-76, the caller's own sessions only |
| (insert) | `pending_payment` | 20260826110000:109-121 |
| `pending_payment` | `consumed`, with `order_id` | 20260826110000:176-179, same transaction, total 0 or less |
| `pending_payment` (loser of a race) | deleted | 20260826110000:172 |

A session with `order_id` set is returned as-is to any retry with its key
(:93). The concurrent path was exercised locally (F-DBM-20-010).

## Comp membership

| From | To | Where | Who |
| --- | --- | --- | --- |
| none | pending row (`phone_e164`, `profile_id` null) or bound row | `admin_set_comp_member`, 20260827100000:380-383 | admin at AAL2 |
| pending | bound (`profile_id` set) | `claim_comp_membership`, :172-175, from `handle_new_user` (only if already confirmed), `on_auth_user_phone_confirmed` (null to not-null only), and `mark_phone_verified` (service_role) | Auth trigger or service_role |
| active and inactive | toggled | :387-394, refuses a no-op (:372-378), writes audit (:397-399) | admin at AAL2 |
| any | deleted | `anonymize_account_data`, 20260827110000:88 and :104-106 | service_role |

There is no transition that unbinds a row when the account's phone changes
(F-DBM-20-007).
