# DEP-02 findings: root `package-lock.json`

Package file: `package-lock.json` (4456 lines, blob `6bf3aef4de8b`, recomputed
with `git hash-object` and equal to `ledger.tsv`). Read from disk in four
consecutive ranges, 1-1100, 1101-2250, 2251-3400 and 3401-4456. The entry
fields (version, dev/optional/peer flags, dependencies, engines, os/cpu,
licence, bin, install-script flags) were read by eye. The `resolved` and
`integrity` values were checked by script over every entry rather than by eye,
as PLAN.md §2.1 asks for lockfiles. Ten long entries had their full JSON
printed separately, so no truncated field went unread.

Lenses: PLAN.md §5.1 and the §2.1 `lockfile` row. Every command ran in the
session scratchpad, on copies of `package.json` and `package-lock.json`.
Nothing was installed into the worktree, nothing live was touched, and no
database was needed.

## Mechanical results

| Check                          | Command                                                                                      | Result                                                                                                                                                                                                                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lockfile shape                 | `node -e` over `packages`                                                                    | `lockfileVersion` 3, 314 keys (root plus 313). 307 have `resolved` and `integrity`. 6 have neither and are all `inBundle: true` children of `@tailwindcss/oxide-wasm32-wasi` (lines 2090-2149), which ship inside that tarball. No `link`, no git, `file:` or tarball-URL sources, no aliases |
| Resolved host                  | `new URL(resolved).host` over 307 entries                                                    | `registry.npmjs.org`: 307 of 307                                                                                                                                                                                                                                                  |
| Resolved path matches name     | tarball file name vs `<name>-<version>.tgz`                                                  | 0 mismatches                                                                                                                                                                                                                                                                      |
| Integrity present and strong   | algorithm prefix                                                                             | `sha512`: 307 of 307                                                                                                                                                                                                                                                              |
| Integrity matches the registry | `npm view <name>@<version> dist.integrity` for all 307                                       | 307 OK, 0 mismatch. This includes the 75 platform binaries that a Linux install never fetches                                                                                                                                                                                     |
| Lockfile matches `package.json` | `npm ci --dry-run --ignore-scripts`                                                          | exit 0, "added 307 packages". Known positive: with root `react` changed to `^18.0.0` the same command exits 1 with "`npm ci` can only install packages when your package.json and package-lock.json … are in sync" and "Invalid: lock file's react@19.2.7 does not satisfy react@18.3.1" |
| Real install                   | `npm ci --ignore-scripts --prefer-online` (scratch)                                          | 232 packages installed and integrity-checked on fetch (Linux set)                                                                                                                                                                                                                 |
| Registry signatures            | `npm audit signatures` (scratch install)                                                     | "232 packages have verified registry signatures", "96 packages have verified attestations", no invalid or missing signature                                                                                                                                                       |
| Tree validity                  | `npm ls --all`                                                                               | exit 1, ELSPROBLEMS, one problem only: `nanoid@5.1.16 invalid: "3.3.18" from node_modules/@mapbox/mapbox-gl-draw overridden` (F-DEP-02-001)                                                                                                                                       |
| Advisories, all severities     | `npm audit --json`                                                                           | 4 moderate, 0 low, 0 high, 0 critical, 0 info: `glob` 13.0.6 (GHSA-3g3m-2fjr-6pw4), `minimatch` 10.2.5 (GHSA-g3hv-75wg-m249), propagated to `@sentry/bundler-plugins` 10.67.0 and `@sentry/vite-plugin` 5.4.0. All dev, all build-time. Accepted in `docs/DEPENDENCY_ADVISORIES.md` §3.2 |
| Advisories, production         | `npm audit --omit=dev`                                                                       | "found 0 vulnerabilities"                                                                                                                                                                                                                                                         |
| Repository gate                | `node scripts/audit-web-high.mjs`                                                            | passes, and warns "the web audit exception list is now unused; retire it" (F-DEP-02-002)                                                                                                                                                                                          |
| Engines                        | `semver.satisfies` against every entry's `engines.node`, Linux entries                      | Node 22.0.0 and 22.11.0 fail 9 entries, Node 22.12.0 fails 1 (`jsdom`) (F-DEP-02-005)                                                                                                                                                                                             |

