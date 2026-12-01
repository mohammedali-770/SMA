# DBT-19 findings

Package: five SQL suites, `order_note_length_test.sql`,
`order_read_contracts_test.sql`, `order_refund_claim_liveness_test.sql`,
`otp_login_rate_limit_test.sql` and `otp_retention_sweep_test.sql`. Each was
read in full, line 1 to the last, from the pinned working copy.

Execution: every suite was run the way `.github/sql-ci/run.sh` runs it
(`psql -X -q -v ON_ERROR_STOP=1`, one clone of `sma_chain_template` per suite,
`test.dblink_conninfo` pointing at that clone). Locally the conninfo needs
`user=postgres`, because dblink connects from the server process and the socket
uses peer authentication; with that, all five pass unmodified, including both
dblink cases. Then mutants were applied to fresh clones, one property each, and
the suites re-run. Every clone (`audit_dbt_19_*`) was dropped afterwards and
the template was never written to.

| Mutant                                                                                                            | Suite(s) run                                   | Result                                      |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------- |
| M1: `order_items_select` replaced by `using (true)`                                                               | all 9 suites that name `order_items`           | survives (F-DBT-19-001)                     |
| M2: `purge_expired_otp_records` reservation retention `2 days` to `21 hours`                                      | `otp_retention_sweep`                          | survives (F-DBT-19-004)                     |
| M3: `pg_advisory_xact_lock` removed from `otp_reserve_send`                                                       | `otp_login_rate_limit`                         | killed, case 8 reports `NOT_SERIALISED`     |
| M4: `claim_order_refund` reduced to one `for update skip locked limit 1`, no due check, no orders update          | liveness plus 3 other claim suites             | liveness survives; the other three kill it  |
| M4b: only the scan loop replaced by the pre-fix `for update skip locked limit 1` (due check and exclusion kept)   | the same 4 claim suites                        | survives all 4 (F-DBT-19-002)               |
| M5: `trg_checkout_sessions_note_length` made `BEFORE INSERT` only                                                 | `order_note_length`                            | survives (F-DBT-19-005)                     |
| M6: `claim_order_refund` body replaced by `begin return; end`                                                     | `order_refund_claim_liveness`                  | killed, then fixtures left behind (F-DBT-19-003) |

No critical or high findings.

### F-DBT-19-001 order_read_contracts CASE 6 cannot fail: no order_items row exists when it runs, so an order_items policy open to every signed-in user passes every suite

- Severity: medium
- Aspect: tests, authorization, data
- Where: supabase/tests/order_read_contracts_test.sql:268-297 (CASE 6) and the fixture at 63-100; the policy is `order_items_select` on `public.order_items`, `using (caller_can_read_order(order_id))`; `order_item_modifiers_select` is named in the comment at 269-271 and never exercised
- Effective: yes (the suite is not quarantined in `.github/sql-ci/known-failing.txt` and runs in CI)
- What is wrong: the fixture inserts one order and no order lines (lines 87-91). CASE 6 then asserts "The owner may read their lines" with `if v_n is null` (line 280), which cannot fail because `count(*)` never returns null, and "A different customer may not" with `if v_n <> 0` (line 285), which is guaranteed by an empty table. CASE 10, the only case that creates order lines, runs later. The join check at 290-295 is real, but it tests a column privilege on `orders`, not row scoping on `order_items`. `order_item_modifiers` is mentioned at 269 and never queried.
- Evidence: on a clone, `select count(*) from public.order_items` returned 0 before the suite. Mutant M1: `drop policy order_items_select on public.order_items; create policy order_items_select on public.order_items for select to authenticated using (true);`. With it, `admin_ranged_orders_and_stats`, `export_my_data`, `moyasar_begin_attempt`, `order_item_notes`, `order_modifier_contract`, `order_read_contracts`, `place_order_variants` and `security_performance_hardening` all exit 0. `server_input_bounds` exits 3 at line 827, and so does its unmutated run: its own dblink connection fails on local peer authentication, after its earlier cases have passed under the mutant.
- How to reproduce or confirm: clone `sma_chain_template`, apply M1, run `psql -X -v ON_ERROR_STOP=1 -c "select set_config('test.dblink_conninfo','host=/var/run/postgresql user=postgres dbname=<clone>',false)" -f supabase/tests/order_read_contracts_test.sql`. It exits 0 and prints `CASE 6 ok`.
- Impact: order lines carry product names, prices and the customer's per-line kitchen `note`. A migration that loosened `order_items_select` or `caller_can_read_order` would pass every SQL gate, and every signed-in customer could read every other customer's order lines through PostgREST. That is cross-account exposure under §3.3. Nothing is exposed today: the effective policy delegates to `caller_can_read_order`.
- Confidence: confirmed (executed locally; 8 of 9 candidate suites exit 0 under the mutant, the ninth fails for an unrelated environmental reason). Suites that do not name `order_items` were not run against the mutant.
- Suggested fix: seed one order line (and one modifier) for the fixture customer before CASE 6. Assert the owner count equals that number and the other customer's count is 0. Add the same pair for `order_item_modifiers`.
- Live step implied: none (test-only change).

