# Findings: DOC-14 (`docs/PAYMENTS.md`, 1440 lines)

Audited at the pinned commit `fe53628`, lines 1-1440 read in four consecutive ranges. "Current tree" is the default-branch tip `50a2241`, where the same document has grown to 1788 lines (`diff` of the two copies, 462 lines of output): a webhook-answers table, two checkout-input sections, a reconciliation-sweep design, test-checkout customer allow-list text and several dated notes. Line numbers below are pinned-tree lines unless a "current" path is given.

No critical or high findings. The document is, apart from the points below, accurate against the code: every code path, constant, error code, rule name, migration filename, ledger row and section number it cites was checked (see `results/notes/claims/DOC-14.md`: 78 claim rows, 59 true, 3 false, 1 contradicted, 5 stale, 1 partly true, 9 unverifiable; several of the true rows have a live half marked for Phase 7). All 12 markdown links resolve in both trees, and every file path it names exists except `tap-admin-test-return`, which the document says was deleted. The weaknesses are in how the document tracks state that moved after it was written, and in one runbook order.

## Reconciliation

Not applicable: DOC is not a critical-tier family.

### F-DOC-14-001 The refund job is described as inactive in two places and as switched on in three

- Severity: low
- Aspect: documentation truth, runbook safety
- Where: docs/PAYMENTS.md:1343-1344 and 1348-1349 (section 12); contradicted by 709-713, 790-791 and 829-831 (section 6); section 7 step 12 at 975-976 still says "re-enable the `payment-refund-worker` cron job" and the section 7 header at 922-923 says steps "7 to 16 are not" done
- Effective: yes (the section 7 header remains in the current tree; section 12 and step 12 are fixed there)
- What is wrong: section 12 says "The refund job's cron is still inactive, so no refund runs until it is turned on" and "a refund waiting while the refund job is off is seen only by a database query". Section 6 says the job "was switched on 2026-11-19 at 04:47 UTC" and that a cancelled paid order "is refunded on the next run, within about five minutes". Both are in the same document. Step 12 of the go-live order still lists the cron as a thing to do, although it is done.
- Evidence: PAYMENTS.md:1343-1344 "The refund job's cron is still inactive, so no refund runs until it is turned on." against PAYMENTS.md:709 "**The refund job was switched on 2026-11-19 at 04:47 UTC** on the owner's approval" and PAYMENTS.md:790-791 "disabled from 2026-07-29, **switched on 2026-11-19 at 04:47 UTC**". Read with `sed -n` on each range in the pinned tree.
- How to reproduce or confirm: `grep -n "cron is still inactive\|switched on 2026-11-19" docs/PAYMENTS.md` in the pinned tree returns lines 709, 790, 829 and 1343.
- Impact: an operator reading section 12 alone believes refunds are not running and may refund a cancelled paid order by hand, which section 6 (720-726) says must not be done after the apply. Money-adjacent, but section 6 is the stronger and later statement, so the error leans toward over-caution.
- Confidence: confirmed
- Suggested fix: direction only: give section 12 and step 12 the same dated note section 6 already carries.
- Live step implied: none. Fixed since the pinned commit: partly. Current `docs/PAYMENTS.md:1605-1607` ("The refund job's cron was inactive when this was written; it was switched on 2026-11-19 at 04:47 UTC and read active on 2026-11-24") and 1612-1613 fix section 12; current 1222-1224 annotates step 12. The section 7 header is unchanged at current `docs/PAYMENTS.md:1168-1169` ("steps 7 to 16 are not") although steps 12 and 14 are annotated as done.

### F-DOC-14-002 Duplicate-payment section says nothing alerts on duplicates, then says a rule does

