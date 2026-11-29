# MUI-04 cross-references

- `features/account/DeleteAccountScreen.tsx:103`, `:110`, `:131`, `:235-275`
  (another package): when the WhatsApp code cannot be sent, the screen falls
  back to a password re-authentication (`delReverifyReauthSub` "Enter your
  password to continue.", `delUsePassword`, `delWrongPassword` in
  `i18n/strings.ts:338-344`). Customers sign in by WhatsApp OTP only, so a
  customer account normally has no password. The owner of that screen should
  check whether the fallback can ever succeed for a customer, and what the
  customer is shown if it cannot.
- `theme/ThemeProvider.tsx:10` defines its storage key `sm.appearance` outside
  `lib/storageKeys.ts`. Already recorded by MLB-03 (storage-key registry); not
  repeated as a MUI-04 finding.
- `app/dev-fixture.tsx:96-97` (MUI-01) passes `useLocalSearchParams` output
  typed `string` to `resolveFixtureGate`. Expo Router returns an array for a
  repeated parameter (`?fixture=a&fixture=b`), and `(flag ?? '').trim()` at
  `dev/fixtureGate.ts:98` would then throw. Development builds only: a release
  build returns `not-dev` at `:97` before reaching `.trim()`.
- `dev/fixtureOrders.ts` fixtures render through `dev/OrderFixtures.tsx` (MUI-03)
  and `features/orders/view/ReceiptBody.tsx` (orders package); the VAT and
  points figures they show are F-MUI-04-002.
- Copy shown for `final_failure_refund_pending` on a zero-total paid order
  (`oc_failed_refund_pending_body`, `strings.ts:399`) is already tracked as gap
  PG-30 in `docs/readiness/20261113-card-payments-gaps.md:150`.
