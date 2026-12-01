# DBM-12 second read: findings

Second, independent read of package DBM-12 (five migrations, 1,952 lines) against PLAN.md 5.1 and 5.2. Pinned tree: `fe53628`. Current tree compared: `50a2241`.

**Independence note.** I did not open or list `results/`. One shell command of mine (a `grep -rn <migration name> docs ...` meant to find recorded fingerprints) recursed into `docs/readiness/.../results/` and printed about a dozen matching lines from other readers' files before I noticed. They were fragments (a `Where:` line about the `admin_set_order_status` transition table, an `Effective: no` line, a coverage note, a mention of `IntegritySummary.tsx`). None of it was used: every finding below was derived from the migration text and from local execution, and I did not read further. Treat this as a disclosed partial exposure.

**What I executed (local only).** Clones of `sma_chain_template`, dropped afterwards. Evidence quoted per finding. Also done: (a) the header "pure insertion" claims of `20260807150000` and `20260807170000` were re-diffed against `20260723140000:59-863` and `:881-1160` and `20260723090000:1413-1483` (2 changed lines and 122 inserted; 36 inserted; 2 inserted: all as claimed); (b) the recorded `skel` fingerprints in `docs/MIGRATIONS.md` §25 and §26 were recomputed with the §4 definition and match (`f4df8ad27e85`, `0156c74bbf8d`); (c) three worked cancellations were recomputed by hand and run against the file's own `admin_set_order_status` with `is_admin()` stubbed on the clone: earn 50 with balance 30 gives reversed 30, balance 0, shortfall 20; earn 10 and redeem 100 with balance 5 gives 5 reversed, then 0 + 100 = 100, coupon usage 3 to 2 once, and a repeat call is a no-op; (d) the coupon guard was exercised: rename, case-only rename and delete of an order-referenced code raise `23503`, a same-code update and an unused rename pass; (e) all seven objects' grants checked live on the template: `anon` NO on all, `authenticated` YES only on `admin_set_order_status`, `service_role` YES on all.

No critical or high finding. Two medium, three low, two info.

### F-DBM-12-S001 The order-flow card fires a critical `failing` on ordinary quiet hours, and its "quiet hour means idle" guard is unreachable

- Severity: medium
- Aspect: correctness, failure (false alarm on a critical, alert-emitting card), truth of comments, tests
- Where: `supabase/migrations/20260807150000_order_flow_health_card.sql:755-781` (`public.operations_health_snapshot_internal`, baseline subquery `where c > 0` and the state `case`); false comments at `:38-45`, `:774-776`; consumer `supabase/migrations/20260807170000_order_flow_alert_condition.sql:243-259` (`public.operations_alerts_derive`, arm `order_flow`)
- Effective: yes (same text in the last definition, `supabase/migrations/20261016120000_refund_retry_backoff.sql:1887-1910`, and in `sma_chain_template`)
- What is wrong: the baseline averages only the weeks whose same-clock window had at least one order (`where c > 0`), and needs only 3 such weeks of the last 8. So any window where orders are merely occasional (3 of 8 prior weeks had one order, five had none) yields `baseline_samples = 3` and `baseline = 1.00`. The arm `coalesce(v_of_baseline,0) < 1 then 'idle'` ("History says this hour is normally quiet anyway") can never be true once the sample arm has passed, because every counted sample is at least 1. With `v_of_recent = 0` the card then reads `failing`, which `operations_alerts_derive` turns into a critical `order_flow:health` / `flow_stopped` alert and which also drives `overall_state` to `failing`. Zero orders in an hour in which five of the last eight weeks also had zero orders is a normal reading, not an outage. The header (`:38-45`) and the in-code comment (`:774`) both say the card stays quiet when history says the hour is normally quiet; that is false. The repository's own test comment (`supabase/tests/order_flow_health_card_test.sql:216-226`) already records that this arm is unreachable, but states only the dead code consequence and neither the migration nor any test records the false-alarm consequence.
- Evidence: `:755-768` `select avg(c)::numeric, count(*)::integer into v_of_baseline, v_of_samples from (...) s where c > 0;` then `:774` `when coalesce(v_of_samples,0) < v_of_min_samples then 'idle'`, `:776` `when coalesce(v_of_baseline,0) < 1 then 'idle'`, `:778` `when v_of_recent = 0 then 'failing'`. Executed on a clone with three orders placed 30 minutes before the same instant on weeks 1, 2 and 3 back and nothing in the last hour: the `order_flow` system returned `state: failing`, `baseline_orders: 1.00`, `baseline_samples: 3`, `orders_in_window: 0`, `open_branches: 2`. Feeding that card into `operations_alerts_derive` returned `fingerprint order_flow:health`, `severity critical`, `condition_code flow_stopped`. Probability under a plain Poisson model with mean lambda orders per 60-minute window (probability that the current hour is empty times the probability that at least 3 of 8 prior weeks were non-empty, computed with `math.comb`): lambda 0.3 gives 0.26, 0.5 gives 0.41, 1 gives 0.36, 2 gives 0.14, 3 gives 0.05, 5 gives 0.007. The card is evaluated every five minutes on overlapping windows, so a false state persists and re-fires. `branches` has no opening-hours column (checked on the chain), so `open_branches` is only `is_active`.
- How to reproduce or confirm: clone the template, `set local session_replication_role = replica`, insert three `public.orders` rows (`order_number, branch_id, order_type, subtotal, total, created_at`) with `created_at = now() - make_interval(weeks => w) - interval '30 minutes'` for w in 1..3, then `select e->>'state', e->'details' from jsonb_array_elements(public.operations_health_snapshot_internal()->'systems') e where e->>'id'='order_flow';`
- Impact: while volume is low (the product has had tens of orders, not thousands), the console shows a critical `failing` platform state and an open critical alert on the platform's own health during ordinary lulls; with external email dispatch enabled (`20260903120000`) that becomes mail. The documented consequence of such a monitor is that responders learn to ignore it, which defeats the card's purpose. The mute override exists but silences the card entirely.
- Confidence: confirmed (executed locally; the arithmetic follows from the code)
- Suggested fix: direction only. Decide the quiet-hour test on the full 8-week series (include zero weeks, or require the median or a minimum expected count before `failing`), set `failing` only when the expected count makes zero improbable, and correct the header and in-code comment; add a test with a sparse history that expects `idle`.
- Live step implied: a new migration redefining `operations_health_snapshot_internal` (the latest definition is `20261016120000`), owner-approved apply; no deploy.
- Fixed since the pinned commit: no (`supabase/migrations/20261016120000_refund_retry_backoff.sql:1887-1910` is unchanged logic)

