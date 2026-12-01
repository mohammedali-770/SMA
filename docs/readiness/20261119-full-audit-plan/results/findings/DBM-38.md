# Findings: DBM-38

Package file: `supabase/migrations/20261016120000_refund_retry_backoff.sql`
(2718 lines), read in two slices, 1-1722 and 1723-2718. The slice notes are
`results/notes/slices/DBM-38-s1.md` and `results/notes/slices/DBM-38-s2.md`.
This file consolidates them. Migration versions in prose are written
`YYYYMMDD_HHMMSS` to keep digit runs short.

No critical or high findings. No definition in this file computes a price,
total, discount, loyalty or comp, so the §5.2 worked orders do not apply. The
money-path pair the file asserts (2462-2484) still hashes `12b6816d256c` /
`22e2d4293545` on the full chain clone.

What the slices executed, on clones of `sma_chain_template`
(`audit_dbm_38_1`, `audit_dbm_38_2`). Every probe ran inside
`begin ... rollback`, and both clones were dropped afterwards:

- all five redefined functions are the effective definitions. No later
  migration defines any of them. `20261018_120000:77` names one only in a
  comment;
- the derivation diffs against `20261013_120000` show only the hunks the file
  names;
- the post-image fingerprints match `docs/MIGRATIONS.md` ledger row 121;
- the back-off schedule was recomputed. It sums to 22 h 35 min over attempts
  1-9, which matches the header;
- the cap, the R18 tiers, the escalation row and the recovery were exercised;
- `anon` and `authenticated` get `permission denied` on all five functions;
- both self-verification blocks pass, and five mutants were all killed;
- five paired suites pass.

Consolidation: the two slices found no shared defect, so all ten drafts are
kept. Slice 1's draft D1-5 is a different defect from slice 2's D2-1, although
slice 1 also used the label "D1-5" for DBM-36's trim-set draft. Four findings
are carried byte-identical from `20261013_120000` and duplicate DBM-36 drafts.
Each is noted below for cross-package merging: 002, 005, 006 and 009.

Spot-checks made during consolidation:

- 001: R18's predicate at 995 and the six-row allowlist at 1328-1336 were
  re-read. They are as quoted.
- 002: the R15/R17 exit comments at 869-875 and 955-963 were re-read. The
  claim "no product code writes `payment_records.status = 'refunded'`" was
  widened. The 11 `update public.payment_records` statements across
  `supabase/migrations/*.sql` were checked: none of the four lines after any
  of them contains `refunded`. The six non-test function files that touch
  `payment_records` set only `paid`, `failed` or `skipped`. The only
  `'refunded'` literals in `supabase/functions` are Moyasar outcome mapping
  and comments (`_shared/moyasar.ts:459-535`, `:1128-1139`,
  `payment-verify/index.ts:374`). The finding holds.
- 004: the scope note at 1008-1012 was re-read.
- 006: the literal `E' \t\n\r\f\v'` at 1761-1762 was re-read. PostgreSQL's
  `E''` escapes are `\b \f \n \r \t`, octal, `\x` and Unicode, so `\v` is the
  letter `v`. The slice's execution (`length(E'\v') = 1`, value `v`) agrees.

