# State machines: DBM-39

## Refund state (`orders.refund_state`), as of `20261018120000`

Transitions permitted by `enforce_refund_state_transition` (fires only on
`UPDATE OF refund_state`, so a trigger-made change is not checked by it):
none → pending; pending → processing | failed; processing → refunded | failed |
pending; failed → processing | pending. `refunded` is terminal.

Enrolment (none → pending), both made inside the BEFORE trigger
`set_order_refund_enrollment`, under the row lock the writing UPDATE holds:

| Case | Condition | Writer that can cause it | Reason recorded by `open_order_refund_record` |
| --- | --- | --- | --- |
| POS failure (unchanged) | `status <> 'cancelled'` and `order_refund_due(…)` (paid, total > 0, `refund_state` none, no ref, no attempt marker, dead_letter/blocked, retries at the limit) | POS sync functions (service role), customer resend path | `pos_delivery_failed_after_customer_retries` |
| Cancelled paid card order (new) | UPDATE; new row cancelled and paid; old row not both; `payment_method = 'online'`; `total > 0`; `refund_state` none; a `paid` payment record exists | `admin_set_order_status` (the only function that sets `status = 'cancelled'`; `is_admin()`, AAL2), or `confirm_order_payment` (service role) confirming a capture onto an order already cancelled | `order_cancelled` |

Never enrolled: an order inserted cancelled; any later write to a cancelled
paid order (no backfill); a cash, unpaid, comped (total 0) or no-paid-record
order; an order whose `refund_state` is not `none` (an order already refunding
keeps its one refund and reason). Duplicate rows are excluded by
`refund_state`, `order_refunds_idem_uq` (idempotency key
`refund_<order id hex>`) and `order_refunds_one_active_uq` (one
pending/processing/succeeded row per order).

Exit from `failed` for a cancellation refund: only the worker's back-off on the
`order_refunds` row (`20261016120000`); neither enrolment branch re-enrols a
cancelled order whose `refund_state` is `failed`.

Concurrency: `admin_set_order_status` and `confirm_order_payment` both take
`select … for update` on the order row, so cancel and capture serialize; in
either order exactly one refund is opened (cases 1 and 10 of
`refund_cancelled_paid_orders_test.sql`).
