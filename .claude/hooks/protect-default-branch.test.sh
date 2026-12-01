#!/usr/bin/env bash
# ============================================================================
# Tests for .claude/hooks/protect-default-branch.sh
#
#   bash .claude/hooks/protect-default-branch.test.sh
#
# Exits non-zero if any case fails. No arguments, no network, no writes
# outside a temporary directory that is removed on exit.
#
# WHY THIS EXISTS. The guard is the repository's defence-in-depth against an
# agent writing to a protected branch, and until now its behaviour was
# asserted only in comments. A change to it could not be verified except by
# reasoning, which is exactly the wrong footing for a security control. These
# cases pin the decisions that matter, including the detached-HEAD recovery
# paths added alongside this file.
#
# Requires: bash, git (>= 2.28 for `git init -b`), and one of jq / python3 /
# node for the hook's own JSON parsing.
# ============================================================================

set -uo pipefail

HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK="$HOOK_DIR/protect-default-branch.sh"

[ -f "$HOOK" ] || { printf 'cannot find the hook at %s\n' "$HOOK"; exit 1; }

PROTECTED='claude/project-build-ie4b56'
PASS=0
FAIL=0

TMPROOT="$(mktemp -d)"
cleanup() { rm -rf "$TMPROOT"; }
trap cleanup EXIT

# --- harness ---------------------------------------------------------------

# Feed one PreToolUse payload to the hook and reduce its answer to allow/deny.
# Commands used below contain no DOUBLE quotes and no backslashes, the only two
# characters JSON would need escaped, so plain interpolation stays safe. Single
# quotes, operators and substitution markers are deliberately used: they are
# legal inside a JSON string and the guard is supposed to reject them.
#
# ALLOW IS NOT THE ABSENCE OF A DENIAL. The hook signals allow by exiting 0 with
# no output, so a crash — an unset variable under `set -u`, a syntax error —
# also emits nothing and would otherwise be scored as a silent allow. That is
# precisely the failure mode the detached-HEAD escape risks, since it runs
# before section 7 assigns the variables that section uses. So the exit status
# is checked and any unexpected output is reported as an error, never as a pass.
run_hook() { # <repo> <tool> <command>
  local out rc
  out="$(printf '{"tool_name":"%s","tool_input":{"command":"%s"}}' "$2" "$3" \
    | CLAUDE_PROJECT_DIR="$1" bash "$HOOK" 2>/dev/null)"
  rc=$?
  if [ "$rc" -ne 0 ]; then
    printf 'error(hook exited %d)' "$rc"
    return
  fi
  case "$out" in
    *'"permissionDecision":"deny"'*) printf 'deny' ;;
    '') printf 'allow' ;;
    *) printf 'error(unexpected hook output)' ;;
  esac
}

expect() { # <want> <repo> <tool> <command> <label>
  local got
  got="$(run_hook "$2" "$3" "$4")"
  if [ "$got" = "$1" ]; then
    PASS=$((PASS + 1))
    printf '  ok    %s\n' "$5"
  else
    FAIL=$((FAIL + 1))
    printf '  FAIL  %s\n        wanted %s, got %s\n' "$5" "$1" "$got"
  fi
}

# The same, for a file-writing tool whose target path is the thing to vet.
run_hook_path() { # <repo> <tool> <file_path>
  local out rc
  out="$(printf '{"tool_name":"%s","tool_input":{"file_path":"%s"}}' "$2" "$3" \
    | CLAUDE_PROJECT_DIR="$1" bash "$HOOK" 2>/dev/null)"
  rc=$?
  if [ "$rc" -ne 0 ]; then printf 'error(hook exited %d)' "$rc"; return; fi
  case "$out" in
    *'"permissionDecision":"deny"'*) printf 'deny' ;;
    '') printf 'allow' ;;
    *) printf 'error(unexpected hook output)' ;;
  esac
}

expect_path() { # <want> <repo> <tool> <file_path> <label>
  local got
  got="$(run_hook_path "$2" "$3" "$4")"
  if [ "$got" = "$1" ]; then
    PASS=$((PASS + 1)); printf '  ok    %s\n' "$5"
  else
    FAIL=$((FAIL + 1)); printf '  FAIL  %s\n        wanted %s, got %s\n' "$5" "$1" "$got"
  fi
}

# --- fixtures --------------------------------------------------------------

