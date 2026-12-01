# DBM-27 second read: findings

Package DBM-27, three migrations: `20260921120000_loyalty_earn_snapshot_path.sql` (296 lines), `20260922120000_orders_comp_columns_customer_grant.sql` (125 lines), `20260923120000_branch_variant_availability.sql` (622 lines). Pinned tree `fe53628`, current tree `50a2241`. All three files are byte-identical in both trees (git blob ids match the ledger, `cmp` clean).

Method: every line read from disk in order, then executed on a clone of the local chain template (dropped afterwards). The template was built from a newer tree than the pinned one, so before probing I re-created the pinned definitions of `insert_order_from_snapshot` (this package, md5 `0a3dcc0c6c6e`, 5555 chars) and `admin_set_order_status` (the 2026-09-18 loyalty_earn_on_settlement migration) in the clone. Recorded fingerprints recomputed: sha256 prefixes `ee53f298fd0c`, `05878e9c1944` and `a3440839b78c` match `docs/MIGRATIONS.md` rows 93, 96 and 97; the pre-image body md5 `da8c457bade0` (4911 chars) from the 2026-08-26 comp_order_totals migration matches the header claim in file 1.

Independence note: I did not open anything under `results/` except my two files. While probing the template database I did read a code comment in the NEWER tree (the 2026-10-19 loyalty_points_reservation migration, line 936) that cites the ids "F-DBM-04-002, F-DBM-18-001, F-DBM-27-001". That tells me the first reader or a fixer recorded something about the redemption clamp in this package. I had already derived F-DBM-27-S001 myself and reproduced it before seeing that comment. Nothing else of the first reader's content was seen.

Money-path arithmetic (PLAN 5.2), file 1, pickup order, 2 items, 100 points redeemed, 500 points held: snapshot discount 10.00, total 54.00, earn promise recorded as `earn_pending`, balance 500 - 100 = 400, redeem row `balance_after` 400 (matches the paired suite CASE 3). Delivery and coupon variants share the same function body; only the loyalty block differs from the 2026-08-26 definition, and the diff against that definition is exactly the three edits the header names (the `+ v_earned` term, the `- v_earned` term in `balance_after`, and `earn` becoming `earn_pending`).

### F-DBM-27-S001 Snapshot-path redemption is clamped after the order is written, so a spent balance becomes a free discount and a cancellation can mint points

- Severity: high
- Aspect: money path, loyalty, concurrency
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:128-129 (`v_redeemed` read from the snapshot), :136-166 (order inserted with that figure), :196-197 (`v_redeemed := least(v_redeemed, v_bal_start)` only afterwards), :206-213 (the correcting `update public.orders set loyalty_points_redeemed` runs only inside `if v_redeemed > 0`); function public.insert_order_from_snapshot. Cancellation refund reads the order column: supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:666 (`v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0));`) and :713-722 (adds it back to the balance).
- Effective: yes at the pinned commit (this is the last definition of the function in the pinned tree and the checkout-session path calls it with `'online','paid'`).
- What is wrong: the order is inserted carrying the snapshot's redemption (and its `loyalty_discount_amount`), and the debit is clamped to the live balance only afterwards, under the profile lock. When the balance was spent elsewhere between quote and payment completion, (a) the customer keeps the full loyalty discount while fewer or zero points leave the balance, and (b) when the clamp reaches 0 nothing corrects `orders.loyalty_points_redeemed`, which still carries the snapshot figure and no `redeem` ledger row exists. `admin_set_order_status` cancellation then refunds that column, crediting points that were never debited. At the pinned commit there is no reservation of points held by an open card checkout, so a customer can create the race deliberately (open a card checkout redeeming all points, spend them on a cash order, finish paying).
- Evidence: probe on the clone with the pinned bodies of both functions. Customer holds 500 points; snapshot built with 100 redeemed (`discount 10.00`, `total 54.00`); profile balance set to 0 before `insert_order_from_snapshot(..., 'online','paid', ...)`. Output: `order redeemed col=100 loyalty_discount=10.00`, `ledger redeem rows=0`, `balance after insert=0`; then admin cancel gives `balance after cancel=100`. Script: scratchpad `dbm27/clamp.sql` (rolled back).
- How to reproduce or confirm: restore the two pinned function bodies on a clone of the chain template, run the script above; the notices are the evidence quoted.
- Impact: reachable only once online card payment is enabled (frozen under CLAUDE.md section 6; the zero-total comp arm settles inline in the same call and has no practical window). Then a customer can obtain the loyalty discount without paying points, and a cancelled order re-credits points never taken. Value is bounded by the points balance and the discount on the order, but it is an exploitable double spend on the money path.
- Confidence: confirmed (executed locally against the pinned definitions).
- Suggested fix: settle the redemption under the profile lock before the order row is written, write the debited figure to the order, and refuse or record the shortfall; reserve points held by open card checkouts.
- Live step implied: a function redefinition migration (owner-approved apply), no deploy. Already written in the current tree (see next line).
- Fixed since the pinned commit: yes. Current tree: supabase/migrations/20261019120000_loyalty_points_reservation.sql:932-969 (settle first, `v_snap_redeemed`, shortfall table, reservation check at :956-957) and :1060 (no follow-up update of the order column); its own verification at :1424-1442. Whether that migration is applied in Production is unknown to me (no live reads made).

