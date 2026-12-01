# DLG-09 slice 1 findings: store answers for card payment (draft), lines 1-1324

Package file: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` (1652 lines, blob 61ef82b06603). This slice: lines 1-1324, read in four consecutive ranges (1-330, 331-660, 661-990, 991-1324), every line. Lines 1325-1652 belong to slice 2; I looked at no line beyond 1324 and needed no cross-reference into it.

Trees. Pinned = `auditplan` (fe53628 plus the plan). Current = `auditcur3` (50a2241). The draft says its code lines are "from the default branch at `04eb351` read on 2026-11-13" (lines 56, 1068-1069). I confirmed that commit exists and that, at it, the cited lines were exact (for example `payment-initiate/index.ts:418` and `paymentSync.ts:62-74`). So everything below is **drift since 04eb351**, not an error at the time of writing. The draft file differs between pinned and current only by a two-line banner at current lines 3-4 ("Flagged 2026-11-24 ... `OWNER_ACTIONS.md` section 65") and nothing else.

Method.

- Lines 100-390 quote 22 blocks from three records with `path:line` headers. A script compared each block with the cited lines and with the whole file in both trees. All 22 blocks are byte-identical to the pinned records, at shifted line numbers (F-DLG-09-S1-006). In the current tree 5 blocks no longer match, because those records gained "Flagged 2026-11-24" text (C-CASH row, Payment info row, Purchase History row, section 6b, the Apple card-payment section).
- The proposed Play description (1.3, 1.4) and release notes (1.5) were diffed against the current block in `LISTING_COPY.md`: exactly one added line in each description and one changed last line in each release note, as the draft says. Every character count the draft states for its own text (1432, 1270, 467, 426, 135, 146, 87, 96, 98, 113) was recomputed with `len()` of the text between the fences and is exact. The "current block measures 1349 / 1183" figures are also exact; the 1361 / 1195 recorded in `LISTING_COPY.md` lines 145 and 187 are 12 characters over (the draft discloses this, slice 2).
- Every code citation in the proposed text and in "What changed and why" was opened in both trees (the files named in the findings below).
- English and Arabic were compared clause by clause for every bilingual proposal (1.3/1.4, 1.5 variants A and B, 3.4 TestFlight, the Apple Pay clause and the switch-off sentence, 3.6 lines and Promotional Text). No clause is missing or reversed on either side; the Latin spelling of Visa, Mastercard, Apple Pay, iPhone and Moyasar inside Arabic is applied consistently; the per-record Arabic spelling rule (listing uses the "nuqdan" form with a tanween on the alif, TestFlight the tanween-after-dal form) is applied as stated. No finding.
- Claims about live state (lines 54-98: console states, `md5` of the four legal documents, switch values, the payment row, "75 of 82 orders", "3 `earn_pending` rows" at 1217-1218) cannot be checked without Production reads. Marked **unverifiable here, Phase 7**. External quotations (Apple App Review Guidelines, App Privacy details, Apple Pay guidelines, Google answers 10787469, 9858738, 13849271, 9876821, 13634885) were not fetched: **unverifiable here** (no external reads in this audit).

Claims register rows for this slice go to the consolidator: every quoted block (22, all true at pinned), every code citation (see findings), the quoted legal texts at 80-87 (corroborated only by sibling drafts and `GO_LIVE_READINESS.md`, no repository copy of the live text: unverifiable), and the external guideline quotes (unverifiable).

### F-DLG-09-S1-001 The draft tells the owner the POS receives "only the amount and Moyasar's payment id, never card details"; since 2026-11-19 the POS also receives the card brand, a masked card number and the approval reference

- Severity: high
- Aspect: Documentation truth (store declarations), data sharing and disclosure, privacy
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:601` (Play Purchase history row: "the **POS** also receives the paid amount and Moyasar's payment id (`supabase/functions/_shared/paymentSync.ts:62-74`, called at `moyasarVerify.ts:485-487`), never card details"), `:602` (Play "User payment info" row, column "Leaves our systems to": "—"), `:627` (Play "shared?" answer "No ... No payment details leave our systems. Moyasar is their source, and the POS receives only the amount and Moyasar's payment id"), `:1077` (row 5 of "What changed and why": "The POS also receives the paid amount and Moyasar's payment id"). The same under-statement is the premise of open decision 3 (`:1287-1292`), which lists only what Moyasar receives.
- Effective: yes (the statements are in the file and are false against the code at the pinned commit).
- Fixed since the pinned commit: no. The draft text is unchanged in the current tree (only the banner at `:3-4` was added), and the code is unchanged: `supabase/functions/_shared/posPaidFlag.ts:173-178` and `supabase/functions/lazywait-sync/index.ts:610` (current).
- What is wrong: at the draft's own anchor commit `04eb351` the sentence was true: `paymentSync.ts:62-74` posted `Trans_Amount`, `Approval_No` and a fixed `Card_Type: 'card'` to `/pos/orders/update-online-payment`. On 2026-11-19 (#503 to #511, the last being fe53628 itself) that call was removed and replaced by a payment line attached to the POS ticket. That line carries the card brand, a masked card number built from the stored last four digits, the approval reference and the payment type (card or Apple Pay). In the pinned tree `paymentSync.ts:62-74` is `triggerLazywaitSyncOnce`, which only wakes the sync worker and sends no payment data at all, so the cited lines no longer support the sentence. The sibling draft `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:290` and `:303` already says the opposite: "Lazywait ... If you pay online, it can also receive the amount paid, your card's type (such as mada or Visa) and its last four digits, and Moyasar's reference for the payment", and this draft (`:43-44`) says the store forms "declare the same payment fields that the privacy draft lists". The two drafts therefore contradict each other, and the store form would under-declare a recipient. `docs/RECORD_OF_PROCESSING.md:57` (activity 3) still says the POS gets "the amount paid and Moyasar's payment id", so the stale claim is also in the record the draft cites for activity 15.
- Evidence: `supabase/functions/_shared/posPaidFlag.ts:133-141` (pinned):

  ```
  payment_amount: amount,
  Card_Type: posCardType(record.card_scheme),
  Card_Number: maskedCardNumber(record.card_last_four),
  status: 'approved',
  };
  if (ref) {
    entry.Approval_No = ref;
    entry.transaction_uuid = ref;
  ```

  `maskedCardNumber` (`posPaidFlag.ts:24-27`) returns `****` plus the four stored digits. `supabase/functions/lazywait-sync/index.ts:532-539` (pinned): `const orderPayments = posOrderPayments(posIsPaid, order.total, ...)` then `if (orderPayments) built.payload.order_payments = orderPayments;`, with the record selected at `:242` as `'id, provider_ref, card_scheme, card_last_four, raw'`. `supabase/functions/_shared/paymentSync.ts:57-72` (pinned) is the whole of `triggerLazywaitSyncOnce`: a POST to `lazywait-sync` with `{ limit: 5 }`. `git log 04eb351..fe53628 -- supabase/functions/_shared/paymentSync.ts supabase/functions/_shared/posPaidFlag.ts` lists #503 to #511, all 2026-11-19. `git show 04eb351:supabase/functions/_shared/paymentSync.ts` lines 62-74 show the old payload.

