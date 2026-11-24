# A5

Scope: customer mobile app, `apps/mobile/src`. Worktree branch `audit/full-20261119-results`. No mismatch with the default branch noticed.

## Files read

All paths relative to `apps/mobile/src`. Every line read.

- `app/payment/checkout.tsx` (262 lines) - findings (none own; see F-TA5-001 for the return path it hands to). In-app payment WebView. Checked: invoice URL comes from an in-memory handoff keyed by a strict-UUID route param, never a param or storage; every navigation goes through `decideNavigation`; `originWhitelist=['*']` is deliberate and explained; no injected JS; dev logging is hostname only; completion is only a signal, the server `payment-verify` decides.
- `app/payment/return.tsx` (117 lines) - findings F-TA5-001, F-TA5-003. Deep-link landing for `spicymeal://payment/return`. Checked: params are strict-UUID checked; the route trusts no status param; receipt navigation uses a validated UUID. The weaknesses are what it WRITES from an unauthenticated link (pending-session pointer, cart clear).
- `features/checkout/webviewPolicy.ts` (158 lines) - clean. Pure allow-list: https only, exact return host plus path-segment-prefix match, any other `spicymeal:` target blocked, `about:blank/srcdoc` inert. Host-suffix and `-evil` path tricks are handled. Accepting every other https host is a documented design decision for 3-D Secure (info only, see Cross-references).
- `components/AuthGate.tsx` (60 lines) - clean. Redirects to `loginHref(pathname)`; waits during `loading` so a cold-start deep link is not bounced. `payment/return` is deliberately ungated (documented); the server calls it makes carry the user JWT, so signed-out they 401 and the screen routes to `/checkout`, which is gated.
- `features/auth/returnPath.ts` (92 lines) - clean. Allow-list of tab, stack, `receipt/<uuid>`, `profile/address/<uuid|new>` and `/select?type=`. Refuses `//`, `\`, `:`, `@`, `%`, `#`, whitespace and control characters, and a second `?`. No open redirect.
- `app/_layout.tsx` (56 lines) - clean. Providers, `NotificationTapBridge` mounted once, stack screen list. No dev route registered by name, so they resolve only by file-based routing.
- `app/(tabs)/_layout.tsx` (79 lines) - clean. Guest access is intentional. Deletion-pending check uses `accountDeletion.current()` under the user's JWT. `loginHref('/select?type=delivery')` passes the allow-list.
- `app/index.tsx` (120 lines) - clean. Intro then redirect to tabs.
- `app/dev-sentry.tsx` (103 lines) - clean. `if (!__DEV__) return <Redirect href="/" />` before any body. See Q1 below.
- `app/dev-fixture.tsx` (195 lines) - clean. Gate `resolveFixtureGate(__DEV__, fixture)` runs before any scene; every handler is a no-op; the payment return screen is deliberately not a scene.
- `app/dev-preview.tsx` (114 lines) - clean. `if (!__DEV__) return <Redirect>`; static mock data, no API calls.
- `dev/fixtureGate.ts` (104 lines) - clean. Fails closed; production checked first.
- `types/db.ts` (253 lines) - clean. Type declarations only, no runtime code, no server calls. (The brief's `services/db.ts` does not exist; `services/api.ts` was read only for the payment, idempotency and `begin_checkout_session` call sites.)
- `utils/uuid.ts` (33 lines) - finding F-TA5-004 (info). See Q2.
- `features/notifications/NotificationTapBridge.tsx` (58 lines) - clean. Taps go through `resolveNotificationRoute` (`features/notifications/notificationPolicy.ts:56`). See Q4. Exactly-once keyed handling; cold-start response cleared.
- `lib/supabase.ts` (65 lines) - clean. Publishable key only, session in keystore storage, `detectSessionInUrl:false`, foreground-only auto-refresh.
- `lib/env.ts` (49 lines) - clean. Only `EXPO_PUBLIC_*` public values; a non-`sb_publishable_` key (including a pasted secret key) is treated as missing.

Supporting reads (not audited in full): `features/checkout/pendingSession.ts`, `pendingSessionStore.ts`, `checkoutHandoff.ts`, `CheckoutScreen.tsx` (recovery and retry paths), `store/CartProvider.tsx`, `services/api.ts` (payment and `begin` call sites), `supabase/functions/payment-verify`, `payment-initiate`, `payment-return` (ownership gates only).

### Server enforcement of the calls reached from these files

- `payments.verifySession` (`payment-verify`): reads `checkout_sessions` through the caller's JWT client, so RLS `checkout_sessions_select_own` (`supabase/migrations/20260712160000_checkout_sessions.sql:73-74`) limits it to the caller's own session; a foreign id answers 404 (`supabase/functions/payment-verify/index.ts:106-108`). Service-role work is not reached for a session the caller cannot see.
- `payments.initiateSession` (`payment-initiate`): the ownership gate runs first, `supabase/functions/payment-initiate/index.ts:65-69`.
- `checkout.begin` (`begin_checkout_session`, idempotency key): uniqueness is `(customer_id, idempotency_key)`, `supabase/migrations/20260707121400_order_idempotency.sql:14-16`, and the lookups are by `customer_id` (`20260826110000_checkout_zero_total_idempotency.sql:92`).
- Money state is never decided client-side: the amount comes from `checkout_sessions.total` (server computed) and "paid" comes only from `payment-verify`.

### Extra questions

1. **Dev, fixture and sentry routes in a production build.** Not usable. `dev-sentry`, `dev-fixture` and `dev-preview` are bundled as files, but each returns `<Redirect href="/" />` when `__DEV__` is false before rendering anything; `dev-fixture` additionally needs an explicit `?fixture=` scene. Release native builds and the web export (`scripts/export-web.js` runs `expo export` with no `--dev`) have `__DEV__ === false`. A user can reach nothing and trigger nothing. In a dev client the only actions are a Sentry test message, a handled test exception and a confirmed test crash; the fixtures use no-op handlers and mock data. `fixtureSafety.test.ts` exists to pin this. Residual note: the routes exist at `/app/dev-sentry` etc. on the web and answer with a redirect, which is harmless.
2. **`uuid.ts` and `Math.random`.** `uuidv4()` is used only for the cart idempotency key (`store/CartProvider.tsx:31,56`). It is not a secret and not a payment key. The server scopes it by customer (unique index on `(customer_id, idempotency_key)`), so a guessable key cannot touch another customer's order. The `Math.random` fallback only runs where neither `crypto.randomUUID` nor `getRandomValues` exists, and no polyfill for them is installed. The checkout-session id the payment functions use is generated by the server, not by this helper. See F-TA5-004.
3. **Hostile link and payment return.** A hostile `spicymeal://payment/return` link cannot mark or show an order as paid: the route trusts no status, reads only a strict-UUID `session` or `order`, and "paid" is shown only when `payment-verify` answers paid for a session the caller owns (RLS above). The `order` form opens `/receipt/<uuid>`, which is RLS-limited and shows server state. It cannot open an arbitrary URL: only UUIDs are interpolated into internal routes, and `decideNavigation` blocks every `spicymeal:` path except the exact return link and every non-https scheme. It CAN write local state, which is F-TA5-001 and F-TA5-003.
4. **Notification tap.** Allow-listed. `resolveNotificationRoute` returns `/receipt/<uuid>` (strict UUID), `/(tabs)/orders`, or `/(tabs)`, and nothing else. It cannot reach the payment flow or an external URL.

## Findings

### F-TA5-001 A forged `spicymeal://payment/return?session=<uuid>` link overwrites the saved checkout pointer and wedges all ordering, cash included

- Severity: medium
- Where: `apps/mobile/src/app/payment/return.tsx:55-56`; consequence at `features/checkout/pendingSession.ts:196-205` (recovery treats a failed verify as "keep") and `features/checkout/CheckoutScreen.tsx:822-834` (every order, cash too, first resolves the pending session)
- Effective: yes (mechanism present today). The route is ungated, `scheme` is `spicymeal` (`apps/mobile/app.json:9`) and any web page, message or other app can open a custom-scheme link. Online payment being switched off today does not stop it: the persisted pointer blocks the cash path too.
- What is wrong: the return route persists whatever strict-UUID `session` the link carries as the device's single pending checkout (`savePendingSession(sid, Date.now())`), replacing any real in-flight session. Nothing checks that the session belongs to the signed-in customer. The next checkout entry asks `payment-verify` about it, the server answers 404 "Checkout session not found" (RLS hides it, `payment-verify/index.ts:106-108`), `invokePaymentFn` throws, `recoverPendingSession` catches that as "transient" and returns `resume`, and the customer is sent into `runOnlinePayment(<bogus id>)`, which fails again at `payment-initiate` (404, `payment-initiate/index.ts:69`). The error dialog's "Try again" calls `onResume`, which resumes the same id; `retryFresh` is offered only after a terminal outcome. A 404 is never terminal, so nothing clears the pointer.
- Evidence: `return.tsx:55` `if (sid) await savePendingSession(sid, Date.now());` ; `pendingSession.ts:200-203` `try { res = await deps.verify(...) } catch { res = null; // transient — keep the session` ; `CheckoutScreen.tsx:822-824` "Resolve any interrupted online payment FIRST — before creating ANY new order, cash included."
- Impact: one tap on a hostile link leaves the customer unable to place any order from that app install until app data is cleared or the app reinstalled. It also drops the pointer to a real in-flight online charge, so a captured payment would no longer be resolved by recovery on that device (the server webhook/verify path is the remaining safety net; it is frozen/inert at present).
- Confidence: confirmed by reading the full chain; not run on a device.
- Suggested fix: treat a 404/"not found" from verify as terminal for the pending-session pointer (clear it); do not let the return link replace an existing different pending session, and only accept the link's session after verify proves the caller owns it; scope the stored pointer to the user id.

### F-TA5-002 The saved checkout pointer is device-wide, not per user, and is not cleared on sign-out, so the next account on the phone inherits it and is wedged the same way

- Severity: medium
- Where: `apps/mobile/src/features/checkout/pendingSession.ts:20` (`PENDING_SESSION_KEY = 'sm.pendingCheckoutSession'`, single key), `store/AuthProvider.tsx:149-157` (sign-out clears auth state only; no other code outside checkout calls `clearPendingSession`)
- Effective: yes, under a shared-device condition (customer A signs out with an unresolved or abandoned online checkout, customer B signs in).
- What is wrong: the record holds only `sessionId`, `at`, `cartKey` with no user id. Under B's JWT the server cannot see A's session (RLS `checkout_sessions_select_own`), so the result is the 404 loop in F-TA5-001: B's first checkout, cash included, is routed into resuming A's session. Conversely A's record is meaningless to B and survives sign-out and account deletion.
- Evidence: `grep` for `clearPendingSession`/`PENDING_SESSION_KEY` outside the checkout files finds only `app/payment/return.tsx`; `AuthProvider.signOut` calls `auth.signOut()` and dispatches, nothing else.
- Impact: wrong-account state after sign-out/in; a second customer on a family or shared phone cannot order until app data is cleared. No data from A is exposed to B (the server refuses it).
- Confidence: likely (static reading; the 404 path is the same one as F-TA5-001).
- Suggested fix: store the user id in the record and ignore or clear it when it differs from the current session user; clear it on sign-out and account deletion.

### F-TA5-003 The legacy `?order=<uuid>` return link clears the cart on an unauthenticated link, with no verification

- Severity: low
- Where: `apps/mobile/src/app/payment/return.tsx:49-51`
- Effective: yes
- What is wrong: for any strict UUID in `order`, the route calls `cart.clear()` and replaces to `/receipt/<id>` before anything is verified. The UUID need not belong to the customer or exist. The comment says the order "already exists server-side", which a hostile link does not guarantee.
- Evidence: `if (orderId) { cart.clear(); router.replace(`/receipt/${orderId}`); return; }`
- Impact: a link opened by accident or by a hostile page empties the customer's cart and lands on an error receipt screen (the receipt read itself is RLS-limited, so no data leaks and nothing is shown as paid). Nuisance only.
- Confidence: confirmed
- Suggested fix: clear the cart only after the receipt read proves the order belongs to the caller and is paid; or drop the legacy form if no current server path emits it.

### F-TA5-004 `uuidv4()` falls back to `Math.random` when no crypto RNG exists

- Severity: info
- Where: `apps/mobile/src/utils/uuid.ts:19-21`
- Effective: no (security-wise). The id is only the cart idempotency key (`store/CartProvider.tsx:31,56`), is unique per `(customer_id, key)` server-side (`20260707121400_order_idempotency.sql:14-16`), and is not a secret or a payment key. No `expo-crypto` or `react-native-get-random-values` is installed, so whether the fallback runs depends on the Hermes runtime exposing `globalThis.crypto`.
- What is wrong: nothing exploitable; a colliding or guessed key could at worst return the same customer's own earlier order.
- Evidence: `for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);` and the file's own comment that it is "not to be a security token".
- Impact: none today. It would matter only if someone later used this helper for a token or a server-trusted id.
- Confidence: confirmed
- Suggested fix: none required; optionally add `expo-crypto` so the fallback is never taken, and keep the "not a secret" warning.

## Cross-references

- `payment-verify` (edge-function area): a missing/foreign session returns HTTP 404 with a message that the client reads as "transient". Whoever audits that function and `invokePaymentFn` error mapping should decide on a distinct, machine-readable not-found/terminal answer (links to F-TA5-001/002).
- `CheckoutScreen.tsx` owner: `retryFresh` is reachable only after a terminal outcome; an "error" dialog offers only resume. A user-facing way to discard an unresolvable pending session is missing.
- Payment freeze (CLAUDE.md section 6): F-TA5-001/002 live in payment-recovery client code. Any fix touches payment behaviour and needs an owner exception before work starts.
- Web export `/app`: the payment-return and dev routes are reachable as URLs there; the same link-driven writes apply on web (AsyncStorage maps to `localStorage`).
- Info for the WebView reviewer: `webviewPolicy.ts` allows any https host by design (3-D Secure issuer pages), and the app loads whatever https `checkoutUrl` the server returns without checking it is a Moyasar host. This relies on `payment-initiate` returning only the invoice URL.
- Cart persistence (`store/CartProvider.tsx`, `CART_KEY`) is also not user-scoped or cleared on sign-out (seen, not audited here) - for the store/state reviewer.
