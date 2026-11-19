# CIW-01 findings: CI workflows

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `change-control.yml` (1-119), `dependency-audit-weekly.yml`
(1-68), `deploy-functions.yml` (1-185), `design-system.yml` (1-152), `docs.yml`
(1-102), `eas-build.yml` (1-168), `eas-status.yml` (1-113), `function-drift.yml`
(1-130), `production-gates.yml` (1-269), `sql-suites.yml` (1-271), all under
`.github/workflows/`.

Method. Every workflow was parsed with PyYAML to list triggers, top-level and
job permissions, job names and environments. Every `uses:` SHA was resolved
against the named action's public tag list with `git ls-remote --tags` (a
read of public action repositories; the project repository was not
contacted). The change-control registration step was extracted and run
against the tree (`registered for: Bash|Edit|Write|MultiEdit|NotebookEdit`),
`node scripts/check-workflow-pins.mjs` was run (`10 workflow(s), every action
SHA-pinned and every downloaded tool exact`) and its exported `findViolations`
was probed with crafted lines, the deploy workflow's `jwt_flag` function was
extracted and run for every function directory, and
`deployFunctionsWiring.test.ts` was run (11 passed). The Supabase CLI's
`functions list` table format was read from the CLI source at tag `v2.122.0`.
No workflow was dispatched, nothing was deployed and nothing live was read. No
actionlint or shellcheck binary is installed, so neither was run.

No critical or high findings.

All five action SHAs belong to the named action and to the tag the comment
names (or a later point release of it):

| Action                    | SHA (8)        | Tags at that SHA |
| ------------------------- | -------------- | ---------------- |
| `actions/checkout`        | `d23441a4`     | `v6`, `v6.1.0`   |
| `actions/setup-node`      | `24997072`     | `v6`, `v6.5.0`   |
| `supabase/setup-cli`      | `ab058987`     | `v1.7.1`         |
| `expo/expo-github-action` | `eab7a230`     | `9.0.0`          |
| `denoland/setup-deno`     | `22d081ff`     | `v2.0.5`         |

No workflow uses `pull_request_target`, `workflow_run` or `issue_comment`
(searched; the same search finds `pull_request` four times in `docs.yml`), every
workflow declares `permissions: contents: read` at the top, and the only
job-level widening is `checks: read` on the Vercel deploy job.

### F-CIW-01-001 A production EAS build with TestFlight auto-submit can be started from any branch or tag, with no confirmation and no environment

- Severity: medium
- Aspect: change control, release
- Where: `.github/workflows/eas-build.yml:7-22` (triggers), `:31-37` (job `build`, no `if:` and no `environment:`), `:139-168` (step `Submit EAS build`)
- Effective: yes
- What is wrong: the workflow has no ref guard, no typed confirmation and no environment, so a `workflow_dispatch` against any branch with `profile: production`, `platform: ios` (or `all`) uploads that branch's working tree to EAS and queues it for App Store Connect/TestFlight. A pushed `mobile-build-*` tag on any commit also runs it (preview profile) with `EXPO_TOKEN`. Its sibling `deploy-functions.yml` has all three controls for the same class of action.
- Evidence: `eas-build.yml:7-8` `on:` / `workflow_dispatch:`; `:20-22` `push:` / `tags:` / `- 'mobile-build-*'`; the job at `:31-37` carries only `runs-on`, `timeout-minutes` and `defaults`; `:153` `eas build --platform ios --profile production --auto-submit --non-interactive --no-wait`. Compare `deploy-functions.yml:75` `if: github.ref == 'refs/heads/claude/project-build-ie4b56'`, `:85` `environment: production`, `:94` `if [ "${CONFIRM}" != "DEPLOY" ]; then`. PyYAML listing: `eas-build.yml ... [('build', None, None, None)]` (no name, no job permissions, no environment). CLAUDE.md §12 states the only ruleset governs the default branch alone, so tags and feature branches are unprotected.
- How to reproduce or confirm: read the job keys (`python3 -c 'import yaml;print(yaml.safe_load(open(".github/workflows/eas-build.yml"))["jobs"]["build"].keys())'` prints `runs-on, timeout-minutes, defaults, steps`). Do not dispatch it.
- Impact: CLAUDE.md §5 lists "EAS/APK/TestFlight/store builds" as owner-approval actions. Anyone, or any agent session, holding a token that can dispatch workflows can put unreviewed feature-branch code in front of TestFlight testers and consume a build number, by choosing a dropdown value; nothing in the workflow distinguishes this from an approved release.
- Confidence: confirmed for the workflow's shape; unknown who holds dispatch rights today (repository settings are dashboard state).
- Suggested fix: add the same three controls as `deploy-functions.yml` for the production profile: restrict to the default branch, require a typed confirmation input, and declare an environment so reviewers can be added; consider removing the tag trigger.
- Live step implied: adding environment reviewers is a dashboard change (owner).

