# DLG-06 findings: payment policy, card payments draft

Package file: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` (865 lines, blob dde5e60be785), read in two slices (1-650 and 651-865), consolidated here.

Pinned tree: fe53628. Current tree: default-branch tip 50a2241. The draft differs between the two trees at four places only (lines 584, 604, 702-703 and 785, all re-anchors of code citations made on 2026-11-24), so every statement below is present in both trees at the same line unless a finding says otherwise.

What the document is: an unpublished, owner-decision draft of the new `payment_policy` text for card payment through Moyasar (English and Arabic), with the evidence behind each sentence, the open owner decisions, the product gaps, a fix log and two review passes. Nothing in it is live.

Slice method, summarised. Both slices rebuilt the document's own hashes and character counts from its text (match: 1267 and 1091 characters for the live v2.0 text, 7052 and 6292 for the whole-document blocks, md5 values at lines 48-49). English and Arabic were compared clause by clause with no clause missing from either side. About 52 code anchors in lines 1-650 and about 37 citations in lines 651-865 were resolved against 04eb351, the pinned tree and the current tree. Every search that returned nothing was first run on a known positive. Claims about Production were not verified (see F-DLG-06-011).

Consolidation. Slice ids map to final ids as follows. Slice 1: S1-001 to 002, S1-002 to 004, S1-003 to 006, S1-004 to 007, S1-005 to 009 (merged with S2-002), S1-006 to 005, S1-007 to 008 (merged with S2-001), S1-008 to 010, S1-009 to 011. Slice 2: S2-001 to 008, S2-002 to 009, S2-003 to 003. Finding 001 is new: it comes from reading the two slices against each other and against the current tree. Slice 1 states in two places that online payment is off live; slice 2 found a newer repository record that says it is on.

## Findings

### F-DLG-06-001 The draft's publication precondition (all four policies published before online payment is switched on) is contradicted by a newer repository record that says online payment is on and 19 online orders are paid

- Severity: high
- Aspect: Documentation truth (X17), legal text, payments (X03), live state (Phase 7)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:1-8` (status banner "Not published"), `:11-37` (publishing plan: published together "before `OWNER_ACTIONS.md` §47.18 (online payment on)", text kept true "while online payment is still off"), `:52-59` (live context: `online_payment_enabled` false), `:81` (the live v2.0 sentence "We have not yet selected an online payment provider"), `:276` (row 1, "live false"), `:462`; against `docs/OWNER_ACTIONS.md:4358` and `:4366`, `docs/OWNER_ACTIONS.md:6141-6152` (section 65), `docs/RECORD_OF_PROCESSING.md:142-147` (all current tree)
- Effective: unknown (the current-tree records are repository statements about Production, not read live here; the pinned tree carries no record that online payment was turned on)
- What is wrong: the draft is built on one ordering: the new text goes live first, online payment is switched on afterwards. Its own reason is a promise in the live v2.0 policy, quoted at lines 27-29: "If we add card payment, we will name the provider in this policy and in the Privacy Policy before the option appears in the app." The current tree's records say the order was reversed. Read read-only on 2026-11-24, `app_settings.online_payment_enabled` is TRUE, the refund job is active and 19 online orders have `payment_status` paid. The same records say it is not known whether the live `privacy_policy`, `payment_policy`, `cancellation_refund_policy` and `terms_conditions` were edited to name Moyasar, and that `RECORD_OF_PROCESSING.md` item 6 still records that the privacy policy did not. The draft file itself was not updated: its banner still says "Not published", its live-context block still says the switch is false, and no line points at the newer record. If the live policies were not edited, customers are paying by card while the live payment policy still says card payment is not available and the live privacy policy names no card processor.
- Evidence: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:35-37`: "so the text stays true between that session and §47.18, while online payment is still off." Against `docs/OWNER_ACTIONS.md:4358` (current): "**Newest read, 2026-11-24 (read-only, about 12:15 UTC): `app_settings.online_payment_enabled` is TRUE, the `payment-refund-worker` cron job is ACTIVE, and 19 online orders have `payment_status` paid.**"; `:4366`: "Online Payment was still off at that read (on by 2026-11-22, see the newest read above)"; `:6152`: "whether the live `privacy_policy`, `payment_policy`, `cancellation_refund_policy` and `terms_conditions` have been edited to name Moyasar (§47.15; `RECORD_OF_PROCESSING.md` item 6 still records that the policy did not), and whether the 19 paid orders include test-card payments under the `PAYMENT_ALLOW_TEST_CHECKOUT` exception". Positive control: `grep -n "Newest read" docs/OWNER_ACTIONS.md` finds line 4358 in the current tree and nothing in the pinned tree, which is why the pinned tree cannot show this.
- How to reproduce or confirm: Phase 7, catalog and aggregate reads only. `app_settings.online_payment_enabled`; the active `payment_policy`, `privacy_policy`, `cancellation_refund_policy` and `terms_conditions` rows (version, effective date, md5 and length of both languages, compared with the draft's 0f883dcd5952 and 44e5b1f44f5a for payment_policy); count of paid online orders split by live and test mode. Do not select customer rows.
- Impact: if the switch is on and the policies are unedited, the live legal text contradicts live behaviour on a money channel, and the promise quoted from v2.0 has been broken. The draft's advice ("publish together, before turning online on") can no longer be followed as written; an operator who follows it literally will treat the problem as a future one. Nothing in this package changes customer behaviour, but the owner needs the question answered before reading the draft as a plan.
- Confidence: suspected. The contradicting record is itself an unverified repository statement, and the records say the policy-edit question is unknown. What would settle it: the Phase 7 reads above.
- Suggested fix: direction only. Add an as-of banner to the draft pointing at the 2026-11-24 record, and restate the publishing plan for the case where online payment is already on. The owner decides the order of publication (CLAUDE.md §5).
- Live step implied: none for the document; read-only Phase 7 reads. Publishing any legal text and the state of the payment switch are owner actions (CLAUDE.md §5 and §6).
- Fixed since the pinned commit: no. Current draft lines 1-59 are identical to the pinned file; the newer record sits in `OWNER_ACTIONS.md`, which this package does not own.

### F-DLG-06-002 The refund-promise decision (PAYING ONLINE paragraph 5 brackets, Open decision 3, PAY-4) rests on premises that are stale in three ways

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), legal text
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:165` (English bracket), `:194-195` and `:255` (Arabic bracket), `:224`, `:286` (row 11), `:361-367` (Open owner decision 3), `:569-575` (PAY-4)
- Effective: yes (the draft is unpublished, but it is the text the owner decides from)
- What is wrong: three statements no longer hold.
  1. "nothing alerts staff to these payments" (`:165`, `:194`, `:224`, `:286`, `:365-366`, `:570`). Since the payment-refund-visibility migration (file prefix 20261013, applied 2026-11-17) the watchdog has critical rules R15 (duplicate payment), R16 (verification mismatch) and R17 (finalize or confirm failure), and an admin-only card lists each payment with its Moyasar id to refund by hand. They reach the console's alert inbox; they reach nobody outside it until external alert email is on.
  2. The bracket tells the owner to settle the refund promise "with cancellation_refund_policy D2 and D3". D2 is no longer open: the refund draft records it as DECIDED on 2026-11-17 by the owner, refund by hand.
  3. The quoted refund-draft promise, `"we will refund it once we have confirmed it with Moyasar"` (`:165`, `:365`) and its Arabic form (`:194`, `:255`), is the refund draft's first wording, which that draft replaced: it now reads "Once we have confirmed with Moyasar that the payment was taken and was not used for any order, we will refund it." (refund draft line 209; its row 19 explains the replacement, and its line 364 already notes that this draft "quotes this line's first wording").
