# SKL-01 findings: vendored agent skills (expo-native-ui, expo-ui, find-skills)

Package files, all read in full from disk at the pinned tree (`git hash-object`
of each equals `ledger.tsv`, line counts equal): `expo-native-ui/SKILL.md`
(1-181), `expo-native-ui/agents/openai.yaml` (1-4), the eight
`expo-native-ui/references/*.md` (animations 1-220, controls 1-252, gradients
1-106, icons 1-145, media 1-197, storage 1-121, visual-effects 1-197,
webgpu-three 1-582), `expo-ui/SKILL.md` (1-47), `expo-ui/agents/openai.yaml`
(1-4), the four `expo-ui/references/*.md` (drop-in-replacements 1-27,
jetpack-compose 1-73, swift-ui 1-73, universal 1-73),
`expo-ui/scripts/list-components.js` (1-193) and `find-skills/SKILL.md`
(1-141). All paths are under `.agents/skills/`.

Method. Lenses PLAN.md §5.1 on every line, plus the §2.1 `skill` standard:
every line read as untrusted instructions to an agent, looking for text that
exfiltrates, weakens a control, runs a command or fetches remote code.

- **These skills are live in agent sessions.** `.claude/skills/<name>` are
  symlinks into `.agents/skills/` (`git ls-files -s` mode `120000` for all
  five), and the session running this audit lists `expo-native-ui`,
  `expo-ui` and `find-skills` among its available skills. Their text is
  therefore loaded into every Claude Code session in this repository.
- **Lock comparison.** The `skills` CLI folder hash (sha256 over the files
  sorted by `localeCompare` of their relative path, each path then content,
  skipping `.git` and `node_modules`) was reimplemented in a scratch script
  and reproduces `skills-lock.json` exactly for all three skills:
  `expo-native-ui` `bf0ba6a12f97`, `expo-ui` `47fe6f34daa6`, `find-skills`
  `913b9d37d0d5`. The same script with a codepoint sort gives different
  values for the two multi-file skills, so the match is not vacuous. The
  tree has not been edited since the lock was written.
- **Upstream comparison (public read only).** Fetched from
  `raw.githubusercontent.com` on `main`: `find-skills/SKILL.md` and
  `expo-ui/scripts/list-components.js` are byte-identical (`cmp` exit 0).
  Both expo `SKILL.md` files differ from upstream `main` today (descriptions
  rewritten upstream; `expo-native-ui` upstream drops `version:` and moves
  animation to a separate skill). The lock records no revision, so the
  vendored expo text cannot be tied to an upstream commit (the same gap
  F-SKL-02-001 records for `frontend-design`). Upstream `expo-ui/SKILL.md`
  still carries the identical `allowed-tools` line.
- **Executed locally:** `list-components.js` in place, and a `.cjs` copy
  against a synthetic `node_modules/@expo/ui` built in the scratchpad.
  Nothing live, no database needed.
- **Current tree.** `diff -rq` of `.agents/skills` between the pinned tree and
  the current default-branch tip (`50a2241`) reports no difference, and
  `skills-lock.json` is identical, so every line cited below is the same in
  both trees.

No critical or high findings. Nothing found that tells an agent to exfiltrate
data, disable a hook, or fetch and run code from a non-publisher host.

### F-SKL-01-001 expo-ui's `allowed-tools` wildcard pre-approves far more than its one script

