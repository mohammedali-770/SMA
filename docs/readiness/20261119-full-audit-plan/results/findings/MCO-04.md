# MCO-04 findings: mobile checkout view components and the payment WebView policy

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv`, all under
`apps/mobile/src/features/checkout/`: `view/LoyaltyChannelNote.tsx` (1-58),
`view/LoyaltyToggle.tsx` (1-77), `view/OrderTypeRow.tsx` (1-76),
`view/PaymentMethodPicker.tsx` (1-124), `view/PaymentStatusDialog.tsx` (1-175),
`view/SavedAddressList.tsx` (1-82), `view/Section.tsx` (1-31),
`view/TotalsCard.tsx` (1-146), `view/layout.ts` (1-9),
`view/paymentStatusDialog.test.tsx` (1-121), `webviewPolicy.test.ts` (1-122),
`webviewPolicy.ts` (1-158).

Method. Lenses §5.1 on every line and §5.5. Callers and counterparts read at
the cited lines: `CheckoutScreen.tsx:66-73` (imports), `:712-725`
(`placeOrder` guard), `:915-1090` (online payment run, verify, cash switch,
help, retry), `:1100-1351` (render: every component in this package and the
dialog wiring); `app/payment/checkout.tsx:1-230` (the only production caller
of `decideNavigation`); `supabase/functions/payment-return/returnLink.ts:36-39`;
`supabase/functions/_shared/moyasar.ts:348-349`; `i18n/strings.ts` (the keys
cited below, both languages); `i18n/rtl.ts`; `design-system/ui/Text.tsx`;
`design-system/generated/tokens.ts:170-210`; `design-system/ui/a11yState.ts`
and its test; `design-system/generated/buttonState.ts:52-74`;
`features/checkout/previewTotals.ts:152-266`; `types/models.ts:254-257`;
`supabase/migrations/…_app_settings.sql:16` (the 2026-07-07 `app_settings` migration).

Executed locally only:

- `vitest run` on the two test files of this package: 2 files, 31 tests, all
  pass.
- `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`, output filtered
  to this package (F-MCO-04-004).
- Nothing in this package touches the database, so no clone of
  `sma_chain_template` was needed.

Trust boundary (§5.5). No component here computes money. `TotalsCard` renders
`PreviewTotals` from `computePreviewTotals` (`previewTotals.ts:152`, owned by
another package) and labels it as a preview; `pointsEarned` is the server
figure. `PaymentMethodPicker` renders the methods it is handed; the server
re-validates the method. `decideNavigation` never treats a URL as proof of
payment: its only production caller (`app/payment/checkout.tsx:114-130`)
settles the handoff and `CheckoutScreen.tsx:962` asks `payment-verify`.

### F-MCO-04-001 The payment dialog labels a transient, outcome-unknown error "Failed", beside a message saying the payment could not be confirmed

- Severity: low
- Aspect: correctness, bilingual, payments (presentation), tests
- Where: `apps/mobile/src/features/checkout/view/PaymentStatusDialog.tsx:161-167` (`pillLabel`), `:153-159` (`pillTone`), `:122`; `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1034-1040`, `:968-975`; `apps/mobile/src/i18n/strings.ts:220`, `:234`, `:606`, `:614`; `apps/mobile/src/features/checkout/view/paymentStatusDialog.test.tsx:112-115`
- Effective: yes (whenever online card payment is offered and an initiate or verify call fails)
- What is wrong: `pillLabel` has no `'error'` case — `switch (state) { case 'pending': … case 'cancelled': … case 'expired': … default: return l.statusFailed; }` — so the `error` state, which the header (`:22`) defines as "transient; the session may still be alive → resume it", renders the pill `payStatusFailed`: "Failed" / «فشل». After a verify call throws, `CheckoutScreen.tsx:1037-1039` sets `state: 'error'` with `fallbackKey: 'payUnknown'`, whose text is "We could not confirm the payment. Please contact support if an amount was deducted." / «تعذّر تأكيد الدفع. يرجى التواصل مع الدعم إذا تم خصم مبلغ.» The customer sees "Failed" above a sentence saying the result is not known. `pillTone` already treats `error` as `neutral` rather than `danger`, and its own comment (`:154-155`) gives the reason the label ignores: "colouring it red would tell the customer a payment failed when it has not."
- Evidence: the quoted switch at `PaymentStatusDialog.tsx:162-167`; `strings.ts:234` `payStatusFailed: 'Failed'`, `:614` `payStatusFailed: 'فشل'`; `strings.ts:220` and `:606` as quoted. The only test of the `error` state (`paymentStatusDialog.test.tsx:112-115`) asserts the button list only; no test in the suite reads the pill, and its mock `labels` uses `statusFailed: 'Declined'` (`:47`), a different word from the shipped string.
- How to reproduce or confirm: render `PaymentStatusDialog` with `state="error"` in the existing jsdom harness and query the `StatusPill` mock's `span`; it contains the `statusFailed` label. On a device, make `payment-verify` unreachable after returning from the payment page.
- Impact: a customer whose card may have been charged is told the payment failed. The likely reactions are retrying (the dialog's Try again resumes the same session, so no second charge from that button) or abandoning and paying cash on a new order while the first charge settles, which is the double-payment case the rest of the flow works to avoid. No data effect.
- Confidence: confirmed by reading; the render described above would settle it mechanically.
- Suggested fix: give `error` its own neutral label ("Not confirmed" / an Arabic equivalent with a native read), or no pill at all, and add a test that asserts the pill label per state.
- Live step implied: EAS build for the customer app (and a web deploy, since the dialog is shared).

### F-MCO-04-002 The payment-method radios still report their checked state through `accessibilityState`, which the web export ignores

- Severity: low
- Aspect: accessibility
- Where: `apps/mobile/src/features/checkout/view/PaymentMethodPicker.tsx:78`; `apps/mobile/src/design-system/ui/a11yState.ts:4-8`; `apps/mobile/src/design-system/ui/a11yState.test.ts:35-40`
- Effective: yes (web export at `/app`); native builds are unaffected
- What is wrong: `MethodOption` sets `accessibilityRole="radio"` with `accessibilityState={{ selected: active, checked: active }}`. The repository's own note says "react-native-web 0.21 ignores it — only `disabled` is read … so on the web export no radio, checkbox, switch or chip reported whether it was on (WCAG 4.1.2, Level A)" (`a11yState.ts:4-8`). Every other radio in checkout, including `SavedAddressList.tsx:41` (`{...selectedRadioState(active, Platform.OS)}`), was converted; this one is listed as deliberately not converted: `const NOT_YET_CONVERTED = new Set(['features/checkout/view/PaymentMethodPicker.tsx']);` with the reason "converting it is a separate change with its own on-device check".
- Evidence: the lines quoted; `grep -rln accessibilityState apps/mobile/src --include=*.tsx` lists this file among four (known positive for the search).
- How to reproduce or confirm: in the web export, open checkout, pick a method, and inspect the option element: no `aria-checked` attribute.
- Impact: a screen-reader user on the web cannot tell which payment method is chosen; Place order is disabled until one is, so they may be stuck. Known and recorded in the test, not in a user-facing document.
- Confidence: confirmed by reading; the web claim rests on the repository's own measurement in `a11yState.ts`, not re-measured here.
- Suggested fix: use `selectedRadioState(active, Platform.OS)` as `SavedAddressList` does and drop the file from `NOT_YET_CONVERTED`.
- Live step implied: web deploy and EAS build, after the on-device check the test names.

### F-MCO-04-003 Four comments in this package state things the code does not do

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/checkout/view/PaymentStatusDialog.tsx:42`; `apps/mobile/src/features/checkout/view/LoyaltyToggle.tsx:51-53`; `apps/mobile/src/features/checkout/view/LoyaltyChannelNote.tsx:45-51`; `apps/mobile/src/features/checkout/view/TotalsCard.tsx:10-11`
- Effective: no (comments)
- What is wrong:
  1. `/** Mirrors the PayState union in CheckoutScreen. */` above `export type PayState`. There is no second union: `CheckoutScreen.tsx:70` imports this one (`import { PaymentStatusDialog, type PayState } from './view/PaymentStatusDialog';`) and uses it at `:194`.
  2. "Points are a structured number, so they read in the mono face alongside every other figure in the app." The text is `<Text variant="caption" …>`, and `Text.tsx` picks `fontFamily.ar`/`fontFamily.en` through `familyFor`, never `fontFamily.num` (the IBM Plex Mono set, `tokens.ts:184-187`). The points render in Plex Sans.
  3. "The same card shell as LoyaltyToggle, so … the page does not jump" — but the border is `StyleSheet.hairlineWidth * 2` here and `borderWidth: 1` in `LoyaltyToggle.tsx:63`; they are equal only on a 2x screen.
  4. "It used to hardcode 15%, which stated a false rate for any branch on another." The rate is one brand-wide value (`app_settings.vat_percentage`, the 2026-07-07 `…_app_settings.sql:16`; `BrandSettings.vatPercentage`, `types/models.ts:257`); there is no per-branch rate. The caller also still falls back to 15 (`CheckoutScreen.tsx:1276`, already F-MCO-01-009).
