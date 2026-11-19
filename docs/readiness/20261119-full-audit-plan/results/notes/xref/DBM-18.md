# Cross-references: DBM-18

- `public.place_order` is not callable by customers. Clone ACL is service_role
  and owner; the customer entry point is `public.place_customer_order`
  (authenticated), which adds phone verification, open-order and hourly
  limits, a 50-per-line cap, an advisory lock per customer, and refuses an
  online result. Packages auditing `place_customer_order` should know that
  `place_order` can return an all-null row (F-DBM-18-003) and the wrapper
  passes it through as `id: null`.
- `public.compute_order_snapshot` has two callers in the effective catalog:
  `begin_checkout_session` (authenticated, refuses when
  `online_payment_enabled` is false, then merges `notes` into the snapshot
  itself, so the snapshot's missing `notes` key is not a defect) and
  `preview_loyalty_points`. The app calls `begin_checkout_session` from
  `apps/mobile/src/services/api.ts:442`.
- `public.insert_order_from_snapshot` is called by `begin_checkout_session`
  (zero-total branch) and `finalize_checkout_session`. Neither re-checks
  availability or the loyalty balance before calling it. The only balance
  check on the card path is `begin_session_attempt`
  (20261003120000_moyasar_only_payments.sql:273-287), run once when the charge
  is opened. For X02/X03 (money and payments): F-DBM-18-001.
- Option availability (`branch_modifier_availability`) is enforced only by
  `place_order`; the online path's gap was opened on purpose by
  20260820140500:26-32 "until that freeze lifts". For whoever audits
  20260924120000 and the payments cross audit: F-DBM-18-002.
- `admin_set_order_status` (effective 20260918120000:601) restores
  `orders.loyalty_points_redeemed` on cancellation without checking a matching
  `redeem` ledger row exists; that is the second half of F-DBM-18-001.
- Client tie-break: `cheapestVariant` in
  `apps/mobile/src/features/cart/cartSchema.ts:26-32` keeps the first of equal
  prices in the order `product_variants` is fetched, which is
  `order('sort_order')` only (`apps/mobile/src/services/api.ts:136-139`). The
  server breaks ties by `sort_order, id`. They can differ only for two active
  tiers with equal price and equal `sort_order`, and the server fallback is
  reached only by clients that send no `variant_id`, which never run
  `cheapestVariant`. Not recorded as a finding.
- `products.price` as "the cheapest tier" (comment at 20260826050000:216-219)
  holds for the importer, which sets it from the minimum visible tier
  (`import_lazywait_catalog`, stored body lines 201-219). Nothing re-derives it
  when an admin edits `product_variants` directly (policy
  `product_variants_admin_write`, no trigger on the table that touches
  `products`). Relevant to whoever audits the admin catalog editor.
