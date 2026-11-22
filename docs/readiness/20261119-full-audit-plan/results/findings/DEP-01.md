# DEP-01 findings: `apps/mobile/package-lock.json`

Package file: `apps/mobile/package-lock.json`, 8767 lines, blob
`29e77aee71a8` (recomputed with `git hash-object`, equal to `ledger.tsv`).
Last changed at the pinned tree by `c15928c` (#446, 2026-11-12).

## Method

Per PLAN.md §2.1 row `lockfile`, the file was processed mechanically over every
entry, not by eye, plus the §5.1 lenses where they apply to a lockfile. All
work ran on copies in the session scratchpad; nothing in the worktree was
written (`git status` checked before and after the one command that ran in the
worktree, `node scripts/audit-mobile-high.mjs`). No database was needed. Node
22.23.4, npm 10.9.9, run 2026-11-22.

Every check below was first shown able to fail on a seeded positive control.

1. **Whole-file line census, in five consecutive ranges** (1-2000, 2001-4000,
   4001-6000, 6001-8000, 8001-8767), with a script that classifies every line
   by key and flags anything else, plus control and bidi characters. Result:
   656 package-path lines and 656 `resolved` / 656 `integrity` lines; the only
   entry keys present are the standard lockfile v3 fields (`version`,
   `resolved`, `integrity`, `license`, `dependencies`, `optionalDependencies`,
   `peerDependencies`, `peerDependenciesMeta`, `engines`, `bin`, `funding`,
   `os`, `cpu`, `optional`, `peer`, `devOptional`, `hasInstallScript`); no
   `link`, `inBundle`, git, `file:` or `http:` spec; no control or bidi
   character. Control: a seeded U+202E and a seeded `git+ssh` resolved URL were
   both flagged.
2. **JSON parse of all 657 entries** (656 packages plus the root): every
   `resolved` host is `https://registry.npmjs.org` (656/656); every entry has a
   `sha512-` integrity (656/656); none lacks a licence field.
3. **Root entry versus `apps/mobile/package.json`**: `dependencies` and
   `devDependencies` are identical. `npm ci --dry-run --ignore-scripts` exits 0
   ("added 656 packages"). Control: with `typescript` changed to `~5.9.0` it
   exits 1 with "lock file's typescript@6.0.3 does not satisfy
   typescript@5.9.3". `npm install --package-lock-only` reproduces the file
   byte-identically (`cmp`), so the lockfile is canonical for this npm.
4. **Content integrity against the publisher**: a real
   `npm ci --ignore-scripts` in scratch installed 624 packages, which verifies
   each tarball against its lockfile `integrity`. For all 624, the installed
   `package.json` name, version, `dependencies`, `optionalDependencies`,
   licence and install-script presence equal the lockfile entry (control: a
   tampered version was flagged). The 32 platform-skipped optional packages
   were checked against the registry's `dist.integrity` (32/32 equal). The
   abbreviated packument of all 566 package names was fetched, and all 656
   lockfile integrities equal the registry's (0 mismatches, 0 versions missing
   from the registry).
5. **Deprecation**: 0 of the 625 locked name@version pairs is deprecated on the
   registry (control: `request@2.88.2` reads deprecated).
6. **`npm audit` at every severity** (`npm audit --json`, exit 1): 0 critical,
   0 high, 6 moderate, 0 low, 0 info. The six moderate records are `glob`
   13.0.7 (GHSA-3g3m-2fjr-6pw4), `minimatch` 10.2.6 (GHSA-g3hv-75wg-m249), and
   their dependents `@expo/cli` (nested under `expo`), `@expo/fingerprint`,
   `@sentry/bundler-plugins` and `@sentry/react-native` (direct). `npm audit
fix --package-lock-only` on a scratch copy moves 45 entries and still leaves
   6 moderate, so there is no non-breaking fix; the forced fix is a downgrade
   to `@sentry/react-native` 8.20.0. This matches
   `docs/DEPENDENCY_ADVISORIES.md` §3.1's accepted exception, except for the
   record count (F-DEP-01-002).
7. **Install scripts**: exactly two entries carry `hasInstallScript`, both
   `@sentry/cli` (3.8.0 at `node_modules/@sentry/cli`, lockfile line 2679, and
   2.58.6 nested under `@sentry/bundler-plugins`). Both run
   `node ./scripts/install.js` as `postinstall`. Read in the installed copy:
   it downloads a binary from `downloads.sentry-cdn.com` only when the
   platform's optional `@sentry/cli-<os>` package is absent, and validates its
   SHA-256 against the bundled `checksums.txt` unless
   `SENTRYCLI_SKIP_CHECKSUM_VALIDATION=1` (`scripts/install.js:154-175,287`).
   Justified: it is the Sentry source-map uploader the EAS and web export
   builds use. Where CI installs this tree: `eas-build.yml:74` and
   `eas-status.yml:81` use `npm ci --ignore-scripts` (both jobs hold
   `EXPO_TOKEN`); `design-system.yml:104` runs scripts, in a job with no
   `secrets.` reference.
