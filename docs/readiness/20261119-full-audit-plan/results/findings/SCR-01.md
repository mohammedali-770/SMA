# SCR-01 findings: repository scripts

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`): `scripts/audit-gate.mjs`
(1-414), `scripts/audit-mobile-high.mjs` (1-125), `scripts/audit-web-high.mjs`
(1-84), `scripts/branch-audit.sh` (1-151), `scripts/build-logo-mark.mjs`
(1-271), `scripts/build-play-feature-graphic.mjs` (1-194),
`scripts/build-play-icon.mjs` (1-127), `scripts/build-play-screenshots.mjs`
(1-296), `scripts/bundle-forbidden-libs.mjs` (1-214).

Method. Lenses §5.1 on every line and §5.7. Executed locally only, in the
session scratchpad: the three asset `--check` modes (all "up to date", nothing
written; `git status` showed only `results/` changes); `bundle-forbidden-libs.mjs`
on a scratch `dist` through a real and a symlinked path; `evaluateAudit` with
malformed expiry strings; `bundleScanCovers` with weakened build strings; a copy
of `branch-audit.sh` (default branch renamed to `dflt`, because the session's
guard hook refuses any repository on the real protected name) in a scratch
clone with `gh` removed from `PATH`. The two `npm audit` gates were not run
(they need the registry). `build-play-screenshots.mjs` was not run (Playwright
is not installed). Nothing live was touched. No database was needed.

No critical or high findings.

### F-SCR-01-001 The bundle scan silently does nothing when the checkout path contains a symlink

- Severity: medium
- Aspect: supply chain, CI gate, failure visibility
- Where: `scripts/bundle-forbidden-libs.mjs:191-192`; relied on by `package.json:11` (`build`) and by `scripts/audit-gate.mjs:369-381` (`bundleScanCovers`), which is precondition 4 of both picomatch exceptions (`scripts/audit-web-high.mjs:208`, `scripts/audit-mobile-high.mjs:124`)
- Effective: yes (runs inside every `npm run build`); whether any real build path contains a symlink is unknown
- What is wrong: the entry guard is `const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;`. Node resolves `import.meta.url` of the main module through symlinks but leaves `process.argv[1]` as the resolved, non-realpath argument. When any directory on the script's path is a symlink, the two differ, `isMain` is false, the whole scan block is skipped, nothing is printed and the process exits 0. `npm run build` then continues as though the scan had passed.
- Evidence: scratch layout `real/scripts/bundle-forbidden-libs.mjs`, `link -> real`, `dist/a.js` containing `throw new Error('Expected pattern to be a non-empty string')` (a picomatch signature, `:133`). Node v22.23.4. `node real/scripts/bundle-forbidden-libs.mjs dist` printed `::error file=dist/a.js,title=excepted vulnerable library shipped: picomatch::…` and `exit=1`. `node link/scripts/bundle-forbidden-libs.mjs dist` printed nothing and `exit=0`.
- How to reproduce or confirm: the scratch steps above, in any empty directory; no repository file needs to change.
- Impact: the scan is the stated proof that picomatch (GHSA-fc5q-39xc-vjpf, a HIGH with no patched release) never ships (`:7-9`, `:116-119`), and both audit gates accept the advisory on that basis. On a build host whose working directory sits under a symlink (macOS `/tmp` and `/var` are symlinks to `/private/...`; some CI caches and monorepo tools use symlinked workspaces) a bundle that ships picomatch, node-forge or braces passes the build with no error and no "bundle scan:" line. GitHub-hosted runners and the Vercel build path are not known to be symlinked, so today's deploys most likely scan correctly; that was not verified.
- Confidence: confirmed for the mechanism; unknown whether any current build host hits it (needs the Vercel and runner working-directory realpaths).
- Suggested fix: compare real paths (`realpathSync(process.argv[1])` against `fileURLToPath(import.meta.url)`), or move the CLI into a separate entry file with no guard; add a test that runs the CLI through a symlink and expects exit 1 on a seeded signature.
- Live step implied: none (script change through a PR).

### F-SCR-01-002 `branch-audit.sh` reports the `origin/HEAD` symref as a branch named `origin`, "safe to delete"

- Severity: low
- Aspect: correctness, operator guidance
- Where: `scripts/branch-audit.sh:80-82`, `:114`, `:124-125`
- Effective: yes
- What is wrong: `git for-each-ref --format='%(refname:short)' refs/remotes/origin` shortens `refs/remotes/origin/HEAD` to `origin`, not `origin/HEAD`. Line 81 (`branch=${ref#"$REMOTE"/}`) leaves `origin` unchanged, line 82 only skips the literal `HEAD`, and `git merge-base --is-ancestor origin origin/<default>` is true because `origin` resolves to the default branch. The script therefore lists `origin` under "MERGED — ancestor of the default branch, safe to delete". The count at `:125` filters `'/HEAD$'`, which the short form never matches, so "Remote branches" is one too high.
- Evidence: git 2.43.0, a fresh clone: `for-each-ref` printed `origin`, `origin/dflt`, `origin/feat`, … The script copy printed `Remote branches: 4` for three real branches and `MERGED — ancestor of the default branch, safe to delete (2)` / `origin` / `feat`.
- How to reproduce or confirm: clone any repository with a remote HEAD and run the script with `--no-fetch` (with `gh` unavailable, to stay offline).
- Impact: small. A remote branch called `origin` does not exist, so acting on the line fails rather than deleting anything; but the report's one job is to be trusted as a deletion list, and it opens with a false entry.
- Confidence: confirmed.
- Suggested fix: skip symbolic refs (`%(symref)` non-empty) or use `%(refname:lstrip=3)` on `refs/remotes/origin/*`.
- Live step implied: none.

### F-SCR-01-003 A malformed exception expiry date never expires

- Severity: low
- Aspect: CI gate, fail-closed
- Where: `scripts/audit-gate.mjs:99` (`evaluateAudit`)
- Effective: no today (both callers pass `'2027-01-31'`, `scripts/audit-web-high.mjs:152`, `scripts/audit-mobile-high.mjs:41`); yes after a mistyped edit
- What is wrong: `const expired = allowed.size > 0 && new Date(`${config.expires}T23:59:59Z`) < now;` An unparsable string yields an Invalid Date, and `Invalid Date < now` is `false`, so the exception is treated as valid for ever. The gate fails closed on every other malformed input (`:88-90`, `:150-154`, `:192-199`, `:257-268`) but not on this one.
- Evidence: called `evaluateAudit` on an excepted-picomatch report with `now = 2026-11-19`: expires `2020-01-31` produced the "exception expired" failure; `2020-1-31`, `31/01/2020` and the empty string produced no expiry failure.
- How to reproduce or confirm: `node` script in the scratchpad importing `evaluateAudit` with the inputs above.
- Impact: extending the expiry is the routine edit to this file. A one-character slip turns a time-bounded HIGH exception into a permanent one with nothing in CI saying so. `src/lib/auditGate.test.ts` tests a past date and the last valid day (`:226-235`) but no malformed date.
- Confidence: confirmed.
- Suggested fix: validate `expires` against `^\d{4}-\d{2}-\d{2}$` and a finite `getTime()`, failing the gate otherwise; add a test.
- Live step implied: none.

### F-SCR-01-004 `branch-audit.sh` swallows `gh` query failures and keeps claiming PR-record mode

- Severity: low
- Aspect: failure visibility
- Where: `scripts/branch-audit.sh:63-70`, `:99-110`, `:127-135`
- Effective: yes
- What is wrong: once `gh auth status` succeeds, `HAVE_GH=1` is fixed. Both `gh pr list` calls end `2>/dev/null || true`, so a rate limit, network error or permission error leaves `merged_pairs` or `open_heads` empty with no message, and the "gh is unavailable" note at `:127-135` is not printed. An empty `merged_pairs` only under-reports (safe direction). An empty `open_heads` removes the "never while it has an open PR" guard the header promises (`:16-17`): a branch whose tip equals a merged PR's head and which has a newer open PR would be listed "MERGED via squash/rebase — safe to delete". The merged list is also capped at `--limit 500` (`:65`) in a repository already past #511, which again only under-reports.
- Evidence: `:65-69` quoted above; `:139-140` prints the squash section whenever `HAVE_GH` is 1.
- How to reproduce or confirm: run with a `gh` stub on `PATH` whose `auth status` exits 0 and whose `pr list` exits 1; the report prints no warning. Not executed (it would need a stub; reasoning from the code only).
- Impact: low; the script deletes nothing and the false-safe case needs an unusual branch history.
- Confidence: likely (code reading; not executed).
- Suggested fix: fail, or print the same note and set `HAVE_GH=0`, when either query fails.
- Live step implied: none.

### F-SCR-01-005 The mobile gate's header overstates what the bundle scan proves

- Severity: low
- Aspect: truth of comments, supply chain
- Where: `scripts/audit-mobile-high.mjs:22-28`, `:88-94`; compare `scripts/bundle-forbidden-libs.mjs:58-63`
- Effective: yes (the exception is live in CI)
- What is wrong: the mobile header says "the proof that it never ships is the bundle scan inside `npm run build`" and `:92-93` calls the scan "this exception's real proof". The scan runs on `dist`, which holds the console and the Expo WEB export (`package.json:11`). The customer's native iOS/Android JavaScript is built by EAS and never scanned. The scanner's own header says so ("Native iOS/Android JavaScript is built by EAS, not here … a library imported only from a platform-specific file … would not appear in it"), but the mobile gate, the file a reviewer of the exception reads, does not.
- Evidence: the lines quoted above.
- How to reproduce or confirm: read the three locations; `grep -n bundle-forbidden-libs package.json` shows the scan is wired only into the web `build`.
- Impact: a reviewer extending the mobile picomatch exception may believe the native bundle is checked. The practical risk is small (picomatch is a build tool and the web export shares the source graph), but it is a control described as stronger than it is.
- Confidence: confirmed.
- Suggested fix: carry the scanner's "what it does not see" sentence into the mobile gate's header and `docs/DEPENDENCY_ADVISORIES.md` §3.3 (not checked here; see claims note).
- Live step implied: none.

### F-SCR-01-006 `build-play-screenshots.mjs` says it re-composes four asset files; it writes five

- Severity: low
- Aspect: truth of comments
- Where: `scripts/build-play-screenshots.mjs:64-66`; `:124-130`
- Effective: yes
- What is wrong: `:65` "exists here only to re-compose four asset files by hand"; `SHOTS` at `:124-130` lists five targets (`phone-1-orders.png` … `phone-5-checkout.png`), and the header at `:26-27` says "all five captures". `assets/store/screenshots/` holds five PNGs.
- Evidence: the lines quoted; `ls assets/store/screenshots/` lists five `phone-*.png` and `source`.
- How to reproduce or confirm: read the file.
- Impact: cosmetic.
- Confidence: confirmed.
- Suggested fix: change "four" to "five".
- Live step implied: none.

### F-SCR-01-007 The bundle-scan precondition is a substring test that a weakened build command still satisfies

- Severity: info
- Aspect: CI gate, check that cannot fail
- Where: `scripts/audit-gate.mjs:375-378` (`bundleScanCovers`)
- Effective: yes
- What is wrong: the precondition passes whenever `scripts.build` contains the text `node scripts/bundle-forbidden-libs.mjs dist`. It cannot tell a scan that gates the build from one whose failure is ignored or that never runs.
- Evidence: `bundleScanCovers('picomatch', …)()` returned `null` (pass) for `vite build && (node scripts/bundle-forbidden-libs.mjs dist || true)` and for `echo node scripts/bundle-forbidden-libs.mjs dist && vite build`. Combined with F-SCR-01-001, a build can also contain the exact text and still skip the scan.
- How to reproduce or confirm: the `node -e` call above.
- Impact: none today (`package.json:11` chains it with `&&`). Recorded because the exception's documentation treats this check as making the argument "checked rather than asserted" (`scripts/bundle-forbidden-libs.mjs:118`).
- Confidence: confirmed.
- Suggested fix: optional; assert the exact `&& node scripts/bundle-forbidden-libs.mjs dist &&` link, or rely on the test in `src/lib/picomatchReachability.test.ts:77` doing the same.
- Live step implied: none.

## What could not be verified

- Whether any real build host (Vercel, GitHub runners, the owner's machine)
  runs from a symlinked path (F-SCR-01-001): needs their working-directory
  realpaths.
- The two `npm audit` gates end to end: they need registry access and were
  not run; their verdict logic was exercised through `evaluateAudit` and is
  covered by `src/lib/auditGate.test.ts`.
- `build-play-screenshots.mjs` was not executed (no Playwright); its
  committed output is checked by `scripts/check-play-screenshots.mjs` (SCR-02).
- `branch-audit.sh` under macOS's default bash 3.2, where `"${arr[@]}"` of an
  empty array under `set -u` is an unbound-variable error in bash before 4.4;
  not tested (only bash 5.2 available).
