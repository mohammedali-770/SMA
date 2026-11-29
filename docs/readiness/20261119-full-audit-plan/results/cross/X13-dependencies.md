# X13

Dependencies and supply chain. Read-only audit of default-branch tip `73f5392` (2026-11-24), 2026-11-24.

## Scope and method

Read: both `package.json` files and both lockfiles; every `import` in `supabase/functions`; every file in `.github/workflows` and `.github/sql-ci`; `scripts/check-workflow-pins.mjs`, `scripts/audit-gate.mjs`, `scripts/audit-web-high.mjs`, `scripts/audit-mobile-high.mjs`, `scripts/bundle-forbidden-libs.mjs`; `docs/DEPENDENCY_ADVISORIES.md` (sections 1, 3, 8 and "What the gate cannot see"); `skills-lock.json`, `.agents/skills`, `.claude/skills`, `.claude/settings.json`; `public/vendor`, `public/sw.js`, `vercel.json` CSP, `apps/mobile/app.json`, `eas.json`.

Enumerated by script (scratch under `scratchpad/x12-20/X13`): lockfile versions of every package the exceptions name; the immediate parents of every bounded package in both lockfiles; install-script and non-registry entries; the runtime import closure of each of the 24 Edge Function entry points (type-only imports excluded); a 24-line probe of `findViolations` in the pin checker; a recomputation of the five `skills-lock.json` hashes.

Prior work, not repeated. Both lockfiles were already read entry by entry, with registry integrity and `npm audit`, by `DEP-01` (mobile) and `DEP-02` (web), with the network. I re-checked their still-open claims against the current tree and they hold (below). Existing ids cited: `F-DEP-01-001`, `F-DEP-01-002`, `F-DEP-02-001` to `F-DEP-02-005`, `F-CIW-01-003`, `F-SCR-02-003`, `F-SCR-01-005`, `F-SCR-01-007`.

Could not do (no network, by the brief): `npm audit`, `npm view`, any advisory lookup, registry-signature checks, fetching `denomailer`, `@mapbox/mapbox-gl-rtl-text`, the skills sources or the GitHub tags behind the pinned action SHAs. Every advisory fact below is either quoted from a prior finding (and said so) or marked `unknown`. Nothing was installed. No tests were run.

