# Findings, mutation slice M001 to M038 (mutA)

Three survivors out of 38 mutants; 35 killed, 0 not applicable. Each survivor passed all five expected suites and then the whole `supabase/tests` directory (only the two quarantined suites failed, as on the unmutated template). All three are on money-path functions, so severity is medium.

### F-DYN-mutA-001

- Severity: medium
- Aspect: test coverage of the money path (mutation survivor M022)
- Where: `insert_order_from_snapshot`, the `paid_at` column expression, `supabase/migrations/…_loyalty_points_reservation.sql` line 989: `case when p_payment_status = 'paid' then now() else null end`
- Effective: yes, this is the effective definition on the chain at 6220ee3 (matches `pg_proc` in the template)
- What is wrong: changing `= 'paid'` to `<> 'paid'` leaves every SQL suite green. No suite asserts `orders.paid_at` for an order created through the snapshot path, so paid orders could get a null `paid_at` and unpaid orders a timestamp without a test failing. `paid_at` is the payment-time record used by reporting and reconciliation.
- Evidence: mutated function installed and re-read on clone `audit_muta_m022` (removed line contains `= 'paid' then now()`, added line contains `<> 'paid' then now()`); expected suites `loyalty_earn_snapshot_path_test`, `order_item_notes_test`, `checkout_session_address_fk_test`, `comp_members_test`, `moyasar_begin_attempt_test` all passed; full run of every other suite showed only the quarantined `lazywait_mapping_test` and `lazywait_sync_scheduler_test`, which fail on the unmutated template too. Details in `mutation-mutA.log` (id M022).
- How to reproduce or confirm: clone `sma_chain_template`, apply the single replacement to `insert_order_from_snapshot`, run the suites above.
- Impact: a regression that mis-stamps payment time on the checkout-session (online payment) order path would ship unnoticed. Card payments were on at the 2026-11-24 read the report records (`online_payment_enabled` true, 19 online orders paid), so this path was live and the gap applies now. *(Corrected 2026-12-01: the payment freeze this assumed was lifted on 2026-11-11, CLAUDE.md §6.)*
- Confidence: high that the mutant survives; medium on real-world impact (the column's consumers were not traced here)
- Suggested fix: in `loyalty_earn_snapshot_path_test.sql` (or a new snapshot-path suite) call `insert_order_from_snapshot` once with `p_payment_status = 'paid'` and once with `'pending'` and assert `paid_at is not null` and `paid_at is null` respectively.
- Live step implied: none

### F-DYN-mutA-002

- Severity: medium
- Aspect: test coverage of the money path (mutation survivor M024)
- Where: `insert_order_from_snapshot`, coupon redemption count, `supabase/migrations/…_loyalty_points_reservation.sql` line 1027: `set usage_count = usage_count + 1`
- Effective: yes
- What is wrong: changing `+ 1` to `+ 2` leaves every SQL suite green. The only assertions on `coupons.usage_count` in the suites (`comp_members_test.sql` cases 7 and 7b) check that the count does NOT move on a comped order, which the mutant also satisfies because the statement is not reached when the discount is zero. No suite asserts that a discounted snapshot-path order increments the count by exactly one.
- Evidence: mutated function installed and re-read on clone `audit_muta_m024`; all five expected suites passed; full run showed only the two quarantined suites failing (same as baseline). Details in `mutation-mutA.log` (id M024).
- How to reproduce or confirm: as above with `usage_count + 2`.
- Impact: a double-count (or no count) of coupon redemptions on the online-payment order path would exhaust `usage_limit` early or never, and no test would show it. Card payments were on at the 2026-11-24 read, so this path was live. *(Corrected 2026-12-01: the payment freeze this assumed was lifted on 2026-11-11, CLAUDE.md §6.)*
- Confidence: high that the mutant survives
- Suggested fix: add a case to `loyalty_earn_snapshot_path_test.sql` or `comp_members_test.sql`: read `usage_count` of a seeded coupon, call `insert_order_from_snapshot` with a snapshot carrying that coupon and a positive discount, assert the count rose by exactly 1, and that it is unchanged when the discount is 0.
- Live step implied: none

### F-DYN-mutA-003

- Severity: medium
- Aspect: test coverage of the money path, boundary (mutation survivor M036)
- Where: `validate_coupon`, minimum-order check, `supabase/migrations/…_promo_disclosure_hardening.sql` line 100: `if coalesce(p_subtotal, 0) < c.min_order_amount then`
- Effective: yes
- What is wrong: changing `<` to `<=` leaves every SQL suite green. No suite validates a coupon with a subtotal exactly equal to `min_order_amount`, so whether a cart exactly at the minimum is accepted (current behaviour) or refused is not pinned. The mutant is not equivalent: at equality the real function proceeds, the mutant answers "Order is below the coupon minimum".
- Evidence: mutated function installed and re-read on clone `audit_muta_m036`; `promo_disclosure_test.sql` and `checkout_preview_parity_test.sql` passed; full run showed only the two quarantined suites failing. Details in `mutation-mutA.log` (id M036). The sibling mutants M034, M035, M037 and M038 on the same function were killed by `promo_disclosure_test.sql`.
- How to reproduce or confirm: as above.
- Impact: an off-by-one at the coupon minimum would wrongly refuse customers who meet the minimum exactly, with no test failing. `validate_coupon` is called by both `place_order` and `compute_order_snapshot`.
- Confidence: high
- Suggested fix: in `promo_disclosure_test.sql` add three cases for a coupon with a minimum: subtotal one halala below (refused), exactly equal (accepted), above (accepted).
- Live step implied: none
