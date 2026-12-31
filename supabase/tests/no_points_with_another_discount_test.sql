-- ============================================================================
-- Points cannot be spent together with another discount (20261231160000).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Pickup, 5 x 12.00 = 60.00, 15% codes, 200 points
-- at 0.05. Each case runs the CASH path (place_customer_order) and the CARD
-- path (begin_checkout_session).
--
--   CASE 1  the gift with points: refused, no order, session or ledger row.
--   CASE 2  an ordinary code with points: refused the same way.
--   CASE 3  points alone: 10.00 off, 50.00 to pay.
--   CASE 4  an ordinary code alone: 9.00 off, and it still earns 51.
--   CASE 5  a code with points under the minimum: none are used, so no refusal.
--   CASE 6  a comped customer: both ignored, nothing to pay, no refusal.
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = true, points_per_riyal = 1, discount_per_point = 0.05,
       min_points_to_redeem = 100, loyalty_pickup_only = true,
       cash_payment_enabled = true, online_payment_enabled = true
 where id = true;

insert into public.coupons (code, type, value, first_order_only) values ('NPDGIFT', 'percentage', 15, true);
insert into public.coupons (code, type, value) values ('NPDPLAIN', 'percentage', 15);

create or replace function pg_temp.mk(p_n int, p_points int default 0) returns uuid language plpgsql as $$
declare v uuid := ('0e9e0000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'npd-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified, loyalty_points)
  values (v, 'customer', 'NPD', '+9665000006' || lpad(p_n::text, 2, '0'), true, p_points)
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

create or replace function pg_temp.card(p uuid, p_code text, p_points int) returns public.checkout_sessions language plpgsql as $$
declare s public.checkout_sessions;
begin
  perform pg_temp.as_c(p);
  s := public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup', pg_temp.items(),
                                     null, p_code, null, p_points, gen_random_uuid());
  return s;
end $$;

do $$
declare
  c     record;
  v     uuid;
  v2    uuid;
  o     public.orders;
  s     public.checkout_sessions;
  v_msg text;
  v_path text;
begin
  -- CASES 1 and 2: refused on both paths, and nothing is left behind.
  for c in select * from (values (1, 'NPDGIFT'), (2, 'NPDPLAIN')) as t(n, code) loop
    v := pg_temp.mk(c.n, 200);
    foreach v_path in array array['cash', 'card'] loop
      v_msg := null;
      begin
        if v_path = 'cash' then perform pg_temp.cash(v, c.code, 200);
        else perform pg_temp.card(v, c.code, 200); end if;
      exception when others then v_msg := sqlerrm;
      end;
      if v_msg is distinct from 'Loyalty points cannot be used with another discount. Turn off points, or remove the promo code.' then
        raise exception 'CASE % FAILED (%): got %', c.n, v_path, coalesce(v_msg, 'no refusal');
      end if;
    end loop;
    if exists (select 1 from public.orders where customer_id = v)
       or exists (select 1 from public.checkout_sessions where customer_id = v)
       or exists (select 1 from public.loyalty_transactions where profile_id = v)
       or (select loyalty_points from public.profiles where id = v) is distinct from 200 then
      raise exception 'CASE % FAILED: the refusal left something behind', c.n;
    end if;
  end loop;

  -- CASES 3 to 5: both paths price the order the same way.
  for c in select * from (values
      (3, null,       200, 200, 200, 0.00, 10.00, 50.00, null::int),
      (4, 'NPDPLAIN', 200,   0,   0, 9.00,  0.00, 51.00, 51),
      (5, 'NPDPLAIN',  90,  90,   0, 9.00,  0.00, 51.00, 51)
    ) as t(n, code, bal, asked, used, off, pts_off, total, earned)
  loop
    v  := pg_temp.mk(c.n * 2, c.bal);
    v2 := pg_temp.mk(c.n * 2 + 1, c.bal);
    o := pg_temp.cash(v, c.code, c.asked);
    s := pg_temp.card(v2, c.code, c.asked);
    if o.loyalty_points_redeemed is distinct from c.used or o.discount_amount is distinct from c.off
       or o.loyalty_discount_amount is distinct from c.pts_off or o.total is distinct from c.total
       or (c.earned is not null and o.loyalty_points_earned is distinct from c.earned) then
      raise exception 'CASE % FAILED (cash): used %, off %, points off %, total %, earned %', c.n,
        o.loyalty_points_redeemed, o.discount_amount, o.loyalty_discount_amount, o.total, o.loyalty_points_earned;
    end if;
    if (s.snapshot ->> 'loyalty_points_redeemed')::int is distinct from c.used
       or (s.snapshot ->> 'discount_amount')::numeric is distinct from c.off
       or (s.snapshot ->> 'total')::numeric is distinct from c.total
       or (s.snapshot ->> 'loyalty_points_earned')::int is distinct from o.loyalty_points_earned then
      raise exception 'CASE % FAILED (card): %', c.n, s.snapshot - 'items';
    end if;
  end loop;

  -- CASE 6
  v := pg_temp.mk(20, 200);
  insert into public.comp_members (profile_id, is_active) values (v, true);
  o := pg_temp.cash(v, 'NPDPLAIN', 200);
  if o.total is distinct from 0 or o.loyalty_points_redeemed is distinct from 0 or o.discount_amount is distinct from 0 then
    raise exception 'CASE 6 FAILED: total %, points %, discount %', o.total, o.loyalty_points_redeemed, o.discount_amount;
  end if;

  raise notice 'no_points_with_another_discount: 6 cases passed';
end $$;

rollback;
