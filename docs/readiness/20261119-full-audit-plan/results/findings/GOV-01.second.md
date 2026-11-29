# GOV-01 second read: findings

Package GOV-01 (the guard hook and its settings). Second, independent read of
`.claude/hooks/protect-default-branch.sh` (1036 lines),
`.claude/hooks/protect-default-branch.test.sh` (253),
`.claude/hooks/test-protect-default-branch.sh` (315) and
`.claude/settings.json` (16), against PLAN.md 5.1 and 5.7. Pinned commit
`fe53628`. All four files are byte-identical in the current tree
(`auditcur3`, `50a2241`; `cmp` reports no difference), so every path:line below is
also the current path:line and every finding is "Effective: yes" and "Fixed
since the pinned commit: no". I did not open anything under `results/` except my
own two files.

Method. Every line of the four files was read from 1 to the last. The hook was
then run (never against the real repository) with a hand-built PreToolUse JSON
payload against two throwaway clones in the scratchpad (one on the protected
branch, one on a feature branch) whose "origin" is a local bare repository, so
"allowed" decisions could be followed through to their real effect without
touching anything live. Both repository test suites were also run against an
instrumented copy of the hook to measure which `deny` call sites they reach.
Decisions below are the hook's own output. "ALLOW" means exit 0 and no output.

Control that limits impact, stated once. CLAUDE.md section 12 records a GitHub
ruleset on the default branch (pull request required, deletion and
non-fast-forward blocked, no bypass actors), read live on 2026-08-25. I did not re-read it (nothing live is
allowed in this audit). That ruleset is the only barrier behind the hook for the
default branch, and per the same section no ruleset covers any other ref,
including `main`. The hook is the only technical control for local commits on a
protected branch and for the reserved `main` name.

### F-GOV-01-S001 A branch switch and its commit or push in one Bash call bypass the protected-branch guard

- Severity: high
- Aspect: access control; change control; guard hook
- Where: `.claude/hooks/protect-default-branch.sh:167-208` (branch read once, before the command runs), `:612-631` (feature-branch Bash path scans only push, ref and Supabase rules), `:705` (`[ "$ON_PROTECTED" -eq 1 ] || allow`), `:423-596` (`any_branch_rules` has no rule for `checkout`, `switch` or `rebase` onto a protected name, and `git push origin HEAD` names no ref)
- Effective: yes
- What is wrong: `ON_PROTECTED` is computed once, from the branch checked out when the hook runs. A single Bash call that first switches to a protected branch and then writes to it is judged as feature-branch work, so every section 6 and 7 restriction is skipped. The any-branch push rule only fires when a protected name is spelled in the push segment, and `git push origin HEAD` or a bare `git push` spells none. `git rebase <upstream> <protected>` also switches to and rewrites the protected branch in one command and matches no rule.
- Evidence: hook decisions on the feature-branch clone, all ALLOW: `git checkout claude/project-build-ie4b56 && git commit --allow-empty -m x`; `git checkout claude/project-build-ie4b56 && git push origin HEAD`; `git switch claude/project-build-ie4b56 && git push`; `git rebase feat/x claude/project-build-ie4b56`. Followed through on the local bare remote: after `git checkout claude/project-build-ie4b56 && git merge --ff-only feat/y && git push -q origin HEAD` the remote ref `claude/project-build-ie4b56` moved from `acface9` to `ca7e311` and the checkout was left on the protected branch. `git rebase -q feat/q claude/project-build-ie4b56` moved the local protected ref to the feature tip (`923de6e`) and left HEAD on it; `git checkout -q claude/project-build-ie4b56 && git commit -q --allow-empty -m ...` committed on it. For contrast the same text as separate calls is denied on the second call, because the next hook run sees the protected branch.
- How to reproduce or confirm: in a throwaway clone with a local bare origin and a feature branch checked out, pipe `{"tool_name":"Bash","tool_input":{"command":"git checkout claude/project-build-ie4b56 && git push origin HEAD"}}` to the hook with `CLAUDE_PROJECT_DIR` set to the clone; it exits 0 with no output. Run the command itself against the bare origin and read its ref.
- Impact: an agent that merges locally or "switches over to finish up", an ordinary workflow and the shape of the incident CLAUDE.md opens with, commits on the protected branch and can push it. No Production write is possible from the hook's side of this: for the default branch the ruleset should refuse the push (not re-verified); for `main`, which no ruleset covers, the push would be accepted. The local commit on a protected branch (section 1) is not stopped by any server control.
- Confidence: confirmed (decision and effect, local). Whether the server ruleset still refuses the default-branch push today is unknown (dashboard state).
- Suggested fix: in the feature-branch path, treat any segment that checks out, switches to, rebases onto or resets a protected branch as protected-branch work (deny it, or re-run the section 6 and 7 screens for the remainder of the command); deny `push` with `HEAD`, `@` or no refspec when the same command also switches branches; add a ruleset covering `main`.
- Live step implied: none for the hook. A ruleset for `main` is an owner dashboard change.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S002 The Supabase rule recognises only a few spellings of the command, and `migration up --linked` is not covered

