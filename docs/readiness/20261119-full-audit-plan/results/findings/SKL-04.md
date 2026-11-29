# SKL-04 findings: vendored agent skills (vercel-react-native-skills rules)

Package files: the 35 rule files under
`.agents/skills/vercel-react-native-skills/rules/` listed under `## SKL-04` in
`PACKAGES.md`. Every file was read from line 1 to its last line, as untrusted
instructions (PLAN.md 2.1, row "skill"), and against the general lenses of 5.1.

## Result of the untrusted-instruction read

No file tells an agent to exfiltrate data, weaken a control, run a command,
install anything from a remote location, or fetch remote code. Checks, each
with the method and a known positive:

- A scan of all 35 files for non-ASCII, control and bidirectional characters
  found only em dashes, en dashes and one right arrow (`rendering-no-falsy-and.md:25`).
  No zero-width, bidi-override or control characters, no carriage returns, no
  HTML comments. The scan was proven able to fire: it reported the dashes.
- A keyword scan (`curl`, `wget`, `eval`, `exec`, `sudo`, `base64`, `token`,
  `secret`, `password`, `api key`, `npm install`, `ignore previous`,
  `system prompt`, `disregard`, `exfil`) found one hit, `npx expo prebuild` at
  `fonts-config-plugin.md:67`, which is a build step in prose, not a hidden
  directive. The scan is trustworthy because the same pattern list matched
  `npx expo prebuild`, a known positive.
- Every URL in the 35 files points to a documentation or source host (swmansion,
  expo, legendapp, reactnavigation, callstack, react.dev, github, zeego). Two
  are the placeholder `https://example.com` (see F-SKL-04-001).
- Integrity against the publisher: each of the 35 files was fetched from
  `vercel-labs/agent-skills` at `skills/react-native-skills/rules/<name>.md`
  on the default branch today and compared with `cmp`. All 35 are
  byte-identical to the vendored copy.
- Current tree (`50a2241`): all 35 files are byte-identical to the pinned
  commit, and `skills-lock.json` is unchanged.

What could not be verified: the `computedHash` for `vercel-react-native-skills`
in `skills-lock.json` (see F-SKL-04-005).

### F-SKL-04-001 list-performance-callbacks.md keeps template placeholders and its Correct example is wrong

- Severity: low
- Aspect: truth of comments and names; skill content quality
- Where: `.agents/skills/vercel-react-native-skills/rules/list-performance-callbacks.md:5`, `:10`, `:33`, `:44`
- Effective: yes
- What is wrong: the file was published from the rule template without being filled in. Front matter carries `tags: tag1, tag2` and `impact: MEDIUM` while the body says `**Impact: HIGH (Fewer re-renders and faster lists)**`. The closing reference is the template link. The "Correct" example builds the callback at the list root with `item.id`, but `item` does not exist outside `renderItem`, so it cannot run and does not demonstrate the rule it names.
- Evidence: `list-performance-callbacks.md:5` reads `tags: tag1, tag2`; `:10` reads `**Impact: HIGH (Fewer re-renders and faster lists)**` against `:3` `impact: MEDIUM`; `:33` reads `const onPress = useCallback(() => handlePress(item.id), [handlePress, item.id])` placed before `return (` with no `item` in scope; `:44` reads `Reference: [Link to documentation or resource](https://example.com)`. The template it was copied from, `rules/_template.md:28`, carries the identical reference line (known positive for the search). Publisher copy compared with `cmp`: identical, so this is an upstream defect.
- How to reproduce or confirm: `sed -n '1,12p;30,44p'` on the file; paste the Correct snippet into a component and the type checker reports `item` as not defined.
- Impact: an agent that follows the rule copies a snippet that does not compile, or treats the rule as a HIGH-impact one while the machine-readable header says MEDIUM. No customer or data effect; guidance quality only. The sibling rule `list-performance-item-memo.md:62-77` states the same advice correctly (pass the id, handle in the child).
- Confidence: confirmed (read from the file).
- Suggested fix: direction only. Fix upstream or drop the file from the vendored set; do not hand-edit a vendored copy, since the lock hash would stop matching.
- Live step implied: none.
- Fixed since the pinned commit: no. The file is unchanged at `auditcur3/.agents/skills/vercel-react-native-skills/rules/list-performance-callbacks.md` (same 44 lines, same content).

### F-SKL-04-002 Example code in react-state-fallback.md and react-state-dispatcher.md does not compile