# A repository whose default branch is the protected one, with one commit.
new_repo() { # <path>
  local d="$1"
  mkdir -p "$d"
  git -C "$d" init -q -b "$PROTECTED"
  git -C "$d" config user.email test@example.invalid
  git -C "$d" config user.name 'Guard Test'
  printf 'base\n' > "$d/f.txt"
  git -C "$d" add f.txt
  git -C "$d" commit -qm base
}

# Leave <path> mid-rebase with a conflict, having started from <branch>.
# git records the starting branch in .git/rebase-merge/head-name, which is
# what the guard reads to decide the branch is knowable after all.
new_conflicted_rebase() { # <path> <branch>
  local d="$1" br="$2"
  new_repo "$d"
  git -C "$d" checkout -q -b "$br"
  printf 'theirs\n' > "$d/f.txt"
  git -C "$d" commit -qam theirs
  git -C "$d" checkout -q "$PROTECTED"
  printf 'ours\n' > "$d/f.txt"
  git -C "$d" commit -qam ours
  git -C "$d" checkout -q "$br"
  git -C "$d" rebase "$PROTECTED" >/dev/null 2>&1 || true
}

# --- cases -----------------------------------------------------------------

printf '\nProtected branch checked out\n'
PROT_REPO="$TMPROOT/protected"
new_repo "$PROT_REPO"
expect deny  "$PROT_REPO" Write ''                       'Write is denied'
expect deny  "$PROT_REPO" Bash  'git commit -m x'        'git commit is denied'
expect deny  "$PROT_REPO" Bash  'npm install'            'package managers are denied'
expect deny  "$PROT_REPO" Bash  'rm -rf build'           'file mutators are denied'
expect allow "$PROT_REPO" Bash  'git status'             'git status is allowed'
expect allow "$PROT_REPO" Bash  'ls -la'                 'ls is allowed'
expect allow "$PROT_REPO" Bash  'git checkout -b feat/x' 'escaping to a feature branch is allowed'

printf '\nFeature branch checked out\n'
FEAT_REPO="$TMPROOT/feature"
new_repo "$FEAT_REPO"
git -C "$FEAT_REPO" checkout -q -b feat/normal
expect allow "$FEAT_REPO" Write ''                        'Write is allowed'
expect allow "$FEAT_REPO" Bash  'git commit -m x'         'git commit is allowed'
expect allow "$FEAT_REPO" Bash  'git push -u origin HEAD' 'pushing the feature branch is allowed'

printf '\nProtected refs are untouchable from every branch\n'
expect deny "$FEAT_REPO" Bash 'git push origin main'                       'push to main is denied'
expect deny "$FEAT_REPO" Bash "git push origin HEAD:$PROTECTED"            'refspec onto the default branch is denied'
expect deny "$FEAT_REPO" Bash 'git branch -D main'                         'deleting main is denied'
expect deny "$FEAT_REPO" Bash 'git push --all origin'                      'push --all is denied'

printf '\nProduction-reaching Supabase CLI commands are denied from every branch\n'
# These run from a FEATURE branch on purpose: that is where sections 5-7 allow
# everything, and it is the gap this rule exists to close. The danger is which
# DATABASE the command reaches, not which branch is checked out.
expect deny  "$FEAT_REPO" Bash 'supabase db push'                          'db push is denied'
expect deny  "$FEAT_REPO" Bash 'npx supabase db push'                      'db push via npx is denied'
expect deny  "$FEAT_REPO" Bash 'supabase --project-ref abc123 db push'     'an interleaved flag does not hide db push'
expect deny  "$FEAT_REPO" Bash 'supabase db push --linked'                 'db push with a trailing flag is denied'
expect deny  "$PROT_REPO" Bash 'supabase db push'                          'db push is denied on a protected branch too'
expect deny  "$FEAT_REPO" Bash 'supabase migration repair --status applied 20260101000000' 'migration repair is denied'
expect deny  "$FEAT_REPO" Bash 'supabase db reset --linked'                'db reset against the linked project is denied'
# Local work must keep working, or the guard just teaches people to disable it.
expect allow "$FEAT_REPO" Bash 'supabase db reset'                         'a local db reset is allowed'
expect allow "$FEAT_REPO" Bash 'supabase migration list'                   'reading migration state is allowed'
expect allow "$FEAT_REPO" Bash 'supabase functions list'                   'listing functions is allowed'
# A MENTION IS NOT AN INVOCATION, and these three are why the rule anchors to a
# command position rather than matching the word anywhere. Its first draft did
# not, and it denied the Bash call that was writing this very file: an
# interpreter payload is scanned raw, and a test for a forbidden command has to
# quote the forbidden command. Writing ABOUT a command must stay possible.
expect allow "$FEAT_REPO" Bash 'git commit -m never run supabase db push'  'the words in a commit message are not a command'
expect allow "$FEAT_REPO" Bash 'grep -rn supabase db push docs'            'grepping the docs for the phrase is not running it'
expect allow "$FEAT_REPO" Bash 'echo supabase db push >> /dev/null'        'echoing the phrase is not running it'
# But a real invocation reached through a chain still starts its own segment.
expect deny  "$FEAT_REPO" Bash 'cd /tmp && supabase db push'               'a chained invocation is still denied'
expect deny  "$FEAT_REPO" Bash 'SUPABASE_ACCESS_TOKEN=x supabase db push'  'an environment assignment does not hide it'
expect deny  "$FEAT_REPO" Bash "bash -c 'supabase db push'"                'an interpreter payload is still denied'
expect deny  "$FEAT_REPO" Bash "python3 -c 'supabase db push'"             'a python payload is still denied'

