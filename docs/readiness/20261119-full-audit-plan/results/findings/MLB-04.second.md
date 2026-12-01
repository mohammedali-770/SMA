# MLB-04 second read: findings

Package MLB-04 (mobile lib and services, eight files, 1,198 lines) read in full a second time, line 1 to the last line of every file, under PLAN.md 5.1 and 5.5. All eight files are byte-identical in the current tree (checked with `cmp` against the 2026-11-24 default-branch checkout), so every finding below is still present today.

Independence note: I read nothing under `results/`. One accidental exposure: a bare `ls results` (a directory listing, no file opened) showed the names `INTERIM.md`, `coverage` and `cross` before I stopped. No finding content was seen.

Checked beyond the eight files, to test claims they make: the web mirror `src/lib/supportContact.ts` and `src/lib/mirrorParity.test.ts` (the code is identical once comments are removed; confirmed with a diff); `navigationLatch.ts` (800 ms timeout safety net); `20260924…_place_order_variant_availability.sql` and the later migrations that assert its function hash; `branch_variant_availability_test.sql` (executes the lapsed-timer case); the address trigger migrations (`20260801…`, `20260724…`, `20261005…server_input_bounds`); `addressForm.ts`; `public/index.html` against the installed Expo template (identical after removing the documented additions, reproduced with the test's own regexes); the expo-router plugin (`asyncRoutes: false` honoured).

No critical or high finding.

### F-MLB-04-S001 Support-link "can never inject" guarantee is overstated: mailto accepts a query string, tel concatenates digits across text

- Severity: low
- Aspect: Inputs, Truth of comments and names, Authorization (admin-controlled value)
- Where: apps/mobile/src/lib/supportContact.ts:11-14 (claim), :48-54 (`telLink`), :100-105 (`mailtoLink`), :125 and :129 (`visibleSupportChannels`); mirrored byte-for-byte in src/lib/supportContact.ts
- Effective: yes
- What is wrong: The header says links are "CONSTRUCTED here from validated fragments (digits, a vetted email) — an admin-stored value can never inject an arbitrary URL or scheme". The email check is `/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/`, which allows `?`, `&`, `=`, `/` and `:` after the domain. A stored value such as `a@b.sa?subject=x&body=http://host/x` passes and becomes `mailto:a@b.sa?subject=x&body=http://host/x`, with an admin-chosen subject and body. Separately, `telLink` deletes every non-digit from arbitrary text, so a ten-digit mobile number followed by ` ext 12` (or a landline followed by ` / 4568`) becomes a `tel:` link whose digits run on into the extension, a number the admin did not type, while the row shows the raw text.
- Evidence: supportContact.ts:103 `if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return null;` and :104 `return \`mailto:${v}\`;`. supportContact.ts:51-53 `const digits = raw.replace(/\D/g, ''); if (digits.length < 7 || digits.length > 15) return null; return \`tel:${plus ? '+' : ''}${digits}\`;`. Probe (node, regex copied from the file): `a@b.sa?body=http://evil.example/x` returns accepted and not a placeholder; `a@b.sa?bcc=x@y.zz` is rejected only because it contains a second `@`.
- How to reproduce or confirm: run the two regexes above on the strings quoted; or in the web admin console enter the mailto string as the support email and open the customer app's Legal and Support screen (`LegalListScreen.tsx:27-30` opens `c.url` with `Linking.openURL`).
- Impact: Only an administrator at AAL2 can write the value, so this is a trusted-source weakness, not a customer-reachable injection. Worst case is a mail composer pre-filled with admin-chosen text, or a call placed to a mis-concatenated number. The claim in the header is what is wrong: a reader would rely on it as a security property.
- Confidence: confirmed (probe output above); the end-to-end screen was not run.
- Suggested fix: direction only. Restrict the email local part and domain to a conservative character set, or build the mailto from the parsed address only. Either require `tel:` input to be digits, spaces, dashes, parentheses and one leading plus, or soften the header claim.
- Live step implied: none (client code and its web mirror; the mirror parity test forces both copies to change together). Reaches customers only in the next app build.
- Fixed since the pinned commit: no. Current tree apps/mobile/src/lib/supportContact.ts:100-105 and :48-54 are identical.

### F-MLB-04-S002 The placeholder guard also hides real working hours and phone values ("24x7", "x12" extensions), with no warning for hours or description

- Severity: low
- Aspect: Correctness, Inputs, Failure (silent hide)
- Where: apps/mobile/src/lib/supportContact.ts:42-43 (`isPlaceholderValue`), :134-138 (`workingHoursText`), :141-145 (`supportDescription`); src/components/admin/SettingsPanel.tsx:932 (only caller that warns, channels only)
- Effective: yes
- What is wrong: The masked-digit rule `/\d\s*x/i.test(raw) || /x{2,}/i.test(raw)` matches any digit followed by `x` and any `xx`. So the hours text `Open 24x7` or `Daily 24 x 7`, a phone written with an extension such as a landline followed by ` x123`, and an email such as `support2x@...` are all classed as placeholders and never shown. The admin panel warns about placeholders for the three channels only (SettingsPanel.tsx:925-933); the hours and description fields (`support_hours_en`, `support_desc_ar` and so on) get no preview or warning, so the row just disappears.
- Evidence: supportContact.ts:43 `if (/\d\s*x/i.test(raw) || /x{2,}/i.test(raw)) return true;`; :137 `return v && !isPlaceholderValue(v) ? v : null;`. Probe: `"Open 24x7" true`, `"Daily 24 x 7" true`, `"support2x@spicymeal.sa" true`, `"Sat-Thu 10am - 2am" false`. The web test `src/lib/supportContact.test.ts` has no case containing `\dx` (grep for `[0-9]x` returns nothing).
- How to reproduce or confirm: run the probe, or save `Open 24x7` as English hours in the admin panel and open the customer Legal and Support screen: the "Working hours" row is absent.
- Impact: Customers lose a support hours line, or a support phone or email, that the owner believes is published. Fails closed (hides), so no wrong data is shown.
- Confidence: confirmed.
- Suggested fix: direction only. Apply the masked-digit rule only to phone-shaped channel values, not to free-text hours or description, and test the `24x7` and `x12` cases; show the hours and description fields the same hidden-value warning the channels get.
- Live step implied: none beyond an app build and an admin console deploy (mirrored file).
- Fixed since the pinned commit: no. Current tree identical at apps/mobile/src/lib/supportContact.ts:42-43 and :134-145.

### F-MLB-04-S003 Every check_violation (23514) is shown as "Add a nearby landmark", including the label, coordinate and short-address checks; any 23503 reads "couldn't remove"

- Severity: low
- Aspect: Correctness, Failure, Truth of comments and names, Bilingual
- Where: apps/mobile/src/services/addressPayload.ts:159-162 (`classifyAddressError`), :178-181 and :188-191 (copy); apps/mobile/src/services/addressPayload.test.ts:135-141 (no case for these)
- Effective: yes (reachable only if client validation is bypassed or diverges)
- What is wrong: The classifier maps SQLSTATE `23514` and `23502` to `invalid_description`, whose copy is "Add a nearby landmark so the driver can find you". Since `20261005…_server_input_bounds.sql` the server also raises `check_violation` for a label over 60 characters ("The address name is too long.") and for a coordinate outside range ("The location is not a valid point on the map."), and the column CHECK on `national_short_address` raises 23514 too. Those customers would be told to add a landmark. Likewise `23503` maps to `constrained` ("We couldn't remove that address"), which is wrong for a create (insert) that fails the `customer_id` foreign key to `profiles`. The payload builder also forwards a `NaN` coordinate, which JSON turns into `null`, and the column accepts null, so a pin-less address would be stored.
- Evidence: addressPayload.ts:160 `if (code === '23514' || code === '23502' || /location description|landmark/.test(message)) {` then `return 'invalid_description';`. `20261005…_server_input_bounds.sql` (function `enforce_address_bounds`): `errcode = 'check_violation', message = 'The address name is too long. Keep it under 60 characters.'` and `message = 'The location is not a valid point on the map.'`. `20260707…_addresses.sql:11-13` short-address CHECK. addressPayload.ts:61-62 `latitude: input.latitude, longitude: input.longitude` with no finite check.
- How to reproduce or confirm: call `classifyAddressError({ code: '23514', message: 'The address name is too long.' })` and read the returned key (`invalid_description`). Confirming the end-to-end path needs a local database and a build that skips `addressForm.ts`; not run.
- Impact: Misleading message on a path that the editor form already guards (`validateAddressForm` checks label length, usable fix and short-address format, `addressForm.ts:101-118`), so customers meet it only when the form and the server rules drift. Low.
- Confidence: confirmed for the classifier behaviour; likely for the "NaN becomes null" step (the Postgres column is nullable, and JSON.stringify(NaN) is null).
- Suggested fix: direction only. Classify by constraint name or by message text for the three cases, keep `invalid_description` for the landmark trigger only, give the other two their own copy, reject non-finite coordinates in `toAddressInsert`, and add test cases for them.
- Live step implied: none (client only; next app build).
- Fixed since the pinned commit: no. Current tree identical at apps/mobile/src/services/addressPayload.ts:159-162; `20261005…` is still the latest address bounds definition there.

### F-MLB-04-S004 The client "parity with the server predicate" test pins a frozen historical migration, and its threshold is met by the migration's own self-check

- Severity: low
- Aspect: Tests, Truth of comments and names
- Where: apps/mobile/src/lib/variantAvailabilityMatrix.test.ts:105-122
- Effective: yes
- What is wrong: The test is named "place_order still applies the rule this builder mirrors" and says it will "Fail here" if the server stops treating a lapsed timer as open. It reads `20260924…_place_order_variant_availability.sql`, a file that is already applied and cannot meaningfully change. A later migration that redefines `place_order` would be a new file, which this test never opens. It also asserts only `>= 2` occurrences of the predicate, while the file holds four: two in the function bodies (lines 358 and 849) and two inside the migration's own `position(...)` verification block (lines 1063-1064). Removing the predicate from both bodies leaves two occurrences and the test still passes.
- Evidence: test line 121 `expect(sql.split(predicate).length - 1).toBeGreaterThanOrEqual(2);`. `grep -n "bva.snoozed_until is null or bva.snoozed_until > now()"` on the migration returns lines 358, 849, 1063, 1064.
- How to reproduce or confirm: the grep above; mutate the two body lines in a scratch copy and count the remaining matches.
- Impact: A dead-weight guard, not an exposure. The server rule itself is covered by a behavioural SQL suite that runs the money path (`supabase/tests/branch_variant_availability_test.sql:186-189`, a lapsed timer must not block), and later migrations assert the `place_order` hash. So the real protection exists elsewhere, but this test cannot be what catches server drift, which its comment claims.
- Confidence: confirmed.
- Suggested fix: direction only. Either drop the test and point the comment at the SQL suite, or compare against the live definition from the local chain database.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree identical at apps/mobile/src/lib/variantAvailabilityMatrix.test.ts:105-122.

### F-MLB-04-S005 Test hygiene in the web-export tests: path encoding, writes to the real dist/app, a token check bypassable by destructuring, a silent skip

- Severity: info
- Aspect: Tests, Correctness
- Where: apps/mobile/src/lib/webExportSourceMaps.test.ts:280 (`new URL(...).pathname`), :275-277 and :313-319 (real `dist/app`), :266-269 (token regexes); apps/mobile/src/lib/webIndexTemplate.test.ts:66 (`it.skipIf(template === null)`)
- Effective: yes
- What is wrong: (1) `const script = new URL('../../scripts/export-web.js', import.meta.url).pathname` keeps percent-encoding, so a checkout path with a space (for example `/Users/John Doe/...`) gives `.../John%20Doe/...`, the spawn fails and the two process tests fail with a confusing status. (2) The token-case process test lets `export-web.js` run its cleanup over the real `dist/app` (the test comment says so), deleting `.map` files and stripping map comments from a developer's real build output. `dist/` is gitignored, so nothing tracked changes. (3) `not.toMatch(/SENTRY_AUTH_TOKEN\s*[)\].,;]/)` and `/process\.env\.SENTRY_AUTH_TOKEN/` do not match `const { SENTRY_AUTH_TOKEN } = process.env` or `process.env['SENTRY_AUTH_TOKEN']`; the "never reads the token value" check can be passed by code that does read it (probe output: the two forms return false). (4) The "otherwise identical to the installed Expo template" check is skipped silently when the template cannot be resolved; I confirmed it resolves and passes where `expo` is installed (comparison reproduced and true), but a missing install would skip it without a flag.
- Evidence: the lines cited; node probe `new URL('file:///Users/John Doe/x/export-web.js').pathname` returns `/Users/John%20Doe/x/export-web.js`.
- How to reproduce or confirm: run the probe; run the suite from a directory with a space in its path.
- Impact: Developer-experience and test-strength notes only. The shipping script (`export-web.js`) does not read the token directly today (grep of the file confirms).
- Confidence: confirmed for (1) and (3); likely for (2) and (4) (I did not run vitest: `apps/mobile/node_modules` is empty in this tree).
- Suggested fix: direction only. Use `fileURLToPath`, point the process test's output at a temp directory or stub the cleanup, assert on `process.env` access more broadly, and fail rather than skip when the template is missing in CI.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree identical.

### F-MLB-04-S006 Arabic strings in this package have not had a native read

- Severity: info
- Aspect: Bilingual
- Where: apps/mobile/src/services/addressPayload.ts:186-195 (`addressErrorCopy.ar`)
- Effective: yes
- What is wrong: PLAN 5.5 asks for Arabic that needs a native read to be listed. The eight Arabic address-error lines are engineering-drafted; I cannot judge idiom or tone and nothing in the tree records a native review of them. Examples worth a look: `checkout_in_progress` uses «عملية شراء» ("purchase") for what the English calls a checkout, and `invalid_description` says «المندوب» for the driver.
- Evidence: the lines cited. The test at addressPayload.test.ts:247-252 checks only that the Arabic differs from English and contains Arabic script.
- How to reproduce or confirm: have a native speaker read the eight strings.
- Impact: Possible stilted or imprecise copy on an error path. No functional effect.
- Confidence: suspected (I cannot verify Arabic quality).
- Suggested fix: direction only. Add these to the owner's native-read list.
- Live step implied: an owner decision on who reads them; a text change needs an app build.
- Fixed since the pinned commit: no. Current tree identical.