- Evidence: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:165`: "...because nothing alerts staff to these payments and each is refunded by hand in the Moyasar dashboard. The Cancellation & Refund Policy draft currently promises one (\"we will refund it once we have confirmed it with Moyasar\")." Against `docs/readiness/20261113-card-payments-gaps.md:126` (PG-02: "Partly fixed, merged in #472 ... live since 2026-11-17, when the migration was applied ... R15, R16 and R17 are critical watchdog rules"), `docs/PAYMENTS.md:1350-1351` (pinned: "Refund and payment problems reach the console's alert inbox since ... applied on 2026-11-17"; the same file's section 10 still carries a leftover "Live today, nothing alerts on it either" at `:1220`, directly above "live since 2026-11-17", a contradiction inside that document for its own package; the current tree rewrote it at `:1471` to "Before 2026-11-17 nothing alerted on it"), `supabase/migrations/20261013…_payment_refund_visibility.sql:46,710-729` (R15 `DUPLICATE_PAYMENT_RECORDED`, critical), and `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:209,308,364`.
- How to reproduce or confirm: `grep -n "nothing alerts" docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md`, then read refund draft line 364 (D2 "DECIDED 2026-11-17") and line 209 (current sentence).
- Impact: the owner is asked to decide a customer-facing refund promise while two of the draft's three stated reasons for withholding it are out of date. The text it recommends (no promise) is still defensible, but the reasoning could cause the decision to be taken again, or the wrong sentence to be copied into the policy.
- Confidence: confirmed (all three sources read in both trees).
- Suggested fix: direction only. Restate the bracket against the current refund draft: alert exists in the console, D2 decided, quote the current sentence.
- Live step implied: none (document change). Publishing the policy is a separate owner action.
- Fixed since the pinned commit: no. Current tree: same text at the same lines; the 2026-11-24 re-anchoring did not touch them. The pinned `PAYMENTS.md:1220` leftover is partly fixed in the current tree at `:1471`.

### F-DLG-06-003 Present-tense live-state claims were not refreshed and carry no as-of date

- Severity: low
- Aspect: Documentation truth (X17), live state (Phase 7), payments (X03)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:656-657` (item 11, "Not exercised with a live online order"), `:665-667` (item 13, "It has not been exercised against a real outage"), `:701-703` (S1, "Confirmed: switch off live, TEST-mode refusal at ..."), `:784-785` ("71 of 71 synced orders live"), `:277` (row 2, "Live today: switch off, row in TEST mode")
- Effective: yes
- What is wrong: these lines state the 2026-11-13 production position as if it still held. Lines 673-675 date the log ("read-only, 2026-11-13"), but items 11 and 13 carry no date at all. Two newer records contradict the picture:
  - `docs/OWNER_ACTIONS.md:4358` (current tree): online payment is TRUE and 19 online orders paid (read 2026-11-24). If right, "not exercised with a live online order" and "switch off live" are superseded (see F-DLG-06-001 for the consequence).
  - `payment-initiate/index.ts`: the TEST-mode refusal cited in S1 is no longer unconditional. Pinned `:521` is `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('session', 'configured');`, with a testing-phase exception added on 2026-11-18; the current tree narrows it to an allowlist (`:602`, `allowTestModeCheckout(testCustomer)`). The fix-log line is not wrong about 2026-11-13, but it no longer supports "customers cannot pay in TEST mode".
    The status banner (lines 1-8) says "Not published" with no as-of date after 2026-11-14, so a reader cannot tell the log is a snapshot.
