# DBM-36 slice 2: `supabase/migrations/20261013120000_payment_refund_visibility.sql` lines 1751-2832

Range read: 1751-2832

Read from disk in the audit worktree in consecutive ranges with no gap:
1751-2000, 2000-2321, 2322-2560, 2560-2832. File blob `6783c1c33356` (matches
`ledger.tsv`), 2832 lines. For context I also re-read lines 660-830 (R14-R17
and the scope note) and 300-400 (watchdog config loading) and 188-195 (the
claim drop/create), which slice 1 owns.

This part of the file finishes `operations_health_snapshot_internal` (the rest
of the branch availability card, the `v_systems` array with the payment card's
new `open_unverified_24h` key at 1890, the attention list, the counts and the
return object, 1751-2130), re-issues its grants and comment (2132-2138),
creates the two new console-feed functions `payments_needing_attention_internal`
(ungated core, 2171-2287) and `list_payments_needing_attention` (`is_admin()`
wrapper, 2295-2307) with their grants and comments (2289-2313), then runs two
self-verification blocks: `$verify$` (2322-2495: overloads, definer, pinned
`search_path`, grants, the gate as a source position and as a `42501`
outcome, the money-path hashes) and `$probe$` (2524-2811: fixtures inside a
sub-transaction aborted by a sentinel raise, proving claim fairness, R14-R17
firing and staying silent, the payment card counts, PG-25, and the feed's rows
and exact columns, then proving the rollback). 2814-2832 is the rollback
comment.

Checked against:

- **Effective definitions.** `grep -n "function public.<name>(" supabase/migrations/*.sql`:
  `payments_needing_attention_internal` and `list_payments_needing_attention`
  are defined only here (2171, 2295), so both are effective;
  `operations_health_snapshot_internal` is redefined by
  `20261016120000_refund_retry_backoff.sql:1163` with grants at `:2314-2317`
  and comment at `:2319`, so this file's 2132-2138 are superseded. Positive
  control for the search: the same grep finds this file's own 2171 and 2295.
  On a clone of `sma_chain_template` (`audit_dbm_36_s2`, dropped afterwards)
  the stored bodies are byte-identical to this file: `md5(prosrc)` of
  `payments_needing_attention_internal` `6dd733ccc74e` / 4744 chars and of
  `list_payments_needing_attention` `9f4ceb05a05d` / 222 chars, recomputed
  from the file text between `as $$` and `$$;` with the same values.
- **Grants and gate (executed).** On the clone: internal ACL
  `{service_role=X/root,root=X/root}`, wrapper
  `{authenticated=X/root,service_role=X/root,root=X/root}`; both
  `prosecdef = t`, `search_path=public`, `provolatile = s`. The wrapper's
  `is_admin()` check is its first statement (2303) and runs before the
  internal read. The revoke at 2309 names `public, anon` and keeps
  `authenticated`, which the console needs (`src/lib/api.ts:716`
  `supabase.rpc('list_payments_needing_attention', { p_limit: limit })`).
  The paired suite `supabase/tests/payment_refund_visibility_test.sql` ran
  green on the clone, CASE 1-9; CASE 8 refuses an admin at AAL1, an
  accountant, a customer and anon, and accepts an admin at AAL2.
- **Inputs.** `p_limit` is clamped `greatest(1, least(coalesce(p_limit, 50), 100))`
  (2179): null gives 50, zero or negative gives 1, above 100 gives 100.
  Totals count every row; only items are limited (suite CASE 8).
- **Predicates against their watchdog rules.** The four lists were compared
  line by line with R14 (685-708), R15 (717-732), R16 (740-755) and R17
  (769-807). The row predicates are the same; the watchdog additionally
  applies `v_excluded` and the per-rule `rule_enabled` switch, the feed does
  neither (D2-1). The R17 lateral join `limit 1` without `order by` is
  deterministic because `payment_records_provider_ref_idx` is unique on
  `(provider, provider_ref) where provider_ref is not null`
  (`20260707121300_payments_and_sync.sql:29-30`).
- **Data.** The feed returns order id and number, amounts, currency, attempt
  count, the `*_safe` error fields and the Moyasar payment id, to an AAL2
  admin only. The probe pins the exact key sets (2773-2790), so a raw payload
  or customer column cannot be added silently.
- **Self-verification, executed.** Lines 185-2811 of this file (everything
  after the pre-image guard, which refuses the post-`20261016120000` state by
  design) were replayed on the clone inside `begin ... rollback`: both
  `$verify$` and `$probe$` passed, which also confirms the money-path hashes
  `12b6816d256c` / `22e2d4293545` (`md5(pg_get_functiondef)`, the basis
  CLAUDE.md §8 records) are still current in the effective chain. Assertion
  strength: the gate check fails on a missing gate (position 0) and on a gate
  placed after the internal call; the `v_keys` checks fail on NULL via
  `is distinct from`; the healthy-row set covers the replaced (`v_ot`),
  refunded (`v_or`, `v_os`) and confirmed/duplicate (`zzprobe_pay_conf`,
  `zzprobe_pay_dup`) cases, so dropping any of R14's or R17's exit clauses
  fails the probe. The retrying list's `attempt_count >= 1` is not asserted by
  the probe (it only checks that two retried refunds are present), but the
  suite's CASE 4 asserts `total = 1` beside a never-tried pending refund
  (`payment_refund_visibility_test.sql:406-411`).
