# Findings: DOC-04 (DEPENDENCY_ADVISORIES.md, DEPLOY.md, DEV_VISUAL_REVIEW.md)

Audited at the pinned tree; the current tree (50a2241) holds byte-identical copies of all three documents and of every file they cite, so "Fixed since the pinned commit" is no for every finding. No critical or high findings.

### F-DOC-04-001 DEPLOY.md says the /app export falls back to the legacy anon key; it falls back to the publishable key

- Severity: low
- Aspect: documentation truth, secrets handling
- Where: docs/DEPLOY.md:149-151 (also contradicts docs/DEPLOY.md:123-126)
- Effective: yes
- What is wrong: The document says `apps/mobile/scripts/export-web.js` "falls back to committed public values for `EXPO_PUBLIC_SUPABASE_URL` and the legacy anon key". The script now falls back to the publishable key, and its own comment says the legacy anon JWT "was deactivated". The same document says at lines 123-126 that the legacy keys are no longer read.
- Evidence: apps/mobile/scripts/export-web.js:19-25 `// The publishable key, as the fallback ... The legacy anon JWT that used to sit here was deactivated` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_...'`. A publishable key is public by design (CLAUDE.md §9), so nothing secret is exposed.
- How to reproduce or confirm: read docs/DEPLOY.md:149-151 beside apps/mobile/scripts/export-web.js:15-25.
- Impact: An operator reading the runbook may think a legacy JWT is still shipped in the web export, or may remove the Vercel `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` variable believing the fallback is the legacy key. Small.
- Confidence: confirmed
- Suggested fix: Say "the publishable key" at line 150.
- Live step implied: none. Fixed since the pinned commit: no (docs/DEPLOY.md:149-151 in 50a2241 is identical).

### F-DOC-04-002 DEPENDENCY_ADVISORIES.md says no credential is present while dependencies install; the document's own facts make that doubtful on Vercel

