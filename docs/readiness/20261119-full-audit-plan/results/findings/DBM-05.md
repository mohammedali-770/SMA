# DBM-05 findings

Package: four migrations, `20260716180000_account_deletion_scheduler_job`,
`20260720120000_lazywait_sync_scheduler`,
`20260721120000_lazywait_confirmation_lifecycle` and
`20260721130000_lazywait_synced_ref_guard`. Every file was read in full, line 1
to the last, from the pinned working copy. Executed on two local clones of
`sma_chain_template` (`audit_dbm_05_1`, `audit_dbm_05_2`), both dropped
afterwards. Every probe ran inside `begin ... rollback`.

No money-path function is defined in this package (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`,
`place_customer_order`, `validate_coupon`, loyalty, comp, refunds: none
appear), so the §5.2 worked orders do not apply to these files.

No critical or high finding. One medium (F-DBM-05-001): since
`20260813143000_manual_only_pos_resend`, the customer is never told about a
proven, non-final POS send failure, because this package's effective
`pos_sync_status_matches` still treats `pos_failed` as matching only
`blocked`/`dead_letter`. Reproduced on the effective chain.

### F-DBM-05-001 A proven non-final POS failure produces a pos_failed event that is always superseded, so the customer is never told

- Severity: medium
- Aspect: correctness, failure visibility, state machine (POS sync, customer notification), tests
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:863-864 (`public.pos_sync_status_matches`, `when 'pos_failed' then p_state in ('blocked','dead_letter')`); :817-819 (`notification_log_pos_sync_uq` on `(order_id, status) where kind = 'pos_sync'`); :647-651 (reaper sweep enqueue `on conflict do nothing`); interacting with supabase/migrations/20260813143000_manual_only_pos_resend.sql:74-75 (`aa_normalize_known_pos_failure_for_manual_resend` nulls `sync_next_attempt_at` for `failed`) and :226-247 (`normalize_manual_pos_sync_notification`, `new.status := 'pos_failed'` at :240, rewrites `pos_retrying` to `pos_failed` when the order is `failed` with no schedule); producer supabase/functions/lazywait-sync/index.ts:622-637 (safe-retry path records `failed` with `p_notify_status: 'pos_retrying'`) and :698-713 (pre-send exception path)
- Effective: yes (`pos_sync_status_matches` has no later definition: `grep -n "function public.pos_sync_status_matches\s*(" supabase/migrations/*.sql` returns only 20260721120000:839; the same grep for `claim_lazywait_sync_batch` returns four files, so the pattern finds redefinitions)
- What is wrong: since 20260813143000 a proven, non-final send failure is parked in `failed` with no automatic schedule, and its `pos_retrying` event is rewritten at insert to `pos_failed`. The canonical predicate still says `pos_failed` matches only `blocked` or `dead_letter`, so `claim_pos_sync_notification` marks that event `superseded` and nothing is sent. When the reaper later dead-letters the order at its deadline it tries to enqueue `pos_failed` again, but the per-(order, status) unique index already holds the superseded row, `on conflict do nothing` drops it, and the customer is never notified at all. CLAUDE.md §7 says the POS outcome owns the customer's first message, including `pos_failed`, and `received` is no longer sent at placement, so this order produces no push.
- Evidence: on `audit_dbm_05_1`: cash pickup order in `syncing`, deadline in the future; `record_lazywait_sync(..., {"lazywait_sync_state":"failed","sync_attempt_count":1,"sync_next_attempt_at":<now+1m>,...}, 'failed','push',null,null,'rate_limited','pos_retrying')` (the worker's 429 call) left the order `failed` with `sync_next_attempt_at` null and one `notification_log` row `pos_failed | pending`; `claim_pos_sync_notification(<id>,'pos_failed','T1')` returned `superseded`; `claim_pos_sync_notification(<id>,'pos_retrying','T2')` returned `no_event`. Second run with the deadline already past: after the same record call and claim (`superseded`), `reap_stale_lazywait_syncs(10,5)` returned `"deadline_failed": 1`, the order became `dead_letter`, the only notification row stayed `pos_failed | superseded`, and a fresh claim returned `duplicate`. No suite covers the shape: `lazywait_confirmation_lifecycle_test.sql`, `lazywait_fencing_test.sql`, `lazywait_reap_test.sql` and `lazywait_presend_concurrency_test.sql` all pass on `audit_dbm_05_2`; `lazywait_fencing_test.sql:276-281` asserts the opposite intent ("pos_failed no longer terminal -> superseded").
- How to reproduce or confirm: clone `sma_chain_template`; insert a branch and a `syncing` cash pickup order with `session_replication_role = replica`; call `record_lazywait_sync` as above; read `notification_log`; call `claim_pos_sync_notification` with `pos_failed`; then set the deadline in the past and call `reap_stale_lazywait_syncs(10,5)`.
- Impact: a customer whose order hit a POS 429 or a worker error before the send (the two paths that record a non-final `failed`) receives no push that the order did not reach the kitchen; the order sits until they notice in the app or staff act. The worker's final-attempt and terminal paths (`dead_letter`, `blocked`) still notify. Rare today (no sync had ever failed per lazywait-sync/index.ts:763), but it is exactly the failure the channel exists for.
- Confidence: confirmed (executed on the effective chain); whether the app's order screen surfaces the failure without a push was not checked here.
- Suggested fix: make `pos_failed` also match a proven, unscheduled `failed` (no ref, no marker), or stop rewriting to a status the predicate rejects; add a suite case for the 429 path end to end.
- Live step implied: a migration apply; possibly a `push-dispatch`/`lazywait-sync` deploy if the fix is made in code instead.

### F-DBM-05-002 pos_next_attempt_at is labelled immutable, calls now(), and is off by one against the TypeScript schedule it claims to mirror

- Severity: low
- Aspect: correctness, truth of comments, duplicate rule (mirror claim)
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:422-444 (`public.pos_next_attempt_at`, `immutable`, `when p_started_at is null then now()`); the caller at :595 and :601 passes `o.sync_attempt_count + 1`; mirror supabase/functions/_shared/lazywait.ts:363-372 (`computePosNextAttempt`, `POS_RETRY_OFFSETS_MIN[completedAttempts]`)
- Effective: yes for the function (only definition); the behaviour is masked since 20260813143000:74-75 nulls `sync_next_attempt_at` on every `failed` row
- What is wrong: the comment says "Immutable + no table access" (:426) and "The SQL reaper and the TS worker share this exact schedule" (:425). `now()` is stable, not immutable. And the two disagree by one slot: after the first attempt the reaper passes `p_attempt = 1`, which returns `p_started_at` (offset 0), while the worker's `computePosNextAttempt(start, 1, ...)` returns `start + 1 min` (offset index 1).
- Evidence: SQL text `when p_attempt <= 1 then p_started_at` (:438) with caller `public.pos_next_attempt_at(o.pos_sync_started_at, o.sync_attempt_count + 1)` (:595); TS `const offsetMin = POS_RETRY_OFFSETS_MIN[completedAttempts] ...` (lazywait.ts:369) with `POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9]` (lazywait.ts:64). `pg_proc.provolatile` on the clone: `i`.
- How to reproduce or confirm: `select public.pos_next_attempt_at(now() - interval '2 min', 1)` returns the start time; compare with `computePosNextAttempt(start, 1, null)`.
- Impact: none observable today, because the manual-only trigger clears the schedule it computes. It would resurface if automatic retry of `failed` were restored, and the false "mirrors exactly" comment would mislead whoever does it.
- Confidence: confirmed by reading; the masking was confirmed by the F-DBM-05-001 run (schedule null after record).
- Suggested fix: mark it `stable`, and either pass the next attempt number or drop the helper with the dead branch.
- Live step implied: a migration apply if changed.

### F-DBM-05-003 The effective reaper dead-letters a cancelled order and queues "We could not send your order" for it

- Severity: low
- Aspect: correctness, state machine, defence in depth
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:636-655 (`reap_stale_lazywait_syncs` branch (d): `where o.lazywait_sync_state in ('pending','failed') and o.pos_sync_deadline_at is not null and o.pos_sync_deadline_at <= now()`, no `status` test, then `insert ... 'pos_failed'`); the only guard is supabase/functions/push-dispatch/index.ts:610-615
- Effective: yes (`reap_stale_lazywait_syncs` last defined here; 20261015120000:59 says it deliberately leaves the reaper unchanged)
- What is wrong: since 20261012120000 the claims skip a cancelled order, so an order cancelled while `pending` stays `pending` until branch (d) moves it to `dead_letter` and enqueues `pos_failed`. The database claim then hands that event out as `claimed`; only the edge function's `order.status === 'cancelled'` check stops the push.
- Evidence: on `audit_dbm_05_1`: order `status = 'cancelled'`, `lazywait_sync_state = 'pending'`, deadline one minute past; `reap_stale_lazywait_syncs(10,5)` returned `"deadline_failed": 1`; the order became `dead_letter` / `pos_sync_deadline_exceeded`; `notification_log` held `pos_failed | pending`; `claim_pos_sync_notification(<id>,'pos_failed','T9')` returned `claimed`.
- How to reproduce or confirm: as above, on a chain clone.
- Impact: a cancelled order is recorded as a POS dead letter, which can count in operations health and watchdog views, and the customer message depends on a single code check in `push-dispatch` whose live deployment state was not verified here.
- Confidence: confirmed for the database behaviour; whether the `push-dispatch` cancelled skip is deployed is unknown (not checked live, by rule).
- Suggested fix: exclude `status = 'cancelled'` from branch (d) (park it as `blocked`/`order_cancelled` like `begin_lazywait_create_attempt` does since 20261015120000), and do not enqueue for it.
- Live step implied: a migration apply.

### F-DBM-05-004 Comments in the lifecycle migration describe a state that is no longer true

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:17-19, :399-400, :425
- Effective: no for :399-400 (inside the superseded first `record_lazywait_sync`); the file's header is a document
- What is wrong: the header says the migration is "REPOSITORY-ONLY / UNAPPLIED (it is not part of the production migration ledger yet)" (:17-18), while docs/MIGRATIONS.md:1696 records it applied as live `20260721082325`. The notification comment says "push-dispatch stays master-flag gated (disabled); this only records the event" (:399-400), while CLAUDE.md §7 records the push master flag enabled since 2026-08-17. :425 claims an exact SQL/TS mirror (see F-DBM-05-002).
- Evidence: the quoted lines; `grep -n "master-flag" supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql` returns `400:  -- stays master-flag gated (disabled)`.
- How to reproduce or confirm: read the lines against docs/MIGRATIONS.md row 40 and CLAUDE.md §7.
- Impact: a reader of the migration can conclude these events never reach customers; they do.
- Confidence: confirmed.
- Suggested fix: none in the migration (applied files are history); note the staleness in docs/LAZYWAIT.md if it repeats the claim.
- Live step implied: none.

### F-DBM-05-005 Neither cron driver in this package has a suite that executes in CI

- Severity: low
- Aspect: tests, outbound requests from the database
- Where: supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:131-272 (`public.invoke_lazywait_sync_processor`); supabase/migrations/20260716180000_account_deletion_scheduler_job.sql:14-54 (`public.invoke_account_deletion_processor`); .github/sql-ci/known-failing.txt (line `lazywait_sync_scheduler_test.sql`)
- Effective: yes (both functions have only this definition)
- What is wrong: the only suite that calls `invoke_lazywait_sync_processor` is quarantined; it fails at its line 280 (`READONLY FAILED: vault.decrypted_secrets.decrypted_secret must be read-only`), so its earlier cases (preflight outcomes, reconciliation, 401/403/429/4xx/5xx/timeout/transport mapping) are not gated. `invoke_account_deletion_processor` is called by no suite: `grep -ln invoke_account_deletion_processor supabase/tests/*.sql` returns nothing, while the same grep for `invoke_lazywait_sync_processor` returns `lazywait_sync_scheduler_test.sql`.
- Evidence: `psql -f supabase/tests/lazywait_sync_scheduler_test.sql` on `audit_dbm_05_2`: `ERROR: READONLY FAILED ...` at line 280, exit 3; known-failing.txt entry quoted above.
- How to reproduce or confirm: run the suite on a chain clone.
- Impact: a regression in the driver that holds the Lazywait trigger secret and the only time-based POS driver, or in the account-deletion driver, would pass CI.
- Confidence: confirmed.
- Suggested fix: fix the suite's read-only case (or split it) and add a minimal suite for the deletion driver with a stub `net.http_post`.
- Live step implied: none.

### F-DBM-05-006 record_lazywait_sync applies any worker patch without a state or attempt-token fence

- Severity: info
- Aspect: concurrency and idempotency
- Where: supabase/migrations/20260721130000_lazywait_synced_ref_guard.sql:44-125 (`update public.orders set ... where id = p_order_id`)
- Effective: yes (last definition)
- What is wrong: the write is keyed on the order id alone. `begin_lazywait_create_attempt` fences the send phase with a token, but the outcome write does not check that the row is still the caller's `syncing` claim or carries its token, so a late outcome would overwrite whatever the reaper, an admin or a customer resend wrote meanwhile.
- Evidence: the `where` clause quoted; no reference to `pos_create_attempt_token` or the current state in the body. On `audit_dbm_05_1`, an order already in `failed` (not the caller's claim) given `record_lazywait_sync(<id>, {"lazywait_sync_state":"synced","lazywait_ref":"LW-1"}, 'success', ..., 'pos_confirmed')` became `synced | LW-1`.
- How to reproduce or confirm: on a clone, move a `syncing` row to `failed` and then call `record_lazywait_sync` with a `synced` patch: it is applied.
- Impact: practically unreachable: the reaper only acts on a claim untouched for 10 minutes (`STALE_SYNC_TIMEOUT_MINUTES = 10`, lazywait.ts:74), longer than an edge invocation lives. Recorded so the property is not assumed.
- Confidence: confirmed (executed on a clone); reachability bounded by reading, not measured.
- Suggested fix: pass the attempt token and require it, or require `lazywait_sync_state = 'syncing'`, for outcome writes.
- Live step implied: a migration apply and a worker deploy if adopted.

### F-DBM-05-007 The stale-claim clock is orders.updated_at, which any unrelated write resets

- Severity: info
- Aspect: failure, queues
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:505, :542, :571, :609 (`o.updated_at < v_cutoff`)
- Effective: yes
- What is wrong: staleness of a `syncing` claim is measured from `updated_at`, which trigger `set_orders_updated_at` (`BEFORE UPDATE ... EXECUTE FUNCTION set_updated_at()`, read on the clone) bumps on every update of the row. Any write to a stuck order (an admin status change, a payment update) restarts the 10-minute window.
- Evidence: the predicates quoted; `pg_get_triggerdef` of `set_orders_updated_at` on `audit_dbm_05_1`. Executed: a `syncing` order with `updated_at` 11 minutes back and no marker, then `update public.orders set status='preparing'`, then `reap_stale_lazywait_syncs(10,5)` returned all zeros and the order stayed `syncing`.
- How to reproduce or confirm: on a clone, set a `syncing` row's `updated_at` 11 minutes back, update its `status`, call the reaper: it is not reaped.
- Impact: delays recovery of an order that is already not in the kitchen; rare.
- Confidence: confirmed (executed on a clone).
- Suggested fix: key staleness on the claim time (for example a `pos_claimed_at` column) rather than `updated_at`.
- Live step implied: a migration apply.

### F-DBM-05-008 The deadline trigger function keeps EXECUTE for anon and authenticated

- Severity: info
- Aspect: authorization (least privilege)
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:106-122 (`public.set_pos_sync_deadline`, no revoke)
- Effective: yes
- What is wrong: no `revoke` follows the trigger function, so the project's default privileges leave EXECUTE with `anon` and `authenticated` (`has_function_privilege` true for both on the clone). 20260714130000_trigger_function_execute_hardening and 20260929120000_db_advisor_hardening show the project revokes this elsewhere.
- Evidence: clone query output `set_pos_sync_deadline()|t|t|f|v|search_path=public`; as `anon`, `select public.set_pos_sync_deadline()` raises `trigger functions can only be called as triggers`.
- How to reproduce or confirm: the query above on a chain clone.
- Impact: none: a trigger function cannot be called directly, and it is not security definer. Advisor noise only.
- Confidence: confirmed.
- Suggested fix: `revoke all ... from public, anon, authenticated` in the next hardening file.
- Live step implied: a migration apply.

## Reconciliation

Reconciler: a third session. Every finding below was re-checked against the
code, not against either reader's text. Executed on a throwaway clone of
`sma_chain_template` (`audit_dbm_05_rc`, plus a spare, both dropped), every
probe inside `begin ... rollback`. The current tree
(`/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/auditcur3`, 50a2241) was compared file by file:
all four package migrations are byte-identical to the pinned tree (`cmp`), no
later migration redefines `pos_sync_status_matches`, `claim_pos_sync_notification`,
`reap_stale_lazywait_syncs`, `pos_next_attempt_at`, `set_pos_sync_deadline`,
`record_lazywait_sync` (last definition `20260721130000`) or
`invoke_lazywait_sync_processor`, `STALE_SYNC_TIMEOUT_MINUTES` and
`POS_DEADLINE_MINUTES` are still 10 (`lazywait.ts:74`, `:57`), and
`.github/sql-ci/known-failing.txt` is unchanged. So **no finding is fixed at the
current tip, and every effective one is still effective there**, except
F-DBM-05-S006, which was fixed by a later migration. No critical or high finding
exists in either read or was found here.

| id            | made by | outcome                         | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-05-001  | first   | confirmed (medium)              | Run: `record_lazywait_sync(...,'failed',...,'pos_retrying')` left the order `failed` with `sync_next_attempt_at` null and one `pos_failed \| pending` row; `claim_pos_sync_notification(...,'pos_failed')` returned `superseded`; after the reaper dead-lettered it, a fresh claim returned `duplicate`. Predicate at `lifecycle.sql:863-864`.                                                                                                                                                                                            |
| F-DBM-05-002  | first   | confirmed (low)                 | `pg_proc.provolatile` is `i` for `pos_next_attempt_at` yet it calls `now()` (`:436`); caller passes `o.sync_attempt_count + 1` (`:595`) against `POS_RETRY_OFFSETS_MIN[completedAttempts]` (`lazywait.ts:369`), off by one. Second read saw the off-by-one inside S001 but not the volatility label.                                                                                                                                                                                                                                      |
| F-DBM-05-003  | first   | confirmed (low)                 | Run: cancelled `pending` order past deadline: reaper returned `deadline_failed: 1`, order `cancelled` + `dead_letter`, `pos_failed \| pending`, claim returned `claimed`. Only `push-dispatch/index.ts:610-615` (`order.status === 'cancelled'`) stops the push; `20261015120000` header says the reaper is deliberately unchanged.                                                                                                                                                                                                       |
| F-DBM-05-004  | both    | confirmed (low)                 | Quoted lines present: `lifecycle.sql:17-18` "REPOSITORY-ONLY / UNAPPLIED" against `docs/MIGRATIONS.md:1696` (applied live `20260721082325`), `:400` "master-flag gated (disabled)". Second read's S004 covers a different set of stale claims on the same theme (below).                                                                                                                                                                                                                                                                  |
| F-DBM-05-005  | first   | confirmed (low), one correction | `lazywait_sync_scheduler_test.sql` is in `known-failing.txt:69` and fails at its line 280 on a clone (`READONLY FAILED: vault.decrypted_secrets...`). Correction: `invoke_account_deletion_processor` does appear in `operations_alerts_activation_test.sql:116`, but only as a `cron.job` command-text check, so no suite executes it; the finding stands.                                                                                                                                                                               |
| F-DBM-05-006  | both    | confirmed; upgraded info to low | Same property as S007. Run: from `syncing`, `record_lazywait_sync` with state `pending` was applied with the may-have-sent marker still set, the next claim took it, and `begin_lazywait_create_attempt` returned `ready_to_send` again. The first read exercised only `failed` to `synced`; the re-send path is the reason for low.                                                                                                                                                                                                      |
| F-DBM-05-007  | first   | confirmed (info)                | `set_orders_updated_at` is `BEFORE UPDATE ... EXECUTE FUNCTION set_updated_at()` and the function writes `updated_at`. Run: a `syncing` row 11 minutes stale, then `update ... set status='preparing'`, then `reap_stale_lazywait_syncs(10,5)` returned all zeros and the row stayed `syncing`.                                                                                                                                                                                                                                           |
| F-DBM-05-008  | first   | confirmed (info)                | `has_function_privilege` is `t` for both `anon` and `authenticated` on `public.set_pos_sync_deadline()`; no `revoke` follows `lifecycle.sql:106-122`. A trigger function cannot be called directly, so impact is advisor noise.                                                                                                                                                                                                                                                                                                           |
| F-DBM-05-S001 | second  | confirmed (medium)              | Run with a real claim and a consistent 10 min 30 s time shift: `reap_stale_lazywait_syncs` returned `requeued: 1` and `deadline_failed: 1`, the order ended `dead_letter`, sync logs held `stale_syncing_no_ref_requeued` and `pos_sync_deadline_exceeded`, one `pos_failed` pending. Arithmetic: `updated_at < now()-10m` and `deadline = started_at + 10m <= updated_at + 10m`. Suite fixture LC-5c (`lazywait_confirmation_lifecycle_test.sql:133`) has `updated_at` 20 m old with `pos_sync_started_at` 2 m old, an impossible state. |
| F-DBM-05-S002 | second  | confirmed (medium)              | Run: a never-claimed `pending` cash order with its window 11 minutes old was dead-lettered by the reaper with `sync_attempt_count = 0`, `pos_sync_deadline_exceeded` and a `pos_failed` row; `lazywait_requeue_eligibility('dead_letter', ..., now()-1m, 0, null, 'pickup', null)` returned `deadline_expired` (`20260827120000:131`). `docs/LAZYWAIT.md:121-124` says "the queue simply waits". `requeue_lazywait_order` does not reset the window (`lifecycle.sql:769-772`).                                                            |
| F-DBM-05-S003 | second  | confirmed (low)                 | `scheduler.sql:201-203` `exception when others then null;` wraps both (a) and (b) in one block, so an error in (a) skips (b). Mechanism shown on the clone, where `net._http_response` does not exist (`to_regclass` null) and a stale `pending` row stays `pending`; Production behaviour is unknown, as the second read says. 3xx/1xx map to `'transport_error'` (`:176-187`).                                                                                                                                                          |
| F-DBM-05-S004 | both    | confirmed (low)                 | `scheduler.sql:81` "SELF-VERIFYING" with only the pre-condition at `:87-94`; `lifecycle.sql:51` "re-applied safely"; `docs/LAZYWAIT.md` "p_max_attempts default 8" at pinned `:977`, current tree same text a few lines later, against default 5 at `lifecycle.sql:469`. Same theme as F-DBM-05-004 with different instances; both sets stand.                                                                                                                                                                                            |
| F-DBM-05-S005 | second  | confirmed (info)                | Clone: `service_role` holds insert/update/delete/truncate on `lazywait_sync_requests`; `has_sequence_privilege` is true for `anon` and `authenticated` on `lazywait_sync_requests_id_seq`; grants at `scheduler.sql:123-125` and `:303-304` revoke only `public, anon, authenticated` on the table and view.                                                                                                                                                                                                                              |
| F-DBM-05-S006 | second  | confirmed (info)                | `lifecycle.sql:1126` creates `orders_lazywait_deadline_queue_idx`; `20260902120000_orders_index_cleanup.sql:88` drops it; the clone's `pg_indexes` lacks it and keeps `orders_lazywait_queue_idx`. Fixed since the pinned commit: yes.                                                                                                                                                                                                                                                                                                    |
| F-DBM-05-S007 | both    | confirmed (low)                 | Same property as F-DBM-05-006; reproduced as described there. `lifecycle.sql:190` and `:218` (claims clear the marker) plus no from-state check in `synced_ref_guard.sql:44-125`. Service-role only, and no shipped worker path sends `pending` through it, hence defence in depth.                                                                                                                                                                                                                                                       |

**Severity and effect agreement on the paired findings.** F-DBM-05-006 (first,
info) and F-DBM-05-S007 (second, low) describe the same missing fence. The
second reader reproduced the consequence that matters, a re-opened
`confirmation_required` row passing the send gate again with the marker cleared by
the claim, and I reproduced it. I therefore **upgraded F-DBM-05-006 from info to
low** to match; the two now agree. F-DBM-05-004 and F-DBM-05-S004 agree on severity
(low) and on effect; they list different stale statements, all of which I
confirmed, so both findings stand in full. F-DBM-05-002 and the schedule remark
inside F-DBM-05-S001 agree on the off-by-one.

**Second-read findings the first read lacked, which stand under their S ids:**
F-DBM-05-S001 (medium), F-DBM-05-S002 (medium), F-DBM-05-S003 (low),
F-DBM-05-S005 (info) and F-DBM-05-S006 (info). F-DBM-05-S004 and F-DBM-05-S007
are the second read's versions of findings the first also made; their extra
detail (the "re-applied safely" and "default 8" claims, and the marker re-open
path) stands too. First-read findings the second lacked, all confirmed:
F-DBM-05-001 (medium), 002, 003, 005, 007 and 008.

**Counts.** Made by both: 2 pairs (006/S007, 004/S004), plus the
off-by-one inside 002/S001. First only: 001, 002, 003, 005, 007, 008. Second
only: S001, S002, S003, S005, S006. Refuted: none, so no "Refuted at
reconciliation" line was added above. Downgraded: none. Upgraded: F-DBM-05-006.

**What the disagreements say.** The two reads agreed on every file's mechanics and
disagreed only on which behaviours of the reaper and scheduler they chose to
execute. The first read followed the notification side (the superseded
`pos_failed` event, the cancelled-order sweep) and the second followed the
queue-timing side (the lease equal to the deadline, the window that starts before
any attempt). Neither read's findings are subsumed by the other, which shows that
the Lazywait lifecycle file, at 1133 lines of interacting state, needs two
independent passes: each reader's blind spot was exactly the other's finding. The
shared theme is that the later manual-only change (`20260813143000`) and the
cancelled-order change (`20261015120000`) were layered on this package without
revisiting its reaper, its predicate or its tests, so the reaper's requeue branch
is dead (S001), the `pos_failed` predicate is stale (F-DBM-05-001), and the suite
still pins the retired behaviour (`lazywait_confirmation_lifecycle_test.sql:133`,
`lazywait_fencing_test.sql:276-281`). Nothing found here is reachable by a
customer to harm another, and nothing touches the money path.
