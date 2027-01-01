-- ============================================================================
-- An order's status follows Lazywait (migration 20261225120000).
--
-- HERMETIC: everything is rolled back. Orders are inserted without triggers and
-- moved WITH them, so the refund guard and the audit row are the real ones.
--   1. Each Lazywait word moves an order to its step, and names its message.
--   2. Never backwards, never twice; unknown and empty words move no further than
--      they should.
--   3. Cancelled, refunded, given-up, unsynced and unpaid online orders stay.
--   4. A payment at the branch completes a pickup order with ONE message; for a
--      delivery order it does not, and a waited-for step wins over the payment message.
--   5. Older than 3 hours: recorded, no message.
--   6. Points are added once, on delivered only.
--   7. The timer: a first look 20 seconds after the POS took the order, then every
--      30 minutes, then not at all (fewer_lazywait_checks_test.sql has the rest).
--   8. An event may name any waiting order of ours, and only those.
--   9. No client role can call it.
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
     payment_status, status, lazywait_sync_state, lazywait_ref, lazywait_status, refund_state,
     give_up_returned_at, created_at, synced_at)
  values
    (v_id, 'PS-' || p_key, (select id from t_ids where k = p_patch ->> 'customer'),
     (select id from t_ids where k = 'branch'),
     coalesce(p_patch ->> 'type', 'pickup')::public.order_type, 10, 10,
     coalesce(p_patch ->> 'method', 'cash'),
     coalesce(p_patch ->> 'pay', 'pending')::public.payment_status,
     coalesce(p_patch ->> 'status', 'received')::public.order_status,
     coalesce(p_patch ->> 'sync', 'synced'), 'ref-' || p_key || '-0000000000', 'new-order',
     coalesce(p_patch ->> 'refund', 'none'),
     case when p_patch ? 'gaveup' then now() end,
     now() - coalesce(p_patch ->> 'age', '5 minutes')::interval,
     now() - (p_patch ->> 'synced')::interval);
  insert into t_ids values (p_key, v_id);
  set local session_replication_role = origin;
  return v_id;
end $$;

-- status after the call | message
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

create function pg_temp.due() returns text language sql as $$
  select coalesce(string_agg(t.k, ',' order by t.k), '')
    from public.pos_payment_checks_due() d join t_ids t on t.id = d.order_id $$;

create function pg_temp.checked(p_key text, p_ago interval) returns void language sql as $$
  insert into public.pos_payment_checks (order_id, checked_at)
  select id, now() - p_ago from t_ids where k = p_key $$;

do $$
declare
  v_c    uuid := gen_random_uuid();
  v_role text;
  v_n    integer;
