# MLB-01 second read: findings

Second, independent read of package MLB-01 (`apps/mobile/src/lib`: catalogSelect, chunkedSecureStorage, env, errors/\*, functionRegion, geo, legal, map, mappers, maps and their tests), lenses §5.1 on every line and §5.5. Pinned tree: `fe53628` plus the plan. Current tree compared: `50a2241` (`auditcur3`). Of the 18 files only `errors/userMessage.ts` and `errors/userMessage.test.ts` differ between the two trees (new refusal kinds added, regex chain unchanged); the other 16 are byte-identical.

Independence note: while grepping the working tree for `EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN` I accidentally matched two lines inside `results/` (one in `findings/MLB-01.md` that concerns the duplicated map-provider rule in `env.ts` and `map.ts`, one in `cross/X07-secrets.md`). I stopped at once and opened nothing else there. The map-provider duplication (S010) and the Mapbox token guard (S005) were both formed from my own reading before that grep.

Local execution used a throw-away clone of `sma_chain_template` (`audit_mlb_01_s1`, dropped at the end) and scratch copies of three source files outside the repository. Nothing in the repository was edited.

No critical or high finding.

### F-MLB-01-S001 Interrupted write returns a hybrid of the new and old session, not the old one

- Severity: low
- Aspect: X05 Authentication and session; X09 Concurrency and reliability
- Where: `apps/mobile/src/lib/chunkedSecureStorage.ts:30-33` (claim), `:154-170` (`setItem`); `apps/mobile/src/lib/chunkedSecureStorage.test.ts:97-103` (the only test of the property); also stated in `docs/SECURITY_REVIEW.md` (manifest-last paragraph)
- Effective: yes
- What is wrong: The header says the manifest is written last so that "until it lands, the old session is still the one that reads back, so an interrupted write cannot leave a half-session that parses". That holds only if the new chunks go to different keys. They do not: `chunkKey(key, i)` reuses `key.0`, `key.1`, ... in place (`:160-162`), and the old manifest (`n` of the old value) still points at them. A failure or process kill part-way through leaves some chunks new and the rest old, and the old manifest accepts that mixture.
- Evidence: `chunkedSecureStorage.ts:160-166`: `for (let i = 0; i < chunks.length; i += 1) { await secure.setItem(chunkKey(key, i), chunks[i]); }` then `await secure.setItem(key, JSON.stringify({ v: 1, n: chunks.length }));`. Executed on a scratch copy with an in-memory backend: session A written (3 chunks), then session B written with `setItem` of `k.2` made to throw. Output: `write rejected: boom`, `read back === old session A ? false ; === B ? false`, `parses as JSON: true`, `access_token first char B`, `hybrid: head from B tail from A`. The test at `:97-103` asserts write order only; no test fails a write part-way and reads back.
- How to reproduce or confirm: copy `chunkedSecureStorage.ts` to a directory outside the repository, build a `Map`-backed `KeyValueBackend` whose `setItem` throws for key `k.2`, call `setItem('k', A)` then `setItem('k', B)` with two different 4,600-byte JSON sessions, then `getItem('k')`. Run with `node --experimental-strip-types`.
- Impact: Rare (needs the keystore to fail or the app to be killed during a token refresh write). The reader gets a session whose head is new and tail is old. If the tail boundary breaks the JSON it parses as null and supabase-js treats the customer as signed out (`auth-js` `getItemAsync` returns null on a parse error). If it still parses, tokens and user object come from two different writes. Worst realistic outcome is a forced re-login; the comment and the security review overstate the guarantee.
- Confidence: confirmed (executed). Whether real sessions break at a parsable boundary was not measured.
- Suggested fix: Write each value under a generation-specific key (for example include a counter in the manifest and in the chunk key), switch the manifest, then sweep the previous generation; or store a content hash in the manifest and verify it on read. Correct the comment either way.
- Live step implied: none for the repository change; ships in the next EAS build (CLAUDE.md §5).
- Fixed since the pinned commit: no. `auditcur3/apps/mobile/src/lib/chunkedSecureStorage.ts` is byte-identical (same lines).

