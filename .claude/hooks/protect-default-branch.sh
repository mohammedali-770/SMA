#!/usr/bin/env bash
# ============================================================================
# Spicy Meal (SMA) — protected-branch change-control guard
#
# Claude Code PreToolUse hook. Registered in .claude/settings.json for the
# Bash, Edit, Write, MultiEdit and NotebookEdit tools.
#
# Purpose (see CLAUDE.md):
#   1. While a PROTECTED branch is checked out, deny every tool call that can
#      modify repository state (file writes, git state changes, package/skill
#      installs, output redirection, interpreters). Only read-only inspection
#      commands are allowed.
#   2. From ANY branch, deny git commands that push to, update, delete or
#      force-move a protected ref (explicit refspecs included), and the two
#      Supabase CLI commands CLAUDE.md §8 calls permanently forbidden
#      (`db push`, `migration repair`) plus `db reset` and `migration up/down`
#      against a remote — none of which are git, and all of which reach
#      Production from any branch. A command that switches to a protected
#      branch is screened as protected-branch work from its start (2026-12-01).
#   3. Fail CLOSED: unparseable hook input, missing tool name, unverifiable
#      project root, or an undeterminable current branch => deny.
#   4. Stay RECOVERABLE while failing closed. A conflicted rebase detaches
#      HEAD, and denying everything in that state also denied `git rebase
#      --abort`, which permanently locked the session out of git. The branch
#      is now recovered from the rebase state when git recorded it, and when
#      it genuinely cannot be recovered a short allowlist of abort/reset
#      commands is permitted so the state can be ended — plus an escape to a
#      new, non-protected branch, which is the only thing that re-attaches a
#      PLAIN detached HEAD. See section 5b.
#
# Protected branches:
#   - claude/project-build-ie4b56   (default / production branch)
#   - main
#
# This guard is DEFENSE-IN-DEPTH for agent sessions only. The authoritative,
# non-bypassable control is a server-side GitHub Ruleset / branch protection
# managed by the repository owner. Do not weaken or remove this script
# without explicit owner approval.
#
# Denials use the structured PreToolUse decision (permissionDecision=deny)
# so the agent receives a clear, actionable reason. Allowed calls exit 0
# with no output and fall through to the normal permission flow.
#
# Tests (run with bash, or directly — both are executable):
#   .claude/hooks/protect-default-branch.test.sh   behaviour, incl. the 2026-11-29
#                                                  audit's bypasses and timing
#   .claude/hooks/test-protect-default-branch.sh   each JSON parser, none, no awk
# ============================================================================

set -u
set -f  # no pathname expansion anywhere in this script (safe tokenizing)

PROTECTED_BRANCHES='claude/project-build-ie4b56 main'
DEFAULT_BRANCH='claude/project-build-ie4b56'

WORKFLOW_HINT="Create a new feature branch from origin/${DEFAULT_BRANCH} (for example: git checkout -b <purpose-branch> origin/${DEFAULT_BRANCH}) and submit the change through a pull request that waits for explicit owner approval."

# NOTE: deny reasons are built ONLY from fixed strings in this file — never
# from tool input — so the emitted JSON cannot be broken or injected into.
DENY_SUFFIX=''           # fixed text, set only by this script (section 5)
SWITCHES_TO_PROTECTED=0  # set in section 4 when a Bash command switches onto one
deny() {
  printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s%s"}}\n' "$1" "$DENY_SUFFIX"
  exit 0
}

allow() { exit 0; }

is_protected() {
  local b
  for b in $PROTECTED_BRANCHES; do
    [ "$1" = "$b" ] && return 0
  done
  return 1
}

# ---------------------------------------------------------------------------
# 1. Read + parse the hook input (fail closed on any problem)
# ---------------------------------------------------------------------------

HOOK_INPUT="$(cat 2>/dev/null || true)"
[ -n "$HOOK_INPUT" ] || deny "change-control guard: empty PreToolUse input; failing closed. ${WORKFLOW_HINT}"

TOOL_NAME=''
TOOL_COMMAND=''
TOOL_FILE=''      # file_path / notebook_path of a file-writing tool
HOOK_CWD=''       # the session's working directory, where a Bash command starts

# Parser selection is CAPABILITY-PROBED, not presence-probed. `command -v` on
# its own is not enough: on Windows, python3 commonly resolves to a 0-byte
# Microsoft Store "App Execution Alias" that exists and is executable but
# exits 9009 without ever running Python. The old presence-only chain
# committed to that stub, so every hook invocation failed closed with a
# misleading "unparseable PreToolUse JSON" reason — on EVERY branch, denying
# all agent file work while protecting nothing.
#
# Each candidate must now parse a known-good fixture before it is trusted.
# That separates "this parser is broken/absent" (try the next one) from "the
# real payload is malformed" (deny). node is the last resort and is always
# present in this repo's toolchain.
#
# Fail-closed is preserved end to end: no working parser => deny; the chosen
# parser rejecting the real payload => deny; no tool_name => deny.
JSON_PROBE='{"probe":1}'

PY_VALIDATE='import json,sys; json.load(sys.stdin)'
PY_FIELD='
import json, sys
d = json.load(sys.stdin)
ti = d.get("tool_input")
ti = ti if isinstance(ti, dict) else {}
f = sys.argv[1]
if f == "tool_name":
    v = d.get("tool_name")
elif f == "cwd":
    v = d.get("cwd")
elif f == "file_path":
    v = ti.get("file_path")
    if not isinstance(v, str) or not v:
        v = ti.get("notebook_path")
else:
    v = ti.get("command")
sys.stdout.write(v if isinstance(v, str) else "")
'
NODE_VALIDATE='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{JSON.parse(s)})'
NODE_FIELD='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const o=JSON.parse(s);const f=process.argv[1];const t=(o.tool_input&&typeof o.tool_input==="object")?o.tool_input:{};let v;if(f==="tool_name"){v=o.tool_name}else if(f==="cwd"){v=o.cwd}else if(f==="file_path"){v=(typeof t.file_path==="string"&&t.file_path)?t.file_path:t.notebook_path}else{v=t.command}process.stdout.write(typeof v==="string"?v:"")})'

PARSER=''
if command -v jq >/dev/null 2>&1 \
  && printf '%s' "$JSON_PROBE" | jq -e . >/dev/null 2>&1; then
  PARSER='jq'
elif command -v python3 >/dev/null 2>&1 \
  && printf '%s' "$JSON_PROBE" | python3 -c "$PY_VALIDATE" >/dev/null 2>&1; then
  PARSER='python3'
elif command -v node >/dev/null 2>&1 \
  && printf '%s' "$JSON_PROBE" | node -e "$NODE_VALIDATE" >/dev/null 2>&1; then
  PARSER='node'
else
  deny "change-control guard: no working JSON parser (jq, python3 or node) available; failing closed."
fi

case "$PARSER" in
  jq)
    printf '%s' "$HOOK_INPUT" | jq -e . >/dev/null 2>&1 \
      || deny "change-control guard: unparseable PreToolUse JSON; failing closed."
    TOOL_NAME="$(printf '%s' "$HOOK_INPUT" | jq -r '.tool_name // empty' 2>/dev/null || true)"
    TOOL_COMMAND="$(printf '%s' "$HOOK_INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null || true)"
    TOOL_FILE="$(printf '%s' "$HOOK_INPUT" | jq -r '(.tool_input.file_path // empty) as $f | if $f != "" then $f else (.tool_input.notebook_path // empty) end' 2>/dev/null || true)"
    HOOK_CWD="$(printf '%s' "$HOOK_INPUT" | jq -r '.cwd // empty' 2>/dev/null || true)"
    ;;
  python3)
    printf '%s' "$HOOK_INPUT" | python3 -c "$PY_VALIDATE" >/dev/null 2>&1 \
      || deny "change-control guard: unparseable PreToolUse JSON; failing closed."
    TOOL_NAME="$(printf '%s' "$HOOK_INPUT" | python3 -c "$PY_FIELD" tool_name 2>/dev/null || true)"
    TOOL_COMMAND="$(printf '%s' "$HOOK_INPUT" | python3 -c "$PY_FIELD" tool_command 2>/dev/null || true)"
    TOOL_FILE="$(printf '%s' "$HOOK_INPUT" | python3 -c "$PY_FIELD" file_path 2>/dev/null || true)"
    HOOK_CWD="$(printf '%s' "$HOOK_INPUT" | python3 -c "$PY_FIELD" cwd 2>/dev/null || true)"
    ;;
  node)
    printf '%s' "$HOOK_INPUT" | node -e "$NODE_VALIDATE" >/dev/null 2>&1 \
      || deny "change-control guard: unparseable PreToolUse JSON; failing closed."
    TOOL_NAME="$(printf '%s' "$HOOK_INPUT" | node -e "$NODE_FIELD" tool_name 2>/dev/null || true)"
    TOOL_COMMAND="$(printf '%s' "$HOOK_INPUT" | node -e "$NODE_FIELD" tool_command 2>/dev/null || true)"
    TOOL_FILE="$(printf '%s' "$HOOK_INPUT" | node -e "$NODE_FIELD" file_path 2>/dev/null || true)"
    HOOK_CWD="$(printf '%s' "$HOOK_INPUT" | node -e "$NODE_FIELD" cwd 2>/dev/null || true)"
    ;;
esac

[ -n "$TOOL_NAME" ] || deny "change-control guard: hook input has no tool_name; failing closed."

# Collapse Bash line continuations (a backslash immediately followed by a
# newline) the way the shell does before execution, so a token split across
# physical lines (git push origin HEAD:mai\<newline>n -> HEAD:main) cannot hide
# a protected ref or subcommand from the scanners below. Bare newlines (no
# preceding backslash) are left intact — they separate commands.
TOOL_COMMAND="${TOOL_COMMAND//\\$'\n'/}"

# ---------------------------------------------------------------------------
# 2. Verify the project root and the current branch (fail closed)
# ---------------------------------------------------------------------------

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-}"
{ [ -n "$PROJECT_DIR" ] && [ -d "$PROJECT_DIR" ]; } \
  || deny "change-control guard: CLAUDE_PROJECT_DIR is unset or not a directory; cannot verify the project root; failing closed."
command -v git >/dev/null 2>&1 \
  || deny "change-control guard: git is unavailable; cannot verify the current branch; failing closed."
# The command scanners run in awk (section 4). Without a working awk they would
# return NOTHING, every rule would see an empty command, and the guard would
# allow a push to main — measured, when the per-parser suite first ran the
# awk-based scanners on a PATH without awk. So awk is probed like the JSON
# parsers: it must reproduce a known answer, or the guard denies.
[ "$(printf 'a b' | LC_ALL=C awk '{ printf "%s|%d", $2, length($0) }' 2>/dev/null || true)" = 'b|3' ] \
  || deny "change-control guard: awk is unavailable or not working; the command scanners cannot run; failing closed."
