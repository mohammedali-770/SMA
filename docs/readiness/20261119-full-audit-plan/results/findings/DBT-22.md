# DBT-22 findings

Package: five SQL suites, `refund_retry_backoff_test.sql`,
`refund_trigger_execute_privilege_test.sql`,
`require_address_description_test.sql`,
`rls_initplan_live_board_order_year_test.sql` and
`security_performance_hardening_test.sql`. Each was read in full, line 1 to the
last, from the pinned working copy.

Execution: every suite was run the way `.github/sql-ci/run.sh` runs it
(`psql -X -q -v ON_ERROR_STOP=1`, one clone of `sma_chain_template` per suite).
All five pass unmodified (PostgreSQL 16.15, the same major version as the CI
service image `postgis/postgis:16-3.4`). The functions each suite exercises
were read from the template with `pg_get_functiondef`. Mutants were then
applied to fresh clones, one property each, and the suites re-run. Every clone
(`audit_dbt_22_*`) was dropped afterwards and the template was never written
to.

| Mutant                                                                                                     | Suite(s) run                                                                                                                        | Result                                                                    |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| A1: `admin_list_orders_with_items` gate `if not public.is_staff()` replaced by `if not public.jwt_has_aal2()` | `rls_initplan_live_board_order_year`, `admin_ranged_orders_and_stats`, `order_item_notes`, `order_read_contracts`, `place_order_variants` | survives four, killed by `order_read_contracts` case 7 (F-DBT-22-007)     |
| A2: `address_description_is_usable` floor `>= 5` replaced by `>= 4`                                        | `require_address_description`, `address_single_default`, `checkout_session_address_fk`                                              | survives all three (F-DBT-22-004)                                         |
| A3: `orders_address_id_idx` dropped and recreated under the same name on `orders(created_at)`             | `security_performance_hardening`                                                                                                    | survives (F-DBT-22-006)                                                   |
| A4: the due filter removed from the under-lock re-check of `claim_order_refund` only                       | `refund_retry_backoff`                                                                                                              | survives, as the suite's own comment at lines 145-146 says it must        |
| A5: `set_order_number` year `to_char(now() at time zone 'Asia/Riyadh', 'YYYY')` replaced by `to_char(now(), 'YYYY')` | `rls_initplan_live_board_order_year`                                                                                     | killed at case 5                                                          |
| A7: `enforce_address_description` stores `new.description := null` instead of `btrim(...)`                | `require_address_description`, `address_single_default`, `checkout_session_address_fk`                                              | case 3 passes under it; killed incidentally at case 4 (F-DBT-22-003)      |
| A8: `finalize_order_refund` cap `c_max_attempts` 10 replaced by 11                                         | `refund_retry_backoff`                                                                                                              | killed at case 4                                                          |
| A9: `claim_order_refund` order `updated_at, created_at, id` replaced by `created_at desc, id`              | `refund_retry_backoff`                                                                                                              | killed at case 3                                                          |

`server_input_bounds_test.sql` (DBT-23), the only other suite naming
`address_description_is_usable`, could not be run against mutant A2: its
dblink self-connection (`format('dbname=%s user=%s', ...)`, no host) failed
with "could not establish connection" on this host even with
`test.dblink_conninfo` set. Its predicate cases were read instead (lines
278-292): they accept `'villa'` (5 characters) and reject only values of 3 or
fewer visible characters, so A2 would survive there too. Recorded as unknown by
execution, likely by reading.

No critical or high findings.

### F-DBT-22-001 A refund the worker never attempts is reported by nothing, and the suite pins that silence

