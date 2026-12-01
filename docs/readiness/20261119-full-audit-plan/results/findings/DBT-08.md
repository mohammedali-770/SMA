# DBT-08 findings: SQL test suites (export_my_data, health card size coverage, Lazywait add-on import)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/export_my_data_test.sql` (1-300, 301-600,
601-920), `supabase/tests/health_card_variant_coverage_test.sql` (1-287),
`supabase/tests/lazywait_addon_group_import_test.sql` (1-281).

For context, not as part of this package: the effective bodies of
`export_my_data()`, `operations_alerts_derive_pre_stranded(jsonb,jsonb)` and
`import_lazywait_addon_groups()`, dumped with `pg_get_functiondef` from a clone
of `sma_chain_template` (351 and 187 lines read in full; of the 358-line
alert function, its `branch_availability` arm, lines 195-235);
`supabase/migrations/20261014…_export_my_data_payments.sql` (132-142, 273,
376-379); `.github/sql-ci/bootstrap.sql` (189-229, `auth.uid()`);
`.github/sql-ci/run.sh` (43-61, 150-185); `.github/sql-ci/known-failing.txt`
(none of the three suites is quarantined);
`supabase/tests/branch_availability_health_card_test.sql` (255-275, to check the
cross-reference at line 18 of the health suite, which is accurate).

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_08_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All three suites were run as `run.sh` runs them (`psql -X -q -v
ON_ERROR_STOP=1 -f <suite>`): all three exit 0 and print every case notice.
- Mutation testing: each mutant is the effective function body with one textual
  substitution (asserted to match exactly once), applied to a fresh clone, then
  the suite run.
  - `export_my_data`: 9 mutants, 3 killed, 6 survived (F-DBT-08-001, -002).
  - `operations_alerts_derive_pre_stranded`: 1 mutant, survived this suite,
    killed by two sibling suites (F-DBT-08-004).
  - `import_lazywait_addon_groups`: 5 mutants, 2 killed, 3 survived
    (F-DBT-08-005, -006).

Grants checked on the clone: `export_my_data` EXECUTE to `authenticated` and
`service_role` only; `import_lazywait_addon_groups` EXECUTE to `service_role`
only. The harness's `auth.uid()` maps an empty `request.jwt.claim.sub` to NULL
(`bootstrap.sql:193-197`, and a `test.auth_uid` override first), which is what
case 3b of the export suite relies on; that is a harness difference to record
under `SQH-01`, not a defect in this package.

