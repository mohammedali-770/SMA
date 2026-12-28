-- ============================================================================
-- A paid order completes itself, pickup 45 minutes after payment and delivery 90
-- (20261221120000).
--
-- HERMETIC: everything is rolled back. Orders are inserted without triggers and
-- completed WITH them, so the refund guard and the audit row are the real ones.
--   1. Only a paid, synced, open order past its time moves (pickup 45 minutes,
--      delivery 90): cash and online, from any open status.
--   2. The move is audited as automatic, asks for no push, and a second run
--      moves nothing.
--   3. Pending points are added once, with the balance; an order that already
--      earned is not credited again.
--   4. One order that cannot move does not hold back the others.
--   5. No client role can call it.
-- ============================================================================
begin;

create temp table t_ids (k text primary key, id uuid);

create function pg_temp.mk(p_key text, p_paid interval, p_patch jsonb default '{}') returns uuid
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.orders
    (id, order_number, customer_id, branch_id, order_type, subtotal, total, payment_method,
     payment_status, paid_at, status, lazywait_sync_state, lazywait_ref, refund_state,
     give_up_returned_at, created_at)
  values
    (v_id, 'CP-' || p_key, (select id from t_ids where k = p_patch ->> 'customer'),
     (select id from t_ids where k = 'branch'),
     coalesce(p_patch ->> 'type', 'pickup')::public.order_type, 10, 10,
     coalesce(p_patch ->> 'method', 'cash'),
     coalesce(p_patch ->> 'pay', 'paid')::public.payment_status, now() - p_paid,
     coalesce(p_patch ->> 'status', 'received')::public.order_status,
     coalesce(p_patch ->> 'sync', 'synced'), 'ref-' || p_key || '-0000000000',
     coalesce(p_patch ->> 'refund', 'none'),
     case when p_patch ? 'gaveup' then now() end, now() - interval '3 hours');
  insert into t_ids values (p_key, v_id);
  set local session_replication_role = origin;
  return v_id;
end $$;

create function pg_temp.done() returns text language sql as $$
  select coalesce(string_agg(t.k, ',' order by t.k), '')
    from t_ids t join public.orders o on o.id = t.id where o.status = 'delivered' $$;

do $$
declare
  v_n    integer;
  v_logs bigint;
  v_role text;
  v_c    uuid := gen_random_uuid();
  v_row  record;
begin
  set local session_replication_role = replica;
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid()), ('cust', v_c);
  insert into public.branches (id, name_en, name_ar)
  select id, 'Complete test', 'Complete test' from t_ids where k = 'branch';
  insert into auth.users (id) values (v_c);
  insert into public.profiles (id, full_name, loyalty_points) values (v_c, 'Test', 100);
  set local session_replication_role = origin;

  -- ---- CASE 1 --------------------------------------------------------------
  perform pg_temp.mk('a_cash', '46 minutes');
  perform pg_temp.mk('b_online', '46 minutes', '{"method":"online"}');
  perform pg_temp.mk('c_delivery', '91 minutes', '{"type":"delivery","status":"out_for_delivery"}');
  perform pg_temp.mk('d_ready', '46 minutes', '{"status":"ready"}');
  perform pg_temp.mk('n_early', '44 minutes');
  perform pg_temp.mk('n_driven', '89 minutes', '{"type":"delivery","method":"online"}');
  perform pg_temp.mk('n_unpaid', '5 hours', '{"pay":"pending"}');
  perform pg_temp.mk('n_cancelled', '5 hours', '{"status":"cancelled"}');
  perform pg_temp.mk('n_unsynced', '5 hours', '{"sync":"blocked"}');
  perform pg_temp.mk('n_refund', '5 hours', '{"refund":"failed"}');
  perform pg_temp.mk('n_gaveup', '5 hours', '{"gaveup":true}');
  select count(*) into v_logs from public.notification_log;
  v_n := public.complete_paid_orders();
  if v_n <> 4 or pg_temp.done() <> 'a_cash,b_online,c_delivery,d_ready' then
    raise exception 'CASE 1 FAILED: % moved: %', v_n, pg_temp.done();
  end if;
  if (select status from public.orders where id = (select id from t_ids where k = 'n_cancelled')) <> 'cancelled' then
    raise exception 'CASE 1 FAILED: a cancelled order moved';
  end if;

  -- ---- CASE 2 --------------------------------------------------------------
  select count(*) as n, count(*) filter (where a.source = 'automatic' and a.changed_by is null
                                           and a.new_status = 'delivered') as good into v_row
    from public.order_status_audit a join t_ids t on t.id = a.order_id;
  if v_row.n <> 4 or v_row.good <> 4 then
    raise exception 'CASE 2 FAILED: audit rows % / %', v_row.n, v_row.good;
  end if;
  if (select count(*) from public.notification_log) <> v_logs then
    raise exception 'CASE 2 FAILED: a push was recorded';
  end if;
  if public.complete_paid_orders() <> 0 then raise exception 'CASE 2 FAILED: a second run moved orders'; end if;

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.mk('p_points', '2 hours', '{"customer":"cust"}');
  perform pg_temp.mk('q_earned', '2 hours', '{"customer":"cust"}');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, 'earn_pending', 25, 100, 't' from t_ids where k in ('p_points', 'q_earned');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, 'earn', 25, 100, 't' from t_ids where k = 'q_earned';
  if public.complete_paid_orders() <> 2 then raise exception 'CASE 3 FAILED: not both moved'; end if;
  if (select loyalty_points from public.profiles where id = v_c) <> 125 then
    raise exception 'CASE 3 FAILED: balance %', (select loyalty_points from public.profiles where id = v_c);
  end if;
  select count(*) as n, max(points) as pts, max(balance_after) as bal into v_row
    from public.loyalty_transactions
   where type = 'earn' and order_id = (select id from t_ids where k = 'p_points');
  if v_row.n <> 1 or v_row.pts <> 25 or v_row.bal <> 125 then
    raise exception 'CASE 3 FAILED: ledger %', v_row;
  end if;

  -- ---- CASE 4 --------------------------------------------------------------
  perform pg_temp.mk('x_stuck', '3 hours', '{"customer":"cust"}');
  perform pg_temp.mk('y_fine', '2 hours');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, 'earn_pending', 7, 125, 't' from t_ids where k = 'x_stuck';
  create function pg_temp.refuse() returns trigger language plpgsql as
    $f$ begin if new.order_number = 'CP-x_stuck' then raise exception 'no'; end if; return new; end $f$;
  create trigger zz_refuse before update on public.orders
    for each row execute function pg_temp.refuse();
  if public.complete_paid_orders() <> 1 or pg_temp.done() not like '%y_fine%'
     or pg_temp.done() like '%x_stuck%' then
    raise exception 'CASE 4 FAILED: %', pg_temp.done();
  end if;
  if (select loyalty_points from public.profiles where id = v_c) <> 125 then
    raise exception 'CASE 4 FAILED: points were added to an order that did not move';
  end if;

  -- ---- CASE 5 --------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.complete_paid_orders()', 'execute') then
      raise exception 'CASE 5 FAILED: % can execute it', v_role;
    end if;
  end loop;

  raise notice 'complete_paid_orders_test: all 5 cases passed';
end $$;

rollback;
