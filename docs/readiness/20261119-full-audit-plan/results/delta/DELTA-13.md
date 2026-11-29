# DELTA-13 findings

Slice: six files changed between fe53628 and 6220ee3 under the staff console: the branch-sales card and its copy, the item tile, the ops string table, and the ops language hook with its test. Method: every diff read in full, then each file read around its hunks (whole file when under 400 lines), the callers read (`src/App.tsx:30-66`, `src/components/AppearanceToggle.tsx:15-24`), the new test file run on a scratch copy, and two mutations tried on scratch copies outside the tree (since removed).

### F-DELTA-13-001 The console shell re-reads storage on every render, so after another tab changes the language it can disagree with the console it follows

- Severity: low
- Aspect: correctness; state consistency (lens 5.1 items 1, 5)
- Where: `src/components/ops/useOpsLang.ts:124-127` (`const stored = readStored(fallback); const lang = chosen ?? stored;`), against `useOpsLang.ts:70` (the console's own state, read from storage only at mount) and `src/App.tsx:42`
- Effective: yes in the current tree
- What is wrong: `useOpsLang` reads storage once, in its `useState` initialiser, and nothing in it listens to the `storage` event. `useOpsLangFollower` reads storage on every render. If a second tab of the console toggles the language, the first tab's console keeps its old language, while the first tab's shell (header, loaders, error panel) takes the new one the next time `App` renders, which is often because it renders on every app-context change. The header comment of the follower says the shell "follows the surface it wraps"; here it follows storage instead. If the first tab had itself toggled earlier, `chosen` wins and the shell goes stale in the other direction.
- Evidence: `useOpsLang.ts:70` `const [lang, setLang] = useState<OpsLang>(() => readStored(fallback));`; `useOpsLang.ts:124` `const stored = readStored(fallback);`; `useOpsLang.ts:127` `const lang: OpsLang = chosen ?? stored;`. A search for `addEventListener` in the file finds only the follower's custom-event listener at `:120`; the search was validated on that known positive. Scratch run on a copy of the two hooks (jsdom, vitest): shell and console mounted with fallback `ar`, then `localStorage.setItem('sm-ops-lang-v2', 'en')`, then both re-rendered: the assertion `shell.lang !== console.lang` passed (shell `en`, console `ar`).
- How to reproduce or confirm: open the staff console in two tabs signed in as a branch operator, toggle the language in tab two, then cause tab one to render (any order refresh); tab one shows an English header over an Arabic console. Not done in a browser here; the hook-level reproduction above is the evidence.
- Impact: a mixed-language screen on a shared device with two tabs open. Cosmetic and recoverable by reload. Before this delta the shell had no language of its own, so the mismatch is new.
- Confidence: confirmed at hook level; the browser sequence is likely.
- Suggested fix: direction only: make the follower trust only the page's own choice and the fallback, or make both hooks listen to the `storage` event so they move together.
- Live step implied: none (console deploy only).

### F-DELTA-13-002 No test pins that the language event is sent only after a choice, or that a malformed event is ignored

- Severity: low
- Aspect: tests (lens 5.1 item 10); the "persist a choice, never a default" rule
- Where: `src/components/ops/useOpsLang.test.ts:75-120` against `src/components/ops/useOpsLang.ts:78-80` and `:116-118`
- Effective: yes
- What is wrong: the file's own rule is that a default is never persisted. The delta applies the same rule to the new event by placing the dispatch after `if (!chosen.current) return;` (`useOpsLang.ts:78-80`), but none of the four new cases mounts a `useOpsLang` and a follower together and checks that the follower stays on its fallback until a toggle. Likewise `if (next === 'en' || next === 'ar')` (`:118`) has no case that sends a bad value.
- Evidence: mutant on a scratch copy: the dispatch moved above the guard (`window.dispatchEvent(...)` before `if (!chosen.current) return;`). Result: `Tests 11 passed (11)` for the shipped `useOpsLang.test.ts`, the same count as the unmutated run (11 of 11). With that mutant, merely mounting `useOpsLang('ar')` would make the follower treat `ar` as a choice, and it would then override the sign-in screen's `en` fallback for the shell.
- How to reproduce or confirm: copy the hook and test to a scratch folder, apply the mutation, run vitest.
- Impact: a later edit could reintroduce the old defect (a default treated as a choice) for the shell, and the suite would stay green.
- Confidence: confirmed (mutant survives).
- Suggested fix: direction only: add a case that mounts a follower and a `useOpsLang('ar')` with the follower's fallback `en` and expects `en` until a toggle; add a case that dispatches an event with an invalid `detail`.
- Live step implied: none.

## Earlier findings touched

- F-WAV-05-001 (branch sales and Avg ticket count cancelled and unpaid orders): partly fixed. The card now carries a caption saying so (`BranchSalesSection.tsx:141-143`, `statsCopy.ts:26`, `:57`), pinned by `StatsPanel.test.tsx:385-391`. The computation is unchanged (`admin_order_stats` still sums every status; the comment at `BranchSalesSection.tsx:141-142` says so), which is the relabel the finding offered as one fix.
- F-WAD-09-002 (tiles do not reconcile): partly fixed, same evidence; the figures still do not reconcile, they are now labelled.
- F-WAV-05-005 (constant "Realtime Sync" pill): not fixed; `BranchSalesSection.tsx:145` is unchanged.
- F-X14-001 (shell English-only): partly fixed within this slice. The strings exist in both languages (`opsStrings.ts:36-54`, `:281-297`) and a follower supplies the language (`useOpsLang.ts:112-137`, used at `App.tsx:42`). The wiring itself belongs to the `App.tsx` slice. The follower brings F-DELTA-13-001.
- F-X14-002 (Sign out unnamed): the string keys it needed are present; the button change is in `App.tsx` (other slice).
- F-X14-004 (status inks below AA): partly fixed for this file: `ItemTile.tsx:141` now uses `text-sky-ink`. Compiled with the project's Tailwind: `text-sky-ink` is emitted after `text-con-text`, so it wins over the default tone class.
- F-WOP-02-011 (item tile dead singular branch, chevron, image flag): not fixed; only the colour class changed. Lines `:140-144` still carry the dead ternary and the literal `›`.
- F-WLB-03 (comment on the callers of `applyDocumentLang`): not touched (the follower deliberately does not call it).

## Not verified

- Browser behaviour of the two-tab case in F-DELTA-13-001 (only the hook-level reproduction was run).
- Native-reader quality of the 17 new Arabic strings and of the Arabic sales-basis sentence; they were read, not reviewed by a native speaker.
- Whether `App.tsx` and `AppearanceToggle.tsx` use every new key correctly: those files belong to another slice; I only confirmed the keys are referenced (`AppearanceToggle.tsx:15-24`, `App.tsx:56`, `:229`).
- Live deployment state of the console; nothing live was read.