- Severity: low
- Aspect: documentation truth
- Where: docs/PAYMENTS.md:1220-1222 against 1224-1230; 1250-1252 ("Until the apply, the console has no list of them"); 1237 and 1243 ("After the apply")
- Effective: yes (1250-1252 remain in the current tree; 1220-1222 are fixed there)
- What is wrong: line 1220 says "**Live today, nothing alerts on it either:** no watchdog rule or alert reads `duplicate_payment`". Line 1224 says the same migration, applied 2026-11-17, raises critical incident R15 `DUPLICATE_PAYMENT_RECORDED`, and the console card lists it. The migration does define R15 (`supabase/migrations/20261013120000_payment_refund_visibility.sql:46` "R15 DUPLICATE_PAYMENT_RECORDED", rule body at 710). Line 1250 then tells the operator the console has no list "until the apply" and to use a SQL query, although section 6 (767-775) and the same section (1228-1230) say the card exists.
- Evidence: PAYMENTS.md:1220-1222 "**Live today, nothing alerts on it either:** no watchdog rule or alert reads `duplicate_payment`"; PAYMENTS.md:1224-1225 "**Written 2026-11-14, live since 2026-11-17** ... Each duplicate raises the critical watchdog incident R15". `grep -n DUPLICATE_PAYMENT_RECORDED supabase/migrations/20261013120000_payment_refund_visibility.sql` returns lines 46 and 710 (known positive for the search term).
- How to reproduce or confirm: read the two ranges in the pinned tree.
- Impact: an operator may conclude duplicates go unnoticed and poll by hand, or may not look at the Live Orders card. Low: the SQL still works.
- Confidence: confirmed
- Suggested fix: direction only: rewrite the sentence at 1220-1222 in the past tense, and mark 1250-1252 as the pre-apply procedure.
- Live step implied: none. Fixed since the pinned commit: partly. Current `docs/PAYMENTS.md:1471` ("**Before 2026-11-17 nothing alerted on it**") and 1475 fix 1220-1225. The "Until the apply, the console has no list of them" sentence is unchanged at current `docs/PAYMENTS.md:1511`.

### F-DOC-14-003 The opening and section 1 say card payments are off; the newest live read says online payment is on

