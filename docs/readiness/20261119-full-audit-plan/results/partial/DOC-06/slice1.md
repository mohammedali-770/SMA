# DOC-06 slice 1 findings: `docs/GO_LIVE_READINESS.md` lines 1-231

Package file: `docs/GO_LIVE_READINESS.md` (581 lines pinned, blob fb917cca3d76, 582 lines
in the current tree, blob 6369b2a50b65). This slice: lines 1-231, read in full in three
consecutive ranges (1-120, 121-231 in two reads), no other part read for audit purposes.
Cross-references resolved against lines 343, 351 and 377 only to check that the IDs
A9, B8 and D10 exist (said where used).

Current tree: `auditcur3` at 50a2241. Lines 1-231 are identical to the pinned file
except lines 175 and 176 (G1 and G2, which gained a 2026-11-24 reading). Line numbers
in 1-231 are the same in both trees.

How checked. Every checkable claim about code, counts and file paths was run against
both trees (section lists, test files, line cites, `app.json`, `vercel.json`, edge
function list, migration files, MIGRATIONS.md ledger rows 114-121, section headings of
OWNER_ACTIONS, MIGRATIONS, INCIDENT_RESPONSE, APP_STORE_SUBMISSION and
PLAY_STORE_SUBMISSION, every markdown link and backticked path in the slice). Every
link and path resolved (positive control: the same loop reported `.test.ts`, a
fragment, as unresolved). Claims about live Production state are marked
"unverifiable here" and left for Phase 7. No critical or high finding in this slice.

### F-DOC-06-S1-001 G5 (and the G5 "cash launch" gate) says nothing live promises card payment, while the repository's own newest read says online payment is on

- Severity: medium
- Aspect: Documentation truth (X17), legal and store (X19), payments
- Where: `docs/GO_LIVE_READINESS.md:179` (G5); contradicted by `:175-176` in the current tree and `docs/OWNER_ACTIONS.md:4358`, `:6143` (current tree)
- Effective: yes (the text is present in both trees)
- What is wrong: G5 is marked "✅ for a cash launch" and ends "Still ✅ for a cash launch: nothing live yet promises card payment". The current tree's G1 cell (line 175) and `OWNER_ACTIONS.md` state that on 2026-11-24 `online_payment_enabled` was TRUE and 19 online orders were paid. G5 itself says the four legal documents "must change before online payment is switched on" and that the plan publishes them first. Whether that happened is recorded nowhere: `OWNER_ACTIONS.md:6143` says it is "not known from the repository". The gate row therefore shows green on the one question (do the customer documents match behaviour) that its own text says must be re-checked first.
- Evidence: line 179: `**Re-check this the moment a payment provider is chosen**, since both documents promise to be updated *before* the option appears.` and `Still ✅ for a cash launch: nothing live yet promises card payment.` Current tree line 175: `app_settings.online_payment_enabled is **true**, the payment-refund-worker cron job is **active**, and 19 online orders have payment_status paid`. `OWNER_ACTIONS.md:6143`: `whether the live privacy_policy, payment_policy, cancellation_refund_policy and terms_conditions have been edited to name Moyasar` is not known.
- How to reproduce or confirm: `sed -n 175p` and `sed -n 179p` of the file in the current tree; in Phase 7 read `legal_documents` version and effective date for the four documents (catalog and version only).
- Impact: an owner reading the go-live gate sees G5 green while customers may be paying by card under documents that say "Online card payment is not currently available". Legal exposure sits in the live documents (X19), not in this file, but the file is the control that should have caught it.
- Confidence: confirmed for the document contradiction; unknown for the live documents (Phase 7).
- Suggested fix: direction only. Re-mark G5 against the live `legal_documents` rows and say the date; remove "nothing live yet promises card payment".
- Live step implied: none for the document; a corrected legal text is a section 5 write.
- Fixed since the pinned commit: no. G1 and G2 were updated (current lines 175-176); G5 (179) is unchanged in the current tree.

