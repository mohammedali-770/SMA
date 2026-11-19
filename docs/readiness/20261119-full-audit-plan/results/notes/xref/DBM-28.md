# Cross-references: DBM-28

- `place_order` and `compute_order_snapshot`: last defined in
  `20260924120000_place_order_variant_availability.sql`. Later files
  `20261003120000`, `20261013120000`, `20261016120000` assert the hash pair
  `12b6816d256c` / `22e2d4293545` and do not redefine them.
- Card path: `begin_checkout_session` and `preview_loyalty_points` call
  `compute_order_snapshot`; `insert_order_from_snapshot` writes the order from
  its snapshot. `compute_order_snapshot` lacks the branch modifier closure check
  and the product lazy-expiry clause that `place_order` has (F-DBM-28-001,
  F-DBM-28-002). Whoever audits `begin_checkout_session`,
  `insert_order_from_snapshot` and the checkout Edge Functions should confirm no
  later layer re-checks modifier availability (none found by grep at the pinned
  commit).
- `place_customer_order` (customer entry point) returns whatever `place_order`
  returns; `place_order` can return an all-null row on a non-idempotency unique
  violation (F-DBM-28-003). Whoever audits the mobile checkout should check how
  the app treats a response whose `id` is null.
- `branch_variant_availability` is writable directly by an AAL2 admin through
  policy `bva_admin_write`, besides `set_variant_snooze` / `clear_variant_snooze`;
  the console calls `set_variant_snooze` at `src/lib/opsApi.ts:405`.
- The ordering guard here reads `branch_availability_sweep` (last defined in
  `20260923120000` per DBM-27) and fails open if that function is absent.
