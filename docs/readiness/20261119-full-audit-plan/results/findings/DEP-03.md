# DEP-03 findings: `skills-lock.json`

Package file: `skills-lock.json` (35 lines, blob `60d6e3e23a43`, recomputed
with `git hash-object` on disk and equal to `ledger.tsv`). Read from disk in
one range, 1-35. The file is the agent-skills lock written by the
`vercel-labs/skills` CLI, not an npm lockfile: `"version": 1` (line 2) and five
entries under `"skills"` (lines 3-34), each with `source`, `sourceType`,
`skillPath` and `computedHash`. The vendored skill folders it describes are
`.agents/skills/<name>/` (SKL-01 to SKL-04), exposed to Claude Code sessions
through the five `.claude/skills/<name>` symbolic links (LNK-01).

Lenses: PLAN.md §5.1 and the §2.1 `lockfile` row. Nothing live was touched and
no database was needed. Upstream repositories were read by public, read-only
`git clone --filter=blob:none` into the session scratchpad.

Working-copy note: `git status` in the audit worktree shows 2003 modified
files, but `git diff --stat` reports `0 insertions(+), 0 deletions(-)` over
1893 of them: these are file-mode changes (`old mode 100644` / `new mode
100755`), not content. Every hash below was computed on `git archive fe53628
.agents/skills` extracted to scratch, so it describes the pinned content.

## Mechanical results

The §2.1 lockfile row is written for npm. Its npm-specific checks have no
object here and are recorded as not applicable rather than as passed.