### F-DBM-12-S002 Stranded-order health counts handled orders that have no way out, so the platform can stay `failing` indefinitely

- Severity: medium
- Aspect: correctness, state machine (state with no exit), failure
- Where: `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:114-123` (`public.order_integrity_health_summary`, the `from public.orders where status <> 'cancelled' and lazywait_sync_state in ('blocked','dead_letter') ...` count) and `:128-136` (any `v_stranded > 0` is `failing`)
- Effective: yes (not redefined since; the function body in `sma_chain_template` has the same predicate)
- What is wrong: the only exclusion is `status <> 'cancelled'`. An order that is `blocked` or `dead_letter` but which staff handled by hand (preparing, ready, out for delivery, delivered) still counts as stranded and keeps `overall_state` at `failing`. Its exits are: cancel it (impossible once `delivered`, the transition table has `delivered -> false`), requeue it (`requeue_lazywait_order` refuses any order whose status is not `received`, in the current definition), or rewrite `lazywait_sync_state` by direct SQL. The worker only claims `pending`, `failed`, `syncing`, so `blocked`/`dead_letter` are terminal for it. The header (`:1-15`) describes the target case as orders "stuck for weeks" and `docs/INCIDENT_RESPONSE.md:73` records the 2026-08-10 stranded-order incident as recovered in two hours (the mechanism is not stated there); the only in-database recovery I found, requeue, works only while the order is still `received`.
- Evidence: `:121-123` `where status <> 'cancelled' and lazywait_sync_state in ('blocked', 'dead_letter') and sync_blocked_reason is distinct from 'delivery_schema_unconfirmed';` and `:131-136` `or v_open_crit > 0 or v_stranded > 0 then 'failing'`. Executed on a clone: one `delivered` order with `lazywait_sync_state = 'blocked'`, `sync_blocked_reason = 'missing_branch_mapping'`, created 30 days earlier, gave `stranded_order_count = 1` with `oldest_stranded_order_at` 30 days back. `requeue_lazywait_order` (live definition) contains `if v_order.status <> 'received' then raise exception 'order_in_progress: ...'`; `admin_set_order_status` has `when 'delivered' then false`.
- How to reproduce or confirm: on a clone with `session_replication_role = replica`, insert an order `status 'delivered'`, `lazywait_sync_state 'blocked'`, `sync_blocked_reason 'missing_branch_mapping'`, then `select public.order_integrity_health_summary()->>'stranded_order_count';`
- Impact: after one POS-mapping or POS outage incident in which staff completed the order manually, the order-integrity card, the critical order-integrity alert and the platform state stay red until someone edits a table by hand, and a permanently red platform state hides the next real incident. The exclusion for `delivery_schema_unconfirmed` is a related blind spot: that gate was retired on 2026-08-27 (`20260827120000` header and the "Retired gate" comment in `lazywait_requeue_eligibility`), so it now hides only the four legacy rows, and nothing re-flags them. I did not verify the live row population.
- Confidence: likely (the count and the lack of in-database exits are confirmed; whether operators have an out-of-band SQL runbook is unknown)
- Suggested fix: direction only. Bound the stranded predicate to orders still awaiting kitchen action (for example `status in ('received','preparing')` or an age cap), or add an explicit, audited "handled manually" disposition that removes an order from the count.
- Live step implied: a new migration redefining `order_integrity_health_summary`, owner-approved apply; the matching index `orders_stranded_sync_health_idx` (from `20260810113500`) uses the same predicate and would be reviewed with it.
- Fixed since the pinned commit: no (`supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:121-123` is still the last definition; the current tree's later files reference the predicate but do not change it)

### F-DBM-12-S003 An `unavailable` order-flow card raises an alert but is missing from the console's attention list

- Severity: low
- Aspect: correctness, failure visibility, consistency
- Where: `supabase/migrations/20260807150000_order_flow_health_card.sql:995-1000` (attention item only for `failing` and `degraded`) against `supabase/migrations/20260807170000_order_flow_alert_condition.sql:243-251` (alert also for `unavailable`)
- Effective: yes (`supabase/migrations/20261016120000_refund_retry_backoff.sql:2257` keeps `v_of_state in ('failing','degraded')`)
- What is wrong: when the order-flow block errors (`exception when others` sets `v_of_state := 'unavailable'`), the snapshot reports the system as `unavailable` and `overall_state` becomes `degraded`, and the alerts engine opens a warning `order_flow:health` / `unavailable`; but no entry is added to `attention`. The other cards use `not in ('healthy','idle')` (for example `:931`, `:937`, `:947`), so they do list `unavailable`. The failure the card exists to catch (silent loss of order monitoring) is therefore invisible in the attention list while the card is broken.
- Evidence: `:995` `(case when v_of_state in ('failing','degraded') then jsonb_build_object(`; `:931` `(case when v_lazywait_state not in ('healthy','idle') then ...`. Alert side `:243` `if v_state in ('failing', 'degraded', 'unavailable') then`. Derive run on a synthetic snapshot returned the `unavailable` arm as designed.
- How to reproduce or confirm: read the two `case` heads side by side; to force the state, make the `orders` select in the block raise on a clone and read `attention` from the snapshot.
- Impact: console operators see a degraded platform without an attention line naming the order-flow card; the alert inbox does show it. Small.
- Confidence: confirmed (by reading; not forced at runtime)
- Suggested fix: direction only. Use the same `not in ('healthy','idle')` test as the neighbouring cards.
- Live step implied: next snapshot redefinition, owner-approved apply.
- Fixed since the pinned commit: no (`supabase/migrations/20261016120000_refund_retry_backoff.sql:2257`)

### F-DBM-12-S004 `admin_set_order_status`'s transition guard passes a NULL status, and only a NOT NULL constraint stops it

- Severity: low
- Aspect: inputs (null), correctness
- Where: `supabase/migrations/20260810100000_order_status_cancellation_integrity.sql:58-71` (`public.admin_set_order_status`); same code in the latest definition `supabase/migrations/20261019120000_loyalty_points_reservation.sql:1124-1136`
- Effective: yes (the same pattern is in the effective definition; the file itself is superseded)
- What is wrong: with `p_status` NULL, `v_allowed := case v_order.status when 'received' then p_status in (...) ... end` is NULL, and `if not v_allowed then raise ...` does not raise (NOT NULL is NULL, treated as false). Execution continues, the cancellation and delivery branches are skipped (NULL comparisons), and the final `update public.orders set status = p_status` is rejected only by the column's NOT NULL constraint with `23502` instead of the documented `22023`.
- Evidence: executed on a clone with the same `case` and `if`: `v_allowed is null: t`, `(not v_allowed) is null: t`, then `NOT REFUSED - proceeds to update`, then `update error: 23502 null value in column "status" of relation "orders" violates not-null constraint`. `orders.status` is `attnotnull = t`. The paired suite `supabase/tests/order_cancellation_integrity_test.sql` asserts `22023` for received to ready and delivered to cancelled but has no NULL case (searched: no `null` status call).
- How to reproduce or confirm: a clone, an `received` order, and the snippet above; or call the RPC as an AAL2 admin with `{"p_status": null}`.
- Impact: none today (the transaction aborts and nothing is written). It is a check that would silently stop checking if the column were ever made nullable or a future branch ran before the final update.
- Confidence: confirmed
- Suggested fix: direction only. Use `if v_allowed is not true`, or reject a NULL `p_status` at the top.
- Live step implied: next redefinition of the function; no standalone apply needed.
- Fixed since the pinned commit: no

### F-DBM-12-S005 The server transition table ignores `order_type`, so a pickup order can be moved to `out_for_delivery`

- Severity: low
- Aspect: state machine, correctness
- Where: `supabase/migrations/20260810100000_order_status_cancellation_integrity.sql:58-66`; mirrored in `src/context/AppContext.tsx:256-263`; latest definition `supabase/migrations/20261019120000_loyalty_points_reservation.sql:1124-1133`
- Effective: yes
- What is wrong: `ready -> out_for_delivery` is allowed for every order. Nothing reads `v_order.order_type`, so an admin can move a pickup order to `out_for_delivery`. `supabase/functions/push-dispatch/index.ts:99` has an `out_for_delivery` message that is not order-type aware (CLAUDE.md section 7 records only `ready` as order-type aware), so a pickup customer would be told the order is on the way. Whether the console UI offers the action for pickup orders was not checked.
- Evidence: the `case` at `:58-66` has no `order_type` condition; `push-dispatch/index.ts:79,99` lists `out_for_delivery` among the statuses it messages.
- How to reproduce or confirm: call the RPC as an AAL2 admin on a ready pickup order with `out_for_delivery`; read the push body selected for that status.
- Impact: a wrong customer notification and a wrong state for a pickup order after a staff mistake; no money or data effect.
- Confidence: likely (UI exposure and the push body for pickup were not executed)
- Suggested fix: direction only. Add an order-type rule to the guard (pickup may not enter `out_for_delivery`).
- Live step implied: next redefinition of the function.
- Fixed since the pinned commit: no

### F-DBM-12-S006 The four-argument `operations_health_overall_state` overload is now dead code

- Severity: info
- Aspect: dead and duplicate code
- Where: the four-argument function from `20260722100000` is kept by `supabase/migrations/20260807150000_order_flow_health_card.sql:17-20,113-114`
- Effective: yes (the object exists in `sma_chain_template`)
- What is wrong: every snapshot definition from `20260807150000` onward calls the five-argument form (for example `20261016120000_refund_retry_backoff.sql:2287`); no TypeScript caller exists (searched `.ts`/`.tsx`; the search was validated by finding the five-argument SQL callers). A future caller that picks the four-argument form would silently ignore `order_flow`.
- Evidence: callers listed by `grep -rn operations_health_overall_state` over the current tree: only the snapshot definitions, all five-argument; function present with the four-text signature on the template.
- How to reproduce or confirm: the grep above plus `select oid::regprocedure from pg_proc where proname='operations_health_overall_state'`.
- Impact: none now.
- Confidence: confirmed
- Suggested fix: direction only. Drop it in a later cleanup or document it as retained.
- Live step implied: a drop would be a Production schema write needing approval; nothing urgent.
- Fixed since the pinned commit: no

### F-DBM-12-S007 The coupon identity guard scans `orders` unindexed and does not cover `TRUNCATE`

- Severity: info
- Aspect: concurrency/performance, comments truth
- Where: `supabase/migrations/20260810100500_coupon_code_identity_guard.sql:25-30,51-54` (`public.guard_used_coupon_identity`)
- Effective: yes
- What is wrong: the guard evaluates `upper(btrim(o.coupon_code)) = upper(btrim(old.code))` over `public.orders`. There is no index on `orders.coupon_code` and the expression defeats one, so each `UPDATE ... SET code = ...` (the trigger fires whenever `code` is in the SET list, even if unchanged) and each delete does a sequential scan of `orders`. `TRUNCATE public.coupons` is not a row trigger and is not guarded; the comment says the row "may not be deleted". Grants after `20260919120000` leave `TRUNCATE` to the service role only, which limits that to a privileged caller.
- Evidence: `pg_indexes` for `orders` shows no coupon index; executed on a clone, `truncate public.coupons` succeeded while an order referenced a coupon, and rename and delete raised `23503`.
- How to reproduce or confirm: `select indexdef from pg_indexes where tablename='orders' and indexdef ilike '%coupon%';` (no rows); the truncate test above.
- Impact: negligible at current order counts; grows with the table. The guard holds for every row-level path.
- Confidence: confirmed
- Suggested fix: direction only. An index on `upper(btrim(coupon_code))` if the order table grows; document that `TRUNCATE` is outside the guard.
- Live step implied: an index creation would be a Production schema write.
- Fixed since the pinned commit: no (no later coupon_code index in the current tree, searched `create index ... coupon_code`)
