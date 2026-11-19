# Cross-references from SCR-03

- `scripts/web-budget.mjs:161`, `scripts/bundle-forbidden-libs.mjs:191` and
  `scripts/check-immutable-asset-names.mjs:67` share the same `isMain` guard,
  which skips the script and exits 0 when `process.argv[1]` is an absolute path
  through a symlink. A relative invocation from a symlinked working directory is
  not affected (getcwd resolves the link), which is how `package.json:11` calls
  all three. See F-SCR-01-001 and F-SCR-03-002; whoever audits
  `check-immutable-asset-names.mjs` should record the same.
- `scripts/check-test-phone-numbers.mjs` (other package) reads only the `number`
  field of `scripts/test-phone-allowlist.json`; `used_in` is unchecked
  (F-SCR-03-005).
- `apps/mobile/src/dev/fixtureData.ts:43,253` uses the one realistic-shaped
  allowlist entry (F-SCR-03-004); the auditor of that file should not repeat the
  number in results.
- `apps/mobile/src/features/order/LaunchOrderTypeModal.tsx:34-35` is still
  machine-compressed although `format:check` passed its last change (#451)
  (F-SCR-03-001). The auditor of that file should pretty-print it per §2.1.
- `.prettierignore` exempts `*.md`, `supabase/migrations/` and `supabase/tests/`
  from `format-check.mjs` rule 1 (F-SCR-03-007); relevant to `CFG-*` and to the
  plan's own §0 row 11.
- `scripts/lib/png.mjs` is imported by `build-logo-mark.mjs`,
  `build-play-icon.mjs`, `build-play-feature-graphic.mjs`,
  `build-play-screenshots.mjs` and `check-play-screenshots.mjs`; its decoder
  skips CRCs and ignores `tRNS` (F-SCR-03-006), which bears on the screenshot
  "no alpha" verdict.
- `sync-design-system.mjs --check` compares only four hard-coded modules
  (F-SCR-03-003); `scripts/check-design-system-hygiene.mjs` (other package)
  should be checked for whether it lists `generated/` contents.
