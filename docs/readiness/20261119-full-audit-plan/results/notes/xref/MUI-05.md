# MUI-05 cross-references

- **Owner of `features/checkout/view/CheckoutFooter.tsx` (MCO)**: the Terms and
  Privacy links in the consent line are drawn in `colors.ember` at caption
  size (`:99`, `:129`) on `appSurface` (`:119`): 3.49:1 in dark, under AA.
  Use `colors.emberText` (F-MUI-05-001).
- **Owner of `features/orders/view/confirmationTone.ts` (MOR-03)**: the guard
  in `theme/paletteBinding.test.ts` does not walk `.ts` files and skips
  module-scope reads, so `TONE_COLOR` is invisible to it (F-MUI-05-002, same
  root as F-MOR-03-002).
- **Owner of `components/SaudiRiyalSymbol.tsx` (MUI-02)**: the default fill
  `token.appText` (`:30`) is the LIGHT ink, and the alias hides it from the
  guard. Dormant: the only caller, `Price.tsx:40`, always passes a colour.
- **Owner of `services/api.ts`**: `DbOrder` is imported at `:32` and used only
  in a comment at `:327`; `myProfile` selects `profiles` with `'*'` (`:99`).
  Check against the column grants on `profiles`.
- **Owner of `lib/mappers.ts`**: `CustomerOrderItem` (`:273-274`) re-declares
  the item shape because `DbCustomerOrderWithItems` in `types/db.ts:244-246`
  omits `variant_name_*` (F-MUI-05-003).
- **Owners of loyalty-history and role-aware code**: `types/db.ts` lacks
  `expire`/`earn_pending` and `branch_staff`/`call_center`
  (F-MUI-05-003). Do not rely on these unions as exhaustive.
- **Trust boundary (§5.5)**: every client-side money calculation in this
  package is a preview. The order body carries ids and quantities only
  (`features/cart/cartOrderBody.ts:13-27`, `services/api.ts:280`).
  `computeUnitPrice` mirrors the line price `place_order` computes, and
  `cartSubtotal` mirrors the subtotal. Both idempotency indexes are scoped by
  `customer_id` (`orders_idempotency_idx`, `checkout_sessions_idem_idx`).
