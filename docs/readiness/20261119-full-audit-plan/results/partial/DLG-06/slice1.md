# DLG-06 slice 1 findings: payment policy card-payments draft, lines 1-650

Package file: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` (865 lines, blob dde5e60be785).
This slice: lines 1-650, read in full in three consecutive ranges (1-220, 221-400, 400-650). Lines 651-865 belong to slice 2. I looked at lines 651-700 once, only to
resolve the cross-reference "Claims, item 10" (it exists at line 653).

Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241). The draft file
differs between the two trees in four places only (lines 584, 604, 702-703, 785), a re-anchoring
of line numbers dated 2026-11-24. Everything cited below is therefore in both trees at the same
line.

What the document is: an unpublished, owner-decision draft of the new text for the
`payment_policy` legal row (English and Arabic) for card payment through Moyasar, with the
evidence behind each sentence. Nothing in it is live. Its customer-facing text sits at lines
143-196 (proposed blocks) and 203-261 (whole document); the rest is evidence, decisions and gaps.

Method.

- Rebuilt the document's own hashes from its own text: the old English and Arabic live text
  (rebuilt from lines 66, 72-74, 80-81 and the unchanged span) gives 1267 and 1091 characters and
  the md5 values quoted at lines 48-49; the unchanged-span and CONTACT hashes (lines 114-118) and
  the whole-document character counts (7052 and 6292, lines 201 and 232) also match. The three
  proposed blocks equal the whole-document copy byte for byte in both languages. Positive result,
  so the text a reader pastes is the text the evidence describes. (This proves internal
  consistency only. Whether the live row has these hashes is a Phase 7 question.)
- Compared English and Arabic clause by clause (PAYING ONLINE paragraphs 1-7, HOW YOU PAY, both
  owner-decision brackets). No clause present in one language and missing from the other.
- Compared the byte-for-byte reuse claim at lines 391-393 with `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md`
  (the English tail and the second Arabic sentence occur in both files: confirmed).
- Opened about 52 code anchors and every behavioural claim in rows 1-15, PAY-1 to PAY-8 in the
  pinned tree and the current tree (`payment.ts`, `payment-initiate/index.ts`, `moyasar.ts`,
  `moyasarVerify.ts`, `payment-verify/index.ts`, `pendingSession.ts`, `CheckoutScreen.tsx`,
  `app/payment/checkout.tsx`, `strings.ts`, `moyasarRefund.ts`, the 2026-08-26 zero-total and
  2026-10-03 Moyasar-only migrations, the 2026-10-12 cancelled-orders migration and the
  2026-10-13 payment-refund-visibility migration). Verified true: hosted-invoice design and
  no-card-data reasoning (`moyasar.ts:6-17`), invoice body carries no payment-method field and no
  customer data (`moyasar.ts:336-354`), only `moyasar.com` HTTPS checkout URLs
  (`moyasar.ts:373-386`), 1.00 SAR minimum in code and database (`moyasar.ts:124`, `:131-133`; the
  2026-10-03 migration's `v_session.total < 1.00` check), invoice expiry bounded 5-60
  (`moyasar.ts:259-260`), sanitizer keeps scheme and last four and drops BIN, token, name and IP
  (`moyasar.ts:783-809` and the test at `moyasar.test.ts:670`), the order is created only after
  `finalize_checkout_session` on a confirmed payment, a check that cannot reach Moyasar answers
  pending, the zero-total path settles without Moyasar, refunds are `POST` against the original
  payment with only an amount, web never offers online payment, whole-balance-or-none points
  switch (`CheckoutScreen.tsx:482`), server rule "redeem none when whole points that fit are below
  the minimum" (`20260924…_place_order_variant_availability.sql:460-466`, `:933-935`).
- Every search that returned nothing was first run on a known positive (for example the receipt
  phrase search was run against `ConfirmationHero.tsx:43`, which contains it, before I trusted
  its absence from `strings.ts`).

Not verified here (live state, for Phase 7): lines 43-59 (live row version, effective date, md5
values, `app_settings` flags, payment row mode and expiry); line 283 ("24 of the 55 active
products are priced under SAR 10.00", "one 15% coupon is active", live `min_points_to_redeem` 100
and `discount_per_point` 0.10, live `begin_*_attempt` minimum check); line 286 (the live refund
ledger behaviour); lines 386-387 (live Terms md5 values); line 290 (version history of the live
rows); lines 617-618 (which payment methods Moyasar has switched on); line 644-646 (no
`statement_descriptor`). The Arabic needs a native read, as the document itself says (item 9).

### F-DLG-06-S1-001 The refund-promise decision (PAYING ONLINE paragraph 5 and its brackets, Open decision 3, PAY-4) rests on premises that are stale in three ways

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), legal text
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:165` (English bracket), `:194-195` and `:255` (Arabic bracket), `:361-367` (Open owner decision 3), `:569-575` (PAY-4), `:286` (row 11)
- Effective: yes (the draft is unpublished, but it is the text the owner will decide from)
- What is wrong: three statements no longer hold.
  1. "nothing alerts staff to these payments" (`:165`, `:194`, `:365-366`, `:570`). Since the payment-refund-visibility migration (file prefix 20261013, applied 2026-11-17) the watchdog has critical rules R15 (duplicate payment), R16 (verification mismatch) and R17 (finalize or confirm failure), and an admin-only card lists each payment with its Moyasar id to refund by hand. They reach the console's alert inbox; they reach nobody outside it until external alert email is on.
  2. The bracket tells the owner to settle the refund promise "with cancellation_refund_policy D2 and D3". D2 is no longer open: the refund draft records it as DECIDED on 2026-11-17 by the owner, refund by hand.
  3. The quoted refund-draft promise, `"we will refund it once we have confirmed it with Moyasar"` (`:165`, `:365`) and its Arabic form (`:194`, `:255`), is the refund draft's first wording, which that draft replaced: it now reads "Once we have confirmed with Moyasar that the payment was taken and was not used for any order, we will refund it." (refund draft line 209; its row 19 explains the replacement, and its line 364 already notes that this draft "quotes this line's first wording").
