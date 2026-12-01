# DELTA-24: legal, store, integration, readiness and ownership documents

Slice of the delta audit (pinned commit fe53628 to tip 6220ee3), 22 files, all documentation except `docs/ownership.json` and `supabase/functions/README.md`. The changes arrived in #544 (2026-11-25) and #548 and #550 (2026-11-26). Every diff was read in full and the current text read around each hunk.

Method for the claims: every statement of fact in the new text that can be checked in the repository was checked against the tip tree (code, migrations, ledger, other documents). Statements about live state (online payment on, refund job active, 19 paid online orders, ten mapped add-ons, live legal rows) and about other companies are repository claims copied from earlier reads; they are listed under "Not verified". Executed checks: `node scripts/check-test-phone-numbers.mjs` and `node scripts/check-recorded-hashes.mjs` on the tip tree (both clean); the 18 quoted customer sentences in `docs/legal/DRAFTS_STATE_REVIEW_20261126.md` were matched byte for byte against the drafts (all 18 found, positive control: the same script finds them in the draft files); the quoted-block comparison in F-DELTA-24-004 was run at three commits; `docs/ownership.json` parses and its 26 rule ids are unique; the local chain database (template, read only) answered the grant question for `place_order`.

Result: no critical or high finding. The delta is overwhelmingly accurate: the new state notes, corrections and re-anchors were each checked and almost all hold. Six low findings follow.

### F-DELTA-24-001 The "left pending" description of the progressed-order refund guard is wrong for the case it is written about

- Severity: low
- Aspect: 5.8 documents (truth of claims against code); 5.1 item 8
- Where: `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:6`; `docs/legal/DRAFTS_STATE_REVIEW_20261126.md:31`; code `supabase/migrations/20261022…_pos_resend_refund_guards.sql:52-61` and `:565-574` (function `guard_order_progress_refund`)
- Effective: yes (the documents as they stand)
- What is wrong: both documents say that for an order staff have moved past `received`, the automatic POS-failure refund is not given and "its refund is left `pending` for a person". The migration does something different for a new case: its guard trigger puts `refund_state` back to its old value, so the order never gets a pending refund, no refund row is opened, and nobody is handed a pending item. "Left pending" is true only of a refund that was already open on a progressed order before the migration (item 4, the claim filter). The mistake is carried over from the earlier finding F-DLG-04-006, which quoted the same line.
- Evidence: the cancellation note: "Since `20261022…_pos_resend_refund_guards` (applied 2026-11-22) an order that staff have moved past `received` no longer gets the automatic POS-failure refund: its refund is left `pending` for a person". The migration, `:565-574`: `if new.status not in ('received', 'cancelled') and new.refund_state = 'pending' and coalesce(old.refund_state, 'none') = 'none' and public.order_refund_due(...) then new.refund_state := old.refund_state; new.refund_required_at := old.refund_required_at;`. Its own header, `:62-69`, says the same: "undoes the POS-failure enrolment ... refund_state and refund_required_at are put back ... so no refund row is written". Item 4 (`:53-61`) is the only place "left 'pending' for a human" appears and it is about "a refund that ALREADY exists on a progressed order (opened before this file)".
- How to reproduce or confirm: read the quoted migration lines. A local check would be to insert a paid card order, fail it at the POS, move it to `preparing` and read `refund_state`; it was not run, the trigger text is unambiguous.
- Impact: an owner or counsel deciding what customer wording to add ("contact us if you were told it would be refunded") is told a pending refund exists for a person to complete. For a new case there is none: the money stays taken, nothing is queued, and only the paid-order alerts could draw attention. The effect is a decision made on a wrong premise, for a narrow case (the branch took the order by hand while the system recorded a POS failure).
- Confidence: confirmed (read of the migration; the trigger was not exercised)
- Suggested fix: say that the automatic refund is not opened at all for such an order and that a person has to notice and refund it, then decide whether an alert should cover it. Direction only.
- Live step implied: none for the wording; any alert or customer text change is an owner decision.

### F-DELTA-24-002 A hand refund on top of the automatic one is said to raise a critical R14; the runbook says the outcome is unproven and has two branches