### F-DBT-19-002 The claim liveness suite passes against the pre-fix query form it was written to rule out

- Severity: low
- Aspect: tests, concurrency, truth of comments
- Where: supabase/tests/order_refund_claim_liveness_test.sql:5-20 (header), 70-89 (the asserted case); function `public.claim_order_refund(text, uuid[])`
- Effective: yes
- What is wrong: the header says the property under test is that "an unavailable FIRST candidate must not prevent a later eligible refund from being claimed", and that the earlier `for update skip locked limit 1` form "could yield ZERO rows" (lines 5-9). The scenario asserted is a first candidate row-locked by a second session (lines 71-76). `skip locked` already skips such a row, so the old form passes too. The "HONEST LIMIT" paragraph (15-20) concedes that the race itself cannot be forced. That concession does not change the outcome: no claim suite in the tree distinguishes the fixed loop from the old form. The header also says candidates are scanned "oldest-first" (line 6), but the live body orders by `updated_at, created_at, id` (least recently touched, since the 2026-10-13 refund-ordering migration). Here `updated_at` ties, so `created_at` decides, and the test still reaches the intended row.
- Evidence: M4b replaces only the `for v_id in ... loop` block of the template body with `select * into v_row ... order by updated_at, created_at, id for update skip locked limit 1; v_found := found;` and keeps the due check, the exclusion list and the orders update. `order_refund_claim_liveness`, `order_confirmation_state_machine`, `payment_refund_visibility` and `refund_retry_backoff` all exit 0. The suite also sets no `lock_timeout`. A regression to a plain `for update` would wait on the locker connection, which sits idle in its transaction, so the suite would hang until the CI job times out instead of failing.
- How to reproduce or confirm: build M4b from `pg_get_functiondef('public.claim_order_refund(text,uuid[])'::regprocedure)` on a clone, apply it, and run the four suites with a dblink conninfo.
- Impact: the suite is a valid guard for single-claim safety and for not stealing a locked lease, but its title property is unguarded. A reviewer reading "LIVENESS OK" would believe more is pinned than is.
- Confidence: confirmed (executed).
- Suggested fix: rename the property in the header to what is asserted, and correct "oldest-first". If liveness is to be pinned, add a deterministic case: a first candidate that is no longer `pending` (or not yet due) under the lock while still in the scan's snapshot. Set `lock_timeout` so that a blocking regression fails fast.
- Live step implied: none.

### F-DBT-19-003 Liveness suite: the failure-path cleanup is rolled back by its own re-raise, and two fixture lines are stale

