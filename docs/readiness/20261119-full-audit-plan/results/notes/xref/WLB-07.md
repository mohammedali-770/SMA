# WLB-07 cross-references

- **`src/context/AppContext.tsx:945` `placeOrder` (its own package).** Nothing
  in `src` calls it (`grep -rn placeOrder src` finds only `AppContext.tsx:166,945,1348`).
  The console's whole customer-checkout path (coupon, payment selection,
  `ordersApi.place`) looks dead. Whichever package owns `AppContext.tsx` should
  confirm and record it; F-WLB-07-001 rests on it.
- **`src/lib/mappers.ts:379-392` `productToDbInsert` (its own package).** It
  omits `earns_loyalty_points`, so a product created from the console always
  takes the column default (TRUE) whatever the form says. Check whether the
  create form offers the flag at all; if it does, the choice is dropped.
- **`apps/mobile/src/lib/payment.ts` (mobile lib package).** It is a diverged
  fork of the console `src/lib/payment.ts`, not a shared module.
  `paymentDisplayState` and `paymentMethodLabel` are identical in both; the
  availability helpers differ (platform argument, remembered online
  preselection).
- **`public/sw.js` (its own package).** Registered at scope `/`, so it controls
  the `/app` customer export on the same origin in any browser that opened the
  console. Harmless only because it has no `fetch` handler; keep that property
  pinned (`serviceWorkerPush.test.ts:114-119` does). Its header (`:17-18`,
  "Sending is added in a later change") may be stale now that
  `admin-push-dispatch` exists.
- **`results/dynamic/effective-schema.sql:7459-7464`.** `jwt_has_aal2()` is
  `select true` in the harness dump. That is the CI stub, not Production; any
  package that reasons about AAL2 from this dump should read the migration
  definition instead.
- **`integration_sync_logs_staff_read` (`is_staff()`).** Accountants as well as
  admins can read the Moyasar webhook-verification code the console shows
  (`api.ts:699-708`). Whether that code is sensitive is for the payments
  cross-cut (X03) to judge.
