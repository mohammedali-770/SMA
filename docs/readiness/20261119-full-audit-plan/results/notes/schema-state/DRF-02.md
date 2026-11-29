# DRF-02 schema-state checks

Schema facts the checklist states, re-measured on `audit_drf_02_1` (a clone of
`sma_chain_template`, dropped afterwards). **Caution for every reader of this
note and of the template:** the template holds the whole current chain, 169
migrations, seven more than the pinned tree's 162 (`20261019…` to `20261024…`
and `20261124…`). It contains tables the pinned chain does not create
(`loyalty_redemption_shortfalls`, `order_input_fingerprints`). Counts below are
therefore tip counts. The checklist's 2026-11-18 live counts (67 tables with row
security, 86 public policies) differ from them by the later files; I did not
diff them object by object. Three of the seven later files redefine objects the
checklist names (`set_order_number` in `20261023…`, `place_customer_order` in
`20261024…`, `admin_set_order_status` in `20261019…`), so rows about those
functions were also read in the pinned migration text: the order-limit defaults
are at `20261005…server_input_bounds.sql:391-392` and the Riyadh year at
`20261006…rls_initplan_live_board_order_year.sql:64`.

| Object or fact                                                                             | Checklist claim                               | Measured on the clone                                    |
| ------------------------------------------------------------------------------------------ | --------------------------------------------- | -------------------------------------------------------- |
| public tables with row security                                                            | 67 of 67 (live, 2026-11-18)                   | 69 of 69                                                 |
| public policies                                                                            | 86 (live, 2026-11-18)                         | 87                                                       |
| client TRUNCATE, TRIGGER, REFERENCES grants                                                | 0                                             | 0                                                        |
| `orders` columns / columns `authenticated` can select                                      | 55 / 27                                       | 55 / 27                                                  |
| FKs into `profiles`                                                                        | 20, none `NO ACTION` or `RESTRICT`            | 20: 8 cascade, 12 set null                               |
| FKs into `auth.users`                                                                      | 15, same rule                                 | 15: 1 cascade, 14 set null                               |
| `push_devices` policies                                                                    | one, `push_devices_select_own`, authenticated | one, authenticated, `( SELECT auth.uid()) = customer_id` |
| `app_settings.order_limit_open`, `.order_limit_per_hour`                                   | 5 and 10                                      | 5 and 10                                                 |
| `place_customer_order` overloads                                                           | one                                           | one (9 arguments)                                        |
| `trg_profiles_text_bounds`, `trg_addresses_bounds`, `audit_order_status_change`            | exist                                         | exist                                                    |
| `order_status_audit`, `admin_action_audit`, `notification_log.sent_by`, `.content`         | exist                                         | exist                                                    |
| own-or-staff policies on `orders`, `profiles`, `loyalty_transactions`                      | call `(SELECT is_staff())`                    | all three do                                             |
| storage policies `product_images_admin_delete_select`, `banner_images_admin_delete_select` | exist                                         | exist                                                    |
| `set_order_number` year                                                                    | Riyadh year                                   | `to_char(now() at time zone 'Asia/Riyadh', 'YYYY')`      |
| `cron.job` rows                                                                            | 12                                            | 12                                                       |

Nothing on the clone was written other than by reading; no suite was run.
