-- ===========================================================================
-- A paid order completes itself: pickup 45 minutes after payment, delivery 90
-- (owner decisions 2026-12-27 and 2026-12-28; docs/LAZYWAIT.md, "Completing a paid order")
-- ===========================================================================
--
-- WHY. An order's status moves only when staff move it in our console, and the
-- branches work in Lazywait, so every paid app order stayed "received" and kept
-- counting towards the customer's open-order limit. Lazywait seldom records
-- completion either: of 30 orders from online integrations read 2026-12-27,
-- one was marked delivered. The payment is the event that does reach us.
--
-- WHAT THIS FILE ADDS:
--   1. public.complete_paid_orders(): moves due orders to 'delivered' and adds
--      their pending loyalty points, as a staff move to 'delivered' does.
--   2. The cron job 'complete-paid-orders', every 5 minutes, ACTIVE.
--
-- WHICH ORDERS. Paid at least 45 minutes ago (pickup) or 90 (delivery, because a
-- card order is paid before it is driven), accepted by the POS (synced), not
-- yet delivered or cancelled, with no refund opened and not given up. Cash and
-- online alike. A paid order the POS never took stays open, so the watchdog and
-- the staff still see it.
--
-- NO CUSTOMER MESSAGE. Status pushes are sent by whoever moves the order, never
-- by a trigger, so this move sends none. The audit row says source 'automatic'.
--
-- AFTER IT, 'delivered' is final: staff can no longer cancel the order, and an
-- automatic card refund starts only from a cancellation.
--
-- WHAT APPLYING IT DOES. The file changes no order. The job's first run, within
-- 5 minutes, completes the paid orders already waiting. It redefines nothing
-- (four functions are asserted unmoved, the money path among them).
--
-- ROLLBACK (completed orders stay completed):
--   select cron.unschedule('complete-paid-orders');
--   drop function if exists public.complete_paid_orders();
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
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot',
                       'admin_set_order_status', 'record_pos_payment');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 4 then raise exception 'PRECONDITION: expected 4 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261221120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Complete what is due
-- ---------------------------------------------------------------------------
create function public.complete_paid_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order   public.orders;
  v_points  integer;
  v_balance integer;
  v_done    integer := 0;
begin
  -- SKIP LOCKED: an order staff are moving right now is left for the next run.
  for v_order in
    select * from public.orders o
     where o.payment_status = 'paid'
       and o.paid_at <= now() - case when o.order_type = 'pickup'
                                     then interval '45 minutes'
                                     else interval '90 minutes' end
       and o.status not in ('delivered', 'cancelled')
       and o.lazywait_sync_state = 'synced'
       and coalesce(o.refund_state, 'none') = 'none'
       and o.give_up_returned_at is null
     order by o.paid_at
     limit 200
     for update skip locked
  loop
    -- One order that cannot move must not hold back the others.
    begin
      -- The promotion admin_set_order_status makes on 'delivered': the pending
      -- points become spendable once, never twice.
      if v_order.customer_id is not null then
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

      update public.orders set status = 'delivered', updated_at = now()
       where id = v_order.id;
      v_done := v_done + 1;
    exception when others then
      raise warning 'complete_paid_orders: order % not completed (%)', v_order.id, sqlstate;
    end;
  end loop;
  return v_done;
end;
$$;

revoke all on function public.complete_paid_orders() from public, anon, authenticated;
grant execute on function public.complete_paid_orders() to service_role;
comment on function public.complete_paid_orders() is
  'pg_cron, every 5 minutes: moves an order to delivered after it was paid, 45 minutes for pickup and 90 for delivery (synced, no refund, not given up) and adds its pending loyalty points. Sends no push. Returns how many moved. service_role only.';

select cron.schedule(
  'complete-paid-orders',
  '*/5 * * * *',
  'select public.complete_paid_orders();'
);

-- ---------------------------------------------------------------------------
-- 2. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_job    record;
  v_pre    jsonb;
  v_role   text;
  v_out    text;
  v_branch uuid := gen_random_uuid();
  v_due    uuid := gen_random_uuid();
  v_early  uuid := gen_random_uuid();
  v_driven uuid := gen_random_uuid();
  r        record;
begin
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'complete-paid-orders';
  if v_job.schedule is distinct from '*/5 * * * *' or v_job.active is distinct from true
     or v_job.command is distinct from 'select public.complete_paid_orders();' then
    raise exception 'VERIFY: unexpected job (% / % / %)', v_job.schedule, v_job.active, v_job.command;
  end if;

  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.complete_paid_orders()', 'execute') then
      raise exception 'VERIFY: % can execute complete_paid_orders()', v_role;
    end if;
  end loop;
  if has_function_privilege('service_role', 'public.complete_paid_orders()', 'execute') is distinct from true then
    raise exception 'VERIFY: service_role cannot execute complete_paid_orders()';
  end if;

  -- CALLED on three made-up orders, in a sub-transaction the raise below undoes,
  -- with any real order that is due.
  begin
    insert into public.branches (id, name_en, name_ar)
    values (v_branch, 'VERIFY-20261221120000', 'VERIFY-20261221120000');
    insert into public.orders (id, order_number, branch_id, order_type, subtotal, total,
                               payment_method, payment_status, paid_at)
    values (v_due,   'VERIFY-20261221120000-due',   v_branch, 'pickup', 1, 1, 'cash', 'paid', now() - interval '46 minutes'),
           (v_early, 'VERIFY-20261221120000-early', v_branch, 'pickup', 1, 1, 'cash', 'paid', now() - interval '44 minutes'),
           (v_driven, 'VERIFY-20261221120000-driven', v_branch, 'delivery', 1, 1, 'cash', 'paid', now() - interval '89 minutes');
    update public.orders set lazywait_sync_state = 'synced' where id in (v_due, v_early, v_driven);
    perform public.complete_paid_orders();
    select string_agg(status::text, ',' order by paid_at) into v_out
      from public.orders where id in (v_due, v_early, v_driven);
    raise exception using errcode = 'P0999', message = coalesce(v_out, 'none');
  exception when sqlstate 'P0999' then
    v_out := sqlerrm;
  end;
  if v_out is distinct from 'received,delivered,received' then
    raise exception 'VERIFY: expected received,delivered,received and got %', v_out;
  end if;

  v_pre := nullif(current_setting('sma_20261221120000.preimage', true), '')::jsonb;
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
