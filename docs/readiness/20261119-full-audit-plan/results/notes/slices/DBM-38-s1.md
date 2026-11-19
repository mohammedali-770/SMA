# DBM-38 slice 1: `supabase/migrations/20261016120000_refund_retry_backoff.sql` lines 1-1722

Range read: 1-1722

Read from disk in the audit worktree in consecutive ranges with no gap:
1-260, 260-460, 460-700, 700-940, 940-1175, 1175-1420, 1420-1600,
1600-1722 (the last read ran on to 1730; 1723-1730 belong to slice 2 and are
not claimed here). File blob `76d6e6536b4c` (matches `ledger.tsv`), 2718
lines, sha256 `96a17fd96dd7`, which matches the sha256 recorded in
`docs/MIGRATIONS.md:1777` (ledger row 121).

This part of the file is gap PG-01, the refund back-off: the header (1-117);
a read-only pre-image guard (`do $pre$`, 122-215) that checks
`order_refunds.next_attempt_at`'s type if it exists, recognises the chain
replay state, and refuses unless `claim_order_refund(text, uuid[])`,
`finalize_order_refund`, `order_integrity_watchdog` and
`operations_health_snapshot_internal` hold a known pre- or post-image and
`refund_retry_delay` has no foreign overload; the new column
`order_refunds.next_attempt_at` (220-223); `refund_retry_delay(integer)`
(229-246); `claim_order_refund(text, uuid[])` re-created with a due filter in
the scan and under the lock (262-345); `finalize_order_refund` re-created
with the 10-attempt cap and the back-off stamp (356-436);
`order_integrity_watchdog` re-emitted whole with R18 `REFUND_STUCK`, the
incident update copying the detection's severity, and a one-time
`escalated` outbox row (449-1150); and the first 560 lines of
`operations_health_snapshot_internal` (1163-1722: declarations, the
lazywait and order-integrity summaries, the cron allowlist, account
deletion, the payment card with `REFUND_STUCK` added to its incident list,
and the start of the push card). The rest of the snapshot, its grants and the
self-verification blocks are slice 2.

Checked against:

- **Effective definitions.** `grep -ln "function public.<name>("` over all of
  `supabase/migrations/*.sql`: for `refund_retry_delay`,
  `claim_order_refund`, `finalize_order_refund`, `order_integrity_watchdog`
  and `operations_health_snapshot_internal` the last file listed is this
  one. `grep -n` for each name over `20261017120000_advisor_fixes.sql` and
  `20261018120000_refund_cancelled_paid_orders.sql` finds only a comment
  (`20261018120000:77`). Every definition in this slice is therefore the
  effective one.
- **"Derived, not retyped" claims.** `diff` of
  `20261013120000_payment_refund_visibility.sql:290-934` against this file's
  449-1160 shows exactly the three hunks the comment at 442-448 names (R18
  inserted before the scope note, the `severity = d.severity` line in step
  (a), the `escalated` insert), and R1-R17 byte-identical. `diff` of
  `20261013120000:193-268` against 264-346 shows only the comment and the two
  due filters (310, 316). `diff` of `20261013120000:984-2140` against
  1163-2320 shows only `REFUND_STUCK` in the payment card list (1657-1659)
  and the function comment (slice 2). `finalize_order_refund` was compared
  with `20260724120000_order_confirmation_state_machine.sql:690-740`: the
  status check, token fence and return values are unchanged, as 350-355 say.
- **Recorded fingerprints, recomputed on a clone of `sma_chain_template`**
  (`audit_dbm_38_1`, every probe inside `begin ... rollback`, clone dropped
  afterwards). `md5(prosrc)` / length: `claim_order_refund` `a97954d89759` /
  2627, `finalize_order_refund` `0605d1dae897` / 3184, `refund_retry_delay`
  `4d49c1987b09` / 140, `order_integrity_watchdog` `93de2aaacc8d` / 38612,
  `operations_health_snapshot_internal` `a7d35d65657b` / 50878 (the
  as-written form; ledger row 121 records the transport form `0f8f08f9d128`
  / 50778, and the guard at 198-201 accepts both). Content hashes (comments,
  whitespace and semicolons removed): claim `73b8c4e3a095`, finalize
  `1524d484d678`, the post-image values the guard accepts at 159 and 173.
  All equal row 121's post-image table.
