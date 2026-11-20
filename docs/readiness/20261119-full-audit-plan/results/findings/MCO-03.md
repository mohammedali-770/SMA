# MCO-03 findings: mobile checkout preview, parity fixture and view components

Package files, read in full from disk at the pinned tree:
`previewParity.fixture.json` (1-260, 260-520, 521-765),
`previewParity.test.ts` (1-200), `previewTotals.test.ts` (1-250, 251-483),
`previewTotals.ts` (1-291), `vatLabel.test.ts` (1-73), and under `view/`:
`CheckoutFooter.tsx` (1-130), `CheckoutLines.tsx` (1-120), `CouponRow.tsx`
(1-106), `DeliveryLocationSection.tsx` (1-213), `Dialog.tsx` (1-88). All paths
are under `apps/mobile/src/features/checkout/`.

Method. Lenses §5.1 on every line and §5.5. Every server rule the preview
claims to mirror was read at its effective definition:
`supabase/migrations/20260924120000_place_order_variant_availability.sql`
(`place_order` `:400-485`, `compute_order_snapshot` `:914-950`; no later
migration redefines either, checked with
`grep -liE "function +(public\.)?(place_order|compute_order_snapshot) *\("`,
whose last hit is that file) and `validate_coupon` in
`supabase/migrations/20260920120000_promo_disclosure_hardening.sql:60-116` (the
last file defining it). Also read: `utils/format.ts:1-60,125-127`,
`lib/mappers.ts:355-395`, `services/api.ts:550-556`,
`CheckoutScreen.tsx:362-382,480-506,1276,1295-1370`,
`design-system/ui/Button.tsx:50-80` with `generated/buttonState.ts:57`,
`order/OrderTypeSelectScreen.tsx:150-177`, `scripts/checkout-preview-parity.sh`
(whole file) and `supabase/tests/checkout_preview_parity_test.sql:296-372`.

Executed locally only:

- `vitest run` on the three test files in this package: 3 files, 89 tests, all
  pass.
- `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`, filtered to this
  package (F-MCO-03-004).
- A clone of `sma_chain_template` (`audit_mco_03_1`, dropped afterwards;
  confirmed current by the presence of both functions created in the last
  migration, `20261018120000`). The parity suite in emit mode produced digest
  `096d83735e2f`, the same `branch`, and 23 cases identical to the committed
  fixture (compared as parsed JSON). In check mode it passed with
  `parity: the server still gives the answers the fixture records`. Column
  facts read there: `discount_per_point` numeric(10,4) default 0.10,
  `min_points_to_redeem` integer default 100, `loyalty_pickup_only` and
  `loyalty_enabled` boolean default true, `vat_percentage` NOT NULL default 15. All of them are NOT NULL.

Trust boundary (§5.5). Every amount in `computePreviewTotals` is display-only
and is re-computed by `place_order`. Each client calculation and the server
rule it mirrors:

- subtotal: `cartSubtotal` over stored `unitPrice` against server prices;
- delivery fee: the branch flat fee (`:262`);
- delivery minimum on goods only (`:441`);
- coupon capped at subtotal (`validate_coupon` `least(v_discount, p_subtotal)`);
- `v_pre_loyalty` (`:446`);
- the loyalty channel gate (`:453-454`);
- whole points, the minimum, and `round(...,2)` (`:460-468`);
- the comp zeroing `v_total` with delivery fee included (`:477-480`).

Each was compared step by step and agrees, and the parity run above measures
it on 23 carts. The integer arithmetic (`halalas`, ten-thousandths,
`floorDiv`) is exact for the column scales read above. The preview does not
mirror `loyalty_enabled`; the caller zeroes `loyaltyPoints` when loyalty is
off (`CheckoutScreen.tsx:482`). The one input the parity table cannot test is
a stale `unitPrice` in a persisted cart, which belongs to the cart store and
is noted in `results/notes/xref/MCO-03.md`.

Not verified here:

- whether Android TalkBack exposes the nested consent links in
  `CheckoutFooter.tsx:92-107` one by one (needs a device);
