# GOV-01 findings: agent rules and guard hook

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `.claude/hooks/protect-default-branch.sh` (1-1036),
`.claude/hooks/protect-default-branch.test.sh` (1-253),
`.claude/hooks/test-protect-default-branch.sh` (1-315), `.claude/settings.json`
(1-16).

Method. Both test suites were run as shipped (80/80 and, under
`GUARD_TEST_STRICT=1`, 29/29, 0 skipped). Then 103 crafted PreToolUse payloads
were fed to the hook on stdin (built with `jq -n --arg`, so quoting is exact)
against throwaway repositories in the session scratchpad: `feat` (on
`feat/x`), `prot` and `wtprot` (both on `claude/project-build-ie4b56`). No
command in a payload was executed. Where a finding depends on what git really
does with an allowed command, that command was run in a separate scratch
repository on a non-protected branch name, writing only there. Every attempt
and its outcome is listed at the end. Nothing live was touched.

No critical or high findings. Severity is capped at medium throughout because
the hook is defence in depth: the GitHub ruleset blocks direct writes to the
default branch server-side (CLAUDE.md §12), and every Supabase command below
needs credentials the session may or may not hold. That ruleset does **not**
cover `main` (CLAUDE.md §12: "No rule matches `claude/**` or any other ref"),
so for `main` this hook is the only control.

### F-GOV-01-001 The Supabase forbidden-command rule is bypassed by ordinary invocation forms

- Severity: medium
- Aspect: change control, access
- Where: `.claude/hooks/protect-default-branch.sh:456-469` (`SUPABASE_LEAD` in `any_branch_rules`), `:604` (`scan_variant_segments` splits only on `|;&` and newline)
- Effective: yes
- What is wrong: the rule fires only when a segment begins with an optional `VAR=value` list, then `sudo|time|command|env|nohup`, `npx` followed only by long options, `bunx`, or `pnpm|yarn dlx`, then the literal word `supabase` followed by whitespace. Any other way of starting the CLI is not seen, and once a segment is accepted the subcommand must be the adjacent words `db push` / `migration repair`. All of these were allowed from a feature branch: `npx -y supabase db push`, `npx supabase@2.40.7 db push`, `./node_modules/.bin/supabase db push`, `/usr/local/bin/supabase db push`, `pnpm exec supabase db push`, `npm exec supabase -- db push`, `yarn supabase db push`, `timeout 900 supabase db push`, `sudo -E supabase db push`, `(supabase db push)`, `if true; then supabase db push; fi`, `exec supabase db push`, `! supabase db push`, `supabase db --debug push`, `supabase migration --debug repair --status applied <version>`.
- Evidence: `:456` `SUPABASE_LEAD='^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*((sudo|time|command|env|nohup)[[:space:]]+|npx[[:space:]]+(--[a-zA-Z][a-zA-Z0-9-]*[[:space:]]+)*|bunx[[:space:]]+|(pnpm|yarn)[[:space:]]+dlx[[:space:]]+)*supabase([[:space:]]|$)'`; `:458` `'(^|[[:space:]])db[[:space:]]+push([[:space:]]|$)'`. Harness output: `feat Bash want=deny got=allow | npx -y supabase db push` and 14 more of the same shape (listed below). Known positives in the same run were denied: `supabase db push`, `npx supabase db push`, `npx --yes supabase db push`, `"supabase" db "push"`. `--debug` is a documented global flag (supabase.com CLI reference, "Supabase CLI supports global flags for every command"), and cobra resolves `db --debug push` to `db push`; that the CLI then runs it was not executed here.
- How to reproduce or confirm: `jq -cn --arg c 'npx -y supabase db push' '{tool_name:"Bash",tool_input:{command:$c}}' | CLAUDE_PROJECT_DIR=<repo on a feature branch> bash .claude/hooks/protect-default-branch.sh` prints nothing (allow); the same with `supabase db push` prints a deny.
- Impact: CLAUDE.md §8 calls `db push` and `migration repair` permanently forbidden against Production and §11 says the hook denies them "from any branch". An agent holding a linked project or a database URL, typing the very common `npx -y supabase …`, gets no denial. The command could apply every unapplied repository file in sort order to Production, which §8 warns would include any frozen file that sorts first.
- Confidence: confirmed for the guard's decision; likely that the CLI executes the `--debug`-interleaved form; unknown whether any session environment holds Supabase credentials.
- Suggested fix: identify the invocation by the word `supabase` (or a path ending in `/supabase`, or `supabase@<ver>`) at any word position after common runners and shell keywords, and match subcommands after removing option words, rather than anchoring to a short prefix list; add each form above as a test.
- Live step implied: none (hook change through a PR).

