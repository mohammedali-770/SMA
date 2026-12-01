# CIW-01 second read: CI workflows

Second, independent read of all ten files of package CIW-01 (`.github/workflows/*.yml`, 1,577 lines), pinned commit `fe53628`. Lenses: PLAN section 5.1 on every line and section 5.7. Every file was read from disk from line 1 to the last line, and its blob was re-hashed with `git hash-object` against `ledger.tsv`: all ten match. All ten files are byte-identical in the current tree (`diff -q` against `auditcur3` at `50a2241`), so no finding below has been fixed since the pinned commit.

**Independence disclosure.** While looking for local documentation of the `supabase functions list` output format, I ran a repository-wide `grep` that did not exclude `docs/readiness/.../results/`. It printed three matching lines from the first reader's `results/findings/CIW-01.md` (about the `awk '$1'` column in `function-drift.yml`) and two lines from `results/cross/`. I did not open those files and did not read anything else under `results/`. I had already formed the `function-drift.yml` observation (S006) from my own reading before that grep; its confidence is stated from my own knowledge of the CLI, not from theirs. Nothing else in this file was influenced by what I glimpsed.

Checked and found correct (positive evidence, so the findings below are not the whole picture):

- Every job's `permissions` is `contents: read`; the only widening is `checks: read` on the Vercel deploy job (`production-gates.yml:168-170`). No workflow uses `pull_request_target`, `id-token` or `secrets: inherit`.
- Every `${{ }}` that carries user-controlled text into a shell is routed through `env:` except the one in S008. Secrets appear only in step-scoped `env:` (`deploy-functions.yml:124`, `production-gates.yml:174-176,261-263`) or in the `expo-github-action` `token:` input.
- The six job names that CLAUDE.md section 12 lists as intended required contexts are emitted exactly: `design-system` (job id, no `name:`), `Production build (Vite + Expo web export)` (`production-gates.yml:26`), `Edge Function typecheck (Deno)` (`:98`), `Dependency audit (high+)` (`:124`), `SQL suites gate` (`sql-suites.yml:232`), `Documentation (generated + ownership)` (`docs.yml:44`).
- The `SQL suites gate` job fails closed on every arm I could construct: `changes` not success, `suites` skipped with `relevant` unset or `true`, `suites` failed or cancelled (`sql-suites.yml:250-271`).
- `deploy-functions.yml` is `workflow_dispatch` only, has a default-branch `if`, a typed `DEPLOY` confirmation, no default function list, and reads `verify_jwt` from `supabase/config.toml` (`:75,88-102,140-155`); `deployFunctionsWiring.test.ts` pins that parser. The `all` list (`:160`) is the seven `payment-*` directories, matching `ls supabase/functions`.
- The cron `23 4 * * 1` in `dependency-audit-weekly.yml:33` is Monday 07:23 in Riyadh as its comment says.
- Every script, npm script and file the workflows call exists in the pinned tree (`scripts/audit-*-high.mjs`, `scripts/check-workflow-pins.mjs`, `scripts/format-check.mjs`, `e2e/playwright.config.ts`, `.github/sql-ci/run.sh`, the three `.claude/hooks/*.sh`, `logo:check`, `play-*:check`).

## Findings

### F-CIW-01-S001 The "guard is still registered" check passes for a hook that no longer runs the guard

