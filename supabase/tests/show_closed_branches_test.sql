-- ============================================================================
-- A closed branch is shown, and still takes no order (20270102120000).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`).
--
--   CASE 1  a guest and a customer read an open branch and a closed branch that
--           has a location, and never a closed branch without one, or with only
--           half of one.
--   CASE 2  staff still read all of them.
--   CASE 3  a customer can change neither.
--   CASE 4  an order for the closed branch is refused: cash and card, pickup and
--           delivery inside its area. The same four are accepted once it opens,
--           so the refusal is about the branch being closed and nothing else.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

insert into public.branches (id, name_en, name_ar, address_en, address_ar, phone, latitude, longitude, is_active) values
  ('b0c10000-0000-0000-0000-000000000001', 'SCB open',   'SCB', 'x', 'x', '920000000', 24.7, 46.7, true),
  ('b0c10000-0000-0000-0000-000000000002', 'SCB closed', 'SCB', 'x', 'x', '920000000', 24.7, 46.7, false),
  ('b0c10000-0000-0000-0000-000000000003', 'SCB test',   'SCB', 'x', 'x', '920000000', null, null, false),
  ('b0c10000-0000-0000-0000-000000000004', 'SCB half',   'SCB', 'x', 'x', '920000000', 24.7, null, false);

create or replace function pg_temp.seen(p_role text, p_staff boolean default false) returns text
language plpgsql as $$
declare v text;
begin
  perform set_config('test.auth_uid', case when p_role = 'anon' then '' else gen_random_uuid()::text end, true),
          set_config('test.is_staff', p_staff::text, true), set_config('test.is_admin', 'false', true);
  execute format('set local role %I', p_role);
  select string_agg(right(id::text, 1), '' order by id) into v
    from public.branches where id::text like 'b0c10000-%';
  reset role;
  return v;
end $$;

do $$
declare v_n integer;
begin
  if pg_temp.seen('anon') is distinct from '12' then
    raise exception 'CASE 1 FAILED: a guest sees "%", expected "12"', pg_temp.seen('anon'); end if;
  if pg_temp.seen('authenticated') is distinct from '12' then
    raise exception 'CASE 1 FAILED: a customer sees "%", expected "12"', pg_temp.seen('authenticated'); end if;
  if pg_temp.seen('authenticated', true) is distinct from '1234' then
    raise exception 'CASE 2 FAILED: staff see "%", expected "1234"', pg_temp.seen('authenticated', true); end if;

  perform set_config('test.auth_uid', gen_random_uuid()::text, true), set_config('test.is_staff', 'false', true);
  set local role authenticated;
  update public.branches set is_active = true where id = 'b0c10000-0000-0000-0000-000000000002';
  get diagnostics v_n = row_count;
  reset role;
  if v_n <> 0 then raise exception 'CASE 3 FAILED: a customer opened a closed branch'; end if;
end $$;

-- CASE 4 -------------------------------------------------------------------
update public.app_settings
   set loyalty_enabled = false, cash_payment_enabled = true, online_payment_enabled = true
 where id = true;
insert into public.branch_delivery_zones (branch_id, name, zone_geojson, zone_polygon, is_active)
values ('b0c10000-0000-0000-0000-000000000002', 'scb box',
  '{"type":"MultiPolygon","coordinates":[[[[46.6,24.6],[46.8,24.6],[46.8,24.8],[46.6,24.8],[46.6,24.6]]]]}'::jsonb,
  extensions.ST_GeomFromText('MULTIPOLYGON(((46.6 24.6, 46.8 24.6, 46.8 24.8, 46.6 24.8, 46.6 24.6)))', 4326), true);
insert into public.categories (id, name_en, name_ar, sort_order)
values ('c0c10000-0000-0000-0000-000000000001', 'SCB', 'SCB', 99);
insert into public.products (id, category_id, name_en, name_ar, price, is_active, sort_order)
values ('a0c10000-0000-0000-0000-000000000001', 'c0c10000-0000-0000-0000-000000000001', 'SCB', 'SCB', 60.00, true, 99);

-- A new customer per attempt, so no open order or checkout affects the next.
create or replace function pg_temp.try(p_n int, p_pay text, p_type public.order_type) returns text
language plpgsql as $$
declare
  v     uuid := ('0c100000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
  v_adr uuid := gen_random_uuid();
  v_it  jsonb := '[{"product_id":"a0c10000-0000-0000-0000-000000000001","quantity":1}]';
begin
  insert into auth.users (id, email) values (v, 'scb-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified)
  values (v, 'customer', 'SCB', '+9665000004' || lpad(p_n::text, 2, '0'), true)
  on conflict (id) do update set phone_verified = true, phone_number = excluded.phone_number;
  insert into public.addresses (id, customer_id, label, latitude, longitude, description)
  values (v_adr, v, 'Home', 24.7136, 46.6753, 'Second floor, blue door');
  perform set_config('test.auth_uid', v::text, true), set_config('test.is_admin', 'false', true),
          set_config('test.is_staff', 'false', true);
  if p_type = 'pickup' then v_adr := null; end if;
  if p_pay = 'cash' then
    perform public.place_customer_order('b0c10000-0000-0000-0000-000000000002', p_type, v_it, v_adr, null,
                                        null, 0, gen_random_uuid(), 'cash');
  else
    perform public.begin_checkout_session('b0c10000-0000-0000-0000-000000000002', p_type, v_it, v_adr, null,
                                          null, 0, gen_random_uuid());
  end if;
  return 'accepted';
exception when others then return sqlerrm;
end $$;

do $$
declare
  v_open boolean;
  v_pay  text;
  v_type public.order_type;
  v_n    integer := 0;
  v      text;
  v_want text;
begin
  foreach v_open in array array[false, true] loop
    update public.branches set is_active = v_open where id = 'b0c10000-0000-0000-0000-000000000002';
    v_want := case when v_open then 'accepted' else 'The selected branch is not available' end;
    foreach v_pay in array array['cash', 'card'] loop
      foreach v_type in array array['pickup', 'delivery']::public.order_type[] loop
        v_n := v_n + 1;
        v := pg_temp.try(v_n, v_pay, v_type);
        if v is distinct from v_want then
          raise exception 'CASE 4 FAILED: % %, open=%: got "%", expected "%"', v_pay, v_type, v_open, v, v_want;
        end if;
      end loop;
    end loop;
  end loop;
  if v_n <> 8 then raise exception 'CASE 4 FAILED: only % attempts ran', v_n; end if;
  raise notice 'show_closed_branches: 4 cases passed';
end $$;

rollback;