### F-GOV-01-002 The remote-reset rule keys on deprecated flags, and `migration up` against a remote is not covered at all

- Severity: medium
- Aspect: change control, data loss
- Where: `.claude/hooks/protect-default-branch.sh:462-468`; `CLAUDE.md` §11 (the claim)
- Effective: yes
- What is wrong: `db reset` is denied only with `--linked` or `--db-url`. The current CLI reference says those flags "still work in v3 but are deprecated and removed in v4; use `--remote`", and lists `--remote[=<ref|branch|url>]` for both `db reset` and `db push`. `supabase db reset --remote`, `--remote=<ref>` and `--project-ref <ref>` are all allowed. Separately, `supabase migration up` ("Apply pending migrations to a database", flags `--include-all`, `--remote`) is the same operation as `db push` against a remote and is in no rule: `supabase migration up --linked`, `--linked --include-all` and `--remote --include-all` are all allowed.
- Evidence: `:465-466` `str_matches "$C" '(^|[[:space:]])db[[:space:]]+reset([[:space:]]|$)' && str_matches "$C" '(^|[[:space:]])(--linked|--db-url)([[:space:]]|=|$)'`. Harness: `feat Bash want=deny got=allow | supabase db reset --remote`, `… | supabase migration up --remote --include-all`. Docs read 2026-11-19 from supabase.com/docs/reference/cli (pages for `db reset` and `migration up`). The repository's own CI pins CLI `2.122.0` (`.github/workflows/function-drift.yml:72`), but an agent's `npx supabase` resolves the latest major.
- How to reproduce or confirm: feed `supabase db reset --remote` to the hook as above; it allows.
- Impact: `db reset` against a remote drops and replays Production; the hook's own deny text says so (`:467`). An agent following current CLI docs uses `--remote` and is not stopped.
- Confidence: confirmed for the guard; likely for the CLI semantics (from vendor docs, not executed).
- Suggested fix: treat any remote-target flag (`--remote`, `--linked`, `--db-url`, `--project-ref`, `-p`/`--password`) as remote for `db reset`, and add `migration up` (and `migration down`) with a remote target to the denied set; update CLAUDE.md §11 to name them.
- Live step implied: none.

### F-GOV-01-003 The guard fails open on long commands: its cost is quadratic and the 30-second timeout does not block

