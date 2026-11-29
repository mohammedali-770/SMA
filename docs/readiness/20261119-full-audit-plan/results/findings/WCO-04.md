# WCO-04 findings: console design system, stylesheet and legal-page tests

Package files: the 21 files listed for WCO-04 in `PACKAGES.md`, all read in
full from disk at the pinned tree. Every blob was recomputed with
`git hash-object` and matches `ledger.tsv`. Ranges are in
`results/coverage/WCO-04.tsv`.

Method. Lenses §5.1 on every line, plus §5.6. The four `generated/` files were
handled as §2.1 says. `node scripts/sync-design-system.mjs --check` printed
`design-system: 4 module(s) in sync across 2 app(s).` and exited 0. A direct
`diff` of each file, minus its 7-line banner, against `design-system/<module>`
was empty, and so was a diff against the mobile mirror. `money.ts`,
`buttonState.ts` and `fieldState.ts` were also read, to judge the tests that
exercise them.

Dependencies followed and read at the point used:

- `scripts/sync-design-system.mjs` (whole);
- `src/components/AdminDashboard.tsx:96, 212-260`;
- `src/components/admin/PushToolsPanel.tsx:72-130`;
- `src/components/admin/MenuManagementPanel.tsx:763-786`;
- `src/components/AuthScreen.tsx:73, 104-118`;
- `supabase/functions/lazywait-sync/index.ts:24, 350-372`;
- `node_modules/tailwindcss/index.css` (layer declarations);
- `node_modules/@fontsource/inter/files` (subsets) and `400.css` (unicode ranges);
- `vercel.json` (headers);
- the call sites of `BrandMark`, `Notice` and `Field`.

Executed locally only:

- The package's ten web test files under a scratch Vitest config. The config
  lives outside the repository. It sets `esbuild.tsconfigRaw`, because the
  stock config fails here with `Cannot find module 'expo/tsconfig.base'`: the
  sandbox has no `apps/mobile/node_modules`. Result: 10 files, 162 tests, all
  pass.
- A scratch probe test, also outside the repository, imported the real
  components and printed their output (F-WCO-04-001, -002, -005).
- A Node probe compared `Intl.NumberFormat` with `toFixed(2)` (F-WCO-04-006).

No database was needed: nothing in this package reaches SQL.

**No critical or high finding.** Nothing here computes or authorizes anything:

- money is formatted for display only;
- `Button` and `Field` guard their own handlers;
- no `dangerouslySetInnerHTML`, URL built from data or export appears in these
  files.

Fixed since the pinned commit and not re-raised: the status-text contrast in
`Text.tsx`, `Field.tsx` and `index.css` (F-X14-004, now `text-*-ink`). Owned
elsewhere and not re-raised: the false "written as escapes" comment in the
generated `money.ts` (F-MUI-03-005).

### F-WCO-04-001 Field's label and error line ignore the console language, so Arabic labels fall back to a system face

