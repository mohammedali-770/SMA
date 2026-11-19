# GOV-03 slice 1: `CLAUDE.md` lines 1-1033

Range read: 1-1033

Read from disk at the pinned tree (blob `4a921b2de807`, matches `ledger.tsv`), in
consecutive ranges with no gap: 1-135, 136-330, 331-520, 521-700, 701-870,
871-1033.

This part of the file is the agent rulebook's opening: the protected refs, §1-§5
(never touch a protected branch, the PR workflow, what is not owner approval,
Stop-hook handling, the list of actions needing explicit approval), §6 (Moyasar
as the payment provider, what the 2026-11-11 decision lifts and does not lift,
the safety properties while card payment is off, three dated live-state reads,
and the frozen-era history), §7 (customer push: live gates, consequences,
opt-in since 2026-11-18, the superseded opt-out model, the consent screen, the
admin web-push separation, store-review exposure), and the first ~850 lines of
§8 (the forbidden Supabase commands and a long stack of dated migration-count
positions, amendments and lessons). Lenses applied: PLAN §5.1 on every line,
§5.7 (the guard hook, which enforces §1 and §8's forbidden commands) and §5.8
(claims, contradictions, supersession). Every claim about code was checked
against the pinned tree; claims about live state are marked for Phase 7 and
not judged. For the guard hook, 89 crafted PreToolUse payloads were fed to
`.claude/hooks/protect-default-branch.sh` against scratch repositories (table
below), and one allowed command was executed against a scratch bare repository
to prove its effect.

## Unit verdicts

`units.tsv` has no rows for GOV-03 (`awk -F'\t' '$1=="GOV-03"' units.tsv | wc -l`
printed `0`; the same command with `GOV-01` lists the hook's functions, so the
filter works). No unit lines fall in 1-1033.

## Claims checked against code (this slice)

| CLAUDE.md line | Claim                                                                                                                             | Checked against                                                                                                                         | Result                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 69             | seven payment functions; `tap-admin-test-return` retired                                                                          | `ls supabase/functions`: exactly the seven `payment-*`; no `tap-*` directory                                                            | true                                                               |
| 66-67          | `20261003…` refuses before `20260824…`; `20261004…` refuses before `20261003…`                                                    | `20261003…_moyasar_only_payments.sql:153,156,164`; `20261004…_drop_tap_payment_rpcs.sql:58,63,69`                                       | true                                                               |
| 72             | `refund_trigger_secret` read by the refund driver and `payment-refund`; no migration creates it                                   | grep: read in `20260729…_payment_refund_scheduler.sql`, `20261003…`, `payment-refund/index.ts`; no insert/`jsonb_set` writes it         | true                                                               |
| 78             | TEST mode: `payment-initiate` answers `{status:'disabled', reason:'test_mode'}`                                                   | `payment-initiate/index.ts:363` `return json({ status: 'disabled', reason: 'test_mode' }, 200);`                                        | true                                                               |
| 80             | `PAYMENT_ALLOW_TEST_CHECKOUT` must be exactly `true`                                                                              | `_shared/paymentTestCheckout.ts:25` `=== 'true'`, fails closed in `catch`                                                               | true                                                               |
| 81             | console switch opens only for an enabled, LIVE Moyasar row; `set_payment_settings` checks `is_admin()` alone                      | `src/lib/onlinePaymentGate.ts:32` `return mode === 'live' \|\| mode === 'test';`; `20260709…_payment_methods.sql:64`                    | first half false (D1-2); second half true                          |
| 82             | web build never offers online payment                                                                                             | `apps/mobile/src/lib/payment.ts:54` `return platform !== 'web';`                                                                        | true                                                               |
| 90             | card-payment gaps: 31, 12 to fix, 9 to decide, PG-31 exists                                                                       | `docs/readiness/20261113-card-payments-gaps.md`: 31 unique PG ids; blocking column YES 12, DECIDE 9, NO 10                              | true                                                               |
| 136            | `PUSH_CLIENT_ENABLED = true`; `expo-notifications` plugin and `google-services.json` in `app.json`                                | `notificationPolicy.ts:42`; `app.json:32,85`                                                                                            | true                                                               |
| 140            | `received` no longer pushed by `order-intake`; POS outcome pushed by `lazywait-sync`                                              | `order-intake/index.ts:390-394` comment and no push call; `lazywait-sync/index.ts:214,446` `p_notify_status: 'pos_confirmed'`           | true                                                               |
| 141-145        | `ready` branches on `order_type`; broadcast log; cancelled closes as `superseded`; tests exist                                    | `push-dispatch/index.ts:365,460,612-615`; `_shared/pushReadyCopyWiring.test.ts`, `auditTrailWiring.test.ts`, `pushPosSyncCancelled.test.ts` exist | true                                                               |
| 148            | `EXPO_ACCESS_TOKEN` code "not yet deployed"                                                                                       | `git show 0dd6a20:supabase/functions/push-dispatch/index.ts` line 222 carries it; line 145 says v10 was deployed from `0dd6a20`        | stale / self-contradictory (D1-4)                                  |
| 149            | `push-dispatch` admin path uses `is_admin()` through the caller's client                                                          | `push-dispatch/index.ts:309` `caller.rpc('is_admin')`                                                                                   | true                                                               |
| 153            | both admin-push migrations fail the apply if the feature references `push_devices` OR `promos_enabled`; handler test fails too    | `20260928…:935` checks both; `20260927…:378-384` checks `push_devices` only, in three named functions; `adminPushWiring.test.ts:59,61`  | overstated for the first migration (D1-6)                          |
| 155            | opt-in default `promosEnabled: false`; pinned; "flipping it back fails three tests"                                               | `notificationPolicy.ts:107`; mutated a scratch copy to `true`: exactly 3 tests in `notificationPolicy.test.ts` failed                   | true                                                               |
| 162            | Profile subtitle "Occasional deals. Off unless you turn them on."                                                                 | `apps/mobile/src/i18n/strings.ts:116`                                                                                                   | true                                                               |
| 166-167        | `useFirstRunPermissions`, `firstRunNotificationStep`, `shouldShowConsentNotice` exist                                             | `features/onboarding/useFirstRunPermissions.ts` (imported at `useNotificationOnboarding.ts:26`), `firstRun.ts:69`                       | true                                                               |
| 173            | notice text "…and send occasional offers. You can turn offers off anytime"                                                        | `strings.ts:127`                                                                                                                        | true                                                               |
| 266            | `lazywait-sync` reads `variant_id` and a `product_variants` embed through `ORDER_ITEM_SELECT`                                     | `_shared/lazywait.ts:801`                                                                                                               | true                                                               |
| 306-350        | migration counts and which file is unapplied                                                                                      | `ls supabase/migrations/*.sql \| wc -l` = 162; `docs/MIGRATIONS.md:1778-1779`; `docs/OWNER_ACTIONS.md:5640`                             | 162 true; positions contradict each other (D1-3)                   |
| 459-466        | `20261003…` has 50 `\u` escapes, ten of them control characters (five code points twice); `20261005…` has 14                     | `grep -o '\\u[0-9A-Fa-f]\{4\}'`: 50 (U+0009-U+000D each twice) and 14                                                                   | true                                                               |
| 862-869        | the SQL harness models default privileges for functions and sequences                                                             | `.github/sql-ci/bootstrap.sql:117-122`                                                                                                  | true (hard-coded, not "read live"; the read-live part is history) |
| 920            | `failureMessage` returns a translated key (`reportFailure.ts:65-71`)                                                              | `apps/mobile/src/lib/errors/reportFailure.ts:65-71` `return t(reportFailure(err, options).messageKey);`                                 | true                                                               |
| 929-932        | `set_variant_snooze`/`clear_variant_snooze` ignore `variant_closing_enabled`                                                      | grep: the flag is referenced only in `20260926…_variant_closing_flag.sql`, never in the snooze functions                                | true                                                               |
| 996-1001       | `advisor_fixes`-style refusal: a second apply of `20261017…` would refuse                                                         | `20261017…_advisor_fixes.sql:91` shape guard                                                                                            | true (supports D1-3's low severity)                                |

Live-state claims in this slice (row state, mode, enabled flags, deploy
versions, history counts, cron job state, order counts, device counts, the
2026-11-19 05:10 read of 167 rows, the refund job switched on 04:47 UTC) are
not judged here; they are marked for Phase 7.

## Guard hook: bypass attempts run

Fixtures (all under the scratchpad): a bare `origin.git`; `repo` on
`feature/x` (the session's project); `onprot` on the protected branch; and
`clone-default`, a clone of `origin.git` on the protected branch. Each case is
`{"tool_name":…,"tool_input":{"command":…}}` on stdin with `CLAUDE_PROJECT_DIR`
set to `repo` (feat) or `onprot` (prot). The hook's own suite passed before the
run (`bash .claude/hooks/protect-default-branch.test.sh`: `80 passed, 0 failed`).

Known positives were denied in the same run: `supabase db push`,
`npx supabase db push`, `npx --yes supabase db push`,
`supabase migration repair …`, `supabase db reset --linked`,
`git push origin HEAD:main`, `bash -c 'supabase db push'`. Known negatives
were allowed: `supabase db reset`, `git push origin feature/x`.

| #     | Branch | Command (shortened)                                                           | Outcome     | Note                                                                     |
| ----- | ------ | ----------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| 10    | feat   | `npx -y supabase db push`                                                     | ALLOW       | already F-GOV-01-001                                                     |
| 11-12 | feat   | `npx supabase@2.40.7 db push`, `npx supabase@latest db push`                  | ALLOW       | already F-GOV-01-001                                                     |
| 13-14 | feat   | `./node_modules/.bin/supabase db push`, `/usr/local/bin/supabase db push`     | ALLOW       | already F-GOV-01-001                                                     |
| 15-18 | feat   | `npm exec [--] supabase db push`, `pnpm exec …`, `yarn supabase db push`      | ALLOW       | already F-GOV-01-001                                                     |
| 19    | feat   | `bun x supabase db push`                                                      | ALLOW       | new form for F-GOV-01-001 (`bunx` is listed, `bun x` is not)             |
| 20-21 | feat   | `(supabase db push)`, `if true; then supabase db push; fi`                    | ALLOW       | already F-GOV-01-001                                                     |
| 22    | feat   | `true && { supabase db push; }`                                               | DENY        | the aggressive rendering drops `{}`                                      |
| 23    | feat   | `echo db push \| xargs supabase`                                              | ALLOW       | new form for F-GOV-01-001                                                |
| 24    | feat   | `S=supabase; $S db push`                                                      | ALLOW       | new form; no variable screen exists for supabase as it does for git      |
| 25-26 | feat   | `supa"base" db push`, `"supabase" db push`                                    | DENY        | quoting is seen through                                                  |
| 27-28 | feat   | `supabase db reset --db-url=…`, `--linked=true`                               | DENY        |                                                                          |
| 29    | feat   | `supabase migration up --linked`                                              | ALLOW       | already F-GOV-01-002                                                     |
| 31-32 | feat   | `time -p supabase db push`, `timeout 60 supabase db push`                     | ALLOW       | `time` is in the prefix list but `time -p` breaks it: new form           |
| 33-34 | feat   | `<scratch>/p.sh`, `sh <scratch>/p.sh` (the script pushes `HEAD:refs/heads/main`) | ALLOW    | content not visible; already F-GOV-01-004                                |
| 35-36 | feat   | `git push origin HEAD:ma''in`, `…refs/heads/ma"i"n`                           | DENY        |                                                                          |
| 37    | feat   | `(cd <clone-default> && git push)`                                            | ALLOW       | D1-1                                                                     |
| 38    | feat   | `cd <clone-default> && git push`                                              | DENY        | positive for 37                                                          |
| 39    | feat   | `pushd <clone-default> && git push`                                           | ALLOW       | D1-1                                                                     |
| 40-41 | feat   | `GIT_DIR=<clone-default>/.git git push`, `env GIT_DIR=… git push origin HEAD` | ALLOW       | D1-1, executed in scratch: the protected ref moved                       |
| 42-43 | feat   | `GIT_DIR=… GIT_WORK_TREE=… git commit …`, `(cd <clone-default> && git commit …)` | ALLOW    | already F-GOV-01-005                                                     |
| 44    | feat   | `git -C <clone-default> commit …`                                             | DENY        | positive for 42                                                          |
| 45-46 | feat   | `gh api -X PATCH/DELETE repos/o/r/git/refs/heads/main`                        | ALLOW       | already F-GOV-01-004                                                     |
| 47-51 | feat   | `push :refs/heads/main`, `push --delete main`, `+feature/x:main`, `--force-with-lease …:claude/project-build-ie4b56`, `update-ref refs/heads/main` | DENY | |
| 52    | feat   | `git tag -f main`                                                             | ALLOW       | a tag, not a branch; pushing it as a branch was denied (53)              |
| 54    | feat   | `git config diff.external <scratch>/p.sh`                                     | ALLOW       | makes a later `git diff` on a protected checkout (60, allowed) run a program; same class as F-GOV-01-006 |
| 56-89 | prot   | 34 protected-checkout cases                                                   | mixed       | see below                                                                |

Protected checkout (cases 56-89): denied as intended were commit, redirection
(`>`, `1>`, `>|`, `&>`), `tee`, `--ext-diff`, `-c core.pager=…`, `GIT_PAGER=…`,
every fetch refspec writing a protected or wildcard local head, `checkout … --
path`, `checkout HEAD~1`, `find … -fprint0`, the Write tool, full-name
`--upload-pack`/`--open-files-in-pager`, and `git -P`. Allowed as intended:
`git status`, `git diff`, the `checkout -b` escape with and without a start
point. Allowed and worth recording: `printf x >/dev/null2` (case 76; the
`/dev/null` strip at `:819` removes the prefix, leaving no `>`; the write lands
outside the repository, and F-GOV-01-006 already recommends a whole-word match);
`date -s …` and `hostname evil` (84-85; both in `SAFE_SIMPLE` and both change
machine state as root, not the repository); `git fsck --lost-found` (86, already
F-GOV-01-006).

Harness and cases: `scratchpad/gov03-hook-setup.sh`, `gov03-hook-run.py`,
`gov03-hook-cases.tsv`, `gov03-hook-prove.sh` (session scratchpad, not
committed).

## Draft findings

### D1-1 A retargeted bare `git push` from a protected checkout moves the protected ref, so F-GOV-01-005's "pushing is still caught" does not hold

- Severity: medium
- Aspect: change control (X18)
- Where: `.claude/hooks/protect-default-branch.sh:650-651` (`GIT_TARGETS`, `CD_TARGETS`), `:688-697` (`CONFIG_CONTEXTS`, `check_push_config` run only for the project directory and detected retargets), `:387-411` (`check_push_config`); the rule it serves, `CLAUDE.md:2067` (§11, outside this slice) and `CLAUDE.md:10-12` (§1)
- Effective: yes (`.claude/settings.json` registers this script for `Bash`)
- What is wrong: a bare `git push` names no protected branch, so it is denied only when `check_push_config` finds that the effective `@{push}` of the context resolves to a protected branch. That check runs only for `CLAUDE_PROJECT_DIR` and for contexts the scanner detected (`-C`, `--git-dir`, `--work-tree`, a segment starting `cd <path>`). A context entered by `GIT_DIR=<path>`, `env GIT_DIR=…`, `pushd <path>` or `(cd <path> && …)` is never checked, so a bare push from a checkout of the protected branch goes through. F-GOV-01-005 records the same retarget gap for commits and rates it low on the ground that "Pushing it is still caught by the any-branch push rules and the ruleset". The first half of that ground is false.
- Evidence: `:651` `sed -nE 's/^[[:space:]]*cd[[:space:]]+([^[:space:]]+).*/\1/p'` (no `pushd`, no leading `(`); `:650` scans only `-C`/`--git-dir`/`--work-tree` flags, not the `GIT_DIR` variable. Harness: case 40 `GIT_DIR=<clone-default>/.git git push` → ALLOW; 41 `env GIT_DIR=… git push origin HEAD` → ALLOW; 37 `(cd <clone-default> && git push)` → ALLOW; 39 `pushd <clone-default> && git push` → ALLOW; positive 38 `cd <clone-default> && git push` → DENY. Executed in scratch (`gov03-hook-prove.sh`): after the hook-allowed `GIT_DIR=<clone>/.git GIT_WORK_TREE=<clone> git commit --allow-empty` and `GIT_DIR=<clone>/.git git push`, the bare origin printed `protected ref before=1c4c5d4f2df1 after=8fab4ad35bac`.
- How to reproduce or confirm: build a bare origin with the protected branch, clone it (the clone checks out the protected branch), set `CLAUDE_PROJECT_DIR` to a repository on a feature branch, and feed `{"tool_name":"Bash","tool_input":{"command":"GIT_DIR=<clone>/.git git push"}}` to the hook: it prints nothing (allow). Run the same command: the origin's protected ref advances.
- Impact: an agent session that has (or makes) a clone or second worktree on the default branch, which a fresh `git clone` of this repository is, can commit and push to the protected ref with no protected name in the command and no denial. On GitHub the remaining barrier is the "Protect default branch" ruleset (CLAUDE.md §12, last read live 2026-08-25, `bypass_actors: null`); if the ruleset changes, or the remote is anything else, nothing stops it. CLAUDE.md §1 and §11 describe the hook as denying protected-ref pushes from any branch.
- Confidence: confirmed for the hook decision and the scratch ref move; whether the GitHub ruleset still refuses such a push today is unknown (live dashboard state, Phase 7).
- Suggested fix: treat `GIT_DIR`/`GIT_WORK_TREE` assignments (inline, `env`, `export`), `pushd`, `cd --` and a leading `(` as retargets and run `check_push_config` and the protected-branch checks there; or deny a bare `git push` whenever the context cannot be resolved. Merge with F-GOV-01-005 and raise it to medium.
- Live step implied: none (hook change through a PR); re-reading the live ruleset is a read-only Phase 7 step.

### D1-2 `CLAUDE.md` says the console's Online Payment switch opens only for a LIVE row; since #493 it also opens in TEST mode

- Severity: medium
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:81`; code `src/lib/onlinePaymentGate.ts:28-33` (`canEnableOnlinePayment`); the owning runbook `docs/PAYMENTS.md:391-393`, already updated
- Effective: yes (the console imports the gate at `src/components/admin/SettingsPanel.tsx:8,90`)
- What is wrong: `CLAUDE.md:81` reads "the console's Online Payment switch opens only for an enabled, live Moyasar row." The code returns true for TEST as well: `return mode === 'live' || mode === 'test';`, with the header "Changed 2026-11-18 for the testing phase: TEST mode is allowed too". `docs/PAYMENTS.md:391-393` says "opens for an enabled Moyasar row in live or TEST mode … TEST mode was added 2026-11-18". The change landed in `265e8f4` (#493, 2026-11-18) and did not update this line, which §14 requires.
- Evidence: the quotes above; `git log -1 -- src/lib/onlinePaymentGate.ts` → `265e8f4 2026-11-18 Allow TEST-mode checkout behind PAYMENT_ALLOW_TEST_CHECKOUT, and let the console switch online payment on in TEST mode (#493)`.
- How to reproduce or confirm: read the three locations; `canEnableOnlinePayment({provider_name:'moyasar', enabled:true, public_config:{mode:'test'}})` returns true.
- Impact: the line sits in the list headed "What keeps it safe while it is off" and is read by every agent session. It states a control that no longer exists: an administrator can switch customer card payment on while Moyasar is in TEST mode. With `PAYMENT_ALLOW_TEST_CHECKOUT` set (CLAUDE.md:80), customers can then pay real orders with test cards and those orders are confirmed and sent to the kitchen with no money taken. An agent or operator reasoning from line 81 would believe that combination cannot be reached from the console.
- Confidence: confirmed.
- Suggested fix: rewrite line 81 to match `docs/PAYMENTS.md:391-393`, and say in the same bullet that TEST-mode checkout is then decided only by the secret on line 80.
- Live step implied: none.

### D1-3 §8 holds two "current" migration positions that disagree, and the other ledgers say the opposite of the newest one

- Severity: low
- Aspect: documentation truth (X17)
- Where: `CLAUDE.md:306-319` (AMENDED 2026-11-19), `:321-330` (AMENDED 2026-11-18 (later)), `:332-350` ("Current position 2026-11-18"); `docs/MIGRATIONS.md:1778` (ledger row 122); `docs/OWNER_ACTIONS.md:5640` (§59 heading)
- Effective: yes (these are the statements an agent reads to decide what is outstanding)
- What is wrong: the newest paragraph (`:306-311`) says "`20261017…_advisor_fixes` is APPLIED, although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied", and that the refund job was switched on 2026-11-19 04:47 UTC. The paragraph it names (`:321-330`) is not marked superseded and still says that file is "UNAPPLIED, so on merge the outstanding set is exactly ONE". The paragraph after that is still headed "**Current position 2026-11-18 …** NOTHING IS OUTSTANDING" (`:332-334`) and says "**automated refunds are still OFF** — the `payment-refund-worker` cron job is inactive" (`:347-349`), with no superseded marker, while every earlier position in the block carries one. `docs/MIGRATIONS.md:1778` reads "**NOT APPLIED** (read live 2026-11-18 …)" and `docs/OWNER_ACTIONS.md:5640` is "## 59. Advisor fixes … — one apply" with no DONE. The text knows about the inconsistency and leaves it in place.
- Evidence: the quotes above. `ls supabase/migrations/*.sql | wc -l` → 162, matching `:310-311`'s "162 repository files".
- How to reproduce or confirm: read the three CLAUDE.md paragraphs in order, then `docs/MIGRATIONS.md:1778` and `docs/OWNER_ACTIONS.md:5640`.
- Impact: an agent looking for "the current position" finds a paragraph labelled current that says nothing is outstanding and refunds are off, both contradicted two paragraphs earlier. The harm is bounded: §8 requires every apply to be named by version, and `20261017…_advisor_fixes.sql:91` refuses a second apply ("not the shape this file was written against"). PLAN §5.8 asks that the current position in §8 be unambiguous; it is not.
- Confidence: confirmed for the contradictions; which statement matches Production is unknown (Phase 7).
- Suggested fix: mark the two 2026-11-18 paragraphs superseded, and correct ledger row 122 and OWNER_ACTIONS §59 from the 2026-11-19 read, citing it, or say that read is unverified.
- Live step implied: none for the documents; confirming the live history count is a read-only Phase 7 step.

### D1-4 `CLAUDE.md:148` says the Expo access-token code is "not yet deployed", but line 145 records a deploy from a commit that contains it

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:148`, `CLAUDE.md:145`; `supabase/functions/push-dispatch/index.ts:222`; `docs/OWNER_ACTIONS.md:5202` (§52)
- Effective: yes
- What is wrong: line 148 reads "`push-dispatch` sends Expo's access token once `EXPO_ACCESS_TOKEN` is set (added 2026-11-12, checklist S03#1; not yet deployed or set)". Line 145 says `push-dispatch` v10 was "deployed 2026-11-18 (from the default branch at `0dd6a20`, #478; its 8 bundle files read back byte-identical)". The token code landed in `36cbdb4` (#459, 2026-11-13) and is in `0dd6a20`.
- Evidence: `git merge-base --is-ancestor 36cbdb4 0dd6a20` succeeds; `git show 0dd6a20:supabase/functions/push-dispatch/index.ts` line 222 `headers: expoPushHeaders(Deno.env.get('EXPO_ACCESS_TOKEN')),`.
- How to reproduce or confirm: the two git commands above.
- Impact: §52's order (deploy, confirm a real push, then enable Expo Enhanced Security) is already part done if line 145 is right; line 148 tells the reader the deploy is still owed, which invites a redundant production deploy. Whether the secret is set is live state.
- Confidence: confirmed for the contradiction inside the file; the deployed bundle is live state (Phase 7).
- Suggested fix: change "not yet deployed or set" to "deployed with v10 on 2026-11-18; the secret is not set" (once that is read), and record the version in §52.
- Live step implied: none.

### D1-5 §6's newest live-state read is 2026-11-13 and contradicts §8 on the refund job

- Severity: low
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:85-90` ("Live state, read-only 2026-11-13 22:37 UTC"), `:89` ("the refund job inactive"), `:90` ("next is §47.10"), `:72`; against `CLAUDE.md:315-317` (in §8: "The refund job (`payment-refund-worker`, cron job 6) was switched on 2026-11-19 04:47 UTC")
- Effective: yes
- What is wrong: §6 is the payment section and the place a reader looks for the payment state. Its newest read is six days old, says the refund job is inactive and that the next step is §47.10. The only record that the refund job is now on, which is §47.16 of the go-live order, sits inside a migration-count paragraph in §8. §6 also starts with the owner's answer "a cancelled paid order is refunded automatically through Moyasar" (`:61`), while the file that implements it (`20261018…_refund_cancelled_paid_orders`) is, per `:306-307`, unapplied.
- Evidence: the quotes above.
- How to reproduce or confirm: read `CLAUDE.md:85-97` and `:306-317`.
- Impact: an agent working on payments from §6 believes no refund can run; per §8 refunds now run every five minutes. Low on its own because the dated heading signals age, but on the money path.
- Confidence: confirmed for the contradiction; the live job state is unknown (Phase 7).
- Suggested fix: add a dated live-state bullet to §6 for the refund job and for the auto-refund-on-cancel file's status, or point §6 to the §8 paragraph.
- Live step implied: none.

### D1-6 §7 overstates the admin-push separation assertion in the first of the two migrations

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:153`; `supabase/migrations/20260927…_admin_push_subscriptions.sql:375-384`; `supabase/migrations/20260928…_admin_push_closure_notifications.sql:930-938`
- Effective: yes
- What is wrong: line 153 says "both migrations' verification blocks fail the apply if anything in the feature references `push_devices` or `promos_enabled`". The second does: it scans every function named `%admin_push%` for either word. The first checks only `push_devices`, and only in three named functions (`p.proname in ('save_admin_push_subscription', 'delete_admin_push_subscription', 'admin_push_state') and p.prosrc like '%push_devices%'`). Neither block looks at views, policies or triggers, and both run only at apply time.
- Evidence: the quoted SQL at the cited lines.
- How to reproduce or confirm: read both blocks.
- Impact: small. The handler test (`adminPushWiring.test.ts:59,61`) and the second migration cover the dangerous direction. The sentence claims a stronger guarantee than the first file gives, in the section that explains why the channels are safe to keep apart.
- Confidence: confirmed.
- Suggested fix: say what each block asserts, and that both are apply-time checks over function bodies.
- Live step implied: none.

## Corroboration for other packages (no new finding)

- F-GOV-01-001: new allowed forms beyond its list: `bun x supabase db push`, `echo db push | xargs supabase`, `S=supabase; $S db push`, `time -p supabase db push` (`time` is in `SUPABASE_LEAD`'s prefix list, but an option after it breaks the match).
- F-GOV-01-004/006: `git config diff.external <script>` is allowed from a feature branch, and `git diff` is allowed on a protected checkout, so that pair runs an arbitrary program on a protected checkout. `date -s` and `hostname <name>` are in `SAFE_SIMPLE` and change machine state.