- **Probe side effects.** Header claim (2502-2505): explicit order numbers
  avoid `nextval`. True: `set_order_number` calls `nextval` only when
  `order_number` is null or empty. Sequence-backed columns on the tables the
  probe writes, from `information_schema` on the clone: only
  `order_change_events.id` (default `nextval`) and `order_integrity_runs.id`
  (identity), exactly the two the header names. No trigger function on
  `orders`, `branches`, `order_refunds`, `payment_records` or
  `integration_sync_logs`, nor `order_integrity_watchdog`,
  `operations_health_snapshot_internal` or `operations_alerts_derive`,
  matches `net\.http|pg_notify|dblink`, so nothing leaves the transaction.
  `claim_order_refund` only claims `status = 'pending'` (slice 1 body,
  193-267), and the probe passes every real pending refund as an exclusion
  (2576-2577), so real refunds are not claimed even inside the aborted
  sub-transaction.
- **Money and time (§5.2).** No definition in 1751-2832 computes a price,
  total, discount, loyalty or comp amount; amounts are passed through as
  stored (`numeric`). The three worked orders §5.2 asks for have nothing to
  be recomputed against and are recorded as not applicable rather than
  skipped. Ages use `now()` and `timestamptz`; no Riyadh/UTC date boundary is
  computed here.
- **Comments.** 2137-2138 matches the body (payment card PG-25 predicate,
  `open_unverified_24h`, four new rule codes in the count). The section 5
  header (2149-2150) claims the card and the alert "can never disagree",
  which execution refutes (D2-1).

## Schema state (objects lines 1751-2832 create, alter, drop or grant on)

| Kind     | Name                                                                                      | file:line | Effective                    |
| -------- | ----------------------------------------------------------------------------------------- | --------- | ---------------------------- |
| function | `public.operations_health_snapshot_internal()` (body end)                                 | 984-2130  | no, `20261016120000:1163`    |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated                  | 2132      | no, `20261016120000:2314`    |
| grant    | `operations_health_snapshot_internal()` execute to service_role                           | 2134      | no, `20261016120000:2316`    |
| comment  | `operations_health_snapshot_internal()`                                                   | 2137      | no, `20261016120000:2319`    |
| function | `public.payments_needing_attention_internal(integer)`, SECURITY DEFINER, stable           | 2171      | yes (only definition)        |
| revoke   | `payments_needing_attention_internal(integer)` from public, anon, authenticated           | 2289      | yes                          |
| grant    | `payments_needing_attention_internal(integer)` execute to service_role                    | 2290      | yes                          |
| comment  | `payments_needing_attention_internal(integer)`                                            | 2292      | yes                          |
| function | `public.list_payments_needing_attention(integer)`, SECURITY DEFINER, stable, `is_admin()` | 2295      | yes (only definition)        |
| revoke   | `list_payments_needing_attention(integer)` from public, anon                              | 2309      | yes                          |
| grant    | `list_payments_needing_attention(integer)` execute to authenticated                       | 2310      | yes                          |
| comment  | `list_payments_needing_attention(integer)`                                                | 2312      | yes                          |
| do block | `$verify$` (reads catalog; one `set local role authenticated` call)                       | 2322      | n/a, runs once at apply      |
| do block | `$probe$` (writes fixtures inside an aborted sub-transaction, rollback proven)            | 2524      | n/a, runs once at apply      |

No data survives from lines 1751-2832: the only writes are the probe's
fixtures (2554-2641), aborted by `raise exception 'ROLLBACK_PROBE'` (2792) and
checked absent afterwards (2798-2809); only two sequence values advance.

## Unit verdicts

```
supabase/migrations/20261013120000_payment_refund_visibility.sql	2132	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2134	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2171	findings	D2-1,D2-2
supabase/migrations/20261013120000_payment_refund_visibility.sql	2289	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2290	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2295	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2309	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2310	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2322	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2524	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2554	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2555	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2563	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2570	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2605	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2608	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2612	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2617	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2623	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2632	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2639	clean
supabase/migrations/20261013120000_payment_refund_visibility.sql	2641	clean
```

The 2132 and 2134 grants are correct but superseded (re-issued identically at
`20261016120000:2314-2317`). Slice 1's D1-1, D1-3 and D1-5 already cover the
snapshot body, including its 1751-2130 tail, so they are not repeated here.

## Draft findings

### D2-1 The feed comment says the console card and the watchdog alert "can never disagree", but the feed ignores the watchdog's order exclusions and rule switches

