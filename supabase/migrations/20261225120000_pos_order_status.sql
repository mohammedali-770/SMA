-- ===========================================================================
-- An order's status follows Lazywait, and the customer is told each step
-- (owner request 2026-12-28; docs/LAZYWAIT.md, "Order status from Lazywait")
-- ===========================================================================
--
-- WHY. Branches work in Lazywait and drivers in its drivers' app, so nobody moved
-- the status in our console and the "preparing", "ready", "on the way" and
-- "received" messages never went out. Lazywait keeps each of those steps on the
-- order itself, in the field the payment check already reads.
--
-- WHAT THIS FILE CHANGES. The payment check of 20261220120000 (its table, cron job
-- and edge function) now reads the status as well, with the same request:
--   1. pos_payment_checks_due(): also returns open orders, cash or paid online,
--      in their first 3 hours: a first look 20 seconds after the POS accepted
--      them, then about every 2 minutes for 90 minutes and then every 10. The
--      payment timer of older cash orders is as it was.
--   2. request_pos_payment_check(text): an event may name any open order of ours,
--      not only an unpaid cash one.
--   3. NEW record_pos_order_state(uuid, text, boolean): records what Lazywait said
--      about one order, moves its status FORWARD only, and answers with the one
--      message the customer should get, if any.
--   4. The cron job 'lazywait-payment-sync' ticks every 30 seconds instead of every
--      minute (pg_cron 1.5 or later; live: 1.6.4). A tick with nothing due still
--      contacts nobody.
--
-- THE STEPS.
--   any answer that is not a cancellation        -> preparing
--   ready                                        -> ready
--   driver-pickup, driver-at-door (delivery)     -> out_for_delivery
--   delivered                                    -> delivered
--   a PICKUP cash order paid at the branch       -> delivered, at once
-- The first look comes 20 to 50 seconds after the POS accepted the order, so
-- "preparing" follows the confirmation by about 30 seconds, as the owner asked. A word this file does
-- not know moves nothing further than preparing.
--
-- NEVER: backwards, past a cancellation or a refund, or an online order that is
-- not paid. A cancellation in Lazywait is stored and moves nothing. A step found
-- more than 3 hours after the order was placed is recorded without a message.
--
-- AFTER 'delivered' staff can no longer cancel the order (final, as before).
--
-- WHAT APPLYING IT DOES. Redefines the two functions above and adds one. It
-- changes no order and sends nothing. The lazywait-payment-sync deployed before
-- this file keeps working: it is handed more orders and still records payments
-- only. record_pos_payment stays for that version. No status moves until the new
-- lazywait-payment-sync is deployed.
--
-- ROLLBACK (orders already moved stay moved): deploy the previous
-- lazywait-payment-sync, re-run sections 2 and 6 of 20261220120000 with
-- "create or replace", then
--   select cron.alter_job((select jobid from cron.job where jobname = 'lazywait-payment-sync'),
--                         schedule => '* * * * *');
--   drop function if exists public.record_pos_order_state(uuid, text, boolean);
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).
-- Order: apply this file, deploy push-dispatch, then lazywait-payment-sync, then
-- lazywait-webhook.

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_n   integer;
  v_pre jsonb;
begin
  if to_regprocedure('public.pos_payment_checks_due()') is null
     or to_regprocedure('public.request_pos_payment_check(text)') is null
     or to_regprocedure('public.complete_paid_orders()') is null then
    raise exception 'PRECONDITION: 20261220120000 and 20261221120000 must be applied first';
  end if;
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'admin_set_order_status',
                       'record_pos_payment', 'claim_pos_payment_checks',
                       'run_pos_payment_sync_if_due', 'complete_paid_orders');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 7 then raise exception 'PRECONDITION: expected 7 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261225120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Which orders are due, the ones an event named first
