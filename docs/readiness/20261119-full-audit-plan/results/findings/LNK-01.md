# LNK-01 findings: symbolic links

Package files: the five tracked symbolic links under `.claude/skills/` listed
under `## LNK-01` in `PACKAGES.md`. The package has no code units (`units.tsv`
holds no LNK-01 row), so no units file is written.

Method, per PLAN.md §2.1 row `link` and the §5.1 lenses:

- **Every tracked link enumerated.** `git ls-files -s | awk '$1=="120000"'`
  in the pinned worktree and `git ls-tree -r fe53628` both list exactly these
  five, and nothing else in the tree has mode `120000`. `find .agents .claude
-type l` on disk finds the same five and no others.
- **Targets recorded.** Each link holds a relative target
  `../../.agents/skills/<same name>`; none is absolute.

  | Link                                        | Target                                            |
  | ------------------------------------------- | ------------------------------------------------- |
  | `.claude/skills/expo-native-ui`             | `../../.agents/skills/expo-native-ui`             |
  | `.claude/skills/expo-ui`                    | `../../.agents/skills/expo-ui`                    |
  | `.claude/skills/find-skills`                | `../../.agents/skills/find-skills`                |
  | `.claude/skills/frontend-design`            | `../../.agents/skills/frontend-design`            |
  | `.claude/skills/vercel-react-native-skills` | `../../.agents/skills/vercel-react-native-skills` |

- **Ledger blob.** `printf '%s' "$(readlink <link>)" | git hash-object --stdin`
  equals the `ledger.tsv` blob for all five (for example `99c502d1cc4c` for
  `expo-native-ui`), so the ledger describes these exact target strings.
- **Stays inside the repository.** `realpath <link>` resolves under the
  worktree root for all five. The containment test was first proven on a
  known positive: a scratch link `a/esc -> ../../../..` was reported
  `OUTSIDE` and a scratch link `a/in -> ../b` `inside`.
- **Targets are real and tracked.** Each target is a directory. Tracked file
  counts equal on-disk file counts: `expo-native-ui` 10/10, `expo-ui` 7/7,
  `find-skills` 1/1, `frontend-design` 2/2, `vercel-react-native-skills`
  41/41. None of the targets contains a further link, so there is no chain or
  loop. The target contents are the `SKL-*` packages and were not audited here.
- **Consistency with `skills-lock.json`.** The lock file names exactly these
  five skills, one entry each, so there is no link without a lock entry and no
  lock entry without a link.
- **Effective.** The links are what make the five vendored skills appear as
  project skills to Claude Code; this audit session's own skill list includes
  all five names, which shows they resolve on a Linux checkout.
- **Who else follows them.** `supabase/functions/_shared/legacyKeyGuard.test.ts`
  walks the repository root with `statSync` (which follows links) and does not
  skip `.claude`, so it scans the skill files twice, once under each path.
  Harmless today; recorded in `results/notes/xref/LNK-01.md`.
- **Current tree.** At `50a2241` the same five links exist with identical blobs
  and targets, and `git diff --quiet fe53628 50a2241 -- .claude/skills
.agents/skills skills-lock.json` exits 0 (no change). The same command on
  `CLAUDE.md src` exits 1, so it can detect a change.

Worktree observation, not a repository finding: in the pinned worktree
`git status` reports about 1,890 tracked files with a mode-only change
(`100644` to `100755`, zero content lines changed), including the files under
`.agents/skills/`. The five links themselves are unaffected, and the
verifier hashes content, not mode.

### F-LNK-01-001 The project skills depend on symlink support and silently disappear on a checkout without it

- Severity: info
- Aspect: correctness, portability
- Where: `.claude/skills/expo-native-ui`, `.claude/skills/expo-ui`, `.claude/skills/find-skills`, `.claude/skills/frontend-design`, `.claude/skills/vercel-react-native-skills` (all mode `120000`)
- Effective: yes
- Fixed since the pinned commit: no (same five links with the same blobs at `50a2241`, `.claude/skills/*`)
- What is wrong: The five skills are exposed to Claude Code only through tracked symbolic links. A Git checkout with `core.symlinks=false`, which is Git for Windows' usual default without Developer Mode, writes each link as a small plain file whose content is the target path. `.claude/skills/<name>` is then a file rather than a directory with a `SKILL.md`, so those skills do not load, with no error. The repository expects Windows contributors (`.gitattributes` opens with "The repository has core.autocrlf=true on Windows checkouts"), and nothing in the tree checks that the links resolve.
- Evidence: `git ls-files -s` shows `120000 99c502d1cc4c… .claude/skills/expo-native-ui` (and four more); `readlink .claude/skills/expo-native-ui` prints `../../.agents/skills/expo-native-ui`. `git grep -e '\.claude/skills' -e 'core.symlinks' fe53628` finds no check or document for the links; the same search finds the known positive `AGENTS.md:14` for `.agents/skills`.
- How to reproduce or confirm: in a scratch clone run `git -c core.symlinks=false checkout -- .claude/skills` (or clone with `-c core.symlinks=false`) and observe `file .claude/skills/expo-ui` reports ASCII text containing `../../.agents/skills/expo-ui`.
- Impact: Only agent sessions on such a checkout lose the five third-party skills. No product, data or security effect; cloud and Linux sessions are unaffected.
- Confidence: confirmed for the mechanism: a scratch clone checked out with `-c core.symlinks=false` gave `.claude/skills/expo-ui: ASCII text, with no line terminators` containing `../../.agents/skills/expo-ui`. Likely for real Windows contributors, since whether any of them has symlinks off is not visible from the tree.
- Suggested fix: Either accept and document that the skills need symlink support, or have the skills installer copy into `.claude/skills/` instead of linking.
- Live step implied: none.
