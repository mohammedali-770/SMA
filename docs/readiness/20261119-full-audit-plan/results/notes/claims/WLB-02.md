# WLB-02 claims register (console lib)

Each claim made in a comment of this package, and how it was checked. "Local chain" means a clone of `sma_chain_template`.

| Claim (file:line)                                                                                         | Verdict   | How checked                                                                                       |
| --------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `banners.ts:4,62` live-banner filter mirrors RLS                                                          | true      | `homepage_banners_select_public` on the local chain: same conjuncts, inclusive bounds              |
| `banners.ts:10` 5 MB mirrors the bucket cap                                                               | true      | `storage.buckets` row `banner-images`: 5242880 bytes, jpeg/png/webp                                |
| `banners.ts:38` 390 pt at 3x                                                                              | inexact   | value is 1200 (`imageUpload.ts:17`); F-WLB-02-004                                                  |
| `branchConfigApi.ts:13-17` config RPCs check `is_admin()`, ops RPCs `is_admin() or is_call_center()`      | true      | bodies of the four admin RPCs and of the delivery ops RPCs in `opsApi.ts`                           |
| `branchConfigApi.ts:97` all areas for the call-centre board                                               | true      | `bda_select_ops` admits `is_call_center()`                                                         |
| `branchDeletion.ts:4-9` two cascades; orders restrict; checkout sessions no action                        | partly    | blocking half true; fourteen cascades; F-WLB-02-001                                                |
| `branchDeletion.ts:10` admin-only RLS `for all ... is_admin()`                                            | true      | `branches_admin_write` policy                                                                      |
| `branchImport.ts:18-21` writes only through existing admin RPCs                                           | true      | the module calls no RPC itself; the two named RPCs gate on `is_admin()`                            |
| `branchImport.ts:23-25` refuse rather than guess                                                          | partly    | F-WLB-02-002                                                                                       |
| `branchImport.ts:143-146` RPC accepts a window crossing midnight                                          | true      | `admin_upsert_branch_working_hours` body comment and code                                          |
| `branchImport.ts:305` `admin_add_delivery_area` always inserts                                            | true      | body: plain `insert`, no conflict clause                                                           |
| `branchImport.ts:11-16,90-93` 40 branches, zero hours rows, duplicates                                    | unknown   | Production not read                                                                                |
| `campaigns.ts:5-8,125-126` server-authoritative, client cannot dictate amount                             | false     | `p_subtotal` is client-supplied and used as-is; F-WLB-02-003                                       |
| `campaigns.ts:15-19` nothing imports this module                                                          | true      | search of `src` and `apps/mobile/src` for the export names                                         |
| `campaigns.ts:73-77` filter mirrors campaigns public RLS                                                  | true      | `campaigns_select_public`                                                                          |
| `compMembersApi.ts:7-10` RPC is definer, `is_admin()`, reason required; no client write grant on table   | true      | body; `comp_members` grants are only `root` and `service_role`                                     |
| `compMembersApi.ts:97-99` reason validated here too                                                       | false     | F-WLB-02-004                                                                                       |
| `bundleForbiddenLibs.test.ts:24-26` missing library is skipped                                            | partly    | F-WLB-02-005                                                                                       |
| `auditGate.test.ts:5-9` every mutant fails for its reason                                                 | true      | each expected string found in `scripts/audit-gate.mjs`; expiry boundary at `:99` is end of day UTC |
