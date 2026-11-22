# DBT-18 findings: SQL test suites (order integrity watchdog, item notes, modifier contract)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/order_integrity_watchdog_test.sql` (1-330,
330-629, 630-933), `supabase/tests/order_item_notes_test.sql` (1-243),
`supabase/tests/order_modifier_contract_test.sql` (1-189). For context, not as
part of this package: `.github/sql-ci/run.sh` (125-200),
`.github/sql-ci/harness.sql` (1-77), `.github/sql-ci/known-failing.txt` (whole
file), and the effective definitions, read with `pg_get_functiondef` on a
template clone, of `order_integrity_watchdog`, `order_integrity_suppress_incident`,
`order_integrity_acknowledge_incident`, `order_integrity_list_incidents`,
`order_integrity_incident_timeline`, `order_integrity_admin_summary`,
`enforce_order_item_note`, `order_item_note_is_acceptable`,
`order_note_normalized`, `order_note_is_acceptable`, `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`,
`admin_list_orders_with_items`, `assert_order_item_modifier_contract` and
`enforce_new_order_item_modifier_contract`.

## Method

Everything executed ran on the local socket Postgres, in clones of
`sma_chain_template` named `audit_dbt_18_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All three suites were run as `run.sh` runs them (`psql -v ON_ERROR_STOP=1`,
  with `test.dblink_conninfo` set to the clone first, as `run.sh:165` does).
  All three exit 0. The watchdog OVERLAP case really ran (`NOTICE: OVERLAP OK`,
  not the SKIP notice), and `order_item_notes_test` case D really ran (the
  chain has branch rows, so the `CASE D skipped` notice did not fire). None of
  the three suites is in `known-failing.txt` (it names only
  `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`).
- Every overload count was checked before relying on a `select prosrc into`:
  each of the ten functions the suites read by name has exactly one overload
  on the template.
- Thirteen one-change mutants plus one control were built from
  `pg_get_functiondef` on a clone, each applied to its own fresh clone, and the
  target suite run:

| Mutant | Change                                                                                                      | Suite             | Result                                                  |
| ------ | ----------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------- |
| M1     | `order_integrity_suppress_incident`: both input checks (`p_until` future, reason non-blank) made `if false` | watchdog          | survives (exit 0)                                       |
| M2     | `order_integrity_list_incidents`: rows filtered to `v_admin` only (staff see nothing)                       | watchdog          | survives                                                |
| M8     | watchdog R1: `order_type` key removed from `safe_details`                                                   | watchdog          | survives                                                |
| M9     | watchdog R7: `has_last_error` key removed from `safe_details`                                               | watchdog          | survives                                                |
| K1     | watchdog R7: `has_last_error` forced to `false` (control)                                                   | watchdog          | killed, `MATRIX FAILED: R7 has_last_error not surfaced` |
| M11    | `order_integrity_suppress_incident`: gate `is_admin()` widened to `is_staff()`                              | watchdog          | survives                                                |
| M12    | `order_integrity_admin_summary`: staff gate removed                                                         | watchdog          | survives                                                |
| M13    | `order_integrity_incident_timeline`: staff gate removed                                                     | watchdog          | survives                                                |
| M3     | `enforce_order_item_note`: after the bound check, `new.note := null`                                        | item notes        | survives                                                |
| M4     | `place_order`: the `order_items` insert writes `null` instead of `v_line ->> 'note'`                        | item notes        | survives                                                |
| M5     | `assert_order_item_modifier_contract`: duplicate-modifier block made `if false`                             | modifier contract | survives                                                |
| M6     | `enforce_new_order_item_modifier_contract`: the `assert_…` call replaced by `null`                          | modifier contract | survives                                                |
| M7     | both `validate_new_order_item_modifiers_on_*` triggers dropped                                              | modifier contract | survives                                                |
| M10    | item trigger recreated as `AFTER INSERT OR UPDATE`                                                          | modifier contract | survives                                                |

- M3, M4, M5 and M6 were then run against every other suite in
  `supabase/tests/` except the two quarantined ones. M4 is killed only by
  money-path hash pins (`advisor_fixes_test.sql` CASE 5 "place_order hashes
  09bdd523172c…", `cancelled_orders_guard_test.sql` CASE 14,
  `refund_retry_backoff_test.sql` CASE 9 and others), not by any behavioural
  check. M3, M5 and M6 were killed by no suite that runs cleanly here.
  `server_input_bounds_test.sql` fails in this environment even unmutated
  (`ERROR: could not establish connection` at line 827, its dblink step), so
  whether it would kill M3, M5 or M6 is unknown.
- Every negative grep was first checked on a known positive: the grep for
  `order_integrity_admin_summary` in `supabase/tests/` that found nothing was
  paired with the same grep finding `order_integrity_list_incidents` in
  `order_integrity_watchdog_test.sql`; the grep of `src/` found
  `order_integrity_admin_summary` 9 times.

### F-DBT-18-001 The two suppression-validation cases swallow their own failure, so they cannot fail

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/order_integrity_watchdog_test.sql:540-543 (`order_integrity_suppress_incident`)
- Effective: yes
- What is wrong: each case calls the function inside a sub-block, raises
  `'SUPP FAILED: …'` if the call returned, and catches `sqlstate 'P0001'`. A
  bare `raise exception` has SQLSTATE `P0001`, so the test's own failure is
  caught by the same handler and discarded, and the sub-block's savepoint also
  rolls back the wrongly allowed suppression. The cases pass whether or not the
  function validates its input.
- Evidence: `order_integrity_watchdog_test.sql:540` "begin perform public.order_integrity_suppress_incident(v_inc, now()-interval '1m', 'x'); raise exception 'SUPP FAILED: past allowed';" and `:541` "exception when sqlstate 'P0001' then null; end;"; the same shape at `:542-543`. The function's checks raise `using errcode = 'P0001'` (effective body: "if p_until is null or p_until <= now() then raise exception 'suppression_until must be in the future' using errcode = 'P0001';"). Mutant M1 (both checks disabled) passes the whole suite with exit 0 and prints `ACK/SUPPRESS OK`.
- How to reproduce or confirm: clone `sma_chain_template`; take `pg_get_functiondef('public.order_integrity_suppress_incident'::regproc)`; replace both `if p_until is null or p_until <= now() then` and `if p_reason is null or btrim(p_reason) = '' then` with `if false then`; apply; run the suite with `-v ON_ERROR_STOP=1`; exit 0.
- Impact: none today, because the function's checks are correct. A future redefinition that drops them would let an admin suppress an order-integrity incident with no reason or with an already-past expiry, and CI would stay green. The ack non-admin case (`:525-526`) and `order_item_notes_test.sql:236-237` show the two safe shapes: a different SQLSTATE, or `if sqlerrm like 'FAIL%' then raise; end if;`.
- Confidence: confirmed by mutant M1.
- Suggested fix: re-raise when `sqlerrm` starts with the test's own prefix, or assert `sqlerrm` equals the expected message.
- Live step implied: none.

### F-DBT-18-002 The authorization gates on three integrity RPCs that the console calls are exercised by no suite

- Severity: medium
- Aspect: tests, authorization
- Where: supabase/tests/order_integrity_watchdog_test.sql:515-564 (ACK/SUPPRESS case) and :680-712 (GRANTS case); functions `order_integrity_suppress_incident`, `order_integrity_admin_summary`, `order_integrity_incident_timeline`
- Effective: yes
- What is wrong: the suite tests the non-admin denial of
  `order_integrity_acknowledge_incident` (`:524-526`) and the non-staff denial
  of `order_integrity_list_incidents` (`:707-709`) only. Nothing calls
  `order_integrity_suppress_incident` as a non-admin, nothing calls
  `order_integrity_incident_timeline` as a non-staff caller, and no suite in
  `supabase/tests/` calls `order_integrity_admin_summary` at all. All three are
  `SECURITY DEFINER` and executable by `authenticated` on the template, and the
  staff console calls all three (`src/` references
  `order_integrity_admin_summary` 9 times, `order_integrity_suppress_incident`
  and `order_integrity_incident_timeline` once each).
- Evidence: template grants `order_integrity_suppress_incident|f|t`, `order_integrity_admin_summary|f|t`, `order_integrity_incident_timeline|f|t` (anon, authenticated). Mutants M11 (suppress gate widened from `is_admin()` to `is_staff()`), M12 (admin_summary gate removed) and M13 (timeline gate removed) each pass the suite with exit 0. `grep -l order_integrity_admin_summary supabase/tests/*.sql` returns nothing; the same grep for `order_integrity_list_incidents` returns this suite.
- How to reproduce or confirm: on a fresh clone, replace `if not public.is_admin() then` with `if not public.is_staff() then` in the suppress function's definition, apply, run the suite: exit 0. Repeat with `if not public.is_staff() then` replaced by `if false then` in `order_integrity_admin_summary` and in `order_integrity_incident_timeline`.
- Impact: the effective gates are correct today (suppress is `is_admin()`, the two reads are `is_staff()`). If a later redefinition widened suppress to all staff, an accountant could silence a critical incident (a paid order not reaching the kitchen) so it stops alerting, and CI would not notice; if a read gate were dropped, any signed-in customer could read integrity health and incident timelines, which carry order numbers.
- Confidence: confirmed by mutants M11, M12 and M13.
- Suggested fix: add denial cases for suppress (non-admin staff and customer), timeline and admin_summary (non-staff), each checking `sqlstate '42501'` and re-raising the test's own failure.
- Live step implied: none.

### F-DBT-18-003 Several assertions compare a possibly absent key with `<>`, so they pass when the value is missing

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/order_integrity_watchdog_test.sql:313-320, :445-446, :582-598, :724-857 (overall_state checks), :878-880
- Effective: yes
- What is wrong: the §3.2 `NULL <> 'x'` trap. `if x <> 'true' then raise`
  does not raise when `x` is null, so each of these checks catches a wrong
  value but not an absent one: R7's and R13's `has_last_error` (`:313`, `:318`);
  the delivery case's `order_type` (`:878`), whose message is exactly the
  missing-key case ("incident did not record order_type=delivery"); every
  `s->>'overall_state' <> '…'` in the health matrix; the FAILSCAN setup guard
  (`:445`), which is null if no incident was opened; and the REDACT case
  (`:591-598`), where, if `order_integrity_list_incidents()` returns no rows
  for non-admin staff, `v_row` is null and "staff lost safe fields" (`:598`)
  cannot fire.
- Evidence: `:313-315` "if (select safe_details->>'has_last_error' from public.order_integrity_incidents where rule_code='PAID_ORDER_DEAD_LETTER') <> 'true' then raise exception 'MATRIX FAILED: R7 has_last_error not surfaced'"; `:598` "if (v_row->>'order_number') <> 'W-REDACT' or (v_row->'safe_details'->>'order_number') <> 'W-REDACT' then". Mutant M9 (key removed) survives while control K1 (key set to `false`) is killed; M8 (`order_type` removed from R1) survives; M2 (non-admin staff see no rows) survives.
- How to reproduce or confirm: as in the method table; each mutant is one `replace()` on the function text from `pg_get_functiondef`, applied to a fresh clone.
- Impact: none today. The has_last_error check guards a PII redaction: if a later watchdog definition dropped the boolean (or the whole key) the redaction itself is still covered by the `'%SECRET%'` checks at `:308-311`, so what is lost is the operator signal that an error exists, and the staff-visibility half of the redaction test.
- Confidence: confirmed by mutants M2, M8, M9 and control K1.
- Suggested fix: use `is distinct from`, and assert the row count (or `v_row is not null`) before reading fields.
- Live step implied: none.

### F-DBT-18-004 The item-note trigger test passes if the trigger discards every note

- Severity: low
- Aspect: tests, data
- Where: supabase/tests/order_item_notes_test.sql:225-230 (`enforce_order_item_note`)
- Effective: yes
- What is wrong: D1 expects null for a whitespace note, and D2 checks a real
  note with `if v_stored <> 'no onion'`, which does not fire when `v_stored`
  is null. A trigger that stores null for every note, while still refusing an
  over-long one, passes all of case D. No other assertion in the suite stores a
  real note and reads it back.
- Evidence: `:228` "if v_stored <> 'no onion' then". Mutant M3 (`new.note := null;` added before `return new;` in `enforce_order_item_note`) passes this suite and every other suite that runs cleanly here.
- How to reproduce or confirm: apply M3 to a fresh clone, run the suite, exit 0.
- Impact: none today. A regression of that shape would drop every customer's kitchen note on every path while the suite stays green; the customer is told the note was accepted.
- Confidence: confirmed by mutant M3; whether `server_input_bounds_test.sql` would kill it is unknown, because that suite cannot run here (method section).
- Suggested fix: `if v_stored is distinct from 'no onion'`.
- Live step implied: none.

### F-DBT-18-005 Case C1 checks where `place_order` records the note, not where it writes it, and the header's size claims are stale

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/order_item_notes_test.sql:12-20, :156-164 (`place_order`)
- Effective: yes
- What is wrong: since `place_order` became two-pass, the pattern C1 matches,
  `order_note_normalized(v_item ->> 'note')`, appears only in pass 1's
  `jsonb_build_object` that builds `v_lines` (effective body line 308). The
  write to `order_items` is in pass 2 and takes `v_line ->> 'note'` (effective
  body lines 477-484). C1 therefore keeps passing if the insert stops writing
  the note, which is exactly the regression the header (`:16-20`) says these
  assertions make loud. The header's "~300, ~90 and ~80 lines" is also stale:
  the effective bodies are 538, 343 and 104 lines.
- Evidence: effective `place_order` line 308 "'note', public.order_note_normalized(v_item ->> 'note'),"; line 477 "insert into public.order_items (… line_total, note," with "v_line ->> 'note'," as the value. Mutant M4 (that value replaced by `null`) passes this suite; it is caught elsewhere only by money-path hash pins, which any edit to `place_order` trips.
- How to reproduce or confirm: apply M4 to a fresh clone, run `order_item_notes_test.sql`, exit 0; run `advisor_fixes_test.sql`, fails on the hash only.
- Impact: small while the hash pins hold, because any change to `place_order` must re-record its hash. The note on cash orders becomes unguarded in the redefinition that re-records the hash, which is the moment the header worries about.
- Confidence: confirmed by mutant M4 and the effective body.
- Suggested fix: match the pass-2 insert, or better, place a cash order with a note through `place_order` on the harness and read `order_items.note` back.
- Live step implied: none.

### F-DBT-18-006 The duplicate-modifier case is also rejected by `max_select`, so it does not test duplicate detection

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/order_modifier_contract_test.sql:105-121 (`assert_order_item_modifier_contract`)
- Effective: yes
- What is wrong: the duplicate case selects Mild twice from Heat Level, a
  group with `max_select = 1` (`:23`). The function's group loop raises
  `22023` "Too many modifiers selected from one group" for that input as well,
  and the test accepts any `22023`, so the case passes with the duplicate check
  removed. A duplicate in a group with `max_select >= 2` (Optional Sauce,
  `:24`) is never tried.
- Evidence: `:115` duplicates `f…d001` (Mild); `:23` "'Heat Level', 'درجة الحرارة', 1, 1, true"; `:120` "exception when sqlstate '22023' then null; end;". Mutant M5 (duplicate block made `if false`) passes the suite.
- How to reproduce or confirm: apply M5 to a fresh clone, run the suite, exit 0.
- Impact: none today. If the duplicate check were lost, a cash order could carry the same paid modifier twice from a multi-select group without being refused by this contract (pricing is computed in `place_order`, so the money effect depends on that function, not on this one).
- Confidence: confirmed by mutant M5.
- Suggested fix: use Garlic twice from Optional Sauce, and assert the message, not only the SQLSTATE.
- Live step implied: none.

### F-DBT-18-007 The modifier-contract triggers are never seen to reject anything, and the metadata check passes when they are missing

- Severity: low
- Aspect: tests, correctness
- Where: supabase/tests/order_modifier_contract_test.sql:168-187 (triggers `validate_new_order_item_modifiers_on_item`, `validate_new_order_item_modifiers_on_modifier`; function `enforce_new_order_item_modifier_contract`)
- Effective: yes
- What is wrong: every negative case calls `assert_order_item_modifier_contract`
  directly. The invalid rows are deleted (`:183-186`) before
  `set constraints all immediate` (`:187`) fires the deferred triggers, so the
  triggers only ever see valid or deleted rows. The metadata check counts
  triggers that are not deferred INSERT triggers, so it passes when both
  triggers are absent, and its "INSERT-only" claim (`:168`) is not checked:
  `(t.tgtype & 4) = 0` tests that the INSERT bit is set, not that UPDATE or
  DELETE are unset.
- Evidence: `:172-176` "select count(*) into v_bad from pg_trigger t where t.tgname in (…) and (not t.tgdeferrable or not t.tginitdeferred or (t.tgtype & 4) = 0);". Mutants M6 (trigger function does nothing), M7 (both triggers dropped) and M10 (item trigger made `AFTER INSERT OR UPDATE`) all pass the suite.
- How to reproduce or confirm: apply each mutant to a fresh clone, run the suite, exit 0.
- Impact: none today; the triggers exist and are `AFTER INSERT … DEFERRABLE INITIALLY DEFERRED` on the template. The triggers are the server-side backstop for any cash write path that bypasses `place_order`'s own checks, and a regression that disabled them would not fail this suite.
- Confidence: confirmed by mutants M6, M7 and M10.
- Suggested fix: assert `count(*) = 2` for the two names, assert `(tgtype & (8|16)) = 0`, and add one case that leaves an invalid cash row in place and expects `set constraints all immediate` to raise `22023`.
- Live step implied: none.

### F-DBT-18-008 The online-snapshot exemption is tested only with `payment_method = 'online'`; the function exempts every non-cash value, null included

- Severity: info
- Aspect: tests, inputs
- Where: supabase/tests/order_modifier_contract_test.sql:157-166 (`assert_order_item_modifier_contract`)
- Effective: yes
- What is wrong: the exemption in the effective function is `if v_payment_method is distinct from 'cash' then return;`, and `orders.payment_method` is nullable with no default on the template. An order with a null method is therefore exempt. No case covers that.
- Evidence: template `information_schema.columns` for `orders.payment_method`: default empty, `is_nullable = YES`. Effective `place_order` resolves the method and raises `'No payment method is currently available'` when it is null, so `place_order` cannot write a null method; `insert_order_from_snapshot` passes `p_payment_method` through from its caller.
- How to reproduce or confirm: read the two definitions on a clone.
- Impact: none found; the paths read here never write a null method.
- Confidence: likely; the snapshot path's callers were not traced in this package.
- Suggested fix: a case with a null method, asserting whichever behaviour is intended.
- Live step implied: none.

### F-DBT-18-009 The GRANTS case checks less than its comment says

- Severity: info
- Aspect: tests, authorization
- Where: supabase/tests/order_integrity_watchdog_test.sql:694-700
- Effective: yes
- What is wrong: the comment says "tables: no anon/authenticated privileges"; the check tests only `SELECT`, and tests `anon` only on `order_integrity_incidents`. INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER are not checked for either role.
- Evidence: `:695-699`. Measured on the template: `has_table_privilege` for anon and authenticated over all seven privileges on the four `order_integrity_*` tables returns no row, so the real state is closed and the tables have RLS with zero policies.
- How to reproduce or confirm: the `has_table_privilege` query above on a clone.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: loop over all seven privileges and both roles.
- Live step implied: none.

### F-DBT-18-010 No case disables a rule through `rule_enabled`, so the disabled-rule path is unexercised

- Severity: info
- Aspect: tests
- Where: supabase/tests/order_integrity_watchdog_test.sql:127-327 (rule matrix); function `order_integrity_watchdog`
- Effective: yes
- What is wrong: every rule is enabled "unless explicitly false"
  (`coalesce((v_rules->>'…'), 'true') <> 'false'`), and the clean/resolve step
  skips incidents of disabled rules, so an incident of a disabled rule stays
  unresolved for good. No suite sets a rule to `false`: `rule_enabled` appears
  in no suite except this one, which only deletes it or makes it the wrong type.
- Evidence: effective watchdog body "and coalesce((v_rules->>i.rule_code), 'true') <> 'false'" in step (c); `grep -l rule_enabled supabase/tests/*.sql` returns only this suite.
- How to reproduce or confirm: the grep above.
- Impact: none found; recorded as a coverage gap for the sql-test map.
- Confidence: confirmed as a gap.
- Suggested fix: one case with a rule set to `false` that asserts no detection and the intended fate of an open incident of that rule.
- Live step implied: none.
