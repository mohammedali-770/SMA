# Claims checked: DBM-27

| Claim | Where | Result |
| --- | --- | --- |
| sha256 `ee53f298fd0c…`, 296 lines / 14 407 bytes for 20260921120000 | CLAUDE.md §8 table; docs/MIGRATIONS.md:1749 | Reproduces (`sha256sum`, `wc -c`). |
| Pre-image `insert_order_from_snapshot` prosrc md5 `da8c457bade0…`, 4 911 chars, from 20260826100000 | 20260921120000:54-58; CLAUDE.md §8 | Reproduces from the file (span after `$$` to before the closing `$$`). |
| New body md5 `0a3dcc0c6c6e…`, 5 555 chars | CLAUDE.md §8; docs/MIGRATIONS.md:1749 | Reproduces on the chain and from the file. |
| "three anchored substitutions ... Nothing retyped" | 20260921120000:54-58 | True: `diff` of the two bodies shows exactly the balance update, the redeem `balance_after`, and the earn row (plus comments). |
| "reachable only from begin_checkout_session / complete_checkout_session" | 20260921120000:29-30 | False: the second caller is `finalize_checkout_session` (F-DBM-27-004). |
| "A comped order earns 0 points, so it writes no ledger row at all" | 20260921120000:35-36 | True on the chain (worked order C). |
| "Measured live ... 3 online orders, all pending" | 20260921120000:33-34 | Unknown: live state not read in this package. |
| "No existing row is rewritten" | 20260921120000:48 | True: the file contains no DML outside the function body. |
| sha256 `05878e9c1944…` for 20260922120000 | docs/MIGRATIONS.md:1752 | Reproduces. |
| "A column-level grant does NOT extend to columns added later" and the two columns were ungranted | 20260922120000:9-15 | Consistent with the chain: before this file only column grants exist for authenticated on `orders` (`role_table_grants` lists no table-level SELECT for authenticated). |
| "THIS DOES NOT WIDEN ROW ACCESS" | 20260922120000:46-48 | True: `orders_select_own_or_staff` (authenticated) is the only SELECT policy. |
| The 27-column contract is `CUSTOMER_ORDER_COLUMNS` as of writing | 20260922120000:68-80 | Not re-derived (frozen snapshot by design); withheld list is a subset of `INTERNAL_ONLY_ORDER_COLUMNS` in `apps/mobile/src/lib/orderSelect.ts`. |
| sha256 `a3440839b78c…` for 20260923120000 | docs/MIGRATIONS.md:1753 | Reproduces. |
| Body md5s `0872a568`, `317e2bdd`, `4fbd4518`, `5c45017e`, `c14ba219`, `dd7f73e7` | docs/MIGRATIONS.md:1753 | All six reproduce as `md5(prosrc)` on the chain. |
| "the only differences from the body running in Production today are the v_variants declaration, the variants arm, and the one extra column" | 20260923120000:370-375 | True against the repository's previous definition (20260822090000): a diff of the two bodies shows only those three additions. Live not compared. |
| "the call-centre exclusion ... is asserted by the paired SQL suite" | 20260923120000:564-566 | False: no call-centre case in `branch_variant_availability_test.sql` (F-DBM-27-003). Behaviour itself correct (measured). |
| "Every assertion is a value that can be false" | 20260923120000:510-512 | False for check 7 (F-DBM-27-002). |
| "The later two assert this one's objects and refuse to land without them" | 20260923120000:46-47 | Partly checked: 20260924120000:66-74 names `function public.set_variant_snooze` in its precondition list; 20260925120000 not read here. |