### F-DBM-38-001 A refund the worker never claims is reported nowhere, and the refund worker's cron job is missing from the health card's allowlist

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X09 Concurrency and reliability; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:968-999` (R18 in `order_integrity_watchdog`, predicate at 995 `where r.status = 'pending' and r.attempt_count >= 1`); `:974-976` (R18 comment); `:1328-1336` (`operations_health_snapshot_internal` cron allowlist, six jobs, no `payment-refund-worker`); the driver `public.invoke_payment_refund_processor()` at `supabase/migrations/20261003120000_moyasar_only_payments.sql:449-525`
- Effective: yes. Every definition named is the latest in `supabase/migrations`.
- What is wrong: R18 fires only for `pending` refunds with `attempt_count >= 1`, so a refund the worker never claims raises nothing at any age. The comment at 974-976 says the critical tier "mostly means the worker has not been running". But a worker that has not run since the refund opened leaves `attempt_count` at 0, and then R18 never fires. Nothing else watches the worker. The cron allowlist lists `account-deletion-processor`, `lazywait-sync`, `order-integrity-watchdog`, `operations-alerts-evaluator`, `operations-digest-generator` and `branch-availability-sweep` (1330-1335), but not `payment-refund-worker`. The driver returns NULL without raising on every preflight failure (`20261003_120000` lines 476, 484, 487, 495, 501), so such a tick is likely recorded as `succeeded`. The worker answers 401 or 503 before any claim (`supabase/functions/payment-refund/index.ts:66-70`), and the fire-and-forget `net.http_post` never reads that answer. The admin attention list uses the same predicate (`20261013_120000` line 2214). The header states the rule "A monitor that names its subjects goes quiet when one is added" (62-63), and the file does not apply it to the allowlist.
- Evidence: on clone `audit_dbm_38_1`, a watchdog run opened no incident for a `pending` refund with `attempt_count 0` created 30 hours earlier. The run's status was `success`, with 18 rules evaluated, and refunds beside it were reported. The paired suite pins this as intended: `supabase/tests/refund_retry_backoff_test.sql:335-336` `if pg_temp.rbo_sev('REFUND_STUCK:' || o_0) is not null then raise exception 'CASE 6 FAILED: a refund never tried raised %'`. The allowlist search has a positive control: `grep -n "branch-availability-sweep"` over the file finds 1335, and the same search for `payment-refund-worker` over 1163-2320 finds nothing. `docs/ORDER_INTEGRITY_WATCHDOG.md:241-244` and `docs/PAYMENTS.md:1348-1349` state the blind spot only for the case where the job is off.
- How to reproduce or confirm: on a clone, inside a transaction, insert a branch, an order and an `order_refunds` row (`status 'pending'`, `attempt_count 0`, `created_at now() - interval '30 hours'`). Call `public.order_integrity_watchdog()`. Then `select count(*) from order_integrity_incidents where rule_code = 'REFUND_STUCK'` reads 0. In the output of `operations_health_snapshot_internal()`, the `database_jobs` system lists no refund job.
- Impact: customers owed a refund. Once automated refunds are switched on, several faults leave every newly enrolled refund waiting with no incident, no attention-card row and no unhealthy cron card: the job is stopped, `refund_trigger_secret` is blank, the payment row is disabled, or the project URL is missing. `20261018_120000` also enrols cancelled paid orders. The money is delayed, not lost, and refunds already tried once still reach R18.
- Confidence: confirmed for the detection gap (local execution and the suite's own assertion) and for the allowlist omission (searched with a positive control). Likely for the `succeeded` cron row on a preflight failure. That would be settled by running the driver on a clone with the payment row disabled and reading `cron.job_run_details`.
- Suggested fix: add `payment-refund-worker` to the allowlist, as non-critical while refunds are off. Report a never-claimed pending refund once automated refunds are enabled, either in R18 or as a separate warning. Correct the comment at 974-976. The "at least one attempt" condition is the owner's decision (header line 13).
- Live step implied: a migration apply (§5) and an owner decision on R18's scope. This is refund-specific, so the §6 freeze position must be checked first.

### F-DBM-38-002 R15, R16 and order-less R17 incidents still have no reachable exit in the effective watchdog

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:869-891` (R15), `:893-914` (R16), `:916-966` (R17), all in `order_integrity_watchdog`; the payment card count at `:1641-1660` (`operations_health_snapshot_internal`)
- Effective: yes. This is the effective definition. The text was carried byte-identical from `20261013_120000` and duplicates DBM-36's draft D1-1.
- What is wrong: R15 and R16 end only when the `payment_records` row stops being a failed duplicate or mismatch. The comment at 875 gives an example: "for example 'refunded'". R17 ends only when a row with the payment id is `paid` or `refunded`, or is a duplicate or mismatch (959-963). No product code writes `payment_records.status = 'refunded'`. The decided remedy for a duplicate is a hand refund in Moyasar's dashboard, which nothing records (header 66-67, PG-14). The payment card counts every unresolved critical incident on these codes (1644-1645), so suppressing the incident does not clear the card. R14 has the same shape after a capped refund is refunded by hand, as the comment at 831-833 states.
- Evidence: the lines at 869-875 and 955-963 were re-read and are as quoted. Positive control: `grep -rln "status *= *'failed'" supabase/migrations/*.sql` lists files. `grep -rn "payment_records" supabase/migrations/*.sql | grep -i "'refunded'"` prints nothing. No `update public.payment_records` statement in `supabase/migrations` (11 found) sets `refunded`. In `supabase/functions`, `'refunded'` appears only as a Moyasar outcome or in comments, never in a `payment_records` write.
- How to reproduce or confirm: follow DBM-36 slice 1 D1-1, using this file's bodies, which are the effective ones.
- Impact: after the first hand-refunded duplicate or mismatch, the Order Integrity and payment cards read `failing` indefinitely. That masks later incidents on the same card fingerprint.
- Confidence: confirmed for the missing writer (search with a positive control). Incident persistence is confirmed by DBM-36's execution on identical text.
- Suggested fix: record settlement, either with an admin-only, AAL2, audited "refunded by hand" action or with a settlement table the rules read. Widen the PG-14 plan to cover failed duplicate and mismatch rows. Merge with DBM-36's D1-1.
- Live step implied: a migration apply and a console change, each a §5 approval. This is payment-specific, so the §6 freeze must be checked first.

