# X14

Internationalisation and accessibility, customer app (`apps/mobile/src`) and staff console (`src`). Code read at default-branch tip `73f5392` (2026-11-24), read-only.

## Scope and method

What was read and enumerated, all against the current tip:

- **String tables.** Key parity, empty values, placeholder parity, "Arabic side has no Arabic script" and "identical in both" were computed by script (esbuild bundle, then Node) for the four real tables and for every module that exports an `en`/`ar` object pair. Tables not exported as a pair (`AdminSidebar` copy, the typed `Copy` in `src/legal/main.ts`, four mobile helper files) were compared by a brace-matching key extractor.
- **Inline pairs.** Every `pick('en','ar')`, `isRTL ? 'ar' : 'en'`, `isAr ? ..` and `lang === 'ar' ? ..` pair in both trees was parsed (167 mobile, 970 console, in 96 files) and checked for an Arabic side that has no Arabic script and an English side that has Arabic. Every flagged pair was read; all but one are non-text (`'rtl'`/`'ltr'`, chevron glyphs, class names).
- **Literals outside tables.** A JSX scan for English text nodes and string attributes (`label`, `placeholder`, `title`, `alt`, `aria-label`) in all 109 mobile and 94 console `.tsx` files, then a per-file check of whether the file takes a language at all. Output is in the scratch directory `x12-20/X14/` (`mobile_literals.tsv`, `console_literals.tsv`, `inline_pairs.tsv`).
- **RTL.** Grep for physical margins, padding, `left`/`right`, `textAlign`, border sides, `alignSelf` in the mobile app; the same for Tailwind physical classes against logical ones (`ms-`, `ps-`, `start-`, `ltr:`/`rtl:`) in the console; every directional glyph and lucide icon; every `dir=` and `unicode-bidi` site; the native-layout lock (`withAndroidRtlLock.js`, `app.json`).
- **Formatting.** Every `toLocale*`, `Intl.*`, `toFixed`, `getHours`-family call and every Arabic-Indic digit literal in both trees.
- **Accessibility.** Every `Pressable`/`TouchableOpacity` in the mobile app (55) for role and label; every `<button>`, `<input>`, `<select>`, `<textarea>`, `<a>` in the console (231 interactive elements, 202 buttons) for an accessible name; heading roles, live regions, images, touch-target sizes, tiny text, focus handling in console dialogs, landmarks, `prefers-reduced-motion`, font scaling. Contrast was computed by hand from the token values in `src/index.css` and `generated/tokens.ts` (WCAG 2.1 formula).

Not run: no device, no browser, no screen reader, no axe. Anything that depends on how a platform renders (bidi reordering, VoiceOver and TalkBack speech, Dynamic Type) is stated as reasoned from the code and marked `likely` or `suspected`. The Arabic wording drafted by engineering (`docs/OWNER_ACTIONS.md` section 35) is not re-reported.

#### Result in one paragraph

The string tables themselves are clean: 329, 111, 183 and 28 keys, identical key sets in both languages, no empty values, no placeholder drift. The gaps are structural: whole console surfaces and the console shell that have no Arabic at all, one design-system status colour that the customer app fixed and the console did not, the customer app has no heading roles, and a handful of RTL and numeral inconsistencies. Several older mobile findings are still open and are cited, not repeated.

## Enumeration 1: string tables

| Table | File | EN keys | AR keys | Missing in AR | Missing in EN | Empty | Placeholder drift | AR without Arabic script | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `STRINGS` | `apps/mobile/src/i18n/strings.ts` | 329 | 329 | none | none | none | none | `english` ("English", the language name, intended) | Parity holds. `strings.test.ts` already asserts it. 13 keys have no reference outside the table (`noSavedAddress`, `paySuccess`, `payDeclined`, `payScreenTitle`, `paymentNotConfigured`, `addrSaved`, `verifyPhoneTitle`, `verifyPhoneSub`, `sendCodeWhatsapp`, `enterVerificationCode`, `verifyBtn`, `whatsappNotAvailable`, `delSendCode`): dead copy, not a defect. |
| `ADMIN_LOCALES` | `src/components/admin/adminLocales.ts` | 111 | 111 | none | none | none | none | none | Parity holds, every key referenced. |
| `OPS_STRINGS` | `src/components/ops/opsStrings.ts` | 183 | 183 | none | none | none | none | `language` ("English", intended) | Parity holds. 17 keys unreferenced by static search (some may be reached by computed keys; not claimed). |
| `STATS_COPY` | `src/components/admin/view/stats/statsCopy.ts` | 28 | 28 | none | none | none | none | none | Parity holds. |
| `locateErrorCopy` | `apps/mobile/src/components/locationControl.ts` | 5 | 5 | none | none | none | none | none | Parity holds. |
| `AdminSidebar` copy | `src/components/admin/view/AdminSidebar.tsx` | n/a | n/a | none | none | not computed | not computed | not computed | Key sets equal (brace extractor). |
| Typed `Copy` | `src/legal/main.ts` | 9 | 9 | none | none | not computed | not computed | not computed | Compile-time parity (`Record<Lang, Copy>`). Arabic back arrow points the wrong way: F-X14-013. |
| Mobile helper pairs | `customerName.ts`, `orderNote.ts`, `locationDescription.ts`, `addressPayload.ts`, `profileEdit.ts`, `addressForm.ts` | n/a | n/a | none | none | not computed | not computed | not computed | Key sets equal. |
| Other modules with Arabic text | `loyaltyRulesSummary.ts`, `confirmCopy.ts`, `lazywaitMatch.ts`, `campaigns.ts`, `staffAccounts.ts`, `branchDeletion.ts`, `healthView.ts`, `alertsView.ts`, `adminNav.ts`, `workingHours.ts`, `dataExport.ts`, `loyaltyExpiry.ts`, mobile and console `legal.ts` | n/a | n/a | not scripted | not scripted | not scripted | not scripted | not scripted | Not table-shaped (functions returning pairs, or `{en, ar}` per row). The inline-pair parser covered the ones that use `pick` or a ternary; the rest were not enumerated key by key (see Not covered). |

## Enumeration 2: strings outside the tables

Both apps keep most Arabic inline rather than in the tables: **mobile 167** inline pairs (138 `pick`, the rest ternaries), **console 970** inline pairs, in 96 files. The inline pairs are all well-formed (an Arabic side with Arabic script, an English side without), checked by script. The defects are strings with **no pair at all**, below.

