# MLB-01 findings: mobile lib (catalog select, secure session storage, env, errors, region, geo, legal, maps, mappers)

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, all 18 equal to `ledger.tsv`), each from line 1 to its last
line in the ranges recorded in `results/coverage/MLB-01.tsv`. `mappers.ts` was
read in two ranges (1-230, 231-445); every other file in one.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed to their counterparts and read there: `services/api.ts:115-245`
(catalog reads), `:305-367` (`functionErrorText`, `placeAndSync`), `:470-480`
(`invokePaymentFn`); `lib/secureSessionStorage.ts` (whole file);
`lib/observability/index.ts:245` and `sanitize.ts:248` (scrubbing of the
Sentry extra); `types/db.ts:93-111`; `lib/orderSelect.ts:141`;
`supabase/functions/_shared/cors.ts:4`; the web copies `src/lib/geo.ts`,
`src/lib/legal.ts`, `src/lib/map.ts`, `src/lib/mappers.ts` and
`src/lib/mirrorParity.test.ts:55-110`; `apps/mobile/eas.json`;
`apps/mobile/node_modules/@supabase/functions-js` 2.119.0
(`dist/main/types.js:43`).

Executed locally only:

- `vitest run` on the seven package suites plus `src/lib/mirrorParity.test.ts`:
  8 files, 95 tests, all pass.
- A clone of the chain template, `audit_mlb_01_1` (dropped afterwards):
  existence and `has_column_privilege` for anon and authenticated on all 80
  columns in `CATALOG_SELECTS` (0 missing, 0 ungranted; known positives: a
  fake column reads missing, `orders.customer_phone` reads ungranted for both
  roles); the 39 columns `mapOrder` reads through `CUSTOMER_ORDER_SELECT` (0
  missing, 0 ungranted for authenticated); SELECT policies on the seven
  catalog tables; `app_settings` and `branches` column defaults and CHECKs;
  the snooze predicates and the `order_items` insert in the effective
  `place_order`; `assert_order_item_modifier_contract`; the effective
  `place_customer_order` text; `cron.job` (`branch-availability-sweep`,
  `* * * * *`).
- A mutation of `catalogSelect.ts` in a scratch copy of `apps/mobile/src`
  (outside the repository, deleted afterwards): removing
  `support_email_enabled` fails `app_settings: every column read on a
DbAppSettings is selected`, naming `src/lib/mappers.ts:432`. The contract
  test can fail.
- Two scratch node scripts importing the real modules (F-MLB-01-001,
  F-MLB-01-002), kept under the session scratchpad, not in the repository.

Trust boundary (§5.5). Client-side calculations in this package and the server
rule each mirrors: `geo.ts` zone pre-check mirrors
`point_in_active_delivery_zone` (UX only, stated in its header); the three
availability matrices mirror the exception-row and snooze rules in
`place_order` (F-MLB-01-003); `mapModifierGroup` maps a null `max_select` to 99,
matching the server's "null is unbounded" in
`assert_order_item_modifier_contract` (`if v_group.max_select is not null and
v_selected > v_group.max_select`); `mapLoyaltyRedemption` refuses a row with a
missing minimum or point value instead of defaulting it to 0. No price, total or
loyalty figure is computed here; `mapOrder` only converts the server's own
order totals. Session storage: the refresh token is in the keystore on native
(`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`) and in AsyncStorage on web; sign-out
removes the manifest, every chunk and the legacy copy (`removeItem`,
`chunkedSecureStorage.ts:172-179`). Development routes, platform config,
notification consent and Sentry initialisation are not in this package.

Not a new finding, cross-referenced: `APP_SETTINGS_NEVER_SELECTED`
(`catalogSelect.ts:154`) keeps `payment_updated_by` out of the app's own select,
but anon can still read that column directly (`has_column_privilege` true for
anon and authenticated on the clone). That exposure is F-DBM-02-007; the
client list is a convention, not the control, which the file's header says.

### F-MLB-01-001 An interrupted session overwrite reads back as a spliced session that parses, though the adapter says it cannot

