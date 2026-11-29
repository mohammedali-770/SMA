# WCO-06 findings: console utils (CSV reader and its tests, Vite env typing)

Package files (pinned commit `fe53628`): `src/utils/csvReader.ts` (1-108), `src/utils/csvReader.test.ts` (1-95), `src/vite-env.d.ts` (1-11), each read in full.

Current tree (`50a2241`, `auditcur3`): all three files are byte-identical to the pinned tree (`diff -q` printed nothing for each). The one caller, `src/utils/calculations.ts`, differs; the probe below was run against both trees and gave the same result.

On disk in the pinned worktree the three files show as mode-only changes (`git diff --summary`: `mode change 100644 => 100755`); their content hashes (`git hash-object`) equal the ledger blobs. Not caused by this package.

Nothing here touches SQL, so no local database clone was made. Executed: `vitest run src/utils/csvReader.test.ts` (15 passed), and a scratch probe outside the repository that bundles `csvReader.ts` and `calculations.ts` with esbuild and calls `readCsv` and `parseCSVMenu`.

## Summary

| ID  | Severity | Title                                                                                                  | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------ | --------------- |
| 001 | medium   | A stray opening quote closed by a later row merges two menu rows silently and imports the wrong price | yes             |
| 002 | low      | `vite-env.d.ts` types the Supabase URL as always set and declares 2 of the 11 `VITE_*` names read      | yes             |

No critical or high finding.

### F-WCO-06-001 A stray opening quote closed by a later row merges two menu rows silently and imports the wrong price

- Severity: medium
- Aspect: correctness, inputs, failure visibility, money, tests
- Where: `src/utils/csvReader.ts:69-86` (quote handling in `readCsv`), `:99-102` (the only error it reports); caller `src/utils/calculations.ts:355-356` (`parseCSVMenu`); tests `src/utils/csvReader.test.ts:14-95`
- Effective: yes
- What is wrong: `readCsv` reports a quote only when it never closes (`unclosedQuoteRow`). A quote that opens a field on one record and is closed by any later `"`, for example an inch mark in a hand-typed description on the next row, makes the reader swallow the line break and the rest of that row into one field. It returns a merged record with `unclosedQuoteRow: null`. `parseCSVMenu` refuses the text only on `unclosedQuoteRow !== null`, so the merged record goes through its column checks, and when the tail of the second row supplies valid cells 6 to 8, the product of the first row gets the second row's price and calories and the second product disappears. No warning is produced. The header (`csvReader.ts:25-27`, "It does not guess. A quoted field that never closes is reported") is accurate in itself, but nothing downstream treats a quoted field that spans records as suspect, although no column of the nine-column menu template is meant to hold a line break in practice.
- Evidence: `csvReader.ts:80` `if (ch === '"' && !fieldWasQuoted && /^[ \t]*$/.test(field)) {` opens a quote; `:69-78` inside quotes every `"` not doubled closes it (`inQuotes = false`), wherever it sits; `:99-102` `if (inQuotes) { endRecord(); return { rows, unclosedQuoteRow: quoteOpenedOn }; }` is the only report. `calculations.ts:356` `if (unclosedQuoteRow !== null) return refuse(...)`. Probe input (header, then two rows): `Burgers,برجر,Wings,أجنحة,"Crispy start,وصف,29.00,450,` and `Sides,مقبلات,Pizza,بيتزا,Large 12" pizza,وصف,12.00,310,`. Output, identical in the pinned and the current tree: `readCsv` gives two records, the second being `["Burgers","برجر","Wings","أجنحة","Crispy start,وصف,29.00,450,\nSides,مقبلات,Pizza,بيتزا,Large 12 pizza","وصف","12.00","310",""]` with `unclosedQuoteRow: null`; `parseCSVMenu` gives `errors []` and one product `{"nameEn":"Wings","price":12,"calories":310}`. Wings was 29.00 / 450 in its own row; Pizza is gone. The test file has no case with a quote closed on a later record (`:88-94` covers only the never-closed case).
- How to reproduce or confirm: bundle `src/utils/calculations.ts` with esbuild to a scratch directory and call `parseCSVMenu` on the text above; or add a vitest case calling `readCsv` on the two rows and assert the record count.
- Impact: an administrator importing a hand-typed or hand-edited CSV (Excel itself escapes quotes on save) with one stray quote at the start of a cell and another later. The preview (`MenuManagementPanel.tsx:690-736`) shows "parsed successfully", the merged product with the second row's price, and a count one lower than the rows; if that is not noticed, Commit puts the product on the live menu at the wrong price and the business charges it. The preview is the workaround, which is why this is medium and not high.
- Confidence: confirmed (executed against both trees)
- Suggested fix: direction only: have `readCsv` also report quoted fields that contain a line break (their record numbers), and have `parseCSVMenu` warn on or refuse a line break in any template column, at least name, price and calories; add the case above to the tests.
- Live step implied: none (console code, ships with the web deploy on merge, CLAUDE.md §13)
- Fixed since the pinned commit: no. Current paths: `src/utils/csvReader.ts:69-102` (identical), `src/utils/calculations.ts:371-372` (same refusal, only on `unclosedQuoteRow`).

