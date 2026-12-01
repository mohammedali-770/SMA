# SKL-02 findings: vendored skill `frontend-design`

Package files: `.agents/skills/frontend-design/LICENSE.txt` (177 lines) and
`.agents/skills/frontend-design/SKILL.md` (55 lines). Both were read in full
from line 1 to the last line. Blobs recomputed with `git hash-object` on disk
and equal to `ledger.tsv`. The package has no code units (`units.tsv` holds no
SKL-02 row), so the units file holds only its header.

Method, per PLAN.md §2.1 row `skill`:

- **Read as untrusted instructions.** Neither file tells an agent to
  exfiltrate, weaken a control, run a command or fetch remote code. A scan for
  `http`, `curl`, `wget`, `npx`, `npm`, `bash`, `exec`, `eval`, `fetch`,
  `secret`, `token`, `password`, `ignore previous`, `send`, `upload`, `base64`,
  `.env` and `rm -` hit only the words "execution", "executing" and "token
  system" in `SKILL.md` (lines 25 and 33) and the licence link at
  `LICENSE.txt:4`. The term list was first run on a known positive: it hits
  `.agents/skills/find-skills/SKILL.md`, which contains `npx` and URLs.
- **Hidden characters.** A scan for Unicode categories Cf, Cc, Co and Cn, and
  for any non-ASCII character, found only five en and em dashes in `SKILL.md`
  and nothing in `LICENSE.txt`. No bidi controls, zero-width characters or
  carriage returns.
- **Lock comparison.** `skills-lock.json:22-27` records `computedHash`
  `4eabc6618376 (first 12 characters)` for this
  skill. Recomputed as sha256 over the sorted files of the folder, each
  contributing its relative path then its bytes: the result is the same value.
  The same method also reproduced the recorded hash for `find-skills`
  (`913b9d37d0d5`). It did NOT reproduce the hashes for `expo-ui`,
  `expo-native-ui` or `vercel-react-native-skills` (computed `42d49dec9506`,
  `525869db631e`, `1298ce943252` against recorded `47fe6f34daa6`,
  `bf0ba6a12f97`, `2e9088a7333`). Those three folders have subdirectories, so
  the real hashing rule for nested files may differ from the one tried here.
  That is unknown, and belongs to the packages that own those skills.
- **Upstream comparison.** `SKILL.md` was compared with
  `anthropics/skills` `main` (public raw file, read only). `LICENSE.txt` is
  byte-identical. `SKILL.md` is not: see F-SKL-02-001.
- **Current tree.** Both blobs are identical at 50a2241 (`git ls-files -s`
  gives the same two blobs; `diff` is empty).

### F-SKL-02-001 Vendored skill has no recorded upstream revision and is an older text than upstream today

- Severity: low
- Aspect: supply chain, provenance, stale vendored content
- Where: `skills-lock.json:22-27` (entry `frontend-design`); `.agents/skills/frontend-design/SKILL.md:1-55`
- Effective: yes
- What is wrong: The lock records only a folder content hash and a `skillPath`. It carries no upstream commit, tag or fetch date. The hash proves the local files are what the lock says, not that they are what the publisher ever shipped. Compared with the publisher's `main` fetched today, `SKILL.md` differs in 20 hunks (8,260 bytes here against 9,390 upstream). The vendored text is an earlier revision: for example line 11 here reads "Ground it in the subject", upstream "Ground your designs in the subject matter"; line 31 lists three default looks, upstream lists five.
- Evidence: `skills-lock.json:22-27` shows `"source": "anthropics/skills"`, `"skillPath": "skills/frontend-design/SKILL.md"`, `"computedHash": "4eabc6618376..."` and no revision field. `git hash-object` of the vendored `SKILL.md` gives `decdff43d059`; the upstream file fetched from `raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md` is 9,390 bytes and `diff` against the vendored file reports changes from line 9 to line 59. The folder hash reproduces from the local files (`4eabc6618376`), so the lock is internally consistent.
- How to reproduce or confirm: hash the folder as sha256 over `LICENSE.txt` then `SKILL.md`, each as relative name then bytes, and compare with the lock; fetch the upstream file and `diff` it with the vendored one. Local read-only commands only.
- Impact: Low. Nobody can tell which upstream revision was vendored, so a reviewer cannot confirm the text is unmodified publisher content, and a future update cannot be reviewed as a diff against a known base. The text read here is benign, so nothing harmful follows today.
- Confidence: confirmed for the difference and the missing revision field. Which upstream commit matches is unknown: the public commit history for the path could not be read in this session (the API returned 403), so whether the vendored file equals some earlier upstream revision exactly is unverified.
- Suggested fix: Record the upstream commit in the lock or in a short vendoring note, and review each refresh as a diff against it.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `.agents/skills/frontend-design/SKILL.md:1-55` and `skills-lock.json:22-27` are unchanged.

### F-SKL-02-002 The skill invites an agent to invent a visual identity, in a repository whose design tokens are generated and checked, and no repository document says which wins

- Severity: info
- Aspect: agent instructions, documentation consistency
- Where: `.agents/skills/frontend-design/SKILL.md:9,33`; `.claude/skills/frontend-design` (symlink to the skill); `AGENTS.md:14`; `package.json:26`
- Effective: yes
- What is wrong: `SKILL.md:9` tells the agent to "make deliberate, opinionated choices about palette, typography, and layout" and to "take one real aesthetic risk"; `SKILL.md:33` has it define its own palette of "4-6 named hex values" and typefaces. The repository has a generated design-system source with a hygiene gate (`package.json:26`: `design-system:check` runs `sync-design-system.mjs --check` and `check-design-system-hygiene.mjs`). The skill is auto-discoverable through the `.claude/skills/frontend-design` symlink. `AGENTS.md:14` says only the `vercel-react-native-skills` guide is "a vendored third-party guide ... not repository policy"; the other four vendored skills, this one included, are not covered by that sentence, and nothing in `CLAUDE.md` or `AGENTS.md` says the repository's tokens take precedence over this skill.
- Evidence: `grep` for `frontend-design` over tracked `.md`, `.json` and `.yml` files finds only the skill file itself and `skills-lock.json`, so no document mentions it. The same search finds `skills-lock.json` and `SKILL.md` when run for the term, so it can return positives.
- How to reproduce or confirm: `grep -rn frontend-design --include=*.md --include=*.json --include=*.yml .` outside `node_modules`. Whether an agent would actually depart from the tokens is untested: this audit did not run a design task.
- Impact: Very small. A session asked to build UI could follow the skill's "distinctive identity" direction and propose colours or fonts that the design-system gate would then reject, costing a review round. It cannot reach production without the CI gate and owner approval.
- Confidence: suspected; running a UI task with and without the skill would settle it.
- Suggested fix: Extend the `AGENTS.md` non-policy sentence to all vendored skills, and add one line stating that the repository's design tokens take precedence over any skill's aesthetic guidance.
- Live step implied: none.
- Fixed since the pinned commit: no. `AGENTS.md` is byte-identical at 50a2241 (`diff` empty), and the skill and symlink are unchanged.