git -C "$PROJECT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1 \
  || deny "change-control guard: CLAUDE_PROJECT_DIR is not a git work tree; failing closed."

CURRENT_BRANCH="$(git -C "$PROJECT_DIR" branch --show-current 2>/dev/null || true)"

# A conflicted rebase leaves HEAD detached, so `branch --show-current` prints
# nothing. Denying every call at that point also denied `git rebase --abort` —
# the one command that clears the state being objected to — so an agent that
# hit a merge conflict was locked out of git for the rest of the session.
#
# Recover the branch the in-progress operation started FROM. git records it in
# the rebase state directory and it is authoritative: a rebase of a feature
# branch IS feature-branch work and must be treated as such, while a rebase of
# a protected branch stays protected and keeps every restriction below.
BRANCH_UNKNOWN=0
if [ -z "$CURRENT_BRANCH" ]; then
  GIT_DIR_PATH="$(git -C "$PROJECT_DIR" rev-parse --git-dir 2>/dev/null || true)"
  case "$GIT_DIR_PATH" in
    '') ;;                                       # unresolvable; handled below
    /*) ;;                                       # already absolute
    *)  GIT_DIR_PATH="$PROJECT_DIR/$GIT_DIR_PATH" ;;
  esac
  for REBASE_STATE_DIR in rebase-merge rebase-apply; do
    [ -n "$GIT_DIR_PATH" ] && [ -f "$GIT_DIR_PATH/$REBASE_STATE_DIR/head-name" ] || continue
    REBASE_HEAD_NAME="$(cat "$GIT_DIR_PATH/$REBASE_STATE_DIR/head-name" 2>/dev/null || true)"
    case "$REBASE_HEAD_NAME" in
      # git writes the literal string "detached HEAD" when the rebase itself
      # started from a detached HEAD; that tells us nothing, so stay unknown.
      refs/heads/?*) CURRENT_BRANCH="${REBASE_HEAD_NAME#refs/heads/}" ;;
      *) ;;
    esac
    break
  done
  [ -n "$CURRENT_BRANCH" ] || BRANCH_UNKNOWN=1
fi

# An unknown branch state is still FAIL CLOSED: treat it as protected, which
# turns on every restriction in sections 6 and 7. Section 5b then carves out
# the narrow set of commands whose only purpose is to END that state.
ON_PROTECTED=0
if [ "$BRANCH_UNKNOWN" -eq 1 ]; then
  ON_PROTECTED=1
else
  is_protected "$CURRENT_BRANCH" && ON_PROTECTED=1
fi

# ---------------------------------------------------------------------------
# 3. Regex building blocks
# ---------------------------------------------------------------------------

# Match against the raw command AND, when it differs, a quote/backslash-
# stripped rendering — the shell removes those characters before the real
# command runs, so a denied option/name must not be hideable by quoting it
# (e.g. find . "-delete", git log "--output=leak"). DQ_COMMAND is set in the
# protected-branch section before any cmd_matches call there.
cmd_matches() {
  printf '%s' "$TOOL_COMMAND" | grep -Eq "$1" && return 0
  [ -n "${DQ_COMMAND:-}" ] && [ "${DQ_COMMAND:-}" != "$TOOL_COMMAND" ] \
    && printf '%s' "$DQ_COMMAND" | grep -Eq "$1"
}

PROT_ALT='(claude/project-build-ie4b56|main)'
PROT_LEAD='(^|[^[:alnum:]_.-])'      # "/" IS a boundary => origin/main matches
PROT_TRAIL='([^[:alnum:]_./-]|$)'    # "-", ".", "/" break the match => main-fix, main.x, main/sub do NOT match
PROT_WORD="${PROT_LEAD}(refs/heads/)?${PROT_ALT}${PROT_TRAIL}"

GIT_WORD='(^|[^[:alnum:]._-])git([[:space:]]|$)'
WB='([^[:alnum:]._-]|$)'
LB='(^|[^[:alnum:]._-])'

# "git <global flags>* <subcommand>" adjacency. This keeps the any-branch
# rules from firing on words that merely appear inside quoted text (for
# example a commit message that mentions "push" or a protected branch name)
# while still catching git global-option forms that retarget the repo. The
# global-flag class is intentionally GENERAL so an unknown/new global option
# cannot slip a subcommand past the scanner:
#   * -c VALUE / -C VALUE                        (short, space-separated value)
#   * --long VALUE for the known value-taking globals (space-separated value)
#   * --anything or --anything=VALUE             (any long option, incl. new ones)
#   * -p / -P                                    (short boolean)
GIT_PRE='(^|[^[:alnum:]._-])git([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--(git-dir|work-tree|namespace|exec-path|config-env|super-prefix|attr-source)[[:space:]]+[^[:space:]]+|--[a-zA-Z][a-zA-Z0-9-]*(=[^[:space:]]+)?|-[Pp]))*[[:space:]]+'

# ---------------------------------------------------------------------------
# 4. ANY-BRANCH rules: protected refs may never be pushed/updated/deleted/
#    force-moved, no matter which branch is checked out.
#
#    The rules run per pipeline/command segment (so unrelated segments of a
#    compound command cannot cause false denials), and each variant runs
#    twice: once against the raw text and once against a quote/backslash-
#    stripped rendering, so shell quoting cannot hide the real subcommand
#    or refspec from the regexes. Configured git aliases are enumerated at
#    runtime and their invocation is denied outright.
# ---------------------------------------------------------------------------

str_matches()  { printf '%s' "$1" | grep -Eq  "$2"; }
str_matchesi() { printf '%s' "$1" | grep -Eqi "$2"; }

# Resolve shell quoting/backslashes the way the shell does before it runs the
# command, producing the text the any-branch rules scan. The goal is that a
# quoted ARGUMENT that merely *mentions* a git command (a commit message, a
# PR body: git commit -m "run git push origin main") is not mistaken for a
# real command, while quoting used to OBFUSCATE a command token
# (git "push", gi"t" push, git pu\sh) is still seen through:
#   * a single-quoted or double-quoted span with NO whitespace is dequoted
#     (its content is kept, joined to the surrounding word) — this is how a
#     command/subcommand/refspec token gets fragmented, so we must see it;
#   * a quoted span that CONTAINS whitespace is a multi-word argument (a
#     message/body) and is replaced by a single space — its inner text is not
#     command syntax and must not be scanned as such;
#   * a backslash escapes the next character (kept literally).
# Unterminated quotes fall through to raw text (fail toward matching).
#
# LINEAR, AND THAT IS A SECURITY PROPERTY (audit F-GOV-01-003). Until 2026-12-01
# this and tokenize_words() walked the command in bash with ${s:$i:1} and
# out="$out$ch" — quadratic, and worse in a UTF-8 locale. A 100 000-character
# command took 53 s and a 3 000-line heredoc 124 s, past the 30 s hook timeout,
# and a timed-out PreToolUse hook does not block the call: a long enough command
# was simply never screened. Both now run in awk in the C locale, emitting as
# they go and buffering only the current quoted span in an array, so the cost
# is one pass. The C locale is safe here: every character these scanners act on
# (quotes, backslash, space, tab) is ASCII, and no byte of a UTF-8 multibyte
# character can equal one of them. The decisions are unchanged.
#
# awk reads by lines, and a newline is a character these scanners keep. So the
# input carries a \001 sentinel after its last byte: every newline is then a
# separator BETWEEN two records and is handed back as a character, the final
# record's sentinel is dropped, and a trailing newline survives exactly as the
# bash version kept it. Checked byte-for-byte against the bash originals on
# fixed and random inputs, in the C and UTF-8 locales.
SCAN_LINES_AWK='
function each(s,   n, i) { n = length(s); for (i = 1; i <= n; i++) handle(substr(s, i, 1)) }
function last() { if (NR > 0) each(substr(prev, 1, length(prev) - 1)) }
{ if (NR > 1) { each(prev); handle("\n") } prev = $0 }
'
SANITIZE_AWK='
function flush(   k) { for (k = 0; k < nb; k++) printf "%s", b[k]; nb = 0 }
function handle(ch) {
  if (esc) {
    esc = 0
    if (q == "\"") { b[nb++] = ch; if (ch ~ /[[:space:]]/) sp = 1 } else printf "%s", ch
    return
  }
  if (q != "") {
    if (ch == q) {
      if (sp) { printf " "; nb = 0 } else flush()   # multi-word quoted arg -> mask
      q = ""; sp = 0; return                         # single-word quoted -> dequote
    }
    if (ch == "\\" && q == "\"") { esc = 1; return }  # backslash escape inside dquotes
    b[nb++] = ch; if (ch ~ /[[:space:]]/) sp = 1; return
  }
  if (ch == "'"'"'" || ch == "\"") { q = ch; return }
  if (ch == "\\") { esc = 1; return }
  printf "%s", ch
}
'"$SCAN_LINES_AWK"'
END { last(); if (q != "") flush() }
'
sanitize() {
  printf '%s\001' "$1" | LC_ALL=C awk "$SANITIZE_AWK"
}

# Split a command into shell WORDS, honoring ' " and \ so a multi-word quoted
# string stays ONE word (quotes removed). Unlike sanitize(), quoted content is
# kept — this is used to find an interpreter code payload (bash -c '<payload>',
# python -c '<payload>') so the payload can be scanned AS A COMMAND rather than
# masked as data. A word standing alone as `bash` is a real interpreter; the
# string `bash -c "…"` sitting inside ONE quoted argument stays a single word
# whose first token is not `bash`, so a message that merely mentions it is not
# treated as code. One word per output line.
# Linear for the reason given above sanitize(). Only space and tab separate
# words; a newline stays inside the word, exactly as before.
TOKENIZE_AWK='
function emit(   k) { for (k = 0; k < nb; k++) printf "%s", b[k]; printf "\n"; nb = 0; inword = 0 }
function handle(ch) {
  if (esc) { esc = 0; b[nb++] = ch; inword = 1; return }
  if (q != "") {
    if (ch == q) { q = ""; inword = 1; return }
    if (ch == "\\" && q == "\"") { esc = 1; inword = 1; return }
    b[nb++] = ch; inword = 1; return
  }
  if (ch == "'"'"'" || ch == "\"") { q = ch; inword = 1; return }
  if (ch == "\\") { esc = 1; inword = 1; return }
  if (ch == " " || ch == "\t") { if (inword) emit(); return }
  b[nb++] = ch; inword = 1
}
'"$SCAN_LINES_AWK"'
END { last(); if (inword) emit() }
'
tokenize_words() {
  printf '%s\001' "$1" | LC_ALL=C awk "$TOKENIZE_AWK"
}

# Scan interpreter code payloads (bash -c '<code>', python -c '<code>',
# eval <code>) as commands, so a protected operation wrapped in an interpreter
# string is not hidden by the quote-masking in sanitize().
scan_interpreter_payloads() {
  local -a W=()
  local line
  while IFS= read -r line; do W+=("$line"); done < <(tokenize_words "$1")
  local k j base seen_rebase=0 seen_submodule=0
  for ((k=0; k<${#W[@]}; k++)); do
    base="${W[k]##*/}"
    # COMMANDS THAT RUN A QUOTED ARGUMENT AS A COMMAND (audit F-GOV-01-004).
    # sanitize() masks a multi-word quoted argument as data, which is right for
    # a commit message and wrong for these: each executes its argument, so
    # `git rebase -x 'git push origin HEAD:main'` pushed from a feature branch
    # with nothing scanning the push. Scan the argument as a command instead —
    # an ordinary payload (rebase -x 'npm test') still passes.
    case "${W[k]}" in
      rebase) seen_rebase=1 ;;
      submodule) seen_submodule=1 ;;
    esac
    if [ "$seen_rebase" -eq 1 ]; then
      case "${W[k]}" in
        -x|--exec)
          [ $((k+1)) -lt "${#W[@]}" ] && { scan_variant_segments "${W[k+1]}"; scan_interpreter_payloads "${W[k+1]}"; } ;;
        --exec=?*)
          scan_variant_segments "${W[k]#--exec=}"; scan_interpreter_payloads "${W[k]#--exec=}" ;;
        -x?*)
          scan_variant_segments "${W[k]#-x}"; scan_interpreter_payloads "${W[k]#-x}" ;;
      esac
    fi
    if [ "$seen_submodule" -eq 1 ] && [ "${W[k]}" = "foreach" ]; then
      j=$((k+1))
      while [ "$j" -lt "${#W[@]}" ]; do
        case "${W[j]}" in --recursive|-q|--quiet) j=$((j+1)) ;; *) break ;; esac
      done
      [ "$j" -lt "${#W[@]}" ] && { scan_variant_segments "${W[*]:$j}"; scan_interpreter_payloads "${W[*]:$j}"; }
      break
    fi
    if [ "$base" = "watch" ]; then
      j=$((k+1))
      while [ "$j" -lt "${#W[@]}" ]; do
        case "${W[j]}" in
          -n|--interval|-q|--equexit|--errexit-with|-s|--shell) j=$((j+2)) ;;
          -*) j=$((j+1)) ;;
          *) break ;;
        esac
      done
      [ "$j" -lt "${#W[@]}" ] && { scan_variant_segments "${W[*]:$j}"; scan_interpreter_payloads "${W[*]:$j}"; }
      break
    fi
    case "$base" in
      sh|bash|zsh|dash|ksh|ash|python|python2|python3|perl|ruby|node|deno|php)
        j=$((k+1))
        while [ "$j" -lt "${#W[@]}" ]; do
          case "${W[j]}" in
            '<<<')
              # here-string: the next word IS the program (bash <<< 'cmd')
              [ $((j+1)) -lt "${#W[@]}" ] && { scan_variant_segments "${W[j+1]}"; scan_interpreter_payloads "${W[j+1]}"; }
              break ;;
            '<<<'?*)
              scan_variant_segments "${W[j]#<<<}"; scan_interpreter_payloads "${W[j]#<<<}"; break ;;
            -c|-e)
              # code flag with a SEPARATE-word payload -> scan the next word
              [ $((j+1)) -lt "${#W[@]}" ] && { scan_variant_segments "${W[j+1]}"; scan_interpreter_payloads "${W[j+1]}"; }
              break ;;
            -c?*)
              # cuddled code payload: python3 -c'import os; ...' -> -cimport...
              scan_variant_segments "${W[j]#-c}"; scan_interpreter_payloads "${W[j]#-c}"; break ;;
            -e?*)
              # cuddled -eCODE (perl -e'...', ruby -e'...')
              scan_variant_segments "${W[j]#-e}"; scan_interpreter_payloads "${W[j]#-e}"; break ;;
            -[a-z]*[ce])
              # combined boolean flags ending in the code flag (bash -lc CODE):
              # payload is the next word
              [ $((j+1)) -lt "${#W[@]}" ] && { scan_variant_segments "${W[j+1]}"; scan_interpreter_payloads "${W[j+1]}"; }
              break ;;
            -o|-O|-W|--rcfile|--init-file)
              j=$((j+2)) ;;   # option takes a SEPARATE-word operand: skip both
            -*) j=$((j+1)) ;; # boolean/attached-value option: skip one
            *) break ;;       # first non-option positional = script file, stop
          esac
        done ;;
      eval|source|.)
        [ $((k+1)) -lt "${#W[@]}" ] && { scan_variant_segments "${W[*]:$((k+1))}"; scan_interpreter_payloads "${W[*]:$((k+1))}"; }
        break ;;
    esac
  done
}

