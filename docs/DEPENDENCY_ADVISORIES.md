# Dependency advisories — gate, standing exceptions, and how to clear them

> Owned by `.github/workflows/production-gates.yml` (job: **Dependency audit**).
> This file is the only sanctioned place to record an advisory that is knowingly
> left unfixed. If an advisory is not listed here, CI failing on it is correct
> and the fix — not an edit to this file — is the answer.

---

## 1. What the gate enforces

Both dependency trees are audited on every PR, by `scripts/audit-web-high.mjs`
and `scripts/audit-mobile-high.mjs`. Each executes `npm audit --audit-level=high
--json` on its own tree (`--prefix apps/mobile` for the app) and fails closed.
Since 2026-11-18 both hand the report to the same verdict logic,
`scripts/audit-gate.mjs`, with their own exception tables. That logic is the
mobile gate's, moved without changing a verdict. The web gate had no exception
mechanism at all until then: it failed on any high. `src/lib/auditGate.test.ts`
proves that each boundary can still fail.

Each gate permits only exact, time-bounded HIGH exceptions recorded in §3, and
only while each one's evidence still holds. **There are none today, in either
tree** (since 2026-12-01; the last, `picomatch` GHSA-fc5q-39xc-vjpf, is §4.17).
Any critical advisory, any direct high advisory, malformed audit output, or a
stale exception entry fails CI.

**It annotates every direct high/critical advisory before reaching any verdict.**
Until 2026-10-08 it checked the expiry date first and exited, so once the date
passed it printed only *"exception expired"*. From 2026-10-02 to 2026-10-08 that
one line stood in front of five new root advisories, including a **CRITICAL**,
and named none of them. Bumping the date would not have accepted them — the
allowlist check would still have failed — but a routine-sounding message was
hiding a critical. An expired exception can no longer be the only thing a reader
sees. Excepted advisories are annotated as warnings rather than errors, because
an `::error` renders red on a PR even when the gate passes, and a gate that is red
on every green run teaches people to stop reading it.

The gate is set at **high**, not at moderate. That threshold is a deliberate
trade-off: the mobile tree carries a block of moderate advisories from upstream
Expo packages that have no non-breaking fix (§3.1). Gating at moderate would
fail every PR on something this repository cannot fix, and a gate that is always
red is a gate everybody learns to ignore.

**Re-read 2026-12-01 (supersedes the next two paragraphs):** both trees report
**0 high and 0 critical** with the cross-spawn pin (§4.18): web 2 moderate,
mobile 6 moderate. The picomatch exception is retired (§4.17), so neither gate
carries an exception.

*Superseded 2026-12-01:* **Re-read 2026-11-26:** `npm audit --json`
on copies of both lockfiles reports **0 high and 0 critical**: web 4 moderate,
mobile 6 moderate (§3.1 below says 7 for the mobile tree). The picomatch advisory
is no longer reported, and why (withdrawn or re-scoped) is not known from here.
With zero highs the gate passes on its early branch and warns that the exception
list is unused, so the §4.17 exception is dead weight until someone re-reads the
advisory and retires it by the "To clear" steps. The date-stamped text below is
the 2026-11-18 position.

As of **2026-11-18**, both trees carry exactly one HIGH advisory, `picomatch`
GHSA-fc5q-39xc-vjpf. It has no patched release, and it reached both trees when
GitHub reviewed it on 2026-11-17. It is excepted in both gates, bounded and
expiring (§4.17). Before the exception, **both gates were red on every pull
request**, and so was the gated deploy job, which needs the audit job. It
propagates to 5 high records in the web tree and 34 in the mobile tree. The
moderate advisories in §3.1 and §3.2 are unchanged. One record moved:
`@sentry/react-native` now counts as high, because it also reaches picomatch
through Metro.

*Superseded 2026-11-18:* as of **2026-11-10**, both trees were clean at
high/critical, and **the mobile gate held no exception at all**. The last one, `decode-uri-component`, left with
the Expo SDK 58 upgrade, which removed `query-string` from `expo-router`
(§4.15). What remains are moderates, which the gate does not block: Expo's in
the mobile tree (§3.1) and the Sentry Vite plugin's in the web tree (§3.2).

*Superseded 2026-11-10:* as of 2026-11-09 the mobile tree had one reviewed direct
HIGH advisory, `decode-uri-component`, propagating to 3 high records
(`decode-uri-component`, `query-string`, `expo-router`). It was the first
exception here that **shipped**. It was accepted because the vulnerable function
was proven never to be called, not because the code never reached a phone.

**On 2026-11-09 both gates were red, and every PR and every gated Vercel deploy
with them.** The `braces`/`node-forge` exception expired on 2026-11-07 with five
new `node-forge` highs, a `zod` high and a `decode-uri-component` high behind it,
and the web tree had picked up `undici` and `vite` highs. The fixes are §4.10–
§4.14; the gate annotated every one of them before refusing, which is the
2026-10-08 change paying for itself.

*Superseded, kept because the count is the point:* as of 2026-10-08 the mobile
tree carried two build-tool exceptions (`braces`, `node-forge`) propagating to
20 high records; as of 2026-09-02, two `image-size` advisories propagating to 15.

## 2. Why `npm audit fix` is not the default remedy here

On the mobile tree, plain `npm audit fix` can re-resolve a large portion of the
Expo CLI toolchain, React Native codegen, and related build tooling. On an app
heading for store review, that is a large, mostly unrelated change surface.

Prefer, in order:

1. **A targeted `overrides` entry** when the vulnerable package has a compatible
   fixed release and the dependent API contract remains valid.
2. **A real dependency upgrade** when the direct dependency has a fixed release,
   with the app built and smoke-tested afterwards.
3. **`npm audit fix`** only when the resulting lockfile diff is small enough to
   review, or when a deliberate SDK upgrade is already planned.
4. **A documented, expiring exception** only when there is no released fix and
   reachability/risk has been reviewed. The gate must remain fail-closed for all
   other advisories.

Always inspect dependency diffs before committing them.

## 3. Standing exceptions

### 3.1 Upstream Expo — moderate advisories (mobile tree)

| Field | Value |
| --- | --- |
| **Packages** | `glob` (GHSA-3g3m-2fjr-6pw4) and `minimatch` (GHSA-g3hv-75wg-m249). They are reached through `@expo/cli` and `@expo/fingerprint`, propagating to `expo`, and since the SDK 58 upgrade also through `@sentry/bundler-plugins` under `@sentry/react-native` 8.28. That is **7 moderate records, measured 2026-11-10**. `decode-uri-component`'s older moderate, GHSA-vcc3-ghjq-m6fr, left with §4.15 |
| **Severity** | Moderate |
| **Status** | Accepted. There is no fix on the SDK 58 line either: `npm audit` offers only semver-major moves, which here are **downgrades** (`expo` 53.0.11, `@sentry/react-native` 8.20.0), not fixes |
| **Reviewed** | 2026-11-10, on the SDK 58 upgrade (previously 2026-11-09 and 2026-08-03, for a different set: `@expo/config`, `@expo/config-plugins`, `@expo/prebuild-config`, `expo-splash-screen`, which the Expo 57.0.32 patch line no longer reports) |
| **Next review** | On the next Expo SDK upgrade, or 2027-03-31, whichever comes first |

`@expo/fingerprint` hashes the native project to decide whether a build needs
a fresh native binary. It runs on a developer machine or EAS builder, not on a
customer's phone, and its glob patterns come from the project's own files.
**The 2026-11-03 review date was missed by six days** — nothing runs the moderate
review on a schedule, which Workstream S5 of the 2026-11-09 compliance plan adds
for the high gate and should be read as covering this table too.

**To clear:** upgrade the Expo SDK deliberately, rebuild all targets, re-run the
audit, and remove this exception when the advisories disappear.

### 3.2 Sentry Vite plugin — moderate advisories (web tree)

| Field | Value |
| --- | --- |
| **Packages** | `glob` 13.0.6 (GHSA-3g3m-2fjr-6pw4) and `minimatch` 10.2.5 (GHSA-g3hv-75wg-m249), the same two advisories §3.1 accepts. Here they are reached only through `@sentry/bundler-plugins` 10.67.0 under `@sentry/vite-plugin` 5.4.0. That is **4 moderate records, measured 2026-11-11** |
| **Severity** | Moderate |
| **Reachability** | Build time only. Every console build loads the plugin, but `vite.config.ts` runs it only when `SENTRY_AUTH_TOKEN` is set, which is Vercel if the variable is set there (corrected 2026-11-26: this said "CI and Vercel"; no CI workflow sets the token for the web build, only `eas-build.yml` references it, as a preflight on the EAS environment). It uploads the console's source maps, using glob patterns from the build config rather than from any user. Nothing from this chain ships in a bundle |
| **Status** | Accepted. `npm audit` offers only `@sentry/vite-plugin` 11.12.0. That is a semver-major move, and the upload path it changes can only be exercised with the Vercel token |
| **Reviewed** | 2026-11-11, for the app-hardening checklist (S08) |
| **Next review** | On the next `@sentry/vite-plugin` major upgrade, or 2027-03-31, whichever comes first |

