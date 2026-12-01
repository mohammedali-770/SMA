# DBM-32 findings: `supabase/migrations/20261003120000_moyasar_only_payments.sql`

Consolidated from the two slice notes, `results/notes/slices/DBM-32-s1.md`
(lines 1-1889) and `results/notes/slices/DBM-32-s2.md` (lines 1890-2299).
Draft IDs map as D1-1..D1-5 to F-DBM-32-001..005 and D2-1..D2-4 to
F-DBM-32-006..009. No two slices found the same defect. F-DBM-32-004 and
F-DBM-32-006 share a pattern (a write undone by the `raise` that follows it)
in two different functions with different consequences, so both are kept.

Spot-checked at consolidation by re-reading the cited lines: 248-290
(`v_expires` from `now()`, the guard's `s.expires_at > now()` filter, the dead
update at 267-268), 452-496 and 527-536 (the refund driver's secret read from
`secret_config` and its comment), 2186-2210 (the order-unbound early return,
the already-paid refusal, the dead `failed` insert). Also confirmed for
F-DBM-32-001 that the effective `finalize_checkout_session`
(`20260712170000_checkout_sessions_hardening.sql:344`) accepts `expired`
sessions, and that `invoiceExpiryForAttempt`
(`supabase/functions/_shared/moyasar.ts:427-441`) bounds the invoice by the
attempt's `expires_at`, not the session's. All nine drafts hold as written;
none dropped or downgraded.

### F-DBM-32-001 The loyalty multi-spend guard stops counting a session when the session expires, while its payment can still be captured

- Severity: high
- Aspect: X02 money path, X03 payments and refunds, X09 concurrency
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:281-283 (`public.begin_session_attempt`, the `v_other` sum), with :253 (`v_expires` from `now()`, not bounded by the session) and :266-269; consequence in `public.finalize_checkout_session` (accepts `expired`, effective body) and `public.insert_order_from_snapshot` (effective body from 20260921120000_loyalty_earn_snapshot_path.sql)
- Effective: yes (no later definition of `begin_session_attempt`; the effective body on the clone hashes `49fd86c5433c`, this file's)
- What is wrong: the guard counts another session's points only while that session is `pending_payment` and `expires_at > now()` (:283). A session's window is fixed at 30 minutes from creation (`checkout_sessions.expires_at` default `now() + 30 min`), but the attempt this function opens lives for `now() + clamp(p_expiry_minutes, 5, 60)` from the moment payment starts (:253), and payment-initiate bounds the Moyasar invoice by the attempt's `expires_at`, not the session's (`supabase/functions/payment-initiate/index.ts:235-249`, `invoiceExpiryForAttempt` in `_shared/moyasar.ts:427-441`). `finalize_checkout_session` deliberately accepts an `expired` session ("A captured payment must never be refused", effective body). So from the session's expiry until its attempt's expiry (up to about 30 minutes at the default, up to 60 with `invoice_expiry_minutes = 60`), the session's invoice is payable but its points are invisible to the guard. A second session redeeming the same points opens its own attempt, both are paid, and `insert_order_from_snapshot` clamps the second deduction (`v_redeemed := least(v_redeemed, v_bal_start)`) while keeping the second discount. Header item 1 (:14-29) says the guard closes exactly this ("two live checkout sessions can each be paid with the same points"); it closes it only while both sessions are inside their 30-minute windows.
- Evidence: script `dbm32_repro1.sql` (scratchpad) on a clone of `sma_chain_template`. Customer balance 100. Session B (snapshot `loyalty_on` true, 80 points, `loyalty_discount_amount` 8, total 42) opens its attempt with `p_expiry_minutes` 60; B's `expires_at` is then set 1 second in the past and its status `expired` (what 30 minutes and `begin_checkout_session`'s sweep would do); session A with the same 80 points then calls `begin_session_attempt`. Output: `B attempt 7c57380a expires t, A attempt fc46a0f7 opened (guard passed)`, then after `finalize_checkout_session` on both: `order1 redeemed 80 discount 8.00, order2 redeemed 20 discount 8.00, balance now 0`. 100 points held bought 16.00 SAR of discount priced at 160 points; 60 of the points redeemed were never held. The paired suite does not catch it: `moyasar_begin_attempt_test.sql` case 11 sets the other session `expired` and asserts the first may then pay, with no attempt on the expired one. `grep -rln -i "abandon" supabase/functions apps/mobile/src`, then `grep -n -i abandon` on the hits, shows the only thing that closes an old session's invoice is the app calling `action: 'abandon'` (`payment-verify/index.ts:52`, `apps/mobile/src/services/api.ts:498`), which a second device or a direct API caller does not do.
- How to reproduce or confirm: `createdb -T sma_chain_template <clone>`, then `psql -d <clone> -f dbm32_repro1.sql` (it rolls back). To confirm on the real flow, run two checkouts for one account on two devices: start card payment on the first in its last minutes, build and pay a second cart with the same points, then pay the first invoice.
- Impact: a customer can spend one points balance on two card orders. Loss per cycle is the value of the points redeemed (0.10 SAR per point live, per docs/readiness/20261113-card-payments-gaps.md PG-31), uncapped by anything but the balance; the second order records `loyalty_points_redeemed` 20 against a discount priced at 80. Reachable only once online payment is on (`online_payment_enabled` was off live on 2026-11-13 per docs/GO_LIVE_READINESS.md G1; current live value not read). The same clamp is reached from a cash order: see F-DBM-04-002, which is the root cause in `insert_order_from_snapshot`; this finding is the separate gap in the guard this file adds.
- Confidence: confirmed for the database behaviour (executed locally on the effective chain); that the Moyasar hosted page still takes a payment after the session window, up to the invoice's `expired_at`, is likely from the code but not exercised against Moyasar.
- Suggested fix: count another session's points while it has a live `initiated` attempt (`payment_records.expires_at > now()`), not only while the session itself is live; or cap the attempt's `expires_at` at the session's `expires_at`; and fix the root clamp per F-DBM-04-002.
- Live step implied: a migration apply (money path, §5), named by version; possibly a payment-initiate deploy if the invoice bound changes.

