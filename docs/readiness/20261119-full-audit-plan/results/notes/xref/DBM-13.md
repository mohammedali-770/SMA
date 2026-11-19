# Cross-references from DBM-13

- **Harness stubs hide the MFA gate.** `.github/sql-ci/harness.sql` replaces
  `public.jwt_has_aal2()` with `select true` and `public.current_app_role()`
  with a `test.*` override. Any package that probes `is_admin()` / `is_staff()`
  on a template clone must restore both migration bodies first
  (`20260810142000:23-30`, `20260707120100:27-32`), or every "admin at aal1
  is refused" probe passes for the wrong reason. Suites that do restore the
  helper: `advisor_fixes_test.sql:120-122` and six others (F-DBM-13-006).
- **Modifier rule, card path.** `compute_order_snapshot` (money path, DBM
  package that owns its effective definition) has no group cardinality or
  duplicate check; `assert_order_item_modifier_contract` covers cash only
  (F-DBM-13-001). X02/X03 should treat this as a card-path pricing input gap.
- **Non-MFA predicates.** `is_branch_operator` and `is_call_center` gate six
  SELECT policies and fourteen functions on the final chain, including
  `branch_reference_reveal` (20260917120000). Whoever audits that file should
  weigh the credential reveal against the no-MFA carve-out argued in
  `20260820100500:14-26` (F-DBM-13-004).
- **Availability note setting.** `emit_branch_availability_event` reads
  `current_setting('sma.availability_note', true)`. Every setter found
  (`20260820110500:82,96`, `20260820140000:226,238`, `20260923120000:309,321`)
  uses `set_config(…, true)`, transaction-local, and clears it after the write.
  A setter with `false` would leak a note into later writes on a pooled
  connection; none exists.
- **Unaudited DELETE on availability.** `branch_product_availability_admin_write`
  is `for all`, so an aal2 admin can DELETE a closed row without an event
  (F-DBM-13-003). The same check applies to `branch_modifier_availability` and
  `branch_variant_availability` in DBM-14 and later packages.
- **Stranded predicate.** `orders_stranded_sync_health_idx` (20260810113500:20)
  must match the WHERE of `order_integrity_health_summary`; it does on the
  final chain (20260810113000). A later change to that WHERE needs the index
  changed with it.
- **Stranded alert replacement** is carried into
  `20260914120000_platform_rollup_suppression.sql:273` (F-DBM-13-007).
- **Order notes reach the POS.** `supabase/functions/lazywait-sync/index.ts:340`
  sends `orders.notes` as `order_details`, with a comp label prefixed
  (`_shared/lazywait.ts:934`). The 280-character bound
  (`20260819120000`) is therefore a POS input bound, plus the prefix
  (F-DBM-13-009). EFL packages should check the combined length.
- **Superseded resend and claims** (`20260813143000:10,37,136`) are replaced by
  `20261012120000_cancelled_orders_guard.sql`; ledger row 117 records it
  applied 2026-11-14 (not verified live).
- **Trigger functions with client EXECUTE**: `normalize_known_pos_failure_for_manual_resend`,
  `enforce_customer_manual_resend_limit`, `normalize_manual_pos_sync_notification`
  (F-DBM-13-010). Harmless; for the advisor sweep.
