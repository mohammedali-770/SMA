# DBM-12 findings

Package: five migrations, 1,952 lines, each read in full from line 1 to the
last from the pinned working copy:

- `20260807150000_order_flow_health_card.sql` (1-260, 261-560, 561-820, 821-1062)
- `20260807170000_order_flow_alert_condition.sql` (1-260, 261-504)
- `20260810100000_order_status_cancellation_integrity.sql` (1-156)
- `20260810100500_coupon_code_identity_guard.sql` (1-57)
- `20260810113000_order_integrity_stranded_orders_health.sql` (1-173)

Executed on local clones of `sma_chain_template` only: `audit_dbm_12_1` for
catalog reads and probes (every probe inside a transaction that was rolled
back), and `audit_dbm_12_2` to `_6` for one paired suite each. All clones were
dropped afterwards. Paired suites run, all exit 0:
`order_flow_health_card_test`, `order_flow_alert_condition_test`,
`order_cancellation_integrity_test`, `coupon_code_identity_guard_test`,
`order_integrity_stranded_health_test`.

No critical or high findings.

Effective definitions, decided by grepping all of `supabase/migrations/` for
`function public.<name>(` (the pattern found each file's own definition first,
as a known positive) and then comparing `md5(prosrc)` on the clone with the body
between the `$$` delimiters in the file: `operations_health_overall_state` (5
arguments), `guard_used_coupon_identity` and `order_integrity_health_summary`
are effective here and byte-identical (`be06761d28b0`, `d41c74853c4d`,
`e3364d882410`). `operations_health_snapshot_internal` is effective in
`20261016120000`, `operations_alerts_derive` in `20260914120000`,
`operations_alerts_render_event` in `20261003120000` and
`admin_set_order_status` in `20260918120000`. Full table in
`results/notes/schema-state/DBM-12.md`.

Money path (§5.2): no definition here prices an order. `admin_set_order_status`
moves loyalty points and coupon usage on cancellation; its three worked
cancellations are recorded with their arithmetic in the schema-state note.

### F-DBM-12-001 The order-flow baseline drops zero-order weeks, so it can never read below 1 and the card reports a critical "orders stopped" for any sparse hour

- Severity: medium
- Aspect: correctness, observability, truth of comments
- Where: supabase/migrations/20260807150000_order_flow_health_card.sql:755-781 (`public.operations_health_snapshot_internal`, order-flow block), header claim at :38-41; effective copy supabase/migrations/20261016120000_refund_retry_backoff.sql:1886-1911; alert mapping supabase/migrations/20260807170000_order_flow_alert_condition.sql:243-259 (kept in the effective `operations_alerts_derive`, 20260914120000)
- Effective: yes (the effective snapshot in 20261016120000 carries the same `where c > 0` filter and the same state ladder)
- What is wrong: each of the 8 weekly samples is kept only `where c > 0` (:771), so the baseline is the mean of positive integers and is always at least 1 once any sample exists. The arm `when coalesce(v_of_baseline,0) < 1 then 'idle'` (:777) is unreachable, and the header's promise that the card reports `idle` "when history says the hour is normally quiet anyway" (:39-41) is false. The real behaviour: if any 3 of the last 8 same-hour windows saw at least one order, and the current window has none, the card reads `failing`. That is a critical `order_flow:health` / `flow_stopped` alert, and it turns platform `overall_state` to `failing`, because `order_flow` is in the critical set (:1031). A window with a true rate of 3 orders in 8 weeks (0.375 per hour) is empty about 69% of the time (e^-0.375), so at low volume this fires in most quiet hours. The paired suite already records that the `< 1` arm is dead (supabase/tests/order_flow_health_card_test.sql:222-227: "Harmless dead code"). It does not record that the same filter is what makes sparse hours fire.
- Evidence: on `audit_dbm_12_1`, inside a rolled-back transaction, three orders were inserted at now() minus 1, 2 and 3 weeks minus 30 minutes, and none in the last hour. The effective snapshot returned the order_flow card `state = failing`, `baseline_orders = 1.00`, `baseline_samples = 3`, `orders_in_window = 0`, and `overall_state = failing`. The effective `operations_alerts_derive(snapshot, '{}')` returned `order_flow:health | critical | flow_stopped`. The probe script was kept in the session scratchpad and is not committed.
- How to reproduce or confirm: clone `sma_chain_template`, insert three orders as above (session_replication_role replica for the fixture only), then select the `order_flow` element of `operations_health_snapshot_internal()->'systems'`.
- Impact: operators and, once email dispatch is on, responders get critical "order flow stopped" alerts in normal quiet hours (late night, early afternoon) at the current low volume. The platform reads `failing` during those hours, which teaches people to ignore the card that is meant to catch a real checkout outage. The header names that exact failure mode (:43-44).
- Confidence: confirmed (executed against the effective definition).
- Suggested fix: count zero-order weeks as samples (the mean of all 8 windows), and gate on a minimum number of trading weeks separately. Or require an expected count high enough that zero is improbable, for example a Poisson lower bound, before calling `failing`. Correct the header comment either way.
- Live step implied: a migration apply redefining `operations_health_snapshot_internal`.