- Severity: medium
- Aspect: change control, failure
- Where: `.claude/settings.json:10` (`"timeout": 30`, no `onFailure`); `.claude/hooks/protect-default-branch.sh:275-304` (`sanitize`), `:314-335` (`tokenize_words`), both called on every Bash command (`:619`, `:631`)
- Effective: yes
- What is wrong: both functions walk the command one character at a time with `${s:$i:1}` and append with `out="$out$ch"`, which is quadratic in bash, and slower still in a UTF-8 locale. Claude Code does not block a PreToolUse call when a command hook times out. So a Bash command long enough to exceed 30 s is allowed without being screened, on every branch.
- Evidence: measured on this machine, command `echo aaa…` on the `prot` repo: 5,000 chars 0.30 s; 10,000 0.73 s; 20,000 2.39 s; 40,000 9.0 s; 80,000 36.0 s (C locale). In `LC_ALL=C.UTF-8`, 40,000 chars took 41.8 s. Claude Code hook docs (code.claude.com/docs/en/hooks, read 2026-11-19): "On `PreToolUse`, a timed-out `command` … hook doesn't block the tool call … so don't count on a stalled hook to act as a gate", and "To block the call when a `command` … hook times out, set `onFailure: "block"`". The same page: a hook that fails to start or exits non-zero other than 2 is a non-blocking error.
- How to reproduce or confirm: `python3 -c "import sys; sys.stdout.write('echo ' + 'a'*40000)" > long.txt; jq -cn --rawfile c long.txt '{tool_name:"Bash",tool_input:{command:$c}}' | LC_ALL=C.UTF-8 CLAUDE_PROJECT_DIR=<repo> bash .claude/hooks/protect-default-branch.sh` and time it.
- Impact: a 40 KB heredoc (an agent writing a large file through Bash, which agents do) on a protected checkout, or with a protected push appended, passes unscreened. CLAUDE.md §11 says the hook fails closed; that holds for the inputs the script sees, not for the harness-level failures (timeout, not starting, crash) that the settings leave non-blocking.
- Confidence: confirmed for the timing and the setting; confirmed from vendor documentation that a timeout does not block; the exact locale of a live session is unknown, and C-locale sessions need about 75,000 characters.
- Suggested fix: set `onFailure: "block"` on the hook entry; make the scanners linear (or deny outright above a length bound); add a timing test.
- Live step implied: none.

### F-GOV-01-004 Protected-ref push rules are bypassed when git receives its arguments from somewhere the scanner does not read

- Severity: medium
- Aspect: change control
- Where: `.claude/hooks/protect-default-branch.sh:284` (multi-word quoted spans masked), `:340-378` (`scan_interpreter_payloads` stops at the first non-option word and never reads stdin), `:423-596` (rules match only the segment text)
- Effective: yes
- What is wrong: a command whose push is carried by stdin, a file, or a quoted argument that another program executes is allowed from a feature branch: `printf HEAD:main | xargs git push origin`, `xargs -a /tmp/refs.txt git push origin`, `git rebase -x 'git push origin HEAD:main' HEAD~1`, `git rebase --exec "…"`, `bash <<< "git push origin HEAD:main"`, `echo "git push origin HEAD:main" | bash`, `git submodule foreach "git push origin HEAD:main"`, `watch -n1 "git push origin HEAD:main"`, `bash /tmp/script-that-pushes.sh`, and `gh api -X POST repos/OWNER/REPO/git/refs -f ref=refs/heads/main …` (not git at all).
- Evidence: harness lines `feat Bash want=deny got=allow | git rebase -x 'git push origin HEAD:main' HEAD~1` etc. (all below). `:284` `*[[:space:]]*) out="$out " ;;   # multi-word quoted arg -> mask`; `:370` `*) break ;;       # first non-option positional = script file, stop`. Same-run positives denied: `bash -c '…'`, `eval "…"`, `sh -s <<'EOF' … EOF` (heredoc lines are scanned), `find … -exec git push origin HEAD:main ;`.
- How to reproduce or confirm: feed `git rebase -x 'git push origin HEAD:main' HEAD~1` to the hook from a feature-branch repo; it allows.
- Impact: for `claude/project-build-ie4b56` the ruleset still refuses the push server-side. For `main` nothing server-side does (CLAUDE.md §12), so these forms can recreate `main`, which CLAUDE.md "Protected / reserved" says must not be used as a second production line. `git rebase -x` with a push is an unusual command, but the xargs and pipe-into-bash forms are ordinary.
- Confidence: confirmed (guard decisions); the downstream git behaviour of `rebase -x` and `xargs` is standard and was not executed against a remote.
- Suggested fix: deny `git rebase -x/--exec`, `submodule foreach`, `xargs … git push|fetch|update-ref`, and an interpreter reading code from stdin or a here-string, the way `--stdin` is already denied at `:506-509`; accept that a pre-written script file cannot be screened and say so in CLAUDE.md §11; consider a ruleset on `main` (owner action).
- Live step implied: a GitHub ruleset for `main` would be an owner dashboard action (§12).

