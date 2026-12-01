# DLG-05 findings

Package: `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md` (457 lines), read in full,
lines 1 to 457, in two consecutive ranges. The file in the current tree
(`50a2241`) is byte-identical to the pinned file (`cmp` reports no difference),
so no finding here has been fixed since the pinned commit. Checked against the
migrations in the pinned tree, the mobile checkout code, the effective function
bodies on a clone of `sma_chain_template` (`audit_dlg_05_1`, dropped
afterwards), and the English and Arabic text clause by clause.

No critical or high finding. Four findings: two medium, two low. The claims
checked are in `results/notes/claims/DLG-05.md`.

### F-DLG-05-001 The published v2.2 text, reproduced as current, says points are added at order placement; since 2026-09-14 they are not

- Severity: medium
- Aspect: documents (§5.8, legal promises against behaviour); loyalty
- Where: `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:58` (English) and `:101` (Arabic) inside the "byte-for-byte" copy of live `offers_loyalty_terms` v2.2 (`:38-129`); the migration that made it false is `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql`, with `20260921120000_loyalty_earn_snapshot_path.sql` for the second creation path. Objects: `place_order`, `insert_order_from_snapshot`, `admin_set_order_status`.
- Effective: yes (the migrations are the last definitions; whether live text is still v2.2 today is a Phase 7 read)
- What is wrong: The copy of the live customer terms says "Points are added when you place the order, and your balance updates immediately." Arabic: «وتُضاف النقاط عند تقديم الطلب، ويُحدَّث رصيدك فوراً.» Since 20260918120000 (applied 2026-09-14 per `CLAUDE.md` §8) a created order records an `earn_pending` ledger row and the profile balance does not move; the balance moves only when `admin_set_order_status` promotes the row on `delivered` (cash always, online only if `payment_status = 'paid'`). The document gives no warning that the sentence it reproduces has been false for ten weeks. `docs/LOYALTY.md` and `docs/OWNER_ACTIONS.md` do not record it either (no `PG-22` in either); the only places that do are `docs/readiness/20261113-card-payments-gaps.md` (PG-22) and the card-payment drafts.
- Evidence: `OFFERS_LOYALTY_TERMS_DRAFT.md:58` "Points are added when you place the order, and your balance updates immediately." Migration header, `20260918120000_loyalty_earn_on_settlement.sql:1-4`: "loyalty points stop being spendable the instant an order is CREATED. They are recorded as `earn_pending` and promoted to a real `earn` when the order is DELIVERED." Effective bodies on the chain clone: `select proname, prosrc ~ 'earn_pending'` returns `admin_set_order_status|t`, `insert_order_from_snapshot|t`, `place_order|t`; `place_order`'s body contains the comment "Earning is a promise until the order is actually collected -- see the 'earn_pending' row below." and its balance update is `set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed)`, with no earned term. The recorded md5 of the English block matches the block quoted in this file (b6a3048b2166 over 3050 bytes; Arabic ccc19e250110 over 4541), so the file is a faithful copy of what was published, and what was published is now wrong. `docs/readiness/20261113-card-payments-gaps.md` PG-22 states the live ledger had 3 `earn_pending` rows and no `earn` row since 2026-09-07 at that read.
- How to reproduce or confirm: On a clone of the chain, place a pickup order as a customer with loyalty enabled and read `profiles.loyalty_points` and `loyalty_transactions`: one `earn_pending` row, balance unchanged. Then call `admin_set_order_status(..., 'delivered')` as an admin at AAL2 and read again. The paired suite `supabase/tests/loyalty_earn_on_settlement_test.sql` asserts the same. Live state of the text: Phase 7 read of `legal_documents` (version and md5 only).
- Impact: A customer told the balance updates immediately finds nothing, and, because order status moves only when staff click it through (PG-21), may never be credited. This is a statement in a document the customer is bound by, and it is the same family as the three false statements `§1` of this file corrects. No money is lost; points have no cash value.
- Confidence: confirmed for the code and the file; the live text being unchanged is taken from `docs/readiness/20261113-card-payments-gaps.md` and `docs/OWNER_ACTIONS.md` (no v2.3 of this document anywhere in the current tree) and is unknown until Phase 7.
- Fixed since the pinned commit: no. Current tree `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:58` and `:101` are identical; no migration or document in `50a2241` publishes a later version of `offers_loyalty_terms`.
- Suggested fix: Owner decision, then a published v2.3 in both languages that says points are added once the order is delivered (or whatever settlement rule is chosen), and a banner in this file that the v2.2 sentence is superseded. Record PG-22 in `docs/LOYALTY.md` and `docs/OWNER_ACTIONS.md`, where the loyalty terms are tracked.
- Live step implied: editing `legal_documents` is a §5 live write and needs its own owner approval; a rebuild is needed for the no-JavaScript policy pages (the two-step correction described in `docs/OWNER_ACTIONS.md` §34).