- Evidence: the quoted lines.
- How to reproduce or confirm: read the cited lines.
- Impact: a reader trusting item 2 or 3 would not look for a font or layout difference that exists; item 1 suggests a parity obligation that does not exist. No runtime effect.
- Confidence: confirmed.
- Suggested fix: correct or delete each comment; for item 2 decide whether the points should use the mono face and make the code match.
- Live step implied: none.

### F-MCO-04-004 Unused imports in seven of the view files

- Severity: low
- Aspect: dead code
- Where: `LoyaltyChannelNote.tsx:17`; `LoyaltyToggle.tsx:11`, `:12`, `:14`; `OrderTypeRow.tsx:10`, `:11`, `:13`; `PaymentMethodPicker.tsx:23`, `:24`, `:26`; `PaymentStatusDialog.tsx:31`, `:32`, `:34`; `SavedAddressList.tsx:5`, `:6`, `:8`; `TotalsCard.tsx:26`, `:27`, `:30` (all under `apps/mobile/src/features/checkout/view/`)
- Effective: no (unused)
- What is wrong: `StyleSheet` and `color` are imported and never used in six files; `React` is imported and unused in all seven (the root `tsconfig.json:17` sets `"jsx": "react-jsx"`, so it is not needed for JSX).
- Evidence: `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals` prints, for example, `PaymentStatusDialog.tsx(32,29): error TS6133: 'StyleSheet' is declared but its value is never read.` and `PaymentStatusDialog.tsx(34,10): error TS6133: 'color' is declared but its value is never read.`, and the same pair for each file listed. `LoyaltyChannelNote.tsx` does use `StyleSheet` (`:51`), which the command correctly does not flag. The same pattern is F-MCO-01-007 in `CheckoutScreen.tsx`.
- How to reproduce or confirm: the command above.
- Impact: none at runtime.
- Confidence: confirmed.
- Suggested fix: remove the imports, and consider `noUnusedLocals` in the mobile typecheck.
- Live step implied: none.

