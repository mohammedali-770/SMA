# Cross-references from EFP-03

- **F-EFP-03-001, for EFP-04 (`moyasarVerify.ts`), EFP-07 (`payment-verify`) and X03.** `closedInvoiceOutcome` writes off `initiated` and `authorized` payments on an expired or cancelled invoice. Two callers act on that verdict:
  - `verifyMoyasarAttempt` (`moyasarVerify.ts:592-601`) closes the attempt and answers a terminal `expired`;
  - the abandon path (`payment-verify/index.ts:210-217`) treats a cancel as confirmed while a payment is in flight.

  Neither `validateAndConfirmMoyasarPayment` nor `finalize_checkout_session` (`…_checkout_sessions_hardening.sql`, session status `pending_payment` or `expired` accepted) refuses a later settlement. Check whether payment-webhook then makes a second order next to whatever the app placed after the terminal answer. Moyasar open question 13 (`docs/integrations/Moyasar_API_Reference.md:685-687`) decides whether this is reachable. F-EFP-02-002 is the test side.
- **F-EFP-03-002, for the payment-verify, payment-webhook and payment-refund packages.** `resolveMoyasarConfig` returns `secretKey` and `webhookSecret` on every refusal. Call sites that gate on `.secretKey` rather than `.ok`:
  - `payment-verify/index.ts:209`, `:276`, `:345` and `:364`;
  - `payment-webhook/index.ts:191`;
  - `payment-webhook/index.ts:110` checks `m.webhookSecret`.

  Call sites that gate on `.ok`: `payment-initiate/index.ts:335` and `payment-refund/index.ts:172`. Each function's matrix row should say which gate it uses.
- **For EFP-04 or whoever owns `moyasarVerify.ts`.** Under a stale attempt copy and a second paid row on the order, `validateAndConfirmMoyasarPayment` returns `duplicate_payment` for the payment that paid the order (probe in F-EFP-03-004). The state is unreachable through `confirm_order_payment`. There is no unique index on one paid row per order: the only `payment_records` unique indexes are `provider_ref`, `one_active` and `one_active_session`.
- **Mirrors.** `src/lib/moyasarAdminTest.ts:111-128` mirrors `currencyExponent`. The parity test is `src/lib/moyasarAdminTest.test.ts:174`. Four copies of `timingSafeEqual` exist: `authHook.ts:58`, `lazywait.ts:1049`, `whatsapp.ts:156` and `moyasar.ts:159` (F-EFP-03-006).
- **`isAdminTestInvoice`.** It is applied to the webhook's PAYMENT (`payment-webhook/index.ts:147`) and to an admin-test invoice in payment-test-config (`:299`). The webhook's own comment says the real barrier is the absence of a `payment_records` row (F-EFP-03-003).
