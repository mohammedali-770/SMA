# State machines described by DOC-14 (`docs/PAYMENTS.md`)

Transitions as the document states them, with the code or migration that was read for each. Cross-package ends (order lifecycle, POS sync) are the concern of the order-lifecycle audit.

## Payment attempt (`payment_records`, one open attempt per checkout session)

- opened by `begin_session_attempt` or `begin_payment_attempt` (`initiated`), invoice id stored after the Moyasar create.
- a declined or failed payment does not close it; only a closed invoice (`expired`, `canceled`) or the attempt's own expiry does (188-198; `moyasar.ts` `closedInvoiceOutcome`).
- confirmed only on `paid` or `captured` with the binding matching (150-156), then `finalize_checkout_session` (session flow) or `confirm_order_payment` (order flow).
- a second paying payment for one checkout becomes `failed` with `failure_code = 'duplicate_payment'` (1197-1216).
- a TEST-mode attempt that reaches confirmation becomes `failed` with `test_mode_attempt` unless the testing switch is on (374-379; `moyasarVerify.ts:341-351`).
- abandon (541-569): `cancellable` invoice, cancel confirmed, then attempt `failed` with `invoice_canceled`; any other verdict refuses.

## Refund (`order_refunds`)

- enrolled by `set_order_refund_enrollment` on an order write: POS failure after three resends (`order_refund_due()`), or, after `20261018120000`, an order that becomes cancelled and paid (691-713).
- `pending` to `processing` by `claim_order_refund` (attempt counted at claim); `processing` back to `pending` with `next_attempt_at = now() + refund_retry_delay(attempts)`; to `succeeded` or `failed` by `finalize_order_refund`.
- cap: the tenth unsuccessful attempt becomes `failed` (`20261016120000:380-396`); alert R18 while pending and tried, R14 when failed (777-782, 760-766).
- first attempt posts directly; attempts after the first read the payment first (`payment-refund/index.ts:231-247`). A 4xx other than 429 is definitive `failed` (`moyasarRefund.ts:119-124`). This asymmetry is why a hand refund during the retry window ends differently from one before the first attempt (F-DOC-14-007).

## Customer checkout session as the app sees it (455-462)

`paid` clears and opens the receipt; `pending` is kept; `failed`, `cancelled`, `expired` are terminal and cleared; `refunded` is never sent (mapped to `failed`, `moyasar.ts:1137-1141`).
