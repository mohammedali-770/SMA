# DBM-36 slice 1: `supabase/migrations/20261013120000_payment_refund_visibility.sql` lines 1-1750

Range read: 1-1750

Read from disk in the audit worktree in consecutive ranges with no gap:
1-290, 290-620, 620-984, 984-1300, 1300-1560, 1560-1750. File blob
`6783c1c33356` (matches `ledger.tsv`), 2832 lines, sha256 `cb2c8d704610`,
which matches the sha256 recorded in `docs/MIGRATIONS.md:1775` (ledger row
119) and `docs/MIGRATIONS.md:9018`.

This part of the file is the payment and refund visibility change (gaps
PG-01, PG-02, PG-25): the header (1-97); a read-only pre-image guard
(`do $pre$`, 104-180) that refuses the apply unless `claim_order_refund`,
`order_integrity_watchdog` and `operations_health_snapshot_internal` are the
known pre- or post-image bodies and the two new names are free;
`claim_order_refund` dropped at its one-argument signature and re-created
with `p_exclude_refund_ids uuid[] default '{}'`, ordered by
`updated_at, created_at, id` (191-267); a partial index on
`integration_sync_logs` for R17 (276-278); `order_integrity_watchdog`
re-emitted whole with four new rules R14 `REFUND_FAILED`, R15
`DUPLICATE_PAYMENT_RECORDED`, R16 `PAYMENT_VERIFICATION_MISMATCH`, R17
`PAYMENT_CONFIRMATION_FAILED` (290-934); and the first 766 lines of
`operations_health_snapshot_internal` re-emitted whole (984-1750: cron
allowlist, account deletion, payment card with the PG-25 predicate and the
new `open_unverified_24h` count, push, email, OTP, order flow, and the start
of the branch availability card). The rest of the snapshot function, its
grants, the two new attention RPCs and the self-verification blocks are
slice 2.

Checked against:

- **Effective definitions.** `grep -ln "function public.<name>("` over all of
  `supabase/migrations/*.sql`: `claim_order_refund` is redefined by
  `20261016120000_refund_retry_backoff.sql:264`, `order_integrity_watchdog` by
  `20261016120000:449`, `operations_health_snapshot_internal` by
  `20261016120000:1163`. None of this slice's three function definitions is
  the effective one. `diff` of this file's 666-816 against `20261016120000`
  826-976 shows R14-R17 are byte-identical there (only a blank line and the
  scope note differ, where R18 is inserted), and the PG-25 predicates are
  identical at `20261016120000:1607-1630`, so defects in R14-R17 and in the
  payment card carry into the effective code. The index
  `integration_sync_logs_moyasar_unconfirmed_idx` is effective (only the
  rollback comment at 2829 drops it).
- **"Derived, not retyped" claims.** `diff` of
  `20261003120000_moyasar_only_payments.sql:589-1708` against this file's
  984-2130 shows exactly the hunks the header lists (one declaration, the
  stale predicate plus the new count, the rule list, one details key). True.
- **Recorded fingerprints, recomputed on a clone of `sma_chain_template`**
  (`audit_dbm_36_s1`, every statement inside `begin ... rollback`, clone
  dropped afterwards). Pre-images: the `20260724120000:620-681` body gives
  `md5(prosrc)` `a2c334b2c405` / 1586 chars and content md5 `727e7909eb24`
  (guard line 129); the `20260831120000:50-552` watchdog gives `a05add09270f`
  (guard line 145); the `20261003120000:589-1708` snapshot gives
  `1e300b3d6175` (guard line 156). Post-images from this file's bodies:
  `claim_order_refund(text, uuid[])` `md5(prosrc)` `999471eed604`, content
  md5 `e20c906d9a4d` (guard line 136); watchdog `fb4fc4e2bdce` (guard line
  146); snapshot `2ad226c3754b` (guard line 157). All match the guards and
  ledger row 119; `3847b5f3e187` is the transport-decoded stored form that
  row 119 records live. Escapes: 25 `\u` code points at 1402-1404, 20 at or
  above U+0020, matching row 119's "20 escapes ... five control-character
  escapes".
- **Behaviour, executed on the clone with this file's bodies.** Claim: with
  refund A touched earlier than B, `claim_order_refund('t1', array[null])`
  returned A (NULL element removed); excluding both returned 0 rows;
  `claim_order_refund('t3', null)` returned B; a fourth claim returned 0.
  Watchdog: one failed refund, one `duplicate_payment` row, one
  `verification_mismatch` row and two failed Moyasar log rows (one
  order-less `finalize_failed`, one order-path `confirm_failed`) gave run
  status `success` and exactly one open incident each for R14, R15, R16 and
  two for R17. After marking the order-path payment `paid` and opening a
  pending refund for the failed one, two more runs resolved R14 and that R17
  incident; R15, R16 and the order-less R17 stayed open (see D1-1).