### F-MLB-01-S002 Sign-out ignores a failed keystore delete and reports success

- Severity: low
- Aspect: X05 Authentication and session
- Where: `apps/mobile/src/lib/chunkedSecureStorage.ts:111-118` (`ignore`), `:172-179` (`removeItem`); no test: `chunkedSecureStorage.test.ts` defines `failOn` `'remove'` (`:44`) but never sets it (only `'set'` at `:139`,`:163` and `'get'` at `:200`)
- Effective: yes
- What is wrong: `removeItem` wraps the deletion of the manifest, of every chunk and of the legacy copy in `ignore()`, which swallows any rejection. The module's own header says failure is loud on writes; the removal that constitutes sign-out is the one place it is silent. supabase-js `signOut` awaits `removeItem`, sees success, emits SIGNED_OUT, and the session is still on the device.
- Evidence: `:174` `await ignore(secure.removeItem(key));`, `:178` `if (legacy) await ignore(legacy.removeItem(key));`. Executed on a scratch copy with a backend whose `removeItem` always throws: `removeItem threw (caller told sign-out failed): false`, `session still readable after "sign-out": true`. `docs/RELEASE_CHECKLIST.md:284-285` already asks for a manual check that an iOS relaunch "stays signed out" because "`expo-secure-store` 58 now rejects a delete the keychain refuses" — the adapter swallows exactly that rejection.
- How to reproduce or confirm: as above (scratch copy, `removeItem` throwing). On a device, the case needs the keychain to refuse deletes, which was not tried.
- Impact: A customer who signs out (or whose account is deleted) on a device where the keychain refuses the delete appears signed out until the next launch, then is signed in again as the previous account. A second person on the same phone would see the first customer's orders and address. Probability is low because a keychain that refuses every delete usually refuses reads too.
- Confidence: likely. Adapter behaviour is confirmed; the keychain refusal rate is unknown.
- Suggested fix: Let the manifest delete (and the legacy delete) reject, or retry once and then reject; keep the chunk sweep best-effort. Add a test with `failOn.add('remove')`.
- Live step implied: next EAS build.
- Fixed since the pinned commit: no (file identical in `auditcur3`).

### F-MLB-01-S003 One transient keystore read error on a chunk deletes the whole session

- Severity: low
- Aspect: X05 Authentication and session; failure handling
- Where: `apps/mobile/src/lib/chunkedSecureStorage.ts:207-221` (`getItem`), compare `:127-133` (`readManifest`)
- Effective: yes
- What is wrong: A thrown read is converted to `null` (`catch { part = null; }`, `:211-213`) and then treated as "the manifest promises an entry that is not there", which calls `removeItem(key)` and returns null. A transient keystore error on one chunk is therefore treated as corruption and the whole session is destroyed. The manifest read handles the same error the opposite way (returns null, deletes nothing, `:129-133`).
- Evidence: Executed on a scratch copy: session of 4,000 bytes stored, `getItem('k.1')` made to throw once. Result: `read during one transient chunk error -> null (signed out)`; after the error cleared, `read after the error clears -> session GONE`, `keys now: []`. The suite covers only a global `get` failure (`:196-202`), which hits the manifest path, not the chunk path.
- How to reproduce or confirm: as above.
- Impact: Customer is signed out permanently by a momentary keystore hiccup (Android Keystore errors, iOS keychain not yet available) and must repeat the WhatsApp OTP login, which is rate limited (5 per hour per phone, `CLAUDE.md` §8 OTP notes).
- Confidence: confirmed (executed). Frequency unknown.
- Suggested fix: Distinguish a thrown read (return null for this call, delete nothing) from a null read (corrupt, delete). Add a chunk-read-failure test.
- Live step implied: next EAS build.
- Fixed since the pinned commit: no.

