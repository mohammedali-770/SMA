# MCA-03 cross-references

- **Checkout order note** (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:1238`)
  caps with native `maxLength={ORDER_NOTE_MAX_LENGTH}` rather than `slice`.
  Whether the native cap can also leave a lone surrogate on paste (the
  F-MCA-03-001 failure) is for the checkout package to check.
- **`cheapestVariant` tie-break** (`features/cart/cartSchema.ts:26-32`) keeps
  the first of equal-priced tiers in mapper order (`lib/mappers.ts:103`,
  sort_order then price, no id). The comment in `compute_order_snapshot`
  says ties break "by `sort_order` then `id`, mirroring the client's
  `cheapestVariant`". The client never breaks by id. Harmless while the app
  always sends `variant_id`, but the "mirror" claim is not exact; for the
  cart and DB packages.
- **`modifier_groups`** has `min_select >= 0` and `max_select is null or >= 1`
  but no check that `min_select <= max_select` (local chain,
  `pg_constraint`). A group with min above max can never be satisfied on the
  product screen (`ProductDetailScreen.tsx:91`, `:94`). For the DB package
  that owns the table.
- **Edit of a flagged cart line** (F-MCA-03-002) depends on
  `store/CartProvider.tsx:65-71` (reprice effect not re-run on `items`) and
  `:108` (`updateItem` drops `unavailable`). The cart and checkout packages
  should confirm how a refused tier is shown at checkout.
- **Double-press latch coverage** (`lib/navigationLatch.test.ts:73-110`) does
  not list `ProductDetailScreen` (F-MCA-03-003).
