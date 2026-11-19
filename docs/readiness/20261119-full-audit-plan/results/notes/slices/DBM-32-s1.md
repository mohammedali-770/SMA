# DBM-32 slice 1: `supabase/migrations/20261003120000_moyasar_only_payments.sql` lines 1-1889

Range read: 1-1889

Read from disk in the audit worktree (file blob `07a2adfece37`, matches
`ledger.tsv`), in consecutive ranges with no gap: 1-225, 225-590, 590-900,
900-1200, 1200-1480, 1480-1700, 1700-1725, 1716-1889. File sha256
`c0fe06f4a45f`, which matches the sha256 recorded in `docs/MIGRATIONS.md` §55
(`c0fe06f4a45fda3f…`). `grep -c '\\u'` prints 8: lines 133 and 973 are
comments, 1006-1008 are the 25-code-point trim set, 2017-2019 are in slice 2.

This part of the file is the Moyasar-only database change: an ordering and
money-path guard (`do $guard$`, 144-205); `begin_session_attempt` re-emitted
with the loyalty multi-spend guard, the 1.00 SAR minimum and the 50-per-line
cap (225-334); `begin_payment_attempt` re-emitted with the minimum (346-436);
the `provider_checkout_ref` column comment (438-439);
`invoke_payment_refund_processor` gated on `moyasar` instead of `tap`
(449-536); `open_order_refund_record` with the `moyasar` fallback literal
(541-581); `operations_health_snapshot_internal` re-emitted whole with a
Moyasar `configured` predicate (589-1716); `operations_alerts_render_event`
with the `Payment / Moyasar` labels (1723-1802); and the first 70 lines of
the self-verification block (1820-1889, assertions 6.1-6.4 opening; the rest
is slice 2).

Checked against:

- **The "derived, not retyped" claims (110-127).** `diff` of
  `20260925120000_health_card_variant_coverage.sql:113-1206` against this
  file's 589-1708: the only hunks are the payment comment and the
  `configured` predicate plus the `js_ws` cross join (diff hunks at old
  368-395). True. The loyalty guard at 274-288 is textually
  `20260712170000_checkout_sessions_hardening.sql:253-267` (diff shows only
  the inserted line-cap statement before it). True.
- **Recorded fingerprints**, recomputed with a script that takes the text
  between the `as $$` and closing `$$` delimiters (the `md5(prosrc)` basis):
  pre-images `52a3faabcbce` (2669 chars), `10265270ab70`, `605c1ada5816`
  match header lines 117-119; the normalized hashes (comments stripped,
  whitespace runs collapsed to one space) `588fc3922874` for
  `tap_begin_session_attempt` at `20260712170000:213-312` and `6925d1a44939`
  for `open_order_refund_record` at `20260724120000:519-572` match lines 28
  and 126. Post-images from this file: `49fd86c5433c` (4862),
  `9add3686b376` (3429), `afad660670f6` (2677), `14077865…` (1139),
  `1e300b3d6175` (49281), `9214c2932078` (2632); all equal the
  `docs/MIGRATIONS.md` §55 table rows 142-147. On a clone of
  `sma_chain_template` (`audit_dbm_32_s1_1`, dropped afterwards) the
  effective `begin_session_attempt`, `invoke_payment_refund_processor` and
  `operations_alerts_render_event` hash to the same values, and
  `place_order` / `compute_order_snapshot` hash `12b6816d256c` /
  `22e2d4293545` by `md5(pg_get_functiondef)`, the guard's expected pair.
- **Containment.** On the clone, all six functions: `anon` EXECUTE false,
  `authenticated` false, `service_role` true, proacl
  `{service_role=X, owner=X}`. The `revoke … from public, anon,
  authenticated` form is used at 330, 432, 527, 580, 1710 and 1799.
- **Paired suites**, run on the clone: `moyasar_begin_attempt_test.sql`
  cases 1-13 and `moyasar_only_payments_test.sql` cases 1-4 all printed
  `ok`. Case 11 is the loyalty guard; it marks the other session `expired`
  and expects the first to pay, which is exactly the gap in D1-1.
- **The payment card predicate against `resolveMoyasarConfig`**
  (`supabase/functions/_shared/moyasar.ts:218-270`, `keyMatchesMode`
  196-199): same key names, same `??` fall-through for the webhook token
  (SQL `coalesce` over `->>`, so JSON null falls through and `""` does not),
  same prefix rule, no merchant id. Node prints the 25 code points
  `String.prototype.trim()` removes, identical to lines 1006-1008; PostgreSQL
  prints `length = 25` for the same literal. Eight configurations exercised
  on the clone (the effective `20261016120000` copy of this block is
  byte-identical, `diff` of 956-1015 against `20261016120000:1531-1590`):
  plain test key true; key wrapped in U+00A0/U+2029 true; live key in the
  test slot false; empty mode token with a shared token false; JSON-null mode
  token with a shared token true; whitespace-only token false; token `v`
  true; leftover Tap `test_secret_key` only false. All match the resolver.
