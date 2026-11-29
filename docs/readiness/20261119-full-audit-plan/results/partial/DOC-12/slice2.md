# DOC-12 slice 2 findings: ORDER_CONFIRMATION_FLOW.md lines 1527-2674

Package file: `docs/ORDER_CONFIRMATION_FLOW.md` (2674 lines, blob 7b29c810654e, pinned commit). Slice 2 of 2: lines 1527-2674, read in three consecutive ranges (1527-1926, 1927-2326, 2327-2674). Lines before 1527 were not read for audit purposes; I looked at no other line of the package file.

Current tree: `/tmp/.../wt/auditcur3` at 50a2241. The document there is 2736 lines. Inside this slice it differs from the pinned file in only four places: a new subsection on the saved checkout pointer (current lines 1583-1606, just before the slice's first section), a note on Tap-era names (current line 1851-1852), a reworded `tapVerify` sentence (current line 1889) and a new paragraph on item notes for the card path (current lines 2192-2203). Everything else in the slice is word-for-word identical, so "current line" below is the pinned line plus an offset (about +24 near 1545, +48 near 1650, +50 near 1900-2100, +62 near 2330-2674).

Method. Every checkable claim in the slice was checked against the tree it names, in both trees:

- file paths, symbols and test names (grep, with a known positive each time: the same grep found the symbol in a file where it exists before I relied on a "not found");
- `path:line` citations opened at the cited line;
- migration behaviour read in the migration files (`supabase/migrations/20260724*_order_read_contracts.sql`, `20260724*_loyalty_reason_*`, `20260924*_place_order_variant_availability.sql`, and others named below);
- client behaviour read in `apps/mobile/src` (`CheckoutScreen.tsx`, `services/api.ts`, `lib/payment.ts`, `checkoutGuards.ts`, `firstRun.ts`);
- live-state claims (flags turned on, cron job state, product counts, delivery orders) were NOT verified, since nothing live is read here. They are listed at the end for Phase 7.

Migration versions are written as date plus name (for example "20260724 order_read_contracts") to avoid 9+ digit runs; each name matches exactly one file.

Nothing in this slice rises to critical or high. The three medium findings are statements that are false in a way that could send an operator or owner the wrong way (an access-control gap that does not exist, a control that was dropped, a refund job described as off).

### F-DOC-12-S2-001 The first "Known gaps" bullet says customers can read `order_number` and `pos_create_attempt_token` through a table-wide grant, `place_order` and Realtime. All three were closed in July.

- Severity: medium
- Aspect: Documentation truth (X17), access control (X01)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2581-2603` (current 2643-2665); contradicted inside the same file at `:2157-2158` (current 2207-2208).
- Effective: yes (the text is present in both trees)
- What is wrong: the bullet reads "The raw `public.orders` table surface still carries `order_number` (and `pos_create_attempt_token`) to the owning customer. One root cause: `grant select on public.orders to authenticated` is TABLE-WIDE (`20260707…`:107) ...". Migration 20260724 order_read_contracts revoked that grant and replaced it with a column list that has neither column; it revoked `place_order` from `authenticated`; it dropped `orders` from the `supabase_realtime` publication and replaced it with `order_change_events`; and staff reads moved behind admin RPCs. The same document says so at line 2157: "`20260724…` replaced table-wide SELECT on `orders` / `order_items` with an explicit column list per table". The bullet also cites `src/lib/api.ts:553, 567` for staff `select('*')` reads of orders; those lines hold WhatsApp and payment-status types, and no `select('*')` on `orders` remains in that file.
- Evidence:
  - `supabase/migrations/20260724*_order_read_contracts.sql:53` `revoke select on public.orders from authenticated;` and `:59-69` `grant select (id, status, order_type, created_at, branch_id, ... lazywait_order_number, lazywait_sync_state, ... refund_state) on public.orders to authenticated;` (no `order_number`, no `pos_create_attempt_token`, no `customer_id`).
  - same file `:279-281` `revoke execute on function public.place_order(...) from authenticated;`, and `:411-422` `alter publication supabase_realtime drop table public.orders;` then `add table public.order_change_events`.
  - `src/lib/api.ts:859` (pinned) "migration 20260724…. Mirrors the column grant EXACTLY. `select('*')` is ..." and `:881` "no longer granted to `authenticated` (20260724…)" (current `:934`); the pinned lines 553 and 567 are `  /**` and a comment about `isMoyasarShapedStatus` inside a payment-config type, unrelated to orders.
  - Search discipline: `grep -n "select('\*')" src/lib/api.ts` lists `profiles`, `branches`, `categories`, `products`, `modifier_groups` and similar, and no `orders` row; the same grep found those known positives. Later migrations that grant columns on `orders` (`20260821*_order_item_notes`, `20260826*_comp_members`, `20260922*_orders_comp_columns_customer_grant`) add only the note and comp columns; none grants `order_number`.
  - Not run: I did not execute the grant check on the local database (no need, the file text is unambiguous); the live grant state is a Phase 7 item.
- How to reproduce or confirm: `grep -n "grant select (" -A12 supabase/migrations/20260724*_order_read_contracts.sql`, and on a clone of `sma_chain_template` run `select has_column_privilege('authenticated','public.orders','order_number','select')` (expected false). I did not run the second.
- Impact: an owner or reviewer reading Known gaps would believe customers can fetch internal order numbers today and may commission an "architectural change" the code already contains, or misjudge the exposure when assessing GO-LIVE items. Contradicting text in one file also undermines trust in the document.
- Confidence: confirmed for the migration text; the live state is unknown (Phase 7).
- Suggested fix: direction only. Replace the bullet with a closed entry that points to the order_read_contracts migration, or delete it; correct the line references.
- Live step implied: none for the document. If the live column grant differs from the migration, that is a separate finding.
- Fixed since the pinned commit: no. Current `docs/ORDER_CONFIRMATION_FLOW.md:2643-2665` is unchanged.

### F-DOC-12-S2-002 §10a calls the `NOT VALID` CHECK on `loyalty_transactions.reason` a live backstop and ends its remediation SQL with `validate constraint` on it; a later migration dropped that constraint

- Severity: medium
- Aspect: Documentation truth (X17), data protection (X06), runbook that cannot work as written
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1652` ("A `NOT VALID` CHECK constraint is the backstop for future writes."), `:1665-1685` (current 1700, 1713-1733), and the SQL at `:1683-1685` (current 1731-1733).
- Effective: yes
- What is wrong: migration 20260724 loyalty_reason_history_safe, applied 2026-07-29 per `docs/MIGRATIONS.md` ledger row 49 (a record, not a live read), drops `loyalty_transactions_reason_no_order_number` and says why: a NOT VALID check is re-evaluated on every later update of a row, so it would make historical rows un-updatable. It also rewrote `set_loyalty_safe_reason()` so an update that does not change `reason` leaves history alone. The flow document describes only the first migration. Two statements are therefore false: the CHECK is "the backstop", and the owner-approved remediation block ends with `alter table public.loyalty_transactions validate constraint loyalty_transactions_reason_no_order_number;`, which would fail with "constraint ... does not exist". The section's claim that existing rows are untouched and that the trigger is the writer-independent control is still right, but the only enforcement is the trigger.
- Evidence:
  - `supabase/migrations/20260724*_loyalty_reason_history_safe.sql:74-75` `alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_reason_no_order_number;`
  - same file `:39-47` the replaced `set_loyalty_safe_reason()` returns early when `tg_op = 'UPDATE' and new.reason is not distinct from old.reason`.
  - Search discipline: `grep -rln loyalty_transactions_reason_no_order_number supabase/migrations` returns the two migrations (the creating one and the dropping one); no migration re-adds it; the same search finds the name in the creating migration, so the search term works.
  - The flow document never mentions the history_safe migration (`grep -n history_safe docs/ORDER_CONFIRMATION_FLOW.md` returns nothing).
- How to reproduce or confirm: apply the chain to a clone of `sma_chain_template` and run `select conname from pg_constraint where conname = 'loyalty_transactions_reason_no_order_number';` (expected: no row). I did not run it; the migration text is the evidence.
- Impact: the remediation block is the thing the owner would be asked to approve for a Production data change. It would fail at its last statement, after the update had already run (the statements are separate), leaving the operator unsure whether the data change took effect. A reader also believes there is a table-level backstop where there is only a trigger.
- Confidence: confirmed (migration text). Whether the dropping migration is live: the ledger says applied; a catalog read is a Phase 7 item.
- Suggested fix: direction only. Describe both migrations, delete the `validate constraint` step, and say the trigger is the only control.
- Live step implied: none for the document.
- Fixed since the pinned commit: no. Current `docs/ORDER_CONFIRMATION_FLOW.md:1700` and `:1731-1733` are unchanged.

### F-DOC-12-S2-003 The refund worker is described as disabled, and "Refund worker scheduling is manual", while OWNER_ACTIONS records it switched on 2026-11-19; automatic refunds of cancelled paid orders depend on it

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), runbook that could mislead
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1597-1604` (current 1645-1652) and `:2671` (current 2733). The first block is dated "Updated 2026-11-11"; the second is undated.
- Effective: yes (text present in both trees)
- What is wrong: the 2026-11-11 note says the cron job `payment-refund-worker` "has been **disabled since 2026-07-29**" and sends the reader to `OWNER_ACTIONS.md` §47.16 to check the secret. That step is marked "DONE 2026-11-19. The refund job was switched on at 04:47 UTC on the owner's approval ... cron job 6, `payment-refund-worker`, active". The undated Known-gaps line "Refund worker scheduling is manual. See §8." is false in the same way: the job exists and (per OWNER_ACTIONS) runs every five minutes. OWNER_ACTIONS §61 (pinned `:5743-5744`) says a cancelled paid card order "is refunded automatically, in full, by the refund job that was switched on the same morning (§47.16)".
- Evidence:
  - `docs/OWNER_ACTIONS.md:4763-4768` (pinned) "### 47.16 ... **DONE 2026-11-19.** The refund job was switched on at 04:47 UTC ...".
  - `docs/OWNER_ACTIONS.md:5617` (pinned) "The `payment-refund-worker` cron job is still **inactive**, so no refund runs until §47.16" (older progress note, superseded), and current `docs/OWNER_ACTIONS.md:4358` "Newest read, 2026-11-24 ... the `payment-refund-worker` cron job is ACTIVE".
  - `supabase/migrations/20260729*_payment_refund_scheduler.sql:274-275` `select cron.schedule('payment-refund-worker', ...`.
- How to reproduce or confirm: read the three OWNER_ACTIONS passages above. The live state is not read here; it is a Phase 7 check (`cron.job where jobname = 'payment-refund-worker'`, `active`).
- Impact: a staff member or owner who trusts this document believes no refund runs by itself and refunds a cancelled card order by hand while the worker refunds it too. A double refund of real money is the harm; the exposure is bounded by the refund path's own idempotency (not audited here, `order_refunds` is outside this slice).
- Confidence: likely. The repository's own newer documents say active; I could not read the live job.
- Suggested fix: direction only. Replace the note with the current state and a pointer, and delete or correct the Known-gaps line.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/ORDER_CONFIRMATION_FLOW.md:1645-1652` and `:2733` are unchanged, and the contradicting OWNER_ACTIONS text is more explicit today.

### F-DOC-12-S2-004 "Provider error text" says the two payment catches still show raw provider text and need owner approval under the payment freeze; both catches have used `failureMessage` since before the pinned commit and the freeze is lifted

- Severity: low
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2325` heading ("still raw on the payment path"), `:2332-2336` (the "Updated 2026-11-11" note), `:2338-2347` (current 2387, 2394-2398, 2400-2409).
- Effective: yes (the text is present in both trees; the described behaviour is not)
- What is wrong: the section says `open_checkout` and `verify_payment` "still show `e.message` directly", calls this "a known, accepted-for-now leak: a customer who hits a payment failure can still be shown raw provider text", says converting them "needs explicit owner approval under §5", and the 2026-11-11 note repeats "show `e.message` as it is". In the code both catches (in `runOnlinePayment` and `verifyPaymentSession`) render `failureMessage(e, t, ...)`, which returns a translated key and never the exception text. `payUnknown` is the fallback on verify. The freeze that the section cites (CLAUDE.md §6) was lifted on 2026-11-11 (`CLAUDE.md:56`, `:107`), so the "needs approval" reason also no longer applies.
- Evidence:
  - `apps/mobile/src/features/checkout/CheckoutScreen.tsx:975` `message: failureMessage(e, t, { subsystem: 'payment', op: 'initiate', fallbackKey: 'payFailed' }),` and `:1039` `... op: 'verify', fallbackKey: 'payUnknown' }),` (pinned); current `:1021` and `:1085`.
  - `apps/mobile/src/lib/errors/reportFailure.ts:34-35`: "Callers render `t(result.messageKey)` — never `result.technical`" and `:65-70` `failureMessage` returns `t(reportFailure(err, options).messageKey)`.
  - Search discipline: `grep -n "e.message" apps/mobile/src/features/checkout/CheckoutScreen.tsx` returns no row for these catches, and the same grep style found `failureMessage(` at the two sites.
  - `payment-initiate` English-only error text is still sent (`supabase/functions/payment-initiate/index.ts` returns `json({ error: 'Could not start the payment. Please try again.' }, 502)`), so that sub-claim is true but harmless: the client does not display it.
- How to reproduce or confirm: read the two catches in `CheckoutScreen.tsx` and `reportFailure.ts`.
- Impact: a reader is told a customer-visible provider-text leak exists. It does not. Cost is wasted triage and a false "known issue" list.
- Confidence: confirmed.
- Suggested fix: direction only. Rewrite the section as closed, keep the history sentence that a "scoped exception" was never granted.
- Live step implied: none.
- Fixed since the pinned commit: yes for the code (it was already fixed at the pinned commit; current `CheckoutScreen.tsx:1021`, `:1085`); no for the document (current lines 2387-2409 unchanged).

### F-DOC-12-S2-005 "A server-raised order error is not readable on the cash path" is false: `placeAndSync` reads the server's sentence from the error body

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2349-2355` ("One caveat this does not fix ... `placeAndSync` has never had the same treatment") and `:2618-2628` (the Known-gaps bullet, citing `apps/mobile/src/services/api.ts:219` and `:314`) (current 2411-2417 and 2680-2690).
- Effective: yes (text present in both trees)
- What is wrong: both passages say a non-2xx response from `order-intake` yields only the generic "Edge Function returned a non-2xx status code" because `placeAndSync` rethrows `error.message`. In the code `placeAndSync` does `if (error) throw new Error(await functionErrorText(error));`, and `functionErrorText` reads the body's `error` through `ctx.json()`. A contract test pins both halves. The cited lines are also wrong (see S2-010).
- Evidence:
  - `apps/mobile/src/services/api.ts:364` (pinned) `if (error) throw new Error(await functionErrorText(error));` with the comment "Read the server's sentence out of it, so the checkout's failureMessage can recognise an order limit"; `:315` defines `functionErrorText`. Current `:370`.
  - `apps/mobile/src/lib/errors/orderRefusalWiring.test.ts:30-38` asserts `placeAndSync` contains `functionErrorText(error)` and not `throw new Error(error.message)`.
- How to reproduce or confirm: open the two files above; run `npx vitest run apps/mobile/src/lib/errors/orderRefusalWiring.test.ts` if desired (not run here).
- Impact: low; a stale "known gap" that a maintainer may try to fix again.
- Confidence: confirmed.
- Suggested fix: direction only. Mark closed with a pointer to the wiring test.
- Live step implied: none.
- Fixed since the pinned commit: yes for the code (already at the pinned commit); the document is unchanged.

### F-DOC-12-S2-006 The pointer after the closed-size section says `compute_order_snapshot` was "never touched" by the availability model, two lines after the section records that 20260924 redefined it to refuse a closed size

- Severity: low
- Aspect: Documentation truth (X17), money path (X03)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2053-2055` (current 2103-2105) against `:1911-1913` (current 1961-1963); also `docs/ARCHITECTURE.md:340-342`, which that sentence points to.
- Effective: yes
- What is wrong: line 1911-1913: "`branch_variant_availability` (`20260923…`) lets a branch close one price tier ... and `20260924…` made both money-path functions refuse a line naming a closed tier." Line 2053-2055: "Details of the availability model itself ... and why `begin_checkout_session` and `compute_order_snapshot` were never touched — are in `docs/ARCHITECTURE.md` §4." The migration redefines `compute_order_snapshot` (and `place_order`) and adds a `branch_variant_availability` check to each. The ARCHITECTURE sentence was true for the 2026-08 product/option availability work and was not updated when the tier axis was added.
- Evidence: `supabase/migrations/20260924*_place_order_variant_availability.sql:101` `create or replace function public.place_order(`, `:655` `create or replace function public.compute_order_snapshot(`, `:845` `select 1 from public.branch_variant_availability bva` (inside `compute_order_snapshot`, which starts at 655), and the self-check `:1050-1051` "compute_order_snapshot does not reference branch_variant_availability exactly once". `docs/ARCHITECTURE.md:340-342` "`begin_checkout_session` and `compute_order_snapshot` are **not** touched".
- How to reproduce or confirm: read the migration at the cited lines.
- Impact: low. A reviewer told the card snapshot function is untouched by availability may skip it when checking where a closed size is enforced for card orders.
- Confidence: confirmed.
- Suggested fix: direction only. Say that product and option availability never touched them, and that the size check did.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-S2-007 §10h says the payment picker "starts empty" and "nothing is auto-selected"; a returning customer's last ONLINE choice is preselected

- Severity: low
- Aspect: Documentation truth (X17), checkout behaviour
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2536-2538` and `:2542-2543` ("The picker starts empty. No radio is filled on arrival.") (current 2598-2600, 2604).
- Effective: yes
- What is wrong: `CheckoutScreen` loads the customer's remembered method and, once, applies it when it was online and online is offered: `setPaymentMethod((prev) => prev ?? preselect)`. `rememberedPreselection` returns `'online'` only, never cash. The section's rationale (a preselected cash option commits the customer to an errand) is preserved, because cash is never preselected, but the stated rule "nothing is auto-selected" is not what the code does, now that online payment is offered. `docs/PAYMENTS.md:655-657` states the real rule.
- Evidence: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:235-242` ("Only a remembered ONLINE choice that is offered now is ever applied (rememberedPreselection); cash is never preselected.", `setPaymentMethod((prev) => prev ?? preselect);` at `:242`) (current `:243`); `apps/mobile/src/lib/payment.ts:94-100` `return remembered === 'online' && availableMethods(s, platform).includes('online') ? 'online' : null;`.
- How to reproduce or confirm: read the two files.
- Impact: low. A tester or support person following §10h would report a preselected online radio as a bug.
- Confidence: confirmed.
- Suggested fix: direction only. Add the remembered-online exception and point to `PAYMENTS.md`.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-S2-008 Branch names and "when the branch is merged" are stale: the points-preview fixes are in the pinned tree, and the points-preview text still says they are on a branch

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1545-1547` ("The fix is on branch `fix/checkout-points-preview-20261114`"), `:1549-1553` ("This takes effect when the branch is merged"), `:1770-1772`, `:1781-1782` ("on branch `fix/checkout-loyalty-settings-reread-20261117`") (current 1569-1571, 1573-1577, 1818-1820, 1829-1830).
- Effective: yes
- What is wrong: the text describes unmerged work. At the pinned commit the string change, the whole-halala preview and the settings re-read are all in the tree. "Branch" here (line 1552) is ambiguous: the web hiding of online payment is `apps/mobile/src/lib/payment.ts:54` `return platform !== 'web';` which was already in the tree.
- Evidence: `apps/mobile/src/i18n/strings.ts:227-228` (`payBelowMinimum: 'Online payment needs a total of at least 1.00 SAR. Turn off points for this order, or pay in cash.'` with the comment "It said "Use fewer points" until 2026-11-14 (PG-05)"); `apps/mobile/src/features/checkout/previewTotals.ts:22` "in whole halalas. Until 2026-11-14 it ..."; `apps/mobile/src/services/api.ts:217` `async readLoyaltyRedemption()`; `apps/mobile/src/features/checkout/previewParity.test.ts` exists.
- How to reproduce or confirm: open those files.
- Impact: low. A reader may think the fixes are not yet live in the web build; and the "ships with the build" part is still correct for native customers, so the paragraph is part right.
- Confidence: confirmed that the code is in the tree; whether the EAS build carrying it has shipped is unknown.
- Suggested fix: direction only. Replace branch references with the merged state.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-S2-009 Two passages say "CLAUDE.md §6 is active" as the reason a comped-order refund-language gap is not fixed; the payment freeze was lifted on 2026-11-11

- Severity: low
- Aspect: Documentation truth (X17), change control (X18)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2480-2482` ("refund language is payment-adjacent and CLAUDE.md §6 is active") and `:2609-2610` ("payment-adjacent under CLAUDE.md §6, so it is recorded rather than patched") (current 2542-2544, 2671-2672).
- Effective: yes for the stale reason; the underlying gap is still real.
- What is wrong: `CLAUDE.md:56` is now "## 6. Payments — Moyasar is the provider" and `:107` "Superseded 2026-11-11: the freeze below is kept as history". The gap itself still exists: `customer_order_state` has no total or comp input and returns `final_failure_refund_pending` for any paid order whose POS budget is spent, so a comped order (paid, total 0) would be told it is awaiting a refund.
- Evidence: `supabase/migrations/20260828*_customer_order_state_inflight.sql:132-135` (tail of the final `case`; `:77` is the refund-state arm) `case when p_payment_status = 'paid' then 'final_failure_refund_pending' else 'unpaid_final_failure' end` (latest definition of the function; later migrations only call it, e.g. `20261022*_pos_resend_refund_guards.sql:349`).
- How to reproduce or confirm: read the two files; call the function on a local clone with `p_payment_status = 'paid'`, exhausted retries (not run).
- Impact: low. The documented reason for deferral is gone; the work is now simply unscheduled.
- Confidence: confirmed (text); the "reachable only when a comped order's POS sync fails outright" claim is plausible and unverified.
- Suggested fix: direction only. Restate the reason or schedule the fix.
- Live step implied: a fix would redefine `customer_order_state` (migration plus owner-approved apply).
- Fixed since the pinned commit: no.

### F-DOC-12-S2-010 Several `path:line` citations in the slice are wrong or point at superseded definitions

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1811` (`20260724…`:336), `:1858` (`20260715…`:250 and `20260806…`:143), `:2421-2423` (`20260710…...:207-209` and `20260712…...:240-242`), `:2598-2599` (`src/lib/api.ts:553, 567`), `:2622-2625` (`services/api.ts:219` and `:314`) (current 1861, 1908, 2483-2485, 2660-2661, 2684-2687).
- Effective: yes
- What is wrong, each checked at the cited line:
  - `20260724*_order_read_contracts.sql:336` is `revoke all on function public.place_customer_order(`; the `grant execute` is at `:339`.
  - `20260715*_account_deletion.sql:250` is `update public.orders`; `notes = null` is at `:253`. `20260806*_erasure_phone_normalization.sql:143` is `update public.orders`; `notes = null` is at `:146`. (Off by three in each.)
  - `place_order`'s coupon refusal cited at the July 2026 migration `:207-209` is the original definition; the current definition is in `20261019*_loyalty_points_reservation.sql:547-549` (`select * into v_coupon from public.validate_coupon(...)`, `raise exception 'Coupon rejected: %'`). The behaviour holds; the cited file is not the live definition. The `20260712*_checkout_sessions.sql:240-242` citation is correct for the original `begin_checkout_session`, which was since redefined (latest `20261024*`).
  - `src/lib/api.ts:553` and `:567` do not concern orders (see S2-001).
  - `apps/mobile/src/services/api.ts:219` and `:314` do not hold `placeAndSync` and `invokePaymentFn`; at the pinned commit they are at `:345`-`:364` and `:475`; in the current tree `:351`-`:370` and `:501`.
- Evidence: the lines were opened with `sed -n`; the cited text above is quoted from them. Control: `20260707*_orders.sql:107` `grant select on public.orders to authenticated;` and `:32` `notes text,` match their citations, so the method finds the lines that are right.
- How to reproduce or confirm: `sed -n 336,339p supabase/migrations/20260724*_order_read_contracts.sql`, and the same for the other files.
- Impact: low. Reviewers chasing the evidence land on unrelated code.
- Confidence: confirmed.
- Suggested fix: direction only. Cite function names rather than line numbers for files that change.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-S2-011 The testing section's dated evidence and command comments have drifted

- Severity: low
- Aspect: Documentation truth (X17), tests
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1608-1631` (current 1655-1679; the "Validated 2026-07-24" paragraph at pinned 1627-1631).
- Effective: yes
- What is wrong:
  - It says "17/17 SQL suites passed, including this feature's suite" on a 53-migration chain, citing `docs/MIGRATIONS.md` §18; that table says "**18 / 18 passed**" (`docs/MIGRATIONS.md` §18, "Pre-apply validation", the row "SQL suites"). The two documents disagree about one run. I cannot tell which is right.
  - `npm test  # vitest: derivation + refund classifier` understates the command: `package.json:29` is `"test": "vitest run"`, which runs the whole root suite (the §18 table counts 764 tests in July).
  - The paragraph reads as the current validation of a feature whose chain has since grown to 169 migration files and 106 files in `supabase/tests` in the current tree; it is dated, so it is history, not a current claim. The pass count is not restated for the present chain.
- Evidence: `docs/MIGRATIONS.md:2944` (pinned; current `:3017`) "| SQL suites (`supabase/tests/*.sql`) | **18 / 18 passed** |"; `package.json:14,29`; `ls supabase/migrations | wc -l` = 169 and `ls supabase/tests | wc -l` = 106 in the current tree (directory entries, not only `.sql`).
- How to reproduce or confirm: read the three sources.
- Impact: low.
- Confidence: confirmed for the mismatch; unknown which number is right.
- Suggested fix: direction only. Say "see `.github/sql-ci/run.sh` and the CI result" instead of a frozen count.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-S2-012 Tap-era names in §10b and §10c point at files and functions that no longer exist

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1795-1801` (`validateAndConfirmTapCharge`, `tap.test.ts`, `chargeHashFields`) and `:1839` (`_shared/tapVerify.ts`) (current 1844-1852 and 1889).
- Effective: no in the current tree, yes at the pinned commit
- What is wrong: `supabase/functions/_shared/tapVerify.ts` and `_shared/tap.test.ts` are absent from both trees (they were removed with the Tap code in #446). Section 10b opens with a history note ("The Tap code is gone"), which makes the section readable as history, but the text under it names the removed files as if they were the pins.
- Evidence: `ls supabase/functions/_shared/tapVerify.ts supabase/functions/_shared/tap.test.ts` finds neither in either tree; `supabase/functions/_shared/moyasarVerify.ts` exists as the successor. Current doc `:1851-1852` adds: "_Tap-era names, kept as written: `validateAndConfirmTapCharge` and `tap.test.ts` were removed in #446. Today's equivalents are `validateAndConfirmMoyasarPayment` ..._" and `:1889` "(`_shared/moyasarVerify.ts` since #446; `tapVerify.ts` when this was written)".
- How to reproduce or confirm: the `ls` above.
- Impact: low.
- Confidence: confirmed.
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes (current `docs/ORDER_CONFIRMATION_FLOW.md:1851-1852`, `:1889`). One residue: the 10b heading and the paragraph at current `:1844-1850` still read "Tap documents `description` ..." with only a trailing note.

### F-DOC-12-S2-013 Two small imprecisions: the review-prompt gate, and the "verbatim" order number

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2308-2310` (only after a completed order: "`syncState === 'synced'` and a status of ...") and `:2085-2087` ("returns what Lazywait issued, unaltered — no `#` added, none stripped, no reformatting") (current 2370-2372 and 2135-2137).
- Effective: yes
- What is wrong: `isCompletedForReview` passes when `syncState` is absent: `if (syncState && syncState !== 'synced') return false;`, so a null sync state with a status such as `delivered` qualifies; the text implies `synced` is required. `orderDisplayNumber` does `(o.lazywaitOrderNumber ?? '').trim()` and returns null for blank; surrounding whitespace is trimmed, which is not a visible change.
- Evidence: `apps/mobile/src/features/onboarding/firstRun.ts:135-138`; `apps/mobile/src/lib/mappers.ts:351-356`.
- How to reproduce or confirm: read both functions.
- Impact: none material.
- Confidence: confirmed.
- Suggested fix: none needed; correct if the section is edited.
- Live step implied: none.
- Fixed since the pinned commit: no.

## Claims in the slice that were checked and hold

For the consolidator's claims register (checked in both trees, no defect found):

- `payment-refund` is `verify_jwt = false`, answers 503 when the secret is missing and compares `x-refund-secret` (`supabase/functions/payment-refund/index.ts:43, 67-68`; `supabase/config.toml:106-107`).
- TEST mode refuses checkout with `{status:'disabled', reason:'test_mode'}` (`supabase/functions/payment-initiate/index.ts`, current `:417-418`); the web build hides online payment (`apps/mobile/src/lib/payment.ts:54`).
- The loyalty-reason functions and the "Points earned from an order" / "Points redeemed on an order" copy exist (`20260724*_loyalty_reason_no_order_number.sql:56, 79, 91-92`).
- The order-note bound: 280 (`orderNote.ts:26`), item note 140 (`:41`), counter threshold 40 (`:48`), `chr()`-built trim set (`20260819*_order_note_length_limit.sql:94`), tests have CASE 1/2/3 and A, A2, A3, B, C, D as described.
- `preview_loyalty_points` is `security definer`, takes no customer id, granted to `authenticated` only (`20260908*_loyalty_item_exclusion.sql:899-938`).
- Comp-order mechanics: `set_lazywait_initial_sync` parks unpaid online orders at `awaiting_payment`; rule R1 requires `paid_at is not null` (`20260831*_watchdog_cash_order_coverage.sql:178`).
- `checkoutGuards`: `no-payment` ranks sixth and `no-payment-selected` last (`checkoutGuards.ts:99-102`); `appliedCouponSurvives`, `GPS_MISMATCH_THRESHOLD_KM`, `MIN_TRUSTED_ACCURACY_M` exist.
- #478's cancelled-order fixes: the gate answers `order_cancelled` and parks the order `blocked` (`20261015*_cancelled_order_followups.sql:29-31, 144-147`); `push-dispatch` closes events as `superseded` (`supabase/functions/push-dispatch/index.ts:661-683`).
- `INTERNAL_ONLY_ORDER_COLUMNS` no longer lists `notes`; `CUSTOMER_ORDER_SELECT` carries `notes`, item `note` and the variant name columns and no `variant_id` or `order_number` (`apps/mobile/src/lib/orderSelect.ts:141`).

## Live-state claims in the slice, marked for Phase 7 (not verified here)

- `app_settings.variant_closing_enabled` "turned ON in Production on 2026-09-20" (`:1951-1953`).
- `payment-refund-worker` cron job state, and whether `refund_trigger_secret` is non-blank (`:1597-1604`; see S2-003).
- "all 55 of 55 active products have cheapest active tier price == products.price" (`:2219-2223`, dated 2026-08-26) and the incident timeline (`:2202-2212`).
- SM-2026-000059 as the first accepted delivery order (`:1578-1579`).
- Live column grants on `orders` (see S2-001) and the live presence of the dropped loyalty constraint (see S2-002).
- "Historical rows NOT rewritten" for `loyalty_transactions.reason` (`:1665-1685`): whether any historical row still carries an internal order number is a catalog and aggregate question for Phase 7 (count only, never rows).

## Cross-reference lines read outside the slice

Only one: I opened `docs/ORDER_CONFIRMATION_FLOW.md:93` and the heading list (`grep -n "^## \|^### "`) to resolve the reference at line 2101 ("What 'Branch number?' means" in §3). The heading exists at line 93. No other out-of-slice line was read for audit.