### F-DBM-38-003 The 10-attempt cap counts releases that never contacted Moyasar, so a day-long key problem turns every queued refund into `failed` though nothing was sent

- Severity: low
- Aspect: X03 Payments and refunds; X09 Concurrency and reliability
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:384-398` and `:410` (`finalize_order_refund`, the cap and the back-off); counted at `:333` (`claim_order_refund`); releases in `supabase/functions/payment-refund/index.ts:171-181` (`key_unavailable`) and `:231-243` (`reconcile_unavailable`); reasons at `supabase/functions/_shared/moyasarRefund.ts:366-377`
- Effective: yes
- What is wrong: `claim_order_refund` counts an attempt at every claim (333). `finalize_order_refund` turns the tenth `pending` release into `failed`, whatever the release's reason (393-398). The worker also releases without posting anything, in two cases. In one, no usable secret key resolves ("No usable Moyasar secret key for this payment's mode. Nothing was sent."). In the other, it cannot reconcile a previous attempt ("Nothing was sent."). Those releases also take the back-off. So a key that is missing, or filed under the wrong mode, for about 23 hours uses up the cap of every refund in the queue. Each refund then ends as `failed`, and no product RPC moves a `failed` row back, so each needs a person. The owner's decision reads "after 10 unsuccessful attempts" (header line 10). Nothing states whether a release that made no call counts as an attempt.
- Evidence: executed on the clone. A refund claimed for the tenth time and released with `key_unavailable` read `failed | 10 | key_unavailable | Automatic refund stopped after 10 attempts. Last reason: No usable Moyasar secret key for this payment's mode. Nothing was sent.`, and its order's `refund_state` was `failed`. Positive control: `grep -n "update public.order_refunds" supabase/migrations/*.sql` finds this file's lines 331 and 401. The same search finds no writer that sets an existing row back to `pending`, other than the worker's two functions, the lease reaper and test fixtures. `refund_retry_backoff_test.sql` has no case for a release that made no call at the cap.
- How to reproduce or confirm: on a clone, set a refund to `processing` with `claim_token 't'` and `attempt_count 10`. Call `finalize_order_refund(id, 't', 'pending', null, 'key_unavailable', 'x')`, then read the row.
- Impact: customers owed a refund, and the staff who must then refund each one by hand. This needs a configuration fault that lasts most of a day while automated refunds are on. The outcome is visible on R14 and on the attention card.
- Confidence: confirmed by execution. The severity rests on how long a key fault can plausibly go unnoticed.
- Suggested fix: count an attempt only when the worker posted or reconciled. Alternatively, record the owner's answer that a release that made no call still counts.
- Live step implied: an owner decision, then a migration apply and possibly a `payment-refund` deploy (§5). This is refund-specific, so the §6 freeze must be checked.

### F-DBM-38-004 The watchdog scope note says "the scope is now 13" in a body with 18 rules

