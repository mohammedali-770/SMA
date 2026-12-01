# DBT-09 findings: SQL test suites (Lazywait POS sync)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `lazywait_confirmation_lifecycle_test.sql` (1-140, 141-273),
`lazywait_delivery_sync_test.sql` (1-208), `lazywait_fencing_test.sql` (1-230,
231-463), `lazywait_mapping_test.sql` (1-134),
`lazywait_presend_concurrency_test.sql` (1-156). For context, not as part of
this package: `.github/sql-ci/run.sh` (120-240), `.github/sql-ci/known-failing.txt`
(whole file), `.github/sql-ci/harness.sql` (the `jwt_has_aal2` stub at 54-61),
`.github/sql-ci/bootstrap.sql` (the `auth.*` stubs, found by grep at 169-224),
`apps/mobile/src/features/orders/orderConfirmation.ts` (45-62),
`supabase/functions/lazywait-sync/index.ts` (144, 157), and the effective
definitions of every function the suites call, read with `pg_get_functiondef`
on a template clone.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_09_<n>` and `audit_dbt_09_m<n>`, all
dropped afterwards. The template was not modified. Nothing live was read or
written.

- All five suites were run the way `run.sh:164-166` runs them (`psql -X -q -v
ON_ERROR_STOP=1`, with `test.dblink_conninfo` set to the clone first). Four
  exit 0. `lazywait_mapping_test.sql` exits 3 with `ERROR:  STATUS
