# DOC-12 findings: `docs/ORDER_CONFIRMATION_FLOW.md` (2674 lines, blob 7b29c810654e)

Consolidation of the two slice audits: slice 1 read lines 1-1526 and slice 2 read lines 1527-2674. Ranges were checked to be contiguous and complete (1-1526, 1527-2674, no gap, no overlap). Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241), in which the document is 2736 lines.

**Result: 29 findings. No critical, no high. 6 medium, 20 low, 3 info.** Four of the document defects are already corrected in the current tree (F-DOC-12-020, -021, -022 and -023, the last with a residue), and two describe a code state that was already fixed at the pin while the document still says otherwise (F-DOC-12-012, -013); each finding carries its own "Fixed since the pinned commit" line.

Duplicates: none were exact. Two pairs touch the same removed file or the same refund topic at different lines and are kept as separate findings with a cross-reference. One finding was added on consolidation (F-DOC-12-001, the three incompatible refund accounts), after re-reading lines 1395-1475 and 1590-1606 and 2575-2610 and 2660-2674 of the pinned document together.

## How the slices related

- Slice 1 and slice 2 do not contradict each other. Their only overlap is the refund topic: slice 1 found that lines 1465-1471 say a cancelled paid card order is not refunded automatically, directly after lines 1406-1419 say it is; slice 2 found that lines 1597-1604 and 2671 say the refund worker is disabled or manual, while `docs/OWNER_ACTIONS.md` says it was switched on on 2026-11-19. Read together the document holds three positions (F-DOC-12-001). I read all four passages and the OWNER_ACTIONS passages myself and confirmed the contradiction in both trees.
- Slice 2's F-DOC-12-004 (Known gaps says customers can read `order_number`) contradicts the same document at line 2157 (`20260724…` replaced table-wide SELECT with a column list). I re-checked the migration in the current tree: `20260724…_order_read_contracts.sql:53` `revoke select on public.orders from authenticated;`, `:279` revoke of `place_order`, `:416` drop of `orders` from the realtime publication. Confirmed.
- Slice 2's F-DOC-12-005 (the `NOT VALID` constraint on `loyalty_transactions.reason`): I re-checked `20260724…_loyalty_reason_history_safe.sql:75` `drop constraint if exists loyalty_transactions_reason_no_order_number`, and that only the two migrations name it (`20260724…` creates and `20260724…` drops). Confirmed.
- A statement in slice 1's F-DOC-12-027 (card orders and the per-customer limits) is made more pressing by `docs/OWNER_ACTIONS.md` current line 4358 (2026-11-24 read: online payment on, 19 paid online orders). Passed to the payments packages and the orchestrator.

## Identifier map (final id, slice id, severity)

| Final id     | Slice id            | Severity |
| ------------ | ------------------- | -------- |
| F-DOC-12-001 | new (cross-section) | medium   |
| F-DOC-12-002 | F-DOC-12-S1-002     | medium   |
| F-DOC-12-003 | F-DOC-12-S2-003     | medium   |
| F-DOC-12-004 | F-DOC-12-S2-001     | medium   |
| F-DOC-12-005 | F-DOC-12-S2-002     | medium   |
| F-DOC-12-006 | F-DOC-12-S1-001     | medium   |
| F-DOC-12-007 | F-DOC-12-S1-003     | low      |
| F-DOC-12-008 | F-DOC-12-S1-004     | low      |
| F-DOC-12-009 | F-DOC-12-S1-008     | low      |
| F-DOC-12-010 | F-DOC-12-S1-009     | low      |
| F-DOC-12-011 | F-DOC-12-S1-013     | low      |
| F-DOC-12-012 | F-DOC-12-S2-004     | low      |
| F-DOC-12-013 | F-DOC-12-S2-005     | low      |
| F-DOC-12-014 | F-DOC-12-S2-006     | low      |
| F-DOC-12-015 | F-DOC-12-S2-007     | low      |
| F-DOC-12-016 | F-DOC-12-S2-008     | low      |
| F-DOC-12-017 | F-DOC-12-S2-009     | low      |
| F-DOC-12-018 | F-DOC-12-S2-010     | low      |
| F-DOC-12-019 | F-DOC-12-S2-011     | low      |
| F-DOC-12-020 | F-DOC-12-S1-006     | low      |
| F-DOC-12-021 | F-DOC-12-S1-007     | low      |
| F-DOC-12-022 | F-DOC-12-S1-005     | low      |
| F-DOC-12-023 | F-DOC-12-S2-012     | low      |
| F-DOC-12-024 | F-DOC-12-S1-010     | low      |
| F-DOC-12-025 | F-DOC-12-S1-011     | low      |
| F-DOC-12-026 | F-DOC-12-S1-012     | low      |
| F-DOC-12-027 | F-DOC-12-S1-014     | info     |
| F-DOC-12-028 | F-DOC-12-S1-015     | info     |
| F-DOC-12-029 | F-DOC-12-S2-013     | info     |

## What was checked and holds

Slice 1: the 13-row state table matches `PRESENTATION`; the derivation order (reference, `syncing`, marker) matches the code and the SQL function; the four refusals (messages, windows, idempotent-retry bypass, hint) and the fifth match `20261005…` and `20261012…`; `order_refund_due()` has the clauses listed apart from the omitted one (F-DOC-12-011); the resend RPC's order of checks; `place_customer_order` refuses an online order with the documented hint; the 24 projection keys equal `ORDER_SELECT`; `SYNC_TIMEOUT_MS` is 11_000 with a pinning test; receipt polling constants; cited commit hashes (23e911b, bd4c196, 5c78d17, f7515e5) resolve. Arithmetic recomputed (8.06 s breakdown, 253 ms headroom, 611 - 258 = 353 ms, spread-table percentages, ratios 27x, 18x, 7x): all hold except F-DOC-12-025.

Slice 2: `payment-refund` is `verify_jwt = false`, answers 503 without its secret and compares `x-refund-secret`; TEST mode refuses checkout and the web build hides online payment; loyalty-reason functions and copy exist; order-note bounds (280, 140, 40) and the trim set; `preview_loyalty_points` is `security definer`, takes no customer id, granted to `authenticated` only; comp-order mechanics; `checkoutGuards` ordering; #478 cancelled-order fixes; `INTERNAL_ONLY_ORDER_COLUMNS` no longer lists `notes`.

