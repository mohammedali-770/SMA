# DBT-04 findings: SQL test suites (branch availability, delivery control, delivery requests, reference entries, variant availability)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `branch_availability_snooze_test.sql` (1-405),
`branch_delivery_control_test.sql` (1-419),
`branch_delivery_requests_test.sql` (1-460),
`branch_reference_entries_test.sql` (1-350),
`branch_variant_availability_test.sql` (1-353). For context, not as part of
this package: `.github/sql-ci/run.sh` (120-200),
`.github/sql-ci/bootstrap.sql` (465-540, the Vault stub),
`.github/sql-ci/known-failing.txt`, `supabase/seed.sql` (10-27), and the
effective template definitions (`pg_get_functiondef`) of every function these
suites call: `set_product_snooze`, `branch_availability_sweep`,
`emit_branch_availability_event`, `set_branch_delivery_pause`,
`emit_branch_delivery_event`, `emit_delivery_area_event`,
`admin_upsert_branch_working_hours`, `request_branch_delivery_pause`,
`resolve_branch_delivery_request`, `cancel_branch_delivery_request`,
`branch_reference_reveal`, `admin_delete_branch_reference`,
`set_variant_snooze`, plus the RLS policies on the tables they touch.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_04_<n>` / `audit_dbt_04_m_<mutant>`,
all dropped afterwards. The template was not modified. Nothing live was read
or written.

- All five suites, run exactly as `run.sh` runs them (`psql -v ON_ERROR_STOP=1
-f`), exit 0. None is in `known-failing.txt`, so none is quarantined.
- Eleven mutants of the code under test were built from `pg_get_functiondef`
  on the template (each replacement asserted to match exactly once), applied to
  a fresh clone each, and the target suite run:

| Mutant | Change                                                                                     | Suite                       | Result                         |
| ------ | ------------------------------------------------------------------------------------------ | --------------------------- | ------------------------------ |
| M1     | `cancel_branch_delivery_request`: remove the `update ... status = 'cancelled'`             | delivery_requests           | survives (exit 0)              |
| M2     | `emit_branch_delivery_event`: `return null` before the insert (no pause/resume audit)      | delivery_control            | survives                       |
| M2     | same                                                                                       | delivery_requests           | killed, `CASE 10`              |
| M3     | `admin_upsert_branch_working_hours`: `continue` before the insert (writes nothing)         | delivery_control            | survives                       |
| M4     | `branch_reference_reveal`: return `'value', null` for a secret                             | reference_entries           | survives                       |
| M5     | `set_variant_snooze`: gate also admits `is_call_center()`                                  | variant_availability        | survives                       |
| M6     | `branch_reference_reveal`: add `RAISE NOTICE 'revealed %', v_value;`                       | reference_entries           | survives                       |
| M7     | `admin_delete_branch_reference`: do not delete the entry row (Vault row still deleted)     | reference_entries           | survives                       |
| M8     | `resolve_branch_delivery_request`: ignore `p_minutes` (always the requested minutes)       | delivery_requests           | survives                       |
| M9     | `emit_branch_availability_event`: `return null` before the insert                          | availability_snooze         | killed, `AUDIT FAILED` at :124 |
| M10    | revoke EXECUTE from `authenticated` on six RPCs the suites call                            | all five                    | all five survive               |
| M11    | sweeper: delete `and snoozed_until is not null` from the item update only                  | snooze and delivery_control | both survive                   |

- M9 is the control: the same "disable the audit trigger" mutation that
  survives the delivery suite is killed in the item suite, because line 124
  checks `e.end_time is null`, which is true for a NULL record.
- Every grep relied on was first checked on a known positive:
  `admin_add_delivery_area` matches two suites (`branch_delivery_control_test`,
  `ops_change_events_test`), and the same grep for
  `clear_delivery_area_disabled|admin_update_delivery_area|admin_delete_delivery_area`
  matches none; `app_settings` matches suites, `variant_closing_enabled`
  matches none.

No critical or high findings.

### F-DBT-04-001 The delivery-control suite passes with the pause and resume audit trail switched off: its event checks compare a NULL record with `<>`

- Severity: low
- Aspect: tests, failure
- Where: `supabase/tests/branch_delivery_control_test.sql:112-123` (case 2), `:140-143` (case 3), `:241-247` (case 6); trigger `public.emit_branch_delivery_event` on `public.branches`
- Effective: yes (the suite runs against the effective trigger)
- What is wrong: each case reads the newest `branch_delivery_events` row into a record and tests `if e.action <> 'delivery_paused' or e.source <> 'manual'`, `e.changed_by <> ...`, `e.duration_minutes <> 45 ...`. When no event was written the record is all NULL, every comparison is NULL, and no branch raises. Before case 7 the only delivery events in the suite are pause/resume events, so if none are written, cases 2, 3 and 6 all see an empty record and pass.
- Evidence: mutant M2 (`return null;` inserted before `insert into public.branch_delivery_events (` in the trigger) runs the suite to exit 0. A probe of the same mutant listing `string_agg(action, ',')` just before the rollback printed `area_disabled,area_disabled,area_enabled_auto` (area events only); unmutated it prints `delivery_paused,delivery_resumed_manual,...,delivery_resumed_auto,...`. The sibling suite does not have this hole: `branch_availability_snooze_test.sql:124` `if e.end_time is null or e.start_time is null` kills M9, and `branch_delivery_requests_test.sql:224-229` (`count(*) ... reason_code = 'no_driver'`, `if v_n < 1`) kills M2.
- How to reproduce or confirm: clone `sma_chain_template`, recreate `emit_branch_delivery_event` with `return null;` before its insert, run `psql -v ON_ERROR_STOP=1 -f supabase/tests/branch_delivery_control_test.sql`; exit 0.
- Impact: the audit of who paused or resumed delivery, and for how long, is unguarded by this suite on the manual-pause, manual-resume and automatic-resume paths; only the accept path (requests suite CASE 10) catches a total loss. A regression that stops these rows would reach Production unnoticed by CI.
- Confidence: confirmed by mutation.
- Suggested fix: assert the event exists (`if e.id is null then raise`, or count rows since a captured max id) and use `is distinct from` for every field comparison.
- Live step implied: none.

### F-DBT-04-002 The working-hours case cannot fail when nothing is stored

- Severity: low
- Aspect: tests
- Where: `supabase/tests/branch_delivery_control_test.sql:326-337` (case 8); function `public.admin_upsert_branch_working_hours`
- Effective: yes
- What is wrong: `select * into h ... day_of_week = 0` then `if h.opens_at <> '12:00'::time or h.closes_at <> '02:00'::time` (line 329), and for day 5 `if not h.is_closed or h.opens_at is not null` (line 335). With no row, `h` is NULL: line 329 compares NULL and line 335 is `NULL or false`; neither raises. The case named "a midnight-crossing window was not stored" passes when no window is stored.
- Evidence: mutant M3 (`continue;` before the `insert into public.branch_working_hours` in the loop, validation kept) runs the suite to exit 0. The open-day-needs-both-bounds case at :340-346 and the call-centre case at :349-356 still pass on M3 because they test refusals, not the write.
- How to reproduce or confirm: on a clone, recreate the function with `continue;` before the insert and run the suite.
- Impact: a regression that silently drops working-hours writes would pass CI. Working hours are advisory (they do not gate ordering, :359-372), so the customer-visible effect is wrong displayed hours.
- Confidence: confirmed by mutation.
- Suggested fix: `if h.branch_id is null then raise`; compare with `is distinct from`.
- Live step implied: none.

### F-DBT-04-003 The reveal checks cannot fail on a reveal that returns no value

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/branch_reference_entries_test.sql:66` (case 1), `:119-124` (case 4), `:269-271` (case 11); function `public.branch_reference_reveal`
- Effective: yes
- What is wrong: `if v_out ->> 'value' <> 'hunter2-not-real'` (line 119) and `if v_out ->> 'value' <> 'rotated-value'` (line 269) are NULL when the key is missing or null, so they do not raise. `if not (v_out ->> 'audited')::boolean` (line 122) is likewise silent on NULL. Case 4 then checks only that one audit row exists.
- Evidence: mutant M4 (the secret branch returns `'value', null::text`) runs the suite to exit 0. In the effective body a NULL from Vault raises P0002 (`if v_value is null then raise exception 'The stored credential could not be read'`), so this is a test weakness, not a live defect.
- How to reproduce or confirm: recreate `branch_reference_reveal` with the returned value replaced by `null::text` and run the suite.
- Impact: a regression that audits the reveal but hands the cashier nothing, or the rotation case returning the wrong value, would pass CI.
- Confidence: confirmed by mutation.
- Suggested fix: `if v_out ->> 'value' is distinct from 'hunter2-not-real'`, and `is not true` for the boolean.
- Live step implied: none.

### F-DBT-04-004 The source pin meant to stop a credential reaching the Postgres log is case-sensitive, and the source pins read an arbitrary overload

- Severity: low
- Aspect: tests, data, secrets
- Where: `supabase/tests/branch_reference_entries_test.sql:333-346` (case 15, especially :344 `if v_src like '%raise notice%'`); `supabase/tests/branch_delivery_requests_test.sql:429-455` (case 19)
- Effective: yes
- What is wrong: (1) `LIKE` is case-sensitive, so `like '%raise notice%'` matches only lower case. PL/pgSQL keywords are case-insensitive; `RAISE NOTICE 'revealed %', v_value;` compiles, writes the secret to the server log and passes case 15d. The effective body itself writes its comment in upper case (`-- No RAISE NOTICE anywhere in this function`), which is why the lower-case pin does not trip on it. (2) Every pin is `select prosrc into v_src from pg_proc ... where proname = '...'` with no cardinality check; if an overload is ever added, one is read at random and the others are not checked (the lesson CLAUDE.md §8 records for `20260924_120000`). Today each name has exactly one overload on the chain (counted per name). (3) The negative pins (`like '%update public.branches%'`, `like '%is_branch_operator%'`) are bypassed by `update branches`, different spacing or another spelling of the gate.
- Evidence: mutant M6 (that `RAISE NOTICE` inserted before the audit insert) runs `branch_reference_entries_test.sql` to exit 0. Overload count query on the clone returned `1` for each of the 19 functions these suites name.
- How to reproduce or confirm: recreate `branch_reference_reveal` with an upper-case `RAISE NOTICE` printing `v_value`; run the suite.
- Impact: the only test that would catch a credential being logged does not catch the usual spelling. No such statement exists today.
- Confidence: confirmed by mutation.
- Suggested fix: `ilike`, or better a regex on `prosrc` with comments stripped; assert exactly one row before reading `prosrc`.
- Live step implied: none.

### F-DBT-04-005 The withdraw case asserts only the returned literal; a withdraw that changes nothing passes

- Severity: low
- Aspect: tests, state machines
- Where: `supabase/tests/branch_delivery_requests_test.sql:376-380` (case 16); function `public.cancel_branch_delivery_request`
- Effective: yes
- What is wrong: case 16 checks `if v_out ->> 'status' <> 'cancelled'`. The function returns `jsonb_build_object('id', p_request_id, 'status', 'cancelled')` as a constant, not read back from the row, so the check holds whether or not the row was updated. Nothing reads `branch_delivery_requests.status` afterwards.
- Evidence: mutant M1 (the `update public.branch_delivery_requests set status = 'cancelled' ...` replaced by `null;`) runs the suite to exit 0.
- How to reproduce or confirm: recreate the function with its update removed and run the suite.
- Impact: a regression that leaves a withdrawn request pending (so the call centre can still accept it and close delivery) would pass CI.
- Confidence: confirmed by mutation.
- Suggested fix: after the call, select the row's status and assert `cancelled`, and that a second filing is now possible.
- Live step implied: none.

### F-DBT-04-006 The delete case checks only the Vault row; the entry row and the reveal trail are not asserted

- Severity: low
- Aspect: tests, data
- Where: `supabase/tests/branch_reference_entries_test.sql:296-310` (case 13); function `public.admin_delete_branch_reference`; FK `branch_reference_reveals_entry_id_fkey ... ON DELETE CASCADE`
- Effective: yes
- What is wrong: case 13 asserts `select count(*) from vault.secrets where id = v_secret` is 0 and nothing else. It does not check that the entry row is gone, and it does not state what happens to that entry's reveal rows, which the cascade deletes (recorded as F-DBM-25-002).
- Evidence: mutant M7 (the `delete from public.branch_reference_entries` replaced by `null;`, Vault delete kept) runs the suite to exit 0. On the clone, `pg_get_constraintdef` of `branch_reference_reveals_entry_id_fkey` is `FOREIGN KEY (entry_id) REFERENCES branch_reference_entries(id) ON DELETE CASCADE`.
- How to reproduce or confirm: recreate the function without the entry delete; run the suite.
- Impact: a delete that leaves a dangling entry pointing at a removed Vault row would pass CI. The suite also gives no signal on the audit-trail loss in F-DBM-25-002.
- Confidence: confirmed by mutation.
- Suggested fix: assert the entry row is gone; once the cascade decision is made, assert the intended fate of the reveal rows.
- Live step implied: none.

### F-DBT-04-007 Every RPC in these suites runs as the superuser, so the EXECUTE grants and RLS that clients meet are never exercised

- Severity: low
- Aspect: tests, authorization
- Where: all five files; for example `branch_availability_snooze_test.sql:88-127` and `:327-363` (case 9, "the EXISTING admin path keeps working"), `branch_delivery_control_test.sql:99-131`, `branch_delivery_requests_test.sql:65-81`, `branch_reference_entries_test.sql:110-129`, `branch_variant_availability_test.sql:287-314`
- Effective: yes
- What is wrong: `run.sh` connects as a superuser (locally `root`, `rolsuper = t`), and the suites impersonate only by setting `request.jwt.claim.sub`. The role stays the superuser, so `grant execute ... to authenticated` is never needed and RLS is bypassed on direct writes. Only `set local role authenticated` read checks (requests CASE 18; reference CASE 7, 8, 9, 14) and `has_*_privilege` checks (snooze case 10, delivery case 9) run as a client role. Snooze case 9 says it proves the console's direct PostgREST upsert keeps working; it performs that upsert as the superuser, so the RLS write policy the console needs is untested.
- Evidence: mutant M10 revoked EXECUTE from `authenticated` on `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `branch_reference_reveal`, `set_product_snooze`, `set_variant_snooze` and `set_branch_delivery_pause`; `has_function_privilege('authenticated','public.branch_reference_reveal(uuid)','EXECUTE')` then read `f`, and all five suites exited 0. Separately, the admin upsert performed under `set local role authenticated` on a clone succeeded and wrote a `closed` event naming the admin, so the console path works today; the suite simply does not show it.
- How to reproduce or confirm: on a clone, run the revokes above, then each suite.
- Impact: a migration that drops a grant (the console's RPC fails with `permission denied`) or an RLS write policy passes CI. The failure direction is closed rather than open, because every gate checks the caller.
- Confidence: confirmed by mutation.
- Suggested fix: run at least one call per RPC under `set local role authenticated` (and one as `anon` expecting `42501`), as `branch_delivery_requests_test.sql:409-412` already does for reads.
- Live step implied: none.

### F-DBT-04-008 The variant suite has no call-centre, customer, reopen-authorization or audit case, and its pricing checks use a tier that costs the same as the base product

- Severity: info
- Aspect: tests, authorization, money
- Where: `supabase/tests/branch_variant_availability_test.sql:282-314` (case 7), `:131-150` (case 1), `:207-239` (case 4), `:246-256` (case 5); function `public.set_variant_snooze`
- Effective: yes
- What is wrong: (1) case 7's heading says "the call centre is excluded" but no call-centre, customer or `anon` caller is tested, and `clear_variant_snooze` is never called by an unauthorized role; recorded already as F-DBM-27-003, now confirmed by mutation. (2) The seed prices Crispy Chicken at 27.00 (`supabase/seed.sql:26`), the same as the Small tier the suite creates (:43), so the 27.00 assertions at :146 and :234 cannot tell a tier price from the base price; only Large at 41.00 (:138) can. (3) The stale-client fallback (null variant, cheapest tier closed) is asserted on `place_order` only; case 5 sends explicit variants to `compute_order_snapshot`.
- Evidence: mutant M5 (`is_call_center()` added to the gate) runs the suite to exit 0. Arithmetic, checked against the seed: Large 1 x 41.00 = 41.00; Small 1 x 27.00 = 27.00; products.price for `a0000000-...0002` = 27.00. A direct probe of `compute_order_snapshot` with a null variant and Small closed returned `P0001 A size in your cart is not available at the selected branch`, so the snapshot path refuses correctly today.
- How to reproduce or confirm: recreate `set_variant_snooze` with the widened gate and run the suite.
- Impact: none today; the effective gate and the snapshot path are correct. A widening would pass CI.
- Confidence: confirmed.
- Suggested fix: add a call-centre and customer case for both RPCs, price Small differently from the base product, and add the null-variant case to the snapshot helper.
- Live step implied: none.

### F-DBT-04-009 Comments in the suites claim coverage the cases do not have

- Severity: low
- Aspect: truth of comments, tests
- Where: `supabase/tests/branch_delivery_requests_test.sql:10-12`, `:266`; `supabase/tests/branch_delivery_control_test.sql:305`; `supabase/tests/branch_variant_availability_test.sql:6-9`, `:242-244`, `:283-285`
- Effective: yes (the comments are in the suite files CI runs)
- What is wrong: (1) requests :12 "Cases 2, 3 and 11 exist for that alone" (stopping a branch from closing delivery); CASE 11 (:233-246) is "an already-answered request cannot be answered twice". The cases that do that job are 2, 3, 8 and 19. (2) requests :266 "Reopen the branch and file afresh at the second branch"; nothing reopens branch 1, and it stays closed for the rest of the suite. (3) delivery_control :305 "A branch operator may SEE their branch's areas but may not change them"; only the refusal is asserted, no read as that operator. (4) variant :6-9 says half the suite is a regression net on "pricing, the cheapest-tier fallback and the product guard"; no case closes a product (`branch_product_availability` is never written). (5) variant :242-244 says the snapshot path is "the one `20260918_120000` forgot — which is why `20260921_120000` had to exist"; that history is about `insert_order_from_snapshot` and loyalty earning, while the case calls `compute_order_snapshot`. (6) variant :284-285, see F-DBT-04-008.
- Evidence: the quoted lines; `grep -n "branch_product_availability" supabase/tests/branch_variant_availability_test.sql` returns nothing, while the same grep on `branch_availability_snooze_test.sql` returns matches (known positive).
- How to reproduce or confirm: read the cited lines against the case bodies.
- Impact: a reader relying on the headers would think the product guard and the call-centre exclusion are covered here.
- Confidence: confirmed by reading.
- Suggested fix: correct the comments, or add the cases they describe.
- Live step implied: none.

### F-DBT-04-010 The sweeper wiring pins are satisfied by a comment; confirmed by mutation (see F-DBM-14-006)

- Severity: info
- Aspect: tests
- Where: `supabase/tests/branch_availability_snooze_test.sql:394-403`; `supabase/tests/branch_delivery_control_test.sql:405-417`; function `public.branch_availability_sweep`
- Effective: yes
- What is wrong: `position('snoozed_until is not null' in v_def)` is satisfied by the effective body's comment "`-- Items. \`snoozed_until is not null\` excludes untimed admin closures.`" and by the modifier and variant clauses. F-DBM-14-006 recorded this by reading and said the mutation was not run.
- Evidence: mutant M11 (the item update's `and snoozed_until is not null` line deleted) runs both suites to exit 0. The clause is redundant (`snoozed_until <= now()` is never true for NULL), so behaviour is unchanged, which is why the behavioural case 8 (`:293-320`) also passes.
- How to reproduce or confirm: as described, on a clone.
- Impact: none; the pin guards a redundant predicate.
- Confidence: confirmed by mutation.
- Suggested fix: drop the textual pins; the behavioural cases already cover a real widening.
- Live step implied: none.

### F-DBT-04-011 The request suite does not cover the call centre's minutes override, a closure made between filing and accepting, or a cross-branch read

- Severity: low
- Aspect: tests, state machines, authorization
- Where: `supabase/tests/branch_delivery_requests_test.sql:186-218` (CASE 9), `:405-417` (CASE 18); function `public.resolve_branch_delivery_request`
- Effective: yes
- What is wrong: (1) every accept passes `p_minutes => null`, so `v_minutes := coalesce(p_minutes, v_req.requested_minutes)` is exercised only on its fallback; the override the function comment promises ("The call centre may shorten or lengthen what the branch asked for") has no case. (2) No case closes delivery between filing and accepting, which is the path of F-DBM-25-001 (medium: accepting turns an untimed closure into a timed one). (3) CASE 18 reads as a customer only; no case reads the table as the other branch's operator, which the `bdr_select_ops` policy (`is_staff() OR is_call_center() OR is_branch_operator(branch_id)`) is meant to refuse.
- Evidence: mutant M8 (`v_minutes := v_req.requested_minutes;`) runs the suite to exit 0. `grep -n "resolve_branch_delivery_request(" supabase/tests/branch_delivery_requests_test.sql` shows every call with `null` third argument (:179, :194, :241, :275, :314).
- How to reproduce or confirm: recreate the function with the override ignored and run the suite.
- Impact: a regression in the override, or a fix for F-DBM-25-001, has no test that would fail or pin it.
- Confidence: confirmed by mutation for (1); by reading for (2) and (3).
- Suggested fix: add an accept with an explicit `p_minutes`, an accept after an untimed close, and a cross-branch read under `set local role authenticated`.
- Live step implied: none.
