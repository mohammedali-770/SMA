# Schema state: DBM-14

Every object the eight files create, alter, drop or grant on. Effective was
decided by grepping all of `supabase/migrations/` for `function public.<name>(`
(each file's own definition was found first, as the known positive), and for
every later `alter table`, `policy`, `grant`, `revoke`, `trigger` and `index`
line naming these tables. Catalog state (ACLs, `relacl`, `pg_default_acl`,
indexes, triggers) was read on `audit_dbm_14_1`, a clone of
`sma_chain_template`, which holds the whole chain. All clones were dropped
afterwards.

Later files that touch these objects: `20260820160000` (health card reads the
ledger), `20260822090000` (sweeper retention, ledger column), `20260916120000`
(widens `ops_change_events_kind_check`), `20260919120000` (revokes anon DML on
`branches` and `branch_modifier_availability`), `20260923120000` (sweeper,
effective), `20260928120000` (admin push trigger on `branch_delivery_events`),
`20260929120000` (revokes TRUNCATE/TRIGGER/REFERENCES on
`branch_modifier_availability`), `20261017120000` (FK indexes on
`branch_delivery_events`), `20260924120000` (effective `place_order` and
`compute_order_snapshot`).

## 20260820110500_branch_availability_rpcs.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.set_product_snooze(uuid,uuid,integer,text,text)`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin() or is_branch_operator(branch)` before any read | 32 | yes, only definition |
| writes | upsert `branch_product_availability` (is_available false, snoozed_until, reason_code, source manual) | 86 | yes |
| function | `public.clear_product_snooze(uuid,uuid)`, same shape and gate | 106 | yes, only definition |
| writes | `update branch_product_availability set is_available = true` | 126 | yes |
| grant | revoke all from public, anon; execute to authenticated (both) | 140-145 | yes; clone ACL `authenticated`, `service_role`, owner |
| comment | on both functions | 147-150 | yes |

## 20260820111000_branch_availability_sweeper.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| extension | `pg_cron` (if not exists) | 35 | yes |
| do block | foreign-job guard on `cron.job` name | 43 | runs once |
| table | `public.branch_availability_runs` | 54 | yes; columns added by 20260820121000, 20260820140000, 20260822090000, 20260923120000 |
| index | `bar_started_idx` | 65 | yes (on clone) |
| rls | enabled, zero policies, all revoked from public, anon, authenticated | 67-68 | yes; clone `relacl` service_role and owner only |
| function | `public.branch_availability_sweep()` | 74 | no: redefined by 20260820121000, 20260820140000, 20260822090000, and last by 20260923120000 (effective) |
| grant | revoke all from public, anon, authenticated; execute to service_role | 135-136 | re-issued by each redefinition; clone ACL service_role and owner |
| cron | `branch-availability-sweep`, `* * * * *`, `select public.branch_availability_sweep();` | 144 | yes, never rescheduled (grep of `cron.schedule('branch-availability-sweep'` finds only this file) |
| do block | single-canonical-job assertion | 153 | runs once |

## 20260820120000_branch_delivery_control.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| alter table | `branches` add `email`, `delivery_closed_until`, `delivery_closed_at` (anon-readable through `branches_select_active_public`) | 42 | yes |
| index | `branches_delivery_closed_until_idx` (partial) | 52 | yes |
| table | `public.branch_delivery_areas`, FK branch on delete cascade | 61 | yes |
| index | `bda_branch_sort_idx` | 73 | yes |
| table | `public.branch_working_hours`, PK (branch_id, day_of_week), CHECK `bwh_window_present` | 84 | yes |
| table | `public.branch_delivery_events`, FKs branch cascade, area set null, changed_by set null | 99 | yes; `area_id` and `changed_by` indexes added by 20261017120000:205-206 |
| index | `bde_branch_created_idx` | 120 | yes |
| rls + grants | all revoked, then select to authenticated (areas, events) and to anon + authenticated (hours) | 129-139 | yes; clone `relacl` matches |
| policy | `bda_select_ops`, select, authenticated, `is_staff() or is_call_center() or is_branch_operator(branch_id)` | 142 | yes |
| policy | `bde_select_ops`, same predicate | 147 | yes |
| policy | `bwh_select_public`, select, anon + authenticated, `true` | 152 | yes |
| trigger | `set_branch_delivery_areas_updated_at`, `set_branch_working_hours_updated_at` | 157, 162 | yes |
| function + trigger | `normalize_branch_delivery_pause()` BEFORE INSERT/UPDATE on branches | 171, 192 | yes, only definition |
| function + trigger | `emit_branch_delivery_event()` AFTER INSERT/UPDATE on branches | 198, 259 | yes, only definition |
| function + trigger | `normalize_delivery_area()` BEFORE on areas | 264, 278 | yes |
| function + trigger | `emit_delivery_area_event()` AFTER on areas | 282, 337 | yes |
| grant | revoke all on the four trigger functions from public, anon, authenticated | 341-344 | yes; clone ACL service_role and owner |

## 20260820120500_branch_delivery_rpcs.sql

All eight are plpgsql, SECURITY DEFINER, `search_path=public`, gate first, only
definition (effective), and on the clone carry ACL `authenticated`,
`service_role`, owner. Revoked from public, anon at 320-327, granted to
authenticated at 329-336.

| Kind | Name | Line | Gate |
| --- | --- | --- | --- |
| function | `set_branch_delivery_pause(uuid,integer,text,text)`; writes `update branches` at 66 | 20 | `is_admin() or is_call_center()` (no branch scope) |
| function | `clear_branch_delivery_pause(uuid)`; writes at 93 | 77 | same |
| function | `set_delivery_area_disabled(uuid,integer,text,text)`; writes at 144 | 102 | same |
| function | `clear_delivery_area_disabled(uuid)`; writes at 168 | 154 | same |
| function | `admin_upsert_branch_working_hours(uuid,jsonb)`; upsert at 221 | 178 | `is_admin()` |
| function | `admin_add_delivery_area(uuid,text,text)`; insert at 263 | 236 | `is_admin()` |
| function | `admin_update_delivery_area(uuid,text,text,integer)`; update at 289 | 270 | `is_admin()` |
| function | `admin_delete_delivery_area(uuid)`; delete at 316 | 302 | `is_admin()` |

## 20260820121000_sweeper_delivery_resume.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| alter table | `branch_availability_runs` add `delivery_resumed`, `areas_reenabled` | 25 | yes |
| function | `branch_availability_sweep()` (items, branch delivery, areas) | 29 | no, superseded (see above) |
| grant | revoke / execute to service_role | 119-120 | re-issued later |

## 20260820130000_ops_change_events.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.ops_change_events` (branch_id, kind, created_at; no FK) | 20 | yes; kind CHECK widened by 20260916120000:108-112 |
| index | `oce_created_idx` | 27 | yes |
| rls + grants | all revoked, select to authenticated | 29-31 | yes; clone `relacl` matches |
| policy | `oce_select_ops`, select, authenticated, staff or call centre or own-branch operator | 36 | yes |
| function | `emit_ops_change_event(uuid,text)`, prunes older than a day on every 500th id | 51 | yes, only definition; ACL service_role and owner |
| function + trigger | `signal_availability_change()` on `branch_product_availability` | 72, 88 | yes |
| function + trigger | `signal_delivery_change()` AFTER UPDATE on branches | 92, 108 | yes |
| function + trigger | `signal_area_change()` on areas | 112, 128 | yes |
| publication | add `ops_change_events` to `supabase_realtime` when it exists | 142 | no-op on the clone (no publication); live state unknown, not read |

## 20260820140000_branch_modifier_availability.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.branch_modifier_availability`, PK (branch_id, modifier_id), FKs cascade | 22 | yes |
| index | `bma_modifier_id_idx`, `bma_snoozed_until_idx` (partial) | 37, 40 | yes |
| rls | enabled | 47 | yes |
| grant | select to anon, authenticated; insert, update, delete to authenticated, with NO prior `revoke all` | 48, 59 | partly superseded: 20260919120000:203 revokes anon DML; 20260929120000:93 revokes TRUNCATE, TRIGGER, REFERENCES. Clone `relacl` `anon=r`, `authenticated=arwd`. Production state of the second revoke unknown (F-DBM-14-003) |
| policy | `bma_select_public` select anon + authenticated `true`; `bma_admin_write` all, authenticated, `is_admin()` | 53, 61 | yes |
| trigger | `set_branch_modifier_availability_updated_at` | 66 | yes |
| function + trigger | `normalize_modifier_availability()`, `emit_modifier_availability_event()`, `signal_modifier_availability_change()` | 71/94, 98/152, 157/173 | yes, only definitions; ACL service_role and owner |
| function | `set_modifier_snooze(uuid,uuid,integer,text,text)`; upsert at 229 | 184 | yes, only definition |
| function | `clear_modifier_snooze(uuid,uuid)`; update at 262 | 244 | yes, only definition |
| grant | revoke from public, anon; execute to authenticated | 272-275 | yes |
| alter table | `branch_availability_runs` add `modifiers_reopened` | 281 | yes |
| function | `branch_availability_sweep()` (adds modifiers) | 284 | no, superseded by 20260822090000 and 20260923120000 |

## 20260820140500_place_order_modifier_availability.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, `search_path=public`; no grant emitted | 42 | no: redefined by 20260821170000, 20260824130000, 20260826050000, 20260826070000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260918120000 and last by 20260924120000:101 (effective). Clone ACL service_role and owner only, so the 20260724200000 revoke from authenticated survived as the header says |

Body fidelity: `diff` of 20260710120100 lines 27-332 against this file's lines
42-364 shows exactly the header's two additions (lazy expiry on the product
guard, and the modifier availability guard) plus their comments and one dropped
blank line. Installed on a clone, `md5(prosrc)` = `f70ae9312ea7` (308 lines),
which equals the live md5 recorded in
`docs/MIGRATION_APPLICATION_20260822.md:160`.

