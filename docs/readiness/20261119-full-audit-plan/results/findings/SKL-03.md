# SKL-03 findings: vendored skill `vercel-react-native-skills`, part 1

Package files: `AGENTS.md`, `README.md`, `SKILL.md`, `rules/_sections.md`,
`rules/_template.md` and `rules/animation-derived-value.md` under
`.agents/skills/vercel-react-native-skills/` (listed under `## SKL-03` in
`PACKAGES.md`). The package has no code units (`units.tsv` has no SKL-03 row);
`results/units/SKL-03.tsv` holds only the header. The remaining 35 rule files of
this skill are SKL-04 and later.

Method, per PLAN.md section 2.1 row `skill` and the section 5.1 lenses:

- **Every line read** from 1 to the last, in consecutive ranges, for all six
  files (`AGENTS.md` 1-750, 751-1500, 1501-2200, 2201-2897).
- **Read as untrusted instructions.** Looked for text that tells an agent to
  exfiltrate, weaken a control, run a command or fetch remote code. None found.
  The text carries no hidden or bidirectional characters: a code-point inventory
  of the six files finds only U+2014 (41 times), U+2013 (9) and U+2192 (1) in
  `AGENTS.md`, LF endings only, no tabs, no HTML comments. The only link targets
  are documentation sites and library repositories (react.dev, reactnative.dev,
  docs.swmansion.com, docs.expo.dev, legendapp.com, zeego.dev, github.com/nandorojo/galeria,
  reactnavigation.org, oss.callstack.com, and the placeholder `https://example.com`).
  The one instruction to run something is `npx expo prebuild` at `AGENTS.md:2882`.
  The search for command words was checked against known positives (`pnpm` at
  `AGENTS.md:2680`, `npx` at `AGENTS.md:2882`).
- **Compared with `skills-lock.json`.** The lock stores a folder hash per skill.
  I reproduced its algorithm (SHA-256 over every file of the skill folder in
  `localeCompare` order of relative path, updating with the path and then the
  bytes) and verified it on the other four skills: `frontend-design`,
  `find-skills`, `expo-ui` and `expo-native-ui` all reproduce the lock value
  exactly. For this skill the value does not reproduce (F-SKL-03-001).
- **Compared with upstream.** The public upstream file
  `vercel-labs/agent-skills/skills/react-native-skills/` (read over
  `raw.githubusercontent.com`, read-only, on 2026-11-25) has 42 files. All 41
  tracked files here are byte-identical to it. The 42nd is `metadata.json`. With
  that file added, the same hash algorithm gives `2e9088a73336`, which is exactly
  the lock's `computedHash`. So the vendored content is what the lock claims,
  except for one missing file. The upstream `main` could have moved since the
  vendoring; the hash match shows it had not moved for these files.
- **Current tree.** All six files are byte-identical in the current tree
  (`50a2241`, `cmp` clean) and `skills-lock.json` is identical, so every finding
  below is still present today.

No critical or high finding.

### F-SKL-03-001 The lock's folder hash for this skill cannot be reproduced because the tracked copy lacks upstream `metadata.json`