begin
  set local session_replication_role = replica;
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid()), ('cust', v_c);
  insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
  select id, 'Status test', 'Status test', 'LWB1' from t_ids where k = 'branch';
  insert into auth.users (id) values (v_c);
  insert into public.profiles (id, full_name, loyalty_points) values (v_c, 'Test', 100);
  set local session_replication_role = origin;

  -- ---- CASE 1 --------------------------------------------------------------
  perform pg_temp.mk('d', '{"type":"delivery"}');
  perform pg_temp.eq('CASE 1a', pg_temp.say('d', 'new-order'), 'preparing|preparing');
  perform pg_temp.eq('CASE 1b', pg_temp.say('d', 'Ready'), 'ready|ready');
  perform pg_temp.eq('CASE 1c', pg_temp.say('d', 'driver-pickup'), 'out_for_delivery|out_for_delivery');
  perform pg_temp.eq('CASE 1d', pg_temp.say('d', 'delivered'), 'delivered|delivered');
  perform pg_temp.mk('p');
  perform pg_temp.eq('CASE 1e', pg_temp.say('p', 'ready'), 'ready|ready');
  perform pg_temp.eq('CASE 1f', pg_temp.say('p', 'delivered'), 'delivered|delivered');
  perform pg_temp.mk('door', '{"type":"delivery","method":"online","pay":"paid"}');
  perform pg_temp.eq('CASE 1g', pg_temp.say('door', 'driver-at-door'), 'out_for_delivery|out_for_delivery');
  select count(*) into v_n from public.order_status_audit a join t_ids t on t.id = a.order_id
   where a.source = 'automatic' and a.changed_by is null;
  perform pg_temp.eq('CASE 1h', v_n::text, '7');
  perform pg_temp.eq('CASE 1i', (select lazywait_status from public.orders o join t_ids t on t.id = o.id where t.k = 'door'), 'driver-at-door');

  -- ---- CASE 2 --------------------------------------------------------------
  perform pg_temp.eq('CASE 2a', pg_temp.say('door', 'ready'), 'out_for_delivery|-');
  perform pg_temp.eq('CASE 2b', pg_temp.say('door', 'driver-at-door'), 'out_for_delivery|-');
  perform pg_temp.eq('CASE 2c', pg_temp.say('d', 'confirmed'), 'delivered|-');
  perform pg_temp.mk('odd');
  perform pg_temp.eq('CASE 2d', pg_temp.say('odd', null), 'received|-');
  perform pg_temp.eq('CASE 2e', pg_temp.say('odd', 'something-new'), 'preparing|preparing');
  perform pg_temp.eq('CASE 2f', pg_temp.say('odd', 'driver-pickup'), 'preparing|-');

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.mk('cancelled', '{"status":"cancelled"}');
  perform pg_temp.eq('CASE 3a', pg_temp.say('cancelled', 'delivered', true), 'cancelled|-');
  perform pg_temp.mk('poscancel');
  -- 'refunded' is not a cancellation. Cancellations: pos_cancel_cancels_order_test.sql.
  perform pg_temp.eq('CASE 3b', pg_temp.say('poscancel', 'refunded', true), 'received|-');
  perform pg_temp.eq('CASE 3c', (select payment_status::text || lazywait_status from public.orders o join t_ids t on t.id = o.id where t.k = 'poscancel'), 'pendingrefunded');
  perform pg_temp.mk('unsynced', '{"sync":"blocked"}');
  perform pg_temp.eq('CASE 3d', pg_temp.say('unsynced', 'ready'), 'received|-');
  perform pg_temp.mk('refund', '{"refund":"pending","method":"online","pay":"paid"}');
  perform pg_temp.eq('CASE 3e', pg_temp.say('refund', 'ready'), 'received|-');
  perform pg_temp.mk('gaveup', '{"gaveup":true}');
  perform pg_temp.eq('CASE 3f', pg_temp.say('gaveup', 'ready'), 'received|-');
  perform pg_temp.mk('online', '{"method":"online"}');
  perform pg_temp.eq('CASE 3g', pg_temp.say('online', 'delivered', true), 'received|-');
  perform pg_temp.eq('CASE 3h', (select payment_status::text from public.orders o join t_ids t on t.id = o.id where t.k = 'online'), 'pending');

  -- ---- CASE 4 --------------------------------------------------------------
  perform pg_temp.mk('till');
  perform pg_temp.eq('CASE 4a', pg_temp.say('till', 'confirmed', true), 'delivered|delivered');
  if not exists (select 1 from public.orders o join t_ids t on t.id = o.id
                  where t.k = 'till' and o.payment_status = 'paid' and o.paid_at is not null) then
    raise exception 'CASE 4 FAILED: not marked paid';
  end if;
  perform pg_temp.eq('CASE 4b', pg_temp.say('till', 'confirmed', true), 'delivered|-');
  perform pg_temp.mk('cod', '{"type":"delivery","status":"preparing"}');
  perform pg_temp.eq('CASE 4c', pg_temp.say('cod', 'driver-pickup', true), 'out_for_delivery|out_for_delivery');
  perform pg_temp.mk('codearly', '{"type":"delivery"}');
  perform pg_temp.eq('CASE 4g', pg_temp.say('codearly', 'confirmed', true), 'preparing|payment_received');
  perform pg_temp.mk('codone', '{"type":"delivery","status":"out_for_delivery"}');
  perform pg_temp.eq('CASE 4d', pg_temp.say('codone', 'delivered', true), 'delivered|delivered');
  perform pg_temp.mk('handed', '{"status":"delivered"}');
  perform pg_temp.eq('CASE 4e', pg_temp.say('handed', 'delivered', true), 'delivered|payment_received');
  perform pg_temp.mk('card', '{"method":"online","pay":"paid"}');
  perform pg_temp.eq('CASE 4f', pg_temp.say('card', 'confirmed', true), 'preparing|preparing');

  -- ---- CASE 5 --------------------------------------------------------------
  perform pg_temp.mk('late', '{"age":"4 hours"}');
  perform pg_temp.eq('CASE 5', pg_temp.say('late', 'confirmed', true), 'delivered|-');

  -- ---- CASE 6 --------------------------------------------------------------
  perform pg_temp.mk('points', '{"customer":"cust","type":"delivery"}');
  perform pg_temp.mk('earned', '{"customer":"cust","type":"delivery"}');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, 'earn_pending', 25, 100, 't' from t_ids where k in ('points', 'earned');
  insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason)
  select v_c, id, 'earn', 25, 100, 't' from t_ids where k = 'earned';
  perform pg_temp.say('points', 'ready');
  perform pg_temp.eq('CASE 6a', (select loyalty_points::text from public.profiles where id = v_c), '100');
  perform pg_temp.say('points', 'delivered');
  perform pg_temp.say('points', 'delivered');
  perform pg_temp.say('earned', 'delivered');
  perform pg_temp.eq('CASE 6b', (select loyalty_points::text from public.profiles where id = v_c), '125');
  perform pg_temp.eq('CASE 6c', (select string_agg(points || '/' || balance_after, ',') from public.loyalty_transactions
     where type = 'earn' and order_id = (select id from t_ids where k = 'points')), '25/125');

  -- ---- CASE 7 --------------------------------------------------------------
  delete from public.pos_payment_checks;
  delete from public.loyalty_transactions where profile_id = v_c;
  delete from public.orders;
  delete from t_ids where k not in ('branch', 'cust');
  perform pg_temp.mk('a_fresh', '{"age":"15 seconds"}');
  perform pg_temp.mk('b_first', '{"age":"25 seconds"}');
  perform pg_temp.mk('c_justsynced', '{"age":"9 minutes","synced":"15 seconds"}');
  perform pg_temp.mk('d_wait', '{"age":"1 hour"}');       perform pg_temp.checked('d_wait', '29 minutes');
  perform pg_temp.mk('e_again', '{"age":"1 hour"}');      perform pg_temp.checked('e_again', '31 minutes');
  perform pg_temp.mk('f_slow', '{"age":"2 hours"}');      perform pg_temp.checked('f_slow', '29 minutes');
  perform pg_temp.mk('g_slow', '{"age":"2 hours"}');      perform pg_temp.checked('g_slow', '31 minutes');
  perform pg_temp.mk('h_card', '{"method":"online","pay":"paid"}');
  perform pg_temp.mk('i_cardunpaid', '{"method":"online"}');
  perform pg_temp.mk('j_cardold', '{"method":"online","pay":"paid","age":"4 hours"}');
  perform pg_temp.mk('k_done', '{"status":"delivered","pay":"paid"}');
  perform pg_temp.mk('l_doneunpaid', '{"status":"delivered","age":"31 minutes"}');
  perform pg_temp.mk('m_doneunpaid', '{"status":"delivered","age":"10 minutes"}');
  perform pg_temp.mk('n_cancelled', '{"status":"cancelled"}');
  perform pg_temp.eq('CASE 7', pg_temp.due(), 'b_first,e_again,g_slow,h_card,l_doneunpaid');

  -- ---- CASE 8 --------------------------------------------------------------
  delete from public.pos_payment_checks;
  if not public.request_pos_payment_check('ref-a_fresh-0000000000')
     or not public.request_pos_payment_check('ref-h_card-0000000000')
     or not public.request_pos_payment_check('ref-m_doneunpaid-0000000000')
     or public.request_pos_payment_check('ref-k_done-0000000000')
     or public.request_pos_payment_check('ref-n_cancelled-0000000000')
     or public.request_pos_payment_check('ref-till-order-0000000000') then
    raise exception 'CASE 8 FAILED: the wrong orders were accepted';
  end if;
  if pg_temp.due() not like 'a_fresh,%m_doneunpaid%' then
    raise exception 'CASE 8 FAILED: an event did not make its order due: %', pg_temp.due();
  end if;

  -- ---- CASE 9 --------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.record_pos_order_state(uuid, text, boolean)', 'execute') then
      raise exception 'CASE 9 FAILED: % can execute it', v_role;
    end if;
  end loop;

  raise notice 'pos_order_status_test: all 9 cases passed';
end $$;

rollback;
