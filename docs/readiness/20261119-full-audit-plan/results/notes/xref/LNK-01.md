# LNK-01 cross-references

- `.claude/skills/<name>` for the five skills `expo-native-ui`, `expo-ui`,
  `find-skills`, `frontend-design` and `vercel-react-native-skills` are
  relative symlinks to `../../.agents/skills/<name>`. Whoever audits the
  `SKL-*` packages audits the only copy of that content; the `.claude` paths
  add no files of their own.
- `supabase/functions/_shared/legacyKeyGuard.test.ts:37` sets
  `ROOT = resolve(__dirname, '../../..')` (the repository root), and its
  `walk()` at lines 92-106 uses `statSync`, which follows links. `SKIP_DIRS`
  (lines 42-56) does not include `.claude` or `.agents`, so every skill file
  is scanned twice, once under `.agents/skills/` and once under
  `.claude/skills/`. A match in a skill file would be reported under both
  paths, and a path-based allowlist entry would need both. No such match
  exists today; the package auditing that test may want to note it.
- The other tree walkers checked (`scripts/check-recorded-hashes.mjs`,
  `scripts/check-design-system-hygiene.mjs`,
  `scripts/check-immutable-asset-names.mjs`) walk named directories that do
  not include `.claude`.