- **Behaviour, executed on the clone.** `refund_retry_delay(n)` for n = -1..12
  gave 5,5,5,10,20,40,80,160,320,360,360,360,360,360 minutes;
  `refund_retry_delay(null)` 00:05:00; `refund_retry_delay` at the largest integer
  06:00:00; the sum over n = 1..9 is 22:35:00, the header's figure at 37.
  Releasing a refund at attempt 9 stamped `next_attempt_at` 360 minutes
  ahead, and the next claim skipped it while taking a due one. Releasing at
  attempt 10 with `key_unavailable` wrote `failed`, failure code
  `key_unavailable`, "Automatic refund stopped after 10 attempts. Last
  reason: No usable Moyasar secret key for this payment's mode. Nothing was
  sent.", order `refund_state` `failed`. A reasonless release at the cap
  wrote `retry_limit_reached` twice over. Watchdog: one run gave status
  `success`, 18 rules evaluated, R18 `warning` for a 2-hour refund after 9
  attempts, R18 `critical` for a 30-hour refund after 1 attempt, R14 for the
  capped one, and nothing for a 30-hour refund never tried (D1-1). Escalation:
  an R18 incident that had an `opened` row at warning got exactly one
  `escalated` row at critical over two further runs; after the cap wrote
  `failed`, R18 resolved after two clean scans with one `recovery` row and
  R14 opened. With an enabled, configured payment row the payment card read
  `failing`; `order_integrity_health_summary()` read `failing`.
- **Grants, as an outcome.** As `anon` and as `authenticated`, calling each
  of the five functions raised `permission denied`. ACLs on the clone are
  `{service_role=X, root=X}`; the four refund functions are `SECURITY
  DEFINER` with `search_path=public`; `refund_retry_delay` is invoker,
  `immutable`, `search_path=public`. The revokes at 242, 344 and 435 name
  `public, anon, authenticated`.
- **Callers.** `payment-refund/index.ts:88-91` is the only caller of
  `claim_order_refund` and passes `p_exclude_refund_ids`;
  `finalize_order_refund` is called at `:119`, `:146`, `:176`, `:238` and
  `:303` with the same six named arguments, so "no redeploy" (27-29, 78-80)
  holds. `outbox.alert_type` admits `escalated`
  (`20260721170000_order_integrity_watchdog.sql:207`), so the new insert at
  1095 cannot raise.
- **Queues and concurrency (§5.2).** The claim keeps `for update skip
  locked` and re-checks status and due-ness under the lock (314-317); the cap
  read in finalize is `for update` under the same token fence as its update
  (389-392), so a lost claim leaves `v_attempts` NULL and the update refuses
  as before. The lease reaper `expire_stale_order_refund_claims`
  (`20260729090000_payment_refund_scheduler.sql:124-175`) writes `failed`
  without going through finalize (D1-6).
- **Money path (§5.2).** No definition in this slice computes a price, a
  total, a discount, loyalty or a comp. `finalize_order_refund` and
  `claim_order_refund` pass `order_refunds.amount` (`numeric`) through
  unchanged; R18 and R14 only `round(r.amount, 2)` for display. The three
  worked orders §5.2 asks for have nothing to be recomputed against here;
  recorded as not applicable rather than skipped. The schedule arithmetic is
  recomputed above instead.
- **Tests.** `supabase/tests/refund_retry_backoff_test.sql` CASE 1 (the
  schedule), CASE 2 (releases and early claims), CASE 3 (due filter, 50-row
  backlog), CASE 4 (the cap, R14, reasonless cap), CASE 5 (success, definite
  failure, token fence), CASE 6 (R18 thresholds; line 335 asserts that a
  never-tried refund raises nothing, pinning D1-1's blind spot as intended
  behaviour). No case exercises a `key_unavailable` or `reconcile_unavailable`
  release reaching the cap (D1-2) or the lease reaper's effect on
  `next_attempt_at` (D1-6).

## Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                    | file:line | Effective                                          |
| -------- | ----------------------------------------------------------------------- | --------- | -------------------------------------------------- |
| column   | `public.order_refunds.next_attempt_at timestamptz` (added)              | 220       | yes                                                |
| comment  | column `public.order_refunds.next_attempt_at`                           | 222       | yes                                                |
| function | `public.refund_retry_delay(integer)` (created)                          | 229       | yes                                                |
| revoke   | `refund_retry_delay(integer)` from public, anon, authenticated          | 242       | yes                                                |
| grant    | `refund_retry_delay(integer)` execute to service_role                   | 243       | yes                                                |
| comment  | function `public.refund_retry_delay(integer)`                           | 245       | yes                                                |
| function | `public.claim_order_refund(text)` (dropped if present)                  | 262       | yes (absent afterwards; replay state only)         |
| function | `public.claim_order_refund(text, uuid[])` (replaced)                    | 264       | yes                                                |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated     | 344       | yes                                                |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role              | 345       | yes                                                |
| function | `public.finalize_order_refund(uuid, text, text, text, text, text)`      | 356       | yes                                                |
| revoke   | `finalize_order_refund(...)` from public, anon, authenticated           | 435       | yes                                                |
| grant    | `finalize_order_refund(...)` execute to service_role                    | 436       | yes                                                |
| function | `public.order_integrity_watchdog()` (replaced, ACL kept)                | 449       | yes                                                |
| function | `public.operations_health_snapshot_internal()` (replaced)               | 1163      | yes (its grants at 2314-2316 are slice 2)          |

The pre-image `do` block (122) reads only `pg_attribute` and `pg_proc`. No
data is written by lines 1-1722 outside function bodies; the temporary tables
`_det` and `_resolved` are created inside the watchdog body (546, 560) with
`on commit drop`.

## Unit verdicts

```
supabase/migrations/20261016120000_refund_retry_backoff.sql	122	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	220	findings	D1-6
supabase/migrations/20261016120000_refund_retry_backoff.sql	229	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	242	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	243	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	262	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	264	findings	D1-7
supabase/migrations/20261016120000_refund_retry_backoff.sql	331	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	337	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	344	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	345	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	356	findings	D1-2
supabase/migrations/20261016120000_refund_retry_backoff.sql	401	findings	D1-2
supabase/migrations/20261016120000_refund_retry_backoff.sql	423	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	435	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	436	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	449	findings	D1-1,D1-3,D1-4
supabase/migrations/20261016120000_refund_retry_backoff.sql	472	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	477	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	568	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	587	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	602	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	622	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	638	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	664	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	683	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	701	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	716	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	731	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	748	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	788	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	812	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	846	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	878	findings	D1-3
supabase/migrations/20261016120000_refund_retry_backoff.sql	901	findings	D1-3
supabase/migrations/20261016120000_refund_retry_backoff.sql	930	findings	D1-3
supabase/migrations/20261016120000_refund_retry_backoff.sql	982	findings	D1-1
supabase/migrations/20261016120000_refund_retry_backoff.sql	1018	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1041	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1053	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1073	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1095	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1112	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1125	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1140	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	1163	findings	D1-1,D1-5
```

The verdict for 1163 covers lines 1163-1722 of the function only; slice 2
reads the rest of its body (D1-5 of DBM-36, the `E'\v'` trim set at
1761-1762, falls there).

## Draft findings