- Severity: low
- Aspect: documentation truth (live state), operator orientation
- Where: docs/PAYMENTS.md:21-24, 78-79, 922-923, 981-990
- Effective: yes (the opening is fixed in the current tree; 78-79 and the section 7 header remain)
- What is wrong: the document is the stated starting point for online payment. Line 21 says "**Card payments are not switched on.**" and line 78 says "online payment cannot work in Production today, whatever the settings say". The current tree's own dated banner (current 42-45) records `app_settings.online_payment_enabled` read `true` on 2026-11-22 and again on 2026-11-24, with 19 paid online orders and the refund cron active. At the pinned commit the statement may have been true when written; the document carries no mechanism that makes it stop being read as current, and the section 1 conclusion at 78-79 follows a table of 2026-11-11 reads that the banners at 40-61 say are history.
- Evidence: PAYMENTS.md:21 "**Card payments are not switched on.**"; PAYMENTS.md:78-79 "Because the functions are July bundles and the migration is missing, online payment cannot work in Production today, whatever the settings say." Current tree, `docs/PAYMENTS.md:42-45`: "read live about 12:15 UTC (read-only): `app_settings.online_payment_enabled` is `true`, the `payment-refund-worker` cron job is active, and 19 online orders have `payment_status` paid".
- How to reproduce or confirm: compare the two ranges; the live value itself is for Phase 7 (not read here).
- Impact: a reader taking the opening at face value would not treat card payments as live, and would skip the TEST-checkout and refund checks that matter once they are. The same banner also says the document "does not record who switched it on or whether every condition held" for step 14, which is an owner question (`PAYMENTS.md` current 1229-1231), not a document defect.
- Confidence: likely (the contradicting live state is quoted from the current tree's own record; I did not read Production)
- Suggested fix: direction only: keep the dated banner, and add it to section 1's closing paragraph and the section 7 header.
- Live step implied: none. Fixed since the pinned commit: partly. Current `docs/PAYMENTS.md:21-26` rewrites the opening ("Card payments were not switched on when this page was first written; read live on 2026-11-24, `online_payment_enabled` is `true` (§1)"). Current `docs/PAYMENTS.md:84-85` still carries the "cannot work in Production today" sentence and 1168-1169 still says steps 7 to 16 are not done.

### F-DOC-14-004 Residual risk "Payment errors can reach the customer in English" is false against the app code

- Severity: low
- Aspect: documentation truth (code claim), residual-risk register
- Where: docs/PAYMENTS.md:1381-1383; contradicted by 499-506 in the same document
- Effective: yes
- What is wrong: section 12 lists as a live residual risk: "`payment-initiate`'s error text is shown as it is, and it is written in English only". Section 4 (499-506) says the opposite ("No raw server text ... Now the customer sees localized copy ... and the detail goes to Sentry"), and the code does that. The residual-risk entry is a leftover from before 2026-11-19.
- Evidence: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:967-976` (pinned): "// Never the server's raw text: payment-initiate writes it in English only, so an Arabic-speaking customer read English here until 2026-11-19." followed by `message: failureMessage(e, t, { subsystem: 'payment', op: 'initiate', fallbackKey: 'payFailed' })`. `apps/mobile/src/lib/errors/reportFailure.ts:65-71` (`failureMessage` returns `t(reportFailure(err, options).messageKey)`, a localized key, never the error text). `apps/mobile/src/i18n/strings.ts:215` and `:601` hold `payFailed` in both languages. The throw site that carries server text is `apps/mobile/src/services/api.ts:476-485` (`invokePaymentFn`), which is why the bullet once held; the screen no longer displays it.
- How to reproduce or confirm: read the four locations; `grep -n "Never the server's raw text" apps/mobile/src/features/checkout/CheckoutScreen.tsx` returns one line (pinned 967, current 1013).
- Impact: a release manager checking the residual-risk list may hold a build or write store notes about a defect that no longer exists, or may believe the Arabic path is untested. Low.
- Confidence: confirmed
- Suggested fix: direction only: delete the bullet or mark it closed with the date.
- Live step implied: none. Fixed since the pinned commit: no. The bullet is unchanged at current `docs/PAYMENTS.md:1648-1650`, and the code behaviour is unchanged at current `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1013`.

### F-DOC-14-005 Four passages still describe merged app changes as "on branch" and "when the branch is merged"

- Severity: low
- Aspect: documentation truth (stale), code claim
- Where: docs/PAYMENTS.md:403, 593-594, 612-613, 635-636
- Effective: yes
- What is wrong: the text says the points-preview fix "is on branch `fix/checkout-points-preview-20261114`", that the web checkout "gets it as soon as the branch is merged", and that the loyalty-settings re-read is "On branch `fix/checkout-loyalty-settings-reread-20261117`". All three changes are in the pinned tree: `catalog.readLoyaltyRedemption` is called at `apps/mobile/src/features/checkout/CheckoutScreen.tsx` (pinned 441, current 442), `previewParity.test.ts` exists, the Arabic `payBelowMinimum` carries the rewritten wording (`apps/mobile/src/i18n/strings.ts:610`, "أوقف استبدال النقاط"), and `PAYMENTS.md:403` says the web hiding "takes effect when the branch is merged" while `apps/mobile/src/lib/payment.ts:54` (`return platform !== 'web'`) is already in the tree. What they still mean, correctly, is "reaches app customers only with the next EAS build".
- Evidence: PAYMENTS.md:593-594 "The change is on branch `fix/checkout-points-preview-20261114` and reaches customers with the `OWNER_ACTIONS.md` §47.17 build." Known positive: `grep -rln "readLoyaltyRedemption" apps/mobile/src` returns `types/models.ts`, `services/api.ts`, `features/checkout/CheckoutScreen.tsx` and `loyaltySettingsReread.test.ts`.
- How to reproduce or confirm: `ls apps/mobile/src/features/checkout/previewParity.test.ts` exists in the pinned tree; `grep -n "fix/checkout" docs/PAYMENTS.md` returns 593 and 635.
- Impact: a reader cannot tell whether the web checkout at `/app` already carries the change, and may wait for a merge that happened. Low.
- Confidence: confirmed
- Suggested fix: direction only: replace branch names with "merged; app customers get it with the next EAS build".
- Live step implied: none. Fixed since the pinned commit: no. Same sentences at current `docs/PAYMENTS.md:522, 736, 755, 778`.

### F-DOC-14-006 The go-live order (section 7) has no step to unset the testing-phase secret; only the checklist does

- Severity: low
- Aspect: runbook safety
- Where: docs/PAYMENTS.md:925-1010 (section 7); the only place the requirement is in an ordered list is 1162-1163 (section 9 B); stated as a rule at 407-437 (section 3)
- Effective: yes
- What is wrong: section 3 says the testing-phase secret "MUST be unset (or deleted) before card payments go live" and that a TEST attempt with an invoice "can still be confirmed until the switch is unset, which is why the secret is unset **before** the switch to live (§9 B)". Section 7, which claims to be "the order of Owner actions §47", lists sixteen steps, and none of them is "unset `PAYMENT_ALLOW_TEST_CHECKOUT`". `OWNER_ACTIONS.md:4645` (§47.13 step 0, pinned) does carry it. A reader following section 7 alone, which is what its heading offers, would switch the row to live (step 9) without it.
- Evidence: the section 7 range searched with a window that has a known positive: `awk '/^## 7\. Going live/{f=1} /^## 8\. Live prerequisites/{f=0} f' docs/PAYMENTS.md | grep -c refund_trigger_secret` returns 1 (control), and the same window `grep -ci "ALLOW_TEST_CHECKOUT"` returns 0 in both trees. `docs/OWNER_ACTIONS.md:4645` "0. **If the testing-phase secret `PAYMENT_ALLOW_TEST_CHECKOUT` is set (§60,".
- How to reproduce or confirm: the two commands above.
- Impact: with the secret still set at live switch-over, the 'test-attempt' confirmation path stays open for any attempt already holding a TEST invoice, until someone remembers section 9 B. The document itself rates the exposure as small (the secret matters only to TEST-mode attempts, and a reused TEST attempt on a live gateway is refused, 432-437). Low.
- Confidence: confirmed
- Suggested fix: direction only: add the step (and, in the current tree, the companion `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` secret) to section 7 before step 9.
- Live step implied: none for the document; the secret change itself is a Supabase secrets write and an owner action. Fixed since the pinned commit: no. Section 7 in the current tree (`docs/PAYMENTS.md:1166-1263`) has no such step either; the customer-ids deletion was added only to the section 9 B checklist at current `docs/PAYMENTS.md:1412-1414`.

### F-DOC-14-007 Two different answers on whether a hand refund can double-refund a cancelled order

- Severity: low
- Aspect: documentation truth, money (operator guidance)
- Where: docs/PAYMENTS.md:715-727 against 1392-1394
- Effective: yes
- What is wrong: section 6 says that after the apply "staff must not also refund a cancelled order by hand. It would not pay the customer twice", because Moyasar refuses a refund above the payment amount; the failure it expects is a `failed` refund and a critical R14. Section 12 says of a refund enrolled before cancellation: "Refunding that order by hand as well would refund it twice." Both describe a hand refund beside a worker refund, in the same document, with opposite conclusions. The first rests on a Moyasar rule that the document itself says was "read from Moyasar's public documentation, not tested" (722-723). The worker's code supports section 6 for a first attempt (the POST at `supabase/functions/payment-refund/index.ts:250-276` classifies a 4xx other than 429 as definitive `failed`, `supabase/functions/_shared/moyasarRefund.ts:119-124`) and shows a different outcome for later attempts: from attempt 2 it reads the payment first (`index.ts:231-247`, `mustReconcileBeforePost` at `moyasarRefund.ts:319-322`) and records the refund as succeeded when Moyasar reports the full amount refunded (`moyasarRefund.ts:165-182`), so a hand refund made during the retry window would not raise R14.
- Evidence: PAYMENTS.md:720-726 "It would not pay the customer twice: Moyasar's documentation says a refund is made only from a `paid` or `captured` payment and for at most its amount ... so the worker's attempt after a full hand refund is expected to be refused with a 4xx."; PAYMENTS.md:1392-1393 "Refunding that order by hand as well would refund it twice. Check the order's refund status first (§6)." `supabase/functions/payment-refund/index.ts:231-247` and `supabase/functions/_shared/moyasarRefund.ts:165-182, 319-322` (attempt greater than 1 asks Moyasar first, and a refunded amount at or above the expected one settles as succeeded).
- How to reproduce or confirm: read both passages; the Moyasar behaviour needs a sandbox test (a refund above the remaining amount on a TEST payment) that this audit did not run.
- Impact: money. If the unproven Moyasar rule were wrong, a hand refund beside the automatic one would double-refund; the document tells staff both "do not" and "it would not matter". Low because both passages say to check first and the amounts are capped by the payment.
- Confidence: likely (the contradiction is certain; which side is right is unproven)
- Suggested fix: direction only: state one rule, say it is unproven, and say what staff check (the order's `refund_state`) before any hand refund. A sandbox test of the over-refund answer would settle it.
- Live step implied: a TEST-mode refund call is a Moyasar sandbox write and would need owner approval. Fixed since the pinned commit: no. Passages unchanged at current `docs/PAYMENTS.md:959-966` and the section 12 entry.

### F-DOC-14-008 The "removed" Lazywait online-payment call still has a live helper in the tree

- Severity: info
- Aspect: dead code and drift (cross-package, for the package that owns the file)
- Where: docs/PAYMENTS.md:246-252 (says `POST /pos/orders/update-online-payment` was "REMOVED 2026-11-19"); `supabase/functions/_shared/lazywaitApi.ts:631-642` and `:926`
- Effective: no (nothing calls it)
- What is wrong: the document is right that the call was removed from the confirmation path (`supabase/functions/_shared/paymentSyncDisclosure.test.ts:113` asserts nothing posts it). The request builder `buildUpdateOnlinePaymentRequest` and the client method `updateOnlinePayment` still ship in `lazywaitApi.ts`; their only callers are tests. "Removed" is accurate for the behaviour, not for the code.
- Evidence: `grep -rn "updateOnlinePayment" supabase/functions --include=*.ts` outside `lazywaitApi.ts` returns no call (only the definition at `lazywaitApi.ts:926`); `buildUpdateOnlinePaymentRequest` is imported by `lazywaitApi.test.ts:8`.
- How to reproduce or confirm: the grep above (a known positive: `grep -n buildUpdateOnlinePaymentRequest supabase/functions/_shared/lazywaitApi.ts` returns 631 and 926).
- Impact: none today. Someone reading the document would reasonably delete or re-use the helper.
- Confidence: confirmed
- Suggested fix: direction only: record it for the `EFL` package, or remove it with the doc note.
- Live step implied: none. Fixed since the pinned commit: no. Present at current `supabase/functions/_shared/lazywaitApi.ts:631-642, 926`.

### F-DOC-14-009 An owner question that section 6 already answers is still listed as open

- Severity: info
- Aspect: documentation truth (stale)
- Where: docs/PAYMENTS.md:1307-1309
- Effective: yes
- What is wrong: section 11's "For the owner" list opens with "automatic refund of a cancelled paid order the branch accepted (§6)". Section 6 (698-713) records the owner's decision of 2026-11-19, "do the auto refund", the migration written for it, and (current tree) its apply. The parenthesis that follows lists three other decisions as decided, so this one reads as the one still open.
- Evidence: PAYMENTS.md:698-700 "**Written 2026-11-19, NOT applied.** The owner's decision of 2026-11-19: \"do the auto refund\"."; PAYMENTS.md:1307-1309 as above.
- How to reproduce or confirm: read both ranges.
- Impact: none beyond confusion about what the owner still has to decide.
- Confidence: likely (it may mean a narrower question, an order the branch accepted and prepared; the text does not say)
- Suggested fix: direction only: add the decision date to the bullet or remove it.
- Live step implied: none. Fixed since the pinned commit: no. Unchanged at current `docs/PAYMENTS.md:1570`.

### F-DOC-14-010 The document records that a code comment is wrong, and the comment is still wrong

- Severity: info
- Aspect: truth of comments, documentation truth
- Where: docs/PAYMENTS.md:1041-1044; `supabase/functions/_shared/moyasarHttp.ts:24`
- Effective: yes
- What is wrong: the document says the edge-runtime source has `Deno.createHttpClient` "from 1.69.0 (the comment in `moyasarHttp.ts` says 1.68.0, one release early)". The code comment still says "released in 1.68.0". The document and the code disagree and neither is marked as the one to trust. I could not settle which is right: the GitHub API for `supabase/edge-runtime` is not reachable from this session, so the release number is unverifiable here.
- Evidence: `supabase/functions/_shared/moyasarHttp.ts:24` "PR #515 (merged 2025-03-18, released in 1.68.0) exposed"; PAYMENTS.md:1042-1043 as above.
- How to reproduce or confirm: compare the two lines; the release tag list of the public repository would settle it.
- Impact: none functional; the proxy is proven by the Test connection check (section 8.1), not by a version number.
- Confidence: suspected (which side is right)
- Suggested fix: direction only: correct whichever is wrong.
- Live step implied: none. Fixed since the pinned commit: no. Same at current `docs/PAYMENTS.md` section 8.1 and current `supabase/functions/_shared/moyasarHttp.ts:24`.