Recorded full-file fingerprints, `docs/MIGRATIONS.md:4252-4264`, recomputed on
their stated basis (file md5 with the single trailing newline stripped). All
eight match: `b4f5c72352ca`, `529130becdd3`, `a7417abee688`, `eef40d46fcbc`,
`21359679d860`, `98c9fa1fdfdf`, `b0d38148ccb3`, `38b08403a9f8`.

### Worked orders (money path, this definition)

This file's `place_order` body was installed on clone `audit_dbm_14_5` inside a
transaction that was rolled back. Seed data: beef 32.00 with Volcano +2.00 and
Hot +0.00, fries 12.00, chicken 27.00, cola 6.00; branch Olaya delivery fee
15.00 and minimum 40.00; VAT 15 percent inclusive; 0.10 SAR per point; 1 point
per riyal; minimum redemption 100 points; coupon `SEEDPCT15` 15 percent. The
customer started with 300 points. Hand figures and read-back figures agree on
every field.

1. **Pickup.** 2 x (32 + 2) + 12 = 80.00. Fee 0. Total 80.00.
   VAT = 80 - 80 / 1.15 = 80 - 69.5652 = 10.43. Earned floor(80 x 1) = 80.
   Read back: subtotal 80.00, VAT 10.43, total 80.00, earned 80.