### F-DBM-32-002 The refund driver's comment says the trigger secret is never stored in any table; it is read from one and queued in another

- Severity: low
- Aspect: X07 secrets, X17 documentation truth
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:532-536 (`comment on function public.invoke_payment_refund_processor()`), against :456 and :484-496
- Effective: yes (no later comment on this function; `grep -n "comment on function public.invoke_payment_refund_processor"` finds 20260729090000:269 and this file only)
- What is wrong: the comment ends "The secret is never stored in cron.job, Vault, logs or any table." The same file says, eight lines into the section header (:456), that it is read "from integration_settings.secret_config (NOT Vault)", so it is at rest in a table. It is also handed to `net.http_post` as a header (:491-493), and pg_net queues each request, headers included, in `net.http_request_queue` until its worker sends it (the local harness has that table, `information_schema.tables` in schema `net` lists `http_request_queue`, and `moyasar_only_payments_test.sql:12-15` reads the queued request back). The wording was carried from 20260729090000:270 and re-emitted here.
- Evidence: the quoted lines; on the clone `select table_name from information_schema.tables where table_schema='net'` printed `http_request_queue`.
- How to reproduce or confirm: read the comment beside lines 456 and 491-493. On a real pg_net, `select headers from net.http_request_queue` immediately after a tick would show the header (do not do this on Production).
- Impact: a reader deciding who can see the refund secret (X07) is told no table holds it. Anyone with SELECT on `integration_settings` or, briefly, on `net.http_request_queue` can read it. Who has those grants is for X01 and X07.
- Confidence: confirmed for `integration_settings`; likely for the queue table on Supabase's pg_net (from pg_net's documented design; the harness is a stub).
- Suggested fix: reword the comment to say where the secret lives (`integration_settings.secret_config`) and that it transits pg_net's request queue.
- Live step implied: a migration to replace the comment (no behaviour change).

### F-DBM-32-003 This version of the payment card turned every abandoned or declined checkout into a 24-hour "degraded" warning

- Severity: low
- Aspect: X16 observability
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:1023-1030 (`v_payment_stale_initiated`), :1059 (`degraded`), :1593-1599 (`STALE_PAYMENT_INITIATIONS`), in `public.operations_health_snapshot_internal`
- Effective: no (replaced by 20261013120000_payment_refund_visibility.sql:1423-1436, which adds `and provider_ref is not null`, recorded there as gap PG-25; and again by 20261016120000)
- What is wrong: an attempt counts as stale when it is `initiated` and older than 30 minutes. With Moyasar, an attempt stays `initiated` when the customer closes the page or the card is declined (docs/GO_LIVE_READINESS.md G1: "the decline card left its invoice `initiated`, which is correct"), until a later `begin_*_attempt` call expires it. So this definition reported the payment card `degraded` and raised a warning for 24 hours after any ordinary abandoned checkout. It ran live from this file's apply (2026-11-13) until 20261013120000 was applied.
- Evidence: the predicate at :1027-1030 has no condition on `expires_at` or `provider_ref`; the later file's comment at 20261013120000:1429-1433 describes the same defect.
- How to reproduce or confirm: on a clone at this version, open an attempt, age its `initiated_at` past 30 minutes, and call the snapshot: the payment state reads `degraded`.
- Impact: noise on the staff health card while it was live; a warning that fires on normal behaviour teaches staff to ignore it. Already fixed in the tree.
- Confidence: confirmed by reading; not executed at this version (the clone holds the later definition).
- Suggested fix: none needed beyond the later file; record it as closed by 20261013120000.
- Live step implied: none.