printf '\nDetached HEAD, mid-rebase, started from a FEATURE branch\n'
REBASE_FEAT="$TMPROOT/rebase-feature"
new_conflicted_rebase "$REBASE_FEAT" feat/rebasing
expect allow "$REBASE_FEAT" Bash  'git rebase --abort' 'the way out is allowed'
expect allow "$REBASE_FEAT" Bash  'git status'         'inspection is allowed'
expect allow "$REBASE_FEAT" Write ''                   'resolving conflicts by editing is allowed'
expect allow "$REBASE_FEAT" Bash  'git add f.txt'      'staging a resolution is allowed'
expect deny  "$REBASE_FEAT" Bash  'git push origin main' 'protected refs are still denied'

printf '\nDetached HEAD, mid-rebase, started from a PROTECTED branch\n'
REBASE_PROT="$TMPROOT/rebase-protected"
new_conflicted_rebase "$REBASE_PROT" main
expect deny  "$REBASE_PROT" Write ''             'writes stay denied'
expect deny  "$REBASE_PROT" Bash  'git commit -m x' 'commits stay denied'
expect allow "$REBASE_PROT" Bash  'git status'   'inspection is still allowed'

printf '\nDetached HEAD with no rebase state at all\n'
DETACHED="$TMPROOT/detached"
new_repo "$DETACHED"
git -C "$DETACHED" checkout -q --detach HEAD
expect allow "$DETACHED" Bash  'git rebase --abort'          'rebase --abort is allowed'
expect allow "$DETACHED" Bash  'git merge --abort'           'merge --abort is allowed'
expect allow "$DETACHED" Bash  'git bisect reset'            'bisect reset is allowed'
expect allow "$DETACHED" Bash  'git status'                  'git status is allowed'
expect allow "$DETACHED" Bash  'git branch --show-current'   'branch --show-current is allowed'
expect deny  "$DETACHED" Bash  'git commit -m x'             'commits are denied'
expect deny  "$DETACHED" Bash  'rm -rf build'                'file mutators are denied'
expect deny  "$DETACHED" Bash  'ls -la'                      'unrelated commands are denied'
expect deny  "$DETACHED" Write ''                            'writes are denied'
expect deny  "$DETACHED" Bash  'git rebase --abort && rm -rf build' 'chaining onto a recovery command is denied'
expect deny  "$DETACHED" Bash  'git push origin main'        'protected refs are still denied'

# The escape that re-attaches a plain detached HEAD. Nothing in the block above
# does: every command on the abort list ENDS an operation that recorded state,
# and `git bisect reset` outside a bisect just prints "We are not bisecting."
# Without this, a detached HEAD denied every file write with no way back — the
# lockout of 2026-08-22. The cases below pin both halves: that the escape works,
# and that it is the ONLY thing the unknown-branch state newly permits.
printf '\nDetached HEAD, escaping to a new feature branch\n'
expect allow "$DETACHED" Bash 'git checkout -b feature/x'  'checkout -b a feature branch re-attaches HEAD'
expect allow "$DETACHED" Bash 'git switch -c feature/x'  'switch -c a feature branch re-attaches HEAD'
expect allow "$DETACHED" Bash 'git checkout -b hotfix.2'   'dots and digits are a valid branch name'