2. **Delivery.** 27 + 12 + 6 = 45.00, above the 40.00 minimum. Fee 15.00.
   Total 60.00. VAT = 60 - 52.1739 = 7.83. Earned 60. Balance 300 + 80 + 60
   = 440. Read back: identical, balance 440.
3. **Coupon and loyalty, pickup.** 3 x (32 + 0) = 96.00. Coupon 15 percent =
   14.40. Pre-loyalty 81.60. Redeem least(150 requested, 440 held,
   floor(81.60 / 0.10) = 816) = 150, which meets the 100 minimum, so the
   discount is 15.00. Total 96 - 14.40 - 15.00 = 66.60. VAT = 66.60 - 57.9130
   = 8.69. Earned floor(66.60) = 66. Balance 440 - 150 + 66 = 356; the redeem
   row's `balance_after` = 356 - 66 = 290. Read back: discount 14.40, loyalty
   discount 15.00, VAT 8.69, total 66.60, earned 66, balance 356, ledger
   `earn 80 -> 380`, `earn 60 -> 440`, `redeem -150 -> 290`, `earn 66 -> 356`,
   coupon usage 1.

**Comp member.** Not applicable to this definition: comp members arrive in
`20260826090000` and `20260826100000`. Under this definition a person later
listed as comped pays the full price shown above.

Historical behaviour of this definition, already corrected in the effective
chain and recorded here rather than as findings: points are written as a
spendable `earn` at creation (corrected by 20260918120000), delivery orders
earn and redeem (pickup-only from 20260907120000), and the `unique_violation`
handler at 300-303 returns the idempotent row only when a key was supplied.