GIT_PUSH_SEEN=0
GIT_FETCH_SEEN=0
GIT_TARGETS=''

# Deny a bare push whose EFFECTIVE config in directory $1 would route it to a
# protected ref: upstream @{push}, a per-remote push refspec (protected source
# or destination / matching / wildcard), a mirror flag, or push.default=matching.
check_push_config() {
  local D="$1" pd pv
  pd="$(git -C "$D" rev-parse --abbrev-ref '@{push}' 2>/dev/null || true)"
  [ -n "$pd" ] && printf '%s' "$pd" | grep -Eq "(^|/)(claude/project-build-ie4b56|main)\$" \
    && deny "a configured push destination (@{push}) resolves to a protected branch, so git push is denied. ${WORKFLOW_HINT}"
  pv="$(git -C "$D" config --get-regexp '^remote\..+\.push$' 2>/dev/null | sed -E 's/^[^[:space:]]+[[:space:]]+//' || true)"
  if [ -n "$pv" ]; then
    printf '%s' "$pv" | grep -Eq "$PROT_WORD" \
      && deny "a configured push refspec (remote.*.push) names a protected branch as its source or destination, so git push is denied. ${WORKFLOW_HINT}"
    printf '%s' "$pv" | grep -Eq '(^|[[:space:]])\+?:([[:space:]]|$)' \
      && deny "a configured matching push refspec (remote.*.push = ':' / '+:') pushes all matching branches including protected ones, so git push is denied. ${WORKFLOW_HINT}"
    printf '%s' "$pv" | grep -Eq '[*]' \
      && deny "a configured push refspec (remote.*.push) uses a wildcard that could include a protected branch, so git push is denied. ${WORKFLOW_HINT}"
  fi
  git -C "$D" config --get-regexp '^remote\..+\.mirror$' 2>/dev/null | grep -Eqi '(^|[[:space:]])(true|yes|on|1)$' \
    && deny "remote.*.mirror=true makes git push mirror all refs including protected ones; git push is denied. ${WORKFLOW_HINT}"
  [ "$(git -C "$D" config --get push.default 2>/dev/null || true)" = "matching" ] \
    && deny "push.default=matching would push all matching branches including protected ones; git push is denied. Use an explicit refspec. ${WORKFLOW_HINT}"
  return 0
}

# Deny a plain fetch/pull whose EFFECTIVE config in $1 has a fetch refspec that
# writes a protected LOCAL head (or a wildcard into local heads). A normal
# refspec writing refs/remotes/... is unaffected.
check_fetch_config() {
  local D="$1" fv
  fv="$(git -C "$D" config --get-regexp '^remote\..+\.fetch$' 2>/dev/null | sed -E 's/^[^[:space:]]+[[:space:]]+//' || true)"
  if [ -n "$fv" ]; then
    printf '%s' "$fv" | grep -Eq ":(refs/heads/)?(claude/project-build-ie4b56|main)([^[:alnum:]_./-]|\$)" \
      && deny "a configured fetch refspec (remote.*.fetch) writes a protected local ref, so git fetch/pull is denied. ${WORKFLOW_HINT}"
    printf '%s' "$fv" | grep -Eq ':refs/heads/[*]' \
      && deny "a configured fetch refspec (remote.*.fetch) writes local branches via a wildcard that could include a protected ref, so git fetch/pull is denied. ${WORKFLOW_HINT}"
  fi
  return 0
}

# Is this word the supabase binary, by any path or version spelling?
# (supabase, ./node_modules/.bin/supabase, /usr/local/bin/supabase, supabase@2.1)
is_supabase_word() {
  local w="${1##*/}"
  w="${w%%@*}"
  [ "$w" = "supabase" ]
}

SUPABASE_WRAPPERS=' sudo doas time command builtin env nohup exec timeout nice ionice stdbuf setsid chrt taskset xargs watch npx bunx pnpm yarn npm '
SUPABASE_KEYWORDS=' ! if then else elif do while until time { } '
SUPABASE_REMOTE='(^|[[:space:]])--(linked|db-url|remote|project-ref)([[:space:]]|=|$)'

# True when a `git rebase` segment names a protected branch as the BRANCH to
# rebase: its second positional argument. Options that take a separate value
# (--onto X, -s X, -X X, -x CMD, --exec CMD, …) are skipped with their value.
rebase_branch_is_protected() {
  local seg after=0 npos=0 skip=0 w
  # shellcheck disable=SC2086
  set -- $1
  for w in "$@"; do
    if [ "$after" -eq 0 ]; then
      [ "$w" = "rebase" ] && after=1
      continue
    fi
    if [ "$skip" -eq 1 ]; then skip=0; continue; fi
    case "$w" in
      --onto|-s|--strategy|-X|--strategy-option|-x|--exec|--empty|--whitespace|-C) skip=1 ;;
      -*) ;;
      *)
        npos=$((npos + 1))
        if [ "$npos" -eq 2 ]; then
          printf '%s' "$w" | grep -Eq "^(refs/heads/|[A-Za-z0-9._-]+/)?${PROT_ALT}\$" && return 0
          return 1
        fi ;;
    esac
  done
  return 1
}