### F-MLB-01-S004 Keychain-held session may survive an iOS uninstall, which AsyncStorage did not

- Severity: low
- Aspect: X05 Authentication and session; X06 Privacy and data protection
- Where: `apps/mobile/src/lib/secureSessionStorage.ts:15-24,37-39` (the wiring this adapter is given); no first-launch clearing anywhere in `apps/mobile/src` (a search for `keychain`, `first launch`, `deleteItemAsync` finds only `chunkedSecureStorage.ts` and `secureSessionStorage.ts`)
- Effective: unknown (depends on iOS behaviour, not testable here)
- What is wrong: The change from AsyncStorage to the keychain was made to keep the refresh token out of backups. On iOS, keychain items are not removed when the app is deleted; AsyncStorage content was. No code clears the session on the first launch of a fresh install, and the comment at `secureSessionStorage.ts:22-24` names only the backup-restore side effect.
- Evidence: the two files cited, plus `docs/SECURITY_REVIEW.md:418-440` and `docs/RELEASE_CHECKLIST.md:284-285`, none of which mention uninstall. `expo-secure-store` is not installed in this checkout, so its documentation could not be read; the platform behaviour is from general knowledge, which is why confidence is "likely" and not "confirmed".
- How to reproduce or confirm: on a physical iPhone, sign in, delete the app, reinstall from TestFlight, open it. If it opens signed in, this is confirmed.
- Impact: a phone handed on without a factory reset, or shared, opens the previous customer's orders, addresses and loyalty balance after a reinstall. Reinstall by the same person is merely convenient.
- Confidence: likely; the device test above settles it.
- Suggested fix: store a per-install marker in AsyncStorage (wiped on uninstall) and, when the keystore holds a session but the marker is absent, clear it before the first read.
- Live step implied: next EAS build.
- Fixed since the pinned commit: no (same files in `auditcur3`, same lines).

### F-MLB-01-S005 Mobile Mapbox token has no public-token guard, unlike the web copy it claims to mirror

- Severity: medium
- Aspect: X07 Secrets; X20 Dead code and drift (mirror claim)
- Where: `apps/mobile/src/lib/env.ts:35` and `:47-49`; `apps/mobile/src/lib/map.ts:1-8,13-22`; web counterpart `src/lib/map.ts` (the `tokenLooksPublic` check)
- Effective: yes (the guard is absent); exposure needs a mistaken configuration
- What is wrong: `map.ts:2` says "Mirrors the web app's src/lib/map.ts". The web file refuses a token that does not start with `pk.`: _"Secret tokens (`sk.`) must never be shipped to the browser, so we treat a non-`pk.` token as unconfigured"_ (`const tokenLooksPublic = mapboxToken.startsWith('pk.')`). The mobile copy has no such check: `MAPBOX_PUBLIC_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN ?? ''` and `isConfigured: Boolean(MAPBOX_PUBLIC_TOKEN)`. `EXPO_PUBLIC_*` is inlined into every binary and into the `/app` web export. The same file does guard the Supabase key (`/^sb_publishable_/`, `env.ts:24-25`) and `env.test.ts:87-95` refuses `sb_secret_` in `eas.json`; nothing equivalent exists for Mapbox. No mobile test mentions `pk.` or `sk.`.
- Evidence: `diff src/lib/map.ts apps/mobile/src/lib/map.ts` shows the web-only `tokenLooksPublic` lines and no counterpart; `grep` for `pk\.|sk\.` in `apps/mobile/src/**/*.test.ts` returns no file. `apps/mobile/.env.example:42` documents a `pk.` value but does not enforce it. `apps/mobile/eas.json` contains no Mapbox variable, so the real value lives in EAS dashboard state that this audit cannot read.
- How to reproduce or confirm: set `EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN=sk.test` and import `./map`: `mapConfig.isConfigured` is true and the token is passed to the WebView HTML (`components/LocationPickerMap.tsx:172-174`).
- Impact: if a secret-scope Mapbox token is pasted into the EAS variable (the exact mistake the web guard exists for), it ships in every installed build and cannot be recalled without rotating it. Today's value was not inspected.
- Confidence: confirmed for the missing guard; the live value is unknown (the EAS environment was not read).
- Suggested fix: apply the web rule in `env.ts` (a non-`pk.` token counts as missing) and add a test next to `env.test.ts`'s Supabase cases; add the same refusal for `sk.` values in `eas.json`.
- Live step implied: next EAS build; rotating the token only if a secret one is found in the EAS environment.
- Fixed since the pinned commit: no. `auditcur3/apps/mobile/src/lib/env.ts:31-35,47` and `map.ts:5-6` are unchanged.