**Until 2026-11-11 the web tree's moderates were recorded nowhere.** There were
six of them. Two had a fix inside the existing range, which landed with this
entry (§4.16).

**To clear:** upgrade `@sentry/vite-plugin` deliberately. Then confirm that an
approved admin-web test event resolves to a readable stack (release validation
in `docs/SENTRY_WEB_OBSERVABILITY.md`), and remove this entry once the audit is
clean.

### What the gate cannot see — stated rather than implied

> **Read with the date in mind.** From 2026-11-18 to 2026-12-01 this section
> described a standing exception again: `picomatch` (§4.17) was a build-tool
> exception of the same kind, and the scan below was its proof. It is retired,
> and its scan entry is kept. It was first written for the
> build-tool exceptions retired on 2026-11-09 (§4.10, §4.11). Its argument — the dependency
> graph cannot tell build-time from runtime use, so only the built bundle can
> answer "does this ship?" — still holds, and the bundle scan it describes is
> **kept**: `braces`, `micromatch` and `node-forge` are build-tool libraries that
> must never reach a customer, excepted or not, and `node-forge` alone took six
> HIGH advisories in a year. The exception retired on 2026-11-10 (§4.15) was the
> opposite case: a library that shipped on purpose, bounded by a reachability
> proof instead of by the scan.

**The gate bounds the dependency graph, and the graph cannot tell build-time
from runtime use.** That is a real limit, and a third review pass on #416 reached
it. Its finding: a *new* customer-runtime dependency that itself depends on
`@expo/code-signing-certificates` would be absorbed into the approved closure,
and the gate would pass.

It cannot be closed by bounding one more hop, and that was measured rather than
argued. `node-forge`'s chain runs
`node-forge ← @expo/cli ← expo ← @sentry/react-native` — and `expo` and
`@sentry/react-native` are packages that **ship in the customer app** and
legitimately list the CLI as a dependency. Any bound strict enough to reject a
hypothetical runtime consumer also rejects that legitimate edge, i.e. today's
tree. Each additional bound only moves the open edge one hop higher. The review
findings went 3 → 1 → 1, each the same class one level up; the gate stopped being
extended there on purpose.

**So what the gate does and does not guarantee:**

- **Guaranteed:** no listed package or approved parent is declared by the app or
  imported by its source; no unapproved parent reaches the excepted packages; no
  other high or any critical passes; code signing cannot be switched on silently;
  and a stale or expired entry fails loudly.
- **Not guaranteed by the audit gate:** that a *new* third-party dependency does
  not pull `node-forge` or `braces` into the customer bundle through a CLI library
  it depends on. Adding such a dependency is a deliberate act the graph cannot
  distinguish from today's legitimate edges.

**The question that actually matters — does this code reach a customer? — is a
property of the built bundle, not the graph, and since 2026-10-09 it is checked
there, inside the build itself.** `npm run build` ends with
`node scripts/bundle-forbidden-libs.mjs dist`, which fails if code from
`node-forge`, `micromatch` or `braces` is in any JavaScript it just emitted — the
admin console and the Expo web export alike. The owner accepted merging #416
with the gap open on the condition that this follow-up close it.

**It lives in the build script, not in a CI step, because a CI step would have
checked the wrong artifact.** The first version of this check was a separate step
in the Production build job, scanning CI's own temporary `dist`. But production is
not deployed from that `dist`: it is rebuilt by Vercel's Git integration, or by
`vercel build --prod` in the gated deploy job, with production environment
settings — so the bundle customers receive was never the one scanned. Review
caught that on #417. `npm run build` is Vercel's `buildCommand` (`vercel.json`),
which makes it the build in all three places one happens: the CI build job,
Vercel's Git deploys and the gated deploy. A failing scan fails that build, so a
deploy that would ship one of these libraries does not happen and the previous
deploy keeps serving.

**How it recognises a library.** Minifiers rename identifiers but keep string
literals, so each library is identified by error messages from its *own* source.
Every signature was proven three ways before it was trusted: it survives
minification (present in a real minified bundle of its library), it is absent
from what this project ships, and it is distinctive. Generic phrases were rejected
on purpose — `"Expected a string"` is said by both `braces` and `micromatch` and
by libraries that are neither, and matching it would turn CI red for nothing.

**Signatures are chosen per vulnerable module, not per package — the first
version chose them per package and missed one.** Neither `braces` nor
`node-forge` has an `exports` map, so a dependency can import a single module by
its subpath and bundle nothing else from the library. `braces/lib/compile` — the
advisory's named sink — imported alone matched **nothing**: the only `braces`
signature lived in `lib/expand.js`. Review caught that on #417. Each vulnerable
module was then bundled alone and its closure read from esbuild's metafile, and
each is now recognised by a literal from **its own source**:

| imported alone | modules in its closure | signatures that match |
| --- | --- | --- |
| `braces/lib/compile` | `compile`, `utils`, `fill-range` | `compile`'s own `'node.isClose'` |
| `braces/lib/expand` | `expand`, `utils`, `stringify`, `fill-range` | `expand`'s `rangeLimit` message |
| `braces/lib/parse` | `parse`, `utils`, `stringify`, `constants` | `parse`'s `), exceeds max characters (` |
| `node-forge/lib/rsa` | 17 modules, including `asn1`, `random`, `aes`, `cipherModes` | `rsa`'s own `RSASSA-PKCS1-v1_5` message, `asn1`'s, and `cipherModes`' |

**`compile`'s only literal is a debug line upstream left in** —
`console.log('node.isClose', …)`. It survives minification, but in whichever
quote style the minifier picks (Metro keeps single quotes, esbuild emits double),
so it is matched as a *whole string literal*, quotes included: bare,
`node.isClose` is ordinary code in `xmlbuilder` and `plist`. Proven against
Metro's real output by planting `require("braces/lib/compile")` in the app and
building: the scan names the shipped entry file on `'node.isClose'`.

**Nothing in the table may come from a library that is not itself excepted —
and the first fix broke that rule.** It recognised `compile` by `fill-range`'s
`Invalid range arguments: `, since `compile` always loads it. But `fill-range` is
a separate package with no advisory, so an app using it *without* `braces` would
have failed the build as though `braces` had shipped. Review caught that on #417
too; the suite now bundles `fill-range` alone and requires **no** finding.

Distinctiveness was measured over all 19 284 installed JavaScript files in both trees: each `braces`
signature occurs in exactly six — the library's own module, and five build/dev
tools that **vendor a full copy of `braces`**: `vite`, two `rollup` bundles,
`prettier`, and `resolve-workspace-root` (under `@expo/config`). No unrelated
library says any of them, so a match always means `braces`' code. Those vendored
copies are a gap the audit gate cannot see at all — npm audits declared packages,
not code inlined into another package — and the bundle check catches them if one
ever ships. `micromatch`'s signature occurs only in `micromatch` and the two of
those tools that vendor it too (`prettier`, `resolve-workspace-root`); each
`node-forge` signature only in `node-forge`'s own module and its two prebuilt
`dist` bundles. `rsa` is caught three times over because it loads `random → aes →
cipherModes`; that is why removing both its own and `asn1`'s signature still
passed under mutation, and it was traced to that closure rather than assumed.
The suite bundles each of these four modules alone on every run and requires it
to be recognised; restoring the original single `braces` signature fails it on
`compile` and `parse`.

**A signature that stops matching does not fail anything — the check would just
pass for ever.** So `src/lib/bundleForbiddenLibs.test.ts` re-bundles each library
minified on every run and requires each signature to survive, *individually*:
mutation testing showed that rewording one of a library's messages is caught only
by the per-signature assertion, because the library-level check still passes on
the others. A dead signature beside a live one would silently shrink what is
caught. The same suite proves the scan fails closed on a missing or empty build
rather than passing on nothing.

**What the bundle check does not see.** It scans what `npm run build` emits.
Native iOS and Android JavaScript is built by EAS, not by that script; the web export comes from the same
source and Metro configuration and is a strong proxy, but a library imported only
from a platform-specific file (`*.native.ts`, `*.ios.ts`, `*.android.ts`) would
not appear in it. And `compile` on its own is recognised only through a
`console.log` call, so a build that strips console calls (`drop_console`,
`babel-plugin-transform-remove-console` — neither configured today) would
silently lose that one module; `parse` and `expand` would still be caught. That
is narrower than the gap it replaces, and the **2026-11-07 expiry** still forces
this review within a month.

**The stale-entry check was weakened, then restored.** The original `image-size`
gate failed unconditionally on any unobserved allowlisted advisory. The first
version of this rewrite added a guard that skipped the check when the package was
absent from the tree — exactly the case that matters. Run against that version,
the "listed advisory whose package has left the tree" mutant **survives**, which
is the proof the defect was real rather than hypothetical.

## 4. Resolved

### 4.1 `postcss` — path traversal (GHSA-r28c-9q8g-f849) — HIGH

Arbitrary `.map` file disclosure via `sourceMappingURL` auto-loading.
Present in both trees at 8.5.16, transitively.

- Web tree: patched to 8.5.25.
- Mobile tree: `overrides` entry → `^8.5.25`.

### 4.2 `brace-expansion` — DoS via unbounded expansion (GHSA-mh99-v99m-4gvg) — HIGH

