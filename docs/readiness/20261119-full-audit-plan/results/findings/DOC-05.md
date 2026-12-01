# Findings: DOC-05 (DISCOUNTS_CAMPAIGNS.md, FASTER_CARD_PAYMENT.md, GIT_BRANCHES.md)

Audited at the pinned tree. The current tree (50a2241) holds byte-identical copies of all three documents (same git blob in both trees), so "Fixed since the pinned commit" is "no" for every document defect below. Where a finding also rests on code, the current path is given. No critical or high findings. The local Postgres server was down during this audit (socket absent, cluster status "down"), so nothing was executed against a database; every SQL claim was checked by reading the migration source that defines the effective object (latest definition in filename order), and that limit is stated where it matters.

### F-DOC-05-001 DISCOUNTS_CAMPAIGNS.md says the promo-disclosure migration is "written, not applied"; it was applied on 2026-09-14

- Severity: low
- Aspect: documentation truth, stale state
- Where: docs/DISCOUNTS_CAMPAIGNS.md:175 (contradicts docs/DISCOUNTS_CAMPAIGNS.md:154-166, which describes the same behaviour in the present tense)
- Effective: yes
- What is wrong: The section "What a refused code now says" states the new refusal rules as "The rule now" and then says the migration that implements them is not applied. The repository's own ledger records it as applied, with a live version stamp. A reader cannot tell whether a customer is told "Coupon not found" or "Coupon is inactive" for a switched-off code today.
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:175 `` `20260920_120000_promo_disclosure_hardening` (written, not applied). Money path ``. docs/MIGRATIONS.md:1751 `| 95 | 20260920_120000 | promo_disclosure_hardening | ... | 20260914_105232 | promo_disclosure_hardening | = | B | ✔ verified live | CO...`. The effective body is in supabase/migrations/20260920_120000_promo_disclosure_hardening.sql (switched-off and not-yet-started both return `'Coupon not found'`). Latest definition check: `grep -ln "function public.validate_coupon" supabase/migrations/*.sql` returns only 20260707_120400_coupons.sql and 20260920_120000_promo_disclosure_hardening.sql, so the hardened body is the later one.
- How to reproduce or confirm: read docs/DISCOUNTS_CAMPAIGNS.md:175 beside docs/MIGRATIONS.md:1751 and docs/GO_LIVE_READINESS.md:363 (which still quotes the older "Coupon is inactive" answer as history). Live apply state is Phase 7; the repository ledger is the claim being compared.
- Impact: Low. An owner reading the document could think the enumeration-hardening is still pending and plan a redundant apply, or could expect "Coupon is inactive" in support conversations.
- Confidence: confirmed for the contradiction with the repository ledger; the live apply itself is unverified here (no live read in this package).
- Suggested fix: Replace the parenthesis with the apply record (version, date, ledger row) and keep the behaviour table as current.
- Live step implied: none (documentation only). Fixed since the pinned commit: no (docs/DISCOUNTS_CAMPAIGNS.md:175 in the current tree is identical).

### F-DOC-05-002 DISCOUNTS_CAMPAIGNS.md says server_input_bounds is "NOT applied"; the ledger records it applied on 2026-11-13

