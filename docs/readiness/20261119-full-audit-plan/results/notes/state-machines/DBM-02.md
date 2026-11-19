# State machines introduced in DBM-02

As defined by these files on 2026-07-08/09. Every transition below was
superseded later (see `results/notes/schema-state/DBM-02.md`); this records the
original shape for comparison with later packages.

## POS sync state (`orders.lazywait_sync_state`)

States (CHECK, `20260709140000_payment_methods.sql:45-47`): `pending`,
`syncing`, `synced`, `failed`, `blocked`, `dead_letter`, `skipped`,
`awaiting_payment`.

| From | To | Who | Where | Lock |
| --- | --- | --- | --- | --- |
| (insert) | `blocked` (delivery) / `awaiting_payment` (online, unpaid) / `pending` (otherwise, including NULL method) | BEFORE INSERT trigger | `20260709140000_payment_methods.sql:441-466` | row being inserted |
| existing `pending` | `skipped` | migration data write, once | `20260708130000_lazywait_integration.sql:62` | none |
| `pending`, `failed` (due) | `syncing` | service_role worker | `claim_lazywait_sync_batch`, `20260708130000:102-121` | `for update skip locked` |
| any | any value in `p_patch` | service_role worker | `record_lazywait_sync`, `20260708130000:132-176` | none; no from-state check |
| `syncing` (lease expired, ref) | `synced` | service_role worker | `reap_stale_lazywait_syncs` (a), `20260708140000:59-73` | update row lock |
| `syncing` (lease expired, no ref) | `failed` / `dead_letter` at the cap | service_role worker | reaper (b), `20260708140000:78-107` | update row lock |
| `failed`, `blocked`, `dead_letter`, `skipped` (not delivery) | `pending`, attempts reset to 0 | admin (`is_admin()`) | `requeue_lazywait_order`, `20260708140000:126-154` | update row lock |
| `awaiting_payment` (pickup) | `pending` | service_role (payment confirm) | `confirm_order_payment`, `20260709140000:421-432` | `for update` on the order |

No exit at the time: `blocked` for delivery (requeue excluded delivery until
`20260827120000`); `awaiting_payment` for an online order that is never paid
(no expiry in these files); `synced` is terminal.

## Payment status (`orders.payment_status`, `pending` | `paid`)

`pending` at insert (forced by `place_order`), `paid` only via
`confirm_order_payment` (service_role) in these files. Whether an admin can set
it through the orders RLS update policy was not checked here (X03).

## Coupon usage

`usage_count` +1 inside `place_order` after the order insert, conditional on
`usage_limit` from `20260708160000`; the coupon row lock serialises
concurrent redemptions.
