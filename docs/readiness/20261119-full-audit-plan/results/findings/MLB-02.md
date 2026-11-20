# MLB-02 findings: mobile lib (maps link, navigation latch, observability)

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv`, each line count
equal to the ledger: `apps/mobile/src/lib/mapsLink.ts` (1-17),
`navigationLatch.ts` (1-72), `navigationLatch.test.ts` (1-109), and under
`apps/mobile/src/lib/observability/`: `classify.ts` (1-84),
`classify.test.ts` (1-97), `config.ts` (1-116), `config.test.ts` (1-139),
`index.ts` (1-246), `index.web.ts` (1-130), `sanitize.ts` (1-253),
`sanitize.test.ts` (1-276), `webClassify.ts` (1-54), `webClassify.test.ts`
(1-38), `webConfig.ts` (1-121), `webConfig.test.ts` (1-119), `webCore.ts`
(1-291).

Method. Lenses §5.1 on every line and §5.5 (observability, session and
storage, navigation double-tap, bilingual, platform). Counterparts read at the
cited lines: `apps/mobile/src/lib/errors/reportFailure.ts:1-60` (the main
`captureException` caller, passes `failure.technical` as `extra`),
`apps/mobile/src/features/checkout/CheckoutScreen.tsx:1066-1078` (timeline
`captureMessage`), `apps/mobile/src/components/LocationPickerMap.tsx:155-167`
and `:91-125` (map failure reasons), `apps/mobile/src/components/ObservabilityErrorBoundary.tsx:25-50`,
`apps/mobile/src/lib/observability/webRoutes.ts:59-85`, `src/lib/observability/index.ts:26-48`
(Vite console caller of `webCore`), `docs/SENTRY_OBSERVABILITY.md:1-45`,
`:190-240`, and the installed SDK sources
`apps/mobile/node_modules/@sentry/react-native/ios/RNSentryStart.m:180-260`
and `apps/mobile/node_modules/@sentry/react-native/android/src/main/java/io/sentry/react/RNSentryStart.java:150-285`
(`@sentry/react-native` 8.28.0, per its `package.json`). A search for
`Sentry.setUser`, `Sentry.` and `@sentry` across `apps/mobile/src` outside
this directory found only comments and the Android mapping test (known
positive: the same search finds `Sentry.init` inside this directory), so no
code sets a Sentry user and no code bypasses the wrapper.

Executed locally only (no network, no database needed for this package):

- `vitest run` on the six test files of this package: 6 files, 116 tests, all
  pass. The installed-SDK case in `config.test.ts:133` ran rather than
  skipped (`expoRouterIntegration.js:5` holds `INTEGRATION_NAME = 'ExpoRouter'`).
- A probe on scratch copies of `sanitize.ts`, `classify.ts` and
  `webClassify.ts` under Node 22 type stripping (results quoted in the
  findings below).
- Six mutants on scratch copies (`sanitize`, `classify`, `webClassify`,
  `navigationLatch` and their tests, run with `vitest --root <scratch>`):
  dropping the `ui.*` breadcrumb drop, dropping the `05` phone pattern,
  removing the web always-capture override and leaving the latch timer running
  on release are each killed; removing the fragment split from `sanitizeUrl`
  and removing the `try again` alternative from `classify.ts:38` both survive
  (F-MLB-02-004). Scratch directory removed afterwards.

Nothing in this package computes a price, total, discount or loyalty figure,
holds a session token, or shows a user-visible string, so the trust-boundary,
storage and bilingual parts of §5.5 have no subject here. The double-submit
part does: `navigationLatch.ts` is the double-tap guard for navigation and is
correct (see coverage note).

### F-MLB-02-001 The "every outgoing event" scrubbing contract does not cover native-layer Sentry events

- Severity: low
- Aspect: privacy and data handling; truth of comments
- Where: `apps/mobile/src/lib/observability/sanitize.ts:5-11` (header claim);
  `apps/mobile/src/lib/observability/index.ts:15-19`, `:119-136`
  (`initObservability` hooks); `apps/mobile/node_modules/@sentry/react-native/ios/RNSentryStart.m:232-256`;
  `apps/mobile/node_modules/@sentry/react-native/android/src/main/java/io/sentry/react/RNSentryStart.java:260-270`
- Effective: yes
- What is wrong: `sanitize.ts:5` says both layers are "applied to every
  outgoing event, transaction and breadcrumb". They are applied by the JS
  `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb` callbacks in
  `index.ts:119-136`, which run only for events created in the JavaScript
  layer. Events the native SDKs create themselves (native crashes, Android
  ANRs, iOS app hangs) and the breadcrumbs the native SDKs record are filtered
  only by the native callbacks the React Native package installs, and those
  callbacks do no scrubbing.
- Evidence: `RNSentryStart.m:234` `SentryBeforeSendEventCallback userBeforeSend = options.beforeSend;`,
  then `:236` `// Unhandled JS Exception are processed by the SDK on JS layer`
  and `:256` `return userBeforeSend(event);`: the native `beforeSend` drops only
  JS duplicates and otherwise returns the event or a native user callback. The
  app installs no native callback (no native init; `apps/mobile/app.json:50` only registers
  the `@sentry/react-native/expo` plugin). `RNSentryStart.java:260-269`: the
  Android `setBeforeBreadcrumb` drops only `http` crumbs to the DSN or the dev
  server and returns every other breadcrumb unchanged. JS breadcrumbs synced to
  native are already filtered by the JS hook; native-recorded ones are not.