# Apply the CLAUDE.md §8 Supabase rules to one segment (see any_branch_rules).
supabase_rules() {
  local SUB SUBS w first invoked
  # a subshell, a group or a substitution starts a new command position
  # (tr, not sed, for the split: BSD sed does not read \n in a replacement)
  SUBS="$(printf '%s' "$1" | sed -E 's/[$][(]/(/g' | tr '`(){}' '\n\n\n\n\n')"
  while IFS= read -r SUB; do
    [ -n "$SUB" ] || continue
    invoked=0
    first=''
    # shellcheck disable=SC2086
    set -- $SUB
    while [ $# -gt 0 ]; do
      case "$1" in
        [A-Za-z_]*=*) shift; continue ;;                     # VAR=value
      esac
      case "$SUPABASE_KEYWORDS" in *" $1 "*) shift; continue ;; esac
      first="$1"; break
    done
    [ -n "$first" ] || continue
    if is_supabase_word "$first"; then
      invoked=1
    else
      case "$first" in
        '$'*) invoked=1 ;;                                   # $S db push: unvettable
        *)
          case "$SUPABASE_WRAPPERS" in
            *" ${first##*/} "*)
              shift
              for w in "$@"; do
                if is_supabase_word "$w"; then invoked=1; break; fi
                case "$w" in '$'*) invoked=1; break ;; esac
              done ;;
          esac ;;
      esac
    fi
    [ "$invoked" -eq 1 ] || continue
    str_matches "$SUB" '(^|[[:space:]])db[[:space:]]+push([[:space:]]|$)' \
      && deny "supabase db push is PERMANENTLY FORBIDDEN against Production (CLAUDE.md §8). Production schema changes go only through the owner-approved migration workflow in docs/MIGRATIONS.md, one file named by version."
    str_matches "$SUB" '(^|[[:space:]])migration[[:space:]]+repair([[:space:]]|$)' \
      && deny "supabase migration repair is PERMANENTLY FORBIDDEN against Production (CLAUDE.md §8). Never repair history to make counts match; report the discrepancy instead."
    # `migration up` / `migration down` against a remote apply or revert
    # migration files on that database: the same operation as db push, under
    # another name (audit F-GOV-01-002). Local is the default and stays allowed.
    if str_matches "$SUB" '(^|[[:space:]])migration[[:space:]]+(up|down)([[:space:]]|$)' \
      && str_matches "$SUB" "$SUPABASE_REMOTE"; then
      deny "supabase migration up/down against a linked or remote database applies migration files to it outside the owner-approved workflow (CLAUDE.md §8). Production migrations are applied one file at a time, named by version, per docs/MIGRATIONS.md."
    fi
    # `db reset` is local by default and is how the harness is rebuilt, so it is
    # denied only when it names a REMOTE target — at which point it drops the
    # database and replays the chain over live data. --remote and --project-ref
    # are the current CLI's spellings; --linked and --db-url are deprecated but
    # still work (audit F-GOV-01-002).
    if str_matches "$SUB" '(^|[[:space:]])db[[:space:]]+reset([[:space:]]|$)' \
      && str_matches "$SUB" "$SUPABASE_REMOTE"; then
      deny "supabase db reset against a linked or remote database would drop and replay Production (CLAUDE.md §8, §10). Use the local SQL harness (.github/sql-ci/run.sh), which runs on a disposable database."
    fi
  done <<EOSUB
$SUBS
EOSUB
  return 0
}

any_branch_rules() {
  local C="$1"

  # -- Supabase CLI: the two commands CLAUDE.md §8 calls PERMANENTLY FORBIDDEN.
  #
  # THIS GUARD USED TO SCREEN ONLY `git`. Every rule below keys on GIT_PRE, so a
  # session on a feature branch — where sections 5-7 allow everything — could
  # run `supabase db push` and rewrite the Production schema outside the
  # approved migration workflow, and this hook would have had nothing to say.
  # The protected-branch half never covered it either: the danger is not which
  # branch is checked out, it is which DATABASE the command reaches.
  #
  # These two are the right shape for a hook precisely because no approval can
  # authorise them: §8 forbids them outright, rather than conditionally. A PR
  # merge or a function deploy is NOT added here for the opposite reason — the
  # owner legitimately asks for those, and a hook cannot tell an approved one
  # from an unapproved one, so denying them would only teach the next session
  # to work around the guard.
  #
  # THE RULE REQUIRES A COMMAND POSITION, and the first draft did not — it
  # matched the word `supabase` anywhere in a segment, and promptly denied the
  # very Bash call that was writing the tests for it, because an interpreter
  # payload is scanned RAW (correctly: a heredoc can be a real script) and the
  # test file quotes the forbidden command a dozen times. Documenting a command
  # must not be denied as running it. So the segment has to BEGIN with the
  # invocation — after environment assignments and the usual runner prefixes,
  # which is where a real one always sits — while a line that merely contains
  # the words does not. Segments split on newlines and on | ; & , so a real
  # `x && supabase db push` is still the start of its own segment.
  #
  # Once the segment is established as a supabase invocation, the subcommand is
  # matched ANYWHERE in it, so no arrangement of --project-ref / --db-url /
  # --workdir flags between the two tokens can hide it.
  #
  # THE COMMAND POSITION USED TO BE A FIXED PREFIX LIST, AND THAT WAS THE HOLE
  # (audit HB1, F-GOV-01-S002: 27 of 35 spellings allowed). `npx -y supabase`,
  # `./node_modules/.bin/supabase`, `timeout 60 supabase`, `(supabase …)`,
  # `x=$(supabase …)` and `S=supabase; $S db push` all ran the forbidden
  # command with nothing to say about it. supabase_rules() now finds the
  # command word properly: it splits on subshells, groups and substitutions,
  # skips assignments and shell keywords, and accepts any path or @version
  # spelling of the binary — directly, or anywhere behind a wrapper (sudo,
  # timeout, env, xargs, npx, pnpm exec, …). A variable in the command position
  # cannot be vetted, so next to a database subcommand it is treated as one.
  supabase_rules "$C"

  str_matches "$C" "${GIT_PRE}(fetch|pull)${WB}" && GIT_FETCH_SEEN=1
  # low-level push plumbing (send-pack, http-push) exists only to update
  # remote refs and can target a protected branch (git send-pack ../r.git
  # HEAD:refs/heads/main); deny outright from every branch.
  if str_matches "$C" "${GIT_PRE}(send-pack|http-push)${WB}"; then
    deny "git send-pack / http-push are low-level commands that push objects and can update protected remote refs; denied from every branch. ${WORKFLOW_HINT}"
  fi
  if str_matches "$C" "${GIT_PRE}push${WB}"; then
    GIT_PUSH_SEEN=1
    str_matches "$C" "$PROT_WORD" \
      && deny "git push referencing a protected branch (claude/project-build-ie4b56 or main) is denied from every branch. ${WORKFLOW_HINT}"
    # --all/--branches/--mirror push every matching local branch (incl. a
    # local main) to the remote; --branches is a documented alias of --all
    str_matches "$C" '(^|[[:space:]])--(mirror|all|branches)([^[:alnum:]-]|$)' \
      && deny "git push --all/--branches/--mirror would update protected remote refs and is denied. ${WORKFLOW_HINT}"
    # the matching refspec (a bare ':' or '+:') pushes every branch that
    # exists on both ends — including a protected one — without naming it
    str_matches "$C" '(^|[[:space:]])\+?:([[:space:]]|$)' \
      && deny "git push with a matching refspec (bare ':' or '+:') updates all matching branches including protected ones and is denied. ${WORKFLOW_HINT}"
  fi
  if str_matches "$C" "${GIT_PRE}update-ref${WB}" && str_matches "$C" "$PROT_WORD"; then
    deny "git update-ref targeting a protected ref is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # symbolic-ref <name> <ref> rewrites <name> (refs/heads/main -> …); its
  # write/delete forms targeting a protected ref are denied like update-ref
  if str_matches "$C" "${GIT_PRE}symbolic-ref${WB}" && str_matches "$C" "$PROT_WORD"; then
    deny "git symbolic-ref writing or deleting a protected ref is denied from every branch. ${WORKFLOW_HINT}"
  fi
  if str_matches "$C" "${GIT_PRE}(push|fetch|pull)${WB}" \
    && str_matches "$C" ":(refs/heads/)?${PROT_ALT}${PROT_TRAIL}"; then
    deny "a refspec targeting a protected branch (…:claude/project-build-ie4b56 or …:main) is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # --stdin feeds refspecs (fetch/push) or ref-update commands (update-ref)
  # from standard input — often a preceding pipeline segment the per-segment
  # scan cannot see — so the destination ref cannot be vetted. Deny it.
  if str_matches "$C" "${GIT_PRE}(push|fetch|pull|update-ref)${WB}" \
    && str_matches "$C" '(^|[[:space:]])--stdin([=[:space:]]|$)'; then
    deny "git push/fetch/pull/update-ref with --stdin reads refspecs or ref-update commands from standard input that cannot be vetted; denied from every branch. Use explicit literal refspecs. ${WORKFLOW_HINT}"
  fi
  if str_matches "$C" "${GIT_PRE}branch${WB}" \
    && str_matches "$C" '(^|[[:space:]])(-[dDmMfcCu]+|--delete|--force|--move|--copy|--set-upstream-to[^[:space:]]*|--track[^[:space:]]*)([^[:alnum:]-]|$)' \
    && str_matches "$C" "$PROT_WORD"; then
    deny "git branch delete/move/force/upstream changes targeting a protected branch are denied from every branch. ${WORKFLOW_HINT}"
  fi
  # cuddled upstream value: git branch -uorigin/main feature glues the
  # upstream ref to -u, so the boundary in the rule above would miss it
  if str_matches "$C" "${GIT_PRE}branch${WB}" \
    && str_matches "$C" '(^|[[:space:]])-[dDmMfcC]*u[^[:space:]]' \
    && str_matches "$C" "$PROT_WORD"; then
    deny "git branch -u<upstream> (cuddled) targeting a protected branch is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # cuddled short-option form: git branch -Dmain / -Mmain glues the protected
  # name to the option letter, so PROT_WORD's word boundary would miss it
  if str_matches "$C" "${GIT_PRE}branch${WB}" \
    && str_matches "$C" "(^|[[:space:]])-[dDmMfcCu]*[dDmM][[:space:]]*(refs/heads/)?${PROT_ALT}${PROT_TRAIL}"; then
    deny "git branch delete/move targeting a protected branch (including the cuddled -Dmain form) is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # -B/-C accept a cuddled name (git checkout -Bmain, git switch -Cmain), so
  # allow zero-or-more spaces between the option and the protected name.
  # -b/-c/--orphan are covered too: they CREATE the named branch, so where
  # `main` does not exist locally `git checkout -b main` brings the reserved
  # name into being from a feature branch — which the guard allowed until
  # 2026-12-01 (found writing the tests for audit item 17).
  if str_matches "$C" "${GIT_PRE}(checkout|switch)${WB}" \
    && str_matches "$C" "(^|[[:space:]])(-[bBcC]|--orphan)[[:space:]=]*(refs/heads/)?${PROT_ALT}${PROT_TRAIL}"; then
    deny "git checkout -b/-B/--orphan or git switch -c/-C creating or resetting a protected branch name (including the cuddled -Bmain form) is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # git rebase <upstream> <branch> CHECKS OUT <branch> and rewrites it, so
  # naming a protected branch there rewrites the protected branch locally and
  # leaves HEAD on it (audit HB2: `git rebase feat/x claude/project-build-…`
  # moved the local protected ref with no rule firing). `git rebase main` from
  # a feature branch — one positional, the upstream — is the ordinary case and
  # stays allowed.
  if str_matches "$C" "${GIT_PRE}rebase${WB}"; then
    rebase_branch_is_protected "$C" \
      && deny "git rebase naming a protected branch as the branch to rebase (git rebase <upstream> <protected>) checks out and rewrites that protected branch; denied from every branch. To update a feature branch, run git rebase <upstream> from the feature branch itself. ${WORKFLOW_HINT}"
  fi
  # xargs supplies a command's arguments from standard input or a file, which
  # this scanner cannot read: `printf HEAD:main | xargs git push origin` pushed
  # to main from a feature branch (audit F-GOV-01-004). git --stdin is already
  # denied for the same reason; a ref-moving git command behind xargs is too.
  if str_matches "$C" '(^|[^[:alnum:]_.-])xargs([[:space:]]|$)' \
    && str_matches "$C" "${GIT_PRE}(push|fetch|pull|update-ref|symbolic-ref|send-pack|http-push|branch|checkout|switch|worktree|rebase|reset|tag)${WB}"; then
    deny "a ref-moving git command run through xargs takes its arguments from input the change-control guard cannot read; denied from every branch. Pass literal refs on the git command line. ${WORKFLOW_HINT}"
  fi
  # The GitHub REST API can move a branch without git at all: create or update
  # a ref (git/refs), merge into a branch (merges), commit a file to one
  # (contents), or change a branch's protection (branches/…). Any WRITE call to
  # those endpoints that names a protected branch is denied (audit
  # F-GOV-01-004). Reads stay allowed, and so does opening a pull request
  # against the default branch — that is the sanctioned path, and its endpoint
  # (pulls) is deliberately not on the list.
  if str_matches "$C" '(^|[^[:alnum:]_.-])gh[[:space:]]+api([[:space:]]|$)' \
    && str_matches "$C" '(/git/refs|/merges([[:space:]?]|$)|/contents/|/git/commits|/branches/)' \
    && str_matches "$C" "$PROT_WORD" \
    && { str_matchesi "$C" '(^|[[:space:]])(-X|--method)[[:space:]=]*(POST|PUT|PATCH|DELETE)([[:space:]]|$)' \
         || str_matches "$C" '(^|[[:space:]])(-f|-F|--field|--raw-field|--input)([[:space:]=]|$)'; }; then
    deny "a GitHub API write that creates, moves, merges into, commits to or changes the protection of a protected branch is denied from every branch. Changes reach the default branch only through a pull request merged on the owner's word. ${WORKFLOW_HINT}"
  fi
  # git worktree add -b/-B <name> also creates/resets a branch (-B force-
  # resets), so it can force-move a protected local ref from any checkout
  if str_matches "$C" "${GIT_PRE}worktree${WB}" \
    && str_matches "$C" "(^|[[:space:]])-[bB][[:space:]]*(refs/heads/)?${PROT_ALT}${PROT_TRAIL}"; then
    deny "git worktree add -b/-B onto a protected branch name is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # git worktree add <path> <protected> checks the protected branch out into a
  # new working tree, from which later mutations would land on it — deny any
  # worktree add that names a protected branch (the -b/-B cuddled form above
  # covers the glued case that this word-boundary rule would miss)
  if str_matches "$C" "${GIT_PRE}worktree${WB}" && str_matches "$C" "${LB}add${WB}" \
    && str_matches "$C" "$PROT_WORD"; then
    deny "git worktree add checking out a protected branch is denied from every branch (mutations in that worktree would modify the protected branch). ${WORKFLOW_HINT}"
  fi
  # alias definitions can smuggle a push under another name (git -c
  # alias.p=push p ..., git config alias.x '...', GIT_CONFIG_KEY_0=alias.p);
  # config keys are case-insensitive, so match case-insensitively
  if str_matches "$C" "$GIT_WORD" && str_matchesi "$C" '(^|[^[:alnum:]_])alias\.'; then
    deny "defining or using git aliases (alias.* configuration in any form) is denied because it can disguise protected-ref operations. ${WORKFLOW_HINT}"
  fi
  # so can configuration that redirects where a push lands, or a fetch refspec
  # that writes a local protected ref
  if str_matches "$C" "$GIT_WORD" \
    && str_matchesi "$C" '(push\.default|pushinsteadof|remote\.[^[:space:]=]*\.(push|mirror|fetch)|branch\.[^[:space:]=]*\.(merge|remote|pushremote))'; then
    deny "git configuration that redirects push/fetch destinations (push.default, remote.*.push/mirror/fetch, branch.*.merge/remote, pushInsteadOf) is denied. ${WORKFLOW_HINT}"
  fi
  # include.path / includeIf pull in an arbitrary config file that could set
  # any of the above (aliases, remote.*.push, ...) out of the scanner's view;
  # the one-shot -c form is also not reflected by the @{push} fallback below
  if str_matches "$C" "$GIT_WORD" && str_matchesi "$C" '(^|[^[:alnum:]_])include(if)?[.]'; then
    deny "git include.path / includeIf configuration can pull in unvettable settings (aliases, remote.*.push, ...) and is denied from every branch. ${WORKFLOW_HINT}"
  fi
  # GIT_CONFIG* environment overrides point git at an arbitrary config file or
  # inject config keys the runtime config read cannot see (GIT_CONFIG_GLOBAL,
  # GIT_CONFIG_SYSTEM, GIT_CONFIG, GIT_CONFIG_COUNT/KEY_n/VALUE_n) — deny them
  # on any git command (env-var names are case-sensitive/uppercase)
  if str_matches "$C" "$GIT_WORD" \
    && str_matches "$C" '(^|[^[:alnum:]_])GIT_CONFIG(_GLOBAL|_SYSTEM|_COUNT|_KEY_[0-9]+|_VALUE_[0-9]+)?='; then
    deny "GIT_CONFIG* environment overrides point git at unvettable configuration and are denied from every branch. ${WORKFLOW_HINT}"
  fi
  # a variable or ANSI-C-quoted fragment ANYWHERE in the subcommand word
  # cannot be vetted: the shell concatenates the fragments before git runs
  # (git dollar-X, git pu-dollar-quoted-sh, ...). The bracket class matches
  # a dollar or a leftover backslash — both are obfuscation in this spot.
  if str_matches "$C" "${GIT_PRE}[^[:space:]]*[\$]"; then
    deny "a git subcommand containing a shell variable or ANSI-C-quoted fragment cannot be vetted and is denied. ${WORKFLOW_HINT}"
  fi
  # ref-writing subcommands whose arguments contain shell-EXPANSION
  # metacharacters cannot be vetted: variable ($x), brace ({a,b} expands to
  # HEAD:main among others), glob (*?[), tilde (~) or command substitution
  # (backtick) could all name a protected ref after the shell rewrites the
  # word. Require literal ref names for these subcommands.
  EXPANDY='[$`{}*?~[]'
  if str_matches "$C" "${GIT_PRE}(push|fetch|pull|update-ref)${WB}" && str_matches "$C" "$EXPANDY"; then
    deny "git push/fetch/pull/update-ref with shell-expansion metacharacters in its arguments is denied; use literal ref names (no \$, {}, *, ?, ~, backtick). ${WORKFLOW_HINT}"
  fi
  if str_matches "$C" "${GIT_PRE}(branch|checkout|switch)${WB}" \
    && str_matches "$C" '(^|[[:space:]])(-[bBcCdDfmMu]|--delete|--force|--move|--copy|--set-upstream-to|--track)' \
    && str_matches "$C" "$EXPANDY"; then
    deny "git branch/checkout/switch mutation flags combined with shell-expansion metacharacters are denied; use literal branch names. ${WORKFLOW_HINT}"
  fi
  return 0
}