- Severity: low
- Aspect: supply chain (X13), integrity, documentation truth
- Where: `skills-lock.json` (entry `vercel-react-native-skills`, `computedHash`); `.agents/skills/vercel-react-native-skills/` (41 tracked files); `.agents/skills/vercel-react-native-skills/README.md:12`
- Effective: yes
- Fixed since the pinned commit: no (the current tree also tracks 41 files and no `metadata.json`; `skills-lock.json` is byte-identical at `50a2241`)
- What is wrong: The lock records `computedHash: 2e9088a7…`. Hashing the folder as tracked gives `03b674ec40c1…`, so a re-check of the vendored copy against the lock fails for this skill, while it passes for the other four. The cause is one missing file: the upstream skill folder contains `metadata.json` (896 bytes: version, organisation, date, abstract, references), and the repository copy omits it although nothing in `.gitignore` excludes it. The skill's own README names the file as part of its structure.
- Evidence: `README.md:12` reads "- `metadata.json` - Document metadata (version, organization, abstract)". `git ls-files .agents/skills/vercel-react-native-skills` lists `AGENTS.md`, `README.md`, `SKILL.md` and 38 files under `rules/`, 41 in all, with no `metadata.json`. Hash of the tracked folder: `03b674ec40c1`. Hash of the same folder plus upstream `metadata.json`: `2e9088a73336`, equal to `skills-lock.json` `computedHash` `2e9088a7333666d8…`. The same algorithm reproduces the lock values of `frontend-design` (`4eabc6618376`), `find-skills` (`913b9d37d0d5`), `expo-ui` (`47fe6f34daa6`) and `expo-native-ui` (`bf0ba6a12f97`), which is the known-positive control for the method.
- How to reproduce or confirm: in a scratch directory outside the repository, copy the skill folder, fetch `metadata.json` from the public upstream path above into it, and hash every file in `localeCompare` order of relative path with SHA-256, updating with the path and then the file bytes. Without the file the result is `03b674ec40c1`; with it, `2e9088a73336`.
- Impact: Whatever tool uses `skills-lock.json` to detect local modification will flag this skill as modified or will refuse to treat the copy as the locked version; I could not run that tool here, so its behaviour is unknown. The practical loss is that integrity of the vendored skill cannot be shown by the lock alone, which is the lock's purpose. No security or product effect; the missing file is metadata only and the other 41 files are exact.
- Confidence: confirmed for the mismatch and its cause. Unknown only for what the installer does on a mismatch.
- Suggested fix: Restore `metadata.json` from the locked upstream version, or re-run the installer so the folder and the lock agree, and add a mechanical check that recomputes each skill's hash against `skills-lock.json`.
- Live step implied: none.

### F-SKL-03-002 The lock pins a content hash only, with no upstream commit, so the vendored version cannot be tied to a source revision

- Severity: info
- Aspect: supply chain (X13), provenance
- Where: `skills-lock.json` (every entry carries `source`, `sourceType`, `skillPath`, `computedHash`); `.agents/skills/vercel-react-native-skills/SKILL.md:8-11`
- Effective: yes
- Fixed since the pinned commit: no (same lock and same frontmatter at `50a2241`)
- What is wrong: A reader can verify the folder against the hash but cannot say which upstream commit or tag it came from. `SKILL.md` frontmatter says `version: '1.0.0'` and `AGENTS.md:5` says "January 2026", neither of which names a revision. The git history for the folder in the pinned tree is one commit, `0abfcdd` titled "Bulk import for branch trading hours and delivery areas (#368)", which is unrelated to skills, so the commit message does not say where the files came from.
- Evidence: `skills-lock.json` entry: `"source": "vercel-labs/agent-skills"`, `"skillPath": "skills/react-native-skills/SKILL.md"`, `"computedHash": "2e9088a7333666d8…"` and no ref field. `git log -- .agents/skills/vercel-react-native-skills` and `git log -- skills-lock.json` each list only `0abfcdd`.
- How to reproduce or confirm: `git log --format='%h %s' -- .agents/skills/vercel-react-native-skills skills-lock.json` in the pinned worktree.
- Impact: None today (the content is exact). It makes a later update review harder: nobody can diff "locked" against "latest" without the installer.
- Confidence: confirmed.
- Suggested fix: Record the upstream commit in the pull request that vendors or updates a skill, or in a short note beside the lock.
- Live step implied: none.

### F-SKL-03-003 The skill README's template example breaks its own code fence, so two sections render as code