- Severity: high
- Aspect: access control; production database; guard hook
- Where: `.claude/hooks/protect-default-branch.sh:456-469` (`SUPABASE_LEAD` and the three denials), `:604` and `:1024` (segmenting on `| ; &` and newline only)
- Effective: yes
- What is wrong: the rule fires only when a segment BEGINS with `supabase`, optionally after environment assignments, `sudo|time|command|env|nohup` (no flags), `npx` with long `--flags`, `bunx` or `pnpm|yarn dlx`. Anything else in front of the word hides it, and the subcommand match never gets a chance. Separately, CLAUDE.md section 8 forbids `db push` and `migration repair`, but `supabase migration up --linked` applies the pending migration files to the linked project just as `db push` does (including the frozen payment file, which sorts first), and it is not denied.
- Evidence: hook decisions on the feature-branch clone. DENY: `supabase db push`, `npx supabase db push`, `npx --yes supabase db push`, `cd supabase && supabase db push`, `{ supabase db push; }`, `supabase db reset --linked`. ALLOW: `npx -y supabase db push`; `npx supabase@latest db push`; `./node_modules/.bin/supabase db push`; `/usr/local/bin/supabase db push`; `timeout 60 supabase db push`; `sudo -E supabase db push`; `env FOO=1 supabase db push`; `exec supabase db push`; `xargs supabase db push`; `(supabase db push)`; `echo $(supabase db push)`; `x=$(supabase db push)`; `if true; then supabase db push; fi`; `for i in 1; do supabase db push; done`; `! supabase db push`; `S=supabase; $S db push`; `supabase migration up --linked`; `supabase migration up --db-url x`. `npx -y` is the usual way to run a package without a prompt.
- How to reproduce or confirm: pipe each command text as a Bash payload to the hook on a feature branch. Nothing is run; no Supabase CLI or credential is needed.
- Impact: a session that holds a Supabase access token and a linked project can rewrite the Production schema by an equivalent spelling, outside the owner-approved workflow, which is what section 8 calls permanently forbidden. Whether the CLI can reach Production from an agent environment is unknown to me; the hook gap itself is confirmed.
- Confidence: confirmed for the guard gap; likely for the real-world reach, which depends on credentials I did not check.
- Suggested fix: find the word `supabase` (or its basename) at any word position of any segment of the command, the sanitized text and every interpreter payload, then apply the subcommand rules; add `migration up` with `--linked` or `--db-url` and `db remote`; stop requiring a fixed prefix list.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S003 The any-branch scanner keys on the literal word `git`, and quote-masking hides substitutions that still run

