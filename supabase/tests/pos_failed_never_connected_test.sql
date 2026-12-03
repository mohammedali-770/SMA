-- ============================================================================
-- A POS send that provably never reached the branch tells the customer so
-- (migration 20261207120000, audit item 6, F-DELTA-09-001).
--
-- The audit's own reproduction, end to end through the real functions with
-- every trigger on: a cash pickup order placed by the customer, claimed by the
-- worker, gated, then recorded the way lazywait-sync records a connection that
-- never opened (`safe_retry`, reason `connect_failed`: state `failed`, a
-- scheduled retry, event `pos_retrying`).
--
--   CASE 1  the database leaves it manual-resend only: `failed`, no schedule,
--           no phase marker, and the event rewritten to `pos_failed`.
--   CASE 2  that `pos_failed` event is CLAIMED for sending. It was
--           `superseded` before 20261207120000, so nothing was sent.
--   CASE 3  the deadline sweep dead-letters the order and the customer is not
--           told twice: still one `pos_failed` row, not superseded.
--   CASE 4  the customer's Resend still takes it back to `pending`, and a
--           pos_failed event no longer matches an order that is being sent.
--   CASE 5  a `failed` order that still has a schedule is told "retrying",
--           never "failed".
--   CASE 6  nothing else widened: a failed order with a POS reference does not
--           match `pos_failed`; blocked and dead_letter still do.
--
-- Everything is rolled back. Each case raises 'CASE n FAILED: ...'.
-- ============================================================================
begin;

create function pg_temp.as_nobody() returns void language sql as $$
  select set_config('test.auth_uid', '', true),
         set_config('test.is_admin', '', true),
         set_config('test.is_staff', '', true);
$$;

create temporary table t_fx (k text primary key, fx_id uuid);

do $$
declare
  v_branch uuid := gen_random_uuid();
  v_cat    uuid := gen_random_uuid();
  v_prod   uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.branches (id, name_en, name_ar, is_active) values (v_branch, 'POS nc', 'POS nc', true);
  insert into public.categories (id, name_en, name_ar, sort_order) values (v_cat, 'C', 'C', 1);
  insert into public.products (id, category_id, name_en, name_ar, price, is_active, sort_order)
    values (v_prod, v_cat, 'P', 'P', 25, true, 1);
  set local session_replication_role = origin;
  insert into t_fx values ('branch', v_branch), ('prod', v_prod);
end $$;
grant select on t_fx to authenticated;

update public.app_settings
   set cash_payment_enabled = true, default_payment_method = 'cash'
 where id = true;

-- A customer, phone-verified the way a WhatsApp sign-in makes one. The number
-- is invented and on scripts/test-phone-allowlist.json.
create function pg_temp.new_customer() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, phone, phone_confirmed_at) values (v, '+966500000001', now());
  return v;
end $$;

create function pg_temp.place_cash(p_uid uuid) returns uuid language plpgsql as $$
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

create function pg_temp.resend_as(p_uid uuid, p_order uuid) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform set_config('test.auth_uid', p_uid::text, true);
  perform set_config('test.is_staff', 'false', true);
  perform set_config('test.is_admin', 'false', true);
  discard plans;
  set local role authenticated;
  v := public.request_customer_pos_resend(p_order);
  reset role;
  perform pg_temp.as_nobody();
  return v;
end $$;

-- One worker attempt that never connected: claim, gate, then exactly what
-- lazywait-sync records for `safe_retry` / `connect_failed` (index.ts).
create function pg_temp.never_connected(p uuid) returns void language plpgsql as $$
declare r public.orders; g text;
begin
  select * into r from public.claim_lazywait_sync_one(p);
  if r.id is null then raise exception 'setup: order not claimed'; end if;
  g := public.begin_lazywait_create_attempt(p, gen_random_uuid()::text);
  if g <> 'ready_to_send' then raise exception 'setup: gate answered %', g; end if;
  perform public.record_lazywait_sync(p, jsonb_build_object(
    'lazywait_sync_state', 'failed', 'sync_attempt_count', r.sync_attempt_count + 1,
    'sync_next_attempt_at', (now() + interval '30 s')::text,
    'first_pos_sync_failure_at', now()::text, 'sync_last_error', 'connect_failed:dns'),
    'failed', 'push', null, null, 'connect_failed', 'pos_retrying');
end $$;

do $$
declare
  v_c   uuid := pg_temp.new_customer();
  v_o   uuid;
  o     public.orders;
  v_res text;
  v_n   int;
  v_st  text;
  v_rs  jsonb;