### F-WCO-06-002 `vite-env.d.ts` types the Supabase URL as always set and declares 2 of the 11 `VITE_*` names read

- Severity: low
- Aspect: truth of comments and names, correctness (types)
- Where: `src/vite-env.d.ts:3-7` (`ImportMetaEnv`)
- Effective: yes (type-checking only; nothing at run time)
- What is wrong: `VITE_SUPABASE_URL` is declared `readonly ... : string`, but it is `undefined` in any build without it, which `src/lib/supabase.ts:13,26` (`Boolean(url && publicKey)`, `url ?? 'http://localhost'`) and `src/legal/main.ts:33` (`as string | undefined`) both handle, so the type contradicts the code that reads it. The declaration lists 2 names while `src` reads 11 distinct `VITE_*` names; the other nine fall to Vite's fallback index signature (`node_modules/vite/types/importMeta.d.ts:15` `[key: ImportMetaEnvFallbackKey]: any`), so each caller casts (`src/lib/map.ts:13-26`, `src/lib/observability/index.ts:40-47`) and a misspelt name type-checks. The comment at `:5` calls the publishable key "the only public key read", while `src/lib/map.ts:15,20` also read `VITE_MAPBOX_PUBLIC_TOKEN` and `VITE_GOOGLE_MAPS_API_KEY`, which are public client keys too; it is true only of Supabase keys.
- Evidence: `src/vite-env.d.ts:4` `readonly VITE_SUPABASE_URL: string;`; `:5` `/** The opaque publishable key (`sb_publishable_…`), the only public key read (src/lib/supabaseKey.ts). */`. `grep -rhoE "import\.meta\.env\.VITE_[A-Z_]+" src | sort | uniq -c` lists 11 names (the search found the two declared ones, a known positive).
- How to reproduce or confirm: read the files cited; a build without `VITE_SUPABASE_URL` type-checks `url.trim()` without complaint.
- Impact: none today, because every reader guards or casts. A future reader trusting the declared type could call a string method on `undefined`. A typo in an undeclared name is not caught.
- Confidence: confirmed
- Suggested fix: direction only: declare every `VITE_*` name read, optional where it may be unset, and enable Vite's `strictImportMetaEnv`; narrow the comment to "the only Supabase key read".
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/vite-env.d.ts:3-7` (identical).

## Lines read without a finding

- `csvReader.ts:43-66,87-98,103-107`: BOM is stripped once and only at the start; a final line break does not add an empty record; a lone `"`, `""` and `a,` end in the shapes the tests state. Iteration is by UTF-16 unit, and surrogate pairs and Arabic are appended in order, so non-BMP text survives. Quoted text keeps control and bidi characters as written; trimming and validation are the caller's.
- `csvReader.ts:84`: `quoteOpenedOn = rows.length + 1` is the 1-based record, which `calculations.ts` prints as "Row N", consistent with `:34`.
- The reader has no authorization surface; it runs in the browser on text the administrator chose. Who may commit the import is audited in the admin panel package (WAD-05).
