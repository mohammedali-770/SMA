# sql: findings

### F-DYN-sql-001

- Severity: Low
- Aspect: Documentation accuracy (generated reference)
- Where: `docs/reference/docs-generate.mjs` (trigger and policy extraction) and the generated `docs/reference/database.md` "Triggers" and "Tables" sections at 6220ee3
- Effective: yes (the generated file is committed and `docs:check` regenerates it to the same wrong text)
- What is wrong: The trigger list is wrong in both directions. 5 of the 90 listed names are not triggers in a database built from the chain (`audit_probe`, `probe`, `v20261023_note`, `v20261023_drop` are temporary probes inside verification blocks; `set_` is a format-string fragment cut at `%`). 8 live triggers are not listed: 6 `set_*_updated_at` triggers made by the format loop in `202607x_catalog.sql`, and the 2 constraint triggers `validate_new_order_item_modifiers_on_item` and `..._on_modifier` (`create constraint trigger` is not matched). The function list carries `pg_temp` (a temporary helper) and two functions dropped by `202610x_drop_tap_payment_rpcs.sql` without saying they were dropped. Tables show "none declared" for `lazywait_catalog_items` and `lazywait_catalog_pulls`, which have 1 live policy each. This confirms F-DRF-05-004 and extends it.
- Evidence: `schema-vs-reference.md` in this directory; `effective-schema-tip.sql`; catalog queries on `sma_chain_template` (`pg_trigger`, `pg_policies`, `pg_proc`).
- How to reproduce or confirm: run `.github/sql-ci/run.sh` with `PGHOST=127.0.0.1 PGUSER=postgres`, then `select distinct tgname from pg_trigger where not tgisinternal` and compare with the list in `docs/reference/database.md`.
- Impact: A reader relying on the reference to know which triggers guard order-modifier integrity, or which tables have no RLS policy, is misled. The document states it is a source-derived index, so the harm is limited to review and audit work.
- Confidence: High (measured on the local chain)
- Suggested fix: make the generator ignore temp-object probes and skip names containing `%`, match `create constraint trigger`, apply `drop function` and `drop trigger` statements when building "last defined", and say the policy column counts statements, or compute the list from the chain database instead.
- Live step implied: no

### F-DYN-sql-002

- Severity: Info
- Aspect: Migration robustness (idempotence of the chain)
- Where: `.github/sql-ci/run.sh` idempotence step; files `202608x_comp_members.sql` (line 235, `create or replace function admin_list_comp_members` changes the return type), `202610x_catalog_delete_open_checkout_guard.sql` (line 162), `202610x_cancelled_orders_guard.sql`, `202607x_whatsapp_otp.sql` (line 77, constraint already exists) and five more
- Effective: no for Production (applied once through the owner workflow); the step is report only in CI
- What is wrong: 10 of 169 files cannot be re-applied onto a database that already has them. Three are scheduler or cron files that refuse by design. The others fail on an unguarded constraint, a changed `create or replace` return type, or a precondition that the later state no longer meets. This matters only if a partially applied migration must be retried by hand.
- Evidence: `sql.log` lines after "Idempotence", output of run.sh at 6220ee3.
- How to reproduce or confirm: `PGHOST=127.0.0.1 PGUSER=postgres .github/sql-ci/run.sh` and read the "not idempotent" lines.
- Impact: Low; applied migrations are transactional and are applied once by name.
- Confidence: High
- Suggested fix: none needed unless retry-after-failure becomes a supported procedure; then add `drop function if exists` or `if not exists` guards.
- Live step implied: no

### F-DYN-sql-003

- Severity: Low
- Aspect: Test coverage (quarantined suites)
- Where: `.github/sql-ci/known-failing.txt` entries `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`
- Effective: yes (2 of 106 suites do not gate anything)
- What is wrong: Both quarantined suites still fail at 6220ee3 with the recorded error (`STATUS products.total` at line 132; `vault.decrypted_secrets.decrypted_secret must be read-only` at line 280), so the Lazywait mapping and the sync scheduler have no passing SQL suite guarding them. The first error reads like a stale assertion about a column, the second is a harness gap (the vault view shim).
- Evidence: single-suite runs against a clone of the template: exit 1 with the two messages above.
- How to reproduce or confirm: `createdb -T sma_chain_template x; psql -v ON_ERROR_STOP=1 -d x -f supabase/tests/lazywait_mapping_test.sql`.
- Impact: Regressions in those two areas would be caught only by other suites or by hand.
- Confidence: High
- Suggested fix: re-read the failing cases and either fix the assertion or the shim, then delete the entries (the script fails the build when a quarantined suite starts passing).
- Live step implied: no

### F-DYN-sql-004

- Severity: Info
- Aspect: Environment (not a product defect)
- Where: `.github/sql-ci/run.sh` line building `test.dblink_conninfo` (`host=${PGHOST:-127.0.0.1}`)
- Effective: only in sandboxes like this one
- What is wrong: When `PGHOST` is a unix-socket directory and the client user is not the OS user of the server, the five concurrency suites (including `server_input_bounds_test.sql` CASE 11) fail on peer authentication, because dblink runs inside the server. This was the one failure on the pinned tree. With `PGHOST=127.0.0.1 PGUSER=postgres` all pass. The script does not warn about this.
- Evidence: this run, 0 failures; pinned-tree run recorded `Peer authentication failed for user "root"` at line 827.
- How to reproduce or confirm: run.sh with `PGHOST=/var/run/postgresql` as root.
- Impact: None on the product. A false failure in local runs.
- Confidence: High
- Suggested fix: document the TCP requirement in the script header or default the conninfo host to 127.0.0.1 regardless of `PGHOST`.
- Live step implied: no