`npm audit` reads today's advisory database (2026-11-22), not the database as
it stood at the pinned commit (2026-11-19). The two dates give the same answer
here, because the one advisory that changed (F-DEP-02-002) was withdrawn before
the pinned commit.

## Install scripts

Three entries carry `hasInstallScript: true`. Each script was read from the
registry tarball, unpacked into its own empty scratch directory.

| Package             | Line | Script                                     | What it does                                                                                                                                                                                                                                                                 | Justified                                                                                    |
| ------------------- | ---- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `@sentry/cli` 2.58.6 | 1525 | `postinstall: node ./scripts/install.js`   | Exits 0 when the platform package (`@sentry/cli-linux-x64` and the rest, all locked with integrity) resolves (`install.js:324-327`). Otherwise it downloads the binary from `https://downloads.sentry-cdn.com/sentry-cli` (`install.js:26-29`), outside the lockfile's integrity, with a checksum check that `SENTRYCLI_SKIP_CHECKSUM_VALIDATION=1` turns off (`install.js:294`) | Yes, for source-map upload. Dev only. The fallback path is not taken while optional dependencies install |
| `esbuild` 0.25.12   | 2874 | `postinstall: node install.js`             | Verifies the locked `@esbuild/<platform>` binary. Falls back to `npm install` of that package, then to a direct `registry.npmjs.org` download (`install.js:237-279`)                                                                                                         | Yes. It is the bundler Vite runs                                                             |
| `fsevents` 2.3.3    | 2984 | `install: node-gyp rebuild`                | Darwin only (`"os": ["darwin"]`), optional. Never runs on Linux CI or Vercel                                                                                                                                                                                                 | Yes. Local macOS file watching                                                               |

## Licences (313 non-root entries)

MIT 242, ISC 14, MPL-2.0 12, Apache-2.0 9, FSL-1.1-MIT 9, OFL-1.1 6,
BSD-2-Clause 6, BlueOak-1.0.0 6, MIT-0 2, 0BSD 2, BSD-3-Clause 2, CC-BY-4.0 1,
CC0-1.0 1, and `SEE LICENSE IN LICENSE.txt` 1. The non-permissive and
non-OSI entries are covered in F-DEP-02-004.

## Direct dependencies: drift, end of life, look-alike names

