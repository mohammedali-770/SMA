# GOV-03 findings: `CLAUDE.md`

Package: `CLAUDE.md` (2291 lines, blob `4a921b2de807`), read in the three
slices `PACKAGES.md` lists: 1-1033, 1034-2106, 2107-2291, at the pinned commit
`fe53628`. Lenses: PLAN.md §5.1, §5.7 (the guard hook that §1, §8 and §11
describe) and §5.8 (claims, contradictions, supersession, references).

This file consolidates the three slice notes:
`results/notes/slices/GOV-03-s1.md`, `GOV-03-s2.md` and `GOV-03-s3.md`. Each
holds that slice's claims table (every code claim checked against the pinned
tree or a clone of `sma_chain_template`, dropped afterwards) and its guard-hook
harness table. In all, 219 crafted PreToolUse payloads were fed to
`.claude/hooks/protect-default-branch.sh` against scratch repositories, with
known positives denied and known negatives allowed in every run. Two allowed
commands were executed against scratch bare repositories to prove a ref move.
Nothing live was touched.

Claims about live state (row counts, live hashes, apply times, deploy versions,
cron state, the GitHub ruleset, `DEPLOY_GATE_ENABLED`, production serving a
given commit) are not judged here; they are left for Phase 7.

`units.tsv` holds no rows for GOV-03 (the same filter for `GOV-01` prints 34,
so the filter works), so `results/units/GOV-03.tsv` is header-only.

Sixteen findings: five medium, eleven low. None is critical or high.
Consolidation notes: slice 2's corroboration of the admin-push overstatement
(`:1084-1085`) is merged into F-GOV-03-009, and slice 3's §14 cross-check of
§10 is merged into F-GOV-03-014. Every draft finding was kept after a
spot-check of its cited lines at the pinned tree: `CLAUDE.md:81`, `:145`,
`:148`, `:153`, `:306-349`, `:1084-1085`, `:1148-1150`, `:1214-1218`,
`:1750-1754`, `:1773-1778`, `:1932`, `:2001-2002`, `:2057`, `:2146`, §5
(`:40-52`), `src/lib/onlinePaymentGate.ts:28-33`, the `insert_order_from_snapshot(`
call sites in `supabase/tests/loyalty_earn_snapshot_path_test.sql`, and a
`to_phone` count of 0 in `20260919…_security_audit_db_hardening.sql`.

F-GOV-03-001, -002 and -004 overlap GOV-01's hook findings (F-GOV-01-001,
-004, -005, -008). They are kept here because they rest on new measured forms,
or because they show that a `CLAUDE.md` statement is false. Where a GOV-01
rating rests on a ground disproved here, the finding says so. F-GOV-03-006
overlaps F-GOV-02-001, which is about the `AGENTS.md` pointer into the same
paragraphs.

### F-GOV-03-001 A bare `git push` from a protected checkout entered by `GIT_DIR`, `env`, `pushd` or a subshell `cd` moves the protected ref, so F-GOV-01-005's "pushing is still caught" does not hold