- Evidence: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:165`: "...because nothing alerts staff to these payments and each is refunded by hand in the Moyasar dashboard. The Cancellation & Refund Policy draft currently promises one (\"we will refund it once we have confirmed it with Moyasar\")." Against `docs/readiness/20261113-card-payments-gaps.md:126` (PG-02: "Partly fixed, merged in #472 ... live since 2026-11-17, when the migration was applied ... R15, R16 and R17 are critical watchdog rules"), `docs/PAYMENTS.md:1350-1351` (pinned: "Refund and payment problems reach the console's alert inbox since ... applied on 2026-11-17"; the same file's section 10 still carries a leftover "Live today, nothing alerts on it either" at `:1220`, directly above "live since 2026-11-17", which is a contradiction inside that document for its own package; the current tree rewrote it at `:1471` to "Before 2026-11-17 nothing alerted on it"), `supabase/migrations/20261013…_payment_refund_visibility.sql:46,710-729` (R15 `DUPLICATE_PAYMENT_RECORDED`, critical), and `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:209,308,364`.
- How to reproduce or confirm: `grep -n "nothing alerts" docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md`, then read refund draft line 364 (D2 "DECIDED 2026-11-17") and line 209 (current sentence).
- Impact: the owner is asked to decide a customer-facing refund promise while two of the draft's three stated reasons for withholding it are out of date. The text it recommends (no promise) is still defensible, but the reasoning could cause the decision to be taken again, or the wrong sentence to be copied into the policy.
- Confidence: confirmed (all three sources read in both trees).
- Suggested fix: direction only. Restate the bracket against the current refund draft: alert exists in the console, D2 decided, quote the current sentence.
- Live step implied: none (document change). Publishing the policy is a separate owner action.
- Fixed since the pinned commit: no. Current tree: same text at the same lines; the 2026-11-24 re-anchoring did not touch them.

### F-DLG-06-S1-002 "Closing the payment page" text, its bracket, Open decision 10 and PAY-1 predate the app's abandon path and the "Pay in cash instead" action

- Severity: low
- Aspect: Documentation truth (X17), legal text, checkout (X03)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:164` and `:254` (customer text and bracket), `:285` (row 10), `:449-456` (Open decision 10), `:495-518` (PAY-1)
- Effective: yes
- What is wrong: the customer sentence says that a payment page closed without paying "stays open: until the payment page expires, the app takes you back to it when you return to checkout or place an order, even if you choose cash". Since #494 (merged 2026-11-18) a saved checkout that was begun for a different cart, and on which nobody has started paying, is dropped: the app calls `payment-verify` with action `abandon`, the server cancels the invoice at Moyasar, and the next order proceeds. The draft's PAY-1 treats "let a customer end an open, unpaid payment ... cancelling the unpaid invoice at Moyasar first" as a product fix still to be made, and the bracket and decision 10 are framed as "if the app is changed first". The change exists, for the changed-cart case. Also since 2026-11-19 a failed, cancelled or expired dialog offers "Pay in cash instead" (the dialog for a still-open payment deliberately does not).
- Evidence: `apps/mobile/src/features/checkout/pendingSession.ts:200-239` (pinned) `recoverPendingSession`: "Still open, but for a different order than the cart now on screen: ... Ask the server to drop it. It does so only when nobody has started paying it, after cancelling its invoice at Moyasar"; `supabase/functions/payment-verify/index.ts:52` and `:174` (`abandonSession`); `apps/mobile/src/features/checkout/CheckoutScreen.tsx:324` and `:831` (`abandon: (id) => payments.abandonSession(id)`); `docs/PAYMENTS.md:534` heading "A checkout the customer replaced by changing the cart" and `:484` "After a failed payment, and choosing the method (2026-11-19)". Commit 3a86252 (2026-11-18) added `abandonSession`; the draft's last revision touching this area is earlier (2026-11-14).
- How to reproduce or confirm: read the four locations above; `git log -S abandonSession -- apps/mobile/src/services/api.ts`.
- Impact: the customer sentence is conservative (it understates what the customer can do), so no one is misled into harm. The owner reading PAY-1 and decision 10 is told a gap is open that is partly closed, which affects whether the bracket sentence should be used.
- Confidence: confirmed.
- Suggested fix: direction only. Say the hold lasts until expiry for an unchanged cart, and that changing the cart ends an unpaid payment; restate PAY-1 as partly fixed.
- Live step implied: none.
- Fixed since the pinned commit: no for the document. The code moved further in the current tree: `pendingSession.ts` there also compares a `checkoutKey` (order type, branch, address, coupon, points, notes) and `errOrderPointsReserved` appears in `strings.ts:27` (points held by an open card payment), so the text is further behind.