- Severity: low
- Aspect: documentation truth, stale state
- Where: docs/DISCOUNTS_CAMPAIGNS.md:750-777 (heading "Comped orders and the customer order limits (2026-11-12)"), especially :752
- Effective: yes
- What is wrong: The section opens "`20261005_120000_server_input_bounds` (written, **NOT applied**) adds three refusals to `place_customer_order`" and goes on to argue that comped customers are bounded by them. The ledger says the migration landed the next day. The rules are therefore live for comped customers, which is the section's own conclusion, but the document says the opposite about the premise.
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:752 `` `20261005_120000_server_input_bounds` (written, **NOT applied**) adds three ``. docs/MIGRATIONS.md:1767 `| 111 | 20261005_120000 | server_input_bounds | ... | 20261113_164301 | ... | **Applied 2026-11-13 16:43:01 UTC** on explicit owner approval`. The behaviour the section describes is present in the effective wrapper: supabase/migrations/20261005_120000_server_input_bounds.sql:470-512 (verified-phone check at :477, `order_limit_open` over 24 hours, `order_limit_per_hour` over one hour at :502), and supabase/tests/server_input_bounds_test.sql:672-709 (CASE 12) asserts five comped orders pass and the sixth is refused with `You already have 5 orders in progress.`. Both `place_customer_order` re-definitions after it (20261012_120000, 20261024_120000 in the current tree) keep the wrapper.
- How to reproduce or confirm: read the three locations above. The sixth-order claim at docs/DISCOUNTS_CAMPAIGNS.md:761-762 is true of the source.
- Impact: Low. It understates what protects an uncapped benefit (comps are "free food with no cap", DISCOUNTS_CAMPAIGNS.md:372-376) and could lead an owner to believe the limits are not yet in force.
- Confidence: confirmed (document vs repository ledger); live state not read.
- Suggested fix: Replace "(written, NOT applied)" with the apply record and date the section's "Read live 2026-11-12" lines as history.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-003 The "What the branch sees" section says the POS payload carries no order-level money and that is_paid is withheld; both are no longer true

