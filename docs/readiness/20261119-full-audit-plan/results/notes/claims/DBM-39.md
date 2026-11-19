# Claims register: DBM-39

| Claim | Where | Status | Evidence |
| --- | --- | --- | --- |
| Eleven of the 21 foreign keys reference `profiles(id)` or `auth.users(id)` through a `*_by` column | `20261017120000…:40-42` | true | `pg_constraint.confrelid` on a clone: 6 to `profiles`, 5 `*_by` to `auth.users` (plus `comp_members.added_by`); 11 `*_by` columns in all |
| Fourteen tables, eight hold no row, largest 26 rows | `20261017120000…:44-47` | unknown | live read, not performed |
| Advisor counts 0003 1, 0001 21, 0005 30, 0006 16; after apply 0003 → 0, 0001 → 0 | `20261017120000…:7-12` | unknown | live advisor, not read |
| Nine foreign keys are covered only by a partial index; the advisor counts that as covering | `20261017120000…:325-329` | first half true, second unknown | clone count 9; linter source not checked |
| Every policy other than `checkout_sessions_select_own` is unchanged; no function, row or grant changed | `20261017120000…:57-59` | true | checks 3.3 and 3.6 pass on re-apply; file body contains no create function, insert into a real table or grant |
| The freeze no longer covers repository work that keeps Moyasar the only provider | `20261017120000…:31-33` | true at the pinned commit | `CLAUDE.md:56-65` at the pinned tree ("What it lifts") |
| Pre-image hashes of both trigger functions | `20261018120000…:90-96` | true | reproduced from `20261012120000` and `20261003120000` bodies |
| `confirm_order_payment` writes its paid `payment_records` row before the order update | `20261018120000…:34-36` | true | effective body (`20261003120000`): insert at the paid branch, then `update public.orders` |
| Every writer of orders is a definer function or `service_role`; anon and authenticated hold no UPDATE | `20261018120000…:47-51` | true | table and column grants on a clone: owner and `service_role` only |
| `enforce_refund_state_transition` is a column-list trigger not fired by a SET of `status` | `20261018120000…:60-62` | true | `BEFORE UPDATE OF refund_state` |
| `order_refunds_idem_uq` and `order_refunds_one_active_uq` exist | `20261018120000…:67-69` | true | `pg_indexes` on a clone |
| The customer app's copy is unchanged and shows `final_failure_refund_pending` | `20261018120000…:81-82` | false | F-DBM-39-001 |
| Explicit order numbers, so no SM- number is drawn | `20261018120000…:105-107`, `:308-309` | true, but incomplete | `order_number_seq` unchanged; two audit sequences advance (F-DBM-39-002) |
| `payment-refund-worker` switched on 2026-11-19 04:47 UTC | `20261018120000…:112-114` | unknown | live state |
| Recorded sha256 of both files | `docs/MIGRATIONS.md:1778-1779`, `:9906`, `:10060` | true | `sha256sum` prefixes `f7880fc0b55a`, `63e2ad30e1b0` |