- **Grants.** On the clone (effective bodies) all three functions are
  `SECURITY DEFINER`, `search_path=public`, ACL `{service_role=X, root=X}`;
  `set role anon; select * from public.claim_order_refund('x')` raised
  `permission denied`. This file's own revoke at 266 names
  `public, anon, authenticated`.
- **Callers and schema the bodies name.** `integration_sync_logs` has
  `provider, order_id, status, request, error, created_at`
  (`20260707121300_payments_and_sync.sql:47-57`); `moyasarVerify.ts:403-409`
  and `:487-489` write `request.payment_id` with errors `finalize_failed` and
  `confirm_failed`, as R17 reads. `order_refunds_one_active_uq`
  (`20260724120000:143-145`) allows one pending, processing or succeeded
  refund per order, so R14's "not exists" exit can only be met by the retry
  or an earlier success, as its comment says. `payment-refund/index.ts:88`
  is the only caller of `claim_order_refund`; no SQL body calls it, so the
  drop at 191 breaks nothing.
- **Money path (§5.2).** No definition in this slice computes a price, a
  total, a discount or loyalty. `claim_order_refund` passes
  `order_refunds.amount` (`numeric(10,2)`) through unchanged; R4, R14-R16
  only `round(...,2)` amounts for display or comparison. The three worked
  orders §5.2 asks for therefore have nothing to be recomputed against here;
  recorded as not applicable rather than skipped.
- **Tests.** `supabase/tests/payment_refund_visibility_test.sql` CASE 1-2
  (claim ordering, once per run, NULL exclusion), CASE 4 (R14), CASE 5
  (R15-R17 and the feed), CASE 6 (payment card). CASE 5 settles R15-R17 at
  line 541 by `update public.payment_records set status = 'refunded'`, a
  write no product code makes (D1-1).

## Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                     | file:line | Effective                                    |
| -------- | -------------------------------------------------------- | --------- | -------------------------------------------- |
| function | `public.claim_order_refund(text)` (dropped)              | 191       | yes (absent after this file; not re-created) |
| function | `public.claim_order_refund(text, uuid[])` (created)      | 193       | no, `20261016120000:264`                     |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated | 266 | no, re-issued `20261016120000:344`     |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role | 267     | no, re-issued `20261016120000:345`           |
| index    | `public.integration_sync_logs_moyasar_unconfirmed_idx`   | 276       | yes                                          |
| function | `public.order_integrity_watchdog()`                      | 290       | no, `20261016120000:449`                     |
| function | `public.operations_health_snapshot_internal()`           | 984       | no, `20261016120000:1163` (grants at 2132-2135 are slice 2) |

The pre-image `do` block (104) reads only `pg_proc`. No data is written by
lines 1-1750 outside function bodies.

## Unit verdicts

```
supabase/migrations/20261013120000_payment_refund_visibility.sql	104	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	191	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	193	findings	D1-4
supabase/migrations/20261013120000_payment_refund_visibility.sql	253	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	259	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	266	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	267	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	276	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	290	findings	D1-2
supabase/migrations/20261013120000_payment_refund_visibility.sql	313	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	318	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	409	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	428	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	443	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	463	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	479	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	505	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	524	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	542	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	557	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	572	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	589	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	629	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	653	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	687	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	719	findings	D1-1
supabase/migrations/20261013120000_payment_refund_visibility.sql	742	findings	D1-1
supabase/migrations/20261013120000_payment_refund_visibility.sql	771	findings	D1-1
supabase/migrations/20261013120000_payment_refund_visibility.sql	826	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	843	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	855	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	875	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	896	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	909	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	924	clean	
supabase/migrations/20261013120000_payment_refund_visibility.sql	984	findings	D1-1,D1-3,D1-5
```

## Draft findings

