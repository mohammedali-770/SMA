# State machines touched: DBM-28

The file makes no transition of an existing order. It creates orders only.

- **Order status.** `place_order` inserts at `status = 'received'` (:536). No
  other transition here.
- **Payment status at creation.** `pending` for every customer, `paid` (with
  `paid_at = now()`) for an active comp member (:544, :551). The payment method
  is `online` or `cash`, resolved from `app_settings` (:204-226).
- **Loyalty ledger at creation.** `redeem` (balance debited now) and
  `earn_pending` (not spendable; promoted on delivery by
  `admin_set_order_status`, defined elsewhere). Both written under the profile
  row lock taken at :193.
- **Coupon usage.** `usage_count` incremented once per order, refused at the
  limit, in the same transaction as the order.
- **Branch tier availability** (read only): a tier is closed when its row has
  `is_available = false` and `snoozed_until` is null or in the future; a lapsed
  timer is treated as open by both functions before the sweeper reopens it.