# run the rules on each pipeline/command segment separately so a safe
# operation in one segment is not denied because ANOTHER segment mentions a
# protected name (example: git push origin feature && gh pr create --base
# main must stay allowed — the push segment itself is clean)
#
# ONLY SEGMENTS THAT CAN MATCH A RULE ARE EVALUATED. Every rule in
# any_branch_rules needs the word git, the word supabase, a gh call, or a
# variable standing in for a command next to a database subcommand, and each
# evaluation forks dozens of greps. A 3 000-line heredoc used to cost 3 000
# evaluations; one grep now picks out the lines that could possibly match, and
# the rest are skipped without changing any decision (audit F-GOV-01-003).
SEGMENT_PREFILTER='git|supabase|(^|[^[:alnum:]_])gh[[:space:]]|[$].*(db|migration)'
scan_variant_segments() {
  local V="$1" SEG SEGS
  SEGS="$(printf '%s' "$V" | tr '|;&' '\n' | grep -E "$SEGMENT_PREFILTER" || true)"
  [ -n "$SEGS" ] || return 0
  while IFS= read -r SEG; do
    [ -n "$SEG" ] && any_branch_rules "$SEG"
  done <<EOSEG
$SEGS
EOSEG
}

if [ "$TOOL_NAME" = "Bash" ]; then
  [ -n "$TOOL_COMMAND" ] || deny "change-control guard: Bash call with no command string; failing closed."

  # SANITIZED resolves quoting the shell's way: multi-word quoted arguments
  # (messages/bodies) are masked so a git command mentioned inside them is not
  # denied, while quote/backslash obfuscation of a real command token is seen
  # through. This is the primary rendering the any-branch rules scan.
  SANITIZED="$(sanitize "$TOOL_COMMAND")"
  # a MORE aggressive rendering that also reassembles a command/subcommand name
  # split with a variable or ANSI-C quote (gi${x}t -> git, gi$'t' -> git):
  #   * whole ${...} expansions are removed  (empty-value case)
  #   * a leftover bare $ is removed          (ANSI-C case)
  # GIT_PRE still requires the subcommand to sit right after git, so a commit
  # MESSAGE that merely contains the word "push" is not falsely matched.
  NORM_AGGRESSIVE="$(printf '%s' "$SANITIZED" | sed -E 's/\$\{[^}]*\}//g' | tr -d '${}')"
  scan_variant_segments "$SANITIZED"
  [ "$NORM_AGGRESSIVE" != "$SANITIZED" ] && scan_variant_segments "$NORM_AGGRESSIVE"
  # an interpreter code payload (bash -c '…', python -c '…', eval …) is CODE,
  # not data, so scan it as a command rather than let sanitize() mask it
  scan_interpreter_payloads "$TOOL_COMMAND"
  # NORMALIZED (all quote/backslash chars removed, content kept) is still used
  # by the configured-alias-invocation check below.
  NORMALIZED="$SANITIZED"

  # GIT_CONFIG* env overrides can be EXPORTED in an earlier command segment and
  # take effect on a later git call, so check the WHOLE command (not just a git
  # segment). These variables only affect git, so any assignment is denied.
  if str_matches "$SANITIZED" '(^|[^[:alnum:]_])GIT_CONFIG(_GLOBAL|_SYSTEM|_COUNT|_KEY_[0-9]+|_VALUE_[0-9]+)?='; then
    deny "GIT_CONFIG* environment overrides (including exported assignments) point git at unvettable configuration and are denied from every branch. ${WORKFLOW_HINT}"
  fi

  # Piping text into a shell runs it as a program, and the text is a quoted
  # argument of the PREVIOUS command, which sanitize() masks as data:
  # `echo 'git push origin HEAD:main' | bash` pushed to main from a feature
  # branch (audit F-GOV-01-004). The guard cannot vet a program it is handed on
  # standard input, so the form is denied from every branch. A heredoc into a
  # shell is unaffected — its lines are scanned as commands above.
  if str_matches "$SANITIZED" '[|][[:space:]]*([^[:space:]|;&]*/)?(sh|bash|zsh|dash|ksh|ash)([[:space:]]+-[a-zA-Z]+)*[[:space:]]*($|[;&|)])'; then
    deny "piping text into a shell (… | bash) runs a program the change-control guard cannot read; denied from every branch. Run the commands directly, or write the script to a file and review it first. ${WORKFLOW_HINT}"
  fi

  # A command can retarget git at ANOTHER working tree/repo, escaping the
  # ON_PROTECTED check (which reflects only CLAUDE_PROJECT_DIR):
  #   * git -C <path> / --git-dir <path> / --work-tree <path>
  #   * a preceding `cd <path>` / `pushd <path>` that changes the directory
  #   * GIT_DIR / GIT_WORK_TREE, assigned inline, exported or passed to env
  # Resolve every such target's checked-out branch and deny operating there
  # when it is a protected branch (git -C /wt commit, cd /wt && git commit).
  # The setup step git worktree add <path> main is already denied above.
  #
  # RESOLVED IN ORDER, FROM WHERE THE COMMAND STARTS (audit F-GOV-01-005). The
  # old scan read each target on its own and resolved a relative one from the
  # hook's own directory, so `cd <parent> && cd <protected-checkout>` and
  # `cd <parent> && git -C <protected-checkout> commit` were both allowed, and
  # pushd, `cd --`, a subshell `(cd …)` and GIT_DIR were not read at all. Now
  # the directory is followed segment by segment from the session's cwd.
  #
  # AS A SET OF CANDIDATES, NOT ONE DIRECTORY, because a flat scan cannot know
  # shell scope: in `(cd /tmp); git -C ../x commit` the cd happens in a
  # subshell and the parent never moves. The first version of this walk kept a
  # single directory, let the subshell's cd replace it, and resolved ../x from
  # the wrong place — allowing a commit the old guard denied (Codex P0 on
  # #565). Now a cd ADDS the directories it may lead to and never removes one,
  # and every relative target is resolved against every candidate. A target is
  # denied if ANY reading of it lands on a protected branch, which over-checks
  # and never under-checks. A cd whose destination is unknown (cd -, cd ~user)
  # leaves the set as it is, and the set is capped: past the cap the guard
  # denies rather than resolve fewer readings.
  RETARGETS=''
  check_retarget() { # <path> <kind: worktree|gitdir>
    local T="$1" TB
    [ -n "$T" ] || return 0
    case "$T" in
      *'$'*|*'`'*)
        deny "a git context (cd / pushd / -C / --git-dir / --work-tree / GIT_DIR / GIT_WORK_TREE) given through a shell expansion cannot be vetted; use a literal path. ${WORKFLOW_HINT}" ;;
    esac
    if [ "$2" = "gitdir" ]; then
      TB="$(git --git-dir="$T" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
    else
      TB="$(git -C "$T" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
    fi
    { [ -n "$TB" ] && is_protected "$TB"; } \
      && deny "a redirected git context (cd / pushd / -C / --git-dir / --work-tree / GIT_DIR / GIT_WORK_TREE) is on a protected branch (${TB}); operating there is denied. ${WORKFLOW_HINT}"
    RETARGETS="$RETARGETS
