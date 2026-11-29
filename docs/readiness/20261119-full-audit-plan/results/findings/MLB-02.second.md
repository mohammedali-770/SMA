# MLB-02 second read: Mobile lib, observability (Sentry wiring, sanitizer, classifier)

Second, independent read of package MLB-02 at the pinned commit (16 files, 2,162 lines), lenses PLAN 5.1 on every line plus 5.5. I did not open, list or grep anything under `results/` except the two files I wrote, so the first reader's findings did not shape this read. All 16 files are byte-identical in the current tree (`cmp` against `auditcur3`, default-branch tip 50a2241), so every finding below is still present today at the same path and line.

No critical or high finding. The package is a careful, well-tested privacy layer; what I found are gaps in what it can scrub or classify, one robustness hazard, test gaps and stale comments.

### F-MLB-02-S001 Phone numbers written with spaces, hyphens or Arabic-Indic digits are not scrubbed from free text

- Severity: low
- Aspect: X06 Privacy and data protection; X10 Input handling
- Where: apps/mobile/src/lib/observability/sanitize.ts:59-64 (`VALUE_PATTERNS`, the three phone patterns and the card-run pattern in `sanitizeText`)
- Effective: yes (`sanitizeText` is the value-pattern layer of `beforeSend`, `beforeSendTransaction`, `beforeBreadcrumb`, `applyContext` in index.ts and webCore.ts, and the admin console reuses it through webCore.ts)
- What is wrong: The phone patterns need an unbroken digit run: `/\+?9665\d{8}\b/`, `/\b05\d{8}\b/` and `/\+\d{10,15}\b/`. A number typed the way people write it, with spaces or hyphens, with a bracketed prefix, or in Arabic-Indic digits (JavaScript `\d` is ASCII only), matches nothing, and the 13-19 digit card pattern does not fire because the spaced number has only 10 to 12 digits. The file header (sanitize.ts:9-12) and the test names claim "phone numbers" are scrubbed without that limit.
- Evidence: sanitize.ts:59 `[/\+?9665\d{8}\b/g, '[redacted-phone]']`, :60 `[/\b05\d{8}\b/g, ...]`, :62 `[/\+\d{10,15}\b/g, ...]`. I imported the pinned sanitize.ts under Node 22 (`node --experimental-strip-types --no-warnings -e "const s = await import('<pinned path>/sanitize.ts'); ..."`, read-only, nothing written) and ran `sanitizeText` on a sentence containing a Saudi mobile number: the unspaced 05 form returned `[redacted-phone]`; the same number as `05X XXX XXXX`, as `+966 5X XXX XXXX`, as `966-5X-XXX-XXXX`, as `(05X)XXXXXXX` and written in Arabic-Indic digits each came back unchanged. `sanitize.test.ts:74-78` only covers the three unbroken forms.
- How to reproduce or confirm: Run the import above and call `sanitizeText` with a spaced or Arabic-digit number. The existing suite stays green because it never tries these inputs.
- Impact: A customer or staff phone number that appears in a thrown message, a `captureMessage` text or a breadcrumb in a spaced or non-ASCII form reaches Sentry (a third-party processor). I found no call site today that puts a phone number into an event: `reportFailure` sends `technical.slice(0, 300)` of the thrown message (lib/errors/reportFailure.ts:44-47) and the two `captureMessage` callers pass fixed text and timeline marks. So this is a weak backstop rather than a live leak. It matters more in the admin console, which handles customer records and shares this sanitizer.
- Confidence: confirmed that the gap exists (probe output above). Whether any real message carries such a number is suspected, not shown; a grep of error texts from the OTP and order RPCs would settle it.
- Suggested fix: Normalise separators before matching (strip spaces, hyphens and brackets inside digit groups, map Arabic-Indic and Persian digits to ASCII) or add patterns for separated Saudi and E.164 shapes, and add the cases to sanitize.test.ts.
- Live step implied: Native fix reaches customers only with the next EAS build; web and admin with a Vercel deploy. Both are owner-gated (CLAUDE.md section 5).
- Fixed since the pinned commit: no. Current tree apps/mobile/src/lib/observability/sanitize.ts:59-64 is identical.

