# DBM-15 second read: findings

Package: `supabase/migrations/20260820150000_sweeper_operations_health.sql` (1003 lines, blob `4f634b2ad12d`). Second, independent read, lenses PLAN 5.1 on every line and 5.2 for the migration.

**Independence disclosure.** One search of mine (`grep -rn 1e214e37 docs supabase`, run to find where the recorded md5 is cited) also matched two files under `results/` (`notes/claims/DBM-15.md` and `findings/DBM-15.md`). Two matching lines were printed. They only showed that the first reader recorded the md5 claim as matching. I had not yet recomputed it; I recomputed it myself afterwards (below) and wrote every finding here from my own reading and tests. I did not open either file.

**What I executed (local only).** Two clones of `sma_chain_template`, both dropped. In one I applied this file over the chain and called the function as `anon`, `authenticated` and `service_role`; ran its paired suite `operations_automation_cron_health_test.sql` (passed: "ALL AUTOMATION CRON HEALTH CASES PASSED"); seeded orders to probe the order-flow arm; seeded 660,000 `cron.job_run_details` rows to time the snapshot; and re-applied the 20260807150000 body to test the file's own rollback note. `operations_health_center_test.sql` fails on that clone ("expected 10 subsystem cards") only because I replaced the chain's effective function with this older body; that is not a defect.

**Effectiveness.** Five later files redefine the function (`20260820160000`, `20260925120000`, `20261003120000`, `20261013120000`, `20261016120000`). Its effective definition is `supabase/migrations/20261016120000_refund_retry_backoff.sql:1163`, identical in the current tree (`50a2241`). This file is therefore superseded (`Effective: no`) for everything it emits, but every line the findings below cite from the order-flow, cron and allowlist arms is carried forward verbatim in the effective body.

**Checked and found correct** (so a later reader does not repeat it):

- Body diff against `20260807150000_order_flow_health_card.sql:119-1046`: 16 lines added, 5 changed, 3 trailing blank lines removed. The allowlist row, the fallback-array row, `expected_jobs` 5 to 6 and `automation_jobs` 2 to 3 are all present, and `critical_jobs` stays 3.
- Privileges: `revoke ... from public, anon, authenticated` plus `grant ... to service_role` (lines 990-993). Executed: `anon` and `authenticated` get "permission denied for function", `service_role` succeeds; `proacl` is `{service_role=X/root,root=X/root}`; one overload.
- The recorded md5 in `docs/MIGRATIONS.md:4264` (`1e214e37781c`, file with its single trailing newline stripped) recomputes to exactly that value (Python `hashlib` and `head -c -1 | md5sum`). The plain md5 of the file with its newline is `f76ea53387dab634efd77e96a19a07da`; the recorded basis is the stripped one.
- Name resolution (stored is not executed): on the current schema every card ran without `safe_error_code`; none returned `unavailable`.
- The header's alert-engine claim holds: `operations_alerts_derive` builds `database_jobs:job_health:<jobname>` for any job whose name matches `^[a-z0-9-]{1,60}$` (`20260723140000_operations_automation_cron_health.sql:1340-1370`), severity follows the job's `critical` flag, and the sweeper name matches.
- The sweeper cron is exactly `branch-availability-sweep`, `* * * * *`, command `select public.branch_availability_sweep();` (`20260820111000_branch_availability_sweeper.sql:144-148`), so the allowlist row's name and schedule match and the card cannot sit in `degraded` for a schedule mismatch.
- No `\u` escapes; the only non-ASCII characters are em dashes in comments; no carriage returns.
- No dynamic SQL beyond three `execute` of fixed string literals (lines 160, 171); no injection surface. Secret values are only tested for presence inside boolean expressions (lines 412-419, 621-624) and never selected into a returned field.

### F-DBM-15-S001 The order-flow card goes critical `failing` on any hour that merely tends to be quiet, and its "normally quiet" guard can never fire