### F-DBM-32-004 Marking a session expired is rolled back by the exception raised on the next line

- Severity: low
- Aspect: correctness, X20 dead code
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:266-269 (`public.begin_session_attempt`); same pattern in 20260712160000:521, 20260712170000:248, 20260824100000:225
- Effective: yes
- What is wrong: `update public.checkout_sessions set status = 'expired' where id = p_session_id;` is followed by `raise exception 'Checkout session expired'`. Nothing inside the function catches it, so the raise undoes the update; the write can never persist. The session stays `pending_payment` until `begin_checkout_session`'s own sweep or another writer expires it.
- Evidence: on the clone, a session with `expires_at` one minute in the past; `begin_session_attempt` raised `ERROR: Checkout session expired`, and after `rollback to savepoint` the row read `status after refused call: pending_payment`.
- How to reproduce or confirm: script `dbm32_expire.sql` (scratchpad) on a clone.
- Impact: none found for money: the guard (:283) and `begin_checkout_session` both test `expires_at` as well as status. Reports or dashboards that count `pending_payment` sessions see expired ones as live.
- Confidence: confirmed (executed locally).
- Suggested fix: drop the dead update, or return a refusal without raising if the status change is wanted.
- Live step implied: a migration apply if changed.

### F-DBM-32-005 The email card still trims with `E' \t\n\r\f\v'`, the trap this file describes, so it strips the letter v and keeps a vertical tab

- Severity: info
- Aspect: correctness, X20 drift
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:1173-1174 (`public.operations_health_snapshot_internal`, email card); effective copy 20261016120000_refund_retry_backoff.sql:1761-1762
- Effective: yes (the effective definition carries the same two lines)
- What is wrong: the header (:129-134) and the payment comment (:971-974) explain that PostgreSQL has no `\v` escape, so `E'\v'` is the letter v. The email card's `btrim(public_config->>'host', E' \t\n\r\f\v')` and the same for `from_email` were left unchanged (deliberately, "the other nine cards … byte-identical"), so they strip leading and trailing letter `v` and do not strip U+000B or any non-ASCII space the runtime's `.trim()` would.
- Evidence: the quoted lines; the payment card's own comment at :973.
- How to reproduce or confirm: on a clone set the email row's `host` to a single vertical tab or to `v`, call the snapshot, and read `configured`.
- Impact: only a host or sender made entirely of the letter v, or of whitespace the set misses, reads wrong. No practical effect.
- Confidence: confirmed by reading.
- Suggested fix: use the same 25-code-point set the payment card uses when the snapshot is next re-emitted.
- Live step implied: none on its own.

### F-DBM-32-006 The amount-mismatch branch's `failed` row is rolled back by the raise beside it, and on the real path it collides with the stamped attempt first

