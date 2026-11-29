# DELTA-16

Slice: `.github/sql-ci/run.sh` (blob 6fc63257645b), changed by commit 2c329e7 (#518). Read in full, lines 1-262.

No findings.

What the change does: lines 85-113 now create a clone `sma_chain_replay` from the freshly built template (`createdb -T "$TEMPLATE_DB"`, line 97), replay every migration on the clone (line 107), and drop it (line 113). Before, the replay ran on the template itself, and the suites were cloned from that template. The report-only behaviour (`idem_failed`, lines 105-118) and the summary (line 221) are unchanged.

Checked and found sound:

- No session holds the template when `createdb -T` runs at line 97. Every earlier use of it is a finished `psql` call. `dropdb --if-exists` at line 96 clears a clone left by an interrupted earlier run. Only the `ERR` temp file is covered by the trap (line 41), so a killed run leaves a clone behind until the next run.
- The harness and seed still go onto the template afterwards (lines 124, 134), and the replay never had them. The state the suites clone from is therefore the single-apply chain plus harness plus seed.
- Cluster-wide effects of the replay: a search of the migrations for role, database and system alterations (`alter (database|role|system)|create role|create user`) matched one file, in a comment only (`branch_variant_availability.sql:566`, 2026-09-23 migration). The search term matched that comment line, so the term works. No replay side effect leaves the clone.
- Claim in the new comment (lines 86-94) that an in-place replay leaves a mixed state: confirmed by execution. I cloned `sma_chain_template` into `audit_delta_16_1`, replayed all 169 migration files in order, and compared `md5(pg_get_functiondef)` of every function in `public`. Seven functions had different bodies (including `order_integrity_watchdog`, `finalize_order_refund`, `begin_lazywait_create_attempt`, `request_customer_pos_resend`, `requeue_lazywait_order`, `operations_health_snapshot_internal`), and `claim_order_refund` gained a second overload (`claim_order_refund(text)`; the template has one). Five files refused on replay (cancelled_orders_guard, payment_refund_visibility, refund_retry_backoff, catalog_delete_open_checkout_guard, pos_resend_refund_guards). The template and clone differences in `current_app_role()` and `jwt_has_aal2()` are likely harness overrides already in the template; I did not separate them. I dropped the clone.

## Earlier findings touched

- F-SQH-01-003 (the report-only replay ran into the template every suite is cloned from): fixed. Evidence `.github/sql-ci/run.sh:95-97` (clone) and `:107,113` (replay on the clone, then drop). Its suggested fix ("replay into a separate throwaway database") is what the delta does.
- F-DBM-38-S006: not changed. It cites the replay as report-only; that is still true at `run.sh:85` and `:117`.
- F-DBT-23-001: not changed. The harness is still loaded into the template before the suites (`run.sh:124`), so the production `jwt_has_aal2()` body is still not examined by any suite.
- F-DBT-23-005: not changed. The `test.dblink_conninfo` setting is at `run.sh:177-179`.

## Not verified

- The comment's and the commit message's claim that the in-place replay made the watchdog matrix and six refund and POS suites fail. I confirmed the mixed state it describes, but did not re-run the suites against an in-place-replayed database.
- Behaviour on the GitHub-hosted runner (service container, `PGHOST` and user setup). I ran only against the local socket.
- A full run of the script. It rebuilds `sma_chain_template`, which I am forbidden to modify, so I ran the replay steps by hand on a clone.
