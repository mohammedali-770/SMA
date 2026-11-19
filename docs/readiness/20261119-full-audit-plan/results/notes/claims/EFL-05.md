# Claims checked in EFL-05

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| A Lazywait failure "is retried with backoff" | `lazywait-sync/index.ts:20-21` | false | `failed` is inert since the 2026-08-13 migration `…_manual_only_pos_resend`; local clone: next attempt nulled, not claimable (F-EFL-05-003) |
| The 429 branch is a "Bounded auto-retry" that tells the customer "we're retrying" | `lazywait-sync/index.ts:603`, `:635` | false | event rewritten to `pos_failed` by `normalize_manual_pos_sync_notification` (F-EFL-05-003) |
| A cash order stuck in `syncing` is invisible to the watchdog | `lazywait-sync/index.ts:130-133` | false | R12 `UNPAID_ORDER_NOT_SYNCED` covers `syncing` and `blocked` |
| The two claim RPCs carry identical predicates apart from id filter and ordering | `lazywait-sync/index.ts:168-171` | true | chain definitions: both `pending`, `status <> 'cancelled'`, due, deadline, `skip locked` |
| No Create Order may begin after the deadline | `lazywait-sync/index.ts:392-393` | partly | holds for the first POST; not re-checked before the 400 resend (F-EFL-05-004) |
| A 400 resend fires only on 400 and drops only `order_payments` | `lazywait-sync/index.ts:526-551` | true | `:545-547`; `lazywaitOrderPayments.test.ts` pins non-400 not retried |
| `is_paid` is passed only for a server-confirmed payment | `lazywait-sync/index.ts:325-328` | true | `posPaidFlag.ts:48-54` |
| Unknown webhook events are handled differently from known ones | `lazywait-webhook/index.ts:12-13`, `:108` | false | the event header is only logged (F-EFL-05-005) |
| A 503 on a missing webhook secret keeps the event in Lazywait's retry queue | `lazywait-webhook/index.ts:53-56` | unknown | vendor retry behaviour is not in `docs/integrations/Lazywait_API_Reference.md` |
| The kicked order id is server-derived | `order-intake/index.ts:378-380` | true | `:327`, `:382`; `orderIntakeSyncWiring.test.ts` pins it |
| An aborted kick does not stop the worker | `order-intake/index.ts:125-127` | unknown | a platform behaviour observed on one order; not verifiable locally |
| Lifecycle table: retryable failure maps to `pos_retrying` "do not reorder" | `order-intake/index.ts:406-409` | stale | copy changed (`push-dispatch/index.ts:142-150`) and the event becomes `pos_failed` (F-EFL-05-003) |
| Catalog token never returned; only non-secret data | `lazywait-catalog/index.ts:14-16` | true | response carries counts and `safeErr` messages only |
