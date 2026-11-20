# MCO-02 cross-references

- **Pending checkout slot is device-wide** (`features/checkout/pendingSession.ts:20`,
  `'sm.pendingCheckoutSession'`) and survives sign-out
  (`store/AuthProvider.tsx:149-157` clears nothing in AsyncStorage). For the
  auth/session package (MAU) and the payment-return route package: see
  F-MCO-02-001. `app/payment/return.tsx:64-65` persists any strict-UUID
  `session` from the deep link before any verify succeeds.
- **404 is a definite answer the client reads as transient.**
  `payment-verify/index.ts:108` and `payment-initiate/index.ts:69` answer 404
  for a session the caller's RLS hides; `services/api.ts:477-481` turns it into
  a thrown `Error`, and `recoverPendingSession` keeps the session
  (`pendingSession.ts:199-204`). For the payment Edge Function packages (EFP):
  whether a distinct status or code for "not yours / not found" should be
  returned.
- **Two terminal-status sets.** Client `TERMINAL_STATUSES`
  (`pendingSession.ts:90`: failed, cancelled, expired, refunded) and server
  `SESSION_TERMINAL_STATUSES` (`_shared/moyasar.ts:1144`: failed, cancelled,
  expired). No test compares them (F-MCO-02-002).
- **`decideLoyaltyRedemptionChange`** calls `computePreviewTotals`
  (`features/checkout/previewTotals.ts`, another package); its correctness
  rests on that function's parity with `compute_order_snapshot`
  (`previewParity.test.ts`).
- **`checkoutGuards.test.ts`** (another package) is the unit test for
  `decideQuantityChange`, `resolveBlockReason`, `appliedCouponSurvives`,
  `decideCompChange` and `decideLoyaltyChannelChange`; not read here.
- **`lastPaymentMethodStore`** has no direct test; call sites
  `CheckoutScreen.tsx:60`, `:230`, `:872`.