8. **Licences** (from the lockfile, confirmed equal to the installed manifests):
   MIT 544, ISC 35, FSL-1.1-MIT 18, BSD-2-Clause 12, MPL-2.0 12, BSD-3-Clause
   9, Apache-2.0 6, BlueOak-1.0.0 6, MIT AND OFL-1.1 3, (MIT OR CC0-1.0) 2,
   Unlicense 2, 0BSD 2, Python-2.0 1, CC-BY-4.0 1, (MIT OR Apache-2.0) 1,
   CC0-1.0 1, (BSD-3-Clause OR GPL-2.0) 1. Not plain permissive and worth
   knowing: FSL-1.1-MIT is source-available, not OSI open source, and covers
   only the 18 `@sentry/cli` build-tool packages; MPL-2.0 is `lightningcss`
   (build time); OFL-1.1 is the three IBM Plex font packages, which ship;
   `node-forge` is dual-licensed and MIT-compatible under its BSD option.
   No GPL-only package.
9. **Direct dependencies (39)**: none deprecated; every one's registry
   `repository.url` is its canonical project (`expo/expo`, `expo/google-fonts`,
   `getsentry/*`, `supabase/supabase-js`, `react/react`, `react/react-native`,
   `software-mansion/*`, `react-native-async-storage/async-storage`,
   `appandflow/react-native-safe-area-context`,
   `charpeni/react-native-url-polyfill`, `necolas/react-native-web`,
   `react-native-webview/react-native-webview`, `DefinitelyTyped`,
   `microsoft/TypeScript`). An edit-distance-1 scan of all 566 names against
   each other and a list of popular names found only `color`/`colors` (`color`
   is required by `react-native-drawer-layout`; `colors` is not in the tree)
   and `babel-plugin-polyfill-corejs2`/`3` (both legitimate). Two unusual names
   were traced: `2g` 1.0.1 and `noxcturnal` 0.1.12 are declared by
   `@expo/metro-config` 58.0.21's published manifest and published by an Expo
   maintainer (`expo/noxcturnal`, `kitten/2g`). End of life: none is
   deprecated or archived; furthest behind latest are
   `react-native-url-polyfill` (2.0.0, latest 4.0.0),
   `@react-native-async-storage/async-storage` (2.2.0, latest 3.1.1, pinned to
   the Expo SDK 58 set) and `typescript` (6.0.3, latest 7.0.2). Recorded as
   observations, not findings.
10. **Overrides** (`apps/mobile/package.json:57-78`): every overridden package
    appears exactly once in the tree and its resolved version satisfies the
    override. One dependent's declared range is violated (F-DEP-01-001).

What could not be verified is listed at the end.

### F-DEP-01-001 The exact `nanoid` override resolves below the range `postcss` declares, contradicting its own comment

- Severity: low
- Aspect: X13 dependencies and supply chain; §5.1 lens 8 (truth of comments)
- Where: `apps/mobile/package-lock.json:6768-6771` (`node_modules/nanoid`
  3.3.18), `apps/mobile/package-lock.json:7244-7245,7264` (`postcss` 8.5.32
  requiring `"nanoid": "^3.3.20"`), `apps/mobile/package.json:56,61`
- Effective: yes (this is the resolved tree every install uses)
- What is wrong: `package.json:61` pins `"nanoid": "3.3.18"` exactly, and the
  `//overrides` comment at `package.json:56` says that "nanoid 3.3.18 closes
  GHSA-2v37-7h3g-55p8 inside the existing PostCSS-compatible 3.x range" and
  that "every bump stays within the same major, so no dependent's API
  expectations change". At the pinned tree, `postcss` 8.5.32 (itself raised by
  the `postcss` override) declares `nanoid ^3.3.20` (lockfile line 7264), so
  the override forces a version below the range its dependent requires. The
  comment's compatibility claim is false, and because the pin is exact, no
  later 3.x patch can be picked up without editing it.
- Evidence: a semver check over every lockfile entry, intersecting each
  dependent's declared range with each override, printed one conflict:
  `node_modules/postcss wants nanoid ^3.3.20 override 3.3.18`.
  `npm view postcss@8.5.30 dependencies.nanoid` and the same for 8.5.31 and
  8.5.32 each print `^3.3.20` (8.5.25 printed `^3.3.16`, so the comment was
  true when written). `npm ls nanoid` marks both uses `overridden`, so npm does
  not report the tree invalid. OSV records GHSA-2v37-7h3g-55p8 as fixed in
  3.3.18; the bulk advisory endpoint and OSV return no advisory for 3.3.18.
  Diffing the published 3.3.18 and 3.3.20 tarballs: only `index.js` (a size
  bound, `bytes > 1024` now throws), `index.cjs` (pool reset on a
  `randomFillSync` error) and type paths changed; `non-secure` is unchanged.
  Both consumers import `nanoid/non-secure` (`expo-router`
  `build/react-navigation/core/useRegisterNavigator.js:13`, `postcss`
  `lib/input.js:3`; no other file in either package requires plain `nanoid`).