### F-CIW-01-002 The drift check reads the ID column, not the function name, so it cannot pass once armed

- Severity: low
- Aspect: correctness, observability
- Where: `.github/workflows/function-drift.yml:94-100` (step `List deployed functions and diff against the repository`), `:106-107`
- Effective: no (the workflow stops at `:81-84` because `SUPABASE_ACCESS_TOKEN` does not exist, per its own header)
- What is wrong: `awk 'NR > 1 && $1 != "" { print $1 }'` takes the first whitespace token of each table row. The Supabase CLI renders `functions list` with `ID` as the first column, so the token is the function's UUID, which also passes the slug filter `^[a-z0-9][a-z0-9-]*$`. Every repository entrypoint is then reported missing and every UUID reported extra.
- Evidence: CLI source at tag `v2.122.0`, `apps/cli/src/commands/functions/list/list.format.ts`: `["ID", "NAME", "SLUG", "STATUS", "VERSION", "UPDATED_AT (UTC)"]`, rendered by `renderGlamourTable`, whose fixture test shows rows as `"   Southeast Asia (Singapore) | true | ..."` (first column first, `|`-separated). A reconstructed table run through the workflow's exact pipeline produced `0b0d48f6-5b6f-4a2e-9a63-1c2d3e4f5a6b` in `deployed.txt` and no name.
- How to reproduce or confirm: feed a table in that format to `awk 'NR > 1 && $1 != "" { print $1 }' | sort | grep -E '^[a-z0-9][a-z0-9-]*$'`; or run `supabase functions list` against a local or test project and compare.
- Impact: the day the token is added, the tool meant to answer "which functions are deployed" fails loudly every run with a wrong answer, which is the always-red pattern its own header (`:39-41`) warns against.
- Confidence: likely; confirmed against the CLI's own source and fixtures, not against a real run of the CLI.
- Suggested fix: use `supabase functions list -o json` and read the slug field, or select the SLUG column by header.
- Live step implied: none.

### F-CIW-01-003 "Every downloaded tool is pinned" is enforced only against the literal `latest`; the PostGIS service image and Deno's remote imports still float

- Severity: low
- Aspect: supply chain, truth of claims
- Where: `.github/workflows/change-control.yml:112-119` (step `Every action and downloaded tool is pinned`), `.github/workflows/sql-suites.yml:126` (`image: postgis/postgis:16-3.4`) and `:210`, `.github/workflows/production-gates.yml:113` and `:121` (`deno check --no-lock`, `deno test --no-lock`)
- Effective: yes
- What is wrong: the step's comment and name claim every tool a workflow downloads is pinned to an exact version. The checker it runs flags only `@latest` and `<input>: latest`, so a version-less `npx tool`, a range, or a container image tag is accepted. The SQL job's service image is a movable tag, not a digest, and the Edge Function typecheck and tests run with `--no-lock` (there is no `deno.lock` or `deno.json` in the tree) while ten imports name `npm:@supabase/supabase-js@2`, a major range.
- Evidence: `scripts/check-workflow-pins.mjs:77` `if (/@latest\b/.test(line))` and `:80` `/^\s*([A-Za-z0-9_-]+):\s*['"]?latest['"]?\s*$/`. Probing `findViolations`: `"npx --yes vercel deploy --prod" => 0`, `"image: postgis/postgis:16-3.4" => 0`, `"version: 2.x" => 0`, `"eas-version: \">= 25\"" => 0`; known positives `"uses: actions/checkout@v6" => 1`, `"run: npx vercel@latest" => 1`. `git ls-files | grep -iE 'deno\.(lock|json)'` printed nothing; `grep -rhoE "from ['\"](npm:...)" supabase/functions` counted `10 from 'npm:@supabase/supabase-js@2`.
- How to reproduce or confirm: `node --input-type=module -e 'import {findViolations} from "./scripts/check-workflow-pins.mjs"; console.log(findViolations("t.yml","        image: postgis/postgis:16-3.4"))'` prints `[]`.
- Impact: small today. None of the floating items runs beside a secret (the SQL and Deno jobs hold none). The gap is that the claim reads as complete, so a future `npx some-cli` without a version in a credential-holding job would pass the check. The floating `supabase-js@2` also means CI typechecks against whatever 2.x is current, not necessarily what a deploy bundles.
- Confidence: confirmed.
- Suggested fix: pin the service image by digest, give the Edge Functions a lockfile (or exact versions), and make the checker require an explicit version on `npx`/`image:` lines rather than only refusing `latest`; or narrow the step's claim.
- Live step implied: none.