- **Money path, three worked orders** through the effective
  `begin_session_attempt` on the clone: pickup session total 42.00 (40.00 +
  2.00 VAT) opened an attempt of 42.00 SAR; delivery total 57.50 (50.00 +
  5.00 fee + 2.50 VAT) opened 57.50 SAR; a coupon, loyalty and comp cart
  (30.00 − 3.00 coupon − 10.00 for 100 points − 16.01 comp = 0.99) was
  refused P0001 "below the online payment minimum of 1.00 SAR", and the same
  cart with a 16.00 comp (= 1.00) opened 1.00 SAR. The attempt amount is the
  session's `total` column, the same column `finalize_checkout_session`
  compares the paid amount with, so the attempt and the settlement cannot
  disagree. `open_order_refund_record` refunds `coalesce(v_pay.amount,
  new.total)` in SAR; `moyasar_only_payments_test.sql` case 2 shows the paid
  attempt's amount and provider decide it.
- **The line cap (item 8)** reads `(value->>'quantity')::int`, the same cast
  the effective `insert_order_from_snapshot` uses at its line 52; the case
  expression only spares a non-array `items`. True.
- **The refund driver (449-536).** Every preflight branch returns NULL; the
  outer `exception when others then return null` makes any failure silent to
  pg_cron (pre-existing design; refund visibility is added later by
  `20261013120000`). The secret is sent in `x-refund-secret` to
  `<lazywait_sync_project_url>/functions/v1/payment-refund`. The comment at
  532-536 overstates where the secret is not stored (D1-2).
- **The trigger (541-581).** `orders.refund_state` is NOT NULL with a CHECK
  over five values (read on the clone), so the `<> 'pending'` test cannot be
  NULL-skipped. The trigger is `AFTER INSERT OR UPDATE … FOR EACH ROW`.
- **The one-active-attempt fallback (311-319, 412-424).** Unique indexes
  `payment_records_one_active_session_idx (checkout_session_id, provider)`
  and `payment_records_one_active_idx (order_id, provider)`, both partial on
  `status = 'initiated'`, are provider-scoped like the fallback lookup, so the
  `unique_violation` branch always finds the winner. Both paths also hold the
  session or order row lock first.

## Schema state (objects in lines 1-1889)

| Kind                       | Name                                                                      | Here      | Effective?                                                                    |
| -------------------------- | ------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------- |
| do block                   | ordering and money-path guard                                             | 144-205   | n/a (apply-time)                                                              |
| function                   | `public.begin_session_attempt(uuid,text,text,integer)`                    | 225       | yes: no later definition (`grep -l "function public.begin_session_attempt("`) |
| revoke / grant             | same                                                                      | 330-331   | yes                                                                           |
| comment on function        | same                                                                      | 333       | yes                                                                           |
| function                   | `public.begin_payment_attempt(uuid,text,text,integer)`                    | 346       | no: `20261012120000_cancelled_orders_guard.sql:506`                           |
| revoke / grant, comment    | same                                                                      | 432-435   | no: comment re-set at `20261012120000:594`                                    |
| comment on column          | `public.payment_records.provider_checkout_ref`                            | 438       | yes: no later comment                                                         |
| function                   | `public.invoke_payment_refund_processor()`                                | 449       | yes: no later definition                                                      |
| revoke / grant, comment    | same                                                                      | 527-536   | yes                                                                           |
| function (trigger)         | `public.open_order_refund_record()`                                       | 541       | no: `20261018120000_refund_cancelled_paid_orders.sql:235`                     |
| revoke / grant             | same                                                                      | 580-581   | superseded with it                                                            |
| function                   | `public.operations_health_snapshot_internal()`                            | 589       | no: `20261013120000:984`, then `20261016120000:1163`                          |
| revoke / grant, comment    | same                                                                      | 1710-1716 | no                                                                            |
| function                   | `public.operations_alerts_render_event(text,text,text,text,text)`         | 1723      | yes: no later definition                                                      |
| revoke / grant             | same                                                                      | 1799-1802 | yes                                                                           |
| do block                   | self-verification (continues into slice 2)                                | 1820      | n/a                                                                           |

No table, policy, index, trigger, cron job or Vault secret is created,
altered or dropped in this slice. The trigger `open_orders_refund_record`
keeps binding to the replaced function.

## Unit verdicts

```
supabase/migrations/20261003120000_moyasar_only_payments.sql	144	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	225	findings	D1-1
supabase/migrations/20261003120000_moyasar_only_payments.sql	267	findings	D1-4
supabase/migrations/20261003120000_moyasar_only_payments.sql	295	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	308	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	330	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	331	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	346	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	394	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	408	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	432	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	433	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	449	findings	D1-2
supabase/migrations/20261003120000_moyasar_only_payments.sql	527	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	529	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	541	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	564	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	580	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	581	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	589	findings	D1-3,D1-5
supabase/migrations/20261003120000_moyasar_only_payments.sql	1710	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	1712	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	1723	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	1799	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	1801	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	1820	clean
```

The unit at 1820 is the self-verification block; only its lines 1820-1889
(assertions 6.1-6.3 and the start of 6.4) were read here. 6.1 counts by name,
6.2 asserts privilege outcomes with `has_function_privilege`, 6.3 compares an
exact header string with `is distinct from`, so a NULL fails; each can fail.
Slice 2 must give the final verdict for the rest of the block.

## Draft findings

### D1-1 The loyalty multi-spend guard stops counting a session when the session expires, while its payment can still be captured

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

### D1-2 The refund driver's comment says the trigger secret is never stored in any table; it is read from one and queued in another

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

### D1-3 This version of the payment card turned every abandoned or declined checkout into a 24-hour "degraded" warning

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

### D1-4 Marking a session expired is rolled back by the exception raised on the next line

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

### D1-5 The email card still trims with `E' \t\n\r\f\v'`, the trap this file describes, so it strips the letter v and keeps a vertical tab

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
