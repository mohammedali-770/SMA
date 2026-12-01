# DBT-10 findings: SQL test suites (Lazywait reaper, requeue, sync health summary, sync scheduler)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/lazywait_reap_test.sql` (1-248),
`supabase/tests/lazywait_requeue_test.sql` (1-184),
`supabase/tests/lazywait_sync_health_summary_test.sql` (1-413),
`supabase/tests/lazywait_sync_scheduler_test.sql` (1-282).

For context, not as part of this package: the effective bodies of
`reap_stale_lazywait_syncs` (197 lines), `lazywait_requeue_eligibility` (21),
`requeue_lazywait_order` (55), `lazywait_sync_health_summary` (199),
`invoke_lazywait_sync_processor` (143), `list_pos_confirmation_required` (37),
`claim_lazywait_sync_batch` (26), `lazywait_pos_ref_is_usable`,
`set_pos_sync_deadline`, `normalize_known_pos_failure_for_manual_resend` and
`normalize_manual_pos_sync_notification`, and the view
`lazywait_sync_cron_health`, all dumped in full with `pg_get_functiondef` /
`pg_get_viewdef` from `sma_chain_template`; the trigger list on
`public.orders`; `.github/sql-ci/known-failing.txt` (in full);
`.github/sql-ci/bootstrap.sql:330-353` and `:466-532` (pg_net and vault stubs);
`.github/sql-ci/run.sh:1-80`. Last definitions were located with
`grep -ln "function public.<name>" supabase/migrations/*.sql` (positive control:
the same grep finds `20260721150000_lazywait_sync_health_summary.sql` for the
health function).

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_10_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- Each suite run as `run.sh` runs it (`psql -X -q -v ON_ERROR_STOP=1 -f`):
  reap, requeue and health exit 0 with every case notice; scheduler exits 3 at
  line 280 (`READONLY FAILED`), as quarantined.
- Mutation testing: each mutant is the effective body with one textual
  substitution asserted to match exactly once, applied to a fresh clone, then
  the suite run. Survivors were then run against every other suite that calls
  the same function (found by grep of `supabase/tests/*.sql`).
  - reaper: 9 mutants; 1 killed here; 1 more killed by siblings; 7 survive all
    four suites (F-DBT-10-002).
  - requeue / eligibility: 3 mutants, all survive this suite; 2 killed by
    `cancelled_order_followups_test.sql` CASE 7; 1 survives every suite
    (F-DBT-10-003).
  - health summary: 8 mutants, 3 killed, 5 survive (F-DBT-10-004, -005).
  - scheduler (on a clone with the harness corrected): 4 mutants, 2 killed, 2
    survive (F-DBT-10-006).

### F-DBT-10-001 The reaper suite runs the reaper with all triggers off and asserts an auto-retry schedule that production removes

