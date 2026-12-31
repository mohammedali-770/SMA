-- ============================================================================
-- An order cancelled in Lazywait is cancelled in the app (migration 20261231130000).
--
-- HERMETIC: everything is rolled back. The order's triggers are the real ones, so
-- the refund, the audit row and the guards are too.
--   1. Each cancel word cancels an open order from every open status, with ONE message.
--   2. A paid card order opens exactly one full refund; cash and unpaid open none.
--   3. Spent points and the coupon use come back once; a pending earn is not credited.
--   4. Delivered stays delivered, and words that are not a cancellation move nothing.
--   5. Older than 3 hours: cancelled, no message.
--   6. A given-up order's returns are not made twice.
--   7. A cancelled order is no longer completed by the timer or read again.
-- ============================================================================
begin;

create temp table t_ids (k text primary key, id uuid);

create function pg_temp.mk(p_key text, p_patch jsonb default '{}') returns uuid
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.orders
    (id, order_number, customer_id, branch_id, order_type, subtotal, total, payment_method,
     payment_status, paid_at, status, lazywait_sync_state, lazywait_ref, lazywait_status,
     coupon_code, discount_amount, give_up_returned_at, created_at)
  values
    (v_id, 'PC-' || p_key, (select id from t_ids where k = 'cust'),
     (select id from t_ids where k = 'branch'), 'pickup', 25, 25,
     coalesce(p_patch ->> 'method', 'cash'),
     coalesce(p_patch ->> 'pay', 'pending')::public.payment_status,
     case when p_patch ->> 'pay' = 'paid' then now() - interval '2 hours' end,
     coalesce(p_patch ->> 'status', 'received')::public.order_status,
     'synced', 'ref-' || p_key || '-0000000000', 'new-order',
     p_patch ->> 'coupon', case when p_patch ? 'coupon' then 5 else 0 end,
     case when p_patch ? 'gaveup' then now() end,
     now() - coalesce(p_patch ->> 'age', '5 minutes')::interval);
  if p_patch ->> 'pay' = 'paid' and p_patch ->> 'method' = 'online' then
    insert into public.payment_records (order_id, provider, provider_ref, status, amount, currency, mode, confirmed_at)
    values (v_id, 'moyasar', 'pc_' || p_key, 'paid', 25, 'SAR', 'test', now());
  end if;
  insert into t_ids values (p_key, v_id);
  set local session_replication_role = origin;
  return v_id;
end $$;

create function pg_temp.say(p_key text, p_word text, p_paid boolean default false) returns text
language plpgsql as $$
declare v jsonb; v_id uuid := (select id from t_ids where k = p_key);
begin
  v := public.record_pos_order_state(v_id, p_word, p_paid);
  return (select status::text from public.orders where id = v_id) || '|' || coalesce(v ->> 'notify', '-');
end $$;

