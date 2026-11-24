# D2

## Scope and method

Independent read of the deployed or about-to-ship payment, POS-sync and checkout delta at default-branch tip fd97108, read from the code only. PR text, headers, comments and test names were not used as evidence. The earlier audit notes (`findings/EFP-0*.md`) were opened only to avoid duplicating an ID.

Read whole: `payment-initiate/index.ts`, `payment-webhook/index.ts`, `lazywait-sync/index.ts`, `_shared/moyasarVerify.ts`, `paymentTestCheckout.ts`, `posPaidFlag.ts`, `__fixtures__/paymentFakes.ts` (header, begin and confirm RPC models read; the rest skimmed), `CheckoutScreen.tsx`, `checkoutSessionKey.ts`, `pendingSession.ts`, `pendingSessionStore.ts`, `app/payment/return.tsx`, `lib/errors/userMessage.ts`.

Read as needed: `_shared/moyasar.ts` (binding, status mapping, config resolution, webhook envelope, duplicate helpers), `paymentSync.ts`, `secrets.ts`, `supabaseClient.ts`, `payment-verify/index.ts` (session path, abandon), `payment-test-config` (verify_order), `lazywait.ts` (classifier, payload), `services/api.ts` (payments, checkout), `reportFailure.ts`, `i18n/strings.ts` (key existence), `previewTotals.ts` (head), and the SQL bodies of `confirm_order_payment` (20261003120000), `finalize_checkout_session` (20260712170000) and `begin_checkout_session` (20261020120000).

Enumerated: every caller of `validateAndConfirmMoyasarPayment`, `verifyMoyasarAttempt`, `confirm_order_payment` and `finalize_checkout_session` in `supabase/functions` (webhook, payment-verify x3, payment-test-config verify_order; nothing else confirms a payment). Every server `messageKey` the payment functions can emit, checked against `strings.ts` in both languages. Every `runOnlinePayment` call site in the checkout screen.

Verdicts on the brief's questions:

- TEST-mode payment for a customer not on the allowlist, at initiate: no path found. Both flows ask for the owner's `customer_id` with the service-role client and refuse unless the switch is exactly `'true'` and the id is a listed UUID. The check runs against the configured mode before `begin_*_attempt` and against the stored attempt mode after it. An attempt with `mode` null or anything other than `test` or `live` is refused.
- At confirmation: no path found. The guard sits inside the one block that confirms, so the webhook, payment-verify and the admin re-verify all pass through it. It reads the owner again, and an unreadable owner refuses. The retrieval key follows the attempt's stored mode, so a payment cannot be fetched under the other mode's key. Two asymmetries with initiate are filed (F-D2-004).
- Fail open: none in the TEST guard, the binding, the ownership gate or the webhook token check. The one error path that degrades in the wrong direction for money is the paid-flag lookup in `lazywait-sync` (F-D2-001).
- Replay, forgery, race: a forged webhook needs the bearer token and then only causes a re-fetch. Two confirmations of the same payment converge (stamp read-back, then `confirm_order_payment` returns early on a paid row of the same ref, under the order row lock). Two different payments on one order or session: the second is recorded as a duplicate. Amount, currency and invoice are bound in `checkPaymentBinding` and again in SQL (`p_amount` against order or session total). No double-paid path found. One standing weakness in the answer to a failed confirm RPC is carried (F-D2-002).
- `posIsPaidFlag`: it cannot say paid for an unpaid, cash, comped or refunded order. The reverse (a paid card order sent as unpaid) is reachable on a failed read (F-D2-001).
- Checkout key and total check: the key covers exactly the seven inputs the server fingerprints, built from the same expressions that feed `orderInput`, so a retry finds its session and any change gets a new one. The UUID version and variant nibbles land on the right characters. `sessionTotalMatchesShown` compares to the halala and treats an unreadable total as a refusal. No bypass found; the resume-on-mount path opens the payment page without a total check, which is by design (no new choices are on screen).
- Customer-facing messages: every error shown goes through `failureMessage` or a fixed `t(key)`, so no server or provider text reaches the screen. The `reason` values `test_mode` and `amount_below_minimum` arrive as `{status:'disabled'}` and are handled by status, not by `userMessage`; all other server refusals fall to a generic key. Every `pay*` key the server can emit exists in both languages. The three order-refusal regexes added for `checkout_session_mismatch` and held points match the server's actual sentences.

