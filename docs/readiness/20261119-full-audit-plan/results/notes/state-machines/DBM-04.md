# State machines from DBM-04

## checkout_sessions.status (20260712160000:31-32, CHECK)

States: `pending_payment` (initial), `consumed`, `expired`, `cancelled`.

| From | To | Where | Who | Lock |
| --- | --- | --- | --- | --- |
| (none) | pending_payment | `begin_checkout_session` insert (20260712170000:182) | authenticated customer, via definer RPC | none needed (insert; partial unique index on idempotency key) |
| pending_payment | consumed | `begin_checkout_session` zero-total branch (20260712170000:196-204) | same call | same transaction |
| pending_payment | expired | `begin_checkout_session` up-front sweep of the caller's stale rows (20260712170000:160-162) | the customer's own call | row update, no explicit lock |
| pending_payment | expired | `tap_begin_session_attempt` (20260712170000:247-249) | service role | `for update`; **write is rolled back by the RAISE that follows** (F-DBM-04-009) |
| pending_payment or expired | consumed | `finalize_checkout_session` (20260712170000:344, 384-386) | service role | `for update` on the session row |
| any | cancelled | not set by this package (later Edge Function and RPCs) | - | - |
| any | (deleted) | `anonymize_account_data` (20260715120000:270) and profile cascade | service role | none; deletes sessions in every state, including `expired` sessions finalize would still accept (F-DBM-04-003) |

No exit from `consumed` and `cancelled` (terminal). `expired` is not terminal:
finalize still accepts it.

## account_deletion_requests.status (20260715120000:45-55)

States: `queued`, `waiting_for_active_order`, `waiting_for_financial_process`,
`processing`, `completed`, `retry_scheduled`, `manual_review`, `failed`.

| From | To | Where | Who |
| --- | --- | --- | --- |
| (none) | queued | `create_account_deletion_request` (:151-157), idempotent on the one-active unique index | service role after OTP/reauth |
| queued, retry_scheduled, waiting_*, processing (lease expired) | processing | `claim_due_account_deletions` (:191-219), `for update skip locked`, fresh `lock_token` | service role (cron-driven processor) |
| processing | waiting_*, manual_review, retry_scheduled, completed, failed | Edge Function `account-delete-process` with fencing token (outside this package) | service role |

Observations: `manual_review` is not claimable (exit only by staff
resolution, later migrations). A `processing` row whose run died is reclaimed
without spending the attempt budget (F-DBM-04-010). `completed` and `failed`
drop out of the one-active index, so a new request can be created after either.

## Account-deletion lock (20260715130000)

While any request is in an active state, BEFORE INSERT on `orders` (except
`payment_status = 'paid'`), `checkout_sessions`, `addresses`, `push_devices`
raises `Account deletion in progress.` Comped `place_order` inserts are `paid`
and pass (F-DBM-04-004).

## notification_log.send_status (20260714090000:78-79)

`processing` (insert-first claim, unique per order and status) -> `sent` |
`no_targets` (terminal) | `failed` (reclaimable by push-dispatch). Transitions
are made by the Edge Function, outside this package.
