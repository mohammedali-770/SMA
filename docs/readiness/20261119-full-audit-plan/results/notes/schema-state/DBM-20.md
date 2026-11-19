# Schema state: DBM-20

Effective = no later `create or replace` / `drop` of the same object in
`supabase/migrations/*.sql`. I checked by grepping
`function public.<name>(` across all migrations; the pattern was validated on
known positives (it finds the 20260712160000 and 20260712170000 definitions of
`begin_checkout_session`). Grants were measured on a full-chain clone with
`has_function_privilege`.

## Functions

| Object | Kind | Defined at | Effective | Later definitions | EXECUTE (anon / authenticated), measured |
| --- | --- | --- | --- | --- | --- |
| `public.begin_checkout_session(uuid, order_type, jsonb, uuid, text, text, integer, uuid)` | function, SECURITY DEFINER, search_path=public | 20260826110000:44 | yes | none | no / yes (grant from 20260712170000:209-210, kept by create or replace) |
| `public.admin_search_role_candidates(text, integer)` | function, STABLE, SECURITY DEFINER | 20260827090000:41; revoke :116; grant :118 | yes | none | no / yes |
| `public.claim_comp_membership(uuid, text)` | function, SECURITY DEFINER | 20260827100000:147; revoke :181 | yes | none (called from 20261005120000:260) | no / no |
| `public.handle_new_user()` | trigger function, SECURITY DEFINER | 20260827100000:189 | no | 20261005120000:231 | yes / yes (trigger-only function; a direct call raises; grant never revoked in any migration, info) |
| `public.handle_auth_user_phone_confirmed()` | trigger function, SECURITY DEFINER | 20260827100000:216 | yes | none | no / no (20260714130000:38) |
| `public.mark_phone_verified(uuid, text)` | function, SECURITY DEFINER | 20260827100000:254 | yes | none | no / no (service_role only, 20260710140000:257-258) |
| `public.admin_set_comp_member(uuid, boolean, text)` | dropped | 20260827100000:277 | n/a | n/a | n/a |
| `public.admin_set_comp_member(uuid, boolean, text, text)` | function, SECURITY DEFINER | 20260827100000:279; revoke :413; grant :414 | yes | none | no / yes; 1 overload |
| `public.admin_list_comp_members()` | function, SECURITY DEFINER, returns table | drop :419; create :421; revoke :451; grant :452 | yes | none | no / yes |
| `public.admin_list_comp_member_audit(integer)` | function, SECURITY DEFINER, returns table | drop :454; create :456; revoke :485; grant :486 | yes | none | no / yes |
| `public.anonymize_account_data(uuid)` | function, SECURITY DEFINER | 20260827110000:26 | no | 20260919120000:27 (keeps the comp statements) | no / no |
| `public.set_lazywait_initial_sync()` | trigger function, invoker | 20260827120000:48; comment :68 | yes | none | no / no (20260714130000:41) |
| `public.lazywait_requeue_eligibility(text,text,timestamptz,integer,timestamptz,text)` | dropped | 20260827120000:105 | n/a | n/a | n/a |
| `public.lazywait_requeue_eligibility(text,text,timestamptz,integer,timestamptz,text,text)` | function, SQL, STABLE, invoker | 20260827120000:107; revoke :136; grant :138 | yes | none | no / yes (pure; reads no table) |
| `public.requeue_lazywait_order(uuid)` | function, SECURITY DEFINER | 20260827120000:142 | no | 20261015120000:253 | no / yes |
| `public.confirm_order_payment(uuid, text, text, numeric, jsonb)` | function, SECURITY DEFINER | 20260827120000:207 | no | 20261003120000:2170 | no / no (service_role only) |
| `public.order_integrity_watchdog()` | function, SECURITY DEFINER | 20260827130000:36 | no | 20260831120000:50, 20261013120000:290, 20261016120000:449 | no / no |
| `public.reorder_categories(uuid[])` | function, SECURITY DEFINER | 20260827150000:46; revoke :79; grant :80 | yes | none | no / yes |
| `public.reorder_products(uuid, uuid[])` | function, SECURITY DEFINER | 20260827150000:91; revoke :166; grant :167 | yes | none | no / yes |

All the SECURITY DEFINER functions above pin `search_path = public`. Every
admin RPC calls `public.is_admin()` (role and AAL2) as its first statement.

## Tables, columns, indexes, constraints (20260827100000)