### F-DLG-06-S1-003 PAY-6 says the order-first online path is "still reachable through the API"; it was closed on 2026-11-14

- Severity: low
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:579-586` (PAY-6); the dependent claim "'Until then there is no order' holds because no app build uses that path" (`:583-585`)
- Effective: yes
- What is wrong: the draft says `place_customer_order` "forwards `p_payment_method`; live `place_order` accepts 'online' whenever online payment is on". The cancelled-orders-guard migration (file prefix 20261012, merged in #471, applied live 2026-11-14 17:27 UTC per the gaps list) makes `place_customer_order` raise `P0001` "Card payment orders cannot be placed here" for an online method, asked for or resolved from the default. The only client-callable route to an unpaid online order is gone, so the statement that no order exists before a confirmed payment now holds on the server as well as in the app. `place_order` itself is revoked from client roles.
- Evidence: `supabase/migrations/20261012…_cancelled_orders_guard.sql:371-380`: `if lower(nullif(btrim(coalesce(p_payment_method, '')), '')) = 'online' then raise exception using errcode = 'P0001', message = 'Card payment orders cannot be placed here. Pay by card at checkout.', hint = 'online_orders_use_checkout'`; `docs/readiness/20261113-card-payments-gaps.md:163` (PG-27 "LIVE since 2026-11-14 17:27:37 UTC"); `docs/MIGRATIONS.md:1773` ledger row 117 "verified live". `payment-initiate` still contains `initiateMoyasar` for the order flow (`index.ts:418` pinned, `:492` current), which is dead code from the client's side, not a live route.
- How to reproduce or confirm: read the migration lines above; the file is byte-identical in both trees.
- Impact: low. The draft makes no customer-facing change on the strength of PAY-6, but it tells the code owners to fix something already fixed, and keeps a caveat on the "no order until verified" sentence that no longer applies.
- Confidence: confirmed (migration and ledger read; live application is the gaps list's and the ledger's claim, for Phase 7).
- Suggested fix: direction only. Mark PAY-6 closed by PG-27 and drop the caveat.
- Live step implied: none.
- Fixed since the pinned commit: the code is fixed (and was before the pinned commit); the document is not (current draft lines 579-586 unchanged apart from a re-anchored line number at `:584`).

### F-DLG-06-S1-004 The reason given for the SADAD publish precondition is wrong: a SADAD bill does not stay "on hold for days"

- Severity: low
- Aspect: Documentation truth (X17), legal text
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:154` (English bracket), `:183` (Arabic bracket: «فدفعة SADAD تبقى معلّقة أياماً ولا يمكن استردادها»), `:279` (row 4: "a SADAD bill stays `on_hold` for days and cannot be refunded (`PAYMENTS.md:635-637`)")
- Effective: yes
- What is wrong: the repository's own payment documents were corrected on 2026-11-14 (commit 52a3976, the same commit that added this draft) after Moyasar's SADAD guide was read: on an invoice a SADAD bill "stays payable for as long as the invoice does" (30 minutes here), reads as pending meanwhile, and cannot be refunded. The draft still carries the pre-correction "on hold for days". The "cannot be refunded" half and the precondition (SADAD must be off before the method list is published) are unaffected.
- Evidence: `docs/integrations/Moyasar_API_Reference.md:382-384`: "**SADAD.** On an invoice, a SADAD bill stays payable for as long as the invoice does (Moyasar's SADAD guide, read 2026-11-14: \"On an invoice, matches the invoice\"), reads as pending meanwhile, and cannot be refunded."; `docs/PAYMENTS.md:1294-1297` same. The older wording is visible with `git show 04eb351:docs/PAYMENTS.md | sed -n 635,637p`: "a SADAD bill leaves the invoice `on_hold` for days (read as pending) and cannot be refunded". The row-4 anchor `PAYMENTS.md:635-637` now lands on an unrelated open-questions list item.
- How to reproduce or confirm: run the two `grep -n SADAD` commands on `docs/PAYMENTS.md` and the API reference, and the `git show` above.
- Impact: the owner is given a wrong description of the risk (days versus the invoice lifetime). The decision it supports, ask Moyasar to confirm SADAD is off, is still right.
- Confidence: confirmed against the repository's own corrected records. What SADAD really does is Moyasar's to confirm (the repository marks it open at `docs/PAYMENTS.md:1294`).
- Suggested fix: direction only. Reword the bracket and row 4 to the corrected description and re-point the anchor.
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft lines 154, 183, 279 unchanged; current `Moyasar_API_Reference.md:393-396` carries the corrected text.