### F-CIW-01-004 The deploy workflow's comment says the production environment gate is inert on a "free private plan", but the repository is documented as public

- Severity: low
- Aspect: truth of comments, change control
- Where: `.github/workflows/deploy-functions.yml:77-85` (job `deploy`)
- Effective: unknown (depends on live repository visibility and whether a `production` environment with reviewers exists)
- What is wrong: the comment states that required reviewers "need GitHub Pro/Team" and that "On the current free private plan this line is inert". `docs/OWNER_ACTIONS.md:710` says "And this repository is public", and `function-drift.yml:27` speaks of "a PUBLIC repository's secrets". GitHub's documentation says environments, including protection rules, are available on the Free plan for public repositories. The comment also cites "CLAUDE.md → Enforcement", a section that does not exist, and "docs/OWNER_ACTIONS.md §3.1", whose §3 is "Backup / PITR / restore capability". CLAUDE.md §12 asks that the plan story not be repeated as a current enforcement fact.
- Evidence: `:81-84` `# NOTE: required reviewers on environments need GitHub Pro/Team. On the` / `# current free private plan this line is inert — it does NOT gate anything` / `# yet (see CLAUDE.md → Enforcement, and docs/OWNER_ACTIONS.md §3.1).`; `docs/OWNER_ACTIONS.md:66` `## 3. Backup / PITR / restore capability`; GitHub docs (manage environments): "Users with GitHub Free plans can only configure environments for public repositories."
- How to reproduce or confirm: read Settings, Environments in the repository (owner, read-only) to see whether `production` exists and has required reviewers.
- Impact: an operator reading the comment concludes the environment can never gate a deploy and is unlikely to add reviewers that would in fact work; or, if a reviewer is configured, the comment makes the gate look absent. Either way the reader is misled about the one server-side control on a production deploy path.
- Confidence: confirmed that the comment contradicts the repository's own documents and cites missing sections; unknown which is true live.
- Suggested fix: replace the comment with what is verifiable from source, point at `docs/OWNER_ACTIONS.md §15`, and record the live environment state in an owner-action note.
- Live step implied: a read of repository settings; adding reviewers is an owner dashboard change.

### F-CIW-01-005 The status poller's loop outlives its job timeout, so its own timeout branch is unreachable

- Severity: low
- Aspect: correctness, failure
- Where: `.github/workflows/eas-status.yml:43` (`timeout-minutes: 10`), `:83-113` (step `Poll EAS build until it finishes`)
- Effective: yes
- What is wrong: the loop runs up to 40 polls with `sleep 30` after each, at least 20 minutes plus the time of each `eas build:view`, inside a job capped at 10 minutes. A build that is still running after about 10 minutes therefore ends with the job cancelled by the runner, and the `echo "Timed out; build still not terminal."` line is never reached. If it were reached, the step would exit 0 (the script starts with `set +e` and has no failing exit after the loop), reporting a green run for an unknown result. A wrong build id or an auth failure also spins for the whole budget, printing `status=unparsed`.
- Evidence: `:43` `timeout-minutes: 10`; `:89` `for i in $(seq 1 40); do`; `:111` `sleep 30`; `:113` `echo "Timed out; build still not terminal."` as the last line; `:88` `set +e`.
- How to reproduce or confirm: arithmetic from the lines above (40 × 30 s = 20 min > 10 min).
- Impact: a cosmetic-to-confusing failure for the operator polling a long iOS build; no production effect.
- Confidence: confirmed.
- Suggested fix: make the loop budget fit the job (or raise the job timeout) and `exit 1` after the loop.
- Live step implied: none.

### F-CIW-01-006 Several workflow header comments no longer describe their workflow

- Severity: low
- Aspect: truth of comments
- Where: `.github/workflows/function-drift.yml:6-7`; `.github/workflows/docs.yml:3` and `:66`; `.github/workflows/design-system.yml:11-12`
- Effective: yes (comments only)
- What is wrong: `function-drift.yml:6-7` says "deploy-functions.yml covers 4 of the 22 functions in supabase/functions/. The other 18 reach production by hand"; the deploy workflow's `all` set is now seven functions (`deploy-functions.yml:160`), it accepts any named function (`:164-170`), and the tree has 24 directories with an `index.ts`. `docs.yml:3` says "Two checks" and `:66` says "All three scripts", but the job runs four scripts (`:71`, `:81`, `:89`, `:102`) and `:83` itself calls one of them "The fourth member". `design-system.yml:11-12` says it is "Deliberately scoped to what this PR introduced. It does not gate unrelated pre-existing code", while the job runs the full web typecheck (`:146`), the full mobile typecheck (`:149`) and the whole unit suite (`:152`).
- Evidence: the quoted lines; `ls -d supabase/functions/*/` filtered to directories with `index.ts` counted 24.
- How to reproduce or confirm: read the cited lines beside the steps they describe.
- Impact: low; a reader gets a wrong picture of what the deploy path covers and what the design-system gate checks.
- Confidence: confirmed.
- Suggested fix: update the three headers.
- Live step implied: none.

