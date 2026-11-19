# Cross-references: DBM-33

- `begin_session_attempt` (20261003_120000:272) carries the same per-line
  50-unit cap as `place_customer_order`, in the same shape, with no line-count
  or per-product total. The split-line bypass in F-DBM-33-001 most likely
  applies to the online path too. The auditor of 20261003_120000 and the X02
  money audit should confirm it.
- `place_customer_order` is redefined in 20261012_120000. Whoever audits that
  file should check that the guard block is still verbatim and the
  `search_path` is unchanged (it is `public` at :359).
- `supabase/functions/_shared/lazywait.ts:592` puts the address label and
  description on the POS ticket, unfiltered; see F-DBM-33-002. Relevant to the
  EFL package.
- The paired suite `supabase/tests/server_input_bounds_test.sql` CASE 11 failed
  in the shared run, because of dblink peer authentication
  (`results/dynamic/sql-ci-run.log:417`), not because of the migration. A
  manual two-session run in DBM-33 confirmed the lock.