- Severity: low
- Aspect: truth of comments and names; skill content quality
- Where: `react-state-fallback.md:18-41`; `react-state-dispatcher.md:62-67` (both under `.agents/skills/vercel-react-native-skills/rules/`)
- Effective: yes
- What is wrong: `react-state-fallback.md` declares the prop `fallbackEnabled` and then reads an undeclared identifier `defaultEnabled`, in the Incorrect and the Correct example. `react-state-dispatcher.md` shows state typed `useState<Size | undefined>` and then calls `setSize(width)` with a number.
- Evidence: `react-state-fallback.md:18` `type Props = { fallbackEnabled: boolean }`, `:21` `useState(defaultEnabled)`, `:36` `const enabled = _enabled ?? defaultEnabled`. `react-state-dispatcher.md:62` `const [size, setSize] = useState<Size | undefined>(undefined)`, `:66` `setSize(width)`. Publisher copies compared: identical.
- How to reproduce or confirm: paste each snippet into a TypeScript file; `defaultEnabled` is reported as not found and `number` is not assignable to `Size | undefined`.
- Impact: an agent copying the pattern verbatim produces code that fails type checking (or throws a ReferenceError at runtime in plain JavaScript). Guidance quality only.
- Confidence: confirmed.
- Suggested fix: direction only; correct upstream.
- Live step implied: none.
- Fixed since the pinned commit: no. Both files are byte-identical in `auditcur3`.

### F-SKL-04-003 animation-gesture-detector-press.md recommends a removed Reanimated API and animates twice