- Severity: low
- Aspect: correctness, X03 payments and refunds, X16 observability
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2205-2209 (`public.confirm_order_payment`); carried unchanged from 20260707121300_payments_and_sync.sql:103-108, 20260709140000 and 20260827120000
- Effective: yes (no later definition of `confirm_order_payment`)
- What is wrong: `if p_amount is distinct from v_order.total then insert into public.payment_records (…) values (…, 'failed', coalesce(p_amount, 0), p_raw); raise exception 'Payment amount % does not match order total %' …`. Nothing in the function catches the exception, so the raise rolls back the insert; the `failed` row can never persist. On the order-first path the caller stamps `provider_ref` onto its `initiated` attempt before calling (`moyasarVerify.ts:455-470`), so the insert, which has no `on conflict`, violates `payment_records_provider_ref_idx` and the caller sees a unique violation instead of the named mismatch message. Same dead-write pattern as F-DBM-32-004, in a different function with different impact, so kept as a separate finding.
- Evidence: on the clone, order total 42.00, `confirm_order_payment(…, 'pay_mismatch', 41.00)` → `ERROR: Payment amount 41.00 does not match order total 42.00`, then `failed rows after mismatch: 0`. With an `initiated` row already carrying `pay_stamped`: `ERROR: duplicate key value violates unique constraint "payment_records_provider_ref_idx"` raised from the `insert … 'failed'` statement (function line 26), and the attempt stays `initiated`.
- How to reproduce or confirm: clone `sma_chain_template`; insert a pending online order with total 42.00; call `confirm_order_payment` with 41.00; count `payment_records` for the order (0). Repeat after inserting an `initiated` row with the same `provider_ref`.
- Impact: no money moves (the order stays unpaid in both cases). The intended audit trail of a mismatched payment is never written by this function, and the error text differs by path. Reachability is low: the caller refuses a payment whose amount does not match the invoice before calling (`moyasarVerify.ts:520-535`, `verification_mismatch`), and logs `confirm_failed` to `integration_sync_logs` on any RPC error (`moyasarVerify.ts:485-492`).
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: drop the dead insert, or record the mismatch in a way that survives (return a refusal value instead of raising, or let the caller write the record, as it already does for duplicates).
- Live step implied: a migration apply (payment path, §5/§6) if changed; none if only documented.

### F-DBM-32-007 The comments say the concurrent race is proven by the paired SQL suite; the suite runs it sequentially and points to a race script that is not in the repository

- Severity: low
- Aspect: X17 documentation truth, tests (§5.1 lens 10), X09 concurrency
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2124-2125 ("Reproduced on the local chain (two paid rows, MULTIPLE_SUCCESSFUL_CAPTURES opened by the watchdog)") and :2238-2239 ("Behaviour (refusal, replay, race) is proven by supabase/tests/moyasar_only_payments_test.sql on the local chain"); supabase/tests/moyasar_only_payments_test.sql:180-187
- Effective: yes (comments of the effective file; the behaviour itself is correct)
- What is wrong: the suite's CASE 4 says of itself "this case pins the decision itself, sequentially, and the local race repro (order_race_repro.ts) drove it concurrently through the real handlers" (test :184-186). `git ls-files | grep -i order_race_repro` prints nothing (the same pipeline finds `supabase/tests/moyasar_only_payments_test.sql`, so the search works). So no committed test exercises two concurrent confirmations; the migration's "race is proven by" sentence is not true of the suite it names. The pre-fix reproduction at 2124-2125 cannot be re-run from the tree for the same reason.
- Evidence: the quoted lines; the empty `git ls-files` result; CASE 4 (test :188-271) runs every call in one transaction.
- How to reproduce or confirm: run the two-session race in the slice-2 note's "The refusal, executed" bullet (`results/notes/slices/DBM-32-s2.md`) on a clone; it passes today, which is the behaviour the missing test would pin.
- Impact: the concurrency property that closes duplicate captures on order-first orders (`for update` plus the paid check) has no regression test. A later re-emission that moved the paid check before the lock, or read `payment_status` from an earlier snapshot, would pass CASE 4 and the file's position assertions. Graded low rather than medium because the decision is tested sequentially, the position check in section 8 pins its place after `for update`, and the race was executed here and passes.
- Confidence: confirmed for the absence of the script and the sequential nature of the suite; the 2124-2125 historical reproduction is unverifiable from the tree.
- Suggested fix: commit a concurrent case (two connections, for example with `dblink` or a small harness script run in CI), or reword both comments to say the race was shown by an uncommitted script.
- Live step implied: none.

### F-DBM-32-008 Section 7's pre-image check accepts only the replaced body, so the file refuses a re-apply, after sections 0-6 have already run