| Check                       | Command / method                                                                                               | Result                                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolved` host             | n/a                                                                                                            | No `resolved` field exists. The only provenance is `source` + `sourceType: "github"` + `skillPath`, with no commit, tag or ref (F-DEP-03-001)                                                                                                                                                                                                 |
| `integrity`                 | n/a; the analogue is `computedHash`                                                                            | Present on 5 of 5 entries, 64 hex characters each (sha256)                                                                                                                                                                                                                                                                                   |
| Hash algorithm reproduced   | Node script: sha256 over files sorted by relative path, feeding `relativePath` then content for each file       | The algorithm reproduces all five recorded values from some content (four from the vendored folders, the fifth from upstream, below), so it is the CLI's algorithm. Script kept at `scratchpad/dep03/hashdir.mjs`                                                                                                                             |
| Lock vs vendored folder     | same script on the pinned `.agents/skills/<name>`                                                              | `expo-native-ui` `bf0ba6a12f97` equal; `expo-ui` `47fe6f34daa6` equal; `find-skills` `913b9d37d0d5` equal; `frontend-design` `4eabc6618376` equal; `vercel-react-native-skills` recorded `2e9088a73336`, vendored `03b674ec40c1` **differ** (F-DEP-03-002)                                                                                     |
| Lock vs publisher           | each upstream path, every commit on its default branch, folder hash compared                                   | `expo-ui`: `expo/skills` `b2fdce7` (2026-07-07), 10 newer upstream commits on the path. `find-skills`: `vercel-labs/skills` `773fb2c` (2026-07-06), 0 newer. `frontend-design`: `anthropics/skills` `2235be7` (2026-06-09), 1 newer. `vercel-react-native-skills`: `vercel-labs/agent-skills` `485beb8` (2026-01-27), 0 newer. `expo-native-ui`: **no commit matches** (F-DEP-03-001) |
| Lock matches its manifest   | n/a                                                                                                            | There is no manifest; the lock is the only record. Every folder under `.agents/skills/` has an entry and every entry has a folder (5 and 5)                                                                                                                                                                                                  |
| Advisories (`npm audit`)    | n/a                                                                                                            | Skills are Markdown instructions plus one script; no advisory database covers them                                                                                                                                                                                                                                                           |
| Install scripts             | file listing                                                                                                   | The CLI runs nothing at install. One executable file is vendored: `.agents/skills/expo-ui/scripts/list-components.js` (193 lines), which an agent following that skill may be told to run. Its content is SKL-01's to read                                                                                                                  |
| Licences                    | SKILL.md front matter and upstream `LICENSE`                                                                   | `expo-native-ui`, `expo-ui`: `license: MIT` (expo/skills root `LICENSE`, MIT). `vercel-react-native-skills`: `license: MIT`. `find-skills`: no front-matter licence; `vercel-labs/skills` root `LICENSE` is MIT. `frontend-design`: "Complete terms in LICENSE.txt", Apache 2.0, vendored alongside                                      |
| End of life / typo names    | org and repo names compared with the publishers                                                                | `expo/skills`, `vercel-labs/skills`, `vercel-labs/agent-skills`, `anthropics/skills` are the publishers' own repositories (each cloned and its licence names the publisher: "650 Industries, Inc. (aka Expo)", "Vercel, Inc."). No lookalike names. End of life does not apply                                                              |
| Gate or owner for the lock  | `grep -rn skills-lock` over `*.md *.json *.yml *.mjs` outside `node_modules`; `grep agents docs/ownership.json` | Known positive first: the grep finds `skills-lock.json` itself (5 `computedHash` lines) and `AGENTS.md:14`. No workflow or script reads it. `docs/ownership.json` has 33 lines matching `supabase` and 0 matching `agents` or `skills` (F-DEP-03-003)                                                                                         |

## Findings

### F-DEP-03-001 The lock pins no upstream revision, and the vendored `expo-native-ui` matches no commit of its declared source

- Severity: low
- Aspect: dependencies, supply chain, truth of records
- Where: `skills-lock.json:4-9` (`"expo-native-ui"`, `"source": "expo/skills"`, `"skillPath": "plugins/expo/skills/expo-native-ui/SKILL.md"`, `"computedHash": "bf0ba6a12f97…"`); the same shape at lines 10-33 for the other four entries; vendored folder `.agents/skills/expo-native-ui/` (10 files)
- Effective: yes (the vendored folder is what Claude Code sessions load through `.claude/skills/expo-native-ui`, and this session's own skill list includes it)
- Fixed since the pinned commit: no. In the current tree (`50a2241`) `skills-lock.json` has the same blob `60d6e3e23a43`, and `git diff --stat fe53628 HEAD -- skills-lock.json .agents .claude/skills` is empty
- What is wrong: no entry records a commit, tag or ref, only a repository name and path. The hash says what was installed but not where it came from, so the vendored content cannot be reproduced from the publisher. For `expo-native-ui` this is not theoretical: the recorded hash equals the vendored folder, yet no commit on the default branch of `expo/skills` produces it. All 14 commits that touched `plugins/expo/skills/expo-native-ui` were hashed; none matches, and the closest (`b2fdce7`, 2026-07-07, the commit that created the path) still differs by 156 diff lines. Five vendored files (`references/controls.md`, `icons.md`, `media.md`, `visual-effects.md`, `webgpu-three.md`) have git blob IDs that `git log --all --find-object` finds in no commit of that clone. The differences are substantive, not formatting: upstream `references/controls.md` has a `## Stepper` section the vendored copy lacks, and vendored `references/icons.md` renders SF Symbols through `expo-image` (`source="sf:square.and.arrow.down"`) where upstream uses `SymbolView` from `expo-symbols`. One non-default upstream branch with a matching name, `@evanbacon/expo-image-sf-symbols`, was cloned and checked: it predates the path rename and does not match either.
- Evidence: script `scratchpad/dep03/hashdir.mjs` (sha256 over sorted relative path plus content). On the pinned folder it prints `bf0ba6a12f97…` (equal to line 8). Looped over `git log --format=%h -- plugins/expo/skills/expo-native-ui` in a clone of `expo/skills` it prints 14 other values and `NOMATCH`. Per-commit `diff -r … | grep -c '^[<>]'` gives 156 (`b2fdce7`) rising to 303 (`e577fe1`, 2026-11-24). The same method matches `expo-ui` (`b2fdce7`), `find-skills` (`773fb2c`), `frontend-design` (`2235be7`) and `vercel-react-native-skills` (`485beb8`), which shows the method can find a positive.
- How to reproduce or confirm: `git archive fe53628 .agents/skills | tar -x -C <scratch>`; `git clone --filter=blob:none --no-checkout https://github.com/expo/skills.git`; for each commit on the path, `git archive <c> plugins/expo/skills/expo-native-ui` and hash the folder with the script; compare with `skills-lock.json:8`.
- Impact: small today. These are third-party instructions that every agent session in this repository loads. Their reading as untrusted text belongs to SKL-01, and it is that reading, not this lock, that protects the repository. The lock cannot show that the vendored text is what the publisher published, and a reinstall from the lock (no ref) would fetch whatever the publisher's default branch holds that day: for `expo-ui` that is already 10 commits newer than what is vendored.
- Confidence: confirmed that no default-branch commit matches and that the lock carries no revision. Where the content came from is unknown: an unmerged upstream branch or pull request, a registry-built copy, or a local edit before the lock was written. The vendoring commit's message (`0abfcdd`, below) does not say. The other 72 upstream branches were not fetched one by one; doing that, or asking whoever ran the install, would settle it.
- Suggested fix: record the upstream commit for each skill beside the lock (in the vendoring PR or a short README under `.agents/`), and either re-vendor `expo-native-ui` from a commit that can be named or record that it is locally modified.
- Live step implied: none.

### F-DEP-03-002 The recorded hash for `vercel-react-native-skills` does not match the committed folder, because upstream `metadata.json` was left out of the commit