## Live-state claims left for Phase 7 (not verified, nothing live was read)

- `app_settings.variant_closing_enabled` turned on in Production on 2026-09-20 (pinned line 1951-1953).
- `payment-refund-worker` cron job state and whether `refund_trigger_secret` is non-blank (pinned 1597-1604); online payment enabled and paid-order count (OWNER_ACTIONS, 2026-11-24).
- Live column grants on `public.orders` for `authenticated` (F-DOC-12-004) and the live absence of the dropped loyalty constraint (F-DOC-12-005); whether any historical `loyalty_transactions.reason` row still carries an internal order number (count only, never rows).
- Product price-tier agreement (55 of 55, dated 2026-08-26), the 2026-08-26 incident timeline, SM-2026-0000xx order references, function versions, gateway `origin_time` samples, regions, Production means.
- The per-request `origin_time` distribution that would settle F-DOC-12-026.

## What could not be verified

- Whether Moyasar rejects a refund that exceeds what is still refundable (not recorded in the repository); it decides how bad F-DOC-12-001 and F-DOC-12-002 are.
- Which of the two pass counts is right for the 2026-07-24 validation run (F-DOC-12-019).
- The mutation matrix at pinned lines 509-520 was not re-run (read-only audit); only that the test contains the named assertions was confirmed.
- No SQL was executed on the local cluster; every migration claim is from the file text in both trees.
- The document's code units: DOC-12 has no rows in `units.tsv`, so no units file is written.

## Findings

### F-DOC-12-001 The document gives three incompatible accounts of how a cancelled paid card order is refunded, and of whether a refund job runs

- Severity: medium
- Aspect: Documentation truth, money (X02, X03), operator runbook; contradiction between sections of one document (and with `docs/OWNER_ACTIONS.md`)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1406-1419` (current 1425-1440), `:1465-1471` (current 1489-1495), `:1593-1604` (current 1640-1652), `:2671` (current 2733)
- Effective: yes
- What is wrong: one document, three positions on the same question. (A) Lines 1406-1419 say a cancelled paid card order IS enrolled for an automatic refund at its cancellation, and that this "retires the hand procedure". (B) Lines 1465-1471 say it is NOT enrolled and that "Refunding it today is a manual refund in Moyasar's dashboard". (C) Lines 1597-1604 say the `payment-refund-worker` cron job has been "disabled since 2026-07-29", and line 2671 says "Refund worker scheduling is manual". If C were true, A would be moot (an enrolled refund would sit in `pending` and never be drained); if A is true, B is a hazard. `docs/OWNER_ACTIONS.md` says the job was switched on 2026-11-19 and that a cancelled paid card order "is refunded automatically, in full, by the refund job"; its newest read (2026-11-24) says `online_payment_enabled` is TRUE, the job is ACTIVE and 19 online orders are paid. So the repository's own newer record sides with A and against B and C, and the passage that was updated after the apply (the "applied, live" wording at current line 1431) is the only one of the four that moved. This finding is the cross-section view of F-DOC-12-002 (B) and F-DOC-12-003 (C), added because a reader cannot find the current procedure by reading the document in order.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:1465-1468` (pinned): "A paid online order that the branch **accepted** and staff then cancelled is not enrolled ... Refunding it today is a manual refund in Moyasar's dashboard". `:1406-1409`: "**AMENDED: a cancelled paid card order is enrolled at its cancellation**". `:1597-1598`: "has been **disabled since 2026-07-29**". `:2671`: "- **Refund worker scheduling is manual.** See §8." `docs/OWNER_ACTIONS.md:4765` (pinned; current 4880): "**DONE 2026-11-19.** The refund job was switched on at 04:47 UTC"; `:5744` (pinned; current 5912): "card order that is cancelled is refunded automatically, in full, by the refund". `supabase/functions/payment-refund/index.ts:222-231` (same in both trees): the worker asks Moyasar what was already refunded only when `mustReconcileBeforePost(row.attempt_count)`, i.e. on a re-attempt ("the first ever attempt arrives as 1 and anything greater means this refund has been sent to Moyasar at least once already"). Positive control for the greps: each quoted string was found at the cited line in both trees.
- How to reproduce or confirm: read the four passages in order, then the two OWNER_ACTIONS passages. The live job state (`cron.job`, `active`) is a Phase 7 read.
- Impact: a person who follows B refunds by hand an order the trigger has already enrolled and the worker is about to drain, so the customer may be refunded twice. The worker's own first attempt does not read the payment first, so protection against the hand refund rests on Moyasar refusing an over-refund, which is not recorded anywhere in the repository (unknown). A person who follows C leaves an enrolled refund waiting for a job that is in fact running, or switches the job on a second time. Reachable now if the OWNER_ACTIONS statement that online payment is on is right.
- Confidence: confirmed that the passages contradict each other and OWNER_ACTIONS; the live job state and whether Moyasar rejects an over-refund are unknown.
- Suggested fix: direction only. One current-state paragraph (enrolled at cancellation, drained by the job, only a duplicate payment is by hand), and mark B and C as superseded or delete them.
- Live step implied: none for the document.
- Fixed since the pinned commit: no. Passage A was updated to "applied" (current `:1431-1432`); B (current `:1489-1495`), C (current `:1640-1652`, `:2733`) are unchanged.

### F-DOC-12-002 "What this does not cover" says a cancelled paid card order is not refunded automatically, directly after the section that says it is, and the hand-refund advice it gives now risks a second refund

