-- ============================================================================
-- The safety lock (20270101120000): one wrong command cannot delete live data,
-- and normal deletes still work.
--
-- The harness switches parts of the lock off for the other suites' clean-ups.
-- This file switches everything back on first, so it tests what Production has.
-- ============================================================================

alter event trigger safety_lock_on_drop enable;
alter table public.orders               enable trigger safety_lock_rows;
alter table public.order_items          enable trigger safety_lock_rows;
alter table public.order_item_modifiers enable trigger safety_lock_rows;
alter table public.order_refunds        enable trigger safety_lock_rows;
alter table public.integration_settings enable trigger safety_lock_rows;
alter table public.order_integrity_config enable trigger safety_lock_rows;
alter table public.branch_working_hours enable trigger safety_lock_rows;

begin;

-- Runs one statement and undoes it either way. Answers 'refused' only for the
-- lock's own refusal, 'done' for success, otherwise the error itself.
create function pg_temp.try(p_sql text, p_as text default null) returns text
language plpgsql as $$
begin
  begin
    if p_as is not null then execute format('set local role %I', p_as); end if;
    execute p_sql;
    raise exception 'undo' using errcode = 'P0U0U';
  exception
    when sqlstate 'P0U0U' then return 'done';
    when insufficient_privilege then
      if sqlerrm like 'SAFETY LOCK:%' then return 'refused'; end if;
      return sqlstate || ' ' || sqlerrm;
    when others then return sqlstate || ' ' || sqlerrm;
  end;
end $$;

