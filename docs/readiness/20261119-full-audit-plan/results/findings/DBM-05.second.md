# DBM-05 second read: findings

Independent second read of package DBM-05 (four migrations: account deletion scheduler job, Lazywait sync scheduler, Lazywait confirmation lifecycle, Lazywait synced-ref guard), every line, lenses PLAN 5.1 and 5.2. Method: all four files read in full from the pinned tree; every function, grant, trigger, constraint and index of the package checked against a clone of the local chain database (clone dropped afterwards); each cited behaviour reproduced by calling the function on that clone inside a rolled-back transaction. The current tree (default-branch tip of 2026-11-24, 50a2241) was compared file by file: all four migration files are byte-identical there, and `STALE_SYNC_TIMEOUT_MINUTES` / `POS_DEADLINE_MINUTES` are unchanged. No critical or high finding. Two medium, three low, two info. The first reader's results folder was not opened.

### F-DBM-05-S001 The reaper's "safe requeue" branch can never survive: the stale lease equals the deadline, and a requeued row is dead-lettered in the same call

- Severity: medium
- Aspect: X04 order lifecycle and POS, X09 concurrency and reliability
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:477-478 and :589-631 (branch c, `reap_stale_lazywait_syncs`), :636-655 (branch d), :114 (deadline stamp); supabase/functions/_shared/lazywait.ts:57 and :74; supabase/functions/lazywait-sync/index.ts:147-150
- Effective: yes
- What is wrong: Branch (c) exists to requeue an order whose worker died BEFORE sending (marker null, no ref) "within the schedule/deadline budget". But a row is only reaped when `updated_at < now() - 10 minutes` (default and the value the worker passes), and its deadline is `pos_sync_started_at + 10 minutes`, with `updated_at >= claim time >= started_at`. So at reap time `now() > deadline` for every naturally reachable row. Branch (c) therefore sets state `failed`, and branch (d), run later in the same call, finds `failed` with `pos_sync_deadline_at <= now()` and sets `dead_letter` plus a `pos_failed` customer notification. The requeue/backoff schedule is unreachable. Two further consequences. First, one call returns `requeued: 1` and `deadline_failed: 1` for the same row and writes two contradictory sync-log rows (`stale_syncing_no_ref_requeued` then `pos_sync_deadline_exceeded`). Second, since 20260813143000 the claim takes only `pending`, so a `failed` row is not claimable anyway; the branch would be dead even with a shorter lease. Minor, same branch: the schedule argument is off by one slot. The worker computes the next offset from the attempts COMPLETED (`POS_RETRY_OFFSETS_MIN[completedAttempts]`, lazywait.ts:369), whereas the reaper passes `o.sync_attempt_count + 1` where the count has not yet been incremented, so it uses the slot of the attempt that just died (first stale attempt: offset 0, i.e. immediately; the worker's rule would give +1 minute). The paired test pins this with an inconsistent fixture: row LC-5c is `updated_at` 20 minutes old but `pos_sync_started_at` only 2 minutes old (supabase/tests/lazywait_confirmation_lifecycle_test.sql:133), a state that cannot occur because a claim stamps `updated_at` after the window starts.
- Evidence: lifecycle.sql:477 `v_minutes integer := greatest(1, coalesce(p_timeout_minutes, 10));` ; :608-611 `where o.lazywait_sync_state = 'syncing' and o.updated_at < v_cutoff and o.lazywait_ref is null and o.pos_create_attempted_at is null` ; :643-645 `where o.lazywait_sync_state in ('pending','failed') and o.pos_sync_deadline_at is not null and o.pos_sync_deadline_at <= now()` ; lazywait.ts:57 `export const POS_DEADLINE_MINUTES = 10;` and :74 `export const STALE_SYNC_TIMEOUT_MINUTES = 10;` ; index.ts:148 `p_timeout_minutes: STALE_SYNC_TIMEOUT_MINUTES,`. Local run output: `{"requeued": 1, "dead_lettered": 0, "deadline_failed": 1, "timeout_minutes": 10, ...}`, then state `dead_letter`, `sync_last_error = pos_sync_deadline_exceeded`, sync logs `pos_sync_deadline_exceeded` and `stale_syncing_no_ref_requeued`, one `pos_failed` notification row.
- How to reproduce or confirm: on a clone of sma_chain_template, in one transaction: insert a branch and a cash pickup order (the insert trigger stamps a 10-minute window and state `pending`); call `claim_lazywait_sync_batch(5)` (state becomes `syncing`, marker null); with `session_replication_role = replica` move `pos_sync_started_at` and `updated_at` back 10 min 30 s and `pos_sync_deadline_at` back 30 s (a consistent time shift); call `reap_stale_lazywait_syncs(10, 5)`; read the order state, `integration_sync_logs` and `notification_log`; roll back.
- Impact: when a worker is killed or times out after claiming but before the pre-send gate (for example mid-way through a sequential batch of five, each up to about 23 s), the claimed orders sit in `syncing` for 10 minutes and are then dead-lettered with a "failed" customer push; nothing retries them and the admin Retry refuses them (`deadline_expired`, see S002). Frequency in production is unknown. The reaper's own summary and logs misstate what happened (a requeue that never was).
- Confidence: confirmed for the mechanism (local reproduction, consistent fixture); likely for the production relevance (depends on how often a worker dies pre-send).
- Suggested fix: decide the intended behaviour under the manual-only policy. If a pre-send crash should be retried, the stale lease must be much shorter than the deadline and the requeue must land in a state the claim accepts; if not, remove branch (c)'s requeue and dead-letter directly with one accurate log row. Fix the schedule argument and the test fixture either way.
- Live step implied: migration (function redefinition) and, if the lease changes, a `lazywait-sync` deploy; both are owner-approved Section 5 actions.
- Fixed since the pinned commit: no. Current tree: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:589-655 and supabase/functions/_shared/lazywait.ts:57,74 are unchanged.

### F-DBM-05-S002 The 10-minute deadline runs from first eligibility, not from the first attempt: an outage of the worker or of its configuration dead-letters orders that were never attempted, and the admin Retry then refuses them

- Severity: medium
- Aspect: X04 order lifecycle and POS, X16 observability and operations, X17 documentation truth
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:106-117 (deadline trigger), :197 and :226 (claim excludes past-deadline rows), :636-655 (sweep), :695-721 (`lazywait_requeue_eligibility`, deadline test at :718); docs/LAZYWAIT.md:121-124
- Effective: yes
- What is wrong: `set_pos_sync_deadline` stamps `pos_sync_deadline_at = now() + interval '10 minutes'` the first time an order is `pending`, whether or not any attempt is possible. If nothing claims the order for 10 minutes (cron down, `lazywait-sync` failing, base URL or integration config missing, Edge outage, POS disabled), the next reaper run sweeps it to `dead_letter` with a `pos_failed` customer push, with `sync_attempt_count = 0`. The effective admin eligibility function (a later redefinition keeps the same test) answers `deadline_expired` for any `dead_letter`/`failed`/`blocked` row past its deadline, so the dashboard Retry is refused even for an order that was never sent. Only the customer-side resend path (a later migration) extends the window. The repository document says the opposite for the config case: "No order is claimed, no order changes state ... the queue simply waits for the config to be fixed" (docs/LAZYWAIT.md:121-124), but the order's deadline keeps running while it waits, so on recovery every order older than 10 minutes is dead-lettered by the first run.
- Evidence: lifecycle.sql:112-114 `if new.lazywait_sync_state = 'pending' and new.pos_sync_started_at is null then ... new.pos_sync_deadline_at := now() + interval '10 minutes';` ; :718 `when p_deadline_at is not null and now() >= p_deadline_at then 'deadline_expired'` ; docs/LAZYWAIT.md:124 `the queue simply waits for the config to be fixed.` Local run: an untouched pending cash order with its window moved 11 minutes back, then `reap_stale_lazywait_syncs(10,5)` gave state `dead_letter`, `sync_attempt_count 0`, `sync_last_error pos_sync_deadline_exceeded`, one `pos_failed` pending notification; `lazywait_requeue_eligibility('dead_letter', null, <that deadline>, 0, null, 'pickup', null)` returned `deadline_expired`.
- How to reproduce or confirm: clone sma_chain_template; in one transaction insert a branch and a cash pickup order; with `session_replication_role = replica` set `pos_sync_started_at = now() - 11 minutes` and `pos_sync_deadline_at = now() - 1 minute`; run `reap_stale_lazywait_syncs(10,5)`; select the order and its `notification_log` rows; call the eligibility function with the row's values; roll back.
- Impact: any worker/config outage longer than 10 minutes turns every order placed during it into a dead letter that the customer is told has failed and that the admin cannot re-drive from the dashboard; the branch must re-key it by hand or the customer must use the resend action. The orders are visible (dead_letter state, watchdog, notification), so this is not silent, but it is avoidable loss of a window the system itself failed to use.
- Confidence: confirmed for the database behaviour; the outage frequency is unknown. Whether this is the intended policy is an owner decision, which is why it is medium rather than high.
- Suggested fix: anchor the window to the first attempt (or pause it while the worker or its configuration is down), or let the admin Retry extend an unattempted order's window the way the customer resend does; correct the "queue simply waits" sentence either way.
- Live step implied: migration (trigger/function/eligibility redefinition); owner decision on the retry policy first.
- Fixed since the pinned commit: no. Current tree: lifecycle.sql:106-117 and :636-655 unchanged; the effective `lazywait_requeue_eligibility` (seven-argument form, read from the local chain) still ends in `when p_deadline_at is not null and now() >= p_deadline_at then 'deadline_expired'`; docs/LAZYWAIT.md:124 unchanged.

### F-DBM-05-S003 The scheduler ledger's reconciliation swallows every error, and a failure of its first statement also skips the expiry statement, so rows stay `pending` with no signal

- Severity: low
- Aspect: X09 concurrency and reliability, X16 observability and operations
- Where: supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:165-203 (`invoke_lazywait_sync_processor`, reconcile sub-block), :187 (outcome fallthrough)
- Effective: yes
- What is wrong: Both reconciliation statements, (a) snapshot from `net._http_response` and (b) age out rows with no response, are in one `begin ... exception when others then null; end`. Any error in (a) (relation or column missing after a pg_net change, a privilege problem) aborts the block silently, so (b) never runs: an old `pending` row is never snapshotted and never becomes `expired_unknown`, and nothing records that reconciliation failed. The health summary ignores `starting`/`pending` rows when it looks for the latest terminal outcome (20260721150000_lazywait_sync_health_summary.sql:136-139), so a permanently broken reconcile degrades the card only indirectly (stale success with due orders). Smaller: a response with a status outside 200-599 (a 3xx or 1xx) falls to `else 'transport_error'` while `error_code` is `http_<status>` (lines 176-187).
- Evidence: scheduler.sql:201-203 `exception when others then null;  -- reconciliation is best-effort`. Local run: in the harness `net._http_response` does not exist; a hand-inserted `pending` row two hours old (request_id 999001) was still `pending` after `invoke_lazywait_sync_processor()` returned, with no error recorded.
- How to reproduce or confirm: on a clone, in one transaction insert a `lazywait_sync_requests` row with outcome `pending` and `started_at = now() - 2 hours`, call the driver, re-select the row, roll back. In Production the table exists, so the live behaviour could not be verified here (privileges of the cron owner on the `net` schema are unknown).
- Impact: a latent observability gap, not a present fault: the first sign of a broken reconcile would be a ledger that never leaves `pending`.
- Confidence: confirmed for the mechanism on the local harness; suspected for any production trigger.
- Suggested fix: run (b) in its own sub-block, record a reconcile failure in the run row (SQLSTATE only, like `driver_error`), and map unexpected statuses to a distinct outcome.
- Live step implied: migration (function redefinition).
- Fixed since the pinned commit: no. Current tree: scheduler.sql:165-203 unchanged and `invoke_lazywait_sync_processor` is not redefined by any later migration.

### F-DBM-05-S004 Comments and documents about this package that no longer match it

- Severity: low
- Aspect: X17 documentation truth
- Where: supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:81; supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:51; docs/LAZYWAIT.md:977 (current tree :1051)
- Effective: yes
- What is wrong: (1) scheduler.sql:81 `SELF-VERIFYING: refuses to apply if a 'lazywait-sync' cron job already exists.` The file has only that pre-condition (lines 87-94); no assertion after the changes checks the grants, RLS, the function's `EXECUTE` list or that the job was scheduled. None of the four files has a post-apply verification block, unlike the later migrations in this repository that assert their outcome. (2) lifecycle.sql:51 says the file "can be re-applied safely". It can only before later migrations: replaying it re-creates the older `claim_lazywait_sync_batch` (claims `failed` rows, so automatic retries return), `begin_lazywait_create_attempt`, `requeue_lazywait_order` and the 4-value kind check, undoing later hardening. (3) docs/LAZYWAIT.md:977 describes the reaper as `p_max_attempts default 8` and "Without a ref -> failed with backoff (safe to resend)". The effective function defaults to 5 (lifecycle.sql:469, equal to `MAX_POS_ATTEMPTS`), is marker-aware (a set marker routes to `confirmation_required`), and its requeue branch cannot survive (S001).
- Evidence: the three quoted texts above at the cited lines; `grep -n "default 8" docs/LAZYWAIT.md` finds line 977 in the pinned tree and line 1051 in the current tree.
- How to reproduce or confirm: read the cited lines.
- Impact: an operator reading the document would believe a pre-send crash is retried with backoff and that the budget is 8 attempts.
- Confidence: confirmed.
- Suggested fix: correct the document; soften the two header claims or add the missing post-apply assertions.
- Live step implied: none (documentation; any assertion block would be a new migration).
- Fixed since the pinned commit: no. Current tree: the three texts are unchanged (lifecycle.sql:51, scheduler.sql:81, docs/LAZYWAIT.md:1051).

### F-DBM-05-S005 The ledger table, view and identity sequence are less closed than the file states

- Severity: info
- Aspect: X01 access control
- Where: supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:123-125 and :303-304 (`lazywait_sync_requests`, `lazywait_sync_cron_health`)
- Effective: yes
- What is wrong: The file revokes from `public, anon, authenticated` and then `grant select ... to service_role`, implying a read-only service role. This project's default privileges already gave `service_role` every privilege, and the `revoke` list does not name `service_role`, so it keeps INSERT/UPDATE/DELETE/TRUNCATE on both objects. The identity sequence is a separate relation that the table-level revoke does not touch, and `anon` and `authenticated` keep USAGE on it.
- Evidence: local catalog read of the effective chain: table and view privileges for `service_role` are DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE; `has_sequence_privilege` for anon, authenticated and service_role on `lazywait_sync_requests_id_seq` is true; as `anon`, `select nextval('public.lazywait_sync_requests_id_seq')` succeeded, while `select` on the table and on the view returned 42501.
- How to reproduce or confirm: on a clone, `set local role anon;` then the `nextval` call and the two selects.
- Impact: none through PostgREST (it does not expose `nextval`), and the service role bypasses grants anyway; recorded so the grant statements are not read as a restriction.
- Confidence: confirmed.
- Suggested fix: none required; if the intent is documentation, say "default privileges retained", and revoke the sequence from client roles when next touching the file's objects.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: scheduler.sql:123-125 and :303-304 unchanged.

### F-DBM-05-S006 A duplicate index was created by this package and removed later

- Severity: info
- Aspect: X15 performance and cost, X20 dead code and drift
- Where: supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:1126-1128 (`orders_lazywait_deadline_queue_idx`)
- Effective: no
- What is wrong: The index duplicates `orders_lazywait_queue_idx`; 20260902120000_orders_index_cleanup.sql:88 drops it. On the effective chain `pg_indexes` no longer lists it. The partial index `orders_lazywait_confirmation_required_idx` (:1131-1133) is present.
- Evidence: cleanup migration lines 8-13 and 88 name this file and line; local `pg_indexes` listing has `orders_lazywait_queue_idx` and `orders_lazywait_confirmation_required_idx` but not `orders_lazywait_deadline_queue_idx`.
- How to reproduce or confirm: `select indexname from pg_indexes where tablename = 'orders'` on a clone.
- Impact: none now; one redundant write cost on `orders` from 2026-07-21 until the cleanup was applied.
- Confidence: confirmed.
- Suggested fix: none.
- Live step implied: none.
- Fixed since the pinned commit: yes (20260902120000_orders_index_cleanup.sql:88, applied per the repository ledger row 78).

### F-DBM-05-S007 `record_lazywait_sync` accepts any state transition, so the may-have-sent marker is protected by convention only

- Severity: low
- Aspect: X04 order lifecycle and POS, X01 access control
- Where: supabase/migrations/20260721130000_lazywait_synced_ref_guard.sql:22-155 (effective definition); the superseded copy at 20260721120000_lazywait_confirmation_lifecycle.sql:338-417; marker cleared by the claims at lifecycle.sql:190 and :218
- Effective: yes
- What is wrong: The function sets `lazywait_sync_state = coalesce(v_requested_state, ...)` with no check of the order's current state and no check of the attempt token that `begin_lazywait_create_attempt` stored. The attempt token fences only the pre-send gate, not the write-back. A single call with state `pending` on a `confirmation_required` order whose marker is set re-opens it; the next claim then nulls the marker and the gate returns `ready_to_send`, so Create Order (no idempotency key) could be re-sent for an order that may already exist at the POS. The shipped worker never sends `pending` through this function (grep of `lazywait_sync_state: '` in supabase/functions finds synced, blocked, confirmation_required, dead_letter, failed only), and the function is `service_role`-only, so this is a defence-in-depth gap, not a reachable path; the service role can write the table directly regardless.
- Evidence: synced_ref_guard.sql:45-51 `lazywait_sync_state = case when v_requested_state = 'synced' and not ... then 'confirmation_required' else coalesce(v_requested_state, lazywait_sync_state) end`. Local run (rolled back): claim, `begin_lazywait_create_attempt(..., 'tokA')` returned `ready_to_send`; `record_lazywait_sync(id, '{"lazywait_sync_state":"confirmation_required"}')` left marker set; `record_lazywait_sync(id, '{"lazywait_sync_state":"pending","sync_next_attempt_at":"2000-01-01T00:00:00Z"}')` left state `pending` with marker still set; `claim_lazywait_sync_batch(5)` claimed it; `begin_lazywait_create_attempt(..., 'tokB')` returned `ready_to_send`.
- How to reproduce or confirm: clone, insert a branch and a cash pickup order, run the five calls above in one transaction, roll back.
- Impact: an operator or future code path that writes a wrong state through this RPC can cause a duplicate kitchen ticket; the lifecycle file's claims of fencing ("two attempts can never both enter the send phase") hold only for the gate.
- Confidence: confirmed (local reproduction); impact depends on a future caller.
- Suggested fix: add a from-state whitelist (or compare-and-set on the attempt token) to the write-back, and refuse to move a row out of `confirmation_required` here.
- Live step implied: migration (function redefinition); no deploy.
- Fixed since the pinned commit: no. Current tree: synced_ref_guard.sql unchanged and `record_lazywait_sync` is not redefined later.