### F-MLB-02-S002 The sensitive-key list misses name, note and body style keys, and over-matches short substrings

- Severity: low
- Aspect: X06 Privacy and data protection; X20 Dead code and drift
- Where: apps/mobile/src/lib/observability/sanitize.ts:19-29 and :34-38 (`SENSITIVE_KEY_PARTS`, `SENSITIVE_EXACT_KEYS`, `isSensitiveKey`); :55 (bearer/basic pattern); :114 (`return String(value)`)
- Effective: yes
- What is wrong: (a) Key-name redaction is a deny-list, and free-text identity fields are not on it. I ran `isSensitiveKey` on `name`, `full_name`, `recipient`, `note`, `notes`, `body`, `comment`, `details`, `ip`, `location`, `geo`, `coords`, `user`, `username`, `iban`: all returned false, so their values pass through and only the value patterns apply, which cannot recognise a person's name, a street or a delivery instruction. (b) The substring test over-matches: `tap` redacts `datapoints`, `card` redacts `discard_count` and `cardinality`, `otp` matches any key containing those letters. That is the safe direction but it erases diagnostics, and the test that says safe keys "pass through untouched" (sanitize.test.ts:26-34) lists only keys chosen not to collide. (c) The bearer pattern `\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}` also fires on ordinary English: "Basic information about the basic configuration failed" came back as "[redacted-auth] about the [redacted-auth] failed". (d) `sanitizeValue` ends with `return String(value)` for functions, which returns the function source text without `sanitizeText` (a function passed in `extra` would ship its source).
- Evidence: sanitize.ts:19-26 lists the key parts (`'address', 'street', 'latitude', ... 'customer', 'profile'`); there is no `name`, `note` or `body`. Probe output from the same Node import as S001: `isSensitiveKey('full_name') false`, `isSensitiveKey('note') false`, `isSensitiveKey('datapoints') true`, `sanitizeValue({fn: function ...})` returned the source string.
- How to reproduce or confirm: Same probe as S001 against `isSensitiveKey` and `sanitizeValue`.
- Impact: The file's contract (index.ts:15-19) is that callers pass codes and small scalars, and the two callers today do. The deny-list is the second line of defence if a future call site passes a record with a `name` or `notes` field; it would leak free text to Sentry with no test failing. Over-redaction only costs diagnosability.
- Confidence: confirmed (probe) for the list contents and the English false positive; impact on real data is suspected.
- Suggested fix: Decide explicitly whether free-text fields (`name`, `note`, `comment`, `body`, `details`, `instructions`) belong on the deny-list, or move to an allow-list for `extra`; tighten the `basic` match to require a credential-like token (digits or base64 shape) or the `Authorization` context; run `sanitizeText` over `String(value)`.
- Live step implied: Same as S001 (EAS build and Vercel deploy, owner-gated).
- Fixed since the pinned commit: no. Current tree sanitize.ts:19-38, :55, :114 identical.

### F-MLB-02-S003 The expected-error list is broader than its "deliberately conservative" comment, and the test pins the breadth

