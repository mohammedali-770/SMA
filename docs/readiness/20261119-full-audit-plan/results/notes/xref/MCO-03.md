# MCO-03 cross-references

- **Cart store (`apps/mobile/src/store/CartProvider.tsx`,
  `utils/format.ts:49-56,125-127`)**: `computePreviewTotals` takes the subtotal
  from each line's stored `unitPrice`, which is computed when the item is added
  (`CartProvider.tsx:88`, `:102`). The parity fixture uses server prices as
  inputs, so it cannot catch a persisted cart whose stored price is older than
  the current product or variant price. The cart package should check whether a
  restored cart re-prices its lines, and what the checkout shows when the
  server's total differs from the preview. Money is safe either way, because
  `place_order` re-prices; the risk is a preview that disagrees with the charge.
- **`validate_coupon` (`20260920120000_promo_disclosure_hardening.sql:60-116`)**:
  every refusal message is English. `CouponRow.tsx:81` renders it verbatim
  (F-MCO-03-001). The owner of `lib/errors/userMessage.ts` or `services/api.ts`
  `coupons.validate` should decide where translation belongs.
- **`scripts/checkout-preview-parity.sh --check`** is not run by any workflow
  (F-MCO-03-003). The CI-workflow package (`sql-suites.yml`, `.github/sql-ci/run.sh`)
  should record whether that is intended.
- **`LoyaltyChannelNote` and `CheckoutScreen.tsx:482`**: the channel
  explanation is driven by the screen's own `loyaltyChannelOk`, not by
  `PreviewTotals.loyaltyBlockedByChannel`, which is dead (F-MCO-03-002).
- **Effective money-path bodies**: `place_order` and `compute_order_snapshot`
  are last defined in `20260924120000_place_order_variant_availability.sql`.
  On the local chain at the pinned tree,
  `md5(pg_get_functiondef)` is `12b6816d256c` and `22e2d4293545`, the values
  the fixture records.
