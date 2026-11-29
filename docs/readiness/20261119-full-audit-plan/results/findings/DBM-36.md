# DBM-36 findings

Package: `supabase/migrations/20261013120000_payment_refund_visibility.sql`
(2832 lines, blob `6783c1c33356`), read in two slices, 1-1750 and 1751-2832.
Slice notes: `results/notes/slices/DBM-36-s1.md` and `DBM-36-s2.md`. Local
executions ran on clones of `sma_chain_template` (`audit_dbm_36_s1`,
`audit_dbm_36_s2`, each dropped afterwards), every statement inside
`begin ... rollback`.

Effectiveness, stated once: `claim_order_refund`, `order_integrity_watchdog`
and `operations_health_snapshot_internal` are redefined by
`20261016120000_refund_retry_backoff.sql` (`:264`, `:449`, `:1163`), so this
file's definitions of them are superseded. Rules R14-R17 and the payment
card's PG-25 predicates are carried byte-identical into that file, so defects
in them are effective. `payments_needing_attention_internal` and
`list_payments_needing_attention` are defined only here and are effective.

Consolidation: slice 1's D1-1 to D1-5 became F-DBM-36-001 to 005, slice 2's
D2-1 and D2-2 became 006 and 007. No two drafts described the same defect, so
nothing was merged. F-DBM-36-001, the only medium, was spot-checked against the
cited lines (695-700, 784-790, 1453-1468) and by re-running the writer search
with a known positive (`status *= *'paid'` finds
`20260707121300_payments_and_sync.sql:98`; `status *= *'refunded'` over
`supabase/migrations/*.sql` finds nothing; every `update public.payment_records`
in the migrations and every `.from('payment_records')` write in
`supabase/functions` sets `failed`, `paid` or `initiated`-path fields, never
`refunded`). F-DBM-36-005 was re-executed. All drafts held at their stated
severity.

No critical or high findings.

### F-DBM-36-001 R15, R16 and order-less R17 incidents have no reachable exit, so after the decided hand refund they stay critical for good and pin the payment and order-integrity cards at failing