-- ---------------------------------------------------------------------------
create or replace function public.pos_payment_checks_due()
returns table (order_id uuid, lazywait_ref text, lazywait_branch_id text)
language sql
stable
security definer
set search_path = public
as $$
  with waiting as (
    select o.id, o.lazywait_ref, b.lazywait_branch_id, o.created_at, o.synced_at,
           -- A status step can still come, and the customer still wants to hear it.
           o.status in ('received', 'preparing', 'ready', 'out_for_delivery')
             and (o.payment_status = 'paid' or o.payment_method is distinct from 'online')
             and o.created_at > now() - interval '3 hours' as open,
           -- A cash payment is still missing.
           o.payment_method = 'cash' and o.payment_status <> 'paid' as unpaid
      from public.orders o
      join public.branches b on b.id = o.branch_id
     where o.status <> 'cancelled'
       and o.lazywait_sync_state = 'synced'
       and public.lazywait_pos_ref_is_usable(o.lazywait_ref)
       and btrim(coalesce(b.lazywait_branch_id, '')) <> ''
       and o.created_at > now() - interval '48 hours'
  )
  select w.id, w.lazywait_ref, w.lazywait_branch_id
    from waiting w
    left join public.pos_payment_checks c on c.order_id = w.id
   where (w.open or w.unpaid)
     and (
       -- An event: until a check has run 20 s or more after it, so one that ran
       -- before Lazywait's own data caught up is repeated once.
       (c.requested_at is not null
        and (c.checked_at is null
             or (c.checked_at < c.requested_at + interval '20 seconds'
                 and c.checked_at < now() - interval '15 seconds')))
       -- No event: the first look at an open order, 20 seconds after it reached the
       -- POS (its confirmation message goes out in the first second).
       or (w.open and c.checked_at is null
           and greatest(w.created_at, w.synced_at) <= now() - interval '20 seconds')
       -- Then the timer. 110 seconds, so a job that ticks every 30 lands on 2 minutes.
       or coalesce(c.checked_at, greatest(w.created_at, w.synced_at)) <= now() - case
            when w.open and w.created_at > now() - interval '90 minutes' then interval '110 seconds'
            when w.open then interval '10 minutes'
            when w.created_at > now() - interval '3 hours' then interval '15 minutes'
            else interval '3 hours' end
     )
   order by (c.requested_at is not null) desc, c.checked_at nulls first, w.created_at
$$;

comment on function public.pos_payment_checks_due() is
  'Orders whose status or cash payment should be looked up in Lazywait now. service_role only.';
comment on table public.pos_payment_checks is
  'Per order: when a Lazywait order event asked for a check, when one last ran, and when a cash payment was recorded. Closed to client roles.';

