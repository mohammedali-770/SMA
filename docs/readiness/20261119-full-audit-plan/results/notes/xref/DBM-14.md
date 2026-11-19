# Cross-references: DBM-14

- `compute_order_snapshot` (effective `20260924120000:655`) has no
  `branch_modifier_availability` check in its modifier loop (lines 857-871),
  and its product guard (line 775) has no lazy-expiry clause. `place_order`
  has both. Relevant to X02 (money path) and to whoever audits 20260924120000
  (F-DBM-14-002).
- `docs/ARCHITECTURE.md:338-340` says `begin_checkout_session` and
  `compute_order_snapshot` "never needed to be" touched because `is_available`
  stays authoritative. For options that is untrue; the claim belongs with the
  docs package that owns ARCHITECTURE.md.
- `is_call_center()` and `is_branch_operator()` (effective
  `20260820100500_ops_branch_scoping.sql`) do not require AAL2, unlike
  `is_admin()`. Every delivery and availability RPC in this package rests on
  them (F-DBM-14-008).
- The ops console (`src/components/ops/branchConsole.ts:92`, `:355-375`) lists
  untimed closures and offers a bulk reopen; whether it offers snooze or reopen
  on an untimed row is for the console package to settle (F-DBM-14-001).
- `20260928120000:402-404` enqueues an admin push for every
  `branch_delivery_events` row with action `delivery_paused`, which includes a
  timer change (rewindow) and any non-JWT write recorded as `automatic`.
- Structural wiring checks `supabase/tests/branch_availability_snooze_test.sql:394-403`
  and `supabase/tests/branch_delivery_control_test.sql:404-417` are
  satisfiable by comments and by sibling clauses (F-DBM-14-006); the SQL-suite
  package should weigh them as non-evidence.
- `20260929120000_db_advisor_hardening` carries the TRUNCATE revoke for
  `branch_modifier_availability` and is, per CLAUDE.md §8 as of 2026-11-11,
  unapplied (F-DBM-14-003). X01 should read live `relacl` for it.
