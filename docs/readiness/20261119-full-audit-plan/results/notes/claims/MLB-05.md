# MLB-05 claims register

| Claim (path:line) | Verdict | Evidence |
| --- | --- | --- |
| `api.ts:9-10` orders are created only via `place_order` | false | `insert_order_from_snapshot` is called by `begin_checkout_session` and `finalize_checkout_session` (F-MLB-05-004) |
| `api.ts:159-160` `snoozed_until` is selected "unlike the two above" | false as worded | the two above select `*` (F-MLB-05-004) |
| `api.ts:162-163` `place_order` applies the identical lazy-expiry rule | true | predicate present in `place_order` and `compute_order_snapshot` on the local chain |
| `api.ts:205-208` `app_settings` readable by anon and authenticated at table level | true | `has_table_privilege` both true on the local chain |
| `api.ts:233` "same as `readLoyaltyPickupOnly` above" | false | function removed (F-MLB-05-004) |
| `api.ts:581-582` only `profile_id` and `is_active` of `comp_members` are readable | true | `has_column_privilege('authenticated', ...)` Y for those two, N for the other six |
| `api.ts:643-648` both address references are ON DELETE SET NULL | not verified here | owned by MLB-04 / DBM packages; MLB-04 read the FK migration |
| `api.ts:699-701` registration only after a notification toggle | false | first-run consent and sign-in claim also register (F-MLB-05-003) |
| `api.ts:727` deactivate is the sign-out path and works across owners | false | owner-scoped RPC body; callers are opt-out and deletion (F-MLB-05-003, F-DBM-26) |
| `api.ts:745-748` `export_my_data` takes no argument | true | `export_my_data()` with zero arguments on the local chain |
| `catalogVariantAvailability.test.ts:9-13` a missing table answers 404 | not verified | PostgREST behaviour; the test mocks the error and the code ignores its shape |
