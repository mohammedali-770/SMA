# DEP-02 claims register

| Claim | Where | Checked against | Result |
| --- | --- | --- | --- |
| Both override pins "stay within the dependency ranges/majors already requested by their parents" | `package.json:68` | `package-lock.json:1087` (`@mapbox/mapbox-gl-draw` wants `nanoid` `^5.0.9`); `npm ls --all` | false for `nanoid` (F-DEP-02-001) |
| "undici is a jsdom/vitest dev dependency" | `package.json:68` | lockfile `jsdom` deps (`undici` `^7.25.0`); `vitest` deps list has no `undici` | half true: jsdom only |
| Web tree carries 4 moderate records via `@sentry/vite-plugin` 5.4.0 | `docs/DEPENDENCY_ADVISORIES.md:124` | `npm audit --json` on this lockfile, 2026-11-22 | true |
| `npm audit` offers only `@sentry/vite-plugin` 11.12.0 | `docs/DEPENDENCY_ADVISORIES.md:127` | `fixAvailable` now 11.16.0 | dated, drift expected |
| picomatch GHSA-fc5q-39xc-vjpf is a live HIGH with no patched release | `docs/DEPENDENCY_ADVISORIES.md:140-151`; `scripts/audit-web-high.mjs:8` | OSV record: withdrawn 2026-11-18T15:38:56Z | false since withdrawal (F-DEP-02-002) |
| Every resolved host is the npm registry, every entry has integrity | PLAN.md §2.1 requirement | script over 314 keys | true (307/307, 6 inBundle children exempt) |