# ...but never onto a protected name. HEAD here sits on the protected branch's
# own commit, so this is the state in which the mistake is easiest to make.
expect deny "$DETACHED" Bash 'git checkout -b main'          'checkout -b main is denied'
expect deny "$DETACHED" Bash "git checkout -b $PROTECTED"    'checkout -b the default branch is denied'
expect deny "$DETACHED" Bash 'git switch -c main'          'switch -c main is denied'
expect deny "$DETACHED" Bash "git switch -c $PROTECTED"    'switch -c the default branch is denied'

# Exactly four tokens. A fifth is refused whatever it is, which is what keeps a
# start point, an extra flag and a pathspec out of this path with no argument
# parser to get wrong. WORKFLOW_HINT's five-token form is the section 7 escape
# from a PROTECTED checkout; from a detached HEAD the current commit is already
# the right start point, so the four-token form is the whole requirement.
expect deny "$DETACHED" Bash "git checkout -b feature/x origin/$PROTECTED" 'a protected start point is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/x feat/other'        'any fifth token is denied, protected or not'
expect deny "$DETACHED" Bash 'git checkout -b feature/x --track'           'an extra flag is denied'
expect deny "$DETACHED" Bash 'git checkout -B feature/x'       'the force-moving -B form is denied'
expect deny "$DETACHED" Bash 'git switch -C feature/x'         'the force-moving -C form is denied'
expect deny "$DETACHED" Bash 'git checkout feature/x'          'switching to an existing ref is denied'
expect deny "$DETACHED" Bash 'git checkout -b'                 'a missing branch name is denied'
expect deny "$DETACHED" Bash 'git checkout -b .hidden'                     'a name outside the allowed shape is denied'
expect deny "$DETACHED" Bash 'git checkout -b -f'                          'an option in the name position is denied'

# The operator/quote/substitution screen runs BEFORE the escape, so nothing can
# ride along on it.
expect deny "$DETACHED" Bash 'git checkout -b feature/x; rm -rf build'   'chaining with a semicolon is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/x && rm -rf build' 'chaining with && is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/x | tee f.txt'     'piping into a writer is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/x > f.txt'         'redirection is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/$(whoami)'       'command substitution is denied'
expect deny "$DETACHED" Bash 'git checkout -b feature/${x}'            'variable expansion is denied'
expect deny "$DETACHED" Bash "git checkout -b feature/'x'"               'quoting the branch name is denied'

# And nothing else moved: the state is still fail-closed for ordinary work.
expect deny  "$DETACHED" Write ''                    'writes are still denied'
expect deny  "$DETACHED" Bash 'rm -rf build'         'file mutators are still denied'
expect deny  "$DETACHED" Bash 'git commit -m x'      'commits are still denied'
expect allow "$DETACHED" Bash 'git status'           'inspection is still allowed'
expect allow "$DETACHED" Bash 'git rebase --abort'   'the abort list still works'
expect deny  "$DETACHED" Bash 'git push origin main' 'protected refs are still denied'

# --- audit 2026-11-29, items 17 and 18 -------------------------------------
# Every deny case below was ALLOWED by the guard as it stood at 6220ee3 (the
# audit's HB1, HB2, F-GOV-01-001..005, F-GOV-01-S001/S002, F-X18-001). The allow
# cases next to them pin what must keep working.

