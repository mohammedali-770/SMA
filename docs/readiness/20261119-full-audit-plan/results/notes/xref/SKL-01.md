# SKL-01 cross-references

- `.claude/skills/{expo-native-ui,expo-ui,find-skills}` are symlinks into
  `.agents/skills/` (LNK-01 owns the links). The skills are loaded into agent
  sessions, so their text is effective agent instruction.
- `.agents/skills/expo-ui/SKILL.md:6` grants
  `Bash(node *expo-ui/scripts/list-components.js *)` (F-SKL-01-001). Any
  package auditing `.claude/settings.json` or agent permissions (GOV-\*)
  should treat skill frontmatter `allowed-tools` as a second source of
  pre-approved commands.
- `skills-lock.json` folder hashes reproduce for all five skills (SKL-01 for
  three, SKL-02 for `frontend-design`); no CI job checks them (F-SKL-01-003).
  CIW-\* packages: there is no `skills` reference in `.github/` or `scripts/`.
- `expo-ui/scripts/list-components.js` is CommonJS under the root
  `package.json:5` `"type": "module"`, so it fails to load (F-SKL-01-004).
- Vendored storage guidance says never use AsyncStorage; the app uses it in
  `apps/mobile/src/features/notifications/consentNoticeStore.ts:15` and
  `apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:10`
  (F-SKL-01-005).