- Severity: medium
- Aspect: X16 observability and operations, X09 reliability (false alarm), 5.1 lenses 1 correctness and 8 truth of comments
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:700-726` (baseline and state), specifically 713 (`where c > 0`), 719 (`< v_of_min_samples`), 721 (`coalesce(v_of_baseline,0) < 1`), 723 (`v_of_recent = 0 then 'failing'`); function `public.operations_health_snapshot_internal`. Same text in the effective body `supabase/migrations/20261016120000_refund_retry_backoff.sql:1900-1911`.
- Effective: no (superseded by `20261016120000_refund_retry_backoff.sql`, but that file carries the identical arm, so the behaviour is live)
- What is wrong: the baseline averages only the prior weeks whose window had at least one order (`where c > 0`, line 713). Counts are integers, so any non-empty set averages at least 1, which makes the `baseline < 1` arm (line 721, commented "History says this hour is normally quiet anyway") unreachable once three samples exist. The only protection left is `baseline_samples >= 3`. An hour in which three of the last eight weeks each saw a single order, and the other five saw none, is read as "orders are expected" and an empty current hour is `failing` (critical). By the arrival rate such history implies (about 0.5 per hour), the current hour is empty about 60 percent of the time. `open_branches` is `count(*) filter (where is_active)` (line 667), a configuration flag; `public.branches` has no opening-hours column, so no branch is ever "closed" for the purpose of the idle arm.
- Evidence: line 713 `where c > 0;`, line 721 `when coalesce(v_of_baseline,0) < 1           then 'idle'`, line 723 `when v_of_recent = 0                         then 'failing'`. Local run on a clone, replacing `public.orders` with a table holding exactly one order in each of the same 60-minute windows 1, 2 and 3 weeks ago and none now, with two active branches: card `{"state": "failing", "baseline_orders": 1.00, "baseline_samples": 3, "orders_in_window": 0, "open_branches": 2}`; `attention` contains `ORDER_FLOW_FAILING`, severity `critical`; `overall_state` was `failing`. The repository already admits the dead arm in a test comment (`supabase/tests/order_flow_health_card_test.sql:222-228`: "the `baseline < 1` arm, which is unreachable ... Harmless dead code"), but treats it as harmless and the migration comment at lines 720-721 still describes it as a working guard.
- How to reproduce or confirm: on a clone of the chain, in one transaction rename `public.orders` and create `public.orders(created_at timestamptz)`; insert `now() - make_interval(weeks => w) - interval '30 minutes'` for `w` in 1..3; call `public.operations_health_snapshot_internal()` and read the `order_flow` card; roll back. Then check the arithmetic: no combination of eight non-negative integer counts, filtered to positive, can average below 1.
- Impact: a low-volume restaurant (which Production still is) raises a critical alert, flips the platform rollup to `failing`, and can queue an email once external dispatch is enabled, in exactly the hours where one or two orders are normal. Repeated false criticals train staff to ignore the alert that exists to catch a broken checkout. It also cannot tell a branch that has closed for the night from an outage.
- Confidence: confirmed (reproduced locally; the arithmetic is exhaustive by construction). What would change the severity: the live volume per hour, which I did not read (production data was out of scope).
- Suggested fix: direction only. Baseline over all eight weeks including zero weeks (or a median), require a minimum expected count (for example baseline of at least 3 for `failing`), and take opening hours from data once it exists; correct the misleading comment either way.
- Live step implied: a migration redefining the function would be a Section 5 apply; no deploy.
- Fixed since the pinned commit: no. The same arm is at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1900-1911` in the current tree.

### F-DBM-15-S002 The sweeper registration only proves the cron job ticks; the sweep swallows its own errors, so the stated goal is not met by this file