- Severity: medium
- Aspect: access control; guard hook
- Where: `.claude/hooks/protect-default-branch.sh:244` (`GIT_PRE`), `:275-304` (`sanitize` replaces any quoted span containing whitespace with a space, `:284`), `:478-481`, `:612-631`
- Effective: yes
- What is wrong: every push, ref and branch rule requires the text `git` followed by the subcommand. Quoted spans that contain whitespace are discarded as "data", but a double-quoted `$(...)` or backtick span executes. A command word held in a variable, built with ANSI-C quoting, or spelled as the dashed program name never contains `git push` at all.
- Evidence: ALLOW on the feature-branch clone: `G=git; $G push origin HEAD:main`; `echo "$(git push origin HEAD:main)"`; `git commit -m "$(git push origin HEAD:main)"`; ``printf '%s' "`git push origin HEAD:main`"``; `$'\x67it' push origin HEAD:main`; `git-push origin HEAD:main`; `/usr/lib/git-core/git-push origin HEAD:main`; `eval "$(printf 'g%s push origin HEAD:main' it)"`. By contrast `echo $(git push origin HEAD:main)` and `x=$(git push origin HEAD:main)` are denied, so the unquoted form is seen. Effect on the local bare remote: `G=git; $G push -q origin HEAD:main`, `/usr/lib/git-core/git-push -q origin HEAD:main` and `echo "$(git push -q origin HEAD:main 2>&1)"` each created `main` on it (the ref did not exist before). `git -ca=b push ...` is also allowed but git itself rejects `-ca=b`, so it is not a bypass.
- How to reproduce or confirm: as S001, with each command text; then run the three effect cases against a local bare origin.
- Impact: the reserved name `main` can be re-created on the remote, and a protected-ref push is possible with trivial rewording. The default branch remains behind the ruleset (not re-verified). This is also the ceiling of any text scanner: a script written with the Write tool and run as `bash script` is never read (`:370` stops at the script operand).
- Confidence: confirmed (decision and effect, local).
- Suggested fix: do not claim to stop determined rewording; either deny dynamic command words (a leading `$`, `$'`, `$(` or backtick, or `eval`, in a git context) or move the control server-side (a ruleset on `main`, restricted push tokens). At minimum scan inside double-quoted `$(...)` and backtick spans and match `git-push`, `git-send-pack` and path-qualified forms.
- Live step implied: none for the hook; a `main` ruleset is an owner dashboard change.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S004 The hook does not run for, or understand, any tool or command that moves a ref through GitHub's API

- Severity: medium
- Aspect: access control; change control; guard hook
- Where: `.claude/settings.json:5` (matcher `Bash|Edit|Write|MultiEdit|NotebookEdit`), `.claude/hooks/protect-default-branch.sh:77-78`, `:129-130` (only `.tool_name` and `.tool_input.command` are read), `:423-596` (no `gh` rule), `.github/workflows/change-control.yml` (asserts only that those five names stay in the matcher)
- Effective: yes
- What is wrong: CLAUDE.md section 11 says the hook denies commands "from any branch that push/update/delete/force-move a protected ref". Refs can also be moved by `gh api`, which the hook allows, and by GitHub MCP tools (push, create or update file, delete file, create branch, merge pull request), which the matcher never sends to the hook. A PowerShell tool, if enabled, is not matched either.
- Evidence: ALLOW on the feature-branch clone: `gh api -X PATCH repos/o/r/git/refs/heads/claude/project-build-ie4b56 -f sha=abc -F force=true`; `gh api -X DELETE repos/o/r/git/refs/heads/main`; `gh pr merge 12 --squash`. The tool list of the session this audit runs in contains the `mcp__github__` push, create-or-update-file, delete-file, create-branch and merge tools plus `mcp__Supabase__apply_migration` and `deploy_edge_function`; none matches the matcher (`settings.json:5`). A payload with `tool_name` `mcp__github__push_files` is allowed by the script itself (it would not be invoked at all).
- How to reproduce or confirm: read `settings.json:5`; pipe the `gh api` commands to the hook.
- Impact: the guard does not cover the API route to the protected branch or to `main`. For the default branch the ruleset should refuse a direct update (not re-verified); `main` has no ruleset. Merges and Supabase/Vercel writes are deliberately outside the hook (section 11) and rely on the permission system and section 5 approval.
- Confidence: confirmed for the gap; the server-side outcome of such a call is unknown (token scopes and live ruleset not checked).
- Suggested fix: extend the matcher to `mcp__github__.*` and handle the ref-moving ones (branch name in the tool input), add a `gh api` rule for `git/refs` and `merge`, and update CLAUDE.md section 11 to say what is and is not covered.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S005 On a protected branch, "read-only" can be turned into arbitrary command execution with allowlisted words

