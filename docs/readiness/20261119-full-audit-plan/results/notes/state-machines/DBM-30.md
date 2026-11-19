# State machines: DBM-30

## `admin_push_outbox.status`

States: `pending`, `processing`, `sent`, `failed`, `skipped`
(`supabase/migrations/20260928120000_admin_push_closure_notifications.sql:122-123`).

| From | To | Made by | Condition | Lock |
| --- | --- | --- | --- | --- |
| (none) | `pending` | enqueue triggers (definer) | closure event inserted, flag on, copy not NULL | unique `(source_table, source_id)`, `on conflict do nothing` |
| `pending` | `processing` | `claim_admin_push_notifications` (service_role) | `attempt_count < p_max_attempts` | `for update skip locked`; writes token, `claimed_at`, `attempt_count + 1` |
| `processing` (lease older than 5 min) | `processing` | claim, new token | same budget check | same |
| `processing` | `sent` | `finalize_admin_push_notification` | token matches | row update fenced by token only |
| `processing` | `pending` | finalize with `failed` | token matches, `attempt_count < p_max_attempts` | same |
| `processing` | `failed` | finalize with `failed` | token matches, budget spent | same |
| `pending`, `processing` | `skipped` | `invoke_admin_push_dispatch` expiry | `created_at` older than 2 hours | none; token left in place |
| `skipped` | `sent` / `pending` / `failed` | finalize | token still matches (no status fence) | F-DBM-30-006 |
| `sent`, `failed`, `skipped` | deleted | driver prune | older than 14 days | none |

No state without an exit: a `processing` row whose third attempt died is not
reclaimable (budget spent) but is expired to `skipped` after two hours and then
pruned. Verified on the clone: three failed attempts end at `failed` with
`attempt_count = 3`, and a fourth claim returns nothing.

## `admin_push_subscriptions` row lifecycle

Created or reassigned by `save_admin_push_subscription` (admin at AAL2, upsert
on `endpoint`); deleted by `delete_admin_push_subscription` (admin, own rows),
by profile deletion (cascade), or by the sender on 404/410 (`index.ts:377,389`,
another package). No transition on loss of the admin role (F-DBM-30-001).