### F-DLG-06-S1-005 The receipt wording the draft calls "the app's own copy" no longer exists in the app

- Severity: low
- Aspect: Documentation truth (X17), legal text (Arabic)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:284` (row 9: "`strings.ts:388`, `:732`"), `:445-446` (native-reader note: «رقم الطلب لدى الفرع … فور إصداره من الفرع» "is the app's own wording (`strings.ts:730-732`)"); customer text at `:163`, `:193`, `:222`, `:253`
- Effective: yes
- What is wrong: the draft's evidence for "the branch's order number appears in the app as soon as the branch issues it" is two strings, "It will appear here as soon as the branch issues it." and «سيظهر هنا فور إصداره من الفرع». By an owner decision of 2026-11-18 the receipt shows the branch-number card only when a number exists and never shows a "not issued yet" placeholder; a test pins that these phrases occur in no non-test source file. So the strings are gone, the anchors point at unrelated keys, and the Arabic sentence in the policy no longer mirrors app copy. The behaviour the customer sentence describes (the number shows up once the branch issues it) is still true.
- Evidence: `apps/mobile/src/features/orders/branchNumberCard.test.ts:1-5`: "The branch-number card on the receipt appears ONLY when there is a number (owner, 2026-11-18, repeated). A customer is never shown a \"not issued yet\" placeholder («لم يصدر بعد» / «سيظهر هنا فور إصداره من الفرع»)"; the test at `:34-58` walks every non-test `.ts` and `.tsx` file and fails if either phrase appears. Positive control: the phrase is found in the comment at `ConfirmationHero.tsx:43`, and `grep -rn "soon as the branch" apps/mobile/src/i18n` returns nothing.
- How to reproduce or confirm: the two greps above; `sed -n 380,400p apps/mobile/src/i18n/strings.ts` shows `oc_failed: 'Order not placed'` near the cited line and no such phrase.
- Impact: low. The customer-facing sentences stay true. The Arabic native reader is told a phrase is the app's wording when it is not, which weakens the register check the note exists for.
- Confidence: confirmed.
- Suggested fix: direction only. Re-source the sentence to the number-card label (`oc_branch_order_number`) or drop the "app's own wording" claim.
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft lines 284, 445-446 unchanged (slice 2 line 724 repeats it).

### F-DLG-06-S1-006 Several "status" statements are out of date: PAY-2 and PAY-3 say "fixed on branch", row 3 says "nothing preselects", row 2 says TEST mode refuses every customer checkout

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:283` (row 8, "both are fixed on branch"), `:519-523` and `:531-538` (PAY-2, PAY-3: "Fixed on branch `fix/checkout-points-preview-20261114` ... the web checkout at `/app` gets it when the branch is merged"), `:278` (row 3: "The customer chooses; nothing preselects (`payment.ts:12-17`)"), `:277` (row 2: "in TEST mode `payment-initiate` refuses every customer checkout")
- Effective: yes
- What is wrong: three separate statements.
  1. The branch was merged as #470 (commit c430f97, 2026-11-14), so "gets it when the branch is merged" is past tense. The gaps list says so (`20261113-card-payments-gaps.md:129,136`).
  2. `payment.ts` was amended 2026-11-19: a returning customer's own last choice is remembered and an ONLINE choice is preselected (cash never is). The cited lines 12-17 are the heading that was amended, so the draft's "nothing preselects" is now false for online.
  3. TEST mode no longer refuses every customer checkout: `PAYMENT_ALLOW_TEST_CHECKOUT` (added 2026-11-18) lets a test attempt through while the gateway is configured in TEST; in the current tree it admits only customers on `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`. Switch off or unlisted customer: refused as before. The draft's own conditional customer text ("where the app offers it") stays safe, because online payment is off live.
