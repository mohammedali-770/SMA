# Claims checked: DBM-28

| Claim | Where | Result |
| --- | --- | --- |
| File sha256 `53c433d9cf82…`, 1 110 lines / 55 033 bytes | docs/MIGRATIONS.md row 98 and §45 | reproduces (`sha256sum`, `wc -lc`) |
| Pre-image `place_order` prosrc md5 `1c854febfa23`, 24 827 chars | file :26, row 98, §45 | reproduces from `20260918120000` body |
| Pre-image `compute_order_snapshot` prosrc md5 `52490fe4d9b6`, 15 398 chars | file :27, row 98, §45 | reproduces from `20260910120000` body |
| Post prosrc md5 `33468a7638e0` / 26 288 and `ca2c2a1c3a24` / 16 859 | file :32-33, row 98 | reproduce from this file and on the clone |
| Pre functiondef md5 `bfd3f1f423e6` / `ca276a84424e` | file :18-19, row 98, §45 | reproduce (pre bodies swapped in on a clone, rolled back) |
| Post functiondef md5 `12b6816d256c` / `22e2d4293545` | CLAUDE.md §8, row 98 | reproduce on the clone |
| "ONE HUNK each, +26 lines, ZERO removed" | file :29, §45 | true (`221a222,247`, `160a161,186`) |
| Anchor line occurs exactly once per body | file :22-23 | true (one occurrence in each post body, :363 and :854) |
| "Same lazy-expiry clause as the product and modifier checks above and below it" | docs/MIGRATIONS.md §45 | true for `place_order`; **false** for `compute_order_snapshot` (F-DBM-28-002) |
| "Every assertion is a value that can be false" | file :1014 | **false** for the ordering guard and assertion 4 (F-DBM-28-004) |
| "the only things that can write it are two RPCs no shipped client calls" | file :46-48 | **false** at the pinned commit: admin direct-write policy and the console call (F-DBM-28-005) |
| "These functions take a caller-supplied customer id" | file :1101 | **false** for `place_order` (F-DBM-28-005) |
| "see the header of this migration" | file :808-809 | stale; the header does not say it (F-DBM-28-005) |
| Paired suite, 8 cases, all passing | §45 Validation | true on the clone (`supabase/tests/branch_variant_availability_test.sql`, CASE 1-8 notices) |
| Both functions service_role only | file :1100-1109 | true on the clone (`has_function_privilege`) |
| Thirteen mutants all refused | §45 | not re-run; one further mutant (gate uses removed, declaration kept) survives (F-DBM-28-004) |
