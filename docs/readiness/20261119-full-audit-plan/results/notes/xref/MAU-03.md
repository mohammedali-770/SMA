# MAU-03 cross-references

- **Login screen (`apps/mobile/src/features/auth/PhoneOtpLogin.tsx:99-146`, MAU-01)**:
  `verify` has no in-flight guard, and `OtpCodeInput` (MAU-03) is passed no
  `editable={!busy}`, so it fires `onComplete` again on any new full-length
  change while a verify is pending. The paste path (`handlePastedCode`) and the
  WebOTP path also call `verify` directly. A second verify of an already-used
  code returns an error that can flash while the first succeeds and navigates.
- **OTP delivery (`supabase/functions/auth-send-sms-whatsapp/index.ts:21`, EFA)**:
  login codes go only by WhatsApp template; the app's WebOTP path waits for an
  SMS (F-MAU-03-003). Whether Supabase Auth has any other SMS provider is
  dashboard state, not read.
- **Push registration (`apps/mobile/src/features/notifications/`, MAU package
  owning notifications)**: `useFirstRunPermissions` calls
  `readNotificationPermission`, `hasNotificationPermission`,
  `ensureNotificationPermission`, `ensureAndroidChannel` and
  `registerThisDevice(lang)`; registration uses `DEFAULT_DEVICE_PREFS`
  (`notificationPolicy.ts:105-108`, promos false). `register_push_device` is
  defined once, in `20260714090000_push_notifications.sql` (upsert at
  `:155-165` sets `is_active = true` and both preference columns).
- **Address book (`apps/mobile/src/store/AddressProvider.tsx`,
  `store/addressBook.ts`)**: `create` has no single-flight guard
  (F-MAU-03-001); `load_failure` sets `status: 'error'` and keeps an empty list
  on cold start, which `AddressEditScreen` reads as not-found (F-MAU-03-002).
- **DB address rules**: `trg_addresses_require_description`
  (`20260724170000_require_address_description.sql`, also touched by
  `20261005120000_server_input_bounds.sql`), short-address CHECK
  (`20260707120300_addresses.sql:11`), single default trigger and partial
  unique index `addresses_one_default_per_customer`
  (`20260801120000_address_single_default.sql:94-102`). No other uniqueness on
  `addresses`.
- **Data export (`services/api.ts:747-752`)**: `AccountSettingsScreen` calls
  `rpc('export_my_data')` with no arguments; `dataExport.ts` (MAU-04) owns the
  size guard and messages.
- **Profile edit (`features/profile/profileService.ts`, `profileEdit.ts`,
  MAU-04)**: `EditableName` sends `updateCustomerProfile(name, email)`; whether
  an emptied email is written as null or empty belongs to that package.
- **Review prompt (`features/orders/ReceiptScreen.tsx:155-165`)**: uses
  `isCompletedForReview(order.status, order.lazywaitSyncState)`; counts
  `received` and `preparing` as completed when sync state is `synced`.