- Severity: low
- Aspect: X16 Observability and operations
- Where: apps/mobile/src/lib/observability/classify.ts:28 (`/\babort(?:ed)?\b/i`), :33 (`/invalid otp|otp.*(expired|invalid)/i`), :23-24 (`network request failed`, `failed to fetch`); classify.test.ts:13-14 (pins `'Aborted'`, `'Request aborted'`); webClassify.ts:46-48 inherits the list
- Effective: yes (applied in `beforeSend` on both platforms and in `captureException`)
- What is wrong: classify.ts:18-19 says the list is "Deliberately conservative: anything not matched is captured", but several patterns are unanchored substring matches on the whole message. `/\babort(?:ed)?\b/i` drops any message containing the word, including the PostgreSQL error "current transaction is aborted, commands ignored until end of transaction block" (a server-side bug signal) and a WebAssembly or runtime "Aborted(...)" crash text. `/otp.*(expired|invalid)/i` has no word boundary, so a message such as "footprint invalid" is classified expected. Separately, `Network request failed` and `Failed to fetch` are dropped everywhere, so a build whose Supabase URL, certificate or Content-Security-Policy is wrong would fail every request for every user and send no Sentry event at all (the web CSP has to carry the Sentry ingest origin, webConfig.ts:25-27, so on web even the reporting channel can be the thing that is blocked).
- Evidence: Probe through the pinned classify.ts: `classifyError(new Error('current transaction is aborted, commands ignored until end of transaction block'))` returned `expected`; `'Aborted(native code called abort())'` returned `expected`; `'footprint invalid'` returned `expected`; `'relation abortion'` returned `capture`. classify.test.ts:13 lists `'Aborted'` as a message that must be expected.
- How to reproduce or confirm: Import classify.ts as in S001 and call `classifyError`.
- Impact: A real server fault that happens to use one of these words, or a fleet-wide connectivity break caused by our own configuration, produces zero Sentry events. Operations then rely entirely on the server-side watchdog. Low because the cases are narrow and the trade-off for connectivity noise is deliberate.
- Confidence: confirmed (probe) for the mis-classification; the connectivity blind spot is a design trade-off I am recording, not a bug I can show firing.
- Suggested fix: Anchor the abort and otp patterns (for example `^aborted$`, `\bAbortError\b`, `\botp\b`), exclude the PostgreSQL `25P02` wording, and keep a low-rate sampled capture or a counter for network failures so a total outage is visible.
- Live step implied: Same as S001.
- Fixed since the pinned commit: no. Current tree classify.ts:28, :33 identical.

### F-MLB-02-S004 The sanitizer has super-linear cost on raw input and the telemetry API calls are not failure-isolated

- Severity: low
- Aspect: X09 Concurrency and reliability; X15 Performance and cost
- Where: apps/mobile/src/lib/observability/sanitize.ts:57 (email pattern) and :96-115 (`sanitizeValue`); index.ts:158-170, :200-207, :233-246 (`captureException`, `setOperationalContext`, `applyContext`) and index.ts:94 (`Sentry.init` with no guard); webCore.ts:189-205, :278-291
- Effective: yes
- What is wrong: (a) The email pattern `/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g` is quadratic on a long run of allowed characters that contains no `@`. (b) `sanitizeValue` caps depth at 6 and keys at 50 per level but has no total budget, so a cyclic or densely linked object costs up to 50^6 visits. In both cases the code runs on RAW caller data before the Sentry SDK has truncated strings or normalised depth: `captureException` sanitises the whole `errorMessage(error)` before `.slice(0, 200)` (index.ts:162, webCore.ts:196), and `applyContext` sanitises `ctx.extra` and `ctx.tags` directly (index.ts:245, webCore.ts:290). (c) None of these wrappers has a try/catch, although webCore.ts:92-96 and :180 say telemetry "must never take the app down" and guard only init. `reportFailure` calls `captureException` from inside catch handlers (lib/errors/reportFailure.ts:39), so a throw or a multi-second stall there would replace the customer's handled error path. On native, `initObservability()` runs at module scope in `_layout.tsx:18` with `Sentry.init` unguarded (index.ts:94).
- Evidence: Timings from the Node probe, pinned sanitize.ts: `sanitizeText('a'.repeat(n))` took 50 ms at n=10000, 196 ms at 20000, 854 ms at 40000 and 3140 ms at 80000 (quadratic). `sanitizeObject` on an object whose k keys all point back at itself took 10 ms at k=5, 189 ms at k=10, 2068 ms at k=15 and 25736 ms at k=20. Hermes was not measured.
- How to reproduce or confirm: Run the two loops above under Node with the same import. To settle reachability, find a caller that can hand `captureException` an unbounded message (for example an HTML error body used as the Error message).
- Impact: No known caller passes such input today (the largest string is bounded to 300 characters before it reaches `extra`), so this is a hazard rather than a live defect. If one did, the JS thread stalls on the error path of the very screen that hit the error.
- Confidence: confirmed for the cost curves on V8; suspected for reachability and for Hermes timing.
- Suggested fix: Truncate strings (for example 2,000 characters) before the regex pass, replace the email pattern with a bounded one, add a node budget to `sanitizeValue`, and wrap the public capture functions and the native init in try/catch the way `initWebObservability` already is.
- Live step implied: Same as S001.
- Fixed since the pinned commit: no. Current tree sanitize.ts:57, :96-115 and index.ts:94, :158-170, :233-246 identical.

