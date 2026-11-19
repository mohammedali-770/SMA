# Cross-references: DBM-23

- `public.place_order` and `public.compute_order_snapshot` from 20260908120000
  are superseded by 20260910120000 and then 20260924120000 (effective;
  `place_order` also by 20260918120000). Later DBM packages: the effective
  `compute_order_snapshot` still lacks `branch_modifier_availability` and the
  `bpa.snoozed_until` lazy-expiry clause that `place_order` has
  (F-DBM-23-001). X02/X04 should check `begin_checkout_session` and
  `insert_order_from_snapshot` for the same gap; neither references
  `branch_modifier_availability` on the local chain.
- `public.preview_loyalty_points` (effective, only definition) is called by
  apps/mobile/src/services/api.ts and shown by
  apps/mobile/src/features/checkout/CheckoutScreen.tsx and
  apps/mobile/src/features/checkout/view/TotalsCard.tsx. It wraps the effective
  `compute_order_snapshot`, so it inherits every later change (multipliers,
  variant availability) and F-DBM-23-001.
- `products.earns_loyalty_points` is written by the web admin
  (src/components/admin/MenuManagementPanel.tsx, src/lib/api.ts,
  src/lib/mappers.ts) and audited by 20261007120000_audit_trail.sql:357.
- `app_settings.loyalty_expiry_next_run_on` is read by
  apps/mobile/src/features/profile/loyaltyExpiry.ts (through
  apps/mobile/src/lib/mappers.ts and src/types/db.ts). The date is a UTC date
  (F-DBM-23-004).
- `run_loyalty_expiry` zeroes `profiles.loyalty_points` only. The effective
  `admin_set_order_status` restores redeemed points on cancellation and promotes
  `earn_pending` on delivery, both possibly after a reset (F-DBM-23-007).
  `adjust_loyalty_points`, `anonymize_account_data` and `export_my_data` also
  read or write `loyalty_transactions`; their packages should confirm they accept
  the `expire` type.
- `loyalty_next_expiry_on` and `set_loyalty_expiry_next_run` get `search_path`
  pinned in 20260919120000:215-216; their client EXECUTE grants are not revoked
  anywhere up to the pinned commit on the local chain.
