-- ============================================================================
-- The delivery minimum is judged after the discount (20261231120000).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Each case runs the CASH path (place_customer_order)
-- and the CARD path (begin_checkout_session). The branch minimum is set to 25,
-- its delivery fee is 15, and the gift is 15%.
--
--   CASE 1  28.00 less 15% is 23.80: refused for delivery.
--   CASE 2  29.41 less 4.41 is exactly 25.00: accepted.
--   CASE 3  28.00 with no code: accepted.
--   CASE 4  28.00 less 15%, pickup: accepted.
--   CASE 5  20.00 with no code: refused, as before; the fee does not count.
--   CASE 6  a comped customer's 28.00 with the code: accepted, a comp is no discount.
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = false, cash_payment_enabled = true, online_payment_enabled = true
 where id = true;
update public.branches set min_delivery_order = 25, delivery_fee = 15
 where id = 'b0000000-0000-0000-0000-000000000001';

insert into public.branch_delivery_zones (branch_id, name, zone_geojson, zone_polygon, is_active)
values ('b0000000-0000-0000-0000-000000000001', 'dmad box',
  '{"type":"MultiPolygon","coordinates":[[[[46.6,24.6],[46.8,24.6],[46.8,24.8],[46.6,24.8],[46.6,24.6]]]]}'::jsonb,
  extensions.ST_GeomFromText('MULTIPOLYGON(((46.6 24.6, 46.8 24.6, 46.8 24.8, 46.6 24.8, 46.6 24.6)))', 4326), true);

insert into public.categories (id, name_en, name_ar, sort_order)
values ('c0fd0000-0000-0000-0000-000000000001', 'DMAD', 'DMAD', 99);
insert into public.products (id, category_id, name_en, name_ar, price, is_active, sort_order) values
  ('a0fd0000-0000-0000-0000-000000002000', 'c0fd0000-0000-0000-0000-000000000001', 'DMAD 20', 'DMAD 20', 20.00, true, 99),
  ('a0fd0000-0000-0000-0000-000000002800', 'c0fd0000-0000-0000-0000-000000000001', 'DMAD 28', 'DMAD 28', 28.00, true, 99),
  ('a0fd0000-0000-0000-0000-000000002941', 'c0fd0000-0000-0000-0000-000000000001', 'DMAD 29', 'DMAD 29', 29.41, true, 99);
insert into public.coupons (code, type, value) values ('DMAD15', 'percentage', 15);

-- A new customer per attempt, so no open order or checkout affects the next.
create or replace function pg_temp.try(p_n int, p_pay text, p_type public.order_type, p_price int, p_code text, p_comp boolean default false)
returns text language plpgsql as $$
declare
  v     uuid := ('0fd00000-0000-0000-0000-' || lpad((p_n * 2 + (p_pay = 'card')::int)::text, 12, '0'))::uuid;
  v_adr uuid := gen_random_uuid();
  v_it  jsonb := jsonb_build_array(jsonb_build_object(
                   'product_id', 'a0fd0000-0000-0000-0000-' || lpad(p_price::text, 12, '0'), 'quantity', 1));
  s     public.checkout_sessions;
  j     jsonb;
begin
  insert into auth.users (id, email) values (v, 'dmad-' || v || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified)
  values (v, 'customer', 'DMAD', '+9665000003' || lpad((p_n * 2 + (p_pay = 'card')::int)::text, 2, '0'), true)
  on conflict (id) do update set phone_verified = true, phone_number = excluded.phone_number;
  insert into public.addresses (id, customer_id, label, latitude, longitude, description)
  values (v_adr, v, 'Home', 24.7136, 46.6753, 'Second floor, blue door');
  if p_comp then insert into public.comp_members (profile_id, is_active) values (v, true); end if;
  perform set_config('test.auth_uid', v::text, true), set_config('test.is_admin', 'false', true),
          set_config('test.is_staff', 'false', true);
  if p_type = 'pickup' then v_adr := null; end if;
  if p_pay = 'cash' then
    j := public.place_customer_order('b0000000-0000-0000-0000-000000000001', p_type, v_it, v_adr, p_code,
                                     null, 0, gen_random_uuid(), 'cash');
    return 'ok ' || (j ->> 'subtotal') || ' ' || (j ->> 'discount_amount');
  end if;
  s := public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', p_type, v_it, v_adr, p_code,
                                     null, 0, gen_random_uuid());
  return 'ok ' || s.subtotal || ' ' || s.discount_amount;
exception when others then return sqlerrm;
end $$;

do $$
declare
  c_no constant text := 'Order total after discount is below the branch delivery minimum of 25.00';
  c record;
  v text;
begin
  for c in
    select t.*, pay from (values
      (1, 'delivery', 2800, 'DMAD15', false, c_no),
      (2, 'delivery', 2941, 'DMAD15', false, 'ok 29.41 4.41'),
      (3, 'delivery', 2800, null,     false, 'ok 28.00 0.00'),
      (4, 'pickup',   2800, 'DMAD15', false, 'ok 28.00 4.20'),
      (5, 'delivery', 2000, null,     false, c_no),
      (6, 'delivery', 2800, 'DMAD15', true,  'ok 28.00 0.00')
    ) as t(n, typ, price, code, comp, want)
    cross join (values ('cash'), ('card')) as p(pay)
    order by n, pay
  loop
    v := pg_temp.try(c.n, c.pay, c.typ::public.order_type, c.price, c.code, c.comp);
    if v is distinct from c.want then
      raise exception 'CASE % (%) FAILED: got "%", expected "%"', c.n, c.pay, v, c.want;
    end if;
  end loop;
  raise notice 'delivery_minimum_after_discount: 6 cases passed, cash and card';
end $$;

rollback;