Out-of-memory process crash on a maliciously crafted brace pattern.

- Web tree: patched to 5.0.9.
- Mobile tree: `overrides` entry → `^5.0.9`.

### 4.3 `undici` — five advisories at 7.28.0 — HIGH (web tree)

`undici` entered this tree only through `jsdom`, a test/dev dependency. It was
still fixed rather than excepted because a compatible patch existed.

- Web tree: root `package.json` override → `^7.29.0`.
- Mobile tree: not present.

### 4.4 `js-yaml` — quadratic CPU consumption in `!!omap` (GHSA-5p4m-2wfm-xmqj) — HIGH (mobile tree)

CVE-2026-59870. `js-yaml` reaches the mobile tree through
`expo → @expo/cli → @expo/xcpretty`, a build-log formatter. A compatible patched
release existed, so the issue was fixed rather than excepted.

- Mobile tree: `overrides` entry → `^4.3.1`.
- Web tree: not present.

### 4.5 `image-size` — two infinite-loop DoS advisories — HIGH — RETIRED 2026-10-08

The exception that sat at §3.2 from 2026-08-10. **Retired by removing the
package, not by extending the date** — `image-size` is no longer in either tree.

`metro@0.84.5` replaced its `image-size` dependency with an internal reader
(`metro/src/lib/imageSize`). The mobile tree carried **two complete Metro
families**: `0.84.5`, which `@expo/metro` pins exactly and which Expo's own build
runs on, and a duplicate `0.84.4` pulled in by
`@react-native/community-cli-plugin`, which still depended on `image-size`.
`apps/mobile/package.json` now pins the fourteen Metro packages to `0.84.5`,
exactly matching Expo's pin *(as of 2026-10-08; recomputed 2026-11-26: the same
fourteen overrides now read `0.87.1`, and the lockfile resolves `metro` 0.87.1)*. The plugin declares `metro: ^0.84.3`, which `0.84.5`
satisfies, so this stays inside the declared contract. Lockfile: **19 packages
removed, 0 added**; outside the Metro family nothing moved.

**Evidence that the change is safe:** the full production build passes (Vite and
the Expo web export); and the old reader (`image-size@1.2.1`) and Metro's new one
return **identical dimensions on all 51 images** Metro sizes — the app's own
assets plus the `expo-router` and React Navigation library assets.

**Why `image-size@2.0.4` was not the fix.** It was published on 2026-09-14 and
patches both advisories, so the exception's stated premise — "no patched release"
— had stopped being true. But it cannot be dropped under `metro@0.84.4`: in the
ordinary non-zip case Metro calls `imageSize(filePath)` with a **path string**
(`Assets.js:174-177`), and 2.x's default export accepts only a buffer. Measured on
`apps/mobile/assets/icon.png`: `1.2.1` returns `1024x1024` for both a path and a
buffer; `2.0.4` returns `1024x1024` for a buffer and **throws** on the path. An
override to 2.x would have broken every image in every build. A patched release
existing is not the same as a patched release being adoptable.

**The 2026-09-02 re-review was wrong on one question, and the correction is the
point of keeping this entry.** It asked *"Does upgrading the dependent escape it?"*
and answered **No**, citing `metro@0.87.0`, then the latest — which did still
declare `image-size: ^1.0.2`. But `metro@0.84.5`, published **2026-08-19**, two
weeks before that review and one patch above the installed `0.84.4`, had already
dropped it. The review checked the newest release and not the patch line of the
installed minor. Its other two answers were accurate on the day: no patched
`image-size` existed until 2026-09-14, and `0.87.0` really did declare it.

To be exact about what was missed: on 2026-09-02 `0.84.5` was **published** but
**not yet in the tree** — the lockfile then held only `metro@0.84.4` and
`@expo/metro@56.0.0`. It arrived later, nested, when `@expo/metro` moved to
`56.0.2`. So the escape was one patch release away and inside the declared range,
not already installed.

**The generalisable rule: "no upgrade escapes it" must be checked against the
patch line of what is installed, not only against the latest release.** A newer
major or minor still carrying the dependency says nothing about whether a patch of
the current one dropped it.

### 4.6 `shell-quote` — command injection in `quote()` (GHSA-pqg4-j6r4-53mv) — CRITICAL (mobile tree)

Command injection via a line terminator in a token following a `{ comment }`
token. Affected `>= 1.8.4 < 1.11.0`; the mobile tree held `1.9.0` through
`react-devtools-core` (`^1.6.1`).

- Mobile tree: `overrides` entry → `^1.11.0`, resolving `1.12.0`.
- Web tree: not present.

**It was present and unreported between 2026-10-02 and 2026-10-08**, hidden
behind the expired-exception message described in §1.

### 4.7 `brace-expansion` — three further DoS advisories — HIGH (both trees)

`GHSA-q2hr-2g5m-vwhr` (`< 5.0.12`), `GHSA-qhr7-859c-m2p7` (`< 5.0.11`) and
`GHSA-6j4f-fj2g-mc7p` (`< 5.0.10`), all scoped to `>= 4.0.0`, published after
§4.2's fix to `5.0.9`.

- Web tree: patched to `5.0.12` inside `minimatch`'s `^5.0.5`; no override needed.
  It was checked first that the web tree carries a single 5.x copy, so nothing
  on 1.x or 2.x is forced up a major.
- Mobile tree: existing `overrides` entry raised `^5.0.9` → `^5.0.12`.

### 4.8 `source-map-js` — event-loop DoS via indexed source maps (GHSA-68fv-2mgg-jv7q) — HIGH (both trees)

Affected `>= 1.0.0 < 1.2.2`.

- Web tree: patched to `1.2.2` inside the `^1.2.1` its three dependents declare.
- Mobile tree: `overrides` entry → `^1.2.2`.

### 4.9 `undici` — two advisories at 7.29.0 — HIGH (web tree)

`GHSA-rfgv-xxqx-mfg5` (DoS via an unrequested WebSocket subprotocol) and
`GHSA-w293-vg96-wgc3` (TLS certificate validation bypass in `BalancedPool`), both
fixed in `7.29.1`. Still reached only through `jsdom`, a test dependency.

- Web tree: root `overrides` entry `^7.29.0` → `~7.29.1`. **Tilde on purpose:**
  `^7.29.1` resolves to `7.30.0`, a minor bump nobody needed. Tilde holds it to
  the patch.

### 4.10 `braces` — stack-exhaustion DoS (GHSA-vfj7-8cjw-p6xm) — HIGH — RETIRED 2026-11-09

