# DOC-07 cross-references

- `docs/BACKUP_RECOVERY.md:136,452` and `docs/ROLLBACK.md:174` still describe the refund worker as off (current tree); the current runbook says on. Owners of those two files should record the same contradiction (F-DOC-07-003).
- `docs/OWNER_ACTIONS.md:4977` (pinned; section 47.20, third bullet) still says "Nothing alerts on it" for duplicate payments, contradicting R15 (`20261013…_payment_refund_visibility.sql:710-720`). Not this package's file.
- `docs/PAYMENTS.md:42` and `CLAUDE.md:88` (current) are the claim that online payment is on; the live value is a Phase 7 read of `app_settings.online_payment_enabled`.
- `docs/GO_LIVE_READINESS.md:230-231` holds the admin lockout break-glass the runbook does not link.
- The `place_order` function reads `online_payment_enabled` as well as `begin_checkout_session`; payment-initiate reads neither (reads the provider row only).
