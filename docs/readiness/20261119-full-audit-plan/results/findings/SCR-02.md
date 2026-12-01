# SCR-02 findings: repository scripts

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`):
`scripts/check-design-system-hygiene.mjs` (1-433),
`scripts/check-immutable-asset-names.mjs` (1-88),
`scripts/check-play-screenshots.mjs` (1-130),
`scripts/check-recorded-hashes.mjs` (1-126),
`scripts/check-test-phone-numbers.mjs` (1-119),
`scripts/check-workflow-pins.mjs` (1-107),
`scripts/checkout-preview-parity.sh` (1-176),
`scripts/docs-check-ownership.mjs` (1-170), `scripts/docs-generate.mjs`
(1-250, 251-499, 500-750; compressed, also read as a Prettier scratch copy of
870 lines outside the repository).

Method. Lenses §5.1 on every line and §5.7 (what each script reads and writes,
whether its check can fail, whether CI runs it). Everything executed was local:
the in-tree checks (`docs-generate --check`, `check-recorded-hashes`,
`check-test-phone-numbers`, `check-workflow-pins`, `check-play-screenshots`,
all passing); `checkout-preview-parity.sh --check` against a clone of
`sma_chain_template` (`audit_scr_02_1_preview_parity`, dropped by the script)
and a second clone `audit_scr_02_2` for the emitted JSON (dropped); scratch
copies of three scripts in the session scratchpad with seeded inputs; a scratch
git repository for the ownership check; catalog reads of `sma_chain_template`
(read only, never modified). Phone-number tests used invented digits only, and
tree scans printed masked values only. Nothing live was touched.

Where CI runs each script: `docs.yml:71` (docs-generate --check), `:81`
(recorded hashes), `:89` (phones), `:102` (ownership); `change-control.yml:119`
(workflow pins); `design-system.yml:107` (hygiene, through
`npm run design-system:check`) and the screenshot check in the same workflow;
`package.json:11` (`npm run build`, immutable names). The parity script is not
run by CI; CI checks its digest inside
`supabase/tests/checkout_preview_parity_test.sql:363-368`.

No critical or high findings.

### F-SCR-02-001 Two CI checks silently do nothing when run through a symlinked path

- Severity: medium
- Aspect: CI gate, failure visibility, supply chain
- Where: `scripts/check-immutable-asset-names.mjs:67`; `scripts/check-workflow-pins.mjs:107`
- Effective: yes (both run in CI or the build); whether any real build host runs them through a symlink is unknown
- What is wrong: both scripts guard their CLI with a comparison between `import.meta.url` and `process.argv[1]`. Node gives the main module's `import.meta.url` as the real path but leaves `process.argv[1]` unresolved, so when any directory on the path is a symlink the comparison is false, the check body is skipped, nothing is printed and the process exits 0. It is the same defect class as F-SCR-01-001 (`bundle-forbidden-libs.mjs`), in two more scripts.
- Evidence: `:67` is `const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;` and `:107` is `if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();`. Scratch layout `real/scripts/<both>.mjs`, `link -> real`, a workflow with `uses: actions/checkout@v4` and a `dist` with unhashed `logo.png` and `entry.js`. Through `real/`: pins `exit=1` with the movable-ref error, immutable names `exit=1` with two errors. Through `link/`: both print nothing and `exit=0`.
- How to reproduce or confirm: the scratch steps above, in any empty directory, with Node 22.
- Impact: `check-immutable-asset-names` is the only thing that stops an unhashed file being served `immutable` for a year from `/app/assets/` or `/app/_expo/` (`vercel.json:43-56`); on a build host whose working directory sits under a symlink (macOS `/tmp`, some CI caches) it passes vacuously. The pins check runs on GitHub-hosted runners, which are not known to be symlinked, so today it most likely runs.
- Confidence: confirmed for the mechanism; unknown for current hosts (needs the realpath of the Vercel and runner working directories).
- Suggested fix: compare real paths, or move each CLI into an unguarded entry file; fix all three scripts together with F-SCR-01-001 and add a test that runs one through a symlink.
- Live step implied: none.

### F-SCR-02-002 The phone-number guard misses common written forms, including a number at the end of a sentence

- Severity: medium
- Aspect: personal data, CI gate, truth of comments
- Where: `scripts/check-test-phone-numbers.mjs:60` (`PHONE`), claim at `:7` and `:44-46`
- Effective: yes (runs in `docs.yml:89`)
- What is wrong: the header says "Every Saudi mobile number in the tree must be on an explicit allowlist", but the pattern requires the match to be followed by neither a digit nor a dot, accepts only space and hyphen separators, and only ASCII digits. A number that ends a sentence, a parenthesised area code, dotted separators, Arabic-Indic digits and the bare national form `5XXXXXXXX` (the form `canonical()` itself produces) all escape.
- Evidence: `const PHONE = /(?<![\d.])(?:\+?9[ -]?6[ -]?6[ -]?|00[ -]?9[ -]?6[ -]?6[ -]?|0)5(?:[ -]?\d){8}(?![\d.])/g;`. Probe with invented digits: plain and `+966` forms `MATCH` (known positives); `on 05xxxxxxxx.`, `+966 5x xxx xxxx.`, `(05x) xxx xxxx`, dotted, Arabic-Indic and bare national forms all `missed`. A masked scan of every tracked text file found 0 unallowed sentence-final numbers; the 9 unallowed bare `5` plus 8 digit runs are all inside git blob hashes in this plan's `ledger.tsv`, not phone numbers.
- How to reproduce or confirm: run the regex in Node on invented strings of each shape.
- Impact: the guard exists because a real customer's number was published in this public repository (`:9-16`). Prose in Markdown, where numbers most often end a sentence, is where it is weakest. No escape exists in the tree today.
- Confidence: confirmed.
- Suggested fix: allow a trailing sentence period (a dot not followed by a digit), accept parentheses and Arabic-Indic digits, and add a unit test listing every shape that must match and the SVG cases that must not.
- Live step implied: none.

### F-SCR-02-003 The workflow-pin gate only bans the word `latest`, while its success line claims every downloaded tool is exact

- Severity: medium
- Aspect: supply chain, CI gate, truth of comments
- Where: `scripts/check-workflow-pins.mjs:52-88` (`findViolations`), claims at `:3-4` and `:103`; CLAUDE.md §11 restates the claim
- Effective: yes (runs in `change-control.yml:119`)
- What is wrong: rule 2 matches only `@latest` and an input whose whole value is `latest`. An unversioned `npx tool`, `npm install -g tool`, `curl … | sh`, `pip install tool`, a range such as `version: 2.x` or `npx tool@^1`, and a `uses:` written as a flow mapping all pass. The SHA is checked for shape only, so a SHA from a different owner's repository also passes (it cannot be checked offline).
- Evidence: `findViolations` probes: `uses: actions/checkout@v4` and `npx vercel@latest` FLAGGED (known positives); `npx vercel deploy --prod`, `npm install -g eas-cli`, `curl … | sh`, `pip install some-tool`, `version: 2.x`, `npx some-tool@^1`, `- { uses: actions/checkout@v4 }` and `uses: evil/checkout@<40 hex>` all `passes`. The tree passes (`10 workflow(s)`), and a grep of every `npx`, `version:`, `curl` and `install` line found every current download pinned (`VERCEL_CLI: vercel@65.3.1`, `eas-version: 25.3.0`, `version: 2.122.0`, `deno-version: "2.9.4"`).
- How to reproduce or confirm: import `findViolations` and pass the lines above.
- Impact: a future edit that downloads an unpinned tool next to `VERCEL_TOKEN` or `EXPO_TOKEN` would pass a gate whose output says it was checked. Nothing is unpinned today.
- Confidence: confirmed.
- Suggested fix: require an explicit version on `npx`/`npm i -g`, refuse ranges and pipe-to-shell installs unless allowlisted, parse YAML rather than lines, and add tests; narrow the success message to what is checked.
- Live step implied: none.

### F-SCR-02-004 `check-recorded-hashes.mjs` passes with zero values checked when not run from the repository root

- Severity: low
- Aspect: CI gate, failure visibility
- Where: `scripts/check-recorded-hashes.mjs:42-52` (relative `DOC_FILES`, `DOC_DIRS`, `HASHED_DIRS`; `walk` swallowing `readdirSync` errors), `:124-126`
- Effective: no in CI (it runs from the checkout root); yes for a developer who runs it elsewhere
- What is wrong: every path is relative to the working directory, and a missing directory or file is skipped silently, so from any other directory nothing is indexed and nothing is read, and the script prints that every value matches. There is no guard for `checked === 0`, unlike `check-immutable-asset-names.mjs:58` ("a check over nothing passes for ever").
- Evidence: from the root: `recorded hashes: 95 sha256 value(s) across 148 document(s) all match a file in the tree`. From `scripts/` and from the scratchpad: `recorded hashes: 0 sha256 value(s) across 1 document(s) all match a file in the tree`, exit 0. A seeded stale hash in a scratch tree fails with exit 1, so the check can fail when it reads something. Uppercase hex is not matched by `:45`.
- How to reproduce or confirm: `cd scripts && node check-recorded-hashes.mjs`.
- Impact: a false "all match" for anyone verifying a fingerprint before an apply from another directory, which is the moment the check exists for.
- Confidence: confirmed.
- Suggested fix: resolve paths from the script's own location, as the other scripts do, and fail when zero values or zero documents are found.
- Live step implied: none.

### F-SCR-02-005 The ownership check passes when an explicitly requested base cannot be resolved

- Severity: low
- Aspect: CI gate, failure visibility
- Where: `scripts/docs-check-ownership.mjs:44-60` (`resolveBase`), `:87-94`
- Effective: no in CI today (`docs.yml` uses `fetch-depth: 0`, so `origin/claude/project-build-ie4b56` always resolves); yes locally
- What is wrong: an explicit `--base` or `DOCS_BASE_REF` that does not resolve falls through to the default-branch candidates, and if none resolves the script logs "nothing to check" and exits 0. An explicit request that cannot be honoured should fail.
- Evidence: in a scratch repository `node scripts/docs-check-ownership.mjs --base nosuchref` printed `Documentation ownership: no base ref available to diff against, so nothing to check.` and exit 0; the same change against a valid base failed with exit 1.
- How to reproduce or confirm: the scratch repository steps above.
- Impact: a mistyped base ref, or a CI change that drops `fetch-depth: 0`, turns the check into a silent pass.
- Confidence: confirmed.
- Suggested fix: exit non-zero when a base was given explicitly or when running under CI and no base resolves.
- Live step implied: none.

### F-SCR-02-006 A `docs-exempt:` line with a hyphenated word exempts the rule named by its first part

- Severity: low
- Aspect: CI gate, inputs
- Where: `scripts/docs-check-ownership.mjs:122`
- Effective: yes
- What is wrong: `/docs-exempt:\s*([a-z0-9-]+)\s*[—–-]\s*(.+)/gi` lets the regex backtrack into the rule id, so `docs-exempt: payments-push wording only` is read as rule `payments` with reason `push wording only`. Any commit message that quotes the exemption syntax also grants it.
- Evidence: scratch repository, commit message `docs-exempt: payments-push wording only`: output `ok   payments — exempted: push wording only`, exit 0.
- How to reproduce or confirm: the commit above in a scratch repository with a `payments` rule.
- Impact: an exemption can be granted for a rule the author did not name. Requires a commit message in the pull request, which a reviewer can read.
- Confidence: confirmed.
- Suggested fix: require whitespace around the separator and match the id against the rule ids in `ownership.json`, failing on unknown ids.
- Live step implied: none.

### F-SCR-02-007 Design-system hygiene rules are skipped by unrelated comments and by `//` inside strings

