# MLB-04 findings: mobile support contacts, navigation latch, address payloads and four web-export/availability tests

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, all 8 equal to `ledger.tsv`), each from line 1 to its last
line in the ranges recorded in `results/coverage/MLB-04.tsv`.
`webExportSourceMaps.test.ts` was read in two ranges (1-170, 171-320); every
other file in one.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read there: the web mirror `src/lib/supportContact.ts` (diff:
header comments only) and `src/lib/mirrorParity.test.ts:1-67`;
`src/components/admin/SettingsPanel.tsx:920-960` and `:1025-1044` (the
console's support-settings form); `apps/mobile/src/lib/navigationLatch.ts`
(whole file); `apps/mobile/src/lib/mappers.ts:150-230`;
`apps/mobile/src/features/order/cartValidation.ts:80-84`;
`apps/mobile/src/services/api.ts:40-60`, `:140-186`, `:615-660`;
`apps/mobile/scripts/export-web.js:1-60`; `apps/mobile/app.json:68-71` and
`apps/mobile/app.config.js:49-57`;
`supabase/migrations/20260707120300_addresses.sql:1-40`,
`20260724170000_require_address_description.sql:55-75`,
`20260801120100_checkout_session_address_fk_set_null.sql:200-300`,
`20261005120000_server_input_bounds.sql:270-320`,
`20260924120000_place_order_variant_availability.sql:270-295`, `:375-390`;
`20260820111000_branch_availability_sweeper.sql:140-152`;
`supabase/functions/payment-verify/index.ts:155-245` (to test the claim that
nothing cancels a checkout session).

Executed locally only:

- `vitest run` on the six package test files plus
  `apps/mobile/src/lib/navigationLatch.test.ts`,
  `src/lib/supportContact.test.ts` and `src/lib/mirrorParity.test.ts`:
  8 files, 101 tests, all pass. The `skipIf` identity case in
  `webIndexTemplate.test.ts` ran (verbose reporter shows it passed). No
  `dist/` directory existed before or after; `git status` unchanged.
- A clone of the chain template, `audit_mlb_04_1` (dropped afterwards), with
  one synthetic auth user. As `authenticated`, four inserts into
  `public.addresses`, each rolled back: a short address of three letters and
  four digits, a 61-character label, latitude 95, and a one-character
  landmark. All four raised `23514` (messages quoted in F-MLB-04-003). A
  fifth, valid insert succeeded, which is the known positive for the setup.
- Scratch copies of `addressPayload.ts` and `supportContact.ts` outside the
  repository (deleted afterwards), run with
  `node --experimental-strip-types`, to feed the real functions the inputs
  quoted below.

Cross-references: F-MLB-01-003 (the product and option matrices ignore a
lapsed snooze) is the code defect that F-MLB-04-004's comment hides; the
MAU-04 cross-reference note asked which SQLSTATE `enforce_address_bounds`
raises and what the customer sees, and F-MLB-04-003 answers it.

### F-MLB-04-001 The placeholder guard hides real hours, descriptions and contacts that contain a digit before an x, or two x's, and the console only warns for the three channels

- Severity: low
- Aspect: correctness, operator UX
- Where: `apps/mobile/src/lib/supportContact.ts:43` (`isPlaceholderValue`), used by `workingHoursText` `:137` and `supportDescription` `:144`; same code in `src/lib/supportContact.ts`; console `src/components/admin/SettingsPanel.tsx:929-935`
- Effective: yes (Legal & Support screen in the customer app)
- What is wrong: `if (/\d\s*x/i.test(raw) || /x{2,}/i.test(raw)) return true;` treats any value with a digit followed by `x`, or with two consecutive x's, as a template placeholder. Ordinary text matches: working hours "Open 24x7", a description "Call us 24 x 7", an email whose local part or domain contains "xx". Those values are hidden from customers. The console's `warn()` explains a hidden value only for phone, WhatsApp and email; the hours and description inputs (`:1025-1044`) get no warning, so the admin saves a value that silently never appears.
- Evidence: scratch run of the real module: `workingHoursText({hoursEn:'Open 24x7'},'en')` returned `null`; `supportDescription({descEn:'Call us 24 x 7 for help'},'en')` returned `null`; `isPlaceholderValue('support@maxxis.sa')` returned `true`. `SettingsPanel.tsx:929` `const warn = (enabled: boolean, value: string, ok: boolean)` is called only for the three channels.
- How to reproduce or confirm: run the three calls above against a copy of the module, or in the console set "Working hours (EN)" to "Open 24x7" and open Legal & Support in the app.
- Impact: customers do not see the support hours or description the business configured; no customer data or money is involved. Arabic text is unaffected unless it contains Latin x's.
- Confidence: confirmed for the function; the console path is read, not run.
- Suggested fix: tie the masked-digit rule to phone-shaped values only (for example, require the value to be mostly digits and x's), and show the console's placeholder warning on the hours and description fields too.
- Live step implied: EAS build for the app; web deploy for the console.

### F-MLB-04-002 `telLink` joins every digit in the stored text, so a number written with an extension or a note dials a different, non-existent number while the console reports it valid

- Severity: low
- Aspect: correctness, inputs
- Where: `apps/mobile/src/lib/supportContact.ts:48-54` (`telLink`), `:124-125` (`visibleSupportChannels`); console `src/components/admin/SettingsPanel.tsx:925`
- Effective: yes
- What is wrong: `const digits = raw.replace(/\D/g, '');` keeps every digit anywhere in the value and only checks a 7-15 length. A Riyadh landline entered with a two-digit extension (written as `011 …  ext 12`, ten digits plus two) yields a `tel:` URL of twelve digits, the landline with the extension appended. The row still displays the raw text, so the customer sees the right number and dials a wrong one. The console's `phoneOk = telLink(...) !== null` is true, so no warning appears.
- Evidence: scratch run of `visibleSupportChannels` with phone set to a ten-digit landline followed by " ext 12" and `phoneEnabled: true`: one channel, `display` equal to the raw text, `url` equal to `tel:` plus the twelve concatenated digits. With a leading `+966` the same input gave a fourteen-digit `tel:+…` URL.
- How to reproduce or confirm: call `telLink('<landline> ext 12')` on a copy of the module.
- Impact: a customer pressing "Call" reaches no one or the wrong line; only after an admin types an extension or note into the field.
- Confidence: confirmed.
- Suggested fix: accept only digits with separators (as `normalizeSaudiMobile` does at `:66-68`) and reject other text, or strip a recognised extension suffix before building the URL.
- Live step implied: EAS build; web deploy.

### F-MLB-04-003 Every check violation on an address save tells the customer to add a landmark, including an invalid short address, a long name and an off-map point

- Severity: low
- Aspect: correctness, failure, bilingual
- Where: `apps/mobile/src/services/addressPayload.ts:160-162` (`classifyAddressError`), `:201-203` (`addressErrorMessage`); pinned by `apps/mobile/src/services/addressPayload.test.ts:138`
- Effective: yes (`AddressProvider.tsx:170` shows `addressErrorMessage(err, lang)` on every failed create or update)
- What is wrong: `if (code === '23514' || code === '23502' || /location description|landmark/.test(message)) return 'invalid_description';` maps the whole check-violation class to "Add a nearby landmark so the driver can find you". Four different server checks on `public.addresses` raise `23514`: the landmark trigger, the national short address CHECK, and both arms of `enforce_address_bounds` (label over 60, coordinates out of range). For the last three, a customer who already wrote a landmark is told to add one. `services/api.ts:51-55` preserves the SQLSTATE, so the code branch is the one taken.
- Evidence: on the local clone, as `authenticated`: `ERROR: 23514: new row for relation "addresses" violates check constraint "addresses_national_short_address_check"`; `ERROR: 23514: The address name is too long. Keep it under 60 characters.`; `ERROR: 23514: The location is not a valid point on the map.`; `ERROR: 23514: A location description (nearest landmark) is required.` Feeding the first three, each as an Error with `code: '23514'`, to the real `classifyAddressError` printed `invalid_description | Add a nearby landmark so the driver can find you` three times.
- How to reproduce or confirm: the clone inserts and scratch run above.
- Impact: small. The profile form validates the short address (`fieldState.ts:102`) and the label length (per the comment at `20261005120000_server_input_bounds.sql:270-272`), and coordinates come from the map, so these are reached only where a client path skips that validation or a rule drifts. When reached, the customer is sent to fix the wrong field and cannot save.
- Confidence: confirmed (classifier output and server SQLSTATEs both measured).
- Suggested fix: distinguish by message or constraint name before falling back on the SQLSTATE (the server messages are distinct), add copy for "short address" and "name too long", and add tests for each.
- Live step implied: EAS build.

### F-MLB-04-004 The tier test's header says only the size level carries a restore time; the server applies the same timer rule to products and options

- Severity: low
- Aspect: truth of comments, tests
- Where: `apps/mobile/src/lib/variantAvailabilityMatrix.test.ts:10-13`
- Effective: no (comment), but it describes and justifies live behaviour
- What is wrong: "Three levels of availability now exist — product, size, option — and only the size level carries a RESTORE TIME the client must interpret." The effective `place_order` (latest definition in `20260924120000_place_order_variant_availability.sql`) checks `and (bpa.snoozed_until is null or bpa.snoozed_until > now())` at `:290` for products and `and (bma.snoozed_until is null or bma.snoozed_until > now())` at `:386` for options, the same lazy expiry as the size check at `:358`. The client applies it only to sizes (`mappers.ts:207`); `buildMatrix` (`mappers.ts:224-227`) ignores the timer. The comment presents that asymmetry as correct, which is why no test covers the other two axes. The code defect is F-MLB-01-003.
- Evidence: the quoted lines; `grep -rln "function public.place_order"` lists `20260924120000` as the last file that defines it.
- How to reproduce or confirm: read the three predicates in the file named above.
- Impact: a reader is told the product and option matrices are right as they are. Customer effect, under one minute per expired snooze because the sweeper runs every minute (`20260820111000_branch_availability_sweeper.sql:144-147`), is F-MLB-01-003's.
- Confidence: confirmed.
- Suggested fix: correct the comment when F-MLB-01-003 is fixed, and extend the test to all three axes.
- Live step implied: none.

### F-MLB-04-005 The parity pin can lose half its predicates and still pass, and it reads one fixed migration rather than the effective definition

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/lib/variantAvailabilityMatrix.test.ts:106-122`
- Effective: yes (CI test)
- What is wrong: the comment says the predicate appears "Twice in the two money-path function bodies, twice more in the migration's own verification block", and the file does contain it exactly 4 times (`:358`, `:849`, `:1063`, `:1064`). The assertion is `toBeGreaterThanOrEqual(2)`, so the file could lose the predicate from both function bodies and still pass on the verification block's two string literals. It also reads only `20260924120000`; a later migration that redefines `place_order` or `compute_order_snapshot` without the predicate would not be seen, which is the drift the test says it exists to catch ("if the server ever stops treating a lapsed timer as open").
- Evidence: `grep -c "bva.snoozed_until is null or bva.snoozed_until > now()"` on the file prints `4`; the assertion at `:121`.
- How to reproduce or confirm: in a scratch copy, delete the predicate at `:358` and `:849`; the test still passes.
- Impact: a server change that made the client looser than the server would not fail this test. Today the effective definition is in this file, so nothing is wrong yet.
- Confidence: confirmed by reading; the mutation was not run.
- Suggested fix: assert the exact count, or read the newest migration that defines each function (as other drift tests in the tree do).
- Live step implied: none.

### F-MLB-04-006 Two test gaps: the navigation-latch hook has no test, and the template identity case passes by skipping when the template cannot be resolved

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/lib/useNavigationLatch.ts:15-29`; `apps/mobile/src/lib/webIndexTemplate.test.ts:23-30`, `:65-68`
- Effective: yes
- What is wrong: `navigationLatch.test.ts` covers `createNavigationLatch`, but nothing exercises the hook's wiring (release on focus, dispose on unmount, a stable guard). Separately, `expoTemplate()` returns `null` on any resolution error and `it.skipIf(template === null)` then skips the case that notices an Expo template change, so an install layout change turns the check into a skip, not a failure.
- Evidence: `grep -rn "useNavigationLatch" apps/mobile/src` finds only the hook and its three callers; the `catch { return null; }` at `:27-29`.
- How to reproduce or confirm: `vitest run --reporter=verbose` shows the identity case ran here; break the `createRequire` path in a scratch copy to see it skip.
- Impact: low; both protect UX (duplicate screens, stale splash template).
- Confidence: confirmed.
- Suggested fix: fail rather than skip when running in CI, and add a small hook test with a mocked `useFocusEffect`.
- Live step implied: none.

Refuted at reconciliation: in part. The claim that nothing exercises the hook's wiring is wrong. `apps/mobile/src/lib/navigationLatch.test.ts:78-83` reads `lib/useNavigationLatch.ts` and pins the release-on-focus `useFocusEffect`, the `dispose` on unmount and the `tryAcquire` guard as source text (the first read's `grep -rn useNavigationLatch` should have listed `navigationLatch.test.ts:78`). The hook is pinned by regex, not executed, which is weaker, not absent. The `skipIf` half stands.

### F-MLB-04-007 `mailtoLink` accepts a query string, so "a vetted email" can carry a preset subject and body

- Severity: info
- Aspect: inputs, truth of comments
- Where: `apps/mobile/src/lib/supportContact.ts:100-105` (`mailtoLink`), header `:11-14`
- Effective: yes
- What is wrong: the pattern `/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/` admits `?`, `&` and `=` after the domain, so a stored value such as `help@<domain>.sa?subject=…&body=…` becomes a `mailto:` URL that pre-fills the customer's message. The header says links are built from "validated fragments (digits, a vetted email)". The scheme cannot change and a second `@` is refused (so no `cc=`), and only an administrator can write the setting, so this is a looser validator than described, not an exposure.
- Evidence: scratch run: `mailtoLink('help@spicymeal.sa?subject=Refund&body=Send-card-number')` returned the same string prefixed with `mailto:`.
- How to reproduce or confirm: the call above on a copy of the module.
- Impact: none today; a mistaken or hostile admin edit could pre-fill misleading text in a customer's email.
- Confidence: confirmed.
- Suggested fix: refuse `?`, `#`, `&` and `/` in the address.
- Live step implied: none.

## Not verified

- The navigation latch on a device or the web build (double tap, focus
  release): read only.
- Whether any client path other than the profile editor can send an invalid
  short address or an over-long label, which decides how often F-MLB-04-003
  is reached (the other address-creating screens are in other packages).
- The Arabic copy in `addressPayload.ts:187-194` has not had a native read; it
  reads as correct to a non-native reader.
- RTL layout and accessibility of the Legal & Support rows: the screen is in
  another package.

## Reconciliation

Reconciler: third reader, run after both reads. Every finding below was re-checked against the code in the pinned tree and the same file in the current tree (`auditcur3`, 50a2241). All eight package files, `src/lib/supportContact.ts`'s mobile copy and `apps/mobile/scripts/export-web.js` are byte-identical there (`cmp`), so every confirmed item is still present ("Effective: yes", "Fixed since the pinned commit: no"). One change in the current tree matters to F-MLB-04-004 and F-MLB-04-005: `supabase/migrations/20261019120000_loyalty_points_reservation.sql` now also defines `place_order` (not in the pinned tree) and keeps all three predicates (`:403` product, `:471` size, `:499` option). `SettingsPanel.tsx` moved (warn helper now at `:854-857`) but still warns for the three channels only.

Probes run against the real module in place (no file written): `telLink('011 234 5678 ext 12')` returned `tel:011234567812`; `mailtoLink('a@b.sa?subject=x&body=http://host/x')` returned the `mailto:` form with the query; `workingHoursText({hoursEn:'Open 24x7'},'en')` returned `null`; `isPlaceholderValue('support@maxxis.sa')` returned `true`; `new URL('file:///Users/John Doe/x/export-web.js').pathname` returned `/Users/John%20Doe/x/export-web.js`.

| id            | made by                                                               | outcome                                         | evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | --------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MLB-04-001  | both (second: S002)                                                   | confirmed, low in both                          | `supportContact.ts:43` `/\d\s*x/i` or `/x{2,}/i`; probes above; console `warn()` takes only the three channels. S002 adds phone and email examples with the same cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F-MLB-04-002  | both (second: S001, tel half)                                         | confirmed, low in both                          | `supportContact.ts:50-53` `raw.replace(/\D/g, '')`; probe gave a twelve-digit `tel:` for a ten-digit number plus "ext 12"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F-MLB-04-003  | both (second: S003)                                                   | confirmed, low in both                          | `addressPayload.ts:160` maps `23514`/`23502` to `invalid_description`; `20261005120000_server_input_bounds.sql:270-300` raises `check_violation` with the label and coordinate messages. S003's extra points are in the S003 row                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F-MLB-04-004  | first only                                                            | confirmed, low                                  | test `:10-13` says only the size level carries a restore time; `20260924120000_place_order_variant_availability.sql:290` (`bpa`) and `:386` (`bma`) apply the same timer rule; `mappers.ts:224-227` `buildMatrix` ignores `snoozed_until`. Current tree: comment unchanged; the server rule now also at `20261019120000...:403,:499`                                                                                                                                                                                                                                                                                                                                                                  |
| F-MLB-04-005  | both (second: S004)                                                   | confirmed, low in both                          | test `:121` `toBeGreaterThanOrEqual(2)`; predicate occurs at `:358`, `:849`, `:1063`, `:1064` of the one file it reads. Current tree: `place_order` has since been redefined in `20261019120000`, which this test never opens, and the predicate survived there, so the drift it should catch has not happened                                                                                                                                                                                                                                                                                                                                                                                        |
| F-MLB-04-006  | first only                                                            | downgraded in scope, severity stays info        | half 1 (no hook test) refuted in part: `navigationLatch.test.ts:78-83` pins the hook's wiring as source text (line appended under the finding). Half 2 stands: `webIndexTemplate.test.ts:66` `it.skipIf(template === null)` and `:27-29` `catch { return null; }`. The second read made half 2 as S005 item 4                                                                                                                                                                                                                                                                                                                                                                                         |
| F-MLB-04-007  | both (second: S001, mailto half)                                      | confirmed, info (first) vs low (second)         | `supportContact.ts:103-104` accepts `?subject=...&body=...`; probe returned `mailto:` plus the query. Severity: I keep info. Only an administrator at AAL2 writes the value, the scheme is fixed, a second `@` is refused, and the impact is a pre-filled mail composer. S001 rates the pair low because it includes the tel half, which F-MLB-04-002 already carries at low                                                                                                                                                                                                                                                                                                                          |
| F-MLB-04-S001 | second only as an id; content is F-002 plus F-007                     | confirmed, no new defect                        | same lines and probes as F-002 and F-007. Its framing (the header's "can never inject" claim is overstated) is the same truth-of-comments point as F-007. It stands under its S id but adds nothing the first read lacked                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F-MLB-04-S002 | second only as an id; content is F-001                                | confirmed, low                                  | same cause and lines as F-001; adds phone ("x123") and email ("support2x") examples that follow from the same regex                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| F-MLB-04-S003 | second only as an id; core is F-003                                   | confirmed core, low; two extras partly verified | core as F-003. Extras: `23503` maps to `constrained` (`addressPayload.ts:159`), whose copy is "We couldn't remove that address" (`:179`), so a failed create that hits the `customer_id` foreign key reads as a removal failure (read, not run; needs a signed-in user with no profile row, so rare). `toAddressInsert` forwards `latitude: input.latitude` unchecked (`:61-62`, typed `number` at `:22-23`) and the bounds trigger lets a null coordinate through (`20261005120000...:271-272` "A coordinate may still be NULL"), so a NaN becomes JSON null and a pin-less address could save (reasoning from JSON and the trigger text; not run, and `addressForm.ts` was not shown to prevent it) |
| F-MLB-04-S004 | second only as an id; content is F-005                                | confirmed, low                                  | same as F-005. S004's added point, that the behavioural SQL suite (`supabase/tests/branch_variant_availability_test.sql`) is the real protection, was not re-checked by me and is unknown                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F-MLB-04-S005 | second only                                                           | confirmed, info                                 | (1) pathname encoding: probe above, and the test builds `script` with `.pathname` at `webExportSourceMaps.test.ts:280`; (2) the test's own comment (`:274-277`) says the token case runs cleanup over the real `dist/app`; (3) the regexes at `:266-269` do not match `const { SENTRY_AUTH_TOKEN } = process.env` (`}` is outside the `[)\].,;]` class) or `process.env['SENTRY_AUTH_TOKEN']`; (4) as F-006 half 2. The shipping script does not read the token (`export-web.js:31,37-39` comments, no `process.env.SENTRY_AUTH_TOKEN` read). Test strength only; the first read marked this file clean and missed all four                                                                           |
| F-MLB-04-S006 | second only (the first read listed the same gap under "Not verified") | confirmed, info                                 | `addressPayload.ts:186-195` Arabic copy is engineering-drafted; «عملية شراء» at the `checkout_in_progress` line and «المندوب» at `invalid_description`. PLAN 5.1 asks for Arabic that needs a native read to be listed. I cannot judge the Arabic either                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Counts: both 5 (F-MLB-04-001, -002, -003, -005, -007, matched to S002, S001, S003, S004, S001); first only 2 (F-MLB-04-004, F-MLB-04-006); second only 2 (S005, S006); refuted in full 0, refuted in part 1 (F-MLB-04-006, first half).

What the disagreements say. The two readers agree on every defect in the support-contact and address code, which is the part with real logic, and neither found a critical or high issue. Their disagreements are all in the tests: the second read caught the web-export test weaknesses (S005) and the Arabic-copy flag (S006), where the first read called `webExportSourceMaps.test.ts` clean, and the first read caught the comment that misdescribes which availability levels carry a restore time (F-004), which the second read treated as correct. F-004 is the one real first-only finding: it is the same defect class as F-MLB-01-003, a comment that makes a server rule look client-only, and it is still present. The one error found in a reader was the first read's claim that the navigation hook is untested, caused by a grep result that omitted a test file. Both readers' evidence for the parity test, the placeholder regex and the address classifier reproduced exactly. The package's weakness is test files that pin source text or skip silently rather than behaviour, not product code. The second read's S001, S002, S003 and S004 stand under their S ids as duplicates of F-002/F-007, F-001, F-003 and F-005; S005 and S006 are real second-only findings that stand under their S ids.