- Severity: low
- Aspect: 5.8 documents (claims stated more firmly than their source)
- Where: `docs/legal/DRAFTS_STATE_REVIEW_20261126.md:17`; `docs/readiness/20261113-card-payments-gaps.md:12`; source of record `docs/PAYMENTS.md:966-982`
- Effective: yes (the documents as they stand)
- What is wrong: the review says "a hand refund on top of the automatic one raises a critical R14 incident" and the gaps register says "a hand refund followed by the automatic attempt raises a critical R14 incident for a refund that was made". The runbook they cite states that whether a hand refund would pay the customer twice is unproven, that the worker's code gives two outcomes (a definitive 4xx on the first attempt writes `failed` and raises R14; from the second attempt the worker reads the payment first and records `succeeded` with no R14), and that this reading of Moyasar's behaviour is untested.
- Evidence: `PAYMENTS.md:970-973` "Whether a hand refund would pay the customer twice is **unproven**, and the worker's code gives two outcomes, not one." and `:981` "raises no R14". The gaps register `:12` "raises a critical R14 incident for a refund that was made".
- How to reproduce or confirm: read the three passages side by side.
- Impact: the instruction itself (staff must not also refund by hand) is the safe one, so nobody is steered wrong; a reader is told a measured fact where the source of record has an untested model. If the first attempt is in fact accepted, the outcome is a double payment, which neither text states.
- Confidence: confirmed that the texts differ in certainty; the Moyasar behaviour itself is unknown (needs a sandbox over-refund test, which is a provider action)
- Suggested fix: cite the runbook's wording instead of restating the outcome as fact.
- Live step implied: none.

### F-DELTA-24-003 A re-anchored citation lands one line off

