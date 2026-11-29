# Findings, mutation run mutC (M077 to M114)

Eighteen of 38 mutants survived the expected suites and the whole 106-suite run. Each is a test gap, not a product defect: the unmutated functions and policies are correct as written. Common cause: no suite exercises `adjust_loyalty_points`, `upsert_integration_settings`, `caller_can_read_order`, or the cross-customer read of order lines, addresses, refunds and payment records. The kills in this slice that rest on policy text rather than behaviour (M097, M098, M103, M110, M111 killed by assertions on the deparsed policy expression) are noted in the table.

### F-DYN-mutC-001

- Severity: medium
- Aspect: test coverage / Money path
- Where: supabase/migrations/20260707120900_loyalty_audit.sql:330 (adjust_loyalty_points), mutant M077
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, adjust_loyalty_points sign flip. Admin balance adjustment applies `balance - delta` instead of `balance + delta`; no suite calls the function and checks the resulting balance or ledger row.
- Evidence: change `coalesce(v_old, 0) + coalesce(p_delta, 0)` -> `coalesce(v_old, 0) - coalesce(p_delta, 0)` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Money-path arithmetic.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: Call as an admin with +50 on a balance of 100 and -30 afterwards; assert the profile balance (150, then 120) and the `adjustment` ledger rows (points, balance_after). Also assert the clamp at 0.
- Live step implied: none (local test change only)

### F-DYN-mutC-002

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable (authenticated can execute)
- Where: supabase/migrations/20260707120900_loyalty_audit.sql:320 (adjust_loyalty_points), mutant M078
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, adjust_loyalty_points admin check removed. With `if false` any authenticated caller can add or remove loyalty points for any customer; no suite calls it as a non-admin.
- Evidence: change `if not public.is_admin() then` -> `if false then` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As a customer and as an accountant call it and assert SQLSTATE 42501 and an unchanged balance; as an admin assert success.
- Live step implied: none (local test change only)

### F-DYN-mutC-003

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable
- Where: supabase/migrations/20260707120900_loyalty_audit.sql:320 (adjust_loyalty_points), mutant M079
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, adjust_loyalty_points admin check inverted. With the check inverted admins are refused and everybody else may adjust points; nothing exercises the function at all.
- Evidence: change `if not public.is_admin() then` -> `if public.is_admin() then` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: Same pair of cases as M078: the admin success path alone kills this one.
- Live step implied: none (local test change only)

### F-DYN-mutC-004

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable
- Where: supabase/migrations/20260707120900_loyalty_audit.sql:320 (adjust_loyalty_points), mutant M080
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, adjust_loyalty_points widened to is_staff. An accountant (is_staff, not is_admin) could adjust points; no suite tests the role boundary.
- Evidence: change `if not public.is_admin() then` -> `if not public.is_staff() then` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: Call as an accountant at AAL2 and assert 42501.
- Live step implied: none (local test change only)

### F-DYN-mutC-005

