-- ============================================================================
-- Stuck orders that need nobody stop alarming, an administrator can mark one
-- handled by hand, and an order awaiting POS verification raises a warning
-- (migration 20261210120000_parked_order_exits.sql; audit item 12: F-X16-001,
-- F-X16-003, F-DELTA-03-004, F-DBM-12-002).
--
-- Orders are driven through the real functions with every trigger on:
-- place_customer_order, the worker's claim, gate and record_lazywait_sync,
-- admin_set_order_status, the customer Resend, the admin Retry, the watchdog and
-- the health summary. Each case raises 'CASE n FAILED: ...'.
--
--   CASE 1  the gate parks an order staff already moved to ready as
--           order_progressed: no R12 (cash) or R1 (paid) incident and not
--           stranded (all three were true before this file)
--   CASE 2  a cash order the POS refused is still R12 critical and stranded
--   CASE 3  admin_mark_pos_handled_manually refuses a non-admin, a missing note,
--           an order the customer can still resend, and an order still being
--           sent; then marks it once staff moved it on, audits the note (only in
--           admin_action_audit), and answers already_handled the second time.
--           The customer's state does not move
--   CASE 4  after the mark: the R12 incident resolves after two clean scans, the
--           order is not stranded, and neither Retry nor Resend can send it;
--           4b: the same for a dead letter, cash (R13) and paid (R7)
--   CASE 5  R19: confirmation_required 20 minutes is a warning; 10 minutes,
--           delivered and cancelled are not; the mark ends it
--   CASE 6  the health summary honours excluded_order_ids and survives a
--           malformed one
--   CASE 7  the grants
-- ============================================================================
begin;

create function pg_temp.as_nobody() returns void language sql as $$
  select set_config('test.auth_uid', '', true),
         set_config('test.is_admin', '', true),
         set_config('test.is_staff', '', true);
$$;

create temporary table t_fx (k text primary key, fx_id uuid);

-- An administrator (or, with p_admin false, a signed-in non-admin) call of the
-- new RPC: its jsonb answer, or {error, message}.
create function pg_temp.mark(p_order uuid, p_note text, p_admin boolean default true) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  perform set_config('test.auth_uid', (select fx_id from t_fx where k = 'admin')::text, true);
  perform set_config('test.is_admin', p_admin::text, true);
  perform set_config('test.is_staff', p_admin::text, true);
  discard plans;
  set local role authenticated;
  begin
    v := public.admin_mark_pos_handled_manually(p_order, p_note);
  exception when others then
    v := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  perform pg_temp.as_nobody();
  return v;
end $$;

create function pg_temp.admin_status(p_order uuid, p_status text) returns text
language plpgsql as $$
declare s text := 'OK';
begin
  perform set_config('test.auth_uid', (select fx_id from t_fx where k = 'admin')::text, true);
  perform set_config('test.is_admin', 'true', true);
  perform set_config('test.is_staff', 'true', true);
  discard plans;
  set local role authenticated;
  begin
    perform public.admin_set_order_status(p_order, p_status::public.order_status);
  exception when others then
    s := sqlstate || ' ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.as_nobody();
  return s;
end $$;

create function pg_temp.admin_retry(p_order uuid) returns text
language plpgsql as $$
declare s text; o public.orders;
begin
  perform set_config('test.auth_uid', (select fx_id from t_fx where k = 'admin')::text, true);
  perform set_config('test.is_admin', 'true', true);
  perform set_config('test.is_staff', 'true', true);
  discard plans;
  set local role authenticated;
  begin
    o := public.requeue_lazywait_order(p_order);
    s := 'OK ' || o.lazywait_sync_state;
  exception when others then
    s := sqlstate || ' ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.as_nobody();
  return s;
end $$;

create function pg_temp.resend_as(p_uid uuid, p_order uuid) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  perform set_config('test.auth_uid', p_uid::text, true);
  perform set_config('test.is_staff', 'false', true);
  perform set_config('test.is_admin', 'false', true);
  discard plans;
  set local role authenticated;
  begin
    v := public.request_customer_pos_resend(p_order);
  exception when others then
    v := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  perform pg_temp.as_nobody();
  return v;
end $$;

-- A customer, phone-verified the way a WhatsApp sign-in makes one. The number
-- is invented and on scripts/test-phone-allowlist.json.
create function pg_temp.new_customer() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, phone, phone_confirmed_at) values (v, '+966500000001', now());
  return v;