### D1-1 R15, R16 and order-less R17 incidents have no reachable exit, so after the decided hand refund they stay critical for good and pin the payment and order-integrity cards at failing

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X17 Documentation truth
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:693-717` (R15 in `order_integrity_watchdog`), `:719-740` (R16), `:742-794` (R17), `:1453-1468` (payment card incident count in `operations_health_snapshot_internal`); carried byte-identical into the effective `20261016120000_refund_retry_backoff.sql:869-976` and `:1650-1660`
- Effective: yes (this definition is superseded by `20261016120000`, but the same rule text and count are in the effective one)
- What is wrong: R15 and R16 detect `payment_records` rows with `status = 'failed'` and `failure_code` `duplicate_payment` / `verification_mismatch`; their comments say each "ends when the row is no longer a failed duplicate, for example 'refunded'" (699-700) and "ends when the row is no longer a failed mismatch" (724-725). R17 ends only when a `payment_records` row with the payment id is `paid` or `refunded` (787-790). No product code writes `payment_records.status = 'refunded'`, and the owner's decided remedy for a duplicate is a hand refund in Moyasar's dashboard (D2, 2026-11-17), which nothing records (PG-14). The planned PG-14 fix targets "a confirmed payment" (`docs/readiness/20261113-card-payments-gaps.md:144`), not a failed duplicate or mismatch row, so it would not close these either. The per-order exclusion cannot be used as an exit: R16 and the session-path R17 rows have no `order_id` (`moyasarVerify.ts:404`, `order_id: null`), and excluding the order of an R15 row also silences R1-R13 for that genuine paid order. Suppression does not help by design: the payment card counts `status <> 'resolved'` (1457), which includes `suppressed`. Every such incident therefore stays open indefinitely.
- Evidence: positive control `grep -rln "status *= *'failed'" supabase/migrations/*.sql` finds files (for example `20260708140000_lazywait_stale_reap.sql`); the same search for `status *= *'refunded'` over `supabase/migrations/*.sql` finds nothing, `grep -rn "payment_records" supabase/migrations/*.sql | grep -i refunded` finds only the CHECK at `20260707121300:19`, and `grep -rn "status: *'refunded'" supabase/functions src apps` finds only test files. The paired suite settles these incidents only by a direct write: `supabase/tests/payment_refund_visibility_test.sql:541` `update public.payment_records set status = 'refunded' where id in (v_dup, v_mm);`. On the clone, with this file's bodies, a `duplicate_payment` row, a `verification_mismatch` row and an order-less `finalize_failed` log stayed `open` after two further runs while the settled R14 and order-path R17 incidents resolved. The documents state the incident stays (`docs/PAYMENTS.md:1274-1279`, `docs/ORDER_INTEGRITY_WATCHDOG.md:209-210`) but say it lasts "until PG-14", which the planned PG-14 fix does not reach.
- How to reproduce or confirm: clone `sma_chain_template`; in a transaction insert a branch, an order and a `payment_records` row (`provider 'moyasar'`, `status 'failed'`, `failure_code 'duplicate_payment'`); call `public.order_integrity_watchdog()` three times; `select status from order_integrity_incidents where rule_code = 'DUPLICATE_PAYMENT_RECORDED'` reads `open`; then search the product code for any write that moves that row.
- Impact: staff and owner. After the first double charge or mismatch is refunded by hand, the Order Integrity card and, with payments enabled and configured, the payment card read `failing` indefinitely. The operations alerts use one fixed fingerprint per card (`order_integrity:incidents`, `payment:health`, `20260723090000_smart_operations_alerts_digest.sql:1215,1289`), so a later, real payment incident on the same card most likely raises no new card-level alert: the watchdog goes quiet in exactly the area it was added to watch. The only ways to clear it are disabling the whole rule (which blinds it to new events) or a direct service-role table write.
- Confidence: confirmed for the missing exit (search with a known positive, local execution, the suite's own workaround); likely for the alert masking, settled by reading the operations-alerts evaluator's dedup for a fingerprint that is already open.
- Suggested fix: give each of R15-R17 a recorded settlement, for example an admin-only, AAL2, audited "refunded by hand" action that moves the row (or a settlement table the rules consult), and extend the PG-14 plan to cover failed duplicate and mismatch rows; correct the "for example 'refunded'" comments until a writer exists.
- Live step implied: a migration apply and a console change, each its own §5 approval; payment-specific work, so check the §6 freeze position first.

### D1-2 The watchdog scope note says "the scope is now 13" in a body that has 17 rules

- Severity: low
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:817-820` (`order_integrity_watchdog`); the same sentence in the effective `20261016120000_refund_retry_backoff.sql:1010-1012`, where the body has 18 rules
- Effective: yes (carried unchanged into the effective definition)
- What is wrong: the parenthetical "this file adds R12/R13, so the scope is now 13" was copied from `20260831120000_watchdog_cash_order_coverage.sql:438`. This file adds R14-R17 at 666-794 directly above it, so the stated count is false here, and more so after `20261016120000` adds R18. The header's "inserted at one anchor (the confirmation_required scope note)" (283-284) explains why the note was left untouched, but the note now misstates the rule count it exists to record.
- Evidence: `grep -n "scope is now" supabase/migrations/*.sql` prints 20260831120000:438, 20261013120000:820, 20261016120000:1012; the 17 `v_evaluated := v_evaluated + 1` lines of R1-R17 are at 408-770.
- How to reproduce or confirm: `grep -c "v_evaluated := v_evaluated + 1"` over lines 290-934 prints 17; compare with line 820.
- Impact: a reader of the effective function body is told the watchdog has 13 rules; small, but this is a body other migrations derive from by anchored substitution.
- Confidence: confirmed by reading.
- Suggested fix: update the parenthetical the next time the function is re-emitted.
- Live step implied: none until the next watchdog migration.

### D1-3 The PG-25 stale-attempt warning forgets a settled but unconfirmed attempt after 24 hours

- Severity: low
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:1432-1451` (`operations_health_snapshot_internal`, payment card); identical in the effective `20261016120000_refund_retry_backoff.sql:1604-1630`
- Effective: yes (same predicates in the effective definition)
- What is wrong: the header defines an attempt still `initiated` with `provider_ref` set as "money Moyasar took whose confirmation did not finish: the case worth a warning" (section 4 header, 954-956), but the count keeps the old window `created_at >= now() - interval '24 hours'` (1450), so the card's `degraded` state clears on its own 24 hours after the attempt was opened while the money is still held. R17 covers the same case only when the `integration_sync_logs` insert succeeded, and that insert's error is discarded (`moyasarVerify.ts:403-410` and `:487-490`, `.then(() => {}, () => {})`). `open_unverified_24h` (1442-1451), described as "the only number that still sees" a captured payment with no webhook, has the same 24-hour limit.
- Evidence: lines 1446-1451 `and provider_ref is not null and created_at >= now() - interval '24 hours' and coalesce(initiated_at, created_at) < now() - interval '30 minutes';`.
- How to reproduce or confirm: on a clone, with a `payment` integration row enabled and configured, insert an `initiated` Moyasar attempt with `provider_ref` set and `created_at = now() - interval '25 hours'`; `operations_health_snapshot_internal()` reports the payment card `not_monitored`, not `degraded`.
- Impact: owner and staff. A payment taken whose confirmation failed and whose log row was also lost stops showing anywhere after a day. Needs two failures together; R17 is the main detector.
- Confidence: confirmed by reading the predicate; the double-failure path is likely, settled by checking whether any other monitor reads stamped `initiated` attempts with no age limit.
- Suggested fix: drop the 24-hour bound for the stamped (`provider_ref is not null`) count, or add a watchdog rule for stamped `initiated` attempts older than a set age.
- Live step implied: a migration apply (§5); payment-specific, so check the §6 freeze position.

### D1-4 The refund queue index no longer matches the claim order

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:225-230` (`claim_order_refund` candidate scan); index `order_refunds_queue_idx` at `20260724120000_order_confirmation_state_machine.sql:146-148`
- Effective: yes (the effective `20261016120000:311` keeps `order by updated_at, created_at, id`, and no later migration adds a matching index)
- What is wrong: the scan now orders by `updated_at, created_at, id`; the only queue index is `(created_at) where status = 'pending'`, so the planner must sort every pending row before `limit 50`.
- Evidence: line 228 `order by updated_at, created_at, id`; on the clone `pg_indexes` for `order_refunds` lists `order_refunds_queue_idx ... btree (created_at) WHERE (status = 'pending'::text)` and no index on `updated_at`.
- How to reproduce or confirm: `explain select id from order_refunds where status = 'pending' order by updated_at, created_at, id limit 50` on a clone.
- Impact: none at today's volume (ledger row 119 recorded 0 `order_refunds` at apply time; the worker cron is inactive). Recorded so a future queue-growth review has it.
- Confidence: confirmed by reading; the performance effect is negligible at current size.
- Suggested fix: none needed now; if the queue grows, an index on `(updated_at, created_at, id) where status = 'pending'`.
- Live step implied: none.

### D1-5 The email card's trim set strips the letter v, because `E'\v'` is not a vertical tab

- Severity: info
- Aspect: X17 Documentation truth; correctness
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:1579-1580` (`operations_health_snapshot_internal`, email card); identical in the effective `20261016120000_refund_retry_backoff.sql:1761-1762`
- Effective: yes (same text in the effective definition)
- What is wrong: `btrim(public_config->>'host', E' \t\n\r\f\v')` is meant to mirror the runtime's trimmed check (comment 1569-1571), but PostgreSQL has no `\v` escape, so the set contains the letter `v` and no vertical tab. The same function says so itself for the payment card (1369-1370: "PostgreSQL has no \v escape: E'\v' is the letter v"). The value is only tested for emptiness, so the only wrong outcome is a host or from-address made solely of `v` and whitespace reading `not_configured`, and a vertical-tab-only value reading configured.
- Evidence: `psql -c "select btrim('vsmtp.devv', E' \t\n\r\f\v'), length(E'\v')"` printed `smtp.de|1`.
- How to reproduce or confirm: the query above on any local database.
- Impact: negligible on behaviour; a mirror that does not mirror, inside a body that documents the trap two cards earlier.
- Confidence: confirmed by execution.
- Suggested fix: use the `js_ws.chars` set (1402-1404) or `E'\u000b'` the next time the function is re-emitted.
- Live step implied: none until the next re-emission of the function.