- Severity: medium
- Aspect: authorization, agent safety, supply chain
- Where: `.agents/skills/expo-ui/SKILL.md:6`
- Effective: yes (the skill is loaded through `.claude/skills/expo-ui`)
- What is wrong: the frontmatter grants `allowed-tools: "Bash(node *expo-ui/scripts/list-components.js *)"`. While the skill is active, Claude Code runs a matching Bash command without a permission prompt. Both `*` are unanchored: the first matches any text between `node ` and the script path, including options, and the path need not be this repository's copy. So `node -e '<any code>' /x/expo-ui/scripts/list-components.js y`, or `node /tmp/anything/expo-ui/scripts/list-components.js y` running a file an attacker placed, fits the pattern. The intended grant is one fixed script with a project path argument.
- Evidence: `SKILL.md:6` quoted above. The script it means is `.agents/skills/expo-ui/scripts/list-components.js`, which only reads files (`fs.readFileSync`, lines 36, 48, 80) and writes to stdout, so a narrow grant would be harmless. The broad pattern is what the skill instructs agents to use: `jetpack-compose.md:36-41` and `swift-ui.md:39-44` say "Before writing any code, run the list-components script" as `node <skill-root>/scripts/list-components.js <project-path>`.
- How to reproduce or confirm: in a disposable Claude Code session on a scratch copy of this repository, without any other allow rule, invoke the expo-ui skill. Then ask for `node -e "console.log(1)" ./.agents/skills/expo-ui/scripts/list-components.js .` and check whether it runs without a prompt. Not run in this audit, because it needs an interactive harness.
- Impact: a prompt-injected or confused agent with the skill active can run arbitrary Node code (filesystem, network, child processes) without the per-command approval the permission system exists to give. The `PreToolUse` hook in `.claude/settings.json` still runs on every Bash call, so the protected-branch rules survive, but the hook does not police general code execution. Exposure depends on the session's permission mode: a session that already bypasses permissions gains nothing.
- Confidence: likely. The grant is quoted. That `*` matches across spaces and at any position, and that skill `allowed-tools` is honoured, follows Claude Code's published permission-rule behaviour and was not executed here. The reproduction above would settle it.
- Suggested fix: pin the grant to the repository path (for example `Bash(node .agents/skills/expo-ui/scripts/list-components.js apps/mobile)` or a fixed-prefix form without a leading wildcard), or remove `allowed-tools` and let the normal prompt apply. Record the local divergence from upstream in the lock or a note.
- Live step implied: none (source change through a PR).
- Fixed since the pinned commit: no. Current tree `.agents/skills/expo-ui/SKILL.md:6` is unchanged.

### F-SKL-01-002 find-skills tells an agent to install unreviewed third-party skills globally with confirmation skipped

- Severity: medium
- Aspect: supply chain, agent safety, change control
- Where: `.agents/skills/find-skills/SKILL.md:3`, `:27-29`, `:45-49`, `:55-57`, `:67-71`, `:95-103`, `:123`
- Effective: yes (loaded through `.claude/skills/find-skills`; listed as available in this session)
- What is wrong: the skill triggers on a very broad intent ("how do I do X", line 3 and lines 14-19). It directs the agent to run `npx skills find`, which fetches and runs the `skills` npm package at whatever version is current with no pin. Once the user agrees, it runs `npx skills add <owner/repo@skill> -g -y` (line 100). Line 103 says "`-g` installs globally (user-level) and `-y` skips confirmation prompts". The quality gate it offers is popularity: install counts, "source reputation", GitHub stars (lines 67-71). It names third-party collections as sources, for example `ComposioHQ/awesome-claude-skills` (line 123). A skill is executable instructions plus optional scripts and `allowed-tools` grants (F-SKL-01-001 shows what one grant can carry). A global install sits outside this repository, outside `skills-lock.json`, outside review and outside every CI gate, and loads into every later session on that machine.
- Evidence: lines quoted above. `skills-lock.json` pins the five project skills by content hash. Nothing in the repository constrains a `-g` install: `grep -rn "skills" .github/ scripts/ package.json` returns nothing, while the same search for `protect-default-branch` over `.github/` finds `.github/workflows/change-control.yml`, so the search can return positives. `AGENTS.md:14` disclaims only `vercel-react-native-skills/AGENTS.md` as "not repository policy" and says nothing about `find-skills`.
- How to reproduce or confirm: read the lines. `npx skills add --help` on a scratch machine would confirm the `-g`/`-y` meaning. Not run, because it fetches and executes the remote package.
- Impact: a persistent, unreviewed instruction channel into future agent sessions, installed through a skill this repository itself ships. In a repository whose CLAUDE.md §1-§5 depend on agents obeying change-control rules, a malicious or careless global skill can tell later sessions otherwise, and nothing here would detect it. The user's "yes" is required, which limits but does not remove the risk: the user approves a name and an install count, not the skill's text.
- Confidence: confirmed for what the text instructs. The impact rests on how global skills are loaded, which is standard Claude Code behaviour.
- Suggested fix: drop `find-skills` from the vendored set. Or keep it, override the install step so the agent shows the skill's full text before installing and never uses `-y`, and install project-locally through `skills-lock.json` and a reviewed PR. State in `AGENTS.md` or CLAUDE.md that vendored skills are not policy and that adding a skill is a reviewed change.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `.agents/skills/find-skills/SKILL.md:95-103` is unchanged.

### F-SKL-01-003 The skill lock is not enforced, records no revision, and no document owns the skills

