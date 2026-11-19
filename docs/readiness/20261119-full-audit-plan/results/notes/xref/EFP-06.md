# Cross-references from EFP-06

- `lazywait-sync/index.ts:236-249` and `:526-546` (EFL): the only caller of `posIsPaidFlag`, `posOrderPayments` and
  `posWarnings`. The captured-payment read filters `status = 'paid'`; a 400 with `order_payments` attached is re-sent
  once without it, every other 4xx is terminal (`_shared/lazywait.ts:351`).
- `lazywait-sync/index.ts:565`: `posWarnings` output goes into `p_response` of `record_lazywait_sync`, so into the
  sync log. See F-EFP-06-002 for what it leaves unmasked.
- `payment-test-config/index.ts:174-201` (EFP-07): `verify_order` is a third path to a paid `payment_records` row,
  not named in `posPaidFlag.ts:38-41` (F-EFP-06-003).
- `paymentWiring.test.ts` reads, besides the payment functions: `supabase/config.toml`,
  the `moyasar_only_payments` migration of 2026-10-03 (the minimum-total and `confirm_order_payment` texts),
  `apps/mobile/src/features/checkout/CheckoutScreen.tsx` and `apps/mobile/src/services/api.ts`. A change to any of
  them can fail this suite.
- `payment-verify` reaches `finalize_checkout_session` (`moyasarVerify.ts:392`), which writes `checkout_sessions`;
  the "never writes the session" cases at `paymentWiring.test.ts:961`, `:1033` check direct updates only
  (F-EFP-06-005).