#### Console: surfaces with no Arabic

| Surface | File:lines | What is English-only | Audience | Verdict |
| --- | --- | --- | --- | --- |
| Shell header | `src/App.tsx:55,62,70` | "SPICY MEAL", role badge, "Sign out" | every staff role, branch and call-centre included | F-X14-001 |
| Shell role badge | `src/App.tsx:49,62` | raw role id with a capital: "Branch_staff", "Call_center" | branch and call-centre staff | F-X14-001 |
| Loaders and error panels | `src/App.tsx:29,159,171,180,185,83,103,106` | "Loading…", "Starting…", "Loading branch data…", "Couldn't load your data", "Retry", "Save failed", "Dismiss" | every role | F-X14-001 |
| Appearance toggle | `src/components/AppearanceToggle.tsx:11-19` | "System/Light/Dark", `aria-label`, `title` | every role | F-X14-001 |
| Staff MFA gate | `src/components/StaffMfaGate.tsx:226-301` | whole screen, QR `alt`, `aria-label`, button labels | admin, accountant | F-X14-005 |
| Order Integrity tab | `OrderIntegrityPanel.tsx:105,118`, `view/integrity/IntegrityFilters.tsx:46-82`, `IntegrityTable.tsx:126-183`, `IntegritySummary.tsx:58-81` | every label, filter and button | admin | F-X14-005 |
| Lazywait POS panel | `LazywaitPanel.tsx:85-177`, `LazywaitCatalogMapping.tsx:216-434` | every label and button | admin | F-X14-005 (already noted for part of it in `docs/OWNER_ACTIONS.md` around lines 3153 and 3185) |
| Integration cards | `IntegrationCard.tsx:54,132-137,229,252,284,317,324` | every field label, "Provider", "Yes", "Enable this integration", "Save" | admin | F-X14-005 |
| Local database console | `DatabasePlayground.tsx` | everything | only rendered when `import.meta.env.DEV` (`App.tsx:117`) | not shipped, no finding |

#### Console: English inside otherwise bilingual panels

| Where | What | Verdict |
| --- | --- | --- |
| `view/orders/OrderReceiptModal.tsx:194,197,278,284,305,319,322,330,334` | "Customer", "Phone", "Subtotal", "Delivery Fee", "Grand Total (VAT Inclusive)", "Payment method", "Payment status", "POS sync status", "Reason" beside Arabic labels in the same modal | F-X14-006 |
| `view/orders/PaymentDetails.tsx:97-132` | "Payment provider", "Payment ID", "Provider status", "Card", "Note"; the component receives `isRTL` and ignores it for labels | F-X14-006 |
| `MenuManagementPanel.tsx:498,772-825,884` | "No Category", the add-category and add-product forms ("Category English Name", "Description (EN)", "Price (SAR)", "Calories", "Category", "-- Choose --", "Image URL") | F-X14-006 |
| `BranchEditModal.tsx:193-195` | the three toggles pass only `label`, so the Arabic modal reads "التوصيل ON" / "OFF" | F-X14-006 |
| `SettingsPanel.tsx:358,382` | in the English UI the label of the Arabic privacy policy field is the Arabic text "سياسة الخصوصية (AR)" and "الشروط والأحكام (AR)" | F-X14-006 |
| `view/stats/BranchAvailability`, `HealthJobsTable`, `LoyaltyLedgerSection.tsx:174` | single English words ("Live Database") | covered by F-X14-006 as a class |
| Raw server and RPC error text | `App.tsx:103-106` shows `writeError`, which is `e.message` (`AppContext.tsx:342,948-1122`) | English database text in an Arabic UI; a known shape, listed here, not a new finding |

#### Customer app: strings outside the table

| Where | What | Verdict |
| --- | --- | --- |
| `features/checkout/deliveryLocationWarning.ts:96-109` | the whole "you are N km from the delivery location" warning, both languages, hard-coded in a `.ts` file | complete in both languages; outside the table; numerals: F-X14-011 |
| `components/PaymentWebView.web.tsx:17-22` | bilingual static, both languages shown at once | web stand-in only; colours already F-MUI-02-007 |
| `components/ObservabilityErrorBoundary.tsx:53-58` | both languages shown at once | deliberate (it cannot read the language store); already F-MUI-02-008 |
| `app.json` and `locales/ar.json` | `ios` block only | already F-MCF-01-004 |
| Raw error strings thrown from services (`addressPayload.ts:50`, `profileService.ts:7`, `api.ts:373`) | English, but `failureMessage` maps errors to keys before display (`lib/errors/reportFailure.ts:60-86`) | not shown to the customer; no finding |

Everything else the literal scan flagged in the mobile app was code (generic type arguments in compressed files) or comments. The 42 mobile hits were all read.

## Enumeration 3: RTL

| Item | Where | Verdict |
| --- | --- | --- |
| Mobile direction model | `i18n/rtl.ts`, `I18nProvider.tsx`; never `forceRTL`; `rtlRow`/`rtlText` composed per component | Consistent. 55 touchables, almost every row composes `rtlRow`. Physical `left/right` found only for map controls, absolutely-positioned full-width bars (`left:0,right:0`) and the language button (`select.tsx:36` has an explicit LTR/RTL pair). No `marginLeft/Right` or `paddingLeft/Right` anywhere in the mobile source. |
| Android native layout lock | `plugins/withAndroidRtlLock.js` | Present; its failure mode is F-MCF-01-001. |
| iOS native layout | not locked | F-X14-016 (open check, no recorded result). |
| Back chevron | `components/Header.tsx:37` | Mirrors. |
| Row chevrons | `OrderCard.tsx:101`, `ProfileScreen.tsx:289`, `DeliveryLocationSection.tsx:134`, `LegalListScreen.tsx:33,37,39` mirror; `AccountSettingsScreen.tsx:97,124` do not | F-X14-009. |
| Loyalty toggle | `LoyaltyToggle.tsx:68-76` | Fixed direction by design, comment says so. |
| Banner carousel | `BannerCarousel.tsx` | Not mirrored: F-MCA-02-005 (still open). |
| Console layout | 75 logical Tailwind classes against 15 physical; the physical ones are in `ops/branch/ItemTile.tsx` (paired with `ltr:`/`rtl:`), `ItemsTab.tsx:184,192` (explicit ternary), `NumericCommitField.tsx:96` (`text-right` on a number input, fine), `DatabasePlayground` (dev) | Clean. |
| Console directional icons | `.icon-directional` is defined in `src/index.css:163-165` and used nowhere; no chevron or arrow icon is used in the console (`ExternalLink`, `Send`, `LogOut` only) | Nothing needs mirroring today. `LogOut` points right in an RTL layout; cosmetic. |
| Console `dir` | each panel sets `dir` on its own wrapper; `<html lang>` follows (`lib/documentLang.ts`) | Good, deliberate. |
| Mixed-direction text (numbers) | phone numbers, branch phone/email join | F-X14-007. Money, order numbers and codes are isolated (`Price.tsx:41-46`, `.num`). |
| Public legal page | `src/legal/main.ts:73` | F-X14-013. |

