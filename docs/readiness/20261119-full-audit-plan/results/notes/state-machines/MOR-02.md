# MOR-02 state machines

## Customer order state (client)

`orderConfirmationState` (`apps/mobile/src/features/orders/orderConfirmation.ts:205-216`):

1. `status = 'cancelled'`: refund `refunded` → `cancelled_refunded`; `failed`
   → `cancelled_refund_failed`; `pending`/`processing` →
   `cancelled_refund_pending`; anything else → `order_cancelled`.
2. Otherwise `deriveCustomerOrderState` (`:68-126`), which matches
   `public.customer_order_state` (`20260828090000…`) clause for clause:
   refund failed / refunded / pending-or-processing → `final_failure_*`;
   online and not paid → `payment_pending`; channel inactive (null,
   `skipped`, or `blocked` + `delivery_schema_unconfirmed`) →
   `accepted_no_pos_channel[_unpaid]`; `synced` + usable ref →
   `confirmed_by_branch`; `confirmation_required`, `synced`, or any ref →
   `verifying_with_branch`; `syncing` → `sending_to_branch`; marker present →
   `verifying_with_branch`; `pending`/`awaiting_payment` →
   `sending_to_branch`; retries below 3 → `[unpaid_]branch_failed_retry_available`;
   else `final_failure_refund_pending` / `unpaid_final_failure`.

Only the two `*_retry_available` states set `canResend`; only
`confirmed_by_branch` sets `success`; `sending_to_branch` is shown as the
waiting window (`receiptGate.ts`). Sixteen states in total; the test suite's
`ALL` list covers thirteen (F-MOR-02-003).

## Loyalty earn display (client)

`loyaltyEarnState` (`loyaltyEarnState.ts:39-50`): points ≤ 0 or cancelled →
`forfeited`; not delivered → `pending`; delivered and method not online →
`credited`; delivered online → `credited` if paid now, else `pending`. The
server decides once at the delivered transition (F-MOR-02-001).
