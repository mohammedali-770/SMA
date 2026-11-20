# MCO-01 cross-references

- **Mobile errors (`apps/mobile/src/lib/errors/userMessage.ts`)**: the
  checkout's single place-order catch (`CheckoutScreen.tsx:897`) depends on
  `describeFailure` for every refusal; only four order refusals are recognised,
  so coupon, zone, delivery-closed and product-unavailable refusals from
  `place_order` read "Something went wrong." (F-MCO-01-001). The owner of
  `userMessage.ts` should check this list against every customer-facing
  `raise exception` in the effective `place_order` /
  `place_customer_order` / `begin_checkout_session` bodies.
- **Mobile pending-session store (`pendingSessionStore.ts`)**: the key is
  device-wide, not per user; `CheckoutScreen.tsx:315-337` recovers it on every
  checkout mount for whoever is signed in. Whether a second account on the same
  phone can resume or verify the first account's session depends on
  `payment-verify` / `payment-initiate` refusing a session the caller does not
  own; check in the EFP packages.
- **Mobile address book / order context**: `isOrderContextValid`
  (`orderContext.ts:68-88`) does not check that the context's `addressId` is
  still in the address book; `preselectAddress` (`addressBook.ts:147-156`)
  substitutes the default or first address. Together with
  `CheckoutScreen.tsx:138-143,255-271` this lets the pin and the submitted
  address differ (F-MCO-01-003).
- **DB, `place_order` (`20260924120000_place_order_variant_availability.sql`)**:
  redemption is `least(requested, live balance, fit)` (`:461-465`); the client
  does not re-read the balance at submission (F-MCO-01-002). The idempotency
  pre-check (`:185-191`) runs before the profile `for update`, so two
  concurrent calls with one key rely on the partial unique index named in
  `20260712170000_checkout_sessions_hardening.sql:10` (F-MCO-01-008).
- **DB, delivery zones (`20260710120000_delivery_zones.sql`)**: one active zone
  per branch is kept by `set_branch_delivery_zone` (`:144-150`), not by a
  constraint; the checkout pre-check assumes it (F-MCO-01-010).
- **Mobile strings (`i18n/strings.ts:193`, `:579`)**: `loyaltyOrderTooSmall`
  carries "SAR" / «ريال» as text around an interpolated amount
  (F-MCO-01-006).
- **Mobile typecheck**: `apps/mobile/tsconfig.json` does not set
  `noUnusedLocals`; with it, `tsc` reports unused imports across the app (for
  example `CheckoutScreen.tsx:21`, `:25`), so dead imports are not gated.
