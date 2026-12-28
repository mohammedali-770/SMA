-- ============================================================================
-- What the cart's suggestion strip sold (migration 20261224120000).
--
--   CASE 1  a real cash order under the recorded key: once delivered, the report
--           counts the suggested line only, at its line price.
--   CASE 2  the order's own total is the same with and without the list.
--   CASE 3  a list that claims more than was ordered is capped at the order.
--   CASE 4  an order that is not delivered, another branch and another period
--           count nothing.
--   CASE 5  one customer's list never touches another customer's order.
--   CASE 6  bad lists are refused; a customer cannot read the report or table.
--   CASE 7  a list with no order is cleared after 30 days; one with an order stays.
--   CASE 8  a paid card order, whose key sits on its checkout session, counts.
--
-- Everything is rolled back. Each case raises 'CASE n FAILED: ...'.
-- ============================================================================
begin;

create temporary table t_fx (k text primary key, fx_id uuid);
grant select on t_fx to authenticated;
do $$
declare
  v_branch uuid := gen_random_uuid(); v_cat uuid := gen_random_uuid();
  v_a uuid := gen_random_uuid(); v_b uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.branches (id, name_en, name_ar, is_active) values (v_branch, 'S', 'S', true);
  insert into public.categories (id, name_en, name_ar, sort_order) values (v_cat, 'C', 'C', 1);
  insert into public.products (id, category_id, name_en, name_ar, price, is_active, sort_order)
    values (v_a, v_cat, 'Main', 'Main', 20, true, 1), (v_b, v_cat, 'Extra', 'Extra', 7, true, 2);
  set local session_replication_role = origin;
  insert into t_fx values ('branch', v_branch), ('main', v_a), ('extra', v_b);
end $$;
update public.app_settings
   set cash_payment_enabled = true, online_payment_enabled = true, default_payment_method = 'cash' where id = true;

create function pg_temp.fx(p text) returns uuid language sql as $$ select fx_id from t_fx where k = p $$;
create function pg_temp.act(p_uid uuid, p_staff text default 'false') returns void language sql as $$
  select set_config('test.auth_uid', coalesce(p_uid::text, ''), true),
         set_config('test.is_staff', p_staff, true), set_config('test.is_admin', p_staff, true);
$$;
create function pg_temp.new_customer() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  -- Invented number, on scripts/test-phone-allowlist.json.
  insert into auth.users (id, phone, phone_confirmed_at) values (v, '+966500000001', now());
  return v;
end $$;
create function pg_temp.place(p_uid uuid, p_key uuid) returns uuid language plpgsql as $$
begin
  perform pg_temp.act(p_uid);
  perform public.place_customer_order(
    p_branch_id => pg_temp.fx('branch'), p_order_type => 'pickup',
    p_items => jsonb_build_array(
      jsonb_build_object('product_id', pg_temp.fx('main'), 'quantity', 1),
      jsonb_build_object('product_id', pg_temp.fx('extra'), 'quantity', 2)),
    p_idempotency_key => p_key, p_payment_method => 'cash');
  return (select id from public.orders where customer_id = p_uid and idempotency_key = p_key);
end $$;
create function pg_temp.deliver(p_id uuid) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.orders set status = 'delivered' where id = p_id;
  set local session_replication_role = origin;
end $$;
create function pg_temp.report(p_branch uuid default null, p_from timestamptz default now() - interval '1 day')
returns jsonb language plpgsql as $$
begin
  perform pg_temp.act(gen_random_uuid(), 'true');
  return public.admin_suggestion_sales(p_from, p_from + interval '2 days', p_branch);
end $$;
create function pg_temp.hint(p_qty integer) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', pg_temp.fx('extra'), 'quantity', p_qty, 'junk', 'x'));
$$;

do $$
declare
  c1 uuid := pg_temp.new_customer();
  c2 uuid;
  k1 uuid := gen_random_uuid(); k2 uuid := gen_random_uuid(); k3 uuid := gen_random_uuid();
  o1 uuid; o2 uuid; r jsonb; s text; bad jsonb;