- Severity: medium
- Aspect: tests, correctness, truth of comments, order lifecycle
- Where: supabase/tests/lazywait_reap_test.sql:22-23, :28, :79, :175-183; effective objects `public.reap_stale_lazywait_syncs` (20260721120000_lazywait_confirmation_lifecycle.sql:590-600), trigger `aa_normalize_known_pos_failure_for_manual_resend` (20260813143000_manual_only_pos_resend.sql:74-75), `public.claim_lazywait_sync_batch` (20261012120000_cancelled_orders_guard.sql:265)
- Effective: yes
- What is wrong: line 28 sets `session_replication_role = replica` "to skip triggers/FKs for fixtures" and never sets it back, so the reaper call at line 79 also runs with every trigger off. In production the BEFORE UPDATE trigger `aa_normalize_known_pos_failure_for_manual_resend` sets `sync_next_attempt_at := null` whenever the state becomes `failed`, `dead_letter` or `blocked`, and the worker claims only `pending` rows. Case 5 (header :22-23, body :175-183) asserts that a reaped proven-not-sent order is "requeue[d] to 'failed' on the fixed schedule" with `sync_next_attempt_at = pos_sync_started_at + 1 minute`. Neither half is true in production: the schedule is nulled and a `failed` row is never claimed. The suite passes only because the trigger is disabled.
- Evidence: effective trigger body `if new.lazywait_sync_state in ('failed','dead_letter','blocked') then new.sync_next_attempt_at := null;`; effective claim `where lazywait_sync_state = 'pending'`. A scratch copy of the suite with a real branch row and one added line `set local session_replication_role = origin;` before line 79 fails with `CASE 5 FAILED: no next attempt scheduled`; with Case 5's two scheduling checks (:181-183) removed, every other case passes, so this is the only assertion that depends on triggers being off.
- How to reproduce or confirm: clone the template; copy the suite; insert a branch and use it for every fixture (the RI trigger fires once replica is off); insert `set local session_replication_role = origin;` before the `reap_stale_lazywait_syncs(10, 5)` call; run it.
- Impact: the suite documents a retired contract (automatic retry after reaping) for the path that decides whether an order reaches the kitchen. A reader trusting it would believe reaped orders retry by themselves, when since 20260813143000 they need a manual resend. It also means no SQL suite runs the reaper with its production triggers on. The reaper's summary key `requeued` (`reap_stale_lazywait_syncs` return value) counts the same rows and has the same problem.
- Confidence: confirmed by execution.
- Suggested fix: reset `session_replication_role` to `origin` after the fixture insert; change Case 5 to assert the manual-only outcome (`failed`, `sync_next_attempt_at` null, not claimable); update the header and consider renaming the summary key.
- Live step implied: none for the test; a migration if the summary key is renamed.

### F-DBT-10-002 Seven reaper mutations survive every suite that calls the reaper, including removing the lease timeout and nulling the POS reference

- Severity: medium
- Aspect: tests, concurrency, order lifecycle
- Where: supabase/tests/lazywait_reap_test.sql:61-72 (fixtures), :94, :105, :143 (NULL-silent `<>`), :166-173, :185-189; effective `public.reap_stale_lazywait_syncs` (20260721120000_lazywait_confirmation_lifecycle.sql:505, :542, :571, :593-596, :623)
- Effective: yes
- What is wrong: the only young (`updated_at` inside the lease) fixture is `v_young`, which has no reference and no send marker, so it reaches only branch (c). Removing `o.updated_at < v_cutoff` from branch (a) or branch (b) is therefore not detected. Branch (b) is the may-have-sent path: without the cutoff, an order whose worker has just set `pos_create_attempted_at` and is mid-request would be moved to `confirmation_required` and the customer told "verifying" on every reaper run. Case 6 does not check the `pos_failed` notification for a dead-lettered order; no fixture reaches the deadline-based dead letter in branch (c); Case 4 does not check `pos_confirmation_reason`. Lines 94, 105 and 143 compare with `<>`, so a NULL value passes silently: the "ref NOT mutated" check cannot see a reaper that clears the reference.
- Evidence: mutants of the effective body, each run against this suite and against `lazywait_confirmation_lifecycle_test.sql`, `cancelled_order_followups_test.sql` and `cancelled_orders_guard_test.sql`. Survived all four: r1 cutoff removed from branch (b); r2 cutoff removed from branch (a); r3 `... from reaped where new_state = 'dead_letter'` changed to `where false` (no `pos_failed` for a dead-lettered order); r4 the `pos_next_attempt_at(...) > pos_sync_deadline_at then 'dead_letter'` arm removed; r5 `pos_confirmation_reason ... 'connection'` assignment removed; r8 `lazywait_ref = null` added to branch (a); r9 `pos_confirmation_reason = null` in branch (a2). Killed: r7 (timeout multiplied by 10, Case 3 here); r6 (branch (d) disabled) survives this suite but is killed by the lifecycle suite CASE 5 and the guard suite CASE 7.
- How to reproduce or confirm: dump `pg_get_functiondef('public.reap_stale_lazywait_syncs'::regproc)` from a clone, apply one substitution, run the four suites on fresh clones.
- Impact: a regression in the reaper's lease, in the dead-letter customer message, or in preservation of the POS reference would pass CI. The reaper decides between "synced", "needs a human" and "never reached the kitchen"; a wrong decision either strands an order or tells a customer something false. No defect in the effective body was found; this is a test gap on that path.
- Confidence: confirmed by mutation.
- Suggested fix: add young fixtures with a usable ref and with a send marker and assert they are untouched; assert the `pos_failed` row in Case 6; add a fixture whose next slot falls past its deadline; compare with `is distinct from` at :94, :105, :143.
- Live step implied: none.

