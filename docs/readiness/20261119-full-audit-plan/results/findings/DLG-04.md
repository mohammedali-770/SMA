# DLG-04 findings: cancellation and refund policy draft (card payments)

Package file: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md`
(594 lines), read in full from disk at the pinned tree, lines 1-594, in three
consecutive ranges. The blob equals `ledger.tsv`. The file is byte-identical in
the current tree (`diff` of pinned against `auditcur3`, empty), so every
"Fixed since" line below says "no" for the document itself; what moved is the
code and the sibling documents it describes. The package has no code units
(`units.tsv` holds no DLG-04 row), so no units file is written.

Method, per PLAN.md section 5.1 and 5.8:

- Every `path:line` citation (about 100 distinct) was extracted by script and
  checked: the file exists, the line is inside it, and the cited line says what
  the document says it does. Results are in the claims note.
- The English and Arabic proposed text were compared clause by clause for all
  seven edited sections. Parity holds (see the claims note); no finding.
- Each code claim was re-read in the pinned tree and again in the current tree
  (`50a2241`).
- Claims about live state (the stored `v2.0` row, cron state, `order_refunds`
  row count, payment row mode) are left for Phase 7 and marked so in the claims
  note.
- Searches that found nothing were first run on a known positive (for example
  `legal_documents`, which does match in migrations).

No critical or high findings. The draft is unpublished, so no customer has been
told anything false by it. The three medium findings matter because the file
describes itself as "ready to paste" and was last revised on 2026-11-14, before
three owner decisions and four merged changes that overtake it.

### F-DLG-04-001 The draft says a cancelled paid order is refunded by hand; the code and the app now refund it automatically

- Severity: medium
- Aspect: documents, legal promise against behaviour
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:183` and `:229` (CANCELLING line 3, EN and AR), `:204`, `:205`, `:207` and `:250-253` (ONLINE PAYMENT REFUNDS lines 5, 6 and 8, EN and AR), `:293` (row 4), `:363` (D1), `:447` (REF-5), `:555-582` (final-review K6 and C10 entries, which still treat D1 as an open decision)
- Effective: yes (it is the text a publisher would paste; the code it contradicts is merged and, per the current ledger, applied)
- What is wrong: the proposed policy says "our team refunds the amount you paid ... once the order is cancelled" and row 4 says `admin_set_order_status` "writes no refund and no `order_refunds` row, and the enrolment predicate cannot match a cancelled order". Since `20261018120000_refund_cancelled_paid_orders` the enrolment trigger adds an `ELSIF` that opens a full refund when a paid online order becomes cancelled, on the owner's decision of 2026-11-19 ("do the auto refund"). The app already tells the customer so: `oc_cancelled_refund_pending_body` says "Your payment is being refunded to your card automatically." The draft's own D1 row gives the replacement wording ("is refunded automatically") and says to use it once the change is deployed. Published as drafted, the policy would say a person refunds, while the order screen says the system does, and staff would be told by the policy to expect manual work that the code now does.
- Evidence: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:1-6` ("a cancelled paid card order is refunded automatically, in full ... THE OWNER'S DECISION, 2026-11-19, in conversation: 'do the auto refund'") and `:52` (reason `order_cancelled`); `apps/mobile/src/i18n/strings.ts:412` (pinned) and `:420` (current), `oc_cancelled_refund_pending_body: 'Your order was cancelled. Your payment is being refunded to your card automatically.'`; `docs/PAYMENTS.md:689-700` (pinned) documents the cancel refund; `docs/MIGRATIONS.md:1826` (current) ledger row 123 records it applied (live version `20261119051739`, found applied by a live read on 2026-11-22). Draft row 4 at `:293`: "It writes no refund and no `order_refunds` row, and the enrolment predicate cannot match a cancelled order (row 6)." Draft D1 at `:363`: "the code refunds a cancelled paid order only by hand (product gap REF-5)".
- How to reproduce or confirm: `grep -n "elsif tg_op" supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql` and read lines 200-270; on the local chain clone, set a paid online order to cancelled and read `order_refunds`. Not executed here: the effect is a repository fact and the file's own header and test block state it.
- Impact: a publisher following the file copies a refund promise that differs from product behaviour in the one place the owner decided differently. The customer-facing result is understated rather than harmful (a refund is promised either way), but the two documents the customer sees disagree, and D1 is listed as an open owner decision when the owner has decided it.
- Confidence: confirmed (code and app copy read; live application state is the ledger's claim and belongs to Phase 7)
- Suggested fix: re-base the draft on the current code: close D1, restate rows 4 and 6, REF-5 and the three ONLINE PAYMENT REFUNDS lines as "refunded automatically", add the order-progress limit from `20261022120000`, and add a dated "superseded since" note at the top.
- Live step implied: none for the document. Publishing the legal row is a CLAUDE.md section 5 action.
- Fixed since the pinned commit: no. The document is unchanged at `auditcur3/docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md`, same lines. The code half was fixed before the pin (`20261018120000`), so the defect is the document lagging, still present at current.

### F-DLG-04-002 The "do not resend a cancelled order" sentence and its evidence are obsolete: cancelled orders can no longer be resent

- Severity: medium
- Aspect: documents, truth of comments
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:204` (last sentence) and `:250` (AR), `:304` (row 15), `:374` (D12), `:444` (REF-2), `:527` (S5 in the fix log)
- Effective: yes
- What is wrong: the draft asserts that `request_customer_pos_resend`, both sync claims and `order_refund_due` never mention `cancelled`, that the receipt "works out its state without `orders.status`", and that after cancelling "a cancelled order can still be resent to the kitchen". All of that was true at `04eb351` and is false at the pin. `20261012120000_cancelled_orders_guard` makes the resend RPC refuse a cancelled order with reason `order_cancelled`, makes both claims skip it, and stops refund enrolment for it; `20261015120000_cancelled_order_followups` stops the last-moment send and the admin Retry. The app has an `order_cancelled` state (`orderConfirmation.ts:24-39`) and the string `oc_resend_cancelled`. D12 says to delete the sentence "once the resend check, the sync claims, the sync worker and `order_refund_due` ignore `status = 'cancelled'`, and the receipt hero shows 'Cancelled'"; every one of those conditions is now met, so the sentence the policy would tell customers is a workaround for a bug that is closed.
- Evidence: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:26-27` ("request_customer_pos_resend refuses a cancelled order with {outcome:'unavailable', reason:'order_cancelled'"); `:32-34` (claims never take a cancelled order); `supabase/migrations/20261015120000_cancelled_order_followups.sql:1-2`; `apps/mobile/src/features/orders/orderConfirmation.ts:24` ("The order was cancelled. Never derived from the POS columns") and `:29` (`| 'order_cancelled'`); `apps/mobile/src/i18n/strings.ts:417`: `oc_resend_cancelled: 'This order was cancelled, so it was not sent to the branch.'`. Draft `:304` row 15: "Live `request_customer_pos_resend` ... never mention `cancelled`".
- How to reproduce or confirm: `grep -n "cancel" apps/mobile/src/features/orders/orderConfirmation.ts` returns 24 lines at the pin (the draft's evidence says there are none that matter); `grep -c cancelled supabase/migrations/20261012120000_cancelled_orders_guard.sql`.
- Impact: customers would be told not to do something the system already prevents, and the draft's product-gap register (REF-2, PG-03) reports an open defect that is closed. A reader auditing readiness from this file over-counts open gaps.
- Confidence: confirmed
- Suggested fix: delete the sentence and D12, mark REF-2 closed, and correct row 15 to describe the guard.
- Live step implied: none (the guard migration is recorded applied on 2026-11-14 in `docs/readiness/20261113-card-payments-gaps.md:11`).
- Fixed since the pinned commit: no for the document (unchanged at current, same lines); yes for the code (current `auditcur3/apps/mobile/src/i18n/strings.ts:425`).

### F-DLG-04-003 Refund visibility claims are false at the pin: there is an attempt cap, a back-off, an alert rule and a console card

- Severity: medium
- Aspect: documents, truth of claims
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:202` and `:248` (the customer-triggered "[N] days" sentence), `:296` (row 7), `:370` (D8), `:443` (REF-1), `:521` (B1 in the fix log), `:546` (R9)
- Effective: yes
- What is wrong: row 7 and REF-1 state "no attempt cap", that stuck refunds "never reach `list_failed_order_refunds()`", that "nothing in the console calls `list_failed_order_refunds()` or renders `refund_state`", and that "`REFUND_STUCK` is not implemented (`ORDER_INTEGRITY_WATCHDOG.md:186-189`)". At the pin: `20261016120000_refund_retry_backoff` adds a 5-minute doubling back-off capped at 6 hours, marks a refund `failed` after 10 attempts, and adds rule R18 `REFUND_STUCK`; `20261013120000_payment_refund_visibility` adds the admin card; the console shows it (`src/components/admin/view/orders/PaymentsNeedingAttentionCard.tsx`, read through `src/lib/api.ts:715` `attention()`). The watchdog document now has R18 at `docs/ORDER_INTEGRITY_WATCHDOG.md:97` and `:225`, and the cited lines 186-189 are about R10/R12 disjointness, not R18. D8's alternative sentence ("If an automatic refund cannot be completed, our team completes it and contacts you") was conditioned on exactly these four things, and they now exist, yet the draft keeps the weaker "contact us after [N] days" wording and leaves `[N]` open.
- Evidence: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1-5` ("REFUND RETRY BACK-OFF, ATTEMPT CAP AND STUCK ALERT"), `:43` and `:395` (`retry_limit_reached`); `docs/ORDER_INTEGRITY_WATCHDOG.md:97` (row 18 `REFUND_STUCK`); `docs/readiness/20261113-card-payments-gaps.md:18-26` (owner decisions 2026-11-17, applied 2026-11-18). Draft `:296`: "no watchdog or health rule reads `order_refunds`, and `REFUND_STUCK` is not implemented"; `:370` D8's switch condition.
- How to reproduce or confirm: `grep -n "REFUND_STUCK" docs/ORDER_INTEGRITY_WATCHDOG.md` (matches at 97, 225); `grep -rn "PaymentsNeedingAttentionCard" src --include=*.tsx -l`.
- Impact: the draft would publish a customer duty ("contact us if the status has not changed") that the platform now covers with an alert, and keeps an owner decision open that the owner closed with numbers on 2026-11-17.
- Confidence: confirmed
- Suggested fix: update rows 7 and 9, REF-1 and D8 to the cap, the back-off, R14/R15/R18 and the card; decide whether to adopt D8's alternative sentence.
- Live step implied: none.
- Fixed since the pinned commit: no for the document; yes for the code (all three migrations are merged before the pin).

### F-DLG-04-004 The draft contradicts itself on whether duplicate payments are alerted

- Severity: low
- Aspect: documents, internal contradiction
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:209` and `:255` (line 10, "We may not notice some payments unless you tell us"), `:298` (row 9: "nothing alerts on them and the console has no list"), `:448` (REF-6) against `:364` (D2)
- Effective: yes
- What is wrong: D2 records that on 2026-11-17 the owner decided "by hand" and that the case is now "alert, refund by hand", through the R15 `DUPLICATE_PAYMENT_RECORDED` row on the admin card, live since `20261013120000` was applied. Row 9 and REF-6 in the same file still say nothing alerts and the console has no list. The proposed customer sentence says "We may not notice some payments unless you tell us", which D2 itself says "moves to 'Our team also refunds'" but states "That wording change is not made here". A reader gets two incompatible states in one file.
- Evidence: `:364` "D2 ... DECIDED 2026-11-17 by the owner: by hand, ... from the R15 `DUPLICATE_PAYMENT_RECORDED` row on the admin card"; `:298` "**nothing alerts on them** and the console has no list (`PAYMENTS.md:594-601`)".
- How to reproduce or confirm: read the three places side by side.
- Impact: the customer text would ask customers to report payments the team's own alert already surfaces; low harm, but it is the one place the draft's own internal record disagrees.
- Confidence: confirmed
- Suggested fix: make rows 9 and REF-6 follow D2, and change line 10 as D2 says, with D3.
- Live step implied: none.
- Fixed since the pinned commit: no (document unchanged at current, same lines).

