# Claims register: DBM-29

| Claim | Where | Status | Evidence |
| --- | --- | --- | --- |
| Diff against 20260820_160000 is five hunks plus one, +23 and +1 lines, zero removed | 20260925_120000:52-56 | true | `diff` of the extracted bodies: hunks at 109a110, 726a728-740, 746a761-767, 777a799, 915a938, and 232a233 |
| The snapshot was defined five times before (0723_090000, 0723_140000, 0807_150000, 0820_150000, 0820_160000) | :58-61 | true | grep of `create or replace function public.operations_health_snapshot_internal(` |
| Pre-image and post-image md5 values and lengths | :66-71; MIGRATIONS.md:6274-6275, :6366-6368, row 99 | true | recomputed, see the schema-state note |
| "nothing can write to it until the operator controls ship" | :73-76 | **false** | F-DBM-29-001 |
| "Both signatures are unchanged, so existing callers bind to the new bodies" / no deploy | :79-80 | true | arguments unchanged: `()` and `(jsonb, jsonb)` |
| "59 of 61 products carry tiers and exactly ONE carries a modifier group" | :843-845 | unknown | a Production data claim; cannot be checked locally and not read live (§1 rule 3) |
| Grants on pre_stranded are byte-identical to 20260810_113500:39-42 | :1219-1222 | true | 20260810_113500:39-42 read |
| `operations_alerts_sanitize_evidence` keeps integers, so `closed_sizes` survives | :40-41 | true (behaviour) | test CASE B asserts the evidence carries it |
| sha256 `65dabf4f5096…`, 1735 lines / 82365 bytes | MIGRATIONS.md:6217 | true | `sha256sum`, ledger.tsv |
| "no closed-tier row can be written" while the flag is false | 20260926_120000:26-28 | **false** | F-DBM-29-001, measured on a clone |
| `app_settings` SELECT is table-level for anon and authenticated | :41-47 | true | 20260707_120600:34-35; clone `column_privileges` shows anon/authenticated SELECT |
| Revoking the table SELECT from anon makes assertion 3 raise | :102-108 | true | mutation run on a clone raised `anon cannot read variant_closing_enabled` |
| Server enforcement (20260924_120000) does not read the flag | :53, :123-134 | true | grep: no money-path function mentions it |
| sha256 `01a4c9ac95cf…`, 135 lines / 7 622 bytes | MIGRATIONS.md:6400 | true | `sha256sum`, ledger.tsv |
