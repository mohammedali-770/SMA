# Cross-references: DBT-16

- `operations_health_center_test.sql` and `order_flow_health_card_test.sql:134`
  are the only callers of the dead four-argument
  `operations_health_overall_state` (F-DBM-07-005). Dropping it needs both
  suites edited in the same change (F-DBT-16-003).
- The email card's `E' \t\n\r\f\v'` trim (F-DBM-32-005) has no test that
  reaches it; the SMTP whitespace case uses spaces only (F-DBT-16-002).
- `is_admin()` / `is_staff()` AAL2 wiring: the structural checks in
  `ops_roles_test.sql:49-70` and `staff_mfa_aal2_test.sql:36-40` are
  comment-satisfiable; the behavioural guards that actually kill a mutant are
  `customer_push_device_counts`, `payment_refund_visibility`,
  `server_input_bounds` (is_admin) and `admin_lazywait_sync_monitor`,
  `admin_loyalty_stats`, `advisor_fixes`, `rls_initplan_live_board_order_year`
  (is_staff). Quarantining any of those weakens the AAL2 guard (F-DBT-16-004).
- `emit_ops_change_event` has eight callers; only three are exercised by any
  suite. The modifier and variant availability triggers and the three
  `delivery_request` RPCs are for the packages holding
  `branch_delivery_requests_test.sql` and the variant/modifier suites
  (F-DBT-16-005).
- Cancellation of an order holding `earn_pending` is covered by
  `loyalty_earn_on_settlement_test.sql` CASE 7, not by
  `order_cancellation_integrity_test.sql`, which models the legacy credited
  `earn` shape (F-DBT-16-006).