end $$;

create function pg_temp.place_cash(p_uid uuid) returns uuid
language plpgsql as $$
declare v jsonb;
begin
  perform set_config('test.auth_uid', p_uid::text, true);
  perform set_config('test.is_staff', 'false', true);
  perform set_config('test.is_admin', 'false', true);
  discard plans;
  set local role authenticated;
  v := public.place_customer_order(
    (select fx_id from t_fx where k = 'branch'), 'pickup',
    jsonb_build_array(jsonb_build_object('product_id', (select fx_id from t_fx where k = 'prod'), 'quantity', 1)),
    null, null, null, 0, gen_random_uuid(), 'cash');
  reset role;
  perform pg_temp.as_nobody();
  return (v ->> 'id')::uuid;
end $$;

-- A paid card order, the shape insert_order_from_snapshot leaves, with its
-- paid payment record. Every trigger fires.
create function pg_temp.place_paid(p_uid uuid) returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into public.orders (id, customer_id, branch_id, order_type, subtotal, total,
                             payment_method, payment_status, payment_provider, paid_at)
  values (v, p_uid, (select fx_id from t_fx where k = 'branch'), 'pickup', 40, 40,
          'online', 'paid', 'moyasar', now());
  insert into public.payment_records (order_id, provider, provider_ref, status, amount, currency, mode, confirmed_at)
  values (v, 'moyasar', 'pay_' || left(replace(v::text, '-', ''), 12), 'paid', 40, 'SAR', 'test', now());
  return v;
end $$;

-- One worker attempt: claim, gate, then what lazywait-sync records.
--   'refused_4xx'  a terminal 4xx: blocked
--   'ambiguous'    a lost reply after the send: confirmation_required
-- Returns 'not_claimed', 'gate:<answer>' or the outcome.
create function pg_temp.attempt(p uuid, p_outcome text) returns text
language plpgsql as $$
declare r public.orders; g text;
begin
  select * into r from public.claim_lazywait_sync_one(p);
  if r.id is null then return 'not_claimed'; end if;
  g := public.begin_lazywait_create_attempt(p, gen_random_uuid()::text);
  if g <> 'ready_to_send' then return 'gate:' || g; end if;
  if p_outcome = 'refused_4xx' then
    perform public.record_lazywait_sync(p, jsonb_build_object(
      'lazywait_sync_state', 'blocked', 'sync_blocked_reason', 'client_error_422',
      'sync_attempt_count', r.sync_attempt_count + 1, 'first_pos_sync_failure_at', now()::text,
      'sync_last_error', 'client_error_422'),
      'failed', 'push', null, null, 'client_error_422', 'pos_failed');
  else
    perform public.record_lazywait_sync(p, jsonb_build_object(
      'lazywait_sync_state', 'confirmation_required', 'sync_attempt_count', r.sync_attempt_count + 1,
      'first_pos_sync_failure_at', now()::text, 'pos_confirmation_reason', 'ambiguous_response',
      'sync_last_error', 'timeout'),
      'failed', 'push', null, null, 'timeout', 'pos_confirmation_required');
  end if;
  return p_outcome;
end $$;

-- Age an order past every threshold the rules use.
create function pg_temp.age(p uuid, p_minutes int) returns void language sql as $$
  update public.orders
     set created_at = now() - make_interval(mins => p_minutes),
         paid_at = case when paid_at is null then null else now() - make_interval(mins => p_minutes) end,
         first_pos_sync_failure_at = case when first_pos_sync_failure_at is null then null
                                          else now() - make_interval(mins => p_minutes) end
   where id = p;
$$;

create function pg_temp.scan() returns void language plpgsql as $$
declare v bigint; s text;
begin
  v := public.order_integrity_watchdog();
  select status into s from public.order_integrity_runs where id = v;
  if s is distinct from 'success' then raise exception 'setup: the watchdog run was %', s; end if;
end $$;

create function pg_temp.stranded() returns integer language sql as $$
  select (public.order_integrity_health_summary() ->> 'stranded_order_count')::integer;
$$;

create function pg_temp.cstate(p uuid) returns text language sql as $$
  select public.customer_order_state(o.order_type::text, o.payment_method, o.payment_status::text,
           o.lazywait_sync_state, o.lazywait_ref, o.sync_blocked_reason, o.sync_next_attempt_at,
           o.pos_create_attempted_at, o.pos_customer_retry_count, o.refund_state)
    from public.orders o where o.id = p;
