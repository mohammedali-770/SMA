# MOR-02 claims register

Claims made in MOR-02 files, and what checking them found.

| Claim                                                                     | Where                                                | Result                                                                                                                            |
| ------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Client and server loyalty suites "are written to the same four cases"     | `loyaltyEarnState.ts:21-23`                          | False: the server suite also has CASE 5b (pay after delivery), which the client does not model (F-MOR-02-001).                    |
| "a TS-only change that diverges from the SQL goes red"                    | `orderConfirmationSqlParity.test.ts:27-29`           | Overstated: mutant M1 on the TS side passed (F-MOR-02-002).                                                                       |
| `sql-suites.yml` filters on `supabase/(migrations\|tests)/`               | `orderConfirmationSqlParity.test.ts:25-27`           | True: `.github/workflows/sql-suites.yml:104`.                                                                                     |
| SQL ref helper has "JS .trim() parity"                                    | `20260828090000…:95`, relied on by `hasUsablePosRef` | True: the btrim set (`20260721120000…:160-165`) equals ECMAScript WhiteSpace plus LineTerminator.                                 |
| Screen renders from ONE server-derived state, `deriveCustomerOrderState`  | `ReceiptScreen.tsx:4-5`                              | Stale: it uses `orderConfirmationState`, which adds client-only cancelled states (F-MOR-02-005).                                  |
| The branch-number "will appear here" statement is true for sending states | `orderConfirmation.ts:147-150`                       | Stale: that copy was removed (F-MOR-02-005).                                                                                      |
| Double tap on Resend cannot double the counter or open a second send      | `ReceiptScreen.tsx:122-125`                          | Consistent with the RPC: it locks the row (`for update`) and a requeued order is no longer eligible (`not_failed`). Not executed. |
| `place_order` re-derives tier pricing server-side                         | `variantSelection.test.ts:4-7`                       | Not verified here; belongs to the money-path packages.                                                                            |