### F-DBT-10-003 The requeue suite's rejection helper cannot fail, so the eligibility gate can be removed or a may-have-sent order made requeueable unseen

- Severity: medium
- Aspect: tests, order lifecycle (duplicate kitchen ticket), authorization of resend
- Where: supabase/tests/lazywait_requeue_test.sql:29-47 (`pg_temp.reject_requeue`), :52-96 (predicate checks with `<>`), :131-139; effective `public.requeue_lazywait_order` (20261015120000_cancelled_order_followups.sql:282) and `public.lazywait_requeue_eligibility` (20260827120000_lazywait_delivery_sync.sql:128)
- Effective: yes
- What is wrong: inside the helper, when the requeue is wrongly allowed, line 36 raises `'REJECT FAILED (%): requeue was allowed'` with the default SQLSTATE `P0001`. The handler at line 38 catches `P0001` and line 39 checks that `p_reason` occurs in `sqlerrm`. The message it just raised contains `p_reason`, so the check passes. The rollback of the inner block also undoes the requeue's write, so the state check at :43-46 passes too. Every rejection case (:131-139) is therefore vacuous. Separately, every predicate assertion at :52-96 uses `<>`, which passes when the function returns NULL, and `requeue_lazywait_order` tests `v_elig <> 'requeued'`, which treats NULL as eligible.
- Evidence: three mutants. (1) `if v_elig <> 'requeued' then` changed to `if false and ...` in `requeue_lazywait_order`: this suite prints `PREDICATE OK`, `REQUEUE OK`, `AUTH OK`, exit 0. Only `cancelled_order_followups_test.sql` kills it, at `CASE 7 FAILED: an expired order is no longer refused as deadline_expired`. (2) eligibility `then 'deadline_expired'` changed to `then null`: survives here, killed by the same CASE 7. (3) eligibility `when p_marker_at is not null then 'may_have_sent'` changed to `then null`: survives this suite, `cancelled_order_followups_test.sql`, `lazywait_delivery_sync_test.sql` and `lazywait_confirmation_lifecycle_test.sql`. Under mutant (3) an admin could requeue an order whose Create Order may already have reached the POS.
- How to reproduce or confirm: apply one substitution to the dumped body on a clone and run the suites named.
- Impact: the property the suite exists for, that a may-have-sent order is never resent automatically, has no working guard. A regression would send a second Create Order for the same order, which means a duplicate kitchen ticket. The effective functions are correct today.
- Confidence: confirmed by mutation.
- Suggested fix: raise the "requeue was allowed" failure with a SQLSTATE the handler does not catch (or set a flag and raise after the block); compare predicate results with `is distinct from`; consider `if v_elig is distinct from 'requeued'` in the function as well.
- Live step implied: none for the test; a migration if the function's comparison is hardened.

### F-DBT-10-004 The health suite never exercises a 403, 429, other 4xx or transport-error response, and four mutants on those paths survive

