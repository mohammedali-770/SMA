# DBM-38 second read: findings

Package DBM-38 is one file, `supabase/migrations/20261016120000_refund_retry_backoff.sql` (2718 lines, blob 76d6e6536b4c). This is the second, independent read, with the lenses of PLAN.md 5.1 on every line and 5.2 for SQL.

Independence note: while grepping `docs` recursively for the refund worker's cron name I listed file names under `results/` (the output named `results/notes/slices/DBM-38-s1.md` and a few schema-state and cross-reference notes). I did not open any of them and saw no contents, so nothing from the first read shaped the findings below.

What I did, so the empty areas can be trusted:

- Read all 2718 lines in order. Restated every guard hash, header fingerprint and derivation claim from the artifacts: the five pre-image hashes (claim `e20c906d` content hash, finalize `0d64407a`, watchdog `fb4fc4e2`, snapshot `2ad226c3` and decoded `3847b5f3`), the five post-image hashes the guards also accept (`73b8c4e3`, `1524d484`, `93de2aaa`, `a7d35d65`, `0f8f08f9`), the three replay-state hashes (`727e7909`, `a05add09`, `1e300b3d`), the live-read figures in the header (claim 2151 chars `999471ee`, finalize 1481 chars `522174f6`, watchdog 34998 chars) and the 22 h 35 min arithmetic. All reproduce. Diffing each new body against its prior body gives exactly the hunks the header promises (claim 3, finalize 6, watchdog 3, snapshot 1).
- On a clone of the local chain template: ran the new functions as `anon`, `authenticated` and `service_role` privilege checks (only `service_role` can execute all five), called `refund_retry_delay` at null, negative, 0, 7, 8, 20, 21 and the integer maximum, drove a refund through ten claims and releases, called finalize with a wrong token, re-drove a capped refund, ran the watchdog through warning, acknowledge, handoff to R14 and recovery, and applied the file to the current chain (it refuses at its own claim guard, as designed). All clones were rolled back or dropped.
- Money path: the file redefines neither `place_order` nor `compute_order_snapshot` and asserts their hashes (`12b6816d`, `22e2d429`) at 2468-2484; no worked order is needed because no amount or rounding rule changes. Refund amounts are copied, never computed, in every function here.
- State machines: the refund row (pending, processing, then succeeded, failed or pending again) and the order's `refund_state` were exercised against the transition guard `enforce_refund_state_transition`. The cap path is `processing` to `failed`, which the guard allows. Starting from an order whose `refund_state` is `none` is refused (`none -> failed`), which cannot happen in the real flow because a refund row only exists after the state is `pending`.
- Grants: every function revokes `public, anon, authenticated` and grants `service_role` only (242-243, 344-345, 435-436, 2314-2317). The new column is readable by staff only through the existing `order_refunds_staff_read` policy (`is_staff()`); `anon` has no grant on the table.

Seven findings follow. None is critical or high.

### F-DBM-38-S001  A re-detected incident loses the administrator's acknowledgement note on the next scan

