# Schema state: DBM-35

File: `supabase/migrations/20261012120000_cancelled_orders_guard.sql`. No table,
column, policy, index, trigger or cron object is created, altered or dropped.
Later redefinitions were searched with
`grep -n "function public.<name>(" supabase/migrations/*.sql` and, for grants or
loops, `grep -nE "<name>" supabase/migrations/2026101[3-8]*.sql`; the search
finds the known definitions in earlier files, so it can find a positive.

| Kind | Name | Line | Effective? | Later definition |
| --- | --- | --- | --- | --- |
| function (definer, `search_path = public`) | `public.request_customer_pos_resend(uuid)` | 178 | yes | none |
| revoke from `public, anon` / grant to `authenticated` | `request_customer_pos_resend(uuid)` | 239-240 | yes | none |
| function (definer) | `public.claim_lazywait_sync_batch(integer)` | 250 | yes | none |
| revoke from `public, anon, authenticated` / grant to `service_role` | `claim_lazywait_sync_batch(integer)` | 275-276 | yes | none |
| function (definer) | `public.claim_lazywait_sync_one(uuid)` | 280 | yes | none |
| revoke / grant to `service_role` | `claim_lazywait_sync_one(uuid)` | 304-305 | yes | none |
| function (invoker, trigger) | `public.set_order_refund_enrollment()` | 315 | no | `20261018120000_refund_cancelled_paid_orders.sql:193` (first branch is this body unchanged, adds a cancellation ELSIF) |
| revoke from `public, anon, authenticated` | `set_order_refund_enrollment()` | 336 | no (restated identically at `20261018120000…:224`) | as above |
| function (definer) | `public.place_customer_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)` | 345 | yes | none |
| revoke from `public, anon` / grant to `authenticated` | `place_customer_order(…)` | 491-496 | yes | none |
| function (definer) | `public.begin_payment_attempt(uuid, text, text, integer)` | 506 | yes | none |
| revoke from `public, anon, authenticated` / grant to `service_role` | `begin_payment_attempt(…)` | 592-593 | yes | none |
| comment on function | all six | 241, 277, 306, 337, 497, 594 | yes (`set_order_refund_enrollment` comment replaced at `20261018120000…:225`) | |
| do block (precondition) | — | 112 | n/a, apply-time | |
| do block (self-verification, writes rolled back) | probe rows in `branches`, `orders`, `payment_records` | 601-842 | n/a, apply-time | |

Template ACLs read on a clone (`pg_proc.proacl`): the two customer RPCs
`authenticated, service_role`; the claims, `begin_payment_attempt`,
`set_order_refund_enrollment` `service_role` only; no `anon` entry on any. One
overload each. The trigger `set_orders_refund_enrollment` is
`BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW`.

Stored `md5(prosrc)` on the template equals the body in this file for all five
effective functions (`c4a21ddb872b`, `89c595a9aebf`, `e1d380c5eee0`,
`dc7d0f140c6d`, `17dc18600ecb`).