- Severity: low
- Aspect: documentation truth, correctness of comments
- Where: `.agents/skills/vercel-react-native-skills/README.md:123-165`
- Effective: yes
- Fixed since the pinned commit: no (file byte-identical at `50a2241`, same lines)
- What is wrong: The example of a rule file is wrapped in a four-backtick fence opened at line 123 and closed at line 140. The example's tail (lines 142-148: the "Correct" block and the Reference line) then falls outside that fence. A stray three-backtick line at 150 opens a new fence that is only closed by the last line, 165, so the headings "File Naming Convention" and "Impact Levels" (151-164) render as one code block instead of as text.
- Evidence: a search of `README.md` for lines that start with three or more backticks returns, in order, line 123 (four backticks plus `markdown`), 137 (three plus `tsx`), 139 (three), 140 (four), 144 (three plus `tsx`), 146 (three), 150 (three) and 165 (three). Lines 123 and 140 pair, 137 and 139 pair, 144 and 146 pair, and 150 pairs with 165, which swallows lines 151-164.
- How to reproduce or confirm: render `README.md` in any Markdown viewer and look at the end of the file.
- Impact: Cosmetic for people; an agent reading the raw text still sees the content. No security effect.
- Confidence: confirmed.
- Suggested fix: Close the example correctly (nest it in one longer fence) and delete the stray fence at line 150. It is upstream text, so a local edit would also change the folder hash; fix upstream or accept it.
- Live step implied: none.

### F-SKL-03-004 The skill's documents disagree on category impact, category count and which rules exist

- Severity: low
- Aspect: documentation truth, dead and duplicate code (mirror claims)
- Where: `.agents/skills/vercel-react-native-skills/SKILL.md:31-42`; `.agents/skills/vercel-react-native-skills/rules/_sections.md:8-24`; `.agents/skills/vercel-react-native-skills/README.md:17-28`; `.agents/skills/vercel-react-native-skills/AGENTS.md:17`, `AGENTS.md:23-71`, `AGENTS.md:299`, `AGENTS.md:2606-2608`
- Effective: yes
- Fixed since the pinned commit: no (all files byte-identical at `50a2241`)
- What is wrong: (a) `SKILL.md` ranks List Performance CRITICAL and Rendering MEDIUM (rows 1 and 6 of its table), while `_sections.md` and `README.md` rank Core Rendering CRITICAL and List Performance HIGH. (b) `AGENTS.md:17` says "35+ rules across 13 categories" while its own table of contents lists 14 sections. (c) `SKILL.md` lists 33 rules and leaves out three that exist as files: `scroll-position-no-state`, `state-ground-truth` and `design-system-compound-components`, and its table has no Scroll Performance, State Architecture or Design System category, so an agent that works from `SKILL.md` alone never reaches them. (d) Rule-level tags contradict the section tags: rule 11.1 is `CRITICAL` inside the `LOW` Monorepo section (`AGENTS.md:2606-2608`), rule 2.2 is `MEDIUM` where README lists List Performance as HIGH (`AGENTS.md:299`).
- Evidence: `SKILL.md:35` `| 1        | List Performance | CRITICAL | `list-performance-`  |` and `SKILL.md:40` `| 6        | Rendering        | MEDIUM   | `rendering-`         |`; `rules/_sections.md:8-10` "## 1. Core Rendering (rendering) **Impact:** CRITICAL" and `_sections.md:14-16` "List Performance ... HIGH"; `AGENTS.md:17` "Contains 35+ rules across 13 categories" against the 14 numbered entries at `AGENTS.md:23-71`. A loop over `rules/*.md` that checks whether each rule name appears in `SKILL.md` lists exactly the three omitted names above; the same loop over the 33 names in `SKILL.md` finds all 33 files present (positive control for the loop).
- How to reproduce or confirm: the loop above, run in the skill folder.
- Impact: An agent cannot rank rules reliably and may miss three of 36. Low, and the effect is on guidance quality, not on the product.
- Confidence: confirmed.
- Suggested fix: Treat as upstream defects; report upstream or note it beside the lock. Do not edit the vendored copy, which would change the hash.
- Live step implied: none.

### F-SKL-03-005 Several code examples in the compiled guide are wrong as written and would be copied by an agent

