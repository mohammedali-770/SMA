# WLB-08 findings: console lib (stale-asset recovery, Supabase client and key, support contact, theme, online signal, vercel.json and web-budget tests)

Package files (pinned commit `fe53628`): `src/lib/staleAssetRecovery.ts` and its test, `src/lib/supabase.ts`, `src/lib/supabaseKey.ts` and its test, `src/lib/supportContact.ts` and its test, `src/lib/theme.ts`, `src/lib/useOnline.ts`, `src/lib/vercelConfig.test.ts`, `src/lib/webBudget.test.ts`.

Current tree (`50a2241`, `auditcur3`): all eleven files are byte-identical to the pinned commit (`diff -q` printed nothing for each). The consumers cited below (`src/components/admin/SettingsPanel.tsx`, `index.html`) were re-read there too.

What was executed, all locally and outside the repository: the pure functions of `supportContact.ts` and `staleAssetRecovery.ts` were copied to the scratchpad and called with `node --experimental-strip-types`; `createClient` from the installed `@supabase/supabase-js` 2.110.0 was called with blank URLs; `startupFontNames` from `scripts/web-budget.mjs` was run on the real `fonts.ts`; the `index.html` inline-script sha256 was recomputed and compared with `vercel.json`. Vitest itself was not run, because it writes a cache under `node_modules`, outside `results/`. The local database is not relevant to these files.

## Summary

| ID  | Severity | Title                                                                                                    | Effective today |
| --- | -------- | -------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | low      | The placeholder guard hides real working-hours and description text such as "Open 24x7", with no admin warning | yes             |
| 002 | low      | A blank `VITE_SUPABASE_URL` throws at import, so the console is a blank page, not the "requests will fail" state the comment describes | yes (non-production builds) |
| 003 | low      | `supportContact.ts` header claims "114 assertions"; the test has 54 `expect` calls (114 is its line count) | yes             |
| 004 | low      | `theme.ts` and `useOnline.ts` have no tests, and the theme rule is duplicated inline in `index.html` with no parity check | yes             |
| 005 | info     | `mailtoLink` accepts a query part, so a stored address can carry `?subject=` or `?bcc=` fields              | yes             |

No critical or high finding.

### F-WLB-08-001 The placeholder guard hides real working-hours and description text such as "Open 24x7", with no admin warning