- Severity: low
- Aspect: 5.8 documents (every `path:line` reference resolves)
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:695`
- Effective: yes
- What is wrong: the new text cites `account-delete-process/index.ts:29` for `TERMINAL_ORDER_STATES`. Line 29 is `const MAX_WAIT_MS = 30 * 24 * 60 * 60_000;`. The constant is at line 30, both at the tip and at `99b79d8`, the commit the other re-anchors in the same file name. The other anchors added by the same change (`:129-138`, `pending_payment` at `:136`, `lazywait-sync/index.ts:649-680`, `initiateMoyasar` at `:492`) were checked and resolve.
- Evidence: `sed -n 29,30p supabase/functions/account-delete-process/index.ts` prints `const MAX_WAIT_MS = 30 * 24 * 60 * 60_000;` then `const TERMINAL_ORDER_STATES = ['delivered', 'cancelled'];`. The draft reads "`account-delete-process/index.ts:29`, `TERMINAL_ORDER_STATES`".
- How to reproduce or confirm: the command above.
- Impact: a reader following the re-anchor lands on the wrong constant; the symbol name next to it still lets them find the right one.
- Confidence: confirmed
- Suggested fix: cite line 30 or the symbol only.
- Live step implied: none.

### F-DELTA-24-004 The store-answers draft still claims its quoted passages are byte-identical to the repository files; eight no longer are

- Severity: low
- Aspect: 5.8 documents (claims register, contradictions between two documents)
- Where: `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:1544` (the claim); quoted blocks at `:116` (LISTING_COPY C-CASH row), `:189` (Play "Payment info" row) and the blocks the draft cites as `LISTING_COPY.md:39`, `PLAY_STORE_SUBMISSION.md:548` and `:582`, `APP_STORE_SUBMISSION.md:406`, `:562` and `:898`; the changed sources `docs/store/LISTING_COPY.md:34,45-46` and the Play and App Store submission documents (outside this slice)
- Effective: yes
- What is wrong: the draft's section 4 re-check says "All 22 quoted current passages are byte-identical to the repository files". That was true when written. This delta edited two of the quoted blocks inside the draft (the "Flagged 2026-11-24" text added in #544) and, separately, edited the files they quote (#544 and #548, different wording), so the blocks the owner is told to find and replace no longer occur in their source files.
- Evidence: a script took every fenced block that follows a `docs/...md:<line>` citation in the draft (22 blocks) and tested whether the block is a substring of the cited file at the same commit. At `fe53628`: 0 of 22 differ (the positive control: the check passes on the untouched tree). At `8ee2e29`: 4 differ. At the tip: 8 differ. Example: the draft's C-CASH block ends "...so this claim's condition now fails (`OWNER_ACTIONS.md` §65).**" while the source row reads "...fails; whether and how the listing text changes is the owner's decision (`OWNER_ACTIONS.md` §65), not decided here.**". The Play "Payment info" block in the draft says "**NO**" and "owner decision pending, see §6b.**"; the source row at `PLAY_STORE_SUBMISSION.md:493` reads "**NO — conditional, and the condition now fails**".
- How to reproduce or confirm: for each block, `grep -F` its first line in the cited file; or rerun the substring test at the three commits.
- Impact: the draft is the owner's paste source for store-form answers; a block that cannot be found in the file it names makes the replace step unreliable, and the "byte-identical" sentence makes a reader trust blocks that are not. Low, because every block is flagged "owner decision" and nothing is pasted without review.
- Confidence: confirmed (substring test at three commits)
- Suggested fix: re-quote the changed blocks from the current sources, or add a dated line beside the re-check saying which blocks were edited afterwards.
- Live step implied: none.

### F-DELTA-24-005 Readiness records said to be immutable are edited in place and layered; only one of them says so

- Severity: low
- Aspect: 5.8 documents (contradictions between two documents)
- Where: `docs/CONTRIBUTING.md:30` ("docs/readiness/ dated review evidence, immutable") and `:72` ("delete the old description rather than layering a correction on top"); files edited by this delta: `docs/readiness/20260810-pr185-stranded-order-health.md:6`, `docs/readiness/20260810-server-modifier-contract.md:3-7`, `docs/readiness/20261113-card-payments-gaps.md:9-19,141`, and the four reviews under `docs/readiness/20261113-card-payments-reviews/` (`:9-10` in each, plus `cancellation_refund_policy.review.md:72,202`, `payment_policy.review.md:35`, `store_answers.review.md:20,76`)
- Effective: yes
- What is wrong: eight readiness files are amended in place, five of them with added "correction" or "added 2026-11-26" blocks that sit on top of text kept as written, while `CONTRIBUTING.md` still tells readers the directory is immutable and that corrections should replace, not layer. Only `20261111-app-hardening-checklist.md:9` says the rule was broken ("this one was in fact amended in place after it merged ... Corrected 2026-11-26"). The modifier-contract note goes further: it rewrites its own invariant ("New **cash** order items") rather than annotating it. The register `20261113-card-payments-gaps.md` now opens with a newest-wins block and three older status blocks (`:3`, `:9`, `:20`), the stacking the earlier finding F-DRF-03-004 describes.
- Evidence: `CONTRIBUTING.md:30` and `:72` quoted above; `git diff fe53628 HEAD --stat -- docs/readiness` shows 8 files, 35 insertions and 13 deletions; the checklist's own sentence at `:9` is the only acknowledgement.
- How to reproduce or confirm: the stat command and the two CONTRIBUTING lines.
- Impact: a reader trusting "immutable" will not look for later amendments; a reader of the amended files has to apply precedence rules the notes state themselves. The policy and the practice disagree, and nothing decides which wins.
- Confidence: confirmed that the two disagree; which is intended is the owner's call
- Suggested fix: state the exception in `CONTRIBUTING.md` (annotated, dated corrections are allowed in readiness records) or move the corrections to a separate file.
- Live step implied: none.

### F-DELTA-24-006 Small inaccuracies in the new corrections

- Severity: low
- Aspect: 5.8 documents (truth of comments and names)
- Where: (a) `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:47`; (b) `docs/ownership.json:24` and `:346`; (c) `docs/lazywait-delivery-open-questions.md:40-41`
- Effective: yes
- What is wrong: (a) the softening note says the document "records no check of the other proxy sellers it lists". This document lists no other proxy seller; the scraping-proxy sellers (IPRoyal, Bright Data, Decodo, Oxylabs) are listed, as rejected, in the companion draft `docs/integrations/Moyasar_Static_IP_Proxy.md:141`. The substance (only QuotaGuard and Fixie were checked) is right. (b) the rules say a change "before 2026-11-24" fired no rule; the rules were added by `8ee2e29`, merged 2026-11-25, so a change on 2026-11-24 also fired none. (c) "`allowAssumedFields` exists only in `serializeCreateOrder`": the flag is also a field of the update-order request and `buildUpdateOrderRequest` in the same file (`supabase/functions/_shared/lazywaitApi.ts:518-528`). No production code calls either, so the conclusion holds. The earlier audit made the same "only in serializeCreateOrder" statement (F-DOC-20-013).
- Evidence: (a) `grep -n -i "iproyal\|bright data\|decodo\|scraping" docs/integrations/Saudi_Apps_Static_Egress_20261113.md` finds nothing, the same grep on the proxy draft finds line 141 (positive control). (b) `git log -1 --format=%ad 8ee2e29` gives 2026-11-25. (c) `grep -n allowAssumedFields supabase/functions/_shared/lazywaitApi.ts` lists `:373`, `:445`, `:524` and `:528`; `grep -rn buildUpdateOrderRequest supabase/functions --include=*.ts` finds only the test file.
- How to reproduce or confirm: the commands above.
- Impact: none beyond a reader being slightly misled about where a flag lives or which date a rule began; no operator action depends on them.
- Confidence: confirmed
- Suggested fix: correct the three phrases.
- Live step implied: none.

## Earlier findings touched

Fixed:

- F-DRF-01-001 fixed: `docs/readiness/20260810-server-modifier-contract.md:3,5,7` now say the invariant covers cash orders only and that online orders are priced by `compute_order_snapshot`, which does not reject a repeated id or a missing required group. Checked: the trigger returns early for non-cash (`supabase/migrations/20260810…_order_modifier_contract.sql:53`) and the last `compute_order_snapshot` has no `max_select` check (`grep` finds none in `20260924…_place_order_variant_availability.sql`).
- F-DRF-01-007 fixed: `docs/readiness/20260810-pr185-stranded-order-health.md:6` says the reason can no longer be produced and four historical orders stay parked. Checked against `supabase/migrations/20261016…_refund_retry_backoff.sql:579,800` (the exclusion is still in the watchdog) and `CLAUDE.md` §8.
- F-DRF-02-001, F-DRF-02-002, F-DRF-02-003, F-DRF-02-004 fixed: `docs/readiness/20261111-app-hardening-checklist.md:9` (amended eight times, named), `:88` and `:248` (section 51 and the migration ledger sections, each checked against `docs/OWNER_ACTIONS.md` and `docs/MIGRATIONS.md` headings), `:156` (D04, the connection-string-shaped label in `src/components/DatabasePlayground.tsx:42`, dev-only at `src/App.tsx:160`), `:141` (CLAUDE.md sizes 184,259 and 185,132 bytes confirmed with `git show`).
- F-DRF-04-001 fixed for four of the five reviews: the added block at `:9-10` of the cancellation, payment, privacy and store reviews names `04eb351`. The fifth review (`proxy_comparison_pricing.review.md`) was not touched. F-DRF-04-002 fixed: `payment_policy.review.md:35` retracts the false "always applies your whole points balance" wording; the server code (`supabase/migrations/20261019…_loyalty_points_reservation.sql:571-575`) confirms the retraction.
- F-DRF-03-002, F-DRF-03-003 fixed in the new top block (`docs/readiness/20261113-card-payments-gaps.md:11-14`); F-DRF-03-001 fixed there (`:15`, checked against `20261003…_moyasar_only_payments.sql:271`) while the row text at `:143` stays as written history.
- F-DOC-20-001 and F-DOC-20-002 fixed: `docs/lazywait-delivery-open-questions.md:11-16,102-111,190-200` (Q7 and Q10), checked against `supabase/functions/_shared/posPaidFlag.ts:56-63`, `supabase/functions/lazywait-sync/index.ts:396-418` and `supabase/migrations/20260826…_import_lazywait_addon_groups.sql:195-198`. F-DOC-20-013 fixed in substance (Q3 and Q6, `:77-79,95-100`, and the closing section `:223-231`); see F-DELTA-24-006(c) for a wording residue. The stale `is_paid` comments in `supabase/functions/_shared/lazywait.ts:479-482` and `:1039` (F-EFL-02-001) are still there and now contradict this document.
- F-DLG-03-001 fixed: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:329` says the pin is done (`apps/mobile/src/lib/functionRegion.ts`, `supabase/functions/_shared/functionRegion.ts`; added by #496, 2026-11-18). F-DLG-03-002 fixed in substance (`:43-48`, see F-DELTA-24-006(a)). F-DLG-03-004 fixed (`:12-20` re-check note).
- F-DOC-21-002 and F-DOC-21-003 fixed: `docs/ownership.json:33` (`paymentTestCheckout.ts`), `:98-102` (`posPaidFlag.ts`), `:343-372` (`staff-accounts`, `admin-edge-gate`, `provider-secrets`); the seven functions named under `admin-edge-gate` all import `adminAuth` (`grep` over `supabase/functions/*/index.ts`). F-DOC-21-006(a) fixed (`:42` indent). F-DOC-21-004 partly: the limit is now stated in the rule text (`:221`) but the rule still cannot see a watchdog migration without the word in its name. F-DOC-21-001 not fixed and applies to the new rules (`staff-accounts` and `admin-edge-gate` each name the whole `docs/ARCHITECTURE.md`). F-DOC-21-006(b) not fixed.
- F-DLG-10-007 withdrawn on re-check: `CLAUDE.md:56` is headed "Moyasar is the provider" and the "not been selected" text is under a section marked "Superseded 2026-11-11" (`CLAUDE.md:116-120`).
- F-DLG-10-003, F-DLG-10-004 and the listing's stale character counts: the counts at `docs/store/LISTING_COPY.md:149,191` now equal the real lengths (1183 and 1349; recomputed). The two wording findings are listed for the owner in the review file and remain unchanged in the text by design.

Partly fixed (a dated note was added in a banner; the stale text or customer sentence is unchanged on purpose):

- F-DLG-04-001, F-DLG-04-002, F-DLG-04-003, F-DLG-04-004 and F-DLG-04-006: state note at `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:3-11` and sections 1 of `docs/legal/DRAFTS_STATE_REVIEW_20261126.md`. Each fact in the note was checked (migration names and apply dates against `docs/MIGRATIONS.md` ledger rows 117 to 128, receipt states at `apps/mobile/src/features/orders/orderConfirmation.ts:29-39`, R14 to R18 in the two migrations). F-DLG-04-006's wording is carried over with the F-DELTA-24-001 error.
- F-DLG-05-001, F-DLG-05-002, F-DLG-05-004: note at `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:38-43`; the minimum-after-cap claim checks against `20261019…_loyalty_points_reservation.sql:571-579`.
- F-DLG-06-001, F-DLG-06-002, F-DLG-06-004, F-DLG-06-005, F-DLG-06-006: note at `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:3-15`; PAY-6 checked (`place_order` is not executable by `authenticated`, `place_customer_order` is, and it refuses an online method: `20261012…_cancelled_orders_guard.sql:378`).
- F-DLG-07-001, F-DLG-07-002, F-DLG-07-004, F-DLG-07-005, F-DLG-07-006: note at `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:3-14` and the added paragraph at `:655-666`.
- F-DLG-08-001, F-DLG-08-002, F-DLG-08-003, F-DLG-08-004: notes at `docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md:3`, `docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md:3` (the reverse-geocode claim is true: `apps/mobile/src/components/LocationPickerMap.tsx:186-195`) and `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md:3-10`.
- F-DLG-09-002, F-DLG-09-003: banner at `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:3`; F-DLG-10-001: banner at `docs/store/LISTING_COPY.md:11-12`. The answers themselves are the owner's.
- F-DRF-03-004: a newest-wins block now heads the register (`docs/readiness/20261113-card-payments-gaps.md:9`), which helps, and is one more layer (see F-DELTA-24-005). F-DRF-03-005: the register now says most citations no longer land (`:18`), and the reviews carry the same note; the citations themselves are unchanged.
- F-EFA-01-005 and F-EFA-01-S005: `supabase/functions/README.md:73` (refund job) and `:69,71,103-110` (test-checkout switches) are corrected and checked against `supabase/functions/_shared/paymentTestCheckout.ts:10-17,40-50` and the webhook and initiate code; the inventory at `:17` still omits `staff-accounts`, `admin-push-dispatch` and `operations-alert-dispatch`, and `:77` is unchanged.

Not fixed, listed for the owner only: F-DLG-09-001, F-DLG-09-004, F-DLG-09-005, F-DLG-09-006 (store answers draft; section 7 of the review lists them, the draft is untouched), F-DLG-10-009.

## Not verified

- Every live-state statement: `online_payment_enabled` TRUE, the `payment-refund-worker` job active since 2026-11-19, 19 paid online orders, the number of mapped add-ons and their prices ("ten, all 0.00"), whether either test-checkout secret is set, and whether the live legal rows already name Moyasar. No live tool was used; these are repeated from `CLAUDE.md` §6 and the notes.
- Statements about other companies and vendors in `docs/integrations/Saudi_Apps_Static_Egress_20261113.md` (the Moyasar Allowed IPs page reading "Last updated on Nov 24, 2026", AWS "on track to launch in December 2026", Azure, Delivery Hero, Keeta, Tabby addresses). No network access was used.
- The cancellation draft's estimate that "about 40 of about 100" `path:line` citations no longer land was not recounted; the audit's own sample (7 of 23 at an earlier tip) was confirmed in `DRF-04`.
- Whether a production build emits the `DatabasePlayground` chunk (`docs/readiness/20261111-app-hardening-checklist.md:156` says the audit saw it in a build of another commit and did not rebuild here); not rebuilt.
- The behaviour of the progressed-order guard (F-DELTA-24-001) and of a hand refund followed by the worker (F-DELTA-24-002) was read, not executed.
- `docs/store/LISTING_COPY.md` C-EXPORT says the export screen is "already in the binaries (iOS 1.0.0 (27))"; the cited readiness row names an iOS build only, and this is the Play listing. Android builds 3 and 4 postdate the screen's merge, but the contents of those binaries were not inspected.
- The Arabic halves of the legal drafts were not compared with the English; the delta added no Arabic.
