# MUI-02 cross-references

- **Owner of `apps/mobile/src/components/LocationPickerMap.tsx` (native picker)**:
  it builds its map HTML once from the initial coordinates (`htmlRef`,
  `:169-174`) and hard-codes `ControlPosition.RIGHT_CENTER` (`:98`), exactly as
  the web twin does. Neither reads `ZOOM_CONTROL_POSITION` from
  `locationControl.ts` (F-MUI-02-004). Its `reportFailure` (`:155-167`) is the
  Sentry report the web twin lacks.
- **Owner of `features/checkout/view/DeliveryLocationSection.tsx`**: the
  checkout preview passes `readOnly` and a no-op `onChange` (`:152-160`). Both
  pickers ignore later `lat`/`lng` prop changes, so the preview relies on being
  remounted after the customer changes location. Confirm it is.
- **Owner of `features/cart/CartScreen.tsx`**: the line stepper at `:117` passes
  no `itemLabel`, so its buttons are announced without the dish name
  (F-MUI-02-003).
- **Owner of `features/orders/ReceiptScreen.tsx`**: `:202` passes no
  `fallbackTitle` to `ErrorView`, so a technical-looking message gets the
  English default heading in Arabic too (F-MUI-02-001).
- **Owner of `design-system/ui/Button.tsx` and `generated/buttonState.ts`
  (MUI-03)**: the press guard (`Button.tsx:59-62`) reads `state.inert` from the
  last render. Two taps before the caller re-renders with `loading` both fire.
  `legacyButtonBehaviour.test.ts` does not test this (F-MUI-02-002). Whether a
  write action is protected against double-submit depends on each caller's own
  latch.
- **Owner of `theme/paletteBinding.test.ts`**: the guard catches reads of the
  generated `color` token only. Raw hex inside a `makeStyles` factory passes it
  (`components/PaymentWebView.web.tsx:33-36`, F-MUI-02-007).
- **Owner of `features/cart/quantityLimit.ts`**: the comment says the cap is
  ``order_items_quantity_max`, a CHECK of `quantity <= 50` ``. On the migration
  chain no such CHECK exists. `order_items` has only
  `order_items_quantity_check CHECK ((quantity > 0))`. The 50 cap is a `raise`
  in the order wrapper at `20261005…_server_input_bounds.sql:448-457`,
  which uses that constraint name in its error. Check whether every
  order-creation path goes through that wrapper.
- **DB/MCO owners**: `addresses.latitude/longitude` are `double precision`.
  `place_order` reads them for the zone check and does not round them
  (F-MUI-02-005).
