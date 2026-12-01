# MCO-03 second read: findings

Package MCO-03 (Mobile: checkout), second independent read, pinned commit
`fe53628`. Ten files, 2,089 lines, read in full. All ten files are byte-identical
in the current tree (`50a2241`), so every finding below is still present there.

What was checked beyond reading:

- `computePreviewTotals` was run (esbuild bundle in the session scratch
  directory) on 40,000 pseudo-random carts and compared with the server's
  loyalty and total arithmetic executed in Postgres 16 on a clone of the chain
  template: 0 mismatches in redeemed points, loyalty discount, delivery fee or
  total (20,029 cases redeemed points). The comparison was shown able to fail:
  changing `floor` to `round` in the SQL side produced 7,224 mismatches.
- `supabase/tests/checkout_preview_parity_test.sql` was run on a clone of the
  chain template: it passes, so the fixture digest still matches what the
  server answers.
- The three test files of the package (`previewParity`, `previewTotals`,
  `vatLabel`) were run with a scratch vitest config (cache and tsconfig
  overridden, nothing written to the tree): 3 files, 89 tests, all pass.
- The server rule the preview mirrors was read in
  `20260924…_place_order_variant_availability.sql` (`compute_order_snapshot`
  from line 655): pre-loyalty base, whole-point floor, minimum, rounding, comp
  zeroing, channel gate, and the delivery-minimum check not being skipped for a
  comped customer. `validate_coupon` caps at the subtotal
  (`20260920…_promo_disclosure_hardening.sql:113`). No money-path defect
  was found in the preview.

No critical or high finding.

### F-MCO-03-S001 The parity fixture is not bound to its digest, and the check that would bind it is not run by CI