### F-DBM-27-S002 The call-centre exclusion on the tier snooze RPCs is claimed to be tested and is not

- Severity: medium
- Aspect: tests, authorization
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:564-566 (self-verification comment "the call-centre exclusion lives inside the body and is asserted by the paired SQL suite"); supabase/tests/branch_variant_availability_test.sql:283-285 (CASE 7 header) and the CASE 7 body, lines 286-313.
- Effective: yes (the missing test is present in both trees).
- What is wrong: CASE 7 only exercises a branch operator at their own branch and at another branch. No case signs in as a `call_center` user, so the stated boundary (set/clear refused for the call centre, unlike delivery pause) is pinned by nothing. The migration's own block checks only `anon` and `authenticated` EXECUTE, which cannot see it either.
- Evidence: `grep -n -i "call.cent" supabase/tests/branch_variant_availability_test.sql` returns only the comment at line 284 (positive control: the same grep finds that comment). The behaviour itself is correct today: on the clone a `call_center` profile calling `set_variant_snooze` raised `42501`.
- How to reproduce or confirm: grep as above; run `dbm27/bva.sql` (first notice `call centre set: 42501`).
- Impact: a future edit of `is_branch_operator` or of the gate could let the call centre close sizes at any branch with every test and the apply block green.
- Confidence: confirmed.
- Suggested fix: add a call-centre case (and an admin case) to CASE 7; correct the comment.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: supabase/tests/branch_variant_availability_test.sql:284 still only a comment; migration comment unchanged at :565.

### F-DBM-27-S003 A branch operator can overwrite or clear an administrator's untimed closure, and the sweeper then reopens it

- Severity: low
- Aspect: authorization, state machine
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:312-319 (upsert in `set_variant_snooze`), :348-352 (`clear_variant_snooze` update), :367-... sweeper arm at :447-455; function names public.set_variant_snooze, public.clear_variant_snooze, public.branch_availability_sweep.
- Effective: yes.
- What is wrong: an untimed closure (`is_available=false`, `snoozed_until` null) is documented as the administrator's delisting that "the sweeper must never reopen" (comment in the 2026-08-20 snooze migration). Neither RPC checks whether the existing row is untimed, and both writers stamp `source='manual'`, so admin and operator closures cannot be told apart. An operator at that branch can re-snooze it (making it timed, so the sweeper reopens it) or clear it outright. Same behaviour as the product and modifier siblings.
- Evidence: probe `dbm27/bva.sql`: admin direct insert gives `avail=f until=<NULL> source=manual`; operator `set_variant_snooze` gives `until set=t`; after backdating and sweeping `avail=t`; a second admin untimed closure is reopened by operator `clear_variant_snooze` (`avail=t`).
- How to reproduce or confirm: run the probe on a clone of the chain template.
- Impact: small, limited to staff of the same branch; an intentional admin closure (for example a recalled size) can be undone at the counter.
- Confidence: confirmed (behaviour); whether it is intended is an owner decision.
- Suggested fix: decide the rule; if admin closures must win, refuse operator writes on an untimed row or record the closer's role on the row.
- Live step implied: a migration if changed.
- Fixed since the pinned commit: no. Current tree: same file lines unchanged.

### F-DBM-27-S004 `set_variant_snooze` has no note length check, so an over-long note fails with a raw constraint error