products.total`, which is its quarantine entry in `known-failing.txt`.
- `lazywait_presend_concurrency_test.sql` really runs here, not skips: it
  printed `CONCURRENCY 1 OK` and `CONCURRENCY 2 OK` (dblink is available,
  `pg_available_extensions` lists it).
- Eight one-line mutants were built from `pg_get_functiondef` on a clone, each
  checked to change exactly one line, applied to a fresh clone, and the suite
  run. Scratch script: `dbt09/mut.sh` in the session scratchpad.

| Mutant | Function changed                                                                       | Suite(s)                                                            | Result                                           |
| ------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------ |
| M1     | `record_lazywait_sync`: `then p_patch->>'pos_confirmation_reason'` becomes `then null` | lifecycle, reap, order_read_contracts                               | survives all three                               |
| M2     | `reap_stale_lazywait_syncs`: summary key `recovered_synced` renamed                    | lifecycle, reap, cancelled_order_followups, cancelled_orders_guard  | survives all four                                |
| M3     | `claim_lazywait_sync_batch`: deadline predicate replaced by `true`                     | lifecycle                                                           | killed, `CASE 3 FAILED ... got 2`                |
| M4     | `lazywait_mapping_status`: adds the `secret_config` object to its output               | mapping (as committed)                                              | same `STATUS products.total` as unmutated        |
| M4     | same                                                                                   | mapping with line 100 neutralised (scratch copy)                    | killed, `SECRET LEAK in mapping status`          |
| M5     | `lazywait_mapping_status`: `if not public.is_staff()` becomes `if false`               | mapping (as committed)                                              | same `STATUS products.total` as unmutated        |
| M5     | same                                                                                   | mapping with line 100 neutralised                                   | killed, `EXPECTED 42501: customer status`        |
| M6     | `begin_lazywait_create_attempt`: deadline check `if now() >= ...` becomes `if false`   | fencing                                                             | killed, `GATE FAILED: expected deadline_expired` |
| M7     | `list_pos_confirmation_required`: `if not public.is_admin()` becomes `if false`        | lifecycle                                                           | killed, `CASE 6 FAILED: non-admin was allowed`   |
| M8     | `pos_sync_status_matches`: `pos_retrying` deadline clause removed                      | fencing, presend_concurrency, lifecycle, reap, order_read_contracts | survives all five                                |

Every grep relied on below was first checked on a known positive:
`list_pos_confirmation_required` matches this package's lifecycle suite and
`lazywait_reap_test.sql`; `lazywait_mapping_status` matches
`lazywait_mapping_test.sql` and `src/lib/api.ts`.

### F-DBT-09-001 The quarantined mapping suite leaves the api_token non-leak check and the customer gate unguarded in CI, for a stale fixture count

- Severity: medium
- Aspect: tests, authorization, secrets
- Where: `supabase/tests/lazywait_mapping_test.sql:100`; `.github/sql-ci/known-failing.txt` (entry `lazywait_mapping_test.sql`); guarded function `public.lazywait_mapping_status()`
- Effective: yes
- What is wrong: The suite fails at line 100, `if (v_status#>>'{products,total}')::int  <> 1 then raise exception 'STATUS products.total'`, because `run.sh:121` loads `supabase/seed.sql` into the template, which adds 4 products, so the total is 5. The fixture assumption is the only defect: with that one line neutralised, every later case passes. But because the suite aborts at line 100, the cases after it never execute in CI: the `secrets_configured` and `readiness.no_blocked_orders` checks (101-104), the api_token non-leak check (106-109), the customer 42501 denial (111-117) and the clear-mapping cases (119-129). `run.sh` treats any failure of a quarantined suite as `known`, so a mutant that leaks the token or removes the staff gate produces exactly the same CI outcome as the correct function. `known-failing.txt` describes the entry only as "STATUS products.total — assertion about a products column", which does not tell a reader that the secret-leak guard is what is switched off. No other suite calls `lazywait_mapping_status`, `set_lazywait_mapping` or `clear_lazywait_mapping` (grep of `supabase/tests`).
- Evidence: unmodified run on a clone: `psql:supabase/tests/lazywait_mapping_test.sql:132: ERROR:  STATUS products.total`, rc 3. Scratch copy with line 100 replaced by a notice: `NOTICE:  products.total=5` then `ALL MAPPING RPC CASES PASSED`, rc 0. Mutants M4 and M5 in the table above: identical `STATUS products.total` under the committed suite; killed by the scratch copy (`SECRET LEAK in mapping status`, `EXPECTED 42501: customer status`). Effective gate: `if not public.is_staff() then raise exception 'Only staff may view Lazywait mapping status' using errcode = '42501'`. `lazywait_mapping_status` is executable by `authenticated` (`has_function_privilege` true) and is called from `src/lib/api.ts`.
- How to reproduce or confirm: clone `sma_chain_template`, run the suite with `psql -v ON_ERROR_STOP=1 -f`; then apply M4 (add `'leak', (select secret_config from public.integration_settings where provider_type='lazywait'),` after `'secrets_configured', v_secrets,`) and run again: same error text.
- Impact: a future change to `lazywait_mapping_status` that returns the stored Lazywait api_token to any staff caller (accountant, branch staff, call centre all pass `is_staff()`), or that drops the staff gate, would merge green. The function today does not leak (measured: the scratch run's payload contains no `api_token`).
- Confidence: confirmed by execution and mutants.
- Suggested fix: make line 100 relative to the seeded count (or count only fixture rows) and remove the quarantine entry; the self-cleaning list will then enforce it.
- Live step implied: none.

### F-DBT-09-002 Assertions written as `<>` against nullable values cannot detect the "value missing" form of the defect they name

- Severity: low
- Aspect: tests
- Where: `supabase/tests/lazywait_confirmation_lifecycle_test.sql:56` (`v_st2 <> v_st`), `:96` (`pos_confirmation_reason <> 'timeout'`), `:143` (`lazywait_ref <> 'REF_X'`), `:155-156` (`sync_next_attempt_at <> ...`), `:167-170` and `:176-178` (reaper summary keys cast and compared with `<>`, joined by `or`); `supabase/tests/lazywait_fencing_test.sql:49` (`pos_create_attempt_token <> 'tok-A'`), `:289` (`claim_token <> 'OWNER'`); `supabase/tests/lazywait_delivery_sync_test.sql:193`, `:196`, `:200` (`lazywait_requeue_eligibility(...) <> ...`, a `text` return); `supabase/tests/lazywait_mapping_test.sql:65-70`, `:75`
- Effective: yes
- What is wrong: each of these columns or returns is nullable (`information_schema.columns`: `orders.pos_confirmation_reason`, `lazywait_ref`, `pos_create_attempt_token`, `sync_next_attempt_at`, `pos_sync_started_at` and `notification_log.claim_token` are all `is_nullable = YES`), and `NULL <> 'x'` is NULL, so `if ... then raise` does not fire. The message "CASE 4 FAILED: reason not persisted" cannot fire when the reason is not persisted, which is the defect it names. The reaper summary check passes on a summary with no keys at all, because `null or null or null or null` is NULL.
- Evidence: demo on a clone: `record_lazywait_sync` called with the reason omitted, then the line 96 check run verbatim: `NOTICE:  demoA reason=<NULL>` then `the CASE 4 reason check did NOT fire although the reason is null`. The line 167-170 check run against `'{}'::jsonb`: `an empty summary passed the CASE 5 count check`. Mutants M1 (reason not persisted) and M2 (summary key renamed) survive every suite that calls those functions. The worker reads that key with a default, `Number(reaped.recovered_synced ?? 0)` at `supabase/functions/lazywait-sync/index.ts:157`, so a renamed key would silently report zero recoveries.
- How to reproduce or confirm: run `dbt09/demo.sql` (scratchpad) on a clone, or apply M1/M2 and run `lazywait_confirmation_lifecycle_test.sql` (exit 0).
- Impact: these suites would stay green if the reason column, the reaper summary or a token stopped being written. Today the functions write them (all suites pass and the reaper notice prints all six keys).
- Confidence: confirmed by execution.
- Suggested fix: use `is distinct from` in these assertions.
- Live step implied: none.

### F-DBT-09-003 Lifecycle Case 6 claims to test the dashboard RPC's shape and safe fields, but only tests denial, and counts any error as denial

- Severity: low
- Aspect: tests, authorization, truth of comments
- Where: `supabase/tests/lazywait_confirmation_lifecycle_test.sql:183-194`; function `public.list_pos_confirmation_required(integer)`
- Effective: yes
- What is wrong: the header says "is_admin()-gated and returns {total, items} with safe fields only". The body calls the function with null claims inside `exception when others then v_denied := true`, so any error counts as a pass, including the function not existing. Nothing in the case calls it as an admin or inspects the payload. `lazywait_reap_test.sql:157-164` does call it as admin but checks only which ids appear; no suite pins the field set. The denial is also only the role half: the harness replaces `jwt_has_aal2()` with `select true` (`.github/sql-ci/harness.sql:61`), so no suite here can show that an admin without AAL2 is refused.
- Evidence: demo with a nonexistent function name in the same block: `NOTICE:  demoC: a missing function counted as denial`. What Case 6 actually catches today: `sqlstate=42501 msg=Only admins may view orders requiring verification`. Mutant M7 (gate removed) is killed, so the denial half does work. Effective field list (template): `id, order_number, order_type, total, created_at, pos_sync_started_at, first_pos_sync_failure_at, reason`, with no customer name or phone.
- How to reproduce or confirm: replace the function name on line 190 with a nonexistent one in a scratch copy and run it: exit 0.
- Impact: a regression that adds customer PII to the verification feed, or that renames the function (making the case vacuous), would not fail this suite. The effective function returns no PII today.
- Confidence: confirmed.
- Suggested fix: catch `sqlstate '42501'` only, and add an admin call that asserts the exact key set of `items[0]`.
- Live step implied: none.

### F-DBT-09-004 The `pos_retrying` deadline clause of `pos_sync_status_matches` is exercised by no suite

- Severity: low
- Aspect: tests, failure, customer messaging
- Where: function `public.pos_sync_status_matches(text,text,text,timestamptz,timestamptz)`, `pos_retrying` branch `and (p_deadline_at is null or now() < p_deadline_at)`; suites `supabase/tests/lazywait_fencing_test.sql:122-155`, `:225-311`
- Effective: yes
- What is wrong: every `pos_retrying` fixture in this package has a live deadline (`now()+interval '9m'`, lines 130 and 237), and the predicate tests at 321-342 cover only `pos_confirmed`. Removing the deadline clause (M8) leaves every suite that touches the claim or pre-send path green.
- Evidence: M8 run against `lazywait_fencing_test.sql`, `lazywait_presend_concurrency_test.sql`, `lazywait_confirmation_lifecycle_test.sql`, `lazywait_reap_test.sql` and `order_read_contracts_test.sql` (every suite matching `pos_retrying|claim_pos_sync_notification|validate_pos_sync`): rc 0 for all five.
- How to reproduce or confirm: apply M8 to a clone and run those five suites.
- Impact: if the clause were lost, a queued "we are retrying" push could be claimed and sent for an order whose 10-minute window had already closed, contradicting the later failure message. Today the clause is present in the effective body.
- Confidence: confirmed by mutant.
- Suggested fix: add one `pos_retrying` row with `pos_sync_deadline_at` in the past and assert `superseded`.
- Live step implied: none.

### F-DBT-09-005 Comments in the suites overstate or misdescribe what they test

- Severity: low
- Aspect: truth of comments, tests
- Where: `supabase/tests/lazywait_fencing_test.sql:316-317`, `:97`, `:76`, `:304`; `supabase/tests/lazywait_confirmation_lifecycle_test.sql:13`; `supabase/tests/lazywait_mapping_test.sql:103`
- Effective: yes
- What is wrong:
  - fencing 316-317 says the mobile rule uses "JS .trim(), which strips the full ASCII whitespace set — space, tab, newline, CR, FF, VT". JavaScript `trim()` also strips Unicode spaces, NBSP and the BOM, as the same file says at 389-391 and as `pos_sync_status_matches`' own comment says ("incl. Unicode/BOM"). The mobile rule is `typeof ref === 'string' && ref.trim().length > 0` (`apps/mobile/src/features/orders/orderConfirmation.ts:57-58`). The block's assertions are right; its description is wrong.
  - fencing 97 says "Two concurrent claims"; the two calls are sequential in one transaction. The concurrent case is in the presend suite.
  - fencing 76 and 304 say "Empty/NULL token is rejected"; only `''` is passed. NULL is in fact rejected (measured: `sqlstate=22004` for both functions), so the gap is in coverage, not behaviour.
  - lifecycle 13 says safe outcomes retry "only inside 5 attempts AND a 10-minute deadline"; no case here reaches the attempt ceiling (the only failed row has `sync_attempt_count` 2).
  - mapping 103 says "only 1 product mapped == total"; on the harness the total is 5 (F-DBT-09-001).
- Evidence: the quoted lines above; the measured NULL rejection and the effective predicate body.
- How to reproduce or confirm: read the lines; for NULL, call `begin_lazywait_create_attempt(<id>, null)` on a clone.
- Impact: a reader trusts coverage that is not there; small.
- Confidence: confirmed.
- Suggested fix: correct the comments, and add the NULL-token and attempt-ceiling cases if they are wanted here.
- Live step implied: none.

### F-DBT-09-006 Fixture robustness: the presend suite commits and leaves a row, its busy check is timing-based, and the delivery suite depends on the seed

- Severity: info
- Aspect: tests
- Where: `supabase/tests/lazywait_presend_concurrency_test.sql:7-9`, `:30-35`, `:71-75`, `:133-137`, `:154-156`; `supabase/tests/lazywait_delivery_sync_test.sql:16`, `:26-183`
- Effective: yes
- What is wrong:
  - The presend suite has no `begin`/`rollback`; it commits its fixtures, which is deliberate (header 23-27) because dblink backends must see them. Its cleanup deletes the order and notification rows but not the committed `branches` row `b...ff`. Harmless in CI, where each suite gets its own clone (`run.sh:147-150`), but not "committed cleanup" of everything it wrote.
  - `create extension dblink` failures are swallowed (`exception when others then null`) and the suite then reports SKIP with exit 0. With `run.sh:165` setting the conninfo and dblink available, it runs; on a runner without dblink it would pass silently.
  - The serialisation check is `pg_sleep(0.3)` then `dblink_is_busy(...) <> 1`. A validator that is slow but not blocked also reads busy, so the check can pass without proving a lock wait; a lock-wait check through `pg_stat_activity.wait_event_type = 'Lock'` would prove it.
  - The delivery suite inserts orders against the seed branch whose id ends `0001`, which exists only because `run.sh:121` loads `supabase/seed.sql`; its siblings in this package say they avoid the seed on purpose.
- Evidence: the lines cited; the clone run printed both `CONCURRENCY ... OK` notices.
- How to reproduce or confirm: run the presend suite on a clone and select the branch row afterwards.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: none needed; optionally assert the lock wait directly and delete the branch row in cleanup.
- Live step implied: none.

### F-DBT-09-007 `begin_lazywait_create_attempt` accepts a whitespace-only attempt token

- Severity: info
- Aspect: inputs
- Where: function `public.begin_lazywait_create_attempt(uuid, text)`, guard `if p_attempt_token is null or p_attempt_token = '' then`; tested at `supabase/tests/lazywait_fencing_test.sql:77-80`
- Effective: yes
- What is wrong: the guard rejects NULL and `''` but not `'   '`, which enters the send phase and is stored as the fence token.
- Evidence: on a clone, `begin_lazywait_create_attempt(<syncing order>, '   ')` returned `ready_to_send`.
- How to reproduce or confirm: as above.
- Impact: none found. The function is not executable by `anon` or `authenticated` (`has_function_privilege` false for both), and the token is generated by the worker, so no client controls it.
- Confidence: confirmed.
- Suggested fix: none required; `btrim` in the guard would make it match the claim-token guards' intent.
- Live step implied: none.

## What could not be verified

- Whether CI's runner has dblink available, which decides whether the presend
  suite runs or skips there: this audit has no CI log. Locally it runs.
- Production parity: these suites run against the local harness, where
  `jwt_has_aal2()` is `select true` and `auth.*` are stubs, so the AAL2 half of
  every gate these suites touch is unproven by them (recorded for SQH-01 in
  `notes/xref/DBT-09.md`).