- contrast of `appText3` and `ember` on `appSurface` (theme tokens are another
  package);
- the RTL rendering of these views on a device.

None of these is a finding.

### F-MCO-03-001 A rejected promo code is shown in English to Arabic customers

- Severity: low
- Aspect: bilingual, inputs
- Where: `apps/mobile/src/features/checkout/view/CouponRow.tsx:50`, `:80-82`;
  source `apps/mobile/src/features/checkout/CheckoutScreen.tsx:374-376`;
  `supabase/migrations/20260920120000_promo_disclosure_hardening.sql:72-101`
  (`public.validate_coupon`)
- Effective: yes
- What is wrong: `CouponRow` renders `result.message` verbatim. On the success
  path of the RPC, which carries every business refusal, that message is the
  server's own text, and `validate_coupon` returns English sentences only. An
  Arabic-language customer who types an expired, exhausted, unknown or
  under-minimum code sees English in an Arabic screen.
- Evidence: `CouponRow.tsx:50`
  `const rejected = result && !result.ok ? result.message : null;` and `:81`
  `<Text variant="caption" style={{ color: colors.danger }}>{rejected}</Text>`;
  `CheckoutScreen.tsx:374-375`
  `setCouponResult({ ok: res.valid, message: res.message,`; the effective body
  returns `'Coupon not found'` (`:78`, `:89`), `'Coupon has expired'` (`:93`),
  `'Coupon usage limit reached'` (`:97`) and
  `'Order is below the coupon minimum'` (`:101`). A search for
  `Coupon has expired` under `apps/` finds it only in
  `lib/errors/userMessage.test.ts:46` (a known positive for the search term);
  no production file maps these messages to Arabic. Only the transport-failure
  branch (`CheckoutScreen.tsx:381`) goes through the bilingual
  `failureMessage`.
- How to reproduce or confirm: on a local stack, switch the app to Arabic,
  enter any code that does not exist and tap Apply; the line under the field
  reads "Coupon not found".
- Impact: Arabic-speaking customers get an untranslated refusal on a
  money-adjacent action. Nothing is charged wrongly.
- Confidence: confirmed by reading; not run on a device.
- Suggested fix: map the server's refusal messages, or a stable reason code,
  to bilingual strings on the client, falling back to a generic translated
  refusal.
- Live step implied: none for a client-side mapping (it ships in an EAS build);
  a reason-code column on `validate_coupon` would be a migration.

### F-MCO-03-002 `loyaltyBlockedByChannel` is never read, and in the app it can never be true, while its comment says the screen uses it

- Severity: low
- Aspect: dead code, truth of comments, tests
- Where: `apps/mobile/src/features/checkout/previewTotals.ts:103-112`, `:239`;
  `apps/mobile/src/features/checkout/previewTotals.test.ts:189-250`, `:317`;
  caller `apps/mobile/src/features/checkout/CheckoutScreen.tsx:482`, `:492`
- Effective: no (computed, then discarded)
- What is wrong: the doc comment says "The screen uses it to EXPLAIN the
  refusal". No file outside `previewTotals.ts` and its test reads the field.
  It also cannot be true in the app: it requires `!channelOk` and
  `input.loyaltyPoints > 0`, but the only caller passes
  `loyaltyPoints: redeemingPoints`, and that value is 0 whenever the channel
  check fails. The screen explains the channel refusal from its own
  `loyaltyChannelOk` and `LoyaltyChannelNote`. Seven assertions in the test
  file pin a value no customer can see.
- Evidence: `previewTotals.ts:104-105`
  `The channel rule ... is why no loyalty discount is applied. The screen uses it to EXPLAIN the refusal`;
  `:239`
  `const loyaltyBlockedByChannel = !comped && !channelOk && input.loyaltyPoints > 0;`;
  `CheckoutScreen.tsx:482`
  `const redeemingPoints = redeemPoints && loyaltyEnabled && loyaltyChannelOk ? availablePoints : 0;`
  and `:492` `loyaltyPoints: redeemingPoints,`. The grep
  `loyaltyBlockedByChannel|loyaltyOrderTooSmall` over `apps/` (excluding
  `previewTotals(.test).ts`) finds `loyaltyOrderTooSmall` in
  `CheckoutScreen.tsx:1208` (known positive) and `loyaltyBlockedByChannel`
  nowhere.
