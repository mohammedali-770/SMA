# DBT-06 findings: SQL test suites (checkout address FK, comp members, coupon identity, push device counts)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `checkout_session_address_fk_test.sql` (1-340, 340-665),
`comp_members_test.sql` (1-310, 310-610, 610-910, 910-1114),
`coupon_code_identity_guard_test.sql` (1-65),
`customer_push_device_counts_test.sql` (1-174). For context, not as part of
this package: `.github/sql-ci/harness.sql` (1-80), `.github/sql-ci/run.sh`
(40-140), `known-failing.txt`, `supabase/seed.sql` (10-14, 25, 44, 63),
`20260801120100_checkout_session_address_fk_set_null.sql` (40-75, 220-300),
`20260810100500_coupon_code_identity_guard.sql` (1-57),
`20260810142000_staff_mfa_aal2.sql` (15-40),
`20260826110000_checkout_zero_total_idempotency.sql` (1-60),
`20260715120000_account_deletion.sql` (262-271), and the template definitions
of every function the suites call.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_06_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All four suites run green as `run.sh` runs them (`psql -X -q -v
ON_ERROR_STOP=1 -f`). None is in `known-failing.txt` (which lists
  `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`).
- Mutants were built from `pg_get_functiondef` on a clone, applied to a fresh
  clone, and the suite run:

| Mutant | Function changed                                                        | Suite                              | Result                          |
| ------ | ----------------------------------------------------------------------- | ---------------------------------- | ------------------------------- |
| M1     | `claim_comp_membership` made a no-op after case 16                      | `comp_members_test` (cases 17-18)  | case 17 passes, case 18 kills   |
| M2     | `guard_used_coupon_identity` keyed on `old.usage_count = 0`             | `coupon_code_identity_guard_test`  | survives                        |
| M3     | `guard_used_coupon_identity` without `upper(btrim())`                   | `coupon_code_identity_guard_test`  | survives (equivalent today)     |
| M4     | `guard_address_delete_live_checkout` without `cs.order_id is null`      | `checkout_session_address_fk_test` | survives (stricter, not unsafe) |
| M5     | `begin_checkout_session` replaced by the pre-fix 20260712170000:130-207 | `comp_members_test`                | killed, `FAIL 11 (LANDMINE 2)`  |
| M6     | guard status list without `'expired'`                                   | `checkout_session_address_fk_test` | killed, `CASE 5 FAILED`         |
| M7     | `customer_push_device_counts` gate `is_admin()` to `is_staff()`         | `customer_push_device_counts_test` | killed, `CASE 3 FAILED`         |
| M8     | promo count without `d.is_active`                                       | `customer_push_device_counts_test` | killed, `CASE 1 FAILED`         |