**Retired because npm's advisory database no longer reports it for `braces`
3.0.3** — measured 2026-11-09 against the registry's bulk advisory endpoint,
which is what `npm audit` reads. Whether it was withdrawn or re-scoped could not
be read from here (the GitHub advisory API is outside this session's scope). The
gate's stale-entry check is what surfaced it: the entry was removed rather than
carried. The original review follows unchanged.


| Field | Value |
| --- | --- |
| **Package** | `braces` |
| **Advisory** | `GHSA-vfj7-8cjw-p6xm` |
| **Severity** | High |
| **Affected** | `<= 3.0.3` |
| **Patched release as of review** | **None.** `3.0.3` is the latest published version and is itself affected |
| **Reachability in SMA** | `braces` ← `micromatch` ← `metro-file-map` / `@expo/metro-file-map`: build-time file watching over the repository's own glob patterns. **The gate bounds `micromatch`'s parents, not only `braces`'** — see below |
| **In the customer bundle?** | **No** — measured against the deployed `/app` entry bundle (4.4 MB): zero `micromatch`, zero `braces` library code. Its single `braces` hit is React Helmet's error text *"Did you forget to wrap your children in braces?"* |
| **Reviewed** | 2026-10-08 |
| **Exception expires** | **2026-11-07** |
| **Clear when** | `braces` publishes a release above `3.0.3`, or `micromatch` stops depending on an affected line |

A stack-exhaustion DoS on deeply nested brace patterns. Reaching it needs an
attacker-supplied glob pattern fed to the bundler during a build; in SMA those
patterns come from the repository's own Metro configuration.

**Why the bound reaches two levels up.** `braces`' only parent is `micromatch`,
a general-purpose glob library that any runtime package could use. The first
version of this exception bounded only `braces`' parent — so a customer-runtime
package depending on `micromatch` would have joined the approved closure and
passed. The gate now also requires `micromatch`'s parents to be exactly the two
Metro file-map packages, and rejects `micromatch` as a direct mobile dependency.
Review caught this on #416. **A reachability bound has to reach a build tool; a
bound that stops at a generic library proves nothing.**

### 4.11 `node-forge` — PKCS#1 v1.5 signature verification (GHSA-86w9-cpqp-85rv) — HIGH — RETIRED 2026-11-09

**Fixed by `node-forge` 1.4.3** (published 2026-11-04), which both dependents
accept (`@expo/cli` and `@expo/code-signing-certificates` require `^1.3.3`). It
arrived as part of the Expo 57.0.32 patch bump (§4.12). 1.4.3 also fixes five
further HIGH advisories that appeared after the exception was granted —
GHSA-7wch-p9px-956x (PEM ReDoS), GHSA-jc66-7q78-782g (PKCS#12 MAC forgery),
GHSA-8hrf-8g6f-7xwp and GHSA-hqq3-7jhf-c5jx (TLS DoS), GHSA-5x38-2vff-x55p
(X.509 basicConstraints bypass). The exception expired on 2026-11-07 with all
five unreviewed, and the gate refused them, as designed. The code-signing
precondition and the bundle-scan entry are kept as history and as a guard
respectively. The original review follows unchanged.


| Field | Value |
| --- | --- |
| **Package** | `node-forge` |
| **Advisory** | `GHSA-86w9-cpqp-85rv` |
| **Severity** | High |
| **Affected** | `<= 1.4.0` |
| **Patched release as of review** | **None.** `1.4.0` is the latest published version and is itself affected |
| **Reachability in SMA** | `node-forge` ← `@expo/cli`, `@expo/code-signing-certificates`: the Expo CLI and its EAS Update code-signing helper |
| **In the customer bundle?** | **No** — zero `node-forge`, `forge.pki`, `pkcs12` or PEM certificate strings in the deployed `/app` bundle, and no app source imports it |
| **Reviewed** | 2026-10-08 |
| **Exception expires** | **2026-11-07** |
| **Clear when** | `node-forge` publishes a release above `1.4.0`, or Expo's code-signing path stops depending on it |

**The flaw is in signature verification, so the deciding question was whether
this app verifies anything with it.** It does not. The only place the Expo
toolchain uses `node-forge` to sign or verify is **EAS Update code signing**, and
that is not configured here — checked against the **resolved** Expo config
(`npx expo config`, which combines `app.json` with the dynamic `app.config.js`):
no `updates` block, no `codeSigningCertificate`, no updates plugin. And
**`expo-updates` is not in the mobile lockfile at all**, nor declared by anything
in it. The first version of this entry cited `app.json` alone, which was
incomplete: a dynamic `app.config.js` can enable code signing that `app.json`
does not show. The conclusion held; the evidence did not cover it until the
resolved config was read. On a
device, update signatures are verified by native code in `expo-updates`, not by
this library. **That precondition is now enforced by the gate, not by this paragraph.** The
gate fails the `node-forge` exception if `expo-updates` appears anywhere in the
mobile lockfile, or if any of `app.json` / `app.config.{js,ts,mjs,cjs}` mentions
`codeSigningCertificate`, `codeSigningMetadata` or `expo-updates`. It is a static
check because the audit job installs nothing, and it does not need the resolved
config: EAS Update code signing cannot run without `expo-updates`, so that
package's absence rules the feature out. Turning code signing on therefore fails
CI and forces this review — which is the point, since it is the one change that
would give the flaw a live consumer.

### How the retired build-tool exceptions were bounded (history)

`scripts/audit-mobile-high.mjs` accepts only these two exact GHSAs on these two
exact packages; bounds the immediate parents of each excepted package **and of
the generic `micromatch` between `braces` and Metro**; requires every HIGH record
to belong to the union of the two packages' npm `effects` closures; enforces the
code-signing precondition `node-forge` rests on; and fails if a listed advisory is
no longer present, so a stale entry cannot sit waiting to accept its package
again.

**It also keeps every package on an approved path out of the app itself** — each
bounded package *and every approved parent* — in two ways. None may be a direct
mobile dependency; and the app's own source (`apps/mobile/src`) may not import
any of them, which catches a hoisted package used without being declared, a path
no `package.json` check can see. A bound proves the excepted code is reached only
*through* a build tool, and proves nothing if the app uses that build tool's
library directly: `@expo/code-signing-certificates` is an ordinary JS library
whose only dependency is `node-forge`, so declaring and importing it would put the
signature-verification flaw in the customer bundle while every graph check still
passed. The import pattern was validated on ten known-positive import forms and
six look-alike negatives before its clean result on the real source was trusted;
an empty source tree fails rather than passing as a scan over nothing.

**That heading was false when first written, for one precondition.** The
`node-forge` exception rested on code signing being off, and only this document
said so — the gate would have kept passing with code signing on. Review caught it
on #416, together with the `micromatch` bound and a weakened stale-entry check
(below). A second review pass then found the approved parents unchecked for
directness; that whole class — declared *or* imported — is now closed. All of it
is enforced in the gate.

**Mutation-tested against the real audit output, every mutant's precondition
confirmed before its verdict was counted:**

| mutant | result |
| --- | --- |
| an unreviewed high | killed |
| a new reachability path for `node-forge` | killed |
| `micromatch` gains an unapproved parent | killed |
| `micromatch` becomes a direct dependency | killed |
| code signing configured in `app.json` | killed |
| `@expo/code-signing-certificates` declared as a direct dependency | killed — and **survives** the revision before it |
| `@expo/cli` declared as a direct dependency | killed |
| app source imports `node-forge` **without declaring it** | killed |
| a listed advisory whose package has left the tree | killed |
| an expired date | killed — and still names every advisory |
| a real critical (lockfile-confirmed: 6 critical records) | killed |
| a critical plus an expired date — the state of 2026-10-02 to 2026-10-08 | killed — and names the critical |

### 4.12 `zod` — memory exhaustion validating oversized collections (GHSA-mrhx-c7xc-m3w5) — HIGH (mobile tree) — RESOLVED 2026-11-09

Reached only through `@expo/cli` (`^3.25.76`); there is no fixed 3.x release.
Cleared **without an exception** by bumping `expo` `~57.0.24` → `~57.0.32`, which
requires `@expo/cli ^57.0.33` — a release that drops `zod` entirely. The same
bump brought `node-forge` 1.4.3 (§4.11) and ~50 patch-level Expo toolchain and
runtime updates; `npx expo install --fix` then aligned `expo-linking`,
`expo-location`, `expo-notifications`, `expo-router` and `expo-splash-screen` to
the versions Expo 57.0.32 expects. Runtime packages moved (e.g.
`expo-modules-core` 57.0.18 → 57.0.25), so the next EAS build carries them and
needs the device regression in `RELEASE_CHECKLIST.md` §7.

### 4.13 `undici` — four advisories at 7.29.1 — HIGH (web tree) — RESOLVED 2026-11-09

GHSA-xjj6-f33q-929c, GHSA-4w7w-5xrc-9h26, GHSA-2m5v-pch6-74hx and
GHSA-qrxm-fqhp-jwvm, all fixed in 7.30.1. The root override moved `~7.29.1` →
`~7.30.2`, inside jsdom's `^7.25.0`. Dev/test dependency only.

### 4.14 `vite` — `launch-editor` existence check bypass on Windows (GHSA-587h-7wmj-h5pm) — HIGH (web tree) — RESOLVED 2026-11-09

Affected `<= 6.4.3`; the range floor moved `^6.2.3` → `^6.4.5`, so a lockfile
regeneration cannot fall back to a vulnerable 6.x. Build tool only.

### 4.15 `decode-uri-component` — quadratic DoS (GHSA-qr28-fpjm-wq7f) — HIGH (SHIPPED, function-unreachable) — RETIRED 2026-11-10

**Retired 2026-11-10 by the Expo SDK 58 upgrade, the fix this exception was
waiting for.** `expo-router` dropped `query-string` in 58.0.13
(expo/expo#50725, "Replace query-string with URLSearchParams"); SDK 58 pins
`~58.0.30`. Measured after the upgrade:

- `npm ls query-string decode-uri-component` in `apps/mobile` is empty.
- The mobile gate reports no high or critical, and its exception tables are
  empty. The expiry now applies only while an entry exists.
- **The empty gate was mutation-tested.** Re-adding `decode-uri-component@0.2.2`
  made it fail (exit 1); removing it again made it pass (exit 0).
- The proof test, `src/lib/decodeUriComponentReachability.test.ts`, was deleted
  with it, because it proved something about code that is no longer installed.

The original review follows unchanged.


| Field | Value |
| --- | --- |
| **Package** | `decode-uri-component` 0.2.2 |
| **Advisory** | `GHSA-qr28-fpjm-wq7f` |
| **Severity** | High |
| **Affected** | `<= 0.5.0` |
| **Patched release** | `0.5.1` — **ESM-only** (`"type": "module"`), so it cannot replace the CommonJS `require()` in `query-string` 7 |
| **Reachability in SMA** | `decode-uri-component` ← `query-string` 7.1.3 ← `expo-router` 57.0.30 — **ships in the customer app** |
| **Why it is accepted anyway** | The vulnerable function is never **called**. Proven by `src/lib/decodeUriComponentReachability.test.ts` against the installed tree on every run — see below |
| **Reviewed** | 2026-11-09 |
| **Exception expires** | **2026-12-31** |
| **Clear when** | The Expo SDK 58 upgrade lands: `expo-router` 58 no longer depends on `query-string` (measured: `expo-router@58.0.30` has no `query-string` dependency) |

**This is a different kind of exception from every one before it, and the
difference is the argument.** The build-tool exceptions it replaces (§4.10,
§4.11) rested on *the code never ships*. This one ships, so that argument is not
available. What is proven instead is narrower: **nothing calls a decoding
function**. That is a weaker guarantee, which is why the expiry is seven weeks
and tied to the upgrade that deletes the package.

**An override was considered and rejected, because it would break the app
instead of fixing it.** `0.5.1` exports `export default function`; `query-string`
7 does `const decodeComponent = require('decode-uri-component')` and calls it.
Metro would bundle that without complaint, but `require()` of a transformed ES
module returns `{ default: fn }`, so the first call would throw a TypeError —
at runtime, on a customer's phone. No `expo-router` 57.x patch drops
`query-string`; every one through 57.0.30 keeps it.

**What the proof checks, against the installed tree, on every run:**

1. `query-string` is 7.1.3 and `decode-uri-component` 0.2.2 — the versions the
   rest was derived from. In 7.1.3 the entry points that reach `decode()` are
   `parse`, `parseUrl`, `stringifyUrl` (it calls `parse`), `pick` and `exclude`;
   `stringify` and `extract` never decode.
2. Exactly four `expo-router` build files import `query-string`, and of all
   their calls on it, **exactly one decodes**: `queryString.parse()` in the
   *vendored* `react-navigation/core/getStateFromPath.js`.
3. That vendored parser is only ever a **default parameter**
   (`linking?.getStateFromPath ?? core.getStateFromPath`). `expo-router`'s
   linking config always supplies its own, which delegates to its fork
   (`fork/getStateFromPath.js`); the fork imports no `query-string` (its own copy
   of the parse is commented out) and never calls the vendored default; and
   nothing in `expo-router` calls the vendored default directly.
4. Nothing else in the installed mobile tree, and nothing in `apps/mobile/src`,
   imports `query-string` or `decode-uri-component` — with a known positive
   (`query-string`'s own `index.js`) asserted first, so a clean result cannot
   mean a blind pattern.

When the proof cannot run in CI (the mobile tree missing), it **fails** rather
than skipping; it skips only on a developer machine without `apps/mobile`
installed. Even on the path it rules out, the impact would be a slow parse of an
attacker-crafted deep link on the customer's own device — a self-inflicted
freeze, not data exposure.

#### How it was bounded (history)

`scripts/audit-mobile-high.mjs` accepts only `GHSA-qr28-fpjm-wq7f` on
`decode-uri-component`, and bounds the whole chain: `decode-uri-component` may
have only `query-string` as its parent, and **`query-string` may have only
`expo-router`** — `query-string` is a general-purpose library, and a second
consumer would call `parse()` with nobody having checked (the same lesson as
#416, where bounding `braces` only at `micromatch` proved nothing).

`expo-router` is declared as the chain's **runtime root**: the one package on an
approved path that is allowed to be a direct dependency, because it is the app's
router. Nothing else on the path may be declared or imported by app source.

**The proof is the precondition, and the gate enforces it** (boundary 4): it
fails if `src/lib/decodeUriComponentReachability.test.ts` is missing or stops
naming the advisory, so the exception cannot outlive its evidence. The retired
`node-forge` exception taught that a precondition living only in this document
is not a precondition (§4.11).

**Mutation-tested, every mutant's precondition confirmed before its verdict was
counted.** Proof (planted into the installed `expo-router` build, then restored
byte-for-byte):

| mutant | result |
| --- | --- |
| a fork file gains a `queryString.parse()` call | killed |
| a fifth `expo-router` file starts importing `query-string` | killed |
| the linking config stops supplying its own `getStateFromPath` | killed |
| app source imports `query-string` | killed |
| another installed package requires `decode-uri-component` | killed |
| the fork delegates to the vendored default parser | killed |

Gate:

| mutant | result |
| --- | --- |
| the proof file deleted | killed |
| the proof no longer names the advisory | killed |
| `query-string` declared as a direct dependency | killed |
| the exception date in the past | killed |

### 4.16 `vitest` / `@vitest/mocker` — two moderate advisories (web tree, test runner) — RESOLVED 2026-11-11

| Advisory | Affects | What it is |
| --- | --- | --- |
| GHSA-82fw-gwwq-j7x9 | `< 4.1.11` | path traversal / arbitrary file read through a redirect mock |
| GHSA-qxg6-89mg-rqv8 | `< 4.1.12` | code injection through unauthenticated manual-mock registration |

Both are in the test runner only, so nothing shipped. The fix moves `vitest`
`^4.1.10` → `^4.1.12` (published 2026-10-15). That moves the seven `@vitest/*`
packages with it, plus `chai` 6.2.2 → 6.3.0 and `tinyrainbow` 3.1.0 → 3.2.0,
each inside its existing range. The web audit went from 6 moderates to 4
(§3.2), and the suite is unchanged at 213 files / 3,667 tests.

**How the lockfile was written, because the obvious command fails.** npm 10.9
is the version CI and Vercel run with Node 22, and it crashes resolving this
tree. Both `npm install` and `npm update` stop with *"Cannot read properties of
null (reading 'edgesOut')"*, a bug in how npm resolves peer dependencies.

The lockfile was therefore produced with
`npx npm@11.21.1 install --save-dev vitest@^4.1.12`, then installed with npm 10's
own `npm ci`, which accepted it as written. The diff holds the vitest family and
the two packages above, nothing else.

Expect the same crash on the next dependency bump in the root tree.

### 4.17 `picomatch` — ReDoS through single-branch repeated extglobs (GHSA-fc5q-39xc-vjpf) — HIGH (both trees, build/test-time only) — RETIRED 2026-12-01

**Retired 2026-12-01.** npm stopped reporting this advisory: a query to the bulk
advisory endpoint `npm audit` uses returned no advisory at all for picomatch
4.0.7, 4.0.5 or 2.3.2, while the same query still returned the cross-spawn
critical (§4.18). Whether GitHub withdrew or re-scoped it could not be read from
here. No picomatch release changed: both lockfiles still hold the versions in
the table below. The unused entry had been a warning since 2026-11-26; on the
mobile gate it became a failure once a real advisory (§4.18) took the gate past
its early branch. `ALLOWED`, `PROOFS`, the bounds, the roots and the bundle-scan
precondition were emptied in both scripts, and
`src/lib/picomatchReachability.test.ts` was deleted with them. **Kept:** the
`picomatch` entry in `scripts/bundle-forbidden-libs.mjs` (step 4 below), so a
build that ships picomatch still fails. The text below is the exception as it
stood, kept as history.



**This exception weakens a required gate, so accepting it is the owner's
decision.** The owner makes it by merging the change that added it. It is the
first HIGH exception the web tree has ever carried.

| Field | Value |
| --- | --- |
| **Package** | `picomatch`. Web tree: 4.0.5. Mobile tree: 4.0.7 (hoisted), plus two 2.3.2 copies, under `micromatch` and `jest-util` |
| **Advisory** | `GHSA-fc5q-39xc-vjpf` (CVE-2026-112366), CWE-1333, CVSS 7.5 |
| **Severity** | High |
| **Affected** | `<=4.0.7`, which is every published version. OSV records `introduced: 0`, `last_affected: 4.0.7` |
| **Patched release as of review** | **None.** `4.0.7` (published 2026-08-24) is the latest version and `latest` dist-tag, and it is itself affected |
| **What `npm audit fix` offers** | Downgrades only. Web: `vite` 6.2.7 and `vitest` 3.1.4. Mobile: `expo` 54.0.33 and `react-native` 0.83.10. None is acceptable |
| **Reachability in SMA** | Build and test tooling only. **Web:** `picomatch` ← `vite`, `vitest`, `fdir`, `tinyglobby`. **Mobile:** `picomatch` ← `@expo/cli`, `@expo/metro-config`, `fdir`, `tinyglobby`, `micromatch` (← `metro-file-map`) and `jest-util` (← `jest-worker` ← `metro`). `tinyglobby` ← `@expo/config-plugins`, `@expo/metro-config`, `@react-native/codegen`, and `react-native`'s codegen script |
| **In a shipped bundle?** | **No.** Measured 2026-11-18 on `npm run build` output: 16 JavaScript files, the admin console and the Expo web export (`/app` entry, 4.4 MB). Not one picomatch signature matches, and neither `picomatch` nor `extglob` occurs anywhere |
| **Reviewed** | 2026-11-18 |
| **Exception expires** | **2027-01-31**, the same date in both gates |
| **Clear when** | `picomatch` publishes a release outside the affected range on every line installed here, and both lockfiles take it. That means 4.x for Vite, Vitest, Metro and the Expo CLI, and 2.x for `micromatch` and `jest-util`, which require `^2.3.1` |

**What it is.** A crafted extglob *pattern* such as `+(*)` or `+(*a)` slips past
`analyzeRepeatedExtglob` in `lib/parse.js`. The compiled regular expression
then backtracks exponentially on short crafted input and blocks the event loop.
The attacker has to supply the **pattern**, not only the string it is matched
against.

**Why nothing better was available, checked rather than assumed:**

- **No patched release.** Checked with `npm view picomatch versions` and the
  registry's bulk advisory endpoint, which is what `npm audit` reads. The
  endpoint returns `vulnerable_versions: "<=4.0.7"` for 2.3.1, 2.3.2, 3.0.1,
  3.0.2, 4.0.5 and 4.0.7. OSV says GitHub reviewed the advisory on 2026-11-17 at
  15:56 UTC, which is why both gates turned red the next day. The GitHub
  advisory page and API are outside this session's scope (403). The advisory
  references an upstream fix, micromatch/picomatch#194, but whether it is merged
  could not be read from here.
- **No trustworthy fork.** `npm search picomatch` finds only republished copies
  by individual accounts, such as `@ryotsu/picomatch` 4.0.7-a,
  `@depup/picomatch` and `@tw1934/picomatch-custom`. Overriding Vite, Vitest
  and Metro onto an unvetted fork would put unreviewed code into every build and
  CI job. That is the risk §7 warns about, so it was rejected.
- **No resolution avoids it.** Every Vite line depends on picomatch directly:
  6.4.5 requires `^4.0.2`, and the latest, 8.3.8, requires `^4.0.7`. Vitest 4,
  `tinyglobby` and Metro's file map do too. Moving the web tree from 4.0.5 to
  4.0.7 changes nothing, because 4.0.7 is affected, so **neither lockfile is
  touched by this change.**

**Why it is accepted.** Every pattern these tools compile is written by this
repository or by an installed dependency. None comes from a user. Where
picomatch runs:

- **Vite:** its `server.fs.deny` defaults, `import.meta.glob` calls in source,
  plugin include and exclude filters, and the file watcher. The dev server listens
  on `0.0.0.0` (`npm run dev`), and a request path is matched against
  `fs.deny`. So a remote client controls the *string* but not the *pattern*, and
  the default patterns contain no extglob.
- **Vitest:** test and coverage include globs from the config.
- **Metro and the Expo CLI:** watch folders and block lists from the
  repository's Metro config.
- **`@expo/metro-config`'s side-effects serializer:** it compiles the
  `sideEffects` globs in installed packages' `package.json` files. Those come
  from dependency publishers, who can already run code at install, so this adds
  no new trust.
- **React Native codegen and Expo config plugins:** native-project path
  discovery during prebuild.

The worst case is a slow or stalled build, test run or dev server on a developer
machine or CI runner. No customer can reach it.

#### How it is enforced

`scripts/audit-web-high.mjs` and `scripts/audit-mobile-high.mjs` accept only
`GHSA-fc5q-39xc-vjpf` on `picomatch`, through the four boundaries in
`scripts/audit-gate.mjs`:

1. **Exact identity.** Any other advisory fails, on picomatch or anywhere else.
   So does this advisory reported on any other package.
2. **Reachability bounds.** Each bound is that package's real parents in its
   lockfile, measured 2026-11-18. npm's `effects` list is never larger.

   | Tree | Bounded package | Only approved parents |
   | --- | --- | --- |
   | web | `picomatch` | `fdir`, `tinyglobby`, `vite`, `vitest` |
   | web | `fdir` | `tinyglobby`, `vite` |
   | web | `tinyglobby` | `vite`, `vitest` |
   | mobile | `picomatch` | `@expo/cli`, `@expo/metro-config`, `fdir`, `jest-util`, `micromatch`, `tinyglobby` |
   | mobile | `micromatch` | `metro-file-map` |
   | mobile | `jest-util` | `jest-worker` |
   | mobile | `tinyglobby` | `@expo/config-plugins`, `@expo/metro-config`, `@react-native/codegen`, `react-native` |

   The generic globbing libraries are bounded as well as picomatch, because a
   bound that stops at a general-purpose library proves nothing (#416). Every
   package on these paths is barred from being declared by its tree or imported
   by its source (`src` without test files; `apps/mobile/src`). The exceptions
   are the declared roots: `vite` and `vitest` in the web tree, which are the
   tools, and `react-native` in the mobile tree, which is the app's runtime.
   `fdir` is **not** bounded in the mobile tree, because npm reports no
   `effects` for it there and a bound on an empty list fails by design. Its one
   lockfile parent is `tinyglobby`, which is bounded, and `fdir` stays barred
   from being declared or imported.
3. **Closure.** Every high record must be in picomatch's `effects` closure.
4. **Preconditions.** Each gate refuses the exception unless
   `src/lib/picomatchReachability.test.ts` exists and names the advisory,
   `scripts/bundle-forbidden-libs.mjs` still lists `picomatch`, and
   `npm run build` still runs that scan on `dist`.

**The graph checks cannot prove "build-time only", and the bundle scan can.**
`react-native` ships in the app and legitimately depends on `tinyglobby`, for a
codegen script the app never loads. That is the limit described under "What the
gate cannot see" below. So the real proof is the one that section describes:
**`picomatch` is now in `scripts/bundle-forbidden-libs.mjs`.** `npm run build`
is the build in CI, in Vercel's Git deploys and in the gated deploy, and it fails
if picomatch's code is in any JavaScript it emitted.

The scan recognises picomatch by three literals: two from `lib/parse.js` and one
from `lib/picomatch.js`. The package has no `exports` map, so `lib/parse` can be
bundled alone, and it is recognised by its own literals. Each literal is
identical in 2.3.2, 4.0.5 and 4.0.7. Across all 20,160 installed JavaScript
files in both trees, each occurs only in:

- picomatch's own four installed copies;
- four tools that **vendor** picomatch: `rollup` (four bundles), `prettier`,
  `playwright`'s `expect` matcher and `resolve-workspace-root`.

`npm audit` cannot see those vendored copies at all. The scan would catch one
that shipped.

`src/lib/picomatchReachability.test.ts` keeps that scan able to fail. It finds
**every** installed copy in both trees by walking `node_modules`, so nested
copies are included. It bundles each one minified through `index.js`,
`posix.js`, `lib/picomatch.js` and `lib/parse.js`, and requires each signature
to match individually. It also checks that no console or app source imports
`picomatch`, `fdir`, `tinyglobby` or `micromatch`, after a known positive. In CI
a missing tree fails the test instead of skipping it.

**Mutation-tested 2026-11-18, every mutant's precondition confirmed before its
verdict was counted.** The gates were run against real lockfiles, each mutated
with `npm install --package-lock-only` and then restored:

| mutant | web | mobile |
| --- | --- | --- |
| an unrelated new high (`lodash` 4.17.20, two advisories) | killed | killed |
| picomatch gains a parent (`@rollup/pluginutils` 5.3.0) | killed | killed |
| `tinyglobby` and picomatch gain a parent (`vite` added to the app) | — | killed |
| `picomatch` declared directly | killed | killed |
| a carrier declared directly (`tinyglobby` / `micromatch`) | killed | killed |
| source imports picomatch without declaring it (`picomatch` / `picomatch/lib/parse`) | killed | killed |
| the proof file deleted | killed | killed |
| the proof no longer names the advisory | killed | — |
| the bundle scan forgets picomatch | killed | killed |
| `npm run build` stops running the scan | killed | killed |
| the expiry in the past | killed | killed |
| the exception recorded against the wrong package | killed | — |
| unmutated | **passes** | **passes** |

`src/lib/auditGate.test.ts` runs 26 cases against the real web shape, and
most of them are mutants that must fail. They include a second advisory on
picomatch itself, the advisory raised to critical, a critical elsewhere, and a
stale entry while another high remains.

The bundle proof was tested through the full `npm run build`:

| mutant | result |
| --- | --- |
| the console entry imports `picomatch` | **build fails**: the scan names `dist/assets/main-….js` |
| the app's root layout requires only `picomatch/lib/parse` | **build fails**: the scan names the `/app` entry bundle, on a `parse.js` literal |
| one signature reworded so it no longer matches | proof suite fails (3 tests) |
| both `parse.js` signatures removed | proof suite fails, including "`picomatch/lib/parse` bundled alone" |
| app source imports `tinyglobby`; console source re-exports `micromatch` | proof suite fails |
| unmutated | build and suites **pass** |

**What it does not cover, stated rather than implied.** The scan has the same
limits as before. Native iOS and Android JavaScript is built by EAS, and the web
export is only a proxy for it. The 2.x copies stay affected even after a 4.x fix
unless picomatch also patches 2.x, and the advisory's range then decides
whether this entry narrows or stays.

**Why 2027-01-31.** Ten weeks. The exception rests on reachability, and a fix
looks close: an upstream fix is referenced, and every parent takes a new 4.x
through its caret range with no override. The date is short so that the next
review comes within one release cycle. It also deliberately avoids
2026-12-31, the retired exception's date, in the holiday weeks when nobody would
see a weekly failure. Extending it is a judgement that this evidence still holds
(§5), not a way to make CI green.

**To clear:**

1. When a patched picomatch is published, check it as §7 says.
2. Refresh both lockfiles inside the existing ranges. Add an `overrides` entry
   only for a line whose parents' ranges cannot reach the fix.
3. Re-run both gates. The stale-entry check then **fails** until `ALLOWED`,
   `PROOFS` and the bounds are emptied in both scripts.
4. Keep the `picomatch` entry in `scripts/bundle-forbidden-libs.mjs` when the
   exception goes, as `braces` and `node-forge` were kept. A build-tool globbing
   library has no business in a customer bundle.
5. Move this section to §4. *(Done 2026-12-01.)*

### 4.18 `cross-spawn` — command injection on Windows when spawning batch files (GHSA-ghv9-86vm-4v8m) — CRITICAL (mobile tree) — RESOLVED 2026-12-01

| Field | Value |
| --- | --- |
| **Package** | `cross-spawn` 7.0.6, once in the mobile tree; absent from the web tree |
| **Affected** | `>=7.0.0 <7.1.0` |
| **Reached through** | `@expo/spawn-async` and `@react-native/debugger-shell` (both ask `^7.0.6`): Node-side build and dev tooling, never bundled into the app |
| **Who it affects** | Windows hosts spawning `.bat`/`.cmd` files. CI, EAS and Vercel build on Linux and macOS |
| **Fix** | `overrides` `"cross-spawn": "7.1.2"` in `apps/mobile/package.json`; the lockfile diff is that one package |

**It turned the required `Dependency audit (high+)` check red on the default
branch and on every pull request**, because criticals are never excepted. It
was first seen on 2026-12-01, blocking #563.

**Why 7.1.2 at two days old, against §7's two-week rule.** 7.1.0, 7.1.1 and
7.1.2 were published on 28–29 November 2026, and 8.0.0 the same day. The owner
chose on 2026-12-01 to pin 7.1.2 now rather than wait out the age rule with
every merge blocked. What was checked instead: the same sole publisher as every
earlier release; the same three dependencies with the same ranges (`which`,
`path-key`, `shebang-command`); the same major, inside both parents' `^7.0.6`;
and the vulnerability is Windows-only. 8.0.0 was not taken: a new major would
change what the parents were written against.

**Pinned exactly, not with a caret,** so a further 7.x cannot arrive unreviewed
through a lockfile refresh. Revisit at the next dependency pass.

### 4.19 `ws` — memory exhaustion through unbounded automatic pong responses (GHSA-37g9-w4hg-h9qr) — HIGH (mobile tree) — RESOLVED 2026-12-02

| Field | Value |
| --- | --- |
| **Package** | `ws` 7.5.13 and 8.22.2, both in the mobile tree; absent from the web tree's high records (the web gate passed) |
| **Affected** | `>=7.0.0 <7.5.14` and `>=8.0.0 <8.23.0` |
| **Reached through** | 7.x: `react-native`, `metro`, `@react-native/dev-middleware` (`^7.5.10`) and `react-devtools-core` (`^7`); 8.x: `@expo/cli` (`^8.12.1`). All are Node-side dev-server, bundler and CLI tooling, not bundled into the app |
| **Fix** | Lockfile only, inside every dependent's existing range: 7.5.13 → **7.5.14** and 8.22.2 → **8.23.0** |

**It turned the required `Dependency audit (high+)` check red on the default
branch and on every pull request.** It was first seen on 2026-12-02, on #568.

**Both versions are past §7's two-week rule.** 7.5.14 and 8.23.0 were both
published on 2026-11-12. `npm update` chose 8.23.1, published on 2026-11-27, and
that choice was deliberately walked back to 8.23.0. 8.23.0 is the first fixed 8.x
release and already clears the advisory.

No override was added, because every parent's range admits the fixed releases.
A later lockfile refresh can only move `ws` forward within those ranges, never
back below the fix.

### 4.20 `vite` — GHSA-p4f5-76q4-ffq7 — HIGH (web tree) — RESOLVED 2026-12-20

The required `Dependency audit (high+)` check began failing on every pull
request for this advisory, which is fixed in 6.4.6. The range floor moved
`^6.4.5` → `^6.4.6`, so a lockfile regeneration cannot fall back to a
vulnerable 6.x. Build tool only. Measured on the bump branch: both
`scripts/audit-web-high.mjs` and `scripts/audit-mobile-high.mjs` report no
high or critical.

### 4.21 `parse5` (GHSA-wp8c-jm64-5g84, web tree) and `plist` (GHSA-rwwr-mcmf-whxp, mobile tree) — HIGH — RESOLVED 2026-12-22

Both turned the required `Dependency audit (high+)` check red on #638, with no
dependency changed there; the default branch had passed the day before.

- **`parse5` 8.0.1 → 8.1.1.** Lockfile only, inside `jsdom`'s `^8.0.1`; it
  brings `entities` 9.0.0. Test tooling (`jsdom`), not shipped. 8.1.1 was
  published 2026-11-07.
- **`plist` 3.1.1 → 5.0.1, by an override in `apps/mobile/package.json`.**
  Reached through `xcode` → `simple-plist`, which asks for `^3.0.5`, and used by
  `@expo/config-plugins`: native project generation, not bundled into the app.
  5.0.1 is the first fixed release, published 2026-11-06. The advisory is in the
  binary parser, and no binary-plist code was found in the installed 3.1.1, so
  the old version was probably not exposed; a fixed release exists, so no
  exception was written. 5.x is an ES module,
  which CommonJS callers can load on the Node versions Expo SDK 58 accepts.
  Checked: `expo config --type introspect` is identical before and after, and
  `expo prebuild -p ios` finishes and writes a readable `Info.plist`. **Not
  checked:** an EAS build.

**Clears the override:** a `simple-plist` or `xcode` release that asks for a
fixed `plist` itself.

### 4.22 `domutils` through `css-select` (mobile tree) — HIGH — RESOLVED 2026-12-26

Found by the 2026-12-26 security review, by advisories newer than the last
passing run. All reached through `react-native-svg` 15.16.0, which asks for
`css-select ^5.1.0`.

- **`css-select` 5.2.2 → 7.0.0, `css-what` 6.2.2 → 8.1.0, `domutils` 3.2.2 →
  4.1.2, by overrides in `apps/mobile/package.json`.** Six advisories on
  `domutils` (GHSA-42h4-gpjh-8xhf is the first) and three moderate ones on
  `css-what`. There is no fixed release on the old majors, and `npm audit`
  offers only a downgrade of `react-native-svg`.
- **Not in the app before or after.** Only `react-native-svg/css` imports
  `css-select`; the app imports the package root (`SocialIcons.tsx`,
  `SaudiRiyalSymbol.tsx`), which does not reach it.
- **The new majors are ES modules.** Anyone who starts using
  `react-native-svg/css` must check that path first.
- **`terser` 5.51.2 → 5.51.4** (override) and **`node-forge` 1.4.3 → 1.4.5**
  (lockfile): build tooling, moderate and low.
- **Web tree, lockfile only:** `glob` 13.0.7, `minimatch` 10.2.6, `semver`
  6.3.2. All moderate, build tooling. That tree now reports nothing.

What `npm audit` still lists in the mobile tree are moderates of §3.1.
**Not checked:** an EAS build.

**Clears the overrides:** a `react-native-svg` release that asks for a fixed
`css-select` itself.

### 4.23 `node-forge` — two certificate advisories (GHSA-9qhm-wq3j-j774, GHSA-q5xr-2c22-5qfr) — HIGH (mobile tree, build tool) — RESOLVED 2026-12-29

Found by the audit gate on a documents pull request on 2026-12-29: both
advisories are newer than the last passing run, so the gate was red for every
pull request, whatever it changed.

- **`node-forge` 1.4.5 → 1.5.0, lockfile only** (`apps/mobile/package-lock.json`,
  three lines). GHSA-q5xr-2c22-5qfr affects 1.4.5 and older; GHSA-9qhm-wq3j-j774
  affects 1.4.3 up to, not including, 1.5.0. Both dependents ask for `^1.4.0`
  (`@expo/cli`, `@expo/code-signing-certificates`), so no override is needed.
- **1.5.0, not 1.6.0.** 1.6.0 was published a few hours before this change;
  1.5.0 is the lowest release that clears both advisories.
- **Not in the app before or after.** `node-forge` is reached only through the
  Expo CLI, on the build host. The bundle scan still refuses it in any shipped
  bundle (`scripts/bundle-forbidden-libs.mjs`).
- **The web tree does not carry it.**

**Not checked:** an EAS build. The store builds of 1.1.0 were made before this
change, with 1.4.5.

### 4.24 `ws` and `js-yaml` — denial of service — HIGH (mobile tree) — RESOLVED 2026-12-31

| Field | Value |
| --- | --- |
| **Advisories** | `ws` GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525; `js-yaml` GHSA-2xrw-5p2q-h55j |
| **Was** | `ws` 7.5.14 and 8.23.0, `js-yaml` 4.3.2; absent from the web tree's findings |
| **Reached through** | Metro, `@expo/cli`, the React Native dev tools and `eslint`: build and dev tooling |
| **Fix** | Lockfile only: `ws` 7.5.16 and 8.23.4 (both 2026-12-18), `js-yaml` 4.3.3 (2026-12-06). Same publishers, same dependencies, inside every parent's range |

First seen red on 2026-12-31, on the default branch and on #705.

**Merging a lockfile change ends app updates without a store build for the version now in the
stores**, because `ota-preflight.mjs` counts the lockfile as a native input. Send any update that
1.2.0 needs before this merges.

## 5. Adding or extending an exception

Do not silence an advisory by lowering `--audit-level`, adding `--omit`, or
appending `|| true`. Any exception must record:

- package and exact advisory IDs;
- severity;
- why no acceptable released fix exists today;
- runtime/build-time reachability;
- a concrete condition that clears it;
- a short review/expiry date; and
- fail-closed CI logic narrow enough that a different advisory cannot inherit the
  exception accidentally.

An exception with no review date and no enforcement boundary is not an
exception; it is an unrecorded risk.

## 6. The weekly run

The two gates in §1 also run every Monday at 04:23 UTC, with no pull request
needed (`.github/workflows/dependency-audit-weekly.yml`, job **Dependency audit
(weekly)**). Added 2026-11-10. No pull request was opened between 2026-10-09
and 2026-11-09, and seven new HIGH advisories landed against the locked tree in
that month. Nothing reported them until the next pull request (#418) turned every
check red at once.

A red weekly run means exactly one of two things, and neither is a flake —
both scripts are deterministic against the lockfile and the advisory database:

- **a new HIGH/CRITICAL advisory** — fix it, or record an exception under §5;
- **a standing exception has reached its expiry** — re-review it or remove it.

GitHub emails the account that last changed the schedule. In a public
repository it also disables a scheduled workflow after 60 days with no
repository activity; re-enable it from the Actions tab if that happens.

## 7. Adding a dependency

A new package is code that runs on customers' phones, in the staff console, or in
a CI job holding a production credential. Check it on the registry before adding
it — not from memory, and not from an AI assistant's suggestion. Assistants
invent plausible package names, and attackers register the names they invent
("slopsquatting").

- **It exists under exactly that name, and is the package you mean.** Read
  `npm view <name>` and the repository it links to. A near-miss of a popular name
  is the typosquat pattern.
- **Age and history.** A package or version published in the last few days, a
  sudden new maintainer, or a long-dormant package that has just shipped is a
  reason to wait. Prefer a version that has been out for a week or two.
- **Maintainers and use.** One anonymous maintainer and a handful of weekly
  downloads is a different risk from a widely used package.
- **Install scripts.** `npm view <name> scripts`. A `preinstall`, `install` or
  `postinstall` script runs on every machine and CI job that installs the
  package. Only three packages in both trees have one today (§8); a fourth needs a
  reason.
- **It lands in the lockfile**, and the pull request says what was added, why,
  and what was checked.

Then both gates in §1 must pass. An advisory against a dependency you are only
now adding is not a candidate for an exception: choose another package.

## 8. Tools CI downloads at run time

Every action is pinned to a full commit SHA, and every CLI that a workflow
downloads while it runs is pinned to an exact version.
`scripts/check-workflow-pins.mjs` enforces both. It runs in the always-reporting
`Change-control guard` job, so a pull request that adds a tag or a `latest` fails
there. Since 2026-12-09 it also sees a `uses:` inside a flow mapping
(`- { uses: … }`) and an image tag `:latest` (audit F-X13-002). It reads lines,
not YAML, and does not catch a version-less `npx`, a range, a moving tag other
than `latest` or an image without a digest; its header lists these, and its
success line no longer claims more.

| Tool | Where | Credential in that job | Pinned to |
| --- | --- | --- | --- |
| Vercel CLI | `production-gates.yml`, gated deploy job | `VERCEL_TOKEN` | `vercel@65.3.1` |
| `eas-cli` | `eas-build.yml`, `eas-status.yml`, `eas-submit.yml`, `eas-update.yml` | `EXPO_TOKEN` | `25.3.0` |
| Supabase CLI | `deploy-functions.yml`, `function-drift.yml` | `SUPABASE_ACCESS_TOKEN` — never created (`OWNER_ACTIONS.md` §15) | `2.122.0` |
| Playwright's Chromium headless shell | `production-gates.yml`, build job (`npx --no-install playwright install`) | none | the build named by `@playwright/test` `1.64.1`, exact in `package.json` and the lockfile |

**The browser row is pinned differently, and on purpose.** `npx --no-install`
runs the Playwright already in `node_modules` and refuses to download one, and
each Playwright release names exactly one browser build. Bumping
`@playwright/test` is therefore the only way that row changes. It was added
2026-11-12 for the end-to-end spec; 1.64.1 was four weeks old, has no install
script (nor do `playwright` and `playwright-core`), and 1.65.0 was a week old.

**The first three were `latest` until 2026-11-10.** Each pin was at least two weeks
old when chosen. Where a new major line had just appeared, the pin is the last
release of the previous line instead: `eas-cli` 26.0.0 was superseded within two
days, and the Supabase CLI's 3.0.0 was a week old. Bump a pin deliberately, in a
commit of its own, saying which version and why. For `eas-cli`, bump it in the
same change as an Expo SDK upgrade.

**Install scripts, measured 2026-11-10.** Across both lockfiles, three packages
declare an install script:
- `esbuild` (web tree);
- `fsevents` (web tree, macOS-only);
- `@sentry/cli` (both trees).

The two EAS workflows now run `npm ci --ignore-scripts`, because `EXPO_TOKEN` is
already in their environment when they install. Neither needs a script: the
cloud build does its own install, and the local job only resolves the app
config. Both results below were checked rather than assumed:
- the resolved Expo config, `public` and `prebuild`, is identical with and
  without scripts once the two directory paths are normalised;
- the pinned `eas-cli` resolves the production build profile from a
  scripts-disabled install.

**Deliberately not changed:**
- `npm run build`, which is Vercel's build command. Changing how Vercel installs
  is a Production change (CLAUDE.md §13).
- The CI build job, which exists to mirror that command.

The CI build job (`production-gates.yml` `build`) sets no `env:` and so holds no
credential while it installs. **Corrected 2026-11-26: the sentence used to say
that of both.** Vercel's build environment is not shown by source: the root
`build` script runs `npm --prefix apps/mobile ci` without `--ignore-scripts`, the
trees carry install scripts (`@sentry/cli`, `esbuild`, `fsevents`), and
§3.2 says the Sentry token may be set on Vercel, in which case the project's
environment variables are present while it installs. Whether `SENTRY_AUTH_TOKEN`
is set there is Vercel dashboard state, not known from the repository; any change
to how Vercel installs is a Production change (CLAUDE.md §13).

## 9. Edge Function imports and vendored files

**Pinned 2026-12-09 (audit item 20: F-X13-001, F-X13-003).** Until then the
only code that holds the service-role key was held by no lock:
- 22 of the 25 deployed functions reached `npm:@supabase/supabase-js@2`, a major
  range, so whatever 2.x was current when a function was bundled is what ran;
- `email-test-config` and `operations-alert-dispatch` import `denomailer`
  1.6.0 by URL, with no content hash, next to the SMTP password;
- CI ran `deno check --no-lock`, so it proved nothing about either.

**Now:**

| What | Pinned to | Held by |
| --- | --- | --- |
| `supabase-js` in every Edge Function | `npm:@supabase/supabase-js@2.120.0` (released 2026-11-30, the newest 2.x on 2026-12-09) | the exact specifier in the source, and `supabase/functions/deno.lock` |
| its dependency tree | `auth-js`, `functions-js`, `postgrest-js`, `realtime-js`, `storage-js` 2.120.0, `phoenix` 0.4.5, `tslib` 2.8.1 (all exact in their parents); `iceberg-js` 0.8.1 (`^0.8.1` under `storage-js`, which no function calls) | `deno.lock` integrity hashes |
| `denomailer` 1.6.0 and its one `std` import | the 17 module URLs | `deno.lock` content hashes |
| `public/vendor/mapbox-gl-rtl-text-v0.4.0.js` | sha256 `ca7b9d54a01e7280c3d6babd6f68e46a49af4d853ec7d4d2d74de4bd762694ff` | `VENDORED` in `scripts/check-code-pins.mjs` |

The vendored file was compared byte for byte on 2026-12-09 with
`package/dist/mapbox-gl-rtl-text.js` from the npm tarball
`@mapbox/mapbox-gl-rtl-text@0.4.0`: identical.

**What enforces it.**
- `scripts/check-code-pins.mjs`, in the `Change-control guard` job: every
  `npm:`/`jsr:` import exact and in the lock, every `https:` import with an exact
  version and a hash in the lock, every file in `public/vendor/` listed with a
  matching sha256. Vitest's `*.test.ts` files are not read: they run under Node
  and are never deployed.
- `production-gates.yml`'s Deno job runs `deno check` and `deno test` with
  `--lock=supabase/functions/deno.lock --frozen`. Measured with a clean cache: a
  changed URL body fails the content check, a changed npm integrity fails the
  tarball check, and a new specifier fails as "lockfile is out of date".

**What it does not do.** The lock holds CI. Whether the Supabase bundler reads
it at deploy time is not known from this repository, so the exact specifier in
the source is what pins the deployed top-level package. A function keeps
whatever it bundled at its last deploy until it is deployed again
(`docs/OWNER_ACTIONS.md` §82).

**Bumping.** One change, saying which version and why:
1. replace the version in every `npm:@supabase/supabase-js@…` import;
2. delete `supabase/functions/deno.lock` and regenerate it with Deno 2.9.4:
   `deno check --lock=supabase/functions/deno.lock --node-modules-dir=none supabase/functions/*/index.ts`;
3. read the lock's diff: every new package and version is a dependency you are
   choosing;
4. run `node scripts/check-code-pins.mjs` and the frozen check;
5. redeploy the functions, each on its own approval.

Prefer a release at least two weeks old, as §8 does for CLIs. 2.120.0 was nine
days old when chosen, because it is what any function deployed since 30 November
most likely bundled; an older pin would have moved those functions backwards.