- Severity: low
- Aspect: correctness, inputs, tests
- Where: `src/lib/supportContact.ts:48` (`isPlaceholderValue`), `:139-143` (`workingHoursText`), `:146-150` (`supportDescription`); the code-identical mirror `apps/mobile/src/lib/supportContact.ts:43`; consumer `apps/mobile/src/features/legal/LegalListScreen.tsx:27`; admin form `src/components/admin/SettingsPanel.tsx:925-935`, `:991`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/supportContact.ts:48` is the same line, and `auditcur3/src/components/admin/SettingsPanel.tsx:916` still calls `warn(...)` only for the three channel rows.
- What is wrong: the masked-digit rule `if (/\d\s*x/i.test(raw) || /x{2,}/i.test(raw)) return true;` treats any text with a digit followed by an `x` as a template value. It was written for phone masks ("+966 5X XXX XXXX") but `workingHoursText` and `supportDescription` apply the same function to free text. Ordinary English hours or descriptions such as "Open 24x7", "7 x 24, every day" or "Order 2x for points" are therefore hidden from the customer's Legal & Support screen. The admin form computes a warning for phone, WhatsApp and email (`SettingsPanel.tsx:925-935`) but none for hours or description, so the admin is not told the text will not show. The header's promise is "unconfigured or invalid channels are hidden, never shown broken" (`:20-22`), which is about channels; for hours and description, valid text disappears silently.
- Evidence: scratch run of the pinned file: `"Open 24x7" true null`, `"7 x 24, every day" true null`, `"Order 2x for points" true null`, against `"Daily 11:00–23:00" false Daily 11:00–23:00` (columns: input, `isPlaceholderValue`, `workingHoursText`). `grep -n "warn(" src/components/admin/SettingsPanel.tsx` returns only `:991`, the channel-row loop; the hours inputs at `:1025-1031` have no warning. The test file has no case with a digit followed by `x` in hours or description (`supportContact.test.ts:103-114` covers blank and the literal word "placeholder" only). Arabic text is unaffected, because the rule needs a Latin `x`.
- How to reproduce or confirm: in Settings, set English working hours to "Open 24x7" and save; the console shows no warning; the customer app's Legal & Support card omits the hours row. Locally, `workingHoursText({hoursEn: 'Open 24x7'}, 'en')` returns null.
- Impact: customers reading English lose the working hours or description the admin entered; nobody is told. No data or money effect.
- Confidence: confirmed for the function result; the customer screen effect is read from `LegalListScreen.tsx:27-34`, not run.
- Suggested fix: apply the masked-digit rule only to phone and WhatsApp values, and show the same "will be hidden" warning for hours and description in the admin form; add the false-positive cases to the test.
- Live step implied: a web merge (deploys on merge, CLAUDE.md §13) for the admin warning, and an EAS build for the mobile copy.

### F-WLB-08-002 A blank `VITE_SUPABASE_URL` throws at import, so the console is a blank page

- Severity: low
- Aspect: failure, truth of comments
- Where: `src/lib/supabase.ts:7`, `:13` (`isSupabaseConfigured`), `:15-24` (the warning), `:26` (`supabase`)
- Effective: yes, for preview, local and CI builds; a Vercel production build refuses a blank URL (`supabaseKey.ts:51`, `vite.config.ts:96-97`)
- Fixed since the pinned commit: no. `auditcur3/src/lib/supabase.ts` is identical.
- What is wrong: the fallback is `createClient(url ?? 'http://localhost', ...)`. `??` only replaces `undefined` and `null`. A variable that is set but empty (`VITE_SUPABASE_URL=` in an env file, or whitespace) reaches `createClient` as `''` or `'  '`, which throws `supabaseUrl is required.` at module evaluation. The console then never renders. The comment and warning (`:16-23`) promise a different state: "Every request goes to a placeholder host and fails, so sign-in cannot work." `missingSupabaseBuildEnv` already trims (`supabaseKey.ts:51`); the runtime does not.
- Evidence: scratch call of the installed `@supabase/supabase-js` 2.110.0: `"" THROWS supabaseUrl is required.`, `"  " THROWS supabaseUrl is required.`, `"http://localhost" ok`. `supabaseBuildGuard` returns `warn`, not `fail`, for `preview` (`supabaseKey.ts:82`), so a preview with a blank URL builds and then crashes on load.
- How to reproduce or confirm: `VITE_SUPABASE_URL= npm run dev`, open `/`: blank page and an uncaught error in the console, instead of the warning.
- Impact: a misconfigured preview or local build fails opaquely. No production or customer impact.
- Confidence: confirmed
- Suggested fix: trim the URL and use `||` (or `url?.trim() || 'http://localhost'`), matching the build guard.
- Live step implied: none (a web merge)

### F-WLB-08-003 `supportContact.ts` header claims "114 assertions"; the test has 54

- Severity: low
- Aspect: truth of comments
- Where: `src/lib/supportContact.ts:11-13`
- Effective: yes (comment)
- Fixed since the pinned commit: no. `auditcur3/src/lib/supportContact.ts:12` is the same text.
- What is wrong: the header says the duplicate mobile test was dropped because "running the same 114 assertions twice against identical code bought nothing". `src/lib/supportContact.test.ts` is 114 lines long and contains 54 `expect(` calls in 15 cases. The number is the line count, not assertions. The surrounding claim, that `mirrorParity.test.ts` enforces code identity, is true: it lists the pair (`src/lib/mirrorParity.test.ts:65-67`), and `diff` of the two copies shows only header-comment lines differ.
- Evidence: `grep -o "expect(" src/lib/supportContact.test.ts | wc -l` prints `54`; `grep -c "" src/lib/supportContact.test.ts` prints `114`.
- How to reproduce or confirm: the two commands above.
- Impact: none beyond a misleading figure in a comment that cites itself as evidence.
- Confidence: confirmed
- Suggested fix: drop the number or state "54 assertions in 15 cases".
- Live step implied: none

### F-WLB-08-004 `theme.ts` and `useOnline.ts` have no tests, and the theme rule is duplicated inline in `index.html`

- Severity: low
- Aspect: tests, dead and duplicate code
- Where: `src/lib/theme.ts:5-39` (all exports); `src/lib/useOnline.ts:19-40`; the duplicate `index.html:19-28` (inline script reading `'sm-admin-theme'` and re-implementing `parsePreference` and `resolveTheme`)
- Effective: yes
- Fixed since the pinned commit: no. Both files are identical in `auditcur3`, `auditcur3/index.html:22` still reads `localStorage.getItem('sm-admin-theme')`, and the same search over `auditcur3/src` finds no test.
- What is wrong: no test imports `theme.ts`, `ThemeProvider` or `useOnline`. The inline script in `index.html` sets `data-theme` before first paint with its own copy of the key and of the parse/resolve rule, so a change to `THEME_STORAGE_KEY` or to the accepted values in `theme.ts` would not reach it, and the page would flash the wrong theme. The only check that touches the inline script is the CSP hash test (`vercelConfig.test.ts:195-225`), which fails on any edit to the script but not on drift between the script and `theme.ts`.
- Evidence: `grep -rln "sm-admin-theme\|ThemeProvider" src e2e --include=*.test.* --include=*.spec.*` returns nothing (exit 1); the same form of search for `sm-ops-lang` returns `src/components/ops/useOpsLang.test.ts`, so the search finds a known positive. `grep -rn "useOnline" src` finds only the import in `src/components/AdminDashboard.tsx:17`.
- How to reproduce or confirm: change `THEME_STORAGE_KEY` to another string and run the suite: nothing fails, and a dark-theme user sees a light flash on load.
- Impact: small. Wrong-theme flash, or a regression in the offline banner, would not be caught.
- Confidence: confirmed
- Suggested fix: a small unit test for `theme.ts`, plus a source-shape test that the inline script reads `THEME_STORAGE_KEY` and accepts the same three values; a jsdom test for the `online`/`offline` transitions of `useOnline`.
- Live step implied: none

### F-WLB-08-005 `mailtoLink` accepts a query part, so a stored address can carry mailto header fields

- Severity: info
- Aspect: inputs, truth of comments
- Where: `src/lib/supportContact.ts:105-110` (`mailtoLink`); header claim `:16-19`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/lib/supportContact.ts` is identical.
- What is wrong: the address regex `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` admits `?`, `&` and `=`, so `a@b.com?bcc=x%40evil.com` returns `mailto:a@b.com?bcc=x%40evil.com`. The header says links are built from "a vetted email" and that a stored value "can never inject an arbitrary URL or scheme". The scheme is indeed fixed to `mailto:`, which is the security property that matters; but the address is not fully vetted, and a customer's mail client would add a blind copy or a prefilled subject.
- Evidence: scratch run of the pinned function printed `mailto:a@b.com?bcc=x%40evil.com`. Writes to `app_settings` are admin-only: the 2026-07-07 migration `…120600_app_settings.sql:43-46` `for update to authenticated using (public.is_admin()) with check (public.is_admin())`.
- How to reproduce or confirm: the call above.
- Impact: only an administrator at AAL2 can store the value, so this is not an injection path from customers. Recorded because the comment overstates the check.
- Confidence: confirmed
- Suggested fix: reject `?` and `#` in the address, or reword the header.
- Live step implied: none