## Enumeration 4: number, date and currency formats

| Item | Where | Verdict |
| --- | --- | --- |
| Money amount | `generated/money.ts:57-75`, both apps | Latin digits, two decimals, `numberingSystem: 'latn'`, no grouping. Grouping was left as a "migration switch" and never turned on (`grep grouping` finds no caller): F-X14-015. |
| Money label in a sentence | `utils/format.ts:19-21` (mobile), `utils/calculations.ts:74-76` (console) | "SAR" / "ر.س"; one implementation each. |
| Date and time | `utils/format.ts:27-36`, `utils/calculations.ts:80-145`, `adminTime.ts` | Pinned to Asia/Riyadh, Latin digits, `YYYY-MM-DD HH:mm` in both languages. Consistent and deliberate. Not localised to Arabic month names in lists; the loyalty expiry date uses a hand-written month table (`loyaltyExpiry.ts:17-65`, deliberate, Hermes ICU). |
| Datetime inputs | `couponsApi.ts:122-130`, `LoyaltyCampaignsPanel.tsx:44-50`, `BannerManagementPanel.tsx:41` | Browser zone, while the lists display Riyadh: F-X14-014. |
| Distances | `OrderTypeSelectScreen.tsx:263` (Latin, `toFixed(1)`) against `deliveryLocationWarning.ts:81-90` (Arabic-Indic digits and `٫`) | F-X14-011. |
| Counts | `loyaltyStats.ts:49` `en-US` grouping; `CartScreen.tsx:94` two-form plural | Plural already F-MCA-01-008 (open). |
| Static numerals in Arabic copy | 17 sites, e.g. `loyaltyRulesSummary.ts:77`, `CouponsPanel.tsx:84-93`, `statsCopy.ts:56-57` | F-X14-011. |
| Percent and VAT | `adminLocales.ts:159` `١٥٪` (Arabic percent sign) | cosmetic; same finding. |
| CSV export | `ReportsPanel.tsx:188-203` | `toFixed(2)`, Latin, locale-independent: correct for a machine format. |
| Phone | `phone.ts` folds Arabic-Indic digits for sign-in | correct. |
| Code fields | login folds (`otpAutofill.ts:22-24`); deletion and console MFA do not | F-X14-010. |

## Enumeration 5: accessibility

#### Customer app

| Check | Result |
| --- | --- |
| Touchables: 55 `Pressable`/`TouchableOpacity` | 51 carry a role; 31 also a label; the 20 with a role and no label all have visible text children (read, listed in `x12-20/X14/mobile_touchables.tsv`). Four have no role: three in `dev-sentry.tsx` (dev only) and `OtpCodeInput.tsx:94` (`accessible={false}` wrapper around a real labelled `TextInput`, correct). |
| Icon-only controls | Back button (`Header.tsx:42`, labelled), quantity stepper (labelled, previously F-MUI-02-003, **now fixed**: `QtyStepper.tsx:36-61`), close in payment (`payment/checkout.tsx:154`, labelled). No unnamed icon-only control found. |
| Touch targets | `hitTarget = 44` token used by `Button`, `Field`, the phone input and the OTP actions; small controls (back 40, stepper, chips, close 36) add `hitSlop` 6 to 10. No control found below the platform minimum once slop is counted. |
| Headings | One `accessibilityRole="header"` in the whole app (`NotificationConsentModal.tsx:74`): F-X14-003. |
| Form fields | `Field.tsx:83-86` exposes label and disabled only; required and invalid are not exposed: F-MUI-03-002 (**still open**). |
| Radios and switches | `PaymentMethodPicker.tsx:78` still reports checked through `accessibilityState` only: F-MUI-03-003 and F-MCO-04-002 (**still open**). The other radios, checkboxes and the loyalty switch use `aria-checked`. |
| Live regions | Used for the sign-in error, order confirmation hero, waiting view and deletion flow. The coupon result line (`CouponRow.tsx:50`) has none: F-MCO-03-007 (**still open**). |
| Images | Product, banner and logo images are unlabelled and not hidden; product imagery is decorative beside the name, banners are F-MCA-02-004 (**still open**). |
| Reduced motion, font scaling | Reduce-motion is read in four places. No `allowFontScaling={false}` anywhere, so text scales; `Button` truncates to one line: F-X14-012. |
| Contrast | The customer app uses status inks (`mintInk`, `skyInk`, `dangerInk`, `emberText`), pinned by `statusInkWiring.test.ts` and `darkContrastContract.test.ts`. Residual `TONE_COLOR` is F-MOR-03-002. |
| Screen titles on web | `app.json` web `output: single`; stack screens have `headerShown: false` and no `title` option. Not run, so whether the document title changes per route is unknown (Not covered). |

#### Staff console

