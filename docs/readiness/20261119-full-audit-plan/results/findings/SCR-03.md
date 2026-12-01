# SCR-03 findings: repository scripts

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`): `scripts/format-check.mjs`
(1-215), `scripts/generate-vapid-keys.mjs` (1-50), `scripts/lib/png.mjs`
(1-204), `scripts/sync-design-system.mjs` (1-99),
`scripts/test-phone-allowlist.json` (1-170, 171-333), `scripts/web-budget.mjs`
(1-182).

Method. Lenses §5.1 on every line and §5.7. Executed locally only: `node
scripts/format-check.mjs --all`; `sync-design-system.mjs --check` on the tree
and on a scratch copy with a planted extra module and orphan mirror;
`npm run logo:check` and `npm run play-screenshots:check` (both pass, nothing
written); the PNG codec against an independently written filter encoder and on
all 23 tracked PNGs; the phone checker's own regex re-run over every tracked
file to compare against each entry's `used_in`; `web-budget.mjs` through a real
path, a symlinked absolute path and a symlinked working directory; Prettier
`--check --ignore-unknown` on a misformatted `.md` and `.ts` in a scratch
directory holding a copy of `.prettierignore`; `vitest run` of
`src/lib/webBudget.test.ts` and `supabase/functions/_shared/adminPushWiring.test.ts`
(37 passed). `git status` showed only `results/` changes afterwards. No
database was needed and nothing live was touched.

No critical or high findings.

### F-SCR-03-001 The compression gate passed a compressed file that was diluted with new short lines, not reformatted

- Severity: medium
- Aspect: CI gate, truth of comments, review integrity
- Where: `scripts/format-check.mjs:56`, `:122-128`, `:161-166`, and the claim at `:51-54`; the file that passed is `apps/mobile/src/features/order/LaunchOrderTypeModal.tsx:34-35`
- Effective: yes (runs in `.github/workflows/design-system.yml:140-143` on every pull request; `design-system` is a required context per CLAUDE.md §12)
- What is wrong: rule 2 is "rounded mean bytes per line > 100" over the whole file. A compressed file passes once enough short lines are added around it. `LaunchOrderTypeModal.tsx` is listed `compressed` in `ledger.tsv`; lines 34-35 are 513 and 939 characters with no whitespace (`const useStyles=makeStyles((colors)=>({backdrop:{flex:1,alignItems:'center' as const,...`). Its mean was 122.7 before #451 (would fail) and 100.4 after (`Math.round` gives 100, `100 > 100` is false), because #451 added an 8-line multi-line `<Image ...>` and a comment while leaving lines 34-35 untouched. The header claim "every compressed file sits at 122 or above and every hand-written one at 99 or below, so 100 separates them" no longer holds: this compressed file sits at 100. There is no unit test for the script, so neither the boundary nor the dilution case is exercised.
- Evidence: `git show 607c805^:…LaunchOrderTypeModal.tsx` 3313 B / 27 lines = 122.70; `git show 607c805:…` 3514 B / 35 lines = 100.40; `awk 'length>300'` on the current file prints line 34 (len 513) and line 35 (len 939). `node scripts/format-check.mjs --all` flags six files and not this one.
- How to reproduce or confirm: in the pinned checkout run `node scripts/format-check.mjs --all` and note the file is absent; compute size/lines for the two revisions above.
- Impact: future edits to the compressed lines diff as whole-line rewrites, which is the defect the gate exists to stop (header lines 9-14). Reviewers relying on a green `design-system` check believe no compressed source was touched. Cosmetic to customers.
- Confidence: confirmed (measured on both revisions and on the current tree).
- Suggested fix: measure the longest line, or the share of lines over a length, rather than the file mean, and compare without rounding; add a test with a diluted compressed fixture.
- Live step implied: none.

### F-SCR-03-002 The web budget exits 0 without measuring anything when run through a symlinked absolute path

- Severity: low
- Aspect: CI gate, failure visibility
- Where: `scripts/web-budget.mjs:161-182`
- Effective: unknown (the `npm run build` invocation `node scripts/web-budget.mjs dist` at `package.json:11` uses a relative path and is not affected; any absolute-path invocation through a symlink is)
- What is wrong: `const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;`. Node gives `import.meta.url` the real path of the main module but leaves `process.argv[1]` unresolved, so when the path passed to `node` crosses a symlink the comparison is false, the whole check is skipped, nothing is printed and the exit code is 0. The header promises "Fails the build when a shipped artifact grows past its threshold" and `measure` deliberately throws on missing inputs "because a budget over nothing passes for ever" (lines 91-92); this path passes over nothing silently. Same guard and same defect as F-SCR-01-001 in `scripts/bundle-forbidden-libs.mjs:191`; `scripts/check-immutable-asset-names.mjs:67` carries it too (other package).
- Evidence: with `dist` set to a nonexistent directory: real absolute path prints `::error::web budget: expected exactly one /app entry bundle, found 0`, exit 1; `node <symlink>/scripts/web-budget.mjs /nonexistent-dist` prints nothing, exit 0; `cd <symlink> && node scripts/web-budget.mjs /nonexistent-dist`, exit 1 (getcwd resolves the link).
- How to reproduce or confirm: `ln -s <checkout> L; node L/scripts/web-budget.mjs /nope; echo $?`.
- Impact: a regression past the budget could ship without a red build in a build environment that invokes the script by an absolute symlinked path. Not reachable from the current `package.json` invocation as measured.
- Confidence: confirmed for the mechanism; unknown whether any real build invokes it that way.
- Suggested fix: compare `realpathSync(process.argv[1])` with `fileURLToPath(import.meta.url)`, shared with the two sibling scripts.
- Live step implied: none.

### F-SCR-03-003 `sync-design-system.mjs --check` cannot see a canonical module missing from its list or an orphan mirror

- Severity: low
- Aspect: CI gate, dead and duplicate code
- Where: `scripts/sync-design-system.mjs:24`, `:57-83`; claim at `:14-15` ("so a hand-edited mirror cannot reach the default branch")
- Effective: yes (`design-system:check`, `.github/workflows/design-system.yml:107`)
- What is wrong: both modes iterate only the hard-coded `MODULES = ['tokens.ts', 'money.ts', 'buttonState.ts', 'fieldState.ts']`. A new file added to `design-system/` without editing the list is never mirrored and never reported; a file left in either `generated/` directory after a module is removed or renamed, or a hand-written file placed there, is never compared. The second case is a hand-edited file inside a mirror directory reaching the default branch, which the header says cannot happen.
- Evidence: scratch copy of the script and the three directories, then `echo "export const x=1;" > design-system/newModule.ts` and `echo stale > src/design-system/generated/oldModule.ts`; `node scripts/sync-design-system.mjs --check` printed `design-system: 4 module(s) in sync across 2 app(s).` and exited 0. On the pinned tree all three directories hold exactly the four listed files, so nothing is drifted today.
- How to reproduce or confirm: as above, in a scratch copy.
- Impact: a design token module could exist on one app only, or an orphan "generated" file could be imported and edited by hand, with the check green. No current instance.
- Confidence: confirmed (mechanism); no current instance.
- Suggested fix: derive the module list from `readdirSync(design-system)` and fail on any file in a `generated/` directory that has no source.
- Live step implied: none.

### F-SCR-03-004 One allowlisted "invented" number is realistic-shaped and doubles as a branch and a customer phone in fixtures

- Severity: low
- Aspect: personal data, truth of claims
- Where: `scripts/test-phone-allowlist.json:329` (entry `+96655812****`, shortened here); used at `apps/mobile/src/dev/fixtureData.ts:43` (`FIXTURE_BRANCH.phone`) and `:253` (`FIXTURE_PROFILE.phoneNumber`)
- Effective: yes (the file is tracked in a repository the checker header describes as public)
- What is wrong: the allowlist says "Every entry must be INVENTED" (line 4). Every other entry is visibly patterned (`5000000nn`, `55500000n`, `5123456nn`, `5412345nn`, `5512345nn`, `5099999nn`, …). This one is an arbitrary-looking nine-digit national number with no pattern. `scripts/check-test-phone-numbers.mjs:9-16` records that the earlier leak "arrived as a realistic-looking fixture", because "a plausible number is indistinguishable from an invented one". Nothing in the tree records why this entry was judged invented.
- Evidence: the entry text at line 329 and its two uses above; the pattern comparison across all 67 entries.
- How to reproduce or confirm: the owner confirms whether the number belongs to a real person or business (for example by checking it against the branch phone list kept outside the repository). It cannot be settled from the tree.
- Impact: if real, a third party's number is published, and screenshots taken with the fixture provider show it as both a branch and a customer phone. If invented, none.
- Confidence: suspected; settled by the owner's confirmation.
- Suggested fix: replace with a patterned number already on the list (or a new obviously invented one) and drop the entry.
- Live step implied: an owner decision on whether the number is real; no deploy.

### F-SCR-03-005 `used_in` lists are unchecked and stale for 10 of the 67 entries

- Severity: low
- Aspect: truth of comments and names, tests
- Where: `scripts/test-phone-allowlist.json` (every `used_in`); consumer `scripts/check-test-phone-numbers.mjs:72` reads only `e.number`
- Effective: yes
- What is wrong: the checker's failure message asks for "a note saying where it is used" (`check-test-phone-numbers.mjs:110`), and the entries record that in `used_in`, but nothing verifies it. Re-running the checker's own `PHONE` regex and `canonical()` over all tracked files shows 10 entries whose number appears in files their `used_in` omits (for example the `5000000nn` entry is also in `src/lib/mappers.test.ts`, `supabase/functions/_shared/accountDeletion.test.ts` and five more; the `5512345nn` entry is also in `src/lib/supportContact.ts` and five more). No entry lists a file that lacks its number, and every listed path exists. So the list under-states reach, which matters when someone asks "if this number were real, where would it have to be scrubbed?".
- Evidence: scratch script `allowcheck.mjs` (regex copied from `check-test-phone-numbers.mjs:60`) printed 10 mismatching entries, `entries 67 unique 67`, sorted true, no nonexistent paths; the real checker printed `phone allowlist: 1345 tracked file(s) scanned, 67 number(s) allowed, clean`.
- How to reproduce or confirm: run the same regex over `git ls-files` and compare per entry.
- Impact: the documentation of where each fixture number lives is wrong for 15% of entries; a scrub guided by it would miss files.
- Confidence: confirmed.
- Suggested fix: either have the checker fail when `used_in` disagrees with the scan, or drop `used_in` and generate it.
- Live step implied: none.

### F-SCR-03-006 The PNG codec header says it handles only colour type 6 and throws on anything else; it decodes and encodes type 2

- Severity: low
- Aspect: truth of comments and names
- Where: `scripts/lib/png.mjs:12-14` against `:37` (`(ct !== 6 && ct !== 2)`) and `:160-165`
- Effective: yes
- What is wrong: the header reads "It handles exactly the shape every image asset in this repository already is — 8-bit, colour type 6 (RGBA), non-interlaced — and throws on anything else rather than guessing." Since 2026-09-16 (per `:146-148`) `decodePng` accepts colour type 2 and widens it to opaque RGBA, and `encodePng` writes type 2; seven tracked PNGs are type 2 (the feature graphic, five screenshots, `public/icon-maskable-512.png`). The decoder also skips chunk CRC checks and ignores `tRNS`, so a type-2 image with a transparency key would be reported opaque and a corrupted file with an intact zlib stream decodes without error; `check-play-screenshots.mjs` relies on this decoder for its "no alpha" verdict.
- Evidence: the quoted lines; local run: flipping the last byte of an encoded PNG (IEND CRC) was accepted by `decodePng`; the 23 tracked PNGs decode as 16 type 6 and 7 type 2.
- How to reproduce or confirm: read the lines; decode a PNG with a damaged CRC.
- Impact: a reader trusts the header and assumes type-2 input throws; a store asset with a damaged chunk CRC could pass the local screenshot check and be refused on upload.
- Confidence: confirmed.
- Suggested fix: update the header to name both types and say that CRCs and ancillary chunks are not checked; optionally verify CRCs.
- Live step implied: none.

### F-SCR-03-007 Rule 1 does not hold new Markdown, migrations or SQL tests to Prettier, although the header and the audit plan say added files are

- Severity: info
- Aspect: truth of comments and claims, CI gate
- Where: `scripts/format-check.mjs:30-32` and `:146`; `.prettierignore` (lists `*.md`, `supabase/migrations/`, `supabase/tests/`); claim in `docs/readiness/20261119-full-audit-plan/PLAN.md` §0 row 11 and §2.2 ("Prettier on new `.md` files")
- Effective: yes
- What is wrong: rule 1 runs `npx prettier --check --ignore-unknown <added files>`, and Prettier honours `.prettierignore` for explicitly named files, so a new `.md` passes whatever its format. The script's own comment ("Rule 1 lets Prettier decide via --ignore-unknown", line 69) is accurate about the mechanism; the headline "A file ADDED on this branch must be Prettier-clean" and the plan's claim are not.
- Evidence: scratch directory with a copy of `.prettierignore`: `prettier --check --ignore-unknown bad.md` → "All matched files use Prettier code style!", exit 0; the same on `bad.ts` → exit 1.
- How to reproduce or confirm: as above.
- Impact: none on product; audit results formatted by hand will not be caught by this gate, so the plan's instruction to run Prettier on them is the only control.
- Confidence: confirmed.
- Suggested fix: reword the header to name the exemptions; correct the plan's §0/§2.2 wording.
- Live step implied: none.

### F-SCR-03-008 "Mean line length" is bytes per line, reported as characters

- Severity: info
- Aspect: truth of names, inputs (Arabic text)
- Where: `scripts/format-check.mjs:122-128` (`statSync(...).size / count`), message at `:170` and `:172` ("chars/line")
- Effective: yes
- What is wrong: the measure is UTF-8 bytes, so each Arabic character counts two. Files with Arabic copy are scored higher than their character length. Measured on the tree: `ConfirmationHero.tsx` 95 bytes vs 90 characters, `LaunchOrderTypeModal.tsx` 100 vs 98; no file currently crosses 100 because of it.
- Evidence: scratch script `mll.mjs` comparing `statSync().size` and `[...text].length` per line count.
- How to reproduce or confirm: as above.
- Impact: an Arabic-heavy hand-written file could be flagged as compressed; small.
- Confidence: confirmed.
- Suggested fix: count characters, or say "bytes".
- Live step implied: none.
