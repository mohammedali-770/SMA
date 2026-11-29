# Claims checked by WCO-04 (console design system, stylesheet, legal-page tests)

| Claim (where) | Checked against | Result |
| --- | --- | --- |
| `src/design-system/index.ts:8-9` "NOTHING IMPORTS THIS BARREL … all 73 web consumers reach into `./ui/*` and `./generated/*`" | grep for imports of the barrel: 0; the same search shape finds 77 files importing `design-system/ui/` (known positive); 82 files outside `src/design-system/` import `ui/` or `generated/` | "Nothing imports" true. The count is dated (82 today), and the comment says it was checked 2026-09-02 |
| `src/design-system/index.ts:4` "The console now renders entirely through this" | `index.css:16-19`, `:40-41` say the opposite | Contradiction. The index.css side is false: F-WCO-04-004 |
| `src/index.css:188` "Delivery orders never reach the POS" | `supabase/functions/lazywait-sync/index.ts:24, 350-355` | False: F-WCO-04-004 |
| `src/index.css:57-61` `--color-con-text-3` mirrors `conText3`, asserted by `contrastContract.test.ts` | That test file exists under `src/` (grep) and was not read here | Unknown here; for the package owning that test |
| `src/design-system/ui/useDsLang.ts:9-13` the Button/Field Arabic-label font bug is fixed | Probe render of Field in Arabic | True for Button and Field's input, false for Field's label and message: F-WCO-04-001 |
| `src/design-system/money.test.ts:37` "byte-identical to the previous toFixed(2)" | Node probe | True for two-decimal values only: F-WCO-04-006 |
| `src/design-system/generated/money.ts:120-121` bidi controls "Written as escapes on purpose" | `od -c` on lines 123-124, 132 | False; already F-MUI-03-005 against the canonical source |
| `src/design-system/ui/consolePrimitives.test.ts:9-11` each rule was "NEGATIVE-TESTED" | Not re-run as mutations. The ember and font-family patterns match `Button.tsx` and `useDsLang.ts` (known positives), so they can fail | Plausible; not independently mutated |
| `src/design-system/ui/BrandMark.tsx:22` `/logo-mark.png` is "cache-busted by deploy" | `vercel.json` sets no cache header for that path, so the platform default applies (revalidation), and Vite does not fingerprint `public/` | Roughly true by revalidation, not by fingerprinting; no finding |