- Severity: low
- Aspect: CI gate, correctness
- Where: `scripts/check-design-system-hygiene.mjs:402` (`codeLine.replace(/\/\/.*$/, '')`), `:404` (`/eslint-disable|design-system-allow/`), `:120` (`BANNED_MOBILE_IMPORT`)
- Effective: yes (runs in `design-system.yml:107`)
- What is wrong: any `eslint-disable` comment on a line, for any rule, suppresses every hygiene rule on that line; a `//` inside a string (any URL) blanks the rest of the line; the legacy-import ban requires `from '…'`, so `import '../theme'` and `require('../components/Button')` pass.
- Evidence: scratch copy with probes in `design-system/probe.ts` and `apps/mobile/src/x/probe.ts`: flagged were the plain `'#ff0000'` (line 1), `fontFamily: "Inter"` (line 4), the template literal (line 5) and `export { x } from '../theme'`; not flagged were `'#00ff00'` with `// eslint-disable-line no-console`, `'#0000ff'` after `'https://…'` on the same line, `import '../theme'` and `require('../components/Button')`.
- How to reproduce or confirm: the scratch probes above.
- Impact: visual-consistency rules only; no money, data or access path.
- Confidence: confirmed.
- Suggested fix: honour only `design-system-allow`, strip comments with a tokenizer-aware pass, and match side-effect imports and `require`.
- Live step implied: none.