create function pg_temp.eq(p_case text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception '% FAILED: got %, wanted %', p_case, p_got, p_want;
  end if;
end $$;

create function pg_temp.refunds(p_key text) returns text language sql as $$
  select coalesce(string_agg(r.reason || '/' || r.amount || '/' || r.status, ','), '-')
    from public.order_refunds r join t_ids t on t.id = r.order_id where t.k = p_key $$;

do $$
declare
  v_c uuid := gen_random_uuid();
  v_s text;
begin
  set local session_replication_role = replica;
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid()), ('cust', v_c);
  insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
  select id, 'Cancel test', 'Cancel test', 'LWB1' from t_ids where k = 'branch';
  insert into auth.users (id) values (v_c);
  insert into public.profiles (id, full_name, loyalty_points) values (v_c, 'Test', 100);
  insert into public.coupons (code, type, value, usage_count) values ('PCTEST', 'fixed', 5, 3);
  set local session_replication_role = origin;

  -- ---- CASE 1 --------------------------------------------------------------
  foreach v_s in array array['received', 'preparing', 'ready', 'out_for_delivery'] loop
    perform pg_temp.mk('open_' || v_s, jsonb_build_object('status', v_s));
    perform pg_temp.eq('CASE 1 ' || v_s, pg_temp.say('open_' || v_s, 'Canceled', true), 'cancelled|cancelled');
  end loop;
  foreach v_s in array array['cancelled', 'void', 'voided'] loop
    perform pg_temp.mk('word_' || v_s);
    perform pg_temp.eq('CASE 1 ' || v_s, pg_temp.say('word_' || v_s, v_s), 'cancelled|cancelled');
  end loop;
  perform pg_temp.eq('CASE 1 twice', pg_temp.say('word_void', 'void'), 'cancelled|-');
  perform pg_temp.eq('CASE 1 stored', (select o.lazywait_status || '/' || o.payment_status::text
    from public.orders o join t_ids t on t.id = o.id where t.k = 'open_received'), 'canceled/pending');
  perform pg_temp.eq('CASE 1 audit', (select count(*)::text from public.order_status_audit a
    join t_ids t on t.id = a.order_id
   where a.new_status = 'cancelled' and a.source = 'automatic' and a.changed_by is null), '7');

  -- ---- CASE 2 --------------------------------------------------------------
  perform pg_temp.mk('card', '{"method":"online","pay":"paid","status":"preparing"}');
  perform pg_temp.eq('CASE 2a', pg_temp.say('card', 'canceled'), 'cancelled|cancelled');
  perform pg_temp.say('card', 'canceled');
  perform pg_temp.eq('CASE 2b', pg_temp.refunds('card'), 'order_cancelled/25.00/pending');
  perform pg_temp.mk('cash', '{"pay":"paid","status":"out_for_delivery"}');
  perform pg_temp.eq('CASE 2c', pg_temp.say('cash', 'canceled'), 'cancelled|cancelled');
  perform pg_temp.mk('unpaid', '{"method":"online"}');
  perform pg_temp.eq('CASE 2d', pg_temp.say('unpaid', 'canceled'), 'cancelled|cancelled');
  perform pg_temp.eq('CASE 2e', pg_temp.refunds('cash') || pg_temp.refunds('unpaid'), '--');

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.mk('points', '{"coupon":"PCTEST"}');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, t.type, t.points, 100, 't' from t_ids,
    (values ('redeem', -40), ('earn_pending', 25)) as t(type, points) where k = 'points';
  perform pg_temp.say('points', 'canceled');
  perform pg_temp.say('points', 'canceled');
  perform pg_temp.eq('CASE 3a', (select loyalty_points::text from public.profiles where id = v_c), '140');
  perform pg_temp.eq('CASE 3b', (select string_agg(points || '/' || balance_after || '/' || reason, ',')
    from public.loyalty_transactions where type = 'adjustment' and profile_id = v_c),
    '40/140/Cancelled order redemption refund: restored=40');
  perform pg_temp.eq('CASE 3c', (select usage_count::text from public.coupons where code = 'PCTEST'), '2');

  -- ---- CASE 4 --------------------------------------------------------------
  perform pg_temp.mk('done', '{"method":"online","pay":"paid","status":"delivered"}');
  perform pg_temp.eq('CASE 4a', pg_temp.say('done', 'canceled'), 'delivered|-');
  perform pg_temp.eq('CASE 4b', pg_temp.refunds('done'), '-');
  perform pg_temp.mk('other', '{"method":"online","pay":"paid"}');
  foreach v_s in array array['refunded', 'partially-refunded', 'cancel-requested'] loop
    perform pg_temp.eq('CASE 4 ' || v_s, pg_temp.say('other', v_s), 'received|-');
  end loop;

  -- ---- CASE 5 --------------------------------------------------------------
  perform pg_temp.mk('late', '{"age":"4 hours"}');
  perform pg_temp.eq('CASE 5', pg_temp.say('late', 'canceled'), 'cancelled|-');

  -- ---- CASE 6 --------------------------------------------------------------
  perform pg_temp.mk('gaveup', '{"gaveup":true,"coupon":"PCTEST"}');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, t.type, t.points, 140, t.reason from t_ids,
    (values ('redeem', -10, 't'), ('adjustment', 10, 'Order not placed redemption refund: restored=10'))
      as t(type, points, reason) where k = 'gaveup';
  perform pg_temp.eq('CASE 6a', pg_temp.say('gaveup', 'canceled'), 'cancelled|cancelled');
  perform pg_temp.eq('CASE 6b', (select loyalty_points::text from public.profiles where id = v_c), '140');
  perform pg_temp.eq('CASE 6c', (select usage_count::text from public.coupons where code = 'PCTEST'), '2');

  -- ---- CASE 7 --------------------------------------------------------------
  perform public.complete_paid_orders();
  perform pg_temp.eq('CASE 7a', (select status::text from public.orders o join t_ids t on t.id = o.id where t.k = 'cash'), 'cancelled');
  perform pg_temp.eq('CASE 7b', (select count(*)::text from public.pos_payment_checks_due() d
    join public.orders o on o.id = d.order_id where o.status = 'cancelled'), '0');

  raise notice 'pos_cancel_cancels_order_test: all 7 cases passed';
end $$;

rollback;
