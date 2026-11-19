# Cross-references: DBM-35

- `place_customer_order` (effective here) is called by
  `supabase/functions/order-intake/index.ts:308-321` with
  `p_payment_method: body.paymentMethod ?? null`; the app sends `'cash'` on that
  path and routes online through `checkout.begin`
  (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:869-892`).
- `begin_payment_attempt` (effective here) is service-role only; its callers
  are the payment Edge Functions (payment-initiate order-first flow).
- The claims are used by `supabase/functions/lazywait-sync/index.ts` and
  `supabase/functions/order-intake/index.ts`. The claim-to-POST cancellation
  race left by this file is closed by `20261015120000` in
  `begin_lazywait_create_attempt` (F-DBM-35-004).
- A cancelled `pending`/`failed` order is dead-lettered by
  `reap_stale_lazywait_syncs` branch (d) with a `pos_failed` notification
  (F-DBM-35-002); push-dispatch suppresses it in source at
  `supabase/functions/push-dispatch/index.ts:610`. EFN/X04 should confirm.
- `set_order_refund_enrollment` is superseded by `20261018120000` (DBM-39).
- The split-line quantity bypass in the effective `place_customer_order` is
  F-DBM-33-001.
