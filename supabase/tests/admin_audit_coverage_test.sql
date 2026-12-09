-- ============================================================================
-- Admin audit coverage and the candidate search (20261214120000, audit item
-- 14: F-X01-001, F-X01-002).
--
-- Runs against a THROWAWAY Postgres with the whole migration chain applied
-- (`.github/sql-ci/run.sh`). Every case RAISES EXCEPTION on failure; the outer
-- transaction rolls every fixture back. Impersonation as in
-- audit_trail_test.sql: test.auth_uid is auth.uid(), test.is_admin decides
-- is_admin(), and jwt_has_aal2() is true.
--
-- Covers:
--   1. An admin's add-on price change writes admin_action_audit with
--      changed_columns {price}, old and new price, and the admin as actor.
--   2. A branch's delivery fee and minimum order are recorded with values; a
--      change to the delivery pause alone writes nothing here.
--   3. Inserting a campaign and a loyalty multiplier records the values a
--      customer pays or earns by; updated_by alone records nothing.
--   4. A legal document's content change is recorded BY NAME only: no text.
--   5. A banner, a modifier group and a product link are recorded; the link,
--      which has no id, carries its product_id and group_id.
--   6. Profiles: an admin editing a customer's name and email writes a row
--      with the column names and no values; the customer editing their own
--      profile, a write with no auth.uid() and an admin's loyalty_points-only
--      write record nothing; an admin's role change records the role values.
--   7. A delete is recorded with the allowlisted old values.
--   8. The search: a customer who copies a candidate's name and email is still
--      told apart by sign_in_email, sign_in_email_confirmed and phone_verified;
--      a non-admin is refused 42501.
-- ============================================================================
begin;

\set eater  '''0a000000-0000-0000-0000-00000014e001'''
\set admin  '''0a000000-0000-0000-0000-00000014ad01'''
\set cand   '''0a000000-0000-0000-0000-00000014ca01'''

insert into auth.users (id, email, email_confirmed_at, phone) values
  (:eater, 'eater14@example.test', null, '966500000001'),
  (:admin, 'admin14@example.test', now(), null),
  (:cand,  'new.manager14@example.test', now(), '966500000003');

insert into public.profiles (id, role, full_name, email, phone_number, phone_verified, loyalty_points) values
  (:eater, 'customer', 'Eater Fourteen', 'eater14@example.test', '+966500000001', true, 10),
  (:admin, 'admin',    'Admin Fourteen', 'admin14@example.test', null,           false, 0),
  (:cand,  'customer', 'New Manager Fourteen', 'new.manager14@example.test', '+966500000003', true, 0)
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name,
  email = excluded.email, phone_number = excluded.phone_number,
  phone_verified = excluded.phone_verified, loyalty_points = excluded.loyalty_points;

-- Fixtures, written with no auth.uid() (system rows, null actor).
select set_config('test.auth_uid', '', true);
create temp table t_ids (k text primary key, id uuid);
grant select on t_ids to authenticated, anon, service_role;
with c as (insert into public.categories (name_en, name_ar) values ('Cat14', 'فئة14') returning id)
insert into t_ids select 'cat', id from c;
with p as (insert into public.products (category_id, name_en, name_ar, price)
           select id, 'Prod14', 'منتج14', 20 from t_ids where k = 'cat' returning id)
insert into t_ids select 'prod', id from p;
with g as (insert into public.modifier_groups (name_en, name_ar, max_select) values ('Grp14', 'مجموعة14', 2) returning id)
insert into t_ids select 'grp', id from g;
with m as (insert into public.modifiers (group_id, name_en, name_ar, price)
           select id, 'Mod14', 'إضافة14', 3 from t_ids where k = 'grp' returning id)
insert into t_ids select 'mod', id from m;
with b as (insert into public.branches (name_en, name_ar, delivery_fee, min_delivery_order)
           values ('Br14', 'فرع14', 10, 30) returning id)
insert into t_ids select 'br', id from b;
with d as (insert into public.legal_documents (document_type, title_ar, title_en, content_ar, content_en, version)
           values ('audit14_doc', 'ع', 'T', 'نص قديم', 'old text', '1.0') returning id)