- Severity: low
- Aspect: test coverage / Access gate, authenticated-only
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:916 (preview_loyalty_points), mutant M082
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, preview_loyalty_points null-caller guard removed. `anon` has no EXECUTE on the function, so the guard is defence in depth and the mutant is only reachable by a caller who bypasses the grant; no suite calls the function with `auth.uid()` null.
- Evidence: change `if v_customer is null then` -> `if false then` applied to a clone of the chain template and verified installed; expected suites (loyalty_item_exclusion_test.sql, loyalty_multipliers_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: Call it with no `request.jwt.claims` set and assert SQLSTATE 28000; or assert the anon EXECUTE revoke and the guard together.
- Live step implied: none (local test change only)

### F-DYN-mutC-006

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable (authenticated can execute, SECURITY DEFINER)
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:96 (caller_can_read_order), mutant M094
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, caller_can_read_order returns for any order. With `true` any caller can read any order and, through order_items_select and order_item_modifiers_select, any order line; no suite reads another customer order through these policies.
- Evidence: change `o.customer_id = auth.uid() or public.is_staff()` -> `true` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As customer A select order_items and order_item_modifiers rows belonging to customer B and assert zero rows; call `caller_can_read_order` for another customer order and assert false.
- Live step implied: none (local test change only)

### F-DYN-mutC-007

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:96 (caller_can_read_order), mutant M095
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, caller_can_read_order ownership test widened to `customer_id is not null`. Any signed-in customer can read every customer order line.
- Evidence: change `o.customer_id = auth.uid()` -> `o.customer_id is not null` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: Same cross-customer assertions as M094.
- Live step implied: none (local test change only)

### F-DYN-mutC-008

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:96 (caller_can_read_order), mutant M096
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, caller_can_read_order `or` changed to `and`. Owners (non-staff) would lose access to their own order lines; staff-only reads would stay; no suite checks an owner reading the lines of their own order through the policy.
- Evidence: change `o.customer_id = auth.uid() or public.is_staff()` -> `o.customer_id = auth.uid() and public.is_staff()` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As a customer assert the own order_items and modifiers are visible (count greater than 0) and that the function returns true for the own order and false for another.
- Live step implied: none (local test change only)

### F-DYN-mutC-009

- Severity: low
- Aspect: test coverage / Access gate, near-equivalent
- Where: supabase/migrations/20260707120500_orders.sql:122 (orders_admin_update), mutant M099
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, orders_admin_update USING true. USING no longer restricts, but WITH CHECK (`is_admin()`) still rejects a non-admin write, so the observable difference is an error instead of zero rows; no suite pins the USING clause.
- Evidence: change `public.is_admin()` -> `true` applied to a clone of the chain template and verified installed; expected suites (pos_resend_refund_guards_test.sql, order_confirmation_state_machine_test.sql, cancelled_orders_guard_test.sql, order_read_contracts_test.sql, server_input_bounds_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; near-equivalent mutant, effect differs only as error versus zero rows.
- Suggested fix: add a test that kills it: Assert the policy text (as rls_initplan_live_board_order_year_test does for the select policies) or assert that a customer UPDATE of an order changes 0 rows without error.
- Live step implied: none (local test change only)

### F-DYN-mutC-010

- Severity: low
- Aspect: test coverage / Access gate, near-equivalent
- Where: supabase/migrations/20260707120500_orders.sql:122 (orders_admin_update), mutant M100
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, orders_admin_update USING is_staff(). An accountant passes USING but fails WITH CHECK, so writes are still refused; same gap as M099.
- Evidence: change `public.is_admin()` -> `public.is_staff()` applied to a clone of the chain template and verified installed; expected suites (pos_resend_refund_guards_test.sql, order_confirmation_state_machine_test.sql, cancelled_orders_guard_test.sql, order_read_contracts_test.sql, server_input_bounds_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; near-equivalent mutant, effect differs only as error versus zero rows.
- Suggested fix: add a test that kills it: As an accountant UPDATE an order and assert it is refused; assert the policy text.
- Live step implied: none (local test change only)

### F-DYN-mutC-011

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable table
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:109 (order_items_select), mutant M101
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, order_items_select USING true. Any authenticated customer can read all order lines; no suite performs a cross-customer read of order_items.
- Evidence: change `public.caller_can_read_order(order_items.order_id)` -> `true` applied to a clone of the chain template and verified installed; expected suites (order_item_notes_test.sql, place_order_variants_test.sql, order_modifier_contract_test.sql, order_read_contracts_test.sql, payment_records_retention_and_limits_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As customer A select order_items for B and assert zero rows; as the owner assert own rows are returned.
- Live step implied: none (local test change only)

### F-DYN-mutC-012

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable table
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:117 (order_item_modifiers_select), mutant M102
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, order_item_modifiers_select ownership check removed. Any authenticated customer can read all modifier rows; same missing cross-customer test.
- Evidence: change `and public.caller_can_read_order(oi.order_id)` -> `and true` applied to a clone of the chain template and verified installed; expected suites (order_modifier_contract_test.sql, catalog_delete_open_checkout_guard_test.sql, admin_ranged_orders_and_stats_test.sql, export_my_data_test.sql, lazywait_addon_group_import_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As customer A select order_item_modifiers for B order lines and assert zero rows.
- Live step implied: none (local test change only)

### F-DYN-mutC-013

- Severity: low
- Aspect: test coverage / Access gate, near-equivalent
- Where: supabase/migrations/20260810130000_security_performance_hardening.sql:32 (profiles_update_own_or_admin), mutant M104
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, profiles_update_own_or_admin USING widened with `or true`. A customer may target other profiles in USING, but WITH CHECK still rejects the new row; the difference is error versus zero rows and no suite pins the USING text.
- Evidence: change `or public.is_admin()` -> `or true` applied to a clone of the chain template and verified installed; expected suites (server_input_bounds_test.sql, loyalty_expiry_test.sql, loyalty_reason_no_order_number_test.sql, rls_initplan_live_board_order_year_test.sql, loyalty_earn_on_settlement_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; near-equivalent mutant, effect differs only as error versus zero rows.
- Suggested fix: add a test that kills it: As customer A UPDATE B profile and assert 0 rows or an error and that B is unchanged; assert the policy text.
- Live step implied: none (local test change only)

### F-DYN-mutC-014

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable table (authenticated has SELECT)
- Where: supabase/migrations/20260707120300_addresses.sql:45 (addresses_staff_read), mutant M106
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, addresses_staff_read USING true. Because policies combine with OR, any authenticated customer can read every customer delivery address (personal data); no suite reads another customer address as a non-staff user.
- Evidence: change `public.is_staff()` -> `true` applied to a clone of the chain template and verified installed; expected suites (checkout_session_address_fk_test.sql, address_single_default_test.sql, require_address_description_test.sql, server_input_bounds_test.sql, account_deletion_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As customer A select B addresses and assert zero rows; as an accountant at AAL2 assert all visible.
- Live step implied: none (local test change only)

### F-DYN-mutC-015

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable table
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:161 (order_refunds_staff_read), mutant M107
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, order_refunds_staff_read USING true. Any authenticated customer can list all refund rows; no suite tests that a customer sees none.
- Evidence: change `public.is_staff()` -> `true` applied to a clone of the chain template and verified installed; expected suites (refund_retry_backoff_test.sql, pos_resend_refund_guards_test.sql, order_confirmation_state_machine_test.sql, refund_cancelled_paid_orders_test.sql, cancelled_orders_guard_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As a customer select from order_refunds and assert zero rows even with their own order refunded; as staff assert visible.
- Live step implied: none (local test change only)

### F-DYN-mutC-016

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable table
- Where: supabase/migrations/20260707121300_payments_and_sync.sql:44 (payment_records_staff_read), mutant M108
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, payment_records_staff_read USING true. Any authenticated customer can read all payment records; no suite tests that a customer sees none.
- Evidence: change `public.is_staff()` -> `true` applied to a clone of the chain template and verified installed; expected suites (moyasar_begin_attempt_test.sql, payment_records_retention_and_limits_test.sql, payment_refund_visibility_test.sql, export_my_data_test.sql, loyalty_points_reservation_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As a customer select from payment_records and assert zero rows; as staff assert visible.
- Live step implied: none (local test change only)

### F-DYN-mutC-017

- Severity: low
- Aspect: test coverage / Access gate, near-equivalent
- Where: supabase/migrations/20260707120600_app_settings.sql:45 (app_settings_admin_update), mutant M113
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, app_settings_admin_update USING true. WITH CHECK (`is_admin()`) still rejects non-admin updates, so the difference is error versus zero rows; no suite pins the USING clause.
- Evidence: change `public.is_admin()` -> `true` applied to a clone of the chain template and verified installed; expected suites (loyalty_expiry_test.sql, audit_trail_test.sql, lazywait_variant_import_test.sql, loyalty_pickup_only_test.sql, server_input_bounds_test.sql) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; near-equivalent mutant, effect differs only as error versus zero rows.
- Suggested fix: add a test that kills it: As a customer UPDATE app_settings and assert it is refused and the row unchanged; assert the policy text.
- Live step implied: none (local test change only)

### F-DYN-mutC-018

- Severity: medium
- Aspect: test coverage / Access gate, customer-reachable (authenticated can execute)
- Where: supabase/migrations/20260710170000_email_integration.sql:39 (upsert_integration_settings), mutant M114
- Effective: yes, at commit 6220ee3 (effective definition per mutants.md)
- What is wrong: mutant survived, upsert_integration_settings admin check removed. With `if false` any authenticated caller can set provider, enabled flag and secret config; no suite calls the function as a non-admin (the object is named by no suite).
- Evidence: change `if not public.is_admin() then` -> `if false then` applied to a clone of the chain template and verified installed; expected suites (NONE-FOUND) and all 106 suites passed (two quarantined suites fail as on baseline). Log: mutation-mutC.log.
- How to reproduce or confirm: clone `sma_chain_template`, apply the change above, run `.github/sql-ci/run.sh`-style per-suite loop; all pass.
- Impact: a regression of this form would merge with a green SQL gate. Access boundary unguarded by tests.
- Confidence: high that the gap exists; mutation installed and verified.
- Suggested fix: add a test that kills it: As a customer and an accountant call it and assert 42501 with the row unchanged; as an admin assert success and `has_secret`.
- Live step implied: none (local test change only)