| Check | Result |
| --- | --- |
| Buttons without a name | Of 202 `<button>`s, the script flagged 3 with no name or text (`LoyaltyLedgerSection.tsx:339,346,353`); read by hand they carry the text "+50", "-50", "+100", which is a name, so they are fine. Two lose text below a breakpoint: the shell sign-out (F-X14-002) and `ItemTile.tsx:65` (the tile has real text; the hidden span is a ribbon, fine). Result: one real defect. |
| Form labels | Sign-in uses `<label htmlFor>`; `Field` ties label and input; the MFA code input has `aria-label` (English only). |
| Dialogs | `ModalShell.tsx` implements `role=dialog`, `aria-modal`, focus trap, Escape, inert background and focus restore, with tests. Used by all admin and ops modals. Good. |
| Landmarks | `<main>` in the shell, ops console, MFA gate and access notices; `<nav aria-label>` in the sidebar. One `<main>` per state. No skip link; landmarks serve. |
| Focus visibility | Global `:focus-visible` outline (`index.css:140-144`); `outline-none` appears twice and both sit on a wrapper whose child shows the ring (`ModalShell.tsx:192` has `tabIndex=-1`). |
| Tiny text | 17 uses of `text-[8px]` and 43 of `text-[9px]`, **but** `index.css:181-185` raises them to 11 and 12 px globally, so this is not a defect. Recorded so nobody re-reports it. |
| Touch targets | Primary controls use `min-h-9` to `min-h-12` (86 uses); the sign-in submit (`AuthScreen.tsx`, `py-2.5 text-xs`, about 38 px) and the shell buttons are below 44 but above the WCAG 2.2 minimum of 24. Only the shell sign-out is reported (F-X14-002). |
| Contrast | F-X14-004. Hand-computed: white on ember 4.55, ember text on white 4.55, ember text on page background 4.08, `text-3` on surfaces 4.63 to 4.84 (pinned by test), mint on mint tint 3.01, sky on info tint 3.63, danger on danger tint 4.23, white on mint 3.37. |
| Reduced motion | `ds-motion` class respects `prefers-reduced-motion`; 27 uses of Tailwind `animate-*` (spinners) do not. Spinners only; acceptable. |
| Colour-only state | Pills carry text; ToggleChip carries ON/OFF text. |

## Prior findings in this area, status against the current tip

| Id | Subject | Status now |
| --- | --- | --- |
| F-MUI-02-003 | QtyStepper role and item name | **Fixed** (`QtyStepper.tsx:36-61`). |
| F-MUI-03-004 | Menu card add button name | Appears fixed (`productCardA11y.ts` exists and the card builds a label); not re-tested. |
| F-MUI-03-002 | `Field` never exposes required or invalid | Open (`Field.tsx:85`). |
| F-MUI-03-003, F-MCO-04-002 | Payment radios use `accessibilityState` | Open (`PaymentMethodPicker.tsx:78`). |
| F-MAU-01-004 | Resend countdown appends an English "s" | Open (`PhoneOtpLogin.tsx:238`); the same string is in `DeleteAccountScreen.tsx:272`. |
| F-MCA-01-008 | Two-form plural | Open (`CartScreen.tsx:94`). |
| F-MCA-02-004, F-MCA-02-005 | Banner silent and unmirrored | Open. |
| F-MCO-03-007 | Coupon result not announced | Open (`CouponRow.tsx:50`). |
| F-MCF-01-004 | Android app name has no Arabic | Open (`locales/ar.json` has only `ios`). |
| F-TAA4-013 | Banner times in browser zone | Open; extended by F-X14-014. |
| Not re-checked | F-MCA-01-003, F-MCA-03-008, F-MCA-03-005, F-MCO-03-001, F-MOR-02-004, F-MOR-03-001, F-MOR-03-002, F-MAU-04-002, F-MCO-01-001, F-MCO-01-005 | Not re-verified in this pass. |

## Findings

### F-X14-001  The console shell around the branch and call-centre consoles is English-only, although those consoles default to Arabic

- Severity: medium
- Aspect: X14 (internationalisation, accessibility)
- Where: `src/App.tsx:29,49,55,62,70,83,103,106,159,171,180,185`; `src/components/AppearanceToggle.tsx:11-19`
- Effective: yes
- What is wrong: `AppContent` renders `AppHeader`, the loaders, `DataErrorPanel` and `WriteErrorBanner` for every staff audience, including `ops`. None of them reads a language. The operations consoles are Arabic by default and persist the choice (`useOpsLang.ts:48-80`, header comment says a cashier should not switch each shift), but the frame around them stays English: "Sign out", "Loading branch data…", "Couldn't load your data" with a "Retry" button, "Save failed", "Dismiss", and the appearance toggle's name. The role badge prints the raw role id capitalised, so a cashier sees "Branch_staff" or "Call_center".
- Evidence: `App.tsx:70` `<span className="hidden sm:inline">Sign out</span>`; `App.tsx:180` `<FullScreenLoader label="Loading branch data…" />` in the `audience === 'ops'` arm; `App.tsx:49` `const roleLabel = currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1);`; `useOpsLang.ts:48` `export function useOpsLang(fallback: OpsLang = 'ar')`.
- How to reproduce or confirm: sign in as a branch-staff account with no stored language, load the console, and read the header; force a data error and read the panel.
- Impact: the failure screens a cashier meets when the network drops, and the only exit (sign out), are in a language the console was built to spare them. `useOpsLang`'s own header says a cashier should not have to switch language.
- Confidence: confirmed
- Suggested fix: give the shell the same language source as the audience it wraps (the ops language for `ops`, the admin language otherwise), move the strings into `OPS_STRINGS`/`ADMIN_LOCALES`, and map role ids to labels.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-002  The shell's Sign out button has no accessible name below 640 px, and is a 26 px target

- Severity: medium
- Aspect: X14
- Where: `src/App.tsx:66-71`
- Effective: yes
- What is wrong: the button holds a lucide `LogOut` icon (rendered `aria-hidden` by the library) and a text span that is `hidden sm:inline`, which removes it from the accessibility tree. The button has no `aria-label` or `title`. On a phone-width viewport it is an unnamed control, and it is the only way out of the MFA gate, the data-error panel and the non-staff notice, since the shell is shown in all of them. Its padding (`py-1.5 px-3`, `text-xs`, 14 px icon) gives a target of roughly 26 by 40 px. Scope of "Effective: yes": any viewport narrower than the `sm` breakpoint.
- Evidence: `App.tsx:66-70` `<button onClick={() => { void signOut(); }} className="flex items-center gap-1.5 text-xs font-bold … py-1.5 px-3 rounded-xl …"> <LogOut className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Sign out</span>`.
- How to reproduce or confirm: open the console at 390 px width, inspect the button in the accessibility pane (axe rule `button-name`).
- Impact: a screen-reader user on a phone, or voice-control user ("click sign out"), cannot identify the control; cashiers use shared phones and tablets.
- Confidence: confirmed (static); speech output not heard.
- Suggested fix: give the button an `aria-label` from the same string table as F-X14-001, and a `min-h-11` target.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-003  The customer app exposes one heading in total, so a screen reader cannot navigate by heading on any screen