- Severity: low
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1010-1012` (`order_integrity_watchdog`)
- Effective: yes
- What is wrong: the parenthetical "this file adds R12/R13, so the scope is now 13" was carried over from `20260831_120000` (line 438) through `20261013_120000` (line 820). This file adds R18 directly above it (968-999), so the stated count is five short. The comment at 444 says the R18 block was "inserted at the confirmation_required scope note", which is why the note was not edited.
- Evidence: line 1011-1012 reads "this file adds R12/R13, so the scope is now 13". `grep -c "v_evaluated := v_evaluated + 1"` over lines 449-1150 prints 18. On the clone, a run recorded `rules_evaluated = 18`.
- How to reproduce or confirm: run the grep above and compare its count with line 1012.
- Impact: a reader of the effective body is told the watchdog has 13 rules. The impact is small, but the body is a derivation anchor for later files.
- Confidence: confirmed by reading and by the run's `rules_evaluated`.
- Suggested fix: correct the parenthetical the next time the function is re-emitted. Merge with DBM-36's D1-2.
- Live step implied: none until the next watchdog migration.

### F-DBM-38-005 The payment card's stale-attempt count still forgets a settled but unconfirmed attempt after 24 hours

- Severity: low
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1602-1629` (`operations_health_snapshot_internal`, payment card)
- Effective: yes
- What is wrong: this is carried byte-identical from `20261013_120000` (lines 1432-1451) and is DBM-36's D1-3. The `provider_ref is not null` count that sets `degraded` keeps a 24-hour bound, `created_at >= now() - interval '24 hours'` (1614). An attempt Moyasar settled whose confirmation failed therefore stops moving the card a day after it was opened, while the money is still held. `open_unverified_24h` (1623-1629) has the same bound. R17 covers the case only when its log row was written.
- Evidence: 1613-1615 read `and provider_ref is not null and created_at >= now() - interval '24 hours' and coalesce(initiated_at, created_at) < now() - interval '30 minutes';`.
- How to reproduce or confirm: follow DBM-36 slice 1 D1-3.
- Impact: this needs two failures together, a failed confirmation and a lost log row. R17 is the main detector.
- Confidence: confirmed by reading.
- Suggested fix: drop the 24-hour bound for the stamped count, or add a watchdog rule for stamped `initiated` attempts past a set age. Merge with DBM-36's D1-3.
- Live step implied: a migration apply (§5). This is payment-specific, so the §6 freeze must be checked.

### F-DBM-38-006 The email card's trim set contains the letter `v`, not a vertical tab

- Severity: low
- Aspect: X16 Observability and operations; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1761-1762` (`operations_health_snapshot_internal`, email card). `E' \t\n\r\f\v'` appears in 11 migrations, two of them in this file.
- Effective: yes
- What is wrong: in a PostgreSQL `E''` string, `\v` is not a recognised escape, so it means the letter `v`. The vertical tab is never in the set. `btrim(public_config->>'host', E' \t\n\r\f\v')` therefore strips leading and trailing `v` characters and leaves vertical tabs in place. The comment at 1752-1753 says the check "mirrors the runtime SMTP readiness (email-test-config)". That code uses JavaScript `trim()` (`supabase/functions/email-test-config/index.ts:22`), which removes U+000B and never removes a letter.
- Evidence: on the clone, `select E' \t\n\r\f\v' = E' \t\n\r\f' || 'v', length(E'\v'), E'\v'` returned `t|1|v`. `btrim('vmail.example.vv', E' \t\n\r\f\v')` returned `mail.example.`.
- How to reproduce or confirm: on any local database, run `select nullif(btrim('v', E' \t\n\r\f\v'),'') is null, nullif(btrim(chr(11), E' \t\n\r\f\v'),'') is null;`. It returns `t|f`, the reverse of what JavaScript `trim()` decides.
- Impact: only the `configured` flag on a non-critical card changes. Two values are misjudged: a host or sender made only of `v` characters and whitespace, and one made only of vertical tabs. Neither is a realistic SMTP setting, and the card never sends mail.
- Confidence: confirmed by execution.
- Suggested fix: write `chr(11)` or `E'\x0B'` in place of `\v` the next time the function is re-emitted. Merge with DBM-36's trim-set draft (its D1-5).
- Live step implied: a migration apply when the function is next redefined (§5).

### F-DBM-38-007 The email and OTP cards' "mirrors the runtime" comments no longer describe the runtime

- Severity: low
- Aspect: X17 Documentation truth; X16 Observability and operations; X11 Client and server contracts
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1752-1756` and `:1758-1762` (email card); `:1790-1802` and `:1804-1810` (OTP card); runtime at `supabase/functions/_shared/smtpTarget.ts:99-122`, `supabase/functions/_shared/whatsappSend.ts:59`, `:97-98` and `:104-115`
- Effective: yes
- What is wrong: there are three separate drifts.
  - Email: the comment names `email-test-config` as the readiness the card mirrors. The real sender, `operations-alert-dispatch`, goes through `parseSmtpTarget`. That guard also refuses an IP literal or private name, an invalid hostname, a port outside the mail ports, and a host outside `SMTP_ALLOWED_HOSTS` (`smtpTarget.ts:116-120`). The card can therefore read `configured` for a target that every send refuses.
  - OTP type: `->>` turns a JSON number into text. The resolver's `str()` (`whatsappSend.ts:59`, `typeof v === 'string' ? v : ''`) turns the same value into `''`, so `resolveWhatsAppConfig` returns null (`:115`).
  - OTP references: the comment cites `_shared/whatsappSend.ts:71,62`. The functions it means are at lines 104 and 97.