- Severity: low
- Aspect: X17 Documentation truth; X16 Observability and operations
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:2149-2150` (section 5 header comment), `:2185-2276` (`payments_needing_attention_internal`, the four list predicates); against `:685-708`, `:717-732`, `:740-755`, `:769-807` (R14-R17 in `order_integrity_watchdog`, carried byte-identical into the effective `20261016120000_refund_retry_backoff.sql:826-976`)
- Effective: yes (`payments_needing_attention_internal` is defined only in this file; the effective watchdog keeps the same exclusion and switch clauses)
- What is wrong: the comment reads "Each list uses the same predicate as its watchdog rule, so the card and the alert can never disagree about what needs a person". The row predicates do match, but every watchdog rule also requires `o.id <> all (v_excluded)` (706, 730, 753, 805) and is wrapped in `if coalesce((v_rules->>'<RULE>'), 'true') <> 'false'` (685, 717, 740, 769), while the feed applies neither. An order placed on `excluded_order_ids`, or a rule switched off in `order_integrity_config.rule_enabled`, leaves the item on the card with no alert. The feed still listing it is arguably the safer behaviour; the defect is the claim, which a maintainer could rely on to treat the two surfaces as one.
- Evidence: on a clone of `sma_chain_template` (`audit_dbm_36_s2`, inside `begin ... rollback`), one order with one `failed` refund and that order in `excluded_order_ids` until tomorrow: after `order_integrity_watchdog()` the count of `REFUND_FAILED` incidents was `0` while `payments_needing_attention_internal(50)->'failed_refunds'->>'total'` was `1`. With the exclusion removed and `{"REFUND_FAILED": false}` merged into `rule_enabled`: `0` open incidents, feed total `1`. Positive control for the grep: `grep -rn "never disagree" supabase/migrations` finds only this file's line 2150; the same phrase is found in `src/lib/couponsApi.ts:227`, so the search works.
- How to reproduce or confirm: clone the template; in a transaction insert a branch, an `online`/`paid` order with `refund_state 'failed'` and a `failed` `order_refunds` row; set `order_integrity_config.excluded_order_ids` to `[{"order_id": "<id>", "until": "<tomorrow>"}]`; call `public.order_integrity_watchdog()`; compare the `REFUND_FAILED` incident count with the feed's `failed_refunds.total`.
- Impact: small. An operator who excludes an order or disables a rule to quiet the alert still sees the item on the console card, and a maintainer trusting the comment might "fix" a perceived duplicate in one surface only. No money or data effect.
- Confidence: confirmed by execution on the local clone.
- Suggested fix: reword the comment to "the same row predicate; the watchdog additionally honours its exclusions and rule switches, the card does not", or decide deliberately whether the card should honour them.
- Live step implied: none for a comment change; a behaviour change would be a migration apply (§5), payment-adjacent, so check the §6 freeze position.

### D2-2 After the refund back-off, the "retrying refunds" list still does not show when the next attempt is due

- Severity: info
- Aspect: X16 Observability and operations; X03 Payments and refunds
- Where: `supabase/migrations/20261013120000_payment_refund_visibility.sql:2208-2221` (`payments_needing_attention_internal`, `retrying_refunds`); `order_refunds.next_attempt_at` added by `20261016120000_refund_retry_backoff.sql:31-47`
- Effective: yes (the feed is never redefined; `grep -rn "needing_attention\|retrying_refunds"` over the migrations dated after this file prints nothing, while the same pattern finds this file)
- What is wrong: `20261016120000` makes each release set `next_attempt_at = now() + refund_retry_delay(attempt_count)` and makes the claim skip refunds not yet due, so a pending refund can now wait hours by design. The feed's retrying list selects `attempt_count, failure_code, last_error_safe, created_at, updated_at` and not `next_attempt_at`, and the console view has no such field (`grep -n "next_attempt" src/components/admin/view/orders/paymentsAttentionView.ts` prints nothing). A person looking at the card cannot tell a refund that is waiting out its back-off from one that is stuck.
- Evidence: lines 2209-2214 `select r.id, r.order_id, o.order_number, r.amount, r.currency, r.attempt_count, r.failure_code, r.last_error_safe, r.created_at, r.updated_at, r.charge_ref as payment_ref`; `20261016120000_refund_retry_backoff.sql:41` `next_attempt_at = now() + refund_retry_delay(attempt_count)`; `docs/PAYMENTS.md:833` describes the back-off.
- How to reproduce or confirm: read the two files; on a clone, release a pending refund through `finalize_order_refund` and compare the feed item's keys with `order_refunds.next_attempt_at`.
- Impact: none on money; an operator has less to go on when deciding whether a retrying refund needs a hand refund. The comment at 2158-2161 leaves the "stuck after" age to the owner, which is unchanged.
- Confidence: confirmed by reading; whether the console derives the time elsewhere was checked only in `paymentsAttentionView.ts` and `src/lib/api.ts`.
- Suggested fix: add `next_attempt_at` to the retrying list (and its pinned key set) the next time the feed is re-emitted.
- Live step implied: a migration apply and a console deploy (§5); payment-specific, so check the §6 freeze position.