- How to reproduce or confirm: the grep above; `previewParity.test.ts:171-175`
  already pins the caller's zeroing.
- Impact: none at runtime. A maintainer who trusts the comment may change the
  field believing it drives the channel note, and the tests would keep
  passing.
- Confidence: confirmed.
- Suggested fix: remove the field and its tests, or make the screen use it and
  pass the requested points before the channel zeroing; correct the comment
  either way.
- Live step implied: none.

### F-MCO-03-003 The parity fixture's case values are not bound to its digest by any check that runs in CI

- Severity: low
- Aspect: tests, truth of comments
- Where: `apps/mobile/src/features/checkout/previewParity.test.ts:16-18`,
  `:105-128`, `:130-138`;
  `apps/mobile/src/features/checkout/previewParity.fixture.json:8-17`;
  `scripts/checkout-preview-parity.sh:135-160`
- Effective: yes (a test-integrity gap)
- What is wrong: the Vitest file checks every preview against `c.server` from
  the fixture. It checks the fixture's `digest` only for equality with the
  suite's `\set parity_expected_digest` line. The SQL suite checks the
  server's answers against that same digest line, but never reads the fixture.
  Nothing recomputes the digest from the fixture's cases. `--check` in
  `scripts/checkout-preview-parity.sh` is the step that compares cases against
  a fresh server run, and no workflow or npm script invokes it. So a hand edit
  to a case's `server` block (or to its inputs) passes both CI halves, and the
  edited case then tests the preview against numbers the server never gave.
  The test header's "the fixture cannot quietly go stale while this test keeps
  passing" holds for server drift, not for edits to the fixture itself. The
  fixture's `generatedFrom` (`"migrations": 155`,
  `"latestMigration": "20261011120000_drop_push_devices_admin_select.sql"`) is
  also stale against the pinned tree (162 files, latest
  `20261018120000_refund_cancelled_paid_orders.sql`). Nothing checks it, and
  the answers themselves are still current (measured; see the method above).
- Evidence: `previewParity.test.ts:137`
  ``expect(suite.split('\n')).toContain(`\\set parity_expected_digest '${fixture.digest}'`);``
  is the only use of `digest`. A search for `checkout-preview-parity` in
  `*.yml`, `*.yaml`, `package.json`, `*.mjs` and `*.sh` finds it only inside
  the script itself (a known positive for the term). `.github/sql-ci/run.sh`
  runs the suite in check mode only (`:141-170`). `ls supabase/migrations/*.sql | wc -l`
  prints `162`.
- How to reproduce or confirm: in a scratch copy, change case 2's
  `"loyaltyPointsRedeemed": 0` and `"total": 8` together with a matching
  change to `previewTotals.ts`, then run `vitest run previewParity.test.ts`
  and the SQL suite on a clone. Both pass. `bash scripts/checkout-preview-parity.sh --check`
  is the only step that reports `DRIFT`.
- Impact: the guard against the PG-31 class of preview error is weaker than
  documented. It catches server drift, not an edited fixture.
- Confidence: likely. The mechanism is confirmed by reading; the scratch-copy
  mutation was not run, because it would mean editing package files.
- Suggested fix: recompute the digest from the fixture's cases in the Vitest
  file with the suite's `concat_ws` format (numeric text normalised), or run
  `--check` in the SQL CI job.
- Live step implied: none.

### F-MCO-03-004 Unused imports `StyleSheet` and `color` in five view files

- Severity: low
- Aspect: dead code
- Where: `view/CheckoutFooter.tsx:23`, `:25`; `view/CheckoutLines.tsx:20`,
  `:24`; `view/CouponRow.tsx:15`, `:18`; `view/Dialog.tsx:10`, `:12` (all under
  `apps/mobile/src/features/checkout/`)
- Effective: no (unused)
- What is wrong: these modules import `StyleSheet` from `react-native` and
  `color` from the generated tokens and use neither (styles come from
  `makeStyles`, colours from `useThemeColors`).
