# Claims checked: DBM-24

| Claim | Where | Result |
| --- | --- | --- |
| sha256 `90bbc364bac3…`, 1 115 lines / 54 587 bytes | CLAUDE.md §8 table; docs/MIGRATIONS.md ledger row 85 | Reproduces. |
| sha256 `a5214226bc6d…`, 221 lines / 9 939 bytes | CLAUDE.md §8; ledger row 86 | Reproduces. |
| sha256 `495c8ccbe46e…`, 299 lines / 15 647 bytes | CLAUDE.md §8; ledger row 87 | Reproduces. |
| sha256 `fad9b47c0f7e…`, 138 lines / 6 561 bytes | ledger row 81 | Reproduces. |
| place_order prosrc md5 `d2889fc85f2e…` 24 212 chars; compute_order_snapshot `52490fe4d9b6…` 15 398; resolver `0ab6380 (12-char prefix shortened to avoid a digit run)…` | ledger row 85; docs/MIGRATIONS.md line 6079 | Reproduce (md5(prosrc), this file's bodies installed on a clone). |
| functiondef md5 pair `e54caa332404…` / `ca276a84424e…` after this apply | CLAUDE.md §8; ledger row 85 | Reproduce (md5(pg_get_functiondef(oid)) on the clone). |
| export_my_data prosrc md5 `0edc9f733aa5…`, 4 973 chars | ledger row 86 | Reproduces. |
| pairing prosrc md5 `7ca79c947a09…`, 7 218 chars | CLAUDE.md §8; ledger row 87 | Reproduces. |
| export_my_data reads "65 distinct columns across SEVEN tables" | CLAUDE.md §8 | True: 8 + 8 + 23 + 9 + 4 + 6 + 7 = 65, counted from lines 78-182. |
| "Everything Spicy Meal holds about you that is personal to you" | 20260912120000:73; effective 20261014120000:235 | False (F-DBM-24-002). |
| "loyalty_multiplier_for verified unreachable by BOTH anon and authenticated — the file's own check tests only anon" | CLAUDE.md §8 | True on the chain (measured); the file's check is anon only (F-DBM-24-004). |
| A cart with no campaign earns "ARITHMETICALLY IDENTICAL" points to step 2 | 20260910120000:42-44 | True: ratio is exactly 1 (suite case 2 passes). |
| points = floor(earn_base x weighted/eligible x rate) | 20260910120000:38 | The code truncates the ratio first and can lose a point (F-DBM-24-001). |
| "clamp still ahead of the ratio" is asserted | 20260910120000:1090-1096, 1114 | Not asserted: presence only (F-DBM-24-004, mutant). |
| 'pending' and 'processing' rows "can still be delivered" | 20260913120000:144-145 | False at the attempt cap (F-DBM-24-003). |
| The self-verification asserts the claim default is still 5 | 20260913120000:147-151, 268-273 | True. |
| OTP sweep keeps the 1-day rate window intact | 20260911120000:35-42, 82-85 | True: deletes at 2 days; otp_reserve_send counts 1 day (20260831130000:137, :208). |
| "The cron job runs as the table owner" | 20260911120000:97 | Imprecise: pg_cron runs the job as the role that scheduled it; harmless because the function is DEFINER. Not filed. |
