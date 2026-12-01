# DBT-11 findings: SQL suites (Lazywait variant import, loyalty earn on settlement, snapshot path, expiry)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/lazywait_variant_import_test.sql` (1-293),
`supabase/tests/loyalty_earn_on_settlement_test.sql` (1-339),
`supabase/tests/loyalty_earn_snapshot_path_test.sql` (1-337),
`supabase/tests/loyalty_expiry_test.sql` (1-519). For context, not as part of
this package: `.github/sql-ci/harness.sql` (whole file), `.github/sql-ci/run.sh`
(150-200), `.github/sql-ci/known-failing.txt`, and the effective template
definitions of `import_lazywait_catalog`, `admin_set_order_status`,
`insert_order_from_snapshot`, `place_order`, `run_loyalty_expiry`,
`set_loyalty_expiry_next_run` and `loyalty_next_expiry_on`, read with
`pg_get_functiondef` / `prosrc`.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_11_<n>` (1 to 8), all dropped afterwards.
The template was not modified. Nothing live was read or written.

- All four suites were run as `run.sh` runs them (`psql -X -q -v
  ON_ERROR_STOP=1 -f`): all four exit 0. None is in `known-failing.txt`.
- Three one-change mutants of the functions under test were built from the
  template definitions, applied to a fresh clone each, confirmed present in
  `prosrc`, and the paired suite run:

| Mutant | Function changed                                                                                            | Suite                             | Result            |
| ------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------- |
| M1     | `admin_set_order_status`: promotion guard `and not exists (... type = 'earn')` deleted                      | `loyalty_earn_on_settlement_test` | survives (exit 0) |
| M2     | `set_loyalty_expiry_next_run`: a direct write to the date (or a null date) now sets it to null, not recomputes | `loyalty_expiry_test`             | survives (exit 0) |
| M3     | `import_lazywait_catalog`: `lazywait_price_id = null` instead of `= v_min_price_id` in step 2c               | `lazywait_variant_import_test`    | survives (exit 0) |

- `lazywait_variant_import_test.sql` was also run with both `set local
session_replication_role = replica` lines removed and the profile insert made
  an upsert: it still passes, so replica mode hides no failure today.
- Every grep relied on was first checked on a known positive: `42501` matches
  `account_deletion_manual_review_resolution_test.sql:51`;
  `import_lazywait_catalog` matches two suites;
  `where order_id = v_order.id and type = 'earn'` matches two lines of the
  effective `admin_set_order_status` body.

No critical or high findings.

### F-DBT-11-001 CASE 3b's "double-credit guard still exists" check is satisfied by the cancellation branch, so deleting the guard passes the suite

- Severity: low
- Aspect: tests
- Where: `supabase/tests/loyalty_earn_on_settlement_test.sql:149-153` (CASE 3b), `:122-128` (CASE 3 comment that defers to it); function `public.admin_set_order_status` (effective in `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql`, guard at :773, cancellation sum at :664)
- Effective: yes
- What is wrong: CASE 3b asserts `if v_src not like '%where order_id = v_order.id and type = ''earn''%'` (line 151). That exact text occurs twice in the body: in the promotion guard and in the cancellation branch's `select ... sum(points) ... where order_id = v_order.id and type = 'earn';`. Removing the guard leaves the cancellation line, so the check still passes. The CASE 3 comment says the guard "is asserted at source level in CASE 3b rather than left to look tested by this call"; it is not.
- Evidence: in the template body, `grep -n "where order_id = v_order.id and type = 'earn'"` prints lines 56 and 165 of the extracted `prosrc`. Mutant M1 (promotion `if v_earn_requested > 0 and not exists (...) then` replaced by `if v_earn_requested > 0 then`) applied to a clone, `prosrc` confirmed without `and not exists`; the suite exits 0.
- How to reproduce or confirm: clone the template, `create or replace` `admin_set_order_status` from `pg_get_functiondef` with the guard removed, run the suite with `psql -v ON_ERROR_STOP=1 -f`.
- Impact: none today, because the early return `if p_status = v_order.status then return` still prevents a second credit. If that early return is ever changed, a double credit on a repeated `delivered` would pass both CASE 3 and CASE 3b.
- Confidence: confirmed (mutant run).
- Suggested fix: anchor the pattern on the promotion block, for example require the `not exists` text together with its `select 1 from public.loyalty_transactions` prefix, and count occurrences with comments stripped.
- Live step implied: none (test-only change).

### F-DBT-11-002 The expiry suite's schedule checks are null-blind, so a trigger that loses the schedule after the first reset passes

- Severity: low
- Aspect: tests, correctness
- Where: `supabase/tests/loyalty_expiry_test.sql:172` (`if v_next <= current_date`), `:221` (`if v_next <> v_expected`), `:282` and `:285` (case 3e), `:369` (case 5); function `public.set_loyalty_expiry_next_run` (`supabase/migrations/20260909120000_loyalty_expiry.sql:182-217`)
- Effective: yes
- What is wrong: each comparison is NULL when `loyalty_expiry_next_run_on` is NULL, and the following driver call then returns `ran=false, reason=scheduled`, which the next assertion also accepts. Cases 3 and 3b check `is null` explicitly; cases 3c, 3d, 3e and 5 do not. A trigger that nulls the date on any write to it is therefore indistinguishable from the correct one.
- Evidence: mutant M2 (in the trigger, the anchor and enable clauses still recompute, but `new.loyalty_expiry_next_run_on is distinct from old...` or a null date now assigns `null`) passes the whole suite. On the mutant clone: enable, plant today, `run_loyalty_expiry()` returns `{"ran": true, ..., "next_run_on": null}`; a second call returns `{"ran": false, "reason": "scheduled", "next_run_on": null}` and the stored date stays null. The driver's own advance is an `UPDATE` of the column, so the mutant nulls it, and every later "scheduled" write is nulled too: expiry would run once and never again.
- How to reproduce or confirm: apply M2 to a clone, run the suite (exit 0), then run the four-statement probe above inside a rolled-back transaction.
- Impact: the failure direction is customer-favourable (points never expire again), but the feature would silently stop and the suite exists to pin the schedule. A regression in the other direction (a date surviving in the past) is caught by the balance checks.
- Confidence: confirmed (mutant run and probe).
- Suggested fix: assert `v_next is not null` before each comparison, or use `is distinct from` and `coalesce(v_next <= current_date, true)`.
- Live step implied: none.

### F-DBT-11-003 Several importer assertions pass when the value they check is missing, including the null POS price id the second block exists to prevent

- Severity: low
- Aspect: tests
- Where: `supabase/tests/lazywait_variant_import_test.sql:161` (`if v_txt <> 'PR_W_S'`), `:119`, `:121`, `:125`, `:129`, `:131` (`v_price <> ...`), `:135`, `:143`, `:145`, `:149`, `:151` (`if v_bool`), `:286` (`if not v_bool`); function `public.import_lazywait_catalog` (effective in `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql`, step 2c at :517)
- Effective: yes
- What is wrong: `select ... into` leaves the variable NULL when no row matches, and every listed comparison is then NULL and does not raise. Case 10 claims "products.lazywait_price_id points at a REAL price" but accepts NULL. Line 151 accepts a missing `__lw_uncategorized__` category; line 286 accepts a missing `IT_FLAT` product.
- Evidence: mutant M3 (`lazywait_price_id  = null,` in step 2c) passes the suite, exit 0, although the id-less block's own header (`:212-215`) describes a null `lazywait_price_id` reaching the POS as the defect.
- How to reproduce or confirm: apply M3 to a clone and run the suite.
- Impact: the counts at `:101-109` catch missing variants and products, so most of these are covered indirectly; the price id and the uncategorized bucket are not.
- Confidence: confirmed for line 161 (mutant run); the others by reading.
- Suggested fix: use `is distinct from` for scalar checks and `coalesce(v_bool, true)` / `is not false` for the boolean ones.
- Live step implied: none.

### F-DBT-11-004 The id-less block does not cover the mixed case F-DBM-17-002 describes, and its "untiered" control product is tiered

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/tests/lazywait_variant_import_test.sql:220-291`, comment `:275-276` and fixture `:277-283`
- Effective: yes
- What is wrong: the block tests an item whose only price row has no id. It does not test an item with one id-less row and one real row, which is the case where the importer leaves the product active with a "from" price and a null `lazywait_price_id` taken from the deactivated row (F-DBM-17-002). Its control, commented "An UNTIERED product is untouched by 4b -- it has no variants at all", is `IT_FLAT` with one price row `PR_FLAT`, which imports as one variant; so the untiered side of step 4b is never exercised.
- Evidence: probe on a clone, item with `{"price_id":null, 5 net}` and `{"price_id":"PR_MIX_B", 10 net}`: product `5.75 | active | lazywait_price_id null`; variants `Cheap 5.75 inactive`, `Big 11.50 active PR_MIX_B`. Second probe: `IT_FLAT` fixture alone gives `IT_FLAT variants|1`.
- How to reproduce or confirm: the two probes above in a rolled-back transaction as admin (`test.is_admin = true`).
- Impact: the defect in F-DBM-17-002 (a displayed price lower than any orderable tier) has no test; the comment misdescribes what the control proves.
- Confidence: confirmed.
- Suggested fix: add a mixed-row item asserting `products.price` and `lazywait_price_id` come from an active tier; give the control a product with no `lazywait_item_id` variants, or correct the comment.
- Live step implied: none for the test; the importer fix itself is F-DBM-17-002's.