- Severity: medium
- Aspect: access control; guard hook
- Where: `.claude/hooks/protect-default-branch.sh:813-816` (7a screens only the literal `$(`, backtick, `<(`, `>(`), `:855` (`printf`, `echo` allowlisted), `:909-919` (read-only git subcommands screened by exact option spelling), `:915`
- Effective: yes
- What is wrong: (1) bash re-expands a runtime-built string in `${x@P}`, `${y[x]}` and `${!x}`, so a value assembled by the allowlisted `printf -v` runs as command substitution; 7a never sees a `$(` in the command text. (2) `git ls-remote` accepts `--exec`, a synonym of the denied `--upload-pack`, and git accepts unambiguous abbreviations of long options, so `--upload` and `--open` (for `--upload-pack` and `--open-files-in-pager`) pass a screen that matches the full spelling only.
- Evidence: ALLOW on the protected-branch clone, and each run in that clone created a file: `printf -v x '\044(\164ouch probe1)'; echo "${x@P}"`; `printf -v x 'a[\044(\164ouch probe2)]'; echo ${y[x]}`; `printf -v x 'a[\044(\164ouch probe3)]'; printf '%s' "${!x}"`; `git ls-remote --exec="touch probe_e1" ../origin.git`; `git ls-remote --upload="touch probe_e3" ../origin.git`; `git grep --open="touch probe_e4" base`; `git fetch --upload="touch probe_e6" ../origin.git`. `git status --short` then listed `probe_e1`, `probe_e3`, `probe_e4`, `probe_e6` as untracked files inside the protected checkout. The same commands with the full spellings (`--upload-pack`, `--open-files-in-pager`) are denied.
- How to reproduce or confirm: as S001 with `CLAUDE_PROJECT_DIR` on a clone with the protected branch checked out, then run the command in that clone and `git status --short`.
- Impact: section 6 and the header promise that only read-only inspection runs while a protected branch is checked out. Arbitrary execution means a commit on the protected branch is possible, again only blocked at push time by the ruleset. Needs deliberate construction; not an accident path.
- Confidence: confirmed (local execution).
- Suggested fix: a positive allowlist cannot be made safe while it admits expansion operators; deny `${` with `@`, `!` or `[` and `$[`, deny `printf -v`, or reduce the allowlist to commands with no variable expansion in arguments. For git options, resolve abbreviations by rejecting any `--` option not on an explicit allowlist rather than matching a deny list.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S006 Fail-closed holds only for explicit denials: the cost of the scan grows quadratically with command length and a timeout or crash is not a denial

