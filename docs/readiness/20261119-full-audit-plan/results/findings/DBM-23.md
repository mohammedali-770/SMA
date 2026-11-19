# DBM-23 findings

Package: `supabase/migrations/20260908120000_loyalty_item_exclusion.sql` (1-1038)
and `supabase/migrations/20260909120000_loyalty_expiry.sql` (1-384), both read in
full. Execution was done on a clone of `sma_chain_template` (`audit_dbm_23_1`),
every probe inside a transaction that was rolled back, and the clone was dropped
afterwards. Scratch scripts were kept outside the repository.

No critical or high finding. The worked orders §5.2 asks for are recorded in
`results/notes/schema-state/DBM-23.md`; every one matched the hand arithmetic.

### F-DBM-23-001 The online-order snapshot skips modifier availability and the product snooze expiry that place_order enforces

- Severity: medium
- Aspect: correctness, money path, order lifecycle, duplicate rules (parity)
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:694-701 and 751-767 (`public.compute_order_snapshot`), compared with 265-273 and 335-343 (`public.place_order`); carried unchanged into the effective definition, supabase/migrations/20260924120000_place_order_variant_availability.sql (`compute_order_snapshot`); reached through `public.begin_checkout_session` and `public.preview_loyalty_points` (20260908120000:920)
- Effective: yes (this file's body is superseded, but the effective 20260924120000 body has the same gap, measured on the local chain)
- What is wrong: `place_order` refuses a line whose modifier is closed at the branch (`branch_modifier_availability ... is_available = false and (bma.snoozed_until is null or bma.snoozed_until > now())`, lines 335-343) and treats a product snooze whose timer has passed as open (`and (bpa.snoozed_until is null or bpa.snoozed_until > now())`, line 270). `compute_order_snapshot` does neither: its product check at 694-701 has no `snoozed_until` clause, and its modifier loop at 751-767 has no availability check at all. The snapshot is what the online (card) checkout prices and later turns into an order through `insert_order_from_snapshot`, so the two order-creation paths disagree on what can be ordered. docs/MIGRATIONS.md:6127-6128 already says `compute_order_snapshot` "has never carried the modifier one"; it is still missing at the pinned commit.
- Evidence: on the clone with the effective definitions, branch 001, modifier "Hot" closed with no timer, product 003 closed with `snoozed_until = now() - 5 minutes`: `compute_order_snapshot(..., beef + Hot)` returned `total 32.00`; `place_order(..., beef + Hot)` raised `An option in your cart is not available at the selected branch`; `place_order(..., product 003)` returned `total 12.00`; `compute_order_snapshot(..., product 003)` raised `A product in your cart is not available at the selected branch`; `preview_loyalty_points(..., beef + Hot)` returned an estimate of 32 points. Catalog check: `select proname, prosrc ~ 'bpa.snoozed_until', prosrc ~ 'branch_modifier_availability' from pg_proc where proname in ('place_order','compute_order_snapshot')` gave `place_order|t|t` and `compute_order_snapshot|f|f`. `begin_checkout_session` and `insert_order_from_snapshot` contain no `branch_modifier_availability` reference either (query over `pg_proc.prosrc`).
- How to reproduce or confirm: clone `sma_chain_template`; insert a `branch_modifier_availability` row (`is_available = false`) for a modifier of product 001 and a `branch_product_availability` row with an expired `snoozed_until` for product 003; call both functions as above with `test.auth_uid` set.
- Impact: when card payment is on, a customer can pay for an option the branch has marked out of stock, and the kitchen receives it; the branch then has to substitute or cancel and refund. In the other direction, an item whose snooze has already ended is refused at card checkout until the sweeper runs, while cash checkout accepts it. The preview shows a points figure for a cart that cash checkout would refuse (harmless by design, since a preview never blocks). No effect while online payment is off.
- Confidence: confirmed on the local chain; whether online payment is enabled in Production today is unknown (not read).
- Suggested fix: add both availability rules to `compute_order_snapshot` in the same form as `place_order`, and add a parity test that runs the same closed-modifier and expired-snooze carts through both paths.
- Live step implied: a migration apply (money path, so the recorded hash pair moves) and owner approval under CLAUDE.md §5.

### F-DBM-23-002 Comments in both pricing functions say the comp needs no special case; this file made that false

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:420-423 (`place_order`) and 829-832 (`compute_order_snapshot`); also 727-729; all three carried into the effective bodies in 20260924120000_place_order_variant_availability.sql
- Effective: yes (the comment text is present in the effective `place_order` and `compute_order_snapshot` bodies on the local chain)
- What is wrong: lines 420-423 read "v_points_earned needs no special case either - floor(0 \* rate) is 0." This file's own header (lines 20-27) and the comment at 433-438 say the opposite: earning now comes from line prices, so `not v_is_comp` at 439 is "LOAD-BEARING". The same stale sentence is at 829-832. Separately, lines 727-729 say the snapshot's old refusal "has not bitten anyone only because begin_checkout_session refuses ... see the header of this migration"; this migration's header says nothing about that (the sentence was carried from 20260826060000:185).
- Evidence: the quoted lines; `select proname, prosrc ~ 'v_points_earned needs no' from pg_proc where proname in ('place_order','compute_order_snapshot')` on the chain clone returned `t` for both; `grep -c "v_points_earned needs no"` gives 2 in 20260924120000.
- How to reproduce or confirm: read the lines; run the query above on a chain clone.
- Impact: a maintainer who trusts the comment could remove the `not v_is_comp` guard; the `least(..., v_total)` clamp would still hold earnings at 0, so the direct effect is small, but the comment misdescribes a money-path rule.
- Confidence: confirmed.
- Suggested fix: correct the comment the next time these bodies are redefined.
- Live step implied: none beyond the next money-path migration.

### F-DBM-23-003 The file's parity check passes on a mutant that switches item exclusion off in both functions

- Severity: low
- Aspect: tests, the migration as a file
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:965-983 (do block, section (b))
- Effective: no (the block ran once at apply; it is not runtime code)
- What is wrong: section (b) counts occurrences of `v_earn_base` and `v_eligible` in each body, requires the two functions to have equal counts and each count to be at least 5. Each body has 6 `v_earn_base` and 7 `v_eligible` (one inside a comment at line 452). A change applied identically to both bodies that earns on `v_total` again (`floor(v_total * v_per_riyal)` at 455 and 863) leaves 5 and 7, so the check passes while per-item exclusion does nothing. It also reads `pg_proc` by `proname` without a schema filter, and a second overload would make the scalar sub-select raise "more than one row" before check (d) at 998-1003 could report it.
- Evidence: installed this file's two bodies with that one substitution on the clone, then ran lines 944-1038: it printed `LOYALTY ITEM EXCLUSION OK (...)`, and `select count(*) from pg_proc where prosrc ~ 'floor\(v_total \* v_per_riyal\)'` returned 2. Token counts: `sed -n '102,580p' <file> | grep -o v_earn_base | wc -l` = 6, `v_eligible` = 7 (6 outside comments).
- How to reproduce or confirm: as above, on a chain clone, inside a rolled-back transaction.
- Impact: the apply-time guard is weaker than the comment at 941-943 states. The paired suite `supabase/tests/loyalty_item_exclusion_test.sql` case 2 (expects 32 points for beef + cola) would fail on that mutant, and that suite passed in the Phase 0 run, so coverage exists elsewhere.
- Confidence: confirmed.
- Suggested fix: in future money-path migrations, assert the earning statement itself (comments stripped) rather than token counts, and check overload cardinality first.
- Live step implied: none.

### F-DBM-23-004 Expiry dates use the UTC date, so enabling on the anchor day in Riyadh can expire balances within hours

- Severity: low
- Aspect: money and time, truth of comments
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:205-209 (`set_loyalty_expiry_next_run`), 254-256 and 288-290 (`run_loyalty_expiry`), 264, 307-311 (cron `20 0 * * *`); header claim at 19-24
- Effective: yes (only definitions; the cron job is defined only here)
- What is wrong: the schedule is computed from `current_date`, which is the database session date (UTC on the chain clone: `current_date` 2026-11-19 at 12:03 UTC), and the job runs at 00:20 UTC, which is 03:20 in Riyadh. The header promises the date is "always computed STRICTLY in the future" and that turning expiry on "does not wipe everybody on the spot". That holds for the UTC date only. An administrator in Riyadh who enables expiry (or changes the anchor) between 00:00 and 03:00 Riyadh time on the anchor date is still on the previous UTC date, so the trigger schedules the reset for "tomorrow" in UTC, which is today in Riyadh, and the job runs about 20 minutes to 3 hours 20 minutes later. The customer is shown `loyalty_expiry_next_run_on` (read by apps/mobile/src/features/profile/loyaltyExpiry.ts) as a date that has already begun locally. Points earned between 00:00 and 03:20 Riyadh on a reset day are also wiped as part of "the day before".
- Evidence: `loyalty_next_expiry_on(date '2026-12-31', 1, 1, 12)` returned `2027-01-01` on the clone; enabling at 22:30 UTC on 31 December (01:30 on 1 January in Riyadh) therefore schedules 1 January, and the job fires at 00:20 UTC on 1 January.
- How to reproduce or confirm: on a chain clone, `set timezone = 'UTC'`, enable expiry, and read `loyalty_expiry_next_run_on`; compare with the Riyadh calendar date of the same instant.
- Impact: only after expiry is switched on (it is off and, per CLAUDE.md §8 row 84 notes, not lawful to enable yet). A customer could lose a balance with less notice than the displayed date implies. Small window, once a cycle.
- Confidence: confirmed for the arithmetic; Production's database time zone was not read (assumed UTC, the Supabase default).
- Suggested fix: compute the schedule from `(now() at time zone 'Asia/Riyadh')::date`, and state in the terms which local time the reset happens at.
- Live step implied: a migration apply, under owner approval.

### F-DBM-23-005 This file's place_order credited earned points to the spendable balance at order creation

- Severity: info
- Aspect: money path, loyalty
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:491 (`loyalty_awarded_at`), 561-576 (balance update and `earn` ledger row) in `public.place_order`
- Effective: no (replaced by 20260918120000_loyalty_earn_on_settlement.sql, which writes `earn_pending` and promotes on delivery; the effective body comes from 20260924120000)
- What is wrong: `update public.profiles set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)` and `insert ... 'earn', v_points_earned` run at order creation, before the order is paid or delivered, so an unpaid or later-cancelled order minted spendable points. This is the defect recorded as audit finding 1.1 in CLAUDE.md §8 (row 92) and carried from 20260907120000.
- Evidence: the quoted lines; executed on the clone with this file's body installed: a pickup order redeeming 50 points left the balance at 478 from 500, with ledger rows `redeem -50 / 450` and `earn 28 / 478`, written at creation.
- How to reproduce or confirm: install lines 87-580 on a chain clone inside a transaction and call `place_order` as a customer.
- Impact: none today. Per CLAUDE.md §8 this body was live from 2026-09-09 06:20 UTC until 20260910120000 replaced it at 07:14 UTC the same day, and the same rule continued in that file's body until 2026-09-14 07:10 UTC; CLAUDE.md records 0 `earn_pending` rows and no rewrite of existing rows when the fix applied, so any points minted in that window remain as `earn` rows. Whether any cancelled order in that window kept its points is unknown (would need a read-only aggregate on Production).
- Confidence: confirmed for the code; the Production consequence is unknown.
- Suggested fix: none to this file. If wanted, a read-only aggregate of `earn` rows on orders cancelled between those two dates would settle the consequence.
- Live step implied: optional read-only Production aggregate (§7.2).

### F-DBM-23-006 Minor hardening gaps in the expiry file

- Severity: info
- Aspect: authorization, the migration as a file
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:118-127 and 182-185 (no `set search_path` at creation), 363-367 (check (d)), 324-325 and 359 (catalog lookups by name)
- Effective: yes (the client EXECUTE grants below are still in effect on the local chain; the `search_path` gap was closed by 20260919120000_security_audit_db_hardening.sql:215-216)
- What is wrong: `loyalty_next_expiry_on` and the trigger function were created without a pinned `search_path` (fixed later). Both keep the default EXECUTE grant to `anon` and `authenticated` (measured: `=X anon=X authenticated=X service_role=X`); this is harmless (one is pure date arithmetic, the other can only run as a trigger) but it is not least privilege. Self-verification (d) asserts that `authenticated` cannot execute `run_loyalty_expiry()` but not `anon`; the revoke at line 299 does name `anon`, and the clone measured `anon` false, so the outcome is right but the check could not have caught its absence (the CLAUDE.md row 85 pattern). Check (a) reads the constraint by name without a table filter.
- Evidence: `select proname, array_to_string(proacl,' ') from pg_proc where proname in (...)` on the clone; `has_function_privilege('anon','public.run_loyalty_expiry()','execute')` = false.
- How to reproduce or confirm: the queries above on a chain clone.
- Impact: none measurable.
- Confidence: confirmed.
- Suggested fix: revoke client EXECUTE on the two helpers in a later hardening migration; assert both client roles in future verification blocks.
- Live step implied: none required.

### F-DBM-23-007 Points redeemed before a reset come back in full when the order is cancelled after it

- Severity: low
- Aspect: money path, loyalty, state machines
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:270-283 (`run_loyalty_expiry` expires only `profiles.loyalty_points`); interacts with the effective `public.admin_set_order_status` (cancellation refund of `loyalty_points_redeemed`)
- Effective: yes (both functions as on the local chain)
- What is wrong: the reset expires the balance held on the profile at that moment. Points already spent on an open order are not on the profile, so they are not expired; if that order is cancelled after the reset, `admin_set_order_status` restores the redeemed points as an `adjustment` row and they survive the reset. The same holds for `earn_pending` points promoted on delivery after the reset. The header (lines 10-38) does not mention either case.
- Evidence: on the clone: customer with 300 points places a pickup order redeeming 300 (balance 0); expiry enabled and a due date forced (trigger disabled for that one update); `run_loyalty_expiry()` returned `customers_expired 0, points_expired 0`; then `admin_set_order_status(order, 'cancelled')` as admin left the balance at 300, ledger `redeem -300 / 0`, `earn_pending 2 / 0`, `adjustment 300 / 300`.
- How to reproduce or confirm: as above, on a chain clone, in a rolled-back transaction, with `test.auth_uid`, `test.is_admin` and `test.is_staff` set as the suites do.
- Impact: only after expiry is switched on, and only for orders open across the reset that staff then cancel. Small amounts; a customer cannot cancel by themselves. It is a business-rule question as much as a defect.
- Confidence: confirmed on the local chain.
- Suggested fix: decide the rule (refund as points that then expire at once, or keep the current behaviour) and record it in docs/LOYALTY.md; if the former, the cancellation refund should check whether a reset has passed since the order was placed.
- Live step implied: an owner decision; a migration apply if the rule changes.
