# Claims checked in SCR-01

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| "Every mode under-reports merged branches rather than over-reporting them" | `scripts/branch-audit.sh:18-19` | false in one case | lists the `origin/HEAD` symref as merged branch `origin` (F-SCR-01-002) |
| "never while it has an open PR" | `scripts/branch-audit.sh:16-17` | true only while the open-PR query succeeds | failures are swallowed (F-SCR-01-004) |
| "the proof that it never ships is the bundle scan inside `npm run build`" | `scripts/audit-mobile-high.mjs:25-27` | overstated | scan covers the web export only (F-SCR-01-005); `scripts/bundle-forbidden-libs.mjs:58-63` admits the native gap |
| "A failing scan fails the build" | `scripts/bundle-forbidden-libs.mjs:54-56` | true except under a symlinked path | F-SCR-01-001 |
| "This entry is what makes that argument checked rather than asserted" | `scripts/bundle-forbidden-libs.mjs:118-119` | partly | precondition is a substring test (F-SCR-01-007) |
| "885 px today" / UI copies at 450 px | `scripts/build-logo-mark.mjs:37-39` | true | decoded `assets/logo-mark.png` 885x885, `public/` and `apps/mobile/assets/` 450x450 |
| "re-compose four asset files" | `scripts/build-play-screenshots.mjs:65` | false | five targets (F-SCR-01-006) |
| `MARGIN` gives equal margins and 800/736 = 1.087x | `scripts/build-play-screenshots.mjs:34-37` | true | innerW 800, innerH round(1510*800/736) = 1641, y = 140 |
| `logo:check`, `play-icon:check`, `play-feature-graphic:check` run in CI | headers of the three asset scripts | true | `.github/workflows/design-system.yml:113,120,123`; all three pass locally |
| "That is what lets `src/lib/auditGate.test.ts` feed it a mutated report" | `scripts/audit-gate.mjs:6-7` | true | the test imports `evaluateAudit`; malformed expiry untested (F-SCR-01-003) |
| Should be cross-checked by the docs package: `docs/DEPENDENCY_ADVISORIES.md` §3.3 on whether it states the native-bundle gap | not in this package | unknown | |