### F-DLG-04-005 About 40 of about 100 code citations no longer point at the cited text

- Severity: low
- Aspect: documents, references that do not resolve
- Where: throughout; the largest groups are `apps/mobile/src/i18n/strings.ts` (every line cited in the document, for example `:374`, `:375`, `:377`, `:383-385`, `:204`, `:346`, `:370`, AR `:693`, `:714`, `:718`, `:719`, `:721`, `:727-729`), `docs/PAYMENTS.md` (`:635-637`, `:330-337`, `:377-385`, `:341`, `:594-601`, `:73-75`, `:126-130`, `:313-315`, `:216-219`, `:616-620`, `:545-547`, `:467-472`), `docs/ORDER_CONFIRMATION_FLOW.md` (`:1277-1282`, `:1665-1671`, `:1203-1206`, `:1257-1260`, `:1225-1227`), `docs/integrations/Moyasar_API_Reference.md` (`:228`, `:236-245`, `:244-245`), `src/lib/api.ts:798`, `apps/mobile/src/features/orders/view/ConfirmationHero.tsx:65`, `.../OrderCard.tsx:18,22`, `.../CheckoutScreen.tsx:776-781`, `apps/mobile/src/lib/payment.ts:50-55`, `.../pendingSession.test.ts:52`, `.../orderConfirmation.ts:104-108` and `:150-155`
- Effective: yes
- What is wrong: the document pins its code to `04eb351` (`:285`) but cites by line number into files that other changes have since edited, so the line no longer holds the cited text. Examples measured at the pin: `strings.ts:374` is a comment, while `oc_failed: 'Order not placed'` is at `:398` (Arabic at `:763`, not `:718`); `payment.ts:50-55` is a comment about the web build, not about delivery orders being payable online; `CheckoutScreen.tsx:776-781` is the loyalty channel comment, the zero-total branch is near `:878`; `src/lib/api.ts:798` is a zone comment (the `refund_state` column list is at `:870`); `apps/mobile/src/services/api.ts:798` does not exist (the file has 789 lines). The citations in migrations and Edge Functions held (checked, see the claims note).
- Evidence: script output in the claims note; for example `sed -n 398p apps/mobile/src/i18n/strings.ts` prints `oc_failed: 'Order not placed',` and `sed -n 374p` prints a comment starting `// Every string states the REAL backend state.`
- How to reproduce or confirm: run the citation script described in the claims note, or open any cited line.
- Impact: a fact-checker or counsel following the draft's evidence trail cannot confirm it. Section 5.8 requires every `path:line` to resolve.
- Confidence: confirmed
- Suggested fix: cite symbols (`oc_failed`, `deriveCustomerOrderState`) or a commit-pinned permalink instead of bare line numbers into prose documents and string tables.
- Live step implied: none.
- Fixed since the pinned commit: no (document unchanged at current; strings drifted further, `oc_failed` is at `:~406` there).