- Evidence: `apps/mobile/src/lib/payment.ts:19-25` ("AMENDED 2026-11-19 ... preselected only when it was ONLINE") and `:99` (`rememberedPreselection`); `supabase/functions/payment-initiate/index.ts:354-380` pinned ("Both checks give way only to the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT") and `:422-437` current ("a customer LISTED in PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS ... Until 2026-11-22 the list did not exist and the switch admitted every customer"); `git log` shows c430f97 in the pinned history.
- How to reproduce or confirm: read the cited lines.
- Impact: low; history and evidence columns of an unpublished draft.
- Confidence: confirmed.
- Suggested fix: direction only. Refresh the three statements, or mark the evidence as "as of 2026-11-13".
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft unchanged at these lines.

### F-DLG-06-S1-007 Most `path:line` anchors in the evidence rows no longer land; the draft is anchored to commit 04eb351, not the pinned commit

- Severity: low
- Aspect: Documentation truth (X17)
- Where: rows 1-15 (`docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:276-290`), `:421`, `:434`, `:446`, `:500-502`, `:516`, `:527-528`, `:542`, `:584`, `:604`, `:618-646`
- Effective: yes
- What is wrong: the document declares its paths "read from the default branch at `04eb351`" (`:267`) and says earlier revisions "cited file lines, which move" (`:286`), yet it relies on line anchors throughout (89 anchor occurrences, 82 distinct, in lines 1-650). I opened 52 anchors in code files in the pinned tree: 17 land, 35 do not. By file: `strings.ts` 0 of 8 land; `moyasarVerify.ts` 3 of 12; `payment-initiate/index.ts` 3 of 10 (for example the TEST-mode refusal cited at `:354` is now at `:361-380`, `initiateMoyasar` at `:395-407` is `:418`); `moyasar.ts` 9 of 15 (the sanitizer cited at `:732-768` is `:773-806`, the binding check at `:900-920` is `:941-975`, `verifyAnswerStatus` at `:1096` is `:1137`); `payment.ts` 1 of 4; the `PAYMENTS.md` anchors all moved (the file grew from about 640 to 1440 lines). The only re-anchoring done is four spots on 2026-11-24 (draft lines 584, 604, 702-703, 785).
- Evidence: examples with the text at the cited line: `apps/mobile/src/lib/payment.ts:50-55` is the doc comment and `onlineSupportedOn` (`availableMethods` is at `:58-63`); `moyasarVerify.ts:550-556` is the tail of a function that returns `outcome, paid: false` (the "Moyasar unreachable answers pending" code is at `:579-590`); `CheckoutScreen.tsx:415` (cited for "whole balance or nothing") is now `:482` (`redeemPoints && ... ? availablePoints : 0`).
- How to reproduce or confirm: open any cited range in the pinned tree.
- Impact: a reader or a counsel reviewer following an anchor lands on unrelated code. The claims behind them, checked by symbol, mostly still hold (see F-001 to F-006 for those that do not).
- Confidence: confirmed (count taken by hand over the anchors listed in the method; the exact tally is approximate, the direction is not).
- Suggested fix: direction only. Anchor to function names, or to a stated commit.
- Live step implied: none.
- Fixed since the pinned commit: partly: four anchors re-pointed on 2026-11-24 (lines 584, 604, 702-703, 785); the rest unchanged.