- M5 confirms the header claim at `comp_members_test.sql:24-25` ("it fails
  against the pre-fix definition"): the retry created a second session.
- Measured on the clone, so the NULL traps in `<>` comparisons on order
  columns are not real: `orders.total`, `vat_amount`, `subtotal`,
  `comp_discount_amount`, `discount_amount`, `loyalty_discount_amount`,
  `delivery_fee`, `is_comped`, `payment_status`, `lazywait_sync_state` are all
  `NOT NULL`.
- Address delete paths enumerated (search first checked on a known positive,
  `from('addresses')` matches 5 lines of `apps/mobile/src/services/api.ts`):
  the customer's PostgREST delete (`api.ts:651`) and
  `anonymize_account_data` (effective in 20260919120000, addresses at :82
  before checkout sessions at :88). No SECURITY DEFINER RPC deletes an address
  on a client's behalf, so the guard's `current_user <> 'authenticated'`
  exemption (migration :245) covers only the erasure path, as case 7 claims.

### F-DBT-06-001 Two comp-claim assertions cannot fail when the claim does not happen

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/comp_members_test.sql:887 (case 17), supabase/tests/comp_members_test.sql:1091 (case 22); function `public.claim_comp_membership`, `public.handle_new_user`, `public.mark_phone_verified`
- Effective: yes
- What is wrong: Both checks compare a possibly NULL `profile_id` with `<>`. When the claim does not bind, `profile_id` is NULL, the comparison is NULL, the `if` is not taken, and the case reports ok. Case 17 is the only test of "a signup that arrives pre-confirmed claims on insert" and has no follow-up order; case 22 is rescued by the `place_order` check at :1105.
- Evidence: `comp_members_test.sql:887` `if v_row.profile_id <> '00000000-0000-0000-0000-0000000ca006' then`; `:1091` `if v_row.profile_id <> '00000000-0000-0000-0000-0000000ca008' then`. Contrast case 16 at `:837` which first asserts `if v_row.profile_id is null then`. Mutant M1 (lines 1-879 of the suite, then `create or replace function public.claim_comp_membership(p_user_id uuid, p_phone text) returns boolean language sql as $m$ select false $m$;`, then lines 880-931) printed `NOTICE: case 17 ok — a signup that arrives pre-confirmed claims on insert` and then `ERROR: FAIL 18: a deactivated number did not bind to its account`.
- How to reproduce or confirm: clone `sma_chain_template`, build the M1 script above, run it with `psql -v ON_ERROR_STOP=1 -f`.
- Impact: today none, because case 18 exercises the same `handle_new_user` path and fails. A mutant that breaks the pre-confirmed claim only for active rows would pass the whole suite, and a comped guest would then be charged in full.
- Confidence: confirmed by execution.
- Suggested fix: use `is distinct from` in both checks, or assert `is null` first as case 16 does.
- Live step implied: none (test-only change).

### F-DBT-06-002 The coupon identity suite cannot tell an order-keyed guard from a usage_count-keyed one

- Severity: low
- Aspect: tests, money
- Where: supabase/tests/coupon_code_identity_guard_test.sql:10-13, 30-38, 41-49, 52-53; function `public.guard_used_coupon_identity` (20260810100500)
- Effective: yes
- What is wrong: The "used" coupon has `usage_count = 1` and an order; the "unused" one has `usage_count = 0` and no order. A guard that consults `usage_count` instead of `orders.coupon_code` passes every case. The migration exists because cancellation gives a usage slot back, so the state the guard must protect (an order still referencing a code whose `usage_count` has returned to 0) is exactly the one the fixture never builds. The `upper(btrim())` matching is also unexercised.
- Evidence: `coupon_code_identity_guard_test.sql:12-13` `('c0000000-…-c001', 'USED10', 'fixed', 10, true, 1), ('c0000000-…-c002', 'FREE10', 'fixed', 10, true, 0);`. Migration header `20260810100500_coupon_code_identity_guard.sql:4-5` "Cancellation returns one consumed usage slot by that snapshot." Mutant M2 (`if old.usage_count = 0 then return …`) and mutant M3 (`where o.coupon_code = old.code`) each ran lines 5-64 of the suite to the end and printed their `SURVIVED` notice. M3 is equivalent for current writers: the clone shows `CHECK ((code = upper(code)) …)` on `coupons`, and `place_order` stores `upper(trim(p_coupon_code))` (prosrc line 437).
- How to reproduce or confirm: clone the template, apply either mutant body, run the suite's lines 5-64 inside a transaction.
- Impact: a regression of the guard to a counter-based rule would ship green, letting an admin rename or delete a coupon whose orders were all cancelled and compensated, so a later cancellation would miss the coupon or decrement a reused code.
- Confidence: confirmed for the test gap; the reachability of `usage_count = 0` with a referencing order rests on the migration header's description of cancellation compensation, not re-verified here.
- Suggested fix: add a fixture coupon with `usage_count = 0` referenced by an order, and one order whose stored code differs in case or surrounding spaces.
- Live step implied: none.

### F-DBT-06-003 Some address-FK suite checks are weaker than their comments say

- Severity: info
- Aspect: tests, truth of comments
- Where: supabase/tests/checkout_session_address_fk_test.sql:138-143, 162-168 (case 1), 275-326 (case 3), 334-359 (case 4), 602-663 (case 12); function `public.guard_address_delete_live_checkout`
- Effective: yes
- What is wrong: (a) Case 1's "referenced table changed" check at :138 reads a row already filtered by `c.confrelid = 'public.addresses'::regclass` (:127), so it cannot fail. (b) Case 3 selects `order_type`, `payment_method`, `coupon_code`, `notes`, `loyalty_points` and `consumed_at` into both records but never compares them, though the comment at :309-310 presents the comparison as field-by-field. (c) No case has a `pending_payment` or `expired` session with `order_id` set, so the guard's `cs.order_id is null` clause is unexercised (mutant M4 survives; it makes the guard stricter, and the effective `finalize_checkout_session` returns the existing order when `order_id` is set, so this is not a safety hole). (d) Case 12 calls itself "the documented rollback" but drops only the trigger and FK; the documented rollback (migration :291-297) also drops the index and the function.
- Evidence: quoted lines above; M4 built by deleting `and cs.order_id is null` from `pg_get_functiondef` output (grep count 0 after the edit), suite ended `NOTICE: CASE 12 ok`.
- How to reproduce or confirm: as described, on a clone.
- Impact: none today; the uncompared columns are ones an FK `SET NULL` action cannot touch.
- Confidence: confirmed.
- Suggested fix: compare the remaining selected columns, add a session with `order_id` set, and drop the tautological check or word it as documentation.
- Live step implied: none.

### F-DBT-06-004 Comp suite grant check and JSON-key checks have narrow or NULL-tolerant predicates

- Severity: info
- Aspect: tests, authorization
- Where: supabase/tests/comp_members_test.sql:117-120 (case 2), 172 (case 3), 735 and 738 (case 14), 1036 (case 21)
- Effective: yes
- What is wrong: Case 2 counts only `INSERT`, `UPDATE`, `DELETE` client grants, so a `TRUNCATE` (which ignores RLS), `TRIGGER` or `REFERENCES` grant would pass. Cases 3, 14 and 21 cast a JSON key that, if renamed, yields NULL and makes `not (…)::boolean` or `<>` NULL, so the `if` is skipped; each is backed by a table-level check except case 3's `is_active`/`was_active` pair at :172.
- Evidence: `:120` `and privilege_type in ('INSERT','UPDATE','DELETE');`; `:172` `if not (v_res->>'is_active')::boolean or (v_res->>'was_active')::boolean then`. Measured on the clone: `comp_members` has no table grant to `anon` or `authenticated` (column SELECT on `is_active`, `profile_id` only), `comp_member_audit` has table SELECT for `authenticated` gated by policy `comp_member_audit_admin_read` (`is_admin()`), so nothing is exposed today.
- How to reproduce or confirm: `select table_name, grantee, privilege_type from information_schema.role_table_grants where table_name in ('comp_members','comp_member_audit')` on a clone.
- Impact: none today; weakens the suite against future grant or response-shape regressions.
- Confidence: confirmed.
- Suggested fix: include `TRUNCATE`, `TRIGGER`, `REFERENCES` in the grant check; use `is distinct from true` for the JSON booleans.
- Live step implied: none.

## Could not verify

- LANDMINE 1 (`comp_members_test.sql:14-19`) was not mutation-tested: building a
  `place_order` without the comp `payment_status = 'paid'` rule needs a
  hand-edit of a 24 000-character money-path body. Case 4 asserts the
  `pending` state directly and case 5 shows the unpaid counterpart is
  `awaiting_payment`.
- Whether production `push_devices_admin_select` refuses exactly the roles the
  push suite names (header :12-13) was not compared against the policy; the
  replacement's gate is `is_admin()` (clone prosrc line 11).