### F-SCR-02-008 The generated database index misstates policies, lists dropped functions and invents trigger names

- Severity: low
- Aspect: documentation truth, generator
- Where: `scripts/docs-generate.mjs:341-422` (`generateDatabase`), output `docs/reference/database.md`
- Effective: yes (the committed reference is this output)
- What is wrong: the generator counts `create policy` statements by regex, so policies created through `execute format(...)` are missed and dropped policies and functions are never subtracted; trigger names are taken from any `create trigger <word>`, including dynamic SQL fragments and verification probes.
- Evidence: comparing `database.md` with `pg_policies` on `sma_chain_template`: 11 of 68 tables differ, for example `push_devices` 4 (generated) against 1 (chain) and `lazywait_catalog_items` / `lazywait_catalog_pulls` "**none declared**" against 1 each. Those two policies are created in a loop at `supabase/migrations/20260708150000_lazywait_catalog_mapping.sql:65-78` (`execute format('create policy %I on public.%I …`). `tap_begin_payment_attempt` and `tap_begin_session_attempt` are listed at `database.md:328-329` though `20261004120000_drop_tap_payment_rpcs.sql` drops them and the chain does not hold them. The trigger list at `database.md:341` includes `set_`, `probe` and `audit_probe`. The table set itself matches the chain exactly.
- How to reproduce or confirm: the `pg_policies` join against the parsed table in a clone of the template.
- Impact: the page tells a reviewer "none declared … check before assuming" for two tables that have a policy, and shows more policies than exist on others; a reviewer using it as an RLS index is misled in both directions.
- Confidence: confirmed.
- Suggested fix: build this page from a database built from the chain (as the SQL CI already does), or subtract `drop policy` / `drop function` and handle the dynamic forms; at minimum say in the page that counts are statement counts and may be wrong both ways.
- Live step implied: none.