- Evidence: the quoted lines; `OWNER_ACTIONS.md:4358` as above; the two code lines as above. The live figures (19 paid orders, switch TRUE) are a repository claim that was not verified against Production.
- How to reproduce or confirm: read `OWNER_ACTIONS.md:4358` in the current tree; Phase 7 read-only check of `app_settings.online_payment_enabled` and the active `payment_policy` row's md5 against the draft's `0f883dcd5952` and `44e5b1f44f5a`.
- Impact: low as a document defect. It matters at publication: the draft says its Fix log is the evidence, and a drafter relying on "switch off" would not re-read before copy-pasting.
- Confidence: likely for the staleness (the contradicting record is itself an unverified repository statement); unknown for live state.
- Suggested fix: direction only. Add an as-of line to items 10-13, row 2 and S1, and a banner line pointing at the newer state record.
- Live step implied: none for the document; re-reading the live row is a read-only Phase 7 step. Publishing any text stays a CLAUDE.md §5 owner action.
- Fixed since the pinned commit: no (current lines 651-865 match the pinned file except 702-703 and 785, which re-anchor code lines but do not touch the state claims).

### F-DLG-06-004 "Closing the payment page" text, its bracket, Open decision 10 and PAY-1 predate the app's abandon path and the "Pay in cash instead" action