- Severity: medium
- Aspect: X16 Observability and operations; X03 Payments and refunds; X17 Documentation truth
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:693-717` (R15 in `public.order_integrity_watchdog`), `:719-740` (R16), `:742-794` (R17), `:1453-1468` (payment card incident count in `public.operations_health_snapshot_internal`); carried byte-identical into the effective `supabase/migrations/20261016120000_refund_retry_backoff.sql:869-976` and `:1650-1660`
- Effective: yes (this definition is superseded by `20261016120000`, but the same rule text and count are in the effective one)
- What is wrong: R15 and R16 detect `payment_records` rows with `status = 'failed'` and `failure_code` `duplicate_payment` / `verification_mismatch`; their comments say each "ends when the row is no longer a failed duplicate, for example 'refunded'" (699-700) and "ends when the row is no longer a failed mismatch" (724-725). R17 ends only when a `payment_records` row with the payment id is `paid` or `refunded` (787-790). No product code writes `payment_records.status = 'refunded'`, and the owner's decided remedy for a duplicate is a hand refund in Moyasar's dashboard (D2, 2026-11-17), which nothing records (PG-14). The planned PG-14 fix targets "a confirmed payment" (`docs/readiness/20261113-card-payments-gaps.md:144`), not a failed duplicate or mismatch row, so it would not close these either. The per-order exclusion cannot be used as an exit: R16 and the session-path R17 rows have no `order_id` (`moyasarVerify.ts:404`, `order_id: null`), and excluding the order of an R15 row also silences R1-R13 for that genuine paid order. Suppression does not help by design: the payment card counts `status <> 'resolved'` (1457), which includes `suppressed`. Every such incident therefore stays open indefinitely.
- Evidence: line 699-700 `-- refunds it in Moyasar's dashboard (docs/PAYMENTS.md section 10). It ends` / `-- when the row is no longer a failed duplicate, for example 'refunded'.`; line 1457 `where status <> 'resolved'`. Positive control `grep -rn "status *= *'paid'" supabase/migrations/*.sql` finds `20260707121300_payments_and_sync.sql:98`; the same search for `status *= *'refunded'` finds nothing. Every `update public.payment_records` in the migrations (for example `20261003120000_moyasar_only_payments.sql:295`, `20261012120000_cancelled_orders_guard.sql:555`) sets `status = 'failed'`; `payment-verify/index.ts:218-232` writes `status: 'failed'`. The paired suite settles these incidents only by a direct write: `supabase/tests/payment_refund_visibility_test.sql:541` `update public.payment_records set status = 'refunded' where id in (v_dup, v_mm);`. On the clone, with this file's bodies, a `duplicate_payment` row, a `verification_mismatch` row and an order-less `finalize_failed` log stayed `open` after two further runs while the settled R14 and order-path R17 incidents resolved. The documents state the incident stays (`docs/PAYMENTS.md:1274-1279`, `docs/ORDER_INTEGRITY_WATCHDOG.md:209-210`) but say it lasts "until PG-14", which the planned PG-14 fix does not reach.
- How to reproduce or confirm: clone `sma_chain_template`; in a transaction insert a branch, an order and a `payment_records` row (`provider 'moyasar'`, `status 'failed'`, `failure_code 'duplicate_payment'`); call `public.order_integrity_watchdog()` three times; `select status from order_integrity_incidents where rule_code = 'DUPLICATE_PAYMENT_RECORDED'` reads `open`; then search the product code for any write that moves that row.
- Impact: staff and owner. After the first double charge or mismatch is refunded by hand, the Order Integrity card and, with payments enabled and configured, the payment card read `failing` indefinitely. The operations alerts use one fixed fingerprint per card (`order_integrity:incidents`, `payment:health`, `20260723090000_smart_operations_alerts_digest.sql:1215,1289`), so a later, real payment incident on the same card most likely raises no new card-level alert: the watchdog goes quiet in exactly the area it was added to watch. The only ways to clear it are disabling the whole rule (which blinds it to new events) or a direct service-role table write.
- Confidence: confirmed for the missing exit (search with a known positive, local execution, the suite's own workaround); likely for the alert masking, settled by reading the operations-alerts evaluator's dedup for a fingerprint that is already open.
- Suggested fix: give each of R15-R17 a recorded settlement, for example an admin-only, AAL2, audited "refunded by hand" action that moves the row (or a settlement table the rules consult), and extend the PG-14 plan to cover failed duplicate and mismatch rows; correct the "for example 'refunded'" comments until a writer exists.
- Live step implied: a migration apply and a console change, each its own §5 approval; payment-specific work, so check the §6 freeze position first.

### F-DBM-36-002 The watchdog scope note says "the scope is now 13" in a body that has 17 rules

- Severity: low
- Aspect: X17 Documentation truth
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:817-820` (`public.order_integrity_watchdog`); the same sentence in the effective `supabase/migrations/20261016120000_refund_retry_backoff.sql:1010-1012`, where the body has 18 rules
- Effective: yes (carried unchanged into the effective definition)
- What is wrong: the parenthetical "this file adds R12/R13, so the scope is now 13" was copied from `20260831120000_watchdog_cash_order_coverage.sql:438`. This file adds R14-R17 at 666-794 directly above it, so the stated count is false here, and more so after `20261016120000` adds R18. The header's "inserted at one anchor (the confirmation_required scope note)" (283-284) explains why the note was left untouched, but the note now misstates the rule count it exists to record.
- Evidence: line 819-820 `-- 11-rule scope" when copied from 20260827130000; this file adds R12/R13, so` / `-- the scope is now 13.`; `grep -n "scope is now" supabase/migrations/*.sql` prints `20260831120000:438`, `20261013120000:820`, `20261016120000:1012`; the 17 `v_evaluated := v_evaluated + 1` lines of R1-R17 are at 408-770.
- How to reproduce or confirm: `grep -c "v_evaluated := v_evaluated + 1"` over lines 290-934 prints 17; compare with line 820.
- Impact: a reader of the effective function body is told the watchdog has 13 rules; small, but this is a body other migrations derive from by anchored substitution.
- Confidence: confirmed by reading.
- Suggested fix: update the parenthetical the next time the function is re-emitted.
- Live step implied: none until the next watchdog migration.

### F-DBM-36-003 The PG-25 stale-attempt warning forgets a settled but unconfirmed attempt after 24 hours

- Severity: low
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:1432-1451` (`public.operations_health_snapshot_internal`, payment card); identical in the effective `supabase/migrations/20261016120000_refund_retry_backoff.sql:1604-1630`
- Effective: yes (same predicates in the effective definition)
- What is wrong: the header defines an attempt still `initiated` with `provider_ref` set as "money Moyasar took whose confirmation did not finish: the case worth a warning" (section 4 header, 954-956), but the count keeps the old window `created_at >= now() - interval '24 hours'` (1450), so the card's `degraded` state clears on its own 24 hours after the attempt was opened while the money is still held. R17 covers the same case only when the `integration_sync_logs` insert succeeded, and that insert's error is discarded (`moyasarVerify.ts:403-410` and `:487-490`, `.then(() => {}, () => {})`). `open_unverified_24h` (1442-1451), described as "the only number that still sees" a captured payment with no webhook, has the same 24-hour limit.
- Evidence: lines 1446-1451 `and provider_ref is not null and created_at >= now() - interval '24 hours' and coalesce(initiated_at, created_at) < now() - interval '30 minutes';`.
- How to reproduce or confirm: on a clone, with a `payment` integration row enabled and configured, insert an `initiated` Moyasar attempt with `provider_ref` set and `created_at = now() - interval '25 hours'`; `operations_health_snapshot_internal()` reports the payment card `not_monitored`, not `degraded`.
- Impact: owner and staff. A payment taken whose confirmation failed and whose log row was also lost stops showing anywhere after a day. Needs two failures together; R17 is the main detector.
- Confidence: confirmed by reading the predicate; the double-failure path is likely, settled by checking whether any other monitor reads stamped `initiated` attempts with no age limit.
- Suggested fix: drop the 24-hour bound for the stamped (`provider_ref is not null`) count, or add a watchdog rule for stamped `initiated` attempts older than a set age.
- Live step implied: a migration apply (§5); payment-specific, so check the §6 freeze position.

### F-DBM-36-004 The refund queue index no longer matches the claim order

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:225-230` (`public.claim_order_refund` candidate scan); index `order_refunds_queue_idx` at `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:146-148`
- Effective: yes (the effective `20261016120000:311` keeps `order by updated_at, created_at, id`, and no later migration adds a matching index)
- What is wrong: the scan now orders by `updated_at, created_at, id`; the only queue index is `(created_at) where status = 'pending'`, so the planner must sort every pending row before `limit 50`.
- Evidence: line 228 `order by updated_at, created_at, id`; on the clone `pg_indexes` for `order_refunds` lists `order_refunds_queue_idx ... btree (created_at) WHERE (status = 'pending'::text)` and no index on `updated_at`.
- How to reproduce or confirm: `explain select id from order_refunds where status = 'pending' order by updated_at, created_at, id limit 50` on a clone.
- Impact: none at today's volume (ledger row 119 recorded 0 `order_refunds` at apply time; the worker cron is inactive). Recorded so a future queue-growth review has it.
- Confidence: confirmed by reading; the performance effect is negligible at current size.
- Suggested fix: none needed now; if the queue grows, an index on `(updated_at, created_at, id) where status = 'pending'`.
- Live step implied: none.

### F-DBM-36-005 The email card's trim set strips the letter v, because `E'\v'` is not a vertical tab

- Severity: info
- Aspect: X17 Documentation truth; correctness
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:1579-1580` (`public.operations_health_snapshot_internal`, email card); identical in the effective `supabase/migrations/20261016120000_refund_retry_backoff.sql:1761-1762`
- Effective: yes (same text in the effective definition)
- What is wrong: `btrim(public_config->>'host', E' \t\n\r\f\v')` is meant to mirror the runtime's trimmed check (comment 1569-1571), but PostgreSQL has no `\v` escape, so the set contains the letter `v` and no vertical tab. The same function says so itself for the payment card (1369-1370: "PostgreSQL has no \v escape: E'\v' is the letter v"). The value is only tested for emptiness, so the only wrong outcome is a host or from-address made solely of `v` and whitespace reading `not_configured`, and a vertical-tab-only value reading configured.
- Evidence: line 1579 `(nullif(btrim(public_config->>'host', E' \t\n\r\f\v'),'') is not null`; `psql -h /var/run/postgresql -d postgres -Atc "select btrim('vsmtp.devv', E' \t\n\r\f\v'), length(E'\v')"` printed `smtp.de|1` (re-run during consolidation).
- How to reproduce or confirm: the query above on any local database.
- Impact: negligible on behaviour; a mirror that does not mirror, inside a body that documents the trap two cards earlier.
- Confidence: confirmed by execution.
- Suggested fix: use the `js_ws.chars` set (1402-1404) or `E'\u000b'` the next time the function is re-emitted.
- Live step implied: none until the next re-emission of the function.

### F-DBM-36-006 The feed comment says the console card and the watchdog alert "can never disagree", but the feed ignores the watchdog's order exclusions and rule switches

- Severity: low
- Aspect: X17 Documentation truth; X16 Observability and operations
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:2149-2150` (section 5 header comment), `:2185-2276` (`public.payments_needing_attention_internal`, the four list predicates); against `:685-708`, `:717-732`, `:740-755`, `:769-807` (R14-R17 in `public.order_integrity_watchdog`, carried byte-identical into the effective `supabase/migrations/20261016120000_refund_retry_backoff.sql:826-976`)
- Effective: yes (`payments_needing_attention_internal` is defined only in this file; the effective watchdog keeps the same exclusion and switch clauses)
- What is wrong: the comment reads "Each list uses the same predicate as its watchdog rule, so the card and the alert can never disagree about what needs a person". The row predicates do match, but every watchdog rule also requires `o.id <> all (v_excluded)` (706, 730, 753, 805) and is wrapped in `if coalesce((v_rules->>'<RULE>'), 'true') <> 'false'` (685, 717, 740, 769), while the feed applies neither. An order placed on `excluded_order_ids`, or a rule switched off in `order_integrity_config.rule_enabled`, leaves the item on the card with no alert. The feed still listing it is arguably the safer behaviour; the defect is the claim, which a maintainer could rely on to treat the two surfaces as one.
- Evidence: lines 2149-2150 `-- Each list uses the same predicate as its watchdog rule, so the card and the` / `-- alert can never disagree about what needs a person:`. On a clone of `sma_chain_template` (`audit_dbm_36_s2`, inside `begin ... rollback`), one order with one `failed` refund and that order in `excluded_order_ids` until tomorrow: after `order_integrity_watchdog()` the count of `REFUND_FAILED` incidents was `0` while `payments_needing_attention_internal(50)->'failed_refunds'->>'total'` was `1`. With the exclusion removed and `{"REFUND_FAILED": false}` merged into `rule_enabled`: `0` open incidents, feed total `1`. Positive control for the grep: `grep -rn "never disagree" supabase/migrations` finds only this file's line 2150; the same phrase is found in `src/lib/couponsApi.ts:227`, so the search works.
- How to reproduce or confirm: clone the template; in a transaction insert a branch, an `online`/`paid` order with `refund_state 'failed'` and a `failed` `order_refunds` row; set `order_integrity_config.excluded_order_ids` to `[{"order_id": "<id>", "until": "<tomorrow>"}]`; call `public.order_integrity_watchdog()`; compare the `REFUND_FAILED` incident count with the feed's `failed_refunds.total`.
- Impact: small. An operator who excludes an order or disables a rule to quiet the alert still sees the item on the console card, and a maintainer trusting the comment might "fix" a perceived duplicate in one surface only. No money or data effect.
- Confidence: confirmed by execution on the local clone.
- Suggested fix: reword the comment to "the same row predicate; the watchdog additionally honours its exclusions and rule switches, the card does not", or decide deliberately whether the card should honour them.
- Live step implied: none for a comment change; a behaviour change would be a migration apply (§5), payment-adjacent, so check the §6 freeze position.

### F-DBM-36-007 After the refund back-off, the "retrying refunds" list still does not show when the next attempt is due

- Severity: info
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:2208-2221` (`public.payments_needing_attention_internal`, `retrying_refunds`); `order_refunds.next_attempt_at` added by `supabase/migrations/20261016120000_refund_retry_backoff.sql:31-47`
- Effective: yes (the feed is never redefined; `grep -rn "needing_attention\|retrying_refunds"` over the migrations dated after this file prints nothing, while the same pattern finds this file)
- What is wrong: `20261016120000` makes each release set `next_attempt_at = now() + refund_retry_delay(attempt_count)` and makes the claim skip refunds not yet due, so a pending refund can now wait hours by design. The feed's retrying list selects `attempt_count, failure_code, last_error_safe, created_at, updated_at` and not `next_attempt_at`, and the console view has no such field (`grep -n "next_attempt" src/components/admin/view/orders/paymentsAttentionView.ts` prints nothing). A person looking at the card cannot tell a refund that is waiting out its back-off from one that is stuck.
- Evidence: lines 2209-2214 `select r.id, r.order_id, o.order_number, r.amount, r.currency, r.attempt_count, r.failure_code, r.last_error_safe, r.created_at, r.updated_at, r.charge_ref as payment_ref`; `20261016120000_refund_retry_backoff.sql:41` `next_attempt_at = now() + refund_retry_delay(attempt_count)`; `docs/PAYMENTS.md:833` describes the back-off.
- How to reproduce or confirm: read the two files; on a clone, release a pending refund through `finalize_order_refund` and compare the feed item's keys with `order_refunds.next_attempt_at`.
- Impact: none on money; an operator has less to go on when deciding whether a retrying refund needs a hand refund. The comment at 2158-2161 leaves the "stuck after" age to the owner, which is unchanged.
- Confidence: confirmed by reading; whether the console derives the time elsewhere was checked only in `paymentsAttentionView.ts` and `src/lib/api.ts`.
- Suggested fix: add `next_attempt_at` to the retrying list (and its pinned key set) the next time the feed is re-emitted.
- Live step implied: a migration apply and a console deploy (§5); payment-specific, so check the §6 freeze position.

## Could not be verified

- The alert-masking half of F-DBM-36-001 (that an already-open card fingerprint suppresses a new card-level alert) was not executed; it rests on reading the fixed fingerprints.
- The AAL2 half of `is_admin()` in `list_payments_needing_attention` was exercised through the paired suite's CASE 8 on the clone; whether the clone's `jwt_has_aal2()` is the real function or a stub was not re-checked during consolidation.
- Live Production state (whether this file and `20261016120000` are applied, the live bodies' hashes) was not read; the audit is local-only.

## Reconciliation

Reconciled by a third reader against the pinned tree and the current tip (`auditcur3`, 50a2241). The migration file is byte-identical in both trees (`cmp` printed nothing), so every finding on it is still present at the tip; the later migrations `20261016120000` and `20261022120000` carry the same text for the rules, cards and claim scan. Executions ran on throw-away clones of `sma_chain_template` (all dropped afterwards; one scratch role I created was dropped too). No finding was refuted and no severity was changed. No critical or high finding exists in either read.

| id                                | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | ------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-36-001 / F-DBM-36-S001      | both    | confirmed | Both medium, same effect. `:716` "for example 'refunded'"; `:1465` `where status <> 'resolved'`; no writer of `status = 'refunded'` in either tree (positive control: `paymentFakes.ts:912` matches); the docs say no hand-refund record exists (`docs/PAYMENTS.md:1535-1538` at the tip).                                                                       |
| F-DBM-36-002 / F-DBM-36-S006 (1)  | both    | confirmed | Both low. `:820` "the scope is now 13" over 17 `v_evaluated := v_evaluated + 1` lines (408-770); same sentence at `20261016120000:1012`.                                                                                                                                                                                                                         |
| F-DBM-36-003                      | first   | confirmed | Low. `:1435` `and created_at >= now() - interval '24 hours'` on the `provider_ref is not null` count; R17 depends on a log insert whose result is dropped (`moyasarVerify.ts:410` `.then(() => {}, () => {})`, same at `:490`); identical at `20261016120000:1606-1630`.                                                                                         |
| F-DBM-36-004 / F-DBM-36-S007      | both    | confirmed | Both info. `:234` `order by updated_at, created_at, id`; only queue index is on `created_at` (`20260724120000:146`; `20261017120000:220` adds one on `payment_record_id` only); the tip scan is `20261022120000:515`, which supersedes the `20261016120000:311` the first read named.                                                                              |
| F-DBM-36-005                      | first   | confirmed | Info. `:1579` `E' \t\n\r\f\v'`; executed `select btrim('vsmtp.devv', E' \t\n\r\f\v'), length(E'\v')` printed `smtp.de\|1`; same text at `20261016120000:1761-1762`.                                                                                                                                                                                             |
| F-DBM-36-006 / F-DBM-36-S003      | both    | confirmed | Both low. `:2150` "can never disagree"; `grep -c "v_excluded\|rule_enabled"` over the feed (2171-2283) is 0 against 21 `v_excluded` hits in the watchdog (290-934).                                                                                                                                                                                             |
| F-DBM-36-007                      | first   | confirmed | Info. Feed select at `:2209-2211` has no `next_attempt_at`; the column exists from `20261016120000:220`; nothing after this file redefines the feed (grep of the migrations for the function names); `paymentsAttentionView.ts` has no `next_attempt`.                                                                                                           |
| F-DBM-36-S002                     | second  | confirmed | Medium. The header states the give-up (`:962-967`); `:1435` requires `provider_ref`, `:1449` keeps only a detail count, the self-check forbids it driving a state (`:2410-2412`); the stamp is written only after a verify sees a paid payment (`moyasarVerify.ts:143-150`); `docs/PAYMENTS.md:1695-1715` at the tip still calls `payment-reconcile` unbuilt. |
| F-DBM-36-S004                     | second  | confirmed | Low. `:790` guard; `_det.fingerprint text primary key` (`:387` block) and `'X:'\|\|md5('moyasar:'\|\|NULL)` evaluates to NULL (executed, `t`); every log row in the probe (`:2642-2645`) and the suite (`:457-465`) carries a `payment_id`; the probe has no R17 row with status `refunded` (the suite does, `:541-545`).                                        |
| F-DBM-36-S005                     | second  | confirmed | Low. `:2457-2468` compares only `sqlstate`; executed `set local role authenticated` as a non-member inside an exception block: `42501 permission denied to set role "authenticated"`.                                                                                                                                                                            |
| F-DBM-36-S006 (2) and (3)         | second  | confirmed | Low. The header claim at `:109-113` ("replaying the whole chain onto itself") is stale: applying this file to a clone of the full chain stops with `claim_order_refund(text, uuid[]) is not this file's body`; the rollback recipe (`:2813-2832`) ignores R18, added by `20261016120000`.                                                                        |
| F-DBM-36-S008                     | second  | confirmed | Info. Executed `begin; create index ...; select mode from pg_locks` printed `ShareLock` on `integration_sync_logs`; the probe runs later in the same implicit transaction (the file's top-level has no `commit`). Already applied, so `Effective: no` is right; duration on Production unknown.                                                                  |
| F-DBM-36-S009                     | second  | confirmed | Info. `safeMessage` (`moyasarRefund.ts:221-237`) returns provider `message`, `errors` or `source.message` cut to 200 characters; the feed returns `last_error_safe` and `failure_message_safe` as stored (`:2191`, `:2224`). What Moyasar echoes could not be observed.                                                                                          |

Counts: both 4 (F-DBM-36-001 with S001, 002 with S006 part 1, 004 with S007, 006 with S003), first only 3 (003, 005, 007), second only 5 (S002, S004, S005, S008, S009; S006 parts 2 and 3 are extra content in a paired finding), refuted 0, severity changes 0.

Differences inside the paired findings, none of which changes a severity:

- F-DBM-36-001 and S001: the first read says the planned PG-14 fix does not reach failed duplicate or mismatch rows (`docs/readiness/20261113-card-payments-gaps.md:144`: "a `payment_refunded` notification for a confirmed payment marks the order refunded"); the second read suggests PG-14 as the exit. The first is right on the text. On the alert half, the first read says "most likely" and the second says "unknown"; settled by reading `20260723090000_smart_operations_alerts_digest.sql:1691-1698`: a condition at the same severity as the open alert only refreshes it silently, and the standing alert keeps sending reminders (`:1740-1768`), so a later real incident on the same card raises no new alert. The first read's "order-less R17" qualifier is about which rows can be excluded per order, not a code difference in R17's exit. S001's claim that R17 also stays open after a hand refund holds only when the payment never confirmed.
- F-DBM-36-004 and S007: the first read took `20261016120000:311` as the effective scan; `20261022120000:515` redefines `claim_order_refund` again, with the same order.
- F-DBM-36-006 and S003: the first read executed it and also shows the rule switch (`rule_enabled`) leaves the feed unchanged; the second names only the order exclusions. The first read's result stands for both.
- Citations: many first-read line numbers in the 220-1470 range are 6 to 17 lines early (for example R15's exit comment is at `:715-716`, not `:699-700`; the card count is at `:1465`, not `:1457`; the claim scan at `:234`, not `:228`). The quoted text is correct and was found by search; the slice 2 citations (feed, `:685-807`, `:2208-2221`) are exact.

What the disagreements say about the package: the two reads agree on the one real defect (the unreachable exit for R15 to R17 and the permanently failing cards) and on the misleading comments, and each side contributed distinct, true findings the other lacked. The first read looked harder at what the later migrations and the console do with the feed (E'\v', the 24-hour window on stamped attempts, `next_attempt_at`); the second read mutation-tested the file's own verification and probe, which found the R17 guard and role-switch gaps the first never exercised, and traced the PG-25 trade-off to the still-unbuilt reconcile sweep. The second read's F-DBM-36-S002, S004, S005, S008 and S009, and the extra content in F-DBM-36-S006 (parts 2 and 3), are real findings the first read lacked and stand under their F-DBM-36-S ids. F-DBM-36-003 and S002 touch the same predicate but describe different cases (a stamped attempt past 24 hours, and an attempt that was never stamped), so both stand. Live Production state was not read by anyone; every effectiveness statement is from the repository.