### F-DOC-06-S1-002 G7 contradicts itself and G2: "FROZEN under section 6", "refund job's cron is still inactive", and a "known gap" that has a surface

- Severity: medium
- Aspect: Documentation truth (X17), payments
- Where: `docs/GO_LIVE_READINESS.md:181` (G7) against `:176` (G2, current tree)
- Effective: yes
- What is wrong: G7 opens with "no admin screen calls it and `order_refunds` is not read anywhere in `src/` or `apps/`. ... FROZEN under section 6, so recorded rather than fixed". The same cell later says a Live Orders card was built and is live since 2026-11-17, and ends "The refund job's cron is still inactive". The current G2 (line 176) says the refund job "was switched on 2026-11-19 04:47 UTC and read active 2026-11-24". The freeze was lifted for Moyasar on 2026-11-11 (G1). The cell is a chronological patchwork whose first and last sentences disagree, and its last sentence is false against the newest reading in the same file.
- Evidence: line 181: `FROZEN under §6, so recorded rather than fixed`; `The refund job's cron is still inactive.` Code: the literal claim is true (no file under `src/` or `apps/` names `list_failed_order_refunds` or `order_refunds`; positive control, the same grep for `list_payments_needing_attention` finds `src/lib/api.ts:716` in the pinned tree and `:769` in the current), but the surface exists under a different RPC: `src/components/admin/view/orders/PaymentsNeedingAttentionCard.tsx` is present in both trees.
- How to reproduce or confirm: `grep -rn "list_failed_order_refunds\|order_refunds" src apps --include=*.ts --include=*.tsx` (no output) and `ls src/components/admin/view/orders/ | grep -i attention`.
- Impact: an operator reading G7 believes failed refunds are invisible and the refund job is off. Both are out of date and the second is money-relevant (card refunds are processed by a job the page says is inactive).
- Confidence: confirmed (document). Live cron state unknown here.
- Suggested fix: direction only. Rewrite G7 as current state first, history after; drop "FROZEN".
- Live step implied: none.
- Fixed since the pinned commit: partly. G2 (176) carries the newer reading; G7 (181) does not.

### F-DOC-06-S1-003 B9 describes card payment as "switched off server-side"; the newest reading says it is on