### F-MLB-01-S006 Nothing re-checks the catalog select lists against the database; the header claims a "database check"

- Severity: medium
- Aspect: X11 Client and server contracts; X12 Tests
- Where: `apps/mobile/src/lib/catalogSelect.ts:10-22` (claims), `:171` ("for the contract test and the database check"); `apps/mobile/src/lib/catalogSelect.test.ts` (the whole file); contrast `apps/mobile/src/lib/orderSelectGrantParity.test.ts`
- Effective: yes
- What is wrong: The header states that a listed column that does not exist makes PostgREST refuse the whole select, blanking the menu "for every customer, on every installed build, until a new build ships", and that this already happened once (`orders.is_comped`). The contract test compares the lists with `types/db.ts` (`satisfies readonly (keyof DbBranch)[]`) and with what the mappers read. Neither is the database. The lists are imported only by `services/api.ts` and by this test (search below), so no SQL suite, script or CI step reads it. The one-off check described at `:21-22` is not reproducible from the repository. The orders select has the missing guard already (`orderSelectGrantParity.test.ts`, written after the outage).
- Evidence: `grep -rln "CATALOG_SELECTS|catalogSelect"` over `apps/mobile/src apps/mobile/scripts supabase/tests .github scripts` returns only `services/api.ts`, `catalogSelect.test.ts`, `catalogSelect.ts` (a positive control: the search finds all three known users). Run now, as `anon` on the chain clone, `select <list> from public.<table> limit 0` for all seven lists succeeded (15, 5, 11, 8, 6, 7 and 28 columns), so the lists are valid at the pinned commit. The gap is the missing standing guard, not a present error.
- How to reproduce or confirm: add a column name that is in `types/db.ts` but not in the migration chain (for example an optional field typed ahead of its migration) to a list and to its select literal; every test in `catalogSelect.test.ts` still passes.
- Impact: The next catalog column added before its migration is applied repeats the `orders.is_comped` outage, on a read every customer makes at launch. `CLAUDE.md` §8 shows migrations are applied as separate owner actions that can trail a build.
- Confidence: confirmed (no consumer exists; the lists are valid today).
- Suggested fix: a SQL or Node check on the local chain that selects every listed column as `anon` (and `authenticated` for the authenticated-only tables), wired into `SQL suites gate`.
- Live step implied: none; a CI change.
- Fixed since the pinned commit: no. `auditcur3` still has the same three consumers.

### F-MLB-01-S007 The select list does not remove the exposure the header says it removes