### F-MCO-04-005 `decideNavigation` returns a session id that its only production caller never reads

- Severity: info
- Aspect: dead code, truth of names
- Where: `apps/mobile/src/features/checkout/webviewPolicy.ts:50-56`, `:66`, `:100`, `:135-150`; `apps/mobile/src/app/payment/checkout.tsx:58`, `:114-130`
- Effective: no (value unused in production)
- What is wrong: `NavResult.session` is computed from the URL (`extractUuid(url.searchParams.get('session'))`, `sessionFromRaw(raw)`), but `app/payment/checkout.tsx` uses only `res.decision` and settles the handoff with `sessionId`, taken from the route param (`const sessionId = uuidParam(params.session);`). Only `webviewPolicy.test.ts` reads `session`. This is the safer design — a page inside the WebView can navigate to `spicymeal://payment/return?session=<another id>` and it changes nothing — but the field and the "reads only the session" framing (`:95-97`) suggest the URL's session matters. `sessionFromRaw`'s pattern `/[?&]session=([^&#]+)/i` also matches a `session=` that follows `#`, which is harmless only because the value is unused.
- Evidence: the lines quoted; `grep -rn "decideNavigation" apps/mobile/src` finds the policy, its test, `checkout.tsx:116` and `:129`, and a wiring test.
- How to reproduce or confirm: read `checkout.tsx:114-130`.
- Impact: none today; a future caller could start trusting the URL's session.
- Confidence: confirmed.
- Suggested fix: drop `session` from `NavResult`, or document on the field that callers must not use it for anything but logging.
- Live step implied: none.