$$;

do $$
declare
  v_branch uuid := gen_random_uuid();
  v_cat    uuid := gen_random_uuid();
  v_prod   uuid := gen_random_uuid();
  v_admin  uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.branches (id, name_en, name_ar, is_active) values (v_branch, 'Parked', 'Parked', true);
  insert into public.categories (id, name_en, name_ar, sort_order) values (v_cat, 'C', 'C', 1);
  insert into public.products (id, category_id, name_en, name_ar, price, is_active, sort_order)
    values (v_prod, v_cat, 'P', 'P', 25, true, 1);
  set local session_replication_role = origin;
  insert into auth.users (id) values (v_admin);
  insert into public.profiles (id) values (v_admin) on conflict do nothing;
  update public.profiles set role = 'admin' where id = v_admin;
  insert into t_fx values ('branch', v_branch), ('prod', v_prod), ('admin', v_admin),
                          ('customer', pg_temp.new_customer());
end $$;
grant select on t_fx to authenticated;

update public.app_settings
   set cash_payment_enabled = true, default_payment_method = 'cash'
 where id = true;

do $$ begin perform pg_advisory_xact_lock(748291035); end $$;

-- CASE 1
do $$
declare v_c uuid := (select fx_id from t_fx where k = 'customer'); v_o uuid; v_before int; o public.orders;
        v_kind text;
begin
  -- Once for a cash order (R12) and once for a paid one (R1).
  foreach v_kind in array array['cash', 'paid'] loop
    v_before := pg_temp.stranded();
    v_o := case v_kind when 'cash' then pg_temp.place_cash(v_c) else pg_temp.place_paid(v_c) end;
    -- The branch makes it by hand before the worker sends it.
    if pg_temp.admin_status(v_o, 'preparing') <> 'OK' or pg_temp.admin_status(v_o, 'ready') <> 'OK' then
      raise exception 'CASE 1 FAILED: setup, staff could not move the % order on', v_kind;
    end if;
    if pg_temp.attempt(v_o, 'refused_4xx') <> 'gate:order_progressed' then
      raise exception 'CASE 1 FAILED: setup, the gate did not park the % order as order_progressed', v_kind;
    end if;
    perform pg_temp.age(v_o, 60);
    select * into o from public.orders where id = v_o;
    if o.lazywait_sync_state <> 'blocked' or o.sync_blocked_reason <> 'order_progressed' then
      raise exception 'CASE 1 FAILED: setup, the % order is %/%', v_kind, o.lazywait_sync_state, o.sync_blocked_reason;
    end if;
    perform pg_temp.scan();
    if exists (select 1 from public.order_integrity_incidents where order_id = v_o) then
      raise exception 'CASE 1 FAILED: a % order the branch already had opened an incident', v_kind;
    end if;
    if pg_temp.stranded() <> v_before then
      raise exception 'CASE 1 FAILED: a % order the branch already had counts as stranded', v_kind;
    end if;
  end loop;
  raise notice 'CASE 1 ok: order_progressed needs nobody, cash or paid';
end $$;

-- CASE 2
do $$
declare v_c uuid := (select fx_id from t_fx where k = 'customer'); v_o uuid; v_before int;
begin
  v_before := pg_temp.stranded();
  v_o := pg_temp.place_cash(v_c);
  if pg_temp.attempt(v_o, 'refused_4xx') <> 'refused_4xx' then
    raise exception 'CASE 2 FAILED: setup, the attempt did not run';
  end if;
  perform pg_temp.age(v_o, 60);
  perform pg_temp.scan();
  if not exists (select 1 from public.order_integrity_incidents
                  where fingerprint = 'UNPAID_ORDER_NOT_SYNCED:' || v_o and severity = 'critical' and status = 'open') then
    raise exception 'CASE 2 FAILED: a refused cash order raised no R12';
  end if;
  if pg_temp.stranded() <> v_before + 1 then
    raise exception 'CASE 2 FAILED: a refused cash order is not stranded';
  end if;
  insert into t_fx values ('refused', v_o);
  raise notice 'CASE 2 ok: a refused order still alarms';
end $$;

-- CASE 3
do $$
declare
  v_o uuid := (select fx_id from t_fx where k = 'refused');
  v_c uuid := (select fx_id from t_fx where k = 'customer');
  v_p uuid;
  r jsonb; v_cs text; a public.admin_action_audit;