- Severity: low
- Aspect: X01 Access control; X06 Privacy and data protection
- Where: `apps/mobile/src/lib/catalogSelect.ts:4-8,150-154`; test `catalogSelect.test.ts:126-130`
- Effective: yes
- What is wrong: The header presents the explicit list as the fix for `app_settings.payment_updated_by` "an administrator's user id, readable by `anon`", and the test pins that the app never selects it. A client-side column list changes what this app asks for, not what `anon` may read. `app_settings` has a table-level SELECT grant to `anon`, so a direct REST call still returns the column.
- Evidence: on the chain clone, `has_column_privilege('anon','public.app_settings','payment_updated_by','select')` is `t`, and `set role anon; select count(payment_updated_by) from public.app_settings` ran without error (the policy `app_settings_select_public` is `using (true)` for `anon`). No migration in the pinned or current tree revokes it (`grep` for `revoke.*app_settings` finds only the initial `revoke all` before the later grants). The same holds for `branches.lazywait_branch_id` (the POS mapping id the header also mentions) and, for two sister tables, `branch_product_availability` and `branch_modifier_availability` are still read with `select('*')` (`services/api.ts:147,154`), which returns `reason_code` and `source`.
- How to reproduce or confirm: the two SQL statements above on a clone of the template.
- Impact: an administrator's auth user id is readable by any anonymous caller. A user id is not a credential, but it is the stable identifier of a privileged account and the header promises it was dealt with.
- Confidence: confirmed on the local chain; the live grant state was not read (Production read is a Phase 7 step).
- Suggested fix: column-level grants (or a view) for `app_settings` so that `payment_updated_by` is not selectable by `anon`/`authenticated`; reword the header so it claims payload size only.
- Live step implied: a migration apply (owner action, CLAUDE.md §5).
- Fixed since the pinned commit: no. The current tree has no migration that revokes it and `catalogSelect.ts` is unchanged.

### F-MLB-01-S008 supabase-js function transport errors fall into "unknown", so an offline checkout shows the generic apology

- Severity: low
- Aspect: X14 Internationalisation and accessibility (user-visible error copy); X11 Client and server contracts
- Where: `apps/mobile/src/lib/errors/userMessage.ts:94-113` (pinned; offline pattern at `:109`) / `:110-138` (current; offline pattern at `:130`); `apps/mobile/src/services/api.ts:315,364` (pinned) / `:321,370` (current) `functionErrorText`; `apps/mobile/src/lib/errors/userMessage.test.ts:34-49` (fixtures)
- Effective: yes
- What is wrong: When `supabase.functions.invoke` cannot reach the server, supabase-js returns `FunctionsFetchError` whose message is "Failed to send a request to the Edge Function" and puts the real fetch error only in `context`. `functionErrorText` falls back to `error.message` when `context.json` is absent, so `placeAndSync` throws exactly that sentence, and none of the offline patterns (`network request failed|failed to fetch|fetch failed|network error|no internet|offline|unable to resolve host|could not connect`) matches it. The same applies to `FunctionsRelayError` ("Relay Error invoking the Edge Function").
- Evidence: `node_modules/@supabase/functions-js/dist/main/types.js:41-44` `super('Failed to send a request to the Edge Function', 'FunctionsFetchError', context)`. Executing `describeFailure` on the pinned and on the current `userMessage.ts` gives: "Failed to send a request to the Edge Function" -> `unknown` / `somethingWentWrong`; "Relay Error invoking the Edge Function" -> `unknown`; control "Network request failed" -> `offline` / `errOffline`. The test fixtures list "Network request failed" and "TypeError: Failed to fetch" but not the wrapper text. `isConnectivityFailure` has no caller outside tests (S010).
- How to reproduce or confirm: call `describeFailure(new Error('Failed to send a request to the Edge Function'))`.
- Impact: a customer who loses signal while placing an order, paying or calling a payment function sees "Something went wrong." (`i18n/strings.ts` `somethingWentWrong`) instead of the "check your connection" copy, and is not told whether to retry. Every function call in the app is affected: `order-intake`, payment functions, `account-delete-request`.
- Confidence: confirmed (executed, with a positive control).
- Suggested fix: match the supabase-js wrapper messages, or have `functionErrorText` look at `error.context` (a `TypeError` or a `Response` with status) and classify from that.
- Live step implied: next EAS build.
- Fixed since the pinned commit: no. The current regex chain is the same (`auditcur3/.../userMessage.ts:130` still lacks it) and `api.ts:321-328` is unchanged.