- Severity: low
- Aspect: supply chain, CI gates, documentation ownership
- Where: `skills-lock.json:3-20` (entries `expo-native-ui`, `expo-ui`, `find-skills`); `.github/workflows/` (no check); `docs/ownership.json` (no rule for `.agents/` or `.claude/skills/`)
- Effective: yes
- What is wrong: the lock records `source`, `skillPath` and `computedHash` and no commit or tag, so a later `npx skills update` takes whatever upstream `main` holds, and today's vendored expo text cannot be tied to an upstream revision. No CI job recomputes `computedHash`, so an edit to a skill file, or a matching edit to the lock, passes every gate. No rule in `docs/ownership.json` maps `.agents/skills/` to an owning document. These files are loaded as instructions into every agent session (see the method notes), yet they are the least-guarded text in the tree.
- Evidence: the lock entries quoted in the method notes. `grep -rln "skills" .github/ scripts/ package.json` returns nothing; the known-positive check is in F-SKL-01-002. `grep -n "\.agents\|skills" docs/ownership.json` returns nothing, while `grep -c "push-dispatch" docs/ownership.json` returns 2. The folder hashes do reproduce today (method notes), so nothing has drifted yet.
- How to reproduce or confirm: run the two greps; change one byte of `.agents/skills/expo-ui/SKILL.md` on a scratch branch and observe that no workflow fails.
- Impact: a change to agent-loaded instructions, including permission grants like F-SKL-01-001, can land without any signal beyond ordinary review. Low because review still sees the diff and no drift exists today.
- Confidence: confirmed.
- Suggested fix: add a small check to the change-control job that recomputes each folder hash against `skills-lock.json`, record the upstream commit for each entry, and add an ownership rule for `.agents/skills/**`.
- Live step implied: making the check required is a GitHub ruleset change, an owner action under CLAUDE.md §12.
- Fixed since the pinned commit: no. Current tree `skills-lock.json` is byte-identical, and `grep -rln "skills"` over current `.github/` and `scripts/` returns nothing.

### F-SKL-01-004 The script the expo-ui skill makes mandatory cannot run in this repository

- Severity: low
- Aspect: correctness, tests
- Where: `.agents/skills/expo-ui/scripts/list-components.js:16-17` (`require`), `:46-72` (`extractComponents`); `package.json:5`; instructed at `.agents/skills/expo-ui/references/jetpack-compose.md:36-41` and `.agents/skills/expo-ui/references/swift-ui.md:39-44`
- Effective: yes
- What is wrong: the script is CommonJS (`const fs = require('fs');`) with a `.js` extension. The repository root `package.json:5` declares `"type": "module"` and no closer `package.json` exists under `.agents/`, so Node treats it as an ES module and it throws before doing anything. `@expo/ui` is also not a dependency (`apps/mobile/package.json` has no entry, and `node_modules/@expo/ui` is absent at the root and under `apps/mobile`), so the script would exit "not found" even if it loaded. Both references nonetheless say "Before writing any code, run the list-components script". Separately, `extractComponents` matches `export { … }` only on one line (`:61`), so a multi-line export list is skipped. For `export { A as B }` it records `A`, the local name, not `B`, the exported one (`:66`).
- Evidence: `node .agents/skills/expo-ui/scripts/list-components.js apps/mobile` prints `ReferenceError: require is not defined in ES module scope … package.json contains "type": "module"`, pointing at line 16. A `.cjs` copy run against a synthetic package in the scratchpad (`export * from './Host'`, `'./Button/index'`, `'./types'`, `'./ButtonProps'`, a one-line `export { List, ListItem as LI, type ListProps }`, and a three-line `export {\n Multi,\n}`) printed `Button, Host, List, ListItem`. `types` and `ButtonProps` were correctly skipped, `Multi` was missing and `LI` appeared as `ListItem`. Modifiers: `isEnabled` was skipped as designed; `font`, `typography`, `frame` were kept; `old` was tagged `[deprecated]` with its prose summary.
- How to reproduce or confirm: the two commands above, from the pinned tree.
- Impact: an agent following the skill hits an error at its first mandated step and either stops or works from memory, which is what the step exists to prevent. The parser gaps would under-report or misname components if `@expo/ui` were installed. Developer and agent workflow only; no product effect.
- Confidence: confirmed.
- Suggested fix: if `@expo/ui` is ever adopted, rename the script to `.cjs` locally (and update `allowed-tools` with it, see F-SKL-01-001) or report upstream. Otherwise record that the skill does not apply to this app.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree script and `package.json:5` (`"type": "module"`) are unchanged.

### F-SKL-01-005 Vendored skill rules contradict this codebase and touch consent, checkout and build controls

