-- ============================================================================
-- An order the system gives up on returns its points and coupon use
-- (migration 20261208120000; audit item 11, F-X02-003, PG-15, PG-30).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Every case raises 'CASE n FAILED: ...'; a clean
-- run prints one NOTICE per case and commits nothing.
--
-- HOW THE ORDERS ARE MADE. A paid card order is created the way the checkout
-- session does it: a real snapshot from compute_order_snapshot handed to
-- insert_order_from_snapshot with payment 'paid', so the `redeem` ledger row
-- and the coupon use are the money path's own. The give-up is the update the
-- worker and the spent resend budget produce: `dead_letter`, three resends, no
-- POS reference, no phase marker.
--
--   CASE 1  a paid card order with points and a coupon: at give-up the points
--           come back as one "Order not placed" row, the coupon use is
--           returned, the refund opens, and a later write returns nothing twice.
--   CASE 2  cancelling that order afterwards returns nothing a second time.
--   CASE 3  a 0.00 order paid entirely by points (PG-30): the points come back
--           with no refund, and the order cannot be moved on or resent.
--   CASE 4  an order staff had already moved to preparing is not given up.
--   CASE 5  a cancellation before the give-up still returns as before, and the
--           later POS write does not return again.
--   CASE 6  an administrator cannot move on an order whose refund's outcome is
--           unknown (lease expired); a refund the provider declined does not
--           block, as before.
-- ============================================================================
begin;

\set a     '''0e110000-0000-0000-0000-000000000001'''
\set b     '''0e110000-0000-0000-0000-000000000002'''
\set c     '''0e110000-0000-0000-0000-000000000003'''
\set admin '''0e110000-0000-0000-0000-0000000ad999'''

insert into auth.users (id, email) values
  (:a, 'giveup-a@x'), (:b, 'giveup-b@x'), (:c, 'giveup-c@x'), (:admin, 'giveup-admin@x');

insert into public.profiles (id, role, full_name, phone_number, loyalty_points) values
  (:a, 'customer', 'Give-up A', '+966500000301', 500),
  (:b, 'customer', 'Give-up B', '+966500000302', 2000),
  (:c, 'customer', 'Give-up C', '+966500000303', 500),
  (:admin, 'admin', 'Give-up Admin', '+966500000304', 0)
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name,
  phone_number = excluded.phone_number, loyalty_points = excluded.loyalty_points;

update public.app_settings
   set loyalty_enabled = true, min_points_to_redeem = 0, loyalty_pickup_only = true
 where id = true;

-- Five uses already, so a use returned twice shows (the count floors at zero).
update public.coupons set usage_count = 5 where code = 'SEEDFIX10';

create temp table t_ctx (label text primary key, order_id uuid);

-- A paid card order for `uid`, made as the checkout session makes one.
create function pg_temp.card_order(p_uid uuid, p_qty int, p_points int, p_coupon text)
returns public.orders language plpgsql as $$
declare v_snap jsonb;
begin
  perform set_config('test.auth_uid', p_uid::text, true);
  perform set_config('test.is_admin', 'false', true);
  v_snap := public.compute_order_snapshot(p_uid, 'b0000000-0000-0000-0000-000000000001'::uuid, 'pickup',
    jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-0000-0000-000000000001', 'quantity', p_qty)),
    null, case when p_points = 0 then p_coupon end, p_points);
  -- Points and a code together are refused since 20261231160000. An order made
  -- before it can hold both, so the code is laid over the points snapshot here.
  if p_points > 0 and p_coupon is not null then
    v_snap := v_snap || (select jsonb_build_object('coupon_code', c.code, 'coupon_code_raw', c.code,
                                                     'discount_amount', c.value)
                           from public.coupons c where c.code = p_coupon);
  end if;
  return public.insert_order_from_snapshot(p_uid, v_snap, 'online', 'paid', gen_random_uuid(), 'test');
end $$;

create function pg_temp.give_up(p_order uuid) returns void language sql as $$
  update public.orders
     set lazywait_sync_state = 'dead_letter', pos_customer_retry_count = 3,
         lazywait_ref = null, pos_create_attempted_at = null
   where id = p_order;
$$;

create function pg_temp.as_admin() returns void language sql as $$
  select set_config('test.auth_uid', '0e110000-0000-0000-0000-0000000ad999', true),
         set_config('test.is_admin', 'true', true),
         set_config('test.is_staff', 'true', true);