### F-DLG-05-002 Sections 1 and 3 and 4 assert, as implemented behaviour, the earning timing the code no longer has, so the draft counsel is meant to reuse repeats the false sentence

- Severity: medium
- Aspect: documents (§5.8, contradictions inside one document and against code)
- Where: `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:162-172` ("Points are added when the order is completed. — CORRECTED"), `:132-135` ("a factual description of what the code actually does"), `:253-254` ("Everything below describes implemented behaviour"), `:268-269` (English draft "Points are added when your order is placed, and your balance in the app updates straight away."), `:350` (Arabic draft, same sentence).
- Effective: yes (document text; the behaviour it describes is superseded by `20260918120000` and `20260921120000`)
- What is wrong: §1 states, as the corrected truth, "**They are not.** Points are granted when the order is **created** — `place_order` writes the ledger row and updates the balance in the same transaction that inserts the order, and the online path does the same inside `insert_order_from_snapshot` immediately after payment." Both halves are false in the effective code: `place_order` and `insert_order_from_snapshot` record `earn_pending` and leave the balance alone. The draft's own banner (`:3-36`) says only §3 and §4 are superseded and that the rest is "kept for reasoning"; §1 is therefore presented as the standing explanation of why the clause was wrong, and it argues the opposite of the code. The fuller draft (§3, §4) is the text counsel is told to turn into terms (`:132-135`), and it carries the same false timing sentence, in English and Arabic.
- Evidence: `:166-168` "Points are granted when the order is **created** … the online path does the same inside `insert_order_from_snapshot` immediately after payment." `:170-172` "the whole cancellation-reversal mechanism (`20260810100000`) exists _because_ points are granted early." Counter-evidence: `docs/LOYALTY.md` (pinned) table "Order created | An `earn_pending` ledger row records the points. The balance does **not** move." and `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql`, which applies the identical deferral to `insert_order_from_snapshot` (applied 2026-09-14 per `CLAUDE.md` §8). Clone check: `insert_order_from_snapshot` body matches `earn_pending`.
- How to reproduce or confirm: read `:162-172` and `:268`, then `docs/LOYALTY.md` "How it works now" and the effective bodies named above.
- Impact: Whoever drafts v2.3 from this file, as `:132-135` invites, reproduces the false clause. A reader of §1 learns a wrong model of the system.
- Confidence: confirmed
- Fixed since the pinned commit: no. Current tree has the same lines (`cmp` identical).
- Suggested fix: Add a dated correction to §1 and the §3/§4 drafts naming `20260918120000` and `20260921120000`, and change the draft sentence to match the settlement rule the owner chooses.
- Live step implied: none for the document edit.

### F-DLG-05-003 The file contradicts its own status banner in five places, and none of its "not live yet" statements has been true since 2026-09-09

