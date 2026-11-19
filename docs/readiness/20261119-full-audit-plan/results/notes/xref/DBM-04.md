# Cross-references from DBM-04

- `finalize_checkout_session` (20260712170000:313) is the **effective** Moyasar
  finalize; called once from `supabase/functions/_shared/moyasarVerify.ts:392`.
  Any package auditing Moyasar verification should read it as current code,
  not Tap history. The fake in `supabase/functions/_shared/__fixtures__/paymentFakes.ts:691`
  claims to mirror it, "row picker included (20260712170000)"; parity of that
  fake is for EFP packages to check.
- `payment_records.checkout_session_id` cascades from `checkout_sessions`
  (20260712160000:84-85). Effective `anonymize_account_data`
  (20260919120000) deletes all of a customer's sessions, so their paid records
  go too (F-DBM-04-001). X02, X03 and the account-deletion state machine
  should pick this up; `open_order_refund_record` reads the charge reference
  from those records.
- The loyalty clamp in `insert_order_from_snapshot` (F-DBM-04-002) survives
  into 20260921120000. Effective `place_order` does not count points reserved
  by open sessions; effective `begin_session_attempt` (20261003120000) counts
  only other sessions. X02 should treat the pair as one defect.
- `account-delete-process/index.ts:109-116` blocks only on
  `checkout_sessions.status = 'pending_payment'`; `finalize_checkout_session`
  and `payment-initiate/index.ts:407-415` treat `expired` as still payable
  (F-DBM-04-003).
- `enforce_account_deletion_lock` exempts `payment_status = 'paid'` inserts;
  effective `place_order` inserts comped orders as `paid` (F-DBM-04-004).
  Owner of `place_order` comp code: 20260826100000 onward.
- `begin_session_attempt` (effective, 20261003120000) repeats the
  update-then-raise pattern of `tap_begin_session_attempt` (F-DBM-04-009).
- `deactivate_push_device` fixed by 20260919120000; `push_devices_select_own`
  role scoping and the TRUNCATE revokes on `push_devices`/`notification_log`
  are in 20260929120000, which CLAUDE.md §8 lists as unapplied.
- `verify_account_deletion_process_secret` relies on the caller rejecting an
  empty `x-process-secret` header (`account-delete-process/index.ts:45-46`).
