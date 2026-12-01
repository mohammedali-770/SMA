# Findings: DLG-01 (integration reference documents)

Package files: `docs/integrations/Lazywait_API_Reference.md`, `docs/integrations/Lazywait_Create_Order_Latency_20260827.md`, `docs/integrations/Moyasar_API_Reference.md`. No code units exist for this package (all three are documents). "Current tree" means the default-branch tip 50a2241. No critical or high finding.

### F-DLG-01-001 Payment-call table describes a call that no longer exists, and a body the typed client cannot build

- Severity: low
- Aspect: truth of documents, dead code
- Where: docs/integrations/Lazywait_API_Reference.md:94-118 (column "What we send (`paymentSync.ts`)"); supabase/functions/_shared/lazywaitApi.ts:630-642
- Effective: yes
- What is wrong: The table says what `paymentSync.ts` sends to `update-online-payment` (`tid`, `pos_terminal_id`, `nearpay_terminal_id` all `MOYASAR-APP`, `status`, `names`). That call was removed (`paymentSync.ts:10` "The separate update-online-payment call ... was removed"; the doc's own line 48 says "No caller"). `buildUpdateOnlinePaymentRequest` only builds `client_id, branch_id, order_ref, Trans_Amount, Approval_No` plus optional card fields, so none of the three terminal ids the vendor marks required can be produced; line 89-92 says a missing one returns 400.
- Evidence: doc line 100 "`MOYASAR-APP` (no terminal exists)"; `grep MOYASAR-APP` over non-test supabase/functions finds no match; lazywaitApi.ts:642 builds only the five fields above.
- How to reproduce or confirm: `grep -rn "MOYASAR-APP" supabase/functions --include=*.ts | grep -v test`; read lazywaitApi.ts:630-642.
- Impact: A person re-using `updateOnlinePayment` from this table would send a body Lazywait rejects with 400, or believe the terminal ids are still being sent.
- Confidence: confirmed
- Suggested fix: Retitle the column "What we sent until 2026-11-19", and note the typed builder lacks the required fields.
- Live step implied: none
- Fixed since the pinned commit: no (current docs/integrations/Lazywait_API_Reference.md:94, 100, 114 unchanged).

### F-DLG-01-002 `is_paid` stated as not sent, in two rows that contradict three other places

- Severity: medium
- Aspect: truth of documents, money
- Where: docs/integrations/Lazywait_API_Reference.md:193 and :209
- Effective: yes (line 193); no (line 209, corrected)
- What is wrong: Line 193 says `is_paid` is "**not wired** to the live worker (CLAUDE.md §6)" and line 209 says "Still not sent". The worker sends `is_paid: true` for a card order with a captured payment (`lazywait-sync/index.ts:325-347`, `posIsPaidFlag` in `posPaidFlag.ts:46-52`) and a payment line on the ticket (`index.ts:526-539`). The same doc says at line 48 and 117 that the payment travels on the ticket. `LAZYWAIT.md:521` says "`is_paid` is sent".
- Evidence: "`is_paid` | supported by the builder; **not wired** to the live worker (CLAUDE.md §6)"; `lazywait-sync/index.ts:347 isPaid: posIsPaid`.
- How to reproduce or confirm: read the three locations above.
- Impact: An operator or auditor reading this reference would think no ticket is ever created paid, so a "Paid" receipt for a card order would look like a defect or a leak.
- Confidence: confirmed
- Suggested fix: Replace line 193 with the line-209 wording now in the current tree.
- Live step implied: none
- Fixed since the pinned commit: partly. Line 209 is corrected in the current tree (docs/integrations/Lazywait_API_Reference.md:209, "corrected 2026-11-24"); line 193 still says "not wired" at current :193.

### F-DLG-01-003 Delivery described as assumed and gated in rows the same document later answers

- Severity: low
- Aspect: truth of documents
- Where: docs/integrations/Lazywait_API_Reference.md:45, :194, :321 against :281-310 and :318
- Effective: yes
- What is wrong: Line 45 says delivery is "**[A]**, gated"; line 194 says `delivery_address` contents "still Q2"; line 321 says Q2 contents "not confirmed". Lines 281-310 say Q1 and Q8 are answered, delivery is live, and Q2 is "closed, not open". Code: `serializeCreateOrder` says "Delivery is no longer gated" (lazywaitApi.ts:449-452); only coordinates stay behind `allowAssumedFields`.
- Evidence: doc line 45 and line 307 "Q2 is **closed**, not open".
- How to reproduce or confirm: read both ranges; lazywaitApi.ts:449-452.
- Impact: Contradiction inside one document about what is confirmed.
- Confidence: confirmed
- Suggested fix: Align the three rows with the "STILL ASSUMED" section.
- Live step implied: none
- Fixed since the pinned commit: no (current :45 unchanged).

### F-DLG-01-004 Money decomposition rule stated without the unmapped-modifier case

- Severity: info
- Aspect: truth of documents
- Where: docs/integrations/Lazywait_API_Reference.md:214-221; supabase/functions/_shared/lazywait.ts:611-635, :713-750
- Effective: yes
- What is wrong: The doc says the serializer subtracts add-ons back out of the line price and the invariant `price + sum(addon.price x quantity) = unit_price` holds. Only mapped add-ons are subtracted; an unmapped modifier is folded into `details` and its money stays in `price`. The invariant holds for the sums over mapped add-ons only. The test (lazywait.test.ts:218-237) uses only mapped add-ons.
- Evidence: lazywait.ts:633 `(isMappedAddon(a) ? mapped : unmapped).push(a)`; addonsTotal is called on `mapped`.
- How to reproduce or confirm: read the cited lines.
- Impact: None on money (the total is unchanged); the doc is incomplete.
- Confidence: confirmed
- Suggested fix: Add "mapped" to the sentence.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DLG-01-005 Support ticket carries internal detail and a payload list that is no longer true

- Severity: low
- Aspect: truth of documents, data
- Where: docs/integrations/Lazywait_Create_Order_Latency_20260827.md:26-31, :45-56, :84-88, :95-114
- Effective: yes
- What is wrong: The file is written "to be sent to Lazywait" but includes our order numbers, an internal RPC name and log lines (`rpc/begin_lazywait_create_attempt`, `PATCH /orders`), and a "Note for us, not for Lazywait" section in the same file. Item 4 says "We do **not** send ... `is_paid`", which was true on 2026-08-27 and is false for a card order since 2026-11-19 (`lazywait-sync/index.ts:347`), and omits `order_payments`.
- Evidence: line 88 "We do **not** send `order_deliveries[]`, coordinates, or `is_paid`."
- How to reproduce or confirm: read line 84-88 against lazywait-sync/index.ts:325-347 and :526-539.
- Impact: If sent as is, Lazywait receives an inaccurate payload description and our internal notes; no customer data is in it (order numbers only).
- Confidence: confirmed
- Suggested fix: Date the ticket, split the internal note into another file, and refresh item 4 before sending.
- Live step implied: none
- Fixed since the pinned commit: no (file identical in the current tree).

### F-DLG-01-006 "A test-mode attempt never confirms" omits the testing-phase switch that lifts it

- Severity: medium
- Aspect: truth of documents, access, money
- Where: docs/integrations/Moyasar_API_Reference.md:513-520; supabase/functions/_shared/moyasarVerify.ts:327-352; supabase/functions/payment-initiate/index.ts:340-379
- Effective: yes
- What is wrong: The doc says any attempt whose stored mode is not live is refused and customer checkout in TEST mode is refused. With the Edge Function secret `PAYMENT_ALLOW_TEST_CHECKOUT` exactly `true`, a TEST attempt is opened and confirms "exactly as a live one does" (moyasarVerify.ts:337-352). The integration reference never mentions the switch; `docs/PAYMENTS.md:405` and `docs/RELEASE_CHECKLIST.md:15` do.
- Evidence: moyasarVerify.ts:341 `if (!(attempt.mode === 'test' && allowTestModeCheckout()))`; the doc line 513 "**A test-mode attempt never confirms (2026-11-11).**"
- How to reproduce or confirm: `grep -rn PAYMENT_ALLOW_TEST_CHECKOUT docs/integrations` returns nothing; the same grep over supabase/functions finds the code.
- Impact: Someone relying on this reference to judge whether a test card can pay a real order would conclude it cannot, even while the switch is set. The live value of the secret is unknown (not read).
- Confidence: confirmed for the doc gap; live state unknown
- Suggested fix: State the exception and the "must be unset before go-live" rule in section 7.
- Live step implied: none; the secret itself is an owner matter.
- Fixed since the pinned commit: no (current Moyasar_API_Reference.md:548 still says "never confirms" with no mention).

### F-DLG-01-007 Refund-resolution table says an unreconciled partial refund is parked; the code retries it

- Severity: medium
- Aspect: money, truth of comments
- Where: docs/integrations/Moyasar_API_Reference.md:312-326; supabase/functions/_shared/moyasarRefund.ts:165-203; supabase/functions/_shared/moyasarRefund.test.ts:153-156
- Effective: yes
- What is wrong: The table says "`refunded_at` set but the amount does not reconcile | **parked**". The code parks only when `refunded_at` is set and `refunded` is not greater than 0 (moyasarRefund.ts:186-191). A payment with `0 < refunded < expected` falls through to `pending`, so a later attempt POSTs the full expected amount again. The test pins the retry (test.ts:153-156, `refunded: 1000` against 4550, outcome `pending`).
- Evidence: `if (refundedAt != null && String(refundedAt).trim() !== '' && !(refunded > 0))`.
- How to reproduce or confirm: call `resolveRefundFromPayment({id:'p',status:'paid',refunded:1000,refunded_at:'x'},4550)`; it returns `pending` without a failure code.
- Impact: If someone (staff in the Moyasar dashboard) has already refunded part of a payment, the worker's retry can send a second refund up to the remaining balance; Moyasar caps the total at the payment amount, so the exposure is bounded, and only on retries (attempt count above 1). The doc overstates the safeguard it asks reviewers to rely on.
- Confidence: confirmed (code and test read; no live call)
- Suggested fix: Either park any non-zero partial that is not equal to the expected amount, or reword the table to say what the code does.
- Live step implied: A code change would need a payment-refund deploy (owner action).
- Fixed since the pinned commit: no (moyasarRefund.ts lines 160-215 identical in the current tree).

### F-DLG-01-008 Section 4 names the unique indexes as "the protection" against two invoices; concurrent starts could create two

- Severity: medium
- Aspect: concurrency, money, truth of documents
- Where: docs/integrations/Moyasar_API_Reference.md:287-302; supabase/functions/payment-initiate/index.ts:188-195 (pinned)
- Effective: no
- What is wrong: The indexes (`payment_records_one_active_idx`, `..._session_idx`) allow one `initiated` row per order and provider, which a reused attempt satisfies. Two concurrent starts reuse one attempt, both find no invoice, both create, and the persist was an unconditional `update ... eq('id', attemptId)` (pinned index.ts:188-195), so the later write won. A customer paying the other invoice would fail the `invoice_id` binding: charged, order not confirmed. This is the known F-EFP-07-001 (the code is audited in that package; recorded here as the document claim that did not hold).
- Evidence: doc line 301 "they are the protection"; pinned index.ts:195 `}).eq('id', attemptId);` with no null guard.
- How to reproduce or confirm: read the pinned lines and the current ones (index.ts:203-224, `.is('provider_checkout_ref', null)` and `answerWithStoredInvoice`).
- Impact: At the pinned commit: a customer charged for an order that never confirms, under a double-tap or retry. Not reachable in the current tree.
- Confidence: confirmed by reading; not executed (needs a live gateway)
- Suggested fix: none needed in code; the current doc describes the fix at lines 304-309.
- Live step implied: none now.
- Fixed since the pinned commit: yes (current payment-initiate/index.ts:203-224; current doc 304-309).

### F-DLG-01-009 Refund-worker status sentence reads as current

- Severity: low
- Aspect: truth of documents
- Where: docs/integrations/Moyasar_API_Reference.md:336-338
- Effective: no
- What is wrong: "does not authorise re-enabling the refund worker, which was still disabled on 2026-11-11. Re-enabling it is an owner step" is dated but ends as an instruction; the worker was switched on 2026-11-19 per the current doc.
- Evidence: pinned line 337.
- How to reproduce or confirm: compare with current line 348.
- Impact: Minor; a reader may think the worker is off.
- Confidence: confirmed that the sentence is stale; live state unknown (not read)
- Suggested fix: already applied.
- Live step implied: none
- Fixed since the pinned commit: yes (current docs/integrations/Moyasar_API_Reference.md:348).

### F-DLG-01-010 Dangling reference "(section metadata example)"

- Severity: low
- Aspect: truth of documents, links
- Where: docs/integrations/Moyasar_API_Reference.md:501
- Effective: yes
- What is wrong: "Confirmed present on the payment object (section metadata example)". The document has no such example or section.
- Evidence: the whole file read; no heading or block shows a payment object.
- How to reproduce or confirm: `grep -n "metadata example" docs/integrations/Moyasar_API_Reference.md` shows only the reference itself.
- Impact: The claim that `invoice_id` is present on a payment has no evidence in this file (the code relies on it: moyasar.ts:957).
- Confidence: confirmed
- Suggested fix: Cite Moyasar's payment object page or a sandbox capture.
- Live step implied: none
- Fixed since the pinned commit: no (current :518).

### F-DLG-01-011 "No card value is ever stored by this repository" next to a table of card numbers

- Severity: info
- Aspect: data, truth of documents
- Where: docs/integrations/Moyasar_API_Reference.md:582-596
- Effective: yes
- What is wrong: Lines 594-596 say no card value is ever typed into, stored by, or transmitted through this repository, while lines 584-588 list five published sandbox card numbers (16-digit runs). They are Moyasar's public test numbers, not customer data, but a secret scanner or the number-shape check may flag them and the sentence is literally untrue.
- Evidence: line 584 lists a mada test number.
- How to reproduce or confirm: read the lines.
- Impact: None beyond wording.
- Confidence: confirmed
- Suggested fix: Say "no customer card value".
- Live step implied: none
- Fixed since the pinned commit: no.
