#!/usr/bin/env bash
#
# Replay the whole migration chain onto an empty database, then run every SQL
# suite against a fresh copy of it.
#
# WHY THIS EXISTS. `supabase/tests/*.sql` ran in no CI job. Twenty-six suites
# were written, reviewed and merged without ever executing — two of them
# guarding migrations that are still unapplied. "Run the harness" was a manual
# step somebody had to remember, and the failure mode of forgetting was silent.
#
# This is deliberately NOT a Supabase emulator. It is a plain PostGIS Postgres
# plus the smallest shim the chain actually references (see bootstrap.sql).
# What it proves: the chain applies cleanly and in order onto an empty
# database, and the suites' assertions hold. It also REPORTS which files refuse
# a re-apply onto the full chain, and why (see that step). What it
# does NOT prove: anything about production data, pg_cron actually firing, or
# pg_net actually posting.
#
# ISOLATION. Each suite gets its own database cloned from a template, rather
# than a shared database wrapped in a transaction. 24 of the 26 suites already
# issue their own `begin` / `rollback`; wrapping those in an outer transaction
# would let the suite's own `rollback` close the OUTER one, after which the
# rest of that file would run in autocommit and leave fixtures behind for
# whatever ran next. Cloning is both correct and, because Postgres copies a
# template at the file level, cheap.
#
# Every suite runs even after one fails, so a single broken file does not hide
# the state of the other twenty-five.
#
# RUNNING IT LOCALLY. Point the libpq variables at a throwaway PostGIS 16
# server, on any port and by TCP or socket:
#   PGHOST=127.0.0.1 PGPORT=55434 PGUSER=postgres PGDATABASE=postgres .github/sql-ci/run.sh
# It drops and recreates databases named sma_*, so never aim it at a server
# that holds anything you want. The dblink step below works out how the server
# reaches itself; SQL_CI_DBLINK_HOST overrides that if it guesses wrong.

set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"

MIGRATIONS_DIR="$ROOT/supabase/migrations"
TESTS_DIR="$ROOT/supabase/tests"

ADMIN_DB="${PGDATABASE:-postgres}"
TEMPLATE_DB="sma_chain_template"

ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

# -X ignores ~/.psqlrc; ON_ERROR_STOP makes a mid-file error fail that file
# rather than ploughing on and reporting a misleading later error.
psql_on() { psql -X -q -v ON_ERROR_STOP=1 --no-align --tuples-only -d "$1" "${@:2}"; }

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
ok()   { printf '  \033[32mok\033[0m    %s\n' "$*"; }
bad()  { printf '  \033[31mFAIL\033[0m  %s\n' "$*"; }

# ---------------------------------------------------------------------------
step "Server"
psql_on "$ADMIN_DB" -c 'select version();'

# ---------------------------------------------------------------------------
step "Build the template database"
dropdb --if-exists "$TEMPLATE_DB"
createdb "$TEMPLATE_DB"
ok "created $TEMPLATE_DB"

psql_on "$TEMPLATE_DB" -f "$HERE/bootstrap.sql"
ok "bootstrap.sql"

# ---------------------------------------------------------------------------
step "Migration chain"
migration_count=0
# Filename order IS apply order — versions are date-prefixed. `find | sort`
# rather than glob expansion, whose order is locale-dependent.
while IFS= read -r f; do
  migration_count=$((migration_count + 1))
  if psql_on "$TEMPLATE_DB" -f "$f" >/dev/null 2>"$ERR"; then
    ok "$(basename "$f")"
  else
    bad "$(basename "$f")"
    sed 's/^/        /' "$ERR"
    # The chain is ordered and cumulative: everything after a failure would
    # fail for a reason that is not its own, so stop and report cleanly.
    printf '\n\033[31mMigration chain failed at file %d. Suites not run.\033[0m\n' "$migration_count"
    exit 1
  fi
done < <(find "$MIGRATIONS_DIR" -maxdepth 1 -name '*.sql' | sort)
printf '\n  %d migrations applied cleanly.\n' "$migration_count"

