-- ===========================================================================
-- Fewer order checks in Lazywait: when something changes, not every 2 minutes
-- (owner request 2027-01-01; docs/LAZYWAIT.md, "Order status from Lazywait")
-- ===========================================================================
--
-- WHY. Every open order was read about every 2 minutes for 90 minutes. That was
-- about 10,500 requests on 31 December 2026 and as many on 1 January 2027, against
-- a plan of 100,000 a month, and at busy times more than the 60 a minute Lazywait
-- allows (224 refusals on 1 January).
--
-- WHAT THE EVENTS DO, measured on those two days: each step staff marked and each
-- payment was announced by a Lazywait event, and recorded within seconds of it,
-- except about 1 payment in 60, which only the timer found. "Driver pickup" was
-- never marked on those days, so its event is not proven; the timer covers it.
--
-- WHAT THIS FILE CHANGES
--   1. pos_payment_checks_due():
--      - the timer is 30 minutes since the last look, for the first 3 hours
--        (it was 110 seconds, then 10 or 15 minutes). After 3 hours an unpaid cash
--        order is still read every 3 hours until 48 hours, as before;
--      - an event is still answered at once and looked at a second time, in case
--        the first look failed or Lazywait's own data was late. The second look is
--        now skipped when the first one changed the order and no cash payment is
--        missing;
--      - orders an event just named go first. Before, any order ever named did.
--   2. claim_pos_payment_checks(int): at most 40 reads in any minute, so
--      20 of the 60 stay for sending orders and for the snooze check. Every read
--      counts, also a second one of the same order, so each row keeps the times of
--      its reads in the last minute (new column pos_payment_checks.looks).
-- The first look, 20 seconds after the POS took an order, is as it was.
--
-- THE COST. When an event never comes, the step or payment shows here up to 30
-- minutes late instead of 2.
--
-- It changes no order and sends nothing. No deploy: both signatures are the same.
-- It drops nothing. ROLLBACK: re-run pos_payment_checks_due from 20261225120000 and
-- claim_pos_payment_checks from 20261220120000 with "create or replace". The new
-- column can stay: nothing else reads it.
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