- Severity: low
- Aspect: Documentation truth (X17), store compliance (X19)
- Where: `docs/GO_LIVE_READINESS.md:101` (B9)
- Effective: yes
- What is wrong: B9 (Apple 2.5.19, no hidden or dormant features) rests on "Card payment is compiled in and switched off server-side, which is the case the guideline describes". With `online_payment_enabled` true (current line 175), the feature is no longer dormant. The row does say the notes "must say whether card payment is on on the day of submission", so it is a pointer rather than a false claim, but it names the dormant case as the situation.
- Evidence: line 101 quoted above; current tree line 175 for the 2026-11-24 read. `OWNER_ACTIONS.md:6143` flags the store answers that depended on the switch being off.
- How to reproduce or confirm: read lines 101 and 175 of the current tree.
- Impact: low; the submission notes could be drafted from the "dormant" premise.
- Confidence: confirmed (document); live value is from the repository's own record.
- Suggested fix: direction only. State the switch value with its date.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-004 X2: the cited command no longer returns "nothing", and A6 says the opposite of X2

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:210` and `:216` (X2), against `:83` (A6)
- Effective: yes
- What is wrong: X2 says the iOS and Android builds are "functionally current ... `git diff --name-only f82cecbe HEAD -- apps/mobile/` returns nothing" and "Nothing survives of the staleness claim on either platform". Run today the command lists 203 files at the pinned commit and 210 at the current tip (135 non-test, non-markdown); `git log f82cecbe..HEAD -- apps/mobile/` is 49 commits in the current tree. A6's 2026-09-21 amendment (line 83) already says "no current Android build exists (see X2)", which X2 contradicts. The X2 text is a dated correction that was right on 2026-09-16, and it is written as the row's standing conclusion.
- Evidence: line 216: `git diff --name-only f82cecbe HEAD -- apps/mobile/ returns nothing`; line 83: `no current Android build exists (see X2)`. Commands run: `git diff --name-only f82cecbe HEAD -- apps/mobile/ | wc -l` gives 203 (pinned) and 210 (current); `git cat-file -t f82cecbe` is `commit`, so the reference resolves. The other command in the document, `git grep -l export_my_data f82cecbe -- apps/mobile/`, reproduces exactly (`services/api.ts`, `features/profile/dataExport.test.ts`).
- How to reproduce or confirm: the two commands above, read-only.
- Impact: low. Later rows (G1, B2, A4) say "ships in the next EAS build", so a careful reader is not misled, but X2's headline reads as current.
- Confidence: confirmed.
- Suggested fix: direction only. Date the "current" conclusion and add the count of mobile commits since the bundle.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-005 The id B8 names two different rows

- Severity: low
- Aspect: Documentation truth (X17), cross-references
- Where: `docs/GO_LIVE_READINESS.md:100` (table row B8, age-rating descriptors), `:351` (addendum row B8, in slice 2, id check only), and references to the old B8 at `:18`, `:83`, `:214`, `:216`
- Effective: yes
- What is wrong: the table row B8 added on 2026-11-11 (#428) is "Age rating: two new descriptors". The addendum row B8 is "The iOS binary declared three purpose strings for capabilities the app never uses" (the `NSMotionUsageDescription` item). Lines 18, 83, 214 and 216 refer to B8 as the purpose-string item (for example line 214: `missing NSMotionUsageDescription, caused by this repository's own B8 change ... See **B8**`). A reader following the table finds the age-rating row. A duplicate-id scan over every `| **Xn** |` or `| Xn |` row found exactly one collision, B8, in both trees (lines 100/351 pinned, 100/352 current).
- Evidence: `git show 06d67f7 -- docs/GO_LIVE_READINESS.md` adds `| B8 | **Age rating: two new descriptors**` and the commit message says "new rows B8-B10 and C9-C14"; the earlier file already carried `**B8**` in the header and at the addendum row.
- How to reproduce or confirm: extract the id from every table row start (`grep -n -oE '^\| \*{0,2}[A-Z]{1,2}[0-9]+[a-z]?\*{0,2} \|'`) and look for a repeated id; only B8 repeats.
- Impact: low; cross-references resolve to the wrong item.
- Confidence: confirmed.
- Suggested fix: direction only. Renumber the 2026-11-11 row (for example B11) and fix the new cross-references.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-006 Two tables do not render as written (B2 has a fifth cell; X2 ends the addendum table)