- Evidence: `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`
  prints, among others,
  `CheckoutFooter.tsx(23,10): error TS6133: 'StyleSheet' is declared but its value is never read.`
  and `Dialog.tsx(12,10): error TS6133: 'color' is declared but its value is never read.`
  The same pair is reported in each of the four files above. The `React`
  default-import warnings in the same run are expected under the automatic JSX
  runtime and are not part of this finding.
- How to reproduce or confirm: the command above.
- Impact: none at runtime; the same pattern as F-MCO-01-007.
- Confidence: confirmed.
- Suggested fix: remove the unused imports.
- Live step implied: none.

### F-MCO-03-005 `ConfirmDialog` is documented as "a destructive confirm" but renders a primary button

- Severity: info
- Aspect: truth of comments
- Where: `apps/mobile/src/features/checkout/view/Dialog.tsx:41`, `:64`
- Effective: yes
- What is wrong: the comment says `Title + message + a destructive confirm and a cancel.`,
  but the confirm is `<Button label={confirmLabel} variant="primary" ... />`,
  although `Button` has a danger style (`design-system/ui/Button.tsx:57`,
  `bg: colors.danger`). One of the two callers (change order type,
  `CheckoutScreen.tsx:1355-1363`) is not destructive at all.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the lines.
- Impact: none; a reader may assume a danger treatment that does not exist.
- Confidence: confirmed.
- Suggested fix: correct the comment, or pass a variant per caller.
- Live step implied: none.

### F-MCO-03-006 The VAT label test re-implements the screen's substitution instead of exercising it

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/features/checkout/vatLabel.test.ts:18-20`; call site
  `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1276`
- Effective: yes
- What is wrong: `label` is a copy of the call-site expression
  (`STRINGS[lang].vat.replace('{rate}', String(rate ?? 15))`). If
  `CheckoutScreen` stopped substituting, or used another rate source, every
  test here would still pass; only the string-content assertions (`:46-57`)
  guard real code.
- Evidence: `vatLabel.test.ts:18`
  `/** Mirrors CheckoutScreen: \`t('vat').replace('{rate}', …)\`. */`;
`CheckoutScreen.tsx:1276`
`vat: t('vat').replace('{rate}', String(brand?.vatPercentage ?? 15)),`.
- How to reproduce or confirm: change the call site to `vat: t('vat'),` in a
  scratch copy; this file stays green.
- Impact: a regression of the 15 % hard-coding would not be caught here.
- Confidence: confirmed by reading.
- Suggested fix: a source-level assertion on the call site, in the style
  `previewParity.test.ts:141-199` already uses.
- Live step implied: none.

### F-MCO-03-007 The coupon result line is not announced to screen readers

- Severity: info
- Aspect: accessibility
- Where: `apps/mobile/src/features/checkout/view/CouponRow.tsx:80-95`
- Effective: yes
- What is wrong: after Apply, the rejection or success line appears as plain
  `Text`, with no `accessibilityLiveRegion`, `role="alert"` or
  `AccessibilityInfo.announceForAccessibility`. A VoiceOver or TalkBack user
  who taps Apply hears the button and nothing about the outcome until they
  explore the screen.
- Evidence: `:81`
  `<Text variant="caption" style={{ color: colors.danger }}>{rejected}</Text>`
  and `:86`
  `<Text variant="label" style={{ color: colors.mint }}>{appliedLabel}</Text>`;
  neither line carries any accessibility prop.
- How to reproduce or confirm: on a device with a screen reader, apply an
  invalid code.
- Impact: screen-reader users get no feedback on a discount action.
- Confidence: likely. The props are absent here, and
  `design-system/ui/Text.tsx` (78 lines) contains no `accessibilityLiveRegion`
  (the same search finds it in `design-system/ui/Field.tsx` and
  `features/auth/PhoneOtpLogin.tsx`, so the term is valid). Not run on a
  device.
- Suggested fix: announce the result, or give the line a polite live region.
- Live step implied: none (EAS build to ship).