### F-DBT-08-001 Export suite never tests that the four original collections come back as [] when empty

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/export_my_data_test.sql:18-19, :194-202, :899-917; object `public.export_my_data()`
- Effective: yes
- What is wrong: Property 6 ("empty collections come back as [] rather than null") is asserted only for `payments`, `checkouts` and `refunds` (Carol, line 903). Case 6 checks `orders`, `saved_addresses`, `loyalty_history` and `notification_devices` only for Alice, who has one row in each by then, and its comment says the opposite of what the fixture does.
- Evidence: `export_my_data_test.sql:194-196` "Alice now has an order, so the empty-case check moves to a collection she has none of", but Alice has an address (:66-69), a push device (:71-74), a loyalty row (:76-80) and an order (:85-106) before line 113. Mutants removing `coalesce(…, '[]'::jsonb)` around `saved_addresses` (M1) or `orders` (M6) leave the suite at exit 0; for a customer with no rows the mutated function returns `null` for that key (checked with a direct call on the clone: `null|[]` and `[]|null`).
- How to reproduce or confirm: clone the template; replace `'saved_addresses', coalesce((` with `'saved_addresses', (` and the matching `), '[]'::jsonb),` with `),` in the dumped body; apply; run the suite: exit 0.
- Impact: a regression that returns `null` for an empty collection would pass CI and could crash a client that maps over it (the suite's own stated concern). No data exposure.
- Confidence: confirmed by mutation.
- Suggested fix: in the Carol case, assert all seven collections are `[]`, and correct the comment at lines 194-196.
- Live step implied: none.

### F-DBT-08-002 Several export assertions compare with <> and pass silently when the value is missing

- Severity: low
- Aspect: tests
- Where: supabase/tests/export_my_data_test.sql:120, :123, :147, :150-151, :174
- Effective: yes
- What is wrong: These checks use `<>` against a value that can be SQL NULL, so a missing or renamed key makes the comparison NULL and the `raise` is skipped (§3.2, `NULL <> 'x'`). Case 1b's comment says it asserts that the amount reconciles, "not merely that a key exists", but a NULL add-on price passes it.
- Evidence: `:120` `if v #>> '{account,name}' <> 'Alice Test'`; `:123` `(…loyalty_points_balance)::int <> 250`; `:150-151` `unit_price + price <> line_total`; `:174` `->> 'order_updates_enabled' <> 'true'`. Mutants that all survive (exit 0): M2 `'price', m.price` → `'price', null::numeric`; M3 the push-device subquery `where false` (no devices exported); M4 key `'name'` renamed `'full_name'`; M7 `'loyalty_points_balance'` set to `null::int`.
- How to reproduce or confirm: as in F-DBT-08-001, one substitution per mutant, then run the suite.
- Impact: the export could drop the customer's name, balance, add-on prices or notification preferences (properties 1, 1b and 4) without CI noticing. The access-portability response would then be incomplete. No cross-account exposure: the isolation checks (case 2, 8, 9, 14) use content searches and `is distinct from`, and held under every mutant.
- Confidence: confirmed by mutation.
- Suggested fix: use `is distinct from` throughout cases 1-6, as cases 8-16 already do.
- Live step implied: none.

### F-DBT-08-003 An order's delivered_to exports the whole address row, and no case covers it

- Severity: info
- Aspect: data, tests, duplicate rules
- Where: supabase/migrations/20261014…_export_my_data_payments.sql:273 (`'delivered_to', o.address_snapshot`) and :376-379 (`deliver_to` with `- 'id' - 'customer_id'`); supabase/tests/export_my_data_test.sql:40-43, :88-96, :304-333
- Effective: yes
- What is wrong: The same address snapshot (built by `to_jsonb(v_address)` in `place_order` and `compute_order_snapshot`) is exported two ways: a checkout strips `id` and `customer_id`, an order's `delivered_to` exports every column. The migration header states this is deliberate (`:137-140` "an ORDER's `delivered_to` … still carries both ids: it is left byte-identical on purpose, and both ids are the caller's own"). The suite's property 15 tests only the checkout half, and every fixture order is `pickup` with no address, so `delivered_to` is never exercised.
- Evidence: on a clone, a delivery order whose `address_snapshot` is `to_jsonb` of the caller's address gives `delivered_to` keys `{created_at,customer_id,description,id,is_default,label,latitude,longitude,national_short_address,updated_at}`.
- How to reproduce or confirm: insert an address and a delivery order with that snapshot for a fresh user, call `export_my_data()` as that user, list the keys of `orders[0].delivered_to`.
- Impact: none across accounts; both ids are the caller's own. The two copies of the rule disagree, and nothing would notice if `delivered_to` changed.
- Confidence: confirmed.
- Suggested fix: add a delivery order to the fixture and pin `delivered_to`'s keys, whichever shape the owner wants.
- Live step implied: none.

### F-DBT-08-004 Health suite case C cannot detect a second fingerprint, which is the thing it claims to test

- Severity: low
- Aspect: tests
- Where: supabase/tests/health_card_variant_coverage_test.sql:48-51 (`pg_temp.hv_cond`), :153-171
- Effective: yes
- What is wrong: `hv_cond()` returns only a condition whose fingerprint is already `branch_availability:health`, so line 169 (`v_cond->>'fingerprint' <> 'branch_availability:health'`) can never be true. If escalation opened a different fingerprint, `v_cond` would be NULL and lines 165 and 169 both compare NULL with `<>` and stay silent.
- Evidence: mutant H1 changes the effective `operations_alerts_derive_pre_stranded` so the failing state emits `branch_availability:stalled`; a direct call then returns `branch_availability:stalled|restores_stalled`, and this suite still prints `CASE C escalation on one fingerprint … OK` and exits 0. The same mutant is killed by `branch_availability_health_card_test.sql:164` ("expected a CRITICAL restores_stalled condition, got <NULL>") and `platform_rollup_suppression_test.sql:227`.
- How to reproduce or confirm: clone; apply the dumped function with `'fingerprint', 'branch_availability:health',` replaced by a `case when v_state = 'failing' then 'branch_availability:stalled' else 'branch_availability:health' end`; run the suite.
- Impact: small, because two other suites cover the behaviour; this case gives false assurance on its own.
- Confidence: confirmed by mutation.
- Suggested fix: in case C, assert `v_cond is not null` first, and count conditions whose `subsystem` is `branch_availability` (expect exactly one) instead of filtering by the fingerprint under test.
- Live step implied: none.

### F-DBT-08-005 Lazywait add-on import suite accepts any VAT gross-up above the net price

- Severity: medium
- Aspect: money, tests
- Where: supabase/tests/lazywait_addon_group_import_test.sql:121-125; supabase/migrations/20260826…_import_lazywait_addon_groups.sql:178 (`v_amount := round(coalesce(v_gross, v_net * (1 + v_vat / 100.0), 0), 2)`; the same rule for products and sizes is at :452 in `import_lazywait_catalog`, not exercised by this suite)
- Effective: yes
- What is wrong: The only check of the net-to-gross rule is `if v_price <= 10 then raise`. With VAT at 15.00 (the seeded `app_settings.vat_percentage`, read on the template), the correct price for Cola is 11.50, but any value above 10 passes.
- Evidence: mutant I1 (`v_vat / 100.0` → `v_vat / 1000.0`, which prices Cola at 10.15) leaves the suite at exit 0. The stated-gross and clamp checks are exact (`:117` `<> 11.50`, `:129` `<> 0`), and mutant I6 (truncate instead of round) is killed by the gross check.
- How to reproduce or confirm: clone; apply the dumped importer with that one substitution; run the suite.
- Impact: add-on prices imported from the POS are what customers are charged for options. A wrong VAT factor in the importer would misprice every net-only add-on, and CI would stay green.
- Confidence: confirmed by mutation. Whether any other suite pins this arithmetic: none was found; `git grep import_lazywait_addon_groups` finds only this suite and the migration.
- Suggested fix: assert Cola's price is exactly `round(10 * (1 + vat/100), 2)` using the seeded rate, and add a case with a non-integer net to exercise rounding.
- Live step implied: none.

### F-DBT-08-006 Required flag, optional groups and the multi_max fallback are not tested

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/lazywait_addon_group_import_test.sql:90-96, :152-176; importer lines `v_required := v_min >= 1` and `nullif(greatest(coalesce(g.max_selection, g.multi_max, 0), 0), 0)`
- Effective: yes
- What is wrong: Case 3 uses only a group with min 1 / max 1, so it cannot tell "required when min ≥ 1" from "always required". The second group (`LW_GROUP_ORPHAN`, all limits NULL) is imported in case 7 but its `is_required` and `max_select` are never read, and no group sets only `multi_max`.
- Evidence: mutants I2 (`v_required := true`) and I5 (drop `g.multi_max` from the coalesce) both leave the suite at exit 0.
- How to reproduce or confirm: as in F-DBT-08-005.
- Impact: an importer that marked every Lazywait group required would make customers pick from optional groups before they can order, with CI green.
- Confidence: confirmed by mutation.
- Suggested fix: after case 7, assert the orphan group is not required and has a NULL `max_select`; add a group with only `multi_max` set.
- Live step implied: none.

### F-DBT-08-007 Health suite header says the pre-migration card read healthy; its own fixture would read idle

- Severity: info
- Aspect: truth of comments
- Where: supabase/tests/health_card_variant_coverage_test.sql:8-10
- Effective: yes
- What is wrong: The header says the card "would go on reporting `healthy`". Case B's fixture clears `branch_availability_runs` (line 58), and case E shows that nothing counted plus no run gives `idle`. Before the size arm, a closed size counted as nothing, so this fixture would have read `idle`. `CLAUDE.md` §8 records the measured pre-migration value as `idle`, "not even `healthy`". `healthy` is plausible only where sweep runs exist.
- Evidence: lines 8-10 and 53-61 of the suite; case E lines 255-258.
- How to reproduce or confirm: apply the definition of `operations_health_snapshot_internal` that preceded the health-card size migration to a clone and run case B's fixture. Not done here.
- Impact: none on behaviour; a reader is told a slightly different failure mode.
- Confidence: likely; settled by the reproduction above.
- Suggested fix: say "`idle` (or `healthy` once a sweep run exists)".
- Live step implied: none.

### F-DBT-08-008 Import suite case 10 claims the guard covers a partial cache; it covers only an item-less one

- Severity: low
- Aspect: truth of comments, failure
- Where: supabase/tests/lazywait_addon_group_import_test.sql:250-256; supabase/migrations/20260826…_import_lazywait_addon_groups.sql:246 (`if exists (select 1 from public.lazywait_catalog_items where entity_type = 'item') then`)
- Effective: yes
- What is wrong: The comment says "an empty or partial cache would otherwise strip every option from the menu" and presents the guard as the defence. The guard tests only that at least one item exists. A cache that holds some items but not others still detaches every Lazywait group from the products whose items are missing. The case tests only the empty case.
- Evidence: the guard text quoted above; the detach `delete` that follows it removes any link whose product's item no longer lists the group, including when the item row is absent.
- How to reproduce or confirm: in the suite's fixture, add a second mapped product and item, delete only that item row, re-import: that product's links are removed.
- Impact: whether this can happen depends on how the catalog pull prunes `lazywait_catalog_items` on a partial response (outside this package). The comment overstates the protection either way.
- Confidence: confirmed for the comment and the guard's scope, from reading; the partial-pull path itself is unknown here.
- Suggested fix: reword the comment to "empty", or extend the guard and add a partial-cache case; check the catalog pull's prune rule.
- Live step implied: none.

## What could not be verified

- Whether the catalog pull can leave a partial `lazywait_catalog_items` cache (F-DBT-08-008): outside this package's files.
- The pre-migration state for F-DBT-08-007 was not executed.
- `run.sh` passes a `test.dblink_conninfo`; none of these three suites reads it, so running them without it is equivalent.