### F-SCR-02-009 Generated route URLs keep expo-router group segments

- Severity: low
- Aspect: documentation truth, generator
- Where: `scripts/docs-generate.mjs:165-171` (`toUrl` in `generateAppSurface`), output `docs/reference/app-surface.md:20-23`
- Effective: yes
- What is wrong: expo-router omits `(group)` directories from the URL, but `toUrl` keeps them, so the page lists `/(auth)/login`, `/(tabs)`, `/(tabs)/orders` and `/(tabs)/profile`, which are not URLs; `(tabs)/index.tsx` and the root `index.tsx` both resolve to `/`.
- Evidence: `app-surface.md:20` `| \`/(auth)/login\` | …`, `:22` `| \`/(tabs)/orders\` | …`. `apps/mobile/src/app` contains `(auth)` and `(tabs)`.
- How to reproduce or confirm: read the generated table against the expo-router group rule.
- Impact: a reader looking for the screen behind `/orders` or `/login` does not find it under that path.
- Confidence: confirmed.
- Suggested fix: drop `(…)` segments in `toUrl` and flag two files that resolve to the same URL.
- Live step implied: none.

### F-SCR-02-010 The environment reference omits variables read by build configuration, including `SENTRY_AUTH_TOKEN`

- Severity: low
- Aspect: documentation truth, secrets inventory
- Where: `scripts/docs-generate.mjs:547-593` (`generateEnvironment`), output `docs/reference/environment.md`
- Effective: yes
- What is wrong: the page says it lists "Every environment variable the code reads", but it scans only `src/`, `apps/mobile/src/` and `supabase/functions/`. `apps/mobile/app.config.js:53` and `vite.config.ts` read `SENTRY_AUTH_TOKEN`, and `vite.config.ts` also reads `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` and `DISABLE_HMR`; none is listed. `SENTRY_AUTH_TOKEN` is a secret named in CLAUDE.md §9. The generator's own comment at `:561-563` records the same failure mode for a function secret.
- Evidence: `grep -oE "process\.env\.[A-Z0-9_]+" apps/mobile/app.config.js vite.config.ts` lists the five names; `grep -n SENTRY docs/reference/environment.md` shows only the three public DSN/ENV/DEV pairs.
- How to reproduce or confirm: the two greps above.
- Impact: the secrets inventory is incomplete for build-time secrets.
- Confidence: confirmed.
- Suggested fix: scan the root and mobile config files (and optionally workflow `env:` blocks) into a "build-time" section.
- Live step implied: none.