### F-CIW-01-007 `docs.yml` interpolates `github.base_ref` straight into a shell command

- Severity: info
- Aspect: inputs, CI injection
- Where: `.github/workflows/docs.yml:95-97` (step `Fetch the base branch`)
- Effective: yes
- What is wrong: `run: git fetch --no-tags origin "${{ github.base_ref }}"` places the base branch name in the script text, the injection pattern PLAN.md §5.7 asks to flag; the same file and `design-system.yml:142` pass the value through `env:` instead. Git ref names may contain `$`, `(`, `)`, `;`, backticks and double quotes.
- Evidence: the quoted line; `grep -n 'run: .*\${{' .github/workflows/*.yml` finds only this line.
- How to reproduce or confirm: read the step.
- Impact: negligible: the base branch must already exist in this repository, so only someone with write access could choose its name, and the job holds no secret and a read-only token. The step is also redundant, since `fetch-depth: 0` at `:57` already fetches every branch.
- Confidence: confirmed.
- Suggested fix: pass the value through `env:` like the next step, or drop the step.
- Live step implied: none.

### F-CIW-01-008 The status poller prints the build artifact URL into the Actions log of a public repository

- Severity: info
- Aspect: data
- Where: `.github/workflows/eas-status.yml:103-108`
- Effective: unknown
- What is wrong: the final summary prints `.artifacts` and `.artifacts.applicationArchiveUrl // .artifacts.buildUrl` to the job log. If the repository is public (`docs/OWNER_ACTIONS.md:710`), anyone can read Actions logs, and so anyone can fetch the APK of a preview build.
- Evidence: `:106` `printf '%s' "$JSON" | jq '.artifacts'`; `:108` `printf '%s' "$JSON" | jq -r '.artifacts.applicationArchiveUrl // .artifacts.buildUrl // "none"'`.
- How to reproduce or confirm: whether an EAS artifact URL needs an Expo login was not checked, and repository visibility was not read live.
- Impact: a preview APK contains only public client values (the publishable key in `eas.json`), so the exposure is the unreleased build itself.
- Confidence: suspected; settled by checking visibility and whether the URL needs authentication.
- Suggested fix: print the build page URL (which needs an Expo login) instead of the archive URL, or mask it.
- Live step implied: none.

### F-CIW-01-009 The Vercel deploy gate trusts a check run by name, and a later merge can cancel an in-flight deploy

- Severity: info
- Aspect: change control, concurrency
- Where: `.github/workflows/production-gates.yml:20-22` (concurrency), `:156-243` (job `deploy`, step `Wait for every production gate on this commit`)
- Effective: no (CLAUDE.md §13 records `DEPLOY_GATE_ENABLED` as not `'true'`, so the job is skipped; not re-read live)
- What is wrong: the wait selects `.check_runs[] | select(.name == $n) | sort_by(.started_at) | last`, so any check run with a matching name on the commit satisfies it, whatever app or workflow created it. Separately, `cancel-in-progress: true` on group `production-gates-${{ github.ref }}` means a second push to the default branch cancels the first run, including its deploy job if it is mid-`vercel deploy`. The wait also reads at most 100 check runs without paging, which fails closed (a missing gate times out).
- Evidence: `:21-22` `group: production-gates-${{ github.ref }}` / `cancel-in-progress: true`; `:219` `[ .check_runs[]? | select(.name == $n) ] | sort_by(.started_at) | last`; `:211` `check-runs?per_page=100`.
- How to reproduce or confirm: read the lines; no run needed.
- Impact: none while the gate is off. If it is turned on, a workflow added on a branch with a job named `SQL suites gate` could not affect a default-branch commit without first being merged, so the practical risk is the cancelled deploy.
- Confidence: confirmed for the logic; effect on a cancelled `vercel deploy` not tested.
- Suggested fix: when the gate is enabled, filter by `app.slug == "github-actions"` and give the deploy job its own non-cancelling concurrency group.
- Live step implied: none.