- Severity: medium
- Aspect: CI and guard wiring (PLAN 5.7), tests that cannot fail (PLAN 3.2), truth of comments (5.1 item 8)
- Where: `.github/workflows/change-control.yml:51-85` (the jq selection at `:62-66`, the empty test at `:68-71`, the alternatives loop at `:79-84`); `.claude/settings.json` (registration)
- Effective: yes
- What is wrong: The step is meant to prove that the harness is still wired to `protect-default-branch.sh` (its own comment: "A guard that passes its own tests but is no longer wired into the harness protects nothing"). It selects the PreToolUse entry whose hook `command` merely matches the regular expression `protect-default-branch[.]sh`, then checks that entry's `matcher` names five tools. It never checks that the command executes that file. Any command string containing the file name satisfies it, including a no-op or a comment. It does not look for `disableAllHooks` either. The behaviour suites (`protect-default-branch.test.sh:53`, `test-protect-default-branch.sh:177`) call the hook script directly with `bash "$HOOK"`, never through `settings.json`, so nothing else in CI notices.
- Evidence: `change-control.yml:64`: `| select(any(.hooks[]?; (.command // "") | test("protect-default-branch[.]sh")))`. Known positive first, on the real settings file: the exact jq program prints `Bash|Edit|Write|MultiEdit|NotebookEdit`. Then three mutants of a copy of `.claude/settings.json`, same jq program, each still printing that full matcher (so the step would continue and pass): (A) `command` set to `true # protect-default-branch.sh`; (B) a top-level `"disableAllHooks": true` added; (C) `command` set to `/nonexistent/protect-default-branch.sh`. Control mutant D (the entry moved from `PreToolUse` to `PostToolUse`) prints nothing, so the check can fail, but only for that one shape.
- How to reproduce or confirm: copy `.claude/settings.json` to a scratch directory, apply each mutation with `jq`, and run the program from `change-control.yml:62-66` on the copy with `jq -r`. Local only.
- Impact: A pull request that edits `.claude/settings.json` so the guard silently stops running (a wrong path, a no-op command) keeps `Change-control guard` green, and CLAUDE.md section 11 says this very job asserts the registration. The guard is defence in depth and the repository ruleset is the primary barrier, so this weakens a documented control rather than opening a direct hole. The check also does not make the job required (`Change-control guard` is not a required context per CLAUDE.md section 12).
- Confidence: confirmed (mutants run locally)
- Suggested fix: Assert the command exactly: `.command == "\"${CLAUDE_PROJECT_DIR}/.claude/hooks/protect-default-branch.sh\""` (or an anchored regex for the path), `.type == "command"`, a `timeout` at or above the current value, and `has("disableAllHooks") | not` at the root. Better, add one end-to-end step that feeds a protected-ref command through the command string read from `settings.json`.
- Live step implied: none. A merge of the fix is an owner action under CLAUDE.md section 5; no deploy.
- Fixed since the pinned commit: no. `change-control.yml` is byte-identical at `50a2241` (same lines 62-66, 79-84).

### F-CIW-01-S002 The SQL replay is skipped when a migration or SQL suite is renamed out of its directory

- Severity: medium
- Aspect: CI gating (PLAN 5.7), failure handling (5.1 item 4), truth of comments
- Where: `.github/workflows/sql-suites.yml:90` (`git diff --name-only 'HEAD^1' HEAD`) and `:104` (the path filter); job `changes`, step `Decide`
- Effective: yes
- What is wrong: `git diff --name-only` applies rename detection by default and then prints only the destination path of a rename. A pull request that moves a file from `supabase/migrations/` or `supabase/tests/` to anywhere else (similarity of at least 50 percent) therefore lists only the new path, which the filter at `:104` does not match. `relevant=false`, `suites` is skipped, and `SQL suites gate` reports success with "no SQL-relevant path changed". The file's own stated rule is "A missing decision must never silently skip the only job that replays the migration chain" (`:82-84`).
- Evidence: In a scratch repository I committed `supabase/migrations/<timestamp>_x.sql` and `supabase/tests/a_test.sql`, then `git mv` both into `docs/` and committed. `git diff --name-only HEAD^1 HEAD` printed only `docs/old-migration.sql` and `docs/old-test.sql`; `git diff --no-renames --name-only HEAD^1 HEAD` printed all four paths (the two old ones included). The regex at `:104` matches the second listing and not the first. A plain deletion is listed correctly, so only the rename shape is blind.
- How to reproduce or confirm: the scratch repository above (`git init`, two commits, `git mv`, then the two diff commands). Local only.
- Impact: A pull request that retires a migration or a suite by moving it (for example into an archive folder) removes it from the replayed chain without the chain or suites ever running; later migrations that depend on it would only fail at the next run that does replay. The merged gate is green. It needs a deliberate or careless move, which is why this is medium and not high.
- Confidence: confirmed (git behaviour reproduced locally; the filter regex tested against both outputs)
- Suggested fix: add `--no-renames` to the diff at `:90`, so both sides of a rename are listed.
- Live step implied: none.
- Fixed since the pinned commit: no. `sql-suites.yml` is byte-identical at `50a2241` (same `:90`, `:104`).

### F-CIW-01-S003 EAS builds, including the production profile and the iOS TestFlight submit, can be started from any ref with no confirmation, unlike the Supabase deploy workflow