do $pre$
declare v_pre jsonb;
begin
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.pos_payment_checks_due()'))
       is distinct from 'a475d01678530a42cc6ad4f7e0adbba3'
     or (select md5(prosrc) from pg_proc where oid = to_regprocedure('public.claim_pos_payment_checks(integer)'))
       is distinct from 'e4e9e4f9ab41e7f7ca1a42a8652ca8bc' then
    raise exception 'PRECONDITION: a function this file replaces is not the one it was written against';
  end if;
  select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))) into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'record_pos_order_state',
                       'request_pos_payment_check', 'run_pos_payment_sync_if_due');
  if (select count(*) from jsonb_object_keys(v_pre)) <> 5 then
    raise exception 'PRECONDITION: expected 5 unmoved functions';
  end if;
  perform set_config('sma_20270105120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Which orders are due, the ones an event just named first
-- ---------------------------------------------------------------------------
create or replace function public.pos_payment_checks_due()
returns table (order_id uuid, lazywait_ref text, lazywait_branch_id text)
language sql
stable
security definer
set search_path = public
as $$
  with waiting as (
    select o.id, o.lazywait_ref, b.lazywait_branch_id, o.created_at, o.updated_at,
           greatest(o.created_at, o.synced_at) as sent_at,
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
  ), looked as (
    select w.*, c.checked_at,
           -- An event is answered by a look after it, and by a second one 20 s or
           -- more after it: the first may have failed, or come before Lazywait's own
           -- data caught up. No second look when the first changed the order, unless
           -- a cash payment is missing: that one is often made in the same moment.
           c.requested_at is not null
             and (c.checked_at is null
                  or c.checked_at < c.requested_at
                  or (c.checked_at < c.requested_at + interval '20 seconds'
                      and c.checked_at < now() - interval '15 seconds'
                      and (w.unpaid or w.updated_at <= c.checked_at))) as named
      from waiting w
      left join public.pos_payment_checks c on c.order_id = w.id
     where w.open or w.unpaid
  )
  select l.id, l.lazywait_ref, l.lazywait_branch_id
    from looked l
   where l.named
      -- No event: the first look at an open order, 20 seconds after it reached the
      -- POS (its confirmation message goes out in the first second).
      or (l.open and l.checked_at is null and l.sent_at <= now() - interval '20 seconds')
      -- Then the timer, for an event that never came.
      or coalesce(l.checked_at, l.sent_at) <= now() - case
           when l.created_at > now() - interval '3 hours' then interval '30 minutes'
           else interval '3 hours' end
   order by l.named desc, l.checked_at nulls first, l.created_at
$$;

-- ---------------------------------------------------------------------------
-- 2. Take them, at most 40 in any minute
-- ---------------------------------------------------------------------------
alter table public.pos_payment_checks
  add column looks timestamptz[] not null default '{}';
comment on column public.pos_payment_checks.looks is
  'When this order was read in Lazywait, kept for one minute: the 40 a minute limit counts these.';

create or replace function public.claim_pos_payment_checks(p_limit integer default 5)
returns table (order_id uuid, lazywait_ref text, lazywait_branch_id text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_room integer;
begin
  -- One claimer at a time, so two overlapping runs cannot take the same order.
  perform pg_advisory_xact_lock(hashtext('claim_pos_payment_checks'));
  -- Lazywait allows 60 requests a minute for everything we do. Orders left here
  -- wait for the next tick, 30 seconds later.
  select 40 - count(*) into v_room
    from public.pos_payment_checks c, unnest(c.looks) as look
   where c.checked_at > clock_timestamp() - interval '1 minute'
     and look > clock_timestamp() - interval '1 minute';
  return query
  with due as (
    select d.* from public.pos_payment_checks_due() d
     limit greatest(least(greatest(coalesce(p_limit, 5), 1), 20, v_room), 0)
  ), taken as (
    insert into public.pos_payment_checks as c (order_id, checked_at, looks)
    select due.order_id, clock_timestamp(), array[clock_timestamp()] from due
    on conflict (order_id) do update
      set checked_at = excluded.checked_at,
          looks = excluded.looks || array(select look from unnest(c.looks) as look
                                           where look > clock_timestamp() - interval '1 minute')
    returning c.order_id
  )
  select due.order_id, due.lazywait_ref, due.lazywait_branch_id
    from due join taken on taken.order_id = due.order_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_sig  text;
  v_out  text;
  v_pre  jsonb;
  v_br   uuid := gen_random_uuid();
  r      record;
begin
  foreach v_sig in array array['public.pos_payment_checks_due()',
                               'public.claim_pos_payment_checks(integer)'] loop
    if has_function_privilege('anon', v_sig, 'execute')
       or has_function_privilege('authenticated', v_sig, 'execute')
       or has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
      raise exception 'VERIFY: wrong grants on %', v_sig;
    end if;
  end loop;

  -- CALLED, on made-up orders in a sub-transaction the raise below undoes:
  -- a (looked at 5 minutes ago) waits, b (31 minutes ago) is due.
  begin
    insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
    values (v_br, 'VERIFY-20270105120000', 'VERIFY-20270105120000', 'VERIFY');
    insert into public.orders (order_number, branch_id, order_type, subtotal, total, payment_method)
    values ('VERIFY-20270105120000-a', v_br, 'pickup', 1, 1, 'cash'),
           ('VERIFY-20270105120000-b', v_br, 'pickup', 1, 1, 'cash');
    update public.orders
       set lazywait_sync_state = 'synced', lazywait_ref = 'verify-' || id, created_at = now() - interval '1 hour'
     where branch_id = v_br;
    insert into public.pos_payment_checks (order_id, checked_at)
    select id, now() - case when order_number like '%-a' then interval '5 minutes' else interval '31 minutes' end
      from public.orders where branch_id = v_br;
    select string_agg(right(o.order_number, 1), ',') into v_out
      from public.pos_payment_checks_due() d join public.orders o on o.id = d.order_id
     where o.branch_id = v_br;
    perform 1 from public.claim_pos_payment_checks(20);
    raise exception using errcode = 'P0999', message = coalesce(v_out, 'none');
  exception when sqlstate 'P0999' then
    v_out := sqlerrm;
  end;
  if v_out is distinct from 'b' then
    raise exception 'VERIFY: unexpected orders due: %', v_out;
  end if;

  v_pre := nullif(current_setting('sma_20270105120000.preimage', true), '')::jsonb;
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
