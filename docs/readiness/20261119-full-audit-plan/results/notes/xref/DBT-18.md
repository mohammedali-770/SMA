# DBT-18 cross-references

For the sql-test map and for later packages.

- `order_integrity_watchdog_test.sql` exercises: `order_integrity_watchdog`,
  `order_integrity_list_incidents`, `order_integrity_incident_timeline`
  (admin and staff tiers only, never a non-staff caller),
  `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`
  (admin only, never denied), `order_integrity_health_summary`, and the
  `cron.job` row `order-integrity-watchdog` (bootstrap stub table).
- `order_integrity_admin_summary` is called by the staff console (`src/`,
  9 references) and by no SQL suite. Its gate is `is_staff()`; it returns
  `order_integrity_health_summary()`. Mutant with the gate removed survives
  every suite that touches integrity.
- R14-R18 (refund and payment rules) are not seeded by the watchdog matrix;
  the suite defers them to `payment_refund_visibility_test.sql` and
  `refund_retry_backoff_test.sql` (DBT-20, DBT-22).
- No suite sets a `rule_enabled` entry to `false` (F-DBT-18-010).
- `order_item_notes_test.sql` reads `prosrc` of `place_order`,
  `compute_order_snapshot`, `insert_order_from_snapshot` and
  `admin_list_orders_with_items` (each has one overload on the template) and
  exercises the trigger `trg_enforce_order_item_note` with direct inserts.
- `order_modifier_contract_test.sql` calls `assert_order_item_modifier_contract`
  directly; the deferred triggers `validate_new_order_item_modifiers_on_item`
  and `_on_modifier` fire only on valid or deleted rows.
- Money-path hash pins (`advisor_fixes_test.sql` CASE 5,
  `cancelled_orders_guard_test.sql` CASE 14, `refund_retry_backoff_test.sql`
  CASE 9 and others) are what catch any edit to `place_order`; they kill a
  note-dropping mutant that `order_item_notes_test.sql` itself lets through.
- `server_input_bounds_test.sql` (DBT-23) fails on an unmutated template clone
  in this environment at line 827 with `could not establish connection` (its
  dblink step), even with `test.dblink_conninfo` set as `run.sh` sets it.
