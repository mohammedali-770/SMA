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

## Reconciliation

Reconciled by a third reader who opened the code for every finding, in the
pinned tree (`auditplan`) and at the current tip (`auditcur3`, `50a2241`).
Executed locally: scratch copy of `chunkedSecureStorage.ts` (outside the
repository) with an in-memory backend for F-MLB-01-001 / S001, S002 and S003,
and a clone of the chain template (`audit_mlb_01_r1`, dropped afterwards) for
the grants, the `app_settings` column default and the `place_order` snooze
predicates. The local cluster was down and was started with `pg_ctlcluster`
once. The second reader disclosed that one grep showed it two lines from
`results/`, one of them this file's provider-rule finding. That finding
(F-MLB-01-004) was re-verified from the code and stands; the second read's own
map findings (S005, S010) were formed before the grep, and the code agrees with
both. Current-tip state: `chunkedSecureStorage.ts`, `env.ts`, `map.ts`,
`maps.ts`, `mappers.ts`, `catalogSelect.ts` and `legal.ts` are byte-identical
(`cmp`); `userMessage.ts` differs only by three added refusal kinds, with the
regex chain below them unchanged; `api.ts` `functionErrorText` is unchanged
(`:321-328`). So every finding below is still present at the tip unless a row
says otherwise.

Outcome is relative to the severity both readers gave. Refuted: none. One
severity changed (S005, medium to low). No critical or high finding in either
read, and none found here.

| id                                    | made by | outcome                                                   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------- | ------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MLB-01-001 / S001                   | both    | confirmed (low, both)                                     | `chunkedSecureStorage.ts:160-166` rewrites `${key}.${i}` in place before the manifest; my run: old A written, second write killed after chunk 0, read-back equals neither (`equalsOld false`, `equalsNew false`, characters `BA`). Test `:97-103` checks order on an empty store.                                                                                                                                                                                                                                                                                               |
| F-MLB-01-002 / S008                   | both    | confirmed (low, both)                                     | `userMessage.ts:94-113` has no pattern for "Failed to send a request to the Edge Function" (`functions-js types.js:43`); `functionErrorText` (`api.ts:315-322`) returns `error.message` when `context` has no `json`. First read adds the `timeout`-before-`gateway timeout` order and the bare `\b5\d\d\b`, both visible in the chain.                                                                                                                                                                                                                                         |
| F-MLB-01-003 / S012                   | both    | confirmed (low, both)                                     | `mappers.ts:159-178,214-229` copy `is_available` only; `db.ts:93-94` has no `snoozed_until`; on the clone `place_order` has `bpa.is_available = false and (bpa.snoozed_until is null or bpa.snoozed_until > now())` and the `bma`, `bva` twins; the size builder (`:200-212`) applies the lapse.                                                                                                                                                                                                                                                                                |
| F-MLB-01-004 / S005 / S010 (map part) | both    | confirmed; S005 downgraded, medium to low                 | `env.ts:47-49` decides `mapbox` else Google, `map.ts:13` decides `google` else Mapbox, `isMapConfigured` has no caller (only the comment `map.ts:7`); web `src/lib/map.ts:19,30` requires `pk.`, mobile `map.ts:22` takes any non-empty token. Severity: the web guard only sets `isConfigured` false; `publicToken: mapboxToken` is still inlined there, so the guard is a misconfiguration flag, not a control that keeps a secret out of a bundle. A missing flag on a value nobody has been shown to misconfigure is low, not medium.                                       |
| F-MLB-01-005                          | first   | confirmed (low)                                           | `userMessage.test.ts:114-115` reads `20261005120000_server_input_bounds.sql`; `place_customer_order` is also defined in `20261012120000` (and, at the tip, `20261024120000`); on the clone the effective body carries all three sentences (`t,t,t`), so no drift today. Still present at the tip (`:115-116`).                                                                                                                                                                                                                                                                  |
| F-MLB-01-006 / S009 / S011            | both    | confirmed (low; S011 info)                                | Mojibake at `mappers.ts:298-299` (`303 242 342 202 254 302 246` after `SM-`); S009 adds a BOM at `:1` (`357 273 277`), which the first read missed. `:413-414` says "column defaults" over `?? false` while `app_settings.loyalty_enabled` is `true not null` on the clone (item 2 = S011, effect: none). Items 3 and 4 are first read only and hold: `maps.ts` has no import, its header `:15-20` puts `Platform` in `mapsLink.ts`; `MIRRORS` in `src/lib/mirrorParity.test.ts:63-71` names only `supportContact.ts` and `geo.ts`, and the two `legal.ts` export lists differ. |
| F-MLB-01-007 / S013                   | both    | confirmed (info, both)                                    | Longest line is `catalogSelect.ts:169`, the `APP_SETTINGS_SELECT` literal, kept whole on purpose (`:156-158`). The readers differ only on "Effective" (yes, no); nothing turns on it.                                                                                                                                                                                                                                                                                                                                                                                           |
| F-MLB-01-008 / S010 (dead exports)    | both    | confirmed (info; S010 low)                                | `isConnectivityFailure`: zero callers outside `userMessage.test.ts`. S010 adds `mapLegalDoc` and `mapAddressSnapshot` with zero callers (searched with `mapBanner` as a known positive, 3 hits); `mapAddressSnapshot` is not exported, so S010's "four exports" is three exports and one private function.                                                                                                                                                                                                                                                                      |
| F-MLB-01-009                          | first   | confirmed (info)                                          | `maps.ts:60-63` builds `geo:...(${encodeURIComponent(label)})`; `encodeURIComponent('Olaya (North)')` gives `Olaya%20(North)`, so a nested `)` ends the label early. Cosmetic; how Android maps apps parse it is untested.                                                                                                                                                                                                                                                                                                                                                      |
| F-MLB-01-S002                         | second  | confirmed (low)                                           | `chunkedSecureStorage.ts:111-118,172-179` wrap every delete in `ignore`; my run with `removeItem` refused: `removeItem threw false`, `still readable true`. `chunkedSecureStorage.test.ts:44` defines `failOn 'remove'`, and no test sets it. Narrower than stated: if only the manifest delete failed while chunk deletes succeeded, the next `getItem` finds a missing chunk and clears the key, so the session survives only when the keystore refuses all deletes. `RELEASE_CHECKLIST.md:284-285` is the manual check for it.                                               |
| F-MLB-01-S003                         | second  | confirmed (low)                                           | `:207-221`: a thrown chunk read becomes `part = null`, then `removeItem(key)`; my run: `getItem('k.1')` throws once, read returns `null`, after it clears the read is still `null` and the key list is empty. `readManifest` (`:129-133`) treats the same throw as "nothing readable, delete nothing".                                                                                                                                                                                                                                                                          |
| F-MLB-01-S004                         | second  | confirmed as a code gap; platform effect unverified (low) | No first-launch or install-marker logic in `apps/mobile/src` (searched `first launch`, `fresh install`, `uninstall`, `reinstall`: only two comment hits, neither relevant); `secureSessionStorage.ts:41-56` wires the keystore. Whether iOS keeps the item across an uninstall cannot be checked here (`expo-secure-store` is not installed in this checkout); stays "likely", needs a device.                                                                                                                                                                                  |
| F-MLB-01-S006                         | second  | confirmed (medium)                                        | Only `services/api.ts`, `catalogSelect.test.ts`, `catalogSelect.ts` and a generated doc reference `CATALOG_SELECTS` or the lists; nothing reads them against a database. Contrast `orderSelectGrantParity.test.ts`, written after the 3-week `orders.is_comped` outage its header tells. I keep medium on that precedent: the same failure on the launch read of every customer. The lists are valid today (first read: 80 columns, 0 missing, 0 ungranted).                                                                                                                    |
| F-MLB-01-S007                         | second  | confirmed (low)                                           | On the clone `has_column_privilege('anon', 'public.app_settings', 'payment_updated_by', 'select')` is `t` and `select count(payment_updated_by)` as `anon` runs (`0`, no error); `branches.lazywait_branch_id` is `t` too; no migration after `20260707120600` revokes it. First read cross-referenced the same exposure as F-DBM-02-007 (upgraded to low there); S007 adds the claim in this file's header that the list "removes" it. Overlaps that finding, not a new defect.                                                                                                |

