# Findings: DBM-37

Files: `supabase/migrations/20261014120000_export_my_data_payments.sql` (920
lines) and `supabase/migrations/20261015120000_cancelled_order_followups.sql`
(521 lines). Both read in full. Three findings, none critical or high.

Local evidence was taken on a clone of `sma_chain_template`
(`audit_dbm_37_1`, dropped afterwards): both files re-applied cleanly on the
chain end (idempotent re-apply), the paired suites
`export_my_data_test.sql`, `cancelled_order_followups_test.sql`,
`lazywait_requeue_test.sql` and `lazywait_fencing_test.sql` all exit 0, and
three hand-made mutants (drop the every-link check in `payments`; narrow the
gate's cancelled refusal to pickup; remove the requeue refusal) were each
killed by the paired suite (`FAIL 8: 4 payment records exported, 3 are hers`;
`CASE 1 FAILED … ready_to_send`; `CASE 5 FAILED: the admin Retry did not refuse
the parked order`).

### F-DBM-37-001 The cancelled-order gate also sets `sync_status = 'failed'`, which the header and the function comment do not say

- Severity: low
- Aspect: truth of comments and names; POS sync state machine
- Where: `supabase/migrations/20261015120000_cancelled_order_followups.sql:217`
  (`public.begin_lazywait_create_attempt(uuid, text)`), header lines 28-32,
  function comment line 244
- Effective: yes (no later definition of `begin_lazywait_create_attempt`:
  `grep -n "function public.begin_lazywait_create_attempt(" supabase/migrations/*.sql`
  finds only `20260721120000…:254` and this file's line 172; the template's
  `md5(prosrc)` `365fcc1b8d82` equals this file's body)
- What is wrong: the header states the parked shape column by column — "lazywait_sync_state 'blocked', sync_blocked_reason 'order_cancelled', sync_last_error 'order_cancelled_before_send', sync_next_attempt_at null, plus one 'skipped' integration_sync_logs row" — but the statement also writes the legacy `sync_status` column to `failed`. The function comment ("parked blocked/order_cancelled") and the file's own self-verification (lines 379-384) do not mention or assert it either.
- Evidence: line 217 `sync_status          = 'failed'::public.sync_status,`; lines 30-32 list four columns and the log row, not `sync_status`. The paired suite does assert it (`supabase/tests/cancelled_order_followups_test.sql:137` `or o.sync_status is distinct from 'failed' then`), so the behaviour is intended; only the file's description is incomplete. No client reads the value: `grep -rn "\.sync_status\|sync_status ===" apps` finds only the type declaration `apps/mobile/src/types/db.ts:173` (it is selected in `apps/mobile/src/lib/orderSelect.ts:111` but never branched on).
- How to reproduce or confirm: read lines 211-223 against lines 28-32; on a chain clone run `supabase/tests/cancelled_order_followups_test.sql` CASE 1.
- Impact: small. A reader of the header or the apply record believes a parked cancelled order carries `sync_status` unchanged; any report or console that reads `sync_status` will show a cancelled order as a failed sync.
- Confidence: confirmed (code read and paired suite run).
- Suggested fix: name `sync_status = 'failed'` in the header's list and the function comment, and assert it in the self-verification beside the other parked columns.
- Live step implied: none for a comment change (the header is outside the function body; changing the body comment text would need a new migration and an apply).

### F-DBM-37-002 `export_my_data` says it returns everything held about the customer, but omits their comp membership, including the administrator's note written about them

- Severity: low
- Aspect: data (subject access completeness); truth of comments and names
- Where: `supabase/migrations/20261014120000_export_my_data_payments.sql:235-238`
  (the `about` text) and lines 14-19 (header: "so is the `about` text. It stays true"), `public.export_my_data()` at line 214
- Effective: yes (only two definitions exist, `20260912120000…:52` and this file's line 214; the template's `md5(prosrc)` `26eba36676ba` equals this file's body)
- What is wrong: the export opens with "Everything Spicy Meal holds about you that is personal to you", and its only stated exclusions are operational state, the push token, raw payloads, payment links and keys (comment at lines 569-575). It does not read `public.comp_members`, which holds a row keyed on the customer (`profile_id`, `phone_e164`, `is_active`, `note`, `added_by`, `added_at`). `20260826090000_comp_members.sql:57-62` describes `note` as "the ADMINISTRATOR's private reason (\"left the company\", and whatever else an admin types)" and "a note written about them, never for them" — personal data about the subject in the plainest sense, and deliberately hidden from the customer by column grants. The export shows `comped` per order but not the membership, its dates or the note. This file restates the claim as still true while extending the function, so the gap is carried into the effective definition.
- Evidence: on the chain clone, `select position('push_devices' in prosrc)>0, position('comp_members' in prosrc)>0 from pg_proc where proname='export_my_data'` returned `t|f` (the known positive `push_devices` is found; `comp_members` is not). Columns read from `information_schema.columns`: `comp_members` = `profile_id,is_active,note,added_by,added_at,updated_at,phone_e164,id`. The 20260912120000 header's list of deliberate omissions (lines 21-36) does not mention comp membership either, so the omission is not a recorded decision.
- How to reproduce or confirm: on a chain clone, add a `comp_members` row for a fixture customer with a note, call `export_my_data()` as that customer, and search the result for the note.
- Impact: a customer who exercises the PDPL access right receives a copy that says it is complete but leaves out a staff-written note about them. Today `comp_members` holds very few rows (CLAUDE.md §8 records 1 row, 0 active on 2026-08-27), so few customers are affected; whether a private administrative note must be disclosed is a legal question, not an engineering one.
- Confidence: likely — the omission is confirmed; whether it is a legal defect needs counsel's reading of the PDPL access right.
- Suggested fix: either export the membership (at least `is_active` and dates; the note subject to counsel's view) or name comp membership among the stated exclusions so the `about` text is true.
- Live step implied: a new migration redefining `export_my_data`, and its apply (§5); possibly an owner/counsel decision on the note.

### F-DBM-37-003 The refund-reason comments describe one stored code; after `20261018120000` a second code exists and is shown as the generic sentence

- Severity: info
- Aspect: truth of comments and names; cross-file drift
- Where: `supabase/migrations/20261014120000_export_my_data_payments.sql:152-159` (header) and lines 542-552 (body comment and `case f.reason`), `public.export_my_data()`
- Effective: yes (this body is the effective one; the later writer is `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:264`)
- What is wrong: the header says the reason's "only writer, `open_order_refund_record`, always writes 'pos_delivery_failed_after_customer_retries'", and the body comment says the stored value is "our machine code for how the point-of-sale retries ended". Both were true when written. `20261018120000…:264` now writes `case when new.status = 'cancelled' then 'order_cancelled' else 'pos_delivery_failed_after_customer_retries' end`, so a refund of a cancelled paid order is exported with the `else` branch: "A refund of your payment." / «استرداد المبلغ الذي دفعته.». The customer text is accurate, only less specific; the comments are stale.
- Evidence: the lines quoted above; `grep -rn "'order_cancelled'" supabase/migrations/2026101[68]*.sql` finds the new writer at `20261018120000…:264`.
- How to reproduce or confirm: on a chain clone, create a refund row with `reason = 'order_cancelled'` for a fixture customer's order and call the export.
- Impact: none to customers; a later editor of the export could trust the "only writer" sentence.
- Confidence: confirmed.
- Suggested fix: when `export_my_data` is next redefined, give `order_cancelled` its own sentence and update the comment.
- Live step implied: none now; any body change is a new migration and apply.

## Checked and clean (not findings)

- Security model of `export_my_data`: zero arguments, `SECURITY DEFINER`, `stable`, `search_path = public`, the `auth.uid() is null` guard before any read; ACL on the template `{authenticated=X, service_role=X, owner}`, no PUBLIC and no `anon`. Every collection is keyed on `v_uid`; `payments` requires every non-null link to be the caller's (lines 527-528), proven by mutant 1 above.
- Fields taken from `raw` are exactly the safe fields `sanitizeMoyasarPayment` keeps (`supabase/functions/_shared/moyasar.ts:783-809`); no amount, fee, token or BIN is read.
- Recorded fingerprints recomputed: sha256 `3eb020d2837a` / 920 lines / 49 240 bytes and file md5 `e02c4d2a2bf4` for the first file; sha256 `133245864b0a` / 521 / 29 041 for the second; pre-image md5(prosrc) `0edc9f733aa5`/4 973 (from `20260912120000`), `b8b8e3b9583c`/2 387 and comment-stripped `c67adf40dece`/1 235 (from `20260721120000`), `45d8e8a0d08a`/1 869 (from `20260827120000`); post-images `26eba36676ba`/15 861, `365fcc1b8d82`/1 854, `5b83a99cb110`/2 062; `md5(pg_get_functiondef)` of `export_my_data` `35981a7c9758`. All match what the files and `docs/MIGRATIONS.md` rows 118 and 120 record. No `\u` escape in either file.
- The diff of the `export_my_data` body against `20260912120000` is a pure insertion (`124a125,340`), as the header says.
- Money path: neither file defines a money-path function; both assert, and the template confirms, `place_order` `12b6816d256c` and `compute_order_snapshot` `22e2d4293545` (`md5(pg_get_functiondef)`).
- `requeue_lazywait_order`: `is_admin()` before the row lock and before the new refusal; `begin_lazywait_create_attempt` stays `service_role` only.
- Downstream effect of the new parked state checked: `request_customer_pos_resend` refuses a cancelled order before eligibility, and `order_integrity_watchdog` / `order_integrity_health_summary` exclude `status = 'cancelled'`, so a parked cancelled order is neither resendable by the customer nor alerted on.

## What could not be verified

- The SIZE figures (about 1 980 bytes per card order, about 132 orders per share) were not re-measured; unknown.
- Whether the applying role in Production holds INSERT on `auth.users` (the first file's self-check needs it) is live state; `docs/MIGRATIONS.md` row 118 records that the apply succeeded, which implies it did, but that was not read here.
- The lazywait-sync worker's handling of `order_cancelled` was read in source (`supabase/functions/lazywait-sync/index.ts:488-499`, the not-ready branch), not executed.

## Reconciliation

Both files are byte-identical in the current tree (`cmp` against `auditcur3`, no
output), so every finding below is still present at the current tip unless the
row says otherwise. I opened the code for every row; no reader's claim was taken
on trust.

| id                           | made by | outcome                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------- | ------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-37-001 / F-DBM-37-S003 | both    | downgraded (low to info) | Same defect, same lines: `20261015120000…:217` `sync_status = 'failed'::public.sync_status,` is absent from the header list at lines 28-32. Effect agrees. Severity disagrees (first low, second info); settled at info: the only `sync_status` readers in the current tree are the perf index (`20260707121200_perf_indexes.sql:33`), the reaper and the app type/select, and sibling blocked paths already write it (`20260721120000…:539,568,606,641`). Current tip: still present, now at `20261022120000_pos_resend_refund_guards.sql:267` (the function is redefined there with the same branch; the first read's "no later definition" holds only at the pinned commit). |
| F-DBM-37-002                 | first   | confirmed                | `grep -n comp_members` on the file finds nothing; `20260826090000_comp_members.sql:57-62` calls `note` "a note written about them, never for them"; header 20260912120000 lines 21-36 lists the deliberate omissions and comp membership is not among them. No later `export_my_data` definition in the current tree (only the two files). Severity low stands (legal reading pending).                                                                                                                                                                                                                                                                                         |
| F-DBM-37-003                 | first   | confirmed                | Header lines 152-155 and body comment 542-544 say the only stored code is `pos_delivery_failed_after_customer_retries`; `20261018120000_refund_cancelled_paid_orders.sql:264` writes `'order_cancelled'` for cancelled orders, which falls to the `else` sentence at lines 546-552. Present at the current tip (that writer is the latest `open_order_refund_record`). Info stands.                                                                                                                                                                                                                                                                                             |
| F-DBM-37-S001                | second  | confirmed                | Line 66-69 says `note` is "written to be shown", header line 17-19 says nothing is exported about how our systems handled an order, line 447 `'note', r.failure_message_safe`; `moyasar.ts:1015-1016` says "Staff read it in the console" for the duplicate-payment string. Still present at the tip (`moyasar.ts:1016`, `moyasarVerify.ts:208`). Low stands.                                                                                                                                                                                                                                                                                                                   |
| F-DBM-37-S002                | second  | confirmed                | Probe at lines 742-800 inserts one checkout and one record per customer, each linked to its own checkout, and no `order_refunds` row; line 835-836 asserts `refunds` is `[]`, trivially true. So the filters at 527-528 and 559 are not exercised by the apply-time block (the paired suite carries them). Info stands.                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-37-S004                | second  | confirmed                | `20261015120000…:467-468` and `481-482` compare `v_at < position(...)`; `position` returns 0 for a missing anchor, so `v_at < 0` is false and a missing "must come after" anchor passes. The `>` tests do fail on a missing anchor. Present at the tip (file unchanged). Info stands.                                                                                                                                                                                                                                                                                                                                                                                           |

Refuted: none. Disagreements on severity: one (F-DBM-37-001 / S003, low versus
info, settled at info above; the first read's low is changed to info here).

The second read's S001, S002 and S004 are real findings the first read lacked and
they stand under their F-DBM-37-S ids. S003 is the first read's F-DBM-37-001
under another number and is not a separate finding.

What the disagreements say: the two reads agree on the package's shape, which
is sound. Both found the same single comment-versus-statement gap in the
cancelled-order gate, no security or money-path defect, and no reader found
cross-customer leakage. They differ in aspect, not in correctness: the first read
looked outward at what the export omits (comp membership) and at drift against
later migrations (the second refund reason), while the second read looked inward
at what the file's own apply-time probe can and cannot catch and at what the
exported strings say. All remaining findings are low or info, and the package's
real risk is the unproven apply-time assertions, which the paired suites cover.