- How to reproduce or confirm: copy `apps/mobile/package.json` and the
  lockfile to a scratch directory, `npm ci --ignore-scripts`, then
  `grep -n '"nanoid": "' package-lock.json` (lines 4761 `^3.3.18` from
  `expo-router`, 7264 `^3.3.20` from `postcss`) and `npm ls nanoid`.
- Impact: none measured today. Both consumers use the unchanged `non-secure`
  module, and `postcss` runs at build time. The cost is a false comment in a
  security-motivated override and a pin that will silently hold `nanoid` back
  from any future 3.x security patch, the opposite of what it was added for.
- Confidence: confirmed (range conflict and comment text); the "no impact
  today" part is likely, from reading the two import sites rather than
  executing them.
- Suggested fix: change the override to a range (`^3.3.20`) or drop it now
  that the dependents require a fixed version, and correct the comment.
- Live step implied: none for the change itself; the app picks it up only in
  the next EAS build.

### F-DEP-01-002 The documented audit state of this tree is stale: the one HIGH exception is a withdrawn advisory, and the moderate count differs

- Severity: low
- Aspect: X13 dependencies and supply chain; X17 documentation truth
- Where: `docs/DEPENDENCY_ADVISORIES.md:21-24` ("There is one today, the same
  in both trees: `picomatch` GHSA-fc5q-39xc-vjpf"), `:45-53` ("34 in the mobile
  tree"), `:104` ("7 moderate records, measured 2026-11-10");
  `scripts/audit-mobile-high.mjs:41,47,61` (the exception, its expiry and its
  proof); this lockfile's `picomatch` entries (4.0.7 at `node_modules/picomatch`,
  2.3.2 nested under `micromatch` and `jest-util`)
- Effective: yes (the gate code carries the exception today)
- What is wrong: OSV records GHSA-fc5q-39xc-vjpf as "Withdrawn Advisory ... it
  is not a security issue", `withdrawn` 2026-11-18T15:38:56Z, about 19 hours
  before the pinned commit (2026-11-19 10:54 UTC). Against this lockfile, npm
  audit now reports 0 high and 6 moderate records, not 34 high and 7 moderate.
  The exception in `scripts/audit-mobile-high.mjs` therefore matches nothing,
  and the document describes a gate state that no longer exists.
- Evidence: `npm audit --json` metadata:
  `{"info":0,"low":0,"moderate":6,"high":0,"critical":0,"total":6}`. The bulk
  advisory endpoint for `picomatch` 2.3.2 and 4.0.7 returns no record, while
  the same request returns the known `glob` and `minimatch` records (positive
  control). `curl https://api.osv.dev/v1/vulns/GHSA-fc5q-39xc-vjpf` returns
  the withdrawal. `node scripts/audit-mobile-high.mjs` (read-only, run in the
  worktree, `git status` unchanged) prints `::warning::the mobile audit
exception list is now unused; retire it ...` and `mobile dependency audit:
no high/critical vulnerabilities`, then exits 0. That is the branch at
  `scripts/audit-gate.mjs:102-114`: a warning, not a failure, so CI stays
  green. §3.1 says the 2026-11-10 records propagated to `expo`; today's six
  list the nested `@expo/cli` and not `expo`, so which record dropped out
  cannot be stated from the document alone.
- How to reproduce or confirm: in a scratch copy of the two files,
  `npm audit --json`; then `node scripts/audit-mobile-high.mjs` from the
  repository root.
- Impact: none to customers. The risk is the one the gate's own warning names:
  while the stale entry stays, a returning `picomatch` record on an excepted
  path would be accepted until 2027-01-31 instead of being reviewed. Readers of
  §1 and §3.3 get a wrong picture of the gate. The web tree has the same
  exception (`scripts/audit-web-high.mjs`), which DEP-02 or the scripts
  package should confirm.
- Confidence: confirmed for today's registry state. What npm audit reported
  on 2026-11-19 cannot be reproduced; OSV's withdrawal time is the only
  evidence for that date.
- Suggested fix: retire the `picomatch` exception from both gates and update
  `docs/DEPENDENCY_ADVISORIES.md` §1, §3.1 and §3.3 with a fresh measurement.
- Live step implied: none.

## Could not verify

- That the published tarballs equal their source repositories (provenance or
  attestations). Integrity proves the lockfile matches what the registry
  serves, not what the publisher built. Not attempted for 656 packages.
- What `npm audit` reported at the pinned commit's date: the advisory database
  is live, and this run is 2026-11-22.
- Licence texts inside each tarball versus the `license` field: only the field
  was compared.
- Whether the web export bundle contains both Sentry JS SDK copies (10.78.0
  direct, 10.75.2 nested under `@sentry/react-native`). Source imports are
  split by platform file (`src/lib/observability/index.ts:21` uses
  `@sentry/react-native`, `webCore.ts:22` uses `@sentry/react`), so it is
  unlikely; no bundle was built.
- End-of-life status beyond "not deprecated on the registry": no vendor EOL
  calendars were consulted.
- The GitHub advisory API (`api.github.com/advisories/...`) is not reachable
  from this session (403, sessions bound to configured repositories); OSV was
  used instead.
