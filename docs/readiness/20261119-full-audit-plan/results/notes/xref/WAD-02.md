# WAD-02 cross-references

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
