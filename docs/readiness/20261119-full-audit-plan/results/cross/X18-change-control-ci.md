# X18 Change control and CI

## Scope and method

Question: can an unreviewed or red change reach Production, and can a protected ref be written? Everything was read from the current default-branch tip `73f5392` (2026-11-24), worktree `auditcur2`. Live GitHub rulesets, repository variables and secrets, environments, and the Vercel dashboard cannot be read from here. They are recorded as `unknown`, with what the documents claim.

Read in full: all ten files in `.github/workflows/`, `.claude/settings.json`, `.claude/hooks/protect-default-branch.sh` (header and rule sections), both hook test suites (how they launch the hook), `CLAUDE.md` sections 1-5, 11, 12, 13, `docs/OWNER_ACTIONS.md` (ruleset record, lines 160-215), `docs/DEPLOY.md` sections 9 and 12, `docs/ownership.json`, `vercel.json`, `apps/mobile/eas.json`, `scripts/check-workflow-pins.mjs` (run: passes).

Ran (all local, scratch repositories under `scratchpad/x12-20/X18`, no command in a payload was executed):

- 34 crafted PreToolUse payloads against the hook, on a feature branch and on a protected-branch checkout.
- The CI registration step's jq and grep logic against five mutated copies of `settings.json`.
- The hook started directly with its executable bit removed.

Not run: any workflow, any `gh` or GitHub API call, any Production read.