On what the disagreements say. The two readers agree on every shared defect and
on its effect, and nothing was refuted. The differences are in what each
looked at: the first read went wider on the error classifier and the comments
(F-MLB-01-005, 006 items 3 and 4, 009), and the second went deeper on the
secure-storage adapter, where it found three behaviours the first read did not
(S002 swallowed delete, S003 session lost on a transient chunk read, S004
uninstall) and on the catalog select lists (S006, S007). All three adapter
claims are real, and all three come from one pattern: the module is carefully
written for the failure it names (a missing manifest, a refused write) and
leaves the neighbouring failure (a refused delete, a thrown read) as silent
best effort, with no test that sets `failOn 'remove'` or a chunk-read fault.
That is the part of this package that touches an access path, and it is where
the extra reads paid off. The one real disagreement is S005, medium against
low, settled at low above. The package's real weakness is the same as the
one the first read named: contracts that are asserted between two copies of
something (list and literal, file and mirror, comment and code) but not against
the third party that decides (the database grant, the effective migration, the
server rule).

Findings the first read lacked, which stand under their second-read ids:
F-MLB-01-S002, F-MLB-01-S003, F-MLB-01-S004, F-MLB-01-S006 and F-MLB-01-S007
(S007 as the MLB-01 side of F-DBM-02-007), plus the BOM in S009 and the two
extra dead functions in S010. F-MLB-01-S005 stands at low. First-read findings
the second lacked: F-MLB-01-005 and F-MLB-01-009, plus items 3 and 4 of
F-MLB-01-006; all confirmed.