- Severity: low
- Aspect: tests, failure visibility
- Where: supabase/tests/lazywait_sync_health_summary_test.sql:46-104, :224-411; effective `public.lazywait_sync_health_summary` (20260721150000_lazywait_sync_health_summary.sql, only definition)
- Effective: yes
- What is wrong: every observed-response fixture is `success_2xx`, `auth_failed` with status 401, `server_error_5xx` or `timeout`. The function's own comment says a 403 deliberately breaks the 401 streak and that any other observed response resets the 5xx streak, and it reads `degraded` when the latest observed response is not a 2xx. None of this is tested.
- Evidence: survivors: h1 `transport_error` removed from the latest-response outcome list; h2 the 401 streak rule `http_status is distinct from 401` changed to `outcome <> 'auth_failed'` (403 would extend the streak); h5 `transport_error` removed from the streak window; h6 the clause `or (v_latest_response_outcome is not null and v_latest_response_outcome <> 'success_2xx')` deleted. Probe on a clone: a 2xx then a newer 403 gives `degraded|0` on the effective body and `healthy|0` under h6. Killed: h3 (tick stale 3 to 30 minutes, STATE(i)), h4 (401 threshold 2 to 3, Phase 2), h8 (`min` to `max` for `oldest_due_at`, Phase 6).
- How to reproduce or confirm: as above, on clones.
- Impact: a regression that reports a rejected trigger secret (403), rate limiting or a transport failure as `healthy` would pass CI. The Lazywait card on the operations health view would then hide a worker that is not running.
- Confidence: confirmed by mutation and probe.
- Suggested fix: add a matrix case per observed outcome (403, 429, 400, transport error) asserting state and both streaks.
- Live step implied: none.

### F-DBT-10-005 Phase 2's tick assertion passes when the tick is missing

- Severity: low
- Aspect: tests
- Where: supabase/tests/lazywait_sync_health_summary_test.sql:59-61
- Effective: yes
- What is wrong: `if (s->>'latest_cron_tick_at')::timestamptz is distinct from null and abs(...) > 5 then raise` does nothing when the value is NULL. No other case asserts that the key is non-null.
- Evidence: mutant h7, `'latest_cron_tick_at', null::timestamptz` in the return object: suite exit 0.
- How to reproduce or confirm: apply h7 to a clone and run the suite.
- Impact: the operator-facing "latest cron tick" field could disappear without CI noticing; `overall_state` is unaffected because it uses the internal variable.
- Confidence: confirmed by mutation.
- Suggested fix: assert non-null first, then the tolerance.
- Live step implied: none.

### F-DBT-10-006 The scheduler suite never runs in CI, and when it does run, Case 13 tests its own UPDATE instead of the driver

- Severity: low
- Aspect: tests, harness fidelity
- Where: supabase/tests/lazywait_sync_scheduler_test.sql:20-37, :113-117, :231-238, :266-267; `.github/sql-ci/known-failing.txt` (entry `lazywait_sync_scheduler_test.sql`); effective `public.invoke_lazywait_sync_processor` (20260720120000_lazywait_sync_scheduler.sql:191, :214)
- Effective: yes
- What is wrong: the suite is quarantined and exits 3 at line 280 with `READONLY FAILED`, so none of its 17 cases runs in CI. The cause is the harness (F-SQH-01-001; this package confirms rather than duplicates it). On a clone with the vault view made non-updatable (`secret || ''`) and bootstrap's `net.http_post(text,jsonb,jsonb,jsonb,integer)` dropped so the suite's own stub is the only overload, the suite passes in full (`ALL LAZYWAIT SYNC SCHEDULER CASES PASSED`). Once it runs, Case 13 (:231-238) claims "a duplicate reconcile cannot overwrite a finalized row", but it executes an UPDATE the test writes itself, with the guard copied into its WHERE clause, and never calls the driver. It cannot fail. The driver's `elsif v_row_count > 1` preflight arm (`lazywait_integration_duplicate`) is unreachable, because `integration_settings_provider_type_key` is a unique index, and it is not tested.
- Evidence: mutants on the corrected clone: s4 removing `and led.outcome in ('starting', 'pending')` (the terminal-row immutability guard) survives; s7 disabling the duplicate arm survives (equivalent: unreachable); s1 (403 mapped to 4xx) is killed by CASE 9; s10 (driver error re-raised) is killed by CASE 5. Template index list: `CREATE UNIQUE INDEX integration_settings_provider_type_key ON public.integration_settings USING btree (provider_type)`.
- How to reproduce or confirm: clone; run `create or replace view vault.decrypted_secrets as select id, name, secret, (secret || '') as decrypted_secret, description, created_at from vault.secrets; drop function net.http_post(text, jsonb, jsonb, jsonb, integer);`; run the suite.
- Impact: the driver that holds the Lazywait trigger secret, and is the only scheduled path that pushes orders to the POS, is unguarded in CI (also F-DBM-05-005). Once un-quarantined, the immutability guard would still be untested: an `expired_unknown` row whose response arrived late could be relabelled.
- Confidence: confirmed by execution and mutation.
- Suggested fix: fix the harness per F-SQH-01-001 and drop the quarantine entry; make Case 13 call the driver after injecting a different response for an already-terminal row.
- Live step implied: none.

