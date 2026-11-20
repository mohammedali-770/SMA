# MAU-01 cross-references

- **Mobile app shell (`apps/mobile/src/app/_layout.tsx:42`)**: `account/delete`
  is registered with no `gestureEnabled: false`, unlike `select`,
  `payment/checkout`, `payment/return` and `receipt/[id]` (`:36-41`). The
  deletion screen relies on that for its post-acceptance lock
  (F-MAU-01-001). The tabs layout re-checks for a pending deletion only on
  sign-in status change and app foreground (`app/(tabs)/_layout.tsx:41-50`).
- **Mobile services (`apps/mobile/src/services/api.ts`, `accountDeletion`)**:
  `current()` filters on a literal list of six active statuses; the same list
  appears in `supabase/functions/account-delete-request/index.ts:113` and in
  `accountDeletion.ts:25-32` (which nothing in production uses). No parity test
  (F-MAU-01-007). `sendOtp` and `submit` rethrow `error.message`, which for a
  network failure is functions-js's fixed "Failed to send a request to the Edge
  Function" (F-MAU-01-003).
- **EFA / account-deletion functions
  (`supabase/functions/account-delete-request/index.ts`)**: returns
  `verification_failed` with HTTP 200 (`:128`), so the client branch at
  `DeleteAccountScreen.tsx:130` is reachable; returns an existing active
  request before re-verifying (`:107-117`); revokes all refresh tokens globally
  after creating the request (`:142-145`). `reauthAvailable` is true only when
  the auth user has an email (`:98`); the client ignores it after the first send
  (F-MAU-01-002). Whether `account-delete-process` sends any completion message
  (the screen's `delNoNotice` says none is sent) belongs to that package.
- **DB (`20260715130000_account_deletion_lock.sql:46-86`)**: the deletion lock
  is BEFORE INSERT only (orders, checkout_sessions, addresses, push_devices), so
  `deactivate_push_device` (an update) still works for an account with an
  active request, which the deletion screen's sign-out path depends on.
- **Mobile OTP components (`apps/mobile/src/features/otp/OtpCodeInput.tsx:84-88`,
  `useOtpAutofill.ts:33-61`)**: completion fires only from user input; the
  autofill hook calls `onCode` independently. `PhoneOtpLogin.verify` has no
  in-flight guard across these entry points (F-MAU-01-008).
- **Legal (`20260712140000_legal_documents.sql:18-56`)**: `document_type` is
  unique and anon/customers see only `is_active` rows, staff see all; the
  viewer's `maybeSingle()` cannot hit a multiple-row error.
- **Support contacts (`apps/mobile/src/lib/supportContact.ts`)**:
  `LegalListScreen` opens `c.url` from `visibleSupportChannels(support)` with
  `Linking.openURL`; the URL scheme validation belongs to that package.