$T"
    return 0
  }
  resolve_from() { # <cwd> <path> -> absolute path (no filesystem access)
    case "$2" in
      /*) printf '%s' "$2" ;;
      *) printf '%s/%s' "$1" "$2" ;;
    esac
  }
  # Expand a leading ~/ the way the shell would; ~user stays unresolvable.
  expand_home() {
    case "$1" in
      '~') printf '%s' "${HOME:-}" ;;
      '~/'*) printf '%s/%s' "${HOME:-}" "${1#\~/}" ;;
      *) printf '%s' "$1" ;;
    esac
  }
  # Check <path> (relative or absolute) against every candidate directory.
  check_all() { # <path> <kind>
    local P C
    P="$(expand_home "$1")"
    case "$P" in '~'*|'') return 0 ;; esac
    case "$P" in
      /*) check_retarget "$P" "$2"; return 0 ;;
    esac
    while IFS= read -r C; do
      [ -n "$C" ] && check_retarget "$(resolve_from "$C" "$P")" "$2"
    done <<EOCA
$WALK_CANDIDATES
EOCA
    return 0
  }
  # Start from every place the command could begin: the session cwd the input
  # reports, the project root, and the hook's own directory (what the guard
  # resolved relative targets against before 2026-12-01, so nothing it caught
  # then is missed now).
  WALK_CANDIDATES="$(printf '%s\n%s\n%s\n' "$HOOK_CWD" "$PROJECT_DIR" "$PWD" | grep -v '^$' | awk '!seen[$0]++')"
  WALK_MAX=64
  WALK_SEGS="$(printf '%s' "$SANITIZED" | tr ';|&(){}' '\n\n\n\n\n\n\n' | grep -E '(^|[[:space:]])(cd|pushd)([[:space:]]|$)|-C[[:space:]]|--git-dir|--work-tree|GIT_DIR|GIT_WORK_TREE' || true)"
  # When no segment retargets anything, nothing below can fire; skip the walk.
  if [ -n "$WALK_SEGS" ]; then
    WALK_SEGS="$(printf '%s' "$SANITIZED" | tr ';|&(){}' '\n\n\n\n\n\n\n')"
    while IFS= read -r SEG; do
      [ -n "$SEG" ] || continue
      # shellcheck disable=SC2086
      set -- $SEG
      [ $# -ge 1 ] || continue
      # GIT_DIR=… / GIT_WORK_TREE=…, alone, after export, or after env
      for W in "$@"; do
        case "$W" in
          GIT_DIR=*)       check_all "${W#GIT_DIR=}" gitdir ;;
          GIT_WORK_TREE=*) check_all "${W#GIT_WORK_TREE=}" worktree ;;
        esac
      done
      case "$1" in
        cd|pushd)
          shift
          while [ $# -gt 0 ]; do
            case "$1" in --) shift; break ;; -L|-P|-e|-@|-n) shift ;; *) break ;; esac
          done
          DEST="$(expand_home "${1:-~}")"
          case "$DEST" in
            ''|-|'~'*|+[0-9]*|-[0-9]*) ;;            # unknown destination: keep the set
            *)
              check_all "$DEST" worktree
              NEW=''
              case "$DEST" in
                /*) NEW="$DEST" ;;
                *)
                  while IFS= read -r C; do
                    [ -n "$C" ] && NEW="$NEW
$(resolve_from "$C" "$DEST")"
                  done <<EOCD
$WALK_CANDIDATES
EOCD
                  ;;
              esac
              WALK_CANDIDATES="$(printf '%s\n%s\n' "$WALK_CANDIDATES" "$NEW" | grep -v '^$' | awk '!seen[$0]++')"
              [ "$(printf '%s\n' "$WALK_CANDIDATES" | wc -l)" -le "$WALK_MAX" ] \
                || deny "this command changes directory too many ways for the change-control guard to resolve every place git could run; split it into smaller calls. ${WORKFLOW_HINT}" ;;
          esac
          continue ;;
      esac
      # git -C <path> / --git-dir <path> / --work-tree <path>, relative to
      # every directory the command could be in at this point
      TGTS="$(printf '%s' "$SEG" | grep -oE '(-C[[:space:]]+[^[:space:]]+|--git-dir[=[:space:]][^[:space:]]+|--work-tree[=[:space:]][^[:space:]]+)' || true)"
      while IFS= read -r TG; do
        [ -n "$TG" ] || continue
        KIND=worktree
        case "$TG" in --git-dir*) KIND=gitdir ;; esac
        P="$(printf '%s' "$TG" | sed -E 's/^(-C|--git-dir|--work-tree)[=[:space:]]+//')"
        case "$P" in -*) continue ;; esac
        check_all "$P" "$KIND"
      done <<EOTG
$TGTS
EOTG
    done <<EOWS
$WALK_SEGS
EOWS
  fi

  # invoking an ALREADY-CONFIGURED git alias can hide any operation behind an
  # arbitrary name (git p behaves as git push when the p alias is configured),
  # so any invocation of a configured alias is denied from every branch.
  # Names shadowing real builtins are skipped (git ignores such aliases);
  # a name the guard cannot safely match fails closed.
  GIT_ALIASES="$(git -C "$PROJECT_DIR" config --get-regexp '^alias\.' 2>/dev/null | sed -E 's/^alias\.([^[:space:]]+).*/\1/' || true)"
  for AL in $GIT_ALIASES; do
    printf '%s' "$AL" | grep -Eq '^[A-Za-z0-9-]+$' \
      || deny "a git alias with an unvettable name is configured; failing closed. ${WORKFLOW_HINT}"
    case "$AL" in
      status|log|show|diff|push|pull|commit|add|fetch|branch|checkout|switch|tag|config|remote|grep|blame|stash|merge|rebase|reset|revert|rm|mv|clean|describe|shortlog|worktree|init|clone)
        continue ;;
    esac
    if str_matches "$SANITIZED" "${GIT_PRE}${AL}${WB}"; then
      deny "invoking a configured git alias is denied from every branch because aliases cannot be vetted by the change-control guard. ${WORKFLOW_HINT}"
    fi
  done

  # even without an explicit protected ref in the command, a bare git push /
  # fetch can land on a protected branch through configuration the command
  # text does not spell out. Check the EFFECTIVE config — and, because a
  # command can retarget git with -C / --git-dir / --work-tree, check each of
  # those target contexts too (the CLAUDE_PROJECT_DIR default plus every
  # redirect target). GIT_TARGETS is filled by the -C resolver above.
  CONFIG_CONTEXTS="$PROJECT_DIR
$RETARGETS"
  while IFS= read -r D; do
    [ -n "$D" ] || continue
    case "$D" in -|-*|'~'*) continue ;; esac
    if [ "$GIT_PUSH_SEEN" -eq 1 ]; then check_push_config "$D"; fi
    if [ "$GIT_FETCH_SEEN" -eq 1 ]; then check_fetch_config "$D"; fi
  done <<EOCTX
$CONFIG_CONTEXTS
EOCTX

  # A SWITCH TO A PROTECTED BRANCH CHANGES WHAT THE REST OF THE COMMAND IS
  # (audit HB2, F-GOV-01-S001). ON_PROTECTED is read once, before the command
  # runs, so `git checkout <protected> && git commit …` was judged as feature-
  # branch work and allowed, and so was `… && git push origin HEAD` — the exact
  # shape of the incident CLAUDE.md opens with. The same text as two calls was
  # denied on the second. A command that checks out, switches to or detaches
  # onto a protected branch is now screened as protected-branch work from the
  # start: sections 7a-7g apply to the whole of it. That denies the commit and
  # the push, still allows a bare switch or a switch followed by inspection,
  # and over-denies only work placed BEFORE the switch in the same call, which
  # can be run as its own call. Creating a new branch from a protected start
  # point (-b/-c) and restoring files (`-- <path>`) are not switches.
  SWITCH_SEGS="$(printf '%s' "$SANITIZED" | tr '|;&' '\n' | grep -E "${GIT_PRE}(checkout|switch)${WB}" || true)"
  while IFS= read -r SEG; do
    [ -n "$SEG" ] || continue
    str_matches "$SEG" '(^|[[:space:]])(-[bBcC]|--orphan)([[:space:]=]|$)' && continue
    str_matches "$SEG" '(^|[[:space:]])--([[:space:]]|$)' && continue
    str_matches "$SEG" "$PROT_WORD" && SWITCHES_TO_PROTECTED=1
  done <<EOSW