- Severity: low
- Aspect: documentation truth, money
- Where: docs/DISCOUNTS_CAMPAIGNS.md:488-509 (also :512-516 describing the label as the only signal); code supabase/functions/_shared/lazywait.ts:964-1005 (money block begins at :964) and supabase/functions/lazywait-sync/index.ts:318-347
- Effective: yes
- What is wrong: The document explains why the comp label exists: "`buildCreateOrderPayload` sends **no order-level money at all** (see Q9 ...) ... A comped ticket would therefore be **indistinguishable** from a full-price one". Q9 was answered on 2026-08-27 and the payload now sends `subtotal`, `total`, and (when non-zero) `discount`, `tax` and `order_delivery_fee`, all copied from the order snapshot. A comped ticket now prints `Total 0.00` beside the label, which the code comment calls "precisely the intended ticket". Separately the text says the label is "deliberately not the contract's `is_paid` flag", which "CLAUDE.md §6 reserves for a separate owner decision". Since the owner's 2026-11-19 decision the worker passes `isPaid` for a card order with a captured payment record (a comped order has none, so it still never gets the flag).
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:490-491 `` `buildCreateOrderPayload` sends **no order-level money at all` ``. supabase/functions/_shared/lazywait.ts:982-1005 `payload.subtotal = round2(Number(m.subtotal ?? 0)); payload.total = round2(Number(m.total ?? 0));` with the comment "a comped order printing `Total 0.00` next to the COMPLIMENTARY label is precisely the intended ticket". docs/integrations/Lazywait_API_Reference.md:301-304 `**Q9 — ANSWERED.** Money is sent and it prints.` supabase/functions/_shared/posPaidFlag.ts:43-46 lists "a comped order with no captured payment" as a case that returns undefined. CLAUDE.md §6 in the repository is now "Payments — Moyasar is the provider" (the freeze is history).
- How to reproduce or confirm: read the document lines beside lazywait.ts:964-1005 and posPaidFlag.ts:29-55. The label itself is correct and still sent (lazywait.ts:547, 938-946).
- Impact: Low. The rationale is wrong but the behaviour it explains is right. A reader would wrongly believe a comped ticket shows full-price money, or that no paid flag is ever sent.
- Confidence: confirmed.
- Suggested fix: Rewrite the section to say the label is belt and braces beside `Total 0.00`, and replace the `is_paid` paragraph with the 2026-11-19 rule.
- Live step implied: none. Fixed since the pinned commit: no (document); code in the current tree is unchanged on these lines.

### F-DOC-05-004 A comped order whose POS sends fail is told "your payment will be refunded"; the document records this as a known follow-up and cites a freeze that no longer applies

- Severity: low
- Aspect: correctness, customer-facing copy, documentation truth
- Where: docs/DISCOUNTS_CAMPAIGNS.md:741-748; supabase/migrations/20260828_090000_customer_order_state_inflight.sql:134-136 (effective `customer_order_state`); apps/mobile/src/features/orders/orderConfirmation.ts:125; apps/mobile/src/i18n/strings.ts:399 and :764
- Effective: yes
- What is wrong: A comped order is written `payment_status = 'paid'` by `place_order` (supabase/migrations/20260924_120000_place_order_variant_availability.sql:544, `case when v_is_comp then 'paid' else 'pending' end`). When the POS send budget is spent the state function returns `final_failure_refund_pending` for any paid order, with no total argument, so a customer who paid nothing is shown "Your payment will be refunded automatically." No refund can ever be enrolled for it (`order_refund_due` requires `total > 0`), so the promise is never kept. The document knows and defers the fix: "changing refund language is payment-adjacent and §6 is active". The repository's CLAUDE.md §6 has said since 2026-11-11 that the freeze no longer applies to Moyasar-only repository work, so the stated reason is stale.
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:741-748 (`` `customer_order_state` reports `'final_failure_refund_pending'` for a paid order ... For a comped order that is refund language for money nobody paid ``). supabase/migrations/20260828_090000_customer_order_state_inflight.sql:134-136 `case when p_payment_status = 'paid' then 'final_failure_refund_pending' else 'unpaid_final_failure' end`. supabase/migrations/20260724_120000_order_confirmation_state_machine.sql:462-486, with `and coalesce(p_total, 0) > 0` at :479 (`order_refund_due`). apps/mobile/src/i18n/strings.ts:399 `oc_failed_refund_pending_body: 'Sorry — we could not send your order because the ordering service is unavailable. Your payment will be refunded automatically.'`. No later migration redefines `customer_order_state`: `grep -ln final_failure_refund_pending supabase/migrations/*.sql` in the current tree ends at 20261018_120000 (comment only).
- How to reproduce or confirm: local only, once the chain database is available: call `customer_order_state('pickup','online','paid', ...)` with a spent retry budget; the argument list has no total, so a comp cannot be told apart. Not executed here (database down).
- Impact: Low in volume (comped members are few: comp_members held 1 row, 0 active on 2026-11-12) but customer-facing and untrue. A branch outage while a comped customer orders shows a refund promise for money never taken.
- Confidence: confirmed by source; not executed.
- Suggested fix: Pass the order total (or `is_comped`) into the state function and give a comped order the unpaid wording; update the document paragraph. Direction only.
- Live step implied: a migration apply (state function) and a client change; both owner actions. Fixed since the pinned commit: no (same function and same copy in the current tree).

### F-DOC-05-005 The status table says comp_members "is currently empty"; the same document records that it holds a row

- Severity: low
- Aspect: documentation truth, internal contradiction
- Where: docs/DISCOUNTS_CAMPAIGNS.md:8 versus :327-334 and :766-767
- Effective: yes
- What is wrong: The first table in the document says of comped customers "`comp_members` is currently empty". Lines 327-334 describe adding one member and placing two real orders on it ("The test membership was deactivated afterwards"), and line 766-767 says "Read live 2026-11-12: `comp_members` holds 1 row, 0 active." "Currently empty" was true on 2026-08-26 only.
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:8 `` `comp_members` is currently empty ``; :766-767 `` `comp_members` holds 1 row, 0 active. ``
- How to reproduce or confirm: read the three line ranges. Live count is Phase 7.
- Impact: Low. The status line is the one a hurried reader trusts, and it states a live count as current.
- Confidence: confirmed (internal contradiction).
- Suggested fix: State the count with its read date, or drop the clause ("nobody is comped until an administrator adds somebody" says what matters).
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-006 max_discount_amount is described as a percentage-only cap in the schema summary and as a percentage-and-fixed cap in the open questions; the code applies it to both

- Severity: low
- Aspect: documentation truth, internal contradiction, money
- Where: docs/DISCOUNTS_CAMPAIGNS.md:235 versus :298-301; the same understatement is in supabase/migrations/20260728_120000_discounts_campaigns.sql:46 (`-- Cap for percentage discounts (max SAR off). NULL = uncapped.`), while its own header at :188 says "Percentage discounts are clamped by max_discount_amount"
- Effective: yes
- What is wrong: Line 235 lists "`max_discount_amount` (percentage cap)". Open question 7 says the column "caps `percentage` and `fixed` discounts and both are additionally clamped to the subtotal" and asks the owner to confirm the cap should apply to `fixed`. The effective function does apply it to `fixed` (the question is therefore already decided in code). The question is presented as open while the code has answered it.
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:235 `` `max_discount_amount` (percentage cap) ``; :298-301 `` `max_discount_amount` caps `percentage` and `fixed` discounts ... **Confirm** the cap should also apply to `fixed`. ``. supabase/migrations/20260920_120000_promo_disclosure_hardening.sql (body of `compute_campaign_discount`): `elsif c.type = 'fixed' then v_discount := c.value; if c.max_discount_amount is not null then v_discount := least(v_discount, c.max_discount_amount);`. The same is true of the original body in 20260728_120000_discounts_campaigns.sql.
- How to reproduce or confirm: read the quoted lines. Not executed (database down); the branch is plain source.
- Impact: Low. No campaign can affect a total today (the RPC is not called by place_order), so this is a specification ambiguity for the future integration, not a live money defect. A coupon (`validate_coupon`) also caps both types.
- Confidence: confirmed.
- Suggested fix: Make the schema summary say "caps percentage and fixed" and mark Q7 as answered by the code, or change the code to match the intended answer once the owner decides.
- Live step implied: none for the document; a code change would be a migration. Fixed since the pinned commit: no.

### F-DOC-05-007 Several counts and pointers in DISCOUNTS_CAMPAIGNS.md no longer match the repository

- Severity: low
- Aspect: documentation truth (claims register)
- Where: docs/DISCOUNTS_CAMPAIGNS.md:112-113, :209, :216-219, :398-399
- Effective: yes
- What is wrong: Five checkable statements have drifted.
  1. :209 says `src/lib/campaigns.ts` is "148 lines"; it is 160 (`wc -l src/lib/campaigns.ts`, identical in the current tree).
  2. :216 says "`grep -il campaign apps/mobile/src` returns **nothing**"; it returns apps/mobile/src/services/rpcContractParity.test.ts (a comment mentioning `compute_campaign_discount`). The conclusion (no campaign surface in the customer app) is still true.
  3. :218 says `campaign_redemptions` is "written **only by `discounts_campaigns_test.sql`**"; supabase/tests/promo_disclosure_test.sql:80 also inserts into it. No migration or function writes it, so the point stands.
  4. :112-113 says the seed codes were renamed "across all six files"; `git grep -c "SEEDPCT15|SEEDFIX10"` now lists nine files (adds .github/sql-ci/existing-data.sql, previewParity.fixture.json, loyalty_item_exclusion_test.sql, loyalty_multipliers_test.sql). History, but written as a count.
  5. :398-399 says "`loyalty_item_exclusion_test.sql` case 7 pins both" the comp guard and the clamp; the comp case in that suite is case 5 ("-- 5. THE COMP TRAP", supabase/tests/loyalty_item_exclusion_test.sql:231), and case 7 is "The DELIVERY FEE never earns" (:330).
- Evidence: commands run in the pinned tree: `wc -l src/lib/campaigns.ts` gave 160; `grep -rli campaign apps/mobile/src` gave rpcContractParity.test.ts (positive control: the same grep with `compute_campaign_discount` finds lines 19-22 of that file); `git grep -n "insert into public.campaign_redemptions" -- supabase` found discounts_campaigns_test.sql and promo_disclosure_test.sql; `git grep -n -E "^-- [0-9]+\." supabase/tests/loyalty_item_exclusion_test.sql` showed the case list quoted above.
- How to reproduce or confirm: the commands above, run in the pinned tree.
- Impact: Low. A wrong test pointer sends a reviewer to the wrong case when checking a money rule; the other drifts are cosmetic.
- Confidence: confirmed.
- Suggested fix: Fix the pointer to case 5; drop line and file counts or date them.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-008 DISCOUNTS_CAMPAIGNS.md is organised as Part 1 and Part 2, but a third of it (coupons, order limits, coupon usage) sits outside both, and its index line describes only the campaign schema

- Severity: info
- Aspect: documentation structure
- Where: docs/DISCOUNTS_CAMPAIGNS.md:11-188 (coupon material before "Part 1"), :750-796 (coupon and order-limit sections appended under "Part 2 — Comped customers"); docs/README.md:94
- Effective: yes
- What is wrong: The opening says the document "owns three separate mechanisms". The coupon mechanism, the one actually wired into the money path (:130-133), has no part of its own: its status, admin screen, disclosure rules and usage RPC are scattered before Part 1 and after Part 2. The documentation index describes the file as "The schema, and the business questions still open".
- Evidence: docs/DISCOUNTS_CAMPAIGNS.md:3 `This document owns three separate mechanisms`; headings at :189 `## Part 1 — Campaigns (#100)`, :320 `# Part 2 — Comped customers (100% off, automatic)`, :779 `## Coupon usage is read through an admin RPC (2026-09-14)`. docs/README.md:94 `| [Discounts and campaigns](DISCOUNTS_CAMPAIGNS.md) | The schema, and the business questions still open |`.
- How to reproduce or confirm: `grep -n "^#" docs/DISCOUNTS_CAMPAIGNS.md`.
- Impact: Info. An operator looking for how promo codes work from the index would not expect to find them here.
- Confidence: confirmed.
- Suggested fix: Give coupons their own part and fix the index line.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-009 FASTER_CARD_PAYMENT.md says "Nothing is preselected"; the app now preselects a returning customer's last online method

- Severity: low
- Aspect: documentation truth, design consistency
- Where: docs/FASTER_CARD_PAYMENT.md:111-114; apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:1-8; apps/mobile/src/lib/payment.ts:94 (`rememberedPreselection`); docs/PAYMENTS.md:508-518
- Effective: yes
- What is wrong: The proposed returning-customer flow says checkout offers "Pay with Visa •••• 1111" next to Card and Cash and "Nothing is preselected (owner decision, 2026-09-14)". The shipped app remembers each account's last choice and preselects it when it was online and online is offered (cash is never preselected). The design does not say how a remembered "saved card" choice would interact with that memory (a new method value the store's parser would have to accept), nor that the 2026-09-14 rule has already been narrowed.
- Evidence: docs/FASTER_CARD_PAYMENT.md:113-114 `Nothing is preselected (owner decision, 2026-09-14).`; apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:1-8 `Read by CheckoutScreen through rememberedPreselection (lib/payment.ts), which preselects ONLY a remembered online choice.`; docs/PAYMENTS.md:508-512 `It preselects that choice only when it was **online** and online is offered`. The doc is dated 2026-11-18; PAYMENTS.md dates the memory 2026-11-19, which is why the proposal predates it.
- How to reproduce or confirm: read the three locations.
- Impact: Low. A design reviewer would approve a flow that contradicts shipped behaviour.
- Confidence: confirmed.
- Suggested fix: State the current rule and decide how a saved card is stored in and restored from the last-method memory.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-010 Step A1 is written as a no-code, five-minute TEST-mode check; today it needs a Production secret, a TEST-mode gateway while card payments are enabled, and it creates a real kitchen ticket

- Severity: medium
- Aspect: documentation (runbook step that could cause harm), payments
- Where: docs/FASTER_CARD_PAYMENT.md:40-52 and :155 (decision table: "Yes, now: no code, five minutes"); docs/PAYMENTS.md:368-441 (pinned) and the current tree's docs/PAYMENTS.md:38-48
- Effective: unknown
- What is wrong: A1 tells the owner to place a card order of 200.00 to 300.00 SAR "in TEST mode" on a real iPhone. Following it on paper:
  1. Customer checkout is refused in TEST mode (`payment-initiate` answers `test_mode`) unless the Edge Function secret `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true`; the go-live checklist requires it to be unset before live. The document names neither the secret nor that setting it is an owner-approved change.
  2. "A test order is a real order": it is created paid, goes to the branch POS as a real kitchen ticket, earns loyalty points on delivery and appears in reports. A 200-300 SAR ticket is a large phantom order for a branch (the earlier 1.00 SAR measurement produced a small one).
  3. The repository's newest live read (2026-11-24) says `online_payment_enabled` is true and 19 online orders are paid, and that the gateway's mode was not read. If the gateway is LIVE, the "TEST mode" precondition means switching the payment row back to TEST while customers are paying, which makes `payment-initiate` refuse them. The document, dated 2026-11-18, gives no state check.
     The Apple Pay behaviour question is also listed as a live-mode go-live item (docs/PAYMENTS.md, current tree, around line 1426 "On a real iPhone, with a Wallet card: the Apple Pay sheet appears"), so the two documents disagree on how and in which mode it is tested.
- Evidence: docs/FASTER_CARD_PAYMENT.md:40 `**Step A1, owner, on a real iPhone, in TEST mode, no code:**`, :155 `| D1 | Run step A1 (Apple Pay in the current WebView) | Yes, now: no code, five minutes |`. docs/PAYMENTS.md:368 (pinned) `**Customer checkout is refused in TEST mode.**`; docs/PAYMENTS.md:405-408 `The testing-phase switch: PAYMENT_ALLOW_TEST_CHECKOUT ... It MUST be unset (or deleted) before card payments go live.`; docs/PAYMENTS.md:439 `**A test order is a real order.** It is created paid, goes to the branch POS like any card order (a real kitchen ticket)`. Current tree docs/PAYMENTS.md:41 `online_payment_enabled is true ... Not read: the payment row's mode and enabled state, and whether the test-checkout secrets (§3) are set.`
- How to reproduce or confirm: follow A1 on paper against docs/PAYMENTS.md §3. The live mode is a Phase 7 read; it was not read here.
- Impact: Medium if followed today with the gateway LIVE (card payments refused for customers until switched back, plus a stray kitchen ticket); low if the testing phase is still on. Either way the "no code, five minutes" framing hides two owner-approval steps and a real-world side effect.
- Confidence: likely (the harm needs the gateway to be live now; PAYMENTS.md says that was not read). A live read of the payment row's mode and the secret would settle it.
- Suggested fix: List the preconditions (secret set, gateway in TEST, branch/ticket handling, how to cancel and refund the test order) or move the check into the live go-live list as a small real payment.
- Live step implied: none for the document; the check itself would need a secret change and possibly a mode change, each an owner action under CLAUDE.md §5. Fixed since the pinned commit: no.

### F-DOC-05-011 FASTER_CARD_PAYMENT.md points to an "iOS_Move_To_Company_Account plan" that does not exist in the repository

- Severity: info
- Aspect: documentation links
- Where: docs/FASTER_CARD_PAYMENT.md:54-57
- Effective: yes
- What is wrong: The native Apple Pay path depends on "the company Apple account move (`iOS_Move_To_Company_Account` plan)". No file or heading in the tree carries that name.
- Evidence: docs/FASTER_CARD_PAYMENT.md:56 ``(`iOS_Move_To_Company_Account` plan)``. `grep -rn -i "Move_To_Company" . --include=*.md --include=*.json` finds only this line (positive control: the same recursive grep for "enableApplePay" finds apps/mobile/src/app/payment/checkout.tsx:205). A remote branch named `origin/chore/ios-company-account-bundle-20261118` exists in the local clone, so the plan may live outside the tree.
- How to reproduce or confirm: run the grep.
- Impact: Info. The dependency cannot be followed from the repository.
- Confidence: confirmed (absent from the tree).
- Suggested fix: Link the plan or describe the dependency in a sentence.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-05-012 GIT_BRANCHES.md says the repository holds one long-lived branch and that history was cleaned; the local remote-tracking refs show 83 other branches

- Severity: low
- Aspect: documentation truth, stale dated state
- Where: docs/GIT_BRANCHES.md:3, :9-19, :40
- Effective: unknown
- What is wrong: The document is "Current as of 2026-08-12" and says the cleanup "reduced the repository to **one long-lived branch**" and that GitHub's automatic head-branch deletion is enabled. In the audit clone, fetched at 06:40 UTC on 2026-11-25 (FETCH_HEAD time), `refs/remotes/origin` holds 84 refs: the default branch and 83 others. None of the 83 is an ancestor of the default branch (consistent with squash merges, which the document itself notes ancestry cannot detect). Three are `claude/*` branches that predate any current work: `claude/record-menu-migrations-20260827` (tip 2026-08-27), `claude/app-store-requirements-b8o687` (2026-09-05), `claude/festive-fermat-brwual` (2026-11-19). The document also still describes "the branch carrying this documentation refresh" as a current example.
- Evidence: docs/GIT_BRANCHES.md:3 `> **Current as of 2026-08-12.** The historical branch-cleanup work is complete.`; :9 `The cleanup reduced the repository to **one long-lived branch**`; :40 `GitHub's automatic head-branch deletion is enabled`. Commands: `git for-each-ref refs/remotes/origin | wc -l` gave 84; a loop of `git merge-base --is-ancestor <ref> origin/claude/project-build-ie4b56` over the other 83 gave 0 ancestors; `git branch -r | grep -c "origin/main$"` gave 0 (so the reserved `main` name is not recreated, as the document says). `scripts/branch-audit.sh` exists as the document says (read in full; it fetches with `--prune` and, without `gh`, reports squash-merged branches as active).
- How to reproduce or confirm: run the commands in the pinned tree's repository. Whether the extra refs are live branches or unpruned tracking refs needs a live GitHub read (not done: the audit rules forbid GitHub tools), so the claim "automatic deletion is enabled" is unverified.
- Impact: Low. A reader is told there is no branch backlog while there may be one; the document's own advice ("determine why automatic deletion failed") would then apply.
- Confidence: suspected (the local refs may include branches deleted on the server if the last fetch did not prune); a live branch list would settle it.
- Suggested fix: Re-date the document, state the live count read on that date, and drop the "this documentation refresh" example.
- Live step implied: none. Fixed since the pinned commit: no (the current tree's copy is byte-identical).

## Not findings, recorded so the next reader does not re-check them

- Every Moyasar documentation quotation in FASTER_CARD_PAYMENT.md that could be fetched was compared with the page text on 2026-11-25 and matches: tokenization overview (`save_card`, "(recommended)", "Supported cards"), save-card-in-payment ("immediately `active`"), tokenized-cards ("By default, 3DS is not triggered for token payments", token fields `month`, `year`, `name`, `last_four`, `DELETE /v1/tokens/:id`), form-configuration (`invoice_id`), authentication ("Sending cardholder data to the merchant backend is prohibited"), Apple Pay developer account ("If you select **Yes**, Apple Pay payments will not work", "expire every 25 months"), create-payment ("requires **Tokenization** feature to be enabled for the merchant"). The create-invoice page was searched for `save_card` and tokenization (no match) after the same search found `success_url` on it, so the statement that the invoice page documents no save option holds as of that read.
- `react-native-moyasar-sdk` 0.15.0 was published 2026-08-18, its peer dependency is `react-native-webview ^13.13.4`, and its Apple Pay bridge reads `NativeModules.ReactNativePayments` (legacy module access); the app is on webview 14.0.1 and React Native 0.88.1. The "iOS 16.4 floor" matches `expo-modules-core` 58.0.30's podspec (`:ios => '16.4'`), because the app sets no deployment target of its own.
- Apple's Safari 16 release notes say "Added support for allowing scripts to be injected into WKWebView that have used Apple Pay (and vice versa)", matching the document's iOS 16 statement.
- The coupon, comp, phone-claim, erasure, export and idempotency claims in DISCOUNTS_CAMPAIGNS.md were checked against the effective SQL and client code and are recorded in results/notes/claims/DOC-05.md. A percentage coupon has no database ceiling (`coupons_value_check` is only `value >= 0`; `validateDraft` in src/lib/couponsApi.ts:200 is the only bound); the document says so at :61-67 and that is accurate, so it is not a finding here (it is a database-side gap already named by the document).