- Evidence: `select '{"phone_number_id":123}'::jsonb->>'phone_number_id'` on the clone returned `123`. With `public_config` `{"host":"127.0.0.1","from_email":"a@b.c"}` enabled, the email card returned `not_monitored|true` inside `begin ... rollback`. `smtpTarget.ts:118` (`isIpLiteral(host)`) refuses that host.
- How to reproduce or confirm: run the queries above on a clone, and read the cited runtime lines in the pinned tree.
- Impact: an operator reading Operations Health can believe email or OTP is set up when every send fails. Both cards are non-critical and read `not_monitored`, not `healthy`.
- Confidence: confirmed. The card readings were confirmed by execution, the guard's refusal and the stale line numbers by reading.
- Suggested fix: reword the comments to say that the cards check presence only, or make the email flag reuse the guard's rules. Drop the line numbers from the OTP comment.
- Live step implied: none for a comment-only change. A migration apply (§5) if the flags change.

### F-DBM-38-008 The column comment says `next_attempt_at` is cleared on `failed`, but a refund failed by the lease reaper keeps its last back-off stamp

- Severity: info
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:222-223` (comment on `order_refunds.next_attempt_at`) and header 31-32; writer `public.expire_stale_order_refund_claims` at `supabase/migrations/20260729090000_payment_refund_scheduler.sql:151-157`
- Effective: yes
- What is wrong: the comment reads "Cleared on succeeded and failed." Only `finalize_order_refund` clears the column (410). The lease reaper moves an abandoned `processing` row to `failed` / `lease_expired` without touching it, so that `failed` row keeps a non-null `next_attempt_at`.
- Evidence: on the clone, a refund with `attempt_count 2` and a past `next_attempt_at` was claimed and aged two hours. `expire_stale_order_refund_claims()` returned 1, and the row then read `failed | lease_expired | next_attempt_at is not null = t`.
- How to reproduce or confirm: run the steps above inside `begin ... rollback`, with `session_replication_role = replica` to age `updated_at`.
- Impact: none on behaviour, because a `failed` row is never claimed and R18 reads only `pending`. A reader or a report that filters on the column is told something false.
- Confidence: confirmed by execution.
- Suggested fix: reword the comment, or clear the column in the reaper the next time it is re-emitted.
- Live step implied: none until the next refund migration.

### F-DBM-38-009 The refund queue index still does not match the claim's order

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:306-312` (`claim_order_refund` candidate scan); index `order_refunds_queue_idx` at `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:146-148`
- Effective: yes
- What is wrong: this is carried from `20261013_120000` (DBM-36's D1-4), now with a second filter. The scan orders by `updated_at, created_at, id` and filters on `next_attempt_at`. The only queue index is `(created_at) where status = 'pending'`, so every pending row is read and sorted before `limit 50`.
- Evidence: on the clone, `pg_indexes` for `order_refunds` lists the pkey, `order_refunds_idem_uq`, `order_refunds_one_active_uq`, `order_refunds_queue_idx ... btree (created_at) WHERE (status = 'pending'::text)` and `order_refunds_payment_record_id_idx`. None is on `updated_at` or `next_attempt_at`.
- How to reproduce or confirm: run `explain` on the candidate select on a clone.
- Impact: none at today's volume. Ledger row 121 recorded 0 `order_refunds` rows at apply time.
- Confidence: confirmed by reading.
- Suggested fix: none needed now. Merge with DBM-36's D1-4.
- Live step implied: none.

### F-DBM-38-010 The push card scans all of `notification_log` three times per snapshot

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1713` (24-hour status counts), `:1726-1731` (24-hour failed counts), `:1733-1735` (`max(created_at)`, no filter)
- Effective: yes
- What is wrong: `notification_log` has no index on `created_at`. The clone lists only `notification_log_pkey`, `notification_log_order_status_uq` and `notification_log_pos_sync_uq`. Every snapshot therefore reads the whole table three times. The `operations-alerts-evaluator` cron runs every 5 minutes, and the console also calls the snapshot.
- Evidence: on the clone, `explain select max(created_at) from public.notification_log` gave `Aggregate -> Seq Scan on notification_log`. No migration deletes from the table. `grep -l "delete from public.notification_log"` finds nothing, and the same pattern finds a known positive for `otp_challenges`.
- How to reproduce or confirm: run the `explain` on a clone, then insert rows and watch the cost grow.
- Impact: none at current volume. The cost grows linearly with every push sent.
- Confidence: confirmed for the plan and for the absence of a prune. An `on delete cascade` from `orders` was not examined.
- Suggested fix: add an index on `notification_log (created_at)` when it is next convenient.
- Live step implied: a migration apply (§5).

## Could not verify

- Whether pg_cron records a driver tick that returned NULL on a preflight
  failure as `succeeded` (F-DBM-38-001). This is likely by reading. It was not
  run, because running it would call the driver, which uses `net.http_post`.
- Whether `notification_log` rows are removed by an `on delete cascade` from
  `orders` (F-DBM-38-010).
- Live Production state. Nothing was read live. That the file is applied rests
  on `docs/MIGRATIONS.md:1777` (ledger row 121), which was not checked against
  Production.

## Reconciliation

Reconciled by a third reader who re-opened the code for every finding rather
than accepting either read. The pinned file and the current tip
(`wt/auditcur3`, 50a2241) are byte-identical for this migration, and no later
migration redefines `order_integrity_watchdog`, `operations_health_snapshot_internal`
or `finalize_order_refund`. `claim_order_refund` is redefined later (`20261022_120000`),
but it still counts an attempt at the claim (its update sets `attempt_count = r.attempt_count + 1`).
So every finding below is still present at the tip ("Fixed since the pinned commit: no").
One clone (`audit_dbm_38_r1`) was used for two executions, inside `begin ... rollback`, then dropped.

| id                | made by | outcome                | evidence                                                                                                                                                                                                                                                  |
| ----------------- | ------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-38-001      | both    | confirmed (medium)     | R18 at 995 reads `where r.status = 'pending' and r.attempt_count >= 1`; the allowlist at 1330-1335 has six jobs and `payment-refund-worker` is not one; the driver returns NULL on each preflight failure (`20261003_120000:476-501`). Pairs with S005.   |
| F-DBM-38-S005     | both    | confirmed, upgraded to medium | Same facts as 001, same lines. It rated low because the never-tried exclusion is the owner's decision 3. The allowlist omission has no owner decision behind it, and the tip (CLAUDE.md:89) says the refund job is ACTIVE, so a silent stop is live. |
| F-DBM-38-002      | first   | confirmed (medium)     | 869-875 and 955-963 read as quoted. Positive control: 7 files contain `update public.payment_records`; none sets `refunded`. In `supabase/functions` the `'refunded'` literals are outcome mapping, comments and test fakes. Card counts `status <> 'resolved'` (1641-1645), so ack and suppress do not clear it. |
| F-DBM-38-003      | both    | confirmed (low)        | 384-398 cap on any `pending` release; `payment-refund/index.ts:171-181` and `:231-243` release with "Nothing was sent". Both readers executed it. The tip's claim still counts at claim. Pairs with S002.                                                  |
| F-DBM-38-S002     | both    | confirmed (low)        | Same mechanism and same lines as 003; severity agrees.                                                                                                                                                                                                    |
| F-DBM-38-004      | first   | confirmed (low)        | 1011-1012 reads "so the scope is now 13"; 18 `v_evaluated := v_evaluated + 1` lines in 449-1150.                                                                                                                                                         |
| F-DBM-38-005      | first   | confirmed (low)        | 1613-1615 keep `created_at >= now() - interval '24 hours'`. Weak: the card family is 24-hour by design and R17 has no time bound; nothing prunes `integration_sync_logs`, so only a lost log row exposes the gap.                                          |
| F-DBM-38-006      | first   | confirmed (low)        | Executed here: `E' \t\n\r\f\v' = E' \t\n\r\f' \|\| 'v'` is true, `length(E'\v')` is 1, `btrim('vmail.example.vv', ...)` returns `mail.example.`. The same file spells U+000B correctly at 1580-1583.                                                      |
| F-DBM-38-007      | first   | confirmed (low)        | 1752-1756 name `email-test-config`; the sender goes through `parseSmtpTarget` (`smtpTarget.ts:116-120`: IP literal, port, allowlist). `whatsappSend.ts:59` `str()` rejects non-strings; the comment's `:71,62` are at `:104` and `:97`.                  |
| F-DBM-38-008      | both    | confirmed (info)       | Comment at 222-223; `expire_stale_order_refund_claims` (`20260729_090000:151-157`) does not touch the column. Both executed it. Severity: first info, second low. Info stands.                                                                           |
| F-DBM-38-S004     | both    | downgraded to info     | Same defect as 008. A stale `next_attempt_at` on a `failed` row is never read, and if a person re-queues the row the past stamp makes it due at once, which is the wanted result. A comment-only drift, so info.                                          |
| F-DBM-38-009      | both    | confirmed (info)       | Scan at 306-312 orders by `updated_at, created_at, id`; the only queue index is on `created_at` (`20260724_120000:146`). The tip adds only `order_refunds_payment_record_id_idx`. Pairs with S007.                                                         |
| F-DBM-38-S007     | both    | confirmed (info)       | Same observation as 009; severity agrees.                                                                                                                                                                                                                |
| F-DBM-38-010      | first   | confirmed (info)       | 1713, 1726-1731 and 1733-1735 read `notification_log` with no filter on the last; its only indexes are the pkey and two partial unique ones; no delete of that table in any migration or function.                                                      |
| F-DBM-38-S001     | second  | confirmed (medium)     | Executed here: after acknowledging with a note the row read status acknowledged with the note present; after one more watchdog run it read acknowledged with the note gone, `acknowledged_at` kept. Cause: 1032 `safe_details = d.safe_details`, against the acknowledge function writing `ack_note` into the same column. Present since `20260721_170000:570`. |
| F-DBM-38-S003     | second  | confirmed (low)        | Executed here: refund at attempt 9, tenth release, three scans. Outbox read `REFUND_STUCK opened warning`, `REFUND_FAILED opened critical`, `REFUND_STUCK recovery warning` with reason `auto_two_consecutive_clean_scans`. Nothing consumes the outbox. |
| F-DBM-38-S006     | second  | confirmed (info)       | The claim guard at 156-162 accepts two hashes, and 2468-2484 pin the `place_order` hash that `20261019_120000` moved (the tip has a later `place_order` body). Header 100 says "A re-apply is accepted". The idempotence step is report-only (`run.sh` line 85). |

Counts. Distinct findings: 13. Made by both readers: 4 (001 with S005, 003 with
S002, 008 with S004, 009 with S007). First read only: 6 (002, 004, 005, 006,
007, 010). Second read only: 3 (S001, S003, S006). Refuted: 0. Severity
changes: S005 upgraded from low to medium, to match 001; S004 downgraded from
low to info, to match 008. Nothing is critical or high.

What the disagreements say. The two reads agree on the facts of every shared
finding, and the only disagreements are two severities. They split the
package by lens, not by quality. The first read went wide on documentation
truth and on the monitors the file names (cron allowlist, trim set, stale
comments), and it found the one carried-forward defect that touches money
(002). The second read went deep on what the carried-forward watchdog body does
to an incident over time. Its S001 is a real defect the first read missed:
step (a) overwrites `safe_details`, so the administrator's acknowledgement note
is lost on the next two-minute scan, and it predates this file. S003 and S006 are
also real, though minor. They stand under their `F-DBM-38-S` ids. Neither read
refuted the other. Three of the first read's findings (002, 005, 006) and one
more (004) are carried from `20261013_120000` and still need merging with
DBM-36.

Could not verify here: whether pg_cron records a driver tick that returned NULL
as `succeeded` (001, not run because it would call `net.http_post`); whether the
admin console renders `ack_note` (S001; a search of `src` and `apps` found no
reader of that key, but the admin list RPC returns it); whether any
`notification_log` rows leave through a cascade from `orders` (010); live
Production state.
