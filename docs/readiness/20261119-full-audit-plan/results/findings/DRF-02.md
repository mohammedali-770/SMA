# DRF-02 findings: app-hardening checklist record

Package file: `docs/readiness/20261111-app-hardening-checklist.md` (251 lines,
74,392 bytes). Read in full, line 1 to 251, in five consecutive ranges. The blob
recomputed from disk equals `ledger.tsv`. The file is **byte-identical** in the
current tree (50a2241; `diff` of the two copies is empty), so every defect in
the document itself is still present there. The package has no code units.
Lenses: PLAN.md 5.1 on every line and 5.8 (documents). The claims register is in
`results/notes/claims/DRF-02.md`; cross-references are in
`results/notes/xref/DRF-02.md`.

No critical or high findings. Nothing here exposes money, data or a secret.

Method. Each claim about code, schema, counts, versions, commit hashes, ledger
rows or sibling documents was checked against the pinned tree, against git
history in the read-only current worktree, and, for schema facts, on a clone of
`sma_chain_template` (clone `audit_drf_02_1`, dropped afterwards). One caution
about that template: it already holds the whole current chain (169 migrations,
seven newer than the pinned tree's 162), for example the tables
`loyalty_redemption_shortfalls` and `order_input_fingerprints`, which no pinned
migration creates. Three of the seven newer files redefine objects the record
names (`20261023…` redefines `set_order_number`, `20261024…` redefines
`place_customer_order`, `20261019…` redefines `admin_set_order_status`), so a
measurement on the clone describes the tip. Where that mattered the pinned
migration text was read as well: the 5 and 10 order limits are the column
defaults at `supabase/migrations/20261005…server_input_bounds.sql:391-392`, and
the Riyadh order-number year is stated at
`supabase/migrations/20261006…rls_initplan_live_board_order_year.sql:64`.
Claims about Production were not tested here;
they are marked for Phase 7 in the register.

Overall result. The record is unusually accurate about code. Of the claims that
could be reproduced, all but the items below held, including 213 vitest files,
27 function test files, 82 SQL suites, 36 jsdom files and 144 migrations at
`622a133`; the 20 and 15 foreign keys with no `NO ACTION`; 27 of 55 `orders`
columns readable by `authenticated`; the 5 and 10 order limits; the 7-case gate
log test; the web budget thresholds; ledger rows 105 to 121; and the seven
unapplied files at `607c805`. The defects are in the record's own bookkeeping.

### F-DRF-02-001 The record says it is never edited after merging; it has been edited eight times, and the docs index describes it as of 2026-11-12

- Severity: low
- Aspect: Documents (5.8 contradictions inside and between documents), truth of comments and names
- Where: `docs/readiness/20261111-app-hardening-checklist.md:9` (also `:3-5`, `:33-52`); `docs/README.md:127`; `docs/CONTRIBUTING.md:30`, `:72`
- Effective: yes
- Fixed since the pinned commit: no. The record is byte-identical at `docs/readiness/20261111-app-hardening-checklist.md:9` in 50a2241, and `docs/README.md:127` is identical there.
- What is wrong: Line 9 states "This record is dated evidence and is not edited after it merges ([CONTRIBUTING](../CONTRIBUTING.md))." CONTRIBUTING.md:30 lists `docs/readiness/` as "dated review evidence, immutable". The file was created by #455 and changed by eight later pull requests (#460, #463, #464, #465, #466, #482, #484, #486), the last on 2026-11-18, and it now carries three stacked layers of "Updated" and "Re-read" text, including content that cites commit `5c78d17` (line 48) although line 5 says the re-read was made at `902cd1a`. CONTRIBUTING.md:72 tells authors to "delete the old description rather than layering a correction on top". The docs index describes the record as showing the action list "as it stood on 2026-11-12" (`docs/README.md:127`), which is not what the file holds, and the filename and README title say 11-12 while the substance runs to 2026-11-18.
- Evidence: line 9 quoted above. `docs/README.md:127`: "App-hardening checklist, 11–12 Nov 2026 ... with the prioritized action list as it stood on 2026-11-12". `git log --oneline --follow -- docs/readiness/20261111-app-hardening-checklist.md` in the current worktree lists nine commits: `b7e803f` (#455, the creation) then `6a08c8d` (#460), `522cf5d` (#463), `174097e` (#464), `b17ee00` (#465), `e8059cb` (#466), `2463db8` (#482), `e7cf6bd` (#484), `178b911` (#486). Positive control for the method: the same command lists the creation commit, so it reaches the file's first commit.
- How to reproduce or confirm: run the `git log` command above in any worktree, then read `docs/CONTRIBUTING.md:30` and `docs/README.md:127`.
- Impact: A reader who trusts "not edited after it merges" or the index line will take 2026-11-18 state as 2026-11-12 state, or the reverse. Nothing unsafe follows; the cost is a record that cannot be cited as a fixed point in time, which is its stated purpose.
- Confidence: confirmed (both quotations and the commit list are in the repository).
- Suggested fix: either state at line 9 that this record is amended in place and list the amendment dates, or freeze it and move the 2026-11-13 and 2026-11-18 re-reads into a new dated record; correct the README index line either way.
- Live step implied: none.

### F-DRF-02-002 Two cross-references point to the wrong section

- Severity: low
- Aspect: Documents (5.8 every internal reference resolves), runbooks
- Where: `docs/readiness/20261111-app-hardening-checklist.md:88` (action 6) and `:248` (Related)
- Effective: yes
- Fixed since the pinned commit: no. Both lines are unchanged at the same lines in 50a2241.
- What is wrong: (a) Action 6 reads "Merge #454, then apply `20261007…`, then deploy `push-dispatch`, then `staff-accounts` (`OWNER_ACTIONS.md` §50, added by #454)". In `OWNER_ACTIONS.md` section 50 is "Loyalty totals in the console — merge, apply, then merge #456" (`docs/OWNER_ACTIONS.md:5104`). The audit-trail steps are section 51 (`docs/OWNER_ACTIONS.md:5147`). At the record's creation (`b7e803f`) `OWNER_ACTIONS.md` stopped at section 49, so the "§50, added by #454" was a forward reference that later numbering made wrong. (b) Line 248 says "`MIGRATIONS.md`: §51 and §53–§58 for the files named here". The record also names `20261007…` (audit trail, section 60, `docs/MIGRATIONS.md:8401`), `20261008…` (loyalty stats, section 59, `:8299`), `20261011…` (section 63, `:8722`) and `20261016…` (section 68, `:9680`), none of which is in the cited range. Sections 53 to 58 do cover the other files named.
- Evidence: `grep -nE '^## (50|51)\.' docs/OWNER_ACTIONS.md` prints `5104:## 50. Loyalty totals in the console — merge, apply, then merge #456` and `5147:## 51. Audit trail — one apply, then two deploys, in that order`. `grep -nE '^## (59|60|63|68)\.' docs/MIGRATIONS.md` prints the four headings above. The same greps in the current tree give the same sections at lines 5220, 5263, 8372, 8474, 8795 and 9753.
- How to reproduce or confirm: the two greps above, then read line 88 and line 248.
- Impact: An operator following action 6 for the audit-trail apply and deploys lands on the loyalty-totals runbook, whose steps are already done. The apply and both deploys are owner-approved actions, so the real risk is delay or confusion, not a wrong write.
- Confidence: confirmed.
- Suggested fix: change `§50` to `§51` at line 88, and widen the Related list to §51 and §53 to §68 (or name the sections per file).
- Live step implied: none.

### F-DRF-02-003 D04 says no connection string is in the tree; the console source holds a credential-shaped one

- Severity: low
- Aspect: Documents (5.8 claims about code), data, dead code
- Where: `docs/readiness/20261111-app-hardening-checklist.md:156` (D04); `src/components/DatabasePlayground.tsx:42`; `src/App.tsx:23-24`, `:117`, `:127`
- Effective: yes
- Fixed since the pinned commit: no. In 50a2241 the literal is still at `src/components/DatabasePlayground.tsx:42`, imported at `src/App.tsx:25-26` and rendered at `:170` behind the same `import.meta.env.DEV` gate (`:160`).
- What is wrong: D04 is marked Not applicable on the evidence "No driver, pool or connection string in the tree". `src/components/DatabasePlayground.tsx:42` contains the text `Connected Schema: postgresql://postgres:spicymeal-db@localhost:5432/main`, a full connection string with a password-shaped token, inside a panel titled "SUPABASE DATABASE CONSOLE (EMULATED)". It is a leftover of the prototype emulator that CLAUDE.md section 14 says must not be described as current. The panel is only rendered when `isAdmin && import.meta.env.DEV` (`src/App.tsx:117`), but it is imported with `lazy(() => import(...))` at the top of the module, so the production build still emits it as a separate chunk.
- Evidence: `grep -rn "spicymeal-db" --exclude-dir=node_modules --exclude-dir=.git .` finds exactly one hit outside the audit plan, the line above, so the value is not used anywhere else and is not a live credential. A search that finds nothing proves nothing, so the connection-string search was first checked on a known positive: it returned this literal, and the driver search for `from 'pg'`, `npm:postgres` and `deno.land/x/postgres` returned nothing. Build evidence from a sibling worktree outside the pinned tree (`.../wt/checklist/dist/assets/DatabasePlayground-*.js`, 10,113 bytes, built from a different commit): `grep -o 'postgresql://postgres:[a-z-]*@localhost:5432/main'` prints the literal. I did not build the pinned tree, because a build writes outside `results/`.
- How to reproduce or confirm: the grep above; to confirm the shipped chunk, run `npm run build` in a scratch copy and `grep -rl spicymeal-db dist`.
- Impact: Small. Secret scanners will flag the literal, a reader of D04 is told something false, and a dead prototype panel keeps shipping. No real credential is exposed (`localhost`, a placeholder password).
- Confidence: confirmed that the literal exists and that D04's sentence is false as written; likely that the production bundle carries the chunk (unknown for the deployed one until Phase 7 fetches it).
- Suggested fix: delete the dev-only panel or replace the literal with text that is not credential-shaped; reword D04 to "no driver or pool; no real connection string".
- Live step implied: none for the document; removing the panel is a console change that Vercel deploys on merge (CLAUDE.md section 13).

### F-DRF-02-004 A CLAUDE.md size is attributed to a commit it does not describe

- Severity: low
- Aspect: Documents (5.8 counts and hashes), correctness
- Where: `docs/readiness/20261111-app-hardening-checklist.md:141` (A02 row); `:125` (decisions table)
- Effective: yes
- Fixed since the pinned commit: no (lines unchanged in 50a2241).
- What is wrong: The A02 row says "CLAUDE.md is 184,259 B and 2,218 lines on `902cd1a`". At `902cd1a` the file is 185,132 bytes and 2,231 lines. The figures 184,259 and 2,218 belong to the commit before it, `12e137c`. The other two sizes the record gives hold exactly: 149,883 B at `622a133` and 160,950 B and 1,942 lines at `607c805`. The 79 percent share for section 8 at `622a133` also holds (119,061 of 149,883 bytes, 79.4 percent).
- Evidence: `git show 902cd1a:CLAUDE.md | wc -lc` prints `2231 185132`; `git show 12e137c:CLAUDE.md | wc -lc` prints `2218 184259`; `git show 622a133:CLAUDE.md | wc -lc` prints `1803 149883`; `git show 607c805:CLAUDE.md | wc -lc` prints `1942 160950`. Commit `902cd1a` ("Refund retries back off ... (#481)") touched CLAUDE.md after `12e137c`, which explains the 873-byte gap.
- How to reproduce or confirm: the four `git show` commands above (in the current worktree, read-only).
- Impact: The figures feed an owner decision (trim section 8). The error is under half a percent, so the decision does not move; it is a small, checkable inaccuracy in a record that presents itself as evidence.
- Confidence: confirmed.
- Suggested fix: cite `12e137c` for those two numbers, or quote the `902cd1a` figures.
- Live step implied: none.

### F-DRF-02-005 The "Remaining" list is introduced as what is still open, but omits items the record's own rows keep open

- Severity: low
- Aspect: Documents (5.8 contradictions inside one document), runbooks
- Where: `docs/readiness/20261111-app-hardening-checklist.md:61-77` against `:102`, `:117-132`, `:148`, `:173`, `:204`
- Effective: yes
- Fixed since the pinned commit: no (unchanged in 50a2241).
- What is wrong: Line 63 says "This is what is still open, in priority order." Three omissions follow from the record itself. (a) Row 15's Closes column (`:70`) lists D05, P03, P08, P10, R02, S04 and R07; action 15's own row (`:102`) also closes `P05#2 (native)`, and P06's Remaining cell (`:163`) says "Native gets the props with action 15". (b) Row 23's Closes column (`:75`) lists A02, D02, S02, S07, S09, P03, O01 and O03, but the decisions table (`:117-132`) also assigns D05#1(c), P10, P07#2, S01 and P12 (calibration) to action 23. (c) S05's Remaining cell (`:148`) says "Actions 21 and 22" and line 204 says "A full S05 review is still owed", and R03's cell (`:173`) says the refund worker must be assessed after Moyasar go-live; action 22 is excluded from the list on purpose (`:63`), but the S05 review and the refund-worker assessment appear in no list at all.
- Evidence: lines quoted above. Row 21 of the Remaining table (`:74`) names S05 with action 21 only.
- How to reproduce or confirm: read `:61-77` beside `:102`, `:117-132`, `:148`, `:163`, `:173` and `:204`.
- Impact: Someone using the table as the owner's queue would not see that a native build also closes P05, that several decisions are still theirs, or that a payment-return and refund-worker review is owed. The first two are low stakes; the third concerns the money path and is disclosed only inside rows and a note.
- Confidence: confirmed.
- Suggested fix: derive the Remaining table from the Closes and Remaining columns mechanically, and add one line naming the parked action 22 items it leaves out.
- Live step implied: none.

### F-DRF-02-006 The status rule is not applied evenly, so the headline counts overstate closure

- Severity: low
- Aspect: Documents (5.8 claims about state), correctness of counts
- Where: `docs/readiness/20261111-app-hardening-checklist.md:16`, `:25-31`; rows P06 (`:163`), R03 (`:173`), P12 (`:169`), R06 (`:176`) and action 14 (`:101`)
- Effective: yes
- Fixed since the pinned commit: no (unchanged in 50a2241).
- What is wrong: The status rule at `:16` says "Fixed and verified" means every gap is closed by a merged pull request "and any live step the fix needs to take effect is done", and `:18` says "Blocked" means the fix is merged but a live step (here, an EAS build for the native app) is pending. Four rows sit outside that rule. (1) P06 is "Fixed and verified" but its Remaining cell says "Native gets the props with action 15"; P08, P10, D05 and R02 are "Blocked" for exactly that condition (`:165`, `:167`, `:157`, `:172`). (2) R03 is "Fixed and verified" while its own Remaining cell leaves the refund worker unassessed ("assess it then"), and its evidence says "Both webhooks: HMAC with a constant-time compare" without naming them. The pinned tree has `payment-webhook` (authenticated by a `secret_token` in the body, `supabase/config.toml:25-29`), `lazywait-webhook` (HMAC), `whatsapp-webhook`, and the Auth hook, so the two cannot be identified and the sentence cannot be checked. (3) P12 is "Fixed and verified" with "Unresolved slow step: the 1 MB entry bundle" and an owner decision still pending (`:132`). (4) Action 14's closing evidence includes an order placed 00:00 to 02:59 Riyadh time on 1 January carrying the new year (`:101`), which cannot exist before 2027-01-01, while R06 is counted closed on a synthetic check.
- Evidence: lines quoted. The summary counts themselves are arithmetically consistent: a script over the evidence table gives Verified 4, Fixed and verified 12, Failing 0, Blocked 23, Not applicable 4, 43 IDs, every ID in exactly one group and each group matching the table (`results/notes/claims/DRF-02.md`, row 4).
- How to reproduce or confirm: read the rows named; the count check is a ten-line script over `:138-182`.
- Impact: The summary table is the number the owner reads. Moving P06 to Blocked and noting R03's unassessed scope would make it 11 / 24 on the record's own rule. The risk is a false sense that background jobs and webhooks are cleared, in a repository where refunds and payment webhooks are the live money path.
- Confidence: confirmed for P06 (the rule and the cell are both quoted); likely for R03 (depends on which webhooks the assessment meant, which the text does not say); R06 and P12 are judgement calls and are listed so the owner can decide.
- Suggested fix: apply the Blocked rule to P06; add "payment webhook and refund worker not assessed" to R03's status line; name the two webhooks.
- Live step implied: none.

### F-DRF-02-007 Two S04 statements were exact at assessment and are no longer, and one is looser than it reads

- Severity: info
- Aspect: Documents (5.8 claims about code), truth of comments
- Where: `docs/readiness/20261111-app-hardening-checklist.md:147` (S04: "Only constant `EXECUTE` strings; one constant `.or()`")
- Effective: yes (as a statement about the pinned tree)
- Fixed since the pinned commit: no (unchanged in 50a2241).
- What is wrong: At `622a133`, the commit assessed, exactly one `.or(` call exists in application code (`apps/mobile/src/services/api.ts:349`). The Moyasar rewrite (#446, which the record says it did not assess, `:204`) added six more, all passing the constant `NOT_A_DUPLICATE_FILTER` (`supabase/functions/_shared/moyasar.ts:1041`), so the pinned tree has seven `.or(` calls, still constant and not user-controlled. "Only constant `EXECUTE` strings" is also looser than it reads: the migrations contain `execute format(... %I ...)` with interpolated identifiers (for example `supabase/migrations/20260801…checkout_session_address_fk_set_null.sql:195-198`), all in one-time `DO` blocks and fed from catalog reads or literal arrays, none from user input.
- Evidence: `git grep -nE "\.or\(" 622a133 -- src apps/mobile/src supabase/functions` (excluding tests) prints one line; `grep -rnE "\.or\(" src apps/mobile/src supabase/functions --include=*.ts --include=*.tsx` on the pinned tree, excluding tests, prints seven. The `execute` lines were listed with `grep -nE "^\s*(execute|EXECUTE)\b" supabase/migrations/*.sql`; the two quoted function bodies were read.
- How to reproduce or confirm: the two greps above.
- Impact: None for safety; no injection path exists in any of them. It matters only because the record's S04 verdict ("no raw-HTML sink", validated inputs) is read as a standing claim.
- Confidence: confirmed.
- Suggested fix: date the S04 statement ("at `622a133`") or reword it to "no dynamic SQL built from request data".
- Live step implied: none.