- How to reproduce or confirm: read the four files above; run `git show 04eb351:supabase/functions/_shared/paymentSync.ts | sed -n '62,74p'` and compare with the pinned file. No database needed.
- Impact: the owner is asked to enter Play "User payment info: shared = No" (and the row's recipients as none) on the strength of this text. If entered as drafted, the Data Safety form states that no payment data leaves the systems while the card brand, the masked number and the approval reference go to the POS vendor on every paid order. Google treats an inaccurate Data Safety form as a policy violation; the same data is declared as shared in the privacy policy draft, so the two documents a reviewer reads side by side disagree. Apple's label does not ask about recipients, but the draft's "What stays true" (`:751-758`) and the review notes (`:870-880`) say what is sent where and omit the POS.
- Confidence: confirmed (code read in both trees, history read, sibling draft quoted).
- Suggested fix: direction only. Re-derive every "who receives card data" sentence from `posPaidFlag.ts` and `lazywait-sync`, add the POS to the recipients of "User payment info" and to the "What changed" row 5, align with the privacy draft's Lazywait sentence, and correct `RECORD_OF_PROCESSING.md` activity 3 in the same change. Decide the "shared" answer with counsel on the service-provider exception, with the true facts.
- Live step implied: none for the fix to the draft. Entering the answers in Play Console or App Store Connect is an owner step and must wait for the corrected text.

### F-DLG-09-S1-002 The draft's premise that online payment is off, "so every current text below is still true today", is false: the switch was read true on 2026-11-19 (pinned tree) and again on 2026-11-22 and 2026-11-24 with paid card orders

- Severity: medium
- Aspect: Documentation truth, live-state claims, order of owner actions
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:89-98` ("`online_payment_enabled` **false** ... so every 'current' text below is still true today"), `:3-9` and `:11-28` (the publishing plan assumes cards are not yet payable), `:111-115` and `:117-129` (quoted C-CASH row and paragraph, presented as current), `:854` (App Review notes row "**off** on 2026-11-13 ... re-read on the day"), `:1074` (row 2: "A listing claim has to follow a switch that can be turned back the same day").
- Effective: yes in the draft body. At the pinned commit `docs/store/LISTING_COPY.md:48-52` already says: "**Read live 2026-11-19 04:22 UTC: `online_payment_enabled` is TRUE**, for testing, so C-CASH is false today ... **Before any store submission**, either switch online payment off or rewrite the 'Payment' lines". The quoted paragraph at `LISTING_COPY.md:40-46` is followed by that newer paragraph, which the draft's A2 quote (`:119-129`) stops short of.
- Fixed since the pinned commit: partly. The current tree adds a banner at draft lines 3-4 ("Flagged 2026-11-24 ... `app_settings.online_payment_enabled` was read `true` on 2026-11-22 and 2026-11-24 (`PAYMENTS.md` §1)"), flags the quoted records (`LISTING_COPY.md:32`, `PLAY_STORE_SUBMISSION.md` Payment info row, `APP_STORE_SUBMISSION.md:401`) and adds `OWNER_ACTIONS.md` section 65. The draft's body, its sequencing and its "still true today" sentence are unchanged.
- What is wrong: the draft is a dated record of 2026-11-13 and says so at several places, but line 97-98 asserts a present-tense conclusion that the repository itself contradicts at the pinned commit. The plan it proposes ("publish the four documents, then enter the forms, all before the switch") presupposes that no customer can yet pay by card. In the current tree `docs/PAYMENTS.md:42` records the switch true and 19 online orders paid on 2026-11-24 while (per the draft's own table at `:77-87`) the four legal documents still told customers card payment is not available. Inside the pinned tree the documents disagree: `docs/PAYMENTS.md:44` (pinned) still says the switch is false.
- Evidence: `docs/store/LISTING_COPY.md:48-52` (pinned) quoted above; `docs/PAYMENTS.md:42` and `:44` (current): "Updated 2026-11-24, read live about 12:15 UTC (read-only): `app_settings.online_payment_enabled` is `true` ... and 19 online orders have `payment_status` paid"; `docs/OWNER_ACTIONS.md` section 65 (current, line 6141): "the same rows, and the cash-only release-notes variant ... Read live 2026-11-24 ... it is `true`".
- How to reproduce or confirm: open the three files. The live value itself is **unknown to me** (no Production read); it is the repository's own later reads I rely on.
- Impact: an owner or agent following the draft's order of steps would treat the store forms and the cash-only listing as safe to leave until the switch, when the repository says cards were already being taken. The "Payment info: NO" answer, the cash-only listing and the "no card is taken in the app" TestFlight text are exactly the mismatch the draft exists to prevent.
- Confidence: confirmed that the repository contradicts the sentence; live state unverified.
- Suggested fix: direction only. Replace the present-tense "still true today" with a dated statement, move the banner's content into the body, and re-plan the order of steps for a switch that is already on (decide first whether to switch it off or to correct the documents and forms immediately).
- Live step implied: none for the draft; whether to switch online payment off, and publishing the four documents, are owner actions under CLAUDE.md section 5.

### F-DLG-09-S1-003 "Customer checkout is refused in TEST mode" omits the testing-phase exception, so "a tester's payment is a real charge" is not always true

- Severity: medium
- Aspect: Documentation truth, payment behaviour, store claims
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:96-98` ("Customer checkout is still refused in TEST mode (`supabase/functions/payment-initiate/index.ts:418`, `:495`)"), `:410` (C-CARD condition: "customer checkout is refused in TEST mode"), `:1073` (row 1: "`:418`, `:432`, `:495`, `:509` refuse customer checkout unless both the payment row and the attempt are `live`"), `:1084` (row 12: "refused in TEST mode ..., so a tester's payment is a real charge").
- Effective: yes.
- Fixed since the pinned commit: partly (code narrowed, draft not updated). Pinned `supabase/functions/payment-initiate/index.ts:29-31`, `:367-380`, `:441`, `:456`, `:521`, `:536` give way to `PAYMENT_ALLOW_TEST_CHECKOUT` (#493, 2026-11-18). In the current tree `index.ts:422-440` restricts the exception to customers listed in `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` (audit finding F-EFP-05-001, 2026-11-22), via `supabase/functions/_shared/paymentTestCheckout.ts`.
- What is wrong: the cited lines are no longer the refusal (pinned `:418` is `retireUnpayableSession`'s body, `:495` is a parameter list). The behaviour the draft states is now conditional: with `PAYMENT_ALLOW_TEST_CHECKOUT` exactly `'true'` a customer can pay a real order with Moyasar TEST keys, the order is confirmed and sent to the POS, and no money moves. So row 12's "a tester's payment is a real charge" and the TestFlight line "Online payments are real charges" (`:797-798`, proposed text for a beta description) are right only for live mode, and the C-CARD "mode `live`" condition is right but its parenthetical reason is incomplete. Whether the secret is set in Production is unknown to me.
- Evidence: `supabase/functions/payment-initiate/index.ts:367-369` (pinned): "The testing-phase exception to refuseTestModeCheckout (owner request, 2026-11-18). With PAYMENT_ALLOW_TEST_CHECKOUT exactly 'true', a customer may pay a real order with Moyasar TEST keys and test cards." and `:378-380`: `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`. `supabase/functions/_shared/moyasarVerify.ts:336-341` (pinned) states the same exception for confirmation. `docs/PAYMENTS.md` section "The testing-phase switch" (current line 525) and the checklist line 1412 ("`PAYMENT_ALLOW_TEST_CHECKOUT` is unset") confirm it is intended to be removed before go-live.
- How to reproduce or confirm: read the quoted functions; unit coverage is in `supabase/functions/_shared/paymentTestCheckout.test.ts` (not re-run).
- Impact: low to medium. A reader relying on the draft would believe a TEST-mode gateway can never produce a paid order; a tester told "this is a real charge" may be told wrongly, and the go-live checks the draft proposes (C-CARD "mode `live`") do not mention that the secret must be unset.
- Confidence: confirmed (code read).
- Suggested fix: direction only. Add the exception and the "must be unset before live" condition to C-CARD and to the TestFlight note, and re-cite the lines.
- Live step implied: none (reading the secret's state is a Phase 7 read).

### F-DLG-09-S1-004 Refund and duplicate-payment statements are overtaken by the cancel-refund migration and the duplicate watchdog rule

- Severity: medium
- Aspect: Documentation truth, refund terms, App Review notes
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:1222-1228` ("An admin cancelling a paid online order refunds nothing automatically ... The code refunds automatically only a paid order that never reached the POS after the customer's resends"), `:917-921` ("the refund would be by hand in the Moyasar dashboard (`OWNER_ACTIONS.md` §47.20)"), `:925-928` ("nothing refunds it automatically and nothing alerts on it (`PAYMENTS.md` §10, §12; product gap PG-02)").
- Effective: yes (the sentences are still in the draft).
- Fixed since the pinned commit: yes for the facts, no for the draft. Pinned tree: `supabase/migrations/20261018_refund_cancelled_paid_orders.sql:1-6` ("a cancelled paid card order is refunded automatically, in full ... THE OWNER'S DECISION, 2026-11-19 ... The hand procedure ... is retired from the moment this file is applied") and `supabase/migrations/20261013_payment_refund_visibility.sql:46,710-729` (critical watchdog rule R15 `DUPLICATE_PAYMENT_RECORDED` on `failure_code = 'duplicate_payment'`). Current tree: `docs/MIGRATIONS.md` ledger row 123 records the cancel-refund file applied (live version prefix 20261119); `docs/readiness/20261113-card-payments-gaps.md:126` (PG-02) says R15 to R17 are "live since 2026-11-17".
- What is wrong: the draft says no store text mentions refunds "deliberately" because the code refunds nothing on cancellation and alerts on nothing for duplicates. Both statements were true on 2026-11-13 to 2026-11-14 and are false from 2026-11-17 (alert) and, once the cancel-refund file is applied, from 2026-11-19 (cancel refund). The pinned copy of this file (and the current one) still tells the owner that a reviewer's completed payment would be refunded by hand and that a duplicate raises no alert. Duplicates are still refunded by hand (owner decision D2, 2026-11-17), so only the cancel and the alert parts moved.
- Evidence: the migration header quoted above; `supabase/migrations/20261013_payment_refund_visibility.sql:710-729` (R15 rule body, pinned).
- How to reproduce or confirm: open the two migration files and the gaps file row for PG-02.
- Impact: a wrong promise or a wrong omission in review notes and in the refund-wording decision (D2, D3) that the draft defers to. The draft already warns "'we refund it' would be a promise that rests on someone noticing"; with R15 live that rests on an alert instead, which changes who has to act.
- Confidence: confirmed for the repository; whether the cancel-refund file was applied at the pinned date is unknown to me (pinned `docs/MIGRATIONS.md:1779` says not applied; current row 123 says applied).
- Suggested fix: direction only. Re-state the refund sentences from the current ledger and from the R15 rule, and note which parts remain manual.
- Live step implied: none.

### F-DLG-09-S1-005 "Deleting the account deletes the payment records" (PG-06) and "both ON DELETE CASCADE" are no longer true once the retention migration is applied

- Severity: medium
- Aspect: Documentation truth, retention, Data Safety purpose answer
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:602` ("`payment_records.checkout_session_id` and `checkout_sessions.customer_id`, both `ON DELETE CASCADE`, read live 2026-11-13"), `:630` ("add _Fraud prevention, security, and compliance_ only once payment records are kept as financial records; today deleting the account deletes them (product gap PG-06)"), `:1078` (row 6: "live FKs, both `ON DELETE CASCADE`"), `:1279-1286` (open decision 2: "needs payment records to survive account deletion first").
- Effective: yes at the pinned commit (the file that changes it is not in the pinned tree; pinned migrations end at the 20261018 file).
- Fixed since the pinned commit: yes. Current tree `supabase/migrations/20261023_payment_records_retention_and_limits.sql:1-60` makes the FK `ON DELETE SET NULL`, adds a trigger for order-less attempt records and records the finding as F-DBM-04-001; `docs/MIGRATIONS.md:1829` (row 126) says "Applied 2026-11-22 07:23:01 UTC on explicit owner approval".
- What is wrong: the Play row 2.1 and the "why is it collected" answer present account deletion as deleting the payment records and make the extra purpose conditional on that. After the apply the paid payment record of a retained order survives erasure (`payment_records_detached` is reported in the erasure summary), so the condition the draft sets for adding the purpose is met, and the "read live" FK text is wrong. The Play row also says "Not processed ephemerally: it is stored" and keeps the data linked to the account: after the change a record on a retained order loses its session link but remains tied to the order, which keeps the customer id on the order row; the draft's linkage argument ("to the checkout session and so to the account") should be re-derived.
- Evidence: migration header quoted at `20261023_payment_records_retention_and_limits.sql:13-47`; `docs/MIGRATIONS.md:1829`.
- How to reproduce or confirm: read the migration; on a local clone one could query `pg_constraint` for the FK action (not run: not needed for a documentation finding).
- Impact: the owner may decline an accurate purpose answer, and the Data Safety "linked to the account" reasoning is stale.
- Confidence: confirmed that the repository records the change; the live FK action is unknown to me.
- Suggested fix: direction only. Update rows 6 and 2.1 and decision 2 from the migration, and re-check which identifiers remain on a retained payment record.
- Live step implied: none.

### F-DLG-09-S1-006 Every `path:line` in the quoted records and in the proposed text has drifted; the quoted text is intact but the proposed claim rows would paste citations that were already stale at the pinned commit

- Severity: low
- Aspect: Documentation truth (references resolve), maintainability
- Where: quoted-record headers at `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:104-358` (22 headers) and the code citations at `:409-410`, `:601-602`, `:630`, `:700-701`, `:1073-1085`.
- Effective: yes (the references are in the file and mostly do not resolve in the pinned tree).
- Fixed since the pinned commit: no (the current tree drifted further, plus the five records that gained "Flagged 2026-11-24" text).
- What is wrong: content is exact, positions are not. Pinned offsets: `LISTING_COPY.md` 40-46 (cited 39-45), then +17 for 116-117, 158-159, 188, 202 (and the "lines 130-169 / 88-127 / 170 / 128 / 204 / 190" in `:132-160` are really 147-186, 105-144, 187, 145, 221, 207); `PLAY_STORE_SUBMISSION.md` +12 for 465-479 and +17 for 548-576, 582-583, 748, 770-774; `APP_STORE_SUBMISSION.md` +3 for 388-404, +4 for 463-466, 562-580, +2 for 898, 911-937. Code: `payment-initiate/index.ts` 418/432/495/509 are really 441/456/521/536 (and 414-416/491-493 are 439/465/519/543; `:456`/`:529` description literal is 482/558); `moyasar.ts` is exact up to about line 484 and then +41 (sanitizer 742-768 is 783-810, 726-740 is about 767-781, 900-920 and 959-975 about 941-961 and 1000-1016, 1096-1100 about 1137-1141); `moyasarVerify.ts` 306-310/332-333/524/197-198/473-474/144-263 are about 313-320/337-340/531/214-215/496-497/161-278 and the `paymentSync` call at 485-487 is 504-514; `apps/mobile/src/lib/payment.ts:50-54` is 56-61 (this citation is also inside the proposed C-CASH and C-CARD rows, `:409-410`); `mappers.ts:407` is 440; `strings.ts:138, :504` are 143 and 539; `checkout.tsx:1-5, :7-10, :173-175, :179-187, :221` are 1-5, 7-8, about 190-193, 197-205, 239; `CheckoutScreen.tsx:286-297, :721-733, :907-908` are no longer the recovery code (it is at 319, 824 and 988 in pinned); `pendingSession.ts:70, :83` are 90. Exact still: `moyasar.ts:124-132, 259-260, 264-269, 336-354, 373-386, 384, 399, 427-441, 483-484`, `moyasarHttp.ts:20-37`, `webviewPolicy.ts:86-89`, `PaymentDetails.tsx:91`, `TotalsCard.tsx:65-84`, `lazywait-webhook/index.ts:15-17`, the migration citations at `20261003_moyasar_only_payments.sql:253, 290-302, 306-313, 405-406`, `20260712_checkout_sessions.sql:53`, `20260918_loyalty_earn_on_settlement.sql:65`, `20260912_export_my_data.sql:73-76`, `PAYMENTS.md:15`.
- Evidence: script output (quoted blocks vs cited lines, both trees) and the line reads listed in the method section.
- How to reproduce or confirm: for each header, `sed -n 'a,bp' <path>` in the pinned tree and compare with the block.
- Impact: low. The draft anchors them to a named commit, which is the right way to cite, but the proposed rows are meant to be pasted into live records (`LISTING_COPY.md`, Play and App Store submission files) where a citation with no anchor commit will not resolve.
- Confidence: confirmed.
- Suggested fix: direction only. Cite by symbol (function or section name) in the text that will be pasted, and keep line numbers only inside the draft with the anchor commit.
- Live step implied: none.

### F-DLG-09-S1-007 The quoted Play "eleven types are collected" disagrees with the twelve "Yes" rows of the table it sits beside

- Severity: low
- Aspect: Documentation truth (counts)
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:231` (quoted, unchanged record text: "The table above; eleven types are collected"); source `docs/PLAY_STORE_SUBMISSION.md:599` (pinned).
- Effective: yes (the record text is wrong; the draft's proposed replacement at `:608` drops the number, so the draft does not propagate it).
- Fixed since the pinned commit: no (`PLAY_STORE_SUBMISSION.md:601` current is the same text).
- What is wrong: `PLAY_STORE_SUBMISSION.md:477-490` (pinned) lists twelve rows with Collected = Yes (name, phone number, email, address, precise location, approximate location, purchase history, user IDs, other user-generated content, crash logs, diagnostics, device or other IDs), plus two NO rows. `GO_LIVE_READINESS.md` row C5 says "All thirteen data types". The draft quotes the row as the "current text" without noticing that its count does not match.
- Evidence: counted from the pinned table lines 477-490.
- How to reproduce or confirm: count "Yes" rows in the table at `PLAY_STORE_SUBMISSION.md:477-490`.
- Impact: low; a form-entry cross-check by the owner would not reconcile.
- Confidence: confirmed (count), but what Google counts as a "type" in its form is not something I can check offline.
- Suggested fix: direction only. Re-count when the row is rewritten, or drop the number.
- Live step implied: none.

### F-DLG-09-S1-008 App Review guideline numbers: the "hidden, dormant, or undocumented features" quote is attributed to 2.5.19

- Severity: info
- Aspect: Documentation truth (external citations)
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:953-959` ("guideline 2.3.1(a) asks for 'All new features, functionality, and product changes' to be 'described with specificity in the Notes for Review section', and 2.5.19 says 'Don't include any hidden, dormant, or undocumented features in your app'"); also `:1084` row 13 ("Guidelines 2.3.1(a) and 2.5.19").
- Effective: unknown.
- Fixed since the pinned commit: not applicable (unchanged in both trees).
- What is wrong: from my recollection of the guidelines both quoted sentences sit in 2.3.1(a), and I cannot place the "hidden, dormant, or undocumented" sentence under 2.5.19. I did not fetch the page, so this is **suspected**, not confirmed.
- Evidence: none from the repository (the draft's source is the Apple page read 2026-11-13, a snapshot I cannot reach).
- How to reproduce or confirm: read the current App Review Guidelines, sections 2.3.1 and 2.5.
- Impact: a wrong guideline number in review notes costs nothing in review, but would look careless to a reviewer.
- Confidence: suspected; the owner or a later reader with the page open settles it.
- Suggested fix: direction only. Check the number against the live guidelines before the notes are pasted.
- Live step implied: none.
