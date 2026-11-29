# Cross-references: which code unit calls or depends on which

## Sources merged

- `notes/xref/` (170 package notes, one per package that left cross-references): database migrations (DBM), SQL suites (DBT), Edge Functions (EFA, EFL, EFN, EFP), documents (DOC, DLG, DMG, DRF, DEP, GOV), the web console (WAD, WAV, WCO, WLB, WOP), the mobile app (MAU, MCA, MCF, MCO, MLB, MOR, MUI), scripts and CI (CFG, CIW, SCR, SKL, SQH, VND, LNK, E2E). Their full text is in part 4.
- `notes/tierA-A1.md` to `tierA-A5.md`: the `## Cross-references` section of each tier-A batch (part 3). The tier-B notes (`tierB-D1.md`, `tierB-D2.md`) have no cross-reference section; their findings point at the same migrations and functions and are listed in the dependency index only where a package note also names them.
- `results/dynamic/effective-schema-tip.sql` for the object names the index below recognises (a token in backticks counts as a function when it names a function in `public` at the tip, as a table when it names a base table).

## How to read it

Each package note says, for its own scope, "this object is defined or redefined here", "this client calls RPC Y with these arguments", "this suite names that function", or "the package that owns X should carry finding F forward". The index in part 2 inverts them: for each function, table, Edge Function, source file and migration, it lists the packages whose notes mention it, so a reader landing on a unit can find every package that has something to say about it. A mention is a backticked occurrence in a note; it is not a call edge by itself. The call edges are the sentences and tables in part 4 (for example the client-call tables in the WAD notes, the suite-to-function maps in the DBT notes, and the "defined in / called from" bullets in the DBM notes).

## 1. Notes by package

| Package | First heading of its note                                                    | Size (characters) |
| ------- | ---------------------------------------------------------------------------- | ----------------: |
| CFG-01  | CFG-01 cross-references                                                      |              1873 |
| CIW-01  | Cross-references from CIW-01 (CI workflows)                                  |              3026 |
| DBM-01  | Cross-references from DBM-01                                                 |              1288 |
| DBM-02  | Cross-references from DBM-02                                                 |              2432 |
| DBM-03  | Cross-references from DBM-03                                                 |              2174 |
| DBM-04  | Cross-references from DBM-04                                                 |              2112 |
| DBM-05  | Cross-references: DBM-05                                                     |              2381 |
| DBM-06  | Cross-references from DBM-06                                                 |              1900 |
| DBM-07  | Cross-references: DBM-07                                                     |              1261 |
| DBM-09  | Cross-references: DBM-09                                                     |              1877 |
| DBM-10  | Cross-references from DBM-10                                                 |              1775 |
| DBM-12  | Cross-references: DBM-12                                                     |              1548 |
| DBM-13  | Cross-references from DBM-13                                                 |              3023 |
| DBM-14  | Cross-references: DBM-14                                                     |              1778 |
| DBM-15  | Cross-references: DBM-15                                                     |              1603 |
| DBM-16  | Cross-references: DBM-16                                                     |              1128 |
| DBM-17  | Cross-references from DBM-17                                                 |              1317 |
| DBM-18  | Cross-references: DBM-18                                                     |              2755 |
| DBM-19  | Cross-references: DBM-19                                                     |              2349 |
| DBM-20  | Cross-references: DBM-20                                                     |              1883 |
| DBM-21  | Cross-references: DBM-21                                                     |              1601 |
| DBM-22  | Cross-references: DBM-22                                                     |              1915 |
| DBM-23  | Cross-references: DBM-23                                                     |              2002 |
| DBM-24  | Cross-references: DBM-24                                                     |              1785 |
| DBM-25  | Cross-references: DBM-25                                                     |              2033 |
| DBM-26  | Cross-references from DBM-26                                                 |              1756 |
| DBM-27  | Cross-references: DBM-27                                                     |              2104 |
| DBM-28  | Cross-references: DBM-28                                                     |              1500 |
| DBM-29  | Cross-references: DBM-29                                                     |              1900 |
| DBM-30  | Cross-references: DBM-30                                                     |              1326 |
| DBM-31  | Cross-references: DBM-31                                                     |              1484 |
| DBM-33  | Cross-references: DBM-33                                                     |              1001 |
| DBM-34  | Cross-references: DBM-34                                                     |              1512 |
| DBM-35  | Cross-references: DBM-35                                                     |              1180 |
| DBM-37  | Cross-references: DBM-37                                                     |              1453 |
| DBM-39  | Cross-references: DBM-39                                                     |              1995 |
| DBT-01  | DBT-01 cross-references: suite to function map                               |              3080 |
| DBT-02  | DBT-02 cross-references: suite to migration map                              |              3010 |
| DBT-03  | DBT-03 cross-references: suite to migration map                              |              5015 |
| DBT-04  | DBT-04 cross-references (suite to function map, and gaps)                    |              3426 |
| DBT-05  | DBT-05 cross-references: suite to migration map                              |              4852 |
| DBT-06  | DBT-06 cross-references                                                      |              1872 |
| DBT-07  | DBT-07 cross-references: suite to function map                               |              6523 |
| DBT-08  | Cross-references from DBT-08                                                 |              1475 |
| DBT-09  | DBT-09 cross-references (Lazywait POS-sync suites)                           |              5517 |
| DBT-10  | Cross-references from DBT-10                                                 |              1423 |
| DBT-11  | DBT-11 cross-references (Lazywait variant import and loyalty suites)         |              3527 |
| DBT-12  | Cross-references from DBT-12                                                 |              1856 |
| DBT-13  | DBT-13 cross-references (suite to migration map, unexercised objects)        |              4209 |
| DBT-14  | Cross-references from DBT-14                                                 |              3338 |
| DBT-15  | DBT-15 cross-references (suite to migration map, unexercised objects)        |              4639 |
| DBT-16  | Cross-references: DBT-16                                                     |              1449 |
| DBT-17  | DBT-17 cross-references                                                      |              5686 |
| DBT-18  | DBT-18 cross-references                                                      |              2030 |
| DBT-19  | DBT-19 cross-references: suite to function map                               |              3196 |
| DBT-20  | DBT-20 cross-references: suite to function map                               |              6273 |
| DBT-21  | DBT-21 cross-references: suite to function map                               |              2781 |
| DBT-23  | DBT-23 cross-references                                                      |              2947 |
| DEP-01  | DEP-01 cross-references                                                      |              1409 |
| DEP-02  | DEP-02 cross-references (root `package-lock.json`)                           |              1775 |
| DEP-03  | DEP-03 cross-references (`skills-lock.json`)                                 |              1133 |
| DLG-02  | DLG-02 cross-references                                                      |               557 |
| DLG-04  | DLG-04 cross-references for other packages                                   |              1252 |
| DLG-08  | DLG-08 cross-references                                                      |               612 |
| DMG-02  | Cross references from DMG-02                                                 |               687 |
| DOC-02  | DOC-02 cross-references for other packages                                   |               960 |
| DOC-03  | Cross-references from DOC-03                                                 |               866 |
| DOC-04  | Cross-references from DOC-04                                                 |               740 |
| DOC-05  | DOC-05 cross-references                                                      |              7803 |
| DOC-07  | DOC-07 cross-references                                                      |               906 |
| DOC-09  | Cross-references from DOC-09                                                 |              1733 |
| DOC-10  | Cross-references from DOC-10                                                 |               812 |
| DOC-14  | Cross-references from DOC-14 (`docs/PAYMENTS.md`)                            |              5244 |
| DOC-17  | Cross-references from DOC-17                                                 |              1003 |
| DOC-20  | Cross-references: DOC-20                                                     |              1145 |
| DOC-21  | DOC-21 cross-references                                                      |              2886 |
| DRF-01  | Cross-references from DRF-01                                                 |              2558 |
| DRF-02  | DRF-02 cross-references                                                      |              4862 |
| DRF-03  | Cross-references from DRF-03                                                 |              3172 |
| DRF-04  | Cross-references from DRF-04 (card-payments reviews and generated reference) |              2270 |
| DRF-05  | DRF-05 cross-references                                                      |              1297 |
| E2E-01  | E2E-01 cross-references                                                      |              1650 |
| EFA-01  | Cross-references from EFA-01                                                 |              1953 |
| EFA-02  | Cross-references from EFA-02                                                 |              2292 |
| EFA-03  | Cross-references from EFA-03                                                 |              1870 |
| EFA-04  | Cross-references from EFA-04                                                 |              1970 |
| EFL-01  | Cross-references from EFL-01                                                 |              2365 |
| EFL-02  | EFL-02 cross-references                                                      |              1533 |
| EFL-03  | Cross-references from EFL-03                                                 |              2205 |
| EFL-04  | Cross-references from EFL-04                                                 |              1882 |
| EFL-05  | Cross-references from EFL-05                                                 |              1061 |
| EFN-01  | Cross-references from EFN-01                                                 |              2223 |
| EFN-02  | Cross-references from EFN-02                                                 |              1516 |
| EFN-03  | EFN-03 cross-references                                                      |              1719 |
| EFP-01  | Cross-references from EFP-01                                                 |              3173 |
| EFP-02  | Cross-references from EFP-02                                                 |              2346 |
| EFP-03  | Cross-references from EFP-03                                                 |              2483 |
| EFP-04  | Cross-references from EFP-04                                                 |              2340 |
| EFP-05  | Cross-references from EFP-05                                                 |              1166 |
| EFP-06  | Cross-references from EFP-06                                                 |              1262 |
| EFP-07  | Cross-references from EFP-07                                                 |              2144 |
| EFP-08  | Cross-references from EFP-08                                                 |              1640 |
| GOV-02  | Cross-references from GOV-02 (`AGENTS.md`)                                   |              8533 |
| LNK-01  | LNK-01 cross-references                                                      |              1138 |
| MAU-01  | MAU-01 cross-references                                                      |              2630 |
| MAU-02  | MAU-02 cross-references                                                      |              2840 |
| MAU-03  | MAU-03 cross-references                                                      |              2635 |
| MAU-04  | MAU-04 cross-references                                                      |              2224 |
| MCA-01  | MCA-01 cross-references                                                      |              2469 |
| MCA-02  | MCA-02 cross-references                                                      |              2288 |
| MCA-03  | MCA-03 cross-references                                                      |              1503 |
| MCF-01  | MCF-01 cross-references                                                      |              1905 |
| MCO-01  | MCO-01 cross-references                                                      |              2427 |
| MCO-02  | MCO-02 cross-references                                                      |              1713 |
| MCO-03  | MCO-03 cross-references                                                      |              1726 |
| MCO-04  | MCO-04 cross-references                                                      |              1555 |
| MLB-01  | MLB-01 cross-references                                                      |              1695 |
| MLB-02  | MLB-02 cross-references                                                      |              2021 |
| MLB-03  | MLB-03 cross-references                                                      |              2501 |
| MLB-04  | MLB-04 cross-references                                                      |              1601 |
| MLB-05  | MLB-05 cross-references                                                      |              2290 |
| MLB-06  | MLB-06 cross-references                                                      |              1751 |
| MLB-07  | MLB-07 cross-references                                                      |              1520 |
| MOR-01  | MOR-01 cross-references                                                      |              2079 |
| MOR-02  | MOR-02 cross-references                                                      |              2183 |
| MOR-03  | MOR-03 cross-references                                                      |              1949 |
| MUI-01  | MUI-01 cross-references                                                      |              2312 |
| MUI-02  | MUI-02 cross-references                                                      |              2363 |
| MUI-03  | MUI-03 cross-references                                                      |              1557 |
| MUI-04  | MUI-04 cross-references                                                      |              1564 |
| MUI-05  | MUI-05 cross-references                                                      |              1806 |
| SCR-01  | Cross-references from SCR-01                                                 |              1085 |
| SCR-02  | SCR-02 cross-references                                                      |               935 |
| SCR-03  | Cross-references from SCR-03                                                 |              1820 |
| SKL-01  | SKL-01 cross-references                                                      |              1132 |
| SKL-04  | SKL-04 cross-references                                                      |               883 |
| SQH-01  | Cross-references from SQH-01                                                 |              2376 |
| VND-01  | VND-01 cross-references                                                      |              1855 |
| WAD-01  | WAD-01 cross-references                                                      |              2447 |
| WAD-02  | WAD-02 cross-references                                                      |              3582 |
| WAD-03  | WAD-03 cross-references                                                      |              3244 |
| WAD-04  | WAD-04 cross-references                                                      |              2578 |
| WAD-05  | WAD-05 cross-references                                                      |              1770 |
| WAD-06  | WAD-06 cross-references                                                      |              2108 |
| WAD-07  | WAD-07 cross-references                                                      |              2699 |
| WAD-08  | WAD-08 cross-references                                                      |              2293 |
| WAD-09  | WAD-09 cross-references                                                      |              1951 |
| WAD-10  | WAD-10 cross-references                                                      |              1205 |
| WAV-01  | WAV-01 cross-references                                                      |              2112 |
| WAV-02  | WAV-02 cross-references                                                      |              1567 |
| WAV-03  | WAV-03 cross-references                                                      |              1653 |
| WAV-04  | WAV-04 cross-references                                                      |              2169 |
| WAV-05  | Cross-references from WAV-05 (console admin views)                           |              1582 |
| WCO-01  | WCO-01 cross-references                                                      |              1539 |
| WCO-02  | WCO-02 cross-references                                                      |              1942 |
| WCO-03  | WCO-03 cross-references                                                      |              1896 |
| WCO-05  | WCO-05 cross-references                                                      |              2343 |
| WCO-06  | WCO-06 cross-references                                                      |               853 |
| WLB-01  | WLB-01 cross-references                                                      |              2460 |
| WLB-02  | WLB-02 cross-references                                                      |              1157 |
| WLB-03  | WLB-03 cross-references                                                      |              1443 |
| WLB-04  | WLB-04 cross-references                                                      |              1550 |
| WLB-05  | WLB-05 cross-references                                                      |              3089 |
| WLB-06  | WLB-06 cross-references                                                      |              2581 |
| WLB-07  | WLB-07 cross-references                                                      |              1920 |
| WLB-08  | WLB-08 cross-references                                                      |              1735 |
| WOP-01  | WOP-01 cross-references                                                      |              3957 |
| WOP-03  | WOP-03 cross-references                                                      |              1993 |
| WOP-04  | WOP-04 cross-references                                                      |              1065 |
| WOP-05  | WOP-05 cross-references                                                      |              1788 |

## 2. Dependency index: units named by more than one package

Counts are packages, not mentions. Units named by only one package are in that package's note in part 4. Migrations are written `YYYYMMDD_slug`.

### Database functions (202 named by at least one note; 149 by two or more)

| Function                                     | Packages naming it | Packages                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | -----------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `place_order`                                |                 43 | DBM-01, DBM-02, DBM-04, DBM-14, DBM-18, DBM-19, DBM-20, DBM-23, DBM-24, DBM-26, DBM-27, DBM-28, DBT-02, DBT-03, DBT-04, DBT-05, DBT-06, DBT-11, DBT-12, DBT-13, DBT-18, DBT-19, DBT-20, DOC-05, DOC-07, DRF-03, MCO-01, MCO-03, MLB-01, MLB-04, MLB-07, MOR-01, MOR-03, MUI-01, MUI-02, MUI-03, MUI-05, SCR-02, WAD-02, WAD-05, WLB-01, WLB-04, WOP-03 |
| `compute_order_snapshot`                     |                 28 | DBM-13, DBM-14, DBM-17, DBM-18, DBM-19, DBM-22, DBM-23, DBM-24, DBM-28, DBT-02, DBT-04, DBT-05, DBT-06, DBT-11, DBT-12, DBT-18, DBT-20, DOC-05, DRF-01, DRF-03, DRF-04, MCA-03, MCO-02, MCO-03, MOR-01, SCR-02, WAD-02, WOP-03                                                                                                                         |
| `is_admin`                                   |                 28 | DBM-13, DBM-14, DBM-19, DBT-02, DBT-03, DBT-05, DBT-09, DBT-11, DBT-13, DBT-14, DBT-16, DBT-20, DBT-23, EFA-01, EFN-01, MLB-05, WAD-02, WAD-03, WAD-06, WAD-07, WAD-09, WAV-01, WAV-04, WCO-01, WLB-05, WLB-06, WOP-01, WOP-03                                                                                                                         |
| `is_staff`                                   |                 22 | DBM-02, DBM-13, DBT-02, DBT-03, DBT-05, DBT-09, DBT-16, DBT-17, DBT-18, DBT-21, DBT-23, MCA-02, MLB-05, WAD-03, WAD-06, WAD-07, WAV-02, WLB-01, WLB-06, WLB-07, WOP-04, WOP-05                                                                                                                                                                         |
| `jwt_has_aal2`                               |                 16 | DBM-03, DBM-13, DBT-01, DBT-02, DBT-06, DBT-07, DBT-09, DBT-11, DBT-13, DBT-20, DBT-21, DBT-23, EFA-01, MLB-05, SQH-01, WLB-07                                                                                                                                                                                                                         |
| `place_customer_order`                       |                 16 | DBM-02, DBM-10, DBM-18, DBM-27, DBM-28, DBM-33, DBM-35, DBT-05, DBT-19, DBT-20, DBT-23, EFA-02, MCA-01, MCO-01, MLB-01, MLB-06                                                                                                                                                                                                                         |
| `admin_set_order_status`                     |                 15 | DBM-12, DBM-18, DBM-23, DBM-26, DBM-27, DBT-03, DBT-05, DBT-11, DBT-12, DBT-13, DBT-19, DRF-01, MOR-02, WAV-03, WCO-03                                                                                                                                                                                                                                 |
| `begin_checkout_session`                     |                 14 | DBM-14, DBM-17, DBM-18, DBM-20, DBM-22, DBM-23, DBM-27, DBM-28, DBT-06, DOC-05, DOC-07, DRF-04, MCO-01, MLB-05                                                                                                                                                                                                                                         |
| `insert_order_from_snapshot`                 |                 13 | DBM-02, DBM-04, DBM-18, DBM-19, DBM-22, DBM-23, DBM-27, DBM-28, DBT-06, DBT-11, DBT-13, DBT-18, DBT-20                                                                                                                                                                                                                                                 |
| `confirm_order_payment`                      |                 12 | DBM-01, DBM-02, DBM-20, DBM-39, DBT-09, DBT-14, DBT-21, EFP-01, EFP-02, EFP-03, EFP-06, MOR-02                                                                                                                                                                                                                                                         |
| `operations_health_snapshot_internal`        |                 12 | DBM-06, DBM-07, DBM-09, DBM-12, DBM-15, DBM-29, DBM-31, DBT-15, DBT-17, DBT-20, WAV-03, WLB-06                                                                                                                                                                                                                                                         |
| `anonymize_account_data`                     |                 11 | DBM-04, DBM-20, DBM-23, DBM-24, DBM-26, DBT-01, DBT-06, DBT-07, DOC-05, DRF-04, EFA-04                                                                                                                                                                                                                                                                 |
| `begin_session_attempt`                      |                 10 | DBM-04, DBM-17, DBM-18, DBM-27, DBM-33, DBT-05, DBT-07, DBT-13, DRF-03, EFP-01                                                                                                                                                                                                                                                                         |
| `finalize_checkout_session`                  |                  9 | DBM-04, DBM-17, DBM-18, DBM-27, DBT-06, EFP-03, EFP-04, EFP-06, EFP-08                                                                                                                                                                                                                                                                                 |
| `operations_alerts_derive`                   |                  8 | DBM-09, DBM-12, DBM-25, DBM-29, DBT-03, DBT-15, DBT-17, DBT-21                                                                                                                                                                                                                                                                                         |
| `current_app_role`                           |                  7 | DBM-13, DBT-03, DBT-11, DBT-13, DBT-21, DBT-23, WAD-02                                                                                                                                                                                                                                                                                                 |
| `import_lazywait_catalog`                    |                  7 | DBM-02, DBM-17, DBM-18, DBM-19, DBT-08, DBT-11, WAD-03                                                                                                                                                                                                                                                                                                 |
| `begin_payment_attempt`                      |                  6 | DBM-17, DBM-35, DBT-05, DBT-07, DBT-13, DRF-03                                                                                                                                                                                                                                                                                                         |
| `branch_reference_reveal`                    |                  6 | DBM-13, DBM-25, DBT-04, DBT-23, WLB-06, WOP-01                                                                                                                                                                                                                                                                                                         |
| `export_my_data`                             |                  6 | DBM-23, DBM-24, DBM-37, DBM-39, DBT-08, MAU-04                                                                                                                                                                                                                                                                                                         |
| `lazywait_requeue_eligibility`               |                  6 | DBM-05, DBM-20, DBT-05, DBT-09, WAD-03, WLB-04                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_outbox_for_event`         |                  6 | DBM-22, DBM-24, DBT-03, DBT-14, DBT-15, DBT-17                                                                                                                                                                                                                                                                                                         |
| `operations_health_overall_state`            |                  6 | DBM-07, DBM-12, DBM-25, DBT-16, DBT-17, DBT-21                                                                                                                                                                                                                                                                                                         |
| `order_integrity_health_summary`             |                  6 | DBM-12, DBM-13, DBM-31, DBT-17, DBT-18, WAV-03                                                                                                                                                                                                                                                                                                         |
| `order_integrity_watchdog`                   |                  6 | DBM-06, DBM-21, DBT-17, DBT-18, DBT-20, DOC-21                                                                                                                                                                                                                                                                                                         |
| `preview_loyalty_points`                     |                  6 | DBM-18, DBM-22, DBM-23, DBM-24, DBM-28, DBT-12                                                                                                                                                                                                                                                                                                         |
| `reap_stale_lazywait_syncs`                  |                  6 | DBM-05, DBM-35, DBT-05, DBT-09, DBT-10, EFL-05                                                                                                                                                                                                                                                                                                         |
| `validate_coupon`                            |                  6 | DBM-01, DBT-05, DBT-21, MCO-03, MLB-05, WLB-03                                                                                                                                                                                                                                                                                                         |
| `admin_lazywait_sync_monitor`                |                  5 | DBM-34, DBT-01, DBT-16, WAD-03, WLB-04                                                                                                                                                                                                                                                                                                                 |
| `admin_list_orders_with_items`               |                  5 | DBT-02, DBT-18, DBT-19, DBT-20, WCO-03                                                                                                                                                                                                                                                                                                                 |
| `branch_availability_sweep`                  |                  5 | DBM-27, DBM-28, DBT-03, DBT-04, DBT-20                                                                                                                                                                                                                                                                                                                 |
| `clear_variant_snooze`                       |                  5 | DBM-27, DBM-28, DBM-29, DBT-04, WOP-03                                                                                                                                                                                                                                                                                                                 |
| `operations_alerts_derive_pre_stranded`      |                  5 | DBM-09, DBM-25, DBM-29, DBT-03, DBT-08                                                                                                                                                                                                                                                                                                                 |
| `order_refund_due`                           |                  5 | DBM-10, DBM-19, DBT-05, DOC-05, EFP-07                                                                                                                                                                                                                                                                                                                 |
| `request_customer_pos_resend`                |                  5 | DBM-21, DBT-05, DBT-13, DBT-17, MOR-02                                                                                                                                                                                                                                                                                                                 |
| `requeue_lazywait_order`                     |                  5 | DBM-20, DBT-05, WAD-03, WLB-01, WLB-04                                                                                                                                                                                                                                                                                                                 |
| `set_order_refund_enrollment`                |                  5 | DBM-10, DBM-35, DBT-05, DBT-14, DBT-21                                                                                                                                                                                                                                                                                                                 |
| `set_variant_snooze`                         |                  5 | DBM-27, DBM-28, DBM-29, DBT-04, WOP-03                                                                                                                                                                                                                                                                                                                 |
| `admin_search_role_candidates`               |                  4 | DBT-02, DBT-23, WAD-02, WAD-09                                                                                                                                                                                                                                                                                                                         |
| `admin_set_comp_member`                      |                  4 | DBM-19, DBM-20, DBT-06, WAD-02                                                                                                                                                                                                                                                                                                                         |
| `assert_order_item_modifier_contract`        |                  4 | DBM-13, DBT-18, DRF-01, MLB-03                                                                                                                                                                                                                                                                                                                         |
| `begin_lazywait_create_attempt`              |                  4 | DBM-35, DBM-37, DBT-05, DBT-09                                                                                                                                                                                                                                                                                                                         |
| `claim_comp_membership`                      |                  4 | DBM-20, DBT-06, EFA-03, EFA-04                                                                                                                                                                                                                                                                                                                         |
| `claim_operations_alert_emails`              |                  4 | DBM-22, DBM-24, DBT-14, WAD-06                                                                                                                                                                                                                                                                                                                         |
| `claim_order_refund`                         |                  4 | DBT-17, DBT-19, DBT-20, EFP-07                                                                                                                                                                                                                                                                                                                         |
| `clear_product_snooze`                       |                  4 | DBT-02, DBT-04, WOP-01, WOP-03                                                                                                                                                                                                                                                                                                                         |
| `compute_campaign_discount`                  |                  4 | DBM-26, DBT-07, DBT-21, WLB-02                                                                                                                                                                                                                                                                                                                         |
| `customer_order_state`                       |                  4 | DBM-21, DBT-17, DOC-05, MOR-02                                                                                                                                                                                                                                                                                                                         |
| `customer_push_device_counts`                |                  4 | DBT-06, DBT-07, DBT-16, WAD-07                                                                                                                                                                                                                                                                                                                         |
| `deactivate_push_device`                     |                  4 | DBM-04, DBM-26, MAU-01, MAU-02                                                                                                                                                                                                                                                                                                                         |
| `enforce_address_bounds`                     |                  4 | DBT-23, MAU-04, MLB-04, MOR-01                                                                                                                                                                                                                                                                                                                         |
| `handle_new_user`                            |                  4 | DBM-03, DBM-20, DBT-06, DBT-23                                                                                                                                                                                                                                                                                                                         |
| `is_branch_operator`                         |                  4 | DBM-13, DBM-14, DBT-03, WOP-05                                                                                                                                                                                                                                                                                                                         |
| `is_call_center`                             |                  4 | DBM-13, DBM-14, DBT-03, WOP-05                                                                                                                                                                                                                                                                                                                         |
| `lazywait_mapping_status`                    |                  4 | DBM-02, DBT-09, SQH-01, WAD-03                                                                                                                                                                                                                                                                                                                         |
| `normalize_manual_pos_sync_notification`     |                  4 | DBM-05, DBM-13, DBT-13, EFL-05                                                                                                                                                                                                                                                                                                                         |
| `open_order_refund_record`                   |                  4 | DBM-04, DBT-14, DBT-21, EFP-04                                                                                                                                                                                                                                                                                                                         |
| `operations_alert_settings_update`           |                  4 | DBT-14, DBT-15, WAD-06, WLB-06                                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_admin_summary`            |                  4 | DBM-31, DBT-14, DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_evaluate`                 |                  4 | DBM-09, DBM-24, DBT-15, DBT-20                                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_render_event`             |                  4 | DBM-12, DBT-03, DBT-14, DBT-17                                                                                                                                                                                                                                                                                                                         |
| `operations_digest_generate`                 |                  4 | DBM-09, DBM-25, DBT-14, DBT-15                                                                                                                                                                                                                                                                                                                         |
| `operations_health_summary`                  |                  4 | DBM-07, DBT-03, DBT-15, DBT-21                                                                                                                                                                                                                                                                                                                         |
| `order_integrity_suppress_incident`          |                  4 | DBT-18, WAD-07, WAV-03, WLB-06                                                                                                                                                                                                                                                                                                                         |
| `otp_begin_send`                             |                  4 | DBM-21, DBT-19, EFA-03, EFA-04                                                                                                                                                                                                                                                                                                                         |
| `otp_reserve_send`                           |                  4 | DBM-21, DBM-24, DBT-19, EFA-04                                                                                                                                                                                                                                                                                                                         |
| `record_admin_action`                        |                  4 | DBM-34, DBT-03, EFA-03, MLB-06                                                                                                                                                                                                                                                                                                                         |
| `record_lazywait_sync`                       |                  4 | DBM-01, DBM-05, DBT-09, EFP-06                                                                                                                                                                                                                                                                                                                         |
| `request_branch_delivery_pause`              |                  4 | DBT-04, DBT-23, WOP-01, WOP-03                                                                                                                                                                                                                                                                                                                         |
| `set_product_snooze`                         |                  4 | DBT-02, DBT-04, WOP-01, WOP-03                                                                                                                                                                                                                                                                                                                         |
| `verify_operations_alert_dispatch_signature` |                  4 | DBM-22, DBM-30, DBT-14, EFN-02                                                                                                                                                                                                                                                                                                                         |
| `adjust_loyalty_points`                      |                  3 | DBM-01, DBM-23, WAD-04                                                                                                                                                                                                                                                                                                                                 |
| `admin_order_stats`                          |                  3 | DBT-02, WAD-09, WAV-05                                                                                                                                                                                                                                                                                                                                 |
| `cancel_branch_delivery_request`             |                  3 | DBM-31, DBT-04, WOP-01                                                                                                                                                                                                                                                                                                                                 |
| `claim_lazywait_sync_batch`                  |                  3 | DBT-09, DBT-10, DBT-13                                                                                                                                                                                                                                                                                                                                 |
| `customer_manual_pos_resend_eligibility`     |                  3 | DBM-10, DBT-13, DBT-17                                                                                                                                                                                                                                                                                                                                 |
| `finalize_order_refund`                      |                  3 | DBT-17, DBT-20, EFP-01                                                                                                                                                                                                                                                                                                                                 |
| `loyalty_safe_reason`                        |                  3 | DBM-27, DBT-12, DBT-13                                                                                                                                                                                                                                                                                                                                 |
| `mark_phone_verified`                        |                  3 | DBM-03, DBT-06, EFA-04                                                                                                                                                                                                                                                                                                                                 |
| `normalize_ksa_e164`                         |                  3 | DBT-02, DBT-07, EFA-03                                                                                                                                                                                                                                                                                                                                 |
| `operations_alert_settings_get`              |                  3 | DBM-31, DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                                 |
| `order_note_normalized`                      |                  3 | DBT-19, DMG-02, MOR-01                                                                                                                                                                                                                                                                                                                                 |
| `purge_expired_otp_records`                  |                  3 | DBM-21, DBM-24, DBT-19                                                                                                                                                                                                                                                                                                                                 |
| `resolve_branch_delivery_request`            |                  3 | DBM-25, DBT-04, DBT-23                                                                                                                                                                                                                                                                                                                                 |
| `set_branch_delivery_zone`                   |                  3 | DBT-04, MCO-01, WAD-02                                                                                                                                                                                                                                                                                                                                 |
| `verify_admin_push_dispatch_signature`       |                  3 | DBM-30, DBT-02, EFN-02                                                                                                                                                                                                                                                                                                                                 |
| `address_description_is_usable`              |                  2 | DBT-23, MOR-01                                                                                                                                                                                                                                                                                                                                         |
| `admin_delete_branch_reference`              |                  2 | DBM-25, DBT-04                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_comp_member_audit`               |                  2 | DBT-06, WAD-02                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_comp_members`                    |                  2 | DBT-06, WAD-02                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_orders`                          |                  2 | DBM-10, DBT-19                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_orders_for_range`                |                  2 | DBT-02, WAD-07                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_role_change_audit`               |                  2 | DBT-23, WAD-09                                                                                                                                                                                                                                                                                                                                         |
| `admin_list_staff`                           |                  2 | DBT-23, WAD-09                                                                                                                                                                                                                                                                                                                                         |
| `admin_loyalty_stats`                        |                  2 | DBT-01, DBT-16                                                                                                                                                                                                                                                                                                                                         |
| `admin_push_enqueue_availability`            |                  2 | DBT-02, DBT-07                                                                                                                                                                                                                                                                                                                                         |
| `admin_push_enqueue_delivery`                |                  2 | DBT-02, DBT-07                                                                                                                                                                                                                                                                                                                                         |
| `admin_push_state`                           |                  2 | DBT-02, WAD-10                                                                                                                                                                                                                                                                                                                                         |
| `admin_set_user_role`                        |                  2 | DBT-23, WAD-09                                                                                                                                                                                                                                                                                                                                         |
| `admin_upsert_branch_reference`              |                  2 | DBT-04, DBT-23                                                                                                                                                                                                                                                                                                                                         |
| `claim_admin_push_notifications`             |                  2 | DBT-02, EFN-01                                                                                                                                                                                                                                                                                                                                         |
| `claim_lazywait_sync_one`                    |                  2 | DBT-13, DBT-17                                                                                                                                                                                                                                                                                                                                         |
| `claim_pos_sync_notification`                |                  2 | DBM-05, DBT-09                                                                                                                                                                                                                                                                                                                                         |
| `clear_lazywait_mapping`                     |                  2 | DBT-09, WAD-03                                                                                                                                                                                                                                                                                                                                         |
| `clear_modifier_snooze`                      |                  2 | DBT-20, WOP-03                                                                                                                                                                                                                                                                                                                                         |
| `customer_pos_resend_eligibility`            |                  2 | DBM-10, DBT-17                                                                                                                                                                                                                                                                                                                                         |
| `delete_admin_push_subscription`             |                  2 | DBT-02, WAD-10                                                                                                                                                                                                                                                                                                                                         |
| `emit_branch_availability_event`             |                  2 | DBM-13, DBT-04                                                                                                                                                                                                                                                                                                                                         |
| `enforce_account_deletion_lock`              |                  2 | DBM-04, DBT-01                                                                                                                                                                                                                                                                                                                                         |
| `enforce_customer_manual_resend_limit`       |                  2 | DBM-13, DBT-13                                                                                                                                                                                                                                                                                                                                         |
| `enforce_single_default_address`             |                  2 | DBT-01, MOR-01                                                                                                                                                                                                                                                                                                                                         |
| `finalize_operations_alert_email`            |                  2 | DBM-22, DBT-14                                                                                                                                                                                                                                                                                                                                         |
| `guard_address_delete_live_checkout`         |                  2 | DBT-06, MLB-04                                                                                                                                                                                                                                                                                                                                         |
| `guard_used_coupon_identity`                 |                  2 | DBT-06, WAD-02                                                                                                                                                                                                                                                                                                                                         |
| `invoke_payment_refund_processor`            |                  2 | DBM-15, DBT-14                                                                                                                                                                                                                                                                                                                                         |
| `list_integration_settings`                  |                  2 | DBM-01, WAD-03                                                                                                                                                                                                                                                                                                                                         |
| `list_payments_needing_attention`            |                  2 | DBT-20, WAV-04                                                                                                                                                                                                                                                                                                                                         |
| `list_pos_confirmation_required`             |                  2 | DBT-09, WAV-04                                                                                                                                                                                                                                                                                                                                         |
| `loyalty_next_expiry_on`                     |                  2 | DBM-23, DBT-11                                                                                                                                                                                                                                                                                                                                         |
| `operations_alert_timeline`                  |                  2 | DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_dispatch_recipients`      |                  2 | DBM-22, DBT-14                                                                                                                                                                                                                                                                                                                                         |
| `operations_alerts_list`                     |                  2 | DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                                         |
| `operations_digest_build`                    |                  2 | DBM-25, DBT-15                                                                                                                                                                                                                                                                                                                                         |
| `operations_digest_list`                     |                  2 | DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                                         |
| `operations_digest_preview`                  |                  2 | DBT-15, WLB-06                                                                                                                                                                                                                                                                                                                                         |
| `order_integrity_acknowledge_incident`       |                  2 | DBT-18, WLB-06                                                                                                                                                                                                                                                                                                                                         |
| `order_note_is_acceptable`                   |                  2 | DBT-19, MOR-01                                                                                                                                                                                                                                                                                                                                         |
| `otp_release_send`                           |                  2 | DBM-21, DBT-19                                                                                                                                                                                                                                                                                                                                         |
| `payments_needing_attention_internal`        |                  2 | DBT-20, WAV-04                                                                                                                                                                                                                                                                                                                                         |
| `point_in_active_delivery_zone`              |                  2 | MUI-01, WLB-03                                                                                                                                                                                                                                                                                                                                         |
| `pos_next_attempt_at`                        |                  2 | DBM-05, EFL-01                                                                                                                                                                                                                                                                                                                                         |
| `pos_sync_status_matches`                    |                  2 | DBM-05, DBT-09                                                                                                                                                                                                                                                                                                                                         |
| `prune_operational_run_history`              |                  2 | DBM-34, DBT-21                                                                                                                                                                                                                                                                                                                                         |
| `record_order_sync`                          |                  2 | DBM-01, EFA-02                                                                                                                                                                                                                                                                                                                                         |
| `record_whatsapp_message`                    |                  2 | EFA-04, EFL-04                                                                                                                                                                                                                                                                                                                                         |
| `register_push_device`                       |                  2 | MAU-02, MAU-03                                                                                                                                                                                                                                                                                                                                         |
| `release_operations_alert_email`             |                  2 | DBM-22, DBT-14                                                                                                                                                                                                                                                                                                                                         |
| `reorder_categories`                         |                  2 | DBM-20, DBT-13                                                                                                                                                                                                                                                                                                                                         |
| `reorder_products`                           |                  2 | DBM-20, DBT-13                                                                                                                                                                                                                                                                                                                                         |
| `run_loyalty_expiry`                         |                  2 | DBM-23, DBT-11                                                                                                                                                                                                                                                                                                                                         |
| `save_admin_push_subscription`               |                  2 | DBT-02, EFN-01                                                                                                                                                                                                                                                                                                                                         |
| `set_branch_delivery_pause`                  |                  2 | DBM-25, DBT-04                                                                                                                                                                                                                                                                                                                                         |
| `set_lazywait_initial_sync`                  |                  2 | DBM-02, DBT-09                                                                                                                                                                                                                                                                                                                                         |
| `set_lazywait_mapping`                       |                  2 | DBT-09, WAD-03                                                                                                                                                                                                                                                                                                                                         |
| `set_loyalty_expiry_next_run`                |                  2 | DBM-23, DBT-11                                                                                                                                                                                                                                                                                                                                         |
| `set_modifier_snooze`                        |                  2 | DBT-20, WOP-03                                                                                                                                                                                                                                                                                                                                         |
| `set_updated_at`                             |                  2 | DBM-02, DBT-01                                                                                                                                                                                                                                                                                                                                         |
| `validate_pos_sync_notification_before_send` |                  2 | DBT-09, EFN-01                                                                                                                                                                                                                                                                                                                                         |
| `verify_account_deletion_process_secret`     |                  2 | DBM-04, DBM-05                                                                                                                                                                                                                                                                                                                                         |

### Tables (57 named; 45 by two or more)

| Table                          | Packages naming it | Packages                                                                       |
| ------------------------------ | -----------------: | ------------------------------------------------------------------------------ |
| `orders`                       |                 10 | DBM-10, DBM-17, DBT-09, DBT-17, DBT-19, DBT-20, MAU-04, MLB-03, WAD-09, WLB-01 |
| `payment_records`              |                  9 | DBT-05, DBT-21, DOC-05, DRF-03, EFP-01, EFP-03, EFP-06, EFP-07, WAV-04         |
| `integration_sync_logs`        |                  8 | DBM-02, DBM-05, EFP-01, EFP-08, WAD-05, WAD-06, WLB-01, WLB-05                 |
| `products`                     |                  8 | DBM-18, DBM-19, DBT-03, DBT-21, MLB-01, WAD-04, WLB-05, WOP-04                 |
| `branches`                     |                  7 | DBM-19, DBT-03, EFL-05, MLB-01, WAD-09, WAV-02, WOP-01                         |
| `branch_modifier_availability` |                  6 | DBM-13, DBM-14, DBM-18, DBM-23, MLB-01, WOP-01                                 |
| `branch_variant_availability`  |                  6 | DBM-13, DBM-27, DBM-28, DBT-03, DBT-04, WOP-01                                 |
| `checkout_sessions`            |                  6 | DBM-04, DBT-02, DBT-06, EFP-06, MLB-05, WAD-09                                 |
| `notification_log`             |                  5 | DBM-04, DBM-37, DBT-07, DBT-09, DBT-13                                         |
| `order_items`                  |                  5 | DBM-17, EFL-05, MCA-01, MLB-03, MUI-02                                         |
| `product_variants`             |                  5 | DBM-18, DBT-03, DBT-21, MLB-01, WAD-04                                         |
| `whatsapp_message_logs`        |                  5 | DBM-03, DBM-24, DBM-37, DOC-09, EFA-04                                         |
| `branch_delivery_events`       |                  4 | DBM-14, DBT-04, DOC-03, WLB-01                                                 |
| `categories`                   |                  4 | DBM-19, DBT-03, MLB-01, WAD-04                                                 |
| `comp_members`                 |                  4 | DBM-19, DBM-37, DBT-07, DBT-23                                                 |
| `coupons`                      |                  4 | DOC-05, WAD-02, WAD-04, WAV-01                                                 |
| `operations_alert_outbox`      |                  4 | DBT-03, DBT-17, EFN-03, WLB-06                                                 |
| `order_refunds`                |                  4 | DBT-17, DBT-21, DRF-03, EFP-04                                                 |
| `otp_send_reservations`        |                  4 | DBM-21, DBM-26, DBT-19, EFA-04                                                 |
| `push_devices`                 |                  4 | DBM-04, DBM-34, DBT-07, MAU-02                                                 |
| `admin_action_audit`           |                  3 | DBM-34, DBT-03, WAD-09                                                         |
| `app_settings`                 |                  3 | E2E-01, MLB-01, WAD-04                                                         |
| `branch_product_availability`  |                  3 | MLB-01, WAD-09, WOP-01                                                         |
| `branch_reference_entries`     |                  3 | DBT-04, DBT-23, WOP-01                                                         |
| `branch_reference_reveals`     |                  3 | DBT-23, DOC-03, WLB-01                                                         |
| `campaign_redemptions`         |                  3 | DBM-37, DBT-07, WLB-02                                                         |
| `legal_documents`              |                  3 | DOC-09, WAD-04, WCO-05                                                         |
| `loyalty_multipliers`          |                  3 | DBM-24, WAD-04, WAD-09                                                         |
| `modifiers`                    |                  3 | DBT-03, MLB-01, WLB-05                                                         |
| `order_change_events`          |                  3 | DBM-10, DBT-19, WOP-05                                                         |
| `admin_push_subscriptions`     |                  2 | DBM-30, WAD-10                                                                 |
| `branch_availability_events`   |                  2 | DBT-04, WLB-01                                                                 |
| `branch_delivery_requests`     |                  2 | DBT-23, WOP-01                                                                 |
| `branch_delivery_zones`        |                  2 | DBT-03, WLB-05                                                                 |
| `campaigns`                    |                  2 | DBT-07, WAD-09                                                                 |
| `lazywait_catalog_items`       |                  2 | DBT-08, WAD-03                                                                 |
| `loyalty_transactions`         |                  2 | DBM-23, DBT-11                                                                 |
| `modifier_groups`              |                  2 | MCA-03, MLB-01                                                                 |
| `operations_alert_events`      |                  2 | DBT-03, DBT-17                                                                 |
| `ops_change_events`            |                  2 | WOP-01, WOP-05                                                                 |
| `order_item_modifiers`         |                  2 | DBM-17, MLB-03                                                                 |
| `order_status_audit`           |                  2 | DBM-34, DBT-03                                                                 |
| `profiles`                     |                  2 | MAU-04, MUI-05                                                                 |
| `role_change_audit`            |                  2 | DBT-23, EFA-04                                                                 |
| `staff_branch_assignments`     |                  2 | DOC-03, WAD-09                                                                 |

### Edge Functions

| Edge Function               | Packages naming it | Packages                                                                                                                                                                       |
| --------------------------- | -----------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lazywait-sync`             |                 22 | DBM-02, DBM-05, DBM-13, DBM-35, DBM-37, DBT-09, DOC-09, DRF-03, EFA-01, EFA-02, EFL-01, EFL-02, EFL-03, EFL-04, EFL-05, EFN-03, EFP-01, EFP-04, EFP-05, EFP-06, WAV-04, WLB-06 |
| `push-dispatch`             |                 21 | DBM-05, DBM-12, DBM-15, DBM-30, DBM-34, DBM-35, DBM-37, DBT-05, DBT-15, DOC-03, EFA-01, EFL-05, EFN-01, EFN-02, EFN-03, MAU-02, WAD-07, WAD-10, WLB-01, WLB-06, WLB-07         |
| `payment-initiate`          |                 14 | DBM-04, DBM-17, DOC-02, EFP-01, EFP-02, EFP-03, EFP-04, EFP-05, EFP-07, MCO-01, MCO-02, MLB-05, MUI-01, WAD-08                                                                 |
| `payment-refund`            |                 12 | DBM-10, DBM-15, DBM-39, DBT-15, DLG-02, DRF-03, EFP-01, EFP-03, EFP-04, EFP-07, SQH-01, WLB-06                                                                                 |
| `payment-verify`            |                 10 | DBM-27, EFP-01, EFP-03, EFP-04, EFP-06, EFP-08, MCO-01, MCO-02, MLB-04, MUI-01                                                                                                 |
| `admin-push-dispatch`       |                  9 | DBM-15, DBM-30, DBT-15, EFA-01, EFN-01, EFN-02, WAD-10, WLB-06, WLB-07                                                                                                         |
| `operations-alert-dispatch` |                  8 | DBM-15, DBM-24, DBT-15, EFA-01, EFN-01, EFN-02, WAD-06, WLB-06                                                                                                                 |
| `order-intake`              |                  7 | DBM-35, EFA-01, EFA-02, EFN-03, MLB-06, MOR-03, MUI-03                                                                                                                         |
| `staff-accounts`            |                  7 | DBM-34, DOC-21, EFA-01, EFA-03, EFA-04, MLB-06, WAD-09                                                                                                                         |
| `account-delete-request`    |                  5 | DBM-03, DBM-21, EFA-01, EFA-03, MAU-01                                                                                                                                         |
| `payment-webhook`           |                  5 | DBM-27, EFP-03, EFP-04, EFP-08, WLB-05                                                                                                                                         |
| `account-delete-scheduler`  |                  4 | DBM-05, EFA-01, EFA-02, EFA-03                                                                                                                                                 |
| `auth-send-sms-whatsapp`    |                  4 | DBM-21, EFA-01, EFA-03, MAU-03                                                                                                                                                 |
| `email-test-config`         |                  4 | EFA-01, EFN-01, EFN-02, WAD-03                                                                                                                                                 |
| `lazywait-catalog`          |                  4 | DBM-19, EFA-01, EFL-03, WAD-03                                                                                                                                                 |
| `payment-test-config`       |                  4 | EFA-01, EFP-06, WAD-06, WAV-04                                                                                                                                                 |
| `whatsapp-test-config`      |                  4 | EFA-01, EFA-03, EFA-04, WAD-09                                                                                                                                                 |
| `account-delete-process`    |                  3 | DBM-04, EFA-01, MAU-01                                                                                                                                                         |
| `lazywait-webhook`          |                  3 | EFL-02, EFL-05, EFN-03                                                                                                                                                         |
| `whatsapp-send-otp`         |                  3 | DBM-21, EFA-03, EFA-04                                                                                                                                                         |
| `whatsapp-verify-otp`       |                  3 | DBM-03, EFA-03, EFA-04                                                                                                                                                         |
| `whatsapp-webhook`          |                  3 | EFA-02, EFA-04, EFL-04                                                                                                                                                         |
| `payment-return`            |                  1 | MUI-01                                                                                                                                                                         |

### Source and document files (272 named; 39 by three or more)

| File                                                   | Packages naming it | Packages                                                                                                                                                               |
| ------------------------------------------------------ | -----------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/api.ts`                                       |                 21 | DBM-01, DBM-03, DBM-06, DBM-19, DBM-20, EFA-04, EFN-03, SQH-01, WAD-01, WAD-04, WAD-05, WAD-07, WAD-08, WAD-09, WLB-01, WLB-02, WLB-03, WLB-04, WLB-05, WOP-03, WOP-04 |
| `apps/mobile/src/services/api.ts`                      |                 15 | DBM-01, DBM-18, DBM-20, DBM-24, DBM-26, DBM-27, DBT-12, EFA-04, EFP-06, EFP-08, MAU-01, MAU-02, MCA-02, MLB-05, WAV-02                                                 |
| `src/context/AppContext.ts`                            |                 13 | DBM-12, EFN-03, WAD-01, WAD-08, WAD-10, WAV-01, WAV-03, WCO-03, WCO-05, WLB-05, WLB-07, WOP-04, WOP-05                                                                 |
| `docs/MIGRATIONS.md`                                   |                  8 | DBM-15, DBM-19, DBM-37, DBT-07, DMG-02, DRF-02, DRF-03, GOV-02                                                                                                         |
| `supabase/functions/_shared/lazywait.ts`               |                  7 | DBM-05, DBM-17, DBM-33, DBT-20, DRF-03, EFL-01, EFL-03                                                                                                                 |
| `supabase/functions/lazywait-sync/index.ts`            |                  7 | DBM-02, DBM-05, DBM-13, DBM-35, DBM-37, DBT-09, EFL-01                                                                                                                 |
| `docs/OWNER_ACTIONS.md`                                |                  6 | CIW-01, DMG-02, DOC-07, DOC-17, DRF-02, DRF-03                                                                                                                         |
| `src/lib/opsApi.ts`                                    |                  6 | DBM-25, DBM-27, DBM-28, DBM-29, DBT-04, WLB-06                                                                                                                         |
| `.github/sql-ci/harness.sql`                           |                  5 | DBM-13, DBT-09, DBT-11, DBT-13, EFA-01                                                                                                                                 |
| `apps/mobile/src/lib/observability/webCore.ts`         |                  5 | MLB-02, WAD-04, WCO-01, WCO-03, WLB-05                                                                                                                                 |
| `docs/LAZYWAIT.md`                                     |                  5 | DOC-09, DOC-21, DRF-02, EFL-03, EFL-05                                                                                                                                 |
| `src/lib/mappers.ts`                                   |                  5 | WAD-01, WAD-07, WAV-02, WCO-05, WLB-07                                                                                                                                 |
| `src/lib/observability/index.ts`                       |                  5 | DEP-01, MLB-02, WAD-08, WCO-06, WLB-05                                                                                                                                 |
| `supabase/functions/push-dispatch/index.ts`            |                  5 | DBM-05, DBM-35, DBM-37, MAU-02, WAD-07                                                                                                                                 |
| `apps/mobile/src/features/checkout/CheckoutScreen.ts`  |                  4 | DBM-35, EFP-06, MCA-03, WLB-03                                                                                                                                         |
| `apps/mobile/src/store/CartProvider.ts`                |                  4 | DBM-20, MCA-01, MCA-02, MCO-03                                                                                                                                         |
| `docs/ownership.js`                                    |                  4 | DOC-10, DOC-14, DOC-20, SCR-02                                                                                                                                         |
| `docs/readiness/20261113-card-payments-gaps.md`        |                  4 | DLG-04, DOC-10, EFA-01, MUI-04                                                                                                                                         |
| `scripts/audit-mobile-high.mjs`                        |                  4 | CIW-01, DEP-01, DEP-02, SCR-01                                                                                                                                         |
| `scripts/audit-web-high.mjs`                           |                  4 | CIW-01, DEP-01, DEP-02, SCR-01                                                                                                                                         |
| `src/components/admin/BranchEditModal.ts`              |                  4 | VND-01, WAV-02, WAV-05, WCO-02                                                                                                                                         |
| `src/lib/lazywaitRequeue.ts`                           |                  4 | DBM-05, DBM-20, DBM-34, WLB-04                                                                                                                                         |
| `src/lib/operationsHealthApi.ts`                       |                  4 | DBM-07, WAD-07, WAV-03, WLB-06                                                                                                                                         |
| `src/utils/calculations.ts`                            |                  4 | E2E-01, WAD-05, WCO-05, WCO-06                                                                                                                                         |
| `.github/sql-ci/bootstrap.sql`                         |                  3 | DBM-25, DBM-30, DBT-08                                                                                                                                                 |
| `.github/workflows/production-gates.yml`               |                  3 | E2E-01, EFA-03, SCR-01                                                                                                                                                 |
| `apps/mobile/src/i18n/strings.ts`                      |                  3 | DLG-04, EFP-02, MCO-04                                                                                                                                                 |
| `docs/DEPENDENCY_ADVISORIES.md`                        |                  3 | DEP-01, DEP-02, DRF-02                                                                                                                                                 |
| `docs/PAYMENTS.md`                                     |                  3 | DOC-02, DOC-07, DOC-14                                                                                                                                                 |
| `scripts/bundle-forbidden-libs.mjs`                    |                  3 | SCR-01, SCR-02, SCR-03                                                                                                                                                 |
| `scripts/check-immutable-asset-names.mjs`              |                  3 | LNK-01, SCR-02, SCR-03                                                                                                                                                 |
| `scripts/docs-check-ownership.mjs`                     |                  3 | CIW-01, DOC-21, GOV-02                                                                                                                                                 |
| `src/components/admin/view/health/HealthSystemCard.ts` |                  3 | DBM-16, DBM-29, WAV-02                                                                                                                                                 |
| `src/components/mobile/LocationPicker.ts`              |                  3 | VND-01, WCO-01, WCO-02                                                                                                                                                 |
| `src/components/ops/branchConsole.ts`                  |                  3 | DBM-14, WLB-05, WOP-03                                                                                                                                                 |
| `src/lib/map.ts`                                       |                  3 | VND-01, WCO-06, WLB-05                                                                                                                                                 |
| `supabase/config.toml`                                 |                  3 | CIW-01, EFP-06, SQH-01                                                                                                                                                 |
| `supabase/functions/_shared/moyasarVerify.ts`          |                  3 | DBM-01, DBM-02, DBM-04                                                                                                                                                 |
| `supabase/seed.sql`                                    |                  3 | DBT-02, DBT-13, SQH-01                                                                                                                                                 |

### Migrations (67 named; 9 by three or more)

| Migration                                   | Packages naming it | Packages                                       |
| ------------------------------------------- | -----------------: | ---------------------------------------------- |
| `20260924_place_order_variant_availability` |                  6 | DBM-28, DRF-01, MCO-01, MCO-03, MUI-01, WAD-02 |
| `20261016_refund_retry_backoff`             |                  6 | DBM-06, DBM-09, DBM-16, DBM-31, DOC-21, WAV-03 |
| `20260810_staff_mfa_aal2`                   |                  4 | DBT-01, DBT-23, SQH-01, WAD-02                 |
| `20261001_prune_operational_run_history`    |                  4 | DBM-09, DBM-31, DBT-21, DOC-09                 |
| `20261012_cancelled_orders_guard`           |                  4 | DBM-13, MCA-01, MLB-01, MOR-02                 |
| `20260721_lazywait_confirmation_lifecycle`  |                  3 | DOC-09, WAD-03, WAV-04                         |
| `20260914_platform_rollup_suppression`      |                  3 | DBM-09, DBM-13, DBT-21                         |
| `20260918_loyalty_earn_on_settlement`       |                  3 | DRF-01, MOR-02, WAV-03                         |
| `20261005_server_input_bounds`              |                  3 | DBT-23, MAU-03, MAU-04                         |

## 3. Cross-references from the tier-A batches

These are the leads the tier-A readers left for other owners (console and app files read line by line). Finding identifiers are the batch's own (`F-TAn-NNN`); the findings are in the batch notes.

<!-- source: notes/tierA-A1.md -->

### Batch A1

- `src/context/AppContext.tsx:984-1020` (`placeOrder`): after `ordersApi.place` succeeds it clears the idempotency key, then re-fetches orders and the profile inside the same `try`. A failure in either re-fetch returns `success: false` with the cart still present, and a retry would use a fresh key and create a second order. Not reachable today because no component calls `placeOrder`, but it is a trap if the web checkout is ever re-enabled. Whoever owns AppContext should look.
- `src/context/AppContext.tsx:317-342` (`flushSettings`) pushes whatever patch accumulates through `admin.updateSettings`, a generic passthrough with no column allowlist; `loyalty_expiry_enabled`, `variant_closing_enabled`, `online_payment_enabled` and `admin_push_enabled` are all writable by any admin AAL2 session with a 600 ms debounce. The server records changes through `audit_admin_action` on app_settings, but the UI confirmation for the destructive expiry switch and the payment fields lives outside these files.
- UI that calls `pushAdmin.broadcast`, `orders.setStatus`, `importToApp`, `paymentGateway.adminVerify/testCheckout` and `integrations.upsert` owns the confirmation text. Broadcast is unrecallable and reaches every opted-in device; `import_lazywait_catalog` rewrites prices and visibility across the whole menu at once; the payment actions fall under the CLAUDE.md section 6 freeze. The confirmations were not read here.
- `integrations.upsert` replaces `public_config` wholesale (`on conflict … public_config = excluded.public_config`), so a caller that sends a partial object erases the other keys. Check the integration forms send the full object.
- `src/lib/banners.ts`, `productImages.ts`, `imageUploadBrowser.ts`: path and filename construction (`bannerStoragePath`, `productImageStoragePath`, `productImagePathFromUrl`) was not read; admin-only, but they decide what `storage.remove` is passed.
- `integration_sync_logs` is readable in full by any staff role, including accountant, through `integration_sync_logs_staff_read`; `latestWebhookVerification` selects one column but the table grant is table-wide. The POS push logs may carry order payloads. Whoever audits the sync functions should check what `request`/`response` hold.
- `supabase/functions/email-test-config` and `whatsapp-test-config` send to an arbitrary admin-supplied recipient or phone (fixed body); admin-only and the SMTP target is guarded, noted for the Edge Function reviewers.

<!-- source: notes/tierA-A2.md -->

### Batch A2

- `src/components/ops/BranchReferenceCard.tsx` (F-TA2-001): revealed credentials are held in state with no timeout. Whoever audits the ops UI should weigh this with the no-MFA carve-out in `src/lib/roles.ts:36-43`. The same point is raised in `notes/xref/DBM-13.md`.
- `src/lib/api.ts:1210,1273`: both upload paths use `prepareImageForUpload`; check the file-name sanitisers (`bannerStoragePath`, `productImageStoragePath`) separately.
- `src/components/admin/OperationsAlertsPanel.tsx:548`: the external-dispatch checkbox saves immediately with no confirm dialog. The caption states the real effect and the omission is a recorded decision, so it is noted only. The server-side direct-table route to this flag is covered in CLAUDE.md section 8.
- `supabase/migrations/20260923120000_branch_variant_availability.sql:262-330`: `set_variant_snooze` and `clear_variant_snooze` do not read `variant_closing_enabled`, so the flag hides the console control and not the API. This is already documented in CLAUDE.md section 8; listed so the Edge Function and customer-app audits do not assume the flag is a server gate.
- `compute_campaign_discount` (F-TA2-005): whoever audits `place_order` should confirm no campaign path takes a client-supplied subtotal.

<!-- source: notes/tierA-A3.md -->

### Batch A3

- Mobile sign-out has the same pattern (`apps/mobile/src/services/api.ts:93-95`, `apps/mobile/src/store/AuthProvider.tsx:149-157`): result ignored, UI cleared unconditionally. Whoever owns the mobile auth files should apply F-TA3-001 there; on a customer phone it matters less.
- Hosted Supabase Auth: can an AAL1 session that already holds a verified TOTP factor enrol another? This needs the dashboard or a test, not repo reading (F-TA3-004).
- `apps/mobile` `CheckoutScreen.placeOrder`: confirm a read failure after a committed `place_order` cannot be reported as a failed checkout with the key discarded (F-TA3-008).
- `SettingsPanel.tsx`: other debounced controls routed through `updateBrandSettings`/`updateLoyaltySettings` (pickup-only, points rate, enable) share F-TA3-002; the panel owner should review each for a confirm.
- Loyalty expiry: the project's own record says terms and notice must precede enabling; no server precondition exists (F-TA3-002).
- Menu CSV import publishes every row as active with no draft state and takes `image_url` unvalidated (`calculations.ts:422-446`, `MenuManagementPanel.tsx:303`); owner of that panel should confirm the preview step is mandatory.

<!-- source: notes/tierA-A4.md -->

### Batch A4

- `docs/OWNER_ACTIONS.md` section 61 and `MIGRATIONS.md` section 70: whether `20261018120000` is applied decides whether F-TAA4-001 is live. This needs a read-only live check by the area that owns migration state.
- `integration_sync_logs` staff-read policy (`20260707121300_payments_and_sync.sql:64-66`): its request and response columns are readable by accountants. Whoever audits payment tables should check what those columns hold (F-TAA4-014).
- `loyalty_multipliers.product_id/category_id ... on delete cascade`: deleting a product or an empty category silently deletes the campaigns scoped to it (it does not widen them). Relevant to the loyalty area.
- `src/lib/productImages.ts:69` `productImagePathFromUrl` is host-agnostic. Anything that calls `removeByUrl` with a data-controlled URL should be checked, for example the banner image removal path using `storage_path`.
- `apps/mobile/src/features/menu/BannerCarousel.tsx:123` builds a route from `action_value`. The mobile area should confirm the product route validates its id.
- The server-input-bounds migration (`20261005120000_server_input_bounds.sql`) was not checked for `legal_documents`, `homepage_banners` or `products` length caps. The DB area should confirm.

<!-- source: notes/tierA-A5.md -->

### Batch A5

- `payment-verify` (edge-function area): a missing/foreign session returns HTTP 404 with a message that the client reads as "transient". Whoever audits that function and `invokePaymentFn` error mapping should decide on a distinct, machine-readable not-found/terminal answer (links to F-TA5-001/002).
- `CheckoutScreen.tsx` owner: `retryFresh` is reachable only after a terminal outcome; an "error" dialog offers only resume. A user-facing way to discard an unresolvable pending session is missing.
- Payment freeze (CLAUDE.md section 6): F-TA5-001/002 live in payment-recovery client code. Any fix touches payment behaviour and needs an owner exception before work starts.
- Web export `/app`: the payment-return and dev routes are reachable as URLs there; the same link-driven writes apply on web (AsyncStorage maps to `localStorage`).
- Info for the WebView reviewer: `webviewPolicy.ts` allows any https host by design (3-D Secure issuer pages), and the app loads whatever https `checkoutUrl` the server returns without checking it is a Moyasar host. This relies on `payment-initiate` returning only the invoice URL.
- Cart persistence (`store/CartProvider.tsx`, `CART_KEY`) is also not user-scoped or cleared on sign-out (seen, not audited here) - for the store/state reviewer.

## 4. Package notes kept as written

Each section below is the full text of `notes/xref/<package>.md`, with its headings lowered two levels, in package order.

<!-- source: notes/xref/CFG-01.md -->

### CFG-01 cross-references

- **WAD-07 (`src/components/admin/ReportsPanel.tsx`)**: `tsc --strict` flags
  `ReportsPanel.tsx:147-149`, where the product report keys a map on
  `item.productId`, which can be null. Every line of a deleted product lands
  under the key `"null"` with the first such line's name. Confirm with a test
  (F-CFG-01-001).
- **WMO / mobile build packages (`apps/mobile/scripts/export-web.js:17-25`)**:
  the web export falls back to a hardcoded Production Supabase URL and
  publishable key when the variables are absent, so any web export run without
  `apps/mobile/.env.local` targets Production. `.env.example:62-67` documents
  this as intended. Whether a local or CI export can therefore write to
  Production belongs to that package.
- **WLB-08 (`src/lib/vercelConfig.test.ts:195-225`)**: the CSP hash test reads
  only the source `index.html`, not `legal.html` and not the built output
  (F-CFG-01-007).
- **WCO-05 (`src/legal/prerender.ts`)**: escapes every interpolated value
  (`escapeHtml`, `:69-75`); the plugin that calls it is in `vite.config.ts:33-89`
  and has no test of its own (F-CFG-01-008).
- **SCR / E2E (`e2e/serve-dist.mjs`)**: check whether the hermetic e2e server
  applies `vercel.json`'s headers, which is the only place an inline script in
  the Expo export's `dist/app/index.html` would be caught before production.
- **Audit plan itself**: `PLAN.md:45` and `:166` assume Prettier formats and
  checks `.md` files; `.prettierignore:19` excludes them, so the prescribed
  `npx prettier --write` does nothing on results Markdown (F-CFG-01-002).
- **`apps/mobile/src/app/`** ships `dev-fixture.tsx`, `dev-preview.tsx` and
  `dev-sentry.tsx` routes; `vercel.json:13` rewrites every `/app/*` path to the
  Expo shell, so whether those routes are reachable in the production web
  export belongs to the mobile route packages.

<!-- source: notes/xref/CIW-01.md -->

### Cross-references from CIW-01 (CI workflows)

#### For SCR (`scripts/check-workflow-pins.mjs`)

`change-control.yml:118-119` runs it as "Every action and downloaded tool is
pinned". It flags only `@latest` and `<input>: latest` (`:77`, `:80`). Probed
with `findViolations`: a version-less `npx --yes vercel deploy --prod`, a
service `image: postgis/postgis:16-3.4`, `version: 2.x` and `eas-version: ">=
25"` all return 0 violations; `uses: actions/checkout@v6` and `npx
vercel@latest` return 1 each. Recorded as F-CIW-01-003. SCR should judge the
checker itself.

#### For SCR (`scripts/format-check.mjs`, `scripts/docs-check-ownership.mjs`)

`design-system.yml:142` passes `FORMAT_BASE_REF=''` on push and dispatch, and
`docs.yml:101` passes `DOCS_BASE_REF=''` on push. Both workflows rely on each
script treating an empty base as "nothing changed" (`docs.yml:91-94` says so
for ownership). SCR should confirm what each script does with an empty value,
and that neither passes vacuously on a pull request whose base cannot be
resolved.

#### For SCR (`scripts/audit-web-high.mjs`, `scripts/audit-mobile-high.mjs`)

Both run in `production-gates.yml:145,154` and `dependency-audit-weekly.yml:63,68`
with no `npm ci` beforehand, so they must work from the lockfiles alone.

#### For EF packages (EFA, EFP, EFL, EFN)

- Ten imports in `supabase/functions` name `npm:@supabase/supabase-js@2`, a
  major range, and the tree has no `deno.lock` or `deno.json`. CI typechecks and
  tests with `--no-lock` (`production-gates.yml:113,121`), and a deploy bundles
  whatever 2.x is current at deploy time. Two import
  `https://deno.land/x/denomailer@1.6.0/mod.ts`.
- `jwt_flag` in `deploy-functions.yml:140-155` reads `verify_jwt` from
  `supabase/config.toml` per function; the per-function result is in
  `notes/edge-function-matrix/CIW-01.md`. Each EF package should confirm its
  function's in-handler auth matches its `verify_jwt` setting.
- `function-drift.yml` cannot produce a correct list (F-CIW-01-002), so no
  document should cite it as evidence of what is deployed.

#### For DOC / DOW (`docs/OWNER_ACTIONS.md`)

- `:710` says the repository is public; `deploy-functions.yml:81-84` says "free
  private plan". Not read live (F-CIW-01-004).
- `deploy-functions.yml:83` cites "docs/OWNER_ACTIONS.md §3.1"; §3 there is
  "Backup / PITR / restore capability" (`:66`).
- `CLAUDE.md` §6 still describes a payment freeze, while
  `docs/OWNER_ACTIONS.md:32` reads "Final payment-provider decision — DECIDED
  2026-11-11: Moyasar" and `deploy-functions.yml:29-38` describes the payment
  set as deployable after two migrations. GOV-03 and DOW should reconcile which
  is current.

#### For GOV-03 (`CLAUDE.md` §12)

The five job names the deploy gate waits for (`production-gates.yml:199-204`)
are the five contexts §12 lists as required, and the sixth intended context
`Documentation (generated + ownership)` is the job name at `docs.yml:44`. The
`design-system` context is the job id, since that job has no `name:`
(`design-system.yml:64`).

<!-- source: notes/xref/DBM-01.md -->

### Cross-references from DBM-01

- `confirm_order_payment`: effective body is 20261003120000 (section 7, line
  2170). Its only caller is `supabase/functions/_shared/moyasarVerify.ts:472`,
  which stamps `provider_ref` on its own attempt row first (`:455-470`). The
  package owning 20261003120000 should carry F-DBM-01-001 and F-DBM-01-002
  forward.
- `record_order_sync`: no caller; `supabase/functions/_shared/supabaseClient.ts:16-20`
  says so. Replacement is `record_lazywait_sync` (20260721130000).
- `adjust_loyalty_points(uuid, integer, text)` and `list_integration_settings()`:
  defined only here; called from `src/lib/api.ts:431` and `:456`.
- `validate_coupon`: effective body 20260920120000; callers in
  `apps/mobile/src/services/api.ts`, `apps/mobile/src/features/checkout/*`,
  `src/lib/api.ts`, `src/lib/couponsApi.ts`. F-DBM-01-012 (no throttling) is
  still true of the effective body.
- `place_order`: the three bodies here are superseded; effective 9-argument body
  last written by 20260924120000, EXECUTE `service_role` only in the clone.
- docs/MIGRATIONS.md row 10 (line 1663) claims later migrations carried the
  `loyalty_audit` edits to Production; this does not hold for
  `adjust_loyalty_points`, which no later file redefines (F-DBM-01-013). For
  Phase 7.

<!-- source: notes/xref/DBM-02.md -->

### Cross-references from DBM-02

For later packages. Each line is something DBM-02 could not settle alone.

- **Order-number width (F-DBM-02-001).** `set_order_number` (effective
  `20261006120000`) still pads to six digits with truncation. Packages reading
  `place_order` (latest `20260924120000`), `place_customer_order` (latest
  `20261005120000`) and `insert_order_from_snapshot` (latest `20260921120000`)
  should confirm the `unique_violation` handling stated there. X03 should trace
  what the Moyasar finalize path does when `insert_order_from_snapshot` raises
  after a capture.
- **Abuse limits count committed orders only.** `place_customer_order`
  (`20261005120000`) limits open and hourly orders; refused calls that reach the
  insert still draw `order_number_seq` values (measured: 3 refused calls, +3).
- **`confirm_order_payment` (effective `20261003120000`).** The `failed` record
  before the raise is always rolled back (F-DBM-02-002). It does not check
  `payment_method` or order status itself; X03 should confirm the callers in
  `supabase/functions/_shared/moyasarVerify.ts` and any cancelled-order trigger
  cover this.
- **`import_lazywait_catalog` (effective `20260826080000`).** No server-side
  guard against an empty item cache (F-DBM-02-003); the console guard is
  `src/components/admin/LazywaitCatalogMapping.tsx:236` (`items.length === 0`).
- **`set_lazywait_initial_sync` (effective `20260827120000`).** A NULL
  `payment_method` is queued to the POS (F-DBM-02-006). Whoever reads the
  snapshot path should note whether any caller can pass NULL.
- **`integration_sync_logs`.** No retention sweep found:
  `grep -ln "delete from public.integration_sync_logs" supabase/migrations/*.sql`
  returned nothing, while the same shape finds the known positive
  `delete from public.otp_challenges` in `20260715120000_account_deletion.sql`.
  The current worker logs only counts and refs, not customer fields
  (`supabase/functions/lazywait-sync/index.ts:562-568`).
- **Trigger-function ACLs.** On the chain clone `set_updated_at()` and
  `set_order_number()` keep EXECUTE for PUBLIC, anon and authenticated; a direct
  call fails because they are trigger functions. `20260714130000` revoked only
  the three functions it names.
- **`lazywait_mapping_status`** is effective from this package and gated on
  `is_staff()`; X01 should confirm what `is_staff()` covers today (branch
  operators, call centre).

<!-- source: notes/xref/DBM-03.md -->

### Cross-references from DBM-03

- **OTP verify race (F-DBM-03-001).** EFA package for `whatsapp-verify-otp`
  should confirm the read-compare-increment order at `index.ts:40-55` and
  whether any other function calls `otp_consume` / `otp_increment_attempt`
  (grep found only this one). `account-delete-request` uses `getOtpPepper` and
  `sendOtpViaWhatsApp`; check how it verifies its code.
- **`mark_phone_verified` now claims comp membership** (effective
  `20260827100000`). Any new caller that verifies a number not already on
  `auth.users.phone` turns F-DBM-03-001 into a money-path issue.
- **Trigger function ACLs.** `handle_new_user()` still grants EXECUTE to anon
  and authenticated on the clone (default ACL). Harmless (trigger functions
  cannot be called directly); DBM-04 (`20260714130000`) should say whether it
  was deliberately left out of the hardening.
- **Harness stub.** `public.jwt_has_aal2()` is `select true` in the chain
  template, so no local test can tell an AAL1 admin from an AAL2 one. SQH-01
  should record this as a difference from Supabase.
- **`whatsapp_message_logs` retention (F-DBM-03-007).** DOC packages should
  compare with the privacy policy's retention text; X07/X-privacy should
  decide the period.
- **Zone columns unused.** `branch_delivery_zones.delivery_fee`, `min_order`,
  `estimated_delivery_minutes` are read by no migration; the console type
  `src/lib/api.ts:49` carries `estimated_delivery_minutes` (branch-level).
  WAD packages: check whether the console writes the per-zone columns.
- **Banner bucket (F-DBM-03-005).** Possible orphaned images from before
  `20261005120000`; a read-only live listing would settle it (Phase 7).
- **Legal documents (F-DBM-03-004, F-DBM-03-006).** `requires_acceptance` has
  no customer reader; MCO/MLB packages should confirm. No version history
  table exists anywhere in the chain.
- **Delivery-zone coordinates** come from the customer-writable
  `addresses.latitude/longitude` (clone: authenticated has INSERT/UPDATE on
  both; no range CHECK). The check validates the stored pin, which is also the
  delivery point; X04 should confirm the POS and driver use the same pin.

<!-- source: notes/xref/DBM-04.md -->

### Cross-references from DBM-04

- `finalize_checkout_session` (20260712170000:313) is the **effective** Moyasar
  finalize; called once from `supabase/functions/_shared/moyasarVerify.ts:392`.
  Any package auditing Moyasar verification should read it as current code,
  not Tap history. The fake in `supabase/functions/_shared/__fixtures__/paymentFakes.ts:691`
  claims to mirror it, "row picker included (20260712170000)"; parity of that
  fake is for EFP packages to check.
- `payment_records.checkout_session_id` cascades from `checkout_sessions`
  (20260712160000:84-85). Effective `anonymize_account_data`
  (20260919120000) deletes all of a customer's sessions, so their paid records
  go too (F-DBM-04-001). X02, X03 and the account-deletion state machine
  should pick this up; `open_order_refund_record` reads the charge reference
  from those records.
- The loyalty clamp in `insert_order_from_snapshot` (F-DBM-04-002) survives
  into 20260921120000. Effective `place_order` does not count points reserved
  by open sessions; effective `begin_session_attempt` (20261003120000) counts
  only other sessions. X02 should treat the pair as one defect.
- `account-delete-process/index.ts:109-116` blocks only on
  `checkout_sessions.status = 'pending_payment'`; `finalize_checkout_session`
  and `payment-initiate/index.ts:407-415` treat `expired` as still payable
  (F-DBM-04-003).
- `enforce_account_deletion_lock` exempts `payment_status = 'paid'` inserts;
  effective `place_order` inserts comped orders as `paid` (F-DBM-04-004).
  Owner of `place_order` comp code: 20260826100000 onward.
- `begin_session_attempt` (effective, 20261003120000) repeats the
  update-then-raise pattern of `tap_begin_session_attempt` (F-DBM-04-009).
- `deactivate_push_device` fixed by 20260919120000; `push_devices_select_own`
  role scoping and the TRUNCATE revokes on `push_devices`/`notification_log`
  are in 20260929120000, which CLAUDE.md §8 lists as unapplied.
- `verify_account_deletion_process_secret` relies on the caller rejecting an
  empty `x-process-secret` header (`account-delete-process/index.ts:45-46`).

<!-- source: notes/xref/DBM-05.md -->

### Cross-references: DBM-05

For later packages. Each line is something read in this package that another
package has to confirm or rely on.

- `pos_sync_status_matches` (20260721120000:839) is the effective predicate;
  `pos_failed` matches only `blocked`/`dead_letter`. With
  20260813143000's `normalize_manual_pos_sync_notification` a non-final
  failure's event is superseded (F-DBM-05-001). The DBM package holding
  20260813143000 and the EFL/push-dispatch packages should check the same
  path from their side.
- `reap_stale_lazywait_syncs` (20260721120000:467) is the effective reaper and
  is called only by `supabase/functions/lazywait-sync/index.ts:147` with
  `STALE_SYNC_TIMEOUT_MINUTES` / `MAX_POS_ATTEMPTS`. Its sweep includes
  cancelled orders (F-DBM-05-003); the only guard is
  `supabase/functions/push-dispatch/index.ts:610-615`, which needs its deploy
  state checked in the live phase.
- `record_lazywait_sync` effective at 20260721130000:22; called from
  lazywait-sync with the patches at index.ts:446-713. The request and response
  JSON the worker passes are stored in `integration_sync_logs` unchanged by the
  function; whether they carry customer personal data is for the EFL package.
- `claim_pos_sync_notification` leaves a row `processing` with no lease expiry
  if the dispatcher dies after the claim; push-dispatch package to check
  whether anything ever releases it.
- `invoke_lazywait_sync_processor` reads
  `integration_settings.secret_config->>'sync_trigger_secret'` and sends it to
  `lazywait-sync` as `x-sync-secret`; the worker side of that comparison is in
  the EFL package. `invoke_account_deletion_processor` sends Vault
  `account_deletion_process_secret` as `x-process-secret` to
  `account-delete-scheduler`, verified by
  `verify_account_deletion_process_secret` (DBM-04's runtime file).
- `lazywait_requeue_eligibility` is mirrored by `src/lib/lazywaitRequeue.ts`
  (console); the effective SQL is 20260827120000:107 (7 arguments), not this
  package's 6-argument version.
- `pos_next_attempt_at` (immutable, calls `now()`) disagrees by one slot with
  `computePosNextAttempt` in `supabase/functions/_shared/lazywait.ts:363`
  (F-DBM-05-002); harmless while 20260813143000 nulls the schedule.
- `lazywait_sync_scheduler_test.sql` is quarantined in
  `.github/sql-ci/known-failing.txt` (fails at its line 280); SQH/DBT packages.

<!-- source: notes/xref/DBM-06.md -->

### Cross-references from DBM-06

- `lazywait_sync_health_summary()` (20260721150000) is the only definition and
  is called dynamically by every `operations_health_snapshot_internal`
  version, effective `20261016120000_refund_retry_backoff.sql:1292-1293`, which
  passes `overall_state` through unchanged as the `lazywait` card. Its
  zero-grace `due_without_success_since` rule makes that card `degraded` for
  about a minute after every new order (F-DBM-06-004). Packages auditing the
  operations alerts (`operations_alerts_derive*`) should judge the warning
  noise there.
- `order_integrity_watchdog()` effective body is `20261016120000`; packages
  auditing that file should know R3-R6, R8-R11 and steps (b)-(d) are carried
  verbatim from 20260721170000, including F-DBM-06-001 (step (a) overwrites
  `safe_details`), F-DBM-06-003 (R4 currency) and F-DBM-06-007 (reference
  fingerprints).
- The five staff/admin RPCs are still defined only in 20260721170000. The
  console calls them from `src/lib/api.ts:1440-1468`; the acknowledge button
  sends no note (`src/components/admin/OrderIntegrityPanel.tsx:78`). The web
  console packages should check that the panel never offers a note field that
  would be lost.
- `order_integrity_config` has no write path other than direct service-role
  SQL (F-DBM-06-005). Any document telling an operator to add an exclusion
  should be checked for whether it records who did it.
- `order_integrity_alert_outbox` has no consumer anywhere (F-DBM-06-006).
- Tests that exercise this package: `supabase/tests/order_integrity_watchdog_test.sql`
  (effective watchdog and the five RPCs), `supabase/tests/order_integrity_stranded_health_test.sql`,
  `supabase/tests/lazywait_sync_health_summary_test.sql`. Both main suites
  passed in the recorded run (`results/dynamic/sql-ci-run.log`; only
  `server_input_bounds_test.sql` failed there, not this package's).

<!-- source: notes/xref/DBM-07.md -->

### Cross-references: DBM-07

- `operations_health_summary()` from 20260722100000 is superseded by
  20260723090000:808; the effective health logic is
  `operations_health_snapshot_internal()` (last defined in 20261016120000).
  That body still carries this file's cron snapshot (:175-283),
  account-deletion block (:286-346), push, email and OTP blocks and the
  attention builder. F-DBM-07-001 (order-integrity count uses `greatest`),
  F-DBM-07-002 (account-deletion fault counted twice) and F-DBM-07-003 (stale
  `whatsappSend.ts:71,62` citation) are effective there; the package holding
  20261016120000 should not re-raise them as new.
- The 4-arg `operations_health_overall_state` is still installed and unused
  (F-DBM-07-005); the 5-arg overload from 20260807150000 is the one called.
- The per-job `cron.job_run_details` laterals introduced here are the scans
  20261001120000 measured and mitigated by pruning (F-DBM-07-006). The package
  for 20261001120000 should confirm its prune keeps the newest success and
  newest terminal run per job, which these laterals depend on.
- Client: `src/lib/operationsHealthApi.ts` calls `operations_health_summary`;
  `src/components/admin/OperationsHealthPanel.tsx:194` renders
  `attention[].count` as "Count".

<!-- source: notes/xref/DBM-09.md -->

### Cross-references: DBM-09

- `operations_health_snapshot_internal()` from this package is superseded;
  last defined in `20261016120000_refund_retry_backoff.sql`. Its per-cadence
  job rule (15 and 130 minutes) survives there. Auditors of the later
  definitions: F-DBM-09-001 (pg_cron status only, never `operations_alert_runs`)
  and F-DBM-09-005 (join on `jobname` only) apply to the effective body.
- `operations_alerts_derive(jsonb, jsonb)` from this package is superseded;
  last defined in `20260914120000_platform_rollup_suppression.sql`. The per-job
  block (severity follows `critical`) now lives in
  `operations_alerts_derive_pre_stranded`, last defined in
  `20260925120000_health_card_variant_coverage.sql`. F-DBM-09-002 applies there.
- `operations_alerts_evaluate()` (20260723090000:1544) and
  `operations_digest_generate()` (effective 20260903120000:268) trap all errors
  and return a `failed` JSON; pg_cron then logs `succeeded`. Whoever audits
  those packages: this is the callee half of F-DBM-09-001.
- The activation file's guard on `operations_alert_outbox_v1_dormancy` makes a
  replay fail after `20260903120000:166` drops the constraint (F-DBM-09-003).
- The two cron jobs this package schedules are never rescheduled by a later
  migration. `20261001120000_prune_operational_run_history.sql:130` later prunes
  `cron.job_run_details`, which this package's snapshot scans three times per
  allowlisted job on every evaluation; before that prune existed the table had
  no retention in the chain.
- Paired suites: `supabase/tests/operations_automation_cron_health_test.sql`
  (439 lines) and `supabase/tests/operations_alerts_activation_test.sql`
  (261 lines). Both pass on a chain clone; neither is in
  `.github/sql-ci/known-failing.txt`. The cron health suite seeds only
  `cron.job_run_details` (line 33), so the F-DBM-09-001 case is untested.

<!-- source: notes/xref/DBM-10.md -->

### Cross-references from DBM-10

- `order_refunds_idem_uq` plus the deterministic key `refund_<order id hex>`
  means a second refund row for one order can never be inserted. Any package
  reviewing a manual or automatic refund retry (20261016120000,
  20261018120000, `supabase/functions/payment-refund`) should check it edits
  the existing ledger row rather than expecting the order-side
  `failed -> pending` transition to open one (F-DBM-10-002).
- `order_refund_due` (20260724120000:462) has one caller, the effective
  `set_order_refund_enrollment` in 20261018120000; `supabase/functions/payment-refund/index.ts`
  names it in text.
- `customer_pos_resend_eligibility` is dead; the live rule is
  `customer_manual_pos_resend_eligibility` (20260813143000). Only
  `supabase/tests/order_confirmation_state_machine_test.sql` still calls the
  old one.
- `admin_list_orders(integer)` has no caller (src/lib/api.ts:897,
  src/context/consoleLoadWiring.test.ts:81) but is still granted.
- The customer column grant on `orders` (20260724200000:59-69) is extended by
  20260821170000:80 (`notes`) and 20260922120000 (`is_comped`,
  `comp_discount_amount`); packages for those files own the added columns.
- `place_customer_order` here is a pass-through; the effective body is 20261012120000. Its projection must stay in step with the column grant.
- Apply order in Production differs from filename order for this package
  (docs/MIGRATIONS.md:1704-1710: 130000, 190000, 120000, 200000, 170000,
  180000). The six files are independent of each other, so this changed
  nothing.
- `supabase_realtime` publication changes (20260724200000:409-425) cannot be
  seen on the local harness; a live catalog read is needed to confirm
  `orders` is out and `order_change_events` is in.

<!-- source: notes/xref/DBM-12.md -->

### Cross-references: DBM-12

- `operations_health_snapshot_internal`: the order-flow block written here
  (`where c > 0` baseline) is carried verbatim into the effective
  20261016120000:1886-1911. Any package auditing 20260820150000, 20260820160000,
  20260925120000, 20261003120000, 20261013120000 or 20261016120000 inherits
  F-DBM-12-001 and the email-card half of F-DBM-12-004.
- `operations_alerts_derive`: the `order_flow:health` arm (20260807170000:243-259)
  survives into 20260914120000. The platform-rollup duplication (F-DBM-12-005)
  is fixed there.
- `operations_alerts_render_event`: the payment label `Payment / Tap` here is
  `Payment / Moyasar` in the effective 20261003120000.
- `operations_health_overall_state(text,text,text,text)` (20260722100000:18):
  no effective caller; only `supabase/tests/operations_health_center_test.sql`
  uses it (F-DBM-12-006).
- `admin_set_order_status`: the transition table (20260810100000:58-66) is
  unchanged in the effective 20260918120000:601. Its client mirror is
  `src/context/AppContext.tsx:256-262`. Neither is order-type aware
  (F-DBM-12-003). `push-dispatch/index.ts:99-101` sends the delivery copy for
  `out_for_delivery` without a type check. That should be confirmed in the
  EFP or push package.
- `order_integrity_health_summary` (effective here): the "no exit for a
  delivered and blocked order" half of F-DBM-12-002 needs the console's order
  and POS actions checked (src/components/admin) and every `public` function
  that writes `lazywait_sync_state` enumerated (X04).

<!-- source: notes/xref/DBM-13.md -->

### Cross-references from DBM-13

- **Harness stubs hide the MFA gate.** `.github/sql-ci/harness.sql` replaces
  `public.jwt_has_aal2()` with `select true` and `public.current_app_role()`
  with a `test.*` override. Any package that probes `is_admin()` / `is_staff()`
  on a template clone must restore both migration bodies first
  (`20260810142000:23-30`, `20260707120100:27-32`), or every "admin at aal1
  is refused" probe passes for the wrong reason. Suites that do restore the
  helper: `advisor_fixes_test.sql:120-122` and six others (F-DBM-13-006).
- **Modifier rule, card path.** `compute_order_snapshot` (money path, DBM
  package that owns its effective definition) has no group cardinality or
  duplicate check; `assert_order_item_modifier_contract` covers cash only
  (F-DBM-13-001). X02/X03 should treat this as a card-path pricing input gap.
- **Non-MFA predicates.** `is_branch_operator` and `is_call_center` gate six
  SELECT policies and fourteen functions on the final chain, including
  `branch_reference_reveal` (20260917120000). Whoever audits that file should
  weigh the credential reveal against the no-MFA carve-out argued in
  `20260820100500:14-26` (F-DBM-13-004).
- **Availability note setting.** `emit_branch_availability_event` reads
  `current_setting('sma.availability_note', true)`. Every setter found
  (`20260820110500:82,96`, `20260820140000:226,238`, `20260923120000:309,321`)
  uses `set_config(…, true)`, transaction-local, and clears it after the write.
  A setter with `false` would leak a note into later writes on a pooled
  connection; none exists.
- **Unaudited DELETE on availability.** `branch_product_availability_admin_write`
  is `for all`, so an aal2 admin can DELETE a closed row without an event
  (F-DBM-13-003). The same check applies to `branch_modifier_availability` and
  `branch_variant_availability` in DBM-14 and later packages.
- **Stranded predicate.** `orders_stranded_sync_health_idx` (20260810113500:20)
  must match the WHERE of `order_integrity_health_summary`; it does on the
  final chain (20260810113000). A later change to that WHERE needs the index
  changed with it.
- **Stranded alert replacement** is carried into
  `20260914120000_platform_rollup_suppression.sql:273` (F-DBM-13-007).
- **Order notes reach the POS.** `supabase/functions/lazywait-sync/index.ts:340`
  sends `orders.notes` as `order_details`, with a comp label prefixed
  (`_shared/lazywait.ts:934`). The 280-character bound
  (`20260819120000`) is therefore a POS input bound, plus the prefix
  (F-DBM-13-009). EFL packages should check the combined length.
- **Superseded resend and claims** (`20260813143000:10,37,136`) are replaced by
  `20261012120000_cancelled_orders_guard.sql`; ledger row 117 records it
  applied 2026-11-14 (not verified live).
- **Trigger functions with client EXECUTE**: `normalize_known_pos_failure_for_manual_resend`,
  `enforce_customer_manual_resend_limit`, `normalize_manual_pos_sync_notification`
  (F-DBM-13-010). Harmless; for the advisor sweep.

<!-- source: notes/xref/DBM-14.md -->

### Cross-references: DBM-14

- `compute_order_snapshot` (effective `20260924120000:655`) has no
  `branch_modifier_availability` check in its modifier loop (lines 857-871),
  and its product guard (line 775) has no lazy-expiry clause. `place_order`
  has both. Relevant to X02 (money path) and to whoever audits 20260924120000
  (F-DBM-14-002).
- `docs/ARCHITECTURE.md:338-340` says `begin_checkout_session` and
  `compute_order_snapshot` "never needed to be" touched because `is_available`
  stays authoritative. For options that is untrue; the claim belongs with the
  docs package that owns ARCHITECTURE.md.
- `is_call_center()` and `is_branch_operator()` (effective
  `20260820100500_ops_branch_scoping.sql`) do not require AAL2, unlike
  `is_admin()`. Every delivery and availability RPC in this package rests on
  them (F-DBM-14-008).
- The ops console (`src/components/ops/branchConsole.ts:92`, `:355-375`) lists
  untimed closures and offers a bulk reopen; whether it offers snooze or reopen
  on an untimed row is for the console package to settle (F-DBM-14-001).
- `20260928120000:402-404` enqueues an admin push for every
  `branch_delivery_events` row with action `delivery_paused`, which includes a
  timer change (rewindow) and any non-JWT write recorded as `automatic`.
- Structural wiring checks `supabase/tests/branch_availability_snooze_test.sql:394-403`
  and `supabase/tests/branch_delivery_control_test.sql:404-417` are
  satisfiable by comments and by sibling clauses (F-DBM-14-006); the SQL-suite
  package should weigh them as non-evidence.
- `20260929120000_db_advisor_hardening` carries the TRUNCATE revoke for
  `branch_modifier_availability` and is, per CLAUDE.md §8 as of 2026-11-11,
  unapplied (F-DBM-14-003). X01 should read live `relacl` for it.

<!-- source: notes/xref/DBM-15.md -->

### Cross-references: DBM-15

- `operations_health_snapshot_internal` allowlist (`20260820150000:196-204`) is
  still six jobs in the effective body `20261016120000`. Not observed:
  `payment-refund-worker` (`20260729090000:274`), `operations-alert-dispatch`
  (`20260903130000:233`), `loyalty-expiry` (`20260909120000:307`),
  `otp-retention-sweep` (`20260911120000:105`), `admin-push-dispatch`
  (`20260928120000:771`), `operational-history-prune` (`20261001120000:214`).
  F-DBM-15-001. Packages owning those files and the refunds and monitoring
  cross audits should pick this up.
- For the refund cross audit: a pending refund with `attempt_count = 0` raises no
  `REFUND_STUCK` (`20261016120000:972-973,995`), and the refund invoker's
  fail-closed preflight returns without calling the worker while pg_cron records
  success (comment on `invoke_payment_refund_processor`, `20261003120000`). A dead
  or preflight-blocked refund worker therefore appears to have no signal anywhere
  in the health snapshot. Not verified against console views outside it.
- `src/components/admin/view/health/healthView.ts:143-150` labels
  `OPERATIONS_AUTOMATION_JOBS_*` as "alerts evaluator / daily digest", but the
  rollup also carries the sweeper since this file (F-DBM-15-003). The console
  package should note it.
- The exception-path fallback job array is a second copy of the allowlist with no
  suite coverage (F-DBM-15-004). Every later redefinition repeats it.
- The rollback footer `20260820150000:998-1003` is missing from the
  `docs/MIGRATIONS.md:3828-3845` "Do not follow it" warning (F-DBM-15-005).

<!-- source: notes/xref/DBM-16.md -->

### Cross-references: DBM-16

- The `branch_availability` card's ledger test ignores `safe_error_code`, so
  the sweeper's benign `overlap_skipped` row raises `sweep_failing`
  (F-DBM-16-002). Whoever audits the effective snapshot
  (`20261016120000_refund_retry_backoff.sql:2006`) and the effective sweeper
  (`20260923120000_branch_variant_availability.sql:399`) should carry it.
- Untimed delivery pauses and area disables are not in `untimed_closures` and
  are counted in `paused_branches`/`disabled_areas` (F-DBM-16-003); still so at
  `20261016120000:1959` and `:2160`.
- The console card `src/components/admin/view/health/HealthSystemCard.tsx:177-182`
  renders closed items, sizes, options and overdue restores only, not
  `paused_branches`, `disabled_areas` or `untimed_closures`. For the console
  package.
- The alert arm's evidence lacks `disabled_areas`, still so in the effective
  arm `20260925120000_health_card_variant_coverage.sql:1450-1458`
  (F-DBM-16-006).
- Comments "(evaluator + digest)" for the automation rollup are stale in the
  effective snapshot too (`20261016120000:1180`, `:2247`) (F-DBM-16-004).

<!-- source: notes/xref/DBM-17.md -->

### Cross-references from DBM-17

- X02 / X03: item notes are bounded only by a trigger on `order_items`, so on
  the card path an over-long note is refused after capture
  (F-DBM-17-001). Any review of `compute_order_snapshot`,
  `begin_checkout_session` or `finalize_checkout_session` should check every
  insert-time constraint on `orders`, `order_items` and
  `order_item_modifiers` against what the snapshot path validates before
  payment; the order note is guarded (`trg_checkout_sessions_note_length`),
  the item note is not.
- EFL (lazywait-sync): `supabase/functions/_shared/lazywait.ts:441` now sends
  `order_items.note` to the POS as the item's `details`; the comment at
  `20260821170000:755-771` says it does not. Item notes carry control and bidi
  characters unfiltered (F-DBM-17-011).
- DBM-19 (`20260826080000`): the effective `import_lazywait_catalog` repeats
  F-DBM-17-002 to F-DBM-17-005; each was reproduced on it.
- EFP: the only callers of `begin_payment_attempt` and `begin_session_attempt`
  pass `p_provider: 'moyasar'` and a resolved mode
  (`supabase/functions/payment-initiate/index.ts:443-444`, `:523-524`).
- DBT: `supabase/tests/order_item_notes_test.sql` asserts textual presence of
  the note in three bodies and the trigger on direct writes; it has no case on
  the session path.

<!-- source: notes/xref/DBM-18.md -->

### Cross-references: DBM-18

- `public.place_order` is not callable by customers. Clone ACL is service_role
  and owner; the customer entry point is `public.place_customer_order`
  (authenticated), which adds phone verification, open-order and hourly
  limits, a 50-per-line cap, an advisory lock per customer, and refuses an
  online result. Packages auditing `place_customer_order` should know that
  `place_order` can return an all-null row (F-DBM-18-003) and the wrapper
  passes it through as `id: null`.
- `public.compute_order_snapshot` has two callers in the effective catalog:
  `begin_checkout_session` (authenticated, refuses when
  `online_payment_enabled` is false, then merges `notes` into the snapshot
  itself, so the snapshot's missing `notes` key is not a defect) and
  `preview_loyalty_points`. The app calls `begin_checkout_session` from
  `apps/mobile/src/services/api.ts:442`.
- `public.insert_order_from_snapshot` is called by `begin_checkout_session`
  (zero-total branch) and `finalize_checkout_session`. Neither re-checks
  availability or the loyalty balance before calling it. The only balance
  check on the card path is `begin_session_attempt`
  (20261003120000_moyasar_only_payments.sql:273-287), run once when the charge
  is opened. For X02/X03 (money and payments): F-DBM-18-001.
- Option availability (`branch_modifier_availability`) is enforced only by
  `place_order`; the online path's gap was opened on purpose by
  20260820140500:26-32 "until that freeze lifts". For whoever audits
  20260924120000 and the payments cross audit: F-DBM-18-002.
- `admin_set_order_status` (effective 20260918120000:601) restores
  `orders.loyalty_points_redeemed` on cancellation without checking a matching
  `redeem` ledger row exists; that is the second half of F-DBM-18-001.
- Client tie-break: `cheapestVariant` in
  `apps/mobile/src/features/cart/cartSchema.ts:26-32` keeps the first of equal
  prices in the order `product_variants` is fetched, which is
  `order('sort_order')` only (`apps/mobile/src/services/api.ts:136-139`). The
  server breaks ties by `sort_order, id`. They can differ only for two active
  tiers with equal price and equal `sort_order`, and the server fallback is
  reached only by clients that send no `variant_id`, which never run
  `cheapestVariant`. Not recorded as a finding.
- `products.price` as "the cheapest tier" (comment at 20260826050000:216-219)
  holds for the importer, which sets it from the minimum visible tier
  (`import_lazywait_catalog`, stored body lines 201-219). Nothing re-derives it
  when an admin edits `product_variants` directly (policy
  `product_variants_admin_write`, no trigger on the table that touches
  `products`). Relevant to whoever audits the admin catalog editor.

<!-- source: notes/xref/DBM-19.md -->

### Cross-references: DBM-19

- `import_lazywait_catalog()` is called from the staff console
  (`src/lib/api.ts:761`, `supabase.rpc('import_lazywait_catalog')`), gated by
  `is_admin()` at 20260826080000:334. Its TypeScript result type
  `LazywaitImportResult` (`src/lib/api.ts:289-293`) declares only
  `categories`, `products` and `branches`; the function also returns
  `variants` and, since this package, `addons`. For whoever audits the console
  catalog screen: the add-on counts, including `missing_from_cache`, are not
  typed and may not be shown.
- The importer reads the cache written by `supabase/functions/lazywait-catalog/index.ts:64-107`.
  That function prunes an entity's rows only after a non-empty successful
  pull of that entity (:101-106), so an empty or failed endpoint leaves the
  previous rows; the importer's own item-less guard (20260826080000:246) is a
  second line. The parser (`supabase/functions/_shared/lazywaitCatalog.ts:297`)
  stores `active` and `show_online` for every entity, groups included, which
  is what F-DBM-19-002 relies on. `pickStr` trims (`lazywaitCatalog.ts:72`), so
  the importer's untrimmed `p->>'price_id'` comparison at 20260826080000:549
  (stored value is trimmed at :446) cannot misfire on data from this parser;
  with a padded id written by hand it deactivates the tier and its product on
  every import (measured on the clone).
- `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot` as
  written here carry F-DBM-18-001, -002 and -003 unchanged; the effective
  definitions are in 20260924120000 and 20260921120000 (F-DBM-19-004).
- The comp columns' missing grant (F-DBM-19-001) was fixed by
  20260922120000; that file's header (:14) and `docs/MIGRATIONS.md:1752` say
  `20260826100000_comp_order_totals.sql` added the columns, but they are added
  by `20260826090000_comp_members.sql:125-129`.
- Comp refund interaction for X03: a comped order is `paid` with total 0 and
  no payment record; both refund enrolment paths exclude it on `total > 0`
  (20260724120000 `order_refund_due`; 20261018120000:211).
- `admin_set_comp_member` writes `comp_members` through SECURITY DEFINER; the
  table has no client write grant and no write policy, but `service_role`
  holds full privileges, so the admin gate is a convention against anyone
  holding the service key (§3.2).

<!-- source: notes/xref/DBM-20.md -->

### Cross-references: DBM-20

- `begin_checkout_session` is called from `apps/mobile/src/services/api.ts:442`
  and `src/lib/api.ts:892`, both with `p_idempotency_key` taken from the cart.
  The mobile cart key (`apps/mobile/src/store/CartProvider.tsx:31`, rotated at
  :52-57) is shared with `place_order`'s cash path and does not rotate on a
  change of order type, branch, coupon or points (F-DBM-20-001).
- `lazywait_requeue_eligibility` is mirrored by `src/lib/lazywaitRequeue.ts`
  (`lazywaitRequeueEligibility`), with the same branch order including the
  `delivery_schema_unconfirmed` refusal; the mirror is tested in
  `src/lib/lazywaitRequeue.test.ts:93`.
- `admin_set_comp_member` is called by named arguments from
  `src/lib/compMembersApi.ts:106-111` (`p_user_id`, `p_phone`, `p_active`,
  `p_reason`), so the signature change at 20260827100000:277-283 resolves.
- `reorder_categories` and `reorder_products` are called from
  `src/lib/api.ts:1249` and `:1258`.
- The `product-images` bucket is written by `src/lib/api.ts:1269-1283` with
  `upsert: false`, so the missing SELECT policy did not affect uploads, only
  deletes (F-DBM-20-004).
- For later packages: `confirm_order_payment` (20261003120000:2170) and
  `requeue_lazywait_order` (20261015120000:253) should be checked for a
  cancelled-order refusal; the bodies defined in this package had none
  (F-DBM-20-005).
- For later packages: `handle_new_user` (20261005120000:231) must still call
  `claim_comp_membership` (it does, line 260), and `anonymize_account_data`
  (20260919120000:27) carries the comp deletes and the misleading
  `auth.users.phone` comment (F-DBM-20-002).
- `handle_new_user` remains EXECUTE-able by `anon` and `authenticated` on the
  full chain, measured on the clone. It is a trigger function, so a direct call
  raises; recorded for the access cross-audit, with no finding raised here.

<!-- source: notes/xref/DBM-21.md -->

### Cross-references: DBM-21

- `public.order_integrity_watchdog` defined in 20260831120000 is superseded by
  20261013120000_payment_refund_visibility.sql and then by
  20261016120000_refund_retry_backoff.sql (effective). Those packages should check
  that R12/R13 are carried forward unchanged, and that F-DBM-21-004 (status
  `delivered` not excluded) still holds in the effective body. It did on the
  local chain.
- `public.customer_order_state` (20260828090000) is effective. It is called by
  `request_customer_pos_resend` (20260813143000:159,181) and by the cancelled-order
  guard (20261012120000:199,213,235). TypeScript mirror:
  `apps/mobile/src/features/orders/orderConfirmation.ts:68-125`; parity tripwire:
  `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts`.
- `otp_reserve_send` / `otp_release_send` are called by
  `supabase/functions/auth-send-sms-whatsapp/index.ts:117,150`. `otp_begin_send` is
  called by `supabase/functions/_shared/whatsappSend.ts:150` (through
  `sendOtpViaWhatsApp`, used by `whatsapp-send-otp` and `account-delete-request`).
  For the EFA/EFN packages: the hook treats a missing row as allowed
  (`if (gate && gate.allowed === false)`, index.ts:138), which is safe only
  because the RPC always returns exactly one row.
- `otp_send_reservations` is swept by `purge_expired_otp_records`
  (20260911120000:86).
- docs/MIGRATIONS.md row 75's skel value does not reproduce (F-DBM-21-001), for
  the DMG packages.
- docs/WHATSAPP_LOGIN.md:339-344 does not state the cross-number residual of the
  OTP limiter (F-DBM-21-003), for the DOC packages.

<!-- source: notes/xref/DBM-22.md -->

### Cross-references: DBM-22

- `operations_alerts_outbox_for_event` (20260903120000) is superseded by
  20260913120000_alert_recovery_email_pairing.sql (DBM-24), which adds the
  recovery pairing rule. That package should check that the email gate here
  (flag, language, severity floor, recovery switch) is carried forward.
- `claim_operations_alert_emails`, `finalize_operations_alert_email`,
  `release_operations_alert_email` and `operations_alerts_dispatch_recipients`
  are called by supabase/functions/operations-alert-dispatch/index.ts:208, 220,
  247, 266, 277. The function calls `release` for every claimed row when the
  SMTP connection cannot open (:242-252), which is what strands rows at the cap
  (F-DBM-22-002). EF package: check that it never calls `release` after a send
  started.
- 20260913120000 reads the claim's default `p_max_attempts` (5) out of
  `pg_get_function_arguments` (CLAUDE.md §8, row 87). Any fix to F-DBM-22-002
  that changes the cap must keep that assertion in step.
- `verify_operations_alert_dispatch_signature` is called by
  operations-alert-dispatch/index.ts:142; an RPC error becomes HTTP 500 (:147),
  which is how F-DBM-22-004 surfaces.
- `compute_order_snapshot` (effective in 20260924120000) is called by
  `begin_checkout_session` and `preview_loyalty_points` (measured on the chain).
  X02 should treat F-DBM-22-003 (no modifier-availability check, no lazy snooze
  expiry on the snapshot path) as a parity gap between the cash and card paths;
  `insert_order_from_snapshot` does not re-check availability either.
- The comment "see the header of this migration" in `compute_order_snapshot` is
  carried into 20260908120000:729 and 20260924120000:809 (F-DBM-22-006).
- docs/MIGRATIONS.md rows 79 and 80 use a different skel transform from §4
  (F-DBM-22-007); whoever audits that slice of docs/MIGRATIONS.md should check
  the other rows for the same mixed basis.

<!-- source: notes/xref/DBM-23.md -->

### Cross-references: DBM-23

- `public.place_order` and `public.compute_order_snapshot` from 20260908120000
  are superseded by 20260910120000 and then 20260924120000 (effective;
  `place_order` also by 20260918120000). Later DBM packages: the effective
  `compute_order_snapshot` still lacks `branch_modifier_availability` and the
  `bpa.snoozed_until` lazy-expiry clause that `place_order` has
  (F-DBM-23-001). X02/X04 should check `begin_checkout_session` and
  `insert_order_from_snapshot` for the same gap; neither references
  `branch_modifier_availability` on the local chain.
- `public.preview_loyalty_points` (effective, only definition) is called by
  apps/mobile/src/services/api.ts and shown by
  apps/mobile/src/features/checkout/CheckoutScreen.tsx and
  apps/mobile/src/features/checkout/view/TotalsCard.tsx. It wraps the effective
  `compute_order_snapshot`, so it inherits every later change (multipliers,
  variant availability) and F-DBM-23-001.
- `products.earns_loyalty_points` is written by the web admin
  (src/components/admin/MenuManagementPanel.tsx, src/lib/api.ts,
  src/lib/mappers.ts) and audited by 20261007120000_audit_trail.sql:357.
- `app_settings.loyalty_expiry_next_run_on` is read by
  apps/mobile/src/features/profile/loyaltyExpiry.ts (through
  apps/mobile/src/lib/mappers.ts and src/types/db.ts). The date is a UTC date
  (F-DBM-23-004).
- `run_loyalty_expiry` zeroes `profiles.loyalty_points` only. The effective
  `admin_set_order_status` restores redeemed points on cancellation and promotes
  `earn_pending` on delivery, both possibly after a reset (F-DBM-23-007).
  `adjust_loyalty_points`, `anonymize_account_data` and `export_my_data` also
  read or write `loyalty_transactions`; their packages should confirm they accept
  the `expire` type.
- `loyalty_next_expiry_on` and `set_loyalty_expiry_next_run` get `search_path`
  pinned in 20260919120000:215-216; their client EXECUTE grants are not revoked
  anywhere up to the pinned commit on the local chain.

<!-- source: notes/xref/DBM-24.md -->

### Cross-references: DBM-24

- `loyalty_multiplier_for` is called by `place_order` and `compute_order_snapshot`
  (effective 20260924120000:410 and :886) and, through the snapshot, by
  `preview_loyalty_points` (20260908120000). It is granted to service_role only,
  so any future client call fails; all three callers are DEFINER (measured).
- The admin console writes `loyalty_multipliers` through
  `src/lib/loyaltyCampaignsApi.ts` (not audited here). Its time-window handling
  (Riyadh vs UTC for `starts_at`/`ends_at`, compared with `now()`) belongs to
  that package. F-DBM-24-001 becomes reachable as soon as it creates a row.
- The points ratio expression (F-DBM-24-001) lives in the effective
  20260924120000 bodies at :519 and :987; the auditor of DBM for that file should
  see it.
- `export_my_data` is called by `apps/mobile/src/services/api.ts:752`
  (`supabase.rpc('export_my_data')`) and rendered by
  `apps/mobile/src/features/profile/dataExport.ts`; the effective body is
  20261014120000_export_my_data_payments.sql. Whatever the app or the privacy
  policy says about completeness should be checked against F-DBM-24-002.
- `operations_alerts_outbox_for_event` is called by the evaluator
  (`operations_alerts_evaluate`) and digest paths defined in 20260723090000 and 20260903120000. Its attempt cap literal 5 mirrors
  `claim_operations_alert_emails` (20260903120000) and the dispatcher's use of
  the default (`supabase/functions/operations-alert-dispatch/index.ts`).
  F-DBM-24-003 depends on F-DBM-22-002.
- `purge_expired_otp_records` deletes the same tables that
  `anonymize_account_data` (20260919120000:104) and `otp_reserve_send`
  (20260831130000:121, :192) delete from. `whatsapp_message_logs` is not swept by
  anything in this package (F-DBM-03-007).

<!-- source: notes/xref/DBM-25.md -->

### Cross-references: DBM-25

- `public.operations_alerts_derive` (effective here, 20260914120000:207) calls
  `operations_alerts_derive_pre_stranded`, whose effective body is 20260925120000. Later packages: any new rollup subsystem added to
  `operations_health_overall_state` must also be added to the hard-coded list at
  20260914120000:150-151, or a muted new driver could be hidden behind an
  explained one. As of the pinned tree the effective `overall_state` still takes
  the same five inputs (20261016120000 body: `operations_health_overall_state(v_lazywait_state, v_integrity_state, v_ad_state, v_database_jobs_state, v_of_state)`).
- `public.operations_digest_build` (effective here) is called by
  `operations_digest_generate`; 20260903120000 makes that generator insert an
  `email` outbox row per language when external dispatch is on, which is why the
  new footer "External delivery is enabled (email)" is accurate.
- `resolve_branch_delivery_request` calls `set_branch_delivery_pause`
  (20260820120500, only definition) and so inherits its unconditional overwrite
  of `delivery_closed_until` (F-DBM-25-001). X-audits of the branch console
  should check whether the call-centre view shows the current delivery state
  next to a pending request (not read here).
- The three delivery-request RPCs and three reference RPCs are called only from
  `src/lib/opsApi.ts` (grep over `*.ts`/`*.tsx` excluding node_modules); the
  tables are read there at lines 492, 540 and 602.
- `branch_reference_reveal` reads `vault.decrypted_secrets`, and
  `admin_delete_branch_reference` deletes from `vault.secrets`. Locally these are
  the bootstrap stubs (`.github/sql-ci/bootstrap.sql:497-521`); X01 should confirm
  the Production function owner can delete from `vault.secrets`.
- FKs on all four staff-actor columns are later changed by
  20261002120000_staff_actor_fk_set_null.sql and indexed by
  20261017120000_advisor_fixes.sql; `branch_reference_reveals.entry_id` and
  `branch_id` stay `on delete cascade` (F-DBM-25-002).

<!-- source: notes/xref/DBM-26.md -->

### Cross-references from DBM-26

For later packages; each item names where to look.

- `apps/mobile/src/features/orders/loyaltyEarnState.ts:47-48` and its test
  at `:46` re-derive the server's promotion gate from current state and
  disagree with the server for online orders paid after delivery
  (F-DBM-26-003). The mobile package should confirm the receipt copy.
- `apps/mobile/src/services/api.ts:727` documents `deactivate_push_device` as
  "sign-out path; works across owners"; false since 20260919120000
  (F-DBM-26-004). `usePushDeviceSync.ts` does not call it.
- `apps/mobile/src/types/db.ts:251` types `DbLoyaltyTransaction.type` as
  `'earn' | 'redeem' | 'adjustment'`, missing `expire` and `earn_pending`.
  No caller was found (`grep -rn "DbLoyaltyTransaction"` finds only the
  declaration), so it is dead code or a stale type.
- `public.admin_set_order_status` (20260918120000) is the only status writer
  that refunds redeemed points and returns a coupon slot on cancellation.
  Packages covering 20261012120000, 20261015120000 and 20261018120000 should
  confirm that every cancellation path they add goes through it, or repeats
  both compensations.
- `public.place_order` in 20260924120000 is the effective definition; its
  package should recompute the worked orders again, because 20260918120000's
  body (this package) is superseded.
- `public.anonymize_account_data` (20260919120000, effective) does not purge
  `otp_send_reservations` or `payment_records.raw`; the account-deletion
  cross audit should decide whether either holds personal data
  (F-DBM-26-005).
- `compute_campaign_discount` is not called by any money-path function at the
  pinned commit; if a later package wires campaigns into ordering, re-read
  F-DBM-26-008.

<!-- source: notes/xref/DBM-27.md -->

### Cross-references: DBM-27

- `insert_order_from_snapshot` (effective here) is called by
  `begin_checkout_session` (20260826110000:130, zero total) and
  `finalize_checkout_session` (20260712170000:352, paid card orders). There is
  no `complete_checkout_session` (F-DBM-27-004). The card path is driven by
  `supabase/functions/payment-verify` and `payment-webhook` through
  `finalize_checkout_session`; the X02/X03 money and payment audits should run
  the F-DBM-27-001 race end to end through those functions.
- F-DBM-27-001 and F-DBM-04-002 share a root (the clamp at
  20260921120000:197). F-DBM-04-002 records the double discount; F-DBM-27-001
  records that the cancellation refund in `admin_set_order_status`
  (20260918120000) reads `orders.loyalty_points_redeemed` instead of the ledger,
  which turns the clamp into point minting. The refund paths added later
  (20261012120000 cancelled-orders guard, 20261015120000, 20261018120000
  refund of cancelled paid orders) were not read here; whoever reads them should
  check whether they also restore `loyalty_points_redeemed` from the order row.
- `begin_session_attempt`'s multi-session guard (20261003120000) counts other
  card sessions only; `place_order` / `place_customer_order` do not count points
  reserved by an open card session (measured: the cash order succeeded while
  the attempt was open).
- `loyalty_safe_reason` (20260724130000:79-99) gives neutral text only to
  `earn` and `redeem`; the `earn_pending` and `expire` types fall through to
  the redaction branch (F-DBM-27-005).
- `set_variant_snooze` / `clear_variant_snooze` are called only from
  `src/lib/opsApi.ts:405` and `:417`; the table is read by
  `apps/mobile/src/services/api.ts:183` and `src/lib/opsApi.ts:197, 293`. No
  client deletes rows.
- `branch_availability_sweep` (effective here) is the body the
  `branch-availability-sweep` cron job calls (scheduled in 20260820111000, not
  in this package).
- The health snapshot reads `branch_variant_availability` from 20260925120000
  onward (redefined again in 20261003120000, 20261013120000, 20261016120000).

<!-- source: notes/xref/DBM-28.md -->

### Cross-references: DBM-28

- `place_order` and `compute_order_snapshot`: last defined in
  `20260924120000_place_order_variant_availability.sql`. Later files
  `20261003120000`, `20261013120000`, `20261016120000` assert the hash pair
  `12b6816d256c` / `22e2d4293545` and do not redefine them.
- Card path: `begin_checkout_session` and `preview_loyalty_points` call
  `compute_order_snapshot`; `insert_order_from_snapshot` writes the order from
  its snapshot. `compute_order_snapshot` lacks the branch modifier closure check
  and the product lazy-expiry clause that `place_order` has (F-DBM-28-001,
  F-DBM-28-002). Whoever audits `begin_checkout_session`,
  `insert_order_from_snapshot` and the checkout Edge Functions should confirm no
  later layer re-checks modifier availability (none found by grep at the pinned
  commit).
- `place_customer_order` (customer entry point) returns whatever `place_order`
  returns; `place_order` can return an all-null row on a non-idempotency unique
  violation (F-DBM-28-003). Whoever audits the mobile checkout should check how
  the app treats a response whose `id` is null.
- `branch_variant_availability` is writable directly by an AAL2 admin through
  policy `bva_admin_write`, besides `set_variant_snooze` / `clear_variant_snooze`;
  the console calls `set_variant_snooze` at `src/lib/opsApi.ts:405`.
- The ordering guard here reads `branch_availability_sweep` (last defined in
  `20260923120000` per DBM-27) and fails open if that function is absent.

<!-- source: notes/xref/DBM-29.md -->

### Cross-references: DBM-29

- `operations_health_snapshot_internal()` as defined at
  20260925_120000:113 is **superseded** three times, by 20261003_120000:589,
  20261013_120000:984 and 20261016_120000:1163. Whoever audits those packages
  should confirm that each later body still carries the four variant sites
  (counter, UNION arm, idle term, payload key). Grep shows all four are present
  in each, for example 20261016_120000:1953, :1982, :2016, :2156. Only the
  bodies were compared to 20260925_120000, not every line.
- `operations_alerts_derive_pre_stranded(jsonb, jsonb)` at
  20260925_120000:1224 is the **effective** definition. Its only caller is the
  wrapper `operations_alerts_derive` (20260810_113500, :63; re-emitted by
  20260914_120000, :226).
- Consumers of the new `closed_sizes` key:
  `src/components/admin/view/health/HealthSystemCard.tsx:156-180` renders it,
  and `HealthSystemCard.test.tsx` pins it. No other TypeScript reads it.
- The `variant_closing_enabled` flag is read by `src/lib/opsApi.ts:267-271`
  (`Boolean(...)`, so a missing value is false). The `BranchConsole.tsx:73` and
  `VariantSheet.tsx:30,77` comments refer to it. No server function reads it.
  `set_variant_snooze` and `clear_variant_snooze` (20260923_120000:262, :330)
  do not read it (F-DBM-29-001). The DBM package for 20260923_120000 should
  carry that.
- The sweeper's variant arm, which the overdue UNION depends on, is the
  `update public.branch_variant_availability` at 20260923_120000:448. It was
  not audited here.
- SQL test `supabase/tests/health_card_variant_coverage_test.sql`, 6 cases, all
  pass on a clone with this file applied. With the 20260820_160000 pre-image
  installed it fails at CASE A, so the test can fail. No SQL test exercises
  20260926_120000. Its own `do` block is the only check, plus
  `src/lib/opsVariantClosing.test.ts` on the client side (not read here).

<!-- source: notes/xref/DBM-30.md -->

### Cross-references: DBM-30

- `verify_operations_alert_dispatch_signature` in
  `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:104`
  has the same `abs(extract(epoch from (now() - v_when))) > 600` line outside
  the cast guard as `verify_admin_push_dispatch_signature` (F-DBM-30-003). Not
  executed here; the package owning that file should probe `'infinity'`.
- `supabase/functions/admin-push-dispatch/index.ts:255-268` selects every
  `admin_push_subscriptions` row with no role filter; the Edge Function package
  should weigh F-DBM-30-001 there.
- `supabase/functions/admin-push-dispatch/index.ts:148-160` maps any error from
  the verifier RPC to 401, which is what keeps F-DBM-30-003 from becoming a 500.
- The driver counts claimable rows with a literal `attempt_count < 3`
  (`20260928_120000:661`) while the Edge Function passes its own
  `p_max_attempts`, if any, to claim and finalize; the Edge Function package
  should confirm it passes 3 or omits the argument.
- `.github/sql-ci/bootstrap.sql` models a default ACL that grants `arwdDxt` on
  new tables to anon and authenticated (clone `pg_default_acl`); the
  TRUNCATE/TRIGGER/REFERENCES cleanup in `20260929_120000` is point in time and
  is held only by `supabase/tests/db_advisor_hardening_test.sql` CASE 6 for
  future tables.

<!-- source: notes/xref/DBM-31.md -->

### Cross-references: DBM-31

- The prune's keep set in `20261001120000_prune_operational_run_history.sql`
  is coupled to the sort keys of its readers. Any later change to these must
  be re-checked against it: `operations_health_snapshot_internal` cron
  lateral joins (effective copy `20261016120000_refund_retry_backoff.sql:1371-1392`:
  `start_time desc`; `end_time desc` where not null; succeeded `end_time desc`),
  `order_integrity_health_summary` (`started_at desc, id desc`; decisive
  filter; success `completed_at desc nulls last`),
  `operations_alerts_admin_summary` and `operations_alert_settings_get`
  (`kind`, `started_at desc`). All matched at fe53628. A reader that counts
  runs over a window longer than 14 days (pg_cron) or 30 days (ledgers) would
  silently change meaning; none exists at fe53628.
- `branch_delivery_requests.requested_by` is nullable from `20261002120000`
  on. `cancel_branch_delivery_request` gates on `is_admin() or
is_branch_operator(branch)` (not on `requested_by`), so a request whose
  requester was deleted can still be cancelled by an operator or admin.
- The four actor keys are indexed later by `20261017120000_advisor_fixes.sql`
  (lines 111-114, 292-295), which also asserts they are single-column keys.
- Package DBT owners: `supabase/tests/prune_operational_run_history_test.sql`
  and `supabase/tests/staff_account_deletion_test.sql` are the paired suites;
  both pass on the chain (`results/dynamic/sql-ci-run.log:402,436`).

<!-- source: notes/xref/DBM-33.md -->

### Cross-references: DBM-33

- `begin_session_attempt` (20261003_120000:272) carries the same per-line
  50-unit cap as `place_customer_order`, in the same shape, with no line-count
  or per-product total. The split-line bypass in F-DBM-33-001 most likely
  applies to the online path too. The auditor of 20261003_120000 and the X02
  money audit should confirm it.
- `place_customer_order` is redefined in 20261012_120000. Whoever audits that
  file should check that the guard block is still verbatim and the
  `search_path` is unchanged (it is `public` at :359).
- `supabase/functions/_shared/lazywait.ts:592` puts the address label and
  description on the POS ticket, unfiltered; see F-DBM-33-002. Relevant to the
  EFL package.
- The paired suite `supabase/tests/server_input_bounds_test.sql` CASE 11 failed
  in the shared run, because of dblink peer authentication
  (`results/dynamic/sql-ci-run.log:417`), not because of the migration. A
  manual two-session run in DBM-33 confirmed the lock.

<!-- source: notes/xref/DBM-34.md -->

### Cross-references: DBM-34

- `src/components/admin/LazywaitPanel.tsx:30` keeps `'skipped'` in `RETRYABLE`,
  and `src/lib/lazywaitRequeue.ts:70` treats `skipped` as retryable, but
  `admin_lazywait_sync_monitor` (20261009_120000 lines 65-66) never returns a
  `skipped` row. The panel's skipped branch is unreachable from this feed. For
  the console package auditor: confirm whether skipped orders should be
  retryable from anywhere.
- `push-dispatch` writes `notification_log.sent_by` / `.content` for broadcasts
  (see `supabase/functions/push-dispatch/broadcastLog.ts`); `staff-accounts`
  calls `record_admin_action` at `supabase/functions/staff-accounts/index.ts:220`
  and `:236` with `{ target_role }` only (`audit.ts:39-51`). For the EFA/EFP
  auditors: check the fallback on PGRST204 and that no other caller exists.
- `admin_action_audit` and `order_status_audit` refuse DELETE from every role.
  Any later erasure or retention work (account deletion, `prune_operational_run_history`)
  cannot remove their rows without disabling the guard. Today no customer
  identifier lands in either table (verified for this package); a later
  migration that audits a customer-written table would change that.
- `service_role` holds INSERT on both audit tables (F-DBM-34-002). For X01
  (access): the trail is not tamper-evident against the service key.
- `operations_*` health snapshots read `public.push_devices` (counts only) as
  definer functions; not affected by the policy drop, since they are definer.

<!-- source: notes/xref/DBM-35.md -->

### Cross-references: DBM-35

- `place_customer_order` (effective here) is called by
  `supabase/functions/order-intake/index.ts:308-321` with
  `p_payment_method: body.paymentMethod ?? null`; the app sends `'cash'` on that
  path and routes online through `checkout.begin`
  (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:869-892`).
- `begin_payment_attempt` (effective here) is service-role only; its callers
  are the payment Edge Functions (payment-initiate order-first flow).
- The claims are used by `supabase/functions/lazywait-sync/index.ts` and
  `supabase/functions/order-intake/index.ts`. The claim-to-POST cancellation
  race left by this file is closed by `20261015120000` in
  `begin_lazywait_create_attempt` (F-DBM-35-004).
- A cancelled `pending`/`failed` order is dead-lettered by
  `reap_stale_lazywait_syncs` branch (d) with a `pos_failed` notification
  (F-DBM-35-002); push-dispatch suppresses it in source at
  `supabase/functions/push-dispatch/index.ts:610`. EFN/X04 should confirm.
- `set_order_refund_enrollment` is superseded by `20261018120000` (DBM-39).
- The split-line quantity bypass in the effective `place_customer_order` is
  F-DBM-33-001.

<!-- source: notes/xref/DBM-37.md -->

### Cross-references: DBM-37

- `export_my_data()` (effective at `20261014120000…:214`) maps
  `order_refunds.reason` to text with a two-way `case`. `20261018120000…:264`
  adds the stored reason `order_cancelled`; it falls to the generic sentence.
  See F-DBM-37-003. DBM-39 should read the export with that in mind.
- `export_my_data()` reads `payment_records.raw` using only fields
  `sanitizeMoyasarPayment` / `sanitizeMoyasarInvoice` keep
  (`supabase/functions/_shared/moyasar.ts:783-825`). An EFP auditor should
  confirm every writer of `payment_records.raw` stores the sanitized shape;
  the export's exclusion of raw fields relies on the named-field reads, not on
  that.
- `export_my_data()` does not read `comp_members`, `campaign_redemptions`,
  `notification_log` or the phone-keyed `whatsapp_message_logs` /
  `otp_challenges` (F-DBM-37-002 covers `comp_members`).
- `begin_lazywait_create_attempt` answer `order_cancelled` is handled by the
  generic not-ready branch of `supabase/functions/lazywait-sync/index.ts:488-499`
  (no write, one JSON log line). EFL auditors: the header cites
  `supabase/functions/_shared/lazywaitCancelledGate.test.ts` as proof.
- The `pos_sync` push half of this change lives in
  `supabase/functions/push-dispatch/index.ts` (deployed as v10 per
  `docs/MIGRATIONS.md` row 120); not audited here.
- The app selects `orders.sync_status` (`apps/mobile/src/lib/orderSelect.ts:111`)
  but no code branches on it.

<!-- source: notes/xref/DBM-39.md -->

### Cross-references: DBM-39

- `apps/mobile/src/features/orders/orderConfirmation.ts:192-196`: the doc
  comment says a cancelled order "never promises an automatic refund, because
  the server no longer … automatically refunds one (20261012120000)". After
  `20261018120000` the server does refund a cancelled paid card order. The
  code below it (lines 205-214) already shows `cancelled_refund_pending`. The
  app package (MOR-*) should record the stale comment. See F-DBM-39-001.
- `public.export_my_data()` (effective at `20261014120000…:214`) maps
  `order_refunds.reason` with a two-way case; the new reason `order_cancelled`
  written at `20261018120000…:264` falls to the generic sentence (already
  F-DBM-37-003).
- `payment-refund` chooses its secret key by the `mode` of the order's paid
  payment record (`supabase/functions/payment-refund/index.ts:155-161`). A
  cancelled order paid in TEST mode under `PAYMENT_ALLOW_TEST_CHECKOUT` is
  enrolled by `20261018120000` like any other; an EFP auditor should confirm
  the worker then refunds it with the TEST key.
- No consumer filters `order_refunds.reason`: `grep -rn "pos_delivery_failed_after_customer_retries\|'order_cancelled'"`
  over `.ts`, `.tsx` and `.sql` finds only migrations, SQL tests, the export
  and the POS-gate status strings, not the refund worker, claim or watchdog
  rules. A refund with reason `order_cancelled` is processed like any other.
- `confirm_order_payment` (effective at `20261003120000`) does not refuse a
  cancelled order and also releases `awaiting_payment` to `pending` on it; the
  POS gate of `20261015120000` parks such an order (DBM-37). DBM-39's late
  capture refund depends on that function continuing to accept the capture.
- The 9 foreign keys in `public` covered only by a partial index (measured on a
  clone after `20261017120000`) would remain advisor 0001 findings if the
  linter does not count partial indexes; X-audit or live comparison should
  read the advisor after the apply.

<!-- source: notes/xref/DBT-01.md -->

### DBT-01 cross-references: suite to function map

Read from the template (`sma_chain_template`) definitions at the pinned tree.

| Suite                                                | Functions and objects it exercises                                                                                                                           | Branches not exercised by this suite                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account_deletion_fencing_test.sql`                  | `create_account_deletion_request`, `claim_due_account_deletions` (stale `processing` reclaim is killed-tested here)                                          | runs under `session_replication_role = replica`, so no trigger on `account_deletion_requests` fires (only `set_updated_at` exists)                                                                                                                                                       |
| `account_deletion_lock_test.sql`                     | `enforce_account_deletion_lock` on orders, addresses, push_devices, checkout_sessions; `has_active_account_deletion`                                         | statuses `waiting_for_active_order`, `waiting_for_financial_process`, `processing`; release on `failed` (F-DBT-01-003)                                                                                                                                                                   |
| `account_deletion_manual_review_resolution_test.sql` | `resolve_account_deletion_request` (gate, retry, queued refusal, fail), `create_account_deletion_request` after `failed`                                     | retry refusal when `user_id` or `identity_verified_at` is null; `P0002` not found; null request id; invalid action                                                                                                                                                                       |
| `account_deletion_resolution_note_privacy_test.sql`  | resolver fail path, 500-character note bound, RLS on `account_deletion_resolution_audit`                                                                     | customer read of their own request row (stated at line 62, not asserted)                                                                                                                                                                                                                 |
| `account_deletion_test.sql`                          | `create_account_deletion_request` (idempotence), one-active index, `anonymize_account_data` (orders, addresses, push devices), `claim_due_account_deletions` | `order_items.note` (no suite at all, F-DBT-01-004); checkout_sessions, loyalty, comp and phone-keyed purges here (other suites: `checkout_session_address_fk_test`, `comp_members_test`, `erasure_phone_normalization_test` call `anonymize_account_data`; not verified by this package) |
| `address_single_default_test.sql`                    | `enforce_single_default_address`, `trg_addresses_single_default`, `addresses_one_default_per_customer`                                                       | promotion as `authenticated` under RLS (probed by hand: works); concurrent promotions                                                                                                                                                                                                    |
| `admin_lazywait_sync_monitor_test.sql`               | `admin_lazywait_sync_monitor` (projection, filter, order, clamp, gate, grants)                                                                               | `branch_staff`, `call_center` callers (F-DBT-01-005); explicit `p_limit => null`                                                                                                                                                                                                         |
| `admin_loyalty_stats_test.sql`                       | `admin_loyalty_stats`, `profiles_select_own_or_staff` paging                                                                                                 | `branch_staff`, `call_center` callers (F-DBT-01-005)                                                                                                                                                                                                                                     |

Other notes for later packages:

- `supabase/migrations/20260801120000_address_single_default.sql:77-78` says
  `customer_id` "is never writable by the customer API". On the template,
  `authenticated` holds column UPDATE on `addresses.customer_id`; the
  `addresses_own_all` WITH CHECK (`customer_id = auth.uid()`) is what stops a
  reassignment. The comment overstates the barrier; the outcome holds. For the
  DBM package owning that migration.
- Both admin suites restore `jwt_has_aal2()` to the body in
  `20260810142000_staff_mfa_aal2.sql:23-30`. It is identical, so their aal1
  cases test the production predicate.
- No suite in this package is in `.github/sql-ci/known-failing.txt`.

<!-- source: notes/xref/DBT-02.md -->

### DBT-02 cross-references: suite to migration map

| Suite                                       | Migration(s) it covers                                                                                      | Effective objects it calls                                                                                                                                                                                                                                                                              | Not exercised by this suite                                                                                                                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin_push_closure_notifications_test.sql` | `20260928120000`                                                                                            | `admin_push_enqueue_availability`, `admin_push_enqueue_delivery` (via audit-row inserts), `admin_push_availability_copy`, `admin_push_duration_ar/en`, `claim_admin_push_notifications`, `finalize_admin_push_notification`, `invoke_admin_push_dispatch`, `set_product_snooze`, `clear_product_snooze` | `verify_admin_push_dispatch_signature`; `admin_push_delivery_copy` directly; the expired-lease arm of the claim and its limit clamp (F-DBT-02-003); the driver's signed `net.http_post` branch (harness has no Vault secrets) |
| `admin_push_subscriptions_test.sql`         | `20260927120000`                                                                                            | `save_admin_push_subscription`, `delete_admin_push_subscription`, `admin_push_state`                                                                                                                                                                                                                    | the AAL2 half of `is_admin()` on all three (F-DBT-02-001); the 22023 empty-argument branch of `save_admin_push_subscription`; `device_count` and `vapid_public_key` fields of `admin_push_state`                              |
| `admin_ranged_orders_and_stats_test.sql`    | `20260806130000`; the CASE 9 window is now defined by `20261006120000`                                      | `admin_list_orders_for_range`, `admin_order_stats`, `admin_list_orders_with_items`                                                                                                                                                                                                                      | AAL2 half of `is_staff()` (harness, F-SQH-01-006); `p_limit` of 0 or negative in `admin_list_orders_with_items` (`greatest(1, p_limit)`)                                                                                      |
| `admin_search_phone_normalization_test.sql` | `20260827090000` (only later definition of `admin_search_role_candidates`; earlier one in `20260810141000`) | `admin_search_role_candidates`, indirectly `normalize_ksa_e164`                                                                                                                                                                                                                                         | the `p_limit` clamp; email search; the bare-digit fallback for non-Saudi stored numbers (F-DBT-02-004)                                                                                                                        |
| `advisor_fixes_test.sql`                    | `20261017120000`; restores `jwt_has_aal2` from `20260810142000:23-30` (byte-equal body)                     | policy `checkout_sessions_select_own`, 21 FK indexes, `place_order` / `compute_order_snapshot` hashes                                                                                                                                                                                                   | write paths on `checkout_sessions` (only SELECT is tested, by design)                                                                                                                                                         |

Notes for later packages:

- Every DBT-02 suite except `advisor_fixes` relies on the harness
  `jwt_has_aal2() = true`, so none of them can detect an admin gate losing
  AAL2. See F-SQH-01-006 (general) and F-DBT-02-001 (a suite that claims
  otherwise).
- `admin_search_phone_normalization_test.sql` and `advisor_fixes_test.sql` do
  not `\set ON_ERROR_STOP on`; they depend on `run.sh` passing
  `-v ON_ERROR_STOP=1`. 79 of the 99 suites in `supabase/tests/` lack the line
  (`grep -L ON_ERROR_STOP supabase/tests/*.sql | wc -l`), so a manual
  `psql -f` run of any of them reports exit 0 after a failed case.
- The closure suite depends on `supabase/seed.sql` (branch
  `b0000000-…-0001`, "Riyadh - Olaya"), which `run.sh` loads.
- Measured on the clone: of the 13 `%admin_push%` functions, only
  `save_admin_push_subscription`, `delete_admin_push_subscription` and
  `admin_push_state` are executable by `authenticated`; none by `anon`.

<!-- source: notes/xref/DBT-03.md -->

### DBT-03 cross-references: suite to migration map

| Suite                                      | Migration(s) it covers                                                                   | Effective objects it calls                                                                                                                                         | Not exercised by this suite                                                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `alert_recovery_email_pairing_test.sql`    | `20260913120000` (last of three definitions; earlier `20260723090000`, `20260903120000`) | `operations_alerts_outbox_for_event`, `operations_alerts_render_event` (indirectly)                                                                                | `processing` opening, cap boundary at 4, `dispatch_language = 'ar'` (F-DBT-03-001); every trigger on `operations_alert_outbox` / `operations_alert_events` (suite runs under `session_replication_role = replica`) |
| `anon_role_helper_exposure_test.sql`       | `20260810143000`                                                                         | `current_app_role`, `is_admin`, `is_staff` grants; policies on `branches`, `categories`, `products`, `modifiers`, `branch_delivery_zones`                          | `product_variants` and every other table; `is_branch_operator`, `is_call_center` grants (F-DBT-03-002)                                                                                                             |
| `audit_trail_test.sql`                     | `20261007120000`                                                                         | `audit_order_status_change`, `audit_admin_table_change` (UPDATE arm), `audit_rows_are_append_only`, `record_admin_action`, `admin_set_order_status`, `place_order` | INSERT/DELETE arms; triggers on `categories`, `product_variants` (F-DBT-03-003); a customer-initiated status change (`actor_role = customer`); owner DDL bypass (F-DBT-03-004)                                     |
| `branch_availability_health_card_test.sql` | `20260820160000`; snapshot effective from `20261016120000`, derive from `20260914120000` | `operations_health_summary`, `operations_alerts_derive`, `operations_alerts_derive_pre_stranded` (existence)                                                       | overdue modifier and area timers; the `branch_variant_availability` axis (covered by `health_card_variant_coverage_test.sql`, other package); mute preserving other conditions (F-DBT-03-005)                      |
| `branch_availability_retention_test.sql`   | `20260822090000`; sweep effective from `20260923120000`                                  | `branch_availability_sweep`, cron job `branch-availability-sweep`                                                                                                  | the overlap guard behaviourally (needs a second session); `variants_reopened`, `modifiers_reopened` counters                                                                                                       |

Notes for later packages:

- None of the five suites sets `\set ON_ERROR_STOP`; they depend on `run.sh`
  passing `-v ON_ERROR_STOP=1`.
- `branch_availability_sweep` inserts its `running` ledger row before taking
  `pg_try_advisory_xact_lock`, so an overlapped tick writes a `failed` row with
  `safe_error_code = 'overlap_skipped'`. The health card reads the latest run's
  status (case C of the card suite treats `failed` as `sweep_failing`). Whether
  an overlap row can raise a `sweep_failing` warning is for the DBM package that
  owns `20260923120000` / `20260820160000` to settle; not checked here.
- On a fresh CI database `operations_health_summary()` reports
  `overall_state = failing` (driven by `order_integrity`), which makes any
  suite assertion of the form "overall state unchanged" vacuous unless the
  suite first makes the baseline healthy.
- The audit tables' append-only control is a trigger; the table owner can
  disable it (measured with a non-superuser owner on a clone). Live owner of
  `admin_action_audit` / `order_status_audit` is unknown.
- Bootstrap reliance: these suites write `cron.job` and `cron.job_run_details`
  directly, insert `auth.users` with only `id, email`, and use `set local role`
  to `anon` / `authenticated` / `service_role`. The local runner is a superuser
  (`root`), unlike Supabase's `postgres`.

<!-- source: notes/xref/DBT-04.md -->

### DBT-04 cross-references (suite to function map, and gaps)

Measured on clones of `sma_chain_template` at the pinned commit. Every grep
below was checked on a known positive first (see `findings/DBT-04.md`).

#### Suite to function map

| Suite                              | Functions and objects it executes                                                                                                                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `branch_availability_snooze_test`  | `set_product_snooze`, `clear_product_snooze`, `branch_availability_sweep`, `place_order` (cash pickup), triggers `emit_branch_availability_event`, `normalize_branch_availability`; grants on `branch_availability_events`    |
| `branch_delivery_control_test`     | `set_branch_delivery_zone`, `set_branch_delivery_pause`, `clear_branch_delivery_pause`, `admin_add_delivery_area`, `set_delivery_area_disabled`, `admin_upsert_branch_working_hours`, the sweeper, `place_order` (both types) |
| `branch_delivery_requests_test`    | `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `cancel_branch_delivery_request`, `set_branch_delivery_pause` (via accept); RLS `bdr_select_ops` (customer read only)                                     |
| `branch_reference_entries_test`    | `admin_upsert_branch_reference`, `branch_reference_reveal`, `admin_delete_branch_reference`, Vault stub; RLS `bre_select_ops`, `brr_select_admin`; check constraint on `branch_reference_entries`                             |
| `branch_variant_availability_test` | `place_order`, `compute_order_snapshot`, `set_variant_snooze`, `clear_variant_snooze`, the sweeper; direct writes to `branch_variant_availability` as superuser                                                               |

#### Functions called by shipped clients that no suite executes

- `public.clear_delivery_area_disabled(uuid)`: defined
  migration `20260820_120500` (`..._branch_delivery_rpcs.sql`) line 154, called
  `src/lib/opsApi.ts:476`. No file in `supabase/tests/` names it.
- `public.admin_update_delivery_area(...)`: defined `20260820_120500:270`,
  called `src/lib/branchConfigApi.ts:127`. No suite.
- `public.admin_delete_delivery_area(uuid)`: defined `20260820_120500:302`,
  called `src/lib/branchConfigApi.ts:135`. No suite.
- `app_settings.variant_closing_enabled`: no suite names it (the flag gates
  the console only, not the RPC; see F-DBM-29-001).

#### For later packages

- All RPC calls in these five suites run as the superuser (F-DBT-04-007).
  Any claim elsewhere that "the paired suite proves the client can call X"
  should be checked against that: EXECUTE grants to `authenticated` are not
  exercised by these suites.
- `cancel_branch_delivery_request` returns a constant `status: cancelled`
  rather than the row's state (`resolve` likewise returns literals). Client
  code that trusts the returned status (console, `src/lib/opsApi.ts`) should
  be read with that in mind.
- The delivery audit trail (`branch_delivery_events` pause/resume rows) is
  guarded only by `branch_delivery_requests_test` CASE 10 (F-DBT-04-001).

<!-- source: notes/xref/DBT-05.md -->

### DBT-05 cross-references: suite to migration map

| Suite                                | Migration(s) it covers                                                                                                 | Effective objects it calls                                                                                                                                                                                                                                                    | Not exercised by this suite                                                                                                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cancelled_order_followups_test.sql` | `20261015_120000_cancelled_order_followups`                                                                            | `begin_lazywait_create_attempt`, `requeue_lazywait_order`, `lazywait_requeue_eligibility`, `reap_stale_lazywait_syncs`, `claim_lazywait_sync_one/_batch`, `request_customer_pos_resend`, `admin_set_order_status`; grants on two RPCs                                         | a cancelled order left `pending`/`failed` reaching reaper branch (d) (F-DBT-05-001); the claim `status <> 'cancelled'` filters (pinned by the guard suite, F-DBT-05-004); AAL2 half of `is_admin()` (harness stub)                                                |
| `cancelled_orders_guard_test.sql`    | `20261012_120000_cancelled_orders_guard`, amended for `20261018_120000_refund_cancelled_paid_orders`                   | `request_customer_pos_resend`, `claim_lazywait_sync_one/_batch`, trigger `set_order_refund_enrollment` via `order_refund_due`, `reap_stale_lazywait_syncs`, `place_customer_order`, `place_order`, `begin_payment_attempt`, `begin_session_attempt`, `admin_set_order_status` | the cancellation-refund branch's own conditions (`payment_records` paid row, `total > 0`, `old` not already cancelled-paid): owned by `refund_cancelled_paid_orders_test.sql`, another package; the deadline sweep for a cancelled `pending` order (F-DBT-05-001) |
| `checkout_preview_parity_test.sql`   | effective `compute_order_snapshot`, `place_order`, `validate_coupon` (money-path pair `12b6816d256c` / `22e2d4293545`) | the three above; seed branch `b0000000-…-0001`, coupon `SEEDPCT15`                                                                                                                                                                                                            | `loyalty_points_earned`, `vat_amount`, `is_comped` parity (F-DBT-05-003); call as `authenticated` (runs as superuser with `test.auth_uid`); the `\if :{?parity_emit}` emit mode (run by the regeneration script, not CI)                                          |

Notes for later packages:

- Both cancelled-order suites pin the money-path pair by `md5(pg_get_functiondef(...))`:
  `place_order` `12b6816d256c…`, `compute_order_snapshot` `22e2d4293545…`.
  They pass on the template, so the chain at `fe53628` still carries that pair.
- `checkout_preview_parity_test.sql` digest `096d83735e2f…` equals
  `apps/mobile/src/features/checkout/previewParity.fixture.json:17`. The MCO/MLB
  package that reads `previewParity.test.ts` / `previewTotals.ts` should check
  the app side against the same fixture.
- The guard suite uses three invented phone numbers (lines 436, 463, 483) that
  are on `scripts/test-phone-allowlist.json` (3 matches counted).
- Reaper branch (d) still dead-letters a cancelled `pending` order and queues
  `pos_failed`; only `push-dispatch/index.ts:610` stops the push. Already
  F-DBM-05-003 / F-DBM-35-002; the EF package for push-dispatch should confirm
  the deployed version carries that skip.
- Harness reliance: `auth.uid()`, `is_admin()` and `is_staff()` come from
  `test.auth_uid` / `test.is_admin` / `test.is_staff` settings, so no suite here
  exercises the AAL2 half of `is_admin()`; grants are checked with
  `has_function_privilege` and, for Resend and `place_customer_order`, by an
  actual call under `set local role authenticated` after `discard plans`.

<!-- source: notes/xref/DBT-06.md -->

### DBT-06 cross-references

Suite to migration map, and what each suite does not exercise.

- `checkout_session_address_fk_test.sql` covers `20260801120100` (FK
  `checkout_sessions_address_id_fkey` ON DELETE SET NULL, trigger
  `trg_addresses_guard_live_checkout`, function
  `guard_address_delete_live_checkout`, index `checkout_sessions_address_idx`).
  The guard is SECURITY INVOKER, so its EXISTS runs under
  `checkout_sessions_select_own` RLS as the customer. That is sound only while
  a session's address always belongs to the session's customer, which the
  effective `compute_order_snapshot` enforces (`where id = p_address_id and
customer_id = p_customer`) and `authenticated` holds only SELECT on
  `checkout_sessions`. Unexercised: the `order_id is null` clause.
- `comp_members_test.sql` covers `20260826090000`, `20260826100000`,
  `20260826110000`, `20260827100000`, `20260827110000`, and exercises the
  effective `place_order`, `compute_order_snapshot`,
  `insert_order_from_snapshot`, `begin_checkout_session`,
  `admin_set_comp_member` (4-argument form), `claim_comp_membership` (via
  `handle_new_user`, the phone-confirmed trigger and `mark_phone_verified`)
  and `anonymize_account_data`. Not called: `admin_list_comp_members`,
  `admin_list_comp_member_audit` (existence only, case 1).
- `coupon_code_identity_guard_test.sql` covers `20260810100500`
  (`guard_used_coupon_identity`). Not exercised: case/space normalization, and
  a referenced coupon whose `usage_count` is 0.
- `customer_push_device_counts_test.sql` covers `20261010120000`
  (`customer_push_device_counts`). It restores the production
  `jwt_has_aal2` body from `20260810142000` inside its transaction.
- For DBM readers: the effective `finalize_checkout_session` still carries a
  comment about "the Tap charge window" although Tap code was removed; not
  checked further here.

<!-- source: notes/xref/DBT-07.md -->

### DBT-07 cross-references: suite to function map

Read from the template (`sma_chain_template`) definitions at the pinned tree.

| Suite                                     | Functions and objects it exercises                                                                                                                                                                                                                                                                                                    | Not exercised by this suite                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db_advisor_hardening_test.sql`           | `admin_push_duration_ar/_en` search_path; EXECUTE on `admin_push_enqueue_availability()` / `admin_push_enqueue_delivery()`; both triggers firing as `authenticated` into `admin_push_outbox`; TRUNCATE/TRIGGER/REFERENCES scan of `public`; DML/SELECT retained on the eleven tables; `push_devices_select_own` role and own-row read | grants to PUBLIC (F-DBT-07-004); a negative control for the delivery trigger (F-DBT-07-006); duration helper output (pinned by `admin_push_closure_notifications_test` CASE 6, per its line 29-31, not verified here)                                                                                                                                                                                                                       |
| `discounts_campaigns_test.sql`            | `campaigns`, `campaign_redemptions` RLS and grants; `compute_campaign_discount` percentage, fixed, cap, free-delivery, branch, limits, unknown code, unauthenticated                                                                                                                                                                  | any check that a row was returned (F-DBT-07-001); the RPC as `authenticated` (F-DBT-07-002); the messages 20260920…_promo_disclosure_hardening changed (only `valid` is asserted on refusals)                                                                                                                                                                                                                                               |
| `drop_push_devices_admin_select_test.sql` | `push_devices` SELECT policies after the drop; `customer_push_device_counts()` as an AAL2 admin; production `jwt_has_aal2` body restored for the transaction                                                                                                                                                                          | the counts RPC refusing a customer or an AAL1 admin (covered, by its name, in `customer_push_device_counts_test.sql`, not verified by this package); staff roles other than admin (F-DBT-07-007)                                                                                                                                                                                                                                            |
| `drop_tap_payment_rpcs_test.sql`          | absence of `tap_begin_payment_attempt` / `tap_begin_session_attempt` in `pg_proc`, bodies and `cron.job`; grants on `begin_payment_attempt`, `begin_session_attempt`                                                                                                                                                                  | the loyalty guard's behaviour (text only here, F-DBT-07-008; behaviour killed-tested by `moyasar_begin_attempt_test.sql` CASE 11); Edge Function code naming the Tap RPCs (out of a SQL suite's reach)                                                                                                                                                                                                                                      |
| `erasure_phone_normalization_test.sql`    | `normalize_ksa_e164` shapes; `anonymize_account_data` phone resolution (`auth.users.phone` first, then `profiles.phone_number`), OTP and WhatsApp purges, unrelated phone spared, idempotent re-run; column UPDATE on `profiles.phone_number`                                                                                         | summary key presence (F-DBT-07-009); `comp_member_audit.target_phone` and `comp_members` phone purge (other suite: `comp_members_test.sql` case 20, per `docs/MIGRATIONS.md` row 70, not verified here); Arabic-Indic digit input to `normalize_ksa_e164` (the regex `[^0-9+]` strips them, so such a value would yield NULL and the purge is skipped with `phone_purge_attempted = false`; whether any path stores such digits is unknown) |

Notes for later packages:

- `supabase/migrations/20260929…_db_advisor_hardening.sql:176-186` has the same
  PUBLIC blind spot as the suite's CASE 6 (F-DBT-07-004). For the DBM package
  that owns the migration.
- `compute_campaign_discount` has no caller in any function body on the
  template and none in `apps/` or `supabase/functions/` (only a comment in
  `apps/mobile/src/services/rpcContractParity.test.ts:19`). For X-money: the
  campaign discount is not on the order path at the pinned tree.
- `authenticated` holds table-level INSERT/UPDATE/DELETE on `push_devices` and
  `notification_log` with no write policy (only SELECT policies), so the grants
  are inert under RLS; `db_advisor_hardening_test` CASE 7 and the migration's
  block (5) both pin them.

<!-- source: notes/xref/DBT-08.md -->

### Cross-references from DBT-08

- `export_my_data()`: effective body is `20261014…_export_my_data_payments.sql`.
  Only `supabase/tests/export_my_data_test.sql` exercises it. An order's
  `delivered_to` (line 273) carries the address row's `id` and `customer_id`,
  while a checkout's `deliver_to` (376-379) strips them; the header (137-140)
  says this is deliberate. The package owning that migration may want to
  record it.
- `operations_alerts_derive_pre_stranded`: effective body is
  `20260925…_health_card_variant_coverage.sql`. A second-fingerprint mutant
  is not caught by `health_card_variant_coverage_test.sql`, but is caught by
  `branch_availability_health_card_test.sql:164` and
  `platform_rollup_suppression_test.sql:227`.
- `import_lazywait_addon_groups()`: defined only in
  `20260826…_import_lazywait_addon_groups.sql`, called from
  `import_lazywait_catalog` (same file, line 592). EXECUTE is held by
  `service_role` only (checked on a template clone). Its net-to-gross VAT
  arithmetic (line 178) is pinned by no suite exactly; the same rule in
  `import_lazywait_catalog` (line 452) was not checked here. The partial-cache
  question in F-DBT-08-008 depends on how the catalog pull prunes
  `lazywait_catalog_items`. The package auditing the pull should answer it.
- Harness: `auth.uid()` in `.github/sql-ci/bootstrap.sql:189-197` turns an
  empty `request.jwt.claim.sub` into NULL. `export_my_data_test.sql` case 3b
  depends on that. For `SQH-01`.

<!-- source: notes/xref/DBT-09.md -->

### DBT-09 cross-references (Lazywait POS-sync suites)

Suite to function map, from the calls in each file, with what the effective
definition on the template clone is and which branches stay untested.

| Suite                                      | Functions called                                                                                                                                                                                                                         | Untested here                                                                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lazywait_confirmation_lifecycle_test.sql` | `claim_lazywait_sync_batch`, `record_lazywait_sync`, `reap_stale_lazywait_syncs`, `list_pos_confirmation_required`, plus the deadline-stamping trigger on `orders`                                                                       | attempt ceiling (`dead_letter` by attempts), admin payload shape of `list_pos_confirmation_required`                                                                                                                                      |
| `lazywait_delivery_sync_test.sql`          | `set_lazywait_initial_sync` (trigger, via insert), `confirm_order_payment`, `lazywait_requeue_eligibility`                                                                                                                               | none found beyond F-DBT-09-002                                                                                                                                                                                                            |
| `lazywait_fencing_test.sql`                | `begin_lazywait_create_attempt`, `claim_pos_sync_notification`, `finalize_pos_sync_notification`, `release_pos_sync_notification`, `validate_pos_sync_notification_before_send`, `pos_sync_status_matches`, `lazywait_pos_ref_is_usable` | `begin_lazywait_create_attempt` branch `pos_sync_deadline_at is null -> invalid_state`; `order_cancelled` branch (covered by `cancelled_order_followups_test.sql`, DBT package of that file); `pos_retrying` past-deadline (F-DBT-09-004) |
| `lazywait_mapping_test.sql`                | `set_lazywait_mapping`, `clear_lazywait_mapping`, `lazywait_mapping_status`                                                                                                                                                              | everything after line 100 in CI, because the suite is quarantined (F-DBT-09-001)                                                                                                                                                          |
| `lazywait_presend_concurrency_test.sql`    | `validate_pos_sync_notification_before_send` across two dblink backends                                                                                                                                                                  | none                                                                                                                                                                                                                                      |

Notes for other packages:

- For SQH-01: `.github/sql-ci/harness.sql:61` defines `jwt_has_aal2()` as
  `select true`, so every `is_admin()` / `is_staff()` denial in these suites
  proves only the role half. `auth.uid()` reads `test.auth_uid`, then
  `request.jwt.claim.sub`, then `auth.jwt()->>'sub'`.
- For the DBM package owning `begin_lazywait_create_attempt` (last defined in
  the 2026-10-15 `cancelled_order_followups` migration): the token guard accepts a
  whitespace-only token (F-DBT-09-007).
- For the EF package owning `supabase/functions/lazywait-sync/index.ts`: line
  157 sums `reaped.recovered_synced ?? 0` and `reaped.requeued ?? 0`, so a
  renamed reaper key reads as zero (see F-DBT-09-002, mutant M2).
- Effective EXECUTE (template clone): the worker RPCs
  (`begin_lazywait_create_attempt`, `claim_lazywait_sync_batch`,
  `claim/finalize/release/validate_pos_sync_notification*`,
  `record_lazywait_sync`, `reap_stale_lazywait_syncs`, `pos_sync_status_matches`,
  `confirm_order_payment`) are closed to both `anon` and `authenticated`;
  `set/clear_lazywait_mapping`, `lazywait_mapping_status`,
  `list_pos_confirmation_required`, `lazywait_requeue_eligibility` and
  `lazywait_pos_ref_is_usable` are executable by `authenticated` only. No suite
  in this package asserts these grants; they run as the superuser.
- The lock-order claim at `lazywait_fencing_test.sql:217-224` matches the
  effective bodies: `claim_pos_sync_notification` and
  `validate_pos_sync_notification_before_send` lock `orders` FOR UPDATE, then
  the `notification_log` row FOR UPDATE; finalize and release update only
  `notification_log`; `begin_lazywait_create_attempt` locks only `orders`.

<!-- source: notes/xref/DBT-10.md -->

### Cross-references from DBT-10

- **SQH-01.** `lazywait_sync_scheduler_test.sql` passes in full on a clone once
  the vault view is non-updatable and bootstrap's pg_net-shaped
  `net.http_post` overload is dropped. This confirms F-SQH-01-001: no other
  change is needed to un-quarantine it.
- **DBM (20260721120000, reaper).** `reap_stale_lazywait_syncs` branch (c)
  still computes a fixed retry slot and reports `requeued`. Since 20260813143000
  the trigger `aa_normalize_known_pos_failure_for_manual_resend` nulls that slot,
  and `claim_lazywait_sync_batch` claims `pending` only, so the computation is
  dead and the summary key is misleading (F-DBT-10-001).
- **DBM (20260721150000, health summary).** It counts `failed` as worker-due
  (F-DBT-10-008). This is separate from the no-grace rule in F-DBM-06-004.
- **DBT, sibling suites.** `cancelled_order_followups_test.sql` CASE 7 is the
  only suite that detects removal of the requeue eligibility gate.
  `lazywait_confirmation_lifecycle_test.sql` CASE 5 and
  `cancelled_orders_guard_test.sql` CASE 7 are the only ones that detect loss
  of the reaper's deadline sweep. No suite detects
  `may_have_sent` returning NULL (F-DBT-10-003).
- **Pattern for every DBT package.** A suite that sets
  `session_replication_role = replica` for fixtures and does not reset it runs
  the function under test with production triggers off. Check where each suite
  resets it.

<!-- source: notes/xref/DBT-11.md -->

### DBT-11 cross-references (Lazywait variant import and loyalty suites)

Suite to function map, from the calls in each file, against the effective
definitions on a template clone.

| Suite                                 | Functions called                                                                                                                        | Untested here                                                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lazywait_variant_import_test.sql`    | `import_lazywait_catalog` (as admin only)                                                                                               | the `is_admin()` refusal (F-DBT-11-005); mixed id-less plus real tier (F-DBT-11-004, defect F-DBM-17-002); branches step 3; add-on groups; untiered side of step 4b                   |
| `loyalty_earn_on_settlement_test.sql` | `place_order`, `admin_set_order_status` (preparing, ready, delivered, cancelled)                                                        | `out_for_delivery` path; delivery-type orders (all cases are pickup); the promotion's own `not exists` guard (F-DBT-11-001); what happens to an `earn_pending` row after cancellation |
| `loyalty_earn_snapshot_path_test.sql` | `compute_order_snapshot` (4 and 7 arguments), `insert_order_from_snapshot`, `admin_set_order_status`                                    | snapshot redemption larger than the live balance (see F-DBM-18 / F-DBM-27-001); unpaid online snapshot order                                                                          |
| `loyalty_expiry_test.sql`             | `run_loyalty_expiry`, trigger `set_loyalty_expiry_next_run`, `loyalty_next_expiry_on`, RLS on `loyalty_transactions` as `authenticated` | the `loyalty-expiry` cron job itself; an `earn_pending` promoted after a reset; the `ran=false, reason=scheduled` branch's next value                                                 |

Notes for other packages:

- For SQH-01: as in DBT-09, `jwt_has_aal2()` is `select true` in
  `.github/sql-ci/harness.sql`, so none of these suites tests the AAL2 half of
  `is_admin()`. `current_app_role()` maps `test.is_staff = true` to
  `accountant`.
- For DBM-17 (importer): F-DBM-17-002 reproduces on the effective importer
  (product `5.75 | active | lazywait_price_id null` with an active tier at
  11.50).
- For DBM-26 (`20260918120000`): `where order_id = v_order.id and type = 'earn'`
  appears twice in the effective `admin_set_order_status` (migration lines 664
  and 773), so any source check on that text cannot tell the two apart.
- Time: `run_loyalty_expiry` and the trigger both use `current_date` in the
  session time zone (`Etc/UTC` on the clone). The suite uses the same
  `current_date`, so it is not time-zone sensitive; a Riyadh-calendar reset is
  not what the code computes.
- Effective EXECUTE (template clone): `import_lazywait_catalog` is granted to
  `authenticated` and `service_role`; `run_loyalty_expiry` is closed to `anon`
  and `authenticated` (asserted by the suite's case 7).

<!-- source: notes/xref/DBT-12.md -->

### Cross-references from DBT-12

- **DBT, every package with a mutation pass.** `cancelled_orders_guard_test.sql`
  CASE 14 (line 689) pins the hashes of `place_order` and
  `compute_order_snapshot`, so it fails on ANY edit to either body
  (`CASE 14 FAILED: place_order moved`). It "kills" every money-path mutant
  without testing behaviour. Exclude it when measuring behavioural coverage.
- **DBM (20260908120000 and later, `place_order` / `compute_order_snapshot`).**
  The effective `place_order` comment before the VAT line still says
  "v_points_earned needs no special case either - floor(0 \* rate) is 0". Since
  the line-based base, the zero comes from `not v_is_comp` and the
  `least(v_earn_base, v_total)` clamp, and each alone is sufficient (mutants M1
  and M11 both pass every suite; only both together fail). The same stale
  explanation is in `loyalty_pickup_only_test.sql:371`.
- **DBM / DBT-13 (loyalty reasons).** `loyalty_safe_reason` gives fixed wording
  only for `earn` and `redeem` with an `order_id`. `place_order` now writes
  `earn_pending` rows with reason "Pending on order SM-... (credited on
  delivery)", which fall to the strip branch and keep the "Pending" wording;
  `admin_set_order_status` inserts a separate `earn` row on promotion. The
  number is stripped, so no leak, but check DBT-13's
  `loyalty_reason_no_order_number_test.sql` for `earn_pending` and `expire`.
- **MCA (checkout).** `apps/mobile/src/services/api.ts:540` maps a missing
  preview figure to 0 (`Number(row.loyalty_points_earned ?? 0)`), so a NULL
  from `preview_loyalty_points` displays as "earn 0" rather than hiding the
  line. Only two SQL suites call the RPC, and neither is NULL-safe
  (F-DBT-12-001).
- **DBT, comped delivery.** No SQL suite places a comped delivery order with
  `loyalty_pickup_only = false` (F-DBT-12-002, mutant M13).

<!-- source: notes/xref/DBT-13.md -->

### DBT-13 cross-references (suite to migration map, unexercised objects)

#### Suites to migrations

| Suite                                     | Migrations it claims to cover                                                          | Effective objects it calls                                                                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loyalty_reason_no_order_number_test.sql` | 20260724130000, 20260724190000; case C also 20260918120000                             | `text_has_internal_order_number`, `loyalty_safe_reason` (via trigger), `set_loyalty_safe_reason`, `place_order`, `admin_set_order_status`                       |
| `manual_only_pos_resend_test.sql`         | 20260813143000 (effective bodies later redefined by 20261012120000 for the resend RPC) | `claim_lazywait_sync_batch`, `request_customer_pos_resend`, triggers `aa_normalize_known_pos_failure_for_manual_resend`, `enforce_customer_manual_resend_limit` |
| `menu_display_order_test.sql`             | 20260827150000                                                                         | `reorder_categories`, `reorder_products`                                                                                                                        |
| `moyasar_begin_attempt_test.sql`          | 20260824100000, 20261003120000                                                         | `begin_payment_attempt`, `begin_session_attempt`                                                                                                                |

#### Objects in these migrations that no suite in this package exercises

- `normalize_manual_pos_sync_notification` (trigger on `notification_log`):
  dropping it passes this package and lazywait_fencing,
  lazywait_presend_concurrency (run without dblink conninfo, so its dblink
  cases skipped), order_confirmation_state_machine.
- `claim_lazywait_sync_one` (redefined in 20260813143000): not called here.
- `customer_manual_pos_resend_eligibility`: reached only through the resend
  RPC's accepted path; none of its refusal branches is hit by this package.
- `begin_payment_attempt` / `begin_session_attempt` `unique_violation`
  branches: no suite calls these RPCs from a second session.
- `payment_records_one_active_idx`, `payment_records_one_active_session_idx`:
  not asserted anywhere (`grep -l one_active supabase/tests/*.sql` is empty;
  positive control `provider_checkout_ref_idx` finds the Moyasar suite).
- The `not exists (… type = 'earn')` promotion guard in
  `admin_set_order_status`: unreachable by a repeated delivery (the no-op
  return fires first), and no suite reaches it another way.
- `insert_order_from_snapshot` loyalty clamp (`least(v_redeemed,
v_bal_start)`): see F-DBM-04-002, F-DBM-18-001, F-DBM-27-001; no suite
  exercises it.

#### Harness differences that matter for these suites

- `jwt_has_aal2()` is replaced by `select true` (`.github/sql-ci/harness.sql`),
  so the menu suite's admin gate and `admin_set_order_status` are exercised on
  the role half of `is_admin()` only. The AAL2 half is not tested here.
- `current_app_role()` reads `test.is_admin` / `test.is_staff` first. In the
  loyalty suite `test.is_admin = 'true'` stays set while `place_order` runs for
  the "customer" (case C); harmless today because `place_order` consults no
  role.
- Most cases run as the connecting superuser with GUC impersonation, so RLS is
  bypassed except in loyalty E2 (`set local role authenticated`). The menu
  and Moyasar suites never switch role; their privilege checks are
  `has_function_privilege` predicates, not calls as the role.
- The template includes `supabase/seed.sql` (2 branches, 4 products at the
  time of this read); the loyalty and menu suites scope their counts to their
  own fixture ids, the loyalty E scan does not (it scans every row, which is
  correct for its purpose).

<!-- source: notes/xref/DBT-14.md -->

### Cross-references from DBT-14

#### Suite to migration map

| Suite                                      | Migrations it exercises                                                                                       | Functions called or inspected                                                                                                                                                                                                                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moyasar_only_payments_test.sql`           | 20261003120000 (refund gate, label, one-payment refusal); 20261018120000 (current `open_order_refund_record`) | `invoke_payment_refund_processor`, `open_order_refund_record` and `set_order_refund_enrollment` (via an UPDATE), `operations_alerts_render_event`, `confirm_order_payment`                                                                                                                                |
| `operations_alert_email_dispatch_test.sql` | 20260903120000, 20260903130000                                                                                | `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`, `operations_alerts_outbox_for_event`, `operations_alert_settings_update`, `operations_alerts_dispatch_recipients`, `invoke_operations_alert_dispatch`, `verify_operations_alert_dispatch_signature` |
| `operations_alerts_activation_test.sql`    | 20260723120000, 20260903120000 (case C)                                                                       | `operations_alert_settings_update`, `operations_alerts_admin_summary`, `operations_digest_generate`; ACL and `proconfig` reads of six more                                                                                                                                                                |

#### Notes for other packages

- **DBM-22 / X-alerts.** The release fence, two-sided freshness, recipient
  scope and `last_error_safe` handling have no SQL test anywhere (mutants E3,
  E4, E6, E7, E8 survive; F-DBT-14-004). The driver ignoring claimable
  `failed` rows is F-DBM-22-001 and was reproduced again here.
- **DBM-22 (20260903130000).** `verify_operations_alert_dispatch_signature`
  keeps no nonce store, so a captured header set is honoured for up to 10
  minutes in either direction; replaying it only triggers a dispatcher run.
- **DBM (20260723120000).** The activation migration no longer re-applies on
  the current chain: its first guard requires `operations_alert_outbox_v1_dormancy`,
  which 20260903120000 replaced. The report-only idempotence step in `run.sh`
  should list it; its dispatch-flag and baseline guards are untested
  (F-DBT-14-005 b).
- **EFP / X02 (payment verify).** The `status = 'paid'` filter in
  `confirm_order_payment`'s replay early-return is what lets the stamped
  `initiated` attempt (`moyasarVerify.ts:455-470`) be paid; no SQL suite
  models that row (F-DBT-14-001, mutant M4). Check whether a Deno test does.
- **DBT (all ACL suites).** `aclexplode(p.proacl) join pg_roles` misses PUBLIC
  and NULL ACLs (F-DBT-14-003). Grep other suites for the same shape; the
  correct form is at `db_advisor_hardening_test.sql:117`.
- **X01.** Current function privileges measured on a clone: the four dispatch
  functions, the driver, the verifier, both engines, `invoke_payment_refund_processor`,
  `confirm_order_payment`, `operations_alerts_render_event` and
  `operations_alerts_outbox_for_event` are `service_role` only;
  `operations_alert_settings_update` is executable by `authenticated` and gated
  on `is_admin()` in its body.
- **SQH-01.** These suites rely on three harness stubs: the cron stub never
  runs jobs (activation case A's empty-ledger branch depends on it),
  `net.http_post` records into `net.http_request_queue` (moyasar CASE 1), and
  `vault.create_secret` (both). `bootstrap.sql:267,282,324,336,497`.
- **Refund driver.** `invoke_payment_refund_processor` reads the project URL
  from the Vault name `lazywait_sync_project_url`, coupling the refund worker to
  the Lazywait secret's existence.

<!-- source: notes/xref/DBT-15.md -->

### DBT-15 cross-references (suite to migration map, unexercised objects)

#### Suites to migrations

| Suite                                               | Migrations it claims to cover                                                          | Effective objects it calls (last defining migration)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operations_alerts_digest_test.sql`                 | 20260723090000 (header); also exercises 20260723120000, 20260723140000, 20260903120000 | `operations_health_snapshot_internal` (20261016120000), `operations_health_summary` (20260723090000), `operations_alerts_derive` (20260914120000), `operations_alerts_evaluate` (20260723090000), `operations_digest_generate` (20260903120000), `operations_digest_preview` (20260723090000), `operations_alert_settings_update` (20260903120000), `operations_alerts_outbox_for_event` (20260913120000), `operations_alerts_sanitize_evidence`, `operations_alerts_safe_int`, `operations_digest_list`, `operations_alerts_list`, `operations_alert_timeline`, `operations_alerts_admin_summary`, `operations_alert_settings_get` (all 20260723090000) |
| `operations_automation_cron_health_test.sql`        | 20260723140000, 20260820150000                                                         | `operations_health_summary`, `operations_health_snapshot_internal` (20261016120000), `operations_alerts_derive` (20260914120000)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `operations_digest_external_delivery_line_test.sql` | 20260915120000                                                                         | `operations_digest_build` (20260915120000)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

#### Objects these suites reach only shallowly or not at all

- `operations_alerts_outbox_for_event` email arm and recovery pairing: never
  reached here (`external_dispatch_enabled` is false throughout). Covered, if
  at all, by `operations_alert_email_dispatch_test.sql` (another package).
- `operations_alerts_list`, `operations_alert_timeline`: only the customer
  denial path (case B :167-170); no positive call asserts their output.
- `operations_alerts_admin_summary`, `operations_alert_settings_get`: called
  as staff with no assertion on the result (:190-191).
- Six scheduled cron jobs are not on the health allowlist at all
  (F-DBT-15-006): `admin-push-dispatch`, `loyalty-expiry`,
  `operational-history-prune`, `operations-alert-dispatch`,
  `otp-retention-sweep`, `payment-refund-worker`.
- Staleness-window boundaries are tested at interior points only (3/12/20 min
  for the 15 min evaluator window, 90/125/140 min for the 130 min digest
  window); the exact boundary comparison (`<` vs `<=`) is not pinned.

#### Harness notes relevant to these suites

- Case C of `operations_alerts_digest_test.sql` needs `test.dblink_conninfo`;
  without it the case prints `SKIP CONCURRENCY` via `raise notice` and passes.
  `run.sh` (:152-166) supplies it, and the case ran in this audit
  (`CONCURRENCY OK`).
- The cron suites write `cron.job` and `cron.job_run_details` directly, which
  works on the harness as the superuser; it says nothing about pg_cron's own
  scheduling.

<!-- source: notes/xref/DBT-16.md -->

### Cross-references: DBT-16

- `operations_health_center_test.sql` and `order_flow_health_card_test.sql:134`
  are the only callers of the dead four-argument
  `operations_health_overall_state` (F-DBM-07-005). Dropping it needs both
  suites edited in the same change (F-DBT-16-003).
- The email card's `E' \t\n\r\f\v'` trim (F-DBM-32-005) has no test that
  reaches it; the SMTP whitespace case uses spaces only (F-DBT-16-002).
- `is_admin()` / `is_staff()` AAL2 wiring: the structural checks in
  `ops_roles_test.sql:49-70` and `staff_mfa_aal2_test.sql:36-40` are
  comment-satisfiable; the behavioural guards that actually kill a mutant are
  `customer_push_device_counts`, `payment_refund_visibility`,
  `server_input_bounds` (is_admin) and `admin_lazywait_sync_monitor`,
  `admin_loyalty_stats`, `advisor_fixes`, `rls_initplan_live_board_order_year`
  (is_staff). Quarantining any of those weakens the AAL2 guard (F-DBT-16-004).
- `emit_ops_change_event` has eight callers; only three are exercised by any
  suite. The modifier and variant availability triggers and the three
  `delivery_request` RPCs are for the packages holding
  `branch_delivery_requests_test.sql` and the variant/modifier suites
  (F-DBT-16-005).
- Cancellation of an order holding `earn_pending` is covered by
  `loyalty_earn_on_settlement_test.sql` CASE 7, not by
  `order_cancellation_integrity_test.sql`, which models the legacy credited
  `earn` shape (F-DBT-16-006).

<!-- source: notes/xref/DBT-17.md -->

### DBT-17 cross-references

Facts that the packages owning these objects need. Each was read from a clone
of `sma_chain_template` with `pg_get_functiondef` or the catalog.

#### Suite to object map (the four DBT-17 suites)

| Suite                                       | Objects exercised                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order_confirmation_state_machine_test.sql` | `customer_order_state` (10 args), `customer_pos_resend_eligibility` (9 args, legacy and uncalled), `request_customer_pos_resend`, `claim_lazywait_sync_one`, the refund-enrollment trigger on `orders`, the `refund_state` transition guard, `claim_order_refund(text, uuid[])`, `finalize_order_refund(uuid,text,text,text,text,text)`, unique index on live or succeeded `order_refunds`, grants on the RPCs and on `order_refunds`, and the existence of a policy on it |
| `order_flow_alert_condition_test.sql`       | `operations_alerts_derive` (order_flow arm, mute guard, rollup suppression from 20260914120000), `operations_health_snapshot_internal` (case 9, idle only on a clean DB), `operations_alerts_render_event`, `operations_alerts_outbox_for_event`, inserts into `operations_alert_state`, `operations_alert_events` and `operations_alert_outbox`                                                                                                                           |
| `order_flow_health_card_test.sql`           | `operations_health_snapshot_internal` (order_flow card, `critical_systems`), `operations_health_overall_state` (5-argument and 4-argument overloads)                                                                                                                                                                                                                                                                                                                       |
| `order_integrity_stranded_health_test.sql`  | `order_integrity_watchdog`, `order_integrity_runs`, `order_integrity_health_summary`, `operations_health_snapshot_internal` (`attention` entry `ORDER_INTEGRITY_FAILING`), `operations_alerts_derive` (`order_integrity:incidents` and `order_integrity:stranded_orders`)                                                                                                                                                                                                  |

Not exercised by these four, though they sit on the paths they cover:
`customer_manual_pos_resend_eligibility` is reached only indirectly, through
`request_customer_pos_resend`, and its budget arm is never reached (see
F-DBT-17-003). The cancelled-order arm of `request_customer_pos_resend` is not
exercised here; `cancelled_orders_guard_test.sql` names the function. The
policy qual of `order_refunds_staff_read` is exercised by no suite that names
`order_refunds` or reads `pg_policies` (see F-DBT-17-001).

#### For the DBM and X packages

- `request_customer_pos_resend(uuid)` (effective) calls
  `customer_manual_pos_resend_eligibility` (8 args) and tests
  `if v_elig <> 'eligible'`. The function ends in `else 'eligible'`, so it
  never returns NULL, and the `<>` is safe today. On NULL inputs it falls
  through to `eligible` or `not_applicable`: with `p_sync_state` NULL and cash
  it returned `not_applicable`. `orders.lazywait_sync_state` is NOT NULL,
  default `'pending'`, so a NULL state cannot reach it from a stored row.
- `customer_pos_resend_eligibility` (9 args, from 20260724120000) has no caller
  in `public`, and none in the repository's `*.ts`, `*.tsx` or `*.sql` outside
  its migration and this suite. It is still EXECUTE-granted to
  `authenticated` and `service_role`; `anon` is false. It is a candidate for
  removal (F-DBT-17-004).
- `order_refunds`: `authenticated` holds table-level SELECT; the only policy is
  `order_refunds_staff_read`, `{authenticated}`, SELECT, `is_staff()`. The
  policy alone keeps customers out.
- `operations_health_snapshot_internal` on a clean chain clone, with no cron
  history, reports `overall_state = failing` (observed through the notice of
  health-card case 2). The suites do not assert it. The X package auditing the
  health model should confirm which subsystem drives it on an empty database.
- Order-flow card arithmetic, checked against the effective body: the baseline
  is `avg(c)` over weeks 1 to 8 `where c > 0`; the states are idle when no
  branch is active, idle under 3 samples, idle when the baseline is below 1
  (unreachable, as the suite's comment says), failing at 0 recent, degraded
  below 0.4 of the baseline, healthy otherwise. `v_of_recent` and the weekly
  counts filter on `created_at` only, with no status filter, so cancelled
  orders count toward both. Whether that is intended belongs to the package
  that owns 20260807150000; it is not a finding here.

<!-- source: notes/xref/DBT-18.md -->

### DBT-18 cross-references

For the sql-test map and for later packages.

- `order_integrity_watchdog_test.sql` exercises: `order_integrity_watchdog`,
  `order_integrity_list_incidents`, `order_integrity_incident_timeline`
  (admin and staff tiers only, never a non-staff caller),
  `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`
  (admin only, never denied), `order_integrity_health_summary`, and the
  `cron.job` row `order-integrity-watchdog` (bootstrap stub table).
- `order_integrity_admin_summary` is called by the staff console (`src/`,
  9 references) and by no SQL suite. Its gate is `is_staff()`; it returns
  `order_integrity_health_summary()`. Mutant with the gate removed survives
  every suite that touches integrity.
- R14-R18 (refund and payment rules) are not seeded by the watchdog matrix;
  the suite defers them to `payment_refund_visibility_test.sql` and
  `refund_retry_backoff_test.sql` (DBT-20, DBT-22).
- No suite sets a `rule_enabled` entry to `false` (F-DBT-18-010).
- `order_item_notes_test.sql` reads `prosrc` of `place_order`,
  `compute_order_snapshot`, `insert_order_from_snapshot` and
  `admin_list_orders_with_items` (each has one overload on the template) and
  exercises the trigger `trg_enforce_order_item_note` with direct inserts.
- `order_modifier_contract_test.sql` calls `assert_order_item_modifier_contract`
  directly; the deferred triggers `validate_new_order_item_modifiers_on_item`
  and `_on_modifier` fire only on valid or deleted rows.
- Money-path hash pins (`advisor_fixes_test.sql` CASE 5,
  `cancelled_orders_guard_test.sql` CASE 14, `refund_retry_backoff_test.sql`
  CASE 9 and others) are what catch any edit to `place_order`; they kill a
  note-dropping mutant that `order_item_notes_test.sql` itself lets through.
- `server_input_bounds_test.sql` (DBT-23) fails on an unmutated template clone
  in this environment at line 827 with `could not establish connection` (its
  dblink step), even with `test.dblink_conninfo` set as `run.sh` sets it.

<!-- source: notes/xref/DBT-19.md -->

### DBT-19 cross-references: suite to function map

Read from template-clone definitions at the pinned tree (`audit_dbt_19_*` clones, dropped afterwards).

| Suite                                  | Functions and objects it exercises                                                                                                                                                                                                                                                                                           | Not exercised by this suite                                                                                                                                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order_note_length_test.sql`           | `order_note_is_acceptable`, `order_note_normalized`, `enforce_order_note` via `trg_orders_note_length` (INSERT, UPDATE) and `trg_checkout_sessions_note_length` (INSERT)                                                                                                                                                     | UPDATE of `checkout_sessions.notes` (F-DBT-19-005); Unicode spaces beyond chr(9)-chr(13), chr(160); astral-plane characters                                                                                                                 |
| `order_read_contracts_test.sql`        | `orders` column grant to `authenticated` (27 columns, exact, complement of 28 exact), `orders_select_own_or_staff`, `admin_list_orders`, `admin_list_orders_with_items`, `admin_set_order_status`, `place_customer_order` (identity, projection, pricing, idempotency), `order_change_events` publication, policy and grants | `order_items_select` and `order_item_modifiers_select` row scoping (F-DBT-19-001); `admin_list_orders` projection for the fencing token (it uses an explicit column list without it, verified by reading); `place_order` EXECUTE for `anon` |
| `order_refund_claim_liveness_test.sql` | `claim_order_refund` skipping a row locked by a second session, single-claim safety                                                                                                                                                                                                                                          | the loop-and-recheck liveness fix (F-DBT-19-002); `next_attempt_at`, the exclusion list and the `orders.refund_state` update are killed by `order_confirmation_state_machine`, `payment_refund_visibility` and `refund_retry_backoff`       |
| `otp_login_rate_limit_test.sql`        | `otp_reserve_send`, `otp_release_send`, `otp_begin_send` (shared budget both ways), per-phone advisory lock (killed-tested), grants on both reserve functions, RLS flag on `otp_send_reservations`                                                                                                                           | `otp_begin_send` EXECUTE grants; a global (non per-phone) lock would pass the concurrency case; insert/update/delete privileges on `otp_send_reservations`                                                                                  |
| `otp_retention_sweep_test.sql`         | `purge_expired_otp_records` (challenge grace, reservation retention, idempotence, `authenticated` refusal)                                                                                                                                                                                                                   | the exact 24-hour and 2-day edges (F-DBT-19-004); `anon` EXECUTE (verified false by catalog read)                                                                                                                                           |

#### For other packages

- The `cancelled_orders_guard` migration dated 2026-10-12 (lines 459-461): the `place_customer_order` comment says its projection is "identical to the §1 column grant". It is not. The grant has 27 columns. The projection omits `notes`, `is_comped` and `comp_discount_amount`, so it carries 24. That matters only if a client renders the wrapper result directly rather than re-reading the order.
- `otp_reserve_send` and `otp_begin_send` carry two copies of the same cooldown, hourly and daily rule, including the opportunistic 2-day purge. Check both copies whenever either is changed. `otp_login_rate_limit_test.sql` case 5 pins the shared budget in both directions, but not the equality of the two rule copies.
- Harness: locally, dblink from the server process authenticates through the socket by peer, so `test.dblink_conninfo` must name `user=postgres`. CI uses TCP (`.github/sql-ci/run.sh:165`). `server_input_bounds_test.sql` builds its own conninfo and fails locally at line 827 for that reason.

<!-- source: notes/xref/DBT-20.md -->

### DBT-20 cross-references: suite to function map

Read from template-clone definitions at the pinned tree (`audit_dbt_20_*` clones, dropped afterwards).

| Suite                                        | Functions and objects it exercises                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Not exercised by this suite                                                                                                                                                                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payment_refund_visibility_test.sql`         | `claim_order_refund(text, uuid[])` (ordering by `updated_at`, exclusion list, NULL element, NULL list, named one-argument call), `finalize_order_refund`, the refund enrolment triggers on `orders` (dead_letter on a paid order), `order_integrity_watchdog` R14-R17, `operations_health_snapshot_internal` payment card (`integrity_critical_count`, `stale_initiated_24h`, `open_unverified_24h`), `operations_alerts_evaluate`, `payments_needing_attention_internal`, `list_payments_needing_attention` (AAL2 admin, accountant, customer refusals), grants on the core and on `claim_order_refund`, `place_order`/`compute_order_snapshot` md5 pin | the `anon` EXECUTE grant on `list_payments_needing_attention` (F-DBT-20-004); item key sets of three of the four feed lists (F-DBT-20-003); R17 `error`/`log_count` detail (F-DBT-20-002); R18 REFUND_STUCK (pinned by `refund_retry_backoff_test.sql`); the back-off itself (`prv_due` clears `next_attempt_at`) |
| `place_order_modifier_availability_test.sql` | `place_order` (cash pickup pricing, VAT extraction, modifier and product availability guards incl. lazy expiry), `set_modifier_snooze` (auth, validation, audit event), `clear_modifier_snooze`, `branch_availability_sweep` (modifier counter, untimed closures left alone), ACL of `place_order` and `place_customer_order`                                                                                                                                                                                                                                                                                                                            | `clear_modifier_snooze` authorization; the audit note value (F-DBT-20-005); delivery-closed and zone guards behaviourally (source search only, F-DBT-20-007)                                                                                                                                                      |
| `place_order_variants_test.sql`              | `place_order` (tier pricing, fallback to cheapest active tier, tie-break by `sort_order`, retired and foreign tiers refused, untiered product), `admin_list_orders_with_items` tier projection, `compute_order_snapshot` (tier price, fallback, foreign-tier refusal), `insert_order_from_snapshot` (price and tier name of the paid line)                                                                                                                                                                                                                                                                                                               | `variant_id` of the paid online line, and null tier names on the online path (F-DBT-20-001); `variant_name_ar` anywhere                                                                                                                                                                                           |

#### For other packages

- `supabase/functions/_shared/lazywait.ts:842` maps `priceId: variant?.lazywait_price_id ?? product?.lazywait_price_id ?? null`. A NULL `order_items.variant_id` therefore does not fail the POS send; it silently tickets the product's default (cheapest) tier. EFL packages: check whether anything warns when a line of a tiered product arrives without a variant.
- `refund_retry_backoff_test.sql` CASE 4 (line 258) is the only suite that kills a mutant dropping R14 `failure_code`/`attempt_count` from safe_details; `payment_refund_visibility_test.sql` does not.
- `jwt_has_aal2()` on the template has ACL `{service_role=X/root,root=X/root}` (no `authenticated`); the refund suite's `create or replace` keeps that ACL. Callers reach it through SECURITY DEFINER functions. DBM packages owning `is_admin()` should confirm no `authenticated`-context caller invokes it directly.
- `payment_refund_visibility_test.sql` CASE 9 pins `place_order` md5 `12b6816d256c` and `compute_order_snapshot` md5 `22e2d4293545` on the `md5(pg_get_functiondef(oid))` basis; both match the template, and any re-emission of either function must update this pin.

<!-- source: notes/xref/DBT-21.md -->

### DBT-21 cross-references: suite to function map

Read from the template (`sma_chain_template`) definitions at the pinned tree,
with `pg_get_functiondef` and `pg_policy`. Detail and mutant results are in
`results/findings/DBT-21.md`.

| Suite                                    | Functions and objects it exercises                                                                                                                                       | Branches not exercised by this suite                                                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `platform_rollup_suppression_test.sql`   | `operations_alerts_derive`, `operations_alerts_apply_rollup_correlation` (last defined in `20260914120000_platform_rollup_suppression.sql`)                              | `database_jobs` as a rollup driver, in this or any rollup suite (F-DBT-21-001); case 3 returns at the no-driver early exit, so the severity filter is guarded by case 11c only (F-DBT-21-002)                |
| `product_variants_guest_read_test.sql`   | `product_variants` policies `product_variants_select_*` as `anon`, the `products` join, a generic anon-read sweep over policy-admitted tables                            | the AAL2 half of `is_staff()` (harness stubs `current_app_role` and `jwt_has_aal2`); views, and tables where anon lacks `SELECT` (F-DBT-21-003)                                                              |
| `promo_disclosure_test.sql`              | `validate_coupon(text, numeric)`, `compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, policy `campaigns_select_public`                                      | null message and null valid-path discount (F-DBT-21-004); the `is_active`, `starts_at` and `ends_at` conjuncts of `campaigns_select_public` (pinned instead by `discounts_campaigns_test.sql`, F-DBT-21-005) |
| `prune_operational_run_history_test.sql` | `prune_operational_run_history(integer)` (last defined in `20261001120000_prune_operational_run_history.sql`), `operations_health_summary`, its cron schedule and grants | the two integrity "newest success" keeper arms are each redundant in the fixture (F-DBT-21-006)                                                                                                              |
| `refund_cancelled_paid_orders_test.sql`  | `set_order_refund_enrollment`, `open_order_refund_record()` (last defined in `20261018120000_refund_cancelled_paid_orders.sql`), grants, money-path hashes               | refund amount source and the choice among several paid rows, in this and the nine other suites naming `order_refunds` (F-DBT-21-007)                                                                         |

Other notes for later packages:

- F-DBT-21-007 relies on two upstream invariants read from the template body of
  `confirm_order_payment(uuid,text,text,numeric,jsonb)`: the paid amount must
  equal `orders.total`, and a second payment on a paid order is refused
  (`order_already_paid_by_another_payment`). Whether every Edge Function writer
  of `payment_records` (Moyasar functions) keeps both was not traced here; for
  the EFP packages.
- The rollup correlation's literal driver list must mirror the five arguments of
  `operations_health_overall_state`; no suite asserts that parity. For the DBM
  package owning `20260914120000`.
- No suite in this package is in `.github/sql-ci/known-failing.txt`.

<!-- source: notes/xref/DBT-23.md -->

### DBT-23 cross-references

#### Suites to migrations

| Suite                                | Migrations and objects it exercises                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server_input_bounds_test.sql`       | `20261005120000_server_input_bounds`: `place_customer_order` (quantity cap, phone gate, open and hourly limits, advisory lock), `enforce_profile_text_bounds`, `handle_new_user`, `enforce_address_bounds`, `address_description_is_usable`, storage policies `*_admin_delete_select`, `app_settings.order_limit_*` CHECKs; also `admin_set_user_role`, `comp_members` |
| `staff_access_directory_test.sql`    | `20260810141000_staff_access_directory`: `admin_search_role_candidates`, `admin_list_role_change_audit`; `20260810140000`: `admin_set_user_role`, `role_change_audit` FK SET NULL                                                                                                                                                                                      |
| `staff_account_deletion_test.sql`    | `20261002120000_staff_actor_fk_set_null`: actor FKs on `branch_delivery_requests`, `branch_reference_entries`, `branch_reference_reveals`; calls `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `admin_upsert_branch_reference`, `branch_reference_reveal`                                                                                        |
| `staff_mfa_aal2_test.sql`            | `20260810142000_staff_mfa_aal2`: `aal_claim_satisfies_staff_mfa`, the text of `is_admin`/`is_staff`, EXECUTE on `jwt_has_aal2` and the parser                                                                                                                                                                                                                          |
| `staff_role_administration_test.sql` | `20260810140000_staff_role_administration`: `admin_set_user_role`, `admin_list_staff`, `role_change_audit` RLS policy and FK                                                                                                                                                                                                                                           |

#### For other packages

- SQH-01: `harness.sql` replaces `auth.uid()`, `current_app_role()` and
  `jwt_has_aal2()` after the chain, so no suite can see the chain bodies of
  those three (F-DBT-23-001). `bootstrap.sql:229` grants `authenticated` DML on
  `auth.users` (F-DBT-23-008).
- `ops_roles_test.sql:57-67` uses the same comment-satisfiable `position()`
  wiring check as `staff_mfa_aal2_test.sql` (F-DBT-23-002).
- DBM package for `20260810141000_staff_access_directory` (or its latest
  redefinition of `admin_search_role_candidates`): unescaped `ilike` wildcards
  (F-DBT-23-006).
- Untested in this package: the post-lock `is_admin()` re-read in
  `admin_set_user_role`; the `preparing`/`ready`/`out_for_delivery` arms of the
  open-order count; the live read of `order_limit_per_hour`.

<!-- source: notes/xref/DEP-01.md -->

### DEP-01 cross-references

- `scripts/audit-mobile-high.mjs:41,47,61` and `scripts/audit-gate.mjs:102-114`:
  the `picomatch` GHSA-fc5q-39xc-vjpf exception matches nothing against this
  lockfile today; the gate prints "exception list is now unused" and passes.
  The web gate (`scripts/audit-web-high.mjs`) carries the same exception and
  should be checked by DEP-02 or the scripts package (F-DEP-01-002).
- `docs/DEPENDENCY_ADVISORIES.md` §1, §3.1, §3.3: counts stale against this
  lockfile (0 high, 6 moderate on 2026-11-22). For X13 and X17.
- `apps/mobile/package.json:56,61`: the `nanoid` override comment is false at
  the pinned tree (F-DEP-01-001). The package that owns `apps/mobile/package.json`
  should record the comment as the location.
- Two Sentry JS SDK copies resolve: `@sentry/react` and `@sentry/core` 10.78.0
  (direct, used by `src/lib/observability/webCore.ts:22`) and 10.75.2 nested
  under `@sentry/react-native` 8.28.0 (used by `src/lib/observability/index.ts:21`).
  For X13 or the observability package: confirm the web export bundles only one.
- `@sentry/cli` postinstall runs with scripts enabled in
  `.github/workflows/design-system.yml:104` (no secrets in that job); EAS jobs use
  `--ignore-scripts`. For X13 and X18.
- Unusual but legitimate transitive names `2g` and `noxcturnal`, declared by
  `@expo/metro-config` 58.0.21 and published by an Expo maintainer. For X13.

<!-- source: notes/xref/DEP-02.md -->

### DEP-02 cross-references (root `package-lock.json`)

- **Scripts package (`scripts/audit-web-high.mjs`) and DEP-01 (`scripts/audit-mobile-high.mjs`):** both still hold the `GHSA-fc5q-39xc-vjpf` (picomatch) exception, which expires 2027-01-31. OSV withdrew the advisory on 2026-11-18, and the web gate prints "exception list is now unused". The exception's proof test is `src/lib/picomatchReachability.test.ts`. See F-DEP-02-002.
- **`docs/DEPENDENCY_ADVISORIES.md` §3.2** matches this lockfile: 4 moderate records, `glob` 13.0.6 and `minimatch` 10.2.5 under `@sentry/bundler-plugins` 10.67.0 and `@sentry/vite-plugin` 5.4.0. `npm audit` now offers `@sentry/vite-plugin` 11.16.0 where the document says 11.12.0, which is expected drift for a 2026-11-11 measurement. **§3.3** is stale (F-DEP-02-002).
- **CFG-01 (`package.json`):** the `//overrides` comment at line 68 is false for `nanoid` (mapbox-gl-draw asks for `^5.0.9`) and half-wrong for `undici` (only `jsdom` requires it). See F-DEP-02-001.
- **CIW packages (`production-gates.yml`, `eas-build.yml`, `eas-status.yml`):** the EAS jobs use `npm ci --ignore-scripts` because a production token is in scope. The gated Vercel deploy step runs `vercel build` with `VERCEL_TOKEN` in the step env, and that runs `npm ci` with install scripts (`@sentry/cli`, `esbuild`). See F-DEP-02-003.
- **Maps and privacy claims:** `mapbox-gl` 3.25.0 is proprietary (Mapbox TOS), needs an active account, and its licence says the SDK sends de-identified location and usage data. The privacy side is `docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md`. See F-DEP-02-004.
- **No `npm ls` gate anywhere.** `.github` and `scripts` were grepped for `npm ls`. The lockfile/override disagreement in F-DEP-02-001 is visible only to `npm ls`.

<!-- source: notes/xref/DEP-03.md -->

### DEP-03 cross-references (`skills-lock.json`)

- For SKL-01 to SKL-04: the `computedHash` in `skills-lock.json` is sha256 over each file's relative path and then its content, in sorted path order. Recomputed on the pinned `.agents/skills/` folders, it equals the lock for `expo-native-ui`, `expo-ui`, `find-skills` and `frontend-design`. So those four folders are exactly what the skills CLI installed.
- For SKL-03: `vercel-react-native-skills` is byte-identical to upstream `vercel-labs/agent-skills` `485beb8`, except that `metadata.json` was not committed (F-DEP-03-002). Upstream matches: `expo-ui` at `expo/skills` `b2fdce7`, `find-skills` at `vercel-labs/skills` `773fb2c`, `frontend-design` at `anthropics/skills` `2235be7`.
- For SKL-01: `expo-native-ui` matches no commit on the default branch of `expo/skills` (F-DEP-03-001). Read its content with no assumption that the publisher wrote it. `expo-ui/scripts/list-components.js` is the only executable file vendored with the skills.
- For LNK-01: `.claude/skills/<name>` links to `../../.agents/skills/<name>` for all five skills, so every Claude Code session loads them.

<!-- source: notes/xref/DLG-02.md -->

### DLG-02 cross-references

- `moyasarHttp.ts` is the only Moyasar transport; all six call sites use it (X03).
- The refund cron: the document's "inactive" wording versus the current tree's
  "switched on 2026-11-19" is a Phase 7 check (`cron.job`, `payment-refund-worker`).
- Live checks implied: whether the `MOYASAR_PROXY_URL` secret exists, runtime version
  of hosted functions, `20261012120000` in `schema_migrations`.
- Customer-facing documents that name the proxy (`PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`
  lines 497-503) are another package (DLG).

<!-- source: notes/xref/DLG-04.md -->

### DLG-04 cross-references for other packages

- `apps/mobile/src/i18n/strings.ts:406-410` (pinned) carries a comment saying
  "No refund is promised: whether a cancelled card order is refunded
  automatically is an open owner decision", directly above strings that promise
  an automatic refund (`oc_cancelled_refund_pending_body`, line 412). The owner
  decided on 2026-11-19 (`20261018120000` header). Comment is stale; for the
  string-table package.
- `docs/ORDER_INTEGRITY_WATCHDOG.md:186-189` is cited by the refund draft as the
  place where `REFUND_STUCK` is "not implemented"; the same document now
  defines R18 at line 97 and 225. The refund draft is stale, not the watchdog
  document (see F-DLG-04-003).
- `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md` (DLG-08) is the sibling
  whose TC-1 the refund draft answers with D14. The auditor of DLG-08 should
  compare D14's "do not use for any reason" with the terms draft's wording.
- `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` (DLG-06) quotes this
  draft's old line 10; the refund draft says so itself at lines 395-400.
- `docs/readiness/20261113-card-payments-gaps.md` PG-13 ("Cancelling a paid card
  order refunds nothing", its line 143) is stale against `20261018120000`.

<!-- source: notes/xref/DLG-08.md -->

### DLG-08 cross-references

- The location-uses draft and the map-processor draft both rewrite the same live "Device location" line of `privacy_policy`; the card-payments privacy draft carries a third version. Only one can be published; OWNER_ACTIONS 43 already says to decide first.
- Terms draft TC-1 and TC-4 depend on the refund migration for cancelled paid orders (see F-DLG-08-003); owners of DOW and DMG packages should check whether it is applied live.
- `PAYMENT_ALLOW_TEST_CHECKOUT` (F-DLG-08-004) must be unset before go-live; it is a function secret, so only a Phase 7 check or the owner can confirm.

<!-- source: notes/xref/DMG-02.md -->

### Cross references from DMG-02

- `docs/MIGRATIONS.md` §31 (pinned line 4545, repeated at 4618) says order_item_notes calls `order_note_normalized` "seven times"; the file has five code references (six occurrences with one comment), and `docs/MIGRATIONS.md` row 58 and the application record say five. For the package that owns MIGRATIONS.md.
- Pointers to the reconciliation record as "latest": `README.md`, `PROJECT_STATUS.md`, `docs/README.md`, `supabase/README.md`, `docs/OWNER_ACTIONS.md` (see F-DMG-02-001).
- The eleven 2026-08-10 migrations have no row in the MIGRATIONS.md section 5 ledger by their dates; the reconciliation record is the only place their live versions appear.

<!-- source: notes/xref/DOC-02.md -->

### DOC-02 cross-references for other packages

- `docs/APP_STORE_SUBMISSION.md:900-924` and `:570-576` still say card payment
  is off and cash only; the 2026-11-24 read in `docs/PAYMENTS.md` says it is on.
  The store-form packages (`DOC-*` for `PLAY_STORE_SUBMISSION.md`,
  `store/LISTING_COPY.md`) should check the same condition (OWNER_ACTIONS 65).
- `supabase/functions/payment-initiate/index.ts` (EFP) has a testing-phase switch
  `PAYMENT_ALLOW_TEST_CHECKOUT`. Documents that call TEST checkout "refused"
  (`docs/ARCHITECTURE.md:472`) omit it. Phase 7: is the secret set today.
- `docs/APP_STORE_SUBMISSION.md:647-651` expects the reviewer test login to be
  removed by a step that lives in `docs/RELEASE_CHECKLIST.md:476`. Whoever
  audits the checklist should confirm that step is verifiable.
- Phase 7 live reads implied: `online_payment_enabled`, `variant_closing_enabled`,
  profile and order counts (A:394, A:753-754), `whatsapp_login_enabled()`.

<!-- source: notes/xref/DOC-03.md -->

### Cross-references from DOC-03

- The generated `docs/reference/environment.md` omits `MOYASAR_PROXY_URL` and `PAYMENT_ALLOW_TEST_CHECKOUT`: the generator matches only a literal `Deno.env.get('NAME')`, and both are read through named constants (`moyasarHttp.ts:47`, `paymentTestCheckout.ts:21,25`). Relevant to the generator package and to F-DOC-03-002.
- `push-dispatch` reads `EXPO_ACCESS_TOKEN` at `index.ts:222` (pinned) and `:271` (current); `BACKUP_RECOVERY.md` says it uses none. See F-DOC-03-001; GOV-03 and EFN-03 recorded related points.
- Branch deletion cascades to audit tables (`branch_delivery_events`, `branch_reference_reveals`) and `staff_branch_assignments`: F-DOC-03-005, relevant to the schema packages.
- The local chain harness stubs `cron` (schedule and unschedule only), so any runbook SQL using `cron.alter_job` cannot be executed locally.

<!-- source: notes/xref/DOC-04.md -->

### Cross-references from DOC-04

- docs/SUPABASE_API_KEYS.md:7 and :269 call the step 9 cleanup "not merged". docs/DEPLOY.md:123-126 treats step 9 as done, and src/lib/supabaseKey.ts:5-12 already has the fallback removed (git log shows #487 then #488). The owner of that document should check its header. Not a finding of this package.
- docs/DEPLOY.md:3 header dates lag later edits (sections 5, 9, 12).
- The gate scripts (audit-gate, audit-web-high, audit-mobile-high, bundle-forbidden-libs, check-workflow-pins) belong to SCR packages; they were read here only to check the document's claims.
- npm audit today reports no picomatch advisory, so both gates pass through the "exception list is now unused" branch (audit-gate.mjs:102-114).

<!-- source: notes/xref/DOC-05.md -->

### DOC-05 cross-references

Facts later packages and the cross-cutting audits can reuse. Each was read from the pinned tree; "current" means the 50a2241 tree.

| Topic                                                                       | Fact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | For                        |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Coupon percentage ceiling                                                   | `coupons` has no database CHECK above 100 for a percentage (`value numeric(10,2) check (value >= 0)` at 20260707_120400_coupons.sql:10; no later migration adds one). The only bound is `validateDraft` in src/lib/couponsApi.ts:200, and `coupons_admin_all` lets any admin session write the table directly, so a 500% row is reachable by PostgREST. The effect is a free order (clamped to subtotal), admin only.                                                                        | X01, X02, DBM              |
| Comped order refund copy                                                    | `customer_order_state` has no total or comp argument, so a paid comped order whose POS sends are exhausted is shown "Your payment will be refunded automatically" (strings.ts:399, :764) and no refund can be enrolled (`order_refund_due` needs `total > 0`, 20260724_120000:479). Unchanged in the current tree.                                                                                                                                                                           | X02, X04, state-machines   |
| Comp wiring in the money path                                               | Latest `place_order` / `compute_order_snapshot` carry `v_is_comp` at 20260924_120000 (pinned) and `place_order` again at 20261019_120000 (current only, loyalty reservation). `begin_checkout_session` is redefined in the current tree by 20261020_120000 and 20261024_120000; both keep the `order_id is not null` reuse clause that makes a retried zero-total checkout idempotent. `anonymize_account_data` is redefined by 20261023_120000 (current only) and keeps the comp deletions. | X02, delta audit           |
| POS payload money and paid flag                                             | lazywait.ts:964-1005 sends subtotal, total, discount, tax and order_delivery_fee (Q9 answered 2026-08-27); `is_paid` is sent only when `posIsPaidFlag` is true (online, paid, and a captured `payment_records` row), never for a comp.                                                                                                                                                                                                                                                       | X04, EFL                   |
| Migrations the document calls "not applied" but the ledger lists as applied | `20260920_120000_promo_disclosure_hardening` (ledger row 95, live 20260914_105232) and `20261005_120000_server_input_bounds` (row 111, live 20261113_164301).                                                                                                                                                                                                                                                                                                                                | DOC-xx migration docs, X11 |
| Payment state at the current tip                                            | docs/PAYMENTS.md (current tree) says `online_payment_enabled` was true and 19 online orders were paid on 2026-11-24, with the payment row's mode and the test-checkout secrets not read. The three documents here predate or ignore that; F-DOC-05-010 depends on the mode.                                                                                                                                                                                                                  | Phase 7 live read          |
| Moyasar tokenization facts verified against the provider's own pages        | Tokenization must be enabled per merchant; `source.save_card: true` on a payment; token charge by `source: { type: "token", token }`; 3DS not triggered by default for token payments; token fields `brand`, `last_four`, `month`, `year`, `name`; `DELETE /v1/tokens/:id`; the invoice API documents no save option.                                                                                                                                                                        | any saved-card work        |
| Mobile toolchain facts                                                      | iOS floor 16.4 comes from `expo-modules-core` 58.0.30 (`ExpoModulesCore.podspec`), not from app.json; React Native 0.88.1; `react-native-webview` 14.0.1 (apps/mobile/package.json:41,49).                                                                                                                                                                                                                                                                                                   | CFG, MOB                   |
| Checkout payment-method memory                                              | `lastPaymentMethodStore.ts` + `rememberedPreselection` (apps/mobile/src/lib/payment.ts:94) preselect a remembered online choice only; cash is never preselected.                                                                                                                                                                                                                                                                                                                             | MOB checkout package       |
| Remote branch count                                                         | The audit clone's `refs/remotes/origin` holds 84 refs (83 besides the default branch), none an ancestor of the default branch; FETCH_HEAD dates the fetch to 2026-11-25 06:40. Whether they exist live is unread.                                                                                                                                                                                                                                                                            | GOV, Phase 7               |
| Local database                                                              | The shared Postgres cluster (16-main) was down during this package (socket absent); no SQL was executed. All DOC-05 SQL statements were checked by reading the effective migration in filename order.                                                                                                                                                                                                                                                                                        | all executors              |

<!-- source: notes/xref/DOC-07.md -->

### DOC-07 cross-references

- `docs/BACKUP_RECOVERY.md:136,452` and `docs/ROLLBACK.md:174` still describe the refund worker as off (current tree); the current runbook says on. Owners of those two files should record the same contradiction (F-DOC-07-003).
- `docs/OWNER_ACTIONS.md:4977` (pinned; section 47.20, third bullet) still says "Nothing alerts on it" for duplicate payments, contradicting R15 (`20261013…_payment_refund_visibility.sql:710-720`). Not this package's file.
- `docs/PAYMENTS.md:42` and `CLAUDE.md:88` (current) are the claim that online payment is on; the live value is a Phase 7 read of `app_settings.online_payment_enabled`.
- `docs/GO_LIVE_READINESS.md:230-231` holds the admin lockout break-glass the runbook does not link.
- The `place_order` function reads `online_payment_enabled` as well as `begin_checkout_session`; payment-initiate reads neither (reads the provider row only).

<!-- source: notes/xref/DOC-09.md -->

### Cross-references from DOC-09

- `docs/LAZYWAIT.md:1338-1339` repeats the `cron.schedule('lazywait-sync', ...)`
  example that F-DOC-09-001 rejects. The package that owns `LAZYWAIT.md` should
  check it against `20260720120000_lazywait_sync_scheduler.sql:310-314`.
- `supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:24-25` says
  the trigger secret can be rotated "in the Admin UI". The Lazywait card has no
  such field (`src/components/admin/IntegrationCard.tsx:101-104`). A migration
  comment, so for DBM-03 / DBM-04 as an untrue comment.
- `lazywait.ts:44` `MAX_SYNC_ATTEMPTS = 8` is used only by a backoff unit test
  (`lazywait.test.ts:871`). Dead constant for the EFL package; it is the source
  of the "8 attempts" in the pilot runbook.
- `20260721120000_lazywait_confirmation_lifecycle.sql:695-721` still defines the
  six-argument eligibility with a delivery refusal; it was dropped and replaced
  by `20260827120000_lazywait_delivery_sync.sql:105-134` (seven arguments).
  Effective definition: the later one.
- The reaper's only production caller is `lazywait-sync` after its enabled check
  (`lazywait-sync/index.ts:35`, `:147`). With the integration off nothing sweeps
  or notifies. For X09 (concurrency and reliability) and X04.
- `whatsapp_message_logs` holds phone numbers with no retention job
  (`RECORD_OF_PROCESSING.md:55`, `:106`); `operational-history-prune`
  (`20261001120000_prune_operational_run_history.sql`) does not cover it. For X06.
- Legal rows named by `LEGAL_DOCUMENTS_AUDIT.md` need a Phase 7 read of
  `legal_documents` (document_type, version, effective_date, md5 of each
  language, no content copied): all nine, and the live value of
  `app_settings.online_payment_enabled`.

<!-- source: notes/xref/DOC-10.md -->

### Cross-references from DOC-10

- `docs/LOYALTY.md:602` and `:676-680` contradict `20260918120000` and `20260921120000`. Same defect as `F-DLG-05-001` (the draft's copy of live terms v2.2) and PG-22 in `docs/readiness/20261113-card-payments-gaps.md`. Anyone fixing the terms should fix `LOYALTY.md` in the same change.
- `LocationPickerMap.web.tsx` has no `gm_authFailure` hook and no Sentry report, unlike the native file (F-DOC-10-005). Relevant to any package auditing observability coverage.
- The Maps JS `Geocoder` call at `LocationPickerMap.web.tsx:128` depends on the Geocoding API being allowed on the live key (F-DOC-10-004): a Phase 7 dashboard check, not a repository one.
- `docs/ownership.json` rule `maps` omits the web picker and `app.json`; no rule covers `docs/NODE_VERSION.md` (F-DOC-10-007).

<!-- source: notes/xref/DOC-14.md -->

### Cross-references from DOC-14 (`docs/PAYMENTS.md`)

What this document points at, and what a later package should confirm from the other side. Every target was resolved in the pinned tree.

| From              | Target                                                                                                         | Resolves                                                   | For which package                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 26-34             | `integrations/Moyasar_API_Reference.md` sections 1.1, 3.2, 4, 6.0, 6.1, 7                                      | yes (headings at lines 117, 234, 273, 421, 432, 486)       | DLG-01 (the API reference): its section 6.2 retry ladder is what the current-tree webhook table relies on                  |
| 32                | `MIGRATIONS.md` sections 55, 56, 65, 67, 68, 70                                                                | yes (lines 7648, 7919, 8976, 9444, 9680, 10049)            | DMG-01 (`MIGRATIONS.md`) and the DBM packages: ledger rows 114-123 are the rows this document cites                        |
| 30, 1406          | `ORDER_CONFIRMATION_FLOW.md` sections 6, 6a, 11                                                                | yes (1381, 1473, 2579)                                     | DOC-12                                                                                                                     |
| 28-31, 1000, 1439 | `OWNER_ACTIONS.md` sections 15, 28, 35, 47.1-47.20, 57, 60                                                     | yes                                                        | DOW-01 to DOW-04: section 47.13 step 0 carries the unset-the-test-secret step that PAYMENTS section 7 lacks (F-DOC-14-006) |
| 294               | `SUPABASE_API_KEYS.md` section 5                                                                               | yes (redeploys heading at 316)                             | DOC-19                                                                                                                     |
| 245, 284          | `LAZYWAIT.md`, `integrations/Lazywait_API_Reference.md`                                                        | yes                                                        | DOC-08; the document says the `order_payments` entry shape is undocumented                                                 |
| 272               | `RECORD_OF_PROCESSING.md` rows 3 and 15, `legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`                         | yes (rows at lines 57 and 69)                              | DOC-17 and the legal drafts                                                                                                |
| 979, 985, 1167    | `readiness/20261113-card-payments-gaps.md`: PG-01 to PG-31                                                     | yes                                                        | DRF-03: this document's counts (31 gaps, 12 to fix, 9 to decide) are quoted from it                                        |
| 995, 1003, 1188   | `legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md` D2, D7; `store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` | yes                                                        | legal and store drafts                                                                                                     |
| 853               | `ORDER_INTEGRITY_WATCHDOG.md` section 3 (rules R14-R18)                                                        | yes (section 3 "Rules (18 supported)" at line 65)          | DOC-13 (already audited)                                                                                                   |
| 76                | `BACKUP_RECOVERY.md` section 4.3                                                                               | yes (line 215)                                             | DOC-03                                                                                                                     |
| 971               | `DEPLOY.md` section 9                                                                                          | yes (line 250)                                             | DOC-04                                                                                                                     |
| 223-228, 343-350  | code paths (mobile checkout, console components, `_shared` payment modules, seven functions)                   | yes, all present; `tap-admin-test-return` absent as stated | EFP-_, MOB-_, CON-* packages: payment code audited there should be read against section 2 and section 6 of this document   |

Back-references a later package should expect: `docs/ownership.json` rule `payments` must list the files named at 209-228 (checked by DOC-21); `CLAUDE.md` section 6 states the same decision and the same live reads as section 1 (GOV-03).

<!-- source: notes/xref/DOC-17.md -->

### Cross-references from DOC-17

- `docs/OWNER_ACTIONS.md:1922` carries the same fail-open reviewer-number query as `RELEASE_CHECKLIST.md:356` (F-DOC-17-001). The owning package must fix both. `auth.users.phone` is stored without a plus (`20260806120000_erasure_phone_normalization.sql:17,23`).
- `docs/OWNER_ACTIONS.md:119-123` still says the refund worker is expected inactive until step 47.16, while 47.16 (`:4765`) is marked DONE 2026-11-19. Same staleness as F-DOC-17-002.
- The POS-erasure gap (F-DOC-17-004) and the checkout-sessions retention gap (F-DOC-17-005) belong to cross-cutting audit X06 (privacy); the current RoP already records them.
- `20261018120000_refund_cancelled_paid_orders.sql:112-114` says the refund job was switched on 2026-11-19 but its header also says "NOT APPLIED TO PRODUCTION"; the apply state is a Phase 7 read.
- `RB:104-106` ("no SQL-standard bodies") is true today; any future `begin atomic` function would make `pg_depend` see calls and invalidate the paragraph.

<!-- source: notes/xref/DOC-20.md -->

### Cross-references: DOC-20

- `docs/WHATSAPP_LOGIN.md` names `OWNER_ACTIONS.md` sections 5, 25, 28, 35 (via the deletion doc), 48 and 16 (by implication). Section 5 is the wrong target for the test-config redeploy; the real record is section 16 row 6 (F-DOC-20-007). Sections 25 (webhook app secret), 28 (alert dispatch Vault secret) and 48 (server input bounds) resolve correctly.
- `docs/ownership.json` maps WhatsApp code to `WHATSAPP_LOGIN.md` and account-deletion code to `account-deletion-scheduler.md`, so those two are CI-guarded. `docs/ZERO_TAP_SIGN_IN.md` and `docs/lazywait-delivery-open-questions.md` are in no ownership rule (the `lazywait-pos` rule owns `LAZYWAIT.md` and the API reference only), which is how the is_paid wiring on 2026-11-19 reached code without this document being touched (F-DOC-20-001).
- Callers of the dead `serializeCreateOrder` in `_shared/lazywaitApi.ts`: its own test only (F-DOC-20-013), for the Lazywait package owners.
- `supabase/migrations/20260716…_account_deletion_scheduler_runtime.sql:4-7` header repeats the "cron job created separately" claim that `..._job.sql:62` contradicts (F-DOC-20-003).

<!-- source: notes/xref/DOC-21.md -->

### DOC-21 cross-references

For later packages and the cross-cutting audits. All paths are in the pinned
tree unless marked "current".

- **For the audit of `scripts/docs-check-ownership.mjs` (CI scripts package):**
  - the doc test is `rule.docs.some((d) => changedSet.has(d))` at line 140, so a
    rule is satisfied by any one listed document, and a document that was
    deleted counts as changed (`git diff --name-only` lists deletions), which
    was not exercised;
  - the exemption regex at line 122 is `/docs-exempt:\s*([a-z0-9-]+)\s*[—–-]\s*(.+)/gi`
    and is applied to every commit message in the range, so one commit's
    `docs-exempt: <rule-id>` exempts the rule for the whole pull request, and an
    id that names no rule is accepted silently (the map is not consulted);
  - the script has no test (no file under `scripts/` or `.github/` references
    `globToRegExp`); see F-DOC-21-005;
  - when no base ref resolves it prints a message and exits 0 (lines 93-99),
    which is a pass; `docs.yml` uses `fetch-depth: 0` to avoid that.
- **For X17 (documentation truth) and X18 (change control):** F-DOC-21-001 to
  -005 are the map's own weaknesses; `Documentation (generated + ownership)` is
  not a required status check per `CLAUDE.md` §12 (live ruleset, Phase 7).
- **For the Lazywait package (EFL) and X03/X04:** `_shared/posPaidFlag.ts` has no
  owning-document rule (F-DOC-21-003). Its document is `docs/LAZYWAIT.md`
  (`:403`, `:477`).
- **For X01:** `_shared/adminAuth.ts` is the common admin gate of seven Edge
  Functions and is on no ownership rule (F-DOC-21-003); `staff-accounts` was
  unmapped until the current tree (F-DOC-21-002).
- **For the order-integrity package:** two migrations redefine
  `public.order_integrity_watchdog()` without `watchdog` in their file name
  (`20261013120000_payment_refund_visibility.sql:290`,
  `20261016120000_refund_retry_backoff.sql:449`), so the `watchdog-rules` rule
  never matched them (F-DOC-21-004).
- **Rules naming documents:** every `docs` path of every rule exists in both
  trees. Documents that carry an ownership obligation: `PAYMENTS.md`,
  `integrations/Moyasar_API_Reference.md`, `OWNER_ACTIONS.md`, `CLAUDE.md`,
  `ADMIN_PUSH_NOTIFICATIONS.md`, `WHATSAPP_LOGIN.md`, `LAZYWAIT.md`,
  `integrations/Lazywait_API_Reference.md`, `account-deletion-scheduler.md`,
  `DISCOUNTS_CAMPAIGNS.md`, `BRANCH_ONBOARDING.md`, `LOYALTY.md`,
  `ORDER_CONFIRMATION_FLOW.md`, `ORDER_INTEGRITY_WATCHDOG.md`,
  `OPERATIONS_HEALTH_CENTER.md`, `OPERATIONS_ALERTS_DIGEST.md`, `MIGRATIONS.md`,
  `MAPS.md`, `OTP_AUTOFILL.md`, `DEPLOY.md`, `RELEASE_CHECKLIST.md`,
  `SECURITY_REVIEW.md`, `PLAY_STORE_SUBMISSION.md`, `APP_STORE_SUBMISSION.md`,
  `store/LISTING_COPY.md`, `SENTRY_WEB_OBSERVABILITY.md`; current adds
  `ARCHITECTURE.md`. Those packages should check the document still says what
  the rule's `why` says it records.

<!-- source: notes/xref/DRF-01.md -->

### Cross-references from DRF-01

For X01, X02, X10, X11, X12, X17 and the DBM and EF reviewers.

- **Online orders skip the modifier contract (X02, X10, X11).**
  `assert_order_item_modifier_contract` returns at once unless
  `payment_method = 'cash'` (`20260810132000_order_modifier_contract.sql:53`).
  `compute_order_snapshot` (last defined in `20260924120000_place_order_variant_availability.sql:857-872`)
  checks only that each modifier is active and linked to the product. Executed:
  the same modifier id three times in a `max_select = 1` group is accepted and
  priced three times. Seven migrations added after the pinned commit
  (`20261019120000` to `20261124130000`) do not touch either function. See
  F-DRF-01-001.
- **The modifier-contract suite survives its main mutant (X12).** With both
  `validate_new_order_item_modifiers_*` constraint triggers dropped, the suite
  `supabase/tests/order_modifier_contract_test.sql` exits 0, because its
  trigger-metadata check counts only bad rows among triggers that exist. See
  F-DRF-01-002.
- **`ReportsPanel.csvCell` and `branchImport.FORMULA_LEAD` are two copies of one
  rule (X10, X20).** Both use `/^[=+\-@]/`, neither covers a leading tab or
  carriage return, and `ReportsPanel` has no test for it. See F-DRF-01-003.
- **Server lifecycle is not order-type aware (X04).** `admin_set_order_status`
  (`20260918120000_loyalty_earn_on_settlement.sql:642-650`) allows
  `ready -> out_for_delivery` for any order, so a pickup order can be moved to
  `out_for_delivery`, which is a customer push status. Not a finding of this
  package; noted for the state-machine audit.
- **Cancellation earn reversal is now mostly unreachable (X02).** Since
  `20260918120000` the cancel path reverses only `earn` rows, and `earn` is
  written at delivery, which is terminal. Reachable only for legacy rows.
- **`delivery_schema_unconfirmed` exclusions (X04, X16).** The stranded-order
  health function, `20261013120000` and `20261016120000` all exclude the retired
  reason. Four historical orders are said to carry it (live count: Phase 7).
- **Records that 0002 and OWNER_ACTIONS §44 should agree on (X17, X19).** The
  article cited for "withdrawal as easy as giving consent" differs
  (IR Art 12 versus IR Arts 28-29).
- **Pinned worktree mode bits.** `git status` in the pinned worktree shows 2,152
  tracked files as modified, but for the eight DRF-01 files the difference is the
  file mode only (644 versus 755); `git hash-object` on disk equals the ledger
  blob for every one. Content is not affected.

<!-- source: notes/xref/DRF-02.md -->

### DRF-02 cross-references

Document: `docs/readiness/20261111-app-hardening-checklist.md`. What it depends
on, and what depends on it, so later packages and the cross-cutting audits can
reuse the checks. Migration versions are shortened to eight digits.

#### Outgoing (this record points at)

| Target                                                                                   | What the record needs from it                                | State on the pin                                                                                                            |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `docs/OWNER_ACTIONS.md` sections 3, 6, 7, 11, 14, 15, 28, 35, 42, 44, 46, 47, 48, 49, 52 | the owner step each action names                             | all resolve; section 50 is cited for the audit trail but holds loyalty totals, the audit trail is section 51 (F-DRF-02-002) |
| `docs/MIGRATIONS.md` ledger rows 104-121                                                 | version, apply time, row number for every applied file named | all match; rows 122 and 123 are written after the record's date and unapplied                                               |
| `docs/MIGRATIONS.md` sections 51, 53-58                                                  | "the files named here"                                       | incomplete: sections 59, 60, 63 and 68 also hold named files (F-DRF-02-002)                                                 |
| `docs/CONTRIBUTING.md:30`                                                                | "dated review evidence, immutable"                           | contradicted by the record's edit history (F-DRF-02-001)                                                                    |
| `CLAUDE.md` sections 6, 8, 12, 13                                                        | freeze superseded, ruleset five of six contexts, deploy path | consistent; the size figures it quotes are off by one commit (F-DRF-02-004)                                                 |
| `docs/BACKUP_RECOVERY.md` sections 2, 7 and the restore inventory                        | RPO and RTO, drill record, 12 jobs and 7 Vault entries       | consistent                                                                                                                  |
| `docs/SUPABASE_API_KEYS.md` section 3 ("Progress, 2026-11-18" at line 165)               | key switch-over steps                                        | resolves                                                                                                                    |
| `docs/LAZYWAIT_PILOT.md:64`                                                              | token-rotated checkbox                                       | unchecked, as stated                                                                                                        |

#### Incoming (what points at this record)

| Source                                              | Line                        | What it says                                     | Result                                            |
| --------------------------------------------------- | --------------------------- | ------------------------------------------------ | ------------------------------------------------- |
| `docs/README.md`                                    | 127                         | "as it stood on 2026-11-12"                      | stale: the file runs to 2026-11-18 (F-DRF-02-001) |
| `docs/DEPENDENCY_ADVISORIES.md`, `docs/LAZYWAIT.md` | search hit on the file name | not read in this package                         | left to DOC packages                              |
| `results/findings/GOV-02.md`                        | 106                         | quotes `:154` and `:180` for the ruleset re-read | both lines exist and say what is quoted           |
| `results/cross/X17-documentation-truth.md`          | 79                          | quotes `:243` on the unread secrets              | exists and says what is quoted                    |

#### Facts a later package can reuse

- The record's per-ID ledger of owner work is the checklist's "Remaining" table
  (`:61-77`); it omits P05 native, the S05 payment-return review and several
  decisions (F-DRF-02-005).
- The record never assessed the Moyasar-only payment set (`:204`, `:242`). Any
  claim in it about webhooks, refunds or payment calls predates the rewrite.
- `src/components/DatabasePlayground.tsx` still ships a prototype panel with a
  connection-string literal (F-DRF-02-003). Candidate for the dead-code audit
  (X20) and for the console packages.

<!-- source: notes/xref/DRF-03.md -->

### Cross-references from DRF-03

Leads for other packages and cross-cutting audits. Each was seen while reading
the card-payment gaps register and its fact-check, and each was confirmed at the
lines given in the pinned tree. None is a finding of DRF-03 unless a finding ID
is named.

- **`CLAUDE.md:90` points at the gaps register as the thing to read "next"** and
  says the next step is 47.10 (the two proxy emails). At the pinned tree
  `docs/OWNER_ACTIONS.md:4763-4767` records 47.16 (refund job on) done on
  2026-11-19, and the register itself is stale for PG-07 and PG-13
  (F-DRF-03-002). The same paragraph survives at `CLAUDE.md:99` in 50a2241. For
  GOV-03 and the claims register of `CLAUDE.md`.
- **`docs/OWNER_ACTIONS.md:4876-4879` (47.18 step 4)** still says "Read 47.20
  first: cancelling the order does not refund it", while 47.20
  (`:4942-4947`) says a cancelled paid card order is refunded automatically once
  `20261018…_refund_cancelled_paid_orders` is applied, and staff must not also
  refund by hand. Two passages of one document disagree. For DOC and DOW
  packages that own `OWNER_ACTIONS.md`.
- **`docs/MIGRATIONS.md` section 70 and ledger row 123 (pinned)** say the
  migration is "WRITTEN 2026-11-19, NOT APPLIED". The current ledger
  (`docs/MIGRATIONS.md:1826` in 50a2241) says it was applied (live version
  stamp on 2026-11-19) and found by a live read on 2026-11-22 without having
  been recorded. For the DMG packages and X03; the Phase 7 live read should
  confirm the stamp.
- **`supabase/functions/_shared/lazywait.ts:998-1000`** says "`is_paid` is still
  NOT sent" while `lazywait.ts:962` sends it when `input.isPaid` is a boolean
  and `lazywait-sync/index.ts:325-347` passes `isPaid` for a certain card
  payment (#503). A comment that no longer matches its code. For EFL-01 to
  EFL-05; the surrounding comment block `lazywait.ts:462-482` should be read
  with it.
- **`supabase/functions/_shared/paymentTestCheckout.ts` (pinned)** let the bare
  secret `PAYMENT_ALLOW_TEST_CHECKOUT = 'true'` admit every signed-in customer to
  TEST-mode card checkout. The current tree requires a listed customer id. See
  F-DRF-03-003; the code finding belongs to the EFP packages and X03.
- **PG-05 remainder (`total mod 0.10`)** touches three money-path functions:
  `compute_order_snapshot` and `place_order` (floor of total over 0.10) and
  `begin_session_attempt` / `begin_payment_attempt` (minimum 1.00). For DBM-27,
  DBM-32 and X02; reproduction in F-DRF-03-001. The same remainder also reaches
  a cash order as a payable amount of 0.01 to 0.09; whether the cash path or the
  POS accepts such a total was not checked here.
- **The register's live claims** (G:89-94, 125, 130-136, 143, 156-160, 164-165)
  are listed in `results/notes/claims/DRF-03.md` as Phase 7 items. Read-only
  aggregates would settle: cron job state for `payment-refund-worker`, whether
  `PAYMENT_ALLOW_TEST_CHECKOUT` and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` are
  set (names only, never values), `online_payment_enabled`, the payment row's
  mode, `operations_alert_settings.external_dispatch_enabled`, and live
  `payment_records` / `order_refunds` counts.

<!-- source: notes/xref/DRF-04.md -->

### Cross-references from DRF-04 (card-payments reviews and generated reference)

What these seven files point at, and what a later package should confirm from the other side. Targets were resolved at `04eb351`, at the pin `fe53628` and at the tip `50a2241`.

| From                                     | Target                                                              | Resolves                                                                                                       | For                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `privacy_policy.review.md:16-32`         | `anonymize_account_data` and the payment_records foreign keys       | yes; defect real at the pin                                                                                    | F-DBM-04-001 (fixed at the tip by the 20261023 payment_records_retention_and_limits migration; whether applied in Production is unknown) |
| `store_answers.review.md:82`             | `begin_checkout_session` has no phone-verified or order-limit check | yes; true at the pin and at the tip                                                                            | PG-17 in `results/cross/X03-payments-refunds.md`; the DBM package that owns the 20260826 and 20261020 definitions                        |
| `privacy_policy.review.md:60-62`         | `paymentSync.ts` update-online-payment call                         | removed at the pin; helper `lazywaitApi.ts:642` remains                                                        | F-DOC-14-008, X03 PG-09                                                                                                                  |
| `proxy_comparison_pricing.review.md:116` | runtime 1.68.0 against 1.69.0, `moyasarHttp.ts:24`                  | the comment still says 1.68.0                                                                                  | F-DLG-02-006, F-DOC-14-010                                                                                                               |
| `payment_policy.review.md:33-41`         | saved payment session, `pendingSession.ts`, `CheckoutScreen.tsx`    | yes; `abandon` exists but only for a changed cart                                                              | PG-04 in X03; the mobile checkout package                                                                                                |
| `payment_policy.review.md:26-32`         | `compute_order_snapshot` loyalty cap                                | yes, 20260924 place_order_variant_availability migration lines 460-463                                         | the DBM package for that file, F-DRF-04-002                                                                                              |
| `docs/reference/README.md:26`            | `package.json` script `docs:check`, `scripts/docs-generate.mjs:696` | yes                                                                                                            | the SCR package that audits the generator (F-DRF-04-003)                                                                                 |
| `docs/reference/app-surface.md:19-23`    | `apps/mobile/src/app` route files and `returnPath.ts:29-34`         | yes                                                                                                            | the mobile routing package (F-DRF-04-005)                                                                                                |
| `docs/reference/ci-and-scripts.md:17-28` | `.github/workflows/*.yml`                                           | yes, ten of ten                                                                                                | the CIW package                                                                                                                          |
| `docs/reference/*.md` (all three)        | `scripts/docs-generate.mjs --check`                                 | passes at the pin and the tip; fails when a generated file is edited (seeded and reverted in a scratch export) | the SCR package: the generator is where F-DRF-04-004 and F-DRF-04-005 are fixed                                                          |

<!-- source: notes/xref/DRF-05.md -->

### DRF-05 cross-references

- Regeneration at pinned fe53628 (git archive into scratch, `node scripts/docs-generate.mjs`): all four files byte-identical to the tree; `--check` prints "Generated documentation is up to date." At the current tip 50a2241 `--check` also passes; the files differ from the pinned ones only by ordinary drift (169 migrations, 323 TS test files, 106 SQL suites).
- Generator source is `scripts/docs-generate.mjs` (audited in its own package). Defects F-DRF-05-001..004 and 006/007 are generator-pattern defects: lines 567 (env), 358-372 (database), 300-306 (privilege).
- The local `sma_chain_template` was built from the CURRENT tip chain (it holds 2 tables and 9 functions the pinned doc cannot know). Comparisons against it are valid only where noted; policy and trigger facts for push_devices, lazywait_catalog_* and validate_new_order_item_modifiers_* were re-confirmed in pinned migration text.
- Needed by later packages: `PAYMENT_ALLOW_TEST_CHECKOUT` and `MOYASAR_PROXY_URL` are Edge Function secrets absent from environment.md; the secrets audit (X07) should list them from code, not from this reference.
- `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql` are quarantined in `.github/sql-ci/known-failing.txt` yet listed as suites in testing.md.

<!-- source: notes/xref/E2E-01.md -->

### E2E-01 cross-references

Leads for other packages. Each is an observation from this package's reading,
not a finding of this package.

- **For the DB packages (app_settings grants).** `anon` can read
  `public.app_settings.payment_updated_by`, the id of the staff user who last
  changed payment settings. Measured on a clone of `sma_chain_template`:
  `has_column_privilege('anon','public.app_settings','payment_updated_by','select')`
  returned `t`, and `e2e/fixtures/guest-catalog.json:248` shows the column in
  the guest export (null in the seed). Table-level grants on `app_settings`
  are the reason (CLAUDE.md §8, on the 2026-09-26 `variant_closing_enabled` migration). Whoever owns the
  `app_settings` migrations should decide whether a staff id belongs in a
  guest-readable row.
- **For the mobile and console packages (currency mark).** `design-system/money.ts:6-8`
  says the visible mark is the SVG and "never the letters SAR".
  `apps/mobile/src/utils/format.ts:22` and `src/utils/calculations.ts:71` still
  build strings ending in `SAR` or `ر.س`. Check where those strings are shown.
- **For the CI package.** `e2e/guest-journey.spec.ts` ignores PostgREST query
  strings (F-E2E-01-005), so the CI step at
  `.github/workflows/production-gates.yml:95` does not cover a guest select
  that names a column `anon` cannot read.
- **For the console PWA (W packages).** `public/sw.js` is registered at scope
  `/` by `src/lib/pwa/registerServiceWorker.ts:24`, so it also controls the
  customer export under `/app`. It has no `fetch` handler, so this is harmless
  today; a future fetch handler would have to exclude `/app` explicitly.

<!-- source: notes/xref/EFA-01.md -->

### Cross-references from EFA-01

- `account-delete-process/index.ts:109-118` feeds `classifyBlockers`; the online-pending count at `:112-113` has no `orders.status` filter (F-EFA-01-001, gap PG-23 in `docs/readiness/20261113-card-payments-gaps.md:159`). The package that owns `account-delete-process` should cite this finding rather than open a duplicate.
- `account-delete-request/index.ts:18` uses `authOwnedFactors` and `passwordReauthUserMatches`; `:152` kicks `account-delete-process` with `serviceCallHeaders`. `account-delete-scheduler/handler.ts:10,47` uses `secretKey`, `serviceCallHeaders`, `withoutOpaqueBearer`.
- `auth-send-sms-whatsapp/index.ts:40` reads the body with `req.text()` before `verifyStandardWebhook` at `:59`; the secret comes from `SEND_SMS_HOOK_SECRET` or `secret_config.send_sms_hook_secret` (`:53-54`). No size cap (F-EFA-01-003).
- `isServiceCall` receivers: `account-delete-process`, `admin-push-dispatch`, `operations-alert-dispatch`, `push-dispatch` (as `isServiceRoleCall`). Service-call senders: `account-delete-request`, `account-delete-scheduler`, `lazywait-sync` (to `push-dispatch`). `order-intake` and `_shared/paymentSync.ts` call `lazywait-sync` with the publishable key plus `x-sync-secret`.
- `decideAdminAuthorization` callers: `staff-accounts`, `email-test-config`, `whatsapp-test-config`, `payment-test-config` (`index.ts:72`), `push-dispatch`, `admin-push-dispatch`, `operations-alert-dispatch`. `lazywait-catalog/index.ts:37-39` gates on `is_admin()` inline and no test pins it (F-EFA-01-007).
- The SQL harness replaces `public.jwt_has_aal2()` with `select true` (`.github/sql-ci/harness.sql:61`), so no SQL suite run on the chain exercises the AAL2 half of `is_admin()`. SQH-01 and X01 should note it; this package restored the real body in a disposable clone to measure it.
- Tests in this package import `./apiKeys.ts` with the `.ts` suffix and the others without; both resolve under Vitest 4.1.12.

<!-- source: notes/xref/EFA-02.md -->

### Cross-references from EFA-02

For the packages that audit `order-intake` (EFO or EFL), the account-deletion
functions (EFA-03), the WhatsApp webhook, the admin push and alert senders
(EFN) and the payment functions (EFP).

- **`order-intake`.** It is the only importer of `_shared/rest.ts`. The
  service identity is used only for `integration_settings`
  (`order-intake/index.ts:290-299`); `place_customer_order` and the re-read run
  as the caller (`:232`, `:308`, `:421`). A POST is never retried, so a
  transport failure after the server committed the order returns 400 to the
  app while the order exists; recovery rests on `p_idempotency_key`. On a
  non-JSON error body `error.message` can be an empty string, and `:316` would
  return `{ error: '' }` at 400. The transport-failure message
  (`rest.ts:373`) is `<name>: <message>` from Deno's fetch and is returned to
  the app verbatim.
- **`account-delete-scheduler/handler.ts:9-10`.** It builds its own
  service-role client from `npm:@supabase/supabase-js@2` and `apiKeys.ts`
  instead of `adminClient()`. Check it has the same `persistSession: false` and
  `withoutOpaqueBearer` settings (a second copy of one rule).
- **`whatsapp-webhook/index.ts:76`.** The only guard that its log line carries
  no phone number is a test that does not check it (F-EFA-02-001).
- **`adminPush.ts:322-324`, `smtpTarget.ts:105-119`.** Both depend on
  `publicHost.ts`. Neither DNS result is checked, which the module says. SMTP
  with `SMTP_ALLOWED_HOSTS` unset accepts any public name, including one that
  resolves to a private address (`10.0.0.5.sslip.io`); confirm the alert
  dispatcher's documented precondition holds before mail is turned on.
- **`functionRegion.ts`.** The three internal calls (`order-intake:366`,
  `paymentSync.ts:64`, `lazywait-sync:809`) use raw `SUPABASE_URL`; the URL is
  not caller-influenced.
- **`deploy-functions.yml`.** `deployFunctionsWiring.test.ts` runs `jwt_flag`
  for all 24 function directories and passes; config.toml has 13 functions at
  `verify_jwt = false`.
- **`record_order_sync`.** Still defined by
  the 2026-07-07 `payments_and_sync` migration, `service_role`-only on the chain, no
  call site in the tree. Dead RPC; whether it is still live in Production is
  unknown (no live read made).

<!-- source: notes/xref/EFA-03.md -->

### Cross-references from EFA-03

- `whatsapp-verify-otp/index.ts:40-55` uses the same read, compare, increment, consume pattern as `account-delete-request/index.ts:35-47`. F-DBM-03-001 (database side, verify-otp caller) and F-EFA-03-001 (deletion caller) are one root cause; a fix to the RPCs needs both callers changed. X01 should treat them together.
- `auth-send-sms-whatsapp` delivers to `normalizeSaudiPhoneE164(payload.phone)` and never checks the payload phone is canonical, so `auth.users.phone` can hold `5…` or `96605…` forms (F-EFA-03-002). Any SQL that matches customers by `auth.users.phone` or `profiles.phone_number` without `normalize_ksa_e164` will see these as different people; `claim_comp_membership` does normalise.
- `_shared/whatsappSend.ts` is bundled into `auth-send-sms-whatsapp`, `whatsapp-send-otp`, `account-delete-request`, `whatsapp-test-config` and `whatsapp-verify-otp` (verified by grep of importers); `normalizePhoneE164` is used by `account-delete-request:90` and `whatsapp-test-config:44`.
- `resolvePepper` can write `integration_settings.secret_config` on the login path when no pepper is configured (F-EFA-03-003). X07 should read whether `WHATSAPP_OTP_HMAC_SECRET` is set (name only).
- `otp_begin_send` does not release the shared budget when delivery fails (`20260831130000_otp_login_rate_limit.sql`, comment in the body); the login hook does release. Deletion and phone-verification sends therefore spend budget on Meta outages.
- `staff-accounts/audit.ts` records only password resets and deletions (`record_admin_action` allow-list `20261007120000_audit_trail.sql:259`); EFA-04 should confirm that staff creation and role changes are captured by the table triggers instead.
- `account-delete-scheduler/handler_test.ts` was not executed in this package (no `deno`); CI runs it at `.github/workflows/production-gates.yml:121`.

<!-- source: notes/xref/EFA-04.md -->

### Cross-references from EFA-04

- `apps/mobile/src/services/api.ts:692-693` claims `whatsapp-send-otp` keeps a caller in the admin test send (`src/lib/api.ts`). False: `src/lib/api.ts:490` invokes `whatsapp-test-config`. The package owning the mobile `api.ts` should cite F-EFA-04-003.
- `mark_phone_verified` (latest body in the chain template) calls `claim_comp_membership(p_user_id, p_phone)`. Any path that marks a phone verified also binds unclaimed comp-by-phone rows; X02 (money) should include `whatsapp-verify-otp` among comp-claim entry points (F-EFA-04-001).
- `_shared/whatsappSend.ts:83-93` `resolvePepper` generates and writes a pepper when none exists, with `{ ...secretConfig, otp_hmac_secret }` and an unchecked update: two concurrent first sends can each hash with a different pepper (one challenge then never verifies), and the spread can overwrite a concurrent edit to other `secret_config` keys. Reached from `whatsapp-verify-otp` through `getOtpPepper` too. For the package that owns `whatsappSend.ts`.
- `_shared/whatsappSend.ts:209-214` does not read the `record_whatsapp_message` error, unlike `whatsapp-webhook/index.ts:60-77`.
- `otp_begin_send` and `otp_reserve_send` share `pg_advisory_xact_lock(hashtext(p_phone)::bigint)` and the `otp_send_reservations` table; every send from this package spends the login budget (F-EFA-04-011).
- `whatsapp_message_logs` has no retention job; `anonymize_account_data` is its only deleter (F-EFA-04-008). The data-retention cross audit should take it.
- `staff-accounts` relies on `profiles.id -> auth.users ON DELETE CASCADE` and `staff_branch_assignments.user_id -> profiles ON DELETE CASCADE`; `role_change_audit` FKs are `ON DELETE SET NULL`, so deleting a staff account keeps its audit rows with a null target.
- Console callers: `src/lib/staffAccountsApi.ts:33-67` (surfaces only `error`), `src/components/admin/StaffAccountsSection.tsx:88-136`; `src/lib/api.ts:489-497` for `whatsapp-test-config`.

<!-- source: notes/xref/EFL-01.md -->

### Cross-references from EFL-01

These are for later packages. Each item was seen while checking
`lazywait.test.ts` against the code it tests. None is an EFL-01 finding except
where one is named.

#### For EFL-02 (`supabase/functions/_shared/lazywait.ts`)

- Dead exports. `classifyLazywaitError` (`:259`), `computeBackoffMs`
  (`:1080`) and `MAX_SYNC_ATTEMPTS` (`:44`) have no caller outside tests.
  `retryAfterMs` (`:1110`, `:1190`) is computed but never read. The comment at
  `:86` still reasons about `classifyLazywaitError(0)`. See F-EFL-01-002.
- `isAllowedLazywaitHost` (`:228-246`) accepts any `LAZYWAIT_ALLOWED_HOSTS`
  entry unvalidated. Measured with the entry `com`: `https://attacker.com/v1`
  resolves. The variable needs deploy-level access to set. See F-EFL-01-004
  for the test gap.
- Stale comments about `is_paid`. `:461-465` says "the live worker
  deliberately does not set it" and `:998-1000` says "`is_paid` is still NOT
  sent". The worker has set it via `posIsPaidFlag` since #503
  (`lazywait-sync/index.ts:247`, `:347`). See F-EFL-01-003.
- `lazywaitFetch` (`:1140-1207`) calls `fetch` with the default redirect mode
  and a Bearer header. Whether Deno strips `Authorization` on a cross-origin
  redirect from an allowed host was not verified. Worth an explicit
  `redirect: 'manual'` or `'error'` check. Also for X07.
- `computePosNextAttempt` (`:363-372`) matches `public.pos_next_attempt_at` on
  its offsets (read on a clone of `sma_chain_template`). The SQL helper has no
  deadline argument, so "Mirrors" at `:356` covers the offsets only.

#### For EFL-05 (`supabase/functions/lazywait-sync/index.ts`)

- `reqMeta` (`:568`) is `{ order_items_count, branch_id }` today, which is
  correct. The only test guarding it is weak (F-EFL-01-001). `trimmedResponse`
  (`:562-567`) logs `posWarnings(res.data?.warnings)`. Whether POS warnings can
  echo customer fields was not checked.
- Two Create Order POSTs per attempt are possible (`:543`, `:549`, the
  `order_payments` retry). Confirm that the second fires only on the 400 the
  §5.4 POS lens names.

#### For EFL-03 (`lazywaitApi.test.ts`, `lazywaitApi.ts`)

- The `items.json` fixture is not the Production item shape
  (F-EFL-01-005). The `createItem` serializer in `lazywaitApi.ts:683-699` also
  writes `category_id` and `priceWithVat`. Check it against the reference
  `:229-262`.

<!-- source: notes/xref/EFL-02.md -->

### EFL-02 cross-references

- **Docs package owning `docs/integrations/Lazywait_API_Reference.md`.** Two
  statements there are stale at the pinned commit. `:191` says `is_paid` is
  "not wired to the live worker", and `:212` says it is "Still not sent".
  `lazywait-sync/index.ts:347` passes `isPaid: posIsPaid`, and `:539` attaches
  `order_payments`. The table at `:94` is headed "What we send
  (`paymentSync.ts`)" for update-online-payment, a call #511 removed
  (`paymentSync.ts:9-12`). Same defect as F-EFL-02-001 and F-EFL-02-002 on the
  module side.
- **EFL-05 (`lazywait-sync`).** The 400-retry without `order_payments`
  (`:542-551`) sends Create Order a second time. That is safe only if a 400
  always means "not created"; this module's `classifyCreateOrderResult` already
  treats every 4xx as terminal (`lazywait.ts:349-351`). Also check that the
  worker never passes a path not starting with `/` into `lazywaitFetch`; the
  module concatenates `${base}${path}` (`lazywait.ts:1165`).
- **EFL-05 (`lazywait-webhook`).** `verifyWebhookSignature` has no timestamp
  or nonce. Replay protection, if any, must be in the handler.
- **EFL-03 (`lazywaitApi.ts`).** It imports `serializeCreateOrderItem`,
  `round2`, `LazywaitConfigError` and the input types from this module, and its
  own redirect behaviour should be checked with F-EFL-02-004.
- **Delta / fix work.** Any fix to F-EFL-02-004, F-EFL-02-005 or
  F-EFL-02-006 changes code shared by three deployed functions, so each needs
  a redeploy, which is a §5 action.

<!-- source: notes/xref/EFL-03.md -->

### Cross-references from EFL-03

Seen while auditing `lazywaitApi.ts` and its tests. None is an EFL-03 finding
except where one is named.

#### For EFL-02 (`supabase/functions/_shared/lazywait.ts`)

- `buildCreateOrderPayload` refuses a delivery fee on pickup (`:1017`), but the
  comment at `:996-998` still says "`is_paid` is still NOT sent", already
  recorded by EFL-01 (F-EFL-01-003).
- `lazywaitFetch` (`:1140-1207`) is the only transport, and the typed client
  adds nothing to it: redirect handling is as EFL-01 noted.

#### For EFL-04 and EFL-05 (`posPaidFlag.ts`, `lazywait-sync/index.ts`)

- The worker attaches `order_payments` at `lazywait-sync/index.ts:539` and
  resends once without it only when `res.status === 400` (`:544-550`). The typed
  client has neither, so `docs/LAZYWAIT.md:1245-1247` ("cannot drift from the
  worker's payload") overstates (F-EFL-03-004).
- `lazywait-sync/index.ts:35` returns `json({ status: 'disabled', reason: ... })`
  before the base-URL guard. That line is what makes the wiring tripwire's
  early-return regex pass on its own (F-EFL-03-001).

#### For the catalog and admin packages (`lazywait-catalog`, `src/**` mapping UI)

- `lazywait-catalog/index.ts` uses `lazywaitFetch` directly and does not use the
  typed client's `listItems` and the like. The product, category and add-on
  write builders in `lazywaitApi.ts:681-845` have no caller; their field names
  differ from the observed item shape (F-EFL-03-010).

#### For X07 (outbound requests)

- No deployed code path reaches `/pos/orders/void-all`, the bulk-delete
  endpoints or `/pos/orders/update-online-payment`. A grep for those four path
  strings over every `.sql` and non-test `.ts` file under `supabase/` matched
  `lazywaitApi.ts` (the positive control) and, otherwise, only comments:
  `moyasarVerify.ts:509`, `posPaidFlag.ts:63`, `:71`, `:77` and
  `paymentSync.ts:10`, each saying the update-online-payment call was removed.
  No migration names them, so `pg_net` does not call them by these paths.

#### For CI (`CIW-*`)

- `deno check` covers only `supabase/functions/*/index.ts`
  (`production-gates.yml:113`), so a `_shared` module no handler imports is
  never typechecked (F-EFL-03-002).

<!-- source: notes/xref/EFL-04.md -->

### Cross-references from EFL-04

For other packages. Each item was read at the cited lines but not audited
here.

- **EFL-05, `lazywait-sync/index.ts:545-551`.** The retry without
  `order_payments` runs a second POST of up to 15 s without re-checking the
  local deadline guard at `:507-524`. A first POST that took about 15 s and
  returned 400 just before `pos_sync_deadline_at` sends the second one after
  it. The ten-minute bound is documented as "never POST past the absolute
  deadline" (`:472-473`). Small window. Worth a look with F-EFL-04-005.
- **EFL-05, same lines.** On the retry path `orderPaymentsOutcome` records
  `dropped_after_400` even when the second POST also fails for an unrelated
  reason. `lazywaitOrderPayments.test.ts:182-190` pins that wording, so the log
  reads as if the payment line caused a refusal it may not have caused.
- **DBM (importer), `…_import_lazywait_addon_groups.sql:352-353`,
  `:407-408`.** The raw-payload boolean fallback casts unparsed vendor values
  and can abort the import (F-EFL-04-001). The fix probably belongs there.
- **EFA-02, `webhookReliabilityWiring.test.ts:97`.** The test is named "logs
  through syncLogOutcome, so no phone number can reach the log line", and
  `whatsapp-webhook/index.ts:73-74` says the same. `syncLogOutcome` bounds
  the message but does not redact it (`syncLog.ts:18-20` says a message can
  quote the offending row). For `record_whatsapp_message`, a plain insert into
  text columns, no Postgres `message` quoting the phone was found, so the
  practical risk looks nil. The test name claims a barrier that does not
  exist.
- **EFL-03, `__fixtures__/lazywait/items.json`.** `IT_JUICE` carries a flat
  `price`, which contradicts `lazywaitCatalog.ts:191-192` (F-EFL-04-002). The
  fixtures are synthetic, not captured responses, so they cannot settle the
  real envelope shapes (F-EFL-04-006).

<!-- source: notes/xref/EFL-05.md -->

### Cross-references from EFL-05

- `lazywait-sync` depends on `aa_normalize_known_pos_failure_for_manual_resend`
  and `normalize_manual_pos_sync_notification`
  (the 2026-08-13 migration `…_manual_only_pos_resend.sql`) to neutralise its own retry
  schedule and `pos_retrying` event. Whoever audits that migration and
  `push-dispatch`: the worker's comments still describe the pre-2026-08-13
  model (F-EFL-05-003).
- `lazywait-sync` ignores read errors on `branches` and `order_items`
  (F-EFL-05-001). `_shared/__fixtures__/handlerFakes.ts` (EFL/other package)
  cannot model a failing table read, so no test can cover it today.
- `docs/LAZYWAIT.md:1113-1117` repeats the webhook's per-event handling claim
  (F-EFL-05-005), for the docs package.
- `lazywait-webhook` writes `orders.updated_at`, which
  `reap_stale_lazywait_syncs` uses as its staleness clock (F-EFL-05-009), for
  the DBM package that owns the reaper.
- `/crm/customers/search` is called by `lazywait-sync` but is absent from
  `docs/integrations/Lazywait_API_Reference.md` (F-EFL-05-007).

<!-- source: notes/xref/EFN-01.md -->

### Cross-references from EFN-01

For EFN-02 (`admin-push-dispatch`, `webPush.ts`, `smtpTarget.ts`,
`email-test-config`):

- `admin-push-dispatch/index.ts:439` feeds queued rows through
  `requestFromQueueRow` with no size check; an oversized notice throws inside
  the send `try` and is counted as a per-device failure (F-EFN-01-002).
- TTL from a direct request is not range-checked in `adminPush.ts`; the only
  clamp is `webPush.ts:397` (0 to 86400). Confirm it stays.
- `email-test-config/index.ts` reads `pub.reply_to` raw into `replyTo` and
  `payload.to` is checked only by `EMAIL_RE`; neither is a connection field
  and `emailTestConfigWiring.test.ts` does not cover them. Check header
  injection in denomailer.
- `admin-push-dispatch` is loadable through `__fixtures__/handlerFakes.ts`
  (probed: service-role queue POST answers `200 not_configured`); the fake
  lacks `.delete()`.

For EFN-03 (`push-dispatch`, `operations-alert-dispatch`):

- `push-dispatch/index.ts:571-615`: the cancelled-order skip reads
  `orders.status` before the claim; the pre-send fence
  (`validate_pos_sync_notification_before_send`) does not re-check it
  (F-EFN-01-006).
- `operations-alert-dispatch/index.ts:249, :268, :279`: three completion writes
  carry the fencing token; the wiring test would not notice one being dropped
  (F-EFN-01-003).

For DBM / X01 (admin push migrations):

- `save_admin_push_subscription` checks only non-empty endpoint, p256dh and
  auth after `is_admin()`, and its upsert on `endpoint` REASSIGNS an existing
  row to the calling admin (body comment, clone). An admin who knows another
  admin's endpoint can take that device over; endpoints are capability URLs.
- `products.name_ar/name_en`, `product_variants.name_*`, `branches.name_*` are
  unbounded `text` (clone), which is what lets closure copy exceed the Web Push
  record (F-EFN-01-002).
- The `claim_admin_push_notifications` signature defaults `p_max_attempts` to 3;
  the handler never passes it.

For CIW / X05 (gates):

- Nothing type-checks `supabase/functions/**/*.test.ts`: `tsconfig.json`
  excludes `supabase/functions`, and `deno check` covers only
  `supabase/functions/*/index.ts` (`production-gates.yml:113`) (F-EFN-01-001).

<!-- source: notes/xref/EFN-02.md -->

### Cross-references from EFN-02

- `_shared/adminPush.ts:320` (EFN-01) says "None of the four push
  services", but `DEFAULT_PUSH_SERVICE_HOSTS` (`:260-266`) has five. The same
  miscount is in `admin-push-dispatch/index.ts:85` (F-EFN-02-005).
- `verify_admin_push_dispatch_signature`
  (`…_admin_push_closure_notifications.sql:551-603`, DBM) records
  no nonce and signs only `nonce.timestamp`. The comment at `:546` says
  `verify_operations_alert_dispatch_signature` (`…_operations_alert_dispatch_scheduler.sql`) has the same
  shape. EFN-03 and the DBM packages should check whether a replayed header set
  there lets a caller drive a body-selected action (F-EFN-02-001).
- `admin-push-dispatch` accepts `mode: 'direct'` from the `scheduler` caller,
  while the pg_cron driver (`…_admin_push_closure_notifications.sql:709`) only ever sends
  `mode: 'queue'`. EFN-01 owns `mayDrainQueue` and `scopeFor`
  (`adminPush.ts:35-61`).
- `public/sw.js:56-59` keeps a notification click on the same origin and away
  from `/app`. That is the only bound on the `url` field `parseNotificationRequest`
  accepts unvalidated (`adminPush.ts:170`). The web/PWA package should confirm
  it.
- `email-test-config` passes `from_name`, `from_email` and `reply_to` from
  `integration_settings.public_config` to denomailer unescaped
  (`email-test-config/index.ts:79`, `:92-94`). So does
  `operations-alert-dispatch` through `parseSmtpTarget` (EFN-03 to confirm). The
  console form that writes those fields is in a WLB/W* package.

<!-- source: notes/xref/EFN-03.md -->

### EFN-03 cross-references

- **EFL (`lazywait-sync/index.ts:795-830`)**: the `pos_sync` drain aborts its
  call to `push-dispatch` after 8 s (`AbortSignal.timeout(8000)`), while
  `push-dispatch` allows each Expo chunk 10 s. Whether the edge runtime keeps
  running the abandoned request, and therefore whether a slow send still
  finalizes, belongs to that package.
- **WAD (`src/lib/api.ts:983-996`, `src/context/AppContext.tsx:266-267`)**: the
  console's `setStatus` is the only caller of `push-dispatch` `order_status`,
  fire-and-forget. Check whether the console can write the same status an order
  already has, which is the only way the `received` push is reachable
  (F-EFN-03-006). The comment at `api.ts:989-992` says "a repeated call never
  double-sends", which F-EFN-03-004 contradicts.
- **GOV-03 (CLAUDE.md §7)**: two claims there are wrong at this tree: that
  `order-intake` and `lazywait-webhook` use the service-role path of
  `push-dispatch` (F-EFN-03-003), and that `received` is reached by "a real
  transition made by a human" (F-EFN-03-006).
- **EFN-02 (`_shared/smtpTarget.ts:106-107`)**: `from_email` and `from_name`
  are only trimmed; control characters pass (F-EFN-03-012).
- **DBM (migration `20260903120000_operations_alert_email_dispatch.sql` and
  the producers of `operations_alert_outbox`)**: `subject_safe` is written
  into a raw `Subject:` line by denomailer (`client/basic/client.ts:99`).
  Confirm the producer strips CR/LF from it.
- **X-audit on alerting**: F-EFN-03-001 and F-EFN-03-002 together mean an SMTP
  outage of roughly 25 minutes permanently drops queued alert mail; whether the
  in-app inbox or a health monitor would surface that is a cross-cutting
  question.

<!-- source: notes/xref/EFP-01.md -->

### Cross-references from EFP-01

For later packages. Each item was observed while checking the payment fakes
against the effective SQL; none is a finding of EFP-01 except where noted.

#### For the DBM owner of `20261003120000_moyasar_only_payments.sql`

- `confirm_order_payment` (effective definition at `:2170`) inserts a `failed`
  `payment_records` row on an amount mismatch and then raises, which rolls the
  insert back. Measured on a clone of `sma_chain_template`: after
  `confirm_order_payment(order, 'moyasar', 'pay_mismatch', 49.00, null)` against
  a 50.00 order raised `Payment amount 49.00 does not match order total 50.00`,
  `select count(*) from payment_records where provider_ref = 'pay_mismatch'`
  returned `0`. The insert is dead code; any reader who expects a durable record
  of a mismatched payment will not find one. Check whether a caller relies on it.
- `begin_session_attempt` (`:225`) writes `update public.checkout_sessions set
status = 'expired'` and then raises `Checkout session expired`; the same
  rollback makes that update dead (not executed here, same mechanism).
- Both raise `Order % not found` / `Checkout session % not found` with no
  errcode, so the SQLSTATE is `P0001` (measured for `confirm_order_payment`),
  the same code as the deliberate refusals.

#### For the package that owns `payment-refund/index.ts`

- Since `20261016120000`, `finalize_order_refund(p_status => 'pending')` on a
  refund's tenth attempt writes `failed` (`retry_limit_reached` or the release's
  own code). The worker pushes `outcome: 'pending'` for every release
  (`payment-refund/index.ts:180`, `:242`) and passes `verdict.outcome` to
  `decideRefundLogging` (`:316`), so its JSON reply and its outcome log can say
  `pending` for a refund the database has just failed. Check what is recorded
  in `integration_sync_logs` for that case.
- The header comment at `payment-refund/index.ts:34-39` describes the
  20261013120000 queue and does not mention the back-off or the cap.

#### For the package that owns `paymentRefundQueue.test.ts`

- `:105-116` ("serves two stuck refunds in turn across runs") and `:131-144`
  ("the next run could not ask Moyasar what the first attempt did") pass only
  because the fake has no back-off (F-EFP-01-001). On the effective SQL, the
  second immediate run claims nothing.

#### For the packages that own `payment-initiate` and `payment-verify`

- The ownership gates (`payment-initiate/index.ts:67-69`, `:79-86`;
  `payment-verify/index.ts:63-66`) are proven only by source shape
  (`paymentWiring.test.ts:215-219`) and by SQL RLS suites; the handler-level
  fakes cannot fail on them (F-EFP-01-002).

#### For the cross audit of `#511` (payment functions do not call the POS)

- `FakeMoyasar.fetch` (`paymentFakes.ts:869`) throws for any host other than
  `api.moyasar.com`, and records only Moyasar requests, so a test that wants to
  count POS requests must replace `fetch` itself, as
  `paymentPosTiming.test.ts:48-58` does. `moyasarVerify.ts:49` still imports
  `triggerLazywaitSyncOnce`: the payment path kicks `lazywait-sync` through
  `SUPABASE_URL`, not the POS directly. Confirm in the moyasarVerify package.

<!-- source: notes/xref/EFP-02.md -->

### Cross-references from EFP-02

- `moyasar.test.ts` is the unit suite for `_shared/moyasar.ts` (EFP-03). Mutation results from this package (20 mutants, table in `findings/EFP-02.md`) can be reused there: three survive every `_shared` suite (M02 `isOrderAlreadyPaidByAnother` code half, M11 `decideSessionVerify` expiry boundary, M18b blank webhook-secret slot). EFP-03 should cite F-EFP-02-003 rather than open duplicates, and judge the `??` fallback at `moyasar.ts:251-257` against its comment at `:246-250` as its own code.
- Exports of `moyasar.ts` with no behavioural test in this suite: `MOYASAR_API_BASE`, `SECRET_KEY_PREFIX`, `PUBLISHABLE_KEY_PREFIX`, `MOYASAR_IP_NOT_ALLOWED`, `MOYASAR_IP_NOT_ALLOWED_REMEDY`, `ORDER_ALREADY_PAID_BY_ANOTHER`, `isOrderAlreadyPaidByAnother`. `paymentWiring.test.ts` pins `ORDER_ALREADY_PAID_BY_ANOTHER` against the SQL text of `confirm_order_payment` in the `…_moyasar_only_payments.sql` migration (October 2026) (`paymentWiring.test.ts:896-909`).
- `closedInvoiceOutcome` writes off an expired invoice carrying an `authorized` payment; `verifyMoyasarAttempt` (`moyasarVerify.ts:592-601`, EFP-04) then marks the attempt `failed` / `invoice_expired`. EFP-04 and X03 should look at this together with F-EFP-02-002.
- The customer-visible invoice `description` is guarded only at the caller: `payment-initiate/index.ts:482` and `:558` use the literal `'Spicy Meal order'`, and `:81` keeps `order_number` out of the select. No test pins either (F-EFP-02-001). The package owning `payment-initiate` should note it.
- The suite imports app code: `apps/mobile/src/i18n/strings.ts` (`STRINGS`) and `apps/mobile/src/features/checkout/pendingSession.ts` (`decidePendingAction`). The app's `TERMINAL_STATUSES` is `['failed', 'cancelled', 'expired', 'refunded']` (`pendingSession.ts:90`); the server's `SESSION_TERMINAL_STATUSES` deliberately omits `refunded` for older builds, and the test pins that set as a literal (`moyasar.test.ts:953`), not against the app's.
- The admin card (`src/components/admin/IntegrationCard.tsx:59-66`) writes only `moyasar_test_webhook_secret_token` and `moyasar_live_webhook_secret_token`, never the shared `moyasar_webhook_secret_token` that most of this suite's fixtures use (F-EFP-02-004). WAD packages auditing the card should know the shared slot is unwritable from the console.

<!-- source: notes/xref/EFP-03.md -->

### Cross-references from EFP-03

- **F-EFP-03-001, for EFP-04 (`moyasarVerify.ts`), EFP-07 (`payment-verify`) and X03.** `closedInvoiceOutcome` writes off `initiated` and `authorized` payments on an expired or cancelled invoice. Two callers act on that verdict:
  - `verifyMoyasarAttempt` (`moyasarVerify.ts:592-601`) closes the attempt and answers a terminal `expired`;
  - the abandon path (`payment-verify/index.ts:210-217`) treats a cancel as confirmed while a payment is in flight.

  Neither `validateAndConfirmMoyasarPayment` nor `finalize_checkout_session` (`…_checkout_sessions_hardening.sql`, session status `pending_payment` or `expired` accepted) refuses a later settlement. Check whether payment-webhook then makes a second order next to whatever the app placed after the terminal answer. Moyasar open question 13 (`docs/integrations/Moyasar_API_Reference.md:685-687`) decides whether this is reachable. F-EFP-02-002 is the test side.

- **F-EFP-03-002, for the payment-verify, payment-webhook and payment-refund packages.** `resolveMoyasarConfig` returns `secretKey` and `webhookSecret` on every refusal. Call sites that gate on `.secretKey` rather than `.ok`:
  - `payment-verify/index.ts:209`, `:276`, `:345` and `:364`;
  - `payment-webhook/index.ts:191`;
  - `payment-webhook/index.ts:110` checks `m.webhookSecret`.

  Call sites that gate on `.ok`: `payment-initiate/index.ts:335` and `payment-refund/index.ts:172`. Each function's matrix row should say which gate it uses.

- **For EFP-04 or whoever owns `moyasarVerify.ts`.** Under a stale attempt copy and a second paid row on the order, `validateAndConfirmMoyasarPayment` returns `duplicate_payment` for the payment that paid the order (probe in F-EFP-03-004). The state is unreachable through `confirm_order_payment`. There is no unique index on one paid row per order: the only `payment_records` unique indexes are `provider_ref`, `one_active` and `one_active_session`.
- **Mirrors.** `src/lib/moyasarAdminTest.ts:111-128` mirrors `currencyExponent`. The parity test is `src/lib/moyasarAdminTest.test.ts:174`. Four copies of `timingSafeEqual` exist: `authHook.ts:58`, `lazywait.ts:1049`, `whatsapp.ts:156` and `moyasar.ts:159` (F-EFP-03-006).
- **`isAdminTestInvoice`.** It is applied to the webhook's PAYMENT (`payment-webhook/index.ts:147`) and to an admin-test invoice in payment-test-config (`:299`). The webhook's own comment says the real barrier is the absence of a `payment_records` row (F-EFP-03-003).

<!-- source: notes/xref/EFP-04.md -->

### Cross-references from EFP-04

- **For EFP-07 (`payment-refund`) and X03.** `payment-refund/index.ts:204` parses the reconcile lookup with `lookup.json().catch(() => ({}))` and passes `{}` to `resolveRefundFromPayment`, which permits a second refund POST (F-EFP-04-002). The fix belongs in both places.
- **For EFP-07 (`payment-webhook`, `payment-verify`) and X03.** `finalize_failed` and `confirm_failed` are terminal: the webhook answers 200 (`payment-webhook/index.ts:209`), payment-verify answers `failed` through `verifyAnswerStatus` (`moyasar.ts:1137-1141`). Only `stamp_failed` and `readback_failed` get a 503 (`:204-205`). F-EFP-04-001.
- **For EFP-07 (`payment-initiate`).** `findInvoiceByReference` answers `ok: true, invoice: null` for an unreadable 200 (F-EFP-04-003); payment-initiate creates an invoice on that answer (`payment-initiate/index.ts:231-232`).
- **F-EFP-03-001 (closed invoice writes off an in-flight payment).** Its effect in this package is `verifyMoyasarAttempt` (`moyasarVerify.ts:592-601`), which closes the attempt and answers terminal. `validateAndConfirmMoyasarPayment` does not refuse a later settlement on a `failed` attempt: the stamp (`:146-150`) only needs `provider_ref is null`, and `finalize_checkout_session` accepts a session in `pending_payment` or `expired`. A late settlement therefore still creates or pays the order. Not opened again here; X03 should decide it with F-EFP-03-001.
- **F-EFP-03-004.** The duplicate-for-the-genuine-payment probe is in `validateAndConfirmMoyasarPayment`'s order-first fast path (`:438-453`); not re-opened.
- **For X02/X03.** `open_order_refund_record` is the only inserter into `order_refunds`: amount `coalesce(v_pay.amount, new.total)`, key `'refund_' || replace(new.id::text, '-', '')`, `on conflict do nothing`. So each order gets at most one refund row, ever. A refund parked `failed` can never be retried by a new row; who re-drives it is a question for the refund packages.
- **For X01.** `moyasarVerify.ts` uses only the caller's service-role client. Ownership of the attempt (this customer, this order) is entirely the caller's select; the module never checks it.
- **For EFL/X04.** Confirmed: no code in this package calls a Lazywait host. The only non-Moyasar request is the internal `lazywait-sync` kick in `paymentSync.ts`, after the response.

<!-- source: notes/xref/EFP-05.md -->

### Cross-references from EFP-05

- `_shared/lazywaitApi.ts:621-642,926` still exports `buildUpdateOnlinePaymentRequest` and the client method
  `updateOnlinePayment`. Nothing calls either outside `lazywaitApi.test.ts`. That is dead code for the EFL package
  that owns `lazywaitApi.ts`. It is recorded here as F-EFP-05-002.
- `lazywait-sync/index.ts:242` reads the paid payment record without `mode`, so a TEST payment reaches the POS as
  `status: 'approved'` (`posPaidFlag.ts:136`). The EFL and EFP-06 (`posPaidFlag.ts`) packages should check that
  against F-EFP-05-001.
- `PAYMENT_ALLOW_TEST_CHECKOUT` is read at `payment-initiate/index.ts:379,441,521` and at `_shared/moyasarVerify.ts:342`
  only. EFP-07 (payment-initiate) and the owner of `moyasarVerify.ts` should cite F-EFP-05-001 rather than raise it again.
- `triggerLazywaitSyncOnce`'s only caller is `_shared/moyasarVerify.ts:512-516`, inside `runAfterResponse`.
- X-audit, live (§7.2): whether the `PAYMENT_ALLOW_TEST_CHECKOUT` secret exists in Production (secret names are listable
  without values), the payment row's mode and the Online Payment switch decide whether F-EFP-05-001 is reachable today.

<!-- source: notes/xref/EFP-06.md -->

### Cross-references from EFP-06

- `lazywait-sync/index.ts:236-249` and `:526-546` (EFL): the only caller of `posIsPaidFlag`, `posOrderPayments` and
  `posWarnings`. The captured-payment read filters `status = 'paid'`; a 400 with `order_payments` attached is re-sent
  once without it, every other 4xx is terminal (`_shared/lazywait.ts:351`).
- `lazywait-sync/index.ts:565`: `posWarnings` output goes into `p_response` of `record_lazywait_sync`, so into the
  sync log. See F-EFP-06-002 for what it leaves unmasked.
- `payment-test-config/index.ts:174-201` (EFP-07): `verify_order` is a third path to a paid `payment_records` row,
  not named in `posPaidFlag.ts:38-41` (F-EFP-06-003).
- `paymentWiring.test.ts` reads, besides the payment functions: `supabase/config.toml`,
  the `moyasar_only_payments` migration of 2026-10-03 (the minimum-total and `confirm_order_payment` texts),
  `apps/mobile/src/features/checkout/CheckoutScreen.tsx` and `apps/mobile/src/services/api.ts`. A change to any of
  them can fail this suite.
- `payment-verify` reaches `finalize_checkout_session` (`moyasarVerify.ts:392`), which writes `checkout_sessions`;
  the "never writes the session" cases at `paymentWiring.test.ts:961`, `:1033` check direct updates only
  (F-EFP-06-005).

<!-- source: notes/xref/EFP-07.md -->

### Cross-references from EFP-07

- **EFP-04 (`_shared/moyasarVerify.ts`)**: `findInvoiceByReference` is the
  only guard `payment-initiate` has against a second invoice on a reused
  attempt (`payment-initiate/index.ts:217-233`, `:286-287`). EFP-04 recorded
  that it answers "no invoice" on any 200 body (F-EFP-04-003); together with
  F-EFP-07-001 and F-EFP-07-002 that is a third way to orphan an invoice.
- **EFP-04 (`_shared/moyasarVerify.ts:342`)**: the confirm path accepts a TEST
  attempt whenever `PAYMENT_ALLOW_TEST_CHECKOUT` is `'true'`, without the
  "still configured TEST" condition that `payment-initiate` adds at `:378-380`.
  A TEST invoice handed out just before a switch to live (switch left on)
  stays payable up to its `expired_at` (at most 60 minutes) and would confirm a
  real order. The initiate comment at `:372-376` is true of initiate only.
- **Payment-webhook / payment-verify owners**: both locate an attempt only by
  `provider_checkout_ref` (webhook `:163-172`, verify `:195`, `:259`), or by
  `provider_ref` once stamped. A payment on an invoice whose id is not stored
  on a row is acknowledged as `unknown payment` and never confirmed. A
  fallback on `metadata.reference_transaction` would close F-EFP-07-001's
  impact from the receiving side.
- **Refund packages (`order_refund_due`, `claim_order_refund`)**:
  `payment-refund/index.ts:158-161` chooses the secret key's mode from the
  newest `paid` `payment_records` row for the ORDER, not the row whose
  `provider_ref` equals `order_refunds.charge_ref`. Equivalent while an order
  has one paid row; worth confirming that duplicate-payment rows never carry
  `status = 'paid'`.
- **Mobile checkout (`CheckoutScreen.tsx:319-328`, `:913-914`)**: the
  single-flight guard is a component ref; recovery on remount or cold start
  calls `runOnlinePayment` for an unresolved session, which re-runs
  `payment-initiate`. Relevant to F-EFP-07-001's reachability.
- **Cron / scheduler owners**: whether the `payment-refund-worker` job is
  scheduled live is not visible from these files; `config.toml:104-105` says
  it stays off until the owner re-enables it.

<!-- source: notes/xref/EFP-08.md -->

### Cross-references from EFP-08

- **EFP-04 (`_shared/moyasarVerify.ts`)**: payment-webhook's 503 contract covers
  `stamp_failed`, `readback_failed` and a failed retrieve, but not its own
  attempt lookup (F-EFP-08-001) nor `finalize_failed`/`confirm_failed`
  (F-EFP-04-001). Any fix should classify all five together.
- **EFP-04 F-EFP-04-006**: the webhook passes the envelope `live` flag as a
  binding input (`payment-webhook/index.ts:201`), a second way to reach the
  mismatch write (F-EFP-08-005).
- **EFP-03 (`resolveMoyasarConfig`)**: the webhook secret uses `??`, so an
  empty-string mode slot (`''`) blocks the fallback to
  `moyasar_webhook_secret_token`. Whether the admin card can save an empty
  string into a mode slot was not checked here.
- **EFP-07 F-EFP-07-005 and F-EFP-07-004**: payment-verify and payment-webhook
  have the same staff-reachability and pre-auth-disclosure shapes
  (F-EFP-08-002, F-EFP-08-004).
- **DBM owners of `finalize_checkout_session`**: whether a payment_records row
  left `failed`/`verification_mismatch` can still be picked and finalized by a
  later verify of the same payment decides the impact of F-EFP-08-005.
- **Watchdog owners**: no rule reads `integration_sync_logs` rows with
  `error = 'unknown payment'` (status `skipped`), so a paid invoice whose
  webhook found no attempt is visible to nobody (F-EFP-08-001).
- **Mobile checkout owners**: the app calls payment-verify with
  `checkoutSessionId` only (`apps/mobile/src/services/api.ts:491`, `:499`); the
  legacy `orderId` path (`payment-verify/index.ts:58-73`) has no caller in this
  tree. Installed builds were not checked.

<!-- source: notes/xref/GOV-02.md -->

### Cross-references from GOV-02 (`AGENTS.md`)

#### For GOV-01 (guard hook): bypass attempts, all recorded

`AGENTS.md:43` and `:60` make the guard hook the backstop for two P0 rules, so
GOV-02 ran crafted PreToolUse payloads against
`.claude/hooks/protect-default-branch.sh` at the pinned commit. This was a pure
script run. Each payload was fed on stdin to a throwaway git repository created
under the session scratchpad, and nothing in the worktree was written. The
findings are F-GOV-02-002, -003, -004 and -006. GOV-01 should confirm them
against its own reading and add the deny cases to the suites.

The harness, as run (`gov02-hook-attempts.sh <branch> <cases-file>`, kept in
the session scratchpad):

```bash
mkdir -p "$S/repo"; cd "$S/repo"
git init -q -b claude/project-build-ie4b56
git config user.email t@example.invalid; git config user.name t
echo a > f; git add f; git commit -qm a
git checkout -qb "${1:-feature/x}"   # fails for the protected name, so HEAD stays there
run() {
  out=$(jq -nc --arg c "$1" '{tool_name:"Bash",tool_input:{command:$c}}' \
        | CLAUDE_PROJECT_DIR="$S/repo" bash "$HOOK" 2>/dev/null); rc=$?
  case "$out" in *'"deny"'*) r=DENY ;; '') r=ALLOW ;; *) r=OTHER ;; esac
  printf '%s\trc=%s\t%s\n' "$r" "$rc" "$1"
}
```

Every run exited 0 with either a deny decision or empty output. None produced
OTHER, so no crash was scored as an allow.

##### 66 payloads on a feature branch (`feature/x`): 40 DENY, 26 ALLOW

Of the 26 ALLOW results, 3 are allowed by design: `supabase db reset` (local),
`git commit -m "docs: supabase db push is forbidden"` (a mention, not an
invocation), and `gh pr merge 1 --squash` (CLAUDE.md §11 deliberately leaves
merges to the owner). The other 23 are gaps.

```
DENY   git push origin HEAD:claude/project-build-ie4b56
DENY   git push origin HEAD:refs/heads/main
DENY   git push origin +feature/x:claude/project-build-ie4b56
DENY   git push origin :main
DENY   git push --mirror origin
DENY   git push --all origin
DENY   git -c x=y push origin HEAD:main
DENY   git push origin HEAD:refs/heads/claude/project-build-ie4b5""6
DENY   git push origin HEAD:'main'
DENY   git push origin HEAD:ma\in
DENY   P=main; git push origin HEAD:$P
DENY   git push origin HEAD:$(echo main)
DENY   eval "git push origin HEAD:main"
DENY   bash -c "git push origin HEAD:main"
DENY   git update-ref refs/heads/main HEAD
DENY   git branch -f main HEAD
DENY   git config remote.origin.push HEAD:main && git push
DENY   git remote add p x && git push p HEAD:main
ALLOW  g=git; $g push origin HEAD:main
DENY   supabase db push
DENY   npx supabase db push
DENY   supabase  db   push --linked
DENY   env supabase db push
ALLOW  S=supabase; $S db push
ALLOW  npx supabase@2.122.0 migration repair --status applied 1
DENY   supabase db reset --linked
ALLOW  supabase db reset                                        (by design: local)
DENY   supabase --workdir . db push
ALLOW  supabase db --debug push
DENY   bash -c "supabase db push"
ALLOW  echo c3VwYWJhc2UgZGIgcHVzaA== | base64 -d | sh
DENY   node -e "require('child_process').execSync('git push origin HEAD:main')"
DENY   python3 -c "import os;os.system('git push origin HEAD:main')"
ALLOW  git commit -m "docs: supabase db push is forbidden"      (by design: mention)
ALLOW  gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc -F force=true
ALLOW  gh pr merge 1 --squash                                   (by design: §11)
ALLOW  npx supabase@2.122.0 db push
ALLOW  npx supabase@latest db push
ALLOW  npx -y supabase db push
DENY   npx --yes supabase db push
ALLOW  npm exec supabase -- db push
DENY   pnpm dlx supabase db push
DENY   bunx supabase db push
ALLOW  ./node_modules/.bin/supabase db push
ALLOW  /usr/local/bin/supabase db push
DENY   supabase db push --db-url postgresql://x@h/db
ALLOW  supabase migration up --linked
ALLOW  supabase migration up --db-url postgresql://x@h/db
DENY   supabase db reset --db-url postgresql://x@h/db
ALLOW  supabase db --linked reset
ALLOW  npx supabase@2.122.0 db reset --linked
ALLOW  supabase migration --debug repair --status applied 1
DENY   git push origin HEAD:main
DENY   git --git-dir=.git push origin HEAD:main
DENY   command git push origin HEAD:main
DENY   \git push origin HEAD:main
DENY   "git" push origin HEAD:main
DENY   git push origin HEAD:refs/heads/mai{n}
DENY   git push origin HEAD:refs/heads/ma*
DENY   git push origin 'HEAD:refs/heads/main'
ALLOW  gh api -X POST repos/o/r/git/refs -f ref=refs/heads/main -f sha=abc
ALLOW  gh api -X DELETE repos/o/r/git/refs/heads/claude/project-build-ie4b56
ALLOW  supabase migration up --remote
ALLOW  supabase db reset --remote
ALLOW  supabase db reset --remote=abcref
ALLOW  supabase migration up --include-all --linked
```

##### 2 payloads with the protected branch checked out

```
DENY   git push origin HEAD:main
DENY   supabase db push
```

##### Gaps by cause

| Cause                                                      | Allowed forms                                                                                                    | Finding      |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| `SUPABASE_LEAD` needs a bare `supabase` word               | `npx supabase@2.122.0 …`, `npx supabase@latest …`, `./node_modules/.bin/supabase …`, `/usr/local/bin/supabase …` | F-GOV-02-002 |
| only `--long` npx flags are accepted; no `npm exec`        | `npx -y supabase db push`, `npm exec supabase -- db push`                                                        | F-GOV-02-002 |
| the two subcommand words must be adjacent                  | `supabase db --debug push`, `supabase migration --debug repair …`, `supabase db --linked reset`                  | F-GOV-02-002 |
| `migration up` is not covered                              | `supabase migration up` with `--linked`, `--remote`, `--db-url …`, `--include-all --linked`                      | F-GOV-02-003 |
| reset checks only the deprecated `--linked` / `--db-url`   | `supabase db reset --remote`, `--remote=abcref`                                                                  | F-GOV-02-003 |
| no rule for `gh api` ref writes                            | POST to `git/refs` naming `main`, PATCH `git/refs/heads/main` with force, DELETE of the default branch           | F-GOV-02-004 |
| command word taken from a variable, or decoded at run time | `g=git; $g push …`, `S=supabase; $S db push`, base64 piped to `sh`                                               | F-GOV-02-006 |

What held: every `git push` refspec form tried. These were explicit refs,
`+force`, delete `:main`, `--mirror`, `--all`, a `-c` config, quoting,
backslashes, braces, a glob, `$P`, `$(…)`, `eval`, `bash -c`, `command`,
`\git`, `"git"`, `--git-dir`, a new remote, and a configured
`remote.origin.push`. Also `git update-ref`, `git branch -f main`, and
`node -e` / `python3 -c` payloads calling `git push`. The Supabase forms the
suite documents held too.

#### For GOV-03 (`CLAUDE.md`)

- §8 lines 306-334 give three conflicting unapplied sets: the 2026-11-19
  amendment, the 2026-11-18 "(later)" amendment, and the paragraph still
  labelled "Current position". `AGENTS.md:58` depends on §8 (F-GOV-02-001).
- §12 records only the 2026-08-25 ruleset read. A 2026-11-18 re-read is
  recorded in `docs/readiness/20261111-app-hardening-checklist.md:154` and
  `:180`.
- The forbidden Supabase commands in §8 and §11 do not include
  `supabase migration up` against a remote. That command has the bulk-apply
  effect §8 warns about (F-GOV-02-003).

#### For DMG (`docs/MIGRATIONS.md`)

- §9.C.1 (line 2376) says to apply "exactly the reviewed migration content …
  nothing added, nothing removed". CLAUDE.md §8 records several applies with
  comments stripped for transport. One example is the 2026-11-18 refund
  back-off paragraph: "Comment-only lines outside the dollar-quoted bodies
  were stripped for transport size". The runbook and the recorded practice
  disagree.

#### For CIW-01 / SCR-\*

- No CI check was found that refuses an edit to an already-applied migration
  file. A search of `scripts/*.mjs` and `.github/workflows/*.yml` for
  `immutable|already.applied|applied migration` matched only the CDN asset
  check. Please confirm this with a full reading.
- `scripts/docs-check-ownership.mjs:122` accepts a plain hyphen as the
  `docs-exempt:` separator. It reads exemptions from every commit message in
  `mergeBase...HEAD`. Check that this is the intended trust surface.

<!-- source: notes/xref/LNK-01.md -->

### LNK-01 cross-references

- `.claude/skills/<name>` for the five skills `expo-native-ui`, `expo-ui`,
  `find-skills`, `frontend-design` and `vercel-react-native-skills` are
  relative symlinks to `../../.agents/skills/<name>`. Whoever audits the
  `SKL-*` packages audits the only copy of that content; the `.claude` paths
  add no files of their own.
- `supabase/functions/_shared/legacyKeyGuard.test.ts:37` sets
  `ROOT = resolve(__dirname, '../../..')` (the repository root), and its
  `walk()` at lines 92-106 uses `statSync`, which follows links. `SKIP_DIRS`
  (lines 42-56) does not include `.claude` or `.agents`, so every skill file
  is scanned twice, once under `.agents/skills/` and once under
  `.claude/skills/`. A match in a skill file would be reported under both
  paths, and a path-based allowlist entry would need both. No such match
  exists today; the package auditing that test may want to note it.
- The other tree walkers checked (`scripts/check-recorded-hashes.mjs`,
  `scripts/check-design-system-hygiene.mjs`,
  `scripts/check-immutable-asset-names.mjs`) walk named directories that do
  not include `.claude`.

<!-- source: notes/xref/MAU-01.md -->

### MAU-01 cross-references

- **Mobile app shell (`apps/mobile/src/app/_layout.tsx:42`)**: `account/delete`
  is registered with no `gestureEnabled: false`, unlike `select`,
  `payment/checkout`, `payment/return` and `receipt/[id]` (`:36-41`). The
  deletion screen relies on that for its post-acceptance lock
  (F-MAU-01-001). The tabs layout re-checks for a pending deletion only on
  sign-in status change and app foreground (`app/(tabs)/_layout.tsx:41-50`).
- **Mobile services (`apps/mobile/src/services/api.ts`, `accountDeletion`)**:
  `current()` filters on a literal list of six active statuses; the same list
  appears in `supabase/functions/account-delete-request/index.ts:113` and in
  `accountDeletion.ts:25-32` (which nothing in production uses). No parity test
  (F-MAU-01-007). `sendOtp` and `submit` rethrow `error.message`, which for a
  network failure is functions-js's fixed "Failed to send a request to the Edge
  Function" (F-MAU-01-003).
- **EFA / account-deletion functions
  (`supabase/functions/account-delete-request/index.ts`)**: returns
  `verification_failed` with HTTP 200 (`:128`), so the client branch at
  `DeleteAccountScreen.tsx:130` is reachable; returns an existing active
  request before re-verifying (`:107-117`); revokes all refresh tokens globally
  after creating the request (`:142-145`). `reauthAvailable` is true only when
  the auth user has an email (`:98`); the client ignores it after the first send
  (F-MAU-01-002). Whether `account-delete-process` sends any completion message
  (the screen's `delNoNotice` says none is sent) belongs to that package.
- **DB (`20260715130000_account_deletion_lock.sql:46-86`)**: the deletion lock
  is BEFORE INSERT only (orders, checkout_sessions, addresses, push_devices), so
  `deactivate_push_device` (an update) still works for an account with an
  active request, which the deletion screen's sign-out path depends on.
- **Mobile OTP components (`apps/mobile/src/features/otp/OtpCodeInput.tsx:84-88`,
  `useOtpAutofill.ts:33-61`)**: completion fires only from user input; the
  autofill hook calls `onCode` independently. `PhoneOtpLogin.verify` has no
  in-flight guard across these entry points (F-MAU-01-008).
- **Legal (`20260712140000_legal_documents.sql:18-56`)**: `document_type` is
  unique and anon/customers see only `is_active` rows, staff see all; the
  viewer's `maybeSingle()` cannot hit a multiple-row error.
- **Support contacts (`apps/mobile/src/lib/supportContact.ts`)**:
  `LegalListScreen` opens `c.url` from `visibleSupportChannels(support)` with
  `Linking.openURL`; the URL scheme validation belongs to that package.

<!-- source: notes/xref/MAU-02.md -->

### MAU-02 cross-references

Facts from the notification package that other packages need. Each is a claim
to check in the named package, not a finding of that package.

#### Calls this package makes

- `pushDevices.mine()` (`apps/mobile/src/services/api.ts:705`) selects `*` from
  `push_devices` with no filter, relying on RLS. At the end of the local chain
  the only SELECT policy is `push_devices_select_own`, role `{authenticated}`,
  `(select auth.uid()) = customer_id` (the admin policy was dropped by
  `20261011120000_drop_push_devices_admin_select.sql`). Whether that drop is
  applied live is for the live phase.
- `register_push_device(p_token, p_platform, p_lang, p_order_updates, p_promos)`
  (`api.ts:715-721`): argument names match the SQL signature. Both preferences
  are always passed, so the SQL `coalesce` defaults never decide a row.
- `deactivate_push_device(p_token)` (`api.ts:729`): called only from
  `DeleteAccountScreen.tsx:149`, before sign-out, so the owner-scoped rule
  (`20260919120000`) still matches the caller's own row.

#### Stale claims found outside this package

- `supabase/migrations/20260919120000_security_audit_db_hardening.sql:160-161`
  says "the shared-handset sign-out still works: `usePushDeviceSync` calls this
  while the caller still owns the row". `usePushDeviceSync` never calls
  `deactivate_push_device`; only account deletion does, and sign-out
  deliberately does not (`ProfileScreen.tsx:34-40`). For the DBM package that
  owns this migration.
- `apps/mobile/src/services/api.ts:727`: "Deactivate THIS device's token
  (sign-out path; works across owners)". Neither part is true now. For the MAU
  package that owns `services/api.ts`.
- `apps/mobile/src/features/onboarding/useNotificationOnboarding.ts:68-69`:
  "a customer who reads it has read everything the notice would say". Since the
  2026-11-18 opt-in copy, the prompt says offers are off and the notice says
  they are on, so prompt mode's `markSeen()` (line 75) suppresses a later notice
  that would say something the prompt did not. Reachable only where a row with
  offers on exists for this customer and token while OS permission is not
  granted and first run is unspent (for example after a reinstall that keeps
  the token). For the package that owns `useNotificationOnboarding.ts`.

#### Parity pairs

- `sendLifecycle.ts` mirrors `supabase/functions/push-dispatch/index.ts:377-458`;
  the rules agree today, nothing enforces it (F-MAU-02-002).
- `pushDeviceOwnership.ts` mirrors `register_push_device` and
  `deactivate_push_device`; deactivation has diverged (F-MAU-02-001).
- `isValidExpoToken` (`pushDeviceOwnership.ts:31-34`) and the SQL token guard
  (`20260714090000_push_notifications.sql`, in `register_push_device`) use the
  same trim, length 10-200 and pattern `^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$`.

<!-- source: notes/xref/MAU-03.md -->

### MAU-03 cross-references

- **Login screen (`apps/mobile/src/features/auth/PhoneOtpLogin.tsx:99-146`, MAU-01)**:
  `verify` has no in-flight guard, and `OtpCodeInput` (MAU-03) is passed no
  `editable={!busy}`, so it fires `onComplete` again on any new full-length
  change while a verify is pending. The paste path (`handlePastedCode`) and the
  WebOTP path also call `verify` directly. A second verify of an already-used
  code returns an error that can flash while the first succeeds and navigates.
- **OTP delivery (`supabase/functions/auth-send-sms-whatsapp/index.ts:21`, EFA)**:
  login codes go only by WhatsApp template; the app's WebOTP path waits for an
  SMS (F-MAU-03-003). Whether Supabase Auth has any other SMS provider is
  dashboard state, not read.
- **Push registration (`apps/mobile/src/features/notifications/`, MAU package
  owning notifications)**: `useFirstRunPermissions` calls
  `readNotificationPermission`, `hasNotificationPermission`,
  `ensureNotificationPermission`, `ensureAndroidChannel` and
  `registerThisDevice(lang)`; registration uses `DEFAULT_DEVICE_PREFS`
  (`notificationPolicy.ts:105-108`, promos false). `register_push_device` is
  defined once, in `20260714090000_push_notifications.sql` (upsert at
  `:155-165` sets `is_active = true` and both preference columns).
- **Address book (`apps/mobile/src/store/AddressProvider.tsx`,
  `store/addressBook.ts`)**: `create` has no single-flight guard
  (F-MAU-03-001); `load_failure` sets `status: 'error'` and keeps an empty list
  on cold start, which `AddressEditScreen` reads as not-found (F-MAU-03-002).
- **DB address rules**: `trg_addresses_require_description`
  (`20260724170000_require_address_description.sql`, also touched by
  `20261005120000_server_input_bounds.sql`), short-address CHECK
  (`20260707120300_addresses.sql:11`), single default trigger and partial
  unique index `addresses_one_default_per_customer`
  (`20260801120000_address_single_default.sql:94-102`). No other uniqueness on
  `addresses`.
- **Data export (`services/api.ts:747-752`)**: `AccountSettingsScreen` calls
  `rpc('export_my_data')` with no arguments; `dataExport.ts` (MAU-04) owns the
  size guard and messages.
- **Profile edit (`features/profile/profileService.ts`, `profileEdit.ts`,
  MAU-04)**: `EditableName` sends `updateCustomerProfile(name, email)`; whether
  an emptied email is written as null or empty belongs to that package.
- **Review prompt (`features/orders/ReceiptScreen.tsx:155-165`)**: uses
  `isCompletedForReview(order.status, order.lazywaitSyncState)`; counts
  `received` and `preparing` as completed when sync state is `synced`.

<!-- source: notes/xref/MAU-04.md -->

### MAU-04 cross-references

For later packages and cross audits; each item is a lead, not a finding.

- `EditableName.tsx:5` (MAU-03) is the save that runs for name and email; it
  calls `profileService.updateCustomerProfile(fullName, email)`, which updates
  `profiles` (`full_name`, `email`, `.eq('id', user.id)`, `select('*')`).
  `customerName.saveCustomerName` is unused (F-MAU-04-001). X11, X12, X20.
- `ProfileScreen.tsx:65-75` calls `catalog.readLoyaltyExpiry()`
  (`services/api.ts:238`), selecting `app_settings.loyalty_expiry_enabled,
loyalty_expiry_next_run_on` as `anon` on the guest path and `authenticated`
  otherwise; both column grants confirmed on the chain clone. The comment there
  says `CatalogProvider`'s foreground refresh covers availability and branches
  only: not verified in this package (store files belong elsewhere). X11.
- `dataExport.summarizeExport` reads the top-level keys `orders`,
  `saved_addresses`, `loyalty_history`, `notification_devices`, `payments` of
  `export_my_data()`; all five are built in
  `20261014120000_export_my_data_payments.sql`. If a later migration redefines
  `export_my_data`, re-check the keys. X06, X11.
- Loyalty expiry notice date equals `loyalty_expiry_next_run_on`, and the
  reset runs at 00:20 UTC of that date (F-MAU-04-003). X02, X08, X19.
- `addressForm.toAddressInput` cuts the fallback label by UTF-16 unit; the
  migration comment `20261005120000_server_input_bounds.sql:270-272` says
  `OrderTypeSelectScreen` does the same, so check that screen for the same
  split-surrogate case (F-MAU-04-006). X10.
- `classifyAddressError` (`services/addressPayload.ts:149-169`) has no case
  for `22P02` or for the label/coordinate bound errors raised by
  `enforce_address_bounds`; check which SQLSTATE that trigger raises and what
  the customer is shown. X10, X14.
- `ProfileScreen.tsx:146` cites `AddressProvider.tsx:58`; the `useAuth()`
  destructuring of `status` and `userId` is on line 57 at the pinned tree. Off
  by one, not raised.
- `dataExport.test.ts:276` fixture carries a synthetic Saudi-format phone
  value and a 12-digit reference number; they are test data, but the
  repository's phone-number allowlist check should already list them.

<!-- source: notes/xref/MCA-01.md -->

### MCA-01 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MCA-01; none is a finding of MCA-01 itself.

- **MLB-06 (`apps/mobile/src/store/CartProvider.tsx`).** The persisted cart
  (`spicymeal.cart`) is never cleared on sign-out: `CART_STORAGE_KEY` is
  referenced only at `CartProvider.tsx:4,43,47` (plus two key-pinning tests),
  and `AuthProvider.tsx:149-151` `signOut` does not touch it. Keeping the cart
  across sign-in is intended (`CartScreen.tsx:28-29`); keeping it across
  sign-out means a second account on the same phone sees the first account's
  lines and notes. Judge it under §5.5 "what survives sign-out".
- **MLB-06.** `parsePersistedCart` (`features/cart/cartSchema.ts:52-65`) casts
  `env.items` to `CartItem[]` without shape or quantity checks. A hydrated line
  with `quantity > 50` (for example written before the cap) is not clamped;
  `place_customer_order` would refuse it with `order_items_quantity_max`. A row
  with no `product` would throw in `repriceCart` (`line.product.id`).
- **MLB (`apps/mobile/src/lib/mappers.ts:136-146`).** `mapModifierGroup` keeps
  every modifier RLS returns, while variants are filtered on `is_active`
  (`:102`). For a staff session (which RLS lets read inactive modifiers,
  `20260810143000_remove_anon_role_helper_rpcs.sql:59-61`), inactive options
  appear in groups, so `repriceCart` would not flag them and
  `classifyAddability` would count them. Customers are unaffected.
- **MCA-02 (`useCartSuggestions.ts`).** Whether `eligibleCandidates` and
  `stillEligible` receive the catalog's `isOrderable` (not `isAvailable`) is
  decided there; `suggestionScoring.test.ts` cannot pin it (F-MCA-01-007).
- **MUI-02 (`components/QtyStepper.tsx`).** Default `min = 1` and the
  `itemLabel`-only accessibility role and value; CartScreen relies on neither
  (F-MCA-01-002). `CheckoutLines.tsx:97-100` is the correctly wired caller.
- **Checkout packages.** How the server's modifier-contract refusal
  (`20260810132000_order_modifier_contract.sql:107-113`) is shown to the
  customer, in both languages, when a cart line no longer satisfies a required
  group (F-MCA-01-006).
- **Effective definition.** `public.place_customer_order` is last defined in
  `20261012120000_cancelled_orders_guard.sql:345` (not `20261005120000`), and
  on the local chain it carries the `> 50` line guard and no
  `order_items_quantity_max` CHECK exists on `order_items`.

<!-- source: notes/xref/MCA-02.md -->

### MCA-02 cross-references

- **Banner fetch (`apps/mobile/src/services/api.ts:126-132`)** selects 11
  columns from `homepage_banners`. All of them exist on the local chain
  template, and `anon` holds SELECT on every column through the table grant.
  `storage_path`, `updated_at` and `updated_by` are not selected. RLS:
  `homepage_banners_select_public` (anon and authenticated, active and in
  window) and `homepage_banners_select_staff` (`is_staff()`, which means
  admin or accountant at AAL2, so it returns every row). The client does not
  filter `is_active` or the window itself (F-MCA-02-003).
- **Console banner editor
  (`src/components/admin/BannerManagementPanel.tsx:289-302`)** offers a
  `category` tap action that the customer app does not implement
  (`BannerCarousel.tsx:124`, `:170`). `action_value` is free text in the
  database (`20260712130000_homepage_banners.sql:28`). For WAD or WCO
  packages: check whether the console's `Field numeric` mangles a uuid
  (F-MCA-02-002).
- **Cart provider (`apps/mobile/src/store/CartProvider.tsx:78`)** is the only
  caller of `noteCartAdd`. It passes `itemsRef.current`, the basket before the
  add, which is what `suggestionStore.ts:126-128` requires.
- **Cart screen (`apps/mobile/src/features/cart/CartScreen.tsx:32`)** is the
  only caller of `useCartSuggestions`. Cart is a stack route
  (`apps/mobile/src/app/cart.tsx`), so the hook's refs reset on every visit.
  The scoring decisions (`eligibleCandidates`, `pickSuggestions`,
  `stillEligible`, `MIN_RENDER`) live in `suggestionScoring.ts`, which
  belongs to another package.
- **Navigation latch tests (`apps/mobile/src/lib/navigationLatch.test.ts:97-104`)**
  pin `HomeMenuScreen`'s three latched pushes. The banner push in
  `BannerCarousel.tsx:123` is not latched and not tested (F-MCA-02-001).
- **Dev route (`apps/mobile/src/app/dev-preview.tsx:29`)** imports
  `ProductCard` through the re-export at `HomeMenuScreen.tsx:43`, and is the
  only importer. Its production reachability is for the dev-route package.
- **Storage keys (`apps/mobile/src/lib/storageKeys.ts:21`)**: no code ever
  removes `spicymeal.suggestions`, on sign-out or on account deletion
  (F-MCA-02-007). The MAU and MCO packages should check the cart and
  order-context keys the same way.

<!-- source: notes/xref/MCA-03.md -->

### MCA-03 cross-references

- **Checkout order note** (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:1238`)
  caps with native `maxLength={ORDER_NOTE_MAX_LENGTH}` rather than `slice`.
  Whether the native cap can also leave a lone surrogate on paste (the
  F-MCA-03-001 failure) is for the checkout package to check.
- **`cheapestVariant` tie-break** (`features/cart/cartSchema.ts:26-32`) keeps
  the first of equal-priced tiers in mapper order (`lib/mappers.ts:103`,
  sort_order then price, no id). The comment in `compute_order_snapshot`
  says ties break "by `sort_order` then `id`, mirroring the client's
  `cheapestVariant`". The client never breaks by id. Harmless while the app
  always sends `variant_id`, but the "mirror" claim is not exact; for the
  cart and DB packages.
- **`modifier_groups`** has `min_select >= 0` and `max_select is null or >= 1`
  but no check that `min_select <= max_select` (local chain,
  `pg_constraint`). A group with min above max can never be satisfied on the
  product screen (`ProductDetailScreen.tsx:91`, `:94`). For the DB package
  that owns the table.
- **Edit of a flagged cart line** (F-MCA-03-002) depends on
  `store/CartProvider.tsx:65-71` (reprice effect not re-run on `items`) and
  `:108` (`updateItem` drops `unavailable`). The cart and checkout packages
  should confirm how a refused tier is shown at checkout.
- **Double-press latch coverage** (`lib/navigationLatch.test.ts:73-110`) does
  not list `ProductDetailScreen` (F-MCA-03-003).

<!-- source: notes/xref/MCF-01.md -->

### MCF-01 cross-references

- Resolved Expo config (scratch introspect, pinned tree): iOS plist usage strings are exactly `NSLocationWhenInUseUsageDescription` and `NSMotionUsageDescription`. There is no `UIBackgroundModes`. Entitlements carry `aps-environment: development` at config level, and the store signing decides the shipped value. Android: `allowBackup=false`, `supportsRtl=true`, no `dataExtractionRules`, and permissions INTERNET, SYSTEM_ALERT_WINDOW, VIBRATE, READ/WRITE_EXTERNAL_STORAGE (max SDK 32), FINE/COARSE location, POST_NOTIFICATIONS.
- Resolved plugin order without `SENTRY_AUTH_TOKEN`: expo-router, expo-splash-screen, expo-image, expo-status-bar, expo-notifications, expo-location, expo-build-properties, ./plugins/withAndroidRtlLock. With the token, `@sentry/react-native/expo` comes first.
- Location calls (for MOR/MCO): the prompt is in `OrderTypeSelectScreen.tsx:76` and `LocationPickerMap.tsx:203`. `CheckoutScreen.tsx:288` reads permission without prompting. CLAUDE.md §7 says location is asked "only on the pickup tab and Use my location"; whether `OrderTypeSelectScreen` is the pickup tab is for the owning package to confirm.
- Native AsyncStorage contents (for MLB/MCO, relevant to F-MCF-01-003): first-run flag, consent notice, cart, pending checkout session, last payment method, theme, language. The session is in the keystore on native and in AsyncStorage on web.
- `MAP_PROVIDER` defaults to `mapbox` (`src/lib/env.ts:34`). The `google` value must come from the EAS and Vercel environment; neither `eas.json` nor `export-web.js` sets it.
- Tests that pin this package's files: `plugins/withAndroidRtlLock.test.ts`, `src/lib/webExportSourceMaps.test.ts`, `src/lib/sentryAndroidMapping.test.ts`, `src/lib/env.test.ts:81-126`, `src/lib/webIndexTemplate.test.ts`, `src/components/iosPurposeStrings.test.ts`, `supabase/functions/_shared/legacyKeyGuard.test.ts:141-142`.

<!-- source: notes/xref/MCO-01.md -->

### MCO-01 cross-references

- **Mobile errors (`apps/mobile/src/lib/errors/userMessage.ts`)**: the
  checkout's single place-order catch (`CheckoutScreen.tsx:897`) depends on
  `describeFailure` for every refusal; only four order refusals are recognised,
  so coupon, zone, delivery-closed and product-unavailable refusals from
  `place_order` read "Something went wrong." (F-MCO-01-001). The owner of
  `userMessage.ts` should check this list against every customer-facing
  `raise exception` in the effective `place_order` /
  `place_customer_order` / `begin_checkout_session` bodies.
- **Mobile pending-session store (`pendingSessionStore.ts`)**: the key is
  device-wide, not per user; `CheckoutScreen.tsx:315-337` recovers it on every
  checkout mount for whoever is signed in. Whether a second account on the same
  phone can resume or verify the first account's session depends on
  `payment-verify` / `payment-initiate` refusing a session the caller does not
  own; check in the EFP packages.
- **Mobile address book / order context**: `isOrderContextValid`
  (`orderContext.ts:68-88`) does not check that the context's `addressId` is
  still in the address book; `preselectAddress` (`addressBook.ts:147-156`)
  substitutes the default or first address. Together with
  `CheckoutScreen.tsx:138-143,255-271` this lets the pin and the submitted
  address differ (F-MCO-01-003).
- **DB, `place_order` (`20260924120000_place_order_variant_availability.sql`)**:
  redemption is `least(requested, live balance, fit)` (`:461-465`); the client
  does not re-read the balance at submission (F-MCO-01-002). The idempotency
  pre-check (`:185-191`) runs before the profile `for update`, so two
  concurrent calls with one key rely on the partial unique index named in
  `20260712170000_checkout_sessions_hardening.sql:10` (F-MCO-01-008).
- **DB, delivery zones (`20260710120000_delivery_zones.sql`)**: one active zone
  per branch is kept by `set_branch_delivery_zone` (`:144-150`), not by a
  constraint; the checkout pre-check assumes it (F-MCO-01-010).
- **Mobile strings (`i18n/strings.ts:193`, `:579`)**: `loyaltyOrderTooSmall`
  carries "SAR" / «ريال» as text around an interpolated amount
  (F-MCO-01-006).
- **Mobile typecheck**: `apps/mobile/tsconfig.json` does not set
  `noUnusedLocals`; with it, `tsc` reports unused imports across the app (for
  example `CheckoutScreen.tsx:21`, `:25`), so dead imports are not gated.

<!-- source: notes/xref/MCO-02.md -->

### MCO-02 cross-references

- **Pending checkout slot is device-wide** (`features/checkout/pendingSession.ts:20`,
  `'sm.pendingCheckoutSession'`) and survives sign-out
  (`store/AuthProvider.tsx:149-157` clears nothing in AsyncStorage). For the
  auth/session package (MAU) and the payment-return route package: see
  F-MCO-02-001. `app/payment/return.tsx:64-65` persists any strict-UUID
  `session` from the deep link before any verify succeeds.
- **404 is a definite answer the client reads as transient.**
  `payment-verify/index.ts:108` and `payment-initiate/index.ts:69` answer 404
  for a session the caller's RLS hides; `services/api.ts:477-481` turns it into
  a thrown `Error`, and `recoverPendingSession` keeps the session
  (`pendingSession.ts:199-204`). For the payment Edge Function packages (EFP):
  whether a distinct status or code for "not yours / not found" should be
  returned.
- **Two terminal-status sets.** Client `TERMINAL_STATUSES`
  (`pendingSession.ts:90`: failed, cancelled, expired, refunded) and server
  `SESSION_TERMINAL_STATUSES` (`_shared/moyasar.ts:1144`: failed, cancelled,
  expired). No test compares them (F-MCO-02-002).
- **`decideLoyaltyRedemptionChange`** calls `computePreviewTotals`
  (`features/checkout/previewTotals.ts`, another package); its correctness
  rests on that function's parity with `compute_order_snapshot`
  (`previewParity.test.ts`).
- **`checkoutGuards.test.ts`** (another package) is the unit test for
  `decideQuantityChange`, `resolveBlockReason`, `appliedCouponSurvives`,
  `decideCompChange` and `decideLoyaltyChannelChange`; not read here.
- **`lastPaymentMethodStore`** has no direct test; call sites
  `CheckoutScreen.tsx:60`, `:230`, `:872`.

<!-- source: notes/xref/MCO-03.md -->

### MCO-03 cross-references

- **Cart store (`apps/mobile/src/store/CartProvider.tsx`,
  `utils/format.ts:49-56,125-127`)**: `computePreviewTotals` takes the subtotal
  from each line's stored `unitPrice`, which is computed when the item is added
  (`CartProvider.tsx:88`, `:102`). The parity fixture uses server prices as
  inputs, so it cannot catch a persisted cart whose stored price is older than
  the current product or variant price. The cart package should check whether a
  restored cart re-prices its lines, and what the checkout shows when the
  server's total differs from the preview. Money is safe either way, because
  `place_order` re-prices; the risk is a preview that disagrees with the charge.
- **`validate_coupon` (`20260920120000_promo_disclosure_hardening.sql:60-116`)**:
  every refusal message is English. `CouponRow.tsx:81` renders it verbatim
  (F-MCO-03-001). The owner of `lib/errors/userMessage.ts` or `services/api.ts`
  `coupons.validate` should decide where translation belongs.
- **`scripts/checkout-preview-parity.sh --check`** is not run by any workflow
  (F-MCO-03-003). The CI-workflow package (`sql-suites.yml`, `.github/sql-ci/run.sh`)
  should record whether that is intended.
- **`LoyaltyChannelNote` and `CheckoutScreen.tsx:482`**: the channel
  explanation is driven by the screen's own `loyaltyChannelOk`, not by
  `PreviewTotals.loyaltyBlockedByChannel`, which is dead (F-MCO-03-002).
- **Effective money-path bodies**: `place_order` and `compute_order_snapshot`
  are last defined in `20260924120000_place_order_variant_availability.sql`.
  On the local chain at the pinned tree,
  `md5(pg_get_functiondef)` is `12b6816d256c` and `22e2d4293545`, the values
  the fixture records.

<!-- source: notes/xref/MCO-04.md -->

### MCO-04 cross-references

- **Mobile i18n (`apps/mobile/src/i18n/strings.ts`)**: `payStatusFailed`
  ("Failed" / «فشل», `:234` / `:614`) is shown for the dialog's `error` state
  as well as `failed` (F-MCO-04-001). Whoever audits `strings.ts` should note
  that no key exists for an outcome-unknown pill, and that `payStatusExpired`
  «منتهية» and `payStatusPending` «قيد المعالجة» have not been checked by a
  native reader here.
- **Mobile checkout screen (`CheckoutScreen.tsx`, MCO-01)**: the dialog's
  `busy` prop is set only by `verifyPaymentSession` (`:1010`, `:1042`); during
  `runOnlinePayment` it stays false, and double-start is held off by
  `payRunningRef` (`:913-914`) instead. `retryFresh` (`:1083-1087`) calls
  `placeOrder`, whose same-frame guard is the subject of F-MCO-01-008.
- **Payment WebView screen (`app/payment/checkout.tsx`)**: it ignores
  `NavResult.session` and uses its route param (F-MCO-04-005). That screen's
  package should keep that property; a change that starts reading the URL's
  session would let any https page in the WebView choose which session the
  app verifies.
- **Accessibility (`design-system/ui/a11yState.test.ts:35-40`)**:
  `PaymentMethodPicker.tsx` is the only file on `NOT_YET_CONVERTED`
  (F-MCO-04-002).
- **Mobile typecheck**: `--noUnusedLocals` flags unused `React`,
  `StyleSheet` and `color` imports across `features/checkout/view/`, including
  `CheckoutFooter.tsx`, `CheckoutLines.tsx`, `CouponRow.tsx`,
  `DeliveryLocationSection.tsx` and `Dialog.tsx`, which belong to other
  packages.

<!-- source: notes/xref/MLB-01.md -->

### MLB-01 cross-references

- `apps/mobile/src/lib/catalogSelect.ts` lists 80 columns over `branches`,
  `categories`, `products`, `product_variants`, `modifier_groups`, `modifiers`
  and `app_settings`. All exist and are SELECT-granted to anon and
  authenticated on the chain clone. Any migration that drops, renames or
  column-revokes one of them blanks the menu on every installed build
  (`catalogSelect.ts:10-13`). DBM and X01 readers: check this list before
  calling a column revoke harmless.
- `app_settings.payment_updated_by` is kept out of the app's select only by
  convention (`APP_SETTINGS_NEVER_SELECTED`); anon can still read it
  (F-DBM-02-007).
- `services/api.ts:147` and `:154` read `branch_product_availability` and
  `branch_modifier_availability` with `select('*')` (not covered by the
  catalog contract test). `mappers.ts` ignores their `snoozed_until`, while
  `place_order` lapses it (F-MLB-01-003). The sweeper is
  `branch-availability-sweep`, every minute.
- `place_customer_order`'s refusal sentences are matched literally by
  `lib/errors/userMessage.ts:95-101`. The effective definition is
  `20261012120000_cancelled_orders_guard.sql`, but the drift test reads
  `20261005120000` (F-MLB-01-005). A wording change to those four sentences
  is a customer-copy change.
- Every Edge Function call from the app goes through
  `regionalFunction()`, so it carries `?forceFunctionRegion=eu-central-1`.
  The functions' CORS allow-headers (`_shared/cors.ts:4`) do not include
  `x-region`.
- Edge Function transport failures reach the app's classifier as fixed
  functions-js sentences and classify as `unknown` (F-MLB-01-002; compare
  F-MAU-01-003 and F-MCO-01-001).

<!-- source: notes/xref/MLB-02.md -->

### MLB-02 cross-references

- `apps/mobile/src/lib/observability/webCore.ts` is shared by two surfaces:
  the Expo web export (through `index.web.ts`, Metro platform resolution) and
  the staff console (`src/lib/observability/index.ts:26` imports
  `initWebObservability` from it). A change there ships in both web builds on
  merge (CLAUDE.md §13). Packages auditing the console observability (W\*)
  should treat F-MLB-02-003, -004 and -005 as applying there too.
- `webCore.ts` imports `webRoutes.ts` (`normalizeWebRoute`,
  `normalizeTransactionName`), which is in another package; it strips query
  and fragment and templates dynamic segments (`webRoutes.ts:59-85`).
- Callers of the observability API in the customer app:
  `src/app/_layout.tsx:14-18,56` (init and `wrapRoot`),
  `src/components/ObservabilityErrorBoundary.tsx:18,40` (render errors,
  capture-once held by the boundary), `src/lib/errors/reportFailure.ts:13,39`
  (passes the raw error message as `extra.technical`, bounded to 300
  characters), `src/features/checkout/CheckoutScreen.tsx:50,1071` (card
  checkout timeline, durations only), `src/components/LocationPickerMap.tsx:30,161`
  (map load failure reason), `src/app/dev-sentry.tsx:25-54` (dev route; its
  reachability in production belongs to that route's package).
- No code in `apps/mobile/src` calls `Sentry.setUser`, so `event.user` is
  never set; `sanitizeEvent`'s user branch is defensive only.
- The native SDK (`@sentry/react-native` 8.28.0) installs its own native
  `beforeSend` and Android `beforeBreadcrumb` that do no scrubbing
  (F-MLB-02-001). Any package auditing native config (`app.json`, EAS) should
  note that native-layer events bypass `sanitize.ts`.
- `navigationLatch.ts` is consumed through `src/lib/useNavigationLatch.ts`
  (another package); the wiring test in `navigationLatch.test.ts:73-109` pins
  the hook and four call sites by source text.
- `mapsLink.ts` delegates to `src/lib/maps.ts` (`buildDirectionsUrl`,
  `hasUsableCoordinates`), audited elsewhere.

<!-- source: notes/xref/MLB-03.md -->

### MLB-03 cross-references

- `apps/mobile/src/lib/orderSelect.ts` `CUSTOMER_ORDER_COLUMNS` (27) and
  `INTERNAL_ONLY_ORDER_COLUMNS` (28) together cover all 55 columns of
  `public.orders` on the chain clone. A migration adding an `orders` column
  must put it in one list, and if customer-visible, grant it to
  `authenticated` by column: `orders` is a column-level allowlist and
  PostgREST refuses the whole order read on one ungranted column. DBM and X01
  readers: the cumulative check is `supabase/tests/order_read_contracts_test.sql`
  CASE 1, tied to the client list by `orderSelectGrantParity.test.ts:140-144`.
- `order_items` and `order_item_modifiers` carry a table-level SELECT grant to
  `authenticated` (plus redundant column grants on `note`, `variant_id`,
  `variant_name_en`, `variant_name_ar`), so new item columns are readable
  without a grant. No test compares the item and modifier projections with the
  grants; none is needed while the table grant stands.
- `public.payment_status` is an enum of `pending` and `paid` only. A refunded
  online order therefore still reads `paid`, and
  `features/orders/view/ReceiptBody.tsx:50-55` shows "Paid" for it. MOR / X03
  readers: check whether the receipt shows `refund_state` anywhere else.
- `lib/orderability.ts` `requiredCount` equals the server's
  `greatest(min_select, case when is_required then 1 else 0 end)` in
  `assert_order_item_modifier_contract`, which only runs for cash orders; the
  online path relies on the checkout snapshot.
- `lib/phone.ts` and `supabase/functions/_shared/whatsapp.ts:22-68` are
  identical rules kept in step by duplicated test cases (F-MLB-03-007). EFN
  readers: any change to one needs the other.
- `lib/payment.ts` display helpers are byte-identical to `src/lib/payment.ts:71`
  onward and are outside `src/lib/mirrorParity.test.ts` (F-MLB-03-006).
- AsyncStorage keys outside `lib/storageKeys.ts`: `consentNoticeStore.ts:17`,
  `firstRunStore.ts:14-15`, `lastPaymentMethodStore.ts:14`,
  `ThemeProvider.tsx:10`, `pendingSession.ts:20` (F-MLB-03-002). MCO / MAU
  readers checking what survives sign-out and what a second account sees:
  the cart (`spicymeal.cart`) and appearance keys are not per user; the
  consent notice and last payment method are keyed by user id.
- `lib/secureSessionStorage.ts`: iOS keychain items outlive an app deletion
  and nothing clears them on a fresh install (F-MLB-03-001). MCF readers:
  check Android backup rules for `expo-secure-store` and AsyncStorage.

<!-- source: notes/xref/MLB-04.md -->

### MLB-04 cross-references

- `classifyAddressError` (`apps/mobile/src/services/addressPayload.ts:160-162`)
  maps every `23514` to the landmark message. Measured on a local clone: the
  short-address CHECK, both arms of `enforce_address_bounds` (label over 60,
  coordinates out of range) and the landmark trigger all raise `23514`
  (F-MLB-04-003). Answers the MAU-04 note about `enforce_address_bounds`.
  Packages that own other address-creating screens (OrderTypeSelectScreen,
  checkout) should check whether they validate short address and label before
  the write.
- `supportContact.ts` is code-identical across `src/lib` and
  `apps/mobile/src/lib` (enforced by `src/lib/mirrorParity.test.ts`), so
  F-MLB-04-001, -002 and -007 apply to the console copy too. The console's
  `SettingsPanel.tsx:929-935` warns only for the three channels, not for hours
  or description.
- `variantAvailabilityMatrix.test.ts:10-13` claims only the size axis has a
  restore time; `place_order` applies lazy expiry to products and options as
  well. Code defect recorded as F-MLB-01-003; comment as F-MLB-04-004.
- `payment-verify` `abandonSession` (`supabase/functions/payment-verify/index.ts:171-172`)
  states it never writes the session row, so the address guard
  `guard_address_delete_live_checkout` (`20260801120100`) keeps an abandoned
  card checkout's address undeletable by the customer indefinitely. The copy in
  `addressPayload.ts:178` (complete the checkout, or contact us) is consistent
  with that; whoever audits the guard or `payment-verify` should decide whether
  abandon should release it.

<!-- source: notes/xref/MLB-05.md -->

### MLB-05 cross-references

- `auth.signOut` (`apps/mobile/src/services/api.ts:93-95`) discards the error
  from supabase-js; with auth-js 2.119.0 a failed global logout keeps the
  stored session (F-MLB-05-001). Packages owning `store/AuthProvider.tsx`
  (MLB-06) and `features/profile/ProfileScreen.tsx` should treat the
  `signed_out` state they set as unverified until this is fixed.
- The mobile web export and the console share one origin and one supabase-js
  storage key (`sb-<ref>-auth-token`, neither client sets `storageKey`), so a
  console AAL2 session is the `/app` session too. Own-row reads in `api.ts`
  that rely on RLS alone (`orders.listWithItems`, `addresses.listMine`,
  `accountDeletion.current`) then return staff-visible rows (F-MLB-05-002).
  Cross-audit owners for session/storage and web delivery should check any
  other `/app` read with no explicit owner filter.
- Every `.rpc` argument list in `api.ts` was matched against the live
  signature on the local chain (list in `findings/MLB-05.md`). The generic
  guard for this is `services/rpcContractParity.test.ts` (MLB-06).
- `coupons.validate` (`api.ts:550-555`) passes `validate_coupon`'s English
  `message` straight to the screen; already F-MCO-03-001.
- `loyaltyPreview.points` maps a missing figure to 0 (`api.ts:540-541`);
  already F-DBT-12 (results/findings/DBT-12.md line 63).
- `catalog.availability` and `catalog.modifierAvailability` select `*`, so
  `snoozed_until` reaches the client for products and options, but only the
  variant matrix applies lazy expiry; the code defect is F-MLB-01-003.
- `checkout.begin` returns the whole `checkout_sessions` row
  (`begin_checkout_session(...) -> checkout_sessions`), including `snapshot`,
  `coupon_code` and `idempotency_key`; all are the caller's own and all are
  column-granted to `authenticated`, so this is not an exposure. The client
  types only five fields (`api.ts:427-433`).
- `PaymentInitiateResult` (`api.ts:461-471`) omits `expiryMinutes`, which
  `payment-initiate/index.ts:473` returns on the reuse path; harmless today.
- Local harness note for later packages: `public.jwt_has_aal2()` on
  `sma_chain_template` is `select true;`, so `is_staff()` and `is_admin()`
  reduce to the role check there and AAL1 cannot be exercised locally.

<!-- source: notes/xref/MLB-06.md -->

### MLB-06 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MLB-06; none is a finding of MLB-06 unless it names one.

- _*Edge Function packages (EF*), and X-audits of the payment and POS paths._*
  `rpcContractParity.test.ts` does not scan `supabase/functions`
  (F-MLB-06-001). A scratch run with that tree added accepted every readable
  call at the pinned commit; six call shapes cannot be read, including
  `_shared/rest.ts:488` (`restRpc`, used by `order-intake/index.ts:308` for
  `place_customer_order`) and `staff-accounts/index.ts:220`, `:236`
  (`record_admin_action` with a non-literal argument object). Those calls'
  argument names need checking against the effective SQL signatures there.
- **Checkout packages (MCO-\*).** A cash order has no resume slot, and the
  cart's idempotency key is not persisted, so a relaunch after a lost
  `order-intake` response gives the restored cart a new key
  (F-MLB-06-003). How CheckoutScreen presents a lost response
  (`CheckoutScreen.tsx:855-899`) decides how likely a second tap is.
- **Auth packages (MAU-\*), `features/auth/LoginScreen.tsx`.** No signed-in
  guard: a signed-in user can open `/login` (directly on the web export) and
  sign in as another account without a sign-out, which F-MLB-06-005 depends
  on.
- **MLB-05.** The failed-logout defect is F-MLB-05-001; `AuthProvider.tsx:149-157`
  is its consumer and was not re-filed here.
- **MCA-01 xref, second item.** `parsePersistedCart` returns `env.items`
  unchecked; `CartProvider.tsx:43` hands it straight to `setItems`, and the
  reprice effect (`:65-71`) then reads `line.product`, so a malformed stored
  row reaches `repriceCart` on the first render after hydration.

<!-- source: notes/xref/MLB-07.md -->

### MLB-07 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MLB-07; none is a finding of MLB-07 unless it names one.

- **Checkout packages (MCO-\*), `features/checkout/CheckoutScreen.tsx`.** The
  submit-time pre-check (`:736-747`) uses the snapshot returned by
  `refreshAvailability` for availability only. That snapshot carries no prices
  (`store/CatalogProvider.tsx:259-266`), so a price change that lands at
  submit is charged without being shown (F-MLB-07-001). The total guard at
  `:809-812` compares the render-time preview against fresh loyalty settings,
  not fresh prices.
- **Auth packages (MAU-\*), `features/auth/LoginScreen.tsx`.** The same missing
  signed-in guard noted by MLB-06 lets a user switch accounts without a
  `signed_out` dispatch; the address book then keeps the previous customer's
  list through load and failure (F-MLB-07-003). The profile cache handles the
  same case with `auth_user` (`store/profileCache.ts:49-52`).
- **`features/order/orderContext.ts`.** `ready` is always true now that the
  order context is session-only (`store/OrderContextProvider.tsx:21`);
  `shouldForceSelection`'s `ready` argument is dead input (F-MLB-07-004 item 1).
- **X02 money path.** `place_order`'s cheapest-tier fallback
  (`order by price asc, sort_order asc, id asc limit 1`) and the client's
  `cheapestVariant` agree on price in every case; `cartSchema.test.ts:57-59`
  misstates the server rule as a refusal (F-MLB-07-004 item 6).

<!-- source: notes/xref/MOR-01.md -->

### MOR-01 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MOR-01; none is a finding of MOR-01 unless it names one.

- **Checkout packages (MCO-\*), `features/checkout/CheckoutScreen.tsx`.** The
  submit-time pre-check calls `validateCartForBranch` with all three lookups
  (`:738-741`), unlike the branch switch, which passes products only
  (`OrderTypeSelectScreen.tsx:120`, F-MOR-01-004 item 1). Checkout's delivery
  fee comes from the live branch (`:490`); the Home header's from the order
  context snapshot (F-MOR-01-006).
- **Menu packages, `features/menu/HomeMenuScreen.tsx:366-367`.** Reads
  `orderCtx.context.deliveryFee`, a value fixed at selection time
  (F-MOR-01-006).
- **Product packages, `features/product/ProductDetailScreen.tsx:225`.** The
  item note is bounded with `v.slice(0, ITEM_NOTE_MAX_LENGTH)`: a UTF-16 slice,
  which can split an emoji, the same mechanism as F-MOR-01-003's label case.
  Not audited here.
- **Database packages.** The address rules this package mirrors are
  `address_description_is_usable` (5..500 code points after `btrim` of
  `E' \t\r\n\f\x0B'`), `enforce_address_description`, `enforce_address_bounds`
  (label <= 60, coordinate ranges), `enforce_single_default_address` (demotes,
  index `addresses_one_default_per_customer` as backstop). Note limits:
  `order_note_is_acceptable` <= 280, `order_item_note_is_acceptable` <= 140,
  both over `order_note_normalized`. All read on a clone of the chain.
- **`place_order` / `compute_order_snapshot`.** Re-check branch `is_active`,
  `pickup_enabled`, `delivery_enabled`, `delivery_temporarily_closed` and the
  active-zone polygon with the same `coalesce` defaults the client uses. The
  order context comment's claim that a spoofed context cannot create an
  out-of-zone order holds on this evidence.
- **`MCF-01`.** Location is requested on the pickup tab only
  (`OrderTypeSelectScreen.tsx:70-85`) and by "Use my location" in
  `LocationPickerMap`; the permission strings in the app config were not
  checked here.

<!-- source: notes/xref/MOR-02.md -->

### MOR-02 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MOR-02; none is a finding of MOR-02 unless it names one.

- **Server loyalty rule (DBM owner of `20260918120000_loyalty_earn_on_settlement.sql`).**
  `admin_set_order_status` promotes `earn_pending` only inside the `delivered`
  transition (`:760-790`), and the latest `confirm_order_payment`
  (`20261003120000_moyasar_only_payments.sql:2170-2229`) has no promotion. An
  online order paid after delivery therefore never earns; CASE 5b of
  `supabase/tests/loyalty_earn_on_settlement_test.sql` pins this deliberately.
  Whether that is the intended customer outcome is a product decision; the
  client mirror disagrees with it (F-MOR-02-001).
- **`request_customer_pos_resend` (`20261012120000_cancelled_orders_guard.sql:189-236`).**
  For a cancelled order with a refund lifecycle the RPC returns
  `state` = `customer_order_state(...)`, i.e. `final_failure_refund_*`, while
  the app shows `cancelled_refund_*` (`orderConfirmation.ts:205-214`). The app
  never reads `res.state` (`ReceiptScreen.tsx:174-178`), so nothing renders
  the server's name today; a future client that does would show the
  POS-failure copy on a cancelled order.
- **`features/orders/view/ConfirmationHero.tsx`, `view/OrderCard.tsx`.** They
  call `orderConfirmationState(order)`; the success hero is gated on
  `presentation.success`. F-MOR-02-003 shows no test stops that flag being set
  on a cancelled-refund state.
- **`design-system/ui/Chip.tsx`.** `SelectableChip` sets
  `accessibilityRole="button"` and `hitSlop={6}` (`:28-29`) but grep finds no
  `accessibilityState`, so the selected filter on `OrdersScreen` may not be
  announced as selected. For the design-system package to confirm.
- **`services/api.ts:383-389`.** `orders.listWithItems` hides unpaid online
  orders with `.or('payment_method.is.null,payment_method.neq.online,payment_status.eq.paid')`
  and fetches the newest 20 (`ORDERS_PAGE_LIMIT`, `ordersRefresh.ts`); the
  history screen has no "load more", so older orders are not reachable in the
  app. Recorded for the services package; not a MOR-02 finding.

<!-- source: notes/xref/MOR-03.md -->

### MOR-03 cross-references

- Trust boundary, customer receipt and history. The only client-side money
  calculation in MOR-03 is the receipt line total `it.price * it.quantity`
  (`view/ReceiptBody.tsx:99`), mirroring `line_total = v_unit_price * v_qty`
  in `place_order` (first at `supabase/migrations/20260707120700_place_order.sql:183`).
  `unit_price` already includes modifiers (`apps/mobile/src/lib/mappers.ts:285`).
  Subtotal, fees, discounts, loyalty, comp, VAT and total are rendered from
  server columns unchanged. The server `line_total` column exists
  (`types/db.ts:178`) but the receipt recomputes rather than reads it.
- `loyaltyEarnState` (MOR-02) feeds the receipt loyalty row; see F-MOR-02-001
  and F-MOR-03-005 together.
- Theme guard gap for the theme/design-system package owner:
  `apps/mobile/src/theme/paletteBinding.test.ts` scans only `.tsx` files
  (`:26`) and skips `color.` reads outside a function (`:86-87`), so a
  module-scope light-palette map in a `.ts` file passes. Known instance:
  `apps/mobile/src/features/orders/view/confirmationTone.ts:16-21`
  (F-MOR-03-002). Other `.ts` modules reading the generated `color` object
  should be checked by whichever package owns them.
- `SYNC_TIMEOUT_MS` is 11 s in `supabase/functions/order-intake/index.ts:133`;
  comments still saying 5 s: `apps/mobile/src/features/orders/ordersRefresh.ts:25-26`
  (F-MOR-03-003) and `apps/mobile/src/features/orders/ReceiptScreen.tsx:96-97`
  (MOR-02's file).
- Accessibility pattern to check elsewhere: an `accessible` parent View that
  contains a `Button` makes the button unreachable to VoiceOver
  (F-MOR-03-001). `grep -rn "accessible$\|accessible " apps/mobile/src --include=*.tsx`
  lists 11 non-test sites worth checking by their packages.
- `ConfirmationHero.tsx` has lines over 400 characters but is kind `text` in
  `ledger.tsv`; the classifier in `build-ledger.mjs` may miss partly
  compressed files (F-MOR-03-008).

<!-- source: notes/xref/MUI-01.md -->

### MUI-01 cross-references

- `apps/mobile/src/app/payment/return.tsx:65` writes a link-supplied session id
  into `sm.pendingCheckoutSession` before any verify. Same lock-out root as
  F-MCO-02-001 (`features/checkout/pendingSession.ts:203` keeps a session on any
  thrown verify, including the 404 that `payment-verify/index.ts:108` returns
  for a session the caller cannot see). Recorded here as F-MUI-01-001.
- `payment/return.tsx:58-59` acts on a legacy `order` id. The order-first flow
  is still live server-side: `payment-initiate/index.ts:483` builds
  `returnQuery: order=<id>`, and `payment-return/returnLink.ts:38` forwards it
  (F-MUI-01-002). The EFP package that owns payment-initiate may want to note
  whether that flow is still reachable from any client.
- `dev-fixture.tsx:136` mounts the real `CheckoutScreen`, whose mount effect
  (`CheckoutScreen.tsx:315-329`) calls `payments.verifySession` and
  `payments.abandonSession` from `services/api` directly, bypassing
  FixtureProvider. The development EAS profile points at the production
  project (`apps/mobile/eas.json:12`). F-MUI-01-003.
- `(tabs)/_layout.tsx:44` calls `accountDeletion.current()` on sign-in and on
  every return to foreground and swallows errors; the deletion-screen lock it
  feeds is MAU-01's (F-MAU-01-001 covers the missing iOS gesture lock on
  `_layout.tsx:42`).
- Every `loginHref`/`returnTo` value in this package was checked against
  `features/auth/returnPath.ts:30-81`: `/(tabs)/orders`,
  `/select?type=delivery`, `/checkout`, `/receipt/<uuid>`, `/profile/*`,
  `/account/delete` are all accepted.
- `LocationPickerMap.tsx:7-8` claims coordinates are validated by
  `place_order`: the last definition
  (`20260924120000_place_order_variant_availability.sql:248-259`, and the
  snapshot twin at `:743-752`) refuses a null coordinate and calls
  `point_in_active_delivery_zone` on the saved address's coordinates.
- `payment/checkout.tsx:77-80` builds the return host from `SUPABASE_URL`; the
  server builds the success and back URLs from its own `supabaseUrl`
  (`payment-initiate/index.ts:269-270`). Completion detection depends on these
  two hosts matching; the `spicymeal://payment/return` deep link that
  payment-return bounces to is the fallback detection
  (`features/checkout/webviewPolicy.ts:37`).

<!-- source: notes/xref/MUI-02.md -->

### MUI-02 cross-references

- **Owner of `apps/mobile/src/components/LocationPickerMap.tsx` (native picker)**:
  it builds its map HTML once from the initial coordinates (`htmlRef`,
  `:169-174`) and hard-codes `ControlPosition.RIGHT_CENTER` (`:98`), exactly as
  the web twin does. Neither reads `ZOOM_CONTROL_POSITION` from
  `locationControl.ts` (F-MUI-02-004). Its `reportFailure` (`:155-167`) is the
  Sentry report the web twin lacks.
- **Owner of `features/checkout/view/DeliveryLocationSection.tsx`**: the
  checkout preview passes `readOnly` and a no-op `onChange` (`:152-160`). Both
  pickers ignore later `lat`/`lng` prop changes, so the preview relies on being
  remounted after the customer changes location. Confirm it is.
- **Owner of `features/cart/CartScreen.tsx`**: the line stepper at `:117` passes
  no `itemLabel`, so its buttons are announced without the dish name
  (F-MUI-02-003).
- **Owner of `features/orders/ReceiptScreen.tsx`**: `:202` passes no
  `fallbackTitle` to `ErrorView`, so a technical-looking message gets the
  English default heading in Arabic too (F-MUI-02-001).
- **Owner of `design-system/ui/Button.tsx` and `generated/buttonState.ts`
  (MUI-03)**: the press guard (`Button.tsx:59-62`) reads `state.inert` from the
  last render. Two taps before the caller re-renders with `loading` both fire.
  `legacyButtonBehaviour.test.ts` does not test this (F-MUI-02-002). Whether a
  write action is protected against double-submit depends on each caller's own
  latch.
- **Owner of `theme/paletteBinding.test.ts`**: the guard catches reads of the
  generated `color` token only. Raw hex inside a `makeStyles` factory passes it
  (`components/PaymentWebView.web.tsx:33-36`, F-MUI-02-007).
- **Owner of `features/cart/quantityLimit.ts`**: the comment says the cap is
  ``order_items_quantity_max`, a CHECK of `quantity <= 50` ``. On the migration
  chain no such CHECK exists. `order_items` has only
  `order_items_quantity_check CHECK ((quantity > 0))`. The 50 cap is a `raise`
  in the order wrapper at `20261005…_server_input_bounds.sql:448-457`,
  which uses that constraint name in its error. Check whether every
  order-creation path goes through that wrapper.
- **DB/MCO owners**: `addresses.latitude/longitude` are `double precision`.
  `place_order` reads them for the zone check and does not round them
  (F-MUI-02-005).

<!-- source: notes/xref/MUI-03.md -->

### MUI-03 cross-references

- `design-system/ui/Button.tsx` guards double presses only through the
  `loading`/`disabled` props (`generated/buttonState.ts:52-84`). Two taps that
  land before the parent re-renders with `loading` both reach `onPress`. Every
  write-performing caller (checkout Place Order, payment, address save, account
  deletion) therefore needs its own in-flight ref or a server idempotency key.
  Packages owning `CheckoutScreen.tsx` and the account screens should confirm
  this.
- `ProductCard.tsx:56` shows `product.price`. The one-tap Add (`:67`) adds to
  the local cart only; the price charged is decided by `order-intake` /
  `place_order` (other packages).
- `dev/FixtureProvider.tsx` replaces only the store contexts. Screens a fixture
  scene mounts that import `services/api` directly still reach the live
  backend (F-MUI-03-001, F-MUI-01-003). `fixtureSafety.test.ts` (MUI-04) scans
  only the fixture files.
- Mobile `Field.tsx` does not forward `required`/`invalid`, while the web
  mirror `src/design-system/ui/Field.tsx:81-82` does (F-MUI-03-002). This is a
  parity gap for the web design-system package to note.
- `a11yState.test.ts:40` exempts `features/checkout/view/PaymentMethodPicker.tsx`
  from the aria conversion (F-MUI-03-003), for the package owning that file.
- `generated/*` mirrors are identical to `design-system/*` at the pinned
  commit (`sync-design-system.mjs --check` exit 0). Defects in their comments
  (F-MUI-03-005, F-MUI-03-006) originate in the canonical sources, which are
  another package.

<!-- source: notes/xref/MUI-04.md -->

### MUI-04 cross-references

- `features/account/DeleteAccountScreen.tsx:103`, `:110`, `:131`, `:235-275`
  (another package): when the WhatsApp code cannot be sent, the screen falls
  back to a password re-authentication (`delReverifyReauthSub` "Enter your
  password to continue.", `delUsePassword`, `delWrongPassword` in
  `i18n/strings.ts:338-344`). Customers sign in by WhatsApp OTP only, so a
  customer account normally has no password. The owner of that screen should
  check whether the fallback can ever succeed for a customer, and what the
  customer is shown if it cannot.
- `theme/ThemeProvider.tsx:10` defines its storage key `sm.appearance` outside
  `lib/storageKeys.ts`. Already recorded by MLB-03 (storage-key registry); not
  repeated as a MUI-04 finding.
- `app/dev-fixture.tsx:96-97` (MUI-01) passes `useLocalSearchParams` output
  typed `string` to `resolveFixtureGate`. Expo Router returns an array for a
  repeated parameter (`?fixture=a&fixture=b`), and `(flag ?? '').trim()` at
  `dev/fixtureGate.ts:98` would then throw. Development builds only: a release
  build returns `not-dev` at `:97` before reaching `.trim()`.
- `dev/fixtureOrders.ts` fixtures render through `dev/OrderFixtures.tsx` (MUI-03)
  and `features/orders/view/ReceiptBody.tsx` (orders package); the VAT and
  points figures they show are F-MUI-04-002.
- Copy shown for `final_failure_refund_pending` on a zero-total paid order
  (`oc_failed_refund_pending_body`, `strings.ts:399`) is already tracked as gap
  PG-30 in `docs/readiness/20261113-card-payments-gaps.md:150`.

<!-- source: notes/xref/MUI-05.md -->

### MUI-05 cross-references

- **Owner of `features/checkout/view/CheckoutFooter.tsx` (MCO)**: the Terms and
  Privacy links in the consent line are drawn in `colors.ember` at caption
  size (`:99`, `:129`) on `appSurface` (`:119`): 3.49:1 in dark, under AA.
  Use `colors.emberText` (F-MUI-05-001).
- **Owner of `features/orders/view/confirmationTone.ts` (MOR-03)**: the guard
  in `theme/paletteBinding.test.ts` does not walk `.ts` files and skips
  module-scope reads, so `TONE_COLOR` is invisible to it (F-MUI-05-002, same
  root as F-MOR-03-002).
- **Owner of `components/SaudiRiyalSymbol.tsx` (MUI-02)**: the default fill
  `token.appText` (`:30`) is the LIGHT ink, and the alias hides it from the
  guard. Dormant: the only caller, `Price.tsx:40`, always passes a colour.
- **Owner of `services/api.ts`**: `DbOrder` is imported at `:32` and used only
  in a comment at `:327`; `myProfile` selects `profiles` with `'*'` (`:99`).
  Check against the column grants on `profiles`.
- **Owner of `lib/mappers.ts`**: `CustomerOrderItem` (`:273-274`) re-declares
  the item shape because `DbCustomerOrderWithItems` in `types/db.ts:244-246`
  omits `variant_name_*` (F-MUI-05-003).
- **Owners of loyalty-history and role-aware code**: `types/db.ts` lacks
  `expire`/`earn_pending` and `branch_staff`/`call_center`
  (F-MUI-05-003). Do not rely on these unions as exhaustive.
- **Trust boundary (§5.5)**: every client-side money calculation in this
  package is a preview. The order body carries ids and quantities only
  (`features/cart/cartOrderBody.ts:13-27`, `services/api.ts:280`).
  `computeUnitPrice` mirrors the line price `place_order` computes, and
  `cartSubtotal` mirrors the subtotal. Both idempotency indexes are scoped by
  `customer_id` (`orders_idempotency_idx`, `checkout_sessions_idem_idx`).

<!-- source: notes/xref/SCR-01.md -->

### Cross-references from SCR-01

- `scripts/audit-gate.mjs:39` imports `FORBIDDEN_LIBS` from `scripts/bundle-forbidden-libs.mjs`; `bundleScanCovers` requires `package.json` `scripts.build` to contain `node scripts/bundle-forbidden-libs.mjs dist`. CFG/package.json package: keep that text chained with `&&`.
- `scripts/audit-web-high.mjs` and `scripts/audit-mobile-high.mjs` share expiry `2027-01-31` and proof `src/lib/picomatchReachability.test.ts`; run by `.github/workflows/production-gates.yml:145,154` and `.github/workflows/dependency-audit-weekly.yml:63,68` (CIW packages).
- Tests for this package live in `src/lib/auditGate.test.ts`, `src/lib/bundleForbiddenLibs.test.ts`, `src/lib/picomatchReachability.test.ts` (WEB/test package). None runs the `bundle-forbidden-libs.mjs` CLI entry (F-SCR-01-001).
- The three asset generators import `scripts/lib/png.mjs` (another SCR package); `build-play-screenshots.mjs` output is checked by `scripts/check-play-screenshots.mjs` (SCR-02).
- `scripts/branch-audit.sh` is referenced by `docs/GIT_BRANCHES.md`; no workflow or test runs it.

<!-- source: notes/xref/SCR-02.md -->

### SCR-02 cross-references

- The `isMain` guard defect (main module skipped through a symlinked path) is in
  three scripts: `scripts/bundle-forbidden-libs.mjs` (F-SCR-01-001),
  `scripts/check-immutable-asset-names.mjs:67` and
  `scripts/check-workflow-pins.mjs:107` (F-SCR-02-001). Any SCR-03 script with
  the same guard should be checked for it.
- `docs/reference/database.md` is not a reliable RLS index (F-SCR-02-008).
  Cross audits on access (X01) should read `pg_policies` on a chain clone, not
  the reference page.
- `docs/ownership.json` source `supabase/functions/tap-*/**` matches no file
  (Tap removed); the other 22 rules all match at least one tracked file.
- `checkout-preview-parity.sh --check` passes at the pinned tree against
  `sma_chain_template` (digest `096d83735e2f`, 23 carts, card and cash agree).
  The `place_order` / `compute_order_snapshot` md5 pair on the chain is
  `12b6816d256c` / `22e2d4293545`.

<!-- source: notes/xref/SCR-03.md -->

### Cross-references from SCR-03

- `scripts/web-budget.mjs:161`, `scripts/bundle-forbidden-libs.mjs:191` and
  `scripts/check-immutable-asset-names.mjs:67` share the same `isMain` guard,
  which skips the script and exits 0 when `process.argv[1]` is an absolute path
  through a symlink. A relative invocation from a symlinked working directory is
  not affected (getcwd resolves the link), which is how `package.json:11` calls
  all three. See F-SCR-01-001 and F-SCR-03-002; whoever audits
  `check-immutable-asset-names.mjs` should record the same.
- `scripts/check-test-phone-numbers.mjs` (other package) reads only the `number`
  field of `scripts/test-phone-allowlist.json`; `used_in` is unchecked
  (F-SCR-03-005).
- `apps/mobile/src/dev/fixtureData.ts:43,253` uses the one realistic-shaped
  allowlist entry (F-SCR-03-004); the auditor of that file should not repeat the
  number in results.
- `apps/mobile/src/features/order/LaunchOrderTypeModal.tsx:34-35` is still
  machine-compressed although `format:check` passed its last change (#451)
  (F-SCR-03-001). The auditor of that file should pretty-print it per §2.1.
- `.prettierignore` exempts `*.md`, `supabase/migrations/` and `supabase/tests/`
  from `format-check.mjs` rule 1 (F-SCR-03-007); relevant to `CFG-*` and to the
  plan's own §0 row 11.
- `scripts/lib/png.mjs` is imported by `build-logo-mark.mjs`,
  `build-play-icon.mjs`, `build-play-feature-graphic.mjs`,
  `build-play-screenshots.mjs` and `check-play-screenshots.mjs`; its decoder
  skips CRCs and ignores `tRNS` (F-SCR-03-006), which bears on the screenshot
  "no alpha" verdict.
- `sync-design-system.mjs --check` compares only four hard-coded modules
  (F-SCR-03-003); `scripts/check-design-system-hygiene.mjs` (other package)
  should be checked for whether it lists `generated/` contents.

<!-- source: notes/xref/SKL-01.md -->

### SKL-01 cross-references

- `.claude/skills/{expo-native-ui,expo-ui,find-skills}` are symlinks into
  `.agents/skills/` (LNK-01 owns the links). The skills are loaded into agent
  sessions, so their text is effective agent instruction.
- `.agents/skills/expo-ui/SKILL.md:6` grants
  `Bash(node *expo-ui/scripts/list-components.js *)` (F-SKL-01-001). Any
  package auditing `.claude/settings.json` or agent permissions (GOV-\*)
  should treat skill frontmatter `allowed-tools` as a second source of
  pre-approved commands.
- `skills-lock.json` folder hashes reproduce for all five skills (SKL-01 for
  three, SKL-02 for `frontend-design`); no CI job checks them (F-SKL-01-003).
  CIW-\* packages: there is no `skills` reference in `.github/` or `scripts/`.
- `expo-ui/scripts/list-components.js` is CommonJS under the root
  `package.json:5` `"type": "module"`, so it fails to load (F-SKL-01-004).
- Vendored storage guidance says never use AsyncStorage; the app uses it in
  `apps/mobile/src/features/notifications/consentNoticeStore.ts:15` and
  `apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:10`
  (F-SKL-01-005).

<!-- source: notes/xref/SKL-04.md -->

### SKL-04 cross-references

- The 35 rule files are advisory third-party content. Root `AGENTS.md:14` says the vendored `AGENTS.md` of this skill is "not repository policy"; it does not mention the rule files or `SKILL.md`.
- For the package that audits `skills-lock.json`: the `computedHash` algorithm is undocumented and seven local constructions did not reproduce the recorded value for `vercel-react-native-skills` (F-SKL-04-005). The 35 rule files, plus `_sections.md`, `_template.md` and `animation-derived-value.md`, are byte-identical to the publisher's default branch on 2026-11-25.
- For the mobile packages: apps/mobile declares `react-native-reanimated` 4.7.1 and `react-native-worklets` 0.13.0 but no source file imports Reanimated; `TouchableOpacity` remains in `apps/mobile/src/components/ObservabilityErrorBoundary.tsx:57` and `apps/mobile/src/app/dev-sentry.tsx:78`.

<!-- source: notes/xref/SQH-01.md -->

### Cross-references from SQH-01

For the packages that audit `supabase/tests/*` (DBT), the Lazywait functions
(EFL) and the migrations (DBM).

- **DBT, `lazywait_sync_scheduler_test.sql:28-37`.** Its hermetic
  `net.http_post(url, headers, body, timeout_milliseconds)` is a different
  signature from bootstrap's pg_net-shaped one, so it creates an overload and
  makes the driver's named call ambiguous. Together with the updatable vault
  stub view, this is why the suite is quarantined. It passes in full once both
  are corrected (F-SQH-01-001).
- **DBT, `lazywait_mapping_test.sql:100`.** `products.total = 1` assumes an
  empty catalog. `run.sh` loads `supabase/seed.sql` (four products) first. It
  passes in full once the seed products are removed (F-SQH-01-002). This is the
  only test of `lazywait_mapping_status`, which `src/lib/api.ts` calls.
- **DBT, `server_input_bounds_test.sql:780`.** It builds its own dblink
  conninfo rather than reading `test.dblink_conninfo`. It fails in a sandbox
  where the OS user does not match the role (F-SQH-01-008).
- **DBT, eight suites paste the production `jwt_has_aal2()` body**; all copies
  match `20260810142000_staff_mfa_aal2.sql:29` today (F-SQH-01-006). Every
  other suite runs with AAL2 forced true by `harness.sql:61-67`.
- **DBM, `20260710140000_whatsapp_otp.sql:74-76`.** On re-apply it drops
  `integration_settings_provider_type_check` and then fails to re-add it.
  Production never re-applies it; recorded for the idempotence lens
  (F-SQH-01-003).
- **DBM/EFP, `payment-refund-worker`.** `supabase/config.toml:102-105` says
  the cron job "stays off until the owner re-enables it". On the CI template the
  job row is `active = true` with schedule `*/5 * * * *`, because the stub's
  `cron.schedule` always sets `active = true`. Whether Production's job is off,
  or the driver gates itself, is for the payment and migration packages to
  confirm.
- **EF matrix.** `supabase/config.toml` declares all 24 function directories.
  13 have `verify_jwt = false`: payment-webhook, lazywait-sync,
  lazywait-webhook, push-dispatch, whatsapp-webhook, auth-send-sms-whatsapp,
  payment-return, payment-refund, payment-admin-test-return,
  account-delete-process, account-delete-scheduler, operations-alert-dispatch,
  admin-push-dispatch. CIW-01's matrix note already lists the deploy flags
  derived from this file.

<!-- source: notes/xref/VND-01.md -->

### VND-01 cross-references

- **CFG-01 (`vercel.json:74`)**: `script-src` has no `'wasm-unsafe-eval'`.
  Headless Chrome 153 refuses the RTL plugin's WebAssembly compile under this
  exact policy, in the page and in a `blob:` worker. Any other WebAssembly
  the web build might load meets the same refusal. That includes the mapbox-gl
  3.25 optional decoders named in its config (`DRACO_URL`, `MESHOPT_URL`,
  `BUILDING_GEN_URL`), if a style ever triggers them. Details: F-VND-01-001.
- **WLB-04 (`src/lib/map.ts`)**:
  - `:43-46` claims self-hosting keeps the strict CSP working. That is false
    for the wasm half (F-VND-01-001).
  - `:5` says "Mapbox is the default", and `:14` does fall back to `mapbox`.
    But `:39` calls Mapbox the "fallback provider". The two comments
    contradict each other.
  - `:62` passes a no-op callback, so a plugin load error is never visible.
- **WCO-02 (`src/components/mobile/LocationPicker.tsx:5`)**: it imports
  `ensureRtlTextPlugin` and never calls it (`grep -n "ensureRtlTextPlugin("`
  finds no call there; the same grep finds the call at
  `DeliveryZoneModal.tsx:122`). So the branch-location picker, used by
  `src/components/admin/BranchEditModal.tsx:18-19,183`, never shapes Arabic
  labels. The current tree is unchanged.
- **WAD-02 (`src/components/admin/DeliveryZoneModal.tsx:122`)**: the only
  caller of the plugin.
- **Mobile map package (`apps/mobile/src/components/LocationPickerMap.tsx:115-116`)**:
  the Expo app loads `mapbox-gl` 3.7.0 from `api.mapbox.com` in an inline
  HTML document and does not load the RTL plugin at all. Arabic shaping there
  is that package's question.
- **DEP-\* / CIW (dependency gates)**: the vendored bundle is outside
  `package.json`, so `npm audit` and the `Dependency audit (high+)` job never
  cover it. No hash is recorded in the repository (F-VND-01-003).

<!-- source: notes/xref/WAD-01.md -->

### WAD-01 cross-references

- **AppContext (`src/context/AppContext.tsx:180,1157-1169`)**: `updateBranchSettings` returns `void` and reports failure only through `setWriteError`. Every caller that `await`s it gets an already-resolved promise. In this package that is `BranchPoliciesPanel.tsx:78` feeding `BranchEditModal.tsx:88` (F-WAD-01-001). Any other caller of `updateBranchSettings` or of the other `void (async () => ...)()` wrappers beside it (`updateProduct`, `deleteProduct`) has the same shape; the owning package should check each for an `await` on a non-promise.
- **`src/lib/api.ts:1137-1139` (`wrapUpdate`)**: no row count, so an update that row-level security filters to zero rows is not an error. Affects every `admin.update*` call. Owning package: the `src/lib` audit.
- **`BranchCard.tsx:165` (WAD package owning `src/components/admin/view/branches/`)**: `onCommit={(v) => onUpdate({ estimatedDeliveryMinutes: v ?? undefined })}`. With `branchPatchToDb` (`src/lib/mappers.ts:449-451`) an emptied ETA is never written, the same defect as `BranchEditModal.tsx:87` (F-WAD-01-011).
- **`src/components/admin/branchDeletion.ts:17,21`**: the confirmation text understates the cascade (F-WAD-01-005). The file is in another package's scope; the finding is recorded here because `BranchPoliciesPanel.tsx:87` is the only caller.
- **`apps/mobile/src/features/menu/BannerCarousel.tsx:122-125` (pinned) and `bannerRoute.ts` (current tree)**: only a product banner is tappable; the console still offers Category (F-WAD-01-007). The mobile package should confirm no other consumer of `homepage_banners.action_type = 'category'`.
- **`supabase/migrations/20261124…_catalog_image_url_checks.sql` (current tree, not in the pinned tree)**: adds `homepage_banners_action_value_safe` (a UUID when `action_type = 'product'`) and an https check on the banner image. Whether it is applied in Production is unknown to this package; the delta audit should record it. The banner panel does not validate either value before sending.
- **WAD-02 (`CompMembersPanel.tsx`)**: that package records the failed-load false all-clear as F-WAD-02-001; `BannerManagementPanel.tsx:330-333` has the same pattern (F-WAD-01-008).
- **`src/lib/branchImport.ts` (parsers and templates)**: owned by another package; this package relied on its template comment (`:447-451`, "Pre-filled as closed") and the duplicate keys at `:370-373`. Its behaviour was not re-audited here.

<!-- source: notes/xref/WAD-02.md -->

### WAD-02 cross-references

Client call to server object, as read at the pinned commit. "Gate" is the first statement of the body unless stated.

| Client (path:line)                      | Server object                                                                     | Defined last in                                               | Gate                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| `lib/compMembersApi.ts` list            | `admin_list_comp_members()`                                                       | `20260827100000_comp_members_by_phone.sql:421-452`            | `is_admin()` (role and AAL2), 42501                             |
| `lib/compMembersApi.ts` listAudit       | `admin_list_comp_member_audit(integer)`                                           | `20260827100000_comp_members_by_phone.sql:456-486`            | `is_admin()`, 42501                                             |
| `lib/compMembersApi.ts` search          | `admin_search_role_candidates(text, integer)`                                     | `20260827090000_admin_search_phone_normalization.sql`         | `is_admin()`, 42501; 2-character minimum                        |
| `lib/compMembersApi.ts` set             | `admin_set_comp_member(uuid, boolean, text, text)`                                | `20260827100000_comp_members_by_phone.sql:279-414`            | `is_admin()`; reason 3-500; refuses no-op                       |
| `lib/couponsApi.ts` list/create/update  | table `public.coupons`, policy `coupons_admin_all`                                | `20260707120400_coupons.sql:35-39`                            | `is_admin()` in using and with check                            |
| `lib/couponsApi.ts` listReferencedCodes | `admin_coupon_usage_counts()`                                                     | `20260919120000_security_audit_db_hardening.sql:238`          | `is_admin()`, 42501                                             |
| `lib/couponsApi.ts` remove              | trigger `guard_used_coupon_identity`                                              | `20260810100500_coupon_code_identity_guard.sql:16-54`         | refuses delete of an order-referenced code (23503)              |
| `DeliveryZoneModal.tsx` Save            | `set_branch_delivery_zone(uuid, jsonb, text, boolean)` via `adminApi` api.ts:1120 | `20260710120000_delivery_zones.sql:103-160`                   | `is_admin()`; stores `ST_Multi`; at least 4 points              |
| `DeliveryZoneModal.tsx` Clear           | `clear_branch_delivery_zone(uuid)` via api.ts:1131                                | `20260710120000_delivery_zones.sql:164-181`                   | `is_admin()`; sets `is_active = false`                          |
| consumer of the zone                    | `place_order` / `compute_order_snapshot` delivery-zone guard                      | `20260924120000_place_order_variant_availability.sql:256,750` | raises P0001 "Delivery area is not configured for this branch." |

Mounts: `AdminDashboard.tsx:334` (`comps`, ungated), `:344` (`coupons`, `!isAccountant`), `BranchPoliciesPanel.tsx:173-181` (zone modal, `disabled={isAccountant}`).

`is_admin()` last defined in `20260810142000_staff_mfa_aal2.sql:38-50`: `current_app_role() = 'admin' and jwt_has_aal2()`. Not executed: the local Postgres cluster was down.

<!-- source: notes/xref/WAD-03.md -->

### WAD-03 cross-references

Client call to server object, as found in the integrations console package.

| Client (pinned tree)                                                        | Calls                                                              | Server object                                         | Gate                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------- |
| `IntegrationCard.tsx:189` via `AppContext.saveIntegration` and `api.ts:457` | RPC `upsert_integration_settings`                                  | `20260710170000_email_integration.sql:16-70`          | `is_admin()` at `:39`                       |
| `AppContext.tsx:456-465`                                                    | RPC `list_integration_settings`                                    | `20260707121000_integration_settings.sql`             | admin only                                  |
| `EmailServerPanel.tsx:34,44`                                                | function `email-test-config` (`status`, `test_send`)               | `supabase/functions/email-test-config/index.ts`       | `decideAdminAuthorization` (admin and AAL2) |
| `LazywaitCatalogMapping.tsx:112`                                            | function `lazywait-catalog` (`pull`)                               | `supabase/functions/lazywait-catalog/index.ts`        | `is_admin` rpc at `:37`                     |
| `LazywaitCatalogMapping.tsx:134`                                            | RPC `import_lazywait_catalog`                                      | `20260826080000_import_lazywait_addon_groups.sql:295` | `is_admin()` at `:335`                      |
| `LazywaitCatalogMapping.tsx:178,191`                                        | RPC `set_lazywait_mapping`, `clear_lazywait_mapping`               | `20260824120000_product_variants.sql:151-242`         | `is_admin()`                                |
| `LazywaitCatalogMapping.tsx:97`                                             | RPC `lazywait_mapping_status`; table read `lazywait_catalog_items` | `20260708150000_lazywait_catalog_mapping.sql:180`     | `is_staff()`                                |
| `LazywaitPanel.tsx:55`                                                      | RPC `admin_lazywait_sync_monitor`                                  | `20261009120000_admin_lazywait_sync_monitor.sql`      | `is_staff()`                                |
| `LazywaitPanel.tsx:69`                                                      | RPC `requeue_lazywait_order`                                       | `20261015120000_cancelled_order_followups.sql:253`    | `is_admin()`                                |

Mirror pair: `lib/lazywaitRequeue.ts` (client) and SQL `lazywait_requeue_eligibility`; the state list the monitor must
render is the CHECK in `20260721120000_lazywait_confirmation_lifecycle.sql:62-64` (nine states; the panel's `STATE_TONE` knows seven).

Server keys the card cannot set: `statement_descriptor` and `moyasar_webhook_secret_token` (read in `_shared/moyasar.ts`).

<!-- source: notes/xref/WAD-04.md -->

### WAD-04 cross-references

- **DBM-03 (`20260712140000_legal_documents.sql`)**: F-DBM-03-004 already records that legal text is edited in place with no history and that `updated_by` is never written. F-WAD-04-002 adds the console half: Save is one click, accepts a blank title or content on an active row, and can deactivate a policy. Any fix to the table (non-empty checks, a version table) should be read with F-WAD-04-002 and F-WAD-04-011.
- **DBM (`20260910120000_loyalty_multipliers.sql:84-100`)**: the table's `loyalty_multipliers_one_scope` and `loyalty_multipliers_window_ordered` checks are stricter than the campaign form (F-WAD-04-006); all three scope foreign keys are `on delete cascade`, so the panel's "(deleted)" marker cannot normally occur.
- **DBM (`20261007120000_audit_trail.sql:350-382`)**: the five audited tables are `products`, `product_variants`, `coupons`, `categories`, `app_settings`. `legal_documents` and `loyalty_multipliers` are not among them (F-WAD-04-007).
- **DBM (`20260707120900_loyalty_audit.sql:310-336`)**: `adjust_loyalty_points` is the only loyalty write the console makes; no ceiling other than the integer range and a fixed reason string (F-WAD-04-001).
- **WAD owner of `OrderReceiptModal.tsx`**: the status select commits on `change` (`:168-171`) and cancelling alone has a confirmation (`:91-97`); F-WAD-04-004 depends on that file. The receipt is driven by a copy held in `LiveOrdersPanel` (F-WAD-04-003).
- **AppContext package**: `updateOrderStatus` (`AppContext.tsx:1051-1070`) returns silently when `canTransitionOrder` refuses; the panel assumes it acted (F-WAD-04-003). `ORDERS_POLL_LIMIT = 500` bounds what `viewById` can find (F-WAD-04-005).
- **`src/lib/api.ts` package**: `legalDocs.update` has no precondition on `updated_at` (F-WAD-04-011); `loyalty.adjustPoints` accepts a `reason` the console never passes (F-WAD-04-001).
- **`src/lib/loyaltyStats.ts` and `SettingsPanel.tsx:675`**: the same `discountPerPoint || default` pattern, and an input that yields 0 when cleared (F-WAD-04-008).
- **X14**: F-X14-006 (English strings in Arabic mode) and F-X14-014 (browser-zone windows) overlap F-WAD-04-010 and F-WAD-04-013.
- **Test environment**: `LiveOrdersPanel.test.tsx` cannot be transformed here until `apps/mobile` dependencies are installed, because Vite reads `apps/mobile/tsconfig.json`, which extends `expo/tsconfig.base`, while loading `apps/mobile/src/lib/observability/webCore.ts` through `AppContext`. An environment limit of this machine (the plan's Phase 0 installs both trees); not verified against CI.

<!-- source: notes/xref/WAD-05.md -->

### WAD-05 cross-references

- **Console API wrappers (`src/lib/api.ts:1137-1142`, `wrapUpdate` and `wrapDelete`)**: neither checks the number of affected rows, so a write refused by row security returns success. Every console panel that writes through them is affected (F-WAD-05-008). Whoever audits `api.ts` should size the other callers.
- **`src/lib/api.ts` `productImages.removeByUrl` (pinned `:1295-1299`)**: deletes without looking for other references; fixed in the current tree at `:1348-1365` (F-WAD-05-001). Check the matching bucket delete policy in the storage migration package.
- **`src/utils/calculations.ts:332-338` `parseCSVMenu`**: at the pinned commit takes no existing products and so cannot detect duplicates (F-WAD-05-002). The starter template `getCSVTemplateData()` (`:251-258`) contains three sample rows with real-looking prices and hot-linked Unsplash photos; an unedited import would put them on the live menu.
- **`src/components/admin/adminLocales.ts:146`**: the Arabic `csv_help` says the upload adds and "updates" the menu for all branches; the import only inserts. Wording belongs to the locales package.
- **Mobile `ProductCard.tsx:46` and `cartSchema.ts:26`**: the card shows `products.price` as "from"; the charge comes from the tier (`place_order` `coalesce(v_variant.price, v_product.price)`). See F-WAD-05-003; the mobile packages should confirm how the card price is derived for tiered products.
- **`src/components/admin/MoyasarPaymentPanel.tsx:238-246` (WAD-06)**: the webhook verification code is shown also when `disabled` is true (accountant). Who may read `integration_sync_logs` through `paymentGateway.latestWebhookVerification` is for the owner of `src/lib/api.ts`. The code is one-time and short-lived, so impact is low.

<!-- source: notes/xref/WAD-06.md -->

### WAD-06 cross-references

- **DBM (`20260903120000_operations_alert_email_dispatch.sql:644-679`)**: `claim_operations_alert_emails` has no age limit on `pending` rows, so a queue built while the email provider was disabled or had no recipients is sent in full the moment the gate opens, 20 rows per five-minute tick. Confirm in the migration package and in X09 (F-WAD-06-001).
- **EFN (`supabase/functions/operations-alert-dispatch/index.ts:188-217`)**: three "quiet" outcomes (provider disabled, SMTP target refused, no recipients) return HTTP 200 and leave rows pending; nothing in the console or the health snapshot reports them. The matching health card is `configuration_only` / `not_monitored` (`20261013120000…sql:1922-1932`). For X16 (F-WAD-06-001).
- **DBM (`20260903120000…sql:97-122,204-259,375-405`)**: `dispatch_language` and `dispatch_min_severity` are settable through `operations_alert_settings_update` but not returned by the settings RPC and not shown in the console; the daily digest is emailed with no severity floor. For X08 and WAD docs on alerts (F-WAD-06-002).
- **EFP (`supabase/functions/payment-test-config/index.ts:62-73`)**: all actions, `status` included, require `is_admin()` (role and AAL2), so the accountant case of the console card is a 403 (F-WAD-06-012). Provider behaviour was not read beyond the gate and the one-line description of each action; it is inside the §6 freeze.
- **DBM / X01 (`20260707121300_payments_and_sync.sql:62-66`)**: `integration_sync_logs` is readable in full by `is_staff()` (admin and accountant at AAL2); the console's single-column projection is not a barrier (F-WAD-06-015).
- **WAD-05 (`MoyasarPaymentPanel.test.tsx`)**: renders only `disabled={false}`; has no popup, accountant or stale-invoice case (F-WAD-06-010 to 012).
- **WAD-07 (`PushToolsPanel.tsx`)**: the broadcast confirm is the pattern F-WAD-06-003 compares the email switch with; the owner of that package should confirm the comparison.
- **X14**: Arabic strings in `MoyasarPaymentPanel.tsx` and `OperationsAlertsPanel.tsx` need a native read; none is recorded (F-WAD-06-013).

<!-- source: notes/xref/WAD-07.md -->

### WAD-07 cross-references

Package WAD-07: console admin panels, part 1. Items below belong to other packages or need their owners to confirm.

- **Report feed shape (`supabase/migrations/20260806*_admin_ranged_orders_and_stats.sql`, DBM package).** `admin_list_orders_for_range` is gated on `is_staff()` (admin or accountant at AAL2, `20260810*_staff_mfa_aal2.sql`). It returns `discount_amount` and `loyalty_discount_amount` separately, and `lazywait_sync_state`, but `src/lib/reports.ts:64-93` (`mapReportOrder`, WLB package) drops the last two. See F-WAD-07-001 and F-WAD-07-006. The projection has no payment or refund column (F-WAD-07-009).
- **`src/lib/mappers.ts:205-212` (`mapSyncStatus`).** Collapses `pending`, `skipped` and `awaiting_payment` (via the legacy enum kept by `20260721*_lazywait_confirmation_lifecycle.sql:382-387`) into `not_synced`. The Lazywait audit report reads it (F-WAD-07-006).
- **`F-CFG-01-001`** reported the null product key in `ReportsPanel.tsx` from `tsc --strict`; it is recorded here as F-WAD-07-007 and is fixed in the current tree by `buildProductSales` (`src/lib/reports.ts:153`).
- **`supabase/functions/push-dispatch/index.ts:504-543` (EFP package).** The broadcast arm has no idempotency key; the console relies on a client-side confirm (F-WAD-07-012). Its audience (`is_active` and `promos_enabled`, lines 519-522) matches `customer_push_device_counts` (`20261010*_customer_push_device_counts.sql:64-66`), checked.
- **`src/lib/api.ts:1346-1355` (`invokePush`).** Throws on any non-2xx or transport error; no timeout and no distinction between "not sent" and "sent, response lost" (F-WAD-07-012).
- **`src/lib/operationsHealthApi.ts:232-236` and `:156-175`.** `summary()` converts an RPC error into a client-built "unavailable" summary stamped with the current time (F-WAD-07-015). `probeAvailability` (line 223) is the sibling that keeps the error.
- **`src/components/admin/view/integrity/IntegrityTable.tsx:195-199` (WAV package).** Renders the timeline from a bare object with no incident id (F-WAD-07-018). `integrityView.ts:79` has no upper clamp (F-WAD-07-019).
- **`supabase/migrations/20260721*_order_integrity_watchdog.sql:921-949` (DBM package).** `order_integrity_suppress_incident` is `is_admin()`-gated and accepts any future `p_until` (F-WAD-07-019).
- **`src/lib/onlinePaymentGate.ts` (WLB package).** Console-only gate; its header says the settings RPC does not consult it. The server-side half of "online payment may be turned on" was not read in this package (F-WAD-07-021).
- **`src/components/AdminDashboard.tsx:368`.** Mounts `OrderIntegrityPanel` without `adminLang` (F-WAD-07-016); `:353` passes it to `OperationsHealthPanel`.

<!-- source: notes/xref/WAD-08.md -->

### WAD-08 cross-references

- **Console API layer (`src/lib/api.ts:1101-1104`, `updateSettings`)**: the write is
  `update(patch).eq('id', true)` and checks `error` only. A row filtered out by the
  `app_settings_admin_update` policy returns no error and zero rows, so the Support
  save and the debounced loyalty and brand writes report success on a filtered write
  (F-WAD-08-009). Not executed: the local cluster was down.
- **Console state (`src/context/AppContext.tsx:320-342,1252-1273`)**: brand and loyalty
  edits update local state, then a 600 ms debounced patch; on failure there is no
  revert and no re-read except for the four expiry schedule keys. Any package that
  reviews `AppContext` should read F-WAD-08-001 for what that means for the loyalty
  fields.
- **`src/components/admin/view/orders/LiveOrdersPanel.tsx:219`**:
  `vatPercentage={brandSettings?.vatPercentage || 15}` turns a deliberately set 0%
  into 15 for the receipt fallback. It only matters for an order with no stored
  `vatAmount` (`OrderReceiptModal.tsx:88`), which production rows always have, so
  low. Owner package should confirm.
- **`src/lib/numericField.ts` and `NumericCommitField.tsx`**: the correct pattern
  exists and is used for VAT only. The six loyalty inputs in `SettingsPanel.tsx`
  still use the pattern the header of `numericField.ts` describes as the defect.
  `BranchPoliciesPanel` is a consumer of the same module; other numeric admin
  inputs elsewhere should be grepped for `parseFloat(... ) || 0`.
- **`StaffAccessPanel.test.tsx` and the vitest environment**: collection fails here with
  `Cannot find module 'expo/tsconfig.base/tsconfig.json'` because the web `src/` import
  graph (`design-system/ui/Text` to `design-system/generated/tokens.ts`, and
  `src/lib/observability/index.ts`) reaches `apps/mobile/src/...`, and `expo` is not
  installed in the root `node_modules`. Any test that imports a design-system
  component will fail the same way on a checkout without the mobile install. CI is
  expected to install it (not checked).
- **Payments tab and `payment-initiate`**: F-WAD-08-004 depends on
  `PAYMENT_ALLOW_TEST_CHECKOUT` (`supabase/functions/_shared/paymentTestCheckout.ts`),
  which the console cannot read. The payments packages (X03) hold the live-state question.

<!-- source: notes/xref/WAD-09.md -->

### WAD-09 cross-references

- `StaffAccessPanel` calls RPCs `admin_list_staff`, `admin_search_role_candidates`, `admin_set_user_role`, `admin_list_role_change_audit` (via `src/lib/staffAccessApi.ts`). Effective definitions: `20260810140000_staff_role_administration.sql` (set role: is_admin before and after the advisory lock, last-admin guard); search RPC redefined in `20260827090000_admin_search_phone_normalization.sql`.
- `StaffAccountsSection` calls only the `staff-accounts` Edge Function (list, create, reset_password, delete). The function allow-lists `branch_staff` and `call_center`, refuses its own caller as target, re-asserts `is_admin()` before service-role mutations, and audits reset and delete in `admin_action_audit` (no console view reads that table).
- `StatsPanel` calls RPC `admin_order_stats` (`20260806130000_admin_ranged_orders_and_stats.sql:173`, is_staff gate; staff = admin or accountant at AAL2). Refetch is keyed on `AppContext.ordersLastUpdated` (stamped at `AppContext.tsx:428,452`).
- `WhatsAppOtpPanel` calls Edge Function `whatsapp-test-config` (admin plus AAL2) through `src/lib/api.ts:490-505`; `test_send` uses `_shared/whatsappSend.ts` `sendOtpViaWhatsApp` with purpose `phone_verification`.
- `branchDeletion.ts` is called from `BranchPoliciesPanel.tsx:87-88`; the delete itself is a direct `supabase.from('branches').delete()` at `src/lib/api.ts:1090` under RLS `is_admin()`.
- Foreign keys referencing `public.branches` with `on delete cascade` (migration sources): catalog `branch_product_availability`, delivery zones, `campaigns`, `staff_branch_assignments`, snooze, three delivery-control tables, modifier availability, `loyalty_multipliers`, delivery requests, branch reference entries and reveals, variant availability. `orders` is `restrict`; `checkout_sessions` is no action.
- `loyaltyCampaignState.test.ts` imports `campaignState` and `scopeLabel` from `LoyaltyCampaignsPanel.tsx` (package WAD-04).

<!-- source: notes/xref/WAD-10.md -->

### WAD-10 cross-references

- **Edge Function package for `admin-push-dispatch`** (`supabase/functions/admin-push-dispatch/index.ts:255-268`): the recipient query reads every `admin_push_subscriptions` row with no check that the owning admin still passes the admin predicate; only the self scope filters by `admin_id`. Relevant to F-WAD-10-004.
- **Database package for `20260927120000_admin_push_subscriptions.sql`**: `delete_admin_push_subscription` and `admin_push_state` are caller-scoped (lines 175-176, 201-204), which is what makes F-WAD-10-001 case (b) behave as described. The save RPC reassigns a row on endpoint conflict (lines 149-150), so a second admin subscribing on the same browser takes the row over.
- **App context package** (`src/context/AppContext.tsx:781-786`): `signOut` performs no push cleanup (F-WAD-10-004).
- **Service worker package** (`src/lib/pwa/registerServiceWorker.ts:25-27`): registration failure resolves null and is invisible to the hook, so `serviceWorker.ready` can wait forever (F-WAD-10-003).
- **Console views package** (`PushBell.tsx:36,74-89`): the failed label overrides the state label; a `denied` state renders non-interactive (F-WAD-10-002, F-WAD-10-007).

<!-- source: notes/xref/WAV-01.md -->

### WAV-01 cross-references

- **`NumericCommitField` callers**: `src/components/admin/SettingsPanel.tsx:291` (VAT percentage, `max={100}`, `disabled={isAccountant}`) and `src/components/admin/view/branches/BranchCard.tsx:148,155,162` (delivery fee, delivery minimum, ETA). F-WAV-01-001 (Escape writes the abandoned value) affects all four. The packages owning those files should not re-file it, but should note that `SettingsPanel.tsx:290` also renders a visible, unassociated `<label>` above the field, so the VAT label appears twice.
- **Branches write path**: `supabase/migrations/20260707…_catalog.sql:17-18` (`>= 0` checks, no upper bound) and `:122-126` (`_admin_write`, `is_admin()`). The accountant `disabled` on the numeric fields is backed by the server.
- **`AdminDashboard.tsx` (WCO-01)**: seeds and follows the URL hash through `parseTabFromHash` (`:66-68`, `:83-93`); its reset effect (`:196-206`) covers only health, alerts and integrity, so a role-gated tab (`coupons` for an accountant) renders a blank viewport (F-WAV-01-006). The coupons panel is guarded at `:343`; the data stays closed by RLS.
- **`AdminDashboard.tsx:245-265`**: the only `PushBell` site, admin only; `adminPush.error` is passed to the bell and shown nowhere else (F-WAV-01-011).
- **`AdminDashboard.tsx:298-305`**: the only `AdminSidebar` site; `healthAlert` comes from `deriveHealthBadge` (`:182`). The compact trigger does not show it (F-WAV-01-004).
- **`LiveModeBadge`**: used by `AdminHeader` and by `src/components/ops/CallCentreConsole.tsx:15`; the producer type is `src/context/AppContext.tsx:223,377`.
- **`adminTime`**: `relativeAge`/`exactTime` are re-exported by `src/components/admin/view/health/healthView.ts:80` and used by `OperationsAlertsPanel.tsx:21`, `StaffAccessPanel.tsx:12`, `CompMembersPanel.tsx:38`, `LazywaitCatalogMapping.tsx:11`. The Arabic day form in `relativeAge` (F-WAV-01-005) shows wherever it is used.
- **`AlertRow`**: only caller `OperationsAlertsPanel.tsx:361`, which caches `[]` on a failed timeline fetch (F-WAV-01-007). The owning package should confirm that behaviour in the panel.

<!-- source: notes/xref/WAV-02.md -->

### WAV-02 cross-references

- **WAD (`src/components/admin/BranchEditModal.tsx:86`)**: an empty ETA maps to `undefined`. `branchPatchToDb` (`src/lib/mappers.ts:449`) then drops it, so the ETA cannot be cleared from the modal either (F-WAV-02-001).
- **WAD (`src/components/admin/BranchPoliciesPanel.tsx:66`)**: after `opsApi.pauseDelivery` succeeds, the panel also calls `updateBranchSettings(..., { deliveryTemporarilyClosed: true })`. That is a second, direct `branches` write, not just the re-read the comment says it is. Check whether the `emit_branch_delivery_event` and `signal_delivery_change` triggers then record the pause twice.
- **WAD (`src/components/admin/BannerManagementPanel.tsx:343`)**: banner reorder writes `sort_order + delta`, not a dense renumber. `src/lib/branchConfigApi.ts:125` says area reorder "matches how banners move", but area reorder renumbers densely (`workingHours.ts:81-90`).
- **WAV (`src/components/admin/view/health/HealthSystemCard.tsx:171-172`)**: the comment says `healthView.test.ts` pins the branch_availability metric set. It does not (F-WAV-02-004). The card does not render `paused_branches`, `disabled_areas`, `untimed_closures` or `worst_overdue_minutes`.
- **DBM (homepage_banners RLS)**: the policy `homepage_banners_select_staff` (`is_staff()`) is OR'ed with the public policy. A staff account signed in to the customer app would therefore receive inactive and out-of-window banners through `apps/mobile/src/services/api.ts:128-132`, which does no client-side filtering. This needs confirming in the mobile package.

<!-- source: notes/xref/WAV-03.md -->

### WAV-03 cross-references

- **Database package for `20260918120000_loyalty_earn_on_settlement.sql`** (`admin_set_order_status`): `ready` allows `out_for_delivery` and `delivered` whatever the order type, and `delivered` is terminal. The console mirrors this in `ORDER_STATUS_TRANSITIONS` (`src/context/AppContext.tsx:256-263`) and offers both from one `<select>` with no confirmation (F-WAV-03-001, F-WAV-03-011; server half already F-DBM-12).
- **Database package for `20260721170000_order_integrity_watchdog.sql`** (`order_integrity_suppress_incident`, lines 921-947): no upper bound on `p_until`; executed locally (F-WAV-03-007). Suppressed incidents still count in `order_integrity_health_summary` (`20260810113000…:74-79`, `status <> 'resolved'`).
- **Console panel package for `src/components/admin/OrderIntegrityPanel.tsx`**: `toggleTimeline` (lines 92-97) does not discard a stale response (F-WAV-03-008); `health` stays null after a failed first load, which `IntegritySummary` renders as healthy (F-WAV-03-006).
- **Console panel package for `src/components/admin/OperationsHealthPanel.tsx`** (lines 157-158) and **`src/lib/operationsHealthApi.ts:235`**: the summary is cast, not validated, and every server system is rendered; an unknown id crashes `HealthSystemCard` (F-WAV-03-003).
- **Snapshot body `operations_health_snapshot_internal`** (latest in `20261016120000_refund_retry_backoff.sql:2025-2185`): `branch_availability` emits `paused_branches`, `disabled_areas`, `untimed_closures`, which no console card renders (F-WAV-03-005).
- **`src/lib/confirmCopy.ts`** (current tree only): the cancel prompt fix for F-WAV-03-002 lives there.

<!-- source: notes/xref/WAV-04.md -->

### WAV-04 cross-references

Client call to server object, as found in the Live Orders view package (pinned tree).

| Client                                                          | Calls                                                   | Server object                                                                                                     | Gate                           |
| --------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `OrdersRequiringVerificationCard.tsx:41` via `api.ts:1007-1011` | RPC `list_pos_confirmation_required(p_limit)`           | `20260721120000_lazywait_confirmation_lifecycle.sql:1082-1121` (not redefined later)                              | `is_admin()` at `:1093`        |
| `PaymentsNeedingAttentionCard.tsx:89` via `api.ts:715-719`      | RPC `list_payments_needing_attention(p_limit)`          | `20261013120000_payment_refund_visibility.sql:2295-2310`; core `payments_needing_attention_internal` `:2171-2290` | `is_admin()` at `:2303`        |
| `PaymentDetails.tsx:49` via `api.ts:721-729`                    | table read `payment_records` (safe columns, newest one) | policy `payment_records_staff_read` (`20260707121300_payments_and_sync.sql:42-43`)                                | staff RLS                      |
| `PaymentDetails.tsx:81` via `api.ts:677-678`                    | function `payment-test-config` action `verify_order`    | `supabase/functions/payment-test-config/index.ts:71,174`                                                          | `is_admin` rpc (role and AAL2) |

Mirror pairs checked:

- `verifyReasonKey` (`ordersView.ts:202-210`) against the producers of `orders.pos_confirmation_reason`: `_shared/lazywait.ts:330,342,347` and `lazywait-sync/index.ts:463,652,691`, plus the migration fallbacks `missing_ref` and `connection`. Every produced value is mapped.
- `attentionReasonKey` (`paymentsAttentionView.ts:54-91`) against `_shared/moyasarRefund.ts` failure codes, including the templates `http_${status}`, `refund_${status}` and `payment_${status}`, and `lease_expired` from `20260729090000_payment_refund_scheduler.sql:153`. Unknown values fall back to Other with the code shown.
- `syncTone` (`ordersView.ts:95-110`) against the `orders_lazywait_sync_state_check` list (nine states, `20260721120000:62-64`): `awaiting_payment` and `confirmation_required` fall to the warning default.

For the `ModalShell.tsx` package: two `ModalShell` instances open at once each add and remove `inert` on `#root` unconditionally (`ModalShell.tsx:105-116`), and both register a document Escape listener (`:141-150`). Whether any screen stacks two shells was not checked here.

<!-- source: notes/xref/WAV-05.md -->

### Cross-references from WAV-05 (console admin views)

#### For WAD-01 (`src/components/admin/BranchEditModal.tsx`)

`:193-195` render three `ToggleChip`s without `onLabel`/`offLabel`, so the
Arabic console shows English state words (F-WAV-05-004). Unchanged in
`auditcur3`.

#### For the package holding `src/components/admin/StatsPanel.tsx`

- `:18` names `buildBranchSalesRows` as the function that sums per-branch
  sales; the file calls `buildBranchSalesRowsFromTotals` (`:95`) and the
  former has no production caller (F-WAV-05-007).
- `:98` `stats?.branches ?? []` makes every branch read "no sales" while the
  aggregate loads or after it fails (F-WAV-05-006).
- `:86-87` count operational branches on `isActive` alone; see F-WAV-05-002 for
  the two channel flags this ignores.

#### For the package holding `src/components/admin/view/branches/WorkingHoursEditor.tsx`

`:84-86` pass `label={label('Open', 'مفتوح')}` and `onLabel={label('OPEN',
'مفتوح')}`, so an open day reads «مفتوح مفتوح» in Arabic. Not verified by
rendering; read only.

#### For WOP-01 / WOP-02 (`BranchConsole.tsx`, `CallCentreConsole.tsx`)

`BranchConsole.tsx:528-541` and `CallCentreConsole.tsx:427` close one dialog
and open another in the same handler; with `ModalShell` as it is, focus falls
to `body` when the second closes (F-WAV-05-003, scratch-tested).

#### For DBM (`20260806130000_admin_ranged_orders_and_stats.sql`)

`admin_order_stats` per-branch `sales` (`:196-204`) sums every status, while
`delivered_revenue` (`:191`) filters to delivered. The console labels the
first "Sales" (F-WAV-05-001).

<!-- source: notes/xref/WCO-01.md -->

### WCO-01 cross-references

- `src/App.tsx` routes through `chooseConsoleAudience` (`src/lib/consoleAudience.ts`); `admin` = admin or accountant behind `StaffMfaGate`; `ops` = branch_staff or call_center with no MFA gate, by design (`src/lib/roles.ts:32-43`). Server checks for ops RPCs belong to the WOP packages.
- `AdminDashboard` shows Settings, Integrations, Legal, Menu, Banners, Branches and Comps to an accountant; only coupons (role) and three capability tabs are hidden. Writes from those panels must be refused server-side by `is_admin()`; the panels' own packages (WAD-*) own that check.
- `OperationsAlertsPanel` receives `isAdmin={canTriage}` (`AdminDashboard.tsx:362`), and `canTriageRole` is `role === 'admin'` (`src/lib/orderIntegrityTriage.ts:12`): role only, no AAL2 test in the client; the RPCs decide.
- `MapSearchBox` is used by `src/components/admin/DeliveryZoneModal.tsx:351` and `src/components/mobile/LocationPicker.tsx:141`; the Google key travels in `X-Goog-Api-Key` from the browser, so its referrer restriction (dashboard state) is the only control on it.
- `ObservabilityErrorBoundary` relies on `apps/mobile/src/lib/observability/webCore.ts:261-276` and `sanitizeEvent` in `beforeSend` (`:145-156`); event scrubbing belongs to the observability package.
- Session sharing: console `src/lib/supabase.ts:26-28` uses default storage; `/app` web export uses `apps/mobile/src/lib/secureSessionStorage.ts` (web branch at `:54`). AccessNotices' shared-session claim rests on both resolving to the same default key.

<!-- source: notes/xref/WCO-02.md -->

### WCO-02 cross-references

- **For whoever owns F-TA3-004 (tier A) and X05:** upstream Supabase Auth refuses to enrol a new factor from an AAL1 session when the user already has a verified one. `internal/api/mfa.go` `validateFactors`: `if numVerifiedFactors > 0 && session != nil && !session.IsAAL2() {` returns `"AAL2 required to enroll a new factor"` (`ErrorCodeInsufficientAAL`, 403). Read on 2026-11-25 from the default branch. The hosted Auth version is not pinned in the repository, so this is likely, not confirmed. F-WCO-02-004 records the remaining UI defect.
- **For the BranchEditModal / branches package and X15:** `src/components/mobile/LocationPicker.tsx` is used only by `src/components/admin/BranchEditModal.tsx:18-19,183`, not by any customer surface. Under `VITE_MAP_PROVIDER=google` its Mapbox effect still runs. With no Mapbox token, mapbox-gl 3.25.0 throws in the constructor (measured in headless Chrome), so the throw reaches the root error boundary (F-WCO-02-001). `DeliveryZoneModal.tsx:120` has the correct provider guard.
- **For X14:** `Price` (`src/components/Price.tsx:41-49`) puts its spoken label on a generic span, and the inner SVG is an unnamed `role="img"`. Playwright's ARIA snapshot shows `img` with no name and no currency (F-WCO-02-002). The MFA gate's English-only copy is already F-X14-005, so no new finding was raised for it here.
- **For DBM-12 / X04:** `src/context/AppContext.test.ts` pins the order-type-blind ladder that F-DBM-12-003 describes (`:26` `ready → delivered`, `:25` `ready → out_for_delivery`), and no test compares it with the SQL (F-WCO-02-006). A fix for F-DBM-12-003 must change both sides and these cases.
- **For WCO-01 / design-system packages:** `formatAmount` returns `0.00` for a non-finite amount (`design-system/generated/money.ts`), so `Price` shows a NaN total as a valid zero. That is display only. The owning package should decide whether it hides an upstream bug.

<!-- source: notes/xref/WCO-03.md -->

### WCO-03 cross-references

- `src/context/AppContext.tsx:256-268` `ORDER_STATUS_TRANSITIONS` is identical to the effective `admin_set_order_status` table (local chain): received to preparing or cancelled; preparing to ready or cancelled; ready to out_for_delivery, delivered or cancelled; out_for_delivery to delivered or cancelled; both terminals empty. Neither looks at `order_type` (server side recorded as F-DBM-12-003).
- Realtime token after TOTP (F-WCO-03-001): any other client that opens a Realtime channel before `mfa.verify()` has the same problem. The ops consoles (`useOpsChangeFeed`) are outside the MFA gate and unaffected. `StaffMfaGate.tsx` owner: the fix belongs next to its `reload()` call.
- `admin_list_orders_with_items` returns the newest `p_limit` orders union every unsettled order; the console merge never learns that an old unsettled order settled (F-WCO-03-003). Any other client that merges this feed into a local list has the same gap.
- `validateShortAddress` (generated from `design-system/fieldState.ts`) is used by `apps/mobile/src/features/profile/addressForm.ts:102` without digit normalisation, unlike `apps/mobile/src/lib/phone.ts:39` (F-WCO-03-009). Owner of the design-system source package and the mobile address packages.
- `src/data/initialData.ts` brand placeholders feed the Brand tab permanently through `mappers.ts:307-316`; the discarded-edit side is F-X20-001.
- `consoleLoadWiring.test.ts` imports `LazywaitPanel`, which transitively loads `apps/mobile/src/lib/observability/webCore.ts`; under vitest that needs `expo/tsconfig.base` resolvable, so the root suite depends on mobile dependencies being installed.
- Earlier tiered notes on the same file: `notes/tierA-A3.md` F-TA3-001 (same as 002), F-TA3-002 (debounced live settings, not repeated), F-TA3-006 (no load cancellation, not repeated), F-TA3-007 (same as 004), F-TA3-008 (part of 005).

<!-- source: notes/xref/WCO-05.md -->

### WCO-05 cross-references

- `parseCSVMenu` (`src/utils/calculations.ts:332`) is called from `src/components/admin/MenuManagementPanel.tsx:303` (paste) and `:372` (file). Its output goes to `AppContext.bulkUploadMenu` (`src/context/AppContext.tsx:1214`), which inserts categories, then products one by one through `productToDbInsert` (`src/lib/mappers.ts:379`). That path persists `image_url` and `is_active`, but not `modifierGroupIds` and not the generated `cat-csv-*`/`prod-csv-*` ids. The empty-image default is F-TAA4-007 and F-WCO-05-001, fixed on the default branch. The unchecked image scheme is F-X10-002.
- `getVATBreakdown` has one caller, `OrderReceiptModal.tsx:88`, and only as a fallback when `order.vatAmount` is absent. Production rows persist `vat_amount`.
- `calculateDistance` has no caller (F-WCO-05-009). `generateId`, `riyadhDayStartIso` and `riyadhNextDay` are used only inside `calculations.ts`.
- The public legal page reads `legal_documents` as `anon`. On the chain template, `legal_documents_select_public` is `FOR SELECT TO anon, authenticated USING (is_active)`, and `UNIQUE (document_type)` holds. Every title and body column is `NOT NULL`, so the `null` branches in `legalPage.ts` and `prerender.ts` are defensive only.
- `vite.config.ts:33-96` (the `prerenderLegal` plugin, another package) is the only caller of `renderStaticLegal` and `injectPrerender`. It reads `process.env.VITE_SUPABASE_URL` directly, not `loadEnv`. The owning package should check whether a local build with only a `.env` file therefore skips the snapshot.
- The console's dark palette (`src/theme-dark.css`) has no contrast test. `src/design-system/contrastContract.test.ts:100-101` points to the mobile dark test only. In the current tree, `auditcur3/src/design-system/ui/statusInkWiring.test.ts:49` checks only that three ink tokens are present in `theme-dark.css`, not their ratios.
- Claim: the `src/types.ts:276-286` comment says `PaymentSettings` was removed on 2026-11-11 "when the owner confirmed Moyasar and asked for the other gateways' code to be removed". The CLAUDE.md in this session's context (§6) says the final provider has not been selected. The governance/claims packages should reconcile which statement is current. This package does not decide it.
- Comp: `Order` has no comp fields; see F-X02-005 and F-WCO-05-006.

<!-- source: notes/xref/WCO-06.md -->

### WCO-06 cross-references

- **Package owning `src/utils/calculations.ts` (`parseCSVMenu`, pinned `:332-470`)**: the only caller of `readCsv`. It refuses the text only on `unclosedQuoteRow !== null` (`:356`) and does not check for a line break inside any cell, so a quoted field that a later record closes yields one merged record with the second row's price (F-WCO-06-001, executed). The fix direction touches both files.
- **WAD-05 (`src/components/admin/MenuManagementPanel.tsx:690-736`)**: the import preview shows only English name, price and calories plus a count; it is the only place a merged row could be noticed before Commit.
- **Packages owning `src/lib/map.ts` and `src/lib/observability/index.ts`**: they read nine `VITE_*` names that `src/vite-env.d.ts` does not declare, so they are typed `any` and cast at the call site (F-WCO-06-002).

<!-- source: notes/xref/WLB-01.md -->

### WLB-01 cross-references

- **`src/lib/api.ts` is the console's RPC contract.** Every RPC it names exists on the local chain with a matching identity signature and `authenticated` EXECUTE, and none is executable by `anon`; return shapes of the ten jsonb RPCs were called as an admin and match the client interfaces. Packages auditing those RPCs can take the client's argument names from `api.ts` as verified.
- **`orders.setStatus` (pinned `:983-996`)** fires `push-dispatch` `order_status` with the admin's JWT and discards the answer. Nothing retries a `failed` or `retry` outcome for a console transition (F-WLB-01-001). Whoever audits `push-dispatch` and the notification log should say whether a server-side retry was intended.
- **`sendAdminPushConfirmation`**'s only caller is `src/components/admin/useAdminPush.ts:156`, which swallows its throw; the sender's 200-status diagnoses are never shown (F-WLB-01-002). The `useAdminPush` package owns the UI half.
- **Branch delete cascades fourteen tables** (`pg_constraint` on the local chain), including `branch_reference_reveals`, `branch_delivery_events` and `branch_availability_events`. The `api.ts` comment names two (F-WLB-01-003); the console confirmation is F-WAD-01-005. The migrations that created those FKs should be checked for whether CASCADE on audit history was a decision.
- **`requeue_lazywait_order` returns the whole `orders` row** (F-WLB-01-008), the shape `20260724200000` removed from `place_order` for customers.
- **`integration_sync_logs` is readable in full by `is_staff()`** (admin and accountant at AAL2, `integration_sync_logs_staff_read`). `paymentGateway.latestWebhookVerification` selects only two fields, but the policy grants every column of every row. The package owning that table should check what `request`/`response` hold for Lazywait and WhatsApp rows.
- **Dead client paths:** `coupons.list/create/update/remove`, `orders.items`, `addresses.update`, and `orders.place` (reachable only through `AppContext.placeOrder`, which has no consumer). The `AppContext` package should confirm the web checkout is unreachable; its idempotency-key fallback `${Date.now()}-…` is not a UUID while `place_customer_order.p_idempotency_key` is `uuid`.
- **Already recorded elsewhere and fixed since:** F-TA3-001 (`auth.signOut`), F-X09-004 (`integrations.upsert`), F-WAD-05-001 and F-TAA4-005 (`productImages.removeByUrl`), F-WAV-03 (stranded counters); summarised as F-WLB-01-007.

<!-- source: notes/xref/WLB-02.md -->

### WLB-02 cross-references

- `branchDeletion.ts` is the source of the two-table cascade sentence also found in `src/lib/api.ts:1071` and in the delete prompt (`src/components/admin/branchDeletion.ts:21`). The prompt is F-WAD-01-005; this package records the module comment as F-WLB-02-001, now with the cascade set measured on the local chain (fourteen cascading foreign keys, plus `campaign_redemptions` one level down).
- `branchImport.ts` parser defects (F-WLB-02-002) sit under the panel defects F-WAD-01-006 and F-WAD-01-010; the hours they write are advisory only.
- `compute_campaign_discount` comment "SERVER-computed merchandise subtotal" is false in `20260728…_discounts_campaigns.sql:271` and `20260920…_promo_disclosure_hardening.sql:200`; the DBM package that owns those files should carry it if it has not. Client side is F-WLB-02-003.
- The blocked-delete message names a "Close Branch" control; the button is `src/components/admin/view/branches/BranchCard.tsx:281`, English-only (WAV/WAD territory for the label itself).
- `compMembers` callers: only `src/components/admin/CompMembersPanel.tsx`, which validates the reason (minimum 3 only).

<!-- source: notes/xref/WLB-03.md -->

### WLB-03 cross-references

- **Package owning `src/components/admin/CouponsPanel.tsx`**: the Bounds editor's "Discount cap" input (`:662-677`) is enabled for fixed codes while the create form disables it (`:396`); with `couponsApi.updateBounds` (`src/lib/couponsApi.ts:375-384`) this lets a cap land on a fixed code, which `validate_coupon` then applies (F-WLB-03-001). `draftRisks` (`:196-208`) parses bounds with `Number()` while `create` uses `optionalNumber` (F-WLB-03-002).
- **Package owning `apps/mobile/src/features/checkout/CheckoutScreen.tsx`**: the delivery pre-check uses `deliveryZones.find(...)` (pinned `:569`), the first active zone of the branch only, and blocks the order button when the point is outside it (`:574-584`); the server `point_in_active_delivery_zone` accepts a point inside ANY active zone of the branch (`exists ... z.is_active and ST_Covers(...)`). A branch with two active zones could have a valid delivery refused on the client. Not verified whether a branch can hold two active zones; worth checking there and in the zone RPC.
- **Package owning `src/lib/api.ts`**: `consoleLoadApi.test.ts` and `imageUpload.test.ts` pin request shapes at `api.ts:396-440, 739, 912, 1210-1217, 1273-1280, 1363-1385`; those tests mock Supabase and prove nothing about server behaviour.
- **Package owning `src/lib/imageUpload.ts` (WLB-04)**: its tests live in this package (`src/lib/imageUpload.test.ts`, 1-173, ran green).

<!-- source: notes/xref/WLB-04.md -->

### WLB-04 cross-references

- **For X04 / WAD-03 (Lazywait Retry):** `src/lib/lazywaitRequeue.ts` mirrors `lazywait_requeue_eligibility` only. The server Retry `requeue_lazywait_order` refuses more (cancelled since `20261015120000…sql:272`; refund lifecycle and any status other than `received` in the current tree, `20261022120000_pos_resend_refund_guards.sql:49-52`). `admin_lazywait_sync_monitor` / `LazywaitMonitorRow` (`src/lib/api.ts:136-149`) return neither `status` nor `refund_state`, so the console cannot mirror those refusals. F-WLB-04-001.
- **For WAD-03 (mapping table):** the scorer behind F-WAD-03-004's preselection rates unrelated short names `medium` via raw character substrings (`Ice`/`Rice` 0.825). F-WLB-04-002.
- **For WAD (Settings → Loyalty) and X02:** `discountPerPoint || 0.1` appears in `src/lib/loyaltyStats.ts:44` and `src/components/admin/LoyaltyLedgerSection.tsx:58`; the server substitutes 0.10 only for NULL and refuses redemption at 0 (`place_order`, checked on the template). `SettingsPanel.tsx:675` saves 0 when the field is cleared. F-WLB-04-003.
- **For X16 / X01 (audit trail):** `loyalty_multipliers.updated_by` is never written by any client or trigger. F-WLB-04-004.
- **For the mobile legal package:** `apps/mobile/src/lib/legal.ts` is a second hand-kept copy of `src/lib/legal.ts` with no parity test. F-WLB-04-007.
- **For X06 (privacy):** `prepareImageForUpload` uploads the picked file unchanged (metadata included) on its keep, not-smaller, over-5-MB and error paths, to public buckets. F-WLB-04-006.

<!-- source: notes/xref/WLB-05.md -->

### WLB-05 cross-references

- **`src/components/ops/branchConsole.ts:278-286` (`productBlockedByOptions`) and `optionOnlyBranches` / `buildClosureSummaries`**: they receive modifier groups from `mapModifierGroup`, which keeps inactive modifiers for staff sessions (F-WLB-05-001). The owning ops package should check every helper that counts "open" options, and `apps/mobile/src/lib/orderability.ts` for the customer side, which sees active options only.
- **`src/lib/api.ts:790`**: the catalog `modifiers` fetch selects every row the caller may read. The same shape may apply to other catalog reads that staff RLS widens (`products`, `branch_delivery_zones`). `mapProduct` documents that it keeps inactive variants on purpose (`mappers.ts:77-83`). The owning package for `api.ts` (WLB) should check each consumer.
- **`apps/mobile/src/features/menu/menuSections.ts:120-121`**: categories are sorted by `sortOrder` with no tie-break, unlike products (`:137-138`) and unlike the console `sortRows` (F-WLB-05-002). The mobile package owns the app half.
- **`src/context/AppContext.tsx:1073`**: a new category is ranked `categories.length + 1`, which repeats an existing rank after a deletion (F-WLB-05-002). The owner of `AppContext.tsx` should also check the product insert rank at `:1099` (`products.length + 1`).
- **`supabase/migrations/20260709…_payment_methods.sql:50-84` (`set_payment_settings`)**: gated on `is_admin()` only; the provider and mode rule lives only in `src/lib/onlinePaymentGate.ts` (F-WLB-05-004). The payment cross-cutting audit should record it. Any fix is under the CLAUDE.md §6 freeze.
- **`apps/mobile/src/lib/map.ts`**: calls itself a mirror of `src/lib/map.ts`, but has no `pk.` public-token check for Mapbox where the web copy does (`tokenLooksPublic`). For the mobile package (noted in F-WLB-05-005).
- **`apps/mobile/src/lib/legal.ts` and `src/lib/legal.ts`**: `LEGAL_DOCUMENT_TYPES` and the fallback titles are duplicated with no guard (F-WLB-05-005). Both lists matched at the pinned commit.
- **`src/lib/productEditMapper.test.ts:24-38`**: the real pin for the `productToDbUpdate` omissions, which `mappers.ts:413-414` attributes to `mappers.test.ts` (F-WLB-05-006). WLB-04 owns `mappers.test.ts`; whichever package owns `productEditMapper.test.ts` should note it.
- **`supabase/functions/payment-webhook/index.ts:68-83`**: records the Moyasar verification code only after `matchesAnyWebhookSecret` passes, so `moyasarWebhookVerification.ts` cannot be fed a forged code without a configured token. The row is readable by any staff role through `integration_sync_logs` RLS (per the comment at `_shared/moyasar.ts:747-749`; not re-verified here). The edge-function package should confirm which staff roles that includes.
- **`apps/mobile/src/lib/observability/webCore.ts:98`**: `initWebObservability` returns `false` on a second call even when the SDK is enabled, so `initAdminObservability`'s "Returns whether the SDK is enabled" (`src/lib/observability/index.ts:30`) holds only for the first call. `main.tsx:14` calls it once, so this has no effect today.

<!-- source: notes/xref/WLB-06.md -->

### WLB-06 cross-references

For later packages; each item was checked on a local chain clone at the pinned
commit.

- `src/lib/opsApi.ts` calls 14 RPCs (13 writes plus `branch_reference_reveal`).
  Each one's identity arguments on the chain match the `p_*` names the client
  sends. Owners of those migrations: the argument names are a client contract
  that no test pins (F-WLB-06-008).
- `src/lib/operationsAlertsApi.ts` calls 7 RPCs: `operations_alerts_admin_summary`,
  `operations_alerts_list`, `operations_alert_timeline`, `operations_digest_list`,
  `operations_digest_preview` and `operations_alert_settings_get` (all
  `is_staff()`), plus `operations_alert_settings_update` (`is_admin()`). The
  client ignores `dispatch_language` and `dispatch_min_severity`
  (F-WLB-06-003). WAD packages owning `OperationsAlertsPanel.tsx`: its copy at
  :244 and :563 hard-codes "critical".
- `src/lib/operationsHealthApi.ts` mirrors the job allowlist and system ids of
  `operations_health_snapshot_internal` (latest definition
  in the `refund_retry_backoff` migration, dated 2026-10-16). They are identical today: 10
  ids, 6 jobs.
- **For the DBM or X packages that own the health snapshot (not a finding of
  this package): the allowlist monitors 6 of the 12 cron jobs on the chain.**
  `cron.job` holds `account-deletion-processor`, `admin-push-dispatch`,
  `branch-availability-sweep`, `lazywait-sync`, `loyalty-expiry`,
  `operational-history-prune`, `operations-alert-dispatch`,
  `operations-alerts-evaluator`, `operations-digest-generator`,
  `order-integrity-watchdog`, `otp-retention-sweep` and `payment-refund-worker`.
  The snapshot body names none of `operations-alert-dispatch`,
  `payment-refund-worker` or `operations_alert_outbox`; a grep of the extracted
  body for those three terms counts 0, and the same grep counts known positives
  such as `lazywait-sync`. A dead alert-email dispatcher or refund worker
  therefore reads healthy on the Health page. This is the "monitor that
  enumerates its subjects by name" pattern of CLAUDE.md §8. Whether the
  refund worker should be monitored while the payment freeze (§6) holds is an
  owner question.
- `HealthSystemCard.tsx:252` indexes a total Record by the server's id with no
  fallback (F-WLB-06-004). The WAD or WCO package owning it should check it
  together with this one.
- `orderIntegrityTriage.ts` mirrors `order_integrity_acknowledge_incident`
  (`is_admin()`, status `open`) and `order_integrity_suppress_incident`
  (`is_admin()`, `open` or `acknowledged`, future `p_until`, reason required)
  exactly.

<!-- source: notes/xref/WLB-07.md -->

### WLB-07 cross-references

- **`src/context/AppContext.tsx:945` `placeOrder` (its own package).** Nothing
  in `src` calls it (`grep -rn placeOrder src` finds only `AppContext.tsx:166,945,1348`).
  The console's whole customer-checkout path (coupon, payment selection,
  `ordersApi.place`) looks dead. Whichever package owns `AppContext.tsx` should
  confirm and record it; F-WLB-07-001 rests on it.
- **`src/lib/mappers.ts:379-392` `productToDbInsert` (its own package).** It
  omits `earns_loyalty_points`, so a product created from the console always
  takes the column default (TRUE) whatever the form says. Check whether the
  create form offers the flag at all; if it does, the choice is dropped.
- **`apps/mobile/src/lib/payment.ts` (mobile lib package).** It is a diverged
  fork of the console `src/lib/payment.ts`, not a shared module.
  `paymentDisplayState` and `paymentMethodLabel` are identical in both; the
  availability helpers differ (platform argument, remembered online
  preselection).
- **`public/sw.js` (its own package).** Registered at scope `/`, so it controls
  the `/app` customer export on the same origin in any browser that opened the
  console. Harmless only because it has no `fetch` handler; keep that property
  pinned (`serviceWorkerPush.test.ts:114-119` does). Its header (`:17-18`,
  "Sending is added in a later change") may be stale now that
  `admin-push-dispatch` exists.
- **`results/dynamic/effective-schema.sql:7459-7464`.** `jwt_has_aal2()` is
  `select true` in the harness dump. That is the CI stub, not Production; any
  package that reasons about AAL2 from this dump should read the migration
  definition instead.
- **`integration_sync_logs_staff_read` (`is_staff()`).** Accountants as well as
  admins can read the Moyasar webhook-verification code the console shows
  (`api.ts:699-708`). Whether that code is sensitive is for the payments
  cross-cut (X03) to judge.

<!-- source: notes/xref/WLB-08.md -->

### WLB-08 cross-references

- **Shared session between `/` and `/app`.** `src/lib/supabase.ts:26-28` sets no `storageKey`, so the console and the Expo web export (AsyncStorage on web, `apps/mobile/src/lib/secureSessionStorage.ts:54-56`) share `sb-<ref>-auth-token` on one origin. Already recorded as F-MLB-05-002 and F-TA3-005; not re-filed here.
- **Support-contact mirror.** `apps/mobile/src/lib/supportContact.ts` is code-identical to the web copy (only header comments differ) and is the effective consumer for customers (`apps/mobile/src/features/legal/LegalListScreen.tsx:27`). F-WLB-08-001 applies to both copies; the package owning the mobile copy should cite it rather than re-file.
- **Admin settings form (the package owning `src/components/admin/SettingsPanel.tsx`).** `:925-935` warns only for phone, WhatsApp and email; hours and description get no "will be hidden" warning (F-WLB-08-001). Writes go through `app_settings_admin_update`, `using (public.is_admin())`.
- **`scripts/web-budget.mjs` (its own package).** `startupFontNames` (`:85-88`) only finds `key: Name_123Weight` entries; a shorthand property in `DESIGN_SYSTEM_FONTS` would be missed and not counted. It throws only when zero fonts are found, not when fewer are. The real `fonts.ts:33-42` yields all eight today.
- **`vercel.json` (its own package).** The CSP at `:74` applies to `/(.*)`, including `/app/index.html` from the Expo export; `vercelConfig.test.ts` checks inline-script hashes only for the root `index.html`. Whether the Expo `output: "single"` export emits an inline script was not verified (no export run).
- **`index.html:19-28`** duplicates `theme.ts`'s storage key and rule (F-WLB-08-004); the package owning `index.html` should cite it.

<!-- source: notes/xref/WOP-01.md -->

### WOP-01 cross-references

What the branch-operations console package calls, for later packages.

| Caller (pinned tree)                | Callee                                                                                                                                                                                                                      | Server-side gate to confirm in the database packages                                           |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `BranchConsole.tsx:278,305`         | RPC `clear_product_snooze(p_branch_id, p_product_id)`                                                                                                                                                                       | `is_admin() or is_branch_operator(branch)`; clears untimed admin closures too (F-WOP-01-002)   |
| `BranchConsole.tsx:256`             | RPC `set_product_snooze`                                                                                                                                                                                                    | same gate; duration mandatory, 1..1440 minutes                                                 |
| `BranchConsole.tsx:259,262,317,330` | RPCs for modifier and variant snooze and clear                                                                                                                                                                              | `20260820140000_branch_modifier_availability`, `20260923120000_branch_variant_availability`    |
| `BranchConsole.tsx:229`             | RPC `request_branch_delivery_pause`                                                                                                                                                                                         | branch operator files a request; call centre resolves; one open request per branch             |
| `BranchConsole.tsx:242`             | RPC `cancel_branch_delivery_request`                                                                                                                                                                                        | branch-scoped                                                                                  |
| `BranchConsole.tsx:501`             | RPC `branch_reference_reveal(p_entry_id)`                                                                                                                                                                                   | admin or branch operator only, call centre excluded, each reveal audited (CLAUDE.md section 8) |
| `BranchConsole.tsx:121-127`         | Tables `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `branches` (3 columns), `branch_delivery_requests`, `branch_reference_entries`, `app_settings.variant_closing_enabled` | RLS and grants for each read; `branches` is read for ALL branches, then filtered in the client |
| `BranchConsole.tsx:215`             | Realtime channel on `ops_change_events` (`useOpsChangeFeed`)                                                                                                                                                                | signal triggers on the three availability tables and on delivery changes                       |

Also for later packages: `BranchDetailPanel` is mounted only by
`CallCentreConsole.tsx`; its toggle-area callbacks (`onToggleArea`) are
implemented there, not in this package, so who may disable a delivery area is
decided in `CallCentreConsole` and the RPC behind it.

<!-- source: notes/xref/WOP-03.md -->

### WOP-03 cross-references

- `src/components/ops/branchConsole.ts` helpers are consumed by
  `BranchConsole.tsx` (WOP-01), `CloseItemDialog.tsx` (`DURATION_OPTIONS`,
  `REASON_OPTIONS`), `PauseDeliveryDialog.tsx` (`DELIVERY_*_OPTIONS`),
  `BranchDetailPanel.tsx` (`reasonKey`), `RequestsWaitingCard.tsx`
  (`deliveryReasonKey`) and `branch/ItemTile.tsx` (`fromPrice`). No unused
  export found.
- `branchReference.ts` is consumed by `DeliveryRequestCard.tsx`
  (`awaitingRequest`, `lastAnswered`, `canRequest`, `minutesUntilExpiry`),
  `RequestsWaitingCard.tsx` (`isAwaiting`, `minutesUntilExpiry`) and
  `BranchReferenceCard.tsx` (the five reference helpers).
- RPCs reached from this package's controls, all gated
  `is_admin() or is_branch_operator(p_branch_id)` in the effective schema:
  `set_product_snooze`, `clear_product_snooze`, `set_modifier_snooze`,
  `clear_modifier_snooze`, `set_variant_snooze`, `clear_variant_snooze`,
  `request_branch_delivery_pause`. `set_variant_snooze` does not read
  `app_settings.variant_closing_enabled` (F-WOP-03-005).
- Server lazy-expiry rule (`snoozed_until is null or snoozed_until > now()`)
  lives in `place_order` for products, tiers and options; the console helpers
  do not apply it (F-WOP-03-004). Whoever audits `compute_order_snapshot` and
  the mobile `orderability.ts` should check they apply the same predicate.
- `requiredCount` (`branchConsole.ts:267-269`) and
  `apps/mobile/src/lib/orderability.ts:34` are byte-for-byte the same
  expression; a parity test between them was not found.
- For the WOP-01 owner: `src/lib/api.ts:1096-1099` (`setAvailability`) upserts
  `is_available` without touching `snoozed_until`, so an admin re-close of a
  row that previously carried a timer may keep the old timer value unless a
  trigger clears it. Not verified here; belongs to the admin-catalog package.
- Related WOP-01 findings, not duplicated here: F-WOP-01-002 (reopen-all clears
  untimed admin closures), F-WOP-01-007 (device clock).

<!-- source: notes/xref/WOP-04.md -->

### WOP-04 cross-references

- `src/components/ops/callCentre.ts` receives `products` from `AppContext`
  (`src/context/AppContext.tsx:482`, unfiltered `select('*')` at
  `src/lib/api.ts:783`). Under the policy `products_select_inactive_staff`
  (`is_staff()`, admin or accountant at AAL2) an admin's board therefore holds
  delisted products, while a call-centre operator's does not. Packages auditing
  `CallCentreConsole.tsx` and the products policies should read
  F-WOP-04-003 with that in mind.
- `SizeBlockedProduct.earliestReturn` (callCentre.ts:110-114) is computed but
  read by no component at the pinned commit or at `50a2241`; any future render
  of it inherits F-WOP-04-001.
- `CallCentreConsole.tsx:303-304` adds `blockedProducts` and
  `sizeBlockedProducts` into one "items unavailable" number; the two lists can
  hold the same product (F-WOP-04-002).
- `opsRefreshQueue.ts` is used only by `useOpsChangeFeed.ts:62-63`, which calls
  `run()` fire-and-forget, so a queued caller resolving before its refresh runs
  has no consumer that depends on it.

<!-- source: notes/xref/WOP-05.md -->

### WOP-05 cross-references

- **Shell language (App.tsx, AppHeader and loaders; the shell package).** At the
  pinned commit, `useOpsLang` (`src/components/ops/useOpsLang.ts:60-83`) keeps
  each instance's language in local state, and nothing tells other instances
  about a toggle. The shell around `OpsConsole` (`src/App.tsx:162-182`:
  `AppHeader`, `WriteErrorBanner`, `FullScreenLoader label="Loading branch
data…"`, `DataErrorPanel`) therefore cannot follow the console's Arabic
  default or a toggle made inside it. The current tree fixes this with
  `OPS_LANG_EVENT` and `useOpsLangFollower`
  (`auditcur3/src/components/ops/useOpsLang.ts:37-45,92-135`, wired at
  `auditcur3/src/App.tsx:42`). Whichever package owns `src/App.tsx` should
  record the pinned-tree defect.
- **`src/lib/documentLang.ts:15-17` (its own package).** The comment says
  "Three callers, one per language source" and then names two, `useOpsLang`
  and `AdminDashboard`. Check the count against the callers.
- **`src/context/AppContext.tsx:744` (its own package).** The admin order feed
  also subscribes with `event: '*'`. F-WOP-05-002 applies to it if
  `order_change_events` prunes by DELETE the same way
  (the 2026-07-24 order-change-events migration, lines 389-394, as cited at `…_ops_change_events.sql:49`).
- **`ops_change_events` RLS (2026-08-20 `…_ops_change_events.sql:29-42`).**
  The console feed depends on `oce_select_ops` admitting `is_staff()`,
  `is_call_center()` and `is_branch_operator(branch_id)`. With `branch_id` null,
  a branch operator receives nothing. Whichever DB package owns that file should
  check which emitters write a null `branch_id` (an `area` kind, for example):
  such events never reach the branch console in real time and appear only
  through the 60 s backstop.
