-- ============================================================================
-- An order with the first-order gift earns no loyalty points (20261231150000).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Pickup, 5 x 12.00 = 60.00, 1 point per riyal, 15%
-- codes. Each case reads the CASH order (place_customer_order), the CARD
-- session's snapshot (begin_checkout_session) and the figure the checkout shows
-- (preview_loyalty_points); all three must agree.
--
--   CASE 1  with the gift: 0 points, and still 9.00 off.
--   CASE 2  the gift typed in lower case with spaces: 0 points.
--   CASE 3  an ordinary 15% code: 51 points.
--   CASE 4  no code: 60 points.
--   CASE 5  the gift order writes no ledger row and moves no balance, also once
--           delivered; the same customer's next order earns and is credited.
--   CASE 6  points can still be spent on a gift order; it earns nothing.
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = true, points_per_riyal = 1, discount_per_point = 0.05,
       min_points_to_redeem = 100, loyalty_pickup_only = true,
       cash_payment_enabled = true, online_payment_enabled = true
 where id = true;

insert into public.coupons (code, type, value, first_order_only) values ('GNPGIFT', 'percentage', 15, true);
insert into public.coupons (code, type, value) values ('GNPPLAIN', 'percentage', 15);

create or replace function pg_temp.mk(p_n int, p_points int default 0) returns uuid language plpgsql as $$
declare v uuid := ('0e9f0000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'gnp-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified, loyalty_points)
  values (v, 'customer', 'GNP', '+9665000004' || lpad(p_n::text, 2, '0'), true, p_points)
  on conflict (id) do update set phone_verified = true, phone_number = excluded.phone_number,
                                 loyalty_points = excluded.loyalty_points;
  return v;
end $$;

create or replace function pg_temp.as_c(p uuid, p_admin boolean default false) returns void language sql as $$
  select set_config('test.auth_uid', p::text, true), set_config('test.is_admin', p_admin::text, true),
         set_config('test.is_staff', p_admin::text, true);
$$;

create or replace function pg_temp.items() returns jsonb language sql as $$
  select '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb;
$$;

create or replace function pg_temp.cash(p uuid, p_code text, p_points int default 0) returns public.orders language plpgsql as $$
declare j jsonb; o public.orders;
begin
  perform pg_temp.as_c(p);
  j := public.place_customer_order('b0000000-0000-0000-0000-000000000001', 'pickup', pg_temp.items(),
                                   null, p_code, null, p_points, gen_random_uuid(), 'cash');
  select * into o from public.orders where id = (j ->> 'id')::uuid;
  return o;
end $$;

do $$
declare
  c    record;
  v    uuid;
  o    public.orders;
  s    public.checkout_sessions;
  j    jsonb;
  v_n  int;
  v_ad uuid;
begin
  for c in select * from (values
      (1, 'GNPGIFT',    0,  9.00),
      (2, ' gnpgift ',  0,  9.00),
      (3, 'GNPPLAIN',   51, 9.00),
      (4, null,         60, 0.00)) as t(n, code, want, off)
  loop
    v := pg_temp.mk(c.n * 2);
    perform pg_temp.as_c(v);
    j := public.preview_loyalty_points('b0000000-0000-0000-0000-000000000001', 'pickup', pg_temp.items(), null, c.code, 0);
    if (j ->> 'loyalty_points_earned')::int is distinct from c.want then
      raise exception 'CASE % FAILED: the checkout shows %, expected %', c.n, j ->> 'loyalty_points_earned', c.want;
    end if;
    o := pg_temp.cash(v, c.code);
    if o.loyalty_points_earned is distinct from c.want or o.discount_amount is distinct from c.off then
      raise exception 'CASE % FAILED: cash earned %, discount %', c.n, o.loyalty_points_earned, o.discount_amount;
    end if;
    perform pg_temp.as_c(pg_temp.mk(c.n * 2 + 1));
    s := public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup', pg_temp.items(),
                                       null, c.code, null, 0, gen_random_uuid());
    if (s.snapshot ->> 'loyalty_points_earned')::int is distinct from c.want or s.discount_amount is distinct from c.off then
      raise exception 'CASE % FAILED: card earned %, discount %', c.n, s.snapshot ->> 'loyalty_points_earned', s.discount_amount;
    end if;
  end loop;

  -- CASE 5
  v_ad := pg_temp.mk(20);
  update public.profiles set role = 'admin' where id = v_ad;
  v := pg_temp.mk(21);
  o := pg_temp.cash(v, 'GNPGIFT');
  perform pg_temp.as_c(v_ad, true);
  perform public.admin_set_order_status(o.id, 'preparing');
  perform public.admin_set_order_status(o.id, 'ready');
  perform public.admin_set_order_status(o.id, 'delivered');
  select count(*) into v_n from public.loyalty_transactions where profile_id = v;
  if v_n is distinct from 0 or (select loyalty_points from public.profiles where id = v) is distinct from 0 then
    raise exception 'CASE 5 FAILED: the gift order left % ledger rows', v_n;
  end if;
  o := pg_temp.cash(v, null);
  perform pg_temp.as_c(v_ad, true);
  perform public.admin_set_order_status(o.id, 'preparing');
  perform public.admin_set_order_status(o.id, 'ready');
  perform public.admin_set_order_status(o.id, 'delivered');
  if (select loyalty_points from public.profiles where id = v) is distinct from 60 then
    raise exception 'CASE 5 FAILED: the next order credited %', (select loyalty_points from public.profiles where id = v);
  end if;

  -- CASE 6
  v := pg_temp.mk(22, 100);
  o := pg_temp.cash(v, 'GNPGIFT', 100);
  if o.loyalty_points_redeemed is distinct from 100 or o.loyalty_discount_amount is distinct from 5.00
     or o.loyalty_points_earned is distinct from 0 or o.total is distinct from 46.00 then
    raise exception 'CASE 6 FAILED: redeemed %, off %, earned %, total %',
      o.loyalty_points_redeemed, o.loyalty_discount_amount, o.loyalty_points_earned, o.total;
  end if;

  raise notice 'gift_order_earns_no_points: 6 cases passed';
end $$;

rollback;