begin
  v_o := pg_temp.place_cash(v_c);
  perform pg_temp.never_connected(v_o);

  -- CASE 1
  select * into o from public.orders where id = v_o;
  if o.lazywait_sync_state <> 'failed' or o.sync_next_attempt_at is not null or o.pos_create_attempted_at is not null then
    raise exception 'CASE 1 FAILED: state=% next=% marker=%', o.lazywait_sync_state, o.sync_next_attempt_at, o.pos_create_attempted_at;
  end if;
  select count(*) into v_n from public.notification_log
   where kind = 'pos_sync' and order_id = v_o and status = 'pos_failed' and send_status = 'pending';
  if v_n <> 1 then raise exception 'CASE 1 FAILED: % pending pos_failed rows', v_n; end if;
  if exists (select 1 from public.notification_log where kind = 'pos_sync' and order_id = v_o and status = 'pos_retrying') then
    raise exception 'CASE 1 FAILED: a pos_retrying row survived for an unscheduled order';
  end if;

  -- CASE 2
  v_res := public.claim_pos_sync_notification(v_o, 'pos_failed', 'T1');
  if v_res is distinct from 'claimed' then
    raise exception 'CASE 2 FAILED: the pos_failed event was %, not claimed', v_res;
  end if;

  -- CASE 3
  update public.orders set pos_sync_deadline_at = now() - interval '1 minute' where id = v_o;
  perform public.reap_stale_lazywait_syncs(10, 5);
  select lazywait_sync_state into v_st from public.orders where id = v_o;
  if v_st <> 'dead_letter' then raise exception 'CASE 3 FAILED: the sweep left the order %', v_st; end if;
  select count(*) into v_n from public.notification_log
   where kind = 'pos_sync' and order_id = v_o and status = 'pos_failed';
  if v_n <> 1 then raise exception 'CASE 3 FAILED: % pos_failed rows after the sweep', v_n; end if;
  if exists (select 1 from public.notification_log where kind = 'pos_sync' and order_id = v_o and send_status = 'superseded') then
    raise exception 'CASE 3 FAILED: the customer message was superseded';
  end if;

  -- CASE 4: a second order, failed the same way, then resent by the customer.
  v_o := pg_temp.place_cash(v_c);
  perform pg_temp.never_connected(v_o);
  v_rs := pg_temp.resend_as(v_c, v_o);
  if v_rs ->> 'outcome' is distinct from 'accepted' then raise exception 'CASE 4 FAILED: resend refused: %', v_rs; end if;
  select * into o from public.orders where id = v_o;
  if o.lazywait_sync_state <> 'pending' then raise exception 'CASE 4 FAILED: resend left %', o.lazywait_sync_state; end if;
  if public.pos_sync_status_matches('pos_failed', o.lazywait_sync_state, o.lazywait_ref, o.sync_next_attempt_at, o.pos_sync_deadline_at) then
    raise exception 'CASE 4 FAILED: pos_failed matches an order that is being sent again';
  end if;

  -- Whatever the resend scheduled, a pending order never matches pos_failed.
  if public.pos_sync_status_matches('pos_failed', 'pending', null, null, null)
     or public.pos_sync_status_matches('pos_failed', 'syncing', null, null, null) then
    raise exception 'CASE 4 FAILED: pos_failed matches an order in flight';
  end if;

  -- CASE 5
  if public.pos_sync_status_matches('pos_failed', 'failed', null, now() + interval '1 minute', null)
     or not public.pos_sync_status_matches('pos_retrying', 'failed', null, now() + interval '1 minute', null) then
    raise exception 'CASE 5 FAILED: a scheduled failed order is not "retrying"';
  end if;

  -- CASE 6: the widening is exactly one state. A failed order holding a usable
  -- POS reference reached the branch and is not told "failed"; blocked and
  -- dead_letter still are.
  if public.pos_sync_status_matches('pos_failed', 'failed', 'LW-123', null, null) then
    raise exception 'CASE 6 FAILED: pos_failed matches a failed order that has a POS reference';
  end if;
  if not public.pos_sync_status_matches('pos_failed', 'blocked', null, null, null)
     or not public.pos_sync_status_matches('pos_failed', 'dead_letter', null, null, null) then
    raise exception 'CASE 6 FAILED: pos_failed no longer matches blocked or dead_letter';
  end if;

  raise notice 'pos_failed_never_connected_test: all 6 cases passed';
end $$;

rollback;
