# MLB-07 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MLB-07; none is a finding of MLB-07 unless it names one.

- **Checkout packages (MCO-\*), `features/checkout/CheckoutScreen.tsx`.** The
  submit-time pre-check (`:736-747`) uses the snapshot returned by
  `refreshAvailability` for availability only. That snapshot carries no prices
  (`store/CatalogProvider.tsx:259-266`), so a price change that lands at
  submit is charged without being shown (F-MLB-07-001). The total guard at
  `:809-812` compares the render-time preview against fresh loyalty settings,
  not fresh prices.
- **Auth packages (MAU-\*), `features/auth/LoginScreen.tsx`.** The same missing
  signed-in guard noted by MLB-06 lets a user switch accounts without a
  `signed_out` dispatch; the address book then keeps the previous customer's
  list through load and failure (F-MLB-07-003). The profile cache handles the
  same case with `auth_user` (`store/profileCache.ts:49-52`).
- **`features/order/orderContext.ts`.** `ready` is always true now that the
  order context is session-only (`store/OrderContextProvider.tsx:21`);
  `shouldForceSelection`'s `ready` argument is dead input (F-MLB-07-004 item 1).
- **X02 money path.** `place_order`'s cheapest-tier fallback
  (`order by price asc, sort_order asc, id asc limit 1`) and the client's
  `cheapestVariant` agree on price in every case; `cartSchema.test.ts:57-59`
  misstates the server rule as a refusal (F-MLB-07-004 item 6).