## Files / objects covered

| File | Verdict |
| --- | --- |
| `supabase/functions/payment-initiate/index.ts` | TEST guard is correct and fails closed in both flows; single-invoice persist is guarded on `provider_checkout_ref is null` throughout; no finding of its own. |
| `supabase/functions/payment-webhook/index.ts` | Token gate, mode-keyed retrieval and sibling-invoice adoption behave as described; carries the acknowledged-failure weakness (F-D2-002). |
| `supabase/functions/lazywait-sync/index.ts` | Paid flag only on online and paid with a paid record; a failed lookup sends the order unpaid (F-D2-001); a 400 retry drops the TEST label (F-D2-003). |
| `supabase/functions/_shared/moyasarVerify.ts` | Confirmation guard correct; stamp, read-back and duplicate recording hold under replay and race; finalize and confirm failures answered as terminal (F-D2-002); confirm lacks the configured-mode condition (F-D2-004). |
| `supabase/functions/_shared/paymentTestCheckout.ts` | Exact-string switch, UUID-only allowlist, env read on every call, any throw gives false. Correct. |
| `supabase/functions/_shared/posPaidFlag.ts` | `posIsPaidFlag`, `posOrderPayments`, `posWarnings` correct for their stated inputs; the unpaid-on-failure direction is the issue (F-D2-001). |
| `supabase/functions/_shared/__fixtures__/paymentFakes.ts` | Faithful to the SQL for confirm, finalize and the attempt reuse rules that were compared; test-only, nothing deployed. |
| `apps/mobile/src/features/checkout/CheckoutScreen.tsx` | Key and total check wired at both session-opening call sites; every error path localized; minor loss of two specific sentences (F-D2-007). |
| `apps/mobile/src/features/checkout/checkoutSessionKey.ts` | Matches the server fingerprint inputs one for one; valid UUID shape; correct. |
| `apps/mobile/src/features/checkout/pendingSession.ts` | Recovery, abandon and refusal logic consistent with the server answers; the gone-session test matches the server string exactly. |
| `apps/mobile/src/features/checkout/pendingSessionStore.ts` | Keys preserved only for the same session; never throws. Correct. |
| `apps/mobile/src/app/payment/return.tsx` | Session link no longer displaces a pending pointer; the legacy `order` link is still unguarded (F-D2-005). |
| `apps/mobile/src/lib/errors/userMessage.ts` | Classifier covers the new refusals; a broad `5xx` pattern can misread a number (F-D2-006). |

## Findings

### F-D2-001  A card-paid order is sent to the POS as unpaid when the payment lookup fails, and nothing corrects it afterwards

- Severity: medium
- Where: `supabase/functions/lazywait-sync/index.ts:236-252`, `supabase/functions/_shared/posPaidFlag.ts:113-120`
- Effective: yes (reachable on any failed read of `payment_records`; probability is low)
- What is wrong: the fourth read in the pre-send `Promise.all` is the captured-payment lookup. Its error is turned into `lookupFailed`, and `posIsPaidFlag` answers `undefined` for it, so the ticket is created with no `is_paid` and no `order_payments`. The comment calls "shown unpaid" the safe direction. For a card order that has already been charged it is not: the ticket carries no other sign that the customer paid (the only payment text in the payload builder is the comp label), the total is printed, and Create Order has no idempotency key, so the worker never resends. The separate update-online-payment call that could have fixed it afterwards was removed on 2026-11-19. The claim has already moved the order to `syncing`, so a read error does not defer the send; it commits the unpaid ticket.
- Evidence: `order.payment_method === 'online' && order.payment_status === 'paid' ? admin.from('payment_records').select(...)...` then `posIsPaidFlag(order, { rows: ..., lookupFailed: Boolean(capturedPaymentRead.error) })` and `if (capturedPayment.lookupFailed || !(capturedPayment.rows > 0)) return undefined;`. The neighbouring reads in the same `Promise.all` show the pattern: the `items` error is ignored (`{ data: items }`), which turns a transient failure into `no_items` and a terminal `blocked`.
- Impact: a paid customer's delivery or pickup ticket reads as owing the full total, and the branch or driver may ask for money again. The app and console still show the order as paid, so staff can catch it, but nothing on the POS side does.
- Confidence: confirmed (code); likelihood of the triggering read failure not measured
- Suggested fix: when the order row says online and paid and the lookup errored, defer the send (release the claim to retry within the deadline) instead of sending unpaid. Treat `rows === 0` on a positive-total paid online order the same way. Check the errors of the `items` and `branch` reads in the same call for the same reason.