begin
  r := pg_temp.mark(v_o, 'Entered by hand in the POS', false);
  if r ->> 'error' is distinct from '42501' then raise exception 'CASE 3 FAILED: a non-admin got %', r; end if;
  r := pg_temp.mark(v_o, '  ');
  if r ->> 'error' is distinct from '22023' then raise exception 'CASE 3 FAILED: an empty note got %', r; end if;
  r := pg_temp.mark(v_o, repeat('x', 501));
  if r ->> 'error' is distinct from '22023' then raise exception 'CASE 3 FAILED: a 501-character note got %', r; end if;
  r := pg_temp.mark(v_o, 'Entered by hand in the POS');
  if r ->> 'message' not like 'still_resendable:%' then
    raise exception 'CASE 3 FAILED: an order the customer can still resend got %', r;
  end if;
  v_p := pg_temp.place_cash(v_c);
  r := pg_temp.mark(v_p, 'Entered by hand in the POS');
  if r ->> 'message' not like 'not_stuck:%' then
    raise exception 'CASE 3 FAILED: an order still being sent got %', r;
  end if;
  if (select sync_blocked_reason from public.orders where id = v_o) <> 'client_error_422' then
    raise exception 'CASE 3 FAILED: a refused mark changed the order';
  end if;

  if pg_temp.admin_status(v_o, 'preparing') <> 'OK' then
    raise exception 'CASE 3 FAILED: setup, staff could not move the order on';
  end if;
  v_cs := pg_temp.cstate(v_o);
  r := pg_temp.mark(v_o, '  Entered by hand in the POS  ');
  if r ->> 'outcome' is distinct from 'handled' then raise exception 'CASE 3 FAILED: the mark answered %', r; end if;
  if (select sync_blocked_reason || '/' || lazywait_sync_state || '/' || status
        from public.orders where id = v_o) <> 'handled_manually/blocked/preparing' then
    raise exception 'CASE 3 FAILED: the mark moved more than the reason';
  end if;
  if pg_temp.cstate(v_o) is distinct from v_cs then
    raise exception 'CASE 3 FAILED: the customer state moved from % to %', v_cs, pg_temp.cstate(v_o);
  end if;
  select * into a from public.admin_action_audit
   where action = 'pos_handled_manually' and target_id = v_o::text;
  if a.id is null or a.actor is distinct from (select fx_id from t_fx where k = 'admin')
     or a.actor_role is distinct from 'admin' or a.detail ->> 'note' is distinct from 'Entered by hand in the POS'
     or a.detail ->> 'previous_reason' is distinct from 'client_error_422' then
    raise exception 'CASE 3 FAILED: the audit row is %', to_jsonb(a);
  end if;
  if not exists (select 1 from public.integration_sync_logs where order_id = v_o and error = 'handled_manually')
     or exists (select 1 from public.integration_sync_logs
                 where order_id = v_o and (coalesce(request::text, '') || coalesce(error, '')) like '%Entered by hand%') then
    raise exception 'CASE 3 FAILED: the sync log is missing, or carries the note';
  end if;
  r := pg_temp.mark(v_o, 'again');
  if r ->> 'outcome' is distinct from 'already_handled'
     or (select count(*) from public.admin_action_audit where action = 'pos_handled_manually' and target_id = v_o::text) <> 1 then
    raise exception 'CASE 3 FAILED: a second mark answered % or audited twice', r;
  end if;
  raise notice 'CASE 3 ok: the mark is guarded, audited and changes only the reason';
end $$;

-- CASE 4
do $$
declare
  v_o uuid := (select fx_id from t_fx where k = 'refused');
  v_c uuid := (select fx_id from t_fx where k = 'customer');
  v_before int := pg_temp.stranded();
  s text; r jsonb;
