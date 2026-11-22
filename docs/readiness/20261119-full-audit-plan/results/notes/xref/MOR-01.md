# MOR-01 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MOR-01; none is a finding of MOR-01 unless it names one.

- **Checkout packages (MCO-\*), `features/checkout/CheckoutScreen.tsx`.** The
  submit-time pre-check calls `validateCartForBranch` with all three lookups
  (`:738-741`), unlike the branch switch, which passes products only
  (`OrderTypeSelectScreen.tsx:120`, F-MOR-01-004 item 1). Checkout's delivery
  fee comes from the live branch (`:490`); the Home header's from the order
  context snapshot (F-MOR-01-006).
- **Menu packages, `features/menu/HomeMenuScreen.tsx:366-367`.** Reads
  `orderCtx.context.deliveryFee`, a value fixed at selection time
  (F-MOR-01-006).
- **Product packages, `features/product/ProductDetailScreen.tsx:225`.** The
  item note is bounded with `v.slice(0, ITEM_NOTE_MAX_LENGTH)`: a UTF-16 slice,
  which can split an emoji, the same mechanism as F-MOR-01-003's label case.
  Not audited here.
- **Database packages.** The address rules this package mirrors are
  `address_description_is_usable` (5..500 code points after `btrim` of
  `E' \t\r\n\f\x0B'`), `enforce_address_description`, `enforce_address_bounds`
  (label <= 60, coordinate ranges), `enforce_single_default_address` (demotes,
  index `addresses_one_default_per_customer` as backstop). Note limits:
  `order_note_is_acceptable` <= 280, `order_item_note_is_acceptable` <= 140,
  both over `order_note_normalized`. All read on a clone of the chain.
- **`place_order` / `compute_order_snapshot`.** Re-check branch `is_active`,
  `pickup_enabled`, `delivery_enabled`, `delivery_temporarily_closed` and the
  active-zone polygon with the same `coalesce` defaults the client uses. The
  order context comment's claim that a spoofed context cannot create an
  out-of-zone order holds on this evidence.
- **`MCF-01`.** Location is requested on the pickup tab only
  (`OrderTypeSelectScreen.tsx:70-85`) and by "Use my location" in
  `LocationPickerMap`; the permission strings in the app config were not
  checked here.