### F-DLG-04-006 The draft's promise of an automatic full refund after failed resends is not unconditional once refunds stop for orders staff have progressed

- Severity: low
- Aspect: documents, promise against behaviour
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:201` and `:247`
- Effective: unknown (applies to the current tree; the pinned tree enrolled the refund whatever the order's progress)
- What is wrong: line 2 says that if an order still cannot be sent "the full amount you paid is refunded automatically". After the pin, `20261022120000_pos_resend_refund_guards` undoes the POS-failure enrolment for an order whose status is neither `received` nor `cancelled`, and `claim_order_refund` hands the worker only those two statuses. An order the branch took by hand and staff moved on to preparing therefore no longer gets the automatic refund, and is left "for a human". The draft does not mention this carve-out, and no customer-facing wording covers it.
- Evidence: `auditcur3/supabase/migrations/20261022120000_pos_resend_refund_guards.sql:53-61` (item 4, `claim_order_refund` "only while its order is 'received' or 'cancelled'" and a refund already on a progressed order "is left 'pending' for a human") and `:62` onward (item 5, the new trigger undoes the enrolment). Not present in the pinned tree (`ls auditplan/supabase/migrations` ends at `20261018120000`).
- How to reproduce or confirm: read the cited migration at the current tree; local execution was not needed for a text claim.
- Impact: narrow; it applies only to an order that reached the POS by hand while the system recorded failure. The promise is still true in the common case.
- Confidence: likely (the migration is applied per the current ledger, row 128; whether the policy should carve it out is a product decision)
- Suggested fix: when re-basing the draft, state the condition or add a "contact us if you were told it would be refunded and it was not" fallback.
- Live step implied: none.
- Fixed since the pinned commit: partly: the guard is in the current tree, and the document is still not updated for it.

### F-DLG-04-007 The quoted live `v2.0` text and its hashes cannot be checked from the repository

- Severity: info
- Aspect: documents, unverifiable live claim
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:66-72` (live state), `:76-149` (quoted live text), `:545` (R8, per-line md5 comparison)
- Effective: unknown
- What is wrong: nothing is wrong that can be shown. The draft quotes the stored `cancellation_refund_policy` row (`v2.0`, 1 533 EN and 1 219 AR characters, md5 `5a67d9d5` and `91607002`) and says every kept line was hashed against it. The row's text is not in any migration, source file or HTML page in the tree (`grep -rIl "CANCELLING AN ORDER"` finds only this draft and the terms draft), so no repository artifact can reproduce it. The claim "kept text is byte-identical to live" stays unverifiable offline. Also marked for Phase 7: `online_payment_enabled = false`, payment row `moyasar` enabled in test mode, cron job `payment-refund-worker` inactive, `order_refunds` with 0 rows. Other repository records show some of these moved after 2026-11-13 (for example refund rows and cron state in `docs/readiness/20261113-card-payments-gaps.md:11-26`).
- Evidence: `grep -rIl "CANCELLING AN ORDER" .` returns only the two draft files; `grep -rIl legal_documents supabase/migrations` returns `20260712140000_legal_documents.sql` and others, so the search path works (known positive).
- How to reproduce or confirm: a read-only catalog and aggregate read of `legal_documents` in Phase 7 (lengths and md5 of the two content columns, no row text needed).
- Impact: none today; it limits how far the draft's "byte-identical" claim can be audited.
- Confidence: suspected (cannot be settled offline)
- Suggested fix: none for the document; keep the live read in Phase 7.
- Live step implied: none (read-only).
- Fixed since the pinned commit: not applicable.