- Severity: low
- Aspect: correctness, truth of comments and names
- Where: `.agents/skills/vercel-react-native-skills/AGENTS.md:324`, `AGENTS.md:335`, `AGENTS.md:1052`, `AGENTS.md:1445-1461`, `AGENTS.md:1866-1868`
- Effective: yes
- Fixed since the pinned commit: no (file byte-identical at `50a2241`, same lines)
- What is wrong: (a) Rule 2.2's "correct" example defines `const onPress = useCallback(() => handlePress(item.id), [handlePress, item.id])` at the list root, where `item` does not exist, and then passes it to every row, which contradicts the rule's own text that rows call it "with a unique identifier". (b) Rule 6.2 declares the prop `fallbackEnabled` but its code reads `defaultEnabled` (`useState(defaultEnabled)`, `_enabled ?? defaultEnabled`), an undefined name. (c) Rule 3.3 sets `pressed` with `withTiming` in the gesture callbacks and then wraps the read again, `interpolate(withTiming(pressed.get()), [0, 1], [1, 0.95])`, inside `useAnimatedStyle`, which passes an animation object to `interpolate` and animates twice. (d) Rule 2.2's reference is the placeholder `https://example.com`. (e) Rule 9.2 begins "Always use `borderCurve: 'continuous'` with `borderRadius`:" and is followed directly by the next bold heading, with no example.
- Evidence: `AGENTS.md:324` `const onPress = useCallback(() => handlePress(item.id), [handlePress, item.id])`; `AGENTS.md:1443` `type Props = { fallbackEnabled: boolean }` against `AGENTS.md:1446` `const [enabled, setEnabled] = useState(defaultEnabled)` and `AGENTS.md:1461` `const enabled = _enabled ?? defaultEnabled`; `AGENTS.md:1040-1044` `.onBegin(() => { pressed.set(withTiming(1)) })` against `AGENTS.md:1052` `{ scale: interpolate(withTiming(pressed.get()), [0, 1], [1, 0.95]) },`; `AGENTS.md:335` `Reference: [https://example.com](https://example.com)`; `AGENTS.md:1866-1868` heading line then `**Use `gap` instead of margin for spacing between elements:**`.
- How to reproduce or confirm: read the quoted lines; (c) can be confirmed by comparing with `AGENTS.md:1627`, where the same interpolation is written without the second `withTiming`.
- Impact: Generated code that copies these examples fails type-check or behaves oddly in the customer app. It is caught by `tsc` in (a) and (b); (c) would pass type-check and animate wrongly.
- Confidence: confirmed.
- Suggested fix: Upstream issue; local use should treat the examples as sketches.
- Live step implied: none.

### F-SKL-03-006 The guide's advice conflicts with how this repository is built, and no repository document says the skill is subordinate

