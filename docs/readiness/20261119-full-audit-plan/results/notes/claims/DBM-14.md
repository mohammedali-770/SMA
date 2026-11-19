# Claims: DBM-14

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| place_order body is 20260710120100 verbatim plus exactly two additions | 20260820140500:8-24 | true | diff of 20260710120100:27-332 against 20260820140500:42-364 shows only the two guards, their comments, and one dropped blank line |
| No grant emitted; the 20260724200000 revoke survives | 20260820140500:34-39 | true | clone ACL on `place_order` is service_role and owner only |
| Modifier availability is not enforced for online checkout | 20260820140500:26-32 | true, and still true in the effective definition | probe: `compute_order_snapshot` priced a snoozed Volcano at 34.00 while `place_order` refused it with P0001 (F-DBM-14-002) |
| `compute_order_snapshot` never needed changing because `is_available` stays authoritative | docs/ARCHITECTURE.md:338-340 | false for options | as above |
| Cashiers get timed closes only; the untimed close stays with admins | 20260820110500:17-21, docs/ARCHITECTURE.md:291-293 | partly false | an operator converted an untimed closure into a timed one and the sweeper reopened it; `clear_product_snooze` reopened another (F-DBM-14-001) |
| The sweeper never touches an untimed closure | 20260820111000:16-19, 20260820121000:73-76 | true of the sweeper itself | suites pass; probe confirms; the bypass is through the RPCs, not the sweeper |
| `auth.uid()` is non-null for an operator RPC and null under pg_cron | 20260820120000:196-197 | true but incomplete | any non-JWT write is also null and is recorded `automatic` (F-DBM-14-005) |
| Two literals pinned by the suite protect the sweeper | 20260820121000:14-18 | weak | the pinned text also appears in comments and sibling clauses (F-DBM-14-006) |
| Recorded full-file md5s for files 4-11 | docs/MIGRATIONS.md:4252-4264 | true | recomputed on the stated basis; all eight match |
| Live `place_order` md5 after this file | docs/MIGRATION_APPLICATION_20260822.md:160 | true on the `md5(prosrc)` basis | body installed on a clone hashes `f70ae9312ea7`, 308 lines |
| The sweeper is not in the health allowlist | 20260820111000:26-32 | stale | `20260820150000` and `20260820160000` later add it; a header describes its own moment |
| Areas are advisory; no order path reads them | 20260820120000:77, 20260820120500:340-341 | true | grep of `branch_delivery_areas` in the effective `place_order`/`compute_order_snapshot` bodies finds nothing; the same grep finds the sweeper's use (known positive) |