insert into t_ids select 'doc', id from d;
with h as (insert into public.homepage_banners (image_url, is_active) values ('https://example.test/b14.png', false) returning id)
insert into t_ids select 'ban', id from h;

create temp table t_mark as select coalesce(max(id), 0) as id from public.admin_action_audit;
grant select on t_mark to authenticated, anon, service_role;

create function pg_temp.as_admin() returns void language sql as $$
  select set_config('test.auth_uid', '0a000000-0000-0000-0000-00000014ad01', true),
         set_config('test.is_admin', 'true', true),
         set_config('test.is_staff', 'true', true);
$$;
create function pg_temp.as_customer() returns void language sql as $$
  select set_config('test.auth_uid', '0a000000-0000-0000-0000-00000014e001', true),
         set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;
create function pg_temp.as_system() returns void language sql as $$
  select set_config('test.auth_uid', '', true),
         set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;

-- Rows since the mark for one table, read as the owner.
create function pg_temp.rows_for(p_table text) returns setof public.admin_action_audit
language sql as $$
  select a.* from public.admin_action_audit a, t_mark m
   where a.id > m.id and a.target_table = p_table order by a.id;
$$;

-- ---------------------------------------------------------------------------
-- 1. Add-on price
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
update public.modifiers set price = 103 where id = (select id from t_ids where k = 'mod');
reset role;
do $$
declare r public.admin_action_audit;
begin
  if (select count(*) from pg_temp.rows_for('modifiers')) is distinct from 1 then
    raise exception 'CASE 1: expected one modifiers row, got %', (select count(*) from pg_temp.rows_for('modifiers'));
  end if;
  select * into r from pg_temp.rows_for('modifiers');
  if r.action is distinct from 'update' or r.changed_columns is distinct from array['price']
     or r.actor is distinct from '0a000000-0000-0000-0000-00000014ad01' or r.actor_role is distinct from 'admin'
     or (r.detail #>> '{old,price}')::numeric is distinct from 3 or (r.detail #>> '{new,price}')::numeric is distinct from 103
     or r.target_id is distinct from (select id::text from t_ids where k = 'mod') then
    raise exception 'CASE 1: wrong row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Branch fee and minimum; the delivery pause alone records nothing here
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
update public.branches set delivery_fee = 99, min_delivery_order = 0 where id = (select id from t_ids where k = 'br');
reset role;
select pg_temp.as_system();
update public.branches set delivery_temporarily_closed = true where id = (select id from t_ids where k = 'br');
update public.branches set delivery_temporarily_closed = false where id = (select id from t_ids where k = 'br');
do $$
declare r public.admin_action_audit;
begin
  if (select count(*) from pg_temp.rows_for('branches')) is distinct from 1 then
    raise exception 'CASE 2: expected one branches row, got %', (select count(*) from pg_temp.rows_for('branches'));
  end if;
  select * into r from pg_temp.rows_for('branches');
  if r.changed_columns is distinct from array['delivery_fee', 'min_delivery_order']
     or (r.detail #>> '{new,delivery_fee}')::numeric is distinct from 99
     or (r.detail #>> '{old,min_delivery_order}')::numeric is distinct from 30 then
    raise exception 'CASE 2: wrong row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Campaign and multiplier inserts; updated_by alone records nothing
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
insert into public.campaigns (name_en, name_ar, type, value, is_active)
  values ('Camp14', 'حملة14', 'percentage', 90, true);
insert into public.loyalty_multipliers (name_en, name_ar, multiplier, is_active)
  values ('Mult14', 'مضاعف14', 10, true);
update public.campaigns set updated_by = '0a000000-0000-0000-0000-00000014ad01' where name_en = 'Camp14';
reset role;
do $$
declare r public.admin_action_audit;
begin
  if (select count(*) from pg_temp.rows_for('campaigns')) is distinct from 1 then
    raise exception 'CASE 3: expected one campaigns row (updated_by alone is not a change), got %',
      (select count(*) from pg_temp.rows_for('campaigns'));
  end if;
  select * into r from pg_temp.rows_for('campaigns');
  if r.action is distinct from 'insert' or (r.detail #>> '{new,value}')::numeric is distinct from 90
     or r.detail #>> '{new,type}' is distinct from 'percentage' or r.detail -> 'new' ? 'name_en' then
    raise exception 'CASE 3: wrong campaign row %', row_to_json(r);
  end if;
  select * into r from pg_temp.rows_for('loyalty_multipliers');
  if r.id is null or r.action is distinct from 'insert' or (r.detail #>> '{new,multiplier}')::numeric is distinct from 10
     or r.actor is distinct from '0a000000-0000-0000-0000-00000014ad01' then
    raise exception 'CASE 3: wrong multiplier row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Legal content: by name only
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
update public.legal_documents set content_en = 'new text', version = '1.1'
 where id = (select id from t_ids where k = 'doc');
reset role;
do $$
declare r public.admin_action_audit;
begin
  select * into r from pg_temp.rows_for('legal_documents');
  if r.id is null or r.changed_columns is distinct from array['content_en', 'version']
     or r.detail #>> '{new,version}' is distinct from '1.1'
     or r.detail::text like '%text%' then
    raise exception 'CASE 4: wrong legal row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Banner, modifier group, product link
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
update public.homepage_banners set is_active = true where id = (select id from t_ids where k = 'ban');
update public.modifier_groups set max_select = 5 where id = (select id from t_ids where k = 'grp');
insert into public.product_modifier_groups (product_id, group_id)
  select (select id from t_ids where k = 'prod'), (select id from t_ids where k = 'grp');
reset role;
do $$
declare r public.admin_action_audit;
begin
  select * into r from pg_temp.rows_for('homepage_banners');
  if r.id is null or r.changed_columns is distinct from array['is_active'] or (r.detail #>> '{new,is_active}')::boolean is not true then
    raise exception 'CASE 5: wrong banner row %', row_to_json(r);
  end if;
  select * into r from pg_temp.rows_for('modifier_groups');
  if r.id is null or (r.detail #>> '{new,max_select}')::int is distinct from 5 then
    raise exception 'CASE 5: wrong group row %', row_to_json(r);
  end if;
  select * into r from pg_temp.rows_for('product_modifier_groups');
  if r.id is null or r.target_id is not null
     or r.detail #>> '{new,product_id}' is distinct from (select id::text from t_ids where k = 'prod')
     or r.detail #>> '{new,group_id}' is distinct from (select id::text from t_ids where k = 'grp') then
    raise exception 'CASE 5: wrong link row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Profiles
-- ---------------------------------------------------------------------------
-- The customer edits their own profile: nothing.
select pg_temp.as_customer();
set local role authenticated;
update public.profiles set full_name = 'Eater Renamed' where id = '0a000000-0000-0000-0000-00000014e001';
reset role;
-- A write with no auth.uid() (service role, erasure, phone verification): nothing.
select pg_temp.as_system();
update public.profiles set phone_verified = false where id = '0a000000-0000-0000-0000-00000014e001';
-- An admin's loyalty_points-only write (order paths): nothing.
select pg_temp.as_admin();
update public.profiles set loyalty_points = loyalty_points + 5 where id = '0a000000-0000-0000-0000-00000014e001';
do $$
begin
  if (select count(*) from pg_temp.rows_for('profiles')) is distinct from 0 then
    raise exception 'CASE 6: self, system or loyalty-only writes were recorded: %',
      (select json_agg(row_to_json(a)) from pg_temp.rows_for('profiles') a);
  end if;
end $$;
-- An admin edits the customer's name and email: names only.
select pg_temp.as_admin();
set local role authenticated;
update public.profiles set full_name = 'Changed By Admin', email = 'changed14@example.test'
 where id = '0a000000-0000-0000-0000-00000014e001';
reset role;
do $$
declare r public.admin_action_audit;
begin
  if (select count(*) from pg_temp.rows_for('profiles')) is distinct from 1 then
    raise exception 'CASE 6: expected one profiles row, got %', (select count(*) from pg_temp.rows_for('profiles'));
  end if;
  select * into r from pg_temp.rows_for('profiles');
  if r.changed_columns is distinct from array['email', 'full_name']
     or r.detail is distinct from '{"old": {}, "new": {}}'::jsonb
     or r.target_id is distinct from '0a000000-0000-0000-0000-00000014e001'
     or r.actor is distinct from '0a000000-0000-0000-0000-00000014ad01' then
    raise exception 'CASE 6: wrong profiles row %', row_to_json(r);
  end if;
end $$;
-- A role change by an admin records the role values.
select pg_temp.as_admin();
update public.profiles set role = 'accountant' where id = '0a000000-0000-0000-0000-00000014e001';
do $$
declare r public.admin_action_audit;
begin
  select * into r from pg_temp.rows_for('profiles') order by id desc limit 1;
  if r.changed_columns is distinct from array['role'] or r.detail #>> '{old,role}' is distinct from 'customer'
     or r.detail #>> '{new,role}' is distinct from 'accountant' then
    raise exception 'CASE 6: wrong role row %', row_to_json(r);
  end if;
end $$;
update public.profiles set role = 'customer' where id = '0a000000-0000-0000-0000-00000014e001';

-- ---------------------------------------------------------------------------
-- 7. A delete keeps the allowlisted old values
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
set local role authenticated;
delete from public.loyalty_multipliers where name_en = 'Mult14';
reset role;
do $$
declare r public.admin_action_audit;
begin
  select * into r from pg_temp.rows_for('loyalty_multipliers') where action = 'delete';
  if r.id is null or (r.detail #>> '{old,multiplier}')::numeric is distinct from 10 or r.detail ? 'new' then
    raise exception 'CASE 7: wrong delete row %', row_to_json(r);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 8. The search tells a copied profile apart
-- ---------------------------------------------------------------------------
-- The customer copies the candidate's name and email onto their own profile.
select pg_temp.as_customer();
set local role authenticated;
update public.profiles set full_name = 'New Manager Fourteen', email = 'new.manager14@example.test'
 where id = '0a000000-0000-0000-0000-00000014e001';
reset role;
do $$
declare
  v_rows jsonb;
  v_c jsonb;
  v_e jsonb;
  v_code text := 'none';
begin
  perform pg_temp.as_admin();
  v_rows := public.admin_search_role_candidates('new.manager14@example.test', 20);
  if jsonb_array_length(v_rows) is distinct from 2 then
    raise exception 'CASE 8: expected the copy and the candidate, got %', v_rows;
  end if;
  select e into v_c from jsonb_array_elements(v_rows) e where e ->> 'id' = '0a000000-0000-0000-0000-00000014ca01';
  select e into v_e from jsonb_array_elements(v_rows) e where e ->> 'id' = '0a000000-0000-0000-0000-00000014e001';
  -- Identical where the account holder writes...
  if v_c ->> 'full_name' is distinct from v_e ->> 'full_name' or v_c ->> 'email' is distinct from v_e ->> 'email' then
    raise exception 'CASE 8: fixture did not copy the candidate';
  end if;
  -- ...different where they cannot.
  if v_c ->> 'sign_in_email' is distinct from 'new.manager14@example.test'
     or (v_c ->> 'sign_in_email_confirmed')::boolean is not true
     or v_e ->> 'sign_in_email' is distinct from 'eater14@example.test'
     or (v_e ->> 'sign_in_email_confirmed')::boolean is not false
     or not (v_c ? 'phone_verified') then
    raise exception 'CASE 8: the search does not tell them apart: % / %', v_c, v_e;
  end if;

  perform pg_temp.as_customer();
  begin
    perform public.admin_search_role_candidates('new.manager14', 20);
  exception when others then v_code := sqlstate;
  end;
  if v_code is distinct from '42501' then
    raise exception 'CASE 8: a customer searched and got %', v_code;
  end if;
end $$;

select 'admin_audit_coverage_test: all cases passed' as result;
rollback;
