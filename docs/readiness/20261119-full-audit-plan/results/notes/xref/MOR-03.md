# MOR-03 cross-references

- Trust boundary, customer receipt and history. The only client-side money
  calculation in MOR-03 is the receipt line total `it.price * it.quantity`
  (`view/ReceiptBody.tsx:99`), mirroring `line_total = v_unit_price * v_qty`
  in `place_order` (first at `supabase/migrations/20260707120700_place_order.sql:183`).
  `unit_price` already includes modifiers (`apps/mobile/src/lib/mappers.ts:285`).
  Subtotal, fees, discounts, loyalty, comp, VAT and total are rendered from
  server columns unchanged. The server `line_total` column exists
  (`types/db.ts:178`) but the receipt recomputes rather than reads it.
- `loyaltyEarnState` (MOR-02) feeds the receipt loyalty row; see F-MOR-02-001
  and F-MOR-03-005 together.
- Theme guard gap for the theme/design-system package owner:
  `apps/mobile/src/theme/paletteBinding.test.ts` scans only `.tsx` files
  (`:26`) and skips `color.` reads outside a function (`:86-87`), so a
  module-scope light-palette map in a `.ts` file passes. Known instance:
  `apps/mobile/src/features/orders/view/confirmationTone.ts:16-21`
  (F-MOR-03-002). Other `.ts` modules reading the generated `color` object
  should be checked by whichever package owns them.
- `SYNC_TIMEOUT_MS` is 11 s in `supabase/functions/order-intake/index.ts:133`;
  comments still saying 5 s: `apps/mobile/src/features/orders/ordersRefresh.ts:25-26`
  (F-MOR-03-003) and `apps/mobile/src/features/orders/ReceiptScreen.tsx:96-97`
  (MOR-02's file).
- Accessibility pattern to check elsewhere: an `accessible` parent View that
  contains a `Button` makes the button unreachable to VoiceOver
  (F-MOR-03-001). `grep -rn "accessible$\|accessible " apps/mobile/src --include=*.tsx`
  lists 11 non-test sites worth checking by their packages.
- `ConfirmationHero.tsx` has lines over 400 characters but is kind `text` in
  `ledger.tsv`; the classifier in `build-ledger.mjs` may miss partly
  compressed files (F-MOR-03-008).
