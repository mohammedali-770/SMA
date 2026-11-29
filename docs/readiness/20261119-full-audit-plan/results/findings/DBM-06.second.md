# DBM-06 second read: findings

Package DBM-06: `supabase/migrations/20260721150000_lazywait_sync_health_summary.sql` (285 lines) and `supabase/migrations/20260721170000_order_integrity_watchdog.sql` (956 lines). Second, independent read, lenses PLAN 5.1 on every line plus 5.2.

Method. Both files were read in full from the pinned tree. The pinned files were then re-applied over a clone of `sma_chain_template` (clone only, dropped afterwards) so the pinned bodies could be executed, and the same scenarios were run against the unmodified chain (the effective, later definitions). The current tree (default-branch tip 50a2241 as of 2026-11-24) was compared by `cmp`: both package files are byte-identical there. Recorded fingerprints were recomputed: sha256 prefix `0f4de301255c` for the health-summary file and `8f8392bc6b81` for the watchdog file, both matching `docs/MIGRATIONS.md` (rows 42 and section 15); git blobs match `ledger.tsv`.

Which definitions are effective. `lazywait_sync_health_summary()` is defined only here and is effective. `order_integrity_watchdog()` was redefined by 20260827130000, 20260831120000, 20261013120000 and 20261016120000 (the last is effective). `order_integrity_health_summary()` was redefined by 20260810113000 (effective). The tables, the five admin RPCs and the cron job are defined only here and are effective.

Independence note. The only thing seen under `results/` was a directory listing of `results/coverage` (three unrelated package file names), produced by a stray `ls` while checking whether the verifier ignores digits. No DBM-06 first-reader content was opened or read.

What was checked and found sound (no finding): all eight functions are `SECURITY DEFINER` with `search_path = public`, one overload each, and EXECUTE is held by `service_role` only (the three scanner and summary functions) or by `authenticated` behind `is_staff()` / `is_admin()` (the five admin RPCs); anon holds none. Executed as roles on the clone: anon and non-staff authenticated both got SQLSTATE 42501 from every function, and an admin got results (positive control). The four tables have RLS on, no policies and no client grants. The lazywait outcome vocabulary used by the summary matches the ledger CHECK constraint (12 outcomes, all handled). The watchdog config validation fails closed (malformed exclusion entries cannot inject a NULL into the exclusion array). The incident dedupe index, the two-clean-scans resolution and the recovery pairing behave as written. Re-applying both files over an existing chain succeeded (idempotent). The money-path lens (5.2, worked orders) does not apply: neither file touches `place_order`, `compute_order_snapshot`, coupons, loyalty or comp logic.

### F-DBM-06-S001 An administrator's acknowledgement note is deleted by the next scan

- Severity: low
- Aspect: correctness, data integrity, audit trail
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:570` (`safe_details = d.safe_details` in step (a), function `public.order_integrity_watchdog`); the note is written at `:908` (function `public.order_integrity_acknowledge_incident`). Same line survives in the effective definition at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1032`.
- Effective: yes
- What is wrong: acknowledging an incident stores the free-text note in `safe_details.ack_note`. Step (a) of every later scan, for an incident that is still detected (which is exactly the acknowledged case), replaces the whole `safe_details` object with the fresh detection details, which never carry `ack_note`. The note therefore survives for at most one scan interval (2 minutes). `acknowledged_at` and `acknowledged_by` survive. The redaction code for `ack_note` in the list, timeline and outbox payload is built around a value that is destroyed almost immediately.
- Evidence: `:907-908` `safe_details = case when p_note is null then safe_details else safe_details || jsonb_build_object('ack_note', left(p_note, 500)) end`; `:570` `safe_details = d.safe_details,` inside the update that re-detects an active incident. Executed on the clone with the pinned bodies and again on the unmodified chain: after `order_integrity_acknowledge_incident(id, 'seen by ops')` the row has `safe_details ? 'ack_note'` = true; after the next `order_integrity_watchdog()` run it is false, status still `acknowledged`, `occurrence_count` 2.
- How to reproduce or confirm: on a clone of the chain, seed one paid order whose `lazywait_sync_state` is `awaiting_payment`, run the watchdog once, call the acknowledge RPC with a note (with `test.is_admin` true), run the watchdog again, then `select safe_details ? 'ack_note' from public.order_integrity_incidents`.
- Impact: low today. The console calls `orderIntegrity.acknowledge(id)` with no note (`src/components/admin/OrderIntegrityPanel.tsx:78`, and `src/lib/api.ts:1538` passes `note ?? null`), so no note is currently written through the UI. Only a direct RPC call, or a future UI that offers a note field, would lose data. The header's "Auditable" claim for acknowledgement is partly untrue for the note.
- Confidence: confirmed (executed on both pinned and effective definitions)
- Suggested fix: preserve the key on re-detection, for example by merging the existing `ack_note` into the new details instead of replacing the object, or store the note in its own column.
- Live step implied: a new migration redefining the watchdog (an owner-approved apply); no deploy.
- Fixed since the pinned commit: no. Still present at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1032` in the 2026-11-24 tree.

### F-DBM-06-S002 Rules R1 and R7 only watch pickup orders in this definition (paid delivery orders invisible)

- Severity: low
- Aspect: correctness, observability coverage (superseded definition)
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:360` (R1 `o.order_type = 'pickup'`) and `:476` (R7 `o.order_type = 'pickup'`), function `public.order_integrity_watchdog`.
- Effective: no
- What is wrong: both critical rules filter on `order_type = 'pickup'`. Once delivery orders were released to the POS queue, a paid delivery order stuck unsynced or in `dead_letter` raised no incident. Run against the pinned definition on the clone, a paid pending pickup order opened `PAID_ORDER_NOT_SYNCED` and an otherwise identical paid pending delivery order opened nothing; against the effective chain both open.
- Evidence: `:360` `where o.payment_status = 'paid' and o.order_type = 'pickup' and o.status <> 'cancelled'`; `:476` `where o.payment_status = 'paid' and o.order_type = 'pickup'`. Effective code without the filter at `supabase/migrations/20261016120000_refund_retry_backoff.sql:576-577` and `:692-693`.
- How to reproduce or confirm: seed two paid orders, one `pickup` and one `delivery`, both `lazywait_sync_state = 'pending'` and paid ten minutes ago; run the pinned watchdog and list incidents.
- Impact: none today (the filter was removed by 20260827130000 and `docs/MIGRATIONS.md` records the blind spot). Recorded because the superseded body ran against real data between 2026-07-22 and 2026-08-27.
- Confidence: confirmed
- Suggested fix: none needed.
- Live step implied: none.
- Fixed since the pinned commit: yes (migration 20260827130000; effective body at `supabase/migrations/20261016120000_refund_retry_backoff.sql:565-578`).