### F-D2-002  A failed `finalize_checkout_session` or `confirm_order_payment` on a genuine paid payment is answered as a terminal failure and acknowledged to Moyasar (still present; same defect as F-EFP-04-001)

- Severity: high
- Where: `supabase/functions/_shared/moyasarVerify.ts:426-435` and `:510-516`; `supabase/functions/payment-webhook/index.ts:249-254`
- Effective: yes (when either RPC errors on a payment that is genuinely paid)
- What is wrong: after the binding passes and the payment is stamped, an RPC error returns `{ outcome: 'failed', reason: 'finalize_failed' | 'confirm_failed' }`. The webhook retries only for `stamp_failed` and `readback_failed`, so this answer is a 200 and Moyasar stops redelivering. `payment-verify` maps `failed` to a terminal status, and the app clears its saved session on a terminal status, so the customer's own retry path is dropped too. The RPC error is the same class of event as the stamp and read-back failures that were made retryable (a transient database error), so the distinction has no basis.
- Evidence: `return { outcome: 'failed', paid: false, reason: 'finalize_failed' };` against `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') { return json({ status: 'retry', ... }, 503); }`. In the app `TERMINAL_STATUSES = new Set(['failed', 'cancelled', 'expired', 'refunded'])` and `decidePendingAction` clears on those.
- Impact: money captured, no order, no redelivery and no resumable checkout on the device. Recovery needs an admin re-verify or a later verify from a session pointer that is already gone.
- Confidence: confirmed (code); unchanged by the fixes in the delta
- Suggested fix: answer `pending` (503 on the webhook) for an RPC error whose cause is not a business refusal; keep a terminal answer only for the named refusals (amount mismatch, session not payable).

### F-D2-003  A TEST payment loses its "TEST - " marker when the POS refuses the payment line, while the ticket stays marked paid

- Severity: low
- Where: `supabase/functions/lazywait-sync/index.ts:514-525`, `supabase/functions/_shared/posPaidFlag.ts:199-201`
- Effective: unknown (needs the allowlist switch on, a listed customer paying with a test card, and a 400 from the POS for the payment line)
- What is wrong: the only marker that a ticket was paid with a test card is the prefix on `order_payments[].names`. The 400 retry deletes `order_payments` and re-sends the same payload, which still carries `is_paid: true` from the first build. The retried ticket is then an ordinary paid ticket with no payment line and no test marker.
- Evidence: `delete built.payload.order_payments;` followed by a second `lazywaitFetch` on the same `built.payload`; `is_paid` is set from `isPaid: posIsPaid` in `buildCreateOrderPayload` and is not touched.
- Impact: a kitchen can prepare food for an order whose payment moved no money with nothing on the ticket saying so. Limited to allowlisted testers.
- Confidence: confirmed (code)
- Suggested fix: on the retry, keep the test marker somewhere that survives the drop (the order note line), or send the retry without `is_paid` for a test-mode record.

### F-D2-004  Confirmation of a TEST attempt does not require the gateway to still be in TEST mode, unlike initiate

