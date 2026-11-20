# MCA-01 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MCA-01; none is a finding of MCA-01 itself.

- **MLB-06 (`apps/mobile/src/store/CartProvider.tsx`).** The persisted cart
  (`spicymeal.cart`) is never cleared on sign-out: `CART_STORAGE_KEY` is
  referenced only at `CartProvider.tsx:4,43,47` (plus two key-pinning tests),
  and `AuthProvider.tsx:149-151` `signOut` does not touch it. Keeping the cart
  across sign-in is intended (`CartScreen.tsx:28-29`); keeping it across
  sign-out means a second account on the same phone sees the first account's
  lines and notes. Judge it under §5.5 "what survives sign-out".
- **MLB-06.** `parsePersistedCart` (`features/cart/cartSchema.ts:52-65`) casts
  `env.items` to `CartItem[]` without shape or quantity checks. A hydrated line
  with `quantity > 50` (for example written before the cap) is not clamped;
  `place_customer_order` would refuse it with `order_items_quantity_max`. A row
  with no `product` would throw in `repriceCart` (`line.product.id`).
- **MLB (`apps/mobile/src/lib/mappers.ts:136-146`).** `mapModifierGroup` keeps
  every modifier RLS returns, while variants are filtered on `is_active`
  (`:102`). For a staff session (which RLS lets read inactive modifiers,
  `20260810143000_remove_anon_role_helper_rpcs.sql:59-61`), inactive options
  appear in groups, so `repriceCart` would not flag them and
  `classifyAddability` would count them. Customers are unaffected.
- **MCA-02 (`useCartSuggestions.ts`).** Whether `eligibleCandidates` and
  `stillEligible` receive the catalog's `isOrderable` (not `isAvailable`) is
  decided there; `suggestionScoring.test.ts` cannot pin it (F-MCA-01-007).
- **MUI-02 (`components/QtyStepper.tsx`).** Default `min = 1` and the
  `itemLabel`-only accessibility role and value; CartScreen relies on neither
  (F-MCA-01-002). `CheckoutLines.tsx:97-100` is the correctly wired caller.
- **Checkout packages.** How the server's modifier-contract refusal
  (`20260810132000_order_modifier_contract.sql:107-113`) is shown to the
  customer, in both languages, when a cart line no longer satisfies a required
  group (F-MCA-01-006).
- **Effective definition.** `public.place_customer_order` is last defined in
  `20261012120000_cancelled_orders_guard.sql:345` (not `20261005120000`), and
  on the local chain it carries the `> 50` line guard and no
  `order_items_quantity_max` CHECK exists on `order_items`.