- Severity: low
- Aspect: correctness, bilingual, truth of comments, tests
- Where: src/design-system/ui/Field.tsx:67, 112-120 (component `Field`); src/design-system/ui/useDsLang.ts:9-13; src/design-system/ui/typographyLanguage.test.tsx:68-74; src/index.css:124-130
- Effective: yes
- What is wrong: `useDsFontClass()` is applied only to the `<input>` (`Field.tsx:106`). The `<label>` (`:67`) and the message `<p>` (`:118-120`) carry size, weight and colour classes but no family class, so they inherit `body { font-family: var(--font-sans) }`. That is Inter (`index.css:32, 128`), whose self-hosted subsets contain no Arabic. No ancestor sets a family: the console root at `AdminDashboard.tsx:213-216` and, for example, the `Card` at `PushToolsPanel.tsx:72` do not. So Arabic labels like `'العنوان (إنجليزي)'` (`PushToolsPanel.tsx:115`) render in whatever system face the browser picks. `useDsLang.ts:9-13` says this bug ("every Arabic label inside them fell through to a system font") was the reason the hook exists. That holds for Button, but Field's label still has the defect. The render test asserts only the input's class.
- Evidence: the probe rendered `<Field label="الاسم" error="خطأ" />` under `adminLang: 'ar'` and printed `label class = text-start text-[13px] font-semibold text-con-text-2`, `message class = text-start text-[11.5px] text-danger-ds`, `input has font-ds-ar = true`. `ls node_modules/@fontsource/inter/files` shows the subsets cyrillic, cyrillic-ext, greek, greek-ext, latin, latin-ext and vietnamese, with no arabic. `ibm-plex-sans-arabic` does list `arabic`, a known positive for that listing. `typographyLanguage.test.tsx:70`: `expect(screen.getByLabelText(/الاسم/).className).toContain(AR)`. `getByLabelText` returns the input, not the label.
- How to reproduce or confirm: render `Field` inside `AppContext.Provider value={{ adminLang: 'ar' }}` with jsdom and read `container.querySelector('label').className`. In a browser, switch the console to Arabic and inspect a Field label's computed font.
- Impact: cosmetic and readability only. Arabic field labels and error lines in the staff console use a different, system-dependent face from the rest of the Arabic UI. Nothing is lost or exposed.
- Confidence: confirmed for the class output; likely for the rendered face, since a browser with a system Arabic font in `system-ui` will show it.
- Suggested fix: apply the language family to the Field wrapper, or to the label and message, and extend the render test to assert the label's class.
- Live step implied: none beyond the normal web deploy on merge.
- Fixed since the pinned commit: no. Current `src/design-system/ui/Field.tsx:67` is unchanged; only the colour tokens on `:70` and `:119` moved to `text-danger-ink`.

### F-WCO-04-002 Every Notice, including info and success, is an assertive `role="alert"` live region

- Severity: low
- Aspect: accessibility, correctness
- Where: src/design-system/ui/Notice.tsx:40-41 (component `Notice`)
- Effective: yes
- What is wrong: `Notice` always renders `role="alert"`, whatever its `tone`. ARIA `alert` is an assertive live region meant for important, time-sensitive messages. The component also serves `info` and `success` notices and static explanatory banners. Each of them interrupts a screen reader when it mounts. When several are on screen, they compete, which is the "wall of equally-loud banners" the header (`:5-7`) says the component exists to prevent.
- Evidence: `Notice.tsx:41` `role="alert"` is unconditional, with no prop to change it. A scan of every `<Notice …>` element in non-test files under `src/` found 82 elements in 36 files. They are: `blocking` 39, `warning` 19, `success` 8, `info` 5, default 3, and 8 with a conditional tone expression that can yield `success`. The probe rendered `<Notice title="Saved" tone="success" />` and printed `role = alert`.
- How to reproduce or confirm: render a success `Notice` with jsdom and read the root's `role`. With a screen reader, open a console panel that shows an info notice and listen for the interruption.
- Impact: screen-reader users of the staff console hear routine confirmations and informational text announced as alerts, and lose the distinction the tones are meant to carry. There is no data or authorization effect.
- Confidence: confirmed.
- Suggested fix: use `role="alert"` only for `blocking` (and perhaps `warning`), and `role="status"`, or no live role, for `info` and `success`.
- Live step implied: none beyond the normal web deploy on merge.
- Fixed since the pinned commit: no. Current `src/design-system/ui/Notice.tsx:41` is identical.

### F-WCO-04-003 The global `:focus-visible` rule overrides the design system's focus ring and reshapes every focused control