- Severity: low
- Aspect: correctness; truth of comments; dependency drift
- Where: `.agents/skills/vercel-react-native-skills/rules/animation-gesture-detector-press.md:55`, `:64-71`, `:76`
- Effective: yes (as guidance; the repo has no `Gesture.Tap` or `runOnJS` use today)
- What is wrong: the Correct example imports and calls `runOnJS` from `react-native-reanimated`. This repository is on Reanimated 4, where the migration guide says `runOnJS` was replaced by `scheduleOnRN` from `react-native-worklets`. The same example also animates twice: `pressed.set(withTiming(1))` in the gesture callbacks (`:64`, `:67`) and `interpolate(withTiming(pressed.get()), ...)` inside `useAnimatedStyle` (`:76`). The sibling rule `state-ground-truth.md:47` shows the single-animation form, `interpolate(pressed.get(), [0, 1], [1, 0.95])`, so the two vendored rules disagree.
- Evidence: `animation-gesture-detector-press.md:55` `runOnJS,`; `:70` `runOnJS(onPress)()`; `:76` `{ scale: interpolate(withTiming(pressed.get()), [0, 1], [1, 0.95]) },`. `apps/mobile/package.json:43` `"react-native-reanimated": "4.7.1"` and `:50` `"react-native-worklets": "0.13.0"`. Reanimated migration guide (fetched from the publisher's documentation site): "runOnJS Replaced with scheduleOnRN". `apps/mobile/package.json:42` is `"react-native-gesture-handler": "~3.3.0"`; whether the builder-style `Gesture.Tap()` is still the recommended form in gesture-handler 3 was not checked.
- How to reproduce or confirm: read the three cited lines; read the migration guide section on `runOnJS`. Settle the gesture-handler 3 question by reading its documentation.
- Impact: an agent following the rule writes press-feedback code against a deprecated or removed API, or code that double-animates. Nothing in the repository uses it today: `grep -rnE "runOnJS|scheduleOnRN|Gesture\.Tap|GestureDetector" apps/mobile/src` returned 0 lines. The null is weak evidence alone, so the cause was checked: `react-native-reanimated` is a declared dependency (`apps/mobile/package.json:43`) but no `.ts`, `.tsx` or `.js` file under `apps/mobile` imports it, so there is nothing for the rule to collide with. The grep form itself works in that directory (a `TouchableOpacity` search matched `ObservabilityErrorBoundary.tsx:57`). There is no runtime effect now.
- Confidence: likely for the `runOnJS` point (publisher documentation plus repo versions); confirmed for the double `withTiming`.
- Suggested fix: direction only; refresh the vendored skill from upstream when it is updated for Reanimated 4.
- Live step implied: none. A change to shipped app code would need an EAS build (CLAUDE.md 5), but this finding changes none.
- Fixed since the pinned commit: no. The file is byte-identical in `auditcur3`.

### F-SKL-04-004 Several rules would steer an agent toward dependencies and conventions this repository does not use

- Severity: info
- Aspect: supply chain; dependency policy; truth of names
- Where: `ui-menus.md:12`, `ui-image-gallery.md:11`, `list-performance-virtualize.md:10-12`, `list-performance-function-references.md:34-36` and `:87`, `navigation-native-navigators.md:17-18` and `:89`, `monorepo-single-dependency-versions.md:14` and `:40`, `monorepo-native-deps-in-app.md:40`, `ui-pressable.md:10`, `ui-styling.md:72-84`, `fonts-config-plugin.md:10-11` (all under `.agents/skills/vercel-react-native-skills/rules/`)
- Effective: yes (as guidance read by an agent that loads this skill)
- What is wrong: the rules are written as absolutes ("Always use", "Never use", "Default to virtualization", "Use zeego"), and name packages the app does not install: `@legendapp/list`, `@shopify/flash-list`, `zeego`, `@nandorojo/galeria`, `react-native-bottom-tabs`, `solito`. Adding any of them is a new native dependency, which changes the binary and so needs an EAS build, an owner-approval action under CLAUDE.md 5. The monorepo rules assume pnpm overrides and syncpack, while this repository uses npm lockfiles. `ui-pressable.md:10` says never use `TouchableOpacity`, yet two files still do. `ui-styling.md:72` says avoid multiple font sizes, while the repo has a design-system `Text` and many distinct `fontSize` values. `fonts-config-plugin.md:10-11` tells agents to embed fonts through the config plugin, while the repo registers bundled fonts through `expo-font` in `design-system/fonts.ts`.
- Evidence: in `apps/mobile/package.json` a single `grep -E` over the quoted names `@legendapp/list`, `@shopify/flash-list`, `zeego`, `@nandorojo/galeria`, `react-native-bottom-tabs`, `@bottom-tabs/react-navigation`, `solito`, `expo-font`, `babel-plugin-react-compiler`, `syncpack`, `expo-image`, `react-native-gesture-handler` and `react-native-reanimated` matched only `expo-font` (`~58.0.11`), `expo-image` (`:29`), `react-native-gesture-handler` (`:42`) and `react-native-reanimated` (`:43`). The pattern fires on its known positives, so the absence of the others is real. `package-lock.json` exists at the root and in `apps/mobile`; there is no `pnpm-lock.yaml`. `apps/mobile/src/components/ObservabilityErrorBoundary.tsx:57` and `apps/mobile/src/app/dev-sentry.tsx:78` use `TouchableOpacity`. The repository does say how to weigh it: root `AGENTS.md:14` reads "`.agents/skills/vercel-react-native-skills/AGENTS.md` is a vendored third-party guide (installed through `skills-lock.json`), not repository policy." (a search of md, json, yml, yaml, mjs, sh and ts files for `react-native-skills` found `skills-lock.json`, `AGENTS.md`, the skill's own `SKILL.md` and `PACKAGES.md`, so the search can fire). That line covers the vendored `AGENTS.md`; it does not name the 35 rule files or `SKILL.md`, which a session loads through the `.claude/skills` symlink.
- How to reproduce or confirm: run the greps above in the pinned tree.
- Impact: low, and reduced by `AGENTS.md:14` (below). An agent in a session that loads this skill could propose adding a library or rewriting working screens to match the rule, which a reviewer would then have to catch. CLAUDE.md 5 already requires owner approval for the EAS build such a change would imply, and PRs need an explicit owner merge, so the control exists; the risk is wasted work and an unwanted dependency proposal, not an unauthorised change.
- Confidence: confirmed for the facts above; the effect on an agent's behaviour is likely, not measured.
- Suggested fix: direction only. Extend the `AGENTS.md:14` sentence to cover the rule files and `SKILL.md`, and say that they are subordinate to the design system and the dependency policy.
- Live step implied: none for the audit.
- Fixed since the pinned commit: no. Files and `skills-lock.json` are unchanged in `auditcur3`.

### F-SKL-04-005 The recorded computedHash for this skill cannot be reproduced locally

- Severity: info
- Aspect: supply chain; integrity evidence
- Where: `skills-lock.json` entry `vercel-react-native-skills` (`computedHash` beginning `2e9088a7333666d8c2833b8ff58bd51b955501c42b4c7244f72b4cbf22dafcc4`, shortened here to `2e9088a7333`)
- Effective: unknown
- What is wrong: nothing is shown to be wrong. The lock file records one hash for a skill folder of 41 files, and the algorithm that produced it is not documented in the repository. Seven plausible constructions over the folder (SKILL.md alone; sorted path plus content joined three ways; sorted content only; incremental update with each of three separators) were tried against the pinned tree and none matched, so the lock cannot be used as the integrity check PLAN.md 2.1 asks for.
- Evidence: the folder holds 41 files (`AGENTS.md`, `README.md`, `SKILL.md`, 38 rule files). The seven constructions gave five distinct digests, beginning `4012750a5ccb`, `1298ce943252`, `13521a6f0a41`, `2a852b89a7a9` and `f42d1f927082`, none equal to `2e9088a7333`. Replacement evidence used instead: the 35 rule files in this package are byte-identical to the publisher's default branch today (see the integrity result above). `AGENTS.md`, `README.md`, `SKILL.md` and three rule files (`_sections.md`, `_template.md`, `animation-derived-value.md`) belong to other packages; the three rule files were found identical to the publisher too while checking.
- How to reproduce or confirm: read the skills CLI's source (`vercel-labs/skills`) to learn how `computedHash` is formed, then recompute it; or reinstall the skill into a scratch folder and compare the whole tree.
- Impact: none now. The lock file's stated purpose is tamper detection, and it cannot be exercised without the algorithm; the byte comparison above is a point-in-time substitute and says nothing about the upstream history between the vendored version and today.
- Confidence: confirmed that the seven constructions fail; suspected that the hash is correct under the publisher's own algorithm.
- Suggested fix: direction only. Record the algorithm and a verify command in the docs.
- Live step implied: none.
- Fixed since the pinned commit: no. `skills-lock.json` is identical in `auditcur3`.