- Severity: low
- Aspect: inputs, consistency
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:276 and :309 (note trimmed and handed to the trigger with no length test); compare supabase/migrations/20260820110500_branch_availability_rpcs.sql product RPC (`length(v_note) > 500` raising 22023).
- Effective: yes.
- What is wrong: the audit table caps `reason_note` at 500 characters, so a 501-character note makes the AFTER trigger insert fail with `23514` (`branch_availability_events_reason_note_check`) and the whole call aborts. The product RPC returns a clean `22023 The note must be 500 characters or fewer`; the modifier RPC has the same gap as this one.
- Evidence: probe: `note501: 23514 new row for relation "branch_availability_events" violates check constraint ...` against `product note501: 22023 The note must be 500 characters or fewer`.
- How to reproduce or confirm: run the probe.
- Impact: none today (the console's VariantSheet has no note field, so only a direct RPC call reaches it); the failure is atomic, nothing is half-written.
- Confidence: confirmed.
- Suggested fix: add the same 500-character check as the product RPC.
- Live step implied: a function redefinition migration if fixed.
- Fixed since the pinned commit: no. Current tree: no `length(v_note)` in the file.

### F-DBM-27-S005 The world-readable tier table exposes closure reason codes and source, against its own "nothing sensitive" comment

- Severity: low
- Aspect: data
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:99 (`grant select ... to anon, authenticated`), :104-107 (`bva_select_public ... using (true)`), :101-103 and :73-74 comments; table public.branch_variant_availability.
- Effective: yes.
- What is wrong: the grant is table-wide, so `anon` can read `reason_code` (`equipment_down`, `quality_hold`, `supplier_delay`), `source`, `changed_at` and `updated_at`, not just the open/closed flag the customer app needs. The comment says the table "carries nothing sensitive".
- Evidence: `has_column_privilege('anon','public.branch_variant_availability','reason_code','SELECT')` returned `t`, likewise for `source`; an `anon` select returned the row. The sibling product and modifier tables behave the same.
- How to reproduce or confirm: the query above on a clone.
- Impact: internal operational hints (equipment failure or quality hold at a named branch) are readable by the public. Low.
- Confidence: confirmed.
- Suggested fix: column-level grant to `anon` of `branch_id, variant_id, is_available, snoozed_until`, or a view.
- Live step implied: a migration if changed.
- Fixed since the pinned commit: no. Current tree: lines unchanged.

### F-DBM-27-S006 Self-verification in the tier migration cannot fail where it matters

- Severity: low
- Aspect: tests, migration verification
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:589-609 (check 7), :576-587 (check 6), :518-522 (check 1); supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:270-275 (check d).
- Effective: yes.
- What is wrong: check 7 is meant to stop the retention prune being reverted but is a substring test on the whole body, satisfied by a declaration or a comment: `c_retention` stays in the declaration and `rows_pruned` stays in two assignments and a comment, so deleting the entire prune block still passes. Check 6 covers `anon` only, not the other grants on the new table (`authenticated` is verified by me to hold exactly SELECT, INSERT, UPDATE, DELETE, so nothing is wrong today). Check 1 (table empty) makes the file fail on any re-apply after use. In file 1 no assertion says the redeem row's `balance_after` equals `v_bal_new`; check d only forbids one old spelling.
- Evidence: python mutation on the file's own body (`dbm27/sw_new.txt` with the prune block removed): `prune delete present in mutant: False`, `missing tokens (check 7 would report): []`.
- How to reproduce or confirm: strip lines 406-419 of the function body and evaluate the eight token tests.
- Impact: a regression in the sweeper's housekeeping would be reported as verified. No present defect.
- Confidence: confirmed (mutation); impact is latent.
- Suggested fix: assert on statement shape (the delete statement) rather than bare tokens.
- Live step implied: none for an applied migration (history); applies to future derived files.
- Fixed since the pinned commit: no. Current tree unchanged.

### F-DBM-27-S007 Comments and names that no longer match the code

- Severity: low
- Aspect: truth of comments
- Where: (a) supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:30 names `complete_checkout_session`; (b) supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:14-15 says the 2026-08-26 comp_order_totals migration added `orders.is_comped` and `comp_discount_amount`; (c) supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:66 and :106 (variable `v_anon_leak` holds the authenticated leak list); (d) supabase/migrations/20260923120000_branch_variant_availability.sql:376 redefines `branch_availability_sweep` but leaves the function comment from supabase/migrations/20260822090000_branch_availability_retention.sql:194, which names items, delivery and areas only; (e) supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:143,159 (`loyalty_awarded_at` is still stamped at creation although nothing is awarded until delivery).
- Effective: yes (comments and names; (d) is the stored function comment).
- What is wrong: (a) no function by that name exists, the caller is `finalize_checkout_session`; (b) the columns were added by `20260826090000_comp_members.sql:126,128`, and the 2026-08-26 comp_order_totals file only stamps them; (c) the label inverts the role being tested; (d) the stored description omits modifiers and tiers; (e) the column name now promises something the code defers.
- Evidence: `grep -l complete_checkout_session supabase/migrations/*.sql` returns only file 1 (positive control: the same grep for `finalize_checkout_session` returns the hardening migration, 5 hits); `grep -n is_comped supabase/migrations/20260826090000_comp_members.sql` gives `add column if not exists is_comped` at line 126; `obj_description` of the sweeper on the clone is the 2026-08-22 text.
- How to reproduce or confirm: the greps above; `select obj_description('public.branch_availability_sweep()'::regprocedure)`.
- Impact: misleads a reader tracing the checkout path or the column history; no behavioural effect. `loyalty_awarded_at` is written but never read in SQL or the app under the pinned tree (grep), so (e) is dead data.
- Confidence: confirmed.
- Suggested fix: correct the wording in documentation or in a later migration's comment; update the stored function comment.
- Live step implied: a `comment on function` statement if the stored comment is corrected.
- Fixed since the pinned commit: no. Current tree: the three files are unchanged.