# ---------------------------------------------------------------------------
step "Idempotence — re-applying the chain on a throwaway clone (REPORT ONLY)"
# The replay runs on a CLONE of the freshly built chain, never on the template the
# suites are cloned from. A replay re-runs every older migration, and an older file
# that no longer matches a body a later migration moved refuses and rolls back,
# leaving the older bodies from the files that did re-run. Replaying in place put
# that mixed state under every suite: a later migration that legitimately changed
# a function an earlier file pins made unrelated suites fail (the watchdog matrix
# and six refund and POS suites), on a database state no production run ever has.
# The suites must see the state a fresh apply produces, which is what a fresh
# Supabase project gets.
REPLAY_DB="sma_chain_replay"
dropdb --if-exists "$REPLAY_DB"
createdb -T "$TEMPLATE_DB" "$REPLAY_DB"
# Non-fatal, deliberately. This replays every file, in order, onto a database
# that already holds the WHOLE chain, so it is not a model of retrying one
# failed file. Two kinds of refusal are expected, and the step names each file
# and sorts it by what refused it, rather than describing the result in general
# terms:
#
#   guard      the file's own DO block raised (CONTEXT "... at RAISE"): a
#              scheduler refusing to double-schedule a cron job, a
#              PRECONDITION / pre-image check that the function it rewrites
#              is the body it was derived from, or the file's closing
#              self-verification. On a database where a LATER file has already
#              moved that body, refusing is correct.
#   statement  plain DDL failed: an unguarded constraint, a
#              `create or replace function` whose return type changed since,
#              a `create function` with no `or replace`. These are the files
#              that could not be retried by hand after a partial apply.
#
# psql runs each file WITHOUT -1, so a file without its own begin/commit keeps
# the statements that ran before its error. A later refusal can therefore be a
# knock-on of an earlier one; the per-file error below is what to read.
#
# Production applies each file once, by name, through the owner workflow; none
# of this is a defect there. Failing the build on it would assert a property
# the codebase has deliberately chosen not to have.
idem_failed=0
idem_guard=()
idem_stmt=()
while IFS= read -r f; do
  name="$(basename "$f")"
  if ! psql_on "$REPLAY_DB" -f "$f" >/dev/null 2>"$ERR"; then
    idem_failed=$((idem_failed + 1))
    # The first ERROR line, without psql's "psql:<path>:<line>: ERROR:" prefix.
    reason="$(grep -m1 'ERROR:' "$ERR" | sed -E 's/^psql:[^:]*:[0-9]+: ERROR:[[:space:]]*//' | cut -c1-160 || true)"
    if grep -qE 'CONTEXT: .* at RAISE' "$ERR"; then
      idem_guard+=("$name — $reason")
      printf '  \033[33mrefused\033[0m %s (guard)\n' "$name"
    else
      idem_stmt+=("$name — $reason")
      printf '  \033[33mrefused\033[0m %s (statement)\n' "$name"
    fi
    # NOTICE lines ("already exists, skipping") are the replay working; only
    # the error and its context say why the file refused.
    grep -v 'NOTICE:' "$ERR" | sed 's/^/        /' || true
  fi
done < <(find "$MIGRATIONS_DIR" -maxdepth 1 -name '*.sql' | sort)
dropdb --if-exists "$REPLAY_DB"
if [ "$idem_failed" -eq 0 ]; then
  ok "chain re-applies cleanly"
else
  printf '\n  %d of %d files refuse a re-apply onto the full chain (report only):\n' \
    "$idem_failed" "$migration_count"
  if [ "${#idem_guard[@]}" -ne 0 ]; then
    printf '    %d refused by the file'"'"'s own check (a RAISE in its DO block: a cron job already scheduled, a pre-image a later file moved, or a self-verification that does not hold on the replayed state):\n' \
      "${#idem_guard[@]}"
    for n in "${idem_guard[@]}"; do printf '      - %s\n' "$n"; done
  fi
  if [ "${#idem_stmt[@]}" -ne 0 ]; then
    printf '    %d failed on an unguarded statement (would need a guard to be retried by hand):\n' \
      "${#idem_stmt[@]}"
    for n in "${idem_stmt[@]}"; do printf '      - %s\n' "$n"; done
  fi
fi

# ---------------------------------------------------------------------------
step "Test-harness contract"
# The idempotence replay ran on its own clone and is already dropped, so nothing
# it did reaches the template this installs the overrides into.
psql_on "$TEMPLATE_DB" -f "$HERE/harness.sql"
ok "harness.sql"

# ---------------------------------------------------------------------------
step "Seed"
# The repository's OWN seed, the one `supabase db reset` runs. Suites reference
# its fixed branch ids (b0000000-…-0001) directly, so without it a third of
# them fail on orders_branch_id_fkey for a reason that has nothing to do with
# what they are testing. It seeds catalog and coupons only — deliberately no
# auth users, which is why suites that need a customer create their own.
psql_on "$TEMPLATE_DB" -f "$ROOT/supabase/seed.sql"
ok "supabase/seed.sql"