- Severity: medium
- Aspect: X14
- Where: `apps/mobile/src/components/Header.tsx:48`; `apps/mobile/src/design-system/ui/Text.tsx`; the single use is `features/notifications/NotificationConsentModal.tsx:74`
- Effective: yes
- What is wrong: `grep accessibilityRole="header"` finds one site in 109 files. The screen title in `Header` is a plain `Text`; section titles on the cart, checkout, receipt, profile, legal and deletion screens use `Text variant="title"` or `"heading"` with no role, and the design-system `Text` has no way to set one. VoiceOver's heading rotor, TalkBack's heading navigation and, on the web export, the heading outline all find nothing. On the web build React Native maps the header role to a heading element, so the export has no `h1` at all. Scope of "Effective: yes": iOS, Android, and the public web export at `/app`.
- Evidence: `Header.tsx:48` `<Text numberOfLines={1} style={styles.title}>{title}</Text>`; the only match for the role is `NotificationConsentModal.tsx:74`.
- How to reproduce or confirm: `grep -rn 'accessibilityRole="header"' apps/mobile/src`; or run the web export under axe (`page-has-heading-one`) or a screen reader's heading list.
- Impact: WCAG 1.3.1 and 2.4.6. The longest screens (checkout, receipt, deletion) cannot be skimmed by heading. Not mentioned in any earlier finding or in the release checklist's screen-reader section.
- Confidence: confirmed
- Suggested fix: give `Header` and the section title variants a header role (and an `aria-level` for the web), and add the check to the screen-reader section of `docs/RELEASE_CHECKLIST.md`.
- Live step implied: Customer app change: reaches customers only in the next EAS build, an owner-approved action. The public web export deploys with the console.

### F-X14-004  The console's status pills and success, info and danger text draw the hue colours, which measure below AA; the customer app fixed this and the console did not