- Severity: medium
- Aspect: Documentation truth, money (X02), operator runbook
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1465-1471` against `:1406-1419`; code `supabase/migrations/20261018…_refund_cancelled_paid_orders.sql:1-60`
- Effective: yes in the current tree; at the pin it matched the document's own "NOT applied" status, but the ledger shows the file was applied before the pin (see below), so it was already wrong in Production terms
- What is wrong: lines 1406-1419 record the owner decision of 2026-11-19 ("do the auto refund") and state that a cancelled paid card order is enrolled for an automatic refund. Lines 1465-1471 then say: "A paid online order that the branch **accepted** and staff then cancelled is not enrolled: `refund_state` stays `none` and no `order_refunds` row is opened. ... Refunding it today is a manual refund in Moyasar's dashboard." Both cannot hold at once. The migration's own header gives the reason this matters: "an automatic refund on top would have been a second one". A reader (an owner or support person) who follows lines 1465-1471 after the file is applied refunds by hand an order that the trigger has already enrolled, and the customer is refunded twice. The paragraph also still cites a 2026-11-12 measurement as if it were the present state.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:1465-1469`: "A paid online order that the branch **accepted** and staff then cancelled is not enrolled: `refund_state` stays `none` and no `order_refunds` row is opened. That predates the Moyasar change. Refunding it today is a manual refund in Moyasar's dashboard". `:1406-1411`: "**AMENDED: a cancelled paid card order is enrolled at its cancellation** (`20261018…_refund_cancelled_paid_orders` ... the owner's decision of 2026-11-19 ... retires the hand procedure". Migration header line 4-7: "The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied." `docs/MIGRATIONS.md` ledger row for this file (pinned tree line 1779) says NOT APPLIED; the current tree's ledger row for the same file (line 1826) records the live version `20261119…`, which is 05:17 UTC on 2026-11-19, before the pinned commit (10:54 UTC the same day). The current document's own text at line 1431 says "applied, live `20261119…`".
- How to reproduce or confirm: read lines 1406-1419 and 1465-1471 together; compare the current ledger row.
- Impact: a double refund of a real card payment if staff act on the stale paragraph. Reachable once online payment is used and an order is cancelled.
- Confidence: confirmed that the two paragraphs contradict; likely that the stale paragraph is the one to remove (the second paragraph's "duplicate payment" half is still true and should stay).
- Suggested fix: rewrite the paragraph to say that a cancelled paid card order is enrolled automatically, that only an order cancelled before the apply is not, and that duplicate payments (and only those) remain by hand.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1489-1495` is unchanged while `:1431-1432` was updated to "applied".
- Consolidation note: see F-DOC-12-001 for the cross-section view; the "second refund" risk depends on Moyasar refusing an over-refund, which the repository does not record (the worker reads the payment first only on a re-attempt, `supabase/functions/payment-refund/index.ts:222-231`).

### F-DOC-12-003 The refund worker is described as disabled, and "Refund worker scheduling is manual", while OWNER_ACTIONS records it switched on 2026-11-19; automatic refunds of cancelled paid orders depend on it

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), runbook that could mislead
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1597-1604` (current 1645-1652) and `:2671` (current 2733). The first block is dated "Updated 2026-11-11"; the second is undated.
- Effective: yes (text present in both trees)
- What is wrong: the 2026-11-11 note says the cron job `payment-refund-worker` "has been **disabled since 2026-07-29**" and sends the reader to `OWNER_ACTIONS.md` §47.16 to check the secret. That step is marked "DONE 2026-11-19. The refund job was switched on at 04:47 UTC on the owner's approval ... cron job 6, `payment-refund-worker`, active". The undated Known-gaps line "Refund worker scheduling is manual. See §8." is false in the same way: the job exists and (per OWNER_ACTIONS) runs every five minutes. OWNER_ACTIONS §61 (pinned `:5743-5744`) says a cancelled paid card order "is refunded automatically, in full, by the refund job that was switched on the same morning (§47.16)".
- Evidence: quoted below.
  - `docs/OWNER_ACTIONS.md:4763-4768` (pinned) "### 47.16 ... **DONE 2026-11-19.** The refund job was switched on at 04:47 UTC ...".
  - `docs/OWNER_ACTIONS.md:5617` (pinned) "The `payment-refund-worker` cron job is still **inactive**, so no refund runs until §47.16" (older progress note, superseded), and current `docs/OWNER_ACTIONS.md:4358` "Newest read, 2026-11-24 ... the `payment-refund-worker` cron job is ACTIVE".
  - `supabase/migrations/20260729*_payment_refund_scheduler.sql:274-275` `select cron.schedule('payment-refund-worker', ...`.
- How to reproduce or confirm: read the three OWNER_ACTIONS passages above. The live state is not read here; it is a Phase 7 check (`cron.job where jobname = 'payment-refund-worker'`, `active`).
- Impact: a staff member or owner who trusts this document believes no refund runs by itself and refunds a cancelled card order by hand while the worker refunds it too. A double refund of real money is the harm; the exposure is bounded by the refund path's own idempotency (not audited here, `order_refunds` is outside this slice).
- Confidence: likely. The repository's own newer documents say active; I could not read the live job.
- Suggested fix: direction only. Replace the note with the current state and a pointer, and delete or correct the Known-gaps line.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/ORDER_CONFIRMATION_FLOW.md:1645-1652` and `:2733` are unchanged, and the contradicting OWNER_ACTIONS text is more explicit today.
- Consolidation note: see F-DOC-12-001. The OWNER_ACTIONS statements are repository records, not a live read; the live job state is a Phase 7 item.

### F-DOC-12-004 The first "Known gaps" bullet says customers can read `order_number` and `pos_create_attempt_token` through a table-wide grant, `place_order` and Realtime. All three were closed in July.

- Severity: medium
- Aspect: Documentation truth (X17), access control (X01)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2581-2603` (current 2643-2665); contradicted inside the same file at `:2157-2158` (current 2207-2208).
- Effective: yes (the text is present in both trees)
- What is wrong: the bullet reads "The raw `public.orders` table surface still carries `order_number` (and `pos_create_attempt_token`) to the owning customer. One root cause: `grant select on public.orders to authenticated` is TABLE-WIDE (`20260707…`:107) ...". Migration 20260724 order_read_contracts revoked that grant and replaced it with a column list that has neither column; it revoked `place_order` from `authenticated`; it dropped `orders` from the `supabase_realtime` publication and replaced it with `order_change_events`; and staff reads moved behind admin RPCs. The same document says so at line 2157: "`20260724…` replaced table-wide SELECT on `orders` / `order_items` with an explicit column list per table". The bullet also cites `src/lib/api.ts:553, 567` for staff `select('*')` reads of orders; those lines hold WhatsApp and payment-status types, and no `select('*')` on `orders` remains in that file.
- Evidence: quoted below.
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

### F-DOC-12-005 §10a calls the `NOT VALID` CHECK on `loyalty_transactions.reason` a live backstop and ends its remediation SQL with `validate constraint` on it; a later migration dropped that constraint

- Severity: medium
- Aspect: Documentation truth (X17), data protection (X06), runbook that cannot work as written
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1652` ("A `NOT VALID` CHECK constraint is the backstop for future writes."), `:1665-1685` (current 1700, 1713-1733), and the SQL at `:1683-1685` (current 1731-1733).
- Effective: yes
- What is wrong: migration 20260724 loyalty_reason_history_safe, applied 2026-07-29 per `docs/MIGRATIONS.md` ledger row 49 (a record, not a live read), drops `loyalty_transactions_reason_no_order_number` and says why: a NOT VALID check is re-evaluated on every later update of a row, so it would make historical rows un-updatable. It also rewrote `set_loyalty_safe_reason()` so an update that does not change `reason` leaves history alone. The flow document describes only the first migration. Two statements are therefore false: the CHECK is "the backstop", and the owner-approved remediation block ends with `alter table public.loyalty_transactions validate constraint loyalty_transactions_reason_no_order_number;`, which would fail with "constraint ... does not exist". The section's claim that existing rows are untouched and that the trigger is the writer-independent control is still right, but the only enforcement is the trigger.
- Evidence: quoted below.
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

### F-DOC-12-006 The deploy-bundle count for `order-intake` is four in the text and five in the code, and a hand deploy that follows the text fails at boot

- Severity: medium
- Aspect: Documentation truth (X17), deployment (X18)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:982-987` and `:995-997`; code `supabase/functions/order-intake/index.ts:2`, `supabase/functions/_shared/restNoSupabaseJs.test.ts:125-138`
- Effective: yes (the document is the operator reference for the deploy; the code is the cause)
- What is wrong: the document says the import graph of `order-intake` "is pinned at **four** files (`order-intake/index.ts`, `_shared/cors.ts`, `_shared/rest.ts`, `_shared/apiKeys.ts`)" and "**A hand deploy of `order-intake` must send all four** — a missing file is a function that fails at boot." It repeats "the deploy is again all four" for the 2026-11-18 cleanup. The handler now also imports `_shared/functionRegion.ts` (added 2026-11-18 for the region-pinned kick, which the same document describes at lines 634-635), and the test that pins the graph asserts five files and is named `is exactly the five files the deploy must send`. Following the document, an operator sends four files and the function does not boot, which fails checkout.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:982`: "pins it at **four** files (`order-intake/index.ts`, `_shared/cors.ts`, `_shared/rest.ts`, `_shared/apiKeys.ts`)"; `:986-987`: "A hand deploy of `order-intake` must send all four". `supabase/functions/order-intake/index.ts:2`: `import { internalFunctionUrl } from '../_shared/functionRegion.ts';`. `supabase/functions/_shared/restNoSupabaseJs.test.ts:125`: `it('is exactly the five files the deploy must send', () => {` with the list `'_shared/apiKeys.ts', '_shared/cors.ts', '_shared/functionRegion.ts', '_shared/rest.ts', 'order-intake/index.ts'`. The test's own comment says `_shared/functionRegion.ts` "joined on 2026-11-18". Positive control: the same grep finds the four names the document lists.
- How to reproduce or confirm: `grep -n "^import" supabase/functions/order-intake/index.ts` and read the list in the test at the lines above.
- Impact: the next hand deploy of `order-intake` (the checkout function) from this document would be incomplete. The deploy tooling normally bundles the graph itself, so the risk is to anyone following the written procedure, but a missing file is stated by the document itself to be a boot failure of the order path.
- Confidence: confirmed
- Suggested fix: change both counts to five and name `functionRegion.ts`; better, point at the test as the source of the list instead of restating it.
- Live step implied: none for the document fix.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1000-1004` and `:1015` still say four; `supabase/functions/_shared/restNoSupabaseJs.test.ts:125` still says five.

### F-DOC-12-007 The state table and the cancelled-order section omit the three `cancelled_refund_*` states the app derives, and "the refund state is shown" is no longer what the app shows

- Severity: low
- Aspect: Documentation truth (X17), parity contract
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:70-91` (state table), `:200-234` (cancelled-order section), `:1357-1359`; code `apps/mobile/src/features/orders/orderConfirmation.ts:37-39`, `:179-182`, `:205-214`
- Effective: yes
- What is wrong: the document presents a 13-row state table and says the two sides are "the shared contract". The app's `PRESENTATION` map has 16 states: `cancelled_refund_pending`, `cancelled_refunded` and `cancelled_refund_failed` are missing from the table and from every other place in this document (the string `cancelled_refund` does not occur in it). The cancelled-order section says "If the order has a refund ... the refund state is shown ... The server's resend refusal reports the same." In the code a cancelled order with a refund shows `cancelled_*` titles and bodies ("Your order was cancelled. Your payment is being refunded to your card automatically."), not the `final_failure_refund_*` states, and the SQL `request_customer_pos_resend` still returns the `final_failure_refund_*` value from `customer_order_state` for that case, so the app state and the server state differ. The app discards the server state, so nothing breaks, but the stated parity is not true for these three. The commit that added them (9784043, 2026-11-19) updated §6 of this document and not §3.
- Evidence: `orderConfirmation.ts:179-182`: `order_cancelled`, `cancelled_refund_pending`, `cancelled_refunded`, `cancelled_refund_failed` entries; `:208-213`: `if(r==='refunded')return 'cancelled_refunded'; if(r==='failed')return 'cancelled_refund_failed'; return 'cancelled_refund_pending';`. `supabase/migrations/20261012…_cancelled_orders_guard.sql:196-200`: for a cancelled order with a refund the RPC returns `customer_order_state(...)`. `apps/mobile/src/i18n/strings.ts:412`: `oc_cancelled_refund_pending_body: 'Your order was cancelled. Your payment is being refunded to your card automatically.'`. `grep -c cancelled_refund docs/ORDER_CONFIRMATION_FLOW.md` returns 0 in both trees; the positive control is the same grep on `orderConfirmation.ts`, 10 matching lines.
- How to reproduce or confirm: the two greps above; compare the table at lines 72-86 with the `PRESENTATION` map.
- Impact: a reader or a translator working from the document misses three customer-visible states and their copy (two of them carry a refund promise); the "parity is a hard requirement" rule has no row to check them against.
- Confidence: confirmed
- Suggested fix: add the three states to the table with their copy, say they are app-only like `order_cancelled`, and correct the sentence about which state the server reports.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:90-104` and `:235-238` are unchanged and the string is still absent.

### F-DOC-12-008 The document says the customer order types no longer declare `notes`; they do, on purpose

- Severity: low
- Aspect: Documentation truth, data (privacy boundary)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:250-252`; code `apps/mobile/src/types/db.ts:217`, `apps/mobile/src/types/models.ts:205`, `apps/mobile/src/lib/orderSelect.ts:55-64` (comment at 55, entry at 64)
- Effective: yes
- What is wrong: layer 2 of "the internal number is removed at three layers" says "`DbCustomerOrder` and the `Order` model no longer declare `order_number` (or the customer-identity copies, coupon, notes, address snapshot), so reading one fails to compile." `notes` was deliberately moved back out of the internal set; both types declare it and the select reads it. The claim "reading one fails to compile" is false for `notes`.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:250-252`. `apps/mobile/src/types/db.ts:217`: `notes?: string | null;` (comment "The customer's own kitchen note"). `apps/mobile/src/types/models.ts:205`: `notes?: string;`. `apps/mobile/src/lib/orderSelect.ts:55`: the comment "RECLASSIFIED, deliberately. `notes` was swept into the internal list", and `:64`: `'notes',`. `apps/mobile/src/lib/orderSelect.test.ts:116-123` pins it ("`notes` is the one column deliberately moved OUT of the internal set").
- How to reproduce or confirm: read the four anchors.
- Impact: a reviewer who trusts the document would treat a read of `order.notes` as a compile error to be found, or would remove the column believing it must be absent. The privacy reasoning (the customer's own text on their own RLS-scoped order) is sound, but the document does not carry it.
- Confidence: confirmed
- Suggested fix: drop `notes` from the sentence and add one line about the reclassification.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:268-270`.

### F-DOC-12-009 Two statements in the 2026-08-27 latency list are no longer true: the watchdog blind spot and the 1.5 s CRM cap

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:336-345` (bullets "The reaper is deferred" and "The CRM lookup is capped")
- Effective: yes in both trees
- What is wrong: (a) the reaper bullet says a cash order stranded in `syncing` with no ref "is invisible to the watchdog too, since R1 and R7 both require `payment_status = 'paid'`". `20260831…_watchdog_cash_order_coverage.sql` added R12 and R13 for exactly the unpaid `syncing`/`blocked`/`dead_letter` population ("the uncovered set is therefore {syncing, blocked, dead_letter}"), applied 2026-09-01 (ledger row 76); R14 to R17 followed. (b) The CRM bullet says the lookup "is capped at 1.5 s on the kick path". `lazywait-sync/index.ts:259-312` no longer awaits it on the targeted path at all: it is pushed to `crmBackfills` and run after the response (`:305-306`, `:740`), and the comment there says "after being capped at 1.5 s it spent the ENTIRE cap". The document does say, 15 lines later (line 358), that the CRM lookup "came off the awaited path as well", so the second item is history that is not marked superseded where it stands; the first has no later correction.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:337-339`: "a **cash** order stranded in `syncing` with no ref is invisible to the watchdog too, since R1 and R7 both require `payment_status = 'paid'`". `supabase/migrations/20260831…_watchdog_cash_order_coverage.sql:364`: "-- R12 UNPAID_ORDER_NOT_SYNCED (critical) — the cash blind spot." `supabase/functions/lazywait-sync/index.ts:305-306`: `if (targeted) { crmBackfills.push(refreshCrmLink);`.
- How to reproduce or confirm: read the migration header lines 4-20 and the lazywait-sync block.
- Impact: low; it understates current watchdog coverage and misdescribes the CRM path. Mildly misleading to someone sizing the cash-order risk.
- Confidence: confirmed
- Suggested fix: add "(superseded by ...)" to both bullets.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:354-358`.

### F-DOC-12-010 "The push must follow the send, not precede it" is presented as current, and the test it names no longer pins that

- Severity: low
- Aspect: Documentation truth, tests (the named test pins something else)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1253-1265`, against `:1267-1272`
- Effective: yes in both trees
- What is wrong: the section says the "order received" push "fires **after** the sync block, and that ordering is load-bearing" and that `orderIntakeSyncWiring.test.ts` "now pins the ordering positionally in the source". The next section says order-intake "no longer sends any push" (removed 2026-08-27) and the test says the same: `it('sends NO push of its own — the POS outcome owns the first message'` at `supabase/functions/_shared/orderIntakeSyncWiring.test.ts:62`. There is no ordering assertion about a push any more. Heading and first paragraph are not marked superseded.
- Evidence: the quoted lines; the test title above; `order-intake/index.ts:390-413` ("NO "order received" push is sent from here, deliberately — removed 2026-08-27").
- How to reproduce or confirm: read the two sections and the test list (`grep -n "it(" orderIntakeSyncWiring.test.ts`).
- Impact: low; confusion about what is guarded.
- Confidence: confirmed
- Suggested fix: add a one-line "superseded by the next section" under the heading, or fold the two.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1271-1283`.

### F-DOC-12-011 The list of conditions "requires all of" omits `refund_state = 'none'`

- Severity: low
- Aspect: Documentation truth
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1383-1391`; code `supabase/migrations/20260724…_order_confirmation_state_machine.sql:462-485` (the `select` at 477)
- Effective: yes in both trees
- What is wrong: the document says `order_refund_due()` "requires **all** of" six conditions. The function has seven: it also requires `coalesce(p_refund_state,'none') = 'none'`. The omitted clause is the one that stops a second enrolment of an order already refunding.
- Evidence: `20260724…_order_confirmation_state_machine.sql:477`: `select coalesce(p_refund_state,'none') = 'none'` followed by the six listed clauses; positive control: the other six clauses are found in the same body. No later migration redefines the function (`grep -ln "function public.order_refund_due"` returns this one file).
- How to reproduce or confirm: read the function.
- Impact: low; the list is used as the specification of when a refund is enrolled.
- Confidence: confirmed
- Suggested fix: add the clause.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1408-1415`.

### F-DOC-12-012 "Provider error text" says the two payment catches still show raw provider text and need owner approval under the payment freeze; both catches have used `failureMessage` since before the pinned commit and the freeze is lifted

- Severity: low
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2325` heading ("still raw on the payment path"), `:2332-2336` (the "Updated 2026-11-11" note), `:2338-2347` (current 2387, 2394-2398, 2400-2409).
- Effective: yes (the text is present in both trees; the described behaviour is not)
- What is wrong: the section says `open_checkout` and `verify_payment` "still show `e.message` directly", calls this "a known, accepted-for-now leak: a customer who hits a payment failure can still be shown raw provider text", says converting them "needs explicit owner approval under §5", and the 2026-11-11 note repeats "show `e.message` as it is". In the code both catches (in `runOnlinePayment` and `verifyPaymentSession`) render `failureMessage(e, t, ...)`, which returns a translated key and never the exception text. `payUnknown` is the fallback on verify. The freeze that the section cites (CLAUDE.md §6) was lifted on 2026-11-11 (`CLAUDE.md:56`, `:107`), so the "needs approval" reason also no longer applies.
- Evidence: quoted below.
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

### F-DOC-12-013 "A server-raised order error is not readable on the cash path" is false: `placeAndSync` reads the server's sentence from the error body

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2349-2355` ("One caveat this does not fix ... `placeAndSync` has never had the same treatment") and `:2618-2628` (the Known-gaps bullet, citing `apps/mobile/src/services/api.ts:219` and `:314`) (current 2411-2417 and 2680-2690).
- Effective: yes (text present in both trees)
- What is wrong: both passages say a non-2xx response from `order-intake` yields only the generic "Edge Function returned a non-2xx status code" because `placeAndSync` rethrows `error.message`. In the code `placeAndSync` does `if (error) throw new Error(await functionErrorText(error));`, and `functionErrorText` reads the body's `error` through `ctx.json()`. A contract test pins both halves. The cited lines are also wrong (see F-DOC-12-018).
- Evidence: quoted below.
  - `apps/mobile/src/services/api.ts:364` (pinned) `if (error) throw new Error(await functionErrorText(error));` with the comment "Read the server's sentence out of it, so the checkout's failureMessage can recognise an order limit"; `:315` defines `functionErrorText`. Current `:370`.
  - `apps/mobile/src/lib/errors/orderRefusalWiring.test.ts:30-38` asserts `placeAndSync` contains `functionErrorText(error)` and not `throw new Error(error.message)`.
- How to reproduce or confirm: open the two files above; run `npx vitest run apps/mobile/src/lib/errors/orderRefusalWiring.test.ts` if desired (not run here).
- Impact: low; a stale "known gap" that a maintainer may try to fix again.
- Confidence: confirmed.
- Suggested fix: direction only. Mark closed with a pointer to the wiring test.
- Live step implied: none.
- Fixed since the pinned commit: yes for the code (already at the pinned commit); the document is unchanged.

### F-DOC-12-014 The pointer after the closed-size section says `compute_order_snapshot` was "never touched" by the availability model, two lines after the section records that 20260924 redefined it to refuse a closed size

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

### F-DOC-12-015 §10h says the payment picker "starts empty" and "nothing is auto-selected"; a returning customer's last ONLINE choice is preselected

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

### F-DOC-12-016 Branch names and "when the branch is merged" are stale: the points-preview fixes are in the pinned tree, and the points-preview text still says they are on a branch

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

### F-DOC-12-017 Two passages say "CLAUDE.md §6 is active" as the reason a comped-order refund-language gap is not fixed; the payment freeze was lifted on 2026-11-11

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

### F-DOC-12-018 Several `path:line` citations in the slice are wrong or point at superseded definitions

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1811` (`20260724…`:336), `:1858` (`20260715…`:250 and `20260806…`:143), `:2421-2423` (`20260710…...:207-209` and `20260712…...:240-242`), `:2598-2599` (`src/lib/api.ts:553, 567`), `:2622-2625` (`services/api.ts:219` and `:314`) (current 1861, 1908, 2483-2485, 2660-2661, 2684-2687).
- Effective: yes
- What is wrong: five groups of citations do not hold, each checked at the cited line:
  - `20260724*_order_read_contracts.sql:336` is `revoke all on function public.place_customer_order(`; the `grant execute` is at `:339`.
  - `20260715*_account_deletion.sql:250` is `update public.orders`; `notes = null` is at `:253`. `20260806*_erasure_phone_normalization.sql:143` is `update public.orders`; `notes = null` is at `:146`. (Off by three in each.)
  - `place_order`'s coupon refusal cited at the July 2026 migration `:207-209` is the original definition; the current definition is in `20261019*_loyalty_points_reservation.sql:547-549` (`select * into v_coupon from public.validate_coupon(...)`, `raise exception 'Coupon rejected: %'`). The behaviour holds; the cited file is not the live definition. The `20260712*_checkout_sessions.sql:240-242` citation is correct for the original `begin_checkout_session`, which was since redefined (latest `20261024*`).
  - `src/lib/api.ts:553` and `:567` do not concern orders (see F-DOC-12-004).
  - `apps/mobile/src/services/api.ts:219` and `:314` do not hold `placeAndSync` and `invokePaymentFn`; at the pinned commit they are at `:345`-`:364` and `:475`; in the current tree `:351`-`:370` and `:501`.
- Evidence: the lines were opened with `sed -n`; the cited text above is quoted from them. Control: `20260707*_orders.sql:107` `grant select on public.orders to authenticated;` and `:32` `notes text,` match their citations, so the method finds the lines that are right.
- How to reproduce or confirm: `sed -n 336,339p supabase/migrations/20260724*_order_read_contracts.sql`, and the same for the other files.
- Impact: low. Reviewers chasing the evidence land on unrelated code.
- Confidence: confirmed.
- Suggested fix: direction only. Cite function names rather than line numbers for files that change.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-019 The testing section's dated evidence and command comments have drifted

- Severity: low
- Aspect: Documentation truth (X17), tests
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1608-1631` (current 1655-1679; the "Validated 2026-07-24" paragraph at pinned 1627-1631).
- Effective: yes
- What is wrong: three drifts in the testing section:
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

### F-DOC-12-020 Three statements still describe an automatic retry that has not existed since 2026-08-13

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:77`, `:1280`, `:1338`
- Effective: no in the current tree; yes at the pin
- What is wrong: the state table defined `sending_to_branch` as "Send in flight, or an automatic retry is queued"; the push table said a retryable failure sends `pos_retrying` ("confirming it with the restaurant, no need to place it again"); the resend rules said "a terminal `failed`/`dead_letter`/`blocked` state with no queued auto-retry". The same document explains at lines 467-478 that the manual-resend-only migration removed automatic retry, and the code agrees: `orderConfirmation.ts` says "pending is either the first send or a customer-triggered resend. Neither implies a future automatic retry", and the trigger in `20260813…_manual_only_pos_resend.sql:221-244` rewrites a persisted `pos_retrying` event to `pos_failed` when the order is `failed`/`dead_letter`/`blocked` with no next attempt. So the customer receives "we could not send it" and a resend button, not the reassurance copy the table promises.
- Evidence: `supabase/migrations/20260813…_manual_only_pos_resend.sql:233-241`: `and new.status='pos_retrying' ... new.status := 'pos_failed';`. `apps/mobile/src/features/orders/orderConfirmation.ts` (comment above the `pending`/`awaiting_payment` branch): "Neither implies a future automatic retry."
- How to reproduce or confirm: read the three lines and the migration section 6.
- Impact: low; support or a translator might promise a retry the system does not do.
- Confidence: confirmed
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:95`, `:1298`, `:1356`. One residue elsewhere: the comment at `supabase/functions/order-intake/index.ts:407` still reads `retryable failure -> pos_retrying "we are retrying, do not reorder"` (route to the EFL package).

### F-DOC-12-021 A present-tense reference to `_shared/tapVerify.ts`, a file that does not exist at the pin

- Severity: low
- Aspect: Documentation truth, dead references
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1057`
- Effective: no in the current tree (qualified); yes at the pin
- What is wrong: "This is the house pattern for a post-write read-back: `payment-webhook`, `_shared/tapVerify.ts` and `_shared/moyasarVerify.ts` all degrade to the write's own return". `supabase/functions/_shared/tapVerify.ts` is absent in both trees (removed by #446, before the pin).
- Evidence: `ls supabase/functions/_shared/tapVerify.ts` fails in both worktrees while `moyasarVerify.ts` is present (positive control). The current document says "(and `_shared/tapVerify.ts`, which #446 removed)".
- How to reproduce or confirm: the two `ls` commands.
- Impact: low; a reader looks for a file that is gone.
- Confidence: confirmed
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1075`.
- Consolidation note: the same removed file is named in F-DOC-12-023 (lines 1795-1801 and 1839); this one is at line 1057. Different passages, not a duplicate.

### F-DOC-12-022 Four "written, NOT applied" statements are wrong for migrations that were already applied at the pin, and one section contradicts itself

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:41`, `:61`, `:1353`, `:1407`, against `:1397-1398`
- Effective: no in the current tree (all four were corrected); yes at the pin
- What is wrong: line 41 headed the four refusals "(2026-11-12, NOT applied)" and line 61 said the fifth refusal was "written 2026-11-14 and not applied"; line 1353 said the cancelled-order resend guard was "not applied". The ledger at the pin records `20261005…` applied 2026-11-13 (row 111) and `20261012…` applied 2026-11-14 (row 117). The same section then says at line 1397-1398 that `20261012…` was "applied 2026-11-14", so the section contradicted itself. Line 1407 said `20261018…` was "NOT applied" while its live version stamp is 05:17 UTC on 2026-11-19, before the pinned commit.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:41`: "### Refused before an order exists (2026-11-12, NOT applied)". `docs/MIGRATIONS.md` (pinned) line 1767: "| 111 | 20261005… | server_input_bounds | ... | 20261113… |" and line 1773: "| 117 | 20261012… | cancelled_orders_guard | ... | 20261114… |". `docs/ORDER_CONFIRMATION_FLOW.md:1397-1398`: "(`20261012…`, written 2026-11-14, applied 2026-11-14)".
- How to reproduce or confirm: read the quoted lines and the two ledger rows.
- Impact: a reader thinks customer-facing refusals and the cancelled-order resend guard are not live and may re-plan work or tell support the wrong thing.
- Confidence: confirmed against the repository ledger; the live apply itself is a Phase 7 fact.
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:41` ("applied 2026-11-13, `MIGRATIONS.md` ledger row 111"), `:67` ("applied 2026-11-14 17:27 UTC (ledger row 117)"), `:1377`, `:1431`.

### F-DOC-12-023 Tap-era names in §10b and §10c point at files and functions that no longer exist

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

### F-DOC-12-024 `ReceiptScreen.tsx:180` is said to discard the resend RPC's response entirely; the line is 184 and the screen reads `reason`

- Severity: low
- Aspect: Documentation truth, line-number drift
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:446-448`; code `apps/mobile/src/features/orders/ReceiptScreen.tsx:175-184`
- Effective: yes in both trees
- What is wrong: "`ReceiptScreen.tsx:180` **discards the RPC's response entirely**". The quoted comment is at line 184 in the pinned tree and 184 in the current tree, and since gap PG-03 the screen does read the response: `if (res?.reason === 'order_cancelled') setResendError(t('oc_resend_cancelled'));` (line 178 in the current tree). The document itself describes that line at lines 1362-1368, so the two passages disagree. The passage is a 2026-08-28 account that is not dated as such.
- Evidence: `apps/mobile/src/features/orders/ReceiptScreen.tsx` pinned lines 174-184: `const res = await orders.requestResend(orderId);` ... `if (res?.reason === 'order_cancelled') ...` ... `// Always re-read: the RPC's own outcome is advisory, the row is the truth.`
- How to reproduce or confirm: open the file at those lines.
- Impact: low; a reader following the "three barriers" argument counts one that has partly gone.
- Confidence: confirmed
- Suggested fix: reword to "ignores `state` and reads only `reason`" and drop the line number (use the comment text).
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:465`.

### F-DOC-12-025 The "where the money goes" breakdown for SM-2026-000074 sums to 7.1 s against the 8.7 s the same paragraph cites

- Severity: low
- Aspect: Documentation truth (arithmetic in a measurement paragraph)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1176-1188`
- Effective: yes in both trees
- What is wrong: the paragraph gives `execution_time_ms` 8704 and a front of 1130 ms, then "**~1.1 s front, ~2.2 s cross-region database, 3.4 s Lazywait, ~0.4 s everything else**". 1.1 + 2.2 + 3.4 + 0.4 = 7.1 s, 1.6 s short of 8.7 s. From the timing line two paragraphs above (`place_ms` 1291, `reread_span_ms` 210, `sync_span_ms` 6073 of which Lazywait 3.38 s) the non-front, non-Lazywait remainder is 8704 - 1130 - 3380 = 4194 ms, not 2.6 s. The document spends many paragraphs retracting unquantified inferences, so a four-term decomposition that does not add up is the same defect.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:1173-1177` and `:1186-1188`; the sum above.
- How to reproduce or confirm: add the four figures; compare with line 1176.
- Impact: low; it points optimisation effort at the wrong terms if taken literally.
- Confidence: confirmed for the arithmetic; the intended baseline (perhaps the 5.84 s order-row-to-synced span) is unknown.
- Suggested fix: state the baseline each term is a share of, or drop the sentence.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1203-1206`.

### F-DOC-12-026 Two Production figures for the same RPC are left unreconciled (216 ms mean against 1.3 s database-side time)

- Severity: low
- Aspect: Documentation truth, measurements
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:606-607` against `:674` and `:1127-1129`
- Effective: yes in both trees
- What is wrong: line 606-607 concludes that "Production's 216 ms mean for the same call is therefore transport, not logic" (the call takes 1.7 ms locally). Lines 674 and 1127-1129 report the gateway's own `origin_time` for `place_customer_order` as 1265, 1361, 1265 and 1273 ms, which the document defines as "how long the database itself took, excluding the client". The second set contradicts the conclusion of the first (database-side time is two orders of magnitude above the local figure) and is not discussed against it. The samples differ (a mean over many calls against single cold orders), so this may reconcile, but the document asserts the conclusion rather than the reconciliation.
- Evidence: the quoted lines.
- How to reproduce or confirm: Phase 7 only (gateway logs). Unknown by static reading.
- Impact: low; it weakens the "transport, not logic" argument that justified the region pin.
- Confidence: suspected; what would settle it is the per-request `origin_time` distribution for this RPC.
- Suggested fix: add one sentence reconciling the two figures, or retract the "therefore".
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:624-625`, `:692`, `:1145-1147`.

### F-DOC-12-027 The per-customer order limits and the phone-verified rule are stated as cash-only; the premise that made that safe is no longer in the document

- Severity: info
- Aspect: Authorization and abuse limits (cross-reference to the payments packages)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:41-59`; `supabase/migrations/20261005…_server_input_bounds.sql:57-69`
- Effective: yes (the scope is as described)
- What is wrong: nothing in the document is false. It says "These cover cash orders only: the online checkout-session path does not go through `place_customer_order`." The migration header explains why that was acceptable: "Online payment is disabled today, so neither is reachable." The document does not repeat that premise, and §6a says the card path is the app's path once the payment functions are deployed. I found no phone-verified check or open-order limit in `begin_checkout_session` or `payment-initiate` in the pinned tree (searched `phone_verified` and `order_limit_open` across the migrations and the payment functions; the only hits are the files above and `export_my_data_payments`). Whether card orders are bounded some other way, and whether online payment is on, are for the payments audit and Phase 7.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:58-59`; migration lines 60-67.
- How to reproduce or confirm: the two greps in the previous bullet.
- Impact: unknown until the payments packages are read; recorded so it is not lost.
- Confidence: suspected
- Suggested fix: none for this document beyond restating the premise; the question is for the payment packages.
- Live step implied: none.
- Fixed since the pinned commit: not applicable. The statement is unchanged at current `docs/ORDER_CONFIRMATION_FLOW.md:64`.
- Consolidation note: the premise the migration relied on ("Online payment is disabled today") is contradicted by `docs/OWNER_ACTIONS.md` current line 4358 (read 2026-11-24: `online_payment_enabled` TRUE, 19 paid online orders). If that is live, the question whether card orders are bounded by the per-customer limits is open and belongs to the payments packages; it is passed to the orchestrator for that reason.

### F-DOC-12-028 Code comment drift found while verifying the receipt-polling claims: `ordersRefresh.ts` still says the sync timeout is 5 s

- Severity: info
- Aspect: Truth of comments (belongs to the mobile orders package; recorded here because this document's lines 425-433 are what it contradicts)
- Where: `apps/mobile/src/features/orders/ordersRefresh.ts:26`
- Effective: yes in both trees
- What is wrong: the comment reads "`order-intake` stops waiting for the POS after SYNC_TIMEOUT_MS (5 s)". The constant is `11_000` (`supabase/functions/order-intake/index.ts:133`) and this document, at lines 391-433, records that the 5 s cut was reverted on 2026-08-28. The document is right; the comment is stale.
- Evidence: `ordersRefresh.ts:26` and `order-intake/index.ts:133`: `const SYNC_TIMEOUT_MS = 11_000;`.
- How to reproduce or confirm: the two greps.
- Impact: none beyond confusion.
- Confidence: confirmed
- Suggested fix: update the comment (a separate change; the audit does not edit code).
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-12-029 Two small imprecisions: the review-prompt gate, and the "verbatim" order number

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
