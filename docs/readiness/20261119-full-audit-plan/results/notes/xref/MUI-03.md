# MUI-03 cross-references

- `design-system/ui/Button.tsx` guards double presses only through the
  `loading`/`disabled` props (`generated/buttonState.ts:52-84`). Two taps that
  land before the parent re-renders with `loading` both reach `onPress`. Every
  write-performing caller (checkout Place Order, payment, address save, account
  deletion) therefore needs its own in-flight ref or a server idempotency key.
  Packages owning `CheckoutScreen.tsx` and the account screens should confirm
  this.
- `ProductCard.tsx:56` shows `product.price`. The one-tap Add (`:67`) adds to
  the local cart only; the price charged is decided by `order-intake` /
  `place_order` (other packages).
- `dev/FixtureProvider.tsx` replaces only the store contexts. Screens a fixture
  scene mounts that import `services/api` directly still reach the live
  backend (F-MUI-03-001, F-MUI-01-003). `fixtureSafety.test.ts` (MUI-04) scans
  only the fixture files.
- Mobile `Field.tsx` does not forward `required`/`invalid`, while the web
  mirror `src/design-system/ui/Field.tsx:81-82` does (F-MUI-03-002). This is a
  parity gap for the web design-system package to note.
- `a11yState.test.ts:40` exempts `features/checkout/view/PaymentMethodPicker.tsx`
  from the aria conversion (F-MUI-03-003), for the package owning that file.
- `generated/*` mirrors are identical to `design-system/*` at the pinned
  commit (`sync-design-system.mjs --check` exit 0). Defects in their comments
  (F-MUI-03-005, F-MUI-03-006) originate in the canonical sources, which are
  another package.
