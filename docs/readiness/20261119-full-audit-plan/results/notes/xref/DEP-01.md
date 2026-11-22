# DEP-01 cross-references

- `scripts/audit-mobile-high.mjs:41,47,61` and `scripts/audit-gate.mjs:102-114`:
  the `picomatch` GHSA-fc5q-39xc-vjpf exception matches nothing against this
  lockfile today; the gate prints "exception list is now unused" and passes.
  The web gate (`scripts/audit-web-high.mjs`) carries the same exception and
  should be checked by DEP-02 or the scripts package (F-DEP-01-002).
- `docs/DEPENDENCY_ADVISORIES.md` §1, §3.1, §3.3: counts stale against this
  lockfile (0 high, 6 moderate on 2026-11-22). For X13 and X17.
- `apps/mobile/package.json:56,61`: the `nanoid` override comment is false at
  the pinned tree (F-DEP-01-001). The package that owns `apps/mobile/package.json`
  should record the comment as the location.
- Two Sentry JS SDK copies resolve: `@sentry/react` and `@sentry/core` 10.78.0
  (direct, used by `src/lib/observability/webCore.ts:22`) and 10.75.2 nested
  under `@sentry/react-native` 8.28.0 (used by `src/lib/observability/index.ts:21`).
  For X13 or the observability package: confirm the web export bundles only one.
- `@sentry/cli` postinstall runs with scripts enabled in
  `.github/workflows/design-system.yml:104` (no secrets in that job); EAS jobs use
  `--ignore-scripts`. For X13 and X18.
- Unusual but legitimate transitive names `2g` and `noxcturnal`, declared by
  `@expo/metro-config` 58.0.21 and published by an Expo maintainer. For X13.