- Severity: medium
- Aspect: documentation truth, supply chain
- Where: docs/DEPENDENCY_ADVISORIES.md:1006-1011; package.json:11 (`build`); vercel.json (`installCommand`, `buildCommand`); vite.config.ts:100-108
- Effective: unknown
- What is wrong: Section 8 closes with "Deliberately not changed: `npm run build`, which is Vercel's build command ... The CI build job ... Neither holds a credential while it installs." The root `build` script runs `npm --prefix apps/mobile ci` without `--ignore-scripts`, and the tree has install scripts (`@sentry/cli` in both trees, `esbuild` and `fsevents` in the web tree). On Vercel, the project's environment variables, including `SENTRY_AUTH_TOKEN` when it is set there, are present in the build environment. Section 3.2 of the same document (line 126) says the Sentry plugin runs when `SENTRY_AUTH_TOKEN` is set, "which is CI and Vercel", so the document itself says the token lives on Vercel. The CI half of the sentence is true (production-gates.yml `build` job has no `env:` or secrets), the Vercel half is not established.
- Evidence: package.json:11 `"build": "npm --prefix apps/mobile ci --no-audit --no-fund && vite build && ..."`; vite.config.ts:108 `const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);` with the comment at 100-102 "activates only when the SENTRY_AUTH_TOKEN secret exists in the (CI/Vercel) build environment"; apps/mobile package-lock `@sentry/cli` 3.8.0 and a nested 2.58.6, both with an install script. Whether the token is set on Vercel is dashboard state: unknown from source.
- How to reproduce or confirm: read the Vercel project's environment variables and whether they are exposed to the install and build steps (Phase 7, owner dashboard).
- Impact: If the token is set, a compromised install script in any dependency of the two trees could read it during a production build. The sentence tells a reader no such exposure exists.
- Confidence: suspected; reading the Vercel environment settings would settle it.
- Suggested fix: Reword to what is true (CI holds no credential while it installs; Vercel's build environment is not shown by source), or install the mobile tree with `--ignore-scripts` if no script is needed there.
- Live step implied: any change to the Vercel install behaviour is a Vercel Production change (CLAUDE.md §13). Fixed since the pinned commit: no.

### F-DOC-04-003 DEPENDENCY_ADVISORIES.md says the Sentry plugin runs in CI; no CI workflow sets the token for the web build

- Severity: low
- Aspect: documentation truth
- Where: docs/DEPENDENCY_ADVISORIES.md:126
- Effective: yes
- What is wrong: "`vite.config.ts` runs it only when `SENTRY_AUTH_TOKEN` is set, which is CI and Vercel." In .github/workflows the only mentions of `SENTRY_AUTH_TOKEN` are in eas-build.yml (a preflight on the EAS environment). The production-gates.yml `build` job, which runs `npm run build`, sets no environment.
- Evidence: `grep -rn SENTRY_AUTH_TOKEN .github/workflows` returns only eas-build.yml:76,99,101,121,122,124; production-gates.yml:21-97 has no `env:` on the build job. The search found a known positive (eas-build.yml lines above).
- How to reproduce or confirm: the grep above.
- Impact: Misleads a reader about where source maps are uploaded and about where the token is exposed; it also feeds the claim in F-DOC-04-002.
- Confidence: confirmed
- Suggested fix: Say "on Vercel (if the variable is set there)".
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-04-004 DEPENDENCY_ADVISORIES.md states the Metro pin as 0.84.5 in the present tense; the tree pins 0.87.1

- Severity: low
- Aspect: documentation truth (stale)
- Where: docs/DEPENDENCY_ADVISORIES.md:520-528; apps/mobile/package.json `overrides`
- Effective: yes
- What is wrong: Section 4.5 (a retired entry) says "`apps/mobile/package.json` now pins the fourteen Metro packages to `0.84.5`, exactly matching Expo's pin". The file now pins the same fourteen to `0.87.1`, and the lockfile resolves `metro` 0.87.1. The document never records that move, so the "now" is false and the later reasoning ("`0.87.0` really did declare it") is not tied to what is installed.
- Evidence: apps/mobile/package.json overrides: `"metro":"0.87.1","metro-babel-transformer":"0.87.1",...` (14 entries counted); apps/mobile/package-lock.json `node_modules/metro` version 0.87.1; no `image-size` entry in that lockfile (checked by name, after a known positive: `node_modules/shell-quote` found by the same script).
- How to reproduce or confirm: `node -p "require('./apps/mobile/package.json').overrides"`.
- Impact: Low. History kept on purpose is not stale by itself, but "now" is presented as current.
- Confidence: confirmed
- Suggested fix: Date the sentence ("as of 2026-10-08") and add one line on the move to 0.87.1.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-04-005 DEPENDENCY_ADVISORIES.md presents the picomatch exception as live; today's npm audit no longer reports it

- Severity: low
- Aspect: documentation truth (stale), gate hygiene
- Where: docs/DEPENDENCY_ADVISORIES.md:45-53, 140-158, 104; scripts/audit-web-high.mjs:30-39; scripts/audit-mobile-high.mjs:45-54; scripts/audit-gate.mjs:102-114
- Effective: yes
- What is wrong: The document says both trees carry exactly one HIGH advisory (picomatch, GHSA-fc5q-39xc-vjpf) and that there is no patched release. I ran `npm audit --json` on copies of both lockfiles on 2026-11-25 (registry read only): web 4 moderate, 0 high; mobile 6 moderate, 0 high. picomatch `latest` is still 4.0.7. So the advisory is no longer reported (withdrawn or re-scoped; the reason is unknown from here). With zero highs, `evaluateAudit` takes the early branch and passes, emitting only a warning that the exception list "is now unused". Section 3.1 also says 7 moderate records in the mobile tree; the audit now reports 6.
- Evidence: audit-gate.mjs:102-114 `if (critical === 0 && high === 0) { ... annotations.push('::warning::the ... audit exception list is now unused ...'); return done(true); }`. The command output above. A known positive for the audit command: the same run returned the glob/minimatch moderates the document names in section 3.2.
- How to reproduce or confirm: copy package.json and package-lock.json into an empty directory and run `npm audit --json`; the result is time-dependent.
- Impact: Low. The gates still pass, and the stale-entry rule is written to be retired by hand. The document would send a reader looking for an exception that has become dead weight, and the `PROOFS` and bounds stay armed with no advisory behind them.
- Confidence: confirmed for today's output; the advisory database may change again.
- Suggested fix: Re-read the advisory, then follow section 3.3 "To clear" and move the section to 4, or restate it.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-04-006 DEV_VISUAL_REVIEW.md overstates what the tsconfig hygiene check does

- Severity: low
- Aspect: documentation truth
- Where: docs/DEV_VISUAL_REVIEW.md:54-56; scripts/check-design-system-hygiene.mjs:79-103
- Effective: yes
- What is wrong: The document says the script "fails the build if the file drifts from its committed contents". The script only requires that `include` still contains `.expo/types/**/*.ts` and `expo-env.d.ts`; any other edit to apps/mobile/tsconfig.json passes. It runs in the `design-system` CI job (`npm run design-system:check`), not in `npm run build`.
- Evidence: check-design-system-hygiene.mjs:80 `const REQUIRED_TSCONFIG_INCLUDES = ['.expo/types/**/*.ts', 'expo-env.d.ts'];` and the loop at 93-101; .github/workflows/design-system.yml:106-107.
- How to reproduce or confirm: read the two files.
- Impact: Low; the specific edit the document warns about is caught, other drift is not.
- Confidence: confirmed
- Suggested fix: Say "fails the design-system check if those two entries are missing".
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-04-007 DEPLOY.md section 12 describes the payment deploy as pending; the record says it was done on 2026-11-13

- Severity: low
- Aspect: documentation truth (stale), runbook
- Where: docs/DEPLOY.md:3, 316-319, 340-350; docs/OWNER_ACTIONS.md section 47 progress note; CLAUDE.md section 6 live-state paragraphs
- Effective: yes
- What is wrong: The runbook says "`tap-admin-test-return` is still deployed in Production (2026-11-11)", tells the operator to apply the three payment migrations "before this deploy", and says the drift report lists the old slug as extra. CLAUDE.md section 6 and OWNER_ACTIONS section 47.6 record that the three migrations were applied, all seven functions deployed and the old function deleted on 2026-11-13. The header line 3 still says "Updated 2026-08-12; section 2 and section 7 updated 2026-11-12" though sections 5, 9 and 12 carry later edits.
- Evidence: CLAUDE.md section 6 "the three payment migrations are APPLIED, each named by version ... all seven payment functions are DEPLOYED ... the retired `tap-admin-test-return` is DELETED"; OWNER_ACTIONS.md section 47.6 "DONE 2026-11-13 by the owner ... `tap-admin-test-return` answered 404".
- How to reproduce or confirm: read the three places.
- Impact: Low. Dated statements, but section 12 reads as an open to-do list, and the order guidance would be wrong if followed for a later redeploy. Nothing in it can cause harm by itself, because every deploy still needs owner approval.
- Confidence: confirmed (documents against documents); live state not read.
- Suggested fix: Mark section 12's order and "still deployed" paragraphs as done on 2026-11-13 and fix the header date.
- Live step implied: none. Fixed since the pinned commit: no.
