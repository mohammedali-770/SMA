-- ===========================================================================
-- An order cancelled in Lazywait is cancelled in the app
-- (owner request 2026-12-31; docs/LAZYWAIT.md, "Order status from Lazywait")
-- ===========================================================================
--
-- WHY. The branches work in Lazywait. Until this file a cancellation there was
-- stored on the order (orders.lazywait_status) and moved nothing, so the order
-- stayed open, or completed itself once paid: SM-2026-000150 was cancelled in
-- Lazywait on 2026-12-30 and ended as delivered and paid.
--
-- WHAT IT CHANGES. One function, record_pos_order_state(uuid, text, boolean): when
-- Lazywait answers canceled, cancelled, void or voided for an order that is not
-- delivered or cancelled yet, the order becomes cancelled, the points it spent and
-- its coupon use are returned as an administrator's cancellation returns them, and
-- the answer names the existing 'cancelled' customer message (not for an order
-- placed more than 3 hours ago, like every other step).
--
-- A PAID CARD ORDER IS REFUNDED BY IT. The trigger set_order_refund_enrollment
-- enrols a full Moyasar refund whenever a paid online order becomes cancelled,
-- whoever cancels it. Owner's choice on a card, 2026-12-31: "Cancel it and refund
-- the card".
--
-- WHAT IT DOES NOT CHANGE. A delivered order stays delivered. "refunded" and any
-- word not listed move nothing, as before. Nothing is written to Lazywait. The
-- money path and six more functions are asserted unmoved.
--
-- NO DEPLOY. lazywait-payment-sync already sends the message the database names,
-- and push-dispatch already has the copy.
--
-- WHAT APPLYING IT DOES. It writes no row. From then on an open order that
-- Lazywait shows as cancelled is cancelled at its next check, at most about 2
-- minutes in its first 90 minutes.
--
-- ROLLBACK (cancelled orders and refunds stay): re-run section 3 of 20261225120000
-- with "create or replace".
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_n   integer;
  v_pre jsonb;
begin
  select case when md5(pg_get_functiondef(p.oid)) = 'e1a89f09acecfde276087937445ad962'
                or position('Cancelled order redemption refund' in p.prosrc) > 0 then 1 else 0 end
    into v_n
    from pg_proc p
   where p.oid = to_regprocedure('public.record_pos_order_state(uuid, text, boolean)');
  if v_n is distinct from 1 then
    raise exception 'PRECONDITION: record_pos_order_state is not the body of 20261225120000';
  end if;
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'admin_set_order_status',
                       'complete_paid_orders', 'pos_payment_checks_due', 'request_pos_payment_check',
                       'set_order_refund_enrollment', 'open_order_refund_record');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 8 then raise exception 'PRECONDITION: expected 8 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261231130000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Record what Lazywait said about one order
-- ---------------------------------------------------------------------------
create or replace function public.record_pos_order_state(p_order_id uuid, p_pos_status text, p_paid boolean)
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

  -- Cancelled in Lazywait: cancelled here, unless the order is already completed.
  if v_word in ('canceled', 'cancelled', 'void', 'voided') and v_order.status <> 'delivered' then
    -- What admin_set_order_status gives back on a cancellation: the points the
    -- order spent, less any already restored. Earned points are only pending
    -- before 'delivered', so there is nothing to take back.
    if v_order.customer_id is not null then
      select greatest(0, -coalesce(sum(points), 0)) into v_points
        from public.loyalty_transactions
       where order_id = v_order.id and type in ('redeem', 'adjustment')
         and profile_id = v_order.customer_id
         and (type = 'redeem'
              or (points > 0 and (reason like 'Cancelled order redemption refund:%'
                                  or reason like 'Order not placed redemption refund:%')));
      if v_points > 0 then
        select coalesce(loyalty_points, 0) into v_balance
          from public.profiles where id = v_order.customer_id for update;
        if found then
          v_balance := v_balance + v_points;
          update public.profiles set loyalty_points = v_balance
           where id = v_order.customer_id;
          insert into public.loyalty_transactions
            (profile_id, order_id, type, points, balance_after, reason, created_by)
          values
            (v_order.customer_id, v_order.id, 'adjustment', v_points, v_balance,
             format('Cancelled order redemption refund: restored=%s', v_points), null);
        end if;
      end if;
    end if;
    -- And its coupon use, unless the give-up already returned it.
    if v_order.coupon_code is not null and coalesce(v_order.discount_amount, 0) > 0
       and v_order.give_up_returned_at is null then
      update public.coupons
         set usage_count = greatest(0, usage_count - 1)
       where code = upper(trim(v_order.coupon_code));
    end if;
    -- The refund trigger on orders enrols a paid card order here.
    update public.orders set status = 'cancelled', updated_at = now() where id = v_order.id;
    return jsonb_build_object(
      'paid', false,
      'status', 'cancelled',
      'notify', case when v_order.created_at > now() - interval '3 hours' then 'cancelled' end);
  end if;
  -- A completed order, a refund, or a like word this file does not know: nothing.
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
  'Records what lazywait-payment-sync read from Lazywait for one order: the POS word, a cash payment, a forward status step (points added on delivered), or a cancellation (spent points and coupon use returned; a paid card order is refunded by the trigger on orders). Returns {paid, status, notify}; notify is the push-dispatch status to send, or null. service_role only.';

-- ---------------------------------------------------------------------------
-- 2. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre    jsonb;
  v_role   text;
  v_out    text;
  v_branch uuid := gen_random_uuid();
  v_open   uuid := gen_random_uuid();
  v_done   uuid := gen_random_uuid();
  r        record;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.record_pos_order_state(uuid, text, boolean)', 'execute') then
      raise exception 'VERIFY: % can execute record_pos_order_state', v_role;
    end if;
  end loop;
  if has_function_privilege('service_role', 'public.record_pos_order_state(uuid, text, boolean)', 'execute') is distinct from true then
    raise exception 'VERIFY: service_role cannot execute record_pos_order_state';
  end if;

  -- CALLED, on two made-up orders in a sub-transaction the raise below undoes.
  begin
    insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
    values (v_branch, 'VERIFY-20261231130000', 'VERIFY-20261231130000', 'VERIFY');
    insert into public.orders (id, order_number, branch_id, order_type, subtotal, total, payment_method, status)
    values (v_open, 'VERIFY-20261231130000-o', v_branch, 'pickup', 1, 1, 'cash', 'received'),
           (v_done, 'VERIFY-20261231130000-d', v_branch, 'pickup', 1, 1, 'cash', 'delivered');
    update public.orders set lazywait_sync_state = 'synced', lazywait_ref = 'verify-' || id
     where id in (v_open, v_done);
    v_out := coalesce(public.record_pos_order_state(v_open, 'refunded', false) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_open, 'canceled', false) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_open, 'canceled', false) ->> 'notify', '-')
      || ',' || coalesce(public.record_pos_order_state(v_done, 'canceled', false) ->> 'notify', '-');
    v_out := v_out || ',' || (select status::text from public.orders where id = v_open)
                   || ',' || (select status::text from public.orders where id = v_done);
    raise exception using errcode = 'P0999', message = coalesce(v_out, 'none');
  exception when sqlstate 'P0999' then
    v_out := sqlerrm;
  end;
  if v_out is distinct from '-,cancelled,-,-,cancelled,delivered' then
    raise exception 'VERIFY: unexpected outcome: %', v_out;
  end if;

  v_pre := nullif(current_setting('sma_20261231130000.preimage', true), '')::jsonb;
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