- Severity: info
- Aspect: the migration as a file (§5.2), X18 change control
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2149-2168 (`do $confirm_pre$`), against the post-image 2170-2230
- Effective: no (apply-time only: the block runs when the file is applied, not at runtime; it governs any replay of this file)
- What is wrong: the block raises unless the live `confirm_order_payment` normalizes to `6a0ae6eb9963` (the 20260827120000 body). This file's own body normalizes to `94ac444ae788` (computed on the clone with the block's exact expression), so applying the file a second time raises `confirm_order_payment is not the 20260827120000 body` at line 2164. Sections 0-6 (five function replacements and their verification) precede it. Under `apply_migration`, which runs a file in one transaction, the whole re-apply rolls back; run statement by statement (for example `psql` without `--single-transaction`), sections 0-6 would commit and section 7 would not. `20261012120000_cancelled_orders_guard.sql:77-79` shows the repository's other pattern, which accepts "this file's own (a re-apply)".
- Evidence: the recomputed hashes in the slice-2 note (`results/notes/slices/DBM-32-s2.md`); the quoted check at 2160-2166.
- How to reproduce or confirm: on a database at this file's post-state, run the block at 2149-2168 alone; it raises with `normalized md5 94ac444ae788…`.
- Impact: fail-closed; nothing is overwritten. Only a replay of the chain (a new environment, a rebuilt harness) through a non-transactional runner would be left half-applied. Recorded because §5.2 asks whether each file is idempotent on re-apply.
- Confidence: confirmed by computation; not executed as a full re-apply, because the clone holds later redefinitions of three of the section 0-6 functions, which a re-apply would revert.
- Suggested fix: none needed; if the file is ever re-emitted, accept either the pre-image or its own post-image, as 20261012120000 does.
- Live step implied: none.

### F-DBM-32-009 The early return matches a paid payment by reference alone, not by order, and returns the order unpaid with no error

- Severity: info
- Aspect: X03 payments, defence in depth, correctness
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2190-2195 (`public.confirm_order_payment`); pre-existing since 20260707121300:96-100
- Effective: yes
- What is wrong: `if p_provider_ref is not null and exists (select 1 from public.payment_records where provider = p_provider and provider_ref = p_provider_ref and status = 'paid') then return v_order;` has no `order_id = p_order_id`. A payment id already paid on order X, passed for order Y, returns Y's row as read (unpaid) and raises nothing. The order-first caller treats any non-error return as success: after the RPC it sets `orderId` and returns `{ outcome: 'paid', paid: true }` without reading the returned `payment_status` (`moyasarVerify.ts:472-491`, 517).
- Evidence: on the clone, order c4 paid with `pay_w1`; `confirm_order_payment(<c5>, 'moyasar', 'pay_w1', 1.00)` printed `c5 via c4 ref|pending|1.00` with no error.
- How to reproduce or confirm: as in Evidence, on a clone.
- Impact: none reachable found. The caller first stamps the payment id onto Y's own attempt; the unique index `payment_records_provider_ref_idx (provider, provider_ref)` makes that stamp fail when X's row already holds the id, and `stampPaymentRef` then returns `unknown` and the caller answers `pending` (`moyasarVerify.ts:146-157`, 461-469). The caller also checks the payment is bound to the attempt's invoice before confirming. Recorded because the function's own contract ("returns the order, paid") is weaker than its name, and the caller relies on it.
- Confidence: confirmed for the function; the unreachability is likely, from reading the single caller (`grep -rn "confirm_order_payment" supabase/functions` lists only `moyasarVerify.ts:472` as a call).
- Suggested fix: add `and order_id = p_order_id` to the early return, or have the caller check the returned `payment_status`.
- Live step implied: a migration apply (payment path) or a function deploy, if changed.

## Reconciliation

Reconciled by a third reader against the pinned tree (`auditplan`) and the
current tree (`auditcur3`, 50a2241). Every claim below was checked against the
code, not against either reader's text. No first-read finding was refuted, so no
"Refuted at reconciliation" line was added above, and no severity was changed.
The second read's ids map onto the first read's as S001 = 001, S004 = 002,
S003 = 005, S005 = 009, and S002 = 004 + 006 (one finding covering both
rolled-back writes).

