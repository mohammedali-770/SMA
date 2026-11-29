# DEP-03 cross-references (`skills-lock.json`)

- For SKL-01 to SKL-04: the `computedHash` in `skills-lock.json` is sha256 over each file's relative path and then its content, in sorted path order. Recomputed on the pinned `.agents/skills/` folders, it equals the lock for `expo-native-ui`, `expo-ui`, `find-skills` and `frontend-design`. So those four folders are exactly what the skills CLI installed.
- For SKL-03: `vercel-react-native-skills` is byte-identical to upstream `vercel-labs/agent-skills` `485beb8`, except that `metadata.json` was not committed (F-DEP-03-002). Upstream matches: `expo-ui` at `expo/skills` `b2fdce7`, `find-skills` at `vercel-labs/skills` `773fb2c`, `frontend-design` at `anthropics/skills` `2235be7`.
- For SKL-01: `expo-native-ui` matches no commit on the default branch of `expo/skills` (F-DEP-03-001). Read its content with no assumption that the publisher wrote it. `expo-ui/scripts/list-components.js` is the only executable file vendored with the skills.
- For LNK-01: `.claude/skills/<name>` links to `../../.agents/skills/<name>` for all five skills, so every Claude Code session loads them.