- Severity: medium
- Aspect: CI permissions and change control (PLAN 5.7), authorization (5.1 item 3); CLAUDE.md section 5 (EAS and TestFlight builds need explicit owner approval)
- Where: `.github/workflows/eas-build.yml:7-22` (triggers), `:27-28`, `:31-37` (job has no `if`, no `environment`, no `concurrency`), `:139-168` (`--auto-submit` for production iOS)
- Effective: yes
- What is wrong: `workflow_dispatch` can be run against any branch, and a push of any tag matching `mobile-build-*` starts a build with no inputs. The job holds `EXPO_TOKEN`, can run profile `production`, and for iOS passes `--auto-submit`, which queues the archive for App Store Connect and TestFlight (`:153,162`). There is no `github.ref` guard, no typed confirmation and no environment. `deploy-functions.yml` has all three controls (`:75`, `:88-102`, `:85`) because an unreviewed branch once reached production there (its header, `:8-24`). `eas-status.yml` records the same lesson for a read-only job. The same hole was closed in those two workflows and left open in the one that can ship to a store. There is also no `concurrency` group, so two dispatches run two production builds.
- Evidence: `eas-build.yml:7-22`: `on: workflow_dispatch: inputs: platform ... profile: options: [preview, production, development]` and `push: tags: - 'mobile-build-*'`. `:31-33`: `build:` has only `runs-on`, `timeout-minutes` and `defaults`. Compare `deploy-functions.yml:75`: `if: github.ref == 'refs/heads/claude/project-build-ie4b56'`. The comment at `:128-133` documents that a tag push builds `preview`, which limits the tag path to an internal APK, but nothing limits `workflow_dispatch`.
- How to reproduce or confirm: read-only. Confirm by reading the trigger and job blocks; do not dispatch. Unknown: whether the repository ruleset or environment settings restrict tags or dispatch (dashboard state, not in source); CLAUDE.md section 12 states the one ruleset governs only the default branch.
- Impact: Anyone with write access, or an agent session with Actions dispatch rights, can start a production build and a TestFlight submission from unreviewed code in one action, and a tag push starts a preview build for free. The control that remains is the human rule in CLAUDE.md section 5, not the workflow. Writers can also edit the workflow on a branch, so a ref guard is a convention rather than a barrier; the missing confirmation and guard still make the accident (a dispatch from the wrong branch) one click.
- Confidence: confirmed (from source); effect depends on who holds write and Actions access (unknown)
- Suggested fix: mirror `deploy-functions.yml`: restrict production-profile runs to the default branch, require a typed confirmation input for `production`, and consider a protected environment for the `EXPO_TOKEN` secret; add a `concurrency` group.
- Live step implied: a GitHub environment and its secret scope are dashboard changes (owner action).
- Fixed since the pinned commit: no. `eas-build.yml` is byte-identical at `50a2241`.

### F-CIW-01-S004 The seven-function payment deploy runs sequentially, opener first, with no rollback and no concurrency group, although its own header says a partial set is dangerous

- Severity: medium
- Aspect: failure, partial success and concurrency (PLAN 5.1 items 4 and 5); payment freeze context (CLAUDE.md section 6)
- Where: `.github/workflows/deploy-functions.yml:158-162` (the `all` list), `:164-185` (loop with `set -e`), `:69-71` (job without `concurrency`); `docs/DEPLOY.md:297` onward; `supabase/functions/README.md:77`
- Effective: yes (when dispatched). The payment set is frozen, so the exposure exists only once the freeze is lifted
- What is wrong: The header (`:30-31`) and the "Deploy all seven in one run" paragraph of `docs/DEPLOY.md` (section at `:297`) say the payment functions must deploy as one set because "a new payment bundle beside an older one can open a Moyasar invoice that nothing confirms". The loop deploys them one at a time in the order `payment-initiate payment-verify payment-webhook payment-return payment-refund ...` (`:160`), exits on the first error (`set -euo pipefail`, `:127`) and never reports which functions already carry the new bundle. Opening invoices is `payment-initiate`, so a failure at the second, third or fourth function (a CLI timeout, a bundling error) leaves a new opener beside an old verifier or webhook, the exact state the header warns about. There is also no `concurrency` group, so two dispatches can interleave.
- Evidence: `deploy-functions.yml:160`: `FNS="payment-initiate payment-verify payment-webhook payment-return payment-refund payment-test-config payment-admin-test-return"`; `:182-184`: `echo "::group::Deploy $fn ($FLAGS)"` then `supabase functions deploy "$fn" --project-ref "$PROJECT_REF" $FLAGS` inside `for fn in $FNS`. `deployFunctionsWiring.test.ts:110-112` compares the `all` list to the directory names after sorting, so it does not pin an order.
- How to reproduce or confirm: read-only; the deploy itself is a live action and must not be run.
- Impact: Only after payment is enabled. A mid-set failure leaves the opener new and the confirmers old until an operator reruns; customers could be shown a Moyasar invoice that the old webhook or verifier does not recognise, so an order stays unpaid after a charge. The operator sees a red run, so the window is bounded by how fast they rerun, which is why this is medium rather than high.
- Confidence: likely (the order and the missing rollback are confirmed; the failure rate of a single function deploy is unknown)
- Suggested fix: deploy the confirmers (`payment-verify`, `payment-webhook`, `payment-return`, `payment-refund`) before `payment-initiate`; print which functions are already new when a step fails; add a `concurrency` group; pin the order in `deployFunctionsWiring.test.ts`.
- Live step implied: none for the fix itself; any deploy remains an owner action (CLAUDE.md section 5) and is frozen under section 6.
- Fixed since the pinned commit: no. `deploy-functions.yml` is byte-identical at `50a2241`.