Has anything changed since DEP-01 and DEP-02 read the lockfiles? `git log` on both lockfiles, both `package.json` files, the audit scripts, the pin checker, `.github` and `docs/DEPENDENCY_ADVISORIES.md` shows the newest change is `0028e4c` (the picomatch exception, #480), older than the lockfile reads. So their findings are against the same tree.

## Lockfiles

| Item | Result |
| --- | --- |
| Root `package-lock.json` | 314 entries; 307 from the npm registry with integrity; 6 `inBundle` children of `@tailwindcss/oxide-wasm32-wasi` carry neither (shipped inside that tarball). Install scripts: `@sentry/cli` 2.58.6, `esbuild` 0.25.12, `fsevents` 2.3.3 (macOS, optional). Matches doc section 8's list. Full read: `DEP-02`. |
| `apps/mobile/package-lock.json` | 657 entries, all registry, no entry without `resolved` or `integrity`. Install scripts: `@sentry/cli` 2.58.6 (nested under `@sentry/bundler-plugins`) and 3.8.0. Matches the doc. Full read: `DEP-01`. |
| Direct dependency specs | Root: 30 direct (15 dependencies, 15 dev), 28 caret ranges and 2 exact (`@playwright/test` 1.64.1, `esbuild` 0.25.12). Mobile: 37 direct, 29 caret or tilde, 8 exact. No git, URL, file or tag specs in either. Ranges are held by the lockfile and `npm ci`; both CI install paths use `npm ci`. |
| Overrides | Root: `nanoid` 3.3.18, `undici` ~7.30.2. Mobile: 20, the metro family exact at 0.87.1 and the rest ranges. The root `nanoid` override disagrees with the lockfile (`node_modules/@mapbox/mapbox-gl-draw/node_modules/nanoid` is 5.1.16): still open, `F-DEP-02-001` and `F-DEP-01-001`. |
| Two copies of `supabase-js` | Web lock 2.110.0, mobile lock 2.119.0, both from `^2.110.0`. The trees move independently. Not a defect; recorded because the Edge Functions use neither (see `F-X13-001`). |
| `.npmrc`, patches, `packageManager` | None of the three exists. Nothing rewrites the registry, and nothing patches a package in place. |
| Dependabot or Renovate | No configuration anywhere in the tree (`git ls-files`, and a grep of every md, yml and json file for the two names). Nothing proposes updates to the SHA-pinned actions or the pinned CLIs (`F-X13-002`). |

## Recorded exceptions against the installed tree

Today is 2026-11-24. No recorded review date or expiry has passed.

| Exception | Recorded | Matches the current lockfiles? | Past its date? | Verdict |
| --- | --- | --- | --- | --- |
| Section 3.3 `picomatch` GHSA-fc5q-39xc-vjpf, both trees | Web 4.0.5; mobile 4.0.7 hoisted plus two 2.3.2 copies (under `micromatch`, `jest-util`); expires 2027-01-31 in both gates | Yes. Web 4.0.5; mobile 4.0.7, 2.3.2 under `micromatch` and under `jest-util`. The gate's `REACHABILITY_BOUNDS` equal the real parents in both lockfiles (web `picomatch`: `fdir`, `tinyglobby`, `vite`, `vitest`; mobile `picomatch`: `@expo/cli`, `@expo/metro-config`, `fdir`, `jest-util`, `micromatch`, `tinyglobby`; and the `micromatch`, `jest-util`, `tinyglobby`, `fdir` bounds). Proof test `src/lib/picomatchReachability.test.ts` exists and the build still runs the scan. | No (2027-01-31) | The tree matches the record. Whether the advisory still exists is a different question: `DEP-02` read it as withdrawn on 2026-11-18 and `DEP-01` as unmatched, so the gate prints "exception list is now unused" as a warning only (`F-DEP-01-002`, `F-DEP-02-002`). I cannot read advisories. `unknown` from here. |
| Section 3.1 mobile moderates (`glob`, `minimatch` via Expo and Sentry) | "7 moderate records, measured 2026-11-10" | Count `unknown` (needs `npm audit`). The mobile lockfile changed on 2026-11-12 (`c15928c`, `7414896`), two days after the measurement, and now holds `glob` 13.0.7 and `minimatch` 10.2.6; the web tree, same advisories, holds 13.0.6 and 10.2.5. `DEP-01` measured 6, not 7 (`F-DEP-01-002`). | No (next review 2027-03-31) | Count stale against a lockfile that moved after it. Cited, not re-found. |
| Section 3.2 web moderates | `glob` 13.0.6, `minimatch` 10.2.5, `@sentry/bundler-plugins` 10.67.0, `@sentry/vite-plugin` 5.4.0, "4 records" | Versions yes (all four match the lockfile). Count: `DEP-02` measured 4. | No (2027-03-31) | Matches. |
| Section 8 tool table | Vercel CLI 65.3.1, `eas-cli` 25.3.0, Supabase CLI 2.122.0, Chromium via `@playwright/test` 1.64.1 | Yes, all four, in `production-gates.yml:264`, `eas-build.yml:64`, `eas-status.yml:75`, `deploy-functions.yml:118`, `function-drift.yml:72`, and the lockfile (`@playwright/test`, `playwright`, `playwright-core` all 1.64.1) | n/a | Rows correct. The table is not the whole list: it omits Deno 2.9.4 (`production-gates.yml:110`, pinned), Node (`.nvmrc` "22", a floating major), the `postgis/postgis:16-3.4` image, `apt-get install postgresql-client` and the unlocked Edge Function imports. |
| Moderate review dates (3.1, 3.2) | "next review 2027-03-31 or next SDK" | n/a | No | Prose only. The weekly audit job runs the two high-level gates only, so nothing runs a moderate review on its date; the document itself records that the 2026-11-03 review was missed by six days for this reason. |

## Deno and Edge Function imports

Imports in `supabase/functions`, outside test files:

| Specifier | Where | Pinned? | Verdict |
| --- | --- | --- | --- |
| `npm:@supabase/supabase-js@2` | `_shared/supabaseClient.ts:1`, `_shared/secrets.ts:1`, `_shared/whatsappSend.ts:16`, `account-delete-scheduler/handler.ts:9`, plus type-only imports in `payment-initiate`, `payment-verify`, `payment-webhook`, `payment-test-config`, `_shared/moyasarVerify.ts`, `_shared/paymentSync.ts` | A major range only, no lock | Floats. Runtime importer of 21 of the 24 functions (`F-X13-001`). |
| `https://deno.land/x/denomailer@1.6.0/mod.ts` | `email-test-config/index.ts:20`, `operations-alert-dispatch/index.ts:6` | Exact version, no content hash | Mutable-in-principle URL import, no integrity. Part of `F-X13-001`. |
| `node:*`, `vitest` | test files only | n/a | Not deployed. |
| `jsr:`, `esm.sh`, other `https:` code imports | none | n/a | Absent. |
| `deno.json`, `deno.lock`, import map | none exist | n/a | CI runs `deno check --no-lock` and `deno test --no-lock` (`production-gates.yml:113`, `:121`). |

The three functions with no third-party import are `order-intake`, `payment-admin-test-return` and `payment-return`. Every other function imports the client wrapper that creates the service-role client.

## GitHub Actions and downloaded tools

Ten workflows, all read. Every `uses:` line is a full 40-character SHA with a tag comment. There is no composite action file and no `docker://` reference. The pin checker passes these today.

| Reference | Workflows | Pin | Verdict |
| --- | --- | --- | --- |
| `actions/checkout` d23441a48e51 (# v6) | all ten | SHA | Pinned. Whether the SHA is the v6 commit is `unknown` (needs the network). |
| `actions/setup-node` 24997072... (# v6) | five | SHA | Pinned. Node version comes from `.nvmrc` ("22"), a floating minor. |
| `supabase/setup-cli` ab058987d8d6 (# v1) | `deploy-functions`, `function-drift` | SHA; CLI `version: 2.122.0` | Pinned. Both hold `SUPABASE_ACCESS_TOKEN` when it exists (the docs say it was never created). |
| `expo/expo-github-action` eab7a230208c (# v9.0.0) | `eas-build`, `eas-status` | SHA; `eas-version: 25.3.0` | Pinned at the top level. Holds `EXPO_TOKEN`. Install is `npm ci --ignore-scripts`. |
| `denoland/setup-deno` 22d081ff2d3a (# v2.0.5) | `production-gates` | SHA; `deno-version: "2.9.4"` | Pinned. |
| `npx --yes vercel@65.3.1` | `production-gates.yml:267-269` (gated deploy, `VERCEL_TOKEN`) | Exact | Pinned at the top level; its own transitive tree is resolved when the job runs (see below). |
| `npx --no-install playwright install --only-shell chromium` | `production-gates.yml:86` | Version fixed by the lockfile | The browser binary comes from Playwright's download host. No hash is checked by this repository. No secret in the job. |
| `postgis/postgis:16-3.4` service image, `docker ps --filter ancestor=` | `sql-suites.yml:126`, `:210` | Tag, no digest | Floats (`F-CIW-01-003`). No secret in the job. |
| `apt-get install postgresql-client` | `sql-suites.yml:191` | None | Floats, falls back to the runner's client. No secret. |
| `runs-on: ubuntu-latest` | all | n/a | Allowed by the checker's own rule. |
| `curl` | `production-gates.yml:209` | n/a | A call to the GitHub API with `GH_TOKEN`, not a download of code. |

The transitive tree of an exactly pinned CLI. `vercel@65.3.1`, `eas-cli` 25.3.0 and the Supabase CLI are pinned by their own version only. `vercel` and `eas-cli` are npm packages; whether either publishes a lockfile that npm honours is `unknown` from here. If not, each run resolves their dependencies afresh, in jobs that hold `VERCEL_TOKEN` or `EXPO_TOKEN`. Recorded under Not covered, not as a finding.

#### What the pin checker misses (probed)

`findViolations` imported and called on 24 lines. Known positives are caught: `uses: actions/checkout@v6`, an upper-case SHA, `@main`, a reusable-workflow path `@main`, `npx vercel@latest` (with and without a trailing comment), a quoted `uses:`. These pass, and should not for the claim the script makes:

| Probe line | Result | Already recorded? |
| --- | --- | --- |
| `{ uses: actions/checkout@v6 }` (flow mapping) | 0 violations | No. New: `F-X13-002` |
| `image: postgis/postgis:latest` | 0 violations | No. New: `F-X13-002` (the rule matches only the value `latest` alone, not `:latest`) |
| `image: postgis/postgis:16-3.4` | 0 | `F-CIW-01-003` |
| `npx --yes vercel deploy`, `npm install -g eas-cli`, `npm i -g vercel@^65`, `vercel@canary`, `eas-version: 25.x`, `version: 2.x` | 0 | `F-CIW-01-003`, `F-SCR-02-003` |
| `curl ... | bash`, `pip install foo`, `deno run https://...`, `container: node:22` | 0 | Same class; not new |

## Vendored files, skills, tooling

| Item | Provenance recorded | Verdict |
| --- | --- | --- |
| `public/vendor/mapbox-gl-rtl-text-v0.4.0.js` (133 355 bytes, sha256 ca7b9d54a01e) | One comment, `src/lib/map.ts:44`: "vendored from @mapbox/mapbox-gl-rtl-text@0.4.0". No hash, no regeneration command, no test that compares it. Exempt from the line-density check (`scripts/format-check.mjs:66`). | Minified code with embedded WebAssembly, loaded by the map. Whether it equals the published 0.4.0 file is `unknown` (not fetchable). `F-X13-003` |
| `public/sw.js` | First-party; no imports, no `importScripts`, no URL fetches | Fine. |
| `.agents/skills/*` (five third-party skills, 61 files), reached through five `.claude/skills` symlinks | `skills-lock.json` records source repository and a hash per skill. Nothing in CI, the hook or `docs:check` reads `skills-lock.json` (a grep of workflows, scripts and docs finds only `AGENTS.md:14`). | Four of five hashes reproduce with sha256 over files in `localeCompare` order, each file's relative path then its bytes (expo-native-ui `bf0ba6a1`, expo-ui `47fe6f34`, find-skills `913b9d37`, frontend-design `4eabc661`). The fifth, `vercel-react-native-skills` (41 files), does not under any variant I tried (recomputed 03b674ec; recorded `2e9088a7`). The skill folder was added in one commit (`0abfcdd`) and never edited. Cause `unknown`: an ordering the lock's tool used, an upstream change after the lock, or an edit before commit. `F-X13-004` |
| `.agents/skills/expo-ui/scripts/list-components.js` | Third-party Node script, reads `node_modules/@expo/ui`, writes stdout | Read in full: no network, no writes, no `child_process`. Fine. |
| `.claude/hooks/*`, `.claude/settings.json` | First-party | Governance, owned by `GOV-03`. |
| Google Maps JS API loaded at runtime from `maps.googleapis.com` (`src/lib/googleMaps.ts:107`, CSP `script-src`), Mapbox tiles and styles, Google Fonts stylesheet | Allowed by `vercel.json` CSP | Runtime third-party code that no lockfile, audit or bundle scan can see; inherent (Google offers no integrity hash). Listed for coverage. |
| `apps/mobile/plugins/withAndroidRtlLock.js` | First-party config plugin | Fine. |

## Findings

### F-X13-001  Twenty-one of 24 Edge Functions run an unlocked, floating `supabase-js@2` beside the service-role key, and two run an unhashed URL import beside the SMTP password; no gate looks at either

- Severity: medium
- Aspect: X13, supply chain
- Where: `supabase/functions/_shared/supabaseClient.ts:1`, `_shared/secrets.ts:1`, `_shared/whatsappSend.ts:16`, `account-delete-scheduler/handler.ts:9`; `email-test-config/index.ts:20`; `operations-alert-dispatch/index.ts:6`; `.github/workflows/production-gates.yml:113` and `:121`; `.github/workflows/deploy-functions.yml` (the `supabase functions deploy` step)
- Effective: yes
- What is wrong: every function that creates the admin client imports `npm:@supabase/supabase-js@2`, a major range with no `deno.json`, no `deno.lock` and no exact version. Whatever 2.x is current when a function is bundled for deploy is what runs with `SUPABASE_SERVICE_ROLE_KEY`, together with that package's own unpinned dependency tree. By a script over the import closures, 21 of the 24 entry points reach it at runtime; only `order-intake`, `payment-admin-test-return` and `payment-return` do not. `email-test-config` and `operations-alert-dispatch` also import `denomailer@1.6.0` from `deno.land/x` by URL, with no content hash, in functions that decrypt the SMTP password. Both trees of web and mobile are held by lockfiles and audited by a gate; this, the only code that holds the service-role key, is held by neither. `npm audit` does not read Deno specifiers, the bundle scan reads only `dist`, the pin checker reads only workflow files, and CI runs the type check and handler tests with `--no-lock`, so CI proves nothing about the version a deploy will bundle. Scope of "Effective: yes": the specifiers float today, and which version is live is `unknown`.
- Evidence: `supabaseClient.ts:1` `import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';`; `production-gates.yml:113` `run: deno check --no-lock --node-modules-dir=none supabase/functions/*/index.ts`; `find` for `deno.json*`, `deno.lock`, `import_map*.json` returns nothing; `denomailer` is imported at `email-test-config/index.ts:20` as `from 'https://deno.land/x/denomailer@1.6.0/mod.ts'`.
- How to reproduce or confirm: run the import-closure script (`scratchpad/x12-20/X13/reach.js`) from `supabase/functions`; it prints the specifier per function. `git ls-files | grep -E 'deno\.(json|lock)'` prints nothing.
- Impact: a malicious or broken 2.x release of `supabase-js`, or of any package under it, reaches production on the next deploy of any function and runs with the service-role key, which bypasses row-level security; the repository's own audit machinery is blind to it. The CI side of this is `F-CIW-01-003`, which rated it low because "the SQL and Deno jobs hold no secret"; that is true of the CI job and does not describe the deployed runtime. Not exploited and needs an upstream compromise, so medium and not higher.
- Confidence: confirmed (the specifiers, the absence of any lock and `--no-lock`); likely (that deploy resolves at bundle time; the Supabase deploy path was not run).
- Suggested fix: direction only. pin `supabase-js` to an exact version in an import map, commit a `deno.lock` and drop `--no-lock`, add the `denomailer` content hash through the lock, and let the weekly audit job fail on a lock that changed unreviewed. Decide the pin deliberately, in a change of its own.
- Live step implied: Redeploying the Edge Functions with a pinned import is a Production deploy, an owner action; the lock file and import map are repository changes.

### F-X13-002  The pin checker is bypassed by a flow-mapping `uses:` and by a `:latest` image tag, and nothing proposes updates to the pins or confirms each SHA is the tag it is labelled with

- Severity: low
- Aspect: X13
- Where: `scripts/check-workflow-pins.mjs:56` (the `uses:` pattern) and `:77-84` (the `latest` rules); no `.github/dependabot.yml`
- Effective: yes
- What is wrong: rule 1 matches only a line that begins `uses:` or `- uses:`, so `- { uses: actions/checkout@v6 }` is not seen at all. Rule 2 flags `@latest` and a bare `key: latest`, so `image: postgis/postgis:latest` is accepted. These add to `F-CIW-01-003` and `F-SCR-02-003` (version-less `npx`, ranges, `canary`), which already record that the gate bans only the word `latest`. Separately, the SHA pins have no update path: the tree has no Dependabot or Renovate configuration, so a security fix in a pinned action or CLI reaches CI only when somebody edits the line, and nothing checks that a SHA is the commit its tag comment names (an imposter commit in a fork is reachable by SHA). The second half cannot be checked without the network: `unknown`. Scope of "Effective: yes": yes for the checker; no workflow uses either form today.
- Evidence: probe run of `findViolations`: `"      - { uses: actions/checkout@v6 }" => 0`, `"        image: postgis/postgis:latest" => 0`; known positive `"      - uses: actions/checkout@v6" => 1`. `git ls-files` finds no Dependabot or Renovate file.
- How to reproduce or confirm: `node --input-type=module -e 'import {findViolations as f} from "./scripts/check-workflow-pins.mjs"; console.log(f("t.yml","      - { uses: actions/checkout@v6 }").length)'` prints `0`.
- Impact: small today (every current workflow is compliant), but the script's success line says "every action SHA-pinned and every downloaded tool exact", which is wider than what it checks.
- Confidence: confirmed (probes); suspected (SHA-to-tag correspondence and update lag, not checkable here).
- Suggested fix: direction only. parse the YAML instead of matching lines, so any `uses`, `image` or `container` value is seen; make the success line say what it checks; add an update mechanism for pins or a dated review.
- Live step implied: none for the checker change; adding an update mechanism for pins is a repository setting, an owner decision.

### F-X13-003  A 133 KB vendored, minified script with embedded WebAssembly has no recorded hash or source check

- Severity: low
- Aspect: X13, provenance
- Where: `public/vendor/mapbox-gl-rtl-text-v0.4.0.js`; `src/lib/map.ts:44-47`; `scripts/format-check.mjs:66`
- Effective: yes
- What is wrong: the file is the only third-party executable committed outside `node_modules` and `skills`. Its provenance is one source comment naming `@mapbox/mapbox-gl-rtl-text@0.4.0`. No document records its hash, no script regenerates it from the package, and no test compares it with the published file. The line-density check is switched off for it, so a change to it is a one-line diff of a 133 KB single line that a reviewer cannot read. It is served from the console's own origin and passed to `setRTLTextPlugin`, so the CSP's `script-src 'self'` does not distinguish it from first-party code. It sits in `public/`, not in `dist` from a build step, so the bundle scan reads a copy but cannot say whether it is genuine.
- Evidence: `map.ts:44` "vendored from @mapbox/mapbox-gl-rtl-text@0.4.0 into public/vendor/"; sha256 ca7b9d54a01e; a grep of every `.md`, `.json`, `.mjs` and `.ts` file for that hash prints nothing; `format-check.mjs:66` lists the path in `DENSITY_ALLOWLIST`.
- How to reproduce or confirm: `sha256sum public/vendor/mapbox-gl-rtl-text-v0.4.0.js`; then compare with `dist/mapbox-gl-rtl-text.js` from `npm pack @mapbox/mapbox-gl-rtl-text@0.4.0` (not run: no network).
- Impact: a changed copy would run in the staff console's origin. Whether the committed bytes equal the upstream package is `unknown`. Nothing suggests tampering.
- Confidence: confirmed (no recorded check); the content question is unknown.
- Suggested fix: direction only. record the hash and a regeneration command next to the file, and check it in `docs:check` or the build; or take it from the package at build time.
- Live step implied: none: a recorded hash and a check; taking the file from the package at build time would ship with the next web deploy.

### F-X13-004  Agent skills are third-party instructions loaded into every session, their lock is never verified, and one of five hashes does not reproduce

- Severity: low
- Aspect: X13, supply chain (tooling the repo ships)
- Where: `skills-lock.json`; `.claude/skills/*` (symlinks); `.agents/skills/vercel-react-native-skills`; `.agents/skills/find-skills/SKILL.md:97-101`
- Effective: yes
- What is wrong: five third-party skill folders are committed and linked into `.claude/skills`, so their text is loaded as instructions in every agent session in this repository, next to a `CLAUDE.md` whose rules they cannot override but can steer around. `skills-lock.json` records a hash for each, but nothing reads it (no workflow, script, hook or docs check). Four of the five hashes reproduce from the files on disk with sha256 over the files in `localeCompare` order, each file's relative path then its bytes; `vercel-react-native-skills` (41 files, one commit, never edited since) does not reproduce under any variant tried (recorded `2e9088a7`, recomputed `03b674ec`). The cause may be the lock tool's ordering and not content, so this is `unknown`, not a finding of tampering. Separately, `find-skills` tells an agent to run `npx skills add <owner/repo@skill> -g -y`: an unpinned `npx` fetch that installs further instruction-bearing content globally and skips confirmation. The hook that denies `npx` does so only while a protected branch is checked out (`protect-default-branch.sh:831`), so on the feature branches every change is made on, it is allowed.
- Evidence: `find-skills/SKILL.md:97-101` `npx skills add <owner/repo@skill> -g -y` with "The `-y` flag skips confirmation prompts"; `AGENTS.md:14` is the only repository reference to `skills-lock.json`; recomputation as above.
- How to reproduce or confirm: sha256 of each skill folder as described (`scratchpad/x12-20/X13`, inline `node -e` in the session); compare with `skills-lock.json`.
- Impact: an unreviewed change to a skill file is an unreviewed change to what agents are told. Low because the repository's own rules (CLAUDE.md, the hook) sit above it and the folders are in version control, where a diff shows a change.
- Confidence: confirmed (nothing verifies the lock; the `npx` instruction); the fifth hash is unknown.
- Suggested fix: direction only. verify the lock in `docs:check` (or drop the lock); decide whether `find-skills` belongs in a repository whose agents hold production-adjacent tools.
- Live step implied: none: a document or script change; keeping or removing the `find-skills` skill is an owner decision.

### F-X13-005  Native iOS and Android dependencies are resolved at build time outside both lockfiles, the audit and the bundle scan, and the one document that inventories them is for the previous SDK

- Severity: low
- Aspect: X13
- Where: `apps/mobile/app.json` (managed workflow: no `ios/`, no `android/`, no `Podfile.lock`, no Gradle lock in `git ls-files`); `docs/APP_STORE_SUBMISSION.md:520-521`; `docs/DEPENDENCY_ADVISORIES.md` "What the bundle check does not see"
- Effective: yes
- What is wrong: the customer binary contains CocoaPods and Gradle dependencies (for example SDWebImage via `expo-image`, the Hermes engine binary downloaded from Maven Central, the Sentry Android Gradle plugin, FCM through `google-services.json`) chosen by EAS at build time from ranges inside the npm packages. No committed file pins them, `npm audit` cannot see them, and the bundle scan reads JavaScript only. The advisories document says what the scan does not see (platform-specific JavaScript), but does not mention native code. The only inventory, in `APP_STORE_SUBMISSION.md`, is dated 2026-11-10 and describes "`expo-image` 57" and "React Native 0.86"; the lockfile now holds `expo` 58.0.23 and `react-native` 0.88.1. This is the normal state of a managed Expo app and is not a fault in itself. It matters here because the document presents the bundle scan and the audit as the answer to "what reaches a customer".
- Evidence: `git ls-files | grep -i -E 'podfile|gradle|xcodeproj'` is empty; `apps/mobile/package-lock.json` `node_modules/react-native` 0.88.1, `node_modules/expo` 58.0.23; `APP_STORE_SUBMISSION.md:520` "`expo-image` 57 pins `~> 5.21.0`" and "React Native 0.86".
- How to reproduce or confirm: the `git ls-files` command above; compare the two version strings.
- Impact: a vulnerable native library in a customer build would not be reported by any gate here. Not measurable from the tree: which native versions the last build used is `unknown`.
- Confidence: confirmed (the absence and the stale inventory).
- Suggested fix: direction only. say in the advisories document that native dependencies are outside every gate, and record each build's resolved native versions (EAS build logs) when a build is approved.
- Live step implied: none for the document change; recording native versions needs an EAS build, an owner-approved action.

## Not covered

- Advisories. No `npm audit`, `npm view`, registry-signature check or advisory lookup was possible. Every statement that an advisory exists, is withdrawn or has a fix is from `DEP-01`, `DEP-02` or the repository's documents, or is marked `unknown`. In particular I cannot say whether picomatch GHSA-fc5q-39xc-vjpf still exists (the gate's own "unused" warning and `DEP-02` say it was withdrawn on 2026-11-18), nor how many moderates the mobile tree reports.
- Whether each pinned action SHA is the commit its tag comment names, and whether any pinned action or CLI is out of date.
- Whether `vercel@65.3.1`, `eas-cli` 25.3.0 and the Supabase CLI publish a lockfile that npm honours, so whether their transitive trees are fixed at run time.
- The version of `supabase-js` and `denomailer` that the live functions run (no live read), and what the Supabase bundler does at deploy time.
- The content of `public/vendor/mapbox-gl-rtl-text-v0.4.0.js` against the published package, and the sources of the five skills (no network).
- Licences: `F-DEP-02-004` covers the root tree; the mobile tree was not inventoried here.
- `node_modules` code, by plan section 8.