- How to reproduce or confirm: read the two native files above. On a device
  build, force a native crash (the `/dev-sentry` route or a test native module)
  and inspect the stored event in Sentry: its breadcrumbs and contexts will not
  show the `[redacted…]` markers for native-recorded data.
- Impact: what a native crash or hang carries (native stack, device and OS
  context, native breadcrumbs, for example iOS network breadcrumbs from the
  URL loading system that React Native's `fetch` uses) reaches Sentry
  unscrubbed. No customer field is known to appear there today; the defect is
  that the documented guarantee is wider than the mechanism, so a reader of
  `sanitize.ts` or `docs/SENTRY_OBSERVABILITY.md` "Never send" would assume a
  barrier that native events do not pass through.
- Confidence: likely. The bypass is read from the installed SDK source;
  whether any native breadcrumb carries a query string or other personal data
  needs one inspected native event from a device build.
- Suggested fix: narrow the comment to JavaScript-layer events, and decide
  whether native network breadcrumbs should be turned off or filtered natively
  (a native `beforeBreadcrumb` or the SDK's native options).
- Live step implied: any native-option change ships only in a new EAS build
  (§5 owner action); reading a real native event in Sentry is a dashboard read.

### F-MLB-02-002 Value-pattern and key-name redaction miss common renderings of phone numbers, locations and names

- Severity: low
- Aspect: privacy and data handling; inputs (non-ASCII digits)
- Where: `apps/mobile/src/lib/observability/sanitize.ts:19-38`
  (`isSensitiveKey`), `:58-69` (`VALUE_PATTERNS`), `:82` (`sanitizeText`);
  claim at `apps/mobile/src/lib/observability/index.ts:15-17`
- Effective: yes
- What is wrong: `index.ts:17` says passing raw provider errors "cannot leak
  PII". The value patterns match only unbroken ASCII forms: `:59`
  `/\+?9665\d{8}\b/g`, `:60` `/\b05\d{8}\b/g`, `:62` `/\+\d{10,15}\b/g`, and
  `:69` needs a comma between the two coordinates. JavaScript `\d` without the
  `u` flag matches only ASCII digits. The key list has no entry for a person's
  name or free text the customer writes (`name`, `full_name`, `note`, `notes`,
  `delivery_instructions`) or for `ip`.
- Evidence: probe on a scratch copy, `sanitizeText` output: a Saudi mobile
  number written with spaces in the international form, the same number with
  spaces in the national `05` form, the national form written in Arabic-Indic
  digits, the international form in Arabic-Indic digits, and the nine-digit
  form without the leading zero all come back unchanged; the unbroken national
  form returns `[redacted-phone]`. `lat 24.71355 lng 46.67529` comes back
  unchanged, while the comma form returns `[redacted-coords]`.
  `sanitizeObject({ name, full_name, note, ip, delivery_instructions })`
  returns every value unchanged.
- How to reproduce or confirm: copy `sanitize.ts` to a scratch directory and
  call `sanitizeText` and `sanitizeObject` on the inputs above with
  `node --experimental-strip-types`.
- Impact: the sanitizer is the only barrier between error text and Sentry
  (`reportFailure.ts` sends `failure.technical`, the raw error message, as
  `extra.technical`). If a server or SDK error ever echoes a phone number
  typed with spaces or Arabic-Indic digits, a name, a note or a location, it
  reaches Sentry. No current error source was found that does so (bounded
  rather than dismissed: this package does not enumerate every server error
  message).
- Confidence: confirmed for the gaps (probe output); suspected for any actual
  leak, which would need an enumeration of the error messages that reach
  `reportFailure`.
- Suggested fix: normalise Arabic-Indic digits and strip separators before the
  phone patterns, add the name, note and instruction keys, and reword the
  `index.ts:17` claim to what the patterns achieve.
- Live step implied: a new EAS build for native; the web build ships on merge
  (CLAUDE.md §13).

### F-MLB-02-003 The "expected error" list silences unrelated server faults on every capture path

- Severity: low
- Aspect: failure visibility; correctness
- Where: `apps/mobile/src/lib/observability/classify.ts:28`, `:35`, `:38`,
  `:49-58`; applied in `apps/mobile/src/lib/observability/index.ts:119-126`
  and `apps/mobile/src/lib/observability/webCore.ts:145-151`; inherited by
  `apps/mobile/src/lib/observability/webClassify.ts:42-49`
- Effective: yes
- What is wrong: `classify.ts:18-19` says the list is "Deliberately
  conservative: anything not matched is captured — silence is the failure mode
  we least want". Three patterns match on a single word anywhere in the
  message: `:28` `/\babort(?:ed)?\b/i`, `:35` `/refresh token/i` and the
  `try again (in|later)` alternative at `:38`. Because `beforeSend` applies the
  same classifier to every event, including unhandled errors and rejections,
  a matching fault is dropped entirely, not downgraded.
- Evidence: probe on scratch copies: `classifyError` and `classifyWebError`
  both return `expected` for "current transaction is aborted, commands ignored
  until end of transaction block", "Service unavailable, try again later" and
  "Request was aborted by server error"; "Edge Function returned a non-2xx
  status code" returns `capture`. Positive control for the server side: a
  search for "try again later" across `supabase/functions` and
  `supabase/migrations` finds only the order-rate-limit message at
  the server-input-bounds migration of 2026-10-05 (`…_server_input_bounds.sql:507`) and
  the cancelled-orders-guard migration of 2026-10-12 (`…_cancelled_orders_guard.sql:441`), which is a legitimate
  expected outcome; no Edge Function returns that phrase today.
- How to reproduce or confirm: as in F-MLB-02-002, call `classifyError` on the
  three messages.
- Impact: a database or upstream outage whose message carries one of these
  words is invisible in Sentry for every customer it affects. Today no known
  server message is hit, so the impact is latent.
- Confidence: confirmed for the classification; suspected for any real
  message being silenced.
- Suggested fix: anchor the patterns to the specific messages the app expects
  (the rate-limit text, the SDK abort error name), and keep unhandled errors
  out of the drop path or downgrade them to a breadcrumb plus a sampled event.
- Live step implied: a new EAS build for native; the web build ships on merge.

### F-MLB-02-004 The init wiring has no test, and two sanitizer and classifier branches are unpinned

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/lib/observability/index.ts:77-141` and
  `apps/mobile/src/lib/observability/webCore.ts:97-183` (no test);
  `apps/mobile/src/lib/observability/sanitize.test.ts:271-275` with
  `sanitize.ts:128-130`; `apps/mobile/src/lib/observability/classify.test.ts:23`
  with `classify.ts:38`; `apps/mobile/src/lib/observability/config.test.ts:20-22`
- Effective: yes
- What is wrong: the privacy-relevant decisions made inside `Sentry.init`
  (drop expected errors, drop `touch`/`ui.*`/`console` breadcrumbs, template
  navigation breadcrumbs and transaction names, sanitize transactions) are not
  executed by any test; only the `integrations` line is checked at source
  level (`config.test.ts:126-131`). A mutant that removes the fragment split
  from `sanitizeUrl` survives, because `sanitizeText` strips URL fragments
  again (`sanitize.ts:83`) and the test uses only absolute URLs, so a
  scheme-less URL with a fragment is unguarded. A mutant that removes the
  `try again` alternative survives, because the only fixture
  ("Rate limit exceeded, try again later") also matches `rate limit`.
  `config.test.ts:21` asserts
  `SENTRY_DSN` equals `process.env.EXPO_PUBLIC_SENTRY_DSN ?? DEFAULT_SENTRY_DSN`,
  the implementation expression restated.
- Evidence: a search for `initWebObservability|sanitizeEvent|classifyWebError`
  in `*.test.ts*` under `apps` and `src` finds `sanitize.test.ts` and
  `webClassify.test.ts` (known positives) and nothing for
  `initWebObservability`; a search for `beforeBreadcrumb|beforeSend` in test
  files finds nothing. Mutant results in the method section above.
- How to reproduce or confirm: apply either surviving mutant to a scratch copy
  and run `vitest --root <scratch>`; all tests pass.
- Impact: a regression in the hooks (for example, dropping the
  `shouldDropBreadcrumb` call or returning the unsanitized event) would pass
  CI and send unscrubbed data until noticed in Sentry.
- Confidence: confirmed (search with known positives; mutants run).
- Suggested fix: extract the four hook bodies into framework-free functions in
  `sanitize.ts` or a sibling and test them; add a scheme-less URL case and a
  try-again-only fixture.
- Live step implied: none.

### F-MLB-02-005 Native and web configuration diverge on empty DSN and init failure, and two comments name the wrong module

- Severity: info
- Aspect: correctness; truth of comments; duplicate rules
- Where: `apps/mobile/src/lib/observability/config.ts:19`;
  `apps/mobile/src/lib/observability/index.ts:77-141`;
  `apps/mobile/src/lib/observability/webCore.ts:97-109`, `:179-182`;
  `apps/mobile/src/lib/observability/webConfig.ts:12-13`, `:83`
- Effective: yes
- What is wrong: native uses `process.env.EXPO_PUBLIC_SENTRY_DSN ?? DEFAULT_SENTRY_DSN`
  (`config.ts:19`), so an override set to an empty string makes `hasDsn`
  false (`index.ts:89`) and silently disables native Sentry; the web core
  treats empty as absent, `(input.dsn ?? '').trim() || WEB_DEFAULT_SENTRY_DSN`
  (`webCore.ts:109`). The web init is wrapped in `try`/`catch` "Telemetry must
  never take the app down" (`webCore.ts:179-181`); the native init
  (`index.ts:77-141`), called at module scope from `apps/mobile/src/app/_layout.tsx:18`, is not.
  `webConfig.ts:12` and `:83` refer to `../config`; the module is the sibling
  `./config` (as `webConfig.test.ts:2` imports it).
- Evidence: the lines quoted. The Vite caller `src/lib/observability/index.ts:26`
  imports only `webCore`, so the separation the `webConfig.ts` comment exists
  to protect does hold.
- How to reproduce or confirm: read the lines; `resolveWebEnvironment` and
  `isWebSentryEnabled` parity is tested (`webConfig.test.ts:84-97`), the DSN
  handling is not.
- Impact: a misconfigured empty EAS variable would turn native crash reporting
  off with no signal; no such variable is known to exist.
- Confidence: confirmed for the code; unknown whether any EAS profile sets the
  variable (dashboard state, not read).
- Suggested fix: use the web core's empty-as-absent rule on native and guard
  native init the same way; correct the two comments.
- Live step implied: none for the comments; a new EAS build for native code.

## What could not be verified

- What a native crash or hang event actually contains in Sentry (F-MLB-02-001):
  needs a device build and a dashboard read, neither allowed here.
- Whether `@sentry/react-native` 8.28 with `sendDefaultPii: false` keeps the
  device name and IP out of native events: SDK-internal behaviour of
  sentry-cocoa and sentry-android, whose sources are not in this tree.
- Whether any EAS or Vercel environment sets `EXPO_PUBLIC_SENTRY_DSN`,
  `EXPO_PUBLIC_SENTRY_ENV` or `EXPO_PUBLIC_SENTRY_DEV`: dashboard state.
- The full set of error messages that reach `reportFailure` (bounds the
  practical impact of F-MLB-02-002 and F-MLB-02-003): other packages.
