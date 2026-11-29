# WAV-04 cross-references

Client call to server object, as found in the Live Orders view package (pinned tree).

| Client | Calls | Server object | Gate |
| --- | --- | --- | --- |
| `OrdersRequiringVerificationCard.tsx:41` via `api.ts:1007-1011` | RPC `list_pos_confirmation_required(p_limit)` | `20260721120000_lazywait_confirmation_lifecycle.sql:1082-1121` (not redefined later) | `is_admin()` at `:1093` |
| `PaymentsNeedingAttentionCard.tsx:89` via `api.ts:715-719` | RPC `list_payments_needing_attention(p_limit)` | `20261013120000_payment_refund_visibility.sql:2295-2310`; core `payments_needing_attention_internal` `:2171-2290` | `is_admin()` at `:2303` |
| `PaymentDetails.tsx:49` via `api.ts:721-729` | table read `payment_records` (safe columns, newest one) | policy `payment_records_staff_read` (`20260707121300_payments_and_sync.sql:42-43`) | staff RLS |
| `PaymentDetails.tsx:81` via `api.ts:677-678` | function `payment-test-config` action `verify_order` | `supabase/functions/payment-test-config/index.ts:71,174` | `is_admin` rpc (role and AAL2) |

Mirror pairs checked:

- `verifyReasonKey` (`ordersView.ts:202-210`) against the producers of `orders.pos_confirmation_reason`: `_shared/lazywait.ts:330,342,347` and `lazywait-sync/index.ts:463,652,691`, plus the migration fallbacks `missing_ref` and `connection`. Every produced value is mapped.
- `attentionReasonKey` (`paymentsAttentionView.ts:54-91`) against `_shared/moyasarRefund.ts` failure codes, including the templates `http_${status}`, `refund_${status}` and `payment_${status}`, and `lease_expired` from `20260729090000_payment_refund_scheduler.sql:153`. Unknown values fall back to Other with the code shown.
- `syncTone` (`ordersView.ts:95-110`) against the `orders_lazywait_sync_state_check` list (nine states, `20260721120000:62-64`): `awaiting_payment` and `confirmation_required` fall to the warning default.

For the `ModalShell.tsx` package: two `ModalShell` instances open at once each add and remove `inert` on `#root` unconditionally (`ModalShell.tsx:105-116`), and both register a document Escape listener (`:141-150`). Whether any screen stacks two shells was not checked here.
