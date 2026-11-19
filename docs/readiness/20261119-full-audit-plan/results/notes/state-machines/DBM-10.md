# State machines: DBM-10

## Order refund state (`orders.refund_state`)

Defined by 20260724120000_order_confirmation_state_machine.sql. The guard
(`enforce_refund_state_transition`, :573-596) is the effective one; it fires
only on `UPDATE OF refund_state` (:598-601), so a BEFORE trigger that sets the
column without it being in the SET list is not checked (the enrolment trigger
is the only such writer, and it only does `none -> pending`).

| From | To | Allowed by guard | Who makes it (in this file) |
| ---- | -- | ---------------- | --------------------------- |
| none | pending | yes | `set_order_refund_enrollment` BEFORE trigger when `order_refund_due` is true (:500-506); later also cancelled paid orders (20261018120000) |
| pending | processing | yes | `claim_order_refund` (:675-676), service role |
| pending | failed | yes | nothing in this file |
| processing | refunded | yes | `finalize_order_refund` succeeded (:723-730); stamps `refund_completed_at` |
| processing | failed | yes | `finalize_order_refund` failed |
| processing | pending | yes | `finalize_order_refund` release |
| failed | processing | yes | `claim_order_refund` when the ledger row was reset by hand |
| failed | pending | yes | nothing; and it opens no ledger row (F-DBM-10-002), so it is a dead end |
| refunded | anything | no | terminal |

No lock is taken on `orders` by the finalize path beyond the UPDATE's row
lock; the ledger row is fenced by `claim_token`. In this file a `processing`
row whose worker died has no exit (no lease expiry); the effective claim and
the R18 `REFUND_STUCK` watchdog are in 20261016120000 (other package).

## Refund ledger status (`order_refunds.status`)

pending -> processing (claim, `for update skip locked`, :647-673);
processing -> succeeded | failed | pending (finalize, fenced on
`status = 'processing' and claim_token = p_claim_token`, :716). No path from
failed in code; a manual edit is the only retry.

## Customer resend of a POS send (`request_customer_pos_resend`, superseded)

Eligible only when: refund_state none; channel active; online orders paid; no
`lazywait_ref`; not `synced`; not `confirmation_required`; no
`pos_create_attempted_at`; state in failed/dead_letter/blocked; not an
automatic retry still queued; `pos_customer_retry_count < 3`. On success:
state -> `pending`, counter + 1, deadline extended by 5 minutes, blocked
reason cleared. Lock: `select … for update` on the order. Effective rule is in
20260813143000 / 20261012120000 (manual-only, NULL-safe owner, refuses
cancelled).

## Customer-visible order state (`customer_order_state`, superseded)

Precedence in this file: refund states; online unpaid -> payment_pending; no
POS channel -> accepted_no_pos_channel(_unpaid); synced with usable ref ->
confirmed_by_branch; confirmation_required / synced / ref / marker ->
verifying_with_branch; pending/syncing/awaiting_payment or queued retry ->
sending_to_branch; retries left -> (unpaid_)branch_failed_retry_available;
else final failure. The marker arm before the in-flight arm is F-DBM-10-004;
20260828090000 reorders it.
