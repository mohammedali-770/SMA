# MUI-01 cross-references

- `apps/mobile/src/app/payment/return.tsx:65` writes a link-supplied session id
  into `sm.pendingCheckoutSession` before any verify. Same lock-out root as
  F-MCO-02-001 (`features/checkout/pendingSession.ts:203` keeps a session on any
  thrown verify, including the 404 that `payment-verify/index.ts:108` returns
  for a session the caller cannot see). Recorded here as F-MUI-01-001.
- `payment/return.tsx:58-59` acts on a legacy `order` id. The order-first flow
  is still live server-side: `payment-initiate/index.ts:483` builds
  `returnQuery: order=<id>`, and `payment-return/returnLink.ts:38` forwards it
  (F-MUI-01-002). The EFP package that owns payment-initiate may want to note
  whether that flow is still reachable from any client.
- `dev-fixture.tsx:136` mounts the real `CheckoutScreen`, whose mount effect
  (`CheckoutScreen.tsx:315-329`) calls `payments.verifySession` and
  `payments.abandonSession` from `services/api` directly, bypassing
  FixtureProvider. The development EAS profile points at the production
  project (`apps/mobile/eas.json:12`). F-MUI-01-003.
- `(tabs)/_layout.tsx:44` calls `accountDeletion.current()` on sign-in and on
  every return to foreground and swallows errors; the deletion-screen lock it
  feeds is MAU-01's (F-MAU-01-001 covers the missing iOS gesture lock on
  `_layout.tsx:42`).
- Every `loginHref`/`returnTo` value in this package was checked against
  `features/auth/returnPath.ts:30-81`: `/(tabs)/orders`,
  `/select?type=delivery`, `/checkout`, `/receipt/<uuid>`, `/profile/*`,
  `/account/delete` are all accepted.
- `LocationPickerMap.tsx:7-8` claims coordinates are validated by
  `place_order`: the last definition
  (`20260924120000_place_order_variant_availability.sql:248-259`, and the
  snapshot twin at `:743-752`) refuses a null coordinate and calls
  `point_in_active_delivery_zone` on the saved address's coordinates.
- `payment/checkout.tsx:77-80` builds the return host from `SUPABASE_URL`; the
  server builds the success and back URLs from its own `supabaseUrl`
  (`payment-initiate/index.ts:269-270`). Completion detection depends on these
  two hosts matching; the `spicymeal://payment/return` deep link that
  payment-return bounces to is the fallback detection
  (`features/checkout/webviewPolicy.ts:37`).
