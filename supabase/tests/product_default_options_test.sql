-- ============================================================================
-- Options that start ticked, per product (migration 20261230120000).
--
--   CASE 1  a new link starts with nothing ticked.
--   CASE 2  a customer reads the list and cannot change it.
--   CASE 3  an administrator changes one product; another product that shares
--           the group is untouched, and the change is audited with its values.
--   CASE 4  the Lazywait import runs again and keeps the choice.
--
-- Everything is rolled back. Each case raises 'CASE n FAILED: ...'.
-- ============================================================================
begin;

create temporary table t_fx (k text primary key, id uuid);
grant select on t_fx to anon, authenticated;
create function pg_temp.fx(p text) returns uuid language sql as $$ select id from t_fx where k = p $$;

insert into public.lazywait_catalog_items (entity_type, lazywait_id, name_en, name_ar, raw) values
  ('item', 'TI-1', 'Coral', 'Coral', '{"addons_groups_ids": ["TG-1"]}'),
  ('item', 'TI-2', 'Kids', 'Kids', '{"addons_groups_ids": ["TG-1"]}'),
  ('addon', 'TA-1', 'Lettuce', 'Lettuce', '{}'),
  ('addon_group', 'TG-1', 'Sandwich', 'Sandwich', '{"addons_ids": ["TA-1"]}');
do $$
declare v_cat uuid; v_p1 uuid; v_p2 uuid; v_admin uuid := gen_random_uuid();
begin
  insert into auth.users (id) values (v_admin);
  insert into public.categories (name_en, name_ar) values ('C', 'C') returning id into v_cat;
  insert into public.products (category_id, name_en, name_ar, price, lazywait_item_id)
    values (v_cat, 'Coral', 'Coral', 20, 'TI-1') returning id into v_p1;
  insert into public.products (category_id, name_en, name_ar, price, lazywait_item_id)
    values (v_cat, 'Kids', 'Kids', 15, 'TI-2') returning id into v_p2;
  perform public.import_lazywait_addon_groups();
  insert into t_fx values ('p1', v_p1), ('p2', v_p2), ('admin', v_admin),
    ('grp', (select id from public.modifier_groups where lazywait_group_id = 'TG-1')),
    ('mod', (select id from public.modifiers where lazywait_addon_id = 'TA-1'));
  if (select count(*) from public.product_modifier_groups
       where group_id = pg_temp.fx('grp') and default_modifier_ids = '{}') is distinct from 2::bigint then
    raise exception 'CASE 1 FAILED: both links must exist with nothing ticked';
  end if;
end $$;

select set_config('test.auth_uid', '', true), set_config('test.is_staff', 'false', true),
       set_config('test.is_admin', 'false', true);
set local role authenticated;
do $$
begin
  if (select default_modifier_ids from public.product_modifier_groups where product_id = pg_temp.fx('p1'))
     is distinct from '{}'::uuid[] then
    raise exception 'CASE 2 FAILED: the customer cannot read the list';
  end if;
  begin
    update public.product_modifier_groups set default_modifier_ids = array[pg_temp.fx('mod')]
     where product_id = pg_temp.fx('p1');
  exception when insufficient_privilege then null;
  end;
  if (select default_modifier_ids from public.product_modifier_groups where product_id = pg_temp.fx('p1'))
     is distinct from '{}'::uuid[] then
    raise exception 'CASE 2 FAILED: a customer changed the list';
  end if;
end $$;
reset role;

select set_config('test.auth_uid', pg_temp.fx('admin')::text, true),
       set_config('test.is_staff', 'true', true), set_config('test.is_admin', 'true', true);
set local role authenticated;
update public.product_modifier_groups set default_modifier_ids = array[pg_temp.fx('mod')]
 where product_id = pg_temp.fx('p1') and group_id = pg_temp.fx('grp');
reset role;
do $$
begin
  if (select default_modifier_ids from public.product_modifier_groups where product_id = pg_temp.fx('p1'))
     is distinct from array[pg_temp.fx('mod')] then
    raise exception 'CASE 3 FAILED: the administrator could not change the list';
  end if;
  if (select default_modifier_ids from public.product_modifier_groups where product_id = pg_temp.fx('p2'))
     is distinct from '{}'::uuid[] then
    raise exception 'CASE 3 FAILED: another product changed too';
  end if;
  if not exists (select 1 from public.admin_action_audit
                  where target_table = 'product_modifier_groups' and action = 'update'
                    and detail -> 'new' -> 'default_modifier_ids' ->> 0 = pg_temp.fx('mod')::text) then
    raise exception 'CASE 3 FAILED: the audit row does not hold the new list';
  end if;
end $$;

select public.import_lazywait_addon_groups();
do $$
begin
  if (select default_modifier_ids from public.product_modifier_groups where product_id = pg_temp.fx('p1'))
     is distinct from array[pg_temp.fx('mod')] then
    raise exception 'CASE 4 FAILED: the import must keep the choice';
  end if;
end $$;

rollback;