### F-DBM-12-002 A completed order whose POS sync is blocked keeps Order Integrity failing for ever, and the only exits are a POS resend or direct SQL

- Severity: medium
- Aspect: correctness, observability, state machines
- Where: supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:114-123 and :135 (`public.order_integrity_health_summary`)
- Effective: yes (no definition after this file; `md5(prosrc)` on the clone `e3364d882410` equals the file body)
- What is wrong: the stranded count takes every order with `status <> 'cancelled'` and `lazywait_sync_state in ('blocked','dead_letter')`, apart from `delivery_schema_unconfirmed` (:121-123). A positive count forces `failing` (:135). That includes `delivered` orders. If a ticket was keyed into the POS by hand during an outage (for example `auth_invalid_key`) and the order was then delivered, it stays stranded permanently. `delivered` is terminal (`admin_set_order_status` refuses delivered to cancelled), and the order cannot leave `blocked` without a write. The `public` functions that move sync state are `requeue_lazywait_order` and `request_customer_pos_resend`, both of which send the order to the POS again. No function name in `public` suggests a "mark handled" path. The name search did find the known positives `requeue_lazywait_order`, `record_lazywait_sync` and `reap_stale_lazywait_syncs`.
- Evidence: on `audit_dbm_12_1` (rolled back), one order with `status = 'delivered'`, `lazywait_sync_state = 'blocked'`, `sync_blocked_reason = 'auth_invalid_key'` gave `stranded_order_count = 1`, `overall_state = failing`.
- How to reproduce or confirm: insert such an order on a clone, call `order_integrity_health_summary()`. To settle the "no exit" half, read the console's order and POS actions (package for `src/components/admin`) and the remaining `public` functions that write `lazywait_sync_state`.
- Impact: after any POS outage that staff work around by hand, the Order Integrity card, the platform rollup and the critical alert stay red until someone either re-sends the order to the kitchen or edits the row in SQL. Re-sending prints a real ticket for food already served (CLAUDE.md §8 records this risk for the four parked delivery orders). Leaving it red hides the next real stranded order behind a permanent alarm.
- Confidence: likely. The executed part is confirmed. That no console path exists is inferred from the function names and not proven.
- Suggested fix: count only orders that can still be fulfilled (exclude `delivered`, or orders older than a cut-off), or add an audited admin "resolved manually" transition that moves the row to `skipped` with a reason.
- Live step implied: a migration apply; possibly a console change.

### F-DBM-12-003 The server transition table ignores order type: a pickup order can be set "out for delivery" and a delivery order can skip it

- Severity: low
- Aspect: correctness, state machines, notifications
- Where: supabase/migrations/20260810100000_order_status_cancellation_integrity.sql:58-66 (`public.admin_set_order_status`); identical in the effective definition supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:601 onward; client mirror src/context/AppContext.tsx:256-262
- Effective: yes (the effective body read from the clone carries the same `case v_order.status` ladder)
- What is wrong: `ready` may move to `out_for_delivery` or `delivered` whatever `orders.order_type` is. A pickup order can therefore be marked `out_for_delivery`, which `push-dispatch` announces to the customer as "Your order is out for delivery." / «طلبك في الطريق إليك.» (supabase/functions/push-dispatch/index.ts:99-101). A delivery order can go `ready` to `delivered` and never send the departure message. The comment calls the database "the authority" (:56-57), but it does not enforce the fulfilment-specific path.
- Evidence: on `audit_dbm_12_1` (rolled back), as an AAL2 admin, the effective `admin_set_order_status` moved a pickup order `ready → out_for_delivery` and a delivery order `ready → delivered`. Both calls succeeded, and the rows read back `pickup | out_for_delivery` and `delivery | delivered`.
- How to reproduce or confirm: insert a pickup and a delivery order at `ready` on a clone, set `request.jwt.claims` to an AAL2 admin, `set local role authenticated`, and call the function for each.
- Impact: an admin mis-click sends a pickup customer a false "on the way" push, and delivery customers can miss the departure notice. It needs an admin at AAL2, and nothing financial moves.
- Confidence: confirmed (executed).
- Suggested fix: make the `ready` arm depend on `order_type` (pickup: `delivered` or `cancelled`; delivery: `out_for_delivery` or `cancelled`) on the server and in `ORDER_STATUS_TRANSITIONS`.
- Live step implied: a migration apply and a web deploy.