### F-MLB-01-S009 `mappers.ts` carries a byte-order mark and double-encoded punctuation in comments

- Severity: low
- Aspect: X17 Documentation truth; code quality
- Where: `apps/mobile/src/lib/mappers.ts:1` (BOM, bytes `ef bb bf`), `:298`, `:299`, `:341`, `:342`, `:349`
- Effective: yes
- What is wrong: Five comment lines contain UTF-8 that was read as Windows-1252 and saved again (`â€¦` for an ellipsis, `â€”` for an em dash; for example `SM-â€¦ id`). The file also starts with a BOM, which the other mobile files do not have. This is the Issue #94 comment block that explains why the internal order number is never shown, so the garbled text sits on a privacy rule.
- Evidence: `od -c` of line 298 shows bytes `303 242 342 202 254 302 246` where `SM-` and the ellipsis should be; `head -c 3 | od` shows `ef bb bf`; `grep -n` for the byte sequence finds exactly lines 298, 299, 341, 342, 349.
- How to reproduce or confirm: the commands above.
- Impact: none at run time (comments only); misleading to readers and a sign of an editor or tool round-trip that could corrupt Arabic strings elsewhere.
- Confidence: confirmed.
- Suggested fix: restore the characters and drop the BOM; a lint rule for non-ASCII mojibake would stop a repeat.
- Live step implied: none.
- Fixed since the pinned commit: no (identical file in `auditcur3`).

### F-MLB-01-S010 Dead exports, and one rule written twice with different answers

- Severity: low
- Aspect: X20 Dead code and drift
- Where: `apps/mobile/src/lib/mappers.ts:256-266` (`mapAddressSnapshot`), `:34-45` (`mapLegalDoc`); `apps/mobile/src/lib/errors/userMessage.ts:118-121` (`isConnectivityFailure`; `:144-146` in the current tree); `apps/mobile/src/lib/env.ts:46-49` (`isMapConfigured`) against `apps/mobile/src/lib/map.ts:13-22` (`mapConfig`)
- Effective: yes (nothing runs them)
- What is wrong: Four exports have no caller in `apps/mobile/src` (searches below). `mapAddressSnapshot` is a private function that is never called: `mapOrder` deliberately does not map `address_snapshot` (`:298-301`). The web copy of `mappers.ts` does call its own `mapAddressSnapshot` (`src/lib/mappers.ts:281`), so this is a leftover of the mirror. `env.ts:47` decides "mapbox, otherwise Google" and `map.ts:13` decides "google, otherwise Mapbox": for any other `EXPO_PUBLIC_MAP_PROVIDER` value (`osm`, or `mapbox ` with a space) they disagree, and only `mapConfig` is used (`components/LocationPickerMap.tsx:166-174,248`, `LocationPickerMap.web.tsx:80`).
- Evidence: `grep -rn` of each name over `apps/mobile/src`, excluding the defining file and tests, returns nothing for `mapAddressSnapshot`, `mapLegalDoc`, `isConnectivityFailure` and `isMapConfigured`, and the same search returns hits for used names such as `mapBanner` (2) and `distanceKm` (6), so the search can find usage. The same result holds in `auditcur3`.
- How to reproduce or confirm: the `grep` above.
- Impact: low. The divergence is latent; the dead helper `isConnectivityFailure` is also where a caller would expect to learn that a failure is the network's fault, which would have mattered for S008.
- Confidence: confirmed.
- Suggested fix: delete them, or wire `isConnectivityFailure` into checkout retry copy; keep one provider rule in `env.ts` and derive `mapConfig` from it.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-MLB-01-S011 Comment on `mapLoyaltyRedemption` says "the column defaults" and states the opposite for `loyalty_enabled`