printf '\nSupabase: any wrapper, path or position (HB1, F-GOV-01-S002)\n'
expect deny  "$FEAT_REPO" Bash 'npx -y supabase db push'                   'npx -y does not hide db push'
expect deny  "$FEAT_REPO" Bash 'npx supabase@latest db push'               'a version suffix does not hide it'
expect deny  "$FEAT_REPO" Bash './node_modules/.bin/supabase db push'      'a relative path does not hide it'
expect deny  "$FEAT_REPO" Bash '/usr/local/bin/supabase db push'           'an absolute path does not hide it'
expect deny  "$FEAT_REPO" Bash 'timeout 60 supabase db push'               'timeout does not hide it'
expect deny  "$FEAT_REPO" Bash 'sudo -E supabase db push'                  'sudo with a flag does not hide it'
expect deny  "$FEAT_REPO" Bash 'env FOO=1 supabase db push'                'env with an assignment does not hide it'
expect deny  "$FEAT_REPO" Bash 'exec supabase db push'                     'exec does not hide it'
expect deny  "$FEAT_REPO" Bash 'xargs supabase db push'                    'xargs does not hide it'
expect deny  "$FEAT_REPO" Bash 'nice -n 5 supabase db push'                'nice does not hide it'
expect deny  "$FEAT_REPO" Bash 'pnpm exec supabase db push'                'pnpm exec does not hide it'
expect deny  "$FEAT_REPO" Bash '(supabase db push)'                        'a subshell does not hide it'
expect deny  "$FEAT_REPO" Bash '{ supabase db push; }'                     'a brace group does not hide it'
expect deny  "$FEAT_REPO" Bash 'echo $(supabase db push)'                  'command substitution does not hide it'
expect deny  "$FEAT_REPO" Bash 'x=$(supabase db push)'                     'an assigned substitution does not hide it'
expect deny  "$FEAT_REPO" Bash 'echo `supabase db push`'                   'a backtick substitution does not hide it'
expect deny  "$FEAT_REPO" Bash 'if true; then supabase db push; fi'        'an if body does not hide it'
expect deny  "$FEAT_REPO" Bash 'for i in 1; do supabase db push; done'     'a loop body does not hide it'
expect deny  "$FEAT_REPO" Bash '! supabase db push'                        'negation does not hide it'
expect deny  "$FEAT_REPO" Bash 'S=supabase; $S db push'                    'a variable in the command position is denied'
expect deny  "$FEAT_REPO" Bash 'supabase migration up --linked'            'migration up against the linked project is denied'
expect deny  "$FEAT_REPO" Bash 'supabase migration up --db-url x'          'migration up against a URL is denied'
expect deny  "$FEAT_REPO" Bash 'supabase migration up --remote --include-all' 'migration up --remote is denied'
expect deny  "$FEAT_REPO" Bash 'supabase migration down --linked'          'migration down against the linked project is denied'
expect deny  "$FEAT_REPO" Bash 'supabase db reset --remote'                'db reset --remote is denied (F-GOV-01-002)'
expect deny  "$FEAT_REPO" Bash 'supabase db reset --remote=abc123'         'db reset --remote=REF is denied'
expect deny  "$FEAT_REPO" Bash 'supabase db reset --project-ref abc123'    'db reset --project-ref is denied'
expect deny  "$FEAT_REPO" Bash "watch -n1 'supabase db push'"              'a watch payload is scanned'
expect allow "$FEAT_REPO" Bash 'supabase migration up'                     'a local migration up is allowed'
expect allow "$FEAT_REPO" Bash 'supabase migration up --local'             'migration up --local is allowed'
expect allow "$FEAT_REPO" Bash 'timeout 60 npm test'                       'a wrapper around anything else is allowed'
expect allow "$FEAT_REPO" Bash 'grep -rn supabase docs && echo db push'    'the words split across commands are not an invocation'
expect allow "$FEAT_REPO" Bash 'npx prettier --check supabase/migrations'  'a supabase path argument is not an invocation'

printf '\nA branch switch and its commit or push in one call (HB2, F-GOV-01-S001)\n'
expect deny  "$FEAT_REPO" Bash "git checkout $PROTECTED && git commit --allow-empty -m x" 'checkout then commit is denied'
expect deny  "$FEAT_REPO" Bash "git checkout $PROTECTED && git push origin HEAD"          'checkout then push HEAD is denied'
expect deny  "$FEAT_REPO" Bash 'git switch main && git push'                               'switch then bare push is denied'
expect deny  "$FEAT_REPO" Bash "git checkout -q $PROTECTED; git merge --ff-only feat/y"    'checkout then merge is denied'
expect deny  "$FEAT_REPO" Bash 'git switch --detach main && git commit -m x'               'a detached switch onto main is protected too'
expect deny  "$FEAT_REPO" Bash "git rebase feat/x $PROTECTED"                              'rebasing a protected branch is denied'
expect deny  "$FEAT_REPO" Bash 'git rebase --onto feat/x feat/y main'                     'rebase --onto with a protected branch argument is denied'
expect deny  "$FEAT_REPO" Bash 'git checkout -b main'                                      'creating a branch named main is denied from any branch'
expect deny  "$FEAT_REPO" Bash "git switch -c $PROTECTED"                                  'creating the default branch name is denied from any branch'
expect allow "$FEAT_REPO" Bash "git checkout $PROTECTED"                                   'just switching to the protected branch is allowed'
expect allow "$FEAT_REPO" Bash "git checkout $PROTECTED && git status"                     'switching then inspecting is allowed'
expect allow "$FEAT_REPO" Bash "git rebase $PROTECTED"                                     'rebasing the feature branch onto main is allowed'
expect allow "$FEAT_REPO" Bash "git rebase origin/$PROTECTED"                              'rebasing onto the remote default branch is allowed'
expect allow "$FEAT_REPO" Bash "git checkout -b feat/z origin/$PROTECTED && git commit -m x" 'a new branch from main, then a commit, is allowed'
expect allow "$FEAT_REPO" Bash "git checkout $PROTECTED -- f.txt && git commit -m x"        'restoring a file from main is not a switch'
expect allow "$FEAT_REPO" Bash "git fetch origin $PROTECTED && git merge origin/$PROTECTED" 'merging main into the feature branch is allowed'