### F-CIW-01-S005 `set -o pipefail` with `grep -q` makes the SQL path filter report "not relevant" on a large pull request

- Severity: low
- Aspect: failure handling (PLAN 5.1 item 4), shell correctness
- Where: `.github/workflows/sql-suites.yml:72` (`set -euo pipefail`) and `:104` (`printf '%s\n' "$changed" | grep -qE '...'`)
- Effective: yes
- What is wrong: `grep -q` exits at the first match. If the printing side still has more than one pipe buffer (about 64 KB) to write, it is killed by SIGPIPE, and with `pipefail` the pipeline's status is non-zero, so the `if` takes the `else` branch: `relevant=false` for a change that does match. The filter lists `.github/sql-ci/` and `.github/workflows/sql-suites.yml`, which sort before almost every other path, so any large pull request that also touches the harness gets this.
- Evidence: the identical pipeline and regex, in a script with `set -euo pipefail`, on synthetic lists, three runs each with identical results: first line `.github/sql-ci/run.sh` plus 50 filler lines gives `relevant=true`; plus 3,000 filler lines (183,021 bytes) gives `relevant=false`; plus 20,000 lines gives `relevant=false`; with the match as the last of 3,000 lines gives `relevant=true`; with no SQL path gives `relevant=false`. The first and last are controls that behave correctly.
- How to reproduce or confirm: a throwaway script that builds the list with `printf` and runs the pipeline from `:104` under `set -euo pipefail`.
- Impact: The trigger is a pull request that changes the SQL harness or this workflow together with roughly a thousand other files (a mass rename or a large import). The replay is then skipped and the required gate goes green, contradicting the "fail safe" comment at `:82-84`. Rare, hence low.
- Confidence: confirmed (reproduced locally); real-world likelihood is low
- Suggested fix: test the match into a variable first (`grep -qE ... <<<"$changed"`) or drop `-q` and test the output; do not put `grep -q` last in a `pipefail` pipeline.
- Live step implied: none.
- Fixed since the pinned commit: no. `sql-suites.yml` is byte-identical at `50a2241`.

### F-CIW-01-S006 `function-drift.yml` very likely reads the function's ID, not its slug, from the CLI table