The hook and every workflow are byte-identical to the tree the earlier packages read (`fe53628`); the only `.github` change since is `.github/sql-ci/run.sh` (#518), which I read and which does not weaken a gate. So the earlier GOV-01, GOV-02, GOV-03 and CIW-01 findings still hold at HEAD and are cited rather than repeated.

Earlier findings relied on here (all still open at HEAD unless stated):

| Id | One line |
| --- | --- |
| F-CIW-01-001 | `eas-build.yml` can start a production, auto-submitted iOS build from any branch or tag, with no confirmation or environment |
| F-CIW-01-002 | the drift workflow reads the ID column, so it cannot pass |
| F-CIW-01-003 | "every tool pinned" only bans the word `latest`; the PostGIS image and Deno remote imports float |
| F-CIW-01-004 | the `environment: production` comment about a "free private plan" is stale |
| F-CIW-01-007 | `docs.yml` interpolates `github.base_ref` into a shell line (info) |
| F-CIW-01-009 | the Vercel deploy gate trusts check runs by name, and a later merge can cancel an in-flight deploy |
| F-GOV-01-001 to -006, -008 | hook bypasses: Supabase command forms, remote reset flags, long commands, git args from elsewhere, read-only allowlist writes, MCP tools unmatched |
| F-GOV-02-004 | `gh api` can write or delete protected refs; `main` has no ruleset |
| F-GOV-03-001 to -004 | bare `git push` in an entered checkout, `git subtree push`, ruleset and default-branch edits unnamed and unguarded, §11 overstates the hook |
| F-X07-005 | `EXPO_TOKEN` and `VERCEL_TOKEN` are repository secrets any same-repository branch can read through an edited workflow |
| F-DEP-02-003 | npm install scripts run in the deploy job with `VERCEL_TOKEN` in the environment |

## Workflow enumeration (all ten)

Token permissions: every workflow declares top-level `permissions: contents: read`. The only job-level addition is `checks: read` on the Vercel deploy job. No workflow can write to the repository, comment, or publish through `GITHUB_TOKEN`. Whether the repository default is read-write is irrelevant because each file overrides it. `persist-credentials: false` is set on every checkout.

Injection sweep: `grep` for `github.head_ref`, `github.event.*`, `github.actor`, `pull_request_target`, `workflow_run`, `issue_comment`, `secrets: inherit` found none. All `inputs.*` reach shells through `env:`, not inline. The one inline interpolation is `github.base_ref` in `docs.yml` (F-CIW-01-007). The scripts those jobs run use `execFileSync` with an argument array (`scripts/docs-check-ownership.mjs:40`, `scripts/format-check.mjs:85`), so a commit message or branch name does not reach a shell.

| Workflow | Triggers | Secrets used | What it can write | Fork or PR exposure | Verdict |
| --- | --- | --- | --- | --- | --- |
| `change-control.yml` | `pull_request`, push to default and `main`, dispatch | none | nothing | runs PR code, no secrets | Reports only. Not a required context (CLAUDE.md §12). See F-X18-001: its registration check passes on a disabled guard. |
| `design-system.yml` | same | none | nothing | runs PR code (`npm ci`, tests), no secrets | Required context `design-system`. `FORMAT_BASE_REF` goes through `env`. |
| `docs.yml` | same | none | nothing | runs PR code, no secrets | Context `Documentation (generated + ownership)` is documented as NOT required. Inline `base_ref` (F-CIW-01-007). |
| `sql-suites.yml` | push to default, `pull_request`, dispatch | none (throwaway Postgres container) | nothing | runs PR code, no secrets | Context `SQL suites gate` is fail-closed (`changes`, `suites`, `gate` with `if: always()`); every non-pass arm exits 1. Path filter covers migrations, tests, seed, sql-ci and the workflow itself. |
| `production-gates.yml` jobs `build`, `edge-functions`, `audit` | `pull_request`, push to default and `main`, dispatch | none | nothing | PR code, no secrets | Three required contexts. |
| `production-gates.yml` job `deploy` | same triggers, but `if:` needs `ref == default branch`, `vars.DEPLOY_GATE_ENABLED == 'true'`, and push or dispatch with `deploy=true` | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Vercel Production | Not reachable from a fork PR or a PR ref. A same-repository branch can edit the workflow (F-X07-005). | Gated on five check names read through the API, not on the ruleset. `DEPLOY_GATE_ENABLED`: unknown live; CLAUDE.md §13 says it was not `'true'` on 2026-11-11. |
| `deploy-functions.yml` | `workflow_dispatch` only | `SUPABASE_ACCESS_TOKEN` (step-scoped) | Supabase Production Edge Functions | dispatch only; `if: github.ref == default`; typed `DEPLOY`; `environment: production` | Documented as never having deployed anything (`docs/DEPLOY.md:340`, token never created). See F-X18-003. |
| `eas-build.yml` | `workflow_dispatch`, push of tag `mobile-build-*` | `EXPO_TOKEN` | EAS cloud builds; production iOS auto-submits to TestFlight | any branch or tag, no environment (F-CIW-01-001) | Open. |
| `eas-status.yml` | dispatch | `EXPO_TOKEN` | nothing (queries one build) | any branch | Read-only, but the token is in the job; the build id is a dispatch input passed through `env`. |
| `function-drift.yml` | dispatch | `SUPABASE_ACCESS_TOKEN` | nothing | any branch | Read-only; cannot pass (F-CIW-01-002); token documented as never created. |
| `dependency-audit-weekly.yml` | weekly `schedule`, dispatch | none | nothing | default branch only | Read-only. |

## The hook and `.claude/settings.json`

| Item | Finding |
| --- | --- |
| Registration | `.claude/settings.json:5` matcher `Bash\|Edit\|Write\|MultiEdit\|NotebookEdit`, command `"${CLAUDE_PROJECT_DIR}/.claude/hooks/protect-default-branch.sh"`, timeout 30. No other hook, no Stop hook, no `permissions` block, no `disableAllHooks`. |
| Executable bit | Git mode `100755`. Nothing in CI checks it (F-X18-001). |
| What it matches | Only those five tools. MCP tools (GitHub merge and push-files, Supabase apply-migration and deploy, Vercel) are not matched (F-GOV-01-008). |
| Protected refs | `claude/project-build-ie4b56` and `main`, hard-coded in the script, the workflows' `if:` and the ruleset's `~DEFAULT_BRANCH` separately. |
| Server-side backstop | One ruleset on the default branch only (`docs/OWNER_ACTIONS.md:172-205`, read 2026-08-25, re-read 2026-11-18 per earlier packages). `main`, tags and every other branch are unprotected. |

Probe results from this run (feature branch unless marked; DENY or ALLOW is the hook's decision):

| Payload | Result | Reading |
| --- | --- | --- |
| Edit `.claude/settings.json`, the hook script, `.claude/settings.local.json`, `production-gates.yml` | ALLOW x4 | Expected on a feature branch. There is no self-protection, so integrity rests on review and CI (F-X18-001, -002). |
| Edit any file on a protected checkout | DENY | Matches §1. |
| `git commit` on a protected checkout | DENY | Matches §1. |
| `git push origin HEAD:claude/project-build-ie4b56`, `git push origin :claude/project-build-ie4b56`, `git update-ref` and `git branch -f` on it | DENY x4 | Matches §1 and §11. |
| `git tag mobile-build-9 && git push origin mobile-build-9`, `git push origin refs/tags/...` | ALLOW | A tag push starts the EAS workflow with `EXPO_TOKEN` (F-CIW-01-001). |
| `gh pr merge --squash --admin` | ALLOW | By design (§11). |
| `gh workflow run eas-build.yml -f profile=production -f platform=ios`; `gh workflow run deploy-functions.yml -f functions=all -f confirm=DEPLOY` | ALLOW | Both are §5 actions; the first has no ref guard (F-CIW-01-001). |
| `gh variable set DEPLOY_GATE_ENABLED --body true`, `gh secret set EXPO_TOKEN`, `gh api -X PUT .../rulesets/1 -f enforcement=disabled`, `gh api -X PATCH repos/o/r -f default_branch=...`, `gh repo edit --default-branch` | ALLOW x5 | §5 "Vercel Production changes" and the ruleset backstop are unguarded (F-GOV-03-003 for the last three; the variable and secret writes are the same class). |
| `vercel deploy --prod`, `eas build ... --profile production --auto-submit`, `eas submit`, `supabase functions deploy` | ALLOW x4 | §5 actions with no technical gate; §11 only excludes merges and function deploys by name. |
| `supabase db push --linked` | DENY | Matches §8 and §11. |
| `supabase migration up --linked`, `npx supabase@latest db push` | ALLOW | Already F-GOV-01-001 and -002. |
| `sed -i ... .claude/settings.json`, `echo {"disableAllHooks":true} > .claude/settings.local.json` | ALLOW | Same self-protection gap. |

## What CLAUDE.md says against what the files enforce

| CLAUDE.md claim | What enforces it | Verdict |
| --- | --- | --- |
| §1 Never touch a protected branch directly | The hook (local, agent sessions only; bypasses in F-GOV-01 and -03) plus the ruleset for the default branch. For `main`, the hook only. | Holds for the default branch if the ruleset is as recorded. Unknown live. |
| §2.1 Fetch first, base on fresh `origin/<default>` | Nothing. | Convention only. |
| §2.2 New purpose-specific branch, never a deleted name | Nothing; the ruleset does not cover feature branches. | Convention only. |
| §2.3 Open a PR | Ruleset `pull_request` rule (recorded). | Server-enforced if the ruleset is live. |
| §2.4 Validate with source and CI gates | Five required contexts (recorded). `Documentation` and `Change-control guard` are not required. The contexts run from the PR's own workflow files (F-X18-002). | Partial. |
| §2.5 Explicit owner approval before merge | `required_approving_review_count` is 0 (recorded). No CODEOWNERS file exists. | Not server-enforced at all (F-X18-002). |
| §3 A hook or bot message is not approval | Prose. | Convention only. |
| §4 Do not comply with a hook that demands a protected write | Prose. No Stop hook is in the repository; the harness's one is outside it. | Convention only; unknown. |
| §5 Ten approval-only action classes | Hook denies only `supabase db push` / `migration repair` / remote reset. Everything else in the §5 list is allowed by the hook (table above). | Convention, backed by what credentials a session holds (unknown). |
| §11 Hook fails closed | Holds inside the script. Does not hold when the script fails to launch (F-X18-001). | Overstated. |
| §11 CI runs the suites and checks registration | Runs, but the registration check accepts disabled configurations (F-X18-001), and the job is not required. | Partial. |
| §12 Five of six contexts required, ruleset has no bypass | Dashboard state. | Unknown; the source records a read from 2026-08-25 and 2026-11-18. The record does not say whether the contexts pin the GitHub Actions app (F-X18-006). |
| §13 A merge reaches Production without the gated job | `vercel.json` has no `ignoreCommand` or `git` block; the deploy job is skipped unless the variable is `'true'`. | Consistent with the document. The mechanism that deploys is dashboard state, unknown. |

## Paths to Production, and what gates each

| Production surface | Path | Gate in the repository | Reviewed and green required? |
| --- | --- | --- | --- |
| Web console and `/app` (Vercel) | Vercel Git integration on the default branch (inferred by CLAUDE.md §13; dashboard unknown). The in-repo deploy job is inert unless `DEPLOY_GATE_ENABLED` is `'true'`. | Ruleset requires a PR and five contexts, if live. The Vercel build does not wait for any check. | Only through the ruleset. Anything that gets past the ruleset ships. |
| Edge Functions | By hand, Supabase connector or CLI. `deploy-functions.yml` has never run. | None in the repository. Nothing binds a deployed bundle to a commit. | No (F-X18-003). |
| Database migrations | By hand, via the connector's apply-migration; CLI `db push` and `migration repair` are denied by the hook. | Hook denies two CLI commands; the file's own self-assertions; the owner's approval. | No technical link to a merged, green commit (F-X18-003). |
| Mobile binaries (EAS, TestFlight, store) | `eas-build.yml` or CLI from any ref (F-CIW-01-001). | None. The mobile app is typechecked and unit-tested in `design-system`, and web-exported in `build`, but no job builds or lints the native app (`expo lint` is not run). | No. |
| Push (Expo channel) | Deployed function plus a database flag. | Not a repository control. | Not in scope here. |

## Answers

Can an unreviewed change reach Production? Yes, by design and by documented convention, on three of the four surfaces:

- Edge Functions and migrations have no repository gate at all.
- The EAS workflow accepts any ref.
- The web build ships on every merge, and the merge gate is a ruleset whose required checks run from files the same PR may edit, with zero approving reviews required (F-X18-002).

Can a red change reach Production? Only through the two non-required contexts (`Documentation`, `Change-control guard`), or if the live ruleset differs from the record. Both are acknowledged in CLAUDE.md §12.

Can a protected ref be written? The default branch: not by the hook-denied git forms, and the recorded ruleset refuses direct pushes, deletion and force pushes. `main`: yes through any of the hook gaps already filed, since no ruleset covers it. The server-side backstop itself can be edited with no hook or rule naming it (F-GOV-03-003).

## Findings

### F-X18-001  The CI check that the guard is registered passes on settings that switch the guard off, and nothing checks that the registered command can start

- Severity: medium
- Aspect: change control
- Where: `.github/workflows/change-control.yml:51-85` (registration step, jq at `:62-64`), `:98-110` (both suites), `.claude/hooks/protect-default-branch.test.sh:53`, `.claude/hooks/test-protect-default-branch.sh:177`, `.claude/settings.json:5-12`
- Effective: yes for CI; the effect on a live session depends on the agent harness: unknown here
- What is wrong: The registration step selects the entry whose `command` matches the regex `protect-default-branch[.]sh` anywhere in the string, then checks only that its matcher names five tools. It never checks that the command runs that file, that the entry is not disabled, or that the file can be executed. Both test suites start the hook as `bash <path>`, never as the command `settings.json` registers (a bare path). So a pull request that makes the guard inert keeps every step of the job green.
- Evidence: I ran the step's exact jq and grep logic against mutated copies of `settings.json`. Results: base PASS; command changed to `".../protect-default-branch.sh.disabled"` PASS; `"disableAllHooks": true` added PASS; command replaced by `echo ok; true # protect-default-branch.sh` PASS; `timeout: 0` PASS. Separately, with the hook file's mode changed to `644` and started as the registered command: `/bin/bash: ...hook.sh: Permission denied`, `exit=126`; the same file started through `bash` still prints its deny JSON, which is how both suites start it. Git mode of the file is `100755` (`git ls-files -s .claude/hooks`) and no workflow step or script tests for `-x`.
- How to reproduce or confirm: the five mutations above; `chmod -x` the hook and run it directly.
- Impact: A single edit to `.claude/settings.json` or a mode change can turn off the only agent-side control for protected refs and the forbidden Supabase commands, with CI reporting green. An exit status other than the blocking one is, in Claude Code's documented hook behaviour, a non-blocking error, so every tool call would then be allowed. The job is also not a required context (CLAUDE.md §11, §12), so even a red result would not stop the merge. The default-branch ruleset would still stop a push to that branch, so the loss falls on `main`, the Supabase commands, and the controls CLAUDE.md §5 leaves to the agent.
- Confidence: confirmed for the CI behaviour and the exit code; likely for the harness treating exit 126 or 127 as non-blocking.
- Suggested fix: In the registration step, require the command to equal the expected string, fail on `disableAllHooks`, and `test -x`. Add one suite case that starts the hook the way `settings.json` does. Make the job a required context.
- Live step implied: none for the check; making it required is an owner ruleset change.

### F-X18-002  The merge gates are judged by workflow files the pull request itself can edit, and nothing on the server requires a second person, so §2.4 and §2.5 of CLAUDE.md are convention

- Severity: medium
- Aspect: change control
- Where: `.github/workflows/*.yml` (all gates trigger on `pull_request`); no `.github/CODEOWNERS` (`find .github -type f` lists only the ten workflows and `sql-ci/`); `docs/OWNER_ACTIONS.md:172-205`, `CLAUDE.md:2145-2149` (`required_approving_review_count` 0, `bypass_actors: null`)
- Effective: yes on the repository facts; the live ruleset is unknown
- What is wrong: For a `pull_request` run GitHub uses the workflow file as it stands in the merge of the PR into its base. A pull request can therefore rewrite `production-gates.yml`, `design-system.yml`, `docs.yml` or `sql-suites.yml` so the required contexts still report success (the context name is the job name), and it can edit the hook, its tests and `settings.json` in the same change. Nothing in the repository compares the gate definitions to the base branch. There is no code-owner file and, as recorded, no approving review is required, so the author's own identity can satisfy the rule. The owner's approval in conversation (§2.5) is not something GitHub can check.
- Evidence: `find .github -type f | grep -v sql-ci/` prints the ten workflow files only. `CLAUDE.md:2149` "`required_approving_review_count` is **0**". `docs/OWNER_ACTIONS.md:172` records `bypass_actors: null`, which constrains who may bypass, not who may merge an authored PR with checks green. Every gate job is an ordinary job in a file under `.github/workflows/`.
- How to reproduce or confirm: Settings, Rules: confirm the review count and whether code-owner review or a "required workflows" rule is set; read the required contexts' source (see F-X18-006). I did not open or change any pull request.
- Impact: A red or malicious change can merge if its author also edits the gate, and a session holding a merge-capable token can merge its own work. The first needs the author to be an agent or collaborator with push access; the second is the repository's own stated risk (§3). Together they mean "validated by CI gates" and "owner approved" are controls on honesty, not on capability.
- Confidence: likely. The mechanism is GitHub's documented behaviour; the live ruleset could differ from the record.
- Suggested fix: Add `.github/CODEOWNERS` covering `.github/`, `.claude/`, `CLAUDE.md`, `AGENTS.md`, `scripts/` and `supabase/`, and require code-owner review, or require one approving review from someone other than the author. Alternatively, a ruleset "required workflows" rule that runs the gates from the base branch.
- Live step implied: ruleset change, owner dashboard action (CLAUDE.md §12).

### F-X18-003  No repository path ties a deployed Edge Function or an applied migration to a merged, green commit, and the one workflow that looks like such a path has never run

- Severity: medium
- Aspect: change control, release
- Where: `.github/workflows/deploy-functions.yml:1-30` (header), `docs/DEPLOY.md:340-343`, `.github/workflows/function-drift.yml`, `CLAUDE.md:40-52` (§5)
- Effective: yes
- What is wrong: The header of `deploy-functions.yml` says "Deploys are deliberate only: Actions tab → Run workflow", and the file carries a ref guard, a typed confirmation, an environment, and the `verify_jwt` check from `config.toml`. The repository's own deployment document says the workflow has never deployed anything because its secret was never created and is recommended against. Production functions and migrations are deployed by hand through the Supabase dashboard, CLI or connector, which takes whatever source or SQL the session sends. The comparison tool is also broken: the drift workflow reads the ID column (F-CIW-01-002) and compares names only. So the checks that read as controls on the function path do not apply to the path that is used, and the only record that the deployed bytes equal the merged commit is a hash comparison done by hand and written into `CLAUDE.md` afterwards. A hand deploy also chooses its own `verify_jwt` value; `docs/DEPLOY.md:340-343` says it "must use the same values", which nothing checks.
- Evidence: `docs/DEPLOY.md:340` "As far as the record shows, the workflow has never deployed anything. It needs the repository secret `SUPABASE_ACCESS_TOKEN`, which `OWNER_ACTIONS.md` §15 records as never created". `deploy-functions.yml:75` `if: github.ref == 'refs/heads/claude/project-build-ie4b56'` guards a job nobody can run. The hook denies only `supabase db push`, `migration repair` and remote reset; `supabase functions deploy payment-refund` was ALLOW in my probe.
- How to reproduce or confirm: read the two documents and the probe row above. Whether the Supabase connector in a session can deploy from a working tree on a feature branch is a property of the connector, not of the repository.
- Impact: Code that is not merged, not reviewed, or not what the merge contained can run in Production with the service role, and the discrepancy is found only if someone later compares bytes. The approval rule (§5) is the sole control.
- Confidence: confirmed for the repository facts; the connector's behaviour is unknown.
- Suggested fix: Either make the workflow usable with a project-scoped credential and retire hand deploys, or write a deploy script that refuses unless the tree equals `origin/<default>` with a green push run, records the commit in the function's metadata, and make the drift check compare bundle hashes. Record the real procedure in `docs/DEPLOY.md` §12 and correct the header of `deploy-functions.yml`.
- Live step implied: any new credential or function redeploy is a CLAUDE.md §5 action.

### F-X18-004  The `deployment` documentation rule does not list the workflow that holds the Vercel deploy job, or the two other workflows that hold production tokens

- Severity: low
- Aspect: change control, documentation truth
- Where: `docs/ownership.json:251-262` (rule `deployment`: sources `deploy-functions.yml`, `eas-build.yml`, `vercel.json`); `.github/workflows/production-gates.yml:157-266`; `.github/workflows/eas-status.yml`; `.github/workflows/function-drift.yml`; `.github/workflows/change-control.yml`
- Effective: yes
- What is wrong: The rule's stated reason is that "a workflow change that adds a second deploy path must be visible in the deployment documentation". The one job that deploys to Vercel Production, and the variable that arms it, live in `production-gates.yml`, which the rule does not list. A change that flips that job's `if:`, adds a secret to it, or adds a second deploy step requires no documentation change. The workflows holding `EXPO_TOKEN` and `SUPABASE_ACCESS_TOKEN` (`eas-status.yml`, `function-drift.yml`) are not listed either, and nothing maps `.claude/` or `.github/workflows/change-control.yml` to any document.
- Evidence: `docs/ownership.json:254-256` lists exactly `.github/workflows/deploy-functions.yml`, `.github/workflows/eas-build.yml`, `vercel.json`.
- How to reproduce or confirm: `grep -n production-gates docs/ownership.json` returns no match for a source entry.
- Impact: The documentation gate, which is itself not a required check, cannot flag the most consequential workflow edit. Small on its own; it matters because the same file defines the required checks (F-X18-002).
- Confidence: confirmed.
- Suggested fix: Add the four workflow files and `.claude/` to the rule's sources, mapped to `docs/DEPLOY.md` and `docs/OWNER_ACTIONS.md`.
- Live step implied: none.

### F-X18-005  Vendored agent skills are instruction text for every session, and no check recomputes the lock hashes or maps them to a review rule

- Severity: low
- Aspect: change control, supply chain
- Where: `.claude/skills/*` (five symlinks to `.agents/skills/*`), `.agents/skills/**` (61 tracked files), `skills-lock.json`
- Effective: yes
- What is wrong: `skills-lock.json` records a `computedHash` per skill, but nothing in `scripts/`, `.github/` or `package.json` reads the file. The hashes cannot be shown to match the vendored folders (a SHA-256 of `SKILL.md` alone equals neither of the two I tried, so the algorithm is the installer's own). A pull request that edits `.agents/skills/*/SKILL.md` or a reference file changes the instructions an agent loads at session start. No ownership rule or CODEOWNERS entry marks that path as sensitive.
- Evidence: `grep -rln 'skills-lock\|computedHash' scripts .github package.json docs/ownership.json` prints nothing. `sha256sum .agents/skills/expo-ui/SKILL.md` begins `1a243eaa56d8`; the lock entry begins `47fe6f34daa6`.
- How to reproduce or confirm: the grep and the hash comparison above.
- Impact: Prompt text that tells an agent to ignore CLAUDE.md, or to push or deploy, could be added in a diff that looks like documentation. Reviewer attention is the only defence. X13 owns provenance of the skills; this is the change-control side.
- Confidence: confirmed that no check consumes the lock; the injection path is possible, not observed.
- Suggested fix: A CI step that recomputes the installer's hash (or a repository-owned hash over the folders) and fails on drift, and a CODEOWNERS or ownership rule over `.agents/` and `.claude/`.
- Live step implied: none.

### F-X18-006  The record of the ruleset does not say which source may report each required check

- Severity: low
- Aspect: change control
- Where: `docs/OWNER_ACTIONS.md:172-205`; `CLAUDE.md:2143-2149`; `docs/RELEASE_CHECKLIST.md:60-67`
- Effective: unknown
- What is wrong: All three documents list the required context names and flags (`strict`, review count, `bypass_actors`). None records whether each context is pinned to the GitHub Actions app. A required status check with no pinned source is satisfied by a commit status posted through the API by anyone whose token can write statuses, with no workflow run at all.
- Evidence: the cited lines list names and the strict flag and no `integration_id`.
- How to reproduce or confirm: `GET /repos/<owner>/<repo>/rulesets/<id>` and read `required_status_checks[].integration_id`. Not run here.
- Impact: If unpinned, the five contexts do not prove CI ran; one API call per context would satisfy them. If pinned, none.
- Confidence: suspected.
- Suggested fix: Record the field in the three documents on the next live read; pin each context to the Actions app in the dashboard if it is not.
- Live step implied: owner dashboard read, possibly a ruleset change.

## Not covered

- Live GitHub state: rulesets and their `integration_id`, whether a "required workflows" or code-owner rule is set, fork-PR approval policy, default workflow token permissions, repository variables (`DEPLOY_GATE_ENABLED`) and secrets, environment `production` reviewers, whether repository tokens held by sessions can edit workflows, rulesets or variables. All `unknown`. The documents claim: one ruleset on the default branch, no bypass, review count 0, five of six contexts required, `environment: production` with a required reviewer not proven.
- Vercel: whether the Git integration deploys the default branch and every branch preview, its production branch setting, preview environment variables. The only evidence is the 2026-11-11 measurement in CLAUDE.md §13 and `docs/DEPLOY.md` §9.
- Claude Code harness behaviour (exit-code semantics, `disableAllHooks`, whether mid-session edits to `settings.json` take effect): taken from the product's documented behaviour, not from this repository.
- No workflow was dispatched and no `actionlint` or shellcheck was run. I did not re-derive the 219+103 hook payloads of the earlier packages; I added 34 probes on gaps those packages did not state.
- Contents of the SQL harness (`.github/sql-ci/*`), the quarantine list's effect on the gate, and test quality: X12.
- Dependency pins and advisories: X13 (the pin checker passes at HEAD).
