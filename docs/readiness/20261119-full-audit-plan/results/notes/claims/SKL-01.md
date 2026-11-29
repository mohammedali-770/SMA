# SKL-01 claims checked

- `AGENTS.md:14`: "`.agents/skills/vercel-react-native-skills/AGENTS.md` is a
  vendored third-party guide (installed through `skills-lock.json`), not
  repository policy." True as far as it goes. It covers one file only; the
  other four vendored skills, including `find-skills` and `expo-ui`, which
  carry install instructions and a permission grant, have no such statement
  (F-SKL-01-002, F-SKL-01-005).
- `skills-lock.json` `computedHash` for `expo-native-ui`, `expo-ui` and
  `find-skills`: reproduced from the files on disk (`bf0ba6a12f97`,
  `47fe6f34daa6`, `913b9d37d0d5`). True.
- `find-skills/SKILL.md` and `expo-ui/scripts/list-components.js` are
  byte-identical to upstream `main` as fetched on 2026-11-25; the two expo
  `SKILL.md` files are older than upstream `main`. The lock records no
  revision, so "installed from upstream" cannot be tied to a commit.
