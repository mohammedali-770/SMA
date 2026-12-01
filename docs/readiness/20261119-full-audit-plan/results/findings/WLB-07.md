# WLB-07 findings: console lib (payment, product images, PWA push, reports, roles, staff APIs)

Package files (pinned commit `fe53628`): the 22 files under `src/lib/` listed in `PACKAGES.md` §WLB-07.

Current tree (`50a2241`, `auditcur3`): 18 of the 22 files are byte-identical (`cmp -s`). Four differ: `productImages.ts` and its test (the origin check that fixes F-WLB-07-002, as F-TAA4-005), and `reports.ts` and its test (a new `buildProductSales`, F-TAA4-006, outside this package's pinned code).

Server checks behind every client call in this package were read in `results/dynamic/effective-schema.sql` and in `supabase/functions/staff-accounts/index.ts`: `admin_list_staff`, `admin_search_role_candidates`, `admin_set_user_role` and `admin_list_role_change_audit` each raise `42501` unless `public.is_admin()`; `admin_list_orders_for_range` raises unless `public.is_staff()`; the `staff-accounts` function asks `is_admin()` as the caller (`index.ts:74-88`); the `product-images` storage policies require `public.is_admin()` (the 2026-08-27 `…_product_images_bucket.sql:50-61`). No control in this package is hidden in the UI but open in the API.

Nothing was executed. Vitest was not run because it writes a cache under `node_modules`, outside `results/`; the local database was not needed (no finding here depends on SQL behaviour). Base64url test vectors in `pushSubscription.test.ts` were checked by hand (`Ma-n` decodes to `31 af a7`, `-_8=` to `fb ff`).

## Summary

| ID  | Severity | Title                                                                                                          | Effective today |
| --- | -------- | -------------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | low      | `src/lib/payment.ts` header names Moyasar as the payment path and claims a console checkout that is dead code   | yes             |
| 002 | low      | `productImagePathFromUrl` matched the bucket marker on any host, so a foreign URL resolved to our object        | no (fixed)      |
| 003 | low      | The picomatch reachability proof covers the web bundles only; its comment claims "every deploy path"           | yes             |
| 004 | low      | `registerServiceWorker.ts` has no test; its test seam is never called                                          | yes             |
| 005 | info     | `lazywaitRefOf` lets an empty or blank POS number hide a real Lazywait ref                                     | yes             |

No critical or high finding.

### F-WLB-07-001 `src/lib/payment.ts` header names Moyasar as the payment path and claims a console checkout that is dead code

- Severity: low
- Aspect: truth of comments, dead and duplicate code, documentation
- Where: `src/lib/payment.ts:2` and `:5` (file header); `src/lib/payment.ts:36-62` (`availableMethods`, `checkoutBlocked`, `clearIfUnavailable`); `src/context/AppContext.tsx:945` (`placeOrder`, its only caller); `apps/mobile/src/lib/payment.ts:1-4,53-105` (the divergent copy)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/payment.ts` is byte-identical; line 5 still reads "Online payment goes through Moyasar."
- What is wrong: three claims in the header are untrue. (1) `:5` "Online payment goes through Moyasar." CLAUDE.md §6 says the final provider has not been selected and that the Moyasar integration is inert; §14 forbids text describing Moyasar as the provider. (2) `:2` "shared by checkout + admin + order displays". The customer app does not share it: `apps/mobile/src/lib/payment.ts:2-4` says it "Started as a mirror of the console's src/lib/payment.ts" and has since diverged (a `platform` argument on every availability helper, `onlineSupportedOn`, `rememberedPreselection` and `parseRememberedMethod`). (3) The console has no checkout. `placeOrder` in `AppContext.tsx:945` is the only caller of `availableMethods` and `clearIfUnavailable` (besides the effect at `:826`), and nothing calls `placeOrder`. `checkoutBlocked` has no console caller at all. So the "customer chooses" rule documented at `:9-19` is pinned by `payment.test.ts` for code that never runs, while the copy that does run carries a different rule (online may be preselected from memory).
- Evidence: `grep -rn "placeOrder\|selectedPaymentMethod\|setSelectedPaymentMethod" src --include=*.tsx --include=*.ts | grep -v src/context/AppContext.tsx` printed nothing; the same grep without the exclusion finds `AppContext.tsx:166,945,1348` (known positive). `grep -rlw checkoutBlocked src` finds only `src/lib/payment.ts` and `src/lib/payment.test.ts`. `apps/mobile/src/lib/payment.ts:19-25` "AMENDED 2026-11-19 … a returning customer's OWN last choice is remembered, and preselected only when it was ONLINE." The two `paymentDisplayState` and `paymentMethodLabel` copies are identical (console `:71-92`, mobile `:114-135`), and those are the parts the console really uses (`OrdersTable.tsx:103`, `OrderReceiptModal.tsx:78`, `LiveOrdersPanel.tsx:59-105`).
- How to reproduce or confirm: run the two greps above in the pinned tree; compare `src/lib/payment.ts` with `apps/mobile/src/lib/payment.ts` side by side.
- Impact: a reader is told that a provider was chosen when it was not, and that a "shared" rule protects checkout when the protected code is unreachable and the reachable copy follows a newer, different rule. No customer effect.
- Confidence: confirmed
- Suggested fix: drop the Moyasar sentence; describe the file as the console's display helpers; delete the console checkout helpers with the dead `placeOrder` path, or state that the mobile copy is the authoritative one.
- Live step implied: none

### F-WLB-07-002 `productImagePathFromUrl` matched the bucket marker on any host

- Severity: low
- Aspect: inputs, correctness
- Where: `src/lib/productImages.ts:69-76` (`productImagePathFromUrl`); caller `src/lib/api.ts:1295-1298` (`removeByUrl`); `src/lib/productImages.test.ts:85-114`
- Effective: no (fixed in the current tree)
- Fixed since the pinned commit: yes. `auditcur3/src/lib/productImages.ts:75-93` parses both URLs, requires `parsed.origin === project.origin` and a pathname that starts with the marker, and fails closed without a project URL; `auditcur3/src/lib/api.ts:1349` passes `import.meta.env.VITE_SUPABASE_URL`; `auditcur3/src/lib/productImages.test.ts:110-127` adds the foreign-host cases. Recorded earlier as F-TAA4-005.
- What is wrong: at the pinned commit the function searched for `/storage/v1/object/public/product-images/` anywhere in the string (`:72` `const at = url.indexOf(marker);`) and took what followed. A URL on another host, or a URL carrying ours in its query string, therefore resolved to a path in our bucket, contradicting the comment at `:60-68` ("we must never attempt to delete something we do not own"). The `products/` prefix check (`:75`) does not reject `products/../x`.
- Evidence: `:71-75` quoted above; the pinned test `:97-108` has no case with a foreign host that contains the marker, so the test could not fail on it.
- How to reproduce or confirm: in the pinned tree, `productImagePathFromUrl('https://evil.example/storage/v1/object/public/product-images/products/u1.jpg')` returns `'products/u1.jpg'` by reading `:70-75`.
- Impact: only an administrator writes `image_url`, and the bucket's delete policy requires `is_admin()`. The worst case is an administrator pasting a crafted URL and then replacing that image, which deletes one of our own menu photos still used by another product. Small.
- Confidence: confirmed by reading; not executed
- Suggested fix: already applied in the current tree.
- Live step implied: none (the console deploys on merge)

### F-WLB-07-003 The picomatch reachability proof covers the web bundles only; its comment claims "every deploy path"

- Severity: low
- Aspect: tests, truth of comments, dependencies
- Where: `src/lib/picomatchReachability.test.ts:11-27` (header) and `:76-81`, `:142-182`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/picomatchReachability.test.ts` is byte-identical, and `auditcur3/docs/DEPENDENCY_ADVISORIES.md:23` still carries the exception.
- What is wrong: the header says both audit gates except GHSA-fc5q-39xc-vjpf because "picomatch is a build/test-time library that never reaches a shipped bundle", and that the scan "fails the build — and so every deploy path — if picomatch's code is in any JavaScript it emitted" (`:13-19`). The scan runs only inside `npm run build` on `dist` (`package.json:11`, asserted at `:80`), which holds the console and the Expo WEB export. The native iOS and Android bundles are built by EAS, which does not run `npm run build` (`apps/mobile/package.json` has no `eas-build-*` hook) and nothing scans their JavaScript. The third proof (`:142-182`) checks only direct imports from `src` and `apps/mobile/src`, not transitive runtime imports, and `docs/DEPENDENCY_ADVISORIES.md:154` records that `react-native` itself depends on `tinyglobby`. So for the mobile tree the exception rests on the web export standing in for the native bundle.
- Evidence: `grep -rn "bundle-forbidden" .github/workflows/*.yml` finds only a comment (`production-gates.yml:53`); `grep -n "eas-build\|postinstall" apps/mobile/package.json` prints nothing. `docs/DEPENDENCY_ADVISORIES.md:155` "Measured 2026-11-18 on `npm run build` output: 16 JavaScript files, the admin console and the Expo web export".
- How to reproduce or confirm: build a native bundle locally (`npx expo export --platform ios` in `apps/mobile`) and run `node scripts/bundle-forbidden-libs.mjs` on its output. Not done here.
- Impact: picomatch probably does not ship natively (Metro bundles only reachable modules, and the codegen script is not loaded), but the proof does not show it, and the comment says it does. If it did ship, the ReDoS needs an attacker-controlled glob, which the app does not take, so the practical risk is small.
- Confidence: likely (the gap in the proof is confirmed; whether picomatch is in the native bundle is unknown)
- Suggested fix: scan a native export (`expo export --platform ios,android`) in CI with the same signatures, or narrow the comment and the advisory record to the web bundles.
- Live step implied: none

### F-WLB-07-004 `registerServiceWorker.ts` has no test; its test seam is never called

- Severity: low
- Aspect: tests, dead code
- Where: `src/lib/pwa/registerServiceWorker.ts:14-33` (`registerConsoleServiceWorker`, `register`, `resetServiceWorkerRegistrationForTests`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/pwa/registerServiceWorker.ts` is byte-identical and `auditcur3/src/lib/pwa/` still has no test for it.
- What is wrong: the file exports a test seam (`:30-33` "Test seam: forget the memoised registration.") that no file calls. The three properties the comments promise (registered at most once under StrictMode, `:11`; every failure swallowed so the console still starts, `:5-8`; scope `/`, `:23-24`) are pinned by nothing. `serviceWorkerPush.test.ts` tests the worker itself, not its registration.
- Evidence: `grep -rln "resetServiceWorkerRegistrationForTests\|registerConsoleServiceWorker" src` finds only `src/main.tsx` and the file itself, in both trees.
- How to reproduce or confirm: make `register()` rethrow, or drop the `inFlight` memo, and run the unit suite; nothing fails.
- Impact: a regression that throws from registration would leave the console's start in `main.tsx:25` unaffected only because the call is `void`ed; a rejected promise would be unhandled. A lost memo would register twice, which browsers tolerate. Small.
- Confidence: confirmed (search checked against a known positive, `src/main.tsx`)
- Suggested fix: a small jsdom test with a stub `navigator.serviceWorker.register` covering the memo, the swallowed rejection and the scope; or remove the unused seam.
- Live step implied: none

### F-WLB-07-005 `lazywaitRefOf` lets an empty or blank POS number hide a real Lazywait ref

- Severity: info
- Aspect: correctness
- Where: `src/lib/reports.ts:129-131` (`lazywaitRefOf`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/reports.ts:129-131` is the same.
- What is wrong: `(o.lazywaitOrderNumber ?? o.lazywaitRef ?? '').trim()` falls through only on null or undefined. An order number of `''` or `'  '` returns `''` even when `lazywaitRef` holds a value, which contradicts the comment at `:126-127` ("else the Lazywait ref id"). `mapReportOrder` (`:81-82`) maps only null to undefined. The test at `reports.test.ts:62` blanks both fields together, so it cannot see the case.
- Evidence: the lines quoted above.
- How to reproduce or confirm: `lazywaitRefOf({ lazywaitOrderNumber: '', lazywaitRef: 'x' })` returns `''` by reading.
- Impact: only if the sync writes an empty POS number, which this package cannot tell (unknown: not checked against `lazywait-sync`). The report would show no POS reference for a synced order.
- Confidence: confirmed for the function; whether such data exists is unknown
- Suggested fix: trim each value and fall through on empty.
- Live step implied: none