-- ---------------------------------------------------------------------------
-- 2. A signed order event asks for a check
-- ---------------------------------------------------------------------------
create or replace function public.request_pos_payment_check(p_ref text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  -- Lazywait sends these for every order of every branch and channel. One that is
  -- not a waiting order of ours is ignored here, and nobody is contacted.
  insert into public.pos_payment_checks as c (order_id, requested_at)
  select o.id, clock_timestamp()
    from public.orders o
   where o.lazywait_ref = p_ref
     and o.status <> 'cancelled'
     and (o.status <> 'delivered'
          or (o.payment_method = 'cash' and o.payment_status <> 'paid'))
  on conflict (order_id) do update set requested_at = excluded.requested_at;
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;
  perform public.run_pos_payment_sync_if_due();
  return true;
end;
$$;

comment on function public.request_pos_payment_check(text) is
  'lazywait-webhook, on a signed order event: asks for a check of the matching order and starts it. False when the reference is not a waiting order of ours. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. Record what Lazywait said about one order
-- ---------------------------------------------------------------------------
create function public.record_pos_order_state(p_order_id uuid, p_pos_status text, p_paid boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order   public.orders;
  v_word    text := lower(btrim(coalesce(p_pos_status, '')));
  v_ladder  constant public.order_status[] :=
    array['received', 'preparing', 'ready', 'out_for_delivery', 'delivered']::public.order_status[];
  v_to      public.order_status := 'received';
  v_paid    boolean := false;
  v_moved   boolean := false;
  v_points  integer;
  v_balance integer;
  v_notify  text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  -- Re-read under the lock: the order may have been cancelled while Lazywait was
  -- being asked.
  if v_order.id is null or v_order.status = 'cancelled'
     or v_order.lazywait_sync_state is distinct from 'synced' then
    return jsonb_build_object('paid', false, 'status', null, 'notify', null);
  end if;

  if v_word <> '' and v_word is distinct from v_order.lazywait_status then
    update public.orders set lazywait_status = v_word, updated_at = now() where id = v_order.id;
  end if;

  -- A cancellation in Lazywait moves nothing here: staff cancel the app order.
  if v_word ~ 'cancel|void|refund' then
    return jsonb_build_object('paid', false, 'status', null, 'notify', null);
  end if;

  -- The payment. Cash only: a verified Moyasar payment is the only thing that
  -- marks an online order paid.
  if p_paid is true and v_order.payment_method = 'cash' and v_order.payment_status <> 'paid' then
    update public.orders
       set payment_status = 'paid', paid_at = now(), updated_at = now()
     where id = v_order.id;
    insert into public.pos_payment_checks as c (order_id, checked_at, recorded_at)
    values (v_order.id, now(), now())
    on conflict (order_id) do update set recorded_at = excluded.recorded_at;
    v_order.payment_status := 'paid';
    v_paid := true;
  end if;

  -- The step.
  v_to := case
    when v_word = '' then 'received'
    when v_word = 'delivered' then 'delivered'
    when v_word in ('driver-pickup', 'driver-at-door') and v_order.order_type = 'delivery'
      then 'out_for_delivery'
    when v_word = 'ready' then 'ready'
    else 'preparing' end;
  -- Paying at the branch is the pickup customer collecting the order.
  if v_paid and v_order.order_type = 'pickup' then v_to := 'delivered'; end if;

  if array_position(v_ladder, v_to) > array_position(v_ladder, v_order.status)
     and coalesce(v_order.refund_state, 'none') = 'none'
     and v_order.give_up_returned_at is null
     and (v_order.payment_status = 'paid' or v_order.payment_method is distinct from 'online') then
    -- The promotion admin_set_order_status and complete_paid_orders make on
    -- 'delivered': the pending points become spendable once, never twice.
    if v_to = 'delivered' and v_order.customer_id is not null then
      select greatest(0, coalesce(sum(points), 0)) into v_points
        from public.loyalty_transactions
       where order_id = v_order.id and type = 'earn_pending';
      if v_points > 0 and not exists (
        select 1 from public.loyalty_transactions
         where order_id = v_order.id and type = 'earn'
      ) then
        select coalesce(loyalty_points, 0) into v_balance
          from public.profiles where id = v_order.customer_id for update;
        if found then
          v_balance := v_balance + v_points;
          update public.profiles set loyalty_points = v_balance
           where id = v_order.customer_id;
          insert into public.loyalty_transactions
            (profile_id, order_id, type, points, balance_after, reason, created_by)
          values
            (v_order.customer_id, v_order.id, 'earn', v_points, v_balance,
             'Earned on order ' || v_order.order_number || ' (delivered)', null);
        end if;
      end if;
    end if;
    update public.orders set status = v_to, updated_at = now() where id = v_order.id;
    v_moved := true;
  end if;

  -- ONE message a look. When a step and a payment are found together, the step is
  -- the one the customer waits for; only 'preparing' gives way to the payment.
  if v_order.created_at > now() - interval '3 hours' then
    v_notify := case
      when v_moved and v_to <> 'preparing' then v_to::text
      when v_paid then 'payment_received'
      when v_moved then v_to::text end;
  end if;
  return jsonb_build_object(
    'paid', v_paid,
    'status', case when v_moved then v_to::text end,
    'notify', v_notify);
end;
$$;

revoke all on function public.record_pos_order_state(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.record_pos_order_state(uuid, text, boolean) to service_role;
comment on function public.record_pos_order_state(uuid, text, boolean) is
  'Records what lazywait-payment-sync read from Lazywait for one order: the POS word, a cash payment, and a forward status step (points added on delivered). Returns {paid, status, notify}; notify is the push-dispatch status to send, or null. service_role only.';

-- ---------------------------------------------------------------------------
-- 4. Tick every 30 seconds
-- ---------------------------------------------------------------------------
select cron.alter_job(
  (select jobid from cron.job where jobname = 'lazywait-payment-sync'),
  schedule => '30 seconds'
);
comment on function public.run_pos_payment_sync_if_due() is
  'pg_cron, every 30 seconds: one POST to lazywait-payment-sync when an order is due for a status or payment check, nothing otherwise. service_role only.';

-- ---------------------------------------------------------------------------
-- 5. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre    jsonb;
  v_sig    text;
  v_role   text;
  v_out    text;
  v_branch uuid := gen_random_uuid();
  v_pick   uuid := gen_random_uuid();
  v_drive  uuid := gen_random_uuid();
  r        record;
begin
  foreach v_sig in array array['public.pos_payment_checks_due()',
                               'public.request_pos_payment_check(text)',
                               'public.record_pos_order_state(uuid, text, boolean)'] loop
    foreach v_role in array array['anon', 'authenticated'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
    if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
      raise exception 'VERIFY: service_role cannot execute %', v_sig;
    end if;
  end loop;

  if (select count(*) from cron.job
       where jobname = 'lazywait-payment-sync' and schedule = '30 seconds'
         and btrim(command) = 'select public.run_pos_payment_sync_if_due();') <> 1 then
    raise exception 'VERIFY: the job does not tick every 30 seconds';
  end if;

  -- CALLED, on two made-up orders in a sub-transaction the raise below undoes.
  if public.request_pos_payment_check('no-such-ref-' || gen_random_uuid()) is distinct from false then
    raise exception 'VERIFY: an unknown reference was accepted';
  end if;
  begin
    insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
    values (v_branch, 'VERIFY-20261225120000', 'VERIFY-20261225120000', 'VERIFY');
    insert into public.orders (id, order_number, branch_id, order_type, subtotal, total, payment_method)
    values (v_pick,  'VERIFY-20261225120000-p', v_branch, 'pickup', 1, 1, 'cash'),
           (v_drive, 'VERIFY-20261225120000-d', v_branch, 'delivery', 1, 1, 'cash');
    update public.orders
       set lazywait_sync_state = 'synced', lazywait_ref = 'verify-' || id, created_at = now() - interval '5 minutes'
     where id in (v_pick, v_drive);
    select count(*)::text into v_out
      from public.pos_payment_checks_due() d where d.order_id in (v_pick, v_drive);
    v_out := v_out
      || ',' || coalesce(public.record_pos_order_state(v_pick, 'new-order', false) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_pick, 'confirmed', true) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_drive, 'driver-pickup', false) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_drive, 'ready', true) ->> 'notify', '-');
    -- Its own statement: the calls above are not visible to the one they ran in.
    v_out := v_out || ',' || (select string_agg(status::text, ',' order by order_type::text desc)
                   from public.orders where id in (v_pick, v_drive));
    raise exception using errcode = 'P0999', message = coalesce(v_out, 'none');
  exception when sqlstate 'P0999' then
    v_out := sqlerrm;
  end;
  if v_out is distinct from
     '2,preparing,delivered,out_for_delivery,payment_received,delivered,out_for_delivery' then
    raise exception 'VERIFY: unexpected steps: %', v_out;
  end if;

  v_pre := nullif(current_setting('sma_20261225120000.preimage', true), '')::jsonb;
  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  for r in
    select pre.key as sig, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.oid::regprocedure::text = pre.key
  loop
    if r.now_h is distinct from r.h then
      raise exception 'VERIFY: % moved (% -> %)', r.sig, r.h, coalesce(r.now_h, 'NULL');
    end if;
  end loop;
end $verify$;