$SWITCH_SEGS
EOSW
fi

# ---------------------------------------------------------------------------
# 4b. File tools writing into ANOTHER checkout (audit F-GOV-01-005). Sections
#     5-7 judge the branch of CLAUDE_PROJECT_DIR only, so a Write whose path is
#     inside a different working tree — the main clone, while the session works
#     in a worktree — was allowed onto a protected branch. Resolve the
#     repository that holds the target path (its nearest existing ancestor,
#     since a new file's directory may not exist yet) and deny when that
#     repository has a protected branch checked out.
# ---------------------------------------------------------------------------

if [ "$TOOL_NAME" != "Bash" ] && [ -n "$TOOL_FILE" ]; then
  case "$TOOL_FILE" in
    /*) FP="$TOOL_FILE" ;;
    *)  FP="${HOOK_CWD:-$PROJECT_DIR}/$TOOL_FILE" ;;
  esac
  FD="${FP%/*}"
  while [ -n "$FD" ] && [ ! -d "$FD" ]; do FD="${FD%/*}"; done
  [ -n "$FD" ] || FD=/
  if git -C "$FD" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    FB="$(git -C "$FD" branch --show-current 2>/dev/null || true)"
    { [ -n "$FB" ] && is_protected "$FB"; } \
      && deny "the file is inside a working tree that has a protected branch (${FB}) checked out; file-writing tool calls there are denied. ${WORKFLOW_HINT}"
  fi
fi

# ---------------------------------------------------------------------------
# 5. Not on a protected branch: everything else is allowed (normal feature-
#    branch work: edits, commits, pushes of the feature branch itself).
# ---------------------------------------------------------------------------

if [ "$ON_PROTECTED" -eq 0 ]; then
  [ "$SWITCHES_TO_PROTECTED" -eq 1 ] || allow
  # Falls through to section 7 with every restriction on. Say why in the deny.
  CURRENT_BRANCH='(switched to within this command)'
  DENY_SUFFIX=' This command switches to a protected branch, so all of it is screened as protected-branch work; run the switch as a call of its own.'
fi

# ---------------------------------------------------------------------------
# 5b. UNKNOWN branch state: a detached HEAD that no rebase state explains.
#
#     Section 2 already treated this as protected, so sections 6 and 7 would
#     deny everything. That is right for ordinary work and wrong for RECOVERY:
#     it denies the very commands that end the unknown state, which is how a
#     session ends up unable to touch git at all.
#
#     Allow exactly those commands, plus read-only inspection of the state.
#     None of them can advance a ref — abort/quit/reset only restore what the
#     interrupted operation saved — and the any-branch protected-ref rules in
#     section 4 have already run against this command. Anything carrying a
#     shell operator, quote or substitution is rejected before the allowlist,
#     so nothing can be chained onto a permitted command.
#
#     THE ABORT LIST IS NOT ENOUGH ON ITS OWN, and that gap was a real
#     lockout. Every command in it ends an operation that RECORDED state;
#     none re-attaches HEAD. `git bisect reset` outside a bisect merely prints
#     "We are not bisecting." So a PLAIN detached HEAD — `git checkout
#     --detach`, or a checkout of a remote-tracking ref — left the session
#     with every file write denied, Bash restricted to commands that could not
#     help, and no way to edit this script to fix it. That happened on
#     2026-08-22.
#
#     So one more thing is allowed: creating and switching to a NEW,
#     NON-PROTECTED branch — the same escape hatch section 7 already sanctions
#     from a protected checkout. It cannot advance, delete or force-move any
#     ref; it starts at the current commit and attaches HEAD to a fresh name.
#     The form is deliberately rigid (exactly four tokens: git, subcommand,
#     create flag, name) so there is no start-point, no extra flag and no
#     pathspec to vet, and a protected name is refused outright.
#
#     WHY NO START POINT, when WORKFLOW_HINT suggests the five-token form.
#     That hint describes section 7's escape from a PROTECTED checkout, where
#     check_git_checkout_args vets a start point against $REFISH. It is not
#     mirrored here, for three reasons. From a detached HEAD the current commit
#     already IS the right start point — re-attaching HEAD is the entire
#     purpose, and a start point would instead repoint the working tree while
#     the guard is failed closed. Vetting one would mean inlining a second copy
#     of the $REFISH pattern in a path that cannot see section 7's, and two
#     copies of a security check drift. And nothing is lost: once HEAD is
#     attached to a feature branch, section 5 allows ordinary work, so the
#     five-token form is one command away. An agent that follows the hint
#     verbatim from this state is denied once and told the accepted form by the
#     deny reason below, which names it explicitly. Pinned by the
#     "Detached HEAD, escaping to a new feature branch" cases in the test suite.
# ---------------------------------------------------------------------------

if [ "$BRANCH_UNKNOWN" -eq 1 ]; then
  [ "$TOOL_NAME" = "Bash" ] \
    || deny "change-control guard: the current branch cannot be determined (detached HEAD with no recoverable rebase state); file-writing tool calls are denied. Re-attach HEAD first with git checkout -b <new-feature-branch> (or git switch -c <new-feature-branch>), or end the in-progress git operation with git rebase --abort, git merge --abort, git cherry-pick --abort, or git bisect reset."

  case "$TOOL_COMMAND" in
    *';'*|*'&'*|*'|'*|*'>'*|*'<'*|*'`'*|*'$'*|*'('*|*')'*|*"'"*|*'"'*|*'\'*)
      deny "change-control guard: the current branch cannot be determined; only a single plain recovery command is allowed here — no operators, quoting or substitution. Allowed: git checkout -b <new-branch>, git switch -c <new-branch>, git rebase/cherry-pick/revert/am --abort or --quit, git merge --abort, git bisect reset, git status, git branch --show-current, git rev-parse --git-dir, git log --oneline -N, git diff --name-only." ;;
  esac

  RECOVERY_CMD='^[[:space:]]*git[[:space:]]+((rebase|cherry-pick|revert|am)[[:space:]]+--(abort|quit)|merge[[:space:]]+--abort|bisect[[:space:]]+reset|status|branch[[:space:]]+--show-current|rev-parse[[:space:]]+--git-dir|log[[:space:]]+--oneline[[:space:]]+-[0-9][0-9]*|diff[[:space:]]+--name-only)[[:space:]]*$'
  printf '%s' "$TOOL_COMMAND" | grep -Eq "$RECOVERY_CMD" && allow

  # The escape to a new, non-protected branch. Tokenized with `set --` (set -f
  # is active, so no globbing) and required to be EXACTLY four words, which
  # rules out a start-point argument, extra flags and pathspecs. The branch
  # name pattern is spelled out here rather than reusing $REFISH: REFISH is
  # assigned in section 7, which has not run yet at this point, and under
  # `set -u` referencing it would abort the hook without emitting a decision.
  # shellcheck disable=SC2086
  set -- $TOOL_COMMAND
  if [ "${1:-}" = "git" ] && [ "$#" -eq 4 ]; then
    case "$2 $3" in
      'checkout -b'|'switch -c')
        printf '%s' "$4" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9._/-]*$' \
          || deny "change-control guard: the detached-HEAD escape needs a plain branch name (letters, digits, dot, underscore, slash, dash). ${WORKFLOW_HINT}"
        is_protected "$4" \
          && deny "change-control guard: the detached-HEAD escape may not create a protected branch name (claude/project-build-ie4b56 or main). Choose a purpose-specific feature branch. ${WORKFLOW_HINT}"
        allow ;;
    esac
  fi

  deny "change-control guard: the current branch cannot be determined (detached HEAD with no recoverable rebase state); failing closed. Allowed here: git checkout -b <new-branch>, git switch -c <new-branch>, git rebase/cherry-pick/revert/am --abort or --quit, git merge --abort, git bisect reset, git status, git branch --show-current, git rev-parse --git-dir, git log --oneline -N, git diff --name-only."
fi

# ---------------------------------------------------------------------------
# 6. On a protected branch: deny all file-writing tools outright.
# ---------------------------------------------------------------------------

if [ "$TOOL_NAME" != "Bash" ]; then
  deny "protected branch ${CURRENT_BRANCH} is checked out: file-writing tool calls (Edit/Write/MultiEdit/NotebookEdit) are denied. ${WORKFLOW_HINT}"
fi

# ---------------------------------------------------------------------------
# 7. On a protected branch: Bash is restricted to read-only inspection.
#    Specific high-signal denials first (clear reasons), then a fail-closed
#    read-only allowlist applied to every pipeline/command segment.
#
#    DQ_COMMAND is the command with quote/backslash characters removed — the
#    shell strips those before executing, so option/command-name screens must
#    see through them (find . "-delete", git log "--output=leak"). It feeds
#    cmd_matches (above) and the per-segment allowlist below. Redirection (7b)
#    and command-substitution (7a) are NOT dequoted: quoting a > or $( turns
#    it into a harmless literal, so the raw form is the correct thing to test.
# ---------------------------------------------------------------------------

DQ_COMMAND="$(printf '%s' "$TOOL_COMMAND" | tr -d "\\\\\"'")"

# 7a. command/process substitution cannot be safely vetted => deny
case "$TOOL_COMMAND" in
  *'$('*|*'`'*|*'<('*|*'>('*)
    deny "protected branch: command/process substitution cannot be vetted and is denied. Run plain commands, or move to a feature branch. ${WORKFLOW_HINT}" ;;
esac

# 7b. output redirection (except to /dev/null) => deny
STRIPPED="$(printf '%s' "$TOOL_COMMAND" | sed -E 's|[0-9]?>>?[[:space:]]*/dev/null||g; s|[0-9]>&[0-9]||g; s|&>[[:space:]]*/dev/null||g')"
case "$STRIPPED" in
  *'>'*)
    deny "protected branch: output redirection is denied (repository files must not be written). Only redirection to /dev/null is allowed. ${WORKFLOW_HINT}" ;;
esac

# 7c. git state-changing subcommands => deny
GIT_MUT="${LB}(add|commit|push|pull|merge|rebase|cherry-pick|reset|revert|am|apply|update-ref|symbolic-ref|clean|gc|prune|mv|rm|restore|replace|filter-branch|commit-tree|stash|notes|bisect)${WB}"
if cmd_matches "$GIT_WORD" && cmd_matches "$GIT_MUT"; then
  deny "protected branch: git state-changing commands (add, commit, push, pull, merge, rebase, cherry-pick, reset, revert, am, apply, update-ref, stash, ...) are denied. ${WORKFLOW_HINT}"