| Object | Kind | Line | Notes |
| --- | --- | --- | --- |
| `comp_members.phone_e164` | column add | 58-59 | not in the column-scoped customer grant (measured: authenticated SELECT on `profile_id`, `is_active` only) |
| `comp_members.id` | identity column add | 65-66 | backfills existing rows |
| `comp_members` backfill of `phone_e164` | data write | 70-75 | writes normalized phone from `profiles` |
| `comp_members_pkey` | drop + re-add on `id` | 77-88 | re-apply was tested in a rolled-back transaction on the clone and succeeded |
| `comp_members.profile_id` | drop not null | 87 | |
| `comp_members_profile_uidx` | partial unique index | 92 | keeps `place_order`'s `select ... where profile_id = v_customer` to at most one row |
| `comp_members_phone_uidx` | partial unique index | 94 | |
| `comp_members_unclaimed_idx` | partial index | 98 | |
| `comp_members_identity_ck`, `comp_members_phone_shape_ck` | check constraints | 101-122 | guarded by `if not exists` |
| `comp_member_audit.target_phone` | column add | 134-135 | inherits table-level SELECT for authenticated; RLS policy `comp_member_audit_admin_read` limits it to `is_admin()` |
| `comp_member_audit_phone_idx` | partial index | 137 | |

RLS on both tables comes from 20260826090000 and is unchanged. Measured
policies: `comp_members_read_own` (SELECT, authenticated,
`profile_id = auth.uid() or is_admin()`), and `comp_member_audit_admin_read`
(SELECT, authenticated, `is_admin()`). There is no INSERT, UPDATE or DELETE
policy, so writes go only through the definer RPCs.

## Storage (20260827140000)

| Object | Kind | Line | Effective |
| --- | --- | --- | --- |
| bucket `product-images` (public, 5 MB, jpeg/png/webp) | `storage.buckets` upsert | 28-34 | yes |
| `product_images_admin_insert` | policy INSERT to authenticated, `is_admin()` | 47-50 | yes |
| `product_images_admin_update` | policy UPDATE to authenticated, `is_admin()` | 52-56 | yes |
| `product_images_admin_delete` | policy DELETE to authenticated, `is_admin()` | 58-61 | yes; needs `product_images_admin_delete_select` (20261005120000:366) to work |

No other policy on `storage.objects` mentions this bucket except the later
delete-scoped SELECT policy (grep of `on storage.objects` across all
migrations).

## Data writes performed by these migrations

Only 20260827100000:70-75 (the `phone_e164` backfill) and 20260827140000:28-34
(the bucket row). The rest define objects only.

## Money path: worked orders (begin_checkout_session, effective)

Inputs from the clone's seed: product 001 at 32.00; branch 001 delivery fee
15.00 and minimum 40.00; coupon SEEDPCT15 = 15 %; `discount_per_point` 0.10;
`vat_percentage` 15, VAT-inclusive (`vat = round(total - total/1.15, 2)`, from
20260924120000:950); `loyalty_pickup_only` true. I predicted each figure by hand
and then ran it in a rolled-back transaction.

1. Pickup, 2 x 32.00, non-comp. Subtotal 64.00, fee 0, total 64.00. VAT
   64 - 55.6522 = 8.3478, so 8.35. Run: `pending_payment|64.00|0.00|0.00|0.00|8.35|64.00`. Match.
2. Delivery, 2 x 32.00 (64 is at least 40), 100 points requested, non-comp.
   Fee 15.00, total 79.00, loyalty refused (pickup-only). VAT
   79 - 68.6957 = 10.3043, so 10.30. Run: `64.00|15.00|0.00|0.00|10.30|79.00`. Match.
3. Pickup, 2 x 32.00, SEEDPCT15 plus 100 points, non-comp. Coupon
   64 x 0.15 = 9.60; pre-loyalty 54.40; points used = least(100, 500,
   floor(54.40/0.10) = 544) = 100, so 10.00. Total 64 - 9.60 - 10.00 = 44.40.
   VAT 44.40 - 38.6087 = 5.7913, so 5.79. Run: `64.00|0.00|9.60|10.00|5.79|44.40`. Match.
4. Comp member, pickup, 2 x 32.00, SEEDPCT15 plus 100 points. The coupon and
   the points are skipped for a comped customer; comp amount 64.00; total 0,
   VAT 0. The zero-total branch settles it. Run: session `consumed`; order
   total 0.00, `comp_discount_amount` 64.00, `is_comped` t, online/paid,
   `lazywait_sync_state` pending, `paid_at` set, coupon null. Points still 500,
   0 loyalty rows. Match.
5. Comp member, delivery, 2 x 32.00. Comp 64 + 15 = 79.00; total 0. Run:
   `delivery_fee` 15.00, `comp_discount_amount` 79.00, total 0.00, pending for
   the POS. Match.

Two further runs: a two-connection race on one key (one session, one order;
F-DBM-20-010), and a cash `place_order` followed by a zero-total session on the
same key (F-DBM-20-001).