- Severity: low
- Aspect: Documentation truth (X17), legal text, checkout (X03)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:164` and `:254` (customer text and bracket), `:223`, `:285` (row 10), `:449-456` (Open decision 10), `:495-518` (PAY-1)
- Effective: yes
- What is wrong: the customer sentence says that a payment page closed without paying "stays open: until the payment page expires, the app takes you back to it when you return to checkout or place an order, even if you choose cash". Since #494 (merged 2026-11-18) a saved checkout that was begun for a different cart, and on which nobody has started paying, is dropped: the app calls `payment-verify` with action `abandon`, the server cancels the invoice at Moyasar, and the next order proceeds. The draft's PAY-1 treats "let a customer end an open, unpaid payment ... cancelling the unpaid invoice at Moyasar first" as a product fix still to be made, and the bracket and decision 10 are framed as "if the app is changed first". The change exists, for the changed-cart case. Also since 2026-11-19 a failed, cancelled or expired dialog offers "Pay in cash instead" (the dialog for a still-open payment deliberately does not).
- Evidence: `apps/mobile/src/features/checkout/pendingSession.ts:200-239` (pinned) `recoverPendingSession`: "Still open, but for a different order than the cart now on screen: ... Ask the server to drop it. It does so only when nobody has started paying it, after cancelling its invoice at Moyasar"; `supabase/functions/payment-verify/index.ts:52` and `:174` (`abandonSession`); `apps/mobile/src/features/checkout/CheckoutScreen.tsx:324` and `:831` (`abandon: (id) => payments.abandonSession(id)`); `docs/PAYMENTS.md:534` heading "A checkout the customer replaced by changing the cart" and `:484` "After a failed payment, and choosing the method (2026-11-19)". Commit 3a86252 (2026-11-18) added `abandonSession`; the draft's last revision touching this area is earlier (2026-11-14).
- How to reproduce or confirm: read the four locations above; `git log -S abandonSession -- apps/mobile/src/services/api.ts`.
- Impact: the customer sentence is conservative (it understates what the customer can do), so nobody is misled into harm. The owner reading PAY-1 and decision 10 is told a gap is open that is partly closed, which affects whether the bracket sentence should be used.
- Confidence: confirmed.
- Suggested fix: direction only. Say the hold lasts until expiry for an unchanged cart, and that changing the cart ends an unpaid payment; restate PAY-1 as partly fixed.
- Live step implied: none.
- Fixed since the pinned commit: no for the document. The code moved further in the current tree: `pendingSession.ts` there also compares a `checkoutKey` (order type, branch, address, coupon, points, notes) and `errOrderPointsReserved` appears in `strings.ts:27` (points held by an open card payment), so the text is further behind.

### F-DLG-06-005 Several "status" statements are out of date: PAY-2 and PAY-3 say "fixed on branch", row 3 says "nothing preselects", row 2 says TEST mode refuses every customer checkout

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:283` (row 8, "both are fixed on branch"), `:519-523` and `:531-538` (PAY-2, PAY-3: "Fixed on branch `fix/checkout-points-preview-20261114` ... the web checkout at `/app` gets it when the branch is merged"), `:278` (row 3: "The customer chooses; nothing preselects (`payment.ts:12-17`)"), `:277` (row 2: "in TEST mode `payment-initiate` refuses every customer checkout")
- Effective: yes
- What is wrong: three separate statements.
  1. The branch was merged as #470 (commit c430f97, 2026-11-14), so "gets it when the branch is merged" is past tense. The gaps list says so (`20261113-card-payments-gaps.md:129,136`).
  2. `payment.ts` was amended 2026-11-19: a returning customer's own last choice is remembered and an ONLINE choice is preselected (cash never is). The cited lines 12-17 are the heading that was amended, so the draft's "nothing preselects" is now false for online.
  3. TEST mode no longer refuses every customer checkout: `PAYMENT_ALLOW_TEST_CHECKOUT` (added 2026-11-18) lets a test attempt through while the gateway is configured in TEST; in the current tree it admits only customers on `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`. Switch off or unlisted customer: refused as before. The draft's own conditional customer text ("where the app offers it") stays safe whichever way the switch stands (see F-DLG-06-001 for the switch).
- Evidence: `apps/mobile/src/lib/payment.ts:19-25` ("AMENDED 2026-11-19 ... preselected only when it was ONLINE") and `:99` (`rememberedPreselection`); `supabase/functions/payment-initiate/index.ts:354-380` pinned ("Both checks give way only to the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT") and `:422-437` current ("a customer LISTED in PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS ... Until 2026-11-22 the list did not exist and the switch admitted every customer"); `git log` shows c430f97 in the pinned history.
- How to reproduce or confirm: read the cited lines.
- Impact: low; history and evidence columns of an unpublished draft.
- Confidence: confirmed.
- Suggested fix: direction only. Refresh the three statements, or mark the evidence as "as of 2026-11-13".
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft unchanged at these lines.

### F-DLG-06-006 PAY-6 says the order-first online path is "still reachable through the API"; it was closed on 2026-11-14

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