$$;

create function pg_temp.bal(p_uid uuid) returns int language sql as $$
  select loyalty_points from public.profiles where id = p_uid;
$$;
create function pg_temp.uses(p_code text) returns int language sql as $$
  select usage_count from public.coupons where code = p_code;
$$;
create function pg_temp.restorations(p_order uuid) returns int language sql as $$
  select count(*)::int from public.loyalty_transactions
   where order_id = p_order and type = 'adjustment' and points > 0;
$$;

-- CASE 1
do $$
declare o public.orders; v_a uuid := '0e110000-0000-0000-0000-000000000001';
begin
  o := pg_temp.card_order(v_a, 2, 100, 'SEEDFIX10');
  insert into t_ctx values ('card', o.id);
  if pg_temp.bal(v_a) <> 400 or pg_temp.uses('SEEDFIX10') <> 6 or o.total <= 0 then
    raise exception 'CASE 1 FAILED: setup: balance %, coupon uses %, total %', pg_temp.bal(v_a), pg_temp.uses('SEEDFIX10'), o.total;
  end if;

  perform pg_temp.give_up(o.id);
  select * into o from public.orders where id = o.id;
  if o.give_up_returned_at is null or o.refund_state <> 'pending' then
    raise exception 'CASE 1 FAILED: not given up with its refund (% / %)', o.give_up_returned_at, o.refund_state;
  end if;
  if pg_temp.bal(v_a) <> 500 then
    raise exception 'CASE 1 FAILED: balance is %, expected the 100 points back (500)', pg_temp.bal(v_a);
  end if;
  if not exists (select 1 from public.loyalty_transactions
                  where order_id = o.id and type = 'adjustment' and points = 100 and balance_after = 500
                    and reason = 'Order not placed redemption refund: restored=100') then
    raise exception 'CASE 1 FAILED: no "Order not placed" restoration row';
  end if;
  if pg_temp.uses('SEEDFIX10') <> 5 then
    raise exception 'CASE 1 FAILED: coupon uses %, expected 5', pg_temp.uses('SEEDFIX10');
  end if;
  if not exists (select 1 from public.order_refunds where order_id = o.id and status = 'pending') then
    raise exception 'CASE 1 FAILED: the card refund did not open';
  end if;

  update public.orders set notes = 'a later write' where id = o.id;
  if pg_temp.bal(v_a) <> 500 or pg_temp.uses('SEEDFIX10') <> 5 or pg_temp.restorations(o.id) <> 1 then
    raise exception 'CASE 1 FAILED: a later write returned again (balance %, uses %, rows %)',
      pg_temp.bal(v_a), pg_temp.uses('SEEDFIX10'), pg_temp.restorations(o.id);
  end if;
  raise notice 'CASE 1 ok: points and coupon use back at give-up, once';
end $$;

-- CASE 2
do $$
declare v_o uuid; v_a uuid := '0e110000-0000-0000-0000-000000000001';
begin
  select order_id into v_o from t_ctx where label = 'card';
  perform pg_temp.as_admin();
  perform public.admin_set_order_status(v_o, 'cancelled');
  if pg_temp.bal(v_a) <> 500 or pg_temp.uses('SEEDFIX10') <> 5 or pg_temp.restorations(v_o) <> 1 then
    raise exception 'CASE 2 FAILED: cancelling returned again (balance %, uses %, rows %)',
      pg_temp.bal(v_a), pg_temp.uses('SEEDFIX10'), pg_temp.restorations(v_o);
  end if;
  raise notice 'CASE 2 ok: a later cancellation returns nothing twice';
end $$;