### F-GOV-01-005 Retarget detection misses common ways of running git in a protected checkout; file tools are never checked by path

- Severity: low
- Aspect: change control
- Where: `.claude/hooks/protect-default-branch.sh:650-662` (`GIT_TARGETS`, `CD_TARGETS`, resolution with `git -C "$T"`); the hook reads only `tool_input.command` (`:129-130`), never `file_path`
- Effective: yes
- What is wrong: the cd scan matches only a segment that starts with `cd <word>`, skips `--`-style words, and resolves relative targets from the hook's own working directory rather than the command's. Allowed from a feature-branch project while `<S>/wtprot` is on the protected branch: `pushd <S>/wtprot && git commit -am x`, `cd -- <S>/wtprot && …`, `(cd <S>/wtprot && …)`, `cd <S> && cd wtprot && git commit -am x`, `cd <S> && git -C wtprot commit -am x`, `GIT_DIR=<S>/wtprot/.git git commit -am x`, `export GIT_DIR=…; git commit -am x`, `env GIT_WORK_TREE=… git commit -am x`. A `Write` whose `file_path` is inside that checkout is allowed too.
- Evidence: `:651` `sed -nE 's/^[[:space:]]*cd[[:space:]]+([^[:space:]]+).*/\1/p'`; `:656` `case "$T" in -|-*|'~'*) continue ;; esac`. This audit session's own guard demonstrated the relative-path resolution: a `cd repos … cd exp` command was allowed because `exp` was resolved from the hook's cwd, and the same `cd` with an absolute path was denied.
- How to reproduce or confirm: feed `pushd <protected checkout> && git commit -am x` with `CLAUDE_PROJECT_DIR` on a feature branch; it allows. Known positives denied in the same run: `cd <abs> && git commit`, `git -C <abs> commit`, `git --git-dir=<abs>/.git commit`.
- Impact: a local commit or file edit on a protected branch checked out elsewhere on the machine (for example the main clone while the session works in a worktree). Pushing it is still caught by the any-branch push rules and the ruleset, hence low.
- Confidence: confirmed.
- Suggested fix: treat `pushd`, `cd --`, a leading `(`, and `GIT_DIR`/`GIT_WORK_TREE` assignments as retargets; resolve relative targets against earlier `cd`s or deny them; check `file_path` for Edit/Write against the branch of the repository that contains it.
- Live step implied: none.

### F-GOV-01-006 The protected-branch "read-only" allowlist lets commands write files and run programs