| id                                             | made by | outcome                                            | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | ------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-32-001 / S001 (high)                     | both    | confirmed                                          | Pinned :281-283 sums only `s.status = 'pending_payment' and s.expires_at > now()`, while :253 `v_expires … now() + make_interval(mins => greatest(5, least(60, …)))`. Both readers rate it high and describe the same effect. Fixed in the current tree: `20261019120000_loyalty_points_reservation.sql:845-851` calls `loyalty_points_reserved(...)` (:170-198), whose header cites F-DBM-32-001; that file says "NOT APPLIED" (:6), so Production is unknown.                                                                                                                                                 |
| F-DBM-32-002 / S004 (low)                      | both    | confirmed                                          | :533 says "The secret is never stored in cron.job, Vault, logs or any table."; :446 says it is read from `integration_settings.secret_config (NOT Vault)` and :491 reads `refund_trigger_secret`. Still the last definition at the current tip (`…moyasar_only_payments.sql:532`; the only other comment is the older 20260729090000:269). First read cites :456 and :484-496, which are about ten lines off; the sentence is the same.                                                                                                                                                                         |
| F-DBM-32-003 (low)                             | first   | confirmed                                          | Pinned :1030-1034 selects `status = 'initiated'` older than 30 minutes with no `provider_ref` test, and :1064 `when v_payment_stale_initiated > 0 then 'degraded'`; the first read's lines (1023-1030, 1059, 1593-1599) are 3 to 26 lines off. Superseded by `20261013120000_payment_refund_visibility.sql:1434` (`and provider_ref is not null`, gap PG-25 at :6, :61) and still carried at the current tip (`20261016120000_refund_retry_backoff.sql:1613`). Not effective; the second read did not report it.                                                                                                |
| F-DBM-32-004 / S002 (low)                      | both    | confirmed                                          | Pinned :266-267 `update public.checkout_sessions set status = 'expired' …; raise exception 'Checkout session expired'`. The current tip keeps the pair (`20261019120000…:833`). Same severity in both reads.                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-DBM-32-005 / S003 (first: info; second: low) | both    | downgraded to info (the first read's grade stands) | Pinned :1158-1159 `btrim(public_config->>'host', E' \t\n\r\f\v')` and the same for `from_email`. Same defect in both reads. The first read's cited lines 1173-1174 are 15 off; the second read's 1158-1159 are right. Still present at the current tip (`20261016120000…:1761-1762`). Severity disagreement settled at info: the effect is a host or sender made only of the letter v.                                                                                                                                                                                                                          |
| F-DBM-32-006 / S002 (low)                      | both    | confirmed                                          | Pinned :2205-2209 `insert … 'failed' …; raise exception 'Payment amount % does not match order total %'`; the raise rolls the insert back. `confirm_order_payment` has no later definition (`grep -ln "function public.confirm_order_payment"` in the current tree lists only 20260827120000 and this file). The first read's extra point, a unique violation on the order-first path, is the caller's stamped `provider_ref`; not re-executed here.                                                                                                                                                            |
| F-DBM-32-007 (low)                             | first   | confirmed, with a qualification                    | `supabase/tests/moyasar_only_payments_test.sql:186` names `order_race_repro.ts`; `git ls-files \| grep -i order_race_repro` is empty in both trees, while the same pipeline finds the suite. Qualification the first read did not state: `supabase/functions/_shared/moyasarDuplicatePayment.test.ts:309-337` does drive two overlapping confirmations through the real handlers, but over in-memory fakes (`paymentFakes.ts:760`, `confirm_order_payment(db, a)`), so the SQL function's `for update` is still not exercised concurrently. The migration's :2238-2239 sentence still overstates the SQL suite. |
| F-DBM-32-008 (info)                            | first   | confirmed                                          | Pinned :2149-2168 raises unless the normalised md5 is `6a0ae6eb9963…`. On a clone of the template (this file's body is the effective one) the same expression gives `94ac444ae788`, as the first read said, so a re-apply raises at :2164. Apply-time only; not effective at runtime.                                                                                                                                                                                                                                                                                                                           |
| F-DBM-32-009 / S005 (first: info; second: low) | both    | downgraded to info (the first read's grade stands) | Pinned :2190-2195 early return has no `order_id = p_order_id`; unchanged at the current tip (:2192). Both readers found the caller makes it unreachable (the stamp collides with `payment_records_provider_ref_idx`). Severity disagreement settled at info: no reachable path, defence in depth only.                                                                                                                                                                                                                                                                                                          |

Counts: findings made by both readers 5 (001, 002, 004+006, 005, 009); first
read only 3 (003, 007, 008); second read only 0; refuted 0. The one change of
grade is wording, not a change to either file: where the readers differ (005 and
009, info against low) the first read's info stands. The high finding, 001, is
carried in both files and in the return value; the current tree holds a fix
that is written but marked not applied.

What the disagreements say. The second read found nothing the first lacked, and
the two agree on the one high finding, its mechanism, its local reproduction and
its fix, which makes the package's money-path content well covered. The first
read is the wider one: it also caught the superseded health-card predicate, the
unreproducible race comment and the re-apply refusal, all of which concern the
file as an artefact rather than its runtime behaviour. The second read is the
more reliable on line numbers (the first read's citations for 002, 003 and 005
drift by 3 to 26 lines, while its sentences and the code they describe are
right) and it checked the current tree for a fix to 001 where the first read did
not. A reader relying on the first file for exact lines should use the second
read's citations for those three.
