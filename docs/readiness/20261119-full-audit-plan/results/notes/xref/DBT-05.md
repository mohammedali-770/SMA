# DBT-05 cross-references: suite to migration map

| Suite                                | Migration(s) it covers                                                                                                 | Effective objects it calls                                                                                                                                                                                                                                                    | Not exercised by this suite                                                                                                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cancelled_order_followups_test.sql` | `20261015_120000_cancelled_order_followups`                                                                            | `begin_lazywait_create_attempt`, `requeue_lazywait_order`, `lazywait_requeue_eligibility`, `reap_stale_lazywait_syncs`, `claim_lazywait_sync_one/_batch`, `request_customer_pos_resend`, `admin_set_order_status`; grants on two RPCs                                         | a cancelled order left `pending`/`failed` reaching reaper branch (d) (F-DBT-05-001); the claim `status <> 'cancelled'` filters (pinned by the guard suite, F-DBT-05-004); AAL2 half of `is_admin()` (harness stub)                                                |
| `cancelled_orders_guard_test.sql`    | `20261012_120000_cancelled_orders_guard`, amended for `20261018_120000_refund_cancelled_paid_orders`                   | `request_customer_pos_resend`, `claim_lazywait_sync_one/_batch`, trigger `set_order_refund_enrollment` via `order_refund_due`, `reap_stale_lazywait_syncs`, `place_customer_order`, `place_order`, `begin_payment_attempt`, `begin_session_attempt`, `admin_set_order_status` | the cancellation-refund branch's own conditions (`payment_records` paid row, `total > 0`, `old` not already cancelled-paid): owned by `refund_cancelled_paid_orders_test.sql`, another package; the deadline sweep for a cancelled `pending` order (F-DBT-05-001) |
| `checkout_preview_parity_test.sql`   | effective `compute_order_snapshot`, `place_order`, `validate_coupon` (money-path pair `12b6816d256c` / `22e2d4293545`) | the three above; seed branch `b0000000-…-0001`, coupon `SEEDPCT15`                                                                                                                                                                                                            | `loyalty_points_earned`, `vat_amount`, `is_comped` parity (F-DBT-05-003); call as `authenticated` (runs as superuser with `test.auth_uid`); the `\if :{?parity_emit}` emit mode (run by the regeneration script, not CI)                                          |

Notes for later packages:

- Both cancelled-order suites pin the money-path pair by `md5(pg_get_functiondef(...))`:
  `place_order` `12b6816d256c…`, `compute_order_snapshot` `22e2d4293545…`.
  They pass on the template, so the chain at `fe53628` still carries that pair.
- `checkout_preview_parity_test.sql` digest `096d83735e2f…` equals
  `apps/mobile/src/features/checkout/previewParity.fixture.json:17`. The MCO/MLB
  package that reads `previewParity.test.ts` / `previewTotals.ts` should check
  the app side against the same fixture.
- The guard suite uses three invented phone numbers (lines 436, 463, 483) that
  are on `scripts/test-phone-allowlist.json` (3 matches counted).
- Reaper branch (d) still dead-letters a cancelled `pending` order and queues
  `pos_failed`; only `push-dispatch/index.ts:610` stops the push. Already
  F-DBM-05-003 / F-DBM-35-002; the EF package for push-dispatch should confirm
  the deployed version carries that skip.
- Harness reliance: `auth.uid()`, `is_admin()` and `is_staff()` come from
  `test.auth_uid` / `test.is_admin` / `test.is_staff` settings, so no suite here
  exercises the AAL2 half of `is_admin()`; grants are checked with
  `has_function_privilege` and, for Resend and `place_customer_order`, by an
  actual call under `set local role authenticated` after `discard plans`.