- Severity: medium
- Aspect: failure handling; guard hook
- Where: `.claude/settings.json:10` (`"timeout": 30`), `.claude/hooks/protect-default-branch.sh:275-304` (`sanitize`) and `:314-335` (`tokenize_words`) (character-at-a-time bash loops over `${s:$i:1}`), header `:18-19` ("Fail CLOSED"), `:55-58` (`deny` is an exit-0 JSON decision), `.claude/hooks/protect-default-branch.test.sh:44-49`
- Effective: yes
- What is wrong: a deny works only when the script reaches `deny` and exits 0 with its JSON. The scan is O(n squared) in the command length, so a long command can run past the 30 second limit. A script killed by the timeout, or one that cannot start (for example the execute bit lost: the hook is invoked directly, `settings.json:9`; the index mode is 100755 today but no CI step asserts it), does not emit a decision. As I understand Claude Code's hook contract only exit code 2 blocks and anything else is a non-blocking error, which would let the call proceed. I could not verify the harness behaviour locally. The test suite's own comment (`test.sh:44-49`) already treats a crash as an allow.
- Evidence: time to decide for `echo <padding>; git push origin HEAD:main` on a feature branch (bash 5.2, this machine): 32,000 bytes 2.7 s; 64,000 bytes 12 s; 100,000 bytes 28 s; 140,000 bytes 55 s (the 140,000-byte case exceeds the configured 30 s). Fuzzing about 40 odd inputs (unbalanced quotes, bare operators, `bash -c` with no payload, non-object `tool_input`, CRLF) produced no non-zero exit, so I found no crash path. `change-control.yml` has no executable-bit assertion (`grep` for `-x`, `chmod`, `executable` found nothing).
- How to reproduce or confirm: generate the padded command, pipe it to the hook with `time`; compare with the `timeout` in `settings.json`.
- Impact: a command of roughly 100 KB or more (a deliberately padded one, or a very large heredoc write) is either unguarded or blocked depending on the harness; the first case defeats the guard on both kinds of branch. Likelihood in normal use is low.
- Confidence: likely. The timing is measured; the harness treating a timeout as non-blocking is from my knowledge of the hook contract, not verified here.
- Suggested fix: bound the work (deny any command over a size limit explicitly, for example 20 KB, so oversize is a denial rather than a timeout), replace the per-character loops with a single `sed` or `awk` pass, and add a CI assertion for the execute bit.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S007 Most of the guard is unpinned by tests, and some cases cannot fail

- Severity: medium
- Aspect: tests; guard hook
- Where: `.claude/hooks/protect-default-branch.test.sh:110-245` (80 assertions), `.claude/hooks/test-protect-default-branch.sh:231-307` (29 assertions), `.claude/hooks/protect-default-branch.test.sh:143`
- Effective: yes
- What is wrong: the suites "pin the decisions that matter" (`test.sh:13-15`), but they pin few. They also never feed any of the bypass shapes above.
- Evidence: I ran both suites (80 passed, 29 passed, 0 skipped under `GUARD_TEST_STRICT=1`) against a copy of the hook whose `deny()` logs its caller line. Of the 81 `deny "` call sites in the hook, 23 are reached. Unreached include: the section 7a substitution and 7b redirection denials (`:815`, `:822`), `find` (`:839`), every git subcommand screen in `check_git_segment`, `check_git_branch_args` and `check_git_checkout_args` (`:864-945`), the `sort`, `uniq` and `rg` screens (`:985`, `:999`, `:1005`), the allowlist fall-through (`:1014`), `send-pack` and `symbolic-ref` (`:476`, `:497`), the refspec, `--stdin`, cuddled `-u`, `-Dmain`, `-Bmain` and worktree rules (`:501`, `:508`, `:520-546`), alias, config, include and `GIT_CONFIG` denials (`:552-572`, `:640`), the `$` and expansion denials (`:579`, `:588`), the redirected-context check (`:659`) and the alias-invocation check (`:672`, `:678`), and all configured-push and fetch checks (`:391-418`). Only `Write` is used for the non-Bash tools; `Edit`, `MultiEdit` and `NotebookEdit`, which the matcher registers, are never named. Case `test.sh:143` (`supabase db push` on the protected branch) cannot detect removal of the Supabase rule, because `supabase` is not in `SAFE_SIMPLE`, so the allowlist denies it anyway. The `supabase` cases never test `migration up`, `npx -y` or a path-qualified binary.
- How to reproduce or confirm: copy the three files to a scratch directory, change the first line of `deny()` to append `${BASH_LINENO[0]}` to a log, run both suites, and compare the logged lines with `grep -n 'deny "'`.
- Impact: any of the unreached rules can be deleted or broken with a green CI, which is how the original unexecuted-suite incident (the header of `change-control.yml`) happened at a smaller scale. A guard that is trusted as defense in depth is mostly unverified.
- Confidence: confirmed (measured).
- Suggested fix: add one case per deny site (the 58 unreached) plus the bypass shapes in S001 to S005 as expected-deny cases once fixed; make `expect` optionally check the reason text so a case cannot pass by being denied by a different rule.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S008 Small leaks in the protected-branch allowlist

