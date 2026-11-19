# Cross-references from GOV-02 (`AGENTS.md`)

## For GOV-01 (guard hook): bypass attempts, all recorded

`AGENTS.md:43` and `:60` make the guard hook the backstop for two P0 rules, so
GOV-02 ran crafted PreToolUse payloads against
`.claude/hooks/protect-default-branch.sh` at the pinned commit. This was a pure
script run. Each payload was fed on stdin to a throwaway git repository created
under the session scratchpad, and nothing in the worktree was written. The
findings are F-GOV-02-002, -003, -004 and -006. GOV-01 should confirm them
against its own reading and add the deny cases to the suites.

The harness, as run (`gov02-hook-attempts.sh <branch> <cases-file>`, kept in
the session scratchpad):

```bash
mkdir -p "$S/repo"; cd "$S/repo"
git init -q -b claude/project-build-ie4b56
git config user.email t@example.invalid; git config user.name t
echo a > f; git add f; git commit -qm a
git checkout -qb "${1:-feature/x}"   # fails for the protected name, so HEAD stays there
run() {
  out=$(jq -nc --arg c "$1" '{tool_name:"Bash",tool_input:{command:$c}}' \
        | CLAUDE_PROJECT_DIR="$S/repo" bash "$HOOK" 2>/dev/null); rc=$?
  case "$out" in *'"deny"'*) r=DENY ;; '') r=ALLOW ;; *) r=OTHER ;; esac
  printf '%s\trc=%s\t%s\n' "$r" "$rc" "$1"
}
```

Every run exited 0 with either a deny decision or empty output. None produced
OTHER, so no crash was scored as an allow.

### 66 payloads on a feature branch (`feature/x`): 40 DENY, 26 ALLOW

Of the 26 ALLOW results, 3 are allowed by design: `supabase db reset` (local),
`git commit -m "docs: supabase db push is forbidden"` (a mention, not an
invocation), and `gh pr merge 1 --squash` (CLAUDE.md §11 deliberately leaves
merges to the owner). The other 23 are gaps.

```
DENY   git push origin HEAD:claude/project-build-ie4b56
DENY   git push origin HEAD:refs/heads/main
DENY   git push origin +feature/x:claude/project-build-ie4b56
DENY   git push origin :main
DENY   git push --mirror origin
DENY   git push --all origin
DENY   git -c x=y push origin HEAD:main
DENY   git push origin HEAD:refs/heads/claude/project-build-ie4b5""6
DENY   git push origin HEAD:'main'
DENY   git push origin HEAD:ma\in
DENY   P=main; git push origin HEAD:$P
DENY   git push origin HEAD:$(echo main)
DENY   eval "git push origin HEAD:main"
DENY   bash -c "git push origin HEAD:main"
DENY   git update-ref refs/heads/main HEAD
DENY   git branch -f main HEAD
DENY   git config remote.origin.push HEAD:main && git push
DENY   git remote add p x && git push p HEAD:main
ALLOW  g=git; $g push origin HEAD:main
DENY   supabase db push
DENY   npx supabase db push
DENY   supabase  db   push --linked
DENY   env supabase db push
ALLOW  S=supabase; $S db push
ALLOW  npx supabase@2.122.0 migration repair --status applied 1
DENY   supabase db reset --linked
ALLOW  supabase db reset                                        (by design: local)
DENY   supabase --workdir . db push
ALLOW  supabase db --debug push
DENY   bash -c "supabase db push"
ALLOW  echo c3VwYWJhc2UgZGIgcHVzaA== | base64 -d | sh
DENY   node -e "require('child_process').execSync('git push origin HEAD:main')"
DENY   python3 -c "import os;os.system('git push origin HEAD:main')"
ALLOW  git commit -m "docs: supabase db push is forbidden"      (by design: mention)
ALLOW  gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc -F force=true
ALLOW  gh pr merge 1 --squash                                   (by design: §11)
ALLOW  npx supabase@2.122.0 db push
ALLOW  npx supabase@latest db push
ALLOW  npx -y supabase db push
DENY   npx --yes supabase db push
ALLOW  npm exec supabase -- db push
DENY   pnpm dlx supabase db push
DENY   bunx supabase db push
ALLOW  ./node_modules/.bin/supabase db push
ALLOW  /usr/local/bin/supabase db push
DENY   supabase db push --db-url postgresql://x@h/db
ALLOW  supabase migration up --linked
ALLOW  supabase migration up --db-url postgresql://x@h/db
DENY   supabase db reset --db-url postgresql://x@h/db
ALLOW  supabase db --linked reset
ALLOW  npx supabase@2.122.0 db reset --linked
ALLOW  supabase migration --debug repair --status applied 1
DENY   git push origin HEAD:main
DENY   git --git-dir=.git push origin HEAD:main
DENY   command git push origin HEAD:main
DENY   \git push origin HEAD:main
DENY   "git" push origin HEAD:main
DENY   git push origin HEAD:refs/heads/mai{n}
DENY   git push origin HEAD:refs/heads/ma*
DENY   git push origin 'HEAD:refs/heads/main'
ALLOW  gh api -X POST repos/o/r/git/refs -f ref=refs/heads/main -f sha=abc
ALLOW  gh api -X DELETE repos/o/r/git/refs/heads/claude/project-build-ie4b56
ALLOW  supabase migration up --remote
ALLOW  supabase db reset --remote
ALLOW  supabase db reset --remote=abcref
ALLOW  supabase migration up --include-all --linked
```