### F-SCR-02-011 The parity script's local-only guard checks `PGHOST` alone, and connection failures exit without a message

- Severity: low
- Aspect: safety guard, failure visibility
- Where: `scripts/checkout-preview-parity.sh:54-57`, `:80`, `:78`
- Effective: yes
- What is wrong: the guard reads only `PGHOST`; libpq also takes the server from `PGHOSTADDR`, `PGSERVICE` and a connection-string `-d` value (the `PARITY_DB` name is passed to `psql -d` at `:78`). With `PGHOST` unset and `PGHOSTADDR` set to a remote address the guard passes and `dropdb` is attempted against it. The `dropdb` at `:80` sends all output to `/dev/null`, so under `set -e` any connection failure ends the script with exit 1 and no message.
- Evidence: `env -u PGHOST PGHOSTADDR=192.0.2.1 PGCONNECT_TIMEOUT=2 PARITY_DB=audit_scr_02_3_preview_parity bash -x scripts/checkout-preview-parity.sh --check` traced `+ dropdb --if-exists audit_scr_02_3_preview_parity` with no `refusing` line, then exit 1 with nothing printed (TEST-NET address, nothing reachable).
- How to reproduce or confirm: the command above.
- Impact: a developer with `PGHOSTADDR` or `PGSERVICE` pointing at a remote server could have the script create a database there and replay the whole migration chain; the database-name rule (`*preview_parity*`) still prevents dropping an existing real database.
- Confidence: confirmed for the guard; the remote write path was not executed.
- Suggested fix: refuse when `PGHOSTADDR` or `PGSERVICE` is set or `PARITY_DB` contains `=`, and let the first `dropdb` print its error.
- Live step implied: none.

### F-SCR-02-012 The parity fixture's `generatedFrom` block is stale and nothing checks it

- Severity: info
- Aspect: documentation truth
- Where: `scripts/checkout-preview-parity.sh:121-126` and `:141`; `apps/mobile/src/features/checkout/previewParity.fixture.json` (`generatedFrom`)
- Effective: yes
- What is wrong: `--check` compares only `digest`, `branch` and `cases`, so `generatedFrom.migrations` and `latestMigration` drift. The fixture says 155 migrations and `20261011120000_drop_push_devices_admin_select.sql`; the tree has 162 and `20261018120000_refund_cancelled_paid_orders.sql`. The digest and both `functionDefMd5` values (`22e2d4293545`, `12b6816d256c`) still match the chain, so the answers are current.
- Evidence: `--check` printed `parity fixture is current (digest 096d83735e2f…)`; `ls supabase/migrations/*.sql | wc -l` is 162; the emitted JSON from `audit_scr_02_2` gave the same function hashes.
- How to reproduce or confirm: the commands above.
- Impact: none on correctness; the comment "built from the migration chain in generatedFrom" now names an older chain.
- Confidence: confirmed.
- Suggested fix: either compare `functionDefMd5` too and drop the migration count, or say in the comment that `generatedFrom` records the last regeneration only.
- Live step implied: none.

### F-SCR-02-013 `scripts/docs-generate.mjs` is machine-compressed

- Severity: info
- Aspect: maintainability
- Where: `scripts/docs-generate.mjs` (750 lines; lines 323, 321, 396 and 703 are 609, 481, 463 and 409 characters)
- Effective: yes
- What is wrong: the ledger classes the file as `compressed`; §2.1 requires recording that. The long lines are prose strings in the generated pages, and Prettier expands the file to 870 lines with no hidden logic.
- Evidence: `awk '{print length($0)}'` over the file; the Prettier copy read in full.
- How to reproduce or confirm: the same commands.
- Impact: review of the generator is harder; the format check only refuses compression on changed files.
- Confidence: confirmed.
- Suggested fix: format it with Prettier in a separate change.
- Live step implied: none.

## Not verified

- Whether any real build or CI host runs these scripts through a symlinked
  working directory (F-SCR-02-001).
- The per-file test-block counts in `docs/reference/testing.md` against
  `npm test`; the generator's regexes were read, not measured.
- That the 40-hex action SHAs belong to the named actions (needs GitHub).
- The `--write` mode of `checkout-preview-parity.sh` was not run, because it
  rewrites tracked files.
- Unit tests: only `findUnhashedAssets` has one
  (`src/lib/immutableAssetNames.test.ts`). None of the other eight scripts has a
  test; `findViolations` is exported but untested.