All 30 direct dependencies were checked with `npm view`. None is deprecated.
Each name is the canonical package, and each publisher's repository matches
(fontsource, mapbox, getsentry, supabase, tailwindlabs, vitejs, lucide-icons,
react, microsoft, testing-library, DefinitelyTyped, evanw, jsdom, prettier,
vitest-dev). None is one edit away from a different popular package. Six
transitive names that look unusual were also checked against their publishers
and are genuine: `obug` (sxzz, used by vitest 4), `iceberg-js` (supabase),
`@sentry/conventions`, `@exodus/bytes` (jsdom 29), `@asamuzakjp/nwsapi`
(dom-selector's fork of nwsapi) and `wgs84` (mapbox).

Majors behind the latest release: `@sentry/vite-plugin` 5.4.0 against 11.16.0
(accepted, §3.2), `@sentry/react` 10.67.0 against 11.16.0, `vite` 6.4.5 against
8.3.8 (the 6.x line still ships patches: 6.4.6 came out 2026-11-09 and is in
range but not locked), `vitest` 4 against 5, `jsdom` 29 against 31,
`typescript` 5.8 against 7.0, `@vitejs/plugin-react` 5 against 6,
`lucide-react` 0.546 against 1.77, and `esbuild` 0.25 against 0.28 (pinned
exactly on purpose). No direct dependency has a published end-of-life notice
that I could find. Whether the Vite 6 line will keep receiving security
patches now that 8 is current is unknown. It depends on Vite's support policy
at the time.

## Findings

No critical or high findings.

### F-DEP-02-001 The global `nanoid` override contradicts the lockfile, so `npm ls` fails, and its comment's claim is false

- Severity: low
- Aspect: dependencies, truth of comments
- Where: `package.json:68-71` (`"//overrides"` comment; `"nanoid": "3.3.18"`); `package-lock.json:1076-1104` (`@mapbox/mapbox-gl-draw` requires `"nanoid": "^5.0.9"` at line 1087; nested `node_modules/@mapbox/mapbox-gl-draw/node_modules/nanoid` 5.1.16 at line 1093); `package-lock.json:3526` (hoisted `nanoid` 3.3.18); `package-lock.json:3769` (`postcss` requires `"nanoid": "^3.3.16"`)
- Effective: yes (this is the tree CI and Vercel install)
- What is wrong: `overrides.nanoid` is a bare key, so npm applies it to every `nanoid` in the tree. The comment says "Both pins stay within the dependency ranges/majors already requested by their parents", but `@mapbox/mapbox-gl-draw`, which ships in the console bundle, asks for `^5.0.9`. The lockfile keeps 5.1.16 for it, which goes against the override, and npm reports the tree as invalid. The exact pin `3.3.18` also blocks the 3.x patch releases 3.3.19 and 3.3.20, which `npm view nanoid@3 version` lists. Separately, the comment's "undici is a jsdom/vitest dev dependency" is half wrong: in the lockfile only `jsdom` requires `undici` (`"undici": "^7.25.0"`), and `vitest` does not.
- Evidence: `npm ls --all` on a scratch `npm ci` of this lockfile exits 1 with `npm error code ELSPROBLEMS` and `npm error invalid: nanoid@5.1.16 …/node_modules/@mapbox/mapbox-gl-draw/node_modules/nanoid`, and the tree line `` `-- nanoid@5.1.16 invalid: "3.3.18" from node_modules/@mapbox/mapbox-gl-draw overridden ``. `npm install --package-lock-only` on the same pair reports "up to date" and keeps 5.1.16, so the disagreement is stable and the repository's gates do not see it (`npm ci` passes, and no workflow or script runs `npm ls`, per a grep of `.github` and `scripts` for `npm ls`).
- How to reproduce or confirm: copy `package.json` and `package-lock.json` to an empty directory, then run `npm ci --ignore-scripts && npm ls --all`.
- Impact: small today, because the installed tree is the correct one. The risk comes later. Any fresh resolution, such as a regenerated lockfile or a dependency bump that re-resolves `@mapbox/mapbox-gl-draw`, can apply the override as written and move the map-drawing library to nanoid 3, a major version below what it declares. The override's own comment would then tell a reviewer this cannot happen. A fresh resolution could not be tested here: npm 10.9.9 crashed in its peer-set builder (`Cannot read properties of null (reading 'edgesOut')`) with and without the overrides, so it says nothing about this repository.
- Confidence: confirmed for the `npm ls` failure and the false comment. Suspected for the re-resolution effect, which a fresh `npm install` without a lockfile on a working npm would settle.
- Suggested fix: scope the override to its parent (`"postcss": { "nanoid": "…" }`) or use a range (`^3.3.18`), and correct the comment. Consider adding `npm ls` to the dependency gate so this cannot recur unseen.
- Live step implied: none. A source change goes through a PR, and Vercel ships the console on merge (CLAUDE.md §13).

### F-DEP-02-002 The web tree's HIGH audit exception for picomatch is still active, but the advisory it covers was withdrawn on 2026-11-18

- Severity: low
- Aspect: dependencies, CI gate, stale document
- Where: `scripts/audit-web-high.mjs:8,27,32,43` (exception for `GHSA-fc5q-39xc-vjpf`, expiry `2027-01-31`); `docs/DEPENDENCY_ADVISORIES.md:140-160` (§3.3, "HIGH (both trees)", "Patched release as of review: None"); lockfile entry `package-lock.json:3708` (`picomatch` 4.0.5)
- Effective: yes (the exception list is live code in the required `Dependency audit (high+)` job)
- What is wrong: OSV records `GHSA-fc5q-39xc-vjpf` as "Withdrawn Advisory … withdrawn because it is not a security issue", with `"withdrawn":"2026-11-18T15:38:56Z"`. That is before the pinned commit (2026-11-19 13:54 +03:00). `npm audit` no longer reports it. The repository still carries the advisory as an accepted HIGH exception "weakening a required gate" in §3.3, and the web gate script still holds the exception. The script detects the problem itself and prints a warning on every run, but the warning is all that happens. The mobile gate (`scripts/audit-mobile-high.mjs:41,47`) carries the same entry and belongs to DEP-01 and the scripts package.
- Evidence: `curl -s https://api.osv.dev/v1/vulns/GHSA-fc5q-39xc-vjpf` returns `"summary":"Withdrawn Advisory: picomatch vulnerable to ReDoS …"` and the withdrawn timestamp above. `node scripts/audit-web-high.mjs` prints `::warning::the web audit exception list is now unused; retire it so a returning advisory is reviewed rather than silently accepted` and then `web dependency audit: no high/critical vulnerabilities`. `npm audit --json` lists no picomatch record.
- How to reproduce or confirm: run `node scripts/audit-web-high.mjs` from the repository root with root dependencies installed, and fetch the OSV record above.
- Impact: none on the shipped code. While the exception stands, a HIGH advisory published under the same ID before 2027-01-31 would pass the gate unreviewed, which is the case the script's own warning describes. The §3.3 text also tells an operator that a required gate carries a HIGH exception, which is no longer true.
- Confidence: confirmed.
- Suggested fix: retire the exception from both audit scripts and mark §3.3 closed by withdrawal, keeping the record. Also retire `src/lib/picomatchReachability.test.ts` if it exists only as the proof for this exception (`audit-web-high.mjs:43`).
- Live step implied: none.

### F-DEP-02-003 Install scripts run in build paths that carry production credentials, unlike the EAS workflows

- Severity: info
- Aspect: supply chain, secrets
- Where: `package-lock.json:1525` (`@sentry/cli`, `hasInstallScript`), `package-lock.json:2874` (`esbuild`, `hasInstallScript`); `vercel.json:6` (`"installCommand": "npm ci"`); `.github/workflows/production-gates.yml:259-269` (Deploy step: `TOKEN: ${{ secrets.VERCEL_TOKEN }}` in the step env, then `npx --yes "$VERCEL_CLI" build --prod`); contrast `.github/workflows/eas-build.yml:67-74` (`npm ci --ignore-scripts`, because `EXPO_TOKEN` is in that job's environment)
- Effective: unknown for the Vercel-hosted build (whether `SENTRY_AUTH_TOKEN` is present at install time is dashboard state, CLAUDE.md §13). No for the gated deploy job today, because it is inert while `DEPLOY_GATE_ENABLED` is unset.
- What is wrong: `npm ci` runs both postinstall scripts. In the gated deploy job, `vercel build` runs the install command as a child process of a step whose environment holds the Vercel production token. The repository already decided that install scripts must not run next to a production token in the EAS jobs, and that rule is not applied here. Both scripts were read and are benign at these versions: each exits once its locked platform binary resolves, and only Sentry's fallback reaches a host outside the npm registry (`downloads.sentry-cdn.com`). The exposure is the usual one: a compromised future release of either package would run with the token present.
- Evidence: script bodies quoted under "Install scripts" above. `grep -rn "ignore-scripts" .github` finds only `eas-build.yml:67,74` and `eas-status.yml:78,81`.
- How to reproduce or confirm: read the two workflow steps cited above. For Vercel, check whether build-time environment variables are exposed to the install step in the dashboard (read-only).
- Impact: build-time only, conditional on a compromise of `@sentry/cli` or `esbuild`. No customer path.
- Confidence: likely. The mechanism is confirmed from the source. What is present in Vercel's install environment is unknown.
- Suggested fix: decide deliberately. Either `npm ci --ignore-scripts` with a post-install check that the esbuild and sentry-cli binaries run (both work without their postinstall when optional dependencies install), or record in `docs/DEPENDENCY_ADVISORIES.md` why the web deploy path accepts what the EAS path refuses.
- Live step implied: a Vercel install-command change would be a Vercel Production change (CLAUDE.md §5, owner approval).

### F-DEP-02-004 No licence inventory exists, and the shipped console bundle includes a proprietary, telemetry-bearing licence

- Severity: info
- Aspect: licensing, data
- Where: `package-lock.json:3474` (`mapbox-gl` 3.25.0, `"license": "SEE LICENSE IN LICENSE.txt"`), used by `src/lib/map.ts`, `src/components/mobile/LocationPicker.tsx` and `src/components/admin/DeliveryZoneModal.tsx`; `package-lock.json:1525` and the eight `@sentry/cli-*` entries (`FSL-1.1-MIT`, dev); `package-lock.json:2699` (`caniuse-lite`, `CC-BY-4.0`, build-time); `package-lock.json:3171` and eleven platform entries (`lightningcss`, `MPL-2.0`, build-time); six `@fontsource/*` entries (`OFL-1.1`, shipped)
- Effective: yes
- What is wrong: the repository has no third-party licence list or notice file. `grep -rni "THIRD_PARTY\|third.party notice\|mapbox.*licen\|FSL-1.1"` over `docs`, `README.md` and `legal.html` finds nothing, while the same grep for `licen` alone does find files, so the search works. `mapbox-gl`'s `LICENSE.txt` (installed copy, lines 1-20) grants use "only with the relevant Mapbox product(s)" to "developers with a current active Mapbox account", ends automatically if that account lapses, and says "the SDK sends limited de-identified location and usage data". The other non-permissive licences are build-time or dev-only (FSL, MPL, CC-BY), or are font licences that allow embedding (OFL).
- Evidence: the licence tally above; `head -30 node_modules/mapbox-gl/LICENSE.txt`.
- How to reproduce or confirm: run the `node -e` licence tally over `package-lock.json` `packages`.
- Impact: a commercial dependency of the shipped console. Its right to run depends on an account in good standing, and it sends telemetry. The privacy side is already tracked elsewhere (`docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md` exists, and the claims and xref packages own it). Nothing here is a defect in itself.
- Confidence: confirmed.
- Suggested fix: keep a short licence inventory, for example in `docs/DEPENDENCY_ADVISORIES.md`, noting the Mapbox terms and the shipped OFL fonts.
- Live step implied: none.

### F-DEP-02-005 Root `engines.node` "22.x" admits Node 22 releases that locked dependencies reject

- Severity: info
- Aspect: correctness, build environment
- Where: `package.json:6-8` and `package-lock.json:45` (`"node": "22.x"`); `package-lock.json:3126` (`jsdom` 29.1.1 `"node": "^20.19.0 || ^22.13.0 || >=24.0.0"`); `package-lock.json:2429` (`@vitejs/plugin-react` 5.2.0 `"^20.19.0 || >=22.12.0"`); seven more at `^22.12.0` (the `@asamuzakjp/*` packages, `@exodus/bytes`, `data-urls`, `html-encoding-sniffer`, `whatwg-url`)
- Effective: no in practice. `.nvmrc` is `22`, so CI's `setup-node` and a fresh local install take the newest 22.x, which satisfies every entry.
- What is wrong: the declared range is wider than what the tree supports. On Node 22.0-22.11, nine Linux entries fall outside their `engines`; on 22.12, `jsdom` alone does. `vitest` and `jsdom` are test tooling, and `@vitejs/plugin-react` is in the console build.
- Evidence: `semver.satisfies` over all Linux entries: `22.0.0 9`, `22.11.0 9`, `22.12.0 1 jsdom`.
- How to reproduce or confirm: run the same loop with the repository's `node_modules/semver`.
- Impact: none on CI or Vercel today. A developer on an older 22.x gets `EBADENGINE` warnings, or failures with `engine-strict`.
- Confidence: confirmed.
- Suggested fix: declare `>=22.13 <23`, or note the floor next to `.nvmrc`.
- Live step implied: none.