- Severity: low
- Aspect: tests, failure, dead code
- Where: supabase/tests/order_refund_claim_liveness_test.sql:132-141 (exception handler), 25 (`set_config`), 59-66 (fixture)
- Effective: yes
- What is wrong: (a) the handler comment says "Never leave a stray connection or committed fixture behind on failure" (line 133). The local `delete`s at 137-138 run inside the DO block's transaction, and the `raise;` at 141 aborts that transaction, so they are rolled back. The fixtures were committed through `dblink_exec` (lines 52-68) and stay. Only the `dblink_disconnect` (not transactional) is effective. (b) Line 25, `select set_config('test.is_admin', 'true', true)`, runs as its own autocommit statement with `is_local = true`, so it lapses before the DO block starts. It is also unneeded, because `claim_order_refund` has no admin gate and the block runs as the superuser. (c) The fixture refunds use provider `'tap'` (lines 65-66) after the tree moved to Moyasar-only. `order_refunds` has no provider check (constraints on the clone: amount, status, two FKs, pkey), so this does not fail.
- Evidence: mutant M6 (`update pg_proc set prosrc = 'begin return; end'` for `claim_order_refund`) makes the suite raise `LIVENESS FAILED: claim returned nothing ...`. Afterwards, on the same clone, both fixed-id refunds and both fixed-id orders are still present (`count = 2` each).
- How to reproduce or confirm: as in the Evidence line, then select the two fixture refund ids from `public.order_refunds`.
- Impact: none in CI, where each suite runs on a throwaway clone that is dropped. A developer re-running the suite on a reused database after a failure keeps the committed rows. The next run deletes them at lines 54-55, so the suite is self-healing. The comment misstates what the handler achieves.
- Confidence: confirmed (executed).
- Suggested fix: run the failure-path cleanup through a fresh dblink connection (the lock holder is already gone at that point), or drop the claim. Delete line 25, and use a current provider name in the fixture.
- Live step implied: none.

### F-DBT-19-004 OTP retention suite does not test at the boundary it claims, and misses a retention shorter than the limiter's daily window

