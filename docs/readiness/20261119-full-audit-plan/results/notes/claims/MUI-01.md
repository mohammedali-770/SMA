# MUI-01 claims checked

| Where | Claim | Result |
| --- | --- | --- |
| `AuthGate.tsx:13-14` | Applied to checkout, receipt/[id], profile/\*, account/delete | True: all six route files wrap in AuthGate |
| `AuthGate.tsx:16-28` | Not applied to auth, legal, payment/return, index, tabs, select, cart, product | True for every listed route |
| `AuthGate.tsx:29` | `dev-*` excluded from production builds | False: bundled and registered, runtime redirect only (F-MUI-01-006) |
| `dev-fixture.tsx:4-5`, `:20-21` | No network or backend; never touches a payment session | False for the checkout scenes (F-MUI-01-003) |
| `dev-preview.tsx:17-20` | Whole-screen fixtures await exported contexts | Stale: done by FixtureProvider (F-MUI-01-006) |
| `dev-sentry.tsx:4-7` | Release builds redirect home | True by the `__DEV__` gate; release bundle not built to confirm stripping |
| `(tabs)/orders.tsx:20-23` | 5 of 5 direct loads on SDK 58 sent an unauthenticated query, 0 of 5 on SDK 57 | Unknown: a measurement, not reproducible from the tree |
| `(tabs)/_layout.tsx:31-36` | Consent screen before OS prompt; no location prompt here | True for this file: no Location import, consent modal blocked under the order-type popup |
| `payment/checkout.tsx:7-8` | Never reads card data, never injects JS | True: no injectedJavaScript, injectJavaScript or onMessage on the payment WebView |
| `payment/checkout.tsx:197-204` | Apple Pay refused beside injected scripts until iOS 16; app floor iOS 16.4 | Unknown: release-note citation not checked |
| `payment/return.tsx:11-14` | Trusts nothing from the redirect except a strict-UUID id | True as to parsing, but the id is persisted before it is verified (F-MUI-01-001) |
| `LocationPickerMap.tsx:7-8` | Coordinates validated server-side by place_order | True: null check and zone check in the last definition |
| `LocationPickerMap.tsx:181-182` | onChange published even if recenter is not yet defined | True, and the visible pin then disagrees (F-MUI-01-005) |
| `Header.tsx:90-95` | No-history back goes home with dismissTo | True: `resolveBack` returns `home`, tested in headerBack.test.ts |