- Severity: low
- Aspect: correctness (PLAN 5.1 item 1), tests that cannot fail
- Where: `.github/workflows/function-drift.yml:94-96` (`awk 'NR > 1 && $1 != "" { print $1 }'`) and `:100` (`grep -E '^[a-z0-9][a-z0-9-]*$'`)
- Effective: no today (the step stops earlier at `:81-84` because `SUPABASE_ACCESS_TOKEN` has never existed, per `:30-43` and `docs/OWNER_ACTIONS.md` section 15). The defect is latent and appears if the token is ever added.
- What is wrong: As I recall the Supabase CLI, `functions list` prints a table whose first column is the function ID (a UUID), followed by name, slug, status. `$1` would then be the UUID, and the slug filter at `:100` accepts a lowercase hex-and-hyphen string, so the UUIDs pass it. Every repository function would then be reported "NOT deployed" and every UUID "deployed but not in the repository", and the run would always fail with `STATUS=1`. The step has never executed against a real listing, so the parsing is untested. I could not run the CLI (no network, no binary), so this rests on my recollection of the table layout.
- Evidence: `function-drift.yml:95`: `| awk 'NR > 1 && $1 != "" { print $1 }' \`; `:100`: `grep -E '^[a-z0-9][a-z0-9-]*$' /tmp/deployed.raw | sort -u > /tmp/deployed.txt || true`. Nothing in the repository holds a sample of the CLI output (a search for `functions list` found the workflow itself, `docs/OWNER_ACTIONS.md` lines 692 and 726, and, unintentionally, lines in `results/` that I did not open; see the disclosure at the top). See the independence disclosure at the top.
- How to reproduce or confirm: run `supabase functions list --project-ref <test project>` against a throwaway project and look at which column is first; or use `-o json` and read `.slug`.
- Impact: A drift report that is always red would be ignored, which is the reason the schedule was removed (`:30-43`). Today nothing is lost.
- Confidence: suspected (likely); settled by one CLI run against a test project
- Suggested fix: use `supabase functions list --project-ref ... -o json | jq -r '.[].slug'`, and compare names with `comm` as now.
- Live step implied: none; adding the secret is a separate owner decision (docs/OWNER_ACTIONS.md section 15).
- Fixed since the pinned commit: no. `function-drift.yml` is byte-identical at `50a2241`.

### F-CIW-01-S007 `eas-status.yml` polls for twice as long as its job is allowed to run

- Severity: low
- Aspect: correctness and failure visibility (PLAN 5.1 items 1 and 4)
- Where: `.github/workflows/eas-status.yml:43` (`timeout-minutes: 10`), `:89` (`for i in $(seq 1 40)`), `:111` (`sleep 30`), `:113` (the timeout message)
- Effective: yes
- What is wrong: 40 polls at 30 seconds is at least 20 minutes of sleeping, before the Node setup, `npm ci` and each `eas build:view` call, but the job is cancelled at 10 minutes. The message "Timed out; build still not terminal." can never print; a build that finishes after roughly the 10th minute is reported as a cancelled (red) run with no summary. Also, `RAW=$(eas build:view ... 2>/dev/null)` hides stderr, and the script ends `exit 0` on `ERRORED` and `CANCELED` builds and on its own timeout, so the run's colour says nothing about the build (acceptable for a read-only helper, but it is not stated).
- Evidence: `eas-status.yml:43`: `timeout-minutes: 10`; `:89`: `for i in $(seq 1 40); do`; `:111`: `sleep 30`; `:109`: `exit 0` for all three terminal statuses.
- How to reproduce or confirm: arithmetic on the lines above; no run needed.
- Impact: The helper cannot wait for a typical EAS build; the operator gets a cancelled run and must dispatch again.
- Confidence: confirmed
- Suggested fix: set `timeout-minutes` above 20 (for example 25) or reduce the loop to fit; exit non-zero on the timeout path.
- Live step implied: none.
- Fixed since the pinned commit: no. `eas-status.yml` is byte-identical at `50a2241`.

### F-CIW-01-S008 `docs.yml` interpolates `github.base_ref` straight into a shell command

- Severity: low
- Aspect: script injection (PLAN 5.7), inputs (5.1 item 2)
- Where: `.github/workflows/docs.yml:97` (`git fetch --no-tags origin "${{ github.base_ref }}"`), step `Fetch the base branch`
- Effective: yes
- What is wrong: This is the only `${{ }}` in the package that is expanded inside a `run:` script instead of being passed through `env:`; the same file passes `github.base_ref` through `env` correctly at `:101`. A Git branch name may contain `"`, `$`, `(`, `)`, `;` and backticks, so a base branch named with a command substitution would run in the runner shell.
- Evidence: `docs.yml:97`: `run: git fetch --no-tags origin "${{ github.base_ref }}"`; compare `:100-101`: `env: DOCS_BASE_REF: ${{ github.base_ref != '' && format('origin/{0}', github.base_ref) || '' }}`.
- How to reproduce or confirm: read-only; not run.
- Impact: Small. The base branch of a pull request is a branch in this repository, so only someone who can already create branches (and edit the workflow in their own pull request) controls it; the job token is `contents: read` and the job reads no secret. It is a hardening gap and an inconsistency, not a privilege gain.
- Confidence: confirmed (from source)
- Suggested fix: pass it through `env:` and quote it: `env: BASE: ${{ github.base_ref }}` and `git fetch --no-tags origin "$BASE"`.
- Live step implied: none.
- Fixed since the pinned commit: no. `docs.yml` is byte-identical at `50a2241`.