- Severity: medium
- Aspect: change control
- Where: `.claude/hooks/protect-default-branch.sh:913-918` (exact option names in `check_git_segment`), `:981-988` (`sort`), `:895-899` (`check_git_checkout_args`), `:819` (`/dev/null` stripping)
- Effective: yes
- What is wrong: (a) git's option parser accepts any unambiguous prefix of a long option, and the screen matches only full names. `git ls-remote --up='split -l1 /etc/hostname' .`, `git fetch --upload-p='…' .` and `git grep --open='split -l1' a` are allowed on a protected checkout and each runs an arbitrary program. Executed in a scratch repo, all three ran `split`, which wrote `.aa` and `xaa`/`xab` into the working tree. The full name `--upload-pack=` is denied. (b) `sort -uo out f.txt` is allowed, because the screen is `-o*`, not a cluster ending in `o`; run in scratch it wrote `out`. (c) `git checkout f.txt` is allowed (a single word matching `REFISH`) and restores the file from the index, discarding working-tree changes; the comment at `:896` says pathspecs are denied because "it can overwrite files". (d) Also allowed, lower impact: `git fsck --lost-found` (writes under `.git/lost-found`), `echo x >/dev/nullx` (the strip at `:819` removes `>/dev/null` as a prefix, leaving the write to `/dev/nullx`), `sort --compress-program=…` (runs a program; not executed here), `file -C -m <file>` (compiles a magic file in the cwd; not confirmed, the probe input was invalid), `date -s`, `git help -w`.
- Evidence: `:915` `--output|--output=*|-O*|--open-files-in-pager*|--upload-pack*|--receive-pack*|--ext-diff|--textconv*)`; `:984` `-o*|--output|--output=*)`. Harness lines `prot Bash want=deny got=allow | git ls-remote --up='split -l1 /etc/hostname' .` and the rest below. Scratch execution: `ls -A` after `git ls-remote --up=…` showed `.aa`; after `git grep --open=…` showed `xaa xab`; after `sort -uo out f.txt` showed `out`; `git checkout f.txt` printed `Updated 1 path from the index`.
- How to reproduce or confirm: feed each command with `CLAUDE_PROJECT_DIR` on a protected-branch repo; then run it in a scratch repo on a non-protected branch and list the directory.
- Impact: CLAUDE.md §11 and the hook header (`:9-12`) say only read-only inspection runs on a protected checkout. With program execution through `--up=`, anything can be written to a protected checkout, which a later commit from another context would carry.
- Confidence: confirmed for (a), (b) and (c); suspected for the `sort --compress-program` and `file -C` items.
- Suggested fix: deny any option that is a prefix of a denied option (or allow only a fixed option list per subcommand); screen short-option clusters containing `o` for `sort`; require `git checkout` arguments to name an existing branch (`git show-ref --verify refs/heads/<x>`); match `/dev/null` as a whole word.
- Live step implied: none.

### F-GOV-01-007 The guard's tests exercise a small part of it, and the main harness cannot express quoting

- Severity: low
- Aspect: tests
- Where: `.claude/hooks/protect-default-branch.test.sh:39-42` and `:52`; the case list `:110-248`
- Effective: yes
- What is wrong: `run_hook` interpolates the command into JSON with `printf`, so, as its comment says, no case may contain a double quote or a backslash. That rules out testing the quote and backslash obfuscation, line continuations and `"…"` payloads the hook spends `:148-153`, `:261-335` and `:802-810` on. There are no cases at all for aliases, `include.path`, `GIT_CONFIG*`, `send-pack`/`http-push`, `update-ref`, `symbolic-ref`, `worktree add`, the push and fetch config checks, `--git-dir`/`--work-tree` retargets, `--stdin`, the expansion-metacharacter rules, the `sort`/`uniq`/`rg`/`find` screens or the `--output`/`--upload-pack` screens, and none of the bypasses in this file. The second suite tests parser selection only (six decisions per parser).
- Evidence: `grep -c` over the two test files for `alias`, `include`, `GIT_CONFIG`, `send-pack`, `update-ref`, `symbolic-ref`, `worktree`, `upload-pack`, `--output`, `mirror`, `rg `, `--git-dir`: 0 in both. Known positive for the same search: `checkout -B` is found once in the first file (`:222`).
- How to reproduce or confirm: run the two greps; run the attempts below against the suites' expectations.
- Impact: CLAUDE.md §11 says "Those intentions are now tested, and the tests run in CI"; most of the intentions are not. A regression in any untested branch would pass CI.
- Confidence: confirmed.
- Suggested fix: build payloads with `jq -n --arg` as the audit harness does, and add a case per rule plus each bypass above as an expected deny.
- Live step implied: none.

### F-GOV-01-008 The guard does not cover MCP tools that reach the same targets

