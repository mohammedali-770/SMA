# Schema state: DBM-39

Files: `supabase/migrations/20261017120000_advisor_fixes.sql` (A) and
`supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql` (B). They
are the last two files in the chain, so nothing sorts after them and every
definition below is effective. Searches used:
`grep -ln "function public.set_order_refund_enrollment(" supabase/migrations/*.sql`
(finds the known earlier definitions in `20260724120000` and `20261012120000`),
`grep -ln "function public.open_order_refund_record(" supabase/migrations/*.sql`
(finds `20260724120000`, `20260812114500`, `20261003120000`), and
`grep -ln "checkout_sessions_select_own" supabase/migrations/*.sql` (finds the
creating file `20260712160000`). Each index name below is found only in A.

| Kind | Name | File:line | Effective? | Later definition |
| --- | --- | --- | --- | --- |
| do block (preconditions: policy shape, one policy, `is_staff` EXECUTE for authenticated, 21 FKs single-column, money-path hashes) | — | A:74-158 | n/a, apply-time | |
| temporary table (created, truncated, filled, dropped) | `advisor_fixes_20261017_pre` | A:162-188, A:382 | n/a, apply-time | |
| alter policy (USING only; SELECT, `authenticated`, permissive, no WITH CHECK kept) | `checkout_sessions_select_own` on `public.checkout_sessions` | A:194-195 | yes | none |
| index (btree) | `admin_push_outbox_branch_id_idx` | A:201 | yes | none |
| index (btree) | `app_settings_payment_updated_by_idx` | A:202 | yes | none |
| index (btree) | `branch_availability_events_changed_by_idx` | A:203 | yes | none |
| index (btree) | `branch_availability_events_modifier_id_idx` | A:204 | yes | none |
| index (btree) | `branch_delivery_events_area_id_idx` | A:205 | yes | none |
| index (btree) | `branch_delivery_events_changed_by_idx` | A:206 | yes | none |
| index (btree) | `branch_delivery_requests_requested_by_idx` | A:207 | yes | none |
| index (btree) | `branch_delivery_requests_resolved_by_idx` | A:208 | yes | none |
| index (btree) | `branch_reference_entries_created_by_idx` | A:209 | yes | none |
| index (btree) | `branch_reference_reveals_revealed_by_idx` | A:210 | yes | none |
| index (btree) | `checkout_sessions_branch_id_idx` | A:211 | yes | none |
| index (btree) | `checkout_sessions_order_id_idx` | A:212 | yes | none |
| index (btree) | `comp_members_added_by_idx` | A:213 | yes | none |
| index (btree) | `integration_settings_updated_by_idx` | A:214 | yes | none |
| index (btree) | `loyalty_multipliers_branch_id_idx` | A:215 | yes | none |
| index (btree) | `loyalty_multipliers_category_id_idx` | A:216 | yes | none |
| index (btree) | `loyalty_multipliers_updated_by_idx` | A:217 | yes | none |
| index (btree) | `order_integrity_incidents_payment_record_id_idx` | A:218 | yes | none |
| index (btree) | `order_integrity_incidents_session_id_idx` | A:219 | yes | none |
| index (btree) | `order_refunds_payment_record_id_idx` | A:220 | yes | none |
| index (btree) | `staff_branch_assignments_assigned_by_idx` | A:221 | yes | none |
| do block (self-verification 3.1-3.7) | — | A:227-380 | n/a, apply-time | |
| do block (preconditions: money-path cardinality and hashes, `order_refund_due` fingerprint into a session GUC, pre-image or marker per function) | — | B:124-186 | n/a, apply-time | |
| function (invoker, `search_path = public`, trigger) | `public.set_order_refund_enrollment()` | B:193 | yes | none |
| revoke all from `public, anon, authenticated` | `set_order_refund_enrollment()` | B:224 | yes | none |
| comment on function | `set_order_refund_enrollment()` | B:225 | yes | none |
| function (definer, `search_path = public`, trigger) | `public.open_order_refund_record()` | B:235 | yes | none |
| revoke execute from `public, anon, authenticated` / grant to `service_role` | `open_order_refund_record()` | B:271-272 | yes | none |
| comment on function | `open_order_refund_record()` | B:273 | yes | none |
| do block (self-verification; writes 1 `branches`, 9 `orders` with explicit numbers, 8 `payment_records`, triggers write `order_refunds`, `order_change_events`, `order_status_audit`; all rolled back, sequences of the last two advance) | — | B:281-529 | n/a, apply-time | |

Triggers bound (not created here, asserted by B:470-479):
`set_orders_refund_enrollment` BEFORE INSERT OR UPDATE ON `orders` FOR EACH ROW;
`open_orders_refund_record` AFTER INSERT OR UPDATE ON `orders` FOR EACH ROW.
BEFORE UPDATE triggers on `orders` fire alphabetically:
`aa_normalize_known_pos_failure_for_manual_resend`,
`enforce_customer_manual_resend_limit`, `enforce_orders_refund_transition`
(only `UPDATE OF refund_state`), `set_orders_refund_enrollment`,
`set_orders_updated_at`, `set_pos_sync_deadline`, `trg_orders_note_length`. None
after `set_orders_refund_enrollment` writes `status`, `payment_status` or
`refund_state`.

Template ACLs (`pg_proc.proacl` on a clone): `set_order_refund_enrollment`
`{service_role, owner}`; `open_order_refund_record` `{service_role, owner}`.
`orders` UPDATE is held only by the owner and `service_role` (table and column
grants), and `payment_records` has RLS enabled without FORCE, so the invoker
trigger's `exists` on `payment_records` cannot be blinded for any writer.

Referenced tables and `ON DELETE` of the 21 foreign keys A indexes, read on the
clone: `branches` (admin_push_outbox: set null; checkout_sessions: no action;
loyalty_multipliers: cascade), `profiles` (6, all set null), `auth.users` (6,
all set null), `modifiers`, `branch_delivery_areas`, `orders`,
`payment_records` (2), `checkout_sessions`, `categories` (cascade). The eleven
`*_by` columns reference `profiles` or `auth.users`, as A:40 says. No
foreign key in `public` is multi-column; 9 are covered only by a partial index.

## Money path: worked refunds (B, effective definitions)

Run on a chain clone through `confirm_order_payment` and then
`admin_set_order_status(…, 'cancelled')` as a test administrator. The refund
amount is `coalesce(v_pay.amount, new.total)` of the earliest confirmed `paid`
payment record; `confirm_order_payment` refuses any amount that differs from
`orders.total`, so the refund equals the total.

| Order | Arithmetic | Captured | Refund row |
| --- | --- | --- | --- |
| pickup, card | 37.50 + 0 fee - 0 = 37.50 | 37.50 | 1 row, 37.50 SAR, `order_cancelled`, `refund_state` pending |
| delivery, card | 42.00 + 12.00 fee - 0 = 54.00 | 54.00 | 1 row, 54.00 SAR, `order_cancelled` |
| pickup, coupon `SAVE10` 8.00 + loyalty 5.00 | 80.00 - 8.00 - 5.00 = 67.00 | 67.00 | 1 row, 67.00 SAR, `order_cancelled` (points are restored separately by `admin_set_order_status`) |
| pickup, comp member | 30.00 - 30.00 comp = 0.00 | none | 0 rows, `refund_state` none (`total > 0` clause) |

Units: `orders.total`, `payment_records.amount`, `order_refunds.amount` are all
`numeric` scale 2 in riyals; `payment-refund` converts with `toMinorUnits`
(`supabase/functions/payment-refund/index.ts:186`).