- Severity: low
- Aspect: correctness, failure, truth of comments, tests
- Where: `apps/mobile/src/lib/chunkedSecureStorage.ts:31-33`, `:154-170` (`setItem`), `:163-165`, `:202-224` (`getItem`); `apps/mobile/src/lib/chunkedSecureStorage.test.ts:97-103`
- Effective: yes (native builds; `secureSessionStorage.ts` wires it for every platform but web)
- What is wrong: the header promises "the manifest is written LAST: until it lands, the old session is still the one that reads back, so an interrupted write cannot leave a half-session that parses" (`:31-33`), and `:163` says "Everything above is invisible until this lands". That holds only for a key with no previous value. The chunks are written to the same keys the previous value used (`chunkKey(key, i)` = `${key}.${i}`, `:107-109`, `:160-162`), so once chunk 0 of the new value lands, the old manifest still promises `n` chunks and `getItem` joins new chunk 0 with old chunks 1..n-1. Every chunk is present, so the "missing entry" guard at `:214-219` does not fire.
- Evidence: scratch script importing the real module under `node --experimental-strip-types`, with a fake store whose `setItem` throws after its first call during the second write. Old and new are same-shaped sessions as a token refresh produces (1,500-character access token, 400-character refresh token). Output: `write interrupted: killed`, `equals OLD: false equals NEW: false`, `parses: yes`, `access_token chars: B refresh_token chars: sr`. The read-back is valid JSON carrying the new access token and a refresh token made of half the new token and half the old one. The suite's case `writes the manifest LAST, so an interrupted write cannot half-apply` (`test.ts:97-103`) checks write order on an empty store only, so it cannot fail on this.
- How to reproduce or confirm: in a scratch test, `setItem(KEY, A)`, then make the fake store's `setItem` throw on its second call, `setItem(KEY, B)` (expect a rejection), then `getItem(KEY)`. It returns `B.slice(0, 1800) + A.slice(1800)` rather than `A`.
- Impact: needs the app to be killed, or the keystore to fail, between two keystore writes during a token refresh or sign-in. The customer then holds an access token that works until it expires and a refresh token that matches neither issued token, so the next refresh fails and they are signed out. Where a long token puts the boundary inside the access token instead, the blob carries an invalid JWT and is refused at once, with the same effect. No security impact: nothing is readable that was not already stored, and nothing persists past the next good write.
- Confidence: confirmed for the read-back by execution; how often a device is killed in that window is unknown.
- Suggested fix: write each new value under a new generation of chunk keys (for example `${key}.${gen}.${i}`, with `gen` in the manifest) and sweep the previous generation after the manifest lands, so the old manifest only ever points at old chunks. Add a test that interrupts an overwrite of an existing value.
- Live step implied: EAS build of the customer app.

### F-MLB-01-002 The failure classifier never sees the transport failure of an Edge Function call, so placing an order or paying while offline, behind TLS inspection, on a timeout or a gateway error shows "Something went wrong."