- Severity: low
- Aspect: tests, money path (client mirror), documentation claim
- Where: `apps/mobile/src/features/checkout/previewParity.test.ts:130-138`; `apps/mobile/src/features/checkout/previewParity.fixture.json:17`; `scripts/checkout-preview-parity.sh:135-157` (the `--check` branch); `docs/LOYALTY.md:56-58`
- Effective: yes
- What is wrong: the vitest test "is the fixture the SQL suite holds the server to" only asserts that the SQL file contains the line `\set parity_expected_digest '<fixture.digest>'`. It never recomputes a digest from the fixture's `cases`. The digest in the SQL suite is computed from the database's own rows (`supabase/tests/checkout_preview_parity_test.sql:302-315`), not from the JSON. So the JSON `cases` (inputs and the `server` answers that are the test's oracle) can be edited while `digest` stays unchanged, and both the vitest test and the SQL suite stay green. The script's `--check` mode (regenerate in memory, compare cases) is the only thing that would catch it, and nothing runs it: no match in `.github/` or `package.json` (the search term finds its known positives: the script itself and `docs/reference/ci-and-scripts.md:77`). The documentation says the two halves "cannot drift apart unnoticed" (`docs/LOYALTY.md:57-58`), and the test header says "the fixture cannot quietly go stale while this test keeps passing" (`previewParity.test.ts:17-18`); that holds for the server moving, not for the fixture being edited.
- Evidence: `previewParity.test.ts:137` is `expect(suite.split('\n')).toContain(\`\\set parity_expected_digest '${fixture.digest}'\`);` and nothing else in the file reads `fixture.digest`. `grep -rn "preview-parity" .github package.json` returns 0 lines. Fixture line 17: `"digest": "096d83735e2f..."` (12 characters shown).
- How to reproduce or confirm: in a scratch copy, change one `server.total` and the matching preview-visible value consistently (or change a case's `balance`), keep `digest`, run `previewParity.test.ts`: the digest test passes. `bash scripts/checkout-preview-parity.sh --check` against a local database would report DRIFT, but it is not part of any workflow.
- Impact: a hand-edited fixture, or a preview change paired with a matching fixture edit, would pass CI and weaken the only mechanical comparison between the checkout summary and the server. The server stays authoritative at order time, so the exposure is a wrong amount on the checkout screen, not a wrong charge.
- Confidence: confirmed (by reading the test, the suite and the CI files; the tamper scenario itself was not executed)
- Suggested fix: have the test recompute the digest from `cases` the same way the suite does (or hash the `cases` array and store that hash in the suite), and/or run `checkout-preview-parity.sh --check` in the SQL suites job.
- Live step implied: none
- Fixed since the pinned commit: no. The same files are unchanged in the current tree; `grep -rn checkout-preview-parity` over the current `.github/` and `package.json` also returns nothing.

### F-MCO-03-S002 The fixture's `generatedFrom` metadata no longer describes the tree it ships in

- Severity: info
- Aspect: truth of comments and names
- Where: `apps/mobile/src/features/checkout/previewParity.fixture.json:8-15`
- Effective: yes
- What is wrong: the fixture says `"migrations": 155` and `"latestMigration": "20261011…_drop_push_devices_admin_select.sql"`. The pinned tree holds 162 migration files, the latest being `20261018…_refund_cancelled_paid_orders.sql`.
- Evidence: `ls supabase/migrations | wc -l` gives 162. The recorded `functionDefMd5` values (`22e2d4293545...` for `compute_order_snapshot`, `12b6816d256c...` for `place_order`) equal the values every later migration header asserts (for example `20261018…_refund_cancelled_paid_orders.sql:83-84`), and the SQL suite passes on the full pinned chain, so the money path did not move.
- How to reproduce or confirm: count the files; run the parity suite on a clone of the chain template (it passes).
- Impact: none today. A reader using `generatedFrom` to judge freshness would be told the fixture predates seven migrations; it is still valid because none of them redefine the two functions.
- Confidence: confirmed
- Suggested fix: none needed for behaviour; if the metadata is meant as evidence, record only the two function hashes, which are the real dependency.
- Live step implied: none
- Fixed since the pinned commit: no (fixture identical in the current tree).

### F-MCO-03-S003 The comp-with-delivery and delivery-edge rules of the preview are held only by hand-written expectations

- Severity: low
- Aspect: tests, money path (client mirror)
- Where: `apps/mobile/src/features/checkout/previewParity.fixture.json` (23 cases); `apps/mobile/src/features/checkout/previewTotals.test.ts:362-368`, `:390-397`, `:405-414`
- Effective: yes
- What is wrong: the parity table was introduced because a test written from the author's belief would have passed while the server disagreed (`previewParity.test.ts:10-14`). Several preview rules are still pinned only that way. In the fixture, the one comped case (n=18) is a pickup order, so "a comp covers the delivery fee" is never compared with the server; there is no delivery case below the branch minimum, no delivery case with a coupon, and no comped delivery below the minimum. `previewTotals.test.ts:359-361` says these tests "mirror the SQL suite's cases 4 and 8", but that is a verbal link with different numbers: the SQL case 8 uses 64 goods and a fee of 15 (`supabase/tests/comp_members_test.sql:415-417`), the unit test uses 40 and 10.
- Evidence: fixture cases with `"comped": true`: one (`n` 18, `"orderType": "pickup"`, line 573-603). Server behaviour read in `20260924…_place_order_variant_availability.sql:914-916` (minimum not skipped for comp) and `:944-948` (`v_comp_amount := v_total`, fee included); the preview agrees with both today.
- How to reproduce or confirm: list the fixture's `orderType`/`comped`/`coupon` combinations; there is no `delivery`+`comped` row.
- Impact: if the server's comp rule changes (for example the fee stops being comped), the parity test stays green and the checkout would show a comp amount the order does not record.
- Confidence: confirmed
- Suggested fix: add delivery+comp, delivery+coupon and delivery-below-minimum carts to the SQL suite's case table so the fixture covers them.
- Live step implied: none
- Fixed since the pinned commit: no (fixture and test identical in the current tree).

### F-MCO-03-S004 None of the five checkout view components has a test that renders or imports it

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/checkout/view/CheckoutFooter.tsx:92-107` (consent line separators), `CheckoutLines.tsx`, `CouponRow.tsx:52-97`, `DeliveryLocationSection.tsx:109-190`, `Dialog.tsx:17-69`
- Effective: yes
- What is wrong: no test file imports any of these components. `paymentStatusDialog.test.tsx` mocks `./Dialog` (`vi.mock('./Dialog', ...)`), so the real `Dialog` is also unexercised. The consent sentence is built from a three-way ternary, `i < links.length - 2 ? consentSeparator : i === links.length - 2 ? consentLastSeparator : ''` (`CheckoutFooter.tsx:103`), and it is the legal-consent line a customer reads before ordering, in two languages and two directions.
- Evidence: `grep -rln "CheckoutFooter\|consentLastSeparator\|CheckoutLines\|CouponRow\|DeliveryLocationSection" --include=*.test.ts --include=*.test.tsx apps/mobile/src` returns nothing (the same grep style finds `paymentStatusDialog.test.tsx` for `PaymentStatusDialog`, so the approach works). With the three legal documents the app passes today (`CheckoutScreen.tsx:76-80`) the output is correct by reading: `A, B, and C` and `A، B، وC`.
- How to reproduce or confirm: run the grep above.
- Impact: a regression in the consent separators, link wiring or the destructive-confirm dialog would not be caught before release.
- Confidence: confirmed
- Suggested fix: a small render test per component in the style of `paymentStatusDialog.test.tsx` (react-native mocked), or extract the separator rule into a pure function and test it for 1, 2, 3 links in both languages.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-MCO-03-S005 Item rows on Checkout left-align their text in Arabic

- Severity: low
- Aspect: bilingual and RTL layout
- Where: `apps/mobile/src/features/checkout/view/CheckoutLines.tsx:118` (`body: { flex: 1, gap: 2, alignItems: 'flex-start' }`) with `:62` (`[styles.line, rtlRow]`)
- Effective: unknown (not rendered; reasoned from the layout rules)
- What is wrong: the app never calls `I18nManager.forceRTL` and mirrors rows by hand (`apps/mobile/src/i18n/rtl.ts:1-17`, `i18n/documentLang.ts:11-14`). `flex-start` on the column is therefore the physical left edge. In Arabic the row is `row-reverse`, so the text body sits at the right with the stepper on the left, but its children (name, modifier summary, note, price) are shrink-wrapped to the left of the body, away from the reading edge. `Text`'s `textAlign: 'right'` (`design-system/ui/Text.tsx:67-70`) only shows on lines that fill the width. Single-line names would therefore sit toward the stepper rather than against the right edge, unlike the section headings.
- Evidence: the quoted style lines; `Text.tsx:67-70`; the same pattern at `view/OrderTypeRow.tsx:67` (outside this package).
- How to reproduce or confirm: render Checkout in Arabic with a one-line item name and compare with the cart line or the section heading alignment on a device or the web export.
- Impact: cosmetic and inconsistent Arabic layout on the screen where the customer confirms what they are paying for. No functional effect.
- Confidence: likely (settled by one Arabic render)
- Suggested fix: align the column to the reading edge with the existing helper (for example `alignItems: isRTL ? 'flex-end' : 'flex-start'`) or let the children stretch.
- Live step implied: none
- Fixed since the pinned commit: no (`CheckoutLines.tsx:118` in the current tree is identical).

### F-MCO-03-S006 Dead imports, and comments in `Dialog.tsx` that no longer match the code

- Severity: info
- Aspect: dead code, truth of comments
- Where: `CheckoutFooter.tsx:23,25`, `CheckoutLines.tsx:20,24`, `CouponRow.tsx:15,18`, `Dialog.tsx:10,12` (all under `apps/mobile/src/features/checkout/view/`); `Dialog.tsx:1-8`, `Dialog.tsx:41`
- Effective: yes
- What is wrong: (a) `StyleSheet` and the static `color` token object are imported and never used in these four files. `color` is the light-theme constant, so a later use would silently break dark mode. (b) The `Dialog.tsx` header calls it "the one modal shape Checkout uses", but `features/profile/AddressListScreen.tsx:27` imports `ConfirmDialog` from it for address deletion. (c) The `ConfirmDialog` comment says "a destructive confirm and a cancel", yet `Button` offers only primary, secondary and ghost (`design-system/ui/Button.tsx:54-56`): the destructive action (Remove item, Delete address) is the primary ember button listed first, and Cancel is the secondary one.
- Evidence: `grep -nP "(?<![\w.])color(?![\w=:])" ` on the four files returns only the import line each (the pattern also matches the import, so it can find a use); `grep -nw StyleSheet` outside the import returns 0 in all four.
- How to reproduce or confirm: run the two greps.
- Impact: none functional. The dialog styling means the safe choice is the less prominent one on a destructive prompt.
- Confidence: confirmed
- Suggested fix: remove the unused imports; correct the comment, and consider a danger variant or putting Cancel first for destructive confirms.
- Live step implied: none
- Fixed since the pinned commit: no (all four import lines are present in the current tree).
