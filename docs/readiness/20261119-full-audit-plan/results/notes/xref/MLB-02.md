# MLB-02 cross-references

- `apps/mobile/src/lib/observability/webCore.ts` is shared by two surfaces:
  the Expo web export (through `index.web.ts`, Metro platform resolution) and
  the staff console (`src/lib/observability/index.ts:26` imports
  `initWebObservability` from it). A change there ships in both web builds on
  merge (CLAUDE.md §13). Packages auditing the console observability (W\*)
  should treat F-MLB-02-003, -004 and -005 as applying there too.
- `webCore.ts` imports `webRoutes.ts` (`normalizeWebRoute`,
  `normalizeTransactionName`), which is in another package; it strips query
  and fragment and templates dynamic segments (`webRoutes.ts:59-85`).
- Callers of the observability API in the customer app:
  `src/app/_layout.tsx:14-18,56` (init and `wrapRoot`),
  `src/components/ObservabilityErrorBoundary.tsx:18,40` (render errors,
  capture-once held by the boundary), `src/lib/errors/reportFailure.ts:13,39`
  (passes the raw error message as `extra.technical`, bounded to 300
  characters), `src/features/checkout/CheckoutScreen.tsx:50,1071` (card
  checkout timeline, durations only), `src/components/LocationPickerMap.tsx:30,161`
  (map load failure reason), `src/app/dev-sentry.tsx:25-54` (dev route; its
  reachability in production belongs to that route's package).
- No code in `apps/mobile/src` calls `Sentry.setUser`, so `event.user` is
  never set; `sanitizeEvent`'s user branch is defensive only.
- The native SDK (`@sentry/react-native` 8.28.0) installs its own native
  `beforeSend` and Android `beforeBreadcrumb` that do no scrubbing
  (F-MLB-02-001). Any package auditing native config (`app.json`, EAS) should
  note that native-layer events bypass `sanitize.ts`.
- `navigationLatch.ts` is consumed through `src/lib/useNavigationLatch.ts`
  (another package); the wiring test in `navigationLatch.test.ts:73-109` pins
  the hook and four call sites by source text.
- `mapsLink.ts` delegates to `src/lib/maps.ts` (`buildDirectionsUrl`,
  `hasUsableCoordinates`), audited elsewhere.
