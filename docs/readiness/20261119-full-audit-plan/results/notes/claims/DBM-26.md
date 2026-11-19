# Claims checked in DBM-26

| Claim | Where | Verdict |
| --- | --- | --- |
| "SHAPE: widen one CHECK, redefine two functions" | 20260918120000:43 | True: `place_order` and `admin_set_order_status`. |
| "NO DEPLOY IMPLIED: both signatures are unchanged" | 20260918120000:49-50 | True: signatures identical to the earlier definitions on the chain. |
| "Every assertion below is written to be able to fail" | 20260918120000:803-805 | False for check (b)'s third test, which a comment satisfies (F-DBM-26-002). |
| Mirror of `src/context/AppContext.tsx ORDER_STATUS_TRANSITIONS` | 20260918120000:640 | True (AppContext.tsx:256-263). |
| "Comped orders are unaffected -- they earn 0" | 20260918120000:37-38 | True on the clone (worked order C). |
| "MONEY PATH: untouched" | 20260919120000:7-8 | True: neither money-path function is read or redefined. |
| "`usePushDeviceSync` calls this while the caller still owns the row" | 20260919120000:160-161 | False (F-DBM-26-004). |
| "profiles.phone_number was in the `authenticated` update grant until this migration" | 20260919120000:52-53 | False for this file; inherited from 20260806120000 (F-DBM-26-005). |
| "RLS denies every one of those writes today" (anon) | 20260919120000:186-189 | True: no policy on the eleven tables names anon for a write. |
| "NEITHER is SECURITY DEFINER" (the two search_path functions) | 20260919120000:210 | True: `prosecdef = f` for both. |
| `place_order` and `compute_order_snapshot` read only `valid`, `message`, `discount_amount` from `validate_coupon` | 20260920120000:34-36 | True for the effective bodies (20260924120000:435-438, :908-911); ledger row 95 records the same live. |
| "CLIENT IMPACT: NONE" | 20260920120000:41-44 | Not verified line by line here; left to the client packages. |
| "A campaign addressed by id must not have its secret promo code read back" | 20260920120000:31-32 | True for refusals only (F-DBM-26-008). |
| Recorded sha256 and md5 values for the three files | docs/MIGRATIONS.md rows 92, 94, 95 | All reproduce (schema-state note). |