- Severity: low
- Aspect: Documentation truth (X17), readability
- Where: `docs/GO_LIVE_READINESS.md:94` (B2); `:209-221` (addendum table, rows X2 to X7)
- Effective: yes
- What is wrong: (a) B2's row has five cells in a four-column table; under GitHub-flavoured Markdown the excess cell is ignored, so the whole "previous position" text (the Apple 4.5.4 analysis and the 2026-08-20 acceptance) is not rendered. (b) The X2 row's cell continues over lines 211-216, separated by blank lines (211, 213, 215), which end a GFM table. Rows X3 to X7 (lines 217-221) follow a plain paragraph (216) with no header row, so they render as loose text with pipe characters. Cell counts: B2 splits into 5 on unescaped pipes (`python3` split of line 94), every other row of A to G splits into 4. No Markdown renderer is installed here, so this is from the specification, not from a rendered page.
- Evidence: line 94 ends `The previous position: | 4.5.4 requires consent ...`; lines 211, 213, 215 are empty; line 217 begins `| **X3** |`.
- How to reproduce or confirm: view the file on the repository host; or a one-off script splitting line 94 on unescaped pipes (5 parts).
- Impact: low. The source is intact; the rendered page hides B2's history and shows X3 to X7 (the open blockers, including "Nothing pages a human") as raw text.
- Confidence: likely (spec-based, not rendered).
- Suggested fix: direction only. Use `<br>` inside cells as A6 does, and move B2's history into the same cell.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-007 The banner's freshness statement is false for many rows, and the layer list stops at 2026-11-12

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:32-37`
- Effective: yes
- What is wrong: line 37 says "Everything not named in a dated layer is still a 2026-09-02 reading". The last layer named is 2026-11-12 (B9, D3, D10, G1, G2, G5, G7). Rows outside that list carry later or other dated edits: A1, A2, A3, A5 (2026-11-10), A4 (2026-11-18), A6 (2026-11-14, 11-17), B2 (2026-11-18), B3 (2026-11-11), B4 (2026-11-10), C2 (2026-11-10), D5 (2026-11-18), E1 and E4 (2026-11-11), F1, F3, F4 (2026-11-12). The 2026-09-10 layer on line 20-21 also lists "B8", whose id is ambiguous (see F-DOC-06-S1-005). The banner on line 3 says "Assessed 2026-09-02 ... Re-verify before submitting to either store" and is the only prominent freshness statement.
- Evidence: the dates above are in the row text on lines 78-81, 83, 94-96, 111, 136, 138, 148, 151, 163, 165-166.
- How to reproduce or confirm: `grep -n "2026-11-1[0-9]" docs/GO_LIVE_READINESS.md | cut -d: -f1` for lines 1-231 and compare to the banner list.
- Impact: low. A reader trusts the 2026-09-02 and 2026-11-12 dating to decide which rows to re-verify.
- Confidence: confirmed.
- Suggested fix: direction only. Replace the layer list with a per-row "as of" column or a generated list.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-008 E3 says 13 watchdog rules; the watchdog has 18, and G7 in the same file names R14 and R18

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:150` (E3), `:181` (G7)
- Effective: yes
- What is wrong: E3: "`order_integrity_watchdog` runs every 2 minutes over **13 rules**". `docs/ORDER_INTEGRITY_WATCHDOG.md:65` is "## 3. Rules (18 supported)", and G7 (line 181) says R14 and R18 are live (ledger row 121). The row is not dated, so by the banner it is a 2026-09-02 reading, which was 13 at the time.
- Evidence: `docs/ORDER_INTEGRITY_WATCHDOG.md:65` in both trees; `supabase/migrations/..._refund_retry_backoff.sql:51` ("R18 REFUND_STUCK, next to R14-R17"); MIGRATIONS.md ledger row 121 (applied 2026-11-18).
- How to reproduce or confirm: `grep -n "Rules (" docs/ORDER_INTEGRITY_WATCHDOG.md`.
- Impact: low; a count out of date by five rules in a "✅" row.
- Confidence: confirmed.
- Suggested fix: direction only. Link the rule count to the watchdog document instead of repeating it.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-009 X4 states a redirect and a test census that are no longer true

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:218` (X4)
- Effective: yes
- What is wrong: (a) "Signed-out visitors never reach the tab at all: `apps/mobile/src/app/(tabs)/_layout.tsx:39` redirects them to login." The file's own header (lines 4-6) says "Open to guests (App Store 5.1.1(v)): a signed-out customer browses the menu", line 39 is `const consent = useNotificationOnboarding(...)`, and the only `Redirect` is the deletion-pending one at line 50. (b) "all 62 mobile test files are `.test.ts`, there are no RN render tests": the tree has 110 mobile test files (107 `.test.ts`, 3 `.test.tsx`) in the pinned tree and 115 (112 and 3) in the current tree. The three `.tsx` files render with `@testing-library/react` and replace React Native modules (`ordersTabGate.test.tsx:17-19`), so the "no RN render tests" part is still arguably right; the count and the file extension claim are not. (c) The first-run claim that `AddressProvider.tsx:58` loads from `status` and `userId` holds (line 58 is `const { status: authStatus, userId } = useAuth();`).
- Evidence: `(tabs)/_layout.tsx:4` `Open to guests (App Store 5.1.1(v))`; `git ls-files 'apps/mobile/**/*.test.*'` counts above.
- How to reproduce or confirm: `sed -n 1,8p` and `sed -n 37,41p` of the layout file; the `git ls-files` command.
- Impact: low. The deletion-row logic still stands (it gates on `status === 'signed_in'`), but its stated rationale for the signed-out case is wrong.
- Confidence: confirmed.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-010 F5's remaining tap-target item rests on a lifted freeze and on a declared height that hitSlop already covers

- Severity: low
- Aspect: Documentation truth (X17), accessibility
- Where: `docs/GO_LIVE_READINESS.md:167` (F5); `apps/mobile/src/app/payment/checkout.tsx:156`, `:250`
- Effective: yes
- What is wrong: F5 says the payment `close` control (36) was "deliberately left" because that file is inside the section 6 payment freeze and "the screen is unreachable while online payment is off. Fix it with the first payment change that is approved." The freeze was lifted for Moyasar on 2026-11-11 (line 175), payment changes have since merged, and online payment is on per the 2026-11-24 reading. In code the control is `close: { minHeight: 36, ... }` (line 250) used with `hitSlop={8}` (line 156), so the effective target is 52 points on the vertical axis, above the 44 the row targets. The sweep counted declared `minHeight` and did not account for `hitSlop`. The other three controls are at `hitTarget` in both trees (`CartScreen.tsx:124`, `SuggestionStrip.tsx:122`, `OrderTypeRow.tsx:69`).
- Evidence: `checkout.tsx:250` `close: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.s2 }` and `:156` `hitSlop={8}`; `tokens.ts:215` `export const hitTarget = 44`.
- How to reproduce or confirm: `grep -n "hitSlop\|styles.close" apps/mobile/src/app/payment/checkout.tsx`.
- Impact: low. The row keeps an open ⚠️ for an item that is probably not a defect, and records a freeze reason that no longer applies. Horizontal width was not measured here.
- Confidence: likely (width not measured).
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no (same code in the current tree).

### F-DOC-06-S1-011 D7, C11, F3 and B3 carry counts and cites that predate later changes

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:140` (D7), `:120` (C11), `:165` (F3), `:95` (B3)
- Effective: yes
- What is wrong: (a) D7 says "on Expo SDK 57 / React Native 0.86"; `apps/mobile/package.json:23,41` has `expo ~58.0.23` and `react-native 0.88.1`, and D5 (line 138) says the SDK 58 upgrade landed on 2026-11-10. (b) C11 says "the app ships without R8 today ... R8 comes with the Expo SDK 58 upgrade (#430)", treating #430 as pending; `apps/mobile/app.json:104` sets `enableMinifyInReleaseBuilds: true` (commit 8bb5cde, #430, which is in the pinned history), and `PLAY_STORE_SUBMISSION.md:201` says the next bundle is minified with R8. "Today" is true only of the already-built bundle. (c) F3 says `darkContrastContract.test.ts` has "28 assertions"; it has about 43 test cases (13 + 10 + 4 + 5 + 5 + 3 + 1 + 1 + 1, counting `it.each` expansions over six dark grounds and five pill pairs), because the 2026-11-12 widening added the status-ink pairs. (d) B3 cites `sanitize.ts:228-233` for the line that trims a user object; in both trees that is `if (event.user) {` at `apps/mobile/src/lib/observability/sanitize.ts:234-239`. The substantive B3 claim (nothing calls `Sentry.setUser`) is true: a search for `setUser(` finds nothing (positive control: `setUser` alone finds `setUserId` in `AuthProvider.tsx:35`).
- Evidence: as cited.
- How to reproduce or confirm: the grep commands implied by each cite.
- Impact: low.
- Confidence: confirmed. The F3 count is a hand count of `it`/`it.each` sites, not a test run.
- Suggested fix: direction only. Prefer links to the test file over counts.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-012 A6: a 2026-11-14 sentence still says the payment-records migration "changes nothing until it is applied"

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:83` (A6, last amendment)
- Effective: yes
- What is wrong: the amendment heading says `APPLIED 2026-11-17 (MIGRATIONS.md ledger row 118), so the copy now carries them`, then the same paragraph says the migration was "Written and validated on branch `fix/export-my-data-payments-20261114`; it changes nothing until it is applied" and "at `/app` once merged". Ledger row 118 confirms the apply on 2026-11-17, and `MIGRATIONS.md:9297` is titled "APPLIED 2026-11-17". The migration file `..._export_my_data_payments.sql` exists in both trees. The branch-era tense was not revised after the apply.
- Evidence: line 83 as quoted; `docs/MIGRATIONS.md:1774` (row 118) and `:9297`.
- How to reproduce or confirm: read line 83 against MIGRATIONS.md row 118.
- Impact: low.
- Confidence: confirmed.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-013 B7 quotes a CSP that `vercel.json` no longer sends

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:99` (B7); `vercel.json:74`
- Effective: yes
- What is wrong: B7 says `vercel.json` serves `script-src 'self' https://maps.googleapis.com` "with no nonce, hash or 'unsafe-inline'" and that the live CSP was checked "(`script-src 'self' https://maps.googleapis.com`...)". `vercel.json:74` now reads `script-src 'self' 'sha256-xsnFLk...' https://maps.googleapis.com` (the hash was added in #451, commit 607c805, which is in the pinned history). The row's invariant, that `legal.html` carries no inline script, is still pinned by `src/legal/prerender.test.ts:120`, so the conclusion survives; the quoted header does not match the configuration. The row is also a single cell holding four stages (verified, reopened, fixed, closed) in one paragraph of more than 600 words.
- Evidence: `vercel.json:74`; B7 text as quoted.
- How to reproduce or confirm: `sed -n 74p vercel.json | cut -c1-200`.
- Impact: low; the live header was read on 2026-09-15 and is dated, but the "no hash" sentence is not.
- Confidence: confirmed for the configuration; the live response is not re-read here.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-014 G6's title says promo codes are not a feature; checkout has a promo-code field

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:180` (G6); `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1182`
- Effective: yes
- What is wrong: G6 says there is "no UI in either app ... no customer entry point". That is true of discount campaigns (`src/lib/campaigns.ts:14-18` says nothing imports it). Promo codes are a different mechanism: `CouponRow` is rendered in the customer checkout (`CheckoutScreen.tsx:1182`), though both coupon codes were deactivated on 2026-09-10 (`docs/DISCOUNTS_CAMPAIGNS.md:9`). The title and the advice "Do not advertise promo codes" lump the two.
- Evidence: as cited.
- How to reproduce or confirm: `grep -n CouponRow apps/mobile/src/features/checkout/CheckoutScreen.tsx`.
- Impact: none beyond clarity.
- Confidence: confirmed.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-S1-015 The document names the single administrator's work email and two internal account addresses

- Severity: info
- Aspect: Data (X16), documentation
- Where: `docs/GO_LIVE_READINESS.md:139` (D6, two addresses of internal accounts), `:149` (E2, the sole administrator's address)
- Effective: yes
- What is wrong: E2 names the one administrator by full email address, and D6 names two internal accounts. These are staff or internal identifiers, not customer data, and CLAUDE.md section 9 restricts customer PII, so this is not a rule breach. It does tell a reader who the single privileged account is. The address is not reproduced here.
- Evidence: lines 139 and 149.
- How to reproduce or confirm: read the two lines.
- Impact: none beyond exposure of the account name to anyone who can read the repository.
- Confidence: confirmed.
- Suggested fix: direction only. Refer to "the sole administrator" and keep the address in the private runbook.
- Live step implied: none.
- Fixed since the pinned commit: no.