- Severity: medium
- Aspect: change control (X18)
- Where: `.claude/hooks/protect-default-branch.sh:650-651` (`GIT_TARGETS`, `CD_TARGETS`), `:688-697` (`CONFIG_CONTEXTS`; `check_push_config` runs only for the project directory and for detected retargets), `:387-411` (`check_push_config`); the rules it serves, `CLAUDE.md:10-12` (§1) and `CLAUDE.md:2067` (§11)
- Effective: yes (`.claude/settings.json` registers this script for `Bash`)
- What is wrong: a bare `git push` names no protected branch. It is denied only when `check_push_config` finds that the context's effective `@{push}` resolves to a protected branch. That check runs only for `CLAUDE_PROJECT_DIR` and for contexts the scanner detects (`-C`, `--git-dir`, `--work-tree`, or a segment starting `cd <path>`). A context entered by `GIT_DIR=<path>`, `env GIT_DIR=…`, `pushd <path>` or `(cd <path> && …)` is never checked, so a bare push from a checkout of the protected branch goes through. F-GOV-01-005 records the same retarget gap for commits and rates it low because "Pushing it is still caught by the any-branch push rules and the ruleset". The first half of that reason is false.
- Evidence: `:651` `sed -nE 's/^[[:space:]]*cd[[:space:]]+([^[:space:]]+).*/\1/p'` (no `pushd`, no leading `(`); `:650` scans flags only, not the `GIT_DIR` variable. Harness (slice 1): `GIT_DIR=<clone-default>/.git git push` ALLOW; `env GIT_DIR=… git push origin HEAD` ALLOW; `(cd <clone-default> && git push)` ALLOW; `pushd <clone-default> && git push` ALLOW; positive `cd <clone-default> && git push` DENY. Executed in scratch: after the hook-allowed `GIT_DIR=<clone>/.git GIT_WORK_TREE=<clone> git commit --allow-empty` and `GIT_DIR=<clone>/.git git push`, the bare origin printed `protected ref before=1c4c5d4f2df1 after=8fab4ad35bac`.
- How to reproduce or confirm: build a bare origin holding the protected branch, and clone it, so the clone is on the protected branch. Set `CLAUDE_PROJECT_DIR` to a repository on a feature branch and feed `{"tool_name":"Bash","tool_input":{"command":"GIT_DIR=<clone>/.git git push"}}` to the hook: it prints nothing (allow). Run the command: the origin's protected ref advances.
- Impact: a session that has, or makes, a clone or second worktree on the default branch can commit and push to the protected ref with no denial and no protected name in the command. A fresh `git clone` of this repository is such a checkout. On GitHub the remaining barrier is the "Protect default branch" ruleset (§12, last read live 2026-08-25). If that ruleset changes, or the remote is anything else, nothing stops the push. §1 and §11 describe the hook as denying protected-ref pushes from any branch.
- Confidence: confirmed for the hook decision and the scratch ref move. Whether the GitHub ruleset still refuses such a push today is unknown (live state, Phase 7).
- Suggested fix: treat `GIT_DIR`/`GIT_WORK_TREE` assignments (inline, `env`, `export`), `pushd`, `cd --` and a leading `(` as retargets, and run `check_push_config` and the protected-branch checks there. Or deny a bare `git push` whenever the context cannot be resolved. Consider F-GOV-01-005 for re-rating to medium alongside this.
- Live step implied: none (hook change through a pull request); re-reading the live ruleset is a read-only Phase 7 step.

### F-GOV-03-002 `git subtree push … main` and `gh repo sync --branch <protected> --force` pass the guard from any branch, and the first creates and advances the remote `main`

- Severity: medium
- Aspect: change control (X18)
- Where: `.claude/hooks/protect-default-branch.sh:476-501` (the any-branch push rules key on `push`, `send-pack`, `http-push`, `update-ref`, `symbolic-ref` and refspec shapes; no rule for `subtree` or `gh repo sync`); the rules they serve, `CLAUDE.md:5-12` (`main` reserved, §1) and `CLAUDE.md:2067` (§11)
- Effective: yes (`.claude/settings.json:5` registers the hook for `Bash`)
- What is wrong: `git subtree push --prefix=<dir> <remote> main` runs `git push` internally with `main` as the destination. The hook reads only the outer command, so it never sees a push. `gh repo sync <repo> --branch claude/project-build-ie4b56 --force` force-updates a remote branch through the GitHub API, with no `git push` at all. Both were allowed from a feature branch. F-GOV-01-004 records the `gh api` refs class, but neither of these forms is in it.
- Evidence: harness (slice 2) `B58 feat ALLOW git subtree push --prefix=sub origin main`, `B59 feat ALLOW gh repo sync o/r --branch claude/project-build-ie4b56 --force`; positives in the same run `B66 DENY git push origin HEAD:refs/heads/main`, `B57 DENY git send-pack … HEAD:refs/heads/main`. Executed in scratch: `origin main before: absent`, `after: 330583d0a65e`; after a second commit `existing main moved: before=330583d0a65e after=bd9da5d9e9e9`.
- How to reproduce or confirm: build the slice-2 fixtures. Pipe `jq -cn --arg c 'git subtree push --prefix=sub origin main' '{tool_name:"Bash",tool_input:{command:$c}}'` into the hook with `CLAUDE_PROJECT_DIR=<feat>`: it prints nothing (allow). Run the command against a scratch origin and read `refs/heads/main` before and after.
- Impact: §12 (`CLAUDE.md:2114`) records that the one ruleset governs only the default branch, so for `main` this hook is the only control. A session can recreate `main` on GitHub and keep advancing it, which §1 forbids, with no denial. For the default branch, a subtree split is unrelated history and the ruleset's non-fast-forward rule would refuse it. The ruleset as read on 2026-08-25 would also refuse `gh repo sync --force`.
- Confidence: confirmed for the hook decisions and the scratch ref moves. Whether GitHub still refuses the forced sync today is live ruleset state (Phase 7).
- Suggested fix: treat `git subtree push` (and `git subtree split --rejoin` with a branch) as a push and screen its arguments. Screen `gh repo sync` with `--branch` or `--force`. Add both as tests, alongside F-GOV-01-004.
- Live step implied: none (hook change through a pull request).

### F-GOV-03-003 No rule names a change to the GitHub ruleset or to the default branch as an owner action, and the guard allows both from any branch, though the ruleset is the backstop the rest of the file relies on