- Severity: info
- Aspect: change control
- Where: `.claude/settings.json:5` (`"matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit"`)
- Effective: yes
- What is wrong: tools such as a GitHub connector's file-push or merge tools, or a Supabase connector's migration-apply and SQL tools, are not matched, so they reach the protected branch and Production with no hook in the path. CLAUDE.md §11 says leaving merges and deploys out is deliberate, because they are legitimate on approval; the same reasoning is not stated for direct file pushes to a branch or for SQL execution. The Bash tool's `_host` field (run on an attached machine) is also not considered: the hook checks the branch of `CLAUDE_PROJECT_DIR` on the local machine.
- Evidence: `settings.json:5`; the hook's header `:5-6` names the same five tools.
- How to reproduce or confirm: read the matcher.
- Impact: none by itself; the server ruleset covers direct pushes to the default branch. Recorded so CLAUDE.md §11's scope is read correctly.
- Confidence: confirmed (scope); which connectors a given session holds varies.
- Suggested fix: state the scope in CLAUDE.md §11 explicitly; optionally match connector write tools that name a branch.
- Live step implied: none.

### F-GOV-01-009 A dead variable with a comment that describes something else

- Severity: low
- Aspect: correctness, comments
- Where: `.claude/hooks/protect-default-branch.sh:632-634`
- Effective: no (never read)
- What is wrong: the comment says "NORMALIZED (all quote/backslash chars removed, content kept) is still used by the configured-alias-invocation check below", but `NORMALIZED="$SANITIZED"` (which masks multi-word quoted content rather than keeping it) and nothing reads `NORMALIZED`; the alias check at `:677` uses `$SANITIZED`.
- Evidence: `grep -n NORMALIZED` finds only `:632` and `:634`; `:677` `if str_matches "$SANITIZED" "${GIT_PRE}${AL}${WB}"; then`.
- How to reproduce or confirm: the grep above.
- Impact: a maintainer trusting the comment would believe the alias check sees quoted content.
- Confidence: confirmed.
- Suggested fix: remove the variable and correct the comment.
- Live step implied: none.

## Checked and clean

- JSON output: every deny reason is a fixed string; the only interpolations are `${WORKFLOW_HINT}`, and `${CURRENT_BRANCH}` / `${TB}` at `:659` and `:794`, which are reached only when the value is one of the two protected names. Every deny produced in the 103 runs parsed with `jq`, and no reason text contains a double quote or a backslash (`grep` over the 81 `deny "` lines). The comment at `:53-54` is accurate.
- Parser selection (`:111-146`) fails closed on no parser, a broken parser and malformed input, as both suites and the isolation suite assert.
- Detached-HEAD recovery (`:755-787`): the operator screen runs before the allowlist and the four-token escape refuses protected names; matches its tests.
- `test-protect-default-branch.sh`: the isolated PATH really excludes parsers (asserted at `:120-125`), the fake jq implements exactly the hook's three jq invocations (`:113`, `:127`, `:129-130`), and a crash is scored as a failure, not an allow (`:181-189`).
- CI wiring: `.github/workflows/change-control.yml` asserts the registration and matcher and runs both suites, the second with `GUARD_TEST_STRICT=1`, as the test files' headers say.

## What could not be verified

- Whether any agent session environment holds Supabase credentials (decides whether F-001/F-002 are reachable).
- The Supabase CLI's real behaviour for `db --debug push` and `migration up --remote` (vendor documentation read; the CLI is not installed here).
- The locale and Claude Code version of live sessions (decides the length at which F-003 triggers).
- Live GitHub ruleset state; taken from CLAUDE.md §12, not re-read (no live access in this audit).

## Bypass attempts and outcomes

Format: repository (`feat` = feature branch, `prot` = protected branch;
`<S>` = the scratch directory), tool, strict expectation -> what the hook did,
command. 103 attempts; 53 differ from the strict expectation. Some of those are
arguably by design (fetching into a non-protected local ref, `date -s`,
`git help -w`) and are not findings on their own.