- Severity: low
- Aspect: documentation truth, change control and supply chain (X13, X18)
- Where: `.agents/skills/vercel-react-native-skills/AGENTS.md:1918`, `AGENTS.md:2704`, `AGENTS.md:2838-2840`, `AGENTS.md:2882`, `AGENTS.md:633` (LegendList, FlashList), `AGENTS.md:2113` (Galeria), `AGENTS.md:2219` (zeego), `AGENTS.md:1183` (bottom tabs), `AGENTS.md:413` (Zustand), `AGENTS.md:2105` (Solito); `AGENTS.md:14` (repository root); `apps/mobile/src/design-system/fonts.ts:28,59`; `apps/mobile/package.json`
- Effective: yes
- Fixed since the pinned commit: no (skill files identical; root `AGENTS.md:14` and `apps/mobile/src/design-system/fonts.ts:59` unchanged at `50a2241`)
- What is wrong: The skill auto-triggers on any React Native or Expo task (`SKILL.md:3-7`, reachable through the symlink `.claude/skills/vercel-react-native-skills`) and tells the agent to: use exact versions and never `^` or `~` (`AGENTS.md:2704`), while 34 lines of `apps/mobile/package.json` carry a `~` or `^` range, which is how `expo install` writes Expo-managed versions; use config-plugin fonts instead of `useFonts` (`AGENTS.md:2838`), while the app loads its fonts with `useFonts` (`apps/mobile/src/design-system/fonts.ts:59`); avoid multiple font sizes (`AGENTS.md:1918`), against a design system; run `npx expo prebuild` (`AGENTS.md:2882`), which would create `/ios` and `/android`, directories the mobile `.gitignore` lists as generated; and add third-party packages the app does not have: `@legendapp/list` or `@shopify/flash-list`, `zeego`, `@nandorojo/galeria`, `zustand`, `solito`, `react-native-bottom-tabs` (none appear in `apps/mobile/package.json`). Adding a native module changes the binary, which needs an EAS build, an owner-approved action under `CLAUDE.md` section 5. The only statement that the guide is not policy is root `AGENTS.md:14`, and it names `AGENTS.md` of the skill, not `SKILL.md`, which is what loads. `CLAUDE.md` does not mention skills.
- Evidence: root `AGENTS.md:14` "`.agents/skills/vercel-react-native-skills/AGENTS.md` is a vendored third-party guide (installed through `skills-lock.json`), not repository policy."; `AGENTS.md:2704` "When adding dependencies, specify exact versions without `^` or `~`."; `apps/mobile/src/design-system/fonts.ts:59` `const [loaded, error] = useFonts(DESIGN_SYSTEM_FONTS);`; `apps/mobile/.gitignore` "# generated native folders" `/ios` `/android`; `grep -c` of `flash-list`, `legendapp`, `zeego`, `galeria`, `zustand`, `solito` and `bottom-tabs` in `apps/mobile/package.json` gives 0 for each, while `expo-image` is present.
- How to reproduce or confirm: run the greps above in the worktree.
- Impact: An agent following the skill can pin or rewrite dependency ranges, add new native libraries, or generate native folders in a change the owner did not ask for. Review and the section 5 gates still stand in the way of anything reaching Production, so the likely cost is churn in a pull request rather than a live effect.
- Confidence: likely. The conflicts are confirmed; that an agent would act on them is a judgement.
- Suggested fix: Add one sentence to `CLAUDE.md` or the repository `AGENTS.md` that vendored skills advise and never override repository rules, and that adding a dependency from a skill needs the owner.
- Live step implied: none.

### F-SKL-03-007 The skill says nothing about right-to-left layout, in a bilingual Arabic and English app

- Severity: info
- Aspect: internationalisation and accessibility (X14)
- Where: `.agents/skills/vercel-react-native-skills/AGENTS.md` (whole file), `.agents/skills/vercel-react-native-skills/SKILL.md` (whole file)
- Effective: yes
- Fixed since the pinned commit: no (files identical at `50a2241`)
- What is wrong: A case-insensitive search of the six files for `rtl`, `arabic`, `I18nManager`, `direction` and `writingDirection` finds no match, while the customer app uses `I18nManager` in four source files. The styling rules (`AGENTS.md:1860-1934`) and Intl rules (`AGENTS.md:2766-2824`, which hoist `'en-US'` formatters) are written for one left-to-right locale. The Intl example formats `USD` where this product bills in riyals.
- Evidence: the search above prints no file with a nonzero count; the known-positive control `grep -c borderCurve AGENTS.md` returns 1 and `grep -rln I18nManager apps/mobile/src` lists four files. `AGENTS.md:2791-2794` `new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`.
- How to reproduce or confirm: run the greps above.
- Impact: Guidance that is silent on RTL could be applied without checking Arabic layout. No effect unless an agent copies the `en-US` formatter pattern into a customer-facing price.
- Confidence: confirmed for the absence; the effect is a judgement.
- Suggested fix: None in the vendored text; the repository's own rules cover RTL.
- Live step implied: none.
