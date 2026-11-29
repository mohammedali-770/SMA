# SKL-04 cross-references

- The 35 rule files are advisory third-party content. Root `AGENTS.md:14` says the vendored `AGENTS.md` of this skill is "not repository policy"; it does not mention the rule files or `SKILL.md`.
- For the package that audits `skills-lock.json`: the `computedHash` algorithm is undocumented and seven local constructions did not reproduce the recorded value for `vercel-react-native-skills` (F-SKL-04-005). The 35 rule files, plus `_sections.md`, `_template.md` and `animation-derived-value.md`, are byte-identical to the publisher's default branch on 2026-11-25.
- For the mobile packages: apps/mobile declares `react-native-reanimated` 4.7.1 and `react-native-worklets` 0.13.0 but no source file imports Reanimated; `TouchableOpacity` remains in `apps/mobile/src/components/ObservabilityErrorBoundary.tsx:57` and `apps/mobile/src/app/dev-sentry.tsx:78`.