- Severity: low
- Aspect: access control; guard hook
- Where: `.claude/hooks/protect-default-branch.sh:896-898` (`git checkout <one word>`), `:920-923` (`git remote` returns allow on a first argument `-v`), `:819-823` (redirection strip), `:959` (`first="${first##*/}"` strips any path before the `SAFE_SIMPLE` match at `:855`), `:981-988` (`sort`)
- Effective: yes
- What is wrong: (1) `git checkout f`, where `f` is a tracked file, passes the single plain name check and restores the file from the index, discarding uncommitted edits. (2) `git remote -v <anything>` is allowed because only the first argument is checked, so `remove`, `rename`, `set-url`, `prune` and `update` run (only `add` is caught, by the word `add` in 7c). (3) The strip `s|[0-9]?>>?[[:space:]]*/dev/null||g` removes a `>/dev/null` prefix of a longer target, so `ls >/dev/nullx` passes the "only /dev/null" rule. (4) The command is matched by basename, so a tracked executable named like an allowlisted command would run (no such file exists; checked). (5) `sort --compress-program` is not screened (not executed by me).
- Evidence: ALLOW; run in the protected clone: `echo local-edit >> f` then `git checkout f` printed `Updated 1 path from the index` and removed the edit; `git remote -v remove origin` left `git remote -v` empty; `ls >/dev/nullx` created `/dev/nullx`. `git ls-files -s | awk '$1=="100755"'` filtered for the allowlisted names returned nothing; a name regex of the same shape finds `package.json` among the tracked files (positive control for the search).
- How to reproduce or confirm: as S005.
- Impact: working-tree and `.git/config` changes, and a file created under `/dev`, on a protected checkout; none moves a ref.
- Confidence: confirmed for (1) to (3); (4) and (5) are theoretical or unexecuted.
- Suggested fix: require the one-word checkout argument to resolve with `git rev-parse --verify --quiet`; allow `git remote -v` only with no further arguments; anchor the `/dev/null` strip on a following boundary.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S009 On a feature branch the guard never inspects Write, Edit or other non-Bash input, including its own files and `.git`

- Severity: low
- Aspect: access control; change control
- Where: `.claude/hooks/protect-default-branch.sh:77-78`, `:705` (non-Bash tools on a non-protected branch go straight to `allow`), `.claude/settings.json:1-16` (no permission rules, no protection of `.claude/`)
- Effective: yes
- What is wrong: only `.tool_input.command` is ever read. A Write or Edit to `.claude/hooks/protect-default-branch.sh`, `.claude/settings.json`, `.git/config` or `.git/refs/heads/<protected>` is allowed on any non-protected branch. "Do not weaken or remove this script" (header `:33-36`, CLAUDE.md section 11) is therefore a rule without a technical control; CI checks registration and the matcher only after the change is in a pull request.
- Evidence: `{"tool_name":"Edit","tool_input":{"file_path":".claude/hooks/protect-default-branch.sh"}}` and `{"tool_name":"Write","tool_input":{"file_path":".git/refs/heads/main","content":"x"}}` both ALLOW on the feature clone and both DENY on the protected clone.
- How to reproduce or confirm: pipe the two payloads to the hook on each clone.
- Impact: the guard, or a protected local ref, can be rewritten by the same session it constrains. Inherent to a hook the agent can edit; defense in depth only.
- Confidence: confirmed.
- Suggested fix: deny non-Bash writes whose `file_path` is under `.claude/` or `.git/` unless the owner approves; keep the CI registration check.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S010 The three JSON parsers decide differently for a non-string command, against the suite's own claim