# ---------------------------------------------------------------------------
step "dblink self-connection for the concurrency suites"
# Five suites open a genuine second session through dblink (see the note at the
# suite loop). dblink runs INSIDE the server, so the conninfo has to say how the
# SERVER reaches itself, which is not always how this client reached it:
#
#   port  the server's own `port` setting, not PGPORT. They differ whenever the
#         client goes through a mapped port (a container published on 55432
#         listens on 5432 inside).
#   host  PGHOST when it is a TCP host. A socket directory (PGHOST=/var/run/…)
#         is a different case: peer authentication then compares the OS user
#         of the SERVER with the database user, and fails for a client running
#         as anyone else (audit F-DYN-sql-004). So the candidates are tried in
#         order, PGHOST, 127.0.0.1, then each socket directory the server
#         listens on, and the first that connects is used.
#   user  the user this client authenticated as.
#
# SQL_CI_DBLINK_HOST overrides the host outright. In CI (PGHOST=localhost, the
# server on 5432) the first candidate connects, so the conninfo is exactly the
# one this script always passed.
server_port="$(psql_on "$ADMIN_DB" -c 'show port')"
server_user="$(psql_on "$ADMIN_DB" -c 'select current_user')"
server_sockets="$(psql_on "$ADMIN_DB" -c 'show unix_socket_directories')"
dblink_hosts=()
if [ -n "${SQL_CI_DBLINK_HOST:-}" ]; then
  dblink_hosts=("$SQL_CI_DBLINK_HOST")
else
  [ -n "${PGHOST:-}" ] && dblink_hosts+=("$PGHOST")
  dblink_hosts+=("127.0.0.1")
  IFS=',' read -r -a _socks <<<"$server_sockets"
  for d in "${_socks[@]}"; do
    d="$(printf '%s' "$d" | tr -d '[:space:]')"
    [ -n "$d" ] && dblink_hosts+=("$d")
  done
fi
PROBE_DB="sma_dblink_probe"
dropdb --if-exists "$PROBE_DB"
createdb "$PROBE_DB"
psql_on "$PROBE_DB" -c 'create extension if not exists dblink' >/dev/null
dblink_host=""
probe_errors=""
for h in "${dblink_hosts[@]}"; do
  ci="host=$h port=$server_port user=$server_user dbname=$PROBE_DB"
  # Through stdin, so psql interpolates :'ci' as a quoted literal.
  if out="$(printf '%s\n' "select dblink_connect('probe', :'ci');" "select dblink_disconnect('probe');" \
              | psql_on "$PROBE_DB" -v ci="$ci" 2>&1)"; then
    dblink_host="$h"
    break
  fi
  probe_errors+="        host=$h: $( { printf '%s\n' "$out" | grep -m1 'DETAIL:' || printf '%s\n' "$out" | grep -m1 'ERROR:'; } | sed -E 's/^[[:space:]]*//' || true)"$'\n'
done
dropdb --if-exists "$PROBE_DB"
if [ -n "$dblink_host" ]; then
  ok "host=$dblink_host port=$server_port user=$server_user"
else
  # Use the first candidate anyway, so the five suites FAIL with the real error
  # rather than skip, which would report green.
  dblink_host="${dblink_hosts[0]}"
  bad "no candidate host let the server connect to itself; the concurrency suites will fail"
  printf '%s' "$probe_errors"
  printf '        set SQL_CI_DBLINK_HOST to a host the server can reach itself on, or use TCP (PGHOST=127.0.0.1)\n'
fi

# ---------------------------------------------------------------------------
step "SQL suites"
suite_total=0
suite_failed=0
suite_known=0
suite_unexpected_pass=0
failed_names=()
unexpected_pass_names=()

# Quarantine list. Entries are suites that fail for reasons pre-dating this
# harness — see known-failing.txt for the reason attached to each one.
KNOWN_FILE="$HERE/known-failing.txt"
is_known() {
  [ -f "$KNOWN_FILE" ] || return 1
  grep -vE '^[[:space:]]*(#|$)' "$KNOWN_FILE" | grep -qxF "$1"
}