- Severity: low
- Aspect: documents (§5.8, stale text presented as current; contradictions inside one document)
- Where: `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:137-145`, `:220-233`, `:235-247`, `:447-457`; also `docs/README.md:97` (the row describing this file)
- Effective: yes (document text)
- What is wrong: The banner (`:3-36`) and §0 say v2.2 is published and live. The next paragraphs still say the live document is "now **version 2.1, effective 8 September 2026, active**" (`:139`), that "nothing in it is live until somebody puts it there" (`:144-145`), and §2 opens "None of this is live yet: four migrations are written and unapplied" (`:222`). All four loyalty migrations (`20260907120000`, `20260908120000`, `20260909120000`, `20260910120000`) are recorded applied 2026-09-09 (`CLAUDE.md` §8, ledger rows 82-85). §6 (`:447-457`) says the pickup-only terms "are due when the migration is applied" although the migration, and v2.2, are both done. The history is "kept on purpose", which is fine; but these lines are written in the present tense and sit under the banner that excludes them from the superseded set.
- Evidence: `:139` "It is now **version 2.1, effective 8 September 2026, active**." `:222` "None of this is live yet: four migrations are written and unapplied." `:451` "Publish §3 with the pickup-only lines. It is on by default, so this is due when the migration is applied". Contrast `:5-7` "`offers_loyalty_terms` v2.2 went live 2026-09-09 07:56:15 UTC". `docs/README.md:97` still describes the file as "the factual description counsel needs, and the switches that must not be flipped before it is published".
- How to reproduce or confirm: read the lines named; `CLAUDE.md` §8 table rows for the four files.
- Impact: An operator or counsel reading §2 or §6 would believe the loyalty changes are not yet in force and that terms precede a switch that already flipped. The one instruction that still matters, "do not enable expiry until §5 is resolved" (`:454`), is correct and is not harmed.
- Confidence: confirmed
- Fixed since the pinned commit: no. Same lines in the current tree.
- Suggested fix: Extend the banner to say which sections are superseded (§1 timing, §2, §3, §4, §6) and which remain current (§5 acceptance analysis, the expiry gate in §6).
- Live step implied: none.

### F-DLG-05-004 "You need at least 100 points before you can redeem" describes a balance threshold; the code applies the minimum to the points actually applied, after the order-value clamp

- Severity: low
- Aspect: legal promise against behaviour (§5.8)
- Where: `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:63` (English), `:106` (Arabic), `:286` and `:363` (drafts); code `supabase/migrations/20260910120000_loyalty_multipliers.sql:535-545` (`place_order`), and the effective `place_order` on the chain clone
- Effective: yes
- What is wrong: The terms say each point is worth 0.10 SAR "and you need at least 100 points before you can redeem". The code computes `v_loyalty_redeemed := least(v_loyalty_req, v_bal_start, floor(v_pre_loyalty / v_per_point)::int)` and then `if v_loyalty_redeemed < min_points_to_redeem then v_loyalty_redeemed := 0`. So a customer holding 500 points on an order worth less than 10.00 SAR (fewer than 100 points of value) redeems nothing, silently, with the toggle on. The statement is true as a necessary condition and omits the second one. The terms do say the whole balance is applied "up to the value of the order", which hints at the clamp without stating its consequence.
- Evidence: `:63` "you need at least 100 points before you can redeem". Clone: `place_order` body contains `floor(v_pre_loyalty / v_per_point)::int` then `if v_loyalty_redeemed < coalesce(v_settings.min_points_to_redeem, 0) then v_loyalty_redeemed := 0;`, and `regexp_count(prosrc,'min_points_to_redeem')` is 1.
- How to reproduce or confirm: on a chain clone, set a profile to 500 points, place a pickup order with a pre-loyalty total of 8.00 SAR with redemption requested, and read `loyalty_discount_amount` (expected 0).
- Impact: Small. A customer with a large balance and a small order sees no discount and no explanation.
- Confidence: confirmed by reading both bodies; the order-level run was not performed (unknown: not executed, because building a priced cart on the clone was outside this package's reading).
- Fixed since the pinned commit: no. Current migrations add a reservation clamp (`20261019120000_loyalty_points_reservation.sql`, written, not applied) but keep the minimum check; the document is unchanged.
- Suggested fix: One sentence: the points applied to an order must be at least the minimum, so small orders may not redeem.
- Live step implied: a legal-document edit would be a §5 live write.