### F-MLB-02-S005 Test gaps: several guarantees are asserted only by reading source text, or not at all

- Severity: low
- Aspect: X12 Tests
- Where: navigationLatch.test.ts:73-109 (wiring tests); config.test.ts:20-22 and :126-131; sanitize.test.ts:182-210; no test file for index.ts, index.web.ts or webCore.ts
- Effective: yes
- What is wrong: (a) `useNavigationLatch` (the code that releases the latch on focus and on unmount) is checked only by regular expressions over its source (navigationLatch.test.ts:77-82), and the three screen tests (:84-104) check source strings too, so a refactor that keeps the text but changes behaviour passes, and a harmless reformat fails. (b) config.test.ts:20-22 restates the implementation (`expect(SENTRY_DSN).toBe(process.env.EXPO_PUBLIC_SENTRY_DSN ?? DEFAULT_SENTRY_DSN)`), so it cannot fail unless the module is rewritten the same way. (c) The only check on the `Sentry.init` options is one source-text match for `integrations: withoutDisabledIntegrations,` (config.test.ts:126-131); nothing tests that `beforeSend` drops expected errors, that `beforeBreadcrumb` drops touch and `ui.*` crumbs, that web navigation crumbs are templated (webCore.ts:168-174) or that `sendDefaultPii` stays false. (d) The one `sanitizeEvent` test (sanitize.test.ts:183-209) does not exercise `breadcrumbs`, `contexts`, `message`, or `spans` inside an event, nor the S001 and S002 inputs. (e) The three copies of the subsystem union (index.ts:38-41, index.web.ts:27-30, webCore.ts:39-42) and the two API surfaces have no parity test; the type checker cannot catch drift because TypeScript resolves `./observability` to index.ts, never index.web.ts.
- Evidence: Quoted lines above; `grep` of test files for `index.web` and `webCore` (search first proven on the positive `ObservabilityErrorBoundary`) found no test that imports either.
- How to reproduce or confirm: Delete the `beforeSend` classification branch in index.ts:119-127 on a scratch copy and run the mobile suite: nothing here fails.
- Impact: The privacy and noise-control wiring can regress silently. Low because the pure modules underneath (sanitize, classify, config) are well tested, and the web build is exercised by the guest-journey end-to-end run, which fails on any Sentry error event.
- Confidence: confirmed (by reading and by the grep).
- Suggested fix: Test the `Sentry.init` option object by mocking `@sentry/react-native` and `@sentry/react`, assert the two entry points export the same names, and replace source-text regexes with a hook test.
- Live step implied: none (tests only).
- Fixed since the pinned commit: no. Current tree test files identical.

### F-MLB-02-S006 Stale or misplaced comments, unused exports, and a duplicated subsystem union

- Severity: info
- Aspect: X17 Documentation truth; X20 Dead code and drift
- Where: apps/mobile/src/lib/observability/index.ts:72-75; index.ts:199, index.web.ts:114, webCore.ts:233; sanitize.ts:132-137 and :175-180; index.ts:38-41, index.web.ts:27-30, webCore.ts:39-42; config.ts `buildSentryRelease` (:108-115 region), index.ts `withErrorMonitoring`, `setOperationalContext`, `addSafeBreadcrumb`
- Effective: yes
- What is wrong: (a) index.ts:72-75 says web "is deliberately NOT initialized in v1 ... tracked as a separate follow-up", but index.web.ts and webCore.ts initialise browser Sentry for the same app, so the sentence is false today. The `Platform.OS === 'web'` branch at index.ts:79 is unreachable in a Metro build because index.web.ts replaces the file. (b) `setOperationalContext`, `setSafeWebContext` and the same text in index.web.ts say "keys/values sanitized"; only values are (`Object.entries(clean)` reuses the original keys, so a key built from user data would be sent as is). (c) The doc comment for `sanitizeBreadcrumb` sits above `interface BreadcrumbLike` (sanitize.ts:132-137) and the doc comment for `sanitizeEvent` above `interface SpanLike` (:175-180); the functions themselves have none or the wrong one. (d) A grep of apps/mobile/src outside the observability folder finds no caller of `withErrorMonitoring`, `setOperationalContext`, `addSafeBreadcrumb` (other than internally) or `buildSentryRelease` (tests only); the grep was first run on `captureMessage`, which it found at CheckoutScreen.tsx and LocationPickerMap.tsx. (e) The subsystem union exists three times, with the "keep in sync" duty only in a comment.
- Evidence: Quoted lines above (index.ts:72-75 "Web is deliberately NOT initialized in v1"; index.ts:199 "scalars only; keys/values sanitized").
- How to reproduce or confirm: Read the lines; run the grep.
- Impact: Misleads the next maintainer; the unused wrappers are surface area that nobody tests through the app.
- Confidence: confirmed.
- Suggested fix: Update the comments, move the doc blocks onto the functions, derive one shared union type, and either use or remove the unused wrappers.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree identical at these lines.