### D1-1 A refund the worker never claims is reported nowhere, and the refund worker's cron job is not on the health card's allowlist

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X09 Concurrency and reliability; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:968-999` (R18 in `order_integrity_watchdog`, predicate at 995 `r.attempt_count >= 1`); `:1328-1336` (`operations_health_snapshot_internal` cron allowlist, which lists six jobs and not `payment-refund-worker`); `:974-976` (R18 comment); the cron driver `public.invoke_payment_refund_processor()` at `20261003120000_moyasar_only_payments.sql:449-525`
- Effective: yes (every definition named is the latest in `supabase/migrations`)
- What is wrong: R18 matches only `r.status = 'pending' and r.attempt_count >= 1`, so a refund the worker has never claimed raises nothing at any age. The comment at 974-976 says "the critical tier mostly means the worker has not been running", but a worker that has not run since the refund opened leaves `attempt_count` at 0, and then R18 never fires at all. Nothing else watches the worker: the health snapshot's cron allowlist names `account-deletion-processor`, `lazywait-sync`, `order-integrity-watchdog`, `operations-alerts-evaluator`, `operations-digest-generator` and `branch-availability-sweep` (1330-1335), not `payment-refund-worker`, and the driver returns NULL without raising on every preflight failure (`20261003120000:476` missing or duplicate row, `:484` provider disabled, `:487` not Moyasar, `:495` no trigger secret, `:501` no project URL), so pg_cron records such a tick as `succeeded`. The worker itself answers 401 or 503 before any claim (`payment-refund/index.ts:66-70`), which the fire-and-forget `net.http_post` never reads. The admin attention list has the same predicate (`20261013120000:2214` `where r.status = 'pending' and r.attempt_count >= 1`). The header's own rule, "A monitor that names its subjects goes quiet when one is added" (62-63), applies to the allowlist and was not applied to it.
- Evidence: on clone `audit_dbm_38_1`, a `pending` refund created 30 hours earlier with `attempt_count 0`, beside refunds that R18 did report, opened no incident after a watchdog run (run `success`, 18 rules evaluated). The paired suite pins this as intended: `supabase/tests/refund_retry_backoff_test.sql:335-336` `if pg_temp.rbo_sev('REFUND_STUCK:' || o_0) is not null then raise exception 'CASE 6 FAILED: a refund never tried raised %'`. Positive control for the allowlist search: `grep -n "branch-availability-sweep" supabase/migrations/20261016120000_refund_retry_backoff.sql` finds 1335; the same search for `payment-refund-worker` over lines 1163-2320 finds nothing. The documents state the blind spot, as an owner choice, for the case where the job is off: `docs/ORDER_INTEGRITY_WATCHDOG.md:241-244` "a refund never tried ... is listed nowhere but the database until the job runs once", `docs/PAYMENTS.md:1348-1349`. Neither says that a job that is on but failing its preflight, or a worker refusing the call, has the same effect, nor that the cron card does not list the job.
- How to reproduce or confirm: clone `sma_chain_template`; in a transaction insert a branch, an order and an `order_refunds` row (`status 'pending'`, `attempt_count 0`, `created_at now() - interval '30 hours'`); call `public.order_integrity_watchdog()`; `select count(*) from order_integrity_incidents where rule_code = 'REFUND_STUCK'` reads 0; `jsonb_path_query(operations_health_snapshot_internal(), '$.systems[*] ? (@.id == "database_jobs").details.jobs[*].job_name')` lists no refund job.
- Impact: customers owed a refund. Once automated refunds are switched on (the `payment-refund-worker` job is inactive today, `docs/MIGRATIONS.md:1777`), any later stop of the job, a blank `refund_trigger_secret`, a disabled payment row or a missing project URL leaves every newly enrolled refund (`20261018120000` enrols cancelled paid orders) waiting with no incident, no attention-card row and no unhealthy cron card. The money is delayed, not lost, and refunds already tried once still reach R18.
- Confidence: confirmed for the detection gap (local execution, the suite's own assertion) and the allowlist omission (read and searched with a positive control); likely for the "succeeded" cron row on a preflight failure, settled by running the driver on a clone with the payment row disabled and reading `cron.job_run_details`.
- Suggested fix: add `payment-refund-worker` to the allowlist (non-critical while refunds are off), and either let R18, or a separate warning, also report a never-claimed pending refund once automated refunds are enabled; correct the comment at 974-976. The "at least one attempt" condition is the owner's decision (header line 13), so changing R18 itself needs the owner.
- Live step implied: a migration apply (§5) and an owner decision on R18's scope; refund-specific, so check the §6 freeze position first.

### D1-2 The 10-attempt cap counts releases that never contacted Moyasar, so a day-long key problem turns every queued refund into `failed` though nothing was sent

- Severity: low
- Aspect: X03 Payments and refunds; X09 Concurrency and reliability
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:384-398` and `:410` (`finalize_order_refund`, the cap and the back-off); counted at `:333` (`claim_order_refund`); the releases in `supabase/functions/payment-refund/index.ts:171-181` (`key_unavailable`) and `:231-243` (`reconcile_unavailable`); reasons at `supabase/functions/_shared/moyasarRefund.ts:366-377`
- Effective: yes
- What is wrong: `claim_order_refund` counts an attempt at every claim (333), and `finalize_order_refund` turns the tenth `pending` release into `failed` whatever the release's reason (393-398). The worker also releases without posting: when no usable secret key resolves ("No usable Moyasar secret key for this payment's mode. Nothing was sent.") and when it cannot reconcile a previous attempt ("Nothing was sent."). Those releases also take the back-off, so a key that is missing or filed under the wrong mode for about 23 hours (the schedule's 22 h 35 min plus the 5-minute ticks) exhausts the cap of every refund in the queue. Each is then terminal: no product RPC moves a `failed` row back (searched below), so each needs a person. The owner's decision reads "after 10 unsuccessful attempts" (header 10); whether a release that made no call is an attempt is not stated anywhere, and the header's warning list (71-75) does not include `key_unavailable`.
- Evidence: executed on the clone: a refund claimed for the tenth time and released with `key_unavailable` read `failed | 10 | key_unavailable | Automatic refund stopped after 10 attempts. Last reason: No usable Moyasar secret key for this payment's mode. Nothing was sent.`, and its order `refund_state failed`. `grep -n "update public.order_refunds" supabase/migrations/*.sql` (positive control: it finds this file's 331 and 401) finds no writer outside the worker's two functions, the lease reaper and test fixtures that sets `status = 'pending'` on an existing row. `refund_retry_backoff_test.sql` has no case for a no-call release at the cap (`grep -n "key_unavailable\|reconcile_unavailable"` over it finds nothing; the same grep over `supabase/functions/_shared/moyasarRefund.ts` finds 366-376).
- How to reproduce or confirm: on a clone, set a refund to `processing` with `claim_token 't'` and `attempt_count 10`, call `finalize_order_refund(id, 't', 'pending', null, 'key_unavailable', 'x')`, and read the row.
- Impact: customers owed a refund and the staff who must then refund each one by hand. Needs a configuration fault lasting most of a day while automated refunds are on; the outcome is visible (R14, the attention card), so nothing is silent.
- Confidence: confirmed by execution; the severity rests on how long a key fault can plausibly last unnoticed.
- Suggested fix: count an attempt only when the worker posted or reconciled, for example by not counting releases carrying `key_unavailable` (or by letting finalize decrement for that code), or record the owner's answer that a no-call release counts.
- Live step implied: an owner decision, then a migration apply and possibly a `payment-refund` deploy (§5); refund-specific, so check the §6 freeze position.

### D1-3 R15, R16 and order-less R17 incidents still have no reachable exit in the effective watchdog

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:869-891` (R15), `:893-914` (R16), `:916-966` (R17), all in `order_integrity_watchdog`; the payment card count at `:1641-1660` (`operations_health_snapshot_internal`)
- Effective: yes (this is the effective definition; the same text was first written in `20261013120000` and is DBM-36's draft D1-1)
- What is wrong: carried byte-identical from `20261013120000` (the `diff` above shows no hunk in 869-966). R15 and R16 end only when the `payment_records` row stops being a failed duplicate or mismatch, "for example 'refunded'" (875), and R17 only when a row with the payment id is `paid` or `refunded` or a duplicate or mismatch (959-963). No product code writes `payment_records.status = 'refunded'`, and the decided remedy for a duplicate is a hand refund in Moyasar's dashboard that nothing records (header 66-67, PG-14). The payment card counts every unresolved critical incident on these codes (1644-1645 `status <> 'resolved' and severity = 'critical'`), so suppression does not clear it. R14 has the same shape after a capped refund is refunded by hand, which the comment at 831-833 states.
- Evidence: positive control `grep -rln "status *= *'failed'" supabase/migrations/*.sql` lists files (for example `20260708140000_lazywait_stale_reap.sql`); `grep -rn "payment_records" supabase/migrations/*.sql | grep -i "'refunded'"` prints nothing in this session, and `grep -rn "status: *'refunded'" supabase/functions --include=*.ts | grep -v test` prints nothing. Local execution of the stuck incidents is recorded in DBM-36 slice 1 D1-1 and was not repeated here.
- How to reproduce or confirm: as DBM-36 slice 1 D1-1, against this file's bodies (they are the effective ones).
- Impact: as DBM-36 D1-1: after the first hand-refunded duplicate or mismatch, the Order Integrity and payment cards read `failing` indefinitely, masking later incidents on the same card fingerprint.
- Confidence: confirmed for the missing writer (search with a positive control); the incident persistence is confirmed by DBM-36's execution on identical text.
- Suggested fix: a recorded settlement (an admin-only, AAL2, audited "refunded by hand" action, or a settlement table the rules read), with the PG-14 plan widened to failed duplicate and mismatch rows.
- Live step implied: a migration apply and a console change, each a §5 approval; payment-specific, so check the §6 freeze first. Consolidation should merge this with DBM-36's D1-1.

### D1-4 The watchdog scope note says "the scope is now 13" in a body with 18 rules

- Severity: low
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1010-1012` (`order_integrity_watchdog`)
- Effective: yes
- What is wrong: the parenthetical "this file adds R12/R13, so the scope is now 13" was carried from `20260831120000_watchdog_cash_order_coverage.sql:438` through `20261013120000:820`; this file adds R18 directly above it (968-999), so the stated count is five short. The comment at 444 says the R18 block was "inserted at the confirmation_required scope note", which is why the note was not edited.
- Evidence: `grep -c "v_evaluated := v_evaluated + 1"` over lines 449-1150 prints 18; on the clone a run recorded `rules_evaluated = 18`.
- How to reproduce or confirm: the grep above; compare with 1012.
- Impact: a reader of the effective body is told the watchdog has 13 rules. Small; the body is a derivation anchor for later files.
- Confidence: confirmed by reading and by the run's `rules_evaluated`.
- Suggested fix: correct the parenthetical the next time the function is re-emitted. Merge with DBM-36's D1-2.
- Live step implied: none until the next watchdog migration.

### D1-5 The payment card's stale-attempt count still forgets a settled but unconfirmed attempt after 24 hours

- Severity: low
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1602-1629` (`operations_health_snapshot_internal`, payment card)
- Effective: yes
- What is wrong: carried byte-identical from `20261013120000:1432-1451` (DBM-36 D1-3). The `provider_ref is not null` count that sets `degraded` keeps `created_at >= now() - interval '24 hours'` (1614), so an attempt Moyasar settled on whose confirmation failed stops moving the card a day after it was opened, while the money is still held; `open_unverified_24h` (1623-1629) has the same bound. R17 covers the case only when its log row was written.
- Evidence: 1613-1615 `and provider_ref is not null and created_at >= now() - interval '24 hours' and coalesce(initiated_at, created_at) < now() - interval '30 minutes';`.
- How to reproduce or confirm: as DBM-36 slice 1 D1-3.
- Impact: needs two failures together (confirmation failed and its log row lost); R17 is the main detector.
- Confidence: confirmed by reading.
- Suggested fix: drop the 24-hour bound for the stamped count, or add a watchdog rule for stamped `initiated` attempts past a set age. Merge with DBM-36's D1-3.
- Live step implied: a migration apply (§5); payment-specific, so check the §6 freeze.

### D1-6 The column comment says `next_attempt_at` is cleared on `failed`, but a refund failed by the lease reaper keeps its last back-off stamp

- Severity: info
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:222-223` (comment on `order_refunds.next_attempt_at`) and header 31-32; the writer `public.expire_stale_order_refund_claims` at `20260729090000_payment_refund_scheduler.sql:151-157`
- Effective: yes (the comment and both functions are the latest definitions)
- What is wrong: the comment reads "Cleared on succeeded and failed." Only `finalize_order_refund` clears it (410). `claim_order_refund` leaves the previous release's stamp on a `processing` row (331-335), and the lease reaper moves an abandoned `processing` row to `failed` / `lease_expired` without touching the column, so that `failed` row keeps a non-null `next_attempt_at`.
- Evidence: on the clone, a refund with `attempt_count 2` and a past `next_attempt_at` was claimed, its `updated_at` set two hours back, and `expire_stale_order_refund_claims()` returned 1; the row then read `failed | lease_expired | next_attempt_at is not null = t`.
- How to reproduce or confirm: the steps above inside `begin ... rollback` (the `updated_at` trigger must be bypassed with `session_replication_role = replica` to age the row).
- Impact: none on behaviour, since a `failed` row is never claimed and R18 reads only `pending`; a reader or a report filtering on the column is told something false.
- Confidence: confirmed by execution.
- Suggested fix: reword the comment ("cleared by finalize_order_refund on succeeded and failed"), or clear the column in the reaper next time it is re-emitted.
- Live step implied: none until the next refund migration.

### D1-7 The refund queue index still does not match the claim's order

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:306-312` (`claim_order_refund` candidate scan); index `order_refunds_queue_idx` at `20260724120000_order_confirmation_state_machine.sql:146-148`
- Effective: yes
- What is wrong: carried from `20261013120000` (DBM-36 D1-4), now with a second filter: the scan orders by `updated_at, created_at, id` and filters `next_attempt_at`, while the only queue index is `(created_at) where status = 'pending'`, so every pending row is read and sorted before `limit 50`.
- Evidence: on the clone `pg_indexes` for `order_refunds` lists `order_refunds_pkey`, `order_refunds_idem_uq`, `order_refunds_one_active_uq`, `order_refunds_queue_idx ... btree (created_at) WHERE (status = 'pending'::text)` and `order_refunds_payment_record_id_idx`, none on `updated_at` or `next_attempt_at`.
- How to reproduce or confirm: `explain select id from order_refunds where status = 'pending' and (next_attempt_at is null or next_attempt_at <= now()) order by updated_at, created_at, id limit 50` on a clone.
- Impact: none at today's volume (ledger row 121 recorded 0 `order_refunds` at apply time).
- Confidence: confirmed by reading; the cost is negligible at current size.
- Suggested fix: none needed now. Merge with DBM-36's D1-4.
- Live step implied: none.
