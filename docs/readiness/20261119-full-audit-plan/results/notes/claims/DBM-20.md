# Claims checked: DBM-20

| Claim | Where | Result |
| --- | --- | --- |
| "the expiry sweep, the online-payment gate, the pricing call and the session row are reproduced verbatim" | 20260826110000:40-41 | true: diff against 20260712170000:130-208 shows only the lookup predicate and the zero-total block changed |
| The concurrent retry branch is not covered by the suite | 20260826110000:158-166 | true; exercised locally and it works (F-DBM-20-010) |
| `+966…`, `009665…`, `9665…`, `05…`, `5…` all find the same person | 20260827090000:121-124 | true (suite `admin_search_phone_normalization_test.sql` passes in `results/dynamic/sql-ci-run.log:250`) |
| `authenticated` holds column UPDATE on `profiles` for `email` and `full_name` only | 20260827100000:39-41 | true on the chain clone (measured `information_schema.column_privileges`) |
| Auth hook bodies "carried over verbatim", claim is the only addition | 20260827100000:186-188, 252-253 | true against 20260710150000:22-58 and 20260710140000:247-256 |
| `mark_phone_verified` is service_role only | 20260827100000:246-247 | true (20260710140000:257-258; measured no/no) |
| erasure body "carried over verbatim, plus those two statements" | 20260827110000:20-23 | true against 20260806120000:114-195 (three statements and two counters added, as described) |
| "auth.users.phone ... is set by verified OTP" | 20260827110000:50 | contradicted by 20260827100000:334-336 (F-DBM-20-002) |
| confirm_order_payment "Body carried over verbatim; the two `order_type = 'pickup' and` clauses are the only change" | 20260827120000:204-206 | true against 20260709140000:383-436 (plus one comment line changed) |
| watchdog body "byte-identical to 20260721170000" except the two filters | 20260827130000:20-23 | true: diff of 20260721170000:233-670 against :36-473 shows exactly two changed lines |
| "No data is read or written by this migration" | 20260827130000:34 | true |
| A public bucket needs no SELECT policy | 20260827140000:36-41 | false for deletes (F-DBM-20-004) |
| `FOR UPDATE` stops a concurrent insert or a move-in | 20260827150000:116-118 | false, measured (F-DBM-20-003) |
| Recorded fingerprints for these files | docs/MIGRATIONS.md:1723-1730, 5296, 5482 | all recompute; bases differ between rows (F-DBM-20-008) |