begin
  delete from public.order_suggestion_lines;
  -- 1 and 4
  perform pg_temp.act(c1);
  perform public.record_order_suggestions(k1, pg_temp.hint(2));
  if (select lines from public.order_suggestion_lines where idempotency_key = k1)
     is distinct from jsonb_build_array(jsonb_build_object('product_id', pg_temp.fx('extra'), 'variant_id', null, 'quantity', 2)) then
    raise exception 'CASE 1 FAILED: stored more than the three fields';
  end if;
  o1 := pg_temp.place(c1, k1);
  if o1 is null then raise exception 'CASE 1 FAILED: no order'; end if;
  r := pg_temp.report();
  if r is distinct from '{"order_count":0,"quantity":0,"revenue":0,"products":[]}'::jsonb then
    raise exception 'CASE 4 FAILED: an open order counted: %', r;
  end if;
  perform pg_temp.deliver(o1);
  r := pg_temp.report(pg_temp.fx('branch'));
  if (r ->> 'order_count')::int is distinct from 1 or (r ->> 'quantity')::int is distinct from 2
     or (r ->> 'revenue')::numeric is distinct from 14
     or r -> 'products' -> 0 ->> 'name_en' is distinct from 'Extra'
     or jsonb_array_length(r -> 'products') is distinct from 1 then
    raise exception 'CASE 1 FAILED: %', r;
  end if;
  if (pg_temp.report(gen_random_uuid()) ->> 'revenue')::numeric is distinct from 0
     or (pg_temp.report(null, now() - interval '9 days') ->> 'revenue')::numeric is distinct from 0 then
    raise exception 'CASE 4 FAILED: another branch or period counted';
  end if;

  -- 5 and 2: another customer, the same key, no list of their own.
  set local session_replication_role = replica;
  update auth.users set phone = null where id = c1;
  set local session_replication_role = origin;
  c2 := pg_temp.new_customer();
  o2 := pg_temp.place(c2, k1);
  perform pg_temp.deliver(o2);
  if (pg_temp.report() ->> 'order_count')::int is distinct from 1 then
    raise exception 'CASE 5 FAILED: a list reached another customer''s order';
  end if;
  if (select total from public.orders where id = o1) is distinct from (select total from public.orders where id = o2) then
    raise exception 'CASE 2 FAILED: the list changed the order total';
  end if;

  -- 3
  perform pg_temp.act(c1);
  perform public.record_order_suggestions(k1, pg_temp.hint(50));
  r := pg_temp.report();
  if (r ->> 'quantity')::int is distinct from 2 or (r ->> 'revenue')::numeric is distinct from 14 then
    raise exception 'CASE 3 FAILED: %', r;
  end if;

  -- 6
  perform pg_temp.act(c1);
  foreach bad in array array['[]', '{}', '[{"quantity":1}]', '[{"product_id":"x","quantity":1}]', 'null']::jsonb[] loop
    s := null;
    begin perform public.record_order_suggestions(k2, bad); exception when others then s := sqlstate; end;
    if s is null then raise exception 'CASE 6 FAILED: accepted %', bad; end if;
  end loop;
  s := null;
  begin perform public.admin_suggestion_sales(now() - interval '1 day', now()); exception when others then s := sqlstate; end;
  if s is distinct from '42501' then raise exception 'CASE 6 FAILED: a customer read the report'; end if;
  s := null;
  begin
    set local role authenticated;
    perform count(*) from public.order_suggestion_lines;
  exception when others then s := sqlstate; end;
  reset role;
  if s is distinct from '42501' then raise exception 'CASE 6 FAILED: a customer read the table'; end if;

  -- 7
  perform pg_temp.act(c1);
  perform public.record_order_suggestions(k2, pg_temp.hint(1));
  update public.order_suggestion_lines set created_at = now() - interval '31 days' where customer_id = c1;
  perform public.record_order_suggestions(k3, pg_temp.hint(1));
  if exists (select 1 from public.order_suggestion_lines where idempotency_key = k2)
     or not exists (select 1 from public.order_suggestion_lines where customer_id = c1 and idempotency_key = k1) then
    raise exception 'CASE 7 FAILED: the wrong list was cleared';
  end if;
end $$;

-- 8. The real card path: a session opened under the key, then paid.
do $$
declare
  c uuid; k uuid := gen_random_uuid(); s public.checkout_sessions; o public.orders; before numeric; r jsonb;
begin
  before := (pg_temp.report() ->> 'revenue')::numeric;
  set local session_replication_role = replica;
  update auth.users set phone = null;
  set local session_replication_role = origin;
  c := pg_temp.new_customer();
  perform pg_temp.act(c);
  perform public.record_order_suggestions(k, pg_temp.hint(1));
  select * into s from public.begin_checkout_session(pg_temp.fx('branch'), 'pickup',
    jsonb_build_array(jsonb_build_object('product_id', pg_temp.fx('extra'), 'quantity', 1)),
    null, null, null, 0, k);
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_sugg_1', s.total, 'SAR', null, null, null);
  if o.idempotency_key is not null then
    raise exception 'CASE 8 FAILED: a card order now carries the key; this case proves nothing';
  end if;
  perform pg_temp.deliver(o.id);
  r := pg_temp.report();
  if (r ->> 'revenue')::numeric is distinct from before + 7 then
    raise exception 'CASE 8 FAILED: a paid card order is missing: %', r;
  end if;
  update public.order_suggestion_lines set created_at = now() - interval '31 days' where idempotency_key = k;
  perform pg_temp.act(c);
  perform public.record_order_suggestions(gen_random_uuid(), pg_temp.hint(1));
  if not exists (select 1 from public.order_suggestion_lines where idempotency_key = k) then
    raise exception 'CASE 8 FAILED: the list of a paid card order was cleared';
  end if;
end $$;

rollback;
