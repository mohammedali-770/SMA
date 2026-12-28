-- ============================================================================
-- A free card order asks the worker to send it at once (20261226120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue, so
-- nothing leaves the database. Every case raises on failure.
-- Fixtures: seed.sql branch 001 and product 001 (32.00).
-- ============================================================================
begin;

\set member '''00000000-0000-0000-0000-0000000fa001'''
\set payer  '''00000000-0000-0000-0000-0000000fa002'''

insert into auth.users (id, email) values (:member, 'free@x'), (:payer, 'pays@x');
insert into public.profiles (id, role, full_name) values
  (:member, 'customer', 'Free Eater'), (:payer, 'customer', 'Paying Person')
on conflict (id) do update set full_name = excluded.full_name;
insert into public.comp_members (profile_id, is_active, note) values (:member, true, 'test');
update public.app_settings
   set online_payment_enabled = true, cash_payment_enabled = true where id = true;

delete from public.integration_settings where provider_type = 'lazywait';
insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":" kick-secret "}'::jsonb);
select vault.create_secret('https://project.example/', 'lazywait_sync_project_url');

create function pg_temp.kicks() returns bigint language sql as
  $$ select count(*) from net.http_request_queue where url like '%/functions/v1/lazywait-sync' $$;
create function pg_temp.checkout(p_key uuid) returns uuid language sql as
  $$ select (public.begin_checkout_session(
       'b0000000-0000-0000-0000-000000000001'::uuid, 'pickup',
       '[{"product_id":"a0000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb,
       null, null, null, 0, p_key)).order_id $$;
create function pg_temp.cash(p_key uuid) returns uuid language sql as
  $$ select (public.place_order(
       'b0000000-0000-0000-0000-000000000001'::uuid, 'pickup',
       '[{"product_id":"a0000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb,
       null, null, null, 0, p_key, 'cash')).id $$;

-- ---- 1. A free card order: exactly one request, naming that order ----------
select set_config('test.auth_uid', :member, true);
do $$
declare v_before bigint := pg_temp.kicks(); v_order uuid; v_again uuid; r record;
        k uuid := '00000000-0000-0000-0000-0000000fe001';
begin
  v_order := pg_temp.checkout(k);
  if v_order is null then raise exception 'FAIL 1: no order was created'; end if;
  if pg_temp.kicks() <> v_before + 1 then
    raise exception 'FAIL 1: % request(s), expected 1', pg_temp.kicks() - v_before;
  end if;
  select * into r from net.http_request_queue order by id desc limit 1;
  if r.url is distinct from 'https://project.example/functions/v1/lazywait-sync'
     or r.body is distinct from jsonb_build_object('orderId', v_order)
     or r.headers ->> 'x-sync-secret' is distinct from ' kick-secret ' then
    raise exception 'FAIL 1: wrong request: % %', r.url, r.body;
  end if;
  -- A retry of the same checkout is the same order, and asks nothing more.
  v_again := pg_temp.checkout(k);
  if v_again is distinct from v_order or pg_temp.kicks() <> v_before + 1 then
    raise exception 'FAIL 1: the retry asked again';
  end if;
  -- Later changes to the order ask nothing: the worker and the minute job own it.
  update public.orders set updated_at = now() where id = v_order;
  if pg_temp.kicks() <> v_before + 1 then raise exception 'FAIL 1: an update asked again'; end if;
  raise notice 'case 1 ok';
end $$;

-- ---- 2. A free CASH order asks nothing: order-intake already sends it -------
do $$
declare v_before bigint := pg_temp.kicks(); v_order uuid;
begin
  v_order := pg_temp.cash('00000000-0000-0000-0000-0000000fe002');
  if (select total from public.orders where id = v_order) is distinct from 0 then
    raise exception 'FAIL 2: the fixture order is not free';
  end if;
  if pg_temp.kicks() <> v_before then raise exception 'FAIL 2: a cash order asked'; end if;
  raise notice 'case 2 ok';
end $$;

-- ---- 3. A paying customer's card checkout and orders ask nothing ------------
select set_config('test.auth_uid', :payer, true);
do $$
declare v_before bigint := pg_temp.kicks();
begin
  if pg_temp.checkout('00000000-0000-0000-0000-0000000fe003') is not null then
    raise exception 'FAIL 3: an unpaid checkout made an order';
  end if;
  insert into public.orders (order_number, branch_id, order_type, subtotal, total, payment_method, payment_status)
  values ('KICK-PAID', 'b0000000-0000-0000-0000-000000000001', 'pickup', 5, 5, 'online', 'paid'),
         ('KICK-UNPAID', 'b0000000-0000-0000-0000-000000000001', 'pickup', 0, 0, 'online', 'pending');
  if pg_temp.kicks() <> v_before then raise exception 'FAIL 3: a non-free or unpaid order asked'; end if;
  raise notice 'case 3 ok';
end $$;

-- ---- 4. A missing secret, address or integration never fails the order -----
select set_config('test.auth_uid', :member, true);
do $$
declare v_before bigint := pg_temp.kicks();
begin
  update public.integration_settings set secret_config = '{"sync_trigger_secret":"  "}'::jsonb
   where provider_type = 'lazywait';
  if pg_temp.checkout('00000000-0000-0000-0000-0000000fe004') is null then
    raise exception 'FAIL 4: no order without a secret';
  end if;
  delete from public.integration_settings where provider_type = 'lazywait';
  if pg_temp.checkout('00000000-0000-0000-0000-0000000fe005') is null then
    raise exception 'FAIL 4: no order without the integration';
  end if;
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":"s"}'::jsonb);
  delete from vault.secrets where name = 'lazywait_sync_project_url';
  if pg_temp.checkout('00000000-0000-0000-0000-0000000fe006') is null then
    raise exception 'FAIL 4: no order without the address';
  end if;
  if pg_temp.kicks() <> v_before then raise exception 'FAIL 4: a request went out'; end if;
  raise notice 'case 4 ok';
end $$;

-- ---- 5. pg_net itself failing never fails the order ------------------------
select vault.create_secret('https://project.example', 'lazywait_sync_project_url');
create or replace function net.http_post(
  url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language plpgsql as $$ begin raise exception 'pg_net is down'; end $$;
do $$
begin
  if pg_temp.checkout('00000000-0000-0000-0000-0000000fe007') is null then
    raise exception 'FAIL 5: a pg_net failure lost the order';
  end if;
  raise notice 'case 5 ok';
end $$;

rollback;
