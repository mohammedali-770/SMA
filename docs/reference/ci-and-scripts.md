<!-- ------------------------------------------------------------------
     GENERATED FILE — DO NOT EDIT.
     Regenerate with: npm run docs:generate
     CI fails if this file drifts from its source (npm run docs:check).
     Derived from: `.github/workflows/`, `package.json`, `scripts/`
     Describes the REPOSITORY, not live Production.
     ------------------------------------------------------------------ -->

# CI gates, workflows and scripts

Every automated check that can run against a change, and every command you can run locally.

## Workflows

The *job name* is what GitHub reports as a status check context. When configuring required checks in **Settings → Rules**, use these emitted names — not the workflow display name (CLAUDE.md §12).

| File | Workflow | Triggers | Jobs (status check contexts) |
| --- | --- | --- | --- |
| `change-control.yml` | Change control | pull request, push, manual | `Change-control guard` |
| `dependency-audit-weekly.yml` | Dependency audit (weekly) | schedule, manual | `Dependency audit (weekly)` |
| `deploy-functions.yml` | Deploy Supabase Functions | manual | `deploy` |
| `design-system.yml` | Design system | pull request, push, manual | `design-system` |
| `docs.yml` | Documentation | pull request, push, manual | `Documentation (generated + ownership)` |
| `eas-build.yml` | EAS Build (mobile) | push, manual | `build` |
| `eas-status.yml` | EAS Build Status (read-only) | manual | `status` |
| `eas-submit.yml` | EAS Submit (Android to Google Play) | manual | `submit` |
| `eas-update.yml` | EAS Update (fix the app without a store build) | manual | `update` |
| `function-drift.yml` | Edge Function drift (read-only) | manual | `Compare deployed functions against the repository` |
| `production-gates.yml` | Production gates | pull request, push, manual | `Production build (Vite + Expo web export)`<br>`Edge Function typecheck (Deno)`<br>`Dependency audit (high+)`<br>`Deploy to Vercel (gated on CI)` |
| `sql-suites.yml` | SQL suites | pull request, push, manual | `Decide whether the suites must run`<br>`Migration chain + SQL suites`<br>`SQL suites gate` |

> Which contexts are actually *required* is GitHub dashboard state that this repository cannot read. Verify it live before claiming a red merge is blocked.

## npm scripts

| Command | Runs |
| --- | --- |
| `npm run build` | `npm --prefix apps/mobile ci --no-audit --no-fund && vite build && npm --prefix apps/mobile run build:web && node scripts/bundle-forbidden-libs.mjs dist && node scripts/check-immutable-asset-names.mjs dist && node scripts/web-budget.mjs dist` |
| `npm run clean` | `rm -rf dist` |
| `npm run design-system:check` | `node scripts/sync-design-system.mjs --check && node scripts/check-design-system-hygiene.mjs` |
| `npm run design-system:sync` | `node scripts/sync-design-system.mjs` |
| `npm run dev` | `vite --port=3000 --host=0.0.0.0` |
| `npm run docs:check` | `node scripts/docs-generate.mjs --check && node scripts/docs-check-ownership.mjs && node scripts/check-recorded-hashes.mjs && node scripts/check-test-phone-numbers.mjs` |
| `npm run docs:generate` | `node scripts/docs-generate.mjs` |
| `npm run format` | `prettier --write` |
| `npm run format:check` | `node scripts/format-check.mjs` |
| `npm run lint` | `tsc --noEmit` |
| `npm run logo:build` | `node scripts/build-logo-mark.mjs` |
| `npm run logo:check` | `node scripts/build-logo-mark.mjs --check` |
| `npm run phones:check` | `node scripts/check-test-phone-numbers.mjs` |
| `npm run play-feature-graphic:build` | `node scripts/build-play-feature-graphic.mjs` |
| `npm run play-feature-graphic:check` | `node scripts/build-play-feature-graphic.mjs --check` |
| `npm run play-icon:build` | `node scripts/build-play-icon.mjs` |
| `npm run play-icon:check` | `node scripts/build-play-icon.mjs --check` |
| `npm run play-screenshots:build` | `node scripts/build-play-screenshots.mjs` |
| `npm run play-screenshots:check` | `node scripts/check-play-screenshots.mjs` |
| `npm run preview` | `vite preview` |
| `npm run test` | `vitest run` |
| `npm run test:e2e` | `playwright test -c e2e/playwright.config.ts` |
| `npm run test:watch` | `vitest` |

## Repository scripts

- `scripts/audit-gate.mjs` — Shared verdict logic for the two dependency audit gates, with exact, time-bounded HIGH exceptions
- `scripts/audit-mobile-high.mjs` — Fail-closed mobile npm audit gate with a tiny, time-bounded exception list
- `scripts/audit-web-high.mjs` — Fail-closed web/admin npm audit gate with a tiny, time-bounded exception list
- `scripts/branch-audit.sh`
- `scripts/build-logo-mark.mjs` — Generates the transparent-background brand mark from the official logo master
- `scripts/build-play-feature-graphic.mjs` — Generates the Google Play feature graphic from the brand mark
- `scripts/build-play-icon.mjs` — Generates the Google Play store icon from the app icon master
- `scripts/build-play-screenshots.mjs` — Composes the Google Play phone screenshots from the owner's device captures
- `scripts/bundle-forbidden-libs.mjs` — Fail if code from a build-tool library that must never ship reaches a bundle
- `scripts/check-code-pins.mjs` — Third-party code that runs in Production is pinned and hashed
- `scripts/check-design-system-hygiene.mjs` — Guards the NEW design-system code against re-introducing raw values
- `scripts/check-immutable-asset-names.mjs` — Fail the build if a file the CDN serves as `immutable` is not content-hashed
- `scripts/check-play-screenshots.mjs` — Validates the Google Play phone screenshots in `assets/store/screenshots/`
- `scripts/check-recorded-hashes.mjs` — Every sha256 recorded in prose must still describe a file in the tree
- `scripts/check-test-phone-numbers.mjs` — @license SPDX-License-Identifier: Apache-2.0
- `scripts/check-workflow-pins.mjs` — Every GitHub Action a workflow runs is pinned to a full commit SHA, and every tool a workflow downloads at run time is pinned to an exact version
- `scripts/checkout-preview-parity.sh`
- `scripts/docs-check-ownership.mjs` — Enforces the documentation ownership map in docs/ownership.json
- `scripts/docs-generate.mjs` — Generates the machine-derived half of the documentation set
- `scripts/format-check.mjs` — Two formatting rules, deliberately narrow, both scoped to this branch's diff
- `scripts/generate-vapid-keys.mjs` — Generate the VAPID key pair for admin web push (docs/ADMIN_PUSH_NOTIFICATIONS.md)
- `scripts/lib`
- `scripts/sync-design-system.mjs` — Mirrors the canonical design-system modules into each app
- `scripts/test-phone-allowlist.json`
- `scripts/vercel-ignore-build.mjs` — Vercel's Ignored Build Step (`ignoreCommand` in vercel.json)
- `scripts/web-budget.mjs` — Web performance budget for the customer app at /app. Fails the build when a shipped artifact grows past its threshold
