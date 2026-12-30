-- ===========================================================================
-- Options that start ticked, chosen for each product
-- (owner request 2026-12-29; docs/LAZYWAIT.md, "Options that start ticked")
-- ===========================================================================
--
-- WHY. Lettuce and cheese are normally in the sandwich, but the app shows every
-- option unticked. The owner wants to choose, for each product, the options that
-- start ticked; the customer unticks what they do not want.
--
-- WHAT THIS FILE DOES
--   1. product_modifier_groups.default_modifier_ids, empty for every row. That
--      table is one row per product and option group, so one group (19 products
--      share "Sandwich") can start differently in each. An administrator sets it
--      in the console (Menu > Options).
--   2. The admin audit trigger on that table also records the new column.
--
-- WHAT IT DOES NOT DO. No server function reads the column. An order still names
-- exactly the options the customer chose, and is priced from them. The Lazywait
-- import adds a missing link and removes a withdrawn one, and never rewrites a
-- link that stays, so it keeps the choice. An id whose option was withdrawn is
-- ignored by the app. Money path untouched, and asserted below.
--
-- WHAT APPLYING IT CHANGES. Nothing a customer sees: every list is empty. The
-- app and the console read this table with select *, so both work before it.
--
-- ROLLBACK: re-create the audit_admin_action trigger on product_modifier_groups
--   from 20261214120000, then
--   alter table public.product_modifier_groups drop column if exists default_modifier_ids;
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

do $pre$
begin
  perform set_config('sma_20261230120000.preimage', (
    select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)))::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                         'import_lazywait_addon_groups', 'audit_admin_table_change')), false);
end $pre$;

alter table public.product_modifier_groups
  add column if not exists default_modifier_ids uuid[] not null default '{}';

comment on column public.product_modifier_groups.default_modifier_ids is
  'Options of this group that start ticked for this product in the app; the customer can untick them. The app ignores a priced, closed or withdrawn one.';

-- No id column: product_id and group_id are its key, so both are recorded.
drop trigger if exists audit_admin_action on public.product_modifier_groups;
create trigger audit_admin_action
  after insert or update or delete on public.product_modifier_groups
  for each row execute function public.audit_admin_table_change(
    'product_id,group_id,sort_order,default_modifier_ids', '');

do $check$
declare
  v_pre  jsonb := current_setting('sma_20261230120000.preimage')::jsonb;
  v_post jsonb;
  v_n    integer;
begin
  select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))) into v_post
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                       'import_lazywait_addon_groups', 'audit_admin_table_change');
  select count(*) into v_n from jsonb_object_keys(v_post);
  if v_n is distinct from 5 then
    raise exception 'VERIFY: expected 5 unmoved functions, found %', v_n;
  end if;
  if v_post is distinct from v_pre then
    raise exception 'VERIFY: a function this file must not touch has moved';
  end if;
  if has_column_privilege('anon', 'public.product_modifier_groups', 'default_modifier_ids', 'select') is distinct from true
     or has_column_privilege('authenticated', 'public.product_modifier_groups', 'default_modifier_ids', 'select') is distinct from true then
    raise exception 'VERIFY: the app cannot read default_modifier_ids';
  end if;
  if has_column_privilege('anon', 'public.product_modifier_groups', 'default_modifier_ids', 'update') is distinct from false then
    raise exception 'VERIFY: anon can write default_modifier_ids';
  end if;
  select count(*) into v_n from pg_trigger t
   where t.tgrelid = 'public.product_modifier_groups'::regclass and t.tgname = 'audit_admin_action'
     and pg_get_triggerdef(t.oid) like '%sort_order,default_modifier_ids%';
  if v_n is distinct from 1 then
    raise exception 'VERIFY: the audit trigger does not record default_modifier_ids';
  end if;
end $check$;
