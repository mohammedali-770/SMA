-- ============================================================================
-- A cash order paid in Lazywait becomes paid here (migration 20261220120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue, so
-- "sent" below means one row in it. Orders are inserted without triggers, and
-- already delivered: since 20261225120000 an open order is also due for its STATUS
-- (pos_order_status_test.sql), so only a delivered one shows the payment rules alone.
--   1. Only a waiting, synced, recent CASH order is ever due.
--   2. The timer: not before 30 minutes, every 30 minutes for 3 hours, then
--      every 3 hours, and never after 48 hours.
--   3. A claim stamps the order, so a second claim takes nothing; the limit
--      holds, and an order an event named goes first.
--   4. An order.paid event starts a check at once and one more later, not three;
--      an unknown, online, paid or cancelled reference contacts nobody.
--   5. Recording marks a cash order paid, once, and changes nothing else on it.
--   6. An online, cancelled or unsynced order is never recorded.
--   7. An order older than 3 hours is recorded without a customer message.
--   8. Not configured: nothing is sent.
--   9. No client role can call the functions or read the table.
-- ============================================================================
begin;

set local session_replication_role = replica;

create temp table t_ids (k text primary key, id uuid);

create function pg_temp.sent() returns bigint language sql as
  $$ select count(*) from net.http_request_queue $$;

create function pg_temp.mk(p_key text, p_age interval, p_patch jsonb default '{}') returns uuid
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, payment_method, payment_status,
     status, lazywait_sync_state, lazywait_ref, created_at)
  values
    (v_id, 'PP-' || p_key, (select id from t_ids where k = 'branch'), 'pickup', 10, 10,
     coalesce(p_patch ->> 'method', 'cash'),
     coalesce(p_patch ->> 'pay', 'pending')::public.payment_status,
     coalesce(p_patch ->> 'status', 'delivered')::public.order_status,
     coalesce(p_patch ->> 'sync', 'synced'),
     case when p_patch ? 'ref' then p_patch ->> 'ref' else 'ref-' || p_key || '-0000000000' end,
     now() - p_age);
  insert into t_ids values (p_key, v_id);
  return v_id;
end $$;

create function pg_temp.due() returns text language sql as $$
  select coalesce(string_agg(t.k, ',' order by t.k), '')
    from public.pos_payment_checks_due() d join t_ids t on t.id = d.order_id $$;

create function pg_temp.checked(p_key text, p_checked interval, p_requested interval default null)
returns void language sql as $$
  insert into public.pos_payment_checks (order_id, checked_at, requested_at)
  select id, now() - p_checked, now() - p_requested from t_ids where k = p_key
  on conflict (order_id) do update
    set checked_at = excluded.checked_at, requested_at = excluded.requested_at $$;

do $$
declare
  v_n    bigint;
  v_id   uuid;
  v_role text;
  v_sig  text;
  v_a    jsonb;
  v_b    jsonb;
  v_res  jsonb;