### F-DBT-10-007 Stale headers and fixtures in rows that cannot exist in production

- Severity: low
- Aspect: truth of comments, tests
- Where: supabase/tests/lazywait_requeue_test.sql:2-3; supabase/tests/lazywait_sync_health_summary_test.sql:162-176
- Effective: yes
- What is wrong: (a) The requeue header names migration 20260721120000 as the source of both functions. The effective eligibility is 20260827120000 (seven arguments, adding `p_blocked_reason` and its `not_retryable` arm), and the effective requeue is 20261015120000 (adding the `order_cancelled` refusal and `not_found`). This suite exercises neither addition. `delivery_schema_unconfirmed` and `order_cancelled` are referenced by other suites (`lazywait_delivery_sync_test.sql`, `cancelled_order_followups_test.sql`; found by grep, not re-audited here). (b) Phase 6 inserts `failed` orders with a non-null `sync_next_attempt_at` (HS-2 at minus 30 minutes, HS-3 at plus 10 minutes) under replica. In production the manual-resend trigger nulls that column for every `failed` row, so the "future-scheduled is excluded" case (HS-3) is tested only with a row that cannot exist. The reachable form, a `pending` row with a future slot, is not fixtured.
- Evidence: effective eligibility signature `lazywait_requeue_eligibility(p_state text, p_ref text, p_deadline_at timestamp with time zone, p_attempt_count integer, p_marker_at timestamp with time zone, p_order_type text, p_blocked_reason text DEFAULT NULL::text)`; trigger body quoted in F-DBT-10-001.
- How to reproduce or confirm: read the effective definitions on a clone.
- Impact: a reader is pointed at the wrong definitions, and one exclusion branch of the due-order count is proven only on an impossible fixture.
- Confidence: confirmed.
- Suggested fix: update the header; make HS-3 a `pending` row with a future slot.
- Live step implied: none.

### F-DBT-10-008 The health summary counts failed orders as worker-claimable, and the suite pins that

- Severity: low
- Aspect: correctness, failure visibility, truth of comments
- Where: supabase/migrations/20260721150000_lazywait_sync_health_summary.sql:213-229 (`public.lazywait_sync_health_summary`); supabase/tests/lazywait_sync_health_summary_test.sql:162-191
- Effective: yes (only definition)
- What is wrong: the due-order count is commented "orders currently claimable by the worker (state pending/failed and due now)" and selects `lazywait_sync_state in ('pending','failed')`. Since 20260813143000 the worker claims only `pending`, and every `failed` row has a null next slot, so it always counts as due. A failed order that needs a manual resend therefore counts in `due_pending_failed_orders` for as long as it stays failed. Until the next successful tick it also counts in `due_without_success_since`, which turns the card `degraded`, a state that reads as "the worker is behind", not "a human must resend". Phase 6 asserts `due_pending_failed_orders = 2` with a `failed` row counted.
- Evidence: probe on a clone. A 2xx 30 seconds old, then a `syncing` order updated to `failed` with triggers on, gives the row `failed|t` (next slot null). `claim_lazywait_sync_batch(10)` returns 0 rows, and the summary returns `1|degraded`.
- How to reproduce or confirm: as described, inside `begin ... rollback` on a clone.
- Impact: the monitor mixes "waiting for the worker" with "waiting for staff". `oldest_due_at` points at the oldest failed order indefinitely, and a manual-resend backlog is not reported as such. Small, because order-level surfaces exist elsewhere.
- Confidence: confirmed by probe; the operator consequence is inferred.
- Suggested fix: count only `pending` as due, and report failed-awaiting-manual-resend as a separate figure; adjust Phase 6.
- Live step implied: a migration apply.