- Severity: low
- Aspect: correctness; tests
- Where: `.claude/hooks/protect-default-branch.sh:129-130` (jq path), `:106` and `:109` (python3 and node paths coerce a non-string to the empty string), `.claude/hooks/test-protect-default-branch.sh:229-230` ("every parser must produce identical decisions")
- Effective: yes
- What is wrong: `jq -r '.tool_input.command // empty'` turns a number or array into its JSON text, while the python3 and node extractors return an empty string for any non-string, which the Bash path then denies as "no command string" (`:613`).
- Evidence: payload `{"tool_name":"Bash","tool_input":{"command":["git","push","origin","main"]}}` on the feature clone: jq ALLOW, python3 DENY, node DENY (also for `123` and an object). The same payload with a string command is identical across the three.
- How to reproduce or confirm: run with a PATH holding only one parser, as `test-protect-default-branch.sh` does.
- Impact: none today, since the harness always sends a string; a difference between parsers is the exact thing the suite exists to rule out.
- Confidence: confirmed.
- Suggested fix: make the jq extractor return empty for non-strings (`select(type=="string")`), and add one non-string case to `parser_suite`.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S011 A protected name as the last path segment of any ref is denied

- Severity: low
- Aspect: correctness; usability
- Where: `.claude/hooks/protect-default-branch.sh:226` (`PROT_LEAD` counts `/` as a boundary), `:478-481`, `:510-514`
- Effective: yes
- What is wrong: the comment at `:226` says "origin/main matches" on purpose, but the same rule matches any ref that merely ends in `/main`, so unrelated branches are refused.
- Evidence: DENY: `git push -u origin fix/main`; `git push origin HEAD:refs/heads/team/main`; `git push origin HEAD:refs/heads/release/claude/project-build-ie4b56`; `git branch -D old/main`. ALLOW: `git push origin main-fix`.
- How to reproduce or confirm: pipe the commands to the hook on the feature clone.
- Impact: a legitimately named branch cannot be pushed or deleted from the agent; the workaround (rename) is simple. An over-denial is the safe direction.
- Confidence: confirmed.
- Suggested fix: when the leading boundary is `/`, require `origin/`, `refs/remotes/` or `refs/heads/` as the prefix; or accept the over-denial and say so in the comment.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.

### F-GOV-01-S012 Observations: release tags and remote tag or branch deletion are outside the guard; the local settings file is not ignored

- Severity: info
- Aspect: documentation; change control
- Where: `.claude/hooks/protect-default-branch.sh:478-490` (push rules look only for branch names), `.gitignore` (no `.claude` entry)
- Effective: yes
- What is wrong: CLAUDE.md section 5 lists "releases/tags that change release state" and branch deletion as owner-approval actions. The hook does not claim to cover them, and does not: `git tag v9 && git push origin v9`, `git push --tags origin`, `git push origin :refs/tags/v1` and `git push origin --delete feat/x` are ALLOW on a feature branch. Separately `git check-ignore -v .claude/settings.local.json` finds no rule (exit 1), while `node_modules/x` returns its rule, so a local settings file would be committed by `git add -A`.
- Evidence: the decisions above; `.gitignore` has no `.claude` line.
- How to reproduce or confirm: pipe the commands to the hook; run `git check-ignore -v` on both paths.
- Impact: none by itself; recorded so section 11 is not read as covering tags.
- Confidence: confirmed.
- Suggested fix: state the scope in section 11, and ignore `.claude/settings.local.json`.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical at `50a2241`, same lines.