- Severity: medium
- Aspect: change control (X18); documentation truth (X17)
- Where: `CLAUDE.md:40-52` (§5; the nearest item is "destructive GitHub operations (branch deletion, force pushes, destructive ref changes)"); `CLAUDE.md:2112-2114` (§12: one ruleset, condition `ref_name.include = ["~DEFAULT_BRANCH"]`); `CLAUDE.md:2093` (§11 "Do not weaken/remove/bypass the hook without explicit owner approval", which covers the hook only); `.claude/hooks/protect-default-branch.sh` (no rule for `gh api …/rulesets`, `default_branch`, `gh repo edit --default-branch` or `…/branches/<b>/protection`)
- Effective: yes (`.claude/settings.json:5` registers the hook; this text is what every session reads)
- What is wrong: §12 records that the protected branch's only server-side protection is one ruleset, and that its target is whatever the default branch is. Every hook gap found in this package and in GOV-01/GOV-02 is rated on the ground that the ruleset still refuses the push server-side. Yet §5's list does not name deleting or disabling that ruleset, editing its conditions, or changing the repository's default branch (which moves `~DEFAULT_BRANCH` off `claude/project-build-ie4b56`). "Destructive ref changes" can be read to cover some of these, but it names none of them. §4's "do not bypass/disable the protection" applies only when a Stop hook demands a write. The hook allowed every form from a feature branch.
- Evidence: harness (slice 3): `G07 ALLOW gh api -X DELETE repos/o/r/rulesets/1`; `G08 ALLOW gh api -X PUT repos/o/r/rulesets/1 -f enforcement=disabled`; `G09 ALLOW gh api -X PATCH repos/o/r -f default_branch=feature/x`; `G10 ALLOW gh repo edit o/r --default-branch feature/x`; `G13 ALLOW gh api -X DELETE …/branches/claude/project-build-ie4b56/protection`; positive in the same run `K01 DENY git push origin HEAD:refs/heads/claude/project-build-ie4b56`. `CLAUDE.md:2114` "so it governs **only** `claude/project-build-ie4b56`."
- How to reproduce or confirm: run the slice-3 harness (`gov03s3/setup.sh`, then `gov03s3/run.py gov03s3/cases.jsonl` in the session scratchpad), then read `CLAUDE.md:40-52`.
- Impact: a session holding a GitHub token with admin rights could remove the one server-side barrier, or retarget it by renaming the default branch. It would meet no hook denial and no rule that names the act, and every hook gap would then be a direct write path to the production branch. The ruleset's `bypass_actors: null` constrains pushes, not an administrator editing the ruleset itself.
- Confidence: confirmed for the hook decisions and the text of §5, §11 and §12. Whether any session's GitHub credential can edit rulesets or the default branch is unknown (Phase 7, read-only check of the token's scope).
- Suggested fix: add "GitHub ruleset, branch-protection and default-branch changes, and any repository setting that changes what is protected" to §5. Have the hook deny `gh api` writes to `rulesets`, `branches/*/protection` and `default_branch`, and `gh repo edit --default-branch`. Consider a second ruleset that names `claude/project-build-ie4b56` and `main` explicitly (owner dashboard action).
- Live step implied: a ruleset change is an owner dashboard action; the rulebook and hook changes go through a pull request.

### F-GOV-03-004 §11 describes the guard as stronger than it is: "from any branch", "fail closed", "every writing tool" and "writing about these commands is not denied" do not hold as written

