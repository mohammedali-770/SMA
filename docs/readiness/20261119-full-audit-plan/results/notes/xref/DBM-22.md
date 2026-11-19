# Cross-references: DBM-22

- `operations_alerts_outbox_for_event` (20260903120000) is superseded by
  20260913120000_alert_recovery_email_pairing.sql (DBM-24), which adds the
  recovery pairing rule. That package should check that the email gate here
  (flag, language, severity floor, recovery switch) is carried forward.
- `claim_operations_alert_emails`, `finalize_operations_alert_email`,
  `release_operations_alert_email` and `operations_alerts_dispatch_recipients`
  are called by supabase/functions/operations-alert-dispatch/index.ts:208, 220,
  247, 266, 277. The function calls `release` for every claimed row when the
  SMTP connection cannot open (:242-252), which is what strands rows at the cap
  (F-DBM-22-002). EF package: check that it never calls `release` after a send
  started.
- 20260913120000 reads the claim's default `p_max_attempts` (5) out of
  `pg_get_function_arguments` (CLAUDE.md §8, row 87). Any fix to F-DBM-22-002
  that changes the cap must keep that assertion in step.
- `verify_operations_alert_dispatch_signature` is called by
  operations-alert-dispatch/index.ts:142; an RPC error becomes HTTP 500 (:147),
  which is how F-DBM-22-004 surfaces.
- `compute_order_snapshot` (effective in 20260924120000) is called by
  `begin_checkout_session` and `preview_loyalty_points` (measured on the chain).
  X02 should treat F-DBM-22-003 (no modifier-availability check, no lazy snooze
  expiry on the snapshot path) as a parity gap between the cash and card paths;
  `insert_order_from_snapshot` does not re-check availability either.
- The comment "see the header of this migration" in `compute_order_snapshot` is
  carried into 20260908120000:729 and 20260924120000:809 (F-DBM-22-006).
- docs/MIGRATIONS.md rows 79 and 80 use a different skel transform from §4
  (F-DBM-22-007); whoever audits that slice of docs/MIGRATIONS.md should check
  the other rows for the same mixed basis.