- Severity: low
- Aspect: correctness, accessibility, truth of comments
- Where: src/index.css:137-144 (rule `:focus-visible`); src/design-system/ui/Button.tsx:94-96
- Effective: yes
- What is wrong: `index.css:140-144` sets `outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 6px` on `:focus-visible`, and the rule is outside any cascade layer. Tailwind v4 puts every utility in `@layer utilities` (`node_modules/tailwindcss/index.css:1, 942`). Under CSS Cascade Level 5, a normal unlayered declaration beats a normal layered one, whatever the specificity. Two effects follow:
  - Every keyboard-focused element takes the legacy purple `--color-primary` ring (`#422e87`, `:114`), which overrides the design system's `focus-visible:outline-*` utilities (`Button.tsx:96`).
  - Every focused element's own `border-radius` becomes 6px. A 14px-radius Button or Field and a `rounded-full` pill visibly change shape when they take keyboard focus.

  The comment at `:137-139` describes only "a visible keyboard-focus state".
- Evidence: `index.css:29` `@import "tailwindcss";` and Tailwind 4.3.2's `index.css:1` `@layer theme, base, components, utilities;`, with utilities emitted at `:942` `@layer utilities {`. The `:focus-visible` block at `index.css:140` sits after that import, not inside any `@layer`. `Button.tsx:94` `rounded-[var(--radius-ds-md)]` and `:96` `focus-visible:outline-2 focus-visible:outline-offset-2` are utilities, so both lose to it.
- How to reproduce or confirm: run `vite dev` locally, Tab onto a design-system Button, and read the computed `border-radius` (6px, not 14px) and `outline-color` in devtools. jsdom does not implement cascade layers, so this was established from the source and the specification, not executed.
- Impact: visual only. Keyboard users see an off-brand ring, and controls jump shape on focus. The focus indication itself is present.
- Confidence: likely. The cascade order follows from the specification and the files. The rendered result was not observed in a browser here.
- Suggested fix: drop `border-radius` from the global rule, and either move it into `@layer base` or let the design-system utilities own the ring colour.
- Live step implied: none beyond the normal web deploy on merge.
- Fixed since the pinned commit: no. Current `src/index.css:150-154` is identical.

### F-WCO-04-004 Three comments in index.css are false at the pinned commit, and `.icon-directional` has no consumer

- Severity: low
- Aspect: truth of comments, dead code
- Where: src/index.css:16-19, 36-41, 162-166, 188-191
- Effective: yes
- What is wrong:
  - `:16-19` says the design-system faces are "Available but NOT applied to any existing screen — only src/design-system/ui/\* uses them today".
  - `:40-41` says the tokens are "Consumed today only by src/design-system/ui/\*; screens migrate in a follow-up PR".
  - Both are false. `src/design-system/index.ts:4` says "The console now renders entirely through this", and 15 files outside `src/design-system/ui/` use `font-ds-*` classes. Examples are `MenuManagementPanel.tsx:808` (`font-ds-ar`) and `LegalDocumentsPanel.tsx:246` (`font-ds-en`), plus 13 that call `useDsFontClass`.
  - `:188-191` says "Delivery orders never reach the POS and there is no dispatch feature". Delivery orders do reach the POS: `supabase/functions/lazywait-sync/index.ts:24` reads "SM-2026-000059 was the first delivery order the POS accepted", and `:350-355` builds `deliveryAddress` for a delivery order. CLAUDE.md §8 records the same from 2026-08-27.
  - `[dir='rtl'] .icon-directional` (`:162-166`) is dead. `grep -rn "icon-directional"` over `src`, `apps/mobile/src`, `design-system` and `scripts` matches only `index.css:164`, which is the known positive for the search.
- Evidence: quoted above. `grep -rln "font-ds-" src | grep -v design-system/ui | wc -l` returns 15.
- How to reproduce or confirm: run the two greps above at the pinned tree.
- Impact: an engineer told by `:188` that delivery orders never reach the kitchen system could misjudge the print ticket's role, or a POS incident. An engineer told by `:16-19` and `:40-41` that the tokens are unused could re-point one as "safe". No runtime effect.
- Confidence: confirmed.
- Suggested fix: correct or delete the three comments, and delete `.icon-directional` or adopt it where chevrons are drawn.
- Live step implied: none.
- Fixed since the pinned commit: no. All four are present in the current `src/index.css` at `:16`, `:40`, `:174` and `:198`.