- Severity: low
- Aspect: X16 observability, 5.1 lenses 4 failure and 8 truth of comments
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:11-14` (header "if the sweeper dies, every timed item closure ... stops reopening") and `:191-194`, `:203`; function `public.operations_health_snapshot_internal`; `supabase/migrations/20260820111000_branch_availability_sweeper.sql:122-130`.
- Effective: no
- What is wrong: the card reads `cron.job_run_details.status`. `branch_availability_sweep()` wraps its work in `exception when others` and records `status = 'failed'` in `branch_availability_runs` without re-raising (20260820111000:122-130), so pg_cron records `succeeded` even when the sweep fails every minute. This file therefore detects a missing, paused or hung cron entry but not a sweeper that runs and fails, which is the failure its header says it exists to expose.
- Evidence: `20260820111000_branch_availability_sweeper.sql:122` `exception when others then` followed by an `update ... set status = 'failed'` and no `raise`; the same-day follow-up says so itself: `20260820160000_branch_availability_health_card.sql:1189` "the sweeper swallows its own errors, so pg_cron cannot see a sweep that runs and fails".
- How to reproduce or confirm: read both functions; or on a clone make the sweep fail (for example revoke a needed privilege from its owner inside a transaction), run it, and see `branch_availability_runs.status = 'failed'` with the cron row unchanged.
- Impact: only between this migration and `20260820160000` (same day: `docs/MIGRATIONS.md:4264-4265`, ledger rows 12 and 13, applied minutes apart), so no live exposure remains. The header claim is incomplete.
- Confidence: confirmed (source reading; the run-failure behaviour I did not execute).
- Suggested fix: none needed beyond the existing `20260820160000` card; if this file is ever replayed alone, note the limitation in its header.
- Live step implied: none.
- Fixed since the pinned commit: yes, by `supabase/migrations/20260820160000_branch_availability_health_card.sql` (card added at its function body, comment at line 1189), carried through the effective body.

### F-DBM-15-S003 The file's rollback instruction silently removes later features if followed today

- Severity: low
- Aspect: X17 documentation truth, 5.2 "the migration as a file"
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:998-1003` ("Re-apply the operations_health_snapshot_internal body from 20260807150000_order_flow_health_card.sql").
- Effective: no
- What is wrong: the instruction is correct only while this file is the latest definition. Five later files redefine the function (`20260820160000`, `20260925120000`, `20261003120000`, `20261013120000`, `20261016120000`), so re-applying the 20260807 body drops what they added without an error. I verified the loss of the branch-availability card and the sweeper job; I did not diff the payment and refund cards.
- Evidence: on a clone of the chain the snapshot listed 10 systems with 6 cron jobs. After running the 20260807150000 body (`:119-1046`) it listed 9 systems (`branch_availability` gone) and 5 cron jobs (the sweeper gone), with no error. The ledger already warns about the same trap for the July body (`docs/MIGRATIONS.md` around line 6263: "Do not follow it").
- How to reproduce or confirm: clone the chain, run the query `select jsonb_array_length(r->'systems'), jsonb_array_length(r->'jobs') from (select public.operations_health_snapshot_internal() r) x` before and after applying lines 119-1046 of `20260807150000_order_flow_health_card.sql`.
- Impact: an operator following the in-file rollback would blind the board to the sweeper and the branch-availability card and and likely revert the payment and refund cards (not verified), silently.
- Confidence: confirmed (executed).
- Suggested fix: a rollback note should say it is valid only before the next redefinition and name the current definition instead; keep it out of the file or generate it.
- Live step implied: none (documentation only).
- Fixed since the pinned commit: no. The text is unchanged in the current tree.

### F-DBM-15-S004 Three unindexed look-ups per job on `cron.job_run_details` make the snapshot slow as the table grows

- Severity: low
- Aspect: X15 performance and cost
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:240-260` (the `lr`, `lt` and `ls` lateral sub-queries, each `where r.jobid = j.jobid ... order by ... limit 1`), called six times per snapshot.
- Effective: no (superseded, same sub-queries in `20261016120000_refund_retry_backoff.sql:1372-1392`)
- What is wrong: `cron.job_run_details` has only its primary key on `runid` (verified with `pg_indexes` on the clone), so each of the 18 look-ups is a sequential scan. Nothing in this file bounds the table.
- Evidence: on a clone I inserted 660,000 rows (the volume `20261001120000_prune_operational_run_history.sql:11` records for production) and `explain (analyze)` of `select public.operations_health_snapshot_internal()` took about 0.69 s of execution, against milliseconds on an empty table. The prune migration measured the same effect live: the evaluator's weekly average went from 0.16 s to 13.29 s (`20261001120000_prune_operational_run_history.sql:26-30`).
- How to reproduce or confirm: as above; `select indexname from pg_indexes where schemaname = 'cron'` shows no index on `jobid`.
- Impact: the evaluator (every five minutes) and the staff console call the snapshot; the console runs it under the 8 s statement timeout of `authenticated`. Mitigated since by pruning, but the cost is structurally three scans per job.
- Confidence: confirmed (local timing; the live figures are quoted from the repository, not read by me).
- Suggested fix: read each job's rows once (a single scan with `distinct on` or one aggregate per job) rather than three look-ups, or keep the table small as the prune migration does.
- Live step implied: none beyond a redefinition apply; whether `20261001120000` is applied live is unknown to me.
- Fixed since the pinned commit: partly. Pruning (`supabase/migrations/20261001120000_prune_operational_run_history.sql`) bounds the table; the three scans are unchanged at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1372-1392`.