### F-CIW-01-S009 The CI "Production build" and "no source maps" steps run a different configuration from the one that ships

- Severity: low
- Aspect: truth of names and comments (PLAN 5.1 item 8), tests that cannot fail (3.2)
- Where: `.github/workflows/production-gates.yml:54-55` (step named "Build (exactly what Vercel runs)"), `:64-73` (the `.map` search); `vite.config.ts:111,142`
- Effective: yes
- What is wrong: The CI build environment has no `SENTRY_AUTH_TOKEN`, no `VERCEL_ENV` and no `VITE_SUPABASE_*`. `vite.config.ts:142` sets `sourcemap: uploadSourceMaps ? 'hidden' : false` with `uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN)` (`:111`), so in CI maps are switched off and the `find dist -name '*.map'` step is true by construction. The configuration that ships (token present, hidden maps generated and then deleted by the Sentry plugin's `filesToDeleteAfterUpload`) is never built or inspected in CI. The `supabaseBuildGuard` branch that fails a production build with missing Supabase variables (`src/lib/supabaseKey.ts:78`) also returns `ok` in CI because `VERCEL_ENV` is undefined. The step title claims parity.
- Evidence: `production-gates.yml:54`: `- name: Build (exactly what Vercel runs)`; `vite.config.ts:111`: `const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);`; `:142`: `sourcemap: uploadSourceMaps ? ('hidden' as const) : false,`; `supabaseKey.ts:78`: `(vercelEnv !== 'production' && vercelEnv !== 'preview')) return { action: 'ok' }`. The mobile export's token-gated map path has a unit test (`apps/mobile/src/lib/webExportSourceMaps.test.ts`); I did not find an equivalent assertion on the Vite side or on the final production `dist`.
- How to reproduce or confirm: read-only. To settle the shipped side, build locally with a dummy `SENTRY_AUTH_TOKEN` and inspect `dist` (requires network for the plugin, so not done here).
- Impact: A regression in the token-present path (a map left in `dist`, a plugin glob that misses `dist/app`) would not be caught by CI and would be served publicly. Currently unknown whether it occurs.
- Confidence: likely (the divergence is confirmed; whether the shipped bundle is clean is unknown)
- Suggested fix: rename the step so it does not claim parity, and add the `.map` assertion to the end of `npm run build` (where `bundle-forbidden-libs` already runs), so Vercel's own build enforces it.
- Live step implied: none for CI; changing the build script ships with the next merge.
- Fixed since the pinned commit: no. `production-gates.yml` is byte-identical at `50a2241`.

### F-CIW-01-S010 The gated-deploy wait loop hard-codes five of the six intended contexts and treats an API error as "never reported"

- Severity: low
- Aspect: failure handling (PLAN 5.1 item 4), duplicate rules (item 9)
- Where: `.github/workflows/production-gates.yml:198-205` (`required()`), `:209-214` (`curl -sS` without `-f`), `:218-220`
- Effective: no today (the whole job is skipped unless `vars.DEPLOY_GATE_ENABLED == 'true'`, `:159-165`, and CLAUDE.md section 13 records it is not set)
- What is wrong: (a) The list is a hand copy of CLAUDE.md section 12's contexts and omits `Documentation (generated + ownership)` and `Change-control guard`, so a commit whose documentation check is red can still be deployed by this job. (b) `curl -sS` returns success on an HTTP 403 or 404 body, the `if ! body=$(...)` branch at `:209-214` therefore never fires for an API error, every name reads "missing|", and the loop runs the full 1,500 seconds before failing with a misleading "timed out" message. It fails closed either way.
- Evidence: `production-gates.yml:198-205`: five `printf` arguments, from `'design-system'` to `'SQL suites gate'`; `:209`: `if ! body=$(curl -sS -H "Authorization: Bearer $GH_TOKEN" \`; no `-f` or `--fail`.
- How to reproduce or confirm: read-only; the loop can be exercised with a stub `curl` and canned JSON locally.
- Impact: low and inert today. If the gated deploy is enabled, a docs-check failure does not hold back a deploy, and an API outage costs 25 minutes before a confusing failure.
- Confidence: confirmed (from source)
- Suggested fix: add `-f`, and either include the documentation context or state in the comment why it is excluded; there is no test of this loop at all (the only workflow-reading tests are `deployFunctionsWiring.test.ts` and a comment reference in `orderConfirmationSqlParity.test.ts`).
- Live step implied: none.
- Fixed since the pinned commit: no. `production-gates.yml` is byte-identical at `50a2241`.

### F-CIW-01-S011 Several CI inputs float, outside what the pin checker covers

- Severity: low
- Aspect: supply chain and reproducibility (PLAN 5.7), data and determinism
- Where: `.github/workflows/production-gates.yml:113,121` (`deno check --no-lock`, `deno test --no-lock`); `.github/workflows/sql-suites.yml:126` (`image: postgis/postgis:16-3.4`); `sql-suites.yml:190-191` (`apt-get install -y -qq postgresql-client`, fallback only); `scripts/check-workflow-pins.mjs:45,67,77` (what it does and does not check)
- Effective: yes
- What is wrong: With `--no-lock` and Edge Function imports such as `npm:@supabase/supabase-js@2` (12 files under `supabase/functions` contain that specifier), the Deno typecheck and handler tests resolve whichever 2.x release is current on the day, so a green run is not reproducible and can turn red with no commit. The SQL harness runs on a mutable image tag. `check-workflow-pins.mjs` enforces only that `uses:` is a 40-character SHA and that `@latest`/`latest` is absent; it skips `image:` lines, `apt-get`, and any other downloaded dependency. The comment at `rest.test.ts:29` acknowledges the floating `@2`.
- Evidence: `production-gates.yml:113`: `run: deno check --no-lock --node-modules-dir=none supabase/functions/*/index.ts`; `sql-suites.yml:126`: `image: postgis/postgis:16-3.4`; a search of `supabase/functions` for `npm:@supabase/supabase-js@2` found 12 files (the search was first run on `npm:` generally, a known positive). `ls deno.lock supabase/functions/deno.lock` found no lock file.
- How to reproduce or confirm: read-only.
- Impact: Occasional unexplained CI failure or pass; a compromised new upstream release would run in a job with no secrets (low). Whether the production database's major version matches PostgreSQL 16 is unknown from source.
- Confidence: confirmed
- Suggested fix: commit a `deno.lock` and drop `--no-lock`, or state the decision; pin the image by digest; extend the pin checker to `image:` lines.
- Live step implied: none.
- Fixed since the pinned commit: no. Both files are byte-identical at `50a2241`.

### F-CIW-01-S012 Comments in five workflows no longer match the repository

- Severity: low
- Aspect: truth of comments (PLAN 5.1 item 8)
- Where: `.github/workflows/deploy-functions.yml:77-85`; `.github/workflows/function-drift.yml:6-7`; `.github/workflows/sql-suites.yml:3`; `.github/workflows/docs.yml:66`; also `.github/sql-ci/run.sh:6,19,27` (the same "26 suites" claim, outside this package)
- Effective: no (comments only)
- What is wrong: (1) `deploy-functions.yml:81-84` says required reviewers on environments need a paid plan and "On the current free private plan this line is inert (see CLAUDE.md -> Enforcement, and docs/OWNER_ACTIONS.md §3.1)". CLAUDE.md has no "Enforcement" heading in the pinned tree, `docs/OWNER_ACTIONS.md` §3 is "Backup / PITR / restore capability" with no §3.1 on environments, and CLAUDE.md section 12 says not to repeat the plan story as a current enforcement fact. `function-drift.yml:26-28` and `docs/OWNER_ACTIONS.md:718` call the repository public, which contradicts "free private plan". (2) `function-drift.yml:6` says `deploy-functions.yml` "covers 4 of the 22 functions"; `supabase/functions` now has 24 entrypoints and the workflow deploys any function with a `config.toml` table. (3) `sql-suites.yml:3` says "The 26 suites under supabase/tests/ ran in NO CI job"; there are 99 `.sql` files there and the harness runs them. (4) `docs.yml:66` says "All three scripts" import only node builtins; the workflow runs four, and the fourth is mentioned at `:83`.
- Evidence: `ls supabase/tests/*.sql | wc -l` gives 99; `ls -d supabase/functions/*/index.ts | wc -l` gives 24; `grep -n "Enforcement" CLAUDE.md` finds nothing (known positive: `grep -n "Documentation consistency" CLAUDE.md` finds its heading); `sed -n 66,70p docs/OWNER_ACTIONS.md` shows the §3 title. The four scripts in `docs.yml` all import only `node:` modules (checked by grep of their import lines).
- How to reproduce or confirm: the commands above, run in the pinned tree.
- Impact: An operator reading `deploy-functions.yml` may believe the production environment has no reviewer gate, or look for a CLAUDE.md section that does not exist. Whether the `production` environment has required reviewers is dashboard state and unknown from source.
- Confidence: confirmed
- Suggested fix: rewrite the four comments to state what is true or to point to the live-checked section, and say "dashboard state" for the environment.
- Live step implied: none.
- Fixed since the pinned commit: no. All four workflow files are byte-identical at `50a2241`.

### F-CIW-01-S013 The EAS status helper prints the build artifact download URL into the job log

- Severity: info
- Aspect: data written to logs (PLAN 5.1 item 6)
- Where: `.github/workflows/eas-status.yml:104-108` (`jq ... .artifacts.applicationArchiveUrl // .artifacts.buildUrl`)
- Effective: yes
- What is wrong: The purpose of the workflow is to print the APK URL, which is also readable by anyone who can read the Actions log. The repository's visibility is described both as private (`deploy-functions.yml:82`) and public (`function-drift.yml:26`), and is dashboard state. EAS artifact URLs are typically fetchable without credentials by anyone holding the link. The artifact is an internal preview build whose configuration is public by design (CLAUDE.md section 9), so I found no secret exposed.
- Evidence: `eas-status.yml:108`: `printf '%s' "$JSON" | jq -r '.artifacts.applicationArchiveUrl // .artifacts.buildUrl // "none"'`.
- How to reproduce or confirm: read-only; whether the URL is unauthenticated is unknown without running the CLI.
- Impact: If the repository is public, the preview APK could be downloaded by third parties. No secret, so informational.
- Confidence: likely
- Suggested fix: none required; note the visibility assumption beside the step, or mask the URL when the repository is public.
- Live step implied: none.
- Fixed since the pinned commit: no. `eas-status.yml` is byte-identical at `50a2241`.

### F-CIW-01-S014 Third-party action SHAs could not be verified, and the pin checker only checks their shape

- Severity: info
- Aspect: supply chain (PLAN 5.7: "every action pinned to a SHA that belongs to the named action")
- Where: `.github/workflows/deploy-functions.yml:112`, `function-drift.yml:66` (`supabase/setup-cli@ab058987d8d6...`); `eas-build.yml:56`, `eas-status.yml:67` (`expo/expo-github-action@eab7a230208c...`); `production-gates.yml:108` (`denoland/setup-deno@22d081ff2d3a...`); the first-party `actions/checkout@d23441a48e51...` (14 uses) and `actions/setup-node@24997072...` (8 uses) are also unverified
- Effective: unknown
- What is wrong: I could not establish offline that each SHA is a commit of the named repository and matches its version comment (`v6`, `v9.0.0`, `v2.0.5`, `v1`); the task forbids network access to GitHub. `check-workflow-pins.mjs` accepts any 40-hex string (`SHA = /^[0-9a-f]{40}$/`, `:45`, tested at `:67`); GitHub resolves a commit SHA from any fork in a repository's network, so an impostor commit would pass the checker.
- Evidence: `check-workflow-pins.mjs:45` and `:67`; the full list of five distinct pinned actions obtained with `grep -hE "^\s*-?\s*uses:" .github/workflows/*.yml | sort | uniq -c` (14, 8, 1, 2, 2 uses).
- How to reproduce or confirm: for each SHA, `gh api repos/<owner>/<repo>/commits/<sha>` and check it is reachable from a release tag of that repository (needs network; out of scope for this read).
- Impact: Unknown; a wrong SHA would run attacker code in jobs that hold `EXPO_TOKEN`, a Supabase token or a Vercel token.
- Confidence: suspected (no evidence of a wrong SHA; the verification is simply not possible offline)
- Suggested fix: add the owner/repo membership check to the pin checker (one API call per SHA, run in CI with the job token).
- Live step implied: none.
- Fixed since the pinned commit: no. All five actions are identical at `50a2241`.