### F-WCO-04-005 Two tests cannot fail: a self-comparison and a keyboard event jsdom never turns into a click

- Severity: low
- Aspect: tests
- Where: src/design-system/money.test.ts:56-59; src/design-system/ui/FieldAccessibility.test.tsx:76-83
- Effective: yes
- What is wrong:
  - `money.test.ts:58` `expect(formatAmount(1234.56)).toBe(formatAmount(1234.56))` compares a call with itself. It passes for any deterministic `formatAmount`, including one that renders Arabic-Indic digits for both languages, so it proves nothing about "identical for Arabic and English users". The real property is that `formatAmount` takes no language, and the signature already guarantees that.
  - `FieldAccessibility.test.tsx:80` fires `keyDown` Enter on a disabled Button and then asserts that `onClick` was not called. In jsdom a `keydown` never activates a button, so the keyboard half would pass even with the guard removed. Only the `fireEvent.click` on `:81` can fail, and `Button.test.tsx:28-33` already covers that.
- Evidence: the probe rendered an ENABLED `<Button onClick={fn} />`, fired `keyDown` `{ key: 'Enter' }`, and printed `enabled keyDown calls = 0`.
- How to reproduce or confirm: the probe above. Or delete `:81` and break `shouldInvokePress`: the test still passes.
- Impact: the suites overstate their coverage of bilingual money output and of keyboard activation. Neither gap hides a known defect.
- Confidence: confirmed.
- Suggested fix: assert a property, for example that the output contains no `[٠-٩۰-۹]` when rendered inside an Arabic context. For keyboard activation, use `@testing-library/user-event`, which synthesises the click, or drop the keyboard claim from the test name.
- Live step implied: none.
- Fixed since the pinned commit: no. Both tests are identical in the current tree.

### F-WCO-04-006 "Byte-identical to the previous toFixed(2)" holds only for amounts with at most two decimals

- Severity: info
- Aspect: truth of comments, money
- Where: src/design-system/money.test.ts:31-41; design-system/money.ts (mirrored at src/design-system/generated/money.ts:59-75)
- Effective: yes
- What is wrong: the regression lock's title and comment say `formatAmount` is byte-identical to `toFixed(2)`. The two round differently: `Intl.NumberFormat` rounds the shortest decimal form half away from zero, while `toFixed` rounds the binary double. They agree on every value with two or fewer decimals, but disagree on many three-decimal values. The test samples only values for which they agree.
- Evidence: Node probe with the same options as `money.ts:63-70`:
  - `1.005 → 1.01` against `toFixed 1.00`;
  - `2.675 → 2.68` against `2.67`;
  - `-1.005 → -1.01` against `-1.00`;
  - 4,800 mismatches among the 100,000 values `0.000…99.999` in steps of 0.001;
  - 0 mismatches among the 100,000 two-decimal values `0.00…999.99`.
- How to reproduce or confirm: `node -e` with `new Intl.NumberFormat('en-SA',{minimumFractionDigits:2,maximumFractionDigits:2,numberingSystem:'latn',useGrouping:false}).format(1.005)`.
- Impact: none found today. Server amounts carry two decimals, and the one arithmetic caller seen, `OrderReceiptModal.tsx:274` `item.price * item.quantity`, multiplies a two-decimal price by an integer. If anything, the Intl behaviour is closer to the server's decimal rounding. Recorded so nobody relies on the claim for a computed amount, such as a VAT split.
- Confidence: confirmed for the arithmetic; the absence of a three-decimal caller is likely, not exhaustively proven.
- Suggested fix: reword the comment to "identical for two-decimal amounts", or round to halalas before formatting.
- Live step implied: none.
- Fixed since the pinned commit: no. The current `src/design-system/money.test.ts:37` is identical.