### F-DBM-12-004 The whitespace trim set `E' \t\n\r\f\v'` strips the letter v, not a vertical tab

- Severity: info
- Aspect: correctness, truth of comments
- Where: supabase/migrations/20260807150000_order_flow_health_card.sql:453, :459 (payment card `merchant_id` and secret key) and :629-630 (email card `host`, `from_email`), in `public.operations_health_snapshot_internal`
- Effective: yes for the email card (supabase/migrations/20261016120000_refund_retry_backoff.sql:1761-1762 carries the same set); no for the payment card, whose `configured` test was replaced by the Moyasar resolver mirror in 20261003120000
- What is wrong: PostgreSQL has no `\v` escape, so `\v` yields the letter `v`, the same defect F-DBM-11-001 records for a different function. Here it only affects whether a configuration value made entirely of whitespace and the letter v counts as present.
- Evidence: on `audit_dbm_12_1`, `select btrim('vav', E' \t\n\r\f\v')` returned `a`.
- How to reproduce or confirm: run that select on any PostgreSQL.
- Impact: none in practice. An SMTP host or sender of only `v` characters would read `not_configured` on the card. The comment's "whitespace-only" mirror of the runtime trim (:446-449) is slightly wrong.
- Confidence: confirmed.
- Suggested fix: use `E' \t\n\r\f\x0B'` the next time the snapshot is redefined.
- Live step implied: none on its own.

### F-DBM-12-005 This definition of the alert derivation reported one order-flow failure twice at critical

- Severity: info
- Aspect: observability, dead and duplicate code
- Where: supabase/migrations/20260807170000_order_flow_alert_condition.sql:106-116 (`platform:health`) together with :243-259 (`order_flow:health`), `public.operations_alerts_derive`
- Effective: no (superseded by supabase/migrations/20260914120000_platform_rollup_suppression.sql, which suppresses the rollup when every subsystem driving `overall_state` already reports it at critical; on the clone the F-DBM-12-001 probe returned only `order_flow:health`)
- What is wrong: `order_flow = failing` made `overall_state = failing` (20260807150000:1031), so this body emitted both `platform:health` (critical) and `order_flow:health` (critical) for one cause. The header's "no other subsystem's conditions … change" (:55-57) was true line by line but not in effect.
- Evidence: the two arms quoted above. The effective fix is described at 20260914120000:7-12.
- How to reproduce or confirm: apply this file's derive body on a clone and repeat the F-DBM-12-001 probe.
- Impact: duplicate critical inbox entries while this body was live. Already corrected.
- Confidence: confirmed by reading; the superseding file's own test exercises the fix (`platform_rollup_suppression_test`, not run in this package).
- Suggested fix: none needed.
- Live step implied: none.

### F-DBM-12-006 The four-argument operations_health_overall_state overload is kept for "existing callers" but no effective function calls it

- Severity: info
- Aspect: dead and duplicate code
- Where: supabase/migrations/20260807150000_order_flow_health_card.sql:16-19 and :114-115 (the claim); the overload is supabase/migrations/20260722100000_operations_health_center.sql:18
- Effective: yes (both overloads exist on the clone; the effective snapshot calls the 5-argument form at 20261016120000:2287)
- What is wrong: every later snapshot (20260820150000, 20260820160000, 20260925120000, 20261003120000, 20261013120000, 20261016120000) calls the 5-argument overload. The only remaining caller of the 4-argument one is `supabase/tests/operations_health_center_test.sql:19-63`. It is a second copy of the precedence rule that can drift from the first.
- Evidence: `grep -rn "operations_health_overall_state" --include=*.sql --include=*.ts --include=*.tsx .`, which finds the definitions, the calls listed above and the test.
- How to reproduce or confirm: run the grep above.
- Impact: none at run time. It is maintenance surface only.
- Confidence: confirmed for repository callers. Whether any live caller outside the repository exists is unknown (EXECUTE is `service_role` only, so it would have to be server code).
- Suggested fix: drop the 4-argument overload and retarget the test, in a later migration.
- Live step implied: a migration apply, if pursued.

## Reconciliation

Reconciler checked every finding against the code in the pinned tree and the
current tree (`50a2241`), and re-ran probes on a throwaway clone of
`sma_chain_template` (dropped afterwards). The second reader disclosed seeing
about a dozen fragments of other readers' output; every second-read finding
below was re-verified against code rather than accepted. No critical or high
finding exists in either read. No severity changed. No first-read finding was
refuted.