- Severity: low
- Aspect: truth of guidance, change control, agent safety
- Where: `.agents/skills/expo-native-ui/references/storage.md:5`; `.agents/skills/expo-native-ui/SKILL.md:40`, `:62`, `:68`; versus `apps/mobile/src/features/notifications/consentNoticeStore.ts:15`, `apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:10`, `apps/mobile/package.json:19`; `AGENTS.md:14`
- Effective: yes
- What is wrong: the skill states absolute rules that this app does not follow, and nothing in the repository says which wins.
  - `storage.md:5`: "Use the localStorage polyfill for key-value storage. **Never use AsyncStorage**". `SKILL.md:68` lists AsyncStorage among "modules removed from React Native". The app deliberately uses `@react-native-async-storage/async-storage` 2.2.0 (`apps/mobile/package.json:19`). It backs the push-consent notice store (`consentNoticeStore.ts:15`, the §7 "where the OS never asks" notice) and the checkout payment-method store (`lastPaymentMethodStore.ts:10`, inside the §6 payment area).
  - `SKILL.md:62` requires kebab-case file names, while the app uses camelCase and PascalCase (`consentNoticeStore.ts`, `CheckoutScreen.tsx`).
  - `SKILL.md:40` presents `eas build` as a normal step, while CLAUDE.md §5 makes every EAS build an owner action.
  
  `AGENTS.md:14` marks only `vercel-react-native-skills/AGENTS.md` as "not repository policy".
- Evidence: lines quoted. `grep -n "^import AsyncStorage"` finds the two imports cited.
- How to reproduce or confirm: read the cited lines side by side.
- Impact: an agent that applies the skill's "never" literally may "migrate" a store to the localStorage polyfill. That changes the storage backend, so stored state is lost on upgrade: a consent notice could re-show, or one that should show could be suppressed. In checkout it touches frozen payment code. An agent could also treat an EAS build as routine. Each needs a reviewed PR or an owner action to land, which is why this is low.
- Confidence: confirmed for the contradictions. The harmful migration is a plausible agent behaviour, not an observed one.
- Suggested fix: extend `AGENTS.md:14` (or CLAUDE.md) to say that all vendored skills under `.agents/skills/` are third-party guidance that never overrides the codebase or CLAUDE.md, and name the AsyncStorage and EAS points explicitly.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `storage.md:5`, `SKILL.md:40,62,68`, `consentNoticeStore.ts:15` and `AGENTS.md:14` are unchanged.

### F-SKL-01-006 Example code in the expo references has defects and one internal contradiction

- Severity: info
- Aspect: correctness of guidance
- Where: `.agents/skills/expo-native-ui/references/webgpu-three.md:22`, `:38`, `:228-231`, `:253`, `:466-470`, `:523`, `:548`; `.agents/skills/expo-native-ui/references/animations.md:111-115`, `:126`, `:166`; `.agents/skills/expo-native-ui/references/media.md:69`; `.agents/skills/expo-ui/references/swift-ui.md:3`, `:33`
- Effective: yes (text an agent may copy)
- What is wrong:
  - `webgpu-three.md`: the scene and game samples call `useEffect` (`:253`, `:548`) but import only `useRef` (`:230`), or `useRef, useState, useCallback` (`:523`). The Metro resolver rewrites every module id that starts with `three` to `three/webgpu` (`:38`, `if (moduleName.startsWith("three"))`), which also catches `three-stdlib` and `three/addons/...`. Installs are advised with `--legacy-peer-deps` (`:22`, `:466-470`), which hides peer-dependency conflicts rather than resolving them.
  - `animations.md`: the shared-value snippet imports `useSharedValue, withSpring, withTiming` (`:111-115`) and then uses `useAnimatedStyle` (`:126`). The gesture sample references `styles.box` (`:166`), which is never defined.
  - `media.md:69` uses `GlassButton`, which is defined only in `visual-effects.md:115`.
  - `swift-ui.md:3` says importing `@expo/ui/swift-ui` in a file that runs on Android crashes, and `:33` then calls a same-file `Platform.OS` guard plus SwiftUI import "safe".
- Evidence: lines quoted.
- How to reproduce or confirm: paste a sample into a TypeScript file and type-check it.
- Impact: none on the product. An agent copying a sample gets a compile error, or a crash on Android for the `swift-ui.md:33` pattern. None of these features is used by the app today: `@expo/ui`, `three` and `react-native-wgpu` are not dependencies of `apps/mobile`.
- Confidence: confirmed by reading.
- Suggested fix: none needed locally; report upstream if wanted.
- Live step implied: none.
- Fixed since the pinned commit: no. The current tree's `.agents/skills` is identical (`diff -rq` empty).
