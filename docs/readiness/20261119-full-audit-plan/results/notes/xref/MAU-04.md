# MAU-04 cross-references

For later packages and cross audits; each item is a lead, not a finding.

- `EditableName.tsx:5` (MAU-03) is the save that runs for name and email; it
  calls `profileService.updateCustomerProfile(fullName, email)`, which updates
  `profiles` (`full_name`, `email`, `.eq('id', user.id)`, `select('*')`).
  `customerName.saveCustomerName` is unused (F-MAU-04-001). X11, X12, X20.
- `ProfileScreen.tsx:65-75` calls `catalog.readLoyaltyExpiry()`
  (`services/api.ts:238`), selecting `app_settings.loyalty_expiry_enabled,
loyalty_expiry_next_run_on` as `anon` on the guest path and `authenticated`
  otherwise; both column grants confirmed on the chain clone. The comment there
  says `CatalogProvider`'s foreground refresh covers availability and branches
  only: not verified in this package (store files belong elsewhere). X11.
- `dataExport.summarizeExport` reads the top-level keys `orders`,
  `saved_addresses`, `loyalty_history`, `notification_devices`, `payments` of
  `export_my_data()`; all five are built in
  `20261014120000_export_my_data_payments.sql`. If a later migration redefines
  `export_my_data`, re-check the keys. X06, X11.
- Loyalty expiry notice date equals `loyalty_expiry_next_run_on`, and the
  reset runs at 00:20 UTC of that date (F-MAU-04-003). X02, X08, X19.
- `addressForm.toAddressInput` cuts the fallback label by UTF-16 unit; the
  migration comment `20261005120000_server_input_bounds.sql:270-272` says
  `OrderTypeSelectScreen` does the same, so check that screen for the same
  split-surrogate case (F-MAU-04-006). X10.
- `classifyAddressError` (`services/addressPayload.ts:149-169`) has no case
  for `22P02` or for the label/coordinate bound errors raised by
  `enforce_address_bounds`; check which SQLSTATE that trigger raises and what
  the customer is shown. X10, X14.
- `ProfileScreen.tsx:146` cites `AddressProvider.tsx:58`; the `useAuth()`
  destructuring of `status` and `userId` is on line 57 at the pinned tree. Off
  by one, not raised.
- `dataExport.test.ts:276` fixture carries a synthetic Saudi-format phone
  value and a 12-digit reference number; they are test data, but the
  repository's phone-number allowlist check should already list them.