- Severity: medium
- Aspect: failure visibility, money and time, tests, truth of comments
- Where: supabase/tests/refund_retry_backoff_test.sql:304, 315, 335-337 (case 6, `o_0`); `public.order_integrity_watchdog()` R18 predicate, supabase/migrations/20261016120000_refund_retry_backoff.sql:995 and comment :972-976; `public.payments_needing_attention_internal` `retrying_refunds` arm (same predicate); `public.invoke_payment_refund_processor()` preflight
- Effective: yes (template bodies are the last definitions; the suite is not quarantined)
- What is wrong: R18 REFUND_STUCK selects `where r.status = 'pending' and r.attempt_count >= 1`, and the admin attention card's `retrying_refunds` uses the same `attempt_count >= 1`. R14 covers only `status = 'failed'`. No watchdog rule reads `orders.refund_state` except R14's exclusion. So a refund that has been owed for any length of time and never claimed (`attempt_count = 0`) raises no incident and appears in no attention list. That is exactly the state a refund stays in when the worker never reaches it: `invoke_payment_refund_processor()` returns `null` without sending whenever the payment `integration_settings` row is missing, disabled, not `moyasar`, or lacks `refund_trigger_secret`, and the cron job still records success. The migration's comment at :976 says "the critical tier mostly means the worker has not been running", but a worker that has not run at all produces no R18 at any tier. Case 6 asserts the silence as intended: a refund 30 hours old with 0 attempts "raised nothing".
- Evidence: template R18 body (watchdog line 547): `where r.status = 'pending' and r.attempt_count >= 1`; `payments_needing_attention_internal` line 43: `where r.status = 'pending' and r.attempt_count >= 1`. Every public function whose body references `order_refunds` and `'pending'` was enumerated from `pg_proc` (`claim_order_refund`, `finalize_order_refund`, `open_order_refund_record`, `order_integrity_watchdog`, `payments_needing_attention_internal`); none of the reporting ones admits `attempt_count = 0`. `grep -n refund_state` over the watchdog body finds only lines 394 and 416, both R14 (known positive for the search). Test line 335-337: `if pg_temp.rbo_sev('REFUND_STUCK:' || o_0) is not null then raise exception 'CASE 6 FAILED: a refund never tried raised %'`.
- How to reproduce or confirm: on a clone, insert an order and an `order_refunds` row with `status 'pending'`, `attempt_count 0`, `created_at now() - interval '30 hours'`; run `public.order_integrity_watchdog()`; observe no `REFUND_STUCK` or `REFUND_FAILED` incident and an empty `retrying_refunds` in `payments_needing_attention_internal`.
- Impact: a customer owed a refund (cancelled paid order) waits indefinitely while every monitoring surface reads clean, under any configuration that makes the worker's preflight fail closed. The per-order `refund_state` is still visible in the admin order list, so it is found only by someone looking at that order.
- Confidence: confirmed for the code behaviour (read and reproduced by the suite's own case 6); whether the Production worker preflight currently passes is unknown (live state not read under §1 rule 3).
- Suggested fix: add a rule (or widen R18) for a `pending` refund with `attempt_count = 0` older than a few worker intervals, and change case 6's `o_0` expectation accordingly; correct the comment at :976.
- Live step implied: a migration apply (owner approval, §5) if the watchdog changes.

### F-DBT-22-002 The address trigger stores tab and newline padding, contradicting its own comment and the predicate's trim set

- Severity: low
- Aspect: correctness, inputs, duplicate rule, truth of comments
- Where: `public.enforce_address_description()`, supabase/migrations/20260724170000_require_address_description.sql:73-74 (the last definition); predicate `public.address_description_is_usable(text)`, supabase/migrations/20261005120000_server_input_bounds.sql:326-336; suite supabase/tests/require_address_description_test.sql:111-118 (case 3, spaces only)
- Effective: yes
- What is wrong: the predicate measures `btrim(p_description, E' \t\r\n\f\x0B')`, but the trigger stores `btrim(new.description)`, whose default set is a single space. A description padded with tabs or newlines is accepted and stored with the padding. The comment above the line says "Store the trimmed value so no row carries padding the client would show." The two trims are two copies of one rule that diverged when 20260802120000 and 20261005120000 widened only the predicate.
- Evidence: on a clone, `insert into public.addresses (..., description) values (..., E'\t blue gate beside the pharmacy \n') returning quote_literal(description), length(description)` returned the value unchanged, length 33 (the trimmed text is 29).
- How to reproduce or confirm: the insert above on a clone of `sma_chain_template`, then roll back.
- Impact: cosmetic for the customer and the POS ticket (leading tab or trailing newline in the landmark); no access or money effect.
- Confidence: confirmed (executed).
- Suggested fix: store `btrim(new.description, E' \t\r\n\f\x0B')`, ideally from one shared helper; add a tab-padded case to case 3.
- Live step implied: a migration apply if the trigger changes.

### F-DBT-22-003 Case 3's trim check cannot fail when the stored description is NULL

- Severity: low
- Aspect: tests
- Where: supabase/tests/require_address_description_test.sql:115-118
- Effective: yes
- What is wrong: `if v_desc <> 'blue gate beside the pharmacy' then raise ...` is NULL, not true, when `v_desc` is NULL, so a trigger that stored NULL passes case 3. This is the `NULL <> 'x'` shape §3.2 names.
- Evidence: mutant A7 (`new.description := null;`): the run stops at `CASE 4 FAILED: nulling description succeeded`, which means cases 1 to 3 passed under it; case 4 fails only incidentally, because its update to NULL is now "not distinct from old" and skips the guard.
- How to reproduce or confirm: apply A7 to a clone and run the suite.
- Impact: small; the defect is caught one case later by accident, not by the assertion meant for it.
- Confidence: confirmed (executed).
- Suggested fix: `if v_desc is distinct from '...'`.
- Live step implied: none (test-only change).

### F-DBT-22-004 The 5-character floor is unpinned, and invisible-only text passes as a landmark

- Severity: low
- Aspect: tests, inputs
- Where: supabase/tests/require_address_description_test.sql:31-64 (case 1); `public.address_description_is_usable(text)`, supabase/migrations/20261005120000_server_input_bounds.sql:336
- Effective: yes
- What is wrong: case 1 rejects 3 visible characters (`'abc'`) and 2 (`'  ab  '`) but never tests 4, so a floor of `>= 4` passes the suite; DBT-23's suite accepts `'villa'` (5), which pins the floor from above only. Separately, the trim set is ASCII whitespace, so five no-break spaces, zero-width spaces, right-to-left marks or ideographic spaces count as a usable landmark; no suite tests non-ASCII whitespace or format characters, though the field is entered on Arabic keyboards.
- Evidence: mutant A2 survives the three suites run. On a clone: `address_description_is_usable(repeat(E' ', 5))`, `(repeat(E'​', 5))`, `(repeat(E'‏', 5))` and `(repeat(E'　', 5))` each returned `true`; `('abcd')` returned `false` on the unmutated chain.
- How to reproduce or confirm: the calls above on a clone; mutant A2 as in the table.
- Impact: a delivery address can carry an invisible "landmark", defeating the purpose of the rule for a driver; requires a client that sends such text (the app's own validation is not audited here).
- Confidence: confirmed (executed) for the server; client behaviour unknown.
- Suggested fix: add a 4-character rejection case; decide whether to strip Unicode space and format characters (`\s` under a Unicode-aware class, U+200B-U+200F, U+3000) and test it.
- Live step implied: a migration apply only if the predicate changes.

### F-DBT-22-005 Case 7 says it restores the dropped objects and does not; the header names only the first migration

- Severity: low
- Aspect: truth of comments
- Where: supabase/tests/require_address_description_test.sql:214-216 and 217-241; header :2-3
- Effective: yes
- What is wrong: the comment says case 7 "then restores the objects so the rest of the suite (and any later file) sees the migrated state". The block drops the trigger and both functions and never recreates them; only the final `rollback` (line 243) restores them, and only because case 7 is last. A case appended after it would silently run against a schema with no guard. The header cites only `20260724170000`, while the predicate under test was redefined by `20260802120000` (trim set) and `20261005120000` (vertical-tab fix).
- Evidence: lines 220-222 are three `drop ... if exists` statements; no `create` follows before `end $$;` at 241.
- How to reproduce or confirm: read lines 217-243.
- Impact: misleading to the next editor of the file; no effect today.
- Confidence: confirmed.
- Suggested fix: correct the comment (or wrap case 7 in a savepoint) and list the later migrations in the header.
- Live step implied: none.

### F-DBT-22-006 Index and staff-visibility checks can pass on the wrong schema

- Severity: low
- Aspect: tests
- Where: supabase/tests/security_performance_hardening_test.sql:21-39 (indexes), :74-83 (staff case)
- Effective: yes
- What is wrong: the index check is `to_regclass('public.' || name) is null`, so it proves a relation of that name exists, not that it indexes the foreign-key column the readiness audit asked for. The staff case sets `test.is_staff = 'true'`, which the harness's `current_app_role()` turns into `'accountant'`, and the harness `jwt_has_aal2()` returns `true`; it therefore proves only that the policy's staff arm admits whatever `is_staff()` returns, not that a real staff profile at AAL2 sees both rows. (The real-profile path is covered by `rls_initplan_live_board_order_year_test.sql` case 2.)
- Evidence: mutant A3 (same name, column `created_at`) passes the suite. `.github/sql-ci/harness.sql:30-49` and `:61-67`.
- How to reproduce or confirm: on a clone, `drop index public.orders_address_id_idx; create index orders_address_id_idx on public.orders(created_at);` then run the suite.
- Impact: a later migration that recreated one of these indexes on the wrong column would keep this suite green; performance only.
- Confidence: confirmed (executed).
- Suggested fix: compare `pg_get_indexdef` (or `pg_index.indkey` against the column) for each index.
- Live step implied: none.

### F-DBT-22-007 The live-board gate check cannot tell a staff role from any AAL2 caller, and two checks are text-shaped

- Severity: info
- Aspect: tests, authorization
- Where: supabase/tests/rls_initplan_live_board_order_year_test.sql:334-339 (gate), :342-346 (source check), :278-284 (plan text)
- Effective: yes
- What is wrong: case 4 tests the gate only with callers at AAL1 (a customer, an admin, an accountant), all of whom fail on the AAL half. A gate of `jwt_has_aal2()` alone (mutant A1) passes, because no customer at AAL2 is tried. The role half is pinned elsewhere: `order_read_contracts_test.sql` case 7 kills A1 under the harness. The source check `position('union' in v_src) = 0` would be satisfied by the word in a comment; today the only occurrence in the template body is the keyword itself (body line 54, `union`), so it holds, but a body that dropped the UNION while keeping a comment mentioning it would pass. The behavioural parity above it is the real guard. Case 3 matches PostgreSQL 16 plan text (`$0`, `$1`, `InitPlan`), which PostgreSQL 17 prints differently; the CI image is 16, so it holds today.
- Evidence: A1 results in the table above.
- How to reproduce or confirm: apply A1 and run the five suites listed.
- Impact: none today, because another suite covers the role half; the coupling is worth knowing when either suite is edited or the CI image moves to 17.
- Confidence: confirmed (executed).
- Suggested fix: add a customer-at-AAL2 call expecting `42501`; strip comments before the `union` check.
- Live step implied: none.

### F-DBT-22-008 Four of the five files rely on the runner for ON_ERROR_STOP, so a manual run exits 0 on failure

- Severity: info
- Aspect: tests, truth of comments
- Where: supabase/tests/refund_trigger_execute_privilege_test.sql:4, require_address_description_test.sql:5-8 and :14, rls_initplan_live_board_order_year_test.sql:24, security_performance_hardening_test.sql:4 (only refund_retry_backoff_test.sql:28 has `\set ON_ERROR_STOP on`)
- Effective: yes
- What is wrong: `require_address_description_test.sql:6-7` says "Each case RAISES EXCEPTION on failure, so the script aborts non-zero". That holds only when the caller sets `ON_ERROR_STOP`. `run.sh` does (line 45), so CI is correct; a developer running `psql -f` by hand sees the error text but exit status 0.
- Evidence: a scratch script containing one `raise exception` inside `begin; ... rollback;` exits 0 under `psql -X -q -f` and 3 under `psql -X -q -v ON_ERROR_STOP=1 -f`.
- How to reproduce or confirm: as stated.
- Impact: none in CI; a manual check can be misread as green.
- Confidence: confirmed (executed).
- Suggested fix: add `\set ON_ERROR_STOP on` at the top of each file, as `refund_retry_backoff_test.sql` does.
- Live step implied: none.
