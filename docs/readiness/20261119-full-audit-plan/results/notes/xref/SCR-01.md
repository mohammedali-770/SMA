# Cross-references from SCR-01

- `scripts/audit-gate.mjs:39` imports `FORBIDDEN_LIBS` from `scripts/bundle-forbidden-libs.mjs`; `bundleScanCovers` requires `package.json` `scripts.build` to contain `node scripts/bundle-forbidden-libs.mjs dist`. CFG/package.json package: keep that text chained with `&&`.
- `scripts/audit-web-high.mjs` and `scripts/audit-mobile-high.mjs` share expiry `2027-01-31` and proof `src/lib/picomatchReachability.test.ts`; run by `.github/workflows/production-gates.yml:145,154` and `.github/workflows/dependency-audit-weekly.yml:63,68` (CIW packages).
- Tests for this package live in `src/lib/auditGate.test.ts`, `src/lib/bundleForbiddenLibs.test.ts`, `src/lib/picomatchReachability.test.ts` (WEB/test package). None runs the `bundle-forbidden-libs.mjs` CLI entry (F-SCR-01-001).
- The three asset generators import `scripts/lib/png.mjs` (another SCR package); `build-play-screenshots.mjs` output is checked by `scripts/check-play-screenshots.mjs` (SCR-02).
- `scripts/branch-audit.sh` is referenced by `docs/GIT_BRANCHES.md`; no workflow or test runs it.