- Severity: low
- Aspect: failure, bilingual, correctness, tests
- Where: `apps/mobile/src/lib/errors/userMessage.ts:87-116` (`describeFailure`), `:107`, `:109`, `:111`; callers `apps/mobile/src/services/api.ts:315-322` (`functionErrorText`), `:367`, `:476-482` (`invokePaymentFn`)
- Effective: yes
- What is wrong: supabase-js wraps every Edge Function failure in a fixed sentence. A fetch failure (offline, TLS interception, the app's read timeout) becomes `FunctionsFetchError` with the message "Failed to send a request to the Edge Function" (`functions-js/dist/main/types.js:43`, 2.119.0). A non-2xx response with a non-JSON body (a 502 or 504 gateway page) becomes "Edge Function returned a non-2xx status code", and a relay error "Relay Error invoking the Edge Function". `functionErrorText` and `invokePaymentFn` replace the message only when the body is JSON with an `error` string, so these sentences reach `describeFailure` unchanged. None of its patterns matches them, so all are `unknown`. The module's own motivating case, a TLS-intercepting corporate network (`:3-15`), is therefore recognised on sign-in, whose fetch errors keep the underlying text, but not on order placement or payment, which go through Edge Functions. Two smaller defects in the same chain: `gateway timeout` in the server pattern (`:111`) can never match, because `timeout` (`:107`) is tested first, so a "504 Gateway Timeout" text is told to retry as a connection timeout; and `\b5\d\d\b` (`:111`) matches any free-standing number from 500 to 599, so a server sentence such as `place_order`'s "Order subtotal is below the branch delivery minimum of %" with a minimum in that range would be shown as a server fault.
- Evidence: a scratch script importing the real `userMessage.ts` and the installed `functions-js` classes printed: `Network request failed -> offline` and the TLS sentence `-> network_blocked` (known positives); `new FunctionsFetchError(new TypeError('Network request failed'))` message `-> unknown`; `new FunctionsHttpError({status: 502})` message `-> unknown`; `FunctionsRelayError` message `-> unknown`; `504 Gateway Timeout -> timeout`; `Minimum order is 500 SAR -> server`. `userMessage.test.ts:126` pins the HTTP wrapper sentence as `unknown`; there is no case for the fetch wrapper.
- How to reproduce or confirm: in a vitest scratch file, `describeFailure(new Error('Failed to send a request to the Edge Function')).kind` is `'unknown'`. On a device, switch to airplane mode at checkout and press place order: the message is the generic apology, not `errOffline`.
- Impact: a customer whose network is the problem is told the app failed, retries into the same failure, and cannot tell a dead connection from a refused order. The same class of event also reaches Sentry with `failure_kind: unknown` rather than offline, which hides network-caused checkout failures in grouping. No money or data effect. Related but distinct: F-MCO-01-001 (server refusals not recognised) and F-MAU-01-003 (the same SDK message missed by `isLikelyOffline`).
- Confidence: confirmed by executing the real classifier on the SDK's own error classes; the device behaviour is read from code.
- Suggested fix: classify on the SDK error type before the message is flattened (`FunctionsFetchError` with its `context` cause, `FunctionsHttpError` with `context.status`), or carry the status and cause through `functionErrorText`; test the gateway pattern before `timeout`; anchor the 5xx pattern to an HTTP status shape.
- Live step implied: EAS build of the customer app.

### F-MLB-01-003 The product and option availability matrices ignore a lapsed snooze timer that `place_order` treats as open, the very defect the tier builder's comment exists to avoid

- Severity: low
- Aspect: correctness, duplicate rules, trust boundary
- Where: `apps/mobile/src/lib/mappers.ts:159-165` (`buildAvailabilityMatrix`), `:172-178` (`buildModifierAvailabilityMatrix`), `:214-229` (`buildMatrix`), the comment at `:167-170` and `:191-196`; `apps/mobile/src/types/db.ts:93-94`; `apps/mobile/src/services/api.ts:147`, `:154`
- Effective: yes
- What is wrong: `buildVariantAvailabilityMatrix` treats a row with `is_available = false` whose `snoozed_until` has passed as open, because "`place_order` treats such a row as OPEN ... or the app would refuse a customer an item the server would sell them" (`:191-196`). `place_order` applies the same lapse to products and options. The effective body on the local chain contains `and (bpa.snoozed_until is null or bpa.snoozed_until > now())` and `and (bma.snoozed_until is null or bma.snoozed_until > now())` beside the `bva` line. But `buildMatrix` copies `is_available` straight through (`:224-227`), and `DbBranchAvailability` and `DbBranchModifierAvailability` (`db.ts:93-94`) do not declare `snoozed_until`, although both tables have the column and `api.ts:147` and `:154` fetch it with `select('*')`. The comment at `:170` calls the option axis "identical semantics", and the tier comment says the difference from the other two is deliberate only in seeding, yet the lapse rule also differs.
- Evidence: `information_schema.columns` on the clone: `branch_product_availability` and `branch_modifier_availability` both carry `snoozed_until`. `regexp_matches` over `place_order`'s `prosrc` returns the three predicates above. `cron.job` shows `branch-availability-sweep` at `* * * * *`.
- How to reproduce or confirm: on a local clone, insert a `branch_product_availability` row with `is_available = false` and `snoozed_until = now() - interval '10 seconds'`, fetch it, and pass it to `buildAvailabilityMatrix`. The product reads unavailable, while `place_order` for that product at that branch succeeds.
- Impact: between a closure's restore time and the next sweeper tick (at most about a minute), a catalog or availability fetch shows a product or option as closed that the server would sell. The customer sees it reappear on the next refresh. The server stays authoritative, so nothing is sold that should not be. The real cost is the second copy of one rule, written two ways, with a comment that says otherwise.
- Confidence: confirmed by reading and by the catalog query; the reproduction above was not run.
- Suggested fix: apply the tier builder's lapse rule in `buildMatrix`, declare `snoozed_until` on both row types, and add a case to the mappers' tests (or one shared helper for all three axes).
- Live step implied: EAS build of the customer app.

### F-MLB-01-004 Two copies of the "map is configured" rule disagree, one has no caller, and the mobile copy lacks the web copy's guard against a secret Mapbox token

- Severity: low
- Aspect: dead and duplicate code, secrets hygiene, truth of comments
- Where: `apps/mobile/src/lib/env.ts:34`, `:47-49` (`isMapConfigured`); `apps/mobile/src/lib/map.ts:1-8`, `:13`, `:22`; web `src/lib/map.ts:13-31`
- Effective: yes for `map.ts`; `env.isMapConfigured` is dead
- What is wrong: `env.ts:47` decides `MAP_PROVIDER === 'mapbox' ? Boolean(MAPBOX_PUBLIC_TOKEN) : Boolean(GOOGLE_MAPS_BROWSER_KEY)`, while `map.ts:13`/`:22` decides `provider = MAP_PROVIDER === 'google' ? 'google' : 'mapbox'` and then tests the token for that. For any value other than those two (a typo, or a trailing space, since `env.ts:34` lowercases but does not trim), the two answers differ. `isMapConfigured` has no caller (grep over `apps/mobile` finds only its definition and a mention in `map.ts:7`, which names it as what the picker reads; the picker reads `mapConfig.isConfigured`). Separately, `map.ts:2` says it "Mirrors the web app's src/lib/map.ts", but the web copy refuses a Mapbox token that does not start with `pk.` ("Secret tokens (`sk.`) must never be shipped to the browser", web `map.ts:15-19`, `isConfigured ... && tokenLooksPublic`). The mobile copy accepts any non-empty token, so a secret token pasted into `EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN` would be inlined into the bundle and used. `env.ts` applies exactly that kind of guard to the Supabase key (`:24-25`), but not to this one.
- Evidence: the lines quoted. `grep -rn isMapConfigured apps/mobile --include=*.ts --include=*.tsx` finds `src/lib/map.ts:7` (comment) and `src/lib/env.ts:47` only. `eas.json` sets no map variable in any profile.
- How to reproduce or confirm: read the three expressions side by side, or evaluate both with `EXPO_PUBLIC_MAP_PROVIDER='google '`.
- Impact: misconfiguration only. A secret Mapbox token would be shipped in every binary and visible to anyone who unpacks it. Whether EAS currently injects a map token, and of which kind, is dashboard state and unknown here.
- Confidence: confirmed by reading.
- Suggested fix: delete `env.isMapConfigured` (or derive it from `mapConfig`), trim the provider, and port the web copy's `pk.` check, so a non-public token reads as unconfigured.
- Live step implied: EAS build of the customer app.

### F-MLB-01-005 The refusal-sentence drift check reads a superseded definition of `place_customer_order`

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/lib/errors/userMessage.test.ts:111-122`
- Effective: yes
- What is wrong: the case "matches the sentences the migration actually raises" reads `supabase/migrations/20261005120000_server_input_bounds.sql`. `place_customer_order` is redefined by `20261012120000_cancelled_orders_guard.sql`, which is the definition that runs. A wording change made there, or in any later redefinition, would leave this test green while the app silently fell back to the generic apology, which is the drift the test's own comment (`:112-113`) says it catches. It is the same class as F-MCA-01-001.
- Evidence: `grep -ln "function public.place_customer_order"` lists `20260724200000`, `20261005120000` and `20261012120000`; on the clone, the effective `place_customer_order` `prosrc` contains all three customer sentences (`true,true,true`), so there is no drift today.
- How to reproduce or confirm: change the hourly-limit sentence in `20261012120000` in a scratch copy; this test still passes.
- Impact: a guard weaker than it claims. No customer effect today.
- Confidence: confirmed.
- Suggested fix: assert against the last migration that defines the function (find it by scanning), or against the effective body on the SQL harness.
- Live step implied: none.

### F-MLB-01-006 Several comments in the package state things the code does not do or are corrupted

- Severity: low
- Aspect: truth of comments and names
- Where: `apps/mobile/src/lib/mappers.ts:298-299`, `:341-342`, `:349`, `:413-414`; `apps/mobile/src/lib/maps.ts:4`; `apps/mobile/src/lib/legal.ts:1-6`; `apps/mobile/src/lib/mappers.ts:1-5`
- Effective: yes (comments only)
- What is wrong:
  1. `mappers.ts:298-299`, `:341-342`, `:349` contain mojibake: `SM-â€¦` and `â€”`, the UTF-8 bytes of an ellipsis and an em dash decoded as Windows-1252 and re-saved.
  2. `mappers.ts:413` says "The column defaults, as `mapLoyaltySettings` and the server read them", but `:414` defaults `isEnabled` to `false`, while `app_settings.loyalty_enabled` defaults to `true` on the chain, and `mapLoyaltySettings` (`:372`) applies no default at all. The `false` is the safer choice; the comment is what is wrong.
  3. `maps.ts:4` says the module is "Pure and framework-free apart from `Platform`", but it imports nothing, and `:17-20` of the same header says the `Platform` wrapper lives in `mapsLink.ts`.
  4. `legal.ts:2` says it "Mirrors the web app's src/lib/legal.ts". Types and titles are identical, but the exports differ (web has `activeLegalDocs` and `ActiveLegalRow`, mobile has `legalTitle`), and the pair is not in `src/lib/mirrorParity.test.ts`'s `MIRRORS` (only `supportContact.ts` and `geo.ts` are), so nothing holds the mirror. `mappers.ts:3-4` makes the same loose claim about the web mappers, whose surface differs (for example, no tier or option matrices).
- Evidence: the quoted lines; `information_schema.columns` for `app_settings.loyalty_enabled` (`NO`, default `true`); `diff` of the two `legal.ts` bodies.
- How to reproduce or confirm: read the cited lines.
- Impact: misleads a maintainer reading these headers; no runtime effect.
- Confidence: confirmed.
- Suggested fix: re-encode the five lines, correct the default comment, drop "apart from `Platform`", and either add `legal.ts` to `MIRRORS` (after aligning the exports) or reword the mirror claims.
- Live step implied: none.

### F-MLB-01-007 `catalogSelect.ts` is classed as compressed source because one select literal is 534 characters

- Severity: info
- Aspect: maintainability
- Where: `apps/mobile/src/lib/catalogSelect.ts:169` (`APP_SETTINGS_SELECT`)
- Effective: yes
- What is wrong: the plan records machine-compressed files as a finding (§2.1). Here the "compression" is a single string literal kept on one line on purpose: `:156-158` explains that supabase-js infers the row type from the literal type, and that a computed string collapses it. Every other line is at most 213 characters.
- Evidence: `awk '{print length}'` gives a maximum of 534 at line 169; the next longest is 213. `catalogSelect.test.ts:119-123` pins the literal to its array, so the long line cannot drift unnoticed.
- How to reproduce or confirm: the command above.
- Impact: none beyond reading width.
- Confidence: confirmed.
- Suggested fix: none needed. A `// prettier-ignore` note, or a type-level join, would make the intent explicit.
- Live step implied: none.

### F-MLB-01-008 `isConnectivityFailure` is exported and tested but never used

- Severity: info
- Aspect: dead code
- Where: `apps/mobile/src/lib/errors/userMessage.ts:118-121`
- Effective: no (no caller)
- What is wrong: the only references are its definition and `userMessage.test.ts:6`, `:71-78`. No screen decides anything on it, so nothing exercises the connectivity grouping it defines, and F-MLB-01-002 means the kinds it groups are rarely produced on Edge Function paths anyway.
- Evidence: `grep -rn isConnectivityFailure apps/mobile/src src` finds only `userMessage.ts:119` and the test lines (the same grep pattern finds the definition, so it can see a positive).
- How to reproduce or confirm: the grep above.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: remove it, or use it where a retry affordance is chosen.
- Live step implied: none.

### F-MLB-01-009 The Android directions label does not escape parentheses, which delimit the label in a `geo:` URI

- Severity: info
- Aspect: inputs
- Where: `apps/mobile/src/lib/maps.ts:60-63` (`buildDirectionsUrl`, android arm); `apps/mobile/src/lib/maps.test.ts:35-39`
- Effective: yes
- What is wrong: the label is passed through `encodeURIComponent`, which leaves `(` and `)` unescaped, inside `geo:<lat>,<lng>?q=<lat>,<lng>(<label>)`. A branch name containing a parenthesis, such as `Olaya (North)`, yields `...(Olaya%20(North))`, and a maps app reading up to the first `)` shows a truncated destination name. The label comes from an administrator-edited branch row, not from a customer. The coordinates, not the label, set the destination.
- Evidence: `encodeURIComponent('Olaya (North)')` is `Olaya%20(North)`. No test case has a parenthesis.
- How to reproduce or confirm: `buildDirectionsUrl('android', 24.7, 46.6, 'Olaya (North)')`.
- Impact: cosmetic, on Android only; no navigation error.
- Confidence: likely; how each Android maps app parses a nested parenthesis was not tested on a device.
- Suggested fix: percent-encode `(` and `)` in the label as well.
- Live step implied: EAS build of the customer app.

## What could not be verified

- Whether EAS injects map variables (`EXPO_PUBLIC_MAP_PROVIDER`, a Mapbox or Google key) for any build. `eas.json` sets none, so this is dashboard state; nothing live was read.
- How often a device is killed inside the two-write window that F-MLB-01-001 needs.
- The function-latency figures in `functionRegion.ts:8-14`, and whether the gateway honours `forceFunctionRegion`. The test proves only that the URL carries the parameter; no live call was made.
- The on-device rendering of the messages in F-MLB-01-002, read from code only.