### F-DBM-06-S003 Lazywait health reads only `degraded` during a sustained outage that is not a 401 or 5xx

- Severity: low
- Aspect: failure visibility, state-machine design
- Where: `supabase/migrations/20260721150000_lazywait_sync_health_summary.sql:197-211` (streak counters), `:236-259` (state cascade), function `public.lazywait_sync_health_summary`.
- Effective: yes
- What is wrong: only strict 401 responses and 5xx/timeout outcomes build a streak that can reach `failing`. Any other observed failure (403, 404, 429, other 4xx) makes the state at most `degraded`. The only other route to `failing` is due orders when no success has ever been observed (`v_due_no_success > 0 and v_latest_success_at is null`), which a system that has ever worked can never meet. A worker that is undeployed, renamed or blocked (404/403) while orders wait therefore stays `degraded` for as long as it lasts.
- Evidence: `:209` `outcome not in ('server_error_5xx','timeout')` ends the 5xx streak at the first other outcome; `:242` `(v_due_no_success > 0 and v_latest_success_at is null)`. Executed on the clone with a ledger of one success followed by 39 consecutive 404 responses and a due order 30 minutes old: `overall_state` = degraded, `latest_success_age_seconds` 2400, `due_without_success_since` 1. The same ledger shaped as 503 responses gave `failing`; 39 consecutive 403 responses gave `degraded` with `consecutive_http_401` 0.
- How to reproduce or confirm: insert rows into `public.lazywait_sync_requests` as described (outcome `client_error_4xx`, status 404, one per minute for 39 minutes after an old `success_2xx`), create a pending order due 30 minutes ago, call the function.
- Impact: an operator or alert rule keyed on `failing` is not raised for this class of outage. Compensating controls exist (the watchdog's R1/R10 incidents on the orders themselves), so orders are still reported, but later than the worker-level signal could. The cascade is documented in the header, so this is an under-escalation by design, not a hidden defect.
- Confidence: confirmed for the behaviour; the effect on paging depends on how downstream alert rules map `degraded`, which was not traced (unknown).
- Suggested fix: count any consecutive non-2xx observed responses toward a generic failure streak, or escalate to `failing` when due orders have waited without any success for longer than a bound regardless of history.
- Live step implied: a new migration redefining the function (an owner-approved apply); no deploy.
- Fixed since the pinned commit: no. Both package files are byte-identical in the 2026-11-24 tree and the function is not redefined there.

### F-DBM-06-S004 Query-cancel is not caught by the watchdog's failure handler, so the "durable running row" can vanish without a trace

- Severity: low
- Aspect: failure handling, truth of comments
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:228-232` (comment), `:256` (run row insert), `:653-669` (handler `exception when others`), function `public.order_integrity_watchdog`. The same shape is at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1133` in the effective definition.
- Effective: yes (shape unchanged in the effective body)
- What is wrong: the header says a durable `running` row is written before evaluation and that any error updates it to `failed`, so that failures are "never silent". In PL/pgSQL, `exception when others` does not match `query_canceled` (a statement timeout or a cancel), so on a timeout the handler does not run, the whole transaction aborts, and the `running` row inserted at `:256` is rolled back with it. No `failed` row exists afterwards. Separately, the health summary maps every non-overlap failed run, whatever its stage or SQLSTATE, to `configuration_error` (`:774-775`), so a transient scan error reads as a configuration problem.
- Evidence: a minimal block shaped like the watchdog, with `statement_timeout` 200 ms around `pg_sleep(2)`, returned `ERROR: canceling statement due to statement timeout` without running the handler, and the pre-inserted row count afterwards was 0. Whether the job's role has a statement timeout in Production is not known from the repository (unknown).
- How to reproduce or confirm: as in Evidence on a throwaway database.
- Impact: low. If the scan ever exceeded a timeout, the symptom would be no runs and no failed rows, detected only by the 6-minute staleness rule (`failing`), with no code or message pointing at the cause. At the current order volume this is hypothetical.
- Confidence: confirmed for the language behaviour; likely for relevance in Production.
- Suggested fix: correct the comment, and/or set a function-level `statement_timeout` shorter than the cron interval and record the attempt from a separate transaction.
- Live step implied: comment-only fix needs a migration apply to change the stored body; otherwise none.
- Fixed since the pinned commit: no.

### F-DBM-06-S005 The run ledger's identity sequence keeps client grants after the table revoke

- Severity: info
- Aspect: privileges
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:138` (identity column) and `:154` (`revoke all on public.order_integrity_runs from public, anon, authenticated`).
- Effective: yes
- What is wrong: the revoke covers the table only. On the clone, `order_integrity_runs_id_seq` has `anon=rwU` and `authenticated=rwU` (from default privileges); all 17 public sequences on the chain look the same. As anon, `nextval('public.order_integrity_runs_id_seq')` succeeded in direct SQL.
- Evidence: `select relacl from pg_class where relname = 'order_integrity_runs_id_seq'` returned `{anon=rwU/root,authenticated=rwU/root,service_role=rwU/root,root=rwU/root}`; the `docs/MIGRATIONS.md` section 15 statement of "no anon/authenticated direct grants" is true of the four tables only.
- How to reproduce or confirm: the query above on a clone.
- Impact: none through the REST API (no exposed function calls `nextval` on it). Only a path that runs client-role SQL directly could burn ids or reset the sequence. The clone's ACLs come from the harness model of Production default privileges, so the Production state is likely the same but was not read (unknown).
- Confidence: confirmed on the clone; likely in Production.
- Suggested fix: revoke on the sequence as well, or accept it as a project-wide pattern and say so.
- Live step implied: none unless fixed (a privilege migration).
- Fixed since the pinned commit: no (not checked beyond the sequence count on the chain).

### F-DBM-06-S006 The alert outbox has no consumer and its `pending` rows never leave that state

- Severity: info
- Aspect: dead code, state machine
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:204-225` (table), `:611-642` (producers).
- Effective: yes
- What is wrong: the watchdog writes `opened` and `recovery` rows with status `pending`; nothing in the current tree reads the outbox (a search across `*.ts`, `*.tsx`, `*.sql` and `*.mjs` finds only migrations that populate it and SQL tests), so `sent`, `failed` and `cancelled` are unreachable and `escalated` is never produced. The unique pending index makes the pending set bounded by incident count. The header states this is deliberate for v1.
- Evidence: the search (checked first against a known positive: it lists the watchdog migrations and `supabase/tests/order_integrity_watchdog_test.sql`).
- How to reproduce or confirm: search for `order_integrity_alert_outbox` outside migrations and tests.
- Impact: none beyond unused storage; the operations alert engine reads incidents directly.
- Confidence: confirmed
- Suggested fix: none, or drop the outbox and the unreachable enum values when the owner decides the channel is not coming.
- Live step implied: none.
- Fixed since the pinned commit: no (unchanged).

### F-DBM-06-S007 Suppression has no upper bound, and the audit pair is set only in part

- Severity: info
- Aspect: authorization design, audit trail
- Where: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:929-940`, function `public.order_integrity_suppress_incident`.
- Effective: yes
- What is wrong: `p_until` must be in the future but may be any distant date, so an admin can silence alerting for a critical incident for years with no review step; health still counts it as unresolved, which limits the harm. The suppress path also sets `acknowledged_by` (`coalesce(acknowledged_by, auth.uid())`) without setting `acknowledged_at`, leaving a row with an actor and no time.
- Evidence: `:929` `if p_until is null or p_until <= now() then`; `:938` `acknowledged_by = coalesce(acknowledged_by, auth.uid()),` with no `acknowledged_at` assignment in the same statement.
- How to reproduce or confirm: call the RPC as an admin with `p_until` far in the future and inspect the row.
- Impact: low; admin-only and visible in counts.
- Confidence: confirmed (by reading; not executed)
- Suggested fix: cap the horizon and set both audit fields together.
- Live step implied: a migration apply if changed.
- Fixed since the pinned commit: no.