create function pg_temp.want(p_case text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception 'FAIL %: got %, wanted %', p_case, p_got, p_want;
  end if;
  raise notice 'PASS %', p_case;
end $$;

-- ---- fixtures: 7 customers, each with 30 point rows and 2 addresses ---------
insert into auth.users (id, email)
select ('5afe0000-0000-4000-8000-00000000000' || g)::uuid, 'lock' || g || '@example.test'
  from generate_series(1, 7) g;
insert into public.loyalty_transactions (profile_id, type, points, balance_after)
select p.id, 'adjustment', 1, 1 from public.profiles p, generate_series(1, 30)
 where p.id::text like '5afe0000-%';
insert into public.addresses (customer_id, label, description, latitude, longitude)
select p.id, 'A' || g, 'Test street, building ' || g, 26.4, 50.1
  from public.profiles p, generate_series(1, 2) g where p.id::text like '5afe0000-%';
insert into public.products (category_id, name_en, name_ar, price)
select (select id from public.categories order by id limit 1), 'Lock item ' || g, 'Lock item ' || g, 10
  from generate_series(1, 6) g;
insert into public.branches (name_en, name_ar)
select 'Lock branch ' || g, 'Lock branch ' || g from generate_series(1, 2) g;
insert into public.orders (id, customer_id, branch_id, order_type, payment_method, subtotal, vat_amount, total)
select '5afe0000-0000-4000-8000-0000000000aa', '5afe0000-0000-4000-8000-000000000001',
       (select id from public.branches order by id limit 1), 'pickup', 'cash', 10, 1.5, 11.5;

do $$
begin
  if (select count(*) from public.loyalty_transactions where profile_id::text like '5afe0000-%') <> 210
     or (select count(*) from public.addresses where customer_id::text like '5afe0000-%') <> 14 then
    raise exception 'FAIL: the fixtures are missing, so the checks below would prove nothing';
  end if;
end $$;

-- A removed trigger would otherwise only make the loop in section 2 shorter.
do $$
begin
  if (select count(*) from pg_trigger where tgname = 'safety_lock_truncate' and tgenabled = 'O') <> 31
     or (select count(*) from pg_trigger where tgname = 'safety_lock_rows' and tgenabled = 'O') <> 29 then
    raise exception 'FAIL: a table is missing its lock';
  end if;
end $$;

-- ---- 1. DROP ----------------------------------------------------------------
create view public.zz_lock_view as select 1 as x;
do $$
declare r record;
begin
  for r in select * from (values
    ('drop a table',             'drop table public.orders cascade'),
    ('drop a column',            'alter table public.products drop column name_ar'),
    ('drop a function',          'drop function public.order_integrity_watchdog()'),
    ('drop a view',              'drop view public.zz_lock_view'),
    ('drop a type',              'drop type public.order_type cascade'),
    ('drop the schema',          'drop schema public cascade'),
    ('drop an extension',        'drop extension postgis cascade')
  ) t(c, q) loop
    perform pg_temp.want(r.c, pg_temp.try(r.q), 'refused');
  end loop;
  perform pg_temp.want('a temporary table still drops',
    pg_temp.try('create temp table zz_t (id int); drop table zz_t'), 'done');
  perform pg_temp.want('a function can still be replaced',
    pg_temp.try('create or replace function public.jwt_has_aal2() returns boolean language sql stable security definer set search_path = public as ''select true'''), 'done');
  perform pg_temp.want('an index still drops',
    pg_temp.try('create index zz_i on public.orders (created_at); drop index public.zz_i'), 'done');
end $$;

-- ---- 2. TRUNCATE and mass DELETE ---------------------------------------------
do $$
declare r record;
begin
  for r in select t.tgrelid::regclass::text as tbl from pg_trigger t where t.tgname = 'safety_lock_truncate' loop
    perform pg_temp.want('empty ' || r.tbl, pg_temp.try(format('truncate %s cascade', r.tbl)), 'refused');
  end loop;

  for r in select * from (values
    ('delete one order',                 'delete from public.orders where id = ''5afe0000-0000-4000-8000-0000000000aa'''),
    ('delete every sign-in account',     'delete from auth.users'),
    ('delete every profile',             'delete from public.profiles'),
    ('delete everybody''s points',       'delete from public.loyalty_transactions'),
    ('delete two customers'' addresses', 'delete from public.addresses where customer_id in (''5afe0000-0000-4000-8000-000000000001'',''5afe0000-0000-4000-8000-000000000002'')'),
    ('delete the settings row',          'delete from public.app_settings'),
    ('delete the whole menu',            'delete from public.products'),
    ('delete the branches',              'delete from public.branches b where not exists (select 1 from public.orders o where o.branch_id = b.id)')
  ) t(c, q) loop
    perform pg_temp.want(r.c, pg_temp.try(r.q), 'refused');
  end loop;
end $$;

-- ---- 3. Normal deletes pass, whoever does them --------------------------------
do $$
begin
  perform pg_temp.want('one account, with 30 point rows and its addresses',
    pg_temp.try('delete from auth.users where id = ''5afe0000-0000-4000-8000-000000000002'''), 'done');
  perform pg_temp.want('the same, as the service role',
    pg_temp.try('delete from auth.users where id = ''5afe0000-0000-4000-8000-000000000002''', 'service_role'), 'done');
  perform pg_temp.want('one customer''s points',
    pg_temp.try('delete from public.loyalty_transactions where profile_id = ''5afe0000-0000-4000-8000-000000000003'''), 'done');
  perform pg_temp.want('one product with its sizes',
    pg_temp.try('delete from public.products where id = (select id from public.products order by id limit 1)'), 'done');
  perform pg_temp.want('a delete that matches nothing',
    pg_temp.try('delete from public.orders where false'), 'done');
end $$;

-- ---- 4. The unlock --------------------------------------------------------------
do $$
declare
  c_set text := 'set local "safety.unlocked_xact" = ''1''; ';
  r record;
begin
  perform pg_temp.want('unlock, then delete an order',
    pg_temp.try('select public.safety_unlock(''test clean-up''); delete from public.orders where id = ''5afe0000-0000-4000-8000-0000000000aa'''), 'done');
  perform pg_temp.want('unlock, then drop',
    pg_temp.try('select public.safety_unlock(''test clean-up''); drop view public.zz_lock_view'), 'done');
  perform pg_temp.want('another transaction''s unlock does not count',
    pg_temp.try(c_set || 'delete from public.orders'), 'refused');
  if pg_temp.try('select public.safety_unlock('' '')') not like '22023%' then
    raise exception 'FAIL: an unlock without a reason was accepted';
  end if;
  for r in select unnest(array['anon', 'authenticated', 'service_role']) as role loop
    if pg_temp.try('select public.safety_unlock(''let me in'')', r.role) not like '42501 permission denied%' then
      raise exception 'FAIL: % can unlock', r.role;
    end if;
  end loop;
end $$;

-- ---- 5. No product function deletes from a table whose limit is zero ------------
do $$
declare v text;
begin
  select string_agg(p.proname || ' -> ' || c.relname, ', ') into v
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_proc p on p.pronamespace = 'public'::regnamespace
     and p.prosrc ~* ('delete\s+from\s+(only\s+)?(public\.)?' || c.relname || '\M')
   where t.tgname = 'safety_lock_rows' and split_part(encode(t.tgargs, 'escape'), '\000', 1) = '0';
  if v is not null then
    raise exception 'FAIL: the lock would stop %', v;
  end if;
  if (select count(*) from pg_trigger
       where tgname = 'safety_lock_rows' and split_part(encode(tgargs, 'escape'), '\000', 1) = '0') <> 9 then
    raise exception 'FAIL: expected 9 tables with a zero limit';
  end if;
end $$;

rollback;