-- CASE 3
do $$
declare o public.orders; v_b uuid := '0e110000-0000-0000-0000-000000000002'; v_before int; v_err text;
begin
  v_before := pg_temp.bal(v_b);
  o := pg_temp.card_order(v_b, 1, 2000, null);
  if o.total <> 0 or o.loyalty_points_redeemed <= 0 then
    raise exception 'CASE 3 FAILED: setup: total % with % points redeemed, expected a 0.00 order', o.total, o.loyalty_points_redeemed;
  end if;
  perform pg_temp.give_up(o.id);
  select * into o from public.orders where id = o.id;
  if o.give_up_returned_at is null or o.refund_state <> 'none'
     or exists (select 1 from public.order_refunds where order_id = o.id) then
    raise exception 'CASE 3 FAILED: given up % with refund state % (a 0.00 order has no refund)', o.give_up_returned_at, o.refund_state;
  end if;
  if pg_temp.bal(v_b) <> v_before then
    raise exception 'CASE 3 FAILED: balance %, expected all % points back', pg_temp.bal(v_b), v_before;
  end if;

  perform pg_temp.as_admin();
  begin
    perform public.admin_set_order_status(o.id, 'preparing');
    raise exception 'CASE 3 FAILED: a given-up order was moved to preparing';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_err = message_text;
    if v_err not like 'order_not_placed:%' then raise; end if;
  end;
  begin
    update public.orders set lazywait_sync_state = 'pending' where id = o.id;
    raise exception 'CASE 3 FAILED: a given-up order was queued for the branch again';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_err = message_text;
    if v_err not like 'order_not_placed:%' then raise; end if;
  end;
  perform public.admin_set_order_status(o.id, 'cancelled');
  if pg_temp.bal(v_b) <> v_before or pg_temp.restorations(o.id) <> 1 then
    raise exception 'CASE 3 FAILED: cancelling the 0.00 order returned again';
  end if;
  raise notice 'CASE 3 ok: a 0.00 order gets its points back, then cannot move on';
end $$;

-- CASE 4
do $$
declare o public.orders; v_c uuid := '0e110000-0000-0000-0000-000000000003';
begin
  o := pg_temp.card_order(v_c, 2, 100, null);
  perform pg_temp.as_admin();
  perform public.admin_set_order_status(o.id, 'preparing');
  perform pg_temp.give_up(o.id);
  select * into o from public.orders where id = o.id;
  if o.give_up_returned_at is not null or pg_temp.bal(v_c) <> 400 or pg_temp.restorations(o.id) <> 0 then
    raise exception 'CASE 4 FAILED: a progressed order was given up (%, balance %)', o.give_up_returned_at, pg_temp.bal(v_c);
  end if;
  insert into t_ctx values ('progressed', o.id);
  raise notice 'CASE 4 ok: an order staff are fulfilling is left alone';
end $$;

-- CASE 5
do $$
declare v_o uuid; v_c uuid := '0e110000-0000-0000-0000-000000000003';
begin
  select order_id into v_o from t_ctx where label = 'progressed';
  perform pg_temp.as_admin();
  perform public.admin_set_order_status(v_o, 'cancelled');
  if pg_temp.bal(v_c) <> 500 or not exists (select 1 from public.loyalty_transactions
       where order_id = v_o and reason = 'Cancelled order redemption refund: restored=100') then
    raise exception 'CASE 5 FAILED: the cancellation return changed (balance %)', pg_temp.bal(v_c);
  end if;
  update public.orders set notes = 'after cancel', pos_customer_retry_count = 3 where id = v_o;
  if pg_temp.bal(v_c) <> 500 or pg_temp.restorations(v_o) <> 1
     or (select give_up_returned_at from public.orders where id = v_o) is not null then
    raise exception 'CASE 5 FAILED: a cancelled order was given up again';
  end if;
  raise notice 'CASE 5 ok: the cancellation return is unchanged and not repeated';
end $$;

-- CASE 6
do $$
declare v_o uuid := gen_random_uuid(); v_err text;
begin
  set local session_replication_role = replica;
  insert into public.orders (id, order_number, branch_id, order_type, status, subtotal, total,
                             payment_method, payment_status, refund_state, refund_failure_code)
  values (v_o, 'GIVEUP-LEASE', 'b0000000-0000-0000-0000-000000000001', 'pickup', 'received', 10, 10,
          'online', 'paid', 'failed', 'lease_expired');
  set local session_replication_role = origin;
  perform pg_temp.as_admin();
  begin
    perform public.admin_set_order_status(v_o, 'preparing');
    raise exception 'CASE 6 FAILED: a refund with an unknown outcome did not block';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_err = message_text;
    if v_err not like 'refund_in_progress:%may have been refunded%' then raise; end if;
  end;
  update public.orders set refund_failure_code = 'provider_declined' where id = v_o;
  perform public.admin_set_order_status(v_o, 'preparing');
  raise notice 'CASE 6 ok: an unknown refund outcome blocks; a declined refund does not';
end $$;

rollback;