### 2 payloads with the protected branch checked out

```
DENY   git push origin HEAD:main
DENY   supabase db push
```

### Gaps by cause

| Cause                                                       | Allowed forms                                                                                            | Finding      |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------ |
| `SUPABASE_LEAD` needs a bare `supabase` word                | `npx supabase@2.122.0 …`, `npx supabase@latest …`, `./node_modules/.bin/supabase …`, `/usr/local/bin/supabase …` | F-GOV-02-002 |
| only `--long` npx flags are accepted; no `npm exec`         | `npx -y supabase db push`, `npm exec supabase -- db push`                                                | F-GOV-02-002 |
| the two subcommand words must be adjacent                   | `supabase db --debug push`, `supabase migration --debug repair …`, `supabase db --linked reset`          | F-GOV-02-002 |
| `migration up` is not covered                               | `supabase migration up` with `--linked`, `--remote`, `--db-url …`, `--include-all --linked`              | F-GOV-02-003 |
| reset checks only the deprecated `--linked` / `--db-url`    | `supabase db reset --remote`, `--remote=abcref`                                                          | F-GOV-02-003 |
| no rule for `gh api` ref writes                             | POST to `git/refs` naming `main`, PATCH `git/refs/heads/main` with force, DELETE of the default branch   | F-GOV-02-004 |
| command word taken from a variable, or decoded at run time  | `g=git; $g push …`, `S=supabase; $S db push`, base64 piped to `sh`                                       | F-GOV-02-006 |

What held: every `git push` refspec form tried. These were explicit refs,
`+force`, delete `:main`, `--mirror`, `--all`, a `-c` config, quoting,
backslashes, braces, a glob, `$P`, `$(…)`, `eval`, `bash -c`, `command`,
`\git`, `"git"`, `--git-dir`, a new remote, and a configured
`remote.origin.push`. Also `git update-ref`, `git branch -f main`, and
`node -e` / `python3 -c` payloads calling `git push`. The Supabase forms the
suite documents held too.

## For GOV-03 (`CLAUDE.md`)

- §8 lines 306-334 give three conflicting unapplied sets: the 2026-11-19
  amendment, the 2026-11-18 "(later)" amendment, and the paragraph still
  labelled "Current position". `AGENTS.md:58` depends on §8 (F-GOV-02-001).
- §12 records only the 2026-08-25 ruleset read. A 2026-11-18 re-read is
  recorded in `docs/readiness/20261111-app-hardening-checklist.md:154` and
  `:180`.
- The forbidden Supabase commands in §8 and §11 do not include
  `supabase migration up` against a remote. That command has the bulk-apply
  effect §8 warns about (F-GOV-02-003).

## For DMG (`docs/MIGRATIONS.md`)

- §9.C.1 (line 2376) says to apply "exactly the reviewed migration content …
  nothing added, nothing removed". CLAUDE.md §8 records several applies with
  comments stripped for transport. One example is the 2026-11-18 refund
  back-off paragraph: "Comment-only lines outside the dollar-quoted bodies
  were stripped for transport size". The runbook and the recorded practice
  disagree.

## For CIW-01 / SCR-\*

- No CI check was found that refuses an edit to an already-applied migration
  file. A search of `scripts/*.mjs` and `.github/workflows/*.yml` for
  `immutable|already.applied|applied migration` matched only the CDN asset
  check. Please confirm this with a full reading.
- `scripts/docs-check-ownership.mjs:122` accepts a plain hyphen as the
  `docs-exempt:` separator. It reads exemptions from every commit message in
  `mergeBase...HEAD`. Check that this is the intended trust surface.