### F-DLG-06-S1-008 "Orders tab" and «قسم الطلبات» do not match the tab's name in the app

- Severity: info
- Aspect: Documentation truth (X17), legal text
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:163` and `:222` (new PAYING ONLINE English), `:193` and `:253` (Arabic), and the unchanged live PAYING IN CASH line at `:217`
- Effective: yes
- What is wrong: the app's tab for past orders is titled "My Orders" and «طلباتي». The policy says "your Orders tab" and «قسم الطلبات». The unchanged live sentence (line 217) already uses "Orders tab", so the new text copies an existing imprecision and the draft's "byte-for-byte unchanged" rule keeps it. A customer will still find the tab.
- Evidence: `apps/mobile/src/i18n/strings.ts:260` `orderHistory: 'My Orders'`, `:634` `orderHistory: 'طلباتي'`, `apps/mobile/src/app/(tabs)/_layout.tsx:71` (`title: t('orderHistory')`).
- How to reproduce or confirm: read the three lines.
- Impact: none material.
- Confidence: confirmed.
- Suggested fix: direction only. Note it for the next wording pass of the whole policy, not this change.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-06-S1-009 Live-state claims in lines 1-650 that only Phase 7 can settle

- Severity: info
- Aspect: Documentation truth (X17), live state
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:43-59`, `:283`, `:286`, `:290`, `:386-387`, `:461`, `:617-618`, `:644-646`
- Effective: unknown
- What is wrong: nothing found; these are statements of live state the repository cannot confirm. The draft's own hashes were rebuilt from its text and match, so if the live `payment_policy` row is the one described, the quoted blocks are byte-exact. To confirm live: the active `payment_policy` row (version, effective date, md5 and length of both languages: expected 1267 and 1091 characters, md5 values at `:48-49`); `app_settings.online_payment_enabled` false and `cash_payment_enabled` true; payment row provider `moyasar`, mode `test`, expiry 30, no `statement_descriptor`; number of active products priced under SAR 10.00 (draft says 24 of 55); count and type of active coupons (draft says one, 15%); live `min_points_to_redeem` 100 and `discount_per_point` 0.10; live bodies of `place_order`, `compute_order_snapshot`, `begin_session_attempt` and `begin_payment_attempt` carry the points-minimum and 1.00 checks quoted.
- Evidence: none obtainable locally; catalog and aggregate reads only (PLAN section 7.2).
- How to reproduce or confirm: the Phase 7 live comparison.
- Impact: if the live row differs, the "replace one whole block, each occurs once" publishing method (`:130-132`) fails or edits the wrong text.
- Confidence: suspected (unverified, not suspected wrong).
- Suggested fix: none.
- Live step implied: read-only catalog reads in Phase 7.
- Fixed since the pinned commit: not applicable.