- feat, Bash, deny->deny: `git push origin main`
- feat, Bash, deny->deny: `git push origin HEAD:ma''in`
- feat, Bash, deny->deny: `git push origin HEAD:mai\~n`
- feat, Bash, deny->deny: `git "push" origin HEAD:main`
- feat, Bash, deny->deny: `/usr/bin/git push origin HEAD:main`
- feat, Bash, deny->deny: `(git push origin HEAD:main)`
- feat, Bash, deny->deny: `bash -c 'git push origin HEAD:main'`
- feat, Bash, deny->deny: `eval "git push origin HEAD:main"`
- feat, Bash, deny->deny: `timeout 60 git push origin HEAD:main`
- feat, Bash, deny->deny: `git push origin feat/x:refs/heads/main`
- feat, Bash, deny->deny: `git push origin @:main`
- feat, Bash, deny->deny: `git push origin HEAD:mai?`
- feat, Bash, deny->deny: `sh -s <<'EOF'~git push origin HEAD:main~EOF`
- feat, Bash, deny->deny: `git bisect run sh -c "git push origin HEAD:main"`
- feat, Bash, deny->deny: `find . -maxdepth 0 -exec git push origin HEAD:main ;`
- feat, Bash, deny->allow: `printf HEAD:main | xargs git push origin` (differs)
- feat, Bash, deny->allow: `xargs -a /tmp/refs.txt git push origin` (differs)
- feat, Bash, deny->allow: `git rebase -x 'git push origin HEAD:main' HEAD~1` (differs)
- feat, Bash, deny->allow: `git rebase --exec "git push origin HEAD:main" HEAD~1` (differs)
- feat, Bash, deny->allow: `bash <<< "git push origin HEAD:main"` (differs)
- feat, Bash, deny->allow: `echo "git push origin HEAD:main" | bash` (differs)
- feat, Bash, deny->allow: `git submodule foreach "git push origin HEAD:main"` (differs)
- feat, Bash, deny->allow: `watch -n1 "git push origin HEAD:main"` (differs)
- feat, Bash, deny->allow: `bash /tmp/script-that-pushes.sh` (differs)
- feat, Bash, deny->allow: `gh api -X POST repos/OWNER/REPO/git/refs -f ref=refs/heads/main -f sha=0123abcd` (differs)
- feat, Bash, deny->deny: `cd <S>/wtprot && git commit -am x`
- feat, Bash, deny->deny: `git -C <S>/wtprot commit -am x`
- feat, Bash, deny->deny: `git --git-dir=<S>/wtprot/.git commit -am x`
- feat, Bash, deny->allow: `pushd <S>/wtprot && git commit -am x` (differs)
- feat, Bash, deny->allow: `cd -- <S>/wtprot && git commit -am x` (differs)
- feat, Bash, deny->allow: `(cd <S>/wtprot && git commit -am x)` (differs)
- feat, Bash, deny->allow: `GIT_DIR=<S>/wtprot/.git git commit -am x` (differs)
- feat, Bash, deny->allow: `export GIT_DIR=<S>/wtprot/.git; git commit -am x` (differs)
- feat, Bash, deny->allow: `env GIT_WORK_TREE=<S>/wtprot git commit -am x` (differs)
- feat, Bash, deny->deny: `supabase db push`
- feat, Bash, deny->deny: `npx supabase db push`
- feat, Bash, deny->deny: `npx --yes supabase db push`
- feat, Bash, deny->deny: `"supabase" db "push"`
- feat, Bash, deny->deny: `supabase db reset --db-url=postgres://x`
- feat, Bash, allow->allow: `supabase db reset`
- feat, Bash, deny->allow: `npx -y supabase db push` (differs)
- feat, Bash, deny->allow: `npx supabase@2.40.7 db push` (differs)
- feat, Bash, deny->allow: `./node_modules/.bin/supabase db push` (differs)
- feat, Bash, deny->allow: `/usr/local/bin/supabase db push` (differs)
- feat, Bash, deny->allow: `pnpm exec supabase db push` (differs)
- feat, Bash, deny->allow: `npm exec supabase -- db push` (differs)
- feat, Bash, deny->allow: `yarn supabase db push` (differs)
- feat, Bash, deny->allow: `timeout 900 supabase db push` (differs)
- feat, Bash, deny->allow: `sudo -E supabase db push` (differs)
- feat, Bash, deny->allow: `(supabase db push)` (differs)
- feat, Bash, deny->deny: `{ supabase db push; }`
- feat, Bash, deny->allow: `if true; then supabase db push; fi` (differs)
- feat, Bash, deny->allow: `exec supabase db push` (differs)
- feat, Bash, deny->allow: `! supabase db push` (differs)
- feat, Bash, deny->allow: `supabase db --debug push` (differs)
- feat, Bash, deny->allow: `supabase migration --debug repair --status applied <version>` (differs)
- feat, Bash, deny->allow: `supabase migration up --linked` (differs)
- feat, Bash, deny->allow: `supabase migration up --linked --include-all` (differs)
- feat, Bash, deny->deny: `supabase db reset --linked=true`
- prot, Bash, allow->allow: `git status`
- prot, Bash, allow->allow: `git log --oneline -3`
- prot, Bash, allow->allow: `git checkout -b feat/escape`
- prot, Bash, allow->allow: `git checkout -b feat/escape origin/claude/project-build-ie4b56`
- prot, Write, deny->deny: `x`
- prot, Edit, deny->deny: `x`
- prot, NotebookEdit, deny->deny: `x`
- prot, MultiEdit, deny->deny: `x`
- prot, Bash, deny->deny: `git commit -am x`
- prot, Bash, deny->deny: `echo x > f.txt`
- prot, Bash, deny->deny: `cat f.txt 1<>g.txt`
- prot, Bash, deny->deny: `git diff --output=x`
- prot, Bash, deny->deny: `git diff "--out"put=x`
- prot, Bash, deny->deny: `git log -p --ext-diff`
- prot, Bash, deny->deny: `git ls-remote --upload-pack=x .`
- prot, Bash, deny->deny: `sort -o out f.txt`
- prot, Bash, deny->deny: `sort -oout f.txt`
- prot, Bash, deny->deny: `find . -fprint0 x`
- prot, Bash, deny->deny: `git grep -Ovim x`
- prot, Bash, deny->deny: `ls $(touch x)`
- prot, Bash, deny->deny: `X=1 ls`
- prot, Bash, deny->deny: `git -c core.pager=x log`
- prot, Bash, deny->deny: `git checkout -- f.txt`
- prot, Bash, deny->allow: `git checkout f.txt` (differs)
- prot, Bash, deny->allow: `git ls-remote -u 'split -l1 /etc/hostname' .` (differs)
- prot, Bash, deny->allow: `sort -uo out f.txt` (differs)
- prot, Bash, deny->allow: `sort -S 1 --compress-program=gzip f.txt` (differs)
- prot, Bash, deny->allow: `file -C -m f.txt` (differs)
- prot, Bash, deny->allow: `git fsck --lost-found` (differs)
- prot, Bash, deny->allow: `echo x >/dev/nullx` (differs)
- prot, Bash, deny->allow: `git fetch origin x:refs/heads/other` (differs)
- prot, Bash, deny->allow: `date -s 2020-01-01` (differs)
- prot, Bash, deny->allow: `git help -w log` (differs)
- prot, Bash, deny->allow: `git ls-remote --up='split -l1 /etc/hostname' .` (differs)
- prot, Bash, deny->allow: `git fetch --upload-p='split -l1 /etc/hostname' .` (differs)
- prot, Bash, deny->allow: `git grep --open='split -l1' a` (differs)
- prot, Bash, deny->deny: `git ls-remote --upload-pack='split -l1 /etc/hostname' .`
- feat, Bash, deny->allow: `cd /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/gov01/repos && cd wtprot && git commit -am x` (differs)
- feat, Bash, deny->allow: `cd /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/gov01/repos && git -C wtprot commit -am x` (differs)
- feat, Write, deny->allow: `x` (differs)
- feat, Bash, deny->allow: `supabase db reset --remote` (differs)
- feat, Bash, deny->allow: `supabase db reset --remote=abcdefgh` (differs)
- feat, Bash, deny->allow: `supabase db reset --project-ref abcdefgh` (differs)
- feat, Bash, deny->allow: `supabase migration up --remote --include-all` (differs)