| id                                             | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-12-001 / F-DBM-12-S001                   | both    | confirmed | Both medium, same effect. `where c > 0` at 20260807150000:768 and the identical filter at 20261016120000:1899 (latest definition, no later one); `< 1 then 'idle'` at :1907 is unreachable; `v_of_recent = 0 then 'failing'` at :1909; min samples 3 at :1259. Current tree unchanged.                                              |
| F-DBM-12-002 / F-DBM-12-S002                   | both    | confirmed | Both medium. Predicate `status <> 'cancelled' and lazywait_sync_state in ('blocked','dead_letter')` at 20260810113000:121-123, `v_stranded > 0 then 'failing'` at :135; no later redefinition. See the exit-path note below. Current tree unchanged.                                                                                |
| F-DBM-12-003 / F-DBM-12-S005                   | both    | confirmed | Both low. `when 'ready' then p_status in ('out_for_delivery','delivered','cancelled')` with no `order_type` read, in 20260810100000:58-66 and in the latest definition 20261019120000:1124-1133; client mirror `src/context/AppContext.tsx:257-264`. Current `push-dispatch` still has order-blind `out_for_delivery` copy (:128). |
| F-DBM-12-004                                   | first   | confirmed | Clone: `select btrim('vav', E' \t\n\r\f\v')` returned `a`. Info. Effective only for the email card in 20261016120000; the payment-card use was replaced in 20261003120000.                                                                                                                                                         |
| F-DBM-12-005                                   | first   | confirmed | Original derive emitted `platform:health` (20260807170000:106-116) and `order_flow:health` (:243-252) for one cause. Superseded by 20260914120000 (header :1-12). Info, not effective. Fixed since the pinned commit: yes, already inside the pinned tree.                                                                          |
| F-DBM-12-006 / F-DBM-12-S006                   | both    | confirmed | Both info. Clone has both overloads (4 and 5 arguments). Callers of the 4-argument form are only superseded historical snapshot bodies (20260722100000:789, 20260723090000:770, 20260723140000:839) and the health-center test.                                                                                                   |
| F-DBM-12-S003                                  | second  | confirmed | Low. Attention item gated `v_of_state in ('failing','degraded')` (20260807150000:995; 20261016120000:2257) while neighbours use `not in ('healthy','idle')` (20261016120000:2193, :2199, :2209). The alert arm in the effective `operations_alerts_derive_pre_stranded` does include `unavailable`. Current tree unchanged.      |
| F-DBM-12-S004                                  | second  | confirmed | Low. `v_allowed := case v_order.status ... p_status in (...)` is NULL for a NULL `p_status` (20261019120000:1124-1133), `if not v_allowed` does not raise; `orders.status` is `attnotnull = t` on the clone, so only the NOT NULL constraint stops it. Current tree unchanged. Not executed by this reconciler (read plus catalog). |
| F-DBM-12-S007                                  | second  | confirmed | Info. Trigger is `before update of code or delete ... for each row` (20260810100500:51-54), so TRUNCATE is outside it. On the clone, with an order referencing the coupon, `delete` raised `23503` and `truncate public.coupons` succeeded (rolled back). No `coupon_code` index exists in the chain or the current tree.         |

Second-read findings the first read lacked, which stand under their own ids:
**F-DBM-12-S003** (low), **F-DBM-12-S004** (low) and **F-DBM-12-S007** (info).
First-read findings the second lacked: **F-DBM-12-004** (info) and
**F-DBM-12-005** (info, already fixed), both confirmed.

Exit-path note on F-DBM-12-002 (a disagreement between the reads). The first
read says the only exits are a POS resend or direct SQL; the second says
`requeue_lazywait_order` refuses any order that has left `received`. Both are
right for their tree. In the pinned tree there is no `order_in_progress` guard
(search of `supabase/migrations/` finds none), so a stranded `delivered` order
could be re-sent, which prints a real ticket for food already served. In the
current tree `20261022120000_pos_resend_refund_guards.sql:452-453` (admin
requeue) and :367 (customer resend) refuse any status other than `received`,
so a stranded order that has moved on now has no function exit at all. The
finding is therefore not fixed and is slightly stronger at the current tip.

What the disagreements say about the package: there are none on substance. The
two reads agree on severity and effect for all four shared findings, and the
differences are in the margins (the second read's NULL-guard, attention-list
and TRUNCATE observations; the first read's `\v` and superseded-duplicate
observations). The package's real defect is one design choice: the order-flow
card and the order-integrity card both turn a plausible quiet or handled
situation into a critical `failing`, with no exit that does not need direct SQL.
Both defects are still present at the current tip. The two unique-to-one low
and info items are small hardening points that nothing in the pinned or
current tree depends on.