### F-DBM-15-S005 The cron allowlist this file extends omits every later scheduled job, including the refund worker and the alert mailer

- Severity: low
- Aspect: X16 observability, X09 reliability
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:196-204` (the `expected` allowlist) and `:863-865` (`expected_jobs` 6, `critical_jobs` 3, `automation_jobs` 3, hard-coded).
- Effective: no, but the same six-row allowlist is in the effective body (`supabase/migrations/20261016120000_refund_retry_backoff.sql:1328-1335`)
- What is wrong: the board is `from expected e left join cron.job j`, so a job missing from the list produces no card, state or alert (the file's own header says so, lines 5-9). The chain now schedules twelve jobs, and six have no card: `payment-refund-worker`, `operations-alert-dispatch`, `admin-push-dispatch`, `loyalty-expiry`, `otp-retention-sweep` and `operational-history-prune`.
- Evidence: on the clone, `select jobname, schedule, active from cron.job` returned twelve rows, all active; the snapshot's `jobs` array listed six of them. The repository states the lesson itself ("a monitor that enumerates its subjects by name is correct until a subject is added", CLAUDE.md section 8).
- How to reproduce or confirm: compare `select jobname from cron.job` on the chain database with `jobs[].job_name` from the snapshot.
- Impact: a stopped alert mailer or refund worker would not show on the Operations Health board. I did not check whether other surfaces (the payment refund-visibility card, the alert outbox) cover some of these; refunds are frozen by CLAUDE.md section 6, so that one is low urgency today.
- Confidence: likely (list compared; coverage by other surfaces not checked).
- Suggested fix: derive the list from a registry or add a test that fails when a scheduled job is neither listed nor explicitly exempt.
- Live step implied: a redefinition apply.
- Fixed since the pinned commit: no. The allowlist is unchanged at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1328-1335` in the current tree.

### F-DBM-15-S006 Stale comments and an unasserted claim in the header

- Severity: info
- Aspect: 5.1 lens 8 truth of comments, 5.2 "does its verification block assert what it claims"
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:34-38`, `:51`, `:70`, `:930`
- Effective: no
- What is wrong: (1) the header says the body is the 20260807 body plus the additions and "Nothing else differs"; a diff shows three trailing blank lines were also removed (`diff` hunk `926,928d`); (2) line 51 "NOT APPLIED TO PRODUCTION by this change" stopped being true on 2026-08-21 (`docs/MIGRATIONS.md` ledger row 12); (3) lines 70 and 930 still describe the non-critical set as "evaluator + digest" although the sweeper is now a third member; (4) the file ends without any verification block, so nothing asserts that the stored body lists six jobs, that `operations_health_overall_state` accepts five arguments, or that the earlier files were applied; correctness rests only on the external full-text md5 in the ledger.
- Evidence: the quoted lines; `diff` of the two bodies.
- How to reproduce or confirm: extract `20260807150000...:119-1046` and this file's `:53-988` and run `diff`.
- Impact: cosmetic, but one of the places a reader would look to learn which crons are non-critical.
- Confidence: confirmed.
- Suggested fix: none required for a file that has applied; for later redefinitions keep the comment in step with the allowlist.
- Live step implied: none.
- Fixed since the pinned commit: no (the current tree's effective file still says "evaluator + digest" at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1180` and `:2247`).