while IFS= read -r f; do
  suite_total=$((suite_total + 1))
  name="$(basename "$f")"
  db="sma_suite_$suite_total"

  # Clone per suite. `createdb -T` needs no other session connected to the
  # template, which is why nothing holds a connection to it outside the steps
  # above.
  dropdb --if-exists "$db"
  createdb -T "$TEMPLATE_DB" "$db"

  # Hand every suite a conninfo for its OWN clone, so the five suites that need a
  # genuine second session actually run instead of skipping.
  #
  # WHY THIS MATTERS. Those suites guard CONCURRENCY — single-claim safety on
  # refunds, pre-send races on the POS worker, and the per-phone lock on OTP
  # reservations. Every one of them opens with a `SKIP … (no
  # test.dblink_conninfo)` when the setting is absent, and nothing set it, so all
  # five have been skipping in CI since they were written. A suite that skips
  # reports the same green as a suite that passes.
  #
  # The connection points at "$db" — this suite's own clone — so a second session
  # sees exactly the fixtures the suite committed and nothing from any other.
  if psql_on "$db" \
       -c "select set_config('test.dblink_conninfo', 'host=$dblink_host port=$server_port user=$server_user dbname=$db', false)" \
       -f "$f" >/dev/null 2>"$ERR"; then
    if is_known "$name"; then
      # A quarantined suite that passes means the list is stale. Failing here
      # is what stops known-failing.txt decaying into a permanent ignore-list.
      printf '  \033[33mFIXED\033[0m %s — now passes; remove it from known-failing.txt\n' "$name"
      suite_unexpected_pass=$((suite_unexpected_pass + 1))
      unexpected_pass_names+=("$name")
    else
      ok "$name"
    fi
  elif is_known "$name"; then
    printf '  \033[33mknown\033[0m %s\n' "$name"
    suite_known=$((suite_known + 1))
  else
    bad "$name"
    detail="$(tail -n 8 "$ERR" | tr '\n\r' '  ' | sed 's/%/%25/g')"
    printf '::error file=supabase/tests/%s::SQL suite failed: %s — %s\n' "$name" "$name" "$detail"
    sed 's/^/        /' "$ERR"
    suite_failed=$((suite_failed + 1))
    failed_names+=("$name")
  fi

  dropdb --if-exists "$db"
done < <(find "$TESTS_DIR" -maxdepth 1 -name '*.sql' | sort)

# ---------------------------------------------------------------------------
step "Existing data — this change's migrations onto a database that holds rows (REPORT ONLY)"
# Everything above starts from an EMPTY database, so no backfill in the chain
# has ever met a row. existing-data.sh builds the schema as it stood before this
# change, fills it through the real RPCs, applies the change's files on top and
# checks what happened to those rows. See the header of that script.
#
# REPORT ONLY until it has proven stable on real pull requests: a failure is
# printed and annotated, and does not fail the job. To make it a gate, set
# SQL_CI_EXISTING_DATA_BLOCKING: '1' in the suites job's env in
# .github/workflows/sql-suites.yml.
existing_rc=0
"$HERE/existing-data.sh" || existing_rc=$?

# ---------------------------------------------------------------------------
step "Summary"
printf '  migrations : %d applied (re-apply onto the full chain: %s)\n' \
  "$migration_count" \
  "$([ "$idem_failed" -eq 0 ] && echo 'every file is a no-op' \
     || echo "$idem_failed refuse — ${#idem_guard[@]} by their own guard, ${#idem_stmt[@]} on a statement; report only, listed above")"
printf '  suites     : %d run, %d passed, %d quarantined, %d NEW failures\n' \
  "$suite_total" \
  "$((suite_total - suite_failed - suite_known - suite_unexpected_pass))" \
  "$suite_known" "$suite_failed"

if [ "$existing_rc" -eq 0 ]; then
  printf '  existing   : the change applied onto existing rows and every check held\n'
elif [ "${SQL_CI_EXISTING_DATA_BLOCKING:-0}" = "1" ]; then
  printf '  existing   : FAILED (blocking)\n'
else
  printf '  existing   : FAILED (report only — not failing the job)\n'
  printf '::warning::existing-data stage failed (report only): see "Existing data" in this log\n'
fi

if [ "$suite_total" -eq 0 ]; then
  printf '\n\033[31mNo suites were discovered — that is a harness bug, not a pass.\033[0m\n'
  exit 1
fi

if [ "$suite_unexpected_pass" -ne 0 ]; then
  printf '\n\033[33mQuarantined but now PASSING — delete these from known-failing.txt:\033[0m\n'
  for n in "${unexpected_pass_names[@]}"; do printf '  - %s\n' "$n"; done
fi

if [ "$suite_failed" -ne 0 ]; then
  printf '\n\033[31mNew failures (not quarantined):\033[0m\n'
  for n in "${failed_names[@]}"; do printf '  - %s\n' "$n"; done
fi

# Only NEW failures and stale quarantine entries fail the build. Idempotence is
# reported, not enforced — see the note on that step. The existing-data stage
# fails it only once SQL_CI_EXISTING_DATA_BLOCKING=1.
if [ "$suite_failed" -ne 0 ] || [ "$suite_unexpected_pass" -ne 0 ]; then
  exit 1
fi
if [ "$existing_rc" -ne 0 ] && [ "${SQL_CI_EXISTING_DATA_BLOCKING:-0}" = "1" ]; then
  exit 1
fi

printf '\n\033[32mNo new failures: %d/%d suites pass against a fresh %d-migration database (%d quarantined).\033[0m\n' \
  "$((suite_total - suite_known))" "$suite_total" "$migration_count" "$suite_known"