begin
  -- v_before already excludes it: the mark took it out.
  perform pg_temp.scan();
  perform pg_temp.scan();
  if not exists (select 1 from public.order_integrity_incidents
                  where fingerprint = 'UNPAID_ORDER_NOT_SYNCED:' || v_o and status = 'resolved') then
    raise exception 'CASE 4 FAILED: the R12 incident did not resolve after two clean scans';
  end if;
  if exists (select 1 from public.orders o
              where o.id = v_o and o.status <> 'cancelled'
                and o.lazywait_sync_state in ('blocked','dead_letter')
                and coalesce(o.sync_blocked_reason,'') not in ('delivery_schema_unconfirmed','order_progressed','handled_manually')) then
    raise exception 'CASE 4 FAILED: setup, the order is not marked';
  end if;
  update public.orders set sync_blocked_reason = 'client_error_422' where id = v_o;
  if pg_temp.stranded() <> v_before + 1 then
    raise exception 'CASE 4 FAILED: the stranded count did not depend on the mark';
  end if;
  update public.orders set sync_blocked_reason = 'handled_manually' where id = v_o;
  s := pg_temp.admin_retry(v_o);
  if s not like 'P0001 not_retryable:%' then raise exception 'CASE 4 FAILED: the admin Retry answered %', s; end if;
  r := pg_temp.resend_as(v_c, v_o);
  if r ->> 'outcome' is distinct from 'unavailable' then raise exception 'CASE 4 FAILED: the Resend answered %', r; end if;
  if (select lazywait_sync_state from public.orders where id = v_o) <> 'blocked' then
    raise exception 'CASE 4 FAILED: a handled order was sent again';
  end if;
  raise notice 'CASE 4 ok: a handled order stops alarming and cannot be sent again';
end $$;

-- CASE 4b: a dead-lettered order, cash (R13) and paid (R7), ends at the mark.
do $$
declare v_c uuid := pg_temp.new_customer(); v_o uuid; v_kind text; v_rule text; r jsonb;
begin
  foreach v_kind in array array['cash', 'paid'] loop
    v_o := case v_kind when 'cash' then pg_temp.place_cash(v_c) else pg_temp.place_paid(v_c) end;
    v_rule := case v_kind when 'cash' then 'UNPAID_ORDER_DEAD_LETTER' else 'PAID_ORDER_DEAD_LETTER' end;
    if pg_temp.attempt(v_o, 'refused_4xx') <> 'refused_4xx' then raise exception 'CASE 4b FAILED: setup'; end if;
    -- The deadline sweep's terminal shape.
    update public.orders set lazywait_sync_state = 'dead_letter', sync_blocked_reason = null where id = v_o;
    perform pg_temp.age(v_o, 60);
    perform pg_temp.scan();
    if not exists (select 1 from public.order_integrity_incidents
                    where fingerprint = v_rule || ':' || v_o and status = 'open') then
      raise exception 'CASE 4b FAILED: setup, a % dead letter raised no %', v_kind, v_rule;
    end if;
    if pg_temp.admin_status(v_o, 'preparing') <> 'OK' then raise exception 'CASE 4b FAILED: setup, status'; end if;
    r := pg_temp.mark(v_o, 'Made by hand, customer collected');
    if r ->> 'outcome' is distinct from 'handled' then raise exception 'CASE 4b FAILED: the mark answered %', r; end if;
    perform pg_temp.scan();
    perform pg_temp.scan();
    if not exists (select 1 from public.order_integrity_incidents
                    where fingerprint = v_rule || ':' || v_o and status = 'resolved') then
      raise exception 'CASE 4b FAILED: the % incident did not resolve after the mark', v_rule;
    end if;
  end loop;
  raise notice 'CASE 4b ok: a handled dead letter stops alarming, cash and paid';
end $$;

-- CASE 5
do $$
declare
  v_c uuid := pg_temp.new_customer();   -- a fresh customer: the in-progress cap is 5
  v20 uuid; v10 uuid; vdel uuid; vcan uuid; i public.order_integrity_incidents; r jsonb;