- Severity: low
- Where: `supabase/functions/_shared/moyasarVerify.ts:364-377` against `supabase/functions/payment-initiate/index.ts:437-439`
- Effective: no today (needs the switch left on after go-live and a listed customer holding an open test invoice)
- What is wrong: `testAttemptAllowed` requires `configuredMode === 'test'` so that a leftover test attempt cannot be handed out on a live gateway. The confirmation guard checks the switch and the owner but not the configured mode, so an invoice already handed out stays confirmable. The window is bounded by the invoice life (the expiry is clamped to at most 60 minutes) and by the listed customers. Related: the admin re-verify message for a refused attempt says a test payment "never" confirms a customer order, which is no longer true for listed customers.
- Evidence: `if (!(attempt.mode === 'test' && allowTestModeCheckout(owner)))` with no configured-mode term.
- Impact: a leftover env switch at go-live would keep the tester path open for up to an hour after the flip. The switch is documented as must-be-unset.
- Confidence: confirmed (code)
- Suggested fix: pass the configured mode into the confirmation guard, or have the release checklist assert the switch is unset (the existing text already does).

### F-D2-005  The legacy `order` return link still clears the cart and routes with no check

- Severity: low
- Where: `apps/mobile/src/app/payment/return.tsx:377-380`
- Effective: yes (any page or app that opens the custom-scheme link with any well-formed UUID)
- What is wrong: the 2026-11-24 fix guarded the `session` parameter so a link cannot displace a pending pointer. The `order` parameter, which the file itself says no shipped build uses, still runs `cart.clear()` and `router.replace('/receipt/<id>')` before anything is verified. The comment says the order "already exists server-side", but nothing here checks that or that it is the caller's.
- Evidence: `const orderId = uuidParam(params.order); if (orderId) { cart.clear(); router.replace(`/receipt/${orderId}`); return; }`
- Impact: a hostile link empties a customer's cart, including one with a card payment about to be retried, and lands on a receipt screen that cannot load.
- Confidence: confirmed (code); iOS or Android may prompt before opening the app, which was not checked
- Suggested fix: drop the branch (nothing calls it), or verify the order through the user's own read before clearing.

### F-D2-006  `describeFailure` reads any three-digit number starting with 5 as a server fault

- Severity: info
- Where: `apps/mobile/src/lib/errors/userMessage.ts:134-137`
- Effective: yes
- What is wrong: `/\b5\d\d\b/` runs before the generic fallback, so a server sentence that contains an amount or a count such as 500 or 512 is shown with the server-fault copy instead of the generic copy. The order refusals are tested earlier and are not affected.
- Evidence: the `kind` chain places `server` ahead of `unknown` with that pattern.
- Impact: wrong, but harmless, wording for a rare sentence.
- Confidence: confirmed (code)
- Suggested fix: anchor the pattern to an HTTP status context ("status 5xx") or drop it.

### F-D2-007  Two deliberate customer sentences thrown in `placeOrder` are replaced by the generic message

- Severity: info
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:~850-860` (the `throw new Error(pick(...))` for a missing delivery location or landmark)
- Effective: no (the footer block reasons disable the button before this can run)
- What is wrong: both sentences are thrown as `Error`, caught by the shared `catch`, and passed through `failureMessage`, which does not recognise them and returns `somethingWentWrong`.
- Evidence: `if (!saved) throw new Error(pick('No delivery location is selected', ...))` and `setError(failureMessage(e, t, { subsystem: 'checkout', op: 'place_order' }))`.
- Impact: none today; if the gating ever lets the case through the customer loses the specific instruction.
- Confidence: confirmed (code)
- Suggested fix: set the message directly instead of throwing it.

## Not covered

- Live state: whether `PAYMENT_ALLOW_TEST_CHECKOUT` and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` are set in Production, the live gateway mode, and whether `lazywait-sync` and the payment functions deployed match this tip. Not checked, no production reads.
- Whether the POS accepts the `order_payments` line (the 400 retry's trigger rate) and whether the platform prompts on custom-scheme links; both need the live system or a device.
- `payment-verify` and `payment-test-config` were read only along the paths that reach the confirmation guard; their own auth, abandon and invoice-creation code was not audited line by line.
- `_shared/moyasar.ts` (1 186 lines) and `lazywait.ts` were read for the parts the delta depends on, not whole. `paymentFakes.ts` was compared with the SQL for the RPCs the payment suites use, not for the refund queue models.
- `previewTotals.ts` parity with the server was taken from the file's own header and the existing parity test name only; not re-derived.