- Severity: low
- Aspect: tests, inputs, time
- Where: supabase/tests/otp_retention_sweep_test.sql:10-24 (header), 47-52 and 85-89 (fixtures); function `public.purge_expired_otp_records()`; the limiter it protects is `public.otp_reserve_send`, which counts `created_at > now() - interval '1 day'`
- Effective: yes
- What is wrong: the header says "Both bounds are asserted at the boundary, not past it" (line 14). The challenge fixtures sit at 2 days and 23 hours past expiry, so any grace in the open interval of 23 to 48 hours passes, not only 24 hours. The reservation fixtures sit at 3 days, 20 hours and 30 minutes, so any retention in the open interval of 20 to 72 hours passes. A retention between 20 and 24 hours would delete rows that `otp_reserve_send` still counts against the daily cap. That is exactly the harm the header names: "hands a fresh rate-limit allowance to a number that has already spent it" (lines 13-14).
- Evidence: mutant M2 (`sed "s/interval '2 days'/interval '21 hours'/"` on the template's `pg_get_functiondef` of the function) passes all seven cases with exit 0. `now()` is the transaction start time, shared by fixtures and sweep, so the boundaries in this file are exact and a fixture just past 24 hours would decide.
- How to reproduce or confirm: apply M2 to a clone and run the suite.
- Impact: a future edit that shortens reservation retention below one day (to "tidy" the table) would pass CI. It would silently relax the 10-per-day OTP send limit for numbers whose sends are 21 to 24 hours old, which is an anti-abuse and cost control on WhatsApp sends.
- Confidence: confirmed (executed).
- Suggested fix: add a reservation at `1 day 1 minute` that must survive (and arguably one at just under 2 days). Add a challenge at `24 hours 1 minute` past expiry that must be deleted, so both edges are pinned.
- Live step implied: none.

### F-DBT-19-005 order_note_length: an INSERT-only guard on checkout_sessions passes, and two comments overstate parity with the client

- Severity: low
- Aspect: tests, inputs, truth of comments
- Where: supabase/tests/order_note_length_test.sql:223-253 (CASE 5), 64-67 and 87 (comments); trigger `trg_checkout_sessions_note_length` and function `public.order_note_normalized(text)`
- Effective: yes
- What is wrong: (a) CASE 5 covers INSERT on `checkout_sessions` only. CASE 4 covers UPDATE only on `orders`. The live trigger is `BEFORE INSERT OR UPDATE OF notes`, but nothing pins the UPDATE half on `checkout_sessions`. (b) Line 87 says `char_length()` "counts characters, matching the client's String.length". JavaScript `String.length` counts UTF-16 code units, so an emoji counts 2 on the client (`apps/mobile/src/features/order/orderNote.ts:66-67`, `(raw ?? '').trim()` then `value.length`) and 1 on the server. (c) Lines 64-67 say "every whitespace character is asserted by code point". The server trim set is space, chr(9) to chr(13) and chr(160) only (`order_note_normalized`). JavaScript `trim()` also strips U+2028, U+3000, U+FEFF and other Unicode spaces. Zero-width characters are trimmed by neither, so a note of two U+200B characters is stored as a non-null "blank" note.
- Evidence: M5 (`drop trigger ...; create trigger trg_checkout_sessions_note_length before insert on public.checkout_sessions ...`) passes all six cases with exit 0. On the clone, `order_note_is_acceptable(chr(12288)||repeat('x',280)||chr(8232))` returns `f` (U+3000 and U+2028 are not trimmed), and `order_note_normalized(chr(8203)||chr(8203))` returns the two characters rather than null.
- How to reproduce or confirm: as above, on a template clone.
- Impact: small. The client trims and measures more strictly before sending, so ordinary app traffic never meets the difference. A direct `place_customer_order` caller, or a future path that updates a session's note, is where the gaps show. The comments would mislead someone relying on "the server normalizes identically" (`orderNote.ts:79-83`).
- Confidence: confirmed (executed, and `String.length` semantics are standard ECMAScript).
- Suggested fix: add an `update public.checkout_sessions set notes = repeat('x', 281)` refusal to CASE 5. Correct both comments, or widen the server trim set and the test together if parity is the intent.
- Live step implied: none for the test. Widening the trim set would be a migration (§5 apply).

### F-DBT-19-006 order_read_contracts: a placeholder bug the file says it fixed, a field list that contradicts CASE 1, and a "recursive" scan that is flat

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/order_read_contracts_test.sql:311-312 (CASE 7), 463-466 (CASE 10), 579-581 (CASE 12)
- Effective: yes
- What is wrong: (a) lines 204-207 record that plpgsql `RAISE` substitutes `%`, not `%s`, and that the old text printed "notess". CASE 7's message at line 311 still reads `'CASE 7 FAILED: customer could call %s (%s)'`. (b) CASE 10 lists `notes` among the "internal" fields the wrapper must not return (line 464). CASE 1 (lines 111-115) and CASE 2 (186-188) establish `notes` as the customer's own, granted column. The assertion is still true today because the wrapper omits `notes`, but the two cases encode opposite intents. (c) CASE 12 is titled "recursive value scan" (line 579). It concatenates the granted columns of the visible row and runs one regex over the result. Nothing recurses, and it sees only the one fixture order.
- Evidence: running `raise exception 'CASE 7 FAILED: customer could call %s (%s)', 'admin_list_orders', '42501'` on a clone prints `customer could call admin_list_orderss (42501s)`.
- How to reproduce or confirm: as above.
- Impact: messages and labels only. The assertions themselves are sound. A failing CASE 7 would print a misleading function name, and a future change returning `notes` from the wrapper would be refused by CASE 10 for a reason CASE 1 contradicts.
- Confidence: confirmed.
- Suggested fix: change `%s` to `%` at line 311. Decide whether `notes` belongs in the wrapper's projection, and make CASE 10 agree with CASE 1. Retitle CASE 12.
- Live step implied: none.

## Not verified

- `server_input_bounds_test.sql` case 11 under mutant M1: its dblink connection fails on local peer authentication whether or not the mutant is applied, so that one case was not executed here. Its subject is order rate limits, not row scoping.
- Whether Production's `order_items_select` and `claim_order_refund` match the template: no live reads (out of scope for this package).
- The Production claims in the suites' headers (for example, the oldest `otp_challenges` row being two months old, `otp_retention_sweep_test.sql:7-8`): unknown, no live access.