- Severity: medium
- Aspect: X16 observability and operations; 5.1 lens 1 (correctness) and lens 8 (truth of comments)
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:1017-1037 (watchdog step (a), `safe_details = d.safe_details` at line 1032), function `public.order_integrity_watchdog`. The same clause is in every earlier watchdog definition (first at 20260721170000:570), so the file carries it forward unchanged.
- Effective: yes
- What is wrong: step (a) rewrites `safe_details` of every incident that is detected again with the freshly built detection payload. `order_integrity_acknowledge_incident` stores the administrator's free-text note inside that same column (`safe_details || {ack_note}`), and acknowledging does not stop detection, so the next watchdog run (every 2 minutes) replaces the payload and deletes `ack_note`. `acknowledged_at`, the status and `acknowledged_by` survive, so the incident looks acknowledged with no record of why. R18 makes this common, because a stuck refund stays detected for up to a day.
- Evidence: line 1031-1032: `severity = d.severity,` then `safe_details = d.safe_details,`. Acknowledge function: `safe_details = case when p_note is null then safe_details else safe_details || jsonb_build_object('ack_note', left(p_note, 500)) end`. Local run (t6, rolled back): after the acknowledge UPDATE `status = acknowledged, has_note = t`; after one more watchdog call `status = acknowledged, has_note = f, ack_ts = t`. The paired suite `order_integrity_watchdog_test.sql` lines 634-648 sets its ack_note case up with the comment "the incident is NOT re-detected (safe_details keeps ack_note)", so no test covers the case that matters.
- How to reproduce or confirm: on a clone of the chain template, in one transaction: take the watchdog's advisory lock (key at file line 456), insert a branch and a cash order, set the order's `refund_state` to `pending` (the trigger opens the refund), set the refund to `attempt_count = 3`, `created_at = now() - 2 hours`; call `order_integrity_watchdog()`; run the same UPDATE the acknowledge function performs (adding an `ack_note`); call the watchdog again; read `safe_details ? 'ack_note'`.
- Impact: a person who acknowledges R14 or R18 and records why (for example that the customer was refunded by hand) loses the note within two minutes and nobody is told. The acknowledgement itself still suppresses nothing, so no alert is lost, but the triage record the console offers a text box for is discarded. The client does send the note (src/lib/api.ts:1461-1462).
- Confidence: confirmed (executed locally against the chain's effective definition)
- Suggested fix: direction only: make step (a) keep the administrator-written key (merge the detection payload over the stored one, or copy `ack_note` across), and add a paired-suite case where an acknowledged incident is detected again.
- Live step implied: a new migration redefining `order_integrity_watchdog` (owner-approved apply under CLAUDE.md section 5); no deploy.
- Fixed since the pinned commit: no. The file is byte-identical in the current tree (blob 76d6e6536b4c) and no later migration redefines the watchdog; current path:line is the same, 1031-1032.

### F-DBM-38-S002  The attempt cap counts claims, so a configuration outage fails refunds that were never sent

- Severity: low
- Aspect: X03 payments and refunds; 5.1 lens 8 (truth of names and messages)
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:384-399 (cap), 71-75 (header paragraph on what a capped refund may have done), function `public.finalize_order_refund`; caller supabase/functions/payment-refund/index.ts:171-181.
- Effective: yes
- What is wrong: `attempt_count` is incremented by `claim_order_refund` (line 333), not by a request to Moyasar. The worker releases a refund as `pending` without sending anything when it cannot resolve a usable key (`key_unavailable`, index.ts:175-180) and when its reconcile lookup fails. Each such release is a counted "attempt", so about 23 hours of a missing or mismatched key moves every pending refund to terminal `failed` with the text "Automatic refund stopped after 10 attempts. Last reason: ...", even though nothing was ever posted. The header warns only about the opposite risk (the refund may have landed) and tells the operator to check the dashboard first.
- Evidence: lines 388-399 quoted above in the file (`if v_attempts >= c_max_attempts then v_status := 'failed'`); index.ts:171 `const secretKey = resolved.ok ? resolved.secretKey : '';` and 175 `releaseReasonWithoutPosting('key_unavailable')`. Local run: ten claim/release cycles end `failed` with attempt_count 10 regardless of what the release said.
- How to reproduce or confirm: read the two call sites; locally, claim and release ten times with failure code `key_unavailable` and observe the capped row.
- Impact: low. The failure is loud (R14 critical, attention card) and docs/PAYMENTS.md runbook step 4 already says to fix `key_unavailable` first because every other refund will stop the same way, so the cost is manual dashboard refunds after a long outage, plus a message that says "attempts" for runs that sent nothing. It is the owner's rule ("10 unsuccessful attempts"), applied to a counter that is a claim count.
- Confidence: confirmed for the mechanism; the owner may well accept it
- Suggested fix: say so in the header and safe-error text ("10 runs"), or count only runs that reached the provider (a second counter written by the worker), or exempt releases whose code is `key_unavailable`.
- Live step implied: wording only needs a migration; a counter change needs a migration and a `payment-refund` deploy.
- Fixed since the pinned commit: no. Current tree: finalize unchanged (no later redefinition), worker path index.ts:171-181 unchanged.

### F-DBM-38-S003  R18 hands off to R14 through a "recovery" alert that says the stuck refund recovered

- Severity: low
- Aspect: X16 observability and operations
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:1050-1066 (resolve after two clean scans) and 1110-1122 (`recovery` outbox row), with the R18 rule at 968-999.
- Effective: yes
- What is wrong: when the tenth release writes the refund `failed`, R18 stops detecting it, resolves after two clean scans, and because an `opened` row exists the watchdog writes a `recovery` row for REFUND_STUCK (reason `auto_two_consecutive_clean_scans`). The refund did not recover; it was given up on, and R14 opens as critical at the same time. The incident timeline for the stuck incident therefore ends in "recovery".
- Evidence: local run (t4, rolled back): outbox rows `REFUND_FAILED opened critical`, `REFUND_STUCK opened warning`, `REFUND_STUCK recovery warning (auto_two_consecutive_clean_scans)`; incidents `REFUND_FAILED critical open`, `REFUND_STUCK warning resolved`. Paired suite case 8 asserts the handoff but not the alert rows.
- How to reproduce or confirm: as t4: refund pending 2 hours old with `attempt_count = 9`, watchdog twice (second after back-dating `first_detected_at` 20 minutes), claim, finalize as `pending` (tenth release), watchdog three times, read `order_integrity_alert_outbox`.
- Impact: low. The outbox is not dispatched today (no consumer of `order_integrity_alert_outbox` exists in the tree outside the watchdog and the timeline function), so only the console timeline shows it. If a dispatcher is added, an operator would receive "recovered" for a refund that needs a manual refund.
- Confidence: confirmed
- Suggested fix: resolve R18 with a distinct reason when the same order has a failed refund, and skip the `recovery` row in that case, or label it as a handoff.
- Live step implied: a new migration redefining the watchdog.
- Fixed since the pinned commit: no (watchdog not redefined; same lines 1050-1122 today).

### F-DBM-38-S004  The column comment and header say `next_attempt_at` is cleared on every failure, but lease expiry leaves it set

- Severity: low
- Aspect: 5.1 lens 8 (truth of comments); X03
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:222-223 (column comment "Cleared on succeeded and failed"), 31-32 and 407-409; the function that breaks it is `expire_stale_order_refund_claims` (20260729090000, 20261003120000), which this file does not touch; `claim_order_refund` (lines 331-335) also leaves the old value in place.
- Effective: yes
- What is wrong: only `finalize_order_refund` clears `next_attempt_at`. A refund claimed with a past `next_attempt_at` keeps that value while `processing`, and when its lease expires it becomes `failed` with `failure_code = lease_expired` and the stale timestamp still set.
- Evidence: local run (t5, rolled back): after claim `stale_kept = t`; after `expire_stale_order_refund_claims()` returned 1, row is `failed, lease_expired, next_attempt_at_still_set = t`.
- How to reproduce or confirm: as t5 (back-date `updated_at` with `session_replication_role = replica` because the BEFORE UPDATE trigger resets it).
- Impact: low. Claims are gated on `status = 'pending'`, so the value is inert while the row is failed. It would matter only if an operator flips a failed row back to `pending` by hand: the stale past timestamp makes it due at once, which is probably wanted, but the comment promises something else.
- Confidence: confirmed
- Suggested fix: correct the comment (or clear the column in `claim_order_refund` and in the lease-expiry update).
- Live step implied: comment-only, or a migration if the behaviour is changed.
- Fixed since the pinned commit: no (expire function not redefined after this file).

### F-DBM-38-S005  R18 and the payment card are silent about a refund that was never tried, and nothing watches the refund cron

- Severity: low
- Aspect: X16 observability and operations; X03
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:968-976 (comment), 995 (`r.attempt_count >= 1`), 1330-1335 (the cron allowlist the health snapshot watches).
- Effective: yes
- What is wrong: the rule comment says that "the critical tier mostly means the worker has not been running". That is true only after a first attempt. A pending refund with `attempt_count = 0` is excluded (owner decision 3, recorded in the header), and `payments_needing_attention_internal` filters its "retrying" list the same way. The health snapshot's cron allowlist has six jobs and `payment-refund-worker` is not one of them. The scenario the comment describes (worker off from the start) is therefore the one nothing reports. docs/PAYMENTS.md records that the cron was inactive from 2026-07-29 until 2026-11-19.
- Evidence: line 995 `where r.status = 'pending' and r.attempt_count >= 1`; lines 1330-1335 list account-deletion-processor, lazywait-sync, order-integrity-watchdog, operations-alerts-evaluator, operations-digest-generator, branch-availability-sweep; a search of all stored function bodies in the chain for `payment-refund-worker` returns 0 (the term is valid: the same string is found in the 20260729 scheduler migration text, so the zero is a real absence from function bodies).
- How to reproduce or confirm: insert a cash order, move it to `refund_state = 'pending'`, leave the refund at attempt 0 and 30 hours old, run the watchdog: no incident (the paired suite case 6 asserts exactly this).
- Impact: low today because the owner chose it and the cron is now on; if the job is ever paused again, a customer owed money is visible nowhere in the watchdog or health cards.
- Confidence: confirmed for the facts; whether it is a defect is the owner's call
- Suggested fix: add `payment-refund-worker` to the cron allowlist (non-critical), or add an R18 arm for a refund older than a threshold with no attempt.
- Live step implied: a migration; owner decision.
- Fixed since the pinned commit: no. Current tree: the snapshot function is not redefined after this file.

### F-DBM-38-S006  The money-path hash assertion and the guards make the file impossible to re-apply once the chain moves on

- Severity: info
- Aspect: 5.2 the migration as a file; X20
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:2468-2484 (`12b6816d...` and `22e2d429...`), 156-162 (claim guard), 100-114 (header on replay).
- Effective: yes
- What is wrong: nothing is wrong at the pinned commit. The header says a re-apply is accepted. That holds only while the chain stops at this file: a later migration redefines `place_order` (20261019, hash now `7078c7dd`), and 20261022 redefines `claim_order_refund`. I applied the file to the current chain template: it stops at the first guard, "claim_order_refund is not the 20261013 body (content md5 45077022...): re-derive this file", before writing anything. The SQL CI idempotence step is report-only (run.sh line 85), so this is not a build failure. The paired suite pinned the old `place_order` hash and was updated in the current tree (refund_retry_backoff_test.sql:460).
- Evidence: the guard output above; `.github/sql-ci/run.sh:85` "REPORT ONLY".
- How to reproduce or confirm: `psql -f` the file against a clone of the template.
- Impact: none now; it refuses safely and early. Recorded because "re-apply accepted" is a claim with a shelf life.
- Confidence: confirmed
- Suggested fix: none needed; optionally state in the header that replay is only supported up to this file.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (by design); the file is unchanged.

### F-DBM-38-S007  The pending-refund queue index does not match the claim query

- Severity: info
- Aspect: X15 performance; 5.2 tables (indexes on queue predicates)
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:306-312 (claim scan), against `order_refunds_queue_idx (created_at) where status = 'pending'`.
- Effective: yes
- What is wrong: the scan filters `status = 'pending'` and `next_attempt_at`, and orders by `updated_at, created_at, id` with `limit 50`; the partial index is ordered by `created_at` only and does not include `next_attempt_at` or `updated_at`.
- Evidence: index definition read from the chain template; claim body lines 306-312.
- How to reproduce or confirm: `\d public.order_refunds`.
- Impact: none at the present size of the table (a handful of rows per day); the planner will scan the small pending set and sort it.
- Confidence: confirmed
- Suggested fix: none unless the pending set ever grows large.
- Live step implied: none.
- Fixed since the pinned commit: not applicable.