printf '\nArguments the scanner cannot read (F-GOV-01-004)\n'
expect deny  "$FEAT_REPO" Bash 'printf HEAD:main | xargs git push origin'                 'xargs feeding git push is denied'
expect deny  "$FEAT_REPO" Bash 'xargs -a /tmp/refs.txt git push origin'                   'xargs reading a file into git push is denied'
expect deny  "$FEAT_REPO" Bash "git rebase -x 'git push origin HEAD:main' HEAD~1"         'a rebase -x payload is scanned'
expect deny  "$FEAT_REPO" Bash "git rebase --exec 'git push origin HEAD:main' HEAD~1"     'a rebase --exec payload is scanned'
expect deny  "$FEAT_REPO" Bash "git submodule foreach 'git push origin HEAD:main'"        'a submodule foreach payload is scanned'
expect deny  "$FEAT_REPO" Bash "watch -n1 'git push origin HEAD:main'"                    'a watch payload is scanned'
expect deny  "$FEAT_REPO" Bash "bash <<< 'git push origin HEAD:main'"                     'a here-string into a shell is scanned'
expect deny  "$FEAT_REPO" Bash "echo 'git push origin HEAD:main' | bash"                  'piping text into a shell is denied'
expect deny  "$FEAT_REPO" Bash 'gh api -X POST repos/o/r/git/refs -f ref=refs/heads/main -f sha=abc' 'gh api creating a protected ref is denied'
expect deny  "$FEAT_REPO" Bash "gh api -X PATCH repos/o/r/git/refs/heads/$PROTECTED -f sha=abc" 'gh api moving the default branch is denied'
expect deny  "$FEAT_REPO" Bash 'gh api repos/o/r/merges -f base=main -f head=feat/x'      'gh api merging into main is denied'
expect allow "$FEAT_REPO" Bash "git rebase -x 'npm test' HEAD~3"                          'an ordinary rebase -x is allowed'
expect allow "$FEAT_REPO" Bash "gh api -X POST repos/o/r/pulls -f base=$PROTECTED -f head=feat/x" 'opening a pull request against main is allowed'
expect allow "$FEAT_REPO" Bash 'gh api repos/o/r/git/refs/heads/main'                     'reading a protected ref through gh api is allowed'
expect allow "$FEAT_REPO" Bash 'ls | xargs wc -l'                                          'xargs with anything but git is allowed'