### F-MLB-02-S007 Edge cases in environment and DSN resolution

- Severity: info
- Aspect: X16 Observability and operations
- Where: apps/mobile/src/lib/observability/config.ts:19 (`SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? DEFAULT_SENTRY_DSN`) against webCore.ts:109 (`(input.dsn ?? '').trim() || WEB_DEFAULT_SENTRY_DSN`); webConfig.ts:62-64 and webConfig.test.ts:48-53
- Effective: yes
- What is wrong: (a) Native uses `??`, so an `EXPO_PUBLIC_SENTRY_DSN` that is set but empty gives `SENTRY_DSN === ''`, `hasDsn` false (index.ts:89) and Sentry silently disabled in a release build; web uses `||` and falls back to the baked-in DSN, so the two surfaces disagree on the same input. No profile in eas.json sets this variable today, so it needs an empty value in the EAS dashboard to bite. (b) `resolveWebEnvironment` treats a per-deployment Vercel host without `-git-` (the `project-hash-team.vercel.app` shape) as production when `EXPO_PUBLIC_VERCEL_ENV` is absent; the test pins that behaviour as intended. `apps/mobile/scripts/export-web.js:32` does map `VERCEL_ENV` into the build, so the fallback is rarely reached. (c) `isTestRunner` and `isWebTestRunner` treat any truthy `VITEST` string, including `'false'`, as a test run and disable reporting.
- Evidence: Quoted lines; eas.json sets only `EXPO_PUBLIC_SENTRY_ENV` (lines 14, 27, 43), verified by grep.
- How to reproduce or confirm: Call `isSentryEnabled` with `hasDsn: Boolean('')`.
- Impact: Narrow; a misconfigured build would lose crash reporting without any signal.
- Confidence: likely (the code paths are clear; whether anyone sets an empty value is not shown).
- Suggested fix: Use the same empty-string rule on both surfaces and log (or tag) when reporting is disabled in a production build.
- Live step implied: none until a build is made.
- Fixed since the pinned commit: no. Current tree config.ts:19 and webCore.ts:109 identical.

## What I could not verify

- Whether native crash events and native-layer breadcrumbs pass through the JavaScript `beforeSend` and `beforeBreadcrumb` that carry all of this sanitisation: `@sentry/react-native` is not installed under `apps/mobile/node_modules` in the pinned tree, so I could not read the 8.28 SDK. Unknown.
- The native SDK's default `tracePropagationTargets` (index.ts sets none), so I cannot say whether `sentry-trace` and `baggage` headers go to every outgoing request on iOS and Android. The browser SDK default (same origin only) was confirmed in the installed `@sentry/core`/`@sentry/browser` 10.x. Unknown for native.
- Hermes behaviour of the regexes (S004 timings are V8 only).
- That `process.env.VITEST`, `JEST_WORKER_ID` and `NODE_ENV` reads in index.web.ts:68-72 are safe in the Metro web bundle: they sit outside the try/catch in webCore. The built-/app end-to-end run would fail if they threw, and I did not run it.
- `webRoutes.ts` (imported by webCore.ts:209) is outside this package and was not read.