- Severity: medium
- Aspect: X14
- Where: `src/design-system/ui/StatusPill.tsx:19-23`; `src/design-system/ui/Text.tsx:34-44`; `src/index.css:56-62` (no ink variables); `src/design-system/generated/tokens.ts:113-115` (inks defined, unused by the console CSS)
- Effective: yes
- What is wrong: `StatusPill` renders its label as `Text variant="caption" tone=...` and the tones map to `text-mint`, `text-sky`, `text-danger-ds` on the matching tints. Measured from the token values: mint on mint tint 3.01:1, sky on info tint 3.63:1, danger on danger tint 4.23:1, against the 4.5:1 required for 11.5 px text. The tokens already contain `mintInk`, `skyInk`, `dangerInk` (4.85, 5.02, 5.52 on their tints) and the console contrast test has a block that says "The pill and the Text tones now draw the inks", but the console `Text` and `StatusPill` were never rewired and `index.css` defines no ink colour. The customer app was rewired (`statusInkWiring.test.ts`). `text-mint` is also used directly 27 times, `text-sky` 12 times (`SettingsPanel.tsx:395,426,429,559,594,640,1016,1057`, `AdminHeader.tsx:78`, `PushBell.tsx:105`).
- Evidence: `StatusPill.tsx:19` `success: { box: 'bg-mint-tint', text: 'success' }`; `Text.tsx:38` `success: 'text-mint',`, `:41` `info: 'text-sky',`; `contrastContract.test.ts:98-100` "The pill and the Text tones now draw the inks"; `tokens.ts:113` `mintInk: '#0E7A3E',`. Measured with the WCAG formula: `#12A150` on `#E6F6ED` = 3.01; `#1E7FE0` on `#EAF3FD` = 3.63 (the test file's own number); `#D92D20` on `#FDECEC` = 4.23.
- How to reproduce or confirm: run axe `color-contrast` on any console table that shows order, payment or POS-sync pills (77 `<StatusPill>` uses in 42 files, plus 58 `tone="success|info|danger"` text uses).
- Impact: every order status, payment state and sync state pill in the console is below AA for low-vision users. The comment in the contrast test states the opposite, so the gap is invisible to anyone reading it.
- Confidence: confirmed (numbers computed from the committed tokens).
- Suggested fix: add `--color-mint-ink`, `--color-sky-ink`, `--color-danger-ink` to `index.css` (light and dark) and point the `Text` tones and `StatusPill` at them; pin it with a wiring test like the customer app's.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-005  Whole admin surfaces have no Arabic: the MFA gate, Order Integrity, the Lazywait panel and the integration cards

- Severity: low
- Aspect: X14
- Where: `src/components/StaffMfaGate.tsx:226-301`; `src/components/admin/OrderIntegrityPanel.tsx`, `view/integrity/*.tsx`; `LazywaitPanel.tsx`, `LazywaitCatalogMapping.tsx`; `IntegrationCard.tsx`
- Effective: yes
- What is wrong: these files read no language. Their labels, buttons, hints and `alt`/`aria-label` text are English literals, including the confirmation prompt at `IntegrationCard.tsx:178` that guards switching an integration live. The Integrations tab header around them is bilingual (`IntegrationsPanel.tsx:40-135`), so the page changes language halfway down. `docs/OWNER_ACTIONS.md` records the integration cards' stale-save refusal as English-only "like the rest of that panel", but no document lists the surfaces. Scope of "Effective: yes": admin and accountant, when the admin language is Arabic.
- Evidence: `IntegrationCard.tsx:229` `Provider`, `:317` `Enable this integration`; `StaffMfaGate.tsx:233` `title="MFA action failed"`, `:265` `alt="TOTP authenticator QR code"`; `IntegrityFilters.tsx:46-70` every option label.
- How to reproduce or confirm: switch the console to Arabic and open Integrations, Order Integrity, or sign in as an admin without an enrolled factor.
- Impact: admin-only, so lower than F-X14-001; the cost is a half-translated screen and a screen reader reading English with an Arabic `lang`.
- Confidence: confirmed
- Suggested fix: route these through `ADMIN_LOCALES` (or per-panel copy objects with the same parity test as `opsStrings.test.ts`).
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-006  Inside bilingual console panels, individual labels were missed

- Severity: low
- Aspect: X14
- Where: `view/orders/OrderReceiptModal.tsx:194,197,278,284,305,319,322,330,334`; `view/orders/PaymentDetails.tsx:97-132`; `MenuManagementPanel.tsx:498,772-825,884`; `BranchEditModal.tsx:193-195`; `SettingsPanel.tsx:358,382`
- Effective: yes
- What is wrong: next to Arabic labels the same screen carries English ones. The order receipt, printed by branches (`print-only` classes), shows "Customer", "Phone", "Subtotal", "Delivery Fee", "Grand Total (VAT Inclusive)", "Payment method", "POS sync status" in English while "Coupon Discount" beside them is bilingual. The menu editor's add-category and add-product forms and the table's "No Category" pill are English. `BranchEditModal` passes `ToggleChip` only a `label`, so its defaults (`ToggleChip.tsx:19-20`, `onLabel = 'ON'`, `offLabel = 'OFF'`) show in an Arabic modal as "التوصيل ON"; `BranchCard.tsx:174-188` and `WorkingHoursEditor.tsx:77-85` do pass Arabic state words, so the three sites disagree. In `SettingsPanel.tsx:358,382` the label of the Arabic policy field is written in Arabic in the English UI ("سياسة الخصوصية (AR)"), the inverse of what each ternary arm should hold.
- Evidence: `OrderReceiptModal.tsx:305` `<Text variant="label" as="span">Grand Total (VAT Inclusive)</Text>`; `BranchEditModal.tsx:193` `label={label('Delivery', 'التوصيل')} />` with no `onLabel`; `SettingsPanel.tsx:358` `{isRTL ? 'سياسة الخصوصية بالعربية' : 'سياسة الخصوصية (AR)'}`.
- How to reproduce or confirm: open an order receipt and the branch editor in Arabic.
- Impact: a mixed-language receipt and form; the receipt is the document handed to the kitchen and the driver.
- Confidence: confirmed
- Suggested fix: translate the listed labels; make `ToggleChip` require `onLabel`/`offLabel` so a caller cannot fall back to English.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-007  Phone numbers in the Arabic console are not bidi-isolated, so the leading plus can land at the far end

- Severity: low
- Aspect: X14
- Where: `view/orders/OrdersTable.tsx:78-86`; `view/orders/OrderReceiptModal.tsx:196-200`; `ops/BranchDetailPanel.tsx:76-79`; `src/design-system/ui/Text.tsx:65-72`; `src/index.css:150-157`
- Effective: yes
- What is wrong: the design system has a `.num` class that sets `direction: ltr; unicode-bidi: isolate` precisely to keep numbers readable in Arabic copy, and `Price` applies it. But `Text numeric` only chooses the mono font (`useDsFontClass(numeric)` returns `'font-ds-num'`), so the customer phone in the orders table and the receipt, and the branch phone in the branch detail (joined to the email with " · "), are plain runs inside an RTL block. A number that starts with a plus sign, in a right-to-left paragraph, is resolved right-to-left and the plus is drawn after the digits. Scope of "Effective: yes": in Arabic mode (reasoned from the Unicode bidirectional algorithm, not rendered).
- Evidence: `Text.tsx:72` `const family = useDsFontClass(numeric);` and no `dir` or `.num`; `OrdersTable.tsx:85` `{phoneLabel(order.customerPhone)}` inside `<Text … numeric={hasPhone}>`; `BranchDetailPanel.tsx:78` `{[branch.phone, branch.email].filter(Boolean).join(' · ') || '—'}`.
- How to reproduce or confirm: Arabic mode, an order whose phone is in international form, view the orders table.
- Impact: staff read a number off the screen to ring a customer; the displayed order of its parts differs from the stored one. The mobile app handles the same case (`Price`, `SaudiPhoneInput`, `PhoneOtpLogin`).
- Confidence: likely
- Suggested fix: make `numeric` also apply `.num` (or `dir="ltr"` with isolation), then drop the per-site workarounds.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-008  The console `Price` puts its currency name on a role-less span, and its symbol is an image with an empty name

- Severity: low
- Aspect: X14
- Where: `src/components/Price.tsx:40-48`; `src/components/SaudiRiyalSymbol.tsx:12-17`
- Effective: unknown
- What is wrong: `Price` returns `<span dir="ltr" aria-label="12.00 Saudi Riyal">` containing `<SaudiRiyalSymbol title="" />`. `aria-label` is not a supported attribute on an element with no role (a `span` is generic), so most assistive technology ignores it and reads the visible digits, with no currency. The symbol, passed `title=""`, is rendered as `role="img" aria-label=""`, an image with no name. The mobile `Price` does not have this shape (it uses `accessibilityLabel` on a text element). Scope of "Effective: unknown": depends on the screen reader and browser.
- Evidence: `Price.tsx:44` `aria-label={priceAccessibilityLabel(amount, lang, prefix)}` on the `span`; `SaudiRiyalSymbol.tsx:15-16` `role="img" aria-label={title}` with the caller's `title=""`.
- How to reproduce or confirm: axe `aria-allowed-attr`/`role-img-alt` on any page with a price; or read a total with a screen reader.
- Impact: the currency is not announced; the contract tests assert the label string (`Price.contract.test.tsx:108`), not that it is exposed.
- Confidence: likely
- Suggested fix: give the wrapper `role="img"` (so the label is its name) or hide the symbol and put the currency in visually hidden text.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-009  Two row chevrons in Account Settings are not mirrored, and no chevron glyph is hidden from screen readers

- Severity: low
- Aspect: X14
- Where: `apps/mobile/src/features/profile/AccountSettingsScreen.tsx:97,124`; the glyph sites `ProfileScreen.tsx:289`, `OrderCard.tsx:101`, `DeliveryLocationSection.tsx:134`, `LegalListScreen.tsx:33,37,39`
- Effective: yes
- What is wrong: five other rows choose `‹` or `›` by language; the two rows in Account Settings ("Get a copy of my data", "Delete account") always print `›`, inside a `row-reverse` row, so in Arabic it points away from the text. All of these glyphs are ordinary `Text` inside an accessible `Pressable`, so the pressable's spoken name ends with the glyph's character name.
- Evidence: `AccountSettingsScreen.tsx:97` `<Text variant="title">›</Text>`; `:124` `›` (inside a `<Text variant="title" tone="danger">`); contrast `ProfileScreen.tsx:289` `{lang === 'ar' ? '‹' : '›'}`.
- How to reproduce or confirm: Arabic, Profile, Account settings.
- Impact: a wrong-way arrow on a destructive row, and extra speech.
- Confidence: confirmed for the direction; speech likely.
- Suggested fix: one `RowChevron` component that mirrors and sets `accessibilityElementsHidden`/`importantForAccessibility="no"`.
- Live step implied: Customer app change: reaches customers only in the next EAS build, an owner-approved action.

### F-X14-010  The account-deletion code field and the console MFA field silently drop Arabic-Indic digits that the sign-in field accepts

- Severity: low
- Aspect: X14
- Where: `apps/mobile/src/features/otp/otpInput.ts:15-17`; `features/account/DeleteAccountScreen.tsx:264`; `src/components/StaffMfaGate.tsx:285`
- Effective: yes
- What is wrong: the sign-in code input normalises through `normalizeCode`, which folds Arabic-Indic digits to ASCII (`otpAutofill.ts:22-24`, the file's comment says "the app is Arabic-first"). The deletion code uses `sanitizeOtpDigits`, `raw.replace(/\D/g, '')`, so an Arabic-Indic keyboard or paste leaves the field empty. The console MFA input does the same. The header comment of `otpInput.ts` says login is the only caller; `DeleteAccountScreen` imports it too.
- Evidence: `otpInput.ts:16` `return raw.replace(/\D/g, '').slice(0, maxLen);`; `DeleteAccountScreen.tsx:264` `onChangeText={(v) => setCode(sanitizeOtpDigits(v, 6))}`.
- How to reproduce or confirm: type or paste a code in Arabic-Indic digits on the deletion screen; the box stays empty with no message.
- Impact: a customer who types the code the way sign-in accepted is stuck on the one flow that is irreversible and that already costs a code and a cooldown.
- Confidence: confirmed
- Suggested fix: route `sanitizeOtpDigits` through the existing folding helper and share it with the console field.
- Live step implied: Customer app change: reaches customers only in the next EAS build, an owner-approved action. The console half is a console deploy.

### F-X14-011  Numeral policy is inconsistent: Latin digits in data, Arabic-Indic digits in copy and in one distance, sometimes in the same sentence

- Severity: low
- Aspect: X14
- Where: `apps/mobile/src/features/checkout/deliveryLocationWarning.ts:81-90` against `OrderTypeSelectScreen.tsx:263`; `src/lib/loyaltyRulesSummary.ts:77`; `CouponsPanel.tsx:84-93,334`; `MenuManagementPanel.tsx:286,879`; `adminLocales.ts:159`; `statsCopy.ts:56-57`
- Effective: yes
- What is wrong: `money.ts:28` states that Arabic-Indic digits are not used in the product. `formatDistanceKm` converts digits and the decimal point for Arabic with the comment "so the number matches every other figure in the AR UI", which is false: the pickup branch list prints the same measure in Latin digits, and prices, order numbers and counts are Latin. In the console, the loyalty summary prints `${num(points)} نقطة لكل ١ ريال`: a Latin dynamic number and an Arabic-Indic literal in one sentence. 17 static Arabic strings carry Arabic-Indic digits while the screens around them show Latin.
- Evidence: `deliveryLocationWarning.ts:84-86` `// Arabic-Indic digits so the number matches every other figure in the AR UI.`; `OrderTypeSelectScreen.tsx:263` `{dist.toFixed(1)} {t('otKmAway')}`; `loyaltyRulesSummary.ts:77` `…${num(s.pointsPerRiyal)} نقطة لكل ١ ريال…`.
- How to reproduce or confirm: Arabic, delivery checkout with a far pin, then the pickup branch list.
- Impact: cosmetic, but it is a product rule written down once and broken in both apps.
- Confidence: confirmed
- Suggested fix: pick one rule (Latin) and replace the 17 literals and `formatDistanceKm`'s conversion; add a check in `docs:check` or a test that greps for the code points.
- Live step implied: Customer app change: reaches customers only in the next EAS build, an owner-approved action. The console half is a console deploy.

### F-X14-012  Every `Button` label is forced to one line, and the longest label is 37 characters

- Severity: low
- Aspect: X14
- Where: `apps/mobile/src/design-system/ui/Button.tsx:88`; `features/order/OrderTypeSelectScreen.tsx:440`; `i18n/strings.ts:106`
- Effective: unknown
- What is wrong: the label `Text` has `numberOfLines={1}` and a fixed `lineHeight` of 22, and font scaling is left on (no `allowFontScaling={false}`). A user with a larger system font, or a narrow 360 dp phone, loses the end of the label. The worst case is the destructive "Remove unavailable items and continue" (37 characters at 16 px bold, inside the sheet's padding), where the truncated part is the word "continue" and the warning above it is the only other explanation. The Arabic labels are shorter (at most 28). Scope of "Effective: unknown": not run on a device.
- Evidence: `Button.tsx:88` `<Text style={[styles.label, …]} numberOfLines={1}>{label}</Text>`; `strings.ts:106` `otRemoveContinue: 'Remove unavailable items and continue',`.
- How to reproduce or confirm: set the device font to its second-largest size, open the order-type sheet with a cart that conflicts with the new branch.
- Impact: an action named with an ellipsis; the primary button of the conflict dialog.
- Confidence: suspected
- Suggested fix: allow two lines (`numberOfLines={2}`, `minHeight` instead of fixed line height) or shorten the label.
- Live step implied: Customer app change: reaches customers only in the next EAS build, an owner-approved action.

### F-X14-013  The Arabic legal page's back link points the wrong way

- Severity: low
- Aspect: X14
- Where: `src/legal/main.ts:62,73,137-139`
- Effective: yes
- What is wrong: the page sets `dir="rtl"` for Arabic (`main.ts:163`) but the Arabic back label is `'← جميع المستندات'`, a left-pointing arrow at the start of a right-to-left line, which points away from the text it returns to (the arrow is not a mirrored character).
- Evidence: `main.ts:73` `back: '← جميع المستندات',`.
- How to reproduce or confirm: open `/legal` in Arabic and follow a document.
- Impact: cosmetic, on the public page that the store listing links to.
- Confidence: confirmed
- Suggested fix: `→` for the Arabic copy, or use a CSS pseudo-element that follows `dir`.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-014  Coupon, loyalty-campaign and banner windows are edited in the browser's zone while the console shows Riyadh

- Severity: info
- Aspect: X14
- Where: `src/lib/couponsApi.ts:103-130`; `CouponsPanel.tsx:508`; `LoyaltyCampaignsPanel.tsx:44-50`; `BannerManagementPanel.tsx:41`
- Effective: yes
- What is wrong: `toIso` and `toLocalInputValue` use the browser's zone, and a comment calls that "the one the operator was actually looking at". The same screens show the stored date in Riyadh (`riyadhDateOnly(c.ends_at)` at `CouponsPanel.tsx:508`), reports use `riyadhRangeToUtc`, and the rest of the console is pinned to `Asia/Riyadh`. An administrator abroad edits one clock and reads another. Extends F-TAA4-013 (banners only) to coupons and loyalty campaigns. Scope of "Effective: yes": only if the administrator's browser is not on Riyadh time.
- Evidence: `LoyaltyCampaignsPanel.tsx:50` `const toIso = (v: string): string | null => (v ? new Date(v).toISOString() : null);`
- How to reproduce or confirm: set the browser to another zone, enter an expiry of 23:00, read the list.
- Impact: a coupon or a points campaign starts or ends hours off for an administrator outside Saudi Arabia.
- Confidence: confirmed
- Suggested fix: convert the input through the Riyadh helper both ways.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X14-015  Amounts and totals are never grouped, so a total of tens of thousands reads as one run of digits

- Severity: info
- Aspect: X14
- Where: `src/design-system/generated/money.ts:44-75` (and the mobile mirror); no caller passes `grouping`
- Effective: yes
- What is wrong: the money module defaults `grouping` to false and says the screen-port change would turn it on deliberately. No caller does. A daily total on the sales stat card and in reports renders as "48200.00", in both languages. The Price and the CSV share the module, so the CSV is correct and the screen is the part that reads poorly.
- Evidence: `money.ts:44-50` "DEFAULTS TO FALSE … This is the migration switch: the screen-port PR turns it on deliberately"; a repository search for `grouping` finds no call that sets it.
- How to reproduce or confirm: any order or report total of 1000 or more.
- Impact: readability only.
- Confidence: confirmed
- Suggested fix: decide the policy and turn it on for the console totals, or delete the unused option and the comment.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change. The mobile mirror ships in the next EAS build.

### F-X14-016  Whether an Arabic-language iPhone mirrors the whole app twice is an open check with no recorded outcome

- Severity: medium
- Aspect: X14
- Where: `docs/RELEASE_CHECKLIST.md:296-303`; `docs/ARCHITECTURE.md:54`; `apps/mobile/app.json` (`locales` with `ar`); `apps/mobile/plugins/withAndroidRtlLock.js` (Android only)
- Effective: unknown
- What is wrong: the app mirrors itself with `row-reverse` and never lets React Native mirror natively. Android is locked to left-to-right by a plugin. iOS is not: the checklist says every iOS build ships `ar.lproj` and that React Native's iOS check "likely reports right-to-left" on an Arabic-language iPhone, so iOS "may ALREADY be mirrored twice there". The statement has stood since 2026-11-10 as a question to be answered by comparing two phones, and nothing in the repository records the answer. If it is true, every row, the OTP boxes and the phone field run in the wrong order for the customers the app is written for.
- Evidence: `RELEASE_CHECKLIST.md:299-300` "on an iPhone set to Arabic React Native's iOS check likely reports right-to-left, so iOS may ALREADY be mirrored twice there."
- How to reproduce or confirm: an Arabic-language iPhone against an English one on the same build.
- Impact: unknown until measured; potentially the whole Arabic experience on iOS.
- Confidence: suspected
- Suggested fix: do the comparison and record the result in the checklist; if confirmed, add the iOS counterpart of the Android lock.
- Live step implied: none for the comparison itself (an Arabic-language iPhone against an English one); a fix would need an EAS build, an owner-approved action.

## Not covered

- **No runtime.** Nothing was rendered: no browser, device, screen reader or axe. Bidi reordering (F-X14-007), speech output (F-X14-008, F-X14-009), Dynamic Type truncation (F-X14-012) and the iOS native layout (F-X14-016) are reasoned from code and standards.
- **Not every string was read.** The two tables, 1137 inline pairs and the literal scan were checked by script for structure (presence of both sides, script, parity), not for meaning. Wording was not judged (section 35 of `docs/OWNER_ACTIONS.md`). Inline pairs were not checked for an Arabic side that merely repeats the English in Arabic letters.
- **Dead and computed keys.** The 13 and 17 unreferenced keys were found by static text search; computed keys such as `t(\`${prefix}...\`)` would hide a use, so they are listed, not claimed dead.
- **Module tables not parsed as pairs** (`loyaltyRulesSummary.ts`, `confirmCopy.ts`, `lazywaitMatch.ts`, `campaigns.ts`, `staffAccounts.ts`, `branchDeletion.ts`, `healthView.ts`, `alertsView.ts`, `adminNav.ts`, `workingHours.ts`, `dataExport.ts`, `loyaltyExpiry.ts`, both `legal.ts`): covered only through the inline-pair parser and the literal scan.
- **Edge Function and database text** the user sees (push bodies, WhatsApp templates, refusal messages, receipts from the POS) belongs to X08 and the database packages; only the customer-visible and console-visible consequences were looked at.
- **Per-screen accessibility** was done by file-level script and targeted reads, not by walking every screen's accessibility tree; 31 of the 55 touchables were confirmed to carry a label by script and the 20 role-only ones were checked as having text children from the script's output and a sample of eleven reads, not one by one.
- **Web document title per route** in the customer web export and the console's single static `<title>` (`index.html:18`) were not tested; whether the export's title changes per screen is unknown.
- **Colour pairs** were computed for the tokens that the console actually uses most (listed under Enumeration 5); dark-mode pairs and the mobile dark palette were not recomputed (they are pinned by `darkContrastContract.test.ts`).
- **Native dialogs** (`window.confirm`, `alert`, `prompt`, 20 sites) take their button language from the browser, not the console; not reported.
- **Dev-only screens** (`DatabasePlayground`, `dev-fixture`, `dev-preview`, `dev-sentry`) were skipped as not shipped to customers.