- Severity: low
- Aspect: dependencies, truth of records
- Where: `skills-lock.json:28-33` (`"computedHash": "2e9088a7333666…"`); `.agents/skills/vercel-react-native-skills/` (41 files, no `metadata.json`)
- Effective: yes
- Fixed since the pinned commit: no. Current tree `50a2241`: lock blob unchanged, folder unchanged (empty diff, as above)
- What is wrong: the lock describes a 42-file folder and the repository holds 41 of those files. The vendored folder hashes to `03b674ec40c1…`. Upstream `vercel-labs/agent-skills` at `485beb8` (2026-01-27, the newest commit on `skills/react-native-skills`) hashes to `2e9088a73336…` with all 42 files, equal to line 32. Without `metadata.json` it hashes to `03b674ec40c1…`, equal to the vendored folder. So the 41 vendored files are byte-identical to upstream `485beb8`, and the only gap is `metadata.json`. The omission was not a gitignore rule: `git check-ignore -v .agents/skills/vercel-react-native-skills/metadata.json` prints nothing, and `.gitignore` at the vendoring commit has no `metadata`, `*.json` or `agents` pattern. The upstream file is harmless descriptive JSON (version, organization, abstract, eight reference URLs).
- Evidence: `node hashdir.mjs <folder>` → `03b674ec40c1… 41`; `node hashdir.mjs <upstream 485beb8 folder>` → `2e9088a73336… 42`; the same with `metadata.json` excluded → `03b674ec40c1… 41`. `git ls-tree -r --name-only 0abfcdd .agents/skills/vercel-react-native-skills | wc -l` → 41.
- How to reproduce or confirm: as in F-DEP-03-001, on `vercel-labs/agent-skills` at `485beb8`, with and without `metadata.json`.
- Impact: none at run time; agents do not read `metadata.json`. The lock does not describe the tree, so any drift check (`skills` CLI update or verify commands, or a future CI check) reports this skill as changed when it is not. That trains a reader to ignore the one signal that would show a real local edit.
- Confidence: confirmed.
- Suggested fix: commit upstream `metadata.json` from `485beb8`, or recompute the lock entry from the committed folder.
- Live step implied: none.

### F-DEP-03-003 Nothing checks the lock against the tree, no document owns it, and it arrived inside an unrelated pull request

- Severity: info
- Aspect: change control, dependencies, documentation
- Where: `skills-lock.json:1-35`; commit `0abfcdd` (#368, "Bulk import for branch trading hours and delivery areas", 2026-09-13), which added `skills-lock.json`, all of `.agents/skills/` and the five `.claude/skills/*` links among 1023 changed files; `AGENTS.md:14`
- Effective: yes
- Fixed since the pinned commit: no. In the current tree `grep -rn skills-lock` still finds only `AGENTS.md:14`, and `docs/ownership.json` still has no `agents` or `skills` entry
- What is wrong: the only reference to the lock anywhere outside the audit plan is `AGENTS.md:14`, "`.agents/skills/vercel-react-native-skills/AGENTS.md` is a vendored third-party guide (installed through `skills-lock.json`), not repository policy." No workflow, script or `docs/ownership.json` rule covers `skills-lock.json`, `.agents/` or `.claude/skills/`. The two defects above went unnoticed for that reason. `git log fe53628 -- .agents/skills skills-lock.json` shows one commit, the #368 bulk import, whose message does not mention skills (`git show -s 0abfcdd | grep -i skill` is empty). Content that is loaded into every agent session was therefore added without being named in the change that added it. That is the CLAUDE.md §15 lesson: a description that does not match the diff.
- Evidence: the greps in the table above, each with its known positive; `git show --stat 0abfcdd`.
- How to reproduce or confirm: `git log --format='%h %s' fe53628 -- skills-lock.json .agents/skills`; `grep -n 'agents\|skills' docs/ownership.json`.
- Impact: none directly. It is the reason F-DEP-03-001 and -002 exist and why a future change to agent instructions could pass unreviewed.
- Confidence: confirmed.
- Suggested fix: add a small check, either in `change-control.yml` or as a script that recomputes each `computedHash` and fails on mismatch, plus an ownership rule pointing `.agents/**` and `skills-lock.json` at a document that says which skills are vendored, from which commit, and why.
- Live step implied: none. Making a new check required would be a GitHub ruleset change, an owner decision under CLAUDE.md §12.

## Not verified

- The origin of the `expo-native-ui` content (F-DEP-03-001): only the default branch and one named branch of `expo/skills` were examined.
- Whether the `skills` CLI checks `computedHash` on restore or only records it. Its source was not read, so the lock's protective value on reinstall is unknown.
- The reproduced hash algorithm is inferred from matches, not read from the CLI source. It reproduces all five recorded values, so it is very likely the CLI's own.