### F-DLG-06-007 The reason given for the SADAD publish precondition is wrong: a SADAD bill does not stay "on hold for days"

- Severity: low
- Aspect: Documentation truth (X17), legal text
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:154` and `:208` (English bracket), `:183` (Arabic bracket: «فدفعة SADAD تبقى معلّقة أياماً ولا يمكن استردادها»), `:279` (row 4: "a SADAD bill stays `on_hold` for days and cannot be refunded (`PAYMENTS.md:635-637`)"), `:712-713` (fix-log S5, "Confirmed: `PAYMENTS.md:15`, `:635-637`")
- Effective: yes
- What is wrong: the repository's own payment documents were corrected on 2026-11-14 (commit 52a3976, the same commit that added this draft) after Moyasar's SADAD guide was read: on an invoice a SADAD bill "stays payable for as long as the invoice does" (30 minutes here), reads as pending meanwhile, and cannot be refunded. The draft still carries the pre-correction "on hold for days". The "cannot be refunded" half and the precondition (SADAD must be off before the method list is published) are unaffected.
- Evidence: `docs/integrations/Moyasar_API_Reference.md:382-384`: "**SADAD.** On an invoice, a SADAD bill stays payable for as long as the invoice does (Moyasar's SADAD guide, read 2026-11-14: \"On an invoice, matches the invoice\"), reads as pending meanwhile, and cannot be refunded."; `docs/PAYMENTS.md:1294-1297` same. The older wording is visible with `git show 04eb351:docs/PAYMENTS.md | sed -n 635,637p`: "a SADAD bill leaves the invoice `on_hold` for days (read as pending) and cannot be refunded". The row-4 anchor `PAYMENTS.md:635-637` now lands on an unrelated open-questions list item.
- How to reproduce or confirm: run the two `grep -n SADAD` commands on `docs/PAYMENTS.md` and the API reference, and the `git show` above.
- Impact: the owner is given a wrong description of the risk (days versus the invoice lifetime). The decision it supports, ask Moyasar to confirm SADAD is off, is still right.
- Confidence: confirmed against the repository's own corrected records. What SADAD really does is Moyasar's to confirm (the repository marks it open at `docs/PAYMENTS.md:1294`).
- Suggested fix: direction only. Reword the bracket and row 4 to the corrected description and re-point the anchor.
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft lines 154, 183, 279 unchanged; current `Moyasar_API_Reference.md:393-396` carries the corrected text.

### F-DLG-06-008 Most `path:line` anchors in the evidence rows, the fix log and the re-check lines no longer land; the draft is anchored to old commits, not to the pinned or current tree

- Severity: low
- Aspect: Documentation truth (X17), cross-references
- Where: lines 1-650: rows 1-15 (`docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:276-290`), `:421`, `:434`, `:446`, `:500-502`, `:516`, `:527-528`, `:542`, `:584`, `:604`, `:618-646`. Lines 651-865: `:685, 694-695, 703, 705, 713, 720, 722, 724, 733-734, 765, 775, 779, 784-785, 799`
- Effective: yes
- What is wrong: the document declares its paths "read from the default branch at `04eb351`" (`:267`) and says earlier revisions "cited file lines, which move" (`:286`), yet it relies on line anchors throughout (89 anchor occurrences, 82 distinct, in lines 1-650, and about 37 citations in lines 651-865). The fix log says each finding was "re-checked in the default branch at `04eb351`" (`:673-675`) and the final review says `ebdec3a` (`:826-827`); every `path:line` after that is a line number at one of those two commits, with no commit beside each citation. Opening 52 anchors in code files in lines 1-650 in the pinned tree: 17 land, 35 do not. By file: `strings.ts` 0 of 8 land; `moyasarVerify.ts` 3 of 12; `payment-initiate/index.ts` 3 of 10 (the TEST-mode refusal cited at `:354` is now at `:361-380`, `initiateMoyasar` at `:395-407` is `:418`); `moyasar.ts` 9 of 15 (the sanitizer cited at `:732-768` is `:773-806`, the binding check at `:900-920` is `:941-975`, `verifyAnswerStatus` at `:1096` is `:1137`); `payment.ts` 1 of 4; the `PAYMENTS.md` anchors all moved (the file grew from about 640 to 1440 lines). In lines 651-865 only five of about 37 citations land at both trees (`moyasarRefund.ts:260-262`, `moyasar.test.ts:669`, `checkout.tsx:2-5`, `PAYMENTS.md:15`, `RELEASE_CHECKLIST.md:161-173`). The only re-anchoring done is four spots on 2026-11-24 to a third commit, `99b79d8` (draft lines 584, 604, 702-703, 785), so three anchor bases now coexist in the file. The final review itself re-anchors "by section" because file lines move (`:838-839`, `:864-865`).
- Evidence: examples with the text at the cited line (pinned tree): `apps/mobile/src/lib/payment.ts:50-55` is the doc comment and `onlineSupportedOn` (`availableMethods` is at `:58-63`); `moyasarVerify.ts:550-556` is the tail of a function that returns `outcome, paid: false` (the "Moyasar unreachable answers pending" code is at `:579-590`); `CheckoutScreen.tsx:415` (cited for "whole balance or nothing") is a comment line, the statement `const redeemingPoints = redeemPoints && loyaltyChannelOk ? availablePoints : 0;` at 04eb351 is now at `:482`; `moyasarVerify.ts:584` is `...(isMoyasarIpNotAllowed(...` where 04eb351 had `return { outcome: 'pending', ... reason: 'no_payment' }`; `pendingSession.ts:79-85`, `:164-188`, `PaymentStatusDialog.tsx:112-116` and `:125`, `CheckoutScreen.tsx:286-297`, `:727-733`, `:770-786` (now unrelated blocks, `:286-297` is the `Location` effect); `payment-initiate/index.ts:495` is `lang: CheckoutLanguage,` where 04eb351 had the TEST-mode refusal (now `:521`); `PAYMENTS.md:635-637` is the "On branch `fix/checkout-loyalty-settings-reread-20261117`" paragraph (the SADAD question is at `:1294`); `strings.ts:149-152` and `:374` (now `:154` and `:398`); `orderConfirmation.ts:66` is `:83` in both trees; `lazywait-sync/index.ts:528-545` is `:649-680` (re-anchored on 2026-11-24, `lazywait_ref: ref` at `:656`).
- How to reproduce or confirm: `git -C <tree> show 04eb351:<path> | sed -n '<a>,<b>p'` against `sed -n '<a>,<b>p' <path>` for each citation. The behaviours behind them were checked by symbol and mostly still hold (see F-DLG-06-002 to 007 and 009 for those that do not), so no claim is made false by this finding, only unlocatable.
- Impact: a reader or a counsel reviewer following an anchor lands on unrelated code; a reviewer re-verifying B1-B4 and R1-R13 before publication cannot follow the evidence without checking out 04eb351, the step the final review's "by section" wording tried to avoid.
- Confidence: confirmed (the tally in lines 1-650 was taken by hand over the anchors listed; the exact figures are approximate, the direction is not; the lines 651-865 tally was taken the same way).
- Suggested fix: direction only. Put the anchor commit beside each group of citations, or cite by function name; do not re-anchor to a moving branch.
- Live step implied: none.
- Fixed since the pinned commit: partly. Four anchors re-pointed on 2026-11-24 (lines 584, 604, 702-703, 785) and verified (`initiateMoyasar` at `payment-initiate/index.ts:492`, `lazywait-sync/index.ts:649-680`); the rest unchanged (current lines 685-799 are byte-identical to the pinned file).

### F-DLG-06-009 The receipt wording the draft calls "the app's own copy" no longer exists in the app

- Severity: low
- Aspect: Documentation truth (X17), legal text (Arabic), claim stale
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:284` (row 9: "`strings.ts:388`, `:732`"), `:445-446` (native-reader note: «رقم الطلب لدى الفرع … فور إصداره من الفرع» "is the app's own wording (`strings.ts:730-732`)"), `:655-657` (item 11) and `:723-728` (fix-log N4); customer text at `:163`, `:193`, `:222`, `:253`
- Effective: yes
- What is wrong: the draft's evidence for "the branch's order number appears in the app as soon as the branch issues it" is two strings, `oc_number_pending_hint` (English "It will appear here as soon as the branch issues it.", Arabic «سيظهر هنا فور إصداره من الفرع»). Item 11 says the text "says the branch's number appears as soon as the branch issues it, which is what the receipt does", and N4 says the proposed wording is "the app's own copy (`strings.ts:388`, `:732`)". By an owner decision of 2026-11-18 the receipt shows the branch-number card only when a number exists and never shows a "not issued yet" placeholder; #498 and #499 removed the keys and a test pins that these phrases occur in no non-test source file. So the strings are gone, the anchors point at unrelated keys, and the Arabic sentence in the policy no longer mirrors app copy. The behaviour the customer sentence describes (the number shows up once the branch issues it) is still true. Delivery orders, which never get a branch number (`showBranchNumber` is false for `accepted_no_pos_channel*`), are covered only by the word "issues".
- Evidence: `apps/mobile/src/features/orders/branchNumberCard.test.ts:1-5`: "The branch-number card on the receipt appears ONLY when there is a number (owner, 2026-11-18, repeated). A customer is never shown a \"not issued yet\" placeholder («لم يصدر بعد» / «سيظهر هنا فور إصداره من الفرع»)"; the test at `:33` `expect(Object.keys(table).filter((k) => k.startsWith('oc_number_pending'))).toEqual([]);` and `:34-58` walks every non-test `.ts` and `.tsx` file and fails if either phrase appears. `ConfirmationHero.tsx:43-50` (comment) and `:51` `{p.showBranchNumber && branchNumber ? (` show the card is rendered only with a number. Positive controls: the phrase is found in the comment at `ConfirmationHero.tsx:43`; `grep -n "oc_failed:"` finds `:398` (pinned) and `:406` (current); `grep -n "oc_number_pending_hint" apps/mobile/src/i18n/strings.ts` prints nothing in either tree while the same grep at 04eb351 finds `:388` and `:732`. `git log` shows #498 (`5d64a6f`) and #499 (`13aac81`), both 2026-11-18.
- How to reproduce or confirm: the greps above; `sed -n 380,400p apps/mobile/src/i18n/strings.ts` shows `oc_failed: 'Order not placed'` near the cited line and no such phrase.
- Impact: low. The customer-facing sentences stay true. The Arabic native reader is told a phrase is the app's wording when it is not, which weakens the register check the note exists for, and a reader checking N4 against the app finds no such copy.
- Confidence: confirmed.
- Suggested fix: direction only. Re-source the sentence to the number-card label (`oc_branch_order_number`) or drop the "app's own wording" claim; re-ground N4 and item 11 on the receipt's behaviour and say the placeholder was withdrawn on 2026-11-18.
- Live step implied: none.
- Fixed since the pinned commit: no. Current draft lines 284, 445-446, 655-657 and 723-728 are identical to the pinned file; the keys are also absent in the current tree.

### F-DLG-06-010 "Orders tab" and «قسم الطلبات» do not match the tab's name in the app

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

### F-DLG-06-011 Live-state claims that only Phase 7 can settle

- Severity: info
- Aspect: Documentation truth (X17), live state
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:43-59`, `:283`, `:286`, `:290`, `:386-387`, `:461`, `:617-618`, `:644-646`, `:784-785`
- Effective: unknown
- What is wrong: nothing found; these are statements of live state the repository cannot confirm. The draft's own hashes were rebuilt from its text and match (English 1267 characters, md5 prefix 0f883dcd5952; Arabic 1091 characters, md5 prefix 44e5b1f44f5a), so if the live `payment_policy` row is the one described, the quoted blocks are byte-exact. To confirm live: the active `payment_policy` row (version, effective date, md5 and length of both languages); `app_settings.online_payment_enabled` and `cash_payment_enabled` (see F-DLG-06-001, which says the first may now be true); payment row provider `moyasar`, mode `test`, expiry 30, no `statement_descriptor`; number of active products priced under SAR 10.00 (draft says 24 of 55); count and type of active coupons (draft says one, 15%); live `min_points_to_redeem` 100 and `discount_per_point` 0.10; live bodies of `place_order`, `compute_order_snapshot`, `begin_session_attempt` and `begin_payment_attempt` carry the points-minimum and 1.00 checks quoted; the live Terms md5 values; which payment methods Moyasar has switched on; the "71 of 71 synced orders" figure.
- Evidence: none obtainable locally; catalog and aggregate reads only (PLAN section 7.2).
- How to reproduce or confirm: the Phase 7 live comparison.
- Impact: if the live row differs, the "replace one whole block, each occurs once" publishing method (`:130-132`) fails or edits the wrong text.
- Confidence: suspected (unverified, not suspected wrong).
- Suggested fix: none.
- Live step implied: read-only catalog reads in Phase 7.
- Fixed since the pinned commit: not applicable.