### F-DBT-11-005 No suite asserts that `import_lazywait_catalog` refuses a non-admin, although `authenticated` can execute it and it deactivates the menu

- Severity: medium
- Aspect: tests, authorization
- Where: `supabase/tests/lazywait_variant_import_test.sql:39-40`, `:229-230` (both blocks run as admin only); gate in `public.import_lazywait_catalog` (`if not public.is_admin() then raise exception 'Only admins may import the Lazywait catalog' using errcode = '42501'`)
- Effective: yes
- What is wrong: the importer is granted to `authenticated` (template `information_schema.routine_privileges`: `authenticated|EXECUTE`, `service_role|EXECUTE`) and its "replace" semantics deactivate every local product the pull does not contain (`:111-114` asserts exactly that). The only thing between a signed-in customer and that write is the `is_admin()` gate, and no suite calls the function as a non-admin. The other suite that names it (`loyalty_item_exclusion_test.sql:370`) only reads its `prosrc`.
- Evidence: `grep -rln "Only admins may import" supabase/tests` finds nothing (the term `42501` itself finds suites elsewhere). Probe on a clone as `authenticated` with `test.is_admin = false`: `refused 42501`, so the gate works today. Also, `.github/sql-ci/harness.sql` defines `jwt_has_aal2()` as `select true`, so the AAL2 half of `is_admin()` is untested by any suite here.
- How to reproduce or confirm: the probe above; then delete the gate in a clone and run every suite that names the function: none fails.
- Impact: a regression that dropped or weakened the gate would let any signed-in customer deactivate the menu, and CI would stay green.
- Confidence: confirmed (gate works now; absence of a test confirmed by search with a known positive).
- Suggested fix: add a case calling the importer as `authenticated` with a customer uid and asserting SQLSTATE `42501` and an unchanged `products` count.
- Live step implied: none.