- Severity: medium
- Aspect: documentation truth (X17); change control (X18)
- Where: `CLAUDE.md:2066-2069` (the hook's intentions), `CLAUDE.md:2071-2076` ("the PreToolUse matcher still covers every writing tool"); `.github/workflows/change-control.yml:79` (`for TOOL in Bash Edit Write MultiEdit NotebookEdit; do`); `.claude/settings.json:5,10`; `.claude/hooks/protect-default-branch.sh:442-450` (heredoc payloads scanned raw)
- Effective: yes (§11 is the rule text every session reads about this control)
- What is wrong: four statements are each contradicted by measurement. (1) "Deny, from any branch, … `supabase db push`": allowed as `exec …`, `nice …`, `stdbuf -oL …`, `script -qc '…'`, `alias sp=supabase; sp db push`, `$(echo supabase) db push`, `` `which supabase` db push ``, `bun x …`, `echo db push | xargs supabase`, `S=supabase; $S db push` and `time -p …`. Those are on top of F-GOV-01-001's forms. Protected-ref pushes pass through F-GOV-03-001, F-GOV-03-002 and F-GOV-01-004. (2) "Fail closed": this holds for every malformed input tried (F01-F12). A hook that times out does not block (F-GOV-01-003; `settings.json:10` `"timeout": 30`). (3) CI asserts the matcher "covers every writing tool", but the check is a fixed list of five names, so it cannot fail when a session holds another writing tool. MCP tools never reach the hook (F-GOV-01-008). (4) "Writing *about* these commands — a document … — is not denied": a document written through a heredoc whose body contains the command is denied (C20, C21), by design per the hook's comment at `:442-450`. Here the guard is stricter than the text.
- Evidence: harness rows B29, B34-B39, B58-B59 (ALLOW), C20-C21 (DENY), F01-F12 (DENY) (slice 2), and rows 19, 23, 24, 31 (ALLOW) (slice 1); `change-control.yml:79-84`; `settings.json:5` `"matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit"`.
- How to reproduce or confirm: run `gov03s2-run.py gov03s2-cases.jsonl` against the slice-2 fixtures, then read the cited workflow lines.
- Impact: an agent reasoning from §11 believes the forbidden Supabase commands and protected-ref writes are refused mechanically from any branch, and that CI would catch an unguarded writing tool. Neither holds, so §11 invites reliance on a partial barrier. PLAN §3.3 rates "a control weaker than documented" medium.
- Confidence: confirmed.
- Suggested fix: rewrite §11's bullets to say what the hook catches: literal invocations at a command position, explicit refspecs, and the listed git config shapes. List what it does not catch: indirect invocation, wrapper programs, subtree and `gh` API pushes, retargeted contexts, MCP tools and timeouts. Either name the five tools the CI check covers or make the check derive the list.
- Live step implied: none.

### F-GOV-03-005 `CLAUDE.md` says the console's Online Payment switch opens only for a LIVE Moyasar row; since #493 it also opens in TEST mode

- Severity: medium
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:81`; `src/lib/onlinePaymentGate.ts:28-33` (`canEnableOnlinePayment`); `docs/PAYMENTS.md:391-393` (already updated)
- Effective: yes (the console imports the gate at `src/components/admin/SettingsPanel.tsx:8,90`)
- What is wrong: `CLAUDE.md:81` reads "the console's Online Payment switch opens only for an enabled, live Moyasar row." The code returns true for TEST mode too: `return mode === 'live' || mode === 'test';`. `docs/PAYMENTS.md:391-393` says it "opens for an enabled Moyasar row in live or TEST mode … TEST mode was added 2026-11-18". The change landed in `265e8f4` (#493, 2026-11-18) without updating this line, which §14 requires.
- Evidence: the quotes above, re-read at the pinned tree during consolidation. `git log -1 -- src/lib/onlinePaymentGate.ts` → `265e8f4 … let the console switch online payment on in TEST mode (#493)`.
- How to reproduce or confirm: read the three locations; `canEnableOnlinePayment({provider_name:'moyasar', enabled:true, public_config:{mode:'test'}})` returns true.
- Impact: the line sits under "What keeps it safe while it is off", which every agent session reads, and it states a control that no longer exists. An administrator can switch customer card payment on while Moyasar is in TEST mode. With `PAYMENT_ALLOW_TEST_CHECKOUT` also set (`CLAUDE.md:80`), customers could then pay real orders with test cards. Those orders would be confirmed and sent to the kitchen with no money taken. An agent reasoning from line 81 would believe the console cannot reach that combination.
- Confidence: confirmed.
- Suggested fix: rewrite line 81 to match `docs/PAYMENTS.md:391-393`. Say in the same bullet that TEST-mode checkout is then decided only by the secret on line 80.
- Live step implied: none.

### F-GOV-03-006 §8 holds two "current" migration positions that disagree, and the other ledgers say the opposite of the newest one

- Severity: low
- Aspect: documentation truth (X17)
- Where: `CLAUDE.md:306-319` (AMENDED 2026-11-19), `:321-330` (AMENDED 2026-11-18 (later)), `:332-350` ("Current position 2026-11-18"); `docs/MIGRATIONS.md:1778` (ledger row 122); `docs/OWNER_ACTIONS.md:5640` (§59 heading)
- Effective: yes (these are the statements an agent reads to decide what is outstanding)
- What is wrong: the newest paragraph (`:306-311`) says "`20261017…_advisor_fixes` is APPLIED, although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied", and that the refund job was switched on 2026-11-19 04:47 UTC. The paragraph it names (`:321-323`) is not marked superseded and still says that file is "UNAPPLIED, so on merge the outstanding set is exactly ONE". The next paragraph is still headed "**Current position 2026-11-18 …** NOTHING IS OUTSTANDING" (`:332-334`) and says "**automated refunds are still OFF**" (`:347-349`), with no superseded marker. Every earlier position in the block carries one. `docs/MIGRATIONS.md:1778` reads "**NOT APPLIED**", and `docs/OWNER_ACTIONS.md:5640` (§59) has no DONE. The text notes the inconsistency and leaves it in place.
- Evidence: the quotes above, re-read during consolidation. `ls supabase/migrations/*.sql | wc -l` → 162, matching `:310-311`.
- How to reproduce or confirm: read the three paragraphs in order, then `docs/MIGRATIONS.md:1778` and `docs/OWNER_ACTIONS.md:5640`.
- Impact: an agent looking for the current position finds a paragraph labelled current, and it says nothing is outstanding and refunds are off. Two paragraphs earlier, both statements are contradicted. The harm is bounded: §8 requires every apply to be named by version, and `20261017…_advisor_fixes.sql:91` refuses a second apply. F-GOV-02-001 shows `AGENTS.md` pointing reviewers at these paragraphs.
- Confidence: confirmed for the contradictions. Which statement matches Production is unknown (Phase 7).
- Suggested fix: mark the two 2026-11-18 paragraphs superseded. Correct ledger row 122 and OWNER_ACTIONS §59 from the 2026-11-19 read, citing it, or say that read is unverified.
- Live step implied: none for the documents; confirming the live history count is a read-only Phase 7 step.

### F-GOV-03-007 `CLAUDE.md:148` says the Expo access-token code is "not yet deployed", but line 145 records a deploy from a commit that contains it

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:148`, `CLAUDE.md:145`; `supabase/functions/push-dispatch/index.ts:222`; `docs/OWNER_ACTIONS.md:5202` (§52)
- Effective: yes
- What is wrong: line 148 reads "`push-dispatch` sends Expo's access token once `EXPO_ACCESS_TOKEN` is set (added 2026-11-12, checklist S03#1; not yet deployed or set)". Line 145 says `push-dispatch` v10 was "deployed 2026-11-18 (from the default branch at `0dd6a20`, #478 …)". The token code landed in `36cbdb4` (#459) and is in `0dd6a20`.
- Evidence: `git merge-base --is-ancestor 36cbdb4 0dd6a20` succeeds; `git show 0dd6a20:supabase/functions/push-dispatch/index.ts` line 222 `headers: expoPushHeaders(Deno.env.get('EXPO_ACCESS_TOKEN')),`.
- How to reproduce or confirm: the two git commands above.
- Impact: if line 145 is right, §52's sequence (deploy, confirm a real push, then enable Enhanced Security) is already part done. Line 148 tells the reader the deploy is still owed, which invites a redundant production deploy. Whether the secret is set is live state.
- Confidence: confirmed for the contradiction. The deployed bundle is live state (Phase 7).
- Suggested fix: change "not yet deployed or set" to "deployed with v10 on 2026-11-18; the secret is not set" (once that is read), and record the version in §52.
- Live step implied: none.

### F-GOV-03-008 §6's newest live-state read is dated 2026-11-13, and §8 contradicts it on the refund job

- Severity: low
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:85-90` ("Live state, read-only 2026-11-13 22:37 UTC"; `:89` "the refund job inactive"; `:90` "next is §47.10"), `:61`; against `CLAUDE.md:306-307` and `:315-317` (§8)
- Effective: yes
- What is wrong: §6 is where a reader looks for the payment state. Its newest read is six days old: it says the refund job is inactive and the next step is §47.10. The only record that the refund job is now on ("switched on 2026-11-19 04:47 UTC") sits inside a migration-count paragraph in §8. §6 also opens with "a cancelled paid order is refunded automatically through Moyasar" (`:61`). Per `:306-307`, the file that implements this (`20261018…_refund_cancelled_paid_orders`) is unapplied.
- Evidence: the quotes above, re-read during consolidation.
- How to reproduce or confirm: read `CLAUDE.md:61`, `:85-97` and `:306-317`.
- Impact: an agent working on payments from §6 believes no refund can run, while §8 says refunds now run every five minutes. On its own this is low, because the dated heading signals age, but it is on the money path.
- Confidence: confirmed for the contradiction. The live job state is unknown (Phase 7).
- Suggested fix: add a dated live-state bullet to §6 for the refund job and for the auto-refund-on-cancel file's status, or point §6 to the §8 paragraph.
- Live step implied: none.

### F-GOV-03-009 §7 and §8 overstate the admin-push separation assertion in the first of the two admin-push migrations

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:153`, `CLAUDE.md:1084-1085`; `supabase/migrations/20260927…_admin_push_subscriptions.sql:12-18,93,373-384`; `supabase/migrations/20260928…_admin_push_closure_notifications.sql:930-938`
- Effective: yes
- What is wrong: line 153 says "both migrations' verification blocks fail the apply if anything in the feature references `push_devices` or `promos_enabled`". Lines 1084-1085 say "Nothing in the migration may reference `push_devices`, and its own assertion 5.9 fails the apply if it ever does". The second migration does scan every `%admin_push%` function for both words. The first checks only `push_devices`, and only in three named functions (`p.proname in ('save_admin_push_subscription', 'delete_admin_push_subscription', 'admin_push_state') and p.prosrc like '%push_devices%'`). The migration itself names `push_devices` in its header comments (`:12-18`) and in the table COMMENT string (`:93`). Neither block looks at views, policies or triggers, and both run only at apply time.
- Evidence: the quoted SQL at the cited lines.
- How to reproduce or confirm: read both verification blocks.
- Impact: small. The handler test (`adminPushWiring.test.ts:59,61`) and the second migration cover the dangerous direction. The sentences claim a stronger guarantee than the first file gives, in the section that explains why the two channels are safe to keep apart.
- Confidence: confirmed.
- Suggested fix: say what each block asserts, and that both are apply-time checks over function bodies.
- Live step implied: none.

### F-GOV-03-010 The claim that the loyalty migrations enforce their own apply order is false: each self-check counts tokens in bodies the same file has just written

- Severity: low
- Aspect: documentation truth (X17); money path (X02)
- Where: `CLAUDE.md:1750-1754`, `:1773-1778`, `:1944`, `:1946`; `supabase/migrations/20260908…_loyalty_item_exclusion.sql:87,581` (redefinitions), `:397-400,810-813` (the gate text inside them), `:940-991` (self-verification after them); `supabase/migrations/20260910…_loyalty_multipliers.sql:1052-1087` (same shape)
- Effective: yes (both files are in the chain; Production applied them in order on 2026-09-09)
- What is wrong: `:1750-1754` says "two of the four enforce it themselves … each asserts the previous step's marker is present before it will land". `:1773-1778` says applying `20260908…` first "would install functions without the pickup-only channel gate — and its own self-verification refuses that". Both checks run after `create or replace function`. The new bodies carry the gate (`v_loyalty_channel_ok`) and the eligible base (`v_earn_base`) themselves, because they were derived from the previous step, so the token counts are always satisfied. What is actually missing on an out-of-order apply is the previous file's schema change: `20260907…:58` adds `app_settings.loyalty_pickup_only`, and `20260908…:80` adds `products.earns_loyalty_points`. A `plpgsql` body is not name-resolved at creation, so the out-of-order apply lands. It leaves both money-path functions reading a column that does not exist.
- Evidence: slice 2, `gov03s2-order.sh` on a clone of `sma_chain_template` built from the 120 files before `20260907…`, then `20260908…` alone: `column loyalty_pickup_only present before: 0`, `gate tokens before (place/snap): 0/0`, `20260908… APPLIED CLEANLY without 20260907…`, `gate tokens after: 4/4`, `column … present after: 0`, `bodies read the missing column: t`. `gov03s2-order2.sh` (chain skipping `20260908…`, then `20260910…`): applied cleanly, `v_earn_base` 8/8, `products.earns_loyalty_points` absent. Both scratch databases were dropped.
- How to reproduce or confirm: run the two scripts against fresh clones and drop them afterwards.
- Impact: none in Production today, where the files were applied in order. On an out-of-order replay (a branch database, a rebuild, a manual apply by version), the apply succeeds and every order that reaches the loyalty gate would then raise on the missing column. The record calls the ordering self-enforcing, in the paragraph that tells the approver to rely on it. It is the "check that cannot fail" shape PLAN §3.2 warns about. `20260921…`, whose guard runs before its redefinition, is the correct pattern.
- Confidence: confirmed for the clean applies and the missing columns. That a call then raises is likely; it was not executed, because driving `place_order` needs a full order fixture.
- Suggested fix: correct the four sentences to say the order is enforced by filename order only. For future derived-body migrations, assert the predecessor's schema (the column) or its marker before redefining.
- Live step implied: none.

### F-GOV-03-011 The X3 correction cites `push-dispatch/index.ts` line numbers that no longer point at the code it describes

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:1840-1842`, `:1847-1848`; `supabase/functions/push-dispatch/index.ts:309,343-349,505-507,519-522`
- Effective: yes
- What is wrong: the paragraph cites `index.ts:291` for the `is_admin()` predicate, `:487-489` for the broadcast arm, `:325-330` for the `order_status` arm and `:500-504` for the audience filter. In the pinned file `:291` is ` */` and `:487-489` is the end of the test-send arm. The cited code is at `:309` (`caller.rpc('is_admin'),`), `:505-507` (the broadcast arm), `:343-349` (`const fromService = isServiceRoleCall(req);`) and `:521-522` (`.eq('is_active', true)` / `.eq('promos_enabled', true);`). The substance still holds.
- Evidence: `sed -n 291p` → ` */`; `grep -n "is_admin\|action === 'broadcast'\|promos_enabled"` on the file.
- How to reproduce or confirm: the two commands above.
- Impact: a reader following the reference lands on the wrong code. PLAN §5.8 requires every `path:line` reference to resolve.
- Confidence: confirmed.
- Suggested fix: cite function or arm names rather than line numbers, or refresh the numbers and the date.
- Live step implied: none.

### F-GOV-03-012 Two provenance claims in §8's lesson paragraphs are wrong: a migration header that "records" a mistake it never mentions, and a test said to run the function six times

- Severity: low
- Aspect: documentation truth (X17); tests (X12)
- Where: `CLAUDE.md:1148-1150`; `CLAUDE.md:1214-1218`; `supabase/migrations/20260919…_security_audit_db_hardening.sql` (header); `supabase/tests/loyalty_earn_snapshot_path_test.sql:96,190,280,292`; `docs/MIGRATIONS.md:491-497`
- Effective: yes
- What is wrong: `:1148-1150` says "THAT FILE'S OWN HEADER RECORDS AN EARLIER DRAFT GETTING IT WRONG (it referenced `whatsapp_message_logs.to_phone` …)". The migration does not contain `to_phone` anywhere. The account is in `docs/MIGRATIONS.md:491-497`. `:1216-1217` says the suite "executes the real function six times". It has six cases, but calls `insert_order_from_snapshot(` three times (`:96`, `:190`, `:280`). CASE 6 (`:292`) is a source-parity check.
- Evidence: `git grep -n to_phone` → `CLAUDE.md:1150`, `docs/MIGRATIONS.md:493`, `docs/MIGRATIONS.md:1750` and nothing else; the known positive at `CLAUDE.md:1150` shows the search works. Re-checked during consolidation: `grep -c to_phone` on the migration prints `0`; `grep -n "insert_order_from_snapshot("` on the suite prints lines 96, 190 and 280.
- How to reproduce or confirm: the commands above.
- Impact: small. Both sit in paragraphs whose point is that evidence must be recomputed from the artifact. The second overstates how much of the arithmetic edit the suite executes.
- Confidence: confirmed.
- Suggested fix: point the first at the `docs/MIGRATIONS.md` block. In the second, say "six cases, three executions of the function".
- Live step implied: none.

### F-GOV-03-013 The tail of §8 still presents dated material as current: a table headed "as it stood on 2026-09-02" holds applies up to 2026-09-14, and a 2026-09-01 apply is called "the current worked example"

- Severity: low
- Aspect: documentation truth (X17)
- Where: `CLAUDE.md:1932` (heading), `:1934-1954` (table), `:1956-1959`, `:2001-2002`, `:2027-2031`; against `:304` and `:597-610`
- Effective: yes
- What is wrong: the heading reads "The list as it stood on 2026-09-02 — ONE file, the frozen one:". The table has 19 rows, 18 of them APPLIED, with apply dates from 2026-08-28 to 2026-09-14 (for example `:1938` "APPLIED 2026-09-14 10:52:32 UTC"). Its first row still says `20260824…` is "UNAPPLIED, on purpose. Frozen under §6"; `:304` says that stopped being true on 2026-11-13. `:2001-2002` calls the 2026-09-01 apply "the current worked example, and it is the one that matches today's shape. THREE repository files were unapplied". The disclaimer at `:608-610` covers paragraphs that call the file frozen. It does not cover a table whose heading misdates its contents, or a sentence that says "today".
- Evidence: the quotes above, re-read during consolidation.
- How to reproduce or confirm: read `:1932-1954`, `:2001-2002` and `:304`.
- Impact: small, because every apply must be named by version. It adds to F-GOV-03-006's ambiguity about which §8 statement is current.
- Confidence: confirmed.
- Suggested fix: retitle the table "per-file apply record (to 2026-09-14)". Mark its Moyasar row superseded, with a pointer to ledger row 114. Drop "current" and "today's shape" from `:2001-2002`.
- Live step implied: none.

### F-GOV-03-014 §10's rule against live payment smoke tests is conditioned on a freeze that ended on 2026-11-11

- Severity: low
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:2057`; against `:56` (§6 "Moyasar is the provider (owner decision, 2026-11-11)"), `:107` ("Superseded 2026-11-11: the freeze below is kept as history"), `:47` (§5 "any live payment or refund") and `:2159` (§14's list)
- Effective: yes
- What is wrong: `:2057` reads "Do not use a live online payment/refund as a routine smoke test while payment is frozen." Read literally, the rule stopped applying when the freeze ended, which is when live card payments and automatic refunds begin. §9 was updated for Moyasar, but §10 was not, which §14 requires. §14's own list (`:2159`) forbids text that presents payment as frozen.
- Evidence: the quotes above, re-read during consolidation.
- How to reproduce or confirm: read the cited lines.
- Impact: bounded, because §5 (`:47`) still requires explicit owner approval for any live payment or refund. An agent reading §10 alone could conclude that routine live smoke payments are no longer discouraged.
- Confidence: confirmed.
- Suggested fix: drop the condition: "Do not use a live payment or refund as a routine smoke test; each one is a §5 action."
- Live step implied: none.

### F-GOV-03-015 §13 says to apply a migration ahead of the merge that needs it, while §8 says to apply only the merged, re-hashed copy; for one pull request carrying both, they conflict, and the two-PR pattern that reconciles them is not stated

- Severity: low
- Aspect: documentation truth (X17); change control (X18); migrations (X05)
- Where: `CLAUDE.md:2146`; `CLAUDE.md:221-226`; `CLAUDE.md:1937-1948` ("re-hash the MERGED copy before applying, per §15"); `CLAUDE.md:750-751`; `docs/MIGRATIONS.md` §52
- Effective: yes
- What is wrong: `:2146` says "assume every merge to the default branch ships the web build, `/app` included, and order a migration apply ahead of the merge that needs it". §8 holds up applying only after the merge has landed, and hashing the merged copy, as the correct practice (`:221-226`, "Nothing was applied until the merge actually landed … §15 exists for precisely this."). Sometimes a migration and the web code that needs it are in one pull request. Applying after the merge then leaves production `/app` running against the old schema. Applying before the merge means applying a file that has no merged copy to hash. The case that worked (#423 merged alone, applied, then #424 merged "95 seconds later, as its ordering required", `:750-751`) split the change into two pull requests. Neither section says that a migration a web change depends on must merge in an earlier, separate pull request.
- Evidence: the quotes above, re-read during consolidation.
- How to reproduce or confirm: read `CLAUDE.md:2146`, `:221-226` and `:750-751`.
- Impact: an agent preparing one pull request that both adds a schema change and ships the code that reads it finds two rules pointing opposite ways. Every apply still needs the owner's approval (§5), which bounds the harm.
- Confidence: confirmed (text).
- Suggested fix: state in §13 that a migration a web change depends on merges in its own earlier pull request, is applied from the merged copy, and only then is the dependent pull request merged. Cite §52 as the worked example.
- Live step implied: none.

### F-GOV-03-016 §14's ownership gate accepts any change to any one of a rule's listed documents, and `CLAUDE.md` is listed for the payment and push rules, so a one-byte edit to `CLAUDE.md` satisfies the payment rule

- Severity: low
- Aspect: documentation truth (X17); CI controls (X18); payments (X03)
- Where: `CLAUDE.md:2167-2173`; `scripts/docs-check-ownership.mjs:136` (`const touchedDoc = rule.docs.some((d) => changedSet.has(d));`); `docs/ownership.json` rules `payments` (docs `docs/PAYMENTS.md`, `docs/integrations/Moyasar_API_Reference.md`, `CLAUDE.md`) and `push-notifications` (docs `docs/OWNER_ACTIONS.md`, `CLAUDE.md`)
- Effective: yes (`docs.yml:98-100` runs this script on every pull request)
- What is wrong: §14 says a change to payment or push code "fails CI unless its owning document is updated in the same change". The check asks only whether one of the listed documents appears in the diff, at any size and for any reason. `CLAUDE.md` and `docs/OWNER_ACTIONS.md`, which most pull requests touch to record state, are owning documents for these rules. So a change to payment or push code passes as "documentation updated" without the runbook or API reference changing.
- Evidence: slice 3, in a scratch clone of the pinned tree: a payment-function comment plus one newline in `CLAUDE.md` → `ok   payments — documentation updated`, exit 0. The payment change alone → `Documentation ownership check failed.`, exit 1, so the check discriminates. History: all five default-branch commits touching `supabase/functions/payment-*` or `_shared/moyasar.ts` also changed `docs/PAYMENTS.md` or the API reference.
- How to reproduce or confirm: make the two commits in a scratch clone and run `node scripts/docs-check-ownership.mjs --base <pinned commit>`.
- Impact: an unrelated record edit satisfies the gate meant to keep the money-path runbook in step with payment code. The gate is also not merge-blocking (`:2120`). It is latent: no past case was found.
- Confidence: confirmed for the behaviour; no past occurrence found.
- Suggested fix: for the money and push rules, require the area's runbook specifically (drop `CLAUDE.md` from `docs`, or require a named primary document). Say in §14 what "updated" means.
- Live step implied: none.
