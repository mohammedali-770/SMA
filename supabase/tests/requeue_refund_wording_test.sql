-- ============================================================================
-- The admin Retry says what is true of a refund (migration
-- 20261213120000_requeue_refund_wording.sql; audit item 12, F-DELTA-03-003;
-- docs/MIGRATIONS.md §90). Transactional, rolled back.
--
-- Every order here is one the eligibility check would re-send (blocked, no POS
-- reference, no attempt, no deadline, received), so the refund state alone
-- decides.
--
--   CASE 1  a failed refund is refused as refund_failed, with its failure code,
--           and says the outcome is not confirmed and what to do
--   CASE 2  a failed refund with no code recorded says so
--   CASE 3  a refunded order is refused as money that went back
--   CASE 4  pending and processing are refused as a refund in progress
--   CASE 5  no refund: the Retry still re-queues (the honest path)
--   CASE 6  the advice holds: Handled by hand accepts a failed-refund order
--   CASE 7  nobody but an administrator reaches any of it
-- ============================================================================
begin;

create function pg_temp.as_admin() returns void language sql as $$
  select set_config('test.auth_uid', '0e110000-0000-0000-0000-0000000ad999', true),
         set_config('test.is_admin', 'true', true),
         set_config('test.is_staff', 'true', true);
$$;
create function pg_temp.as_nobody() returns void language sql as $$
  select set_config('test.auth_uid', '', true),
         set_config('test.is_admin', '', true),
         set_config('test.is_staff', '', true);
$$;

-- A paid card order parked at the POS, with the given refund state and code.
create function pg_temp.parked(p_tag text, p_refund text, p_code text default null)
returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.orders (id, order_number, branch_id, order_type, status, subtotal, total,
                             payment_method, payment_status, refund_state, refund_failure_code,
                             lazywait_sync_state, sync_blocked_reason, lazywait_ref,
                             pos_create_attempted_at, sync_attempt_count, pos_sync_deadline_at)
  values (v, 'RQW-' || p_tag, 'b0000000-0000-0000-0000-000000000001', 'pickup', 'received', 10, 10,
          'online', 'paid', p_refund, p_code,
          'blocked', 'refund_started', null, null, 0, null);
  set local session_replication_role = origin;
  return v;
end $$;

-- The admin Retry: 'OK <state>' or '<sqlstate> <message>'.
create function pg_temp.retry(p_order uuid) returns text language plpgsql as $$
declare s text; o public.orders;
begin
  perform pg_temp.as_admin();
  begin
    o := public.requeue_lazywait_order(p_order);
    s := 'OK ' || o.lazywait_sync_state;
  exception when others then
    s := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.as_nobody();
  return s;
end $$;

-- ---- CASE 1 -----------------------------------------------------------------
do $$
declare v_o uuid; v text; o public.orders;
begin
  v_o := pg_temp.parked('1', 'failed', 'lease_expired');
  if public.lazywait_requeue_eligibility('blocked', null, null, 0, null, 'pickup', 'refund_started') is distinct from 'requeued' then
    raise exception 'CASE 1 FAILED: setup, the order would not be re-sent anyway';
  end if;
  v := pg_temp.retry(v_o);
  if v not like 'P0001 refund_failed: This order''s automatic refund failed (lease_expired), so it is not confirmed whether the customer''s money went back.%'
     or v not like '%Check the payment in Moyasar%'
     or v not like '%mark it Handled by hand.'
     or v like '%being refunded or has been refunded%' then
    raise exception 'CASE 1 FAILED: a failed refund answered %', v;
  end if;
  select * into o from public.orders where id = v_o;
  if o.lazywait_sync_state is distinct from 'blocked' or o.sync_blocked_reason is distinct from 'refund_started' then
    raise exception 'CASE 1 FAILED: the refused Retry moved the order to % / %', o.lazywait_sync_state, o.sync_blocked_reason;
  end if;
  raise notice 'CASE 1 ok';
end $$;

-- ---- CASE 2 -----------------------------------------------------------------
do $$
declare v text;
begin
  v := pg_temp.retry(pg_temp.parked('2', 'failed', null));
  if v not like 'P0001 refund_failed: This order''s automatic refund failed (no reason recorded),%' then
    raise exception 'CASE 2 FAILED: a failed refund with no code answered %', v;
  end if;
  v := pg_temp.retry(pg_temp.parked('2b', 'failed', ''));
  if v not like 'P0001 refund_failed:%(no reason recorded),%' then
    raise exception 'CASE 2 FAILED: a failed refund with an empty code answered %', v;
  end if;
  raise notice 'CASE 2 ok';
end $$;

-- ---- CASE 3 -----------------------------------------------------------------
do $$
declare v text;
begin
  v := pg_temp.retry(pg_temp.parked('3', 'refunded'));
  if v is distinct from 'P0001 refund_in_progress: This order''s payment has been refunded to the customer. An order whose money went back is never sent to the branch.' then
    raise exception 'CASE 3 FAILED: a refunded order answered %', v;
  end if;
  raise notice 'CASE 3 ok';
end $$;

-- ---- CASE 4 -----------------------------------------------------------------
do $$
declare v text; s text;
begin
  foreach s in array array['pending', 'processing'] loop
    v := pg_temp.retry(pg_temp.parked('4' || s, s));
    if v is distinct from 'P0001 refund_in_progress: This order''s payment is being refunded to the customer (refund ' || s
                          || '). An order whose money is going back is never sent to the branch.' then
      raise exception 'CASE 4 FAILED: a % refund answered %', s, v;
    end if;
  end loop;
  raise notice 'CASE 4 ok';
end $$;

-- ---- CASE 5 -----------------------------------------------------------------
do $$
declare v text;
begin
  v := pg_temp.retry(pg_temp.parked('5', 'none'));
  if v is distinct from 'OK pending' then
    raise exception 'CASE 5 FAILED: an order with no refund answered %', v;
  end if;
  raise notice 'CASE 5 ok';
end $$;

-- ---- CASE 6 -----------------------------------------------------------------
do $$
declare v_o uuid; o public.orders;
begin
  v_o := pg_temp.parked('6', 'failed', 'provider_declined');
  perform pg_temp.as_admin();
  perform public.admin_mark_pos_handled_manually(v_o, 'Branch made it from the printed copy');
  perform pg_temp.as_nobody();
  select * into o from public.orders where id = v_o;
  if o.sync_blocked_reason is distinct from 'handled_manually' then
    raise exception 'CASE 6 FAILED: Handled by hand did not take a failed-refund order (%)', o.sync_blocked_reason;
  end if;
  raise notice 'CASE 6 ok';
end $$;

-- ---- CASE 7 -----------------------------------------------------------------
do $$
declare v_o uuid; v_code text := 'none';
begin
  v_o := pg_temp.parked('7', 'failed', 'lease_expired');
  perform pg_temp.as_nobody();
  begin
    perform public.requeue_lazywait_order(v_o);
  exception when others then
    v_code := sqlstate;
  end;
  if v_code is distinct from '42501' then
    raise exception 'CASE 7 FAILED: a caller who is not an administrator answered %', v_code;
  end if;
  raise notice 'CASE 7 ok';
end $$;

rollback;