### F-DBT-11-006 The importer suite runs the import itself with triggers and foreign keys disabled, not only the fixtures

- Severity: info
- Aspect: tests
- Where: `supabase/tests/lazywait_variant_import_test.sql:25` and `:218` (`set local session_replication_role = replica;  -- skip FK/triggers for fixtures`)
- Effective: yes
- What is wrong: the setting lasts for the whole transaction, so the calls to `import_lazywait_catalog()` at `:98`, `:164`, `:174`, `:191`, `:248`, `:284` also run without the `audit_admin_action` and `updated_at` triggers on `products`, `product_variants` and `categories`, and without foreign-key checks on the importer's own writes. The comment says it is for the fixtures.
- Evidence: template triggers on those tables: `audit_admin_action`, `set_*_updated_at`. A copy of the suite with both replica lines removed and the profile insert made an upsert passes on a clone, so nothing is hidden today.
- How to reproduce or confirm: run the modified copy described above.
- Impact: a future importer change that breaks under the audit trigger or writes a dangling foreign key would pass this suite.
- Confidence: confirmed.
- Suggested fix: reset `session_replication_role` to `origin` after the fixture inserts.
- Live step implied: none.

### F-DBT-11-007 The source-parity "must not reappear" checks match only the exact historical text

- Severity: info
- Aspect: tests
- Where: `supabase/tests/loyalty_earn_snapshot_path_test.sql:315-318`, `:329-332`; `supabase/tests/loyalty_earn_on_settlement_test.sql:149-151`
- Effective: yes
- What is wrong: the negative checks look for `'%- v_redeemed + v_earned%'`, `'%, ''earn'', v_earned,%'` and their `place_order` counterparts. A credit reintroduced with any other spelling (another variable, `v_earned + ...`, a separate `update`) passes them. Each body is read with `select prosrc into ... where proname = ...` and no overload count; there is one overload of each today (template `pg_proc`).
- Evidence: the positive patterns match real statements in the template bodies (`insert_order_from_snapshot` prosrc line 98 `values (p_customer, v_order.id, 'earn_pending', v_earned, v_bal_new,`; `place_order` line 532), so they are sound; the negatives can only catch a verbatim revert.
- How to reproduce or confirm: read the patterns against the bodies.
- Impact: the behavioural cases (CASE 1 of each suite) are what actually protect both paths; the source checks add little beyond them.
- Confidence: confirmed by reading.
- Suggested fix: none required; if kept, add an overload-count assertion first.
- Live step implied: none.

### F-DBT-11-008 Three comments misdescribe their test, and two rejection checks accept any error

- Severity: low
- Aspect: truth of comments, tests
- Where: `supabase/tests/lazywait_variant_import_test.sql:172`; `supabase/tests/loyalty_expiry_test.sql:18`, `:476`, `:480-489`
- Effective: yes
- What is wrong: (a) lazywait `:172` says "Halve it and re-import" and the next line sets `vat_percentage = 0`. (b) expiry `:18` says "The one case where it MUST happen is section 4"; section 6 (`:393-412`) also requires the driver to run and zero a balance, and 3e runs it. (c) expiry `:476` and `:489` use `exception when others`, so the "5-month period" checks pass on any error, and the comment at `:480-485` that the enabled path raises `loyalty_next_expiry_on`'s own message is not asserted (no `sqlerrm` or SQLSTATE check). The disabled-path check at `:497` is correctly narrowed to `check_violation`.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines.
- Impact: small; a reader is misled about what is covered.
- Confidence: confirmed.
- Suggested fix: correct the two comments; capture `sqlerrm` in the two catch-all handlers and assert the expected message.
- Live step implied: none.