begin
  v20 := pg_temp.place_cash(v_c); v10 := pg_temp.place_cash(v_c);
  vdel := pg_temp.place_cash(v_c); vcan := pg_temp.place_cash(v_c);
  if pg_temp.attempt(v20, 'ambiguous') <> 'ambiguous' or pg_temp.attempt(v10, 'ambiguous') <> 'ambiguous'
     or pg_temp.attempt(vdel, 'ambiguous') <> 'ambiguous' or pg_temp.attempt(vcan, 'ambiguous') <> 'ambiguous' then
    raise exception 'CASE 5 FAILED: setup, an attempt did not run';
  end if;
  if (select count(*) from public.orders where id in (v20, v10, vdel, vcan)
        and lazywait_sync_state = 'confirmation_required') <> 4 then
    raise exception 'CASE 5 FAILED: setup, not every order awaits verification';
  end if;
  perform pg_temp.age(v20, 20); perform pg_temp.age(v10, 10);
  perform pg_temp.age(vdel, 60); perform pg_temp.age(vcan, 60);
  if pg_temp.admin_status(vdel, 'preparing') <> 'OK' or pg_temp.admin_status(vdel, 'ready') <> 'OK'
     or pg_temp.admin_status(vdel, 'delivered') <> 'OK' or pg_temp.admin_status(vcan, 'cancelled') <> 'OK' then
    raise exception 'CASE 5 FAILED: setup, staff could not move the orders';
  end if;
  perform pg_temp.scan();
  select * into i from public.order_integrity_incidents where fingerprint = 'POS_CONFIRMATION_REQUIRED:' || v20;
  if i.id is null or i.severity <> 'warning' or i.status <> 'open' or i.rule_code <> 'POS_CONFIRMATION_REQUIRED'
     or (i.safe_details ->> 'waiting_minutes')::int <> 20 or i.safe_details ->> 'confirmation_reason' <> 'ambiguous_response' then
    raise exception 'CASE 5 FAILED: 20 minutes awaiting verification raised %', to_jsonb(i);
  end if;
  if exists (select 1 from public.order_integrity_incidents where order_id in (v10, vdel, vcan)) then
    raise exception 'CASE 5 FAILED: 10 minutes, a delivered or a cancelled order raised an incident';
  end if;
  -- Awaiting verification at Received is markable: nobody can resend it.
  r := pg_temp.mark(v20, 'Checked: the ticket is in the POS');
  if r ->> 'outcome' is distinct from 'handled' then raise exception 'CASE 5 FAILED: the mark answered %', r; end if;
  perform pg_temp.scan();
  if not exists (select 1 from public.order_integrity_incidents where id = i.id and consecutive_clean_count = 1) then
    raise exception 'CASE 5 FAILED: a handled order was detected again';
  end if;
  raise notice 'CASE 5 ok: R19 warns at 15 minutes and the mark ends it';
end $$;

-- CASE 6
do $$
declare v_c uuid := pg_temp.new_customer(); v_o uuid; v_before int; v jsonb;
begin
  v_o := pg_temp.place_cash(v_c);
  if pg_temp.attempt(v_o, 'refused_4xx') <> 'refused_4xx' then raise exception 'CASE 6 FAILED: setup'; end if;
  v_before := pg_temp.stranded();
  update public.order_integrity_config
     set value = jsonb_build_array(jsonb_build_object('order_id', v_o, 'until', now() + interval '1 day'))
   where key = 'excluded_order_ids';
  if pg_temp.stranded() <> v_before - 1 then raise exception 'CASE 6 FAILED: an excluded order is still stranded'; end if;
  update public.order_integrity_config
     set value = jsonb_build_array(jsonb_build_object('order_id', v_o, 'until', now() - interval '1 minute'))
   where key = 'excluded_order_ids';
  if pg_temp.stranded() <> v_before then raise exception 'CASE 6 FAILED: an expired exclusion still applies'; end if;
  update public.order_integrity_config set value = '{"not":"an array"}'::jsonb where key = 'excluded_order_ids';
  v := public.order_integrity_health_summary();
  if (v ->> 'stranded_order_count')::int <> v_before then
    raise exception 'CASE 6 FAILED: a malformed exclusion list changed the count';
  end if;
  update public.order_integrity_config
     set value = jsonb_build_array(jsonb_build_object('order_id', 'not-a-uuid', 'until', now() + interval '1 day'))
   where key = 'excluded_order_ids';
  v := public.order_integrity_health_summary();
  if (v ->> 'stranded_order_count')::int <> v_before then
    raise exception 'CASE 6 FAILED: a malformed entry changed the count';
  end if;
  update public.order_integrity_config set value = '[]'::jsonb where key = 'excluded_order_ids';
  raise notice 'CASE 6 ok: exclusions are honoured, and a malformed list excludes nothing';
end $$;

-- CASE 7
do $$
begin
  if has_function_privilege('anon', 'public.admin_mark_pos_handled_manually(uuid, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_mark_pos_handled_manually(uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'public.order_integrity_health_summary()', 'execute')
     or has_function_privilege('authenticated', 'public.order_integrity_watchdog()', 'execute') then
    raise exception 'CASE 7 FAILED: the grants are wrong';
  end if;
  raise notice 'CASE 7 ok: grants';
end $$;

rollback;
