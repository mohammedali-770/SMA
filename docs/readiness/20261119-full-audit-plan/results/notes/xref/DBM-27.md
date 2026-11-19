# Cross-references: DBM-27

- `insert_order_from_snapshot` (effective here) is called by
  `begin_checkout_session` (20260826110000:130, zero total) and
  `finalize_checkout_session` (20260712170000:352, paid card orders). There is
  no `complete_checkout_session` (F-DBM-27-004). The card path is driven by
  `supabase/functions/payment-verify` and `payment-webhook` through
  `finalize_checkout_session`; the X02/X03 money and payment audits should run
  the F-DBM-27-001 race end to end through those functions.
- F-DBM-27-001 and F-DBM-04-002 share a root (the clamp at
  20260921120000:197). F-DBM-04-002 records the double discount; F-DBM-27-001
  records that the cancellation refund in `admin_set_order_status`
  (20260918120000) reads `orders.loyalty_points_redeemed` instead of the ledger,
  which turns the clamp into point minting. The refund paths added later
  (20261012120000 cancelled-orders guard, 20261015120000, 20261018120000
  refund of cancelled paid orders) were not read here; whoever reads them should
  check whether they also restore `loyalty_points_redeemed` from the order row.
- `begin_session_attempt`'s multi-session guard (20261003120000) counts other
  card sessions only; `place_order` / `place_customer_order` do not count points
  reserved by an open card session (measured: the cash order succeeded while
  the attempt was open).
- `loyalty_safe_reason` (20260724130000:79-99) gives neutral text only to
  `earn` and `redeem`; the `earn_pending` and `expire` types fall through to
  the redaction branch (F-DBM-27-005).
- `set_variant_snooze` / `clear_variant_snooze` are called only from
  `src/lib/opsApi.ts:405` and `:417`; the table is read by
  `apps/mobile/src/services/api.ts:183` and `src/lib/opsApi.ts:197, 293`. No
  client deletes rows.
- `branch_availability_sweep` (effective here) is the body the
  `branch-availability-sweep` cron job calls (scheduled in 20260820111000, not
  in this package).
- The health snapshot reads `branch_variant_availability` from 20260925120000
  onward (redefined again in 20261003120000, 20261013120000, 20261016120000).