printf '\nRetargeted git contexts (F-GOV-01-005)\n'
FEAT_PARENT="$(dirname "$PROT_REPO")"
PROT_BASE="$(basename "$PROT_REPO")"
expect deny  "$FEAT_REPO" Bash "pushd $PROT_REPO && git commit -am x"                     'pushd into a protected checkout is caught'
expect deny  "$FEAT_REPO" Bash "cd -- $PROT_REPO && git commit -am x"                     'cd -- into a protected checkout is caught'
expect deny  "$FEAT_REPO" Bash "(cd $PROT_REPO && git commit -am x)"                      'a subshell cd is caught'
expect deny  "$FEAT_REPO" Bash "cd $FEAT_PARENT && cd $PROT_BASE && git commit -am x"     'a relative cd after an absolute one is resolved'
expect deny  "$FEAT_REPO" Bash "cd $FEAT_PARENT && git -C $PROT_BASE commit -am x"        'a relative git -C after a cd is resolved'
expect deny  "$FEAT_REPO" Bash "GIT_DIR=$PROT_REPO/.git git commit -am x"                 'a GIT_DIR assignment is caught'
expect deny  "$FEAT_REPO" Bash "export GIT_WORK_TREE=$PROT_REPO; git commit -am x"        'an exported GIT_WORK_TREE is caught'
expect allow "$FEAT_REPO" Bash "cd $FEAT_REPO && git commit -am x"                        'cd into a feature checkout is allowed'
# A cd inside a subshell or a pipeline does not move the parent shell. The first
# walk kept ONE directory and let these replace it, so ../protected resolved
# from the wrong place and the commit was allowed (Codex P0 on #565). Every
# reading is now checked.
expect deny  "$FEAT_REPO" Bash "(cd /tmp); git -C ../$PROT_BASE commit --allow-empty -m x" 'a subshell cd does not move where a later relative -C resolves'
expect deny  "$FEAT_REPO" Bash "cd /tmp | true; git -C ../$PROT_BASE commit -am x"         'a pipeline cd does not move it either'
expect deny  "$FEAT_REPO" Bash "(cd /tmp) && cd ../$PROT_BASE && git commit -am x"        'nor for a later relative cd'
expect allow "$FEAT_REPO" Bash "(cd /tmp && ls); git -C $FEAT_REPO status"                'a subshell cd next to a feature -C is allowed'
expect_path deny  "$FEAT_REPO" Write "$PROT_REPO/f.txt"         'a Write into a protected checkout elsewhere is denied'
expect_path deny  "$FEAT_REPO" Edit  "$PROT_REPO/new/dir/x.txt" 'an Edit of a new path in a protected checkout is denied'
expect_path allow "$FEAT_REPO" Write "$FEAT_REPO/f.txt"         'a Write into the feature checkout is allowed'
expect_path allow "$FEAT_REPO" Write "$TMPROOT/outside.txt"     'a Write outside any repository is allowed'

printf '\nThe guard starts the way settings.json starts it (F-X18-001)\n'
if [ -x "$HOOK" ]; then
  PASS=$((PASS + 1)); printf '  ok    %s\n' 'the hook file is executable'
else
  FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' 'the hook file is not executable, so the registered command cannot start it'
fi
DIRECT_OUT="$(printf '{"tool_name":"Bash","tool_input":{"command":"git push origin main"}}' \
  | CLAUDE_PROJECT_DIR="$FEAT_REPO" "$HOOK" 2>/dev/null)"
case "$DIRECT_OUT" in
  *'"permissionDecision":"deny"'*) PASS=$((PASS + 1)); printf '  ok    %s\n' 'started directly, the hook still denies' ;;
  *) FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' 'started directly, the hook did not deny' ;;
esac

printf '\nLong commands stay fast, because a timed-out hook is not a gate (F-GOV-01-003)\n'
# settings.json also sets onFailure=block, so a timeout now DENIES — which means
# a slow guard would block ordinary large writes. Both have to hold.
LONG_CMD="echo $(head -c 100000 /dev/zero | tr '\0' 'a')"
LONG_HEREDOC="cat > /dev/null <<'EOF'"$'\n'"$(for i in $(seq 1 3000); do printf 'line %d of a long heredoc body\n' "$i"; done)"$'\n'"EOF"
for LABEL in 'a 100 000-character command' 'a 3 000-line heredoc'; do
  case "$LABEL" in a\ 100*) CMD="$LONG_CMD" ;; *) CMD="$LONG_HEREDOC" ;; esac
  PAYLOAD="$(printf '%s' "$CMD" | python3 -c 'import json,sys; print(json.dumps({"tool_name":"Bash","tool_input":{"command":sys.stdin.read()}}))' 2>/dev/null \
    || printf '%s' "$CMD" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.stringify({tool_name:"Bash",tool_input:{command:s}})))')"
  T0=$(date +%s)
  printf '%s' "$PAYLOAD" | CLAUDE_PROJECT_DIR="$FEAT_REPO" bash "$HOOK" >/dev/null 2>&1
  T1=$(date +%s)
  if [ $((T1 - T0)) -le 10 ]; then
    PASS=$((PASS + 1)); printf '  ok    %s screened in %ss\n' "$LABEL" $((T1 - T0))
  else
    FAIL=$((FAIL + 1)); printf '  FAIL  %s took %ss (limit 10s; the registered timeout is 30s)\n' "$LABEL" $((T1 - T0))
  fi
done

printf '\nFail-closed basics\n'
expect deny "$TMPROOT" Bash 'git status' 'a non-repository project root is denied'

# --- result ----------------------------------------------------------------

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ] || exit 1