fi

# 7d. package managers / skills CLI => deny (they write into the repository)
if cmd_matches '(^|[;&|([:space:]])(npm|npx|yarn|pnpm|bun|pip|pip3|corepack|gem|cargo|apt|apt-get|brew|snap)([[:space:]]|$)'; then
  deny "protected branch: package manager and skills CLI commands (npm, npx, yarn, pnpm, pip, ...) are denied because they install files into the repository. ${WORKFLOW_HINT}"
fi

# 7e. find write/exec actions => deny (-fprint matched with any suffix so
#     -fprint0/-fprintf cannot slip through)
if cmd_matches "${LB}find${WB}" && cmd_matches '(^|[[:space:]])(-delete|-exec|-execdir|-ok|-okdir|-f(print|ls)[^[:space:]]*)([[:space:]]|$)'; then
  deny "protected branch: find with -delete/-exec/-ok/-fprint is denied. ${WORKFLOW_HINT}"
fi

# 7f. common file mutators / interpreters at a command position => deny.
#     sed and awk are NOT read-only: sed can write files (w/W commands, -i)
#     and GNU sed can execute commands (e); awk has system() and print>file.
if cmd_matches '(^|[;&|([:space:]])(tee|touch|cp|mv|rm|rmdir|mkdir|ln|chmod|chown|truncate|dd|install|rsync|patch|shred|tar|unzip|zip|gzip|gunzip|xargs|env|eval|exec|source|sh|bash|zsh|dash|ksh|perl|python|python3|node|deno|ruby|php|sed|awk|gawk|mawk)([[:space:]]|$)'; then
  deny "protected branch: file-modifying commands and interpreters (tee, touch, cp, mv, rm, chmod, sed, awk, python, node, sh, ...) are denied. ${WORKFLOW_HINT}"
fi

# 7g. fail-closed read-only allowlist, checked per pipeline/command segment.
#     sed/awk/tree are deliberately absent (write/exec-capable); sort, uniq
#     and rg get dedicated argument screens in check_segment below.
# NOTE: `command`/`builtin` are NOT here — they are wrappers that could run
# a write-capable command (command sort -o FILE), so they get a dedicated
# recursive screen in check_segment below.
SAFE_SIMPLE='ls cat head tail wc grep egrep fgrep diff cmp file stat du df pwd printf echo true false jq cut tr comm column nl md5sum sha1sum sha256sum shasum cksum basename dirname readlink realpath which type date whoami id uname hostname printenv shellcheck find'

check_git_branch_args() {
  local prev='' a
  for a in "$@"; do
    case "$a" in
      -a|-r|-v|-vv|--all|--list|--show-current|--contains|--merged|--no-merged|--points-at|--format=*|--sort=*|--color|--no-color)
        prev="$a" ;;
      -*)
        deny "protected branch: this git branch option is not allowed (read-only listing only). ${WORKFLOW_HINT}" ;;
      *)
        case "$prev" in
          --contains|--merged|--no-merged|--points-at) prev='' ;;
          *) deny "protected branch: git branch may not create, delete or move branches here. ${WORKFLOW_HINT}" ;;
        esac ;;
    esac
  done
  return 0
}

REFISH='^[A-Za-z0-9][A-Za-z0-9._/-]*$'

check_git_checkout_args() {
  local create_flag="$1"; shift
  # -q only silences output; skipping it changes no decision below
  while [ $# -ge 1 ] && { [ "$1" = "-q" ] || [ "$1" = "--quiet" ]; }; do shift; done
  [ $# -ge 1 ] || deny "protected branch: bare git checkout/switch is denied. ${WORKFLOW_HINT}"
  if [ "$1" = "$create_flag" ]; then
    # creating and moving to a NEW (non-protected) feature branch is the
    # sanctioned escape hatch from a protected checkout
    [ $# -ge 2 ] || deny "protected branch: checkout -b / switch -c needs a branch name. ${WORKFLOW_HINT}"
    printf '%s' "$2" | grep -Eq "$REFISH" \
      || deny "protected branch: invalid branch name for checkout -b / switch -c. ${WORKFLOW_HINT}"
    is_protected "$2" \
      && deny "protected branch: may not create a branch with a protected branch name. ${WORKFLOW_HINT}"
    if [ $# -ge 3 ]; then
      [ $# -eq 3 ] || deny "protected branch: too many arguments to checkout -b / switch -c. ${WORKFLOW_HINT}"
      printf '%s' "$3" | grep -Eq "$REFISH" \
        || deny "protected branch: invalid start point for checkout -b / switch -c. ${WORKFLOW_HINT}"
    fi
    return 0
  fi
  # plain switch to an existing ref: exactly one branch-name argument
  [ $# -eq 1 ] || deny "protected branch: git checkout/switch with pathspecs or extra arguments is denied (it can overwrite files). ${WORKFLOW_HINT}"
  printf '%s' "$1" | grep -Eq "$REFISH" \
    || deny "protected branch: git checkout/switch argument must be a plain branch name. ${WORKFLOW_HINT}"
  return 0
}

check_git_segment() {
  [ $# -ge 1 ] || return 0   # bare "git" prints help
  local sub="$1"; shift
  local a
  case "$sub" in
    -*)
      deny "protected branch: git global options (-C, --git-dir, --work-tree, ...) are denied; run plain git subcommands. ${WORKFLOW_HINT}" ;;
    status|log|show|diff|rev-parse|rev-list|ls-files|ls-remote|ls-tree|cat-file|grep|blame|shortlog|describe|name-rev|merge-base|fetch|var|count-objects|fsck|version|help|check-ignore|show-ref|for-each-ref)
      # even read-only subcommands have options that write files or execute
      # external commands (log/diff --output, grep -O/--open-files-in-pager,
      # fetch/ls-remote --upload-pack) — deny those
      for a in "$@"; do
        case "$a" in
          --output|--output=*|-O*|--open-files-in-pager*|--upload-pack*|--receive-pack*|--ext-diff|--textconv*)
            deny "protected branch: a git option that writes files or executes external commands (--output, -O, --upload-pack, ...) is denied. ${WORKFLOW_HINT}" ;;
        esac
      done
      return 0 ;;
    remote)
      [ $# -eq 0 ] && return 0
      case "$1" in -v|--verbose|show|get-url) return 0 ;; esac
      deny "protected branch: only read-only git remote forms (-v, show, get-url) are allowed. ${WORKFLOW_HINT}" ;;
    config)
      case "${1:-}" in --get|--get-all|--get-regexp|--list|-l) return 0 ;; esac
      deny "protected branch: only read-only git config forms (--get, --get-all, --get-regexp, --list) are allowed. ${WORKFLOW_HINT}" ;;
    reflog)
      [ $# -eq 0 ] && return 0
      [ "$1" = "show" ] && return 0
      deny "protected branch: only git reflog show is allowed. ${WORKFLOW_HINT}" ;;
    branch)
      check_git_branch_args "$@" ;;
    tag)
      [ $# -eq 0 ] && return 0
      case "$1" in -l|--list|-n*) return 0 ;; esac
      deny "protected branch: git tag creation/deletion is denied (only git tag -l / --list). ${WORKFLOW_HINT}" ;;
    checkout)
      check_git_checkout_args '-b' "$@" ;;
    switch)
      check_git_checkout_args '-c' "$@" ;;
    worktree)
      [ "${1:-}" = "list" ] && return 0
      deny "protected branch: only git worktree list is allowed. ${WORKFLOW_HINT}" ;;
    *)
      deny "protected branch: this git subcommand is not in the read-only allowlist. ${WORKFLOW_HINT}" ;;
  esac
}

check_segment() {
  local seg="$1"
  # trim leading whitespace
  seg="${seg#"${seg%%[![:space:]]*}"}"
  [ -n "$seg" ] || return 0
  # tokenize on whitespace (set -f is active: no glob expansion)
  # shellcheck disable=SC2086
  set -- $seg
  [ $# -ge 1 ] || return 0
  local first="$1" a pos
  first="${first##*/}"
  shift
  case "$first" in
    git)
      check_git_segment "$@"
      return 0 ;;
    command|builtin)
      # `command NAME …` / `builtin NAME …` run the wrapped command, so the
      # wrapped command must itself pass the screen. The read-only lookup
      # forms `command -v/-V NAME` are allowed; `-p` is skipped.
      while [ $# -ge 1 ]; do
        case "$1" in
          -p) shift ;;
          -v|-V) return 0 ;;
          --) shift; break ;;
          -*) deny "protected branch: this ${first} option is not allowed. ${WORKFLOW_HINT}" ;;
          *) break ;;
        esac
      done
      [ $# -ge 1 ] || return 0
      check_segment "$*"
      return 0 ;;
    sort)
      for a in "$@"; do
        case "$a" in
          -o*|--output|--output=*)
            deny "protected branch: sort with an output file (-o/--output, including the cuddled -oFILE form) is denied. ${WORKFLOW_HINT}" ;;
        esac
      done
      return 0 ;;
    uniq)
      # "uniq INPUT OUTPUT" writes OUTPUT — allow at most one positional arg
      pos=0
      for a in "$@"; do
        case "$a" in
          -*) ;;
          *) pos=$((pos+1)) ;;
        esac
      done
      [ "$pos" -ge 2 ] \
        && deny "protected branch: uniq with an output file argument is denied. ${WORKFLOW_HINT}"
      return 0 ;;
    rg)
      for a in "$@"; do
        case "$a" in
          --pre|--pre=*|--hostname-bin*)
            deny "protected branch: rg --pre (preprocessor command execution) is denied. ${WORKFLOW_HINT}" ;;
        esac
      done
      return 0 ;;
  esac
  local w
  for w in $SAFE_SIMPLE; do
    [ "$first" = "$w" ] && return 0
  done
  deny "protected branch: command is not in the read-only inspection allowlist; failing closed. ${WORKFLOW_HINT}"
}

# split on pipes, semicolons, ampersands and newlines; every segment must be
# read-only. Quoted operators split too — that only over-denies (fail closed).
# Scan both the raw (redirection-stripped) command and a dequoted rendering of
# it, so a denied option cannot be smuggled past a per-command arg screen by
# quoting it (sort "-o" FILE, git log "--output=FILE").
scan_readonly_segments() {
  local SEGS SEG
  SEGS="$(printf '%s' "$1" | tr '|;&' '\n')"
  while IFS= read -r SEG; do
    check_segment "$SEG"
  done <<EOF
$SEGS
EOF
}

DQ_STRIPPED="$(printf '%s' "$STRIPPED" | tr -d "\\\\\"'")"
scan_readonly_segments "$STRIPPED"
[ "$DQ_STRIPPED" != "$STRIPPED" ] && scan_readonly_segments "$DQ_STRIPPED"

allow
