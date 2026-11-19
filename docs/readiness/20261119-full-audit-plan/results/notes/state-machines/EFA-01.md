# Account-deletion queue, decision half (from EFA-01)

States (`supabase/functions/_shared/accountDeletion.ts:9-17`): `queued`,
`waiting_for_active_order`, `waiting_for_financial_process`, `processing`,
`completed`, `retry_scheduled`, `manual_review`, `failed`. Terminal:
`completed`, `failed` (`isTerminal`, `:102-104`).

Transitions decided here and written by `account-delete-process` under a
`lock_token` fence (`interpretTransition`, `:170-172`):

| From (claimed row) | Condition | To | Next attempt |
| --- | --- | --- | --- |
| any claimed | `user_id` is null (Auth user already deleted) | `completed` | none |
| any claimed | active order exists | `waiting_for_active_order` | +6 h |
| any claimed | no active order, online pending order or pending checkout session | `waiting_for_financial_process` | +6 h |
| any claimed | blocked and requested more than 30 days ago | `manual_review` (`blocked_<kind>_over_sla`) | none |
| any claimed | no blocker | anonymise, delete Auth user, `completed` | none |
| any claimed | stage throws, attempts+1 below 5 | `retry_scheduled` | 1, 2, 4, 8 min (cap 1 h) |
| any claimed | stage throws, attempts+1 at least 5 | `manual_review` | none |
| any | fenced update matched no row | unchanged (reported `lost_lease`) | n/a |

`failed` is not produced here; it is written by the manual-review resolution
RPC (`supabase/migrations/20260810120000_account_deletion_manual_review_resolution.sql:115`).
`queued` is written by `account-delete-request`.

Stuck path: a cancelled unpaid online order keeps `payment_status = 'pending'`
for ever, so `waiting_for_financial_process` loops every 6 hours until the
30-day SLA moves it to `manual_review` (F-EFA-01-001).
