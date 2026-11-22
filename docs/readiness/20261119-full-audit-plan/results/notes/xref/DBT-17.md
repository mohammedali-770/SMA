# DBT-17 cross-references

Facts that the packages owning these objects need. Each was read from a clone
of `sma_chain_template` with `pg_get_functiondef` or the catalog.

## Suite to object map (the four DBT-17 suites)

| Suite                                       | Objects exercised                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order_confirmation_state_machine_test.sql` | `customer_order_state` (10 args), `customer_pos_resend_eligibility` (9 args, legacy and uncalled), `request_customer_pos_resend`, `claim_lazywait_sync_one`, the refund-enrollment trigger on `orders`, the `refund_state` transition guard, `claim_order_refund(text, uuid[])`, `finalize_order_refund(uuid,text,text,text,text,text)`, unique index on live or succeeded `order_refunds`, grants on the RPCs and on `order_refunds`, and the existence of a policy on it |
| `order_flow_alert_condition_test.sql`       | `operations_alerts_derive` (order_flow arm, mute guard, rollup suppression from 20260914120000), `operations_health_snapshot_internal` (case 9, idle only on a clean DB), `operations_alerts_render_event`, `operations_alerts_outbox_for_event`, inserts into `operations_alert_state`, `operations_alert_events` and `operations_alert_outbox`                                                                                                                      |
| `order_flow_health_card_test.sql`           | `operations_health_snapshot_internal` (order_flow card, `critical_systems`), `operations_health_overall_state` (5-argument and 4-argument overloads)                                                                                                                                                                                                                                                                                                              |
| `order_integrity_stranded_health_test.sql`  | `order_integrity_watchdog`, `order_integrity_runs`, `order_integrity_health_summary`, `operations_health_snapshot_internal` (`attention` entry `ORDER_INTEGRITY_FAILING`), `operations_alerts_derive` (`order_integrity:incidents` and `order_integrity:stranded_orders`)                                                                                                                                                                                           |

Not exercised by these four, though they sit on the paths they cover:
`customer_manual_pos_resend_eligibility` is reached only indirectly, through
`request_customer_pos_resend`, and its budget arm is never reached (see
F-DBT-17-003). The cancelled-order arm of `request_customer_pos_resend` is not
exercised here; `cancelled_orders_guard_test.sql` names the function. The
policy qual of `order_refunds_staff_read` is exercised by no suite that names
`order_refunds` or reads `pg_policies` (see F-DBT-17-001).

## For the DBM and X packages

- `request_customer_pos_resend(uuid)` (effective) calls
  `customer_manual_pos_resend_eligibility` (8 args) and tests
  `if v_elig <> 'eligible'`. The function ends in `else 'eligible'`, so it
  never returns NULL, and the `<>` is safe today. On NULL inputs it falls
  through to `eligible` or `not_applicable`: with `p_sync_state` NULL and cash
  it returned `not_applicable`. `orders.lazywait_sync_state` is NOT NULL,
  default `'pending'`, so a NULL state cannot reach it from a stored row.
- `customer_pos_resend_eligibility` (9 args, from 20260724120000) has no caller
  in `public`, and none in the repository's `*.ts`, `*.tsx` or `*.sql` outside
  its migration and this suite. It is still EXECUTE-granted to
  `authenticated` and `service_role`; `anon` is false. It is a candidate for
  removal (F-DBT-17-004).
- `order_refunds`: `authenticated` holds table-level SELECT; the only policy is
  `order_refunds_staff_read`, `{authenticated}`, SELECT, `is_staff()`. The
  policy alone keeps customers out.
- `operations_health_snapshot_internal` on a clean chain clone, with no cron
  history, reports `overall_state = failing` (observed through the notice of
  health-card case 2). The suites do not assert it. The X package auditing the
  health model should confirm which subsystem drives it on an empty database.
- Order-flow card arithmetic, checked against the effective body: the baseline
  is `avg(c)` over weeks 1 to 8 `where c > 0`; the states are idle when no
  branch is active, idle under 3 samples, idle when the baseline is below 1
  (unreachable, as the suite's comment says), failing at 0 recent, degraded
  below 0.4 of the baseline, healthy otherwise. `v_of_recent` and the weekly
  counts filter on `created_at` only, with no status filter, so cancelled
  orders count toward both. Whether that is intended belongs to the package
  that owns 20260807150000; it is not a finding here.