begin
  if not exists (select 1 from vault.secrets where name = 'lazywait_sync_project_url') then
    perform vault.create_secret('https://proj-ref.supabase.co', 'lazywait_sync_project_url', 'payment test');
  end if;
  delete from public.integration_settings where provider_type = 'lazywait';
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid());
  insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
  select id, 'Pay test', 'Pay test', 'LWB1' from t_ids where k = 'branch';

  -- ---- CASE 1 --------------------------------------------------------------
  perform pg_temp.mk('ok', '40 minutes');
  perform pg_temp.mk('online', '40 minutes', '{"method":"online"}');
  perform pg_temp.mk('paid', '40 minutes', '{"pay":"paid"}');
  perform pg_temp.mk('cancelled', '40 minutes', '{"status":"cancelled"}');
  perform pg_temp.mk('unsynced', '40 minutes', '{"sync":"pending"}');
  perform pg_temp.mk('noref', '40 minutes', '{"ref":null}');
  perform pg_temp.mk('delivered', '40 minutes', '{"status":"delivered"}');
  if pg_temp.due() <> 'delivered,ok' then raise exception 'CASE 1 FAILED: %', pg_temp.due(); end if;
  update public.branches set lazywait_branch_id = null;
  if pg_temp.due() <> '' then raise exception 'CASE 1 FAILED: no POS branch'; end if;
  update public.branches set lazywait_branch_id = 'LWB1';
  delete from public.orders;  delete from t_ids where k <> 'branch';

  -- ---- CASE 2 --------------------------------------------------------------
  perform pg_temp.mk('a_new', '29 minutes');
  perform pg_temp.mk('b_first', '31 minutes');
  perform pg_temp.mk('c_soon', '1 hour');      perform pg_temp.checked('c_soon', '29 minutes');
  perform pg_temp.mk('d_again', '1 hour');     perform pg_temp.checked('d_again', '31 minutes');
  perform pg_temp.mk('e_late', '5 hours');     perform pg_temp.checked('e_late', '2 hours');
  perform pg_temp.mk('f_later', '9 hours');    perform pg_temp.checked('f_later', '3 hours 1 minute');
  perform pg_temp.mk('g_never', '5 hours');
  perform pg_temp.mk('h_old', '49 hours');
  if pg_temp.due() <> 'b_first,d_again,f_later,g_never' then
    raise exception 'CASE 2 FAILED: %', pg_temp.due();
  end if;

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.checked('c_soon', '29 minutes', '1 minute');
  select order_id into v_id from public.claim_pos_payment_checks(1);
  if v_id is distinct from (select id from t_ids where k = 'c_soon') then
    raise exception 'CASE 3 FAILED: the event order did not go first';
  end if;
  select count(*) into v_n from public.claim_pos_payment_checks(2);
  if v_n <> 2 then raise exception 'CASE 3 FAILED: limit gave %', v_n; end if;
  select count(*) into v_n from public.claim_pos_payment_checks();
  if v_n <> 2 then raise exception 'CASE 3 FAILED: rest gave %', v_n; end if;
  select count(*) into v_n from public.claim_pos_payment_checks();
  if v_n <> 0 then raise exception 'CASE 3 FAILED: taken twice'; end if;
  delete from public.orders;  delete from public.pos_payment_checks;
  delete from t_ids where k <> 'branch';

  -- ---- CASE 8 --------------------------------------------------------------
  perform pg_temp.mk('due', '40 minutes');
  v_n := pg_temp.sent();
  if public.run_pos_payment_sync_if_due() then raise exception 'CASE 8 FAILED: no row'; end if;
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', false, '{"sync_trigger_secret":"ok"}');
  if public.run_pos_payment_sync_if_due() then raise exception 'CASE 8 FAILED: disabled'; end if;
  update public.integration_settings set enabled = true, secret_config = '{"sync_trigger_secret":" "}'
   where provider_type = 'lazywait';
  if public.run_pos_payment_sync_if_due() then raise exception 'CASE 8 FAILED: blank secret'; end if;
  if pg_temp.sent() <> v_n then raise exception 'CASE 8 FAILED: something was sent'; end if;
  update public.integration_settings set secret_config = '{"sync_trigger_secret":"ok"}'
   where provider_type = 'lazywait';
  if not public.run_pos_payment_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 8 FAILED: a due order did not start a run';
  end if;
  delete from public.orders;  delete from t_ids where k <> 'branch';
  if public.run_pos_payment_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 8 FAILED: sent with nothing due';
  end if;

  -- ---- CASE 4 --------------------------------------------------------------
  perform pg_temp.mk('ev', '2 minutes');
  perform pg_temp.mk('evonline', '2 minutes', '{"method":"online"}');
  perform pg_temp.mk('evpaid', '2 minutes', '{"pay":"paid"}');
  perform pg_temp.mk('evcancelled', '2 minutes', '{"status":"cancelled"}');
  v_n := pg_temp.sent();
  if public.request_pos_payment_check('ref-other-0000000000')
     or public.request_pos_payment_check(null)
     or public.request_pos_payment_check('ref-evonline-0000000000')
     or public.request_pos_payment_check('ref-evpaid-0000000000')
     or public.request_pos_payment_check('ref-evcancelled-0000000000')
     or pg_temp.sent() <> v_n
     or exists (select 1 from public.pos_payment_checks) then
    raise exception 'CASE 4 FAILED: someone else''s order';
  end if;
  if not public.request_pos_payment_check('ref-ev-0000000000') or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 4 FAILED: the event started nothing';
  end if;
  perform pg_temp.checked('ev', '5 seconds', '6 seconds');
  if pg_temp.due() <> '' then raise exception 'CASE 4 FAILED: repeated at once'; end if;
  perform pg_temp.checked('ev', '60 seconds', '61 seconds');
  if pg_temp.due() <> 'ev' then raise exception 'CASE 4 FAILED: not repeated'; end if;
  perform pg_temp.checked('ev', '60 seconds', '90 seconds');
  if pg_temp.due() <> '' then raise exception 'CASE 4 FAILED: repeated twice'; end if;

  -- ---- CASE 5 --------------------------------------------------------------
  select id into v_id from t_ids where k = 'ev';
  select to_jsonb(o) into v_a from public.orders o where id = v_id;
  v_res := public.record_pos_payment(v_id);
  select to_jsonb(o) into v_b from public.orders o where id = v_id;
  if v_res is distinct from '{"recorded":true,"notify":true}'::jsonb
     or v_b ->> 'payment_status' is distinct from 'paid' or v_b ->> 'paid_at' is null then
    raise exception 'CASE 5 FAILED: %', v_res;
  end if;
  if (v_a - 'payment_status' - 'paid_at' - 'updated_at')
     is distinct from (v_b - 'payment_status' - 'paid_at' - 'updated_at') then
    raise exception 'CASE 5 FAILED: another column moved';
  end if;
  if (select recorded_at from public.pos_payment_checks where order_id = v_id) is null then
    raise exception 'CASE 5 FAILED: not stamped';
  end if;
  if public.record_pos_payment(v_id) is distinct from '{"recorded":false,"notify":false}'::jsonb then
    raise exception 'CASE 5 FAILED: recorded twice';
  end if;

  -- ---- CASE 6 --------------------------------------------------------------
  perform pg_temp.mk('evunsynced', '2 minutes', '{"sync":"pending"}');
  for v_id in select id from t_ids where k in ('evonline', 'evcancelled', 'evunsynced') loop
    if (public.record_pos_payment(v_id) ->> 'recorded')::boolean
       or (select payment_status from public.orders where id = v_id) = 'paid' then
      raise exception 'CASE 6 FAILED';
    end if;
  end loop;

  -- ---- CASE 7 --------------------------------------------------------------
  v_id := pg_temp.mk('late', '4 hours');
  if public.record_pos_payment(v_id) is distinct from '{"recorded":true,"notify":false}'::jsonb then
    raise exception 'CASE 7 FAILED';
  end if;

  -- ---- CASE 9 --------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_sig in array array['public.pos_payment_checks_due()',
        'public.claim_pos_payment_checks(integer)', 'public.record_pos_payment(uuid)',
        'public.run_pos_payment_sync_if_due()', 'public.request_pos_payment_check(text)'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'CASE 9 FAILED: % %', v_role, v_sig;
      end if;
    end loop;
    if has_table_privilege(v_role, 'public.pos_payment_checks', 'select, insert, update, delete') then
      raise exception 'CASE 9 FAILED: % table', v_role;
    end if;
  end loop;

  raise notice 'pos_payment_status_test: all 9 cases passed';
end $$;

rollback;