- Severity: info
- Aspect: X17 Documentation truth
- Where: `apps/mobile/src/lib/mappers.ts:412-415`; `supabase/migrations/20260707…_app_settings.sql:17`
- Effective: no (the read selects the column, so the default is not reached)
- What is wrong: `:413` says "The column defaults, as `mapLoyaltySettings` and the server read them", and the next line is `isEnabled: row.loyalty_enabled ?? false`. The column is `boolean not null default true` (`20260707…_app_settings.sql:17`), and `mapLoyaltySettings` (`:372`) does not default it at all. The `false` is the safe direction (hide loyalty when the value is missing) and the one caller always selects the column (`services/api.ts:220`), so this is a wrong comment and not a behaviour fault.
- Evidence: the cited lines. `psql` was not needed: the DDL is in the migration source.
- How to reproduce or confirm: read the two files.
- Impact: none today; misleads a maintainer about which default is intended.
- Confidence: confirmed.
- Suggested fix: reword the comment to "fail closed".
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-MLB-01-S012 Product and option availability ignore a lapsed `snoozed_until`; the size matrix honours it

- Severity: low
- Aspect: X11 Client and server contracts; X09 Concurrency and reliability
- Where: `apps/mobile/src/lib/mappers.ts:159-178` (`buildAvailabilityMatrix`, `buildModifierAvailabilityMatrix`) against `:200-212` (`buildVariantAvailabilityMatrix`); `apps/mobile/src/types/db.ts:93-94`; `apps/mobile/src/services/api.ts:147,154` (`select('*')`)
- Effective: yes
- What is wrong: `place_order` treats a closure as `is_available = false and (snoozed_until is null or snoozed_until > now())` for products (`20260924…_place_order_variant_availability.sql:285-290`), options (`:382-387`) and sizes (`:358`). The client applies that rule only for sizes. For products and options it reads `is_available` alone, although `select('*')` does return `snoozed_until`, so an item whose timer has run out still shows as closed until the sweeper reopens the row. The sweeper runs every minute (`20260820…_branch_availability_sweeper.sql:144-148`), so the normal gap is short. If the sweeper stops, the client keeps an item closed that the server would sell. The `api.ts:159-166` comment says a client that got this wrong "would only ever be stricter than the server", so the direction is known and accepted for sizes; for products and options it was left inconsistent.
- Evidence: the cited lines; `DbBranchAvailability` has no `snoozed_until` field (`db.ts:93`).
- How to reproduce or confirm: build a matrix from a row `{is_available:false, snoozed_until:<past>}` for a product and for a size and compare.
- Impact: customers may be shown a sold-out item for up to about a minute after it returns, longer if the sweep job fails; the order itself would succeed.
- Confidence: confirmed for the mismatch; sweeper failure not exercised.
- Suggested fix: carry `snoozed_until` through the product and option builders, sharing one expiry helper with the size builder.
- Live step implied: next EAS build.
- Fixed since the pinned commit: no (`auditcur3/.../mappers.ts:200-212` is unchanged and the product and option builders still ignore it).

### F-MLB-01-S013 `catalogSelect.ts` is classed "compressed" because of one 534-character line

- Severity: info
- Aspect: code quality
- Where: `apps/mobile/src/lib/catalogSelect.ts:169`
- Effective: no
- What is wrong: The ledger marks the file `compressed` (a line over 400 characters). The only such line is `APP_SETTINGS_SELECT`, an unbroken string literal that `:156-158` says must stay unbroken so supabase-js can infer the row type; the test at `catalogSelect.test.ts:119-123` pins it to the column list. This is deliberate. Recorded because PLAN §2.1 asks that compression itself be recorded.
- Evidence: `awk 'length>400'` finds line 169 only; the file was read in full as written, no pretty-print copy was needed.
- How to reproduce or confirm: the `awk` command.
- Impact: none; the line is long to read and diff but is pinned by a test.
- Confidence: confirmed.
- Suggested fix: none required.
- Live step implied: none.
- Fixed since the pinned commit: no.
