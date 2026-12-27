-- ===========================================================================
-- A cash order paid at the till, or to the driver, becomes PAID in the app
-- (owner request 2026-12-27; docs/LAZYWAIT.md, "Payments taken at the till")
-- ===========================================================================
--
-- WHY. A "cash" order is paid at the branch or on delivery, and staff record it
-- in Lazywait, by cash or by card. Nothing told the app, so the order stayed
-- "cash payment required" for ever. Measured 2026-12-27: two of that day's
-- orders were paid in Lazywait and pending here.
--
-- WHAT THIS FILE ADDS:
--   1. public.pos_payment_checks: one row per order that has been looked up.
--      Closed to client roles.
--   2. public.pos_payment_checks_due(): which orders are due for a look.
--   3. public.claim_pos_payment_checks(int): the edge function takes them.
--   4. public.record_pos_payment(uuid): sets payment_status = 'paid' on one
--      eligible CASH order, and says whether to tell the customer.
--   5. public.run_pos_payment_sync_if_due(): starts lazywait-payment-sync when
--      an order is due. The cron job 'lazywait-payment-sync' calls it every
--      minute; a tick with nothing due contacts nobody. Created INACTIVE.
--   6. public.request_pos_payment_check(text): lazywait-webhook calls it for a
--      signed order.paid event.
--
-- WHICH ORDERS. payment_method 'cash', not paid, not cancelled, accepted by the
-- POS (synced, with a usable reference), created in the last 48 hours. An online
-- order is never touched: only a verified Moyasar payment may mark it paid.
--
-- WHEN AN ORDER IS DUE. On an order.paid event, at once and again on a later
-- tick. Without one: every 15 minutes for the first 3 hours, then every 3 hours.
-- That is at most 27 requests for an order nobody ever pays, and none after it
-- is paid (the Lazywait plan is 100,000 a month).
--
-- NOTHING IN A WEBHOOK IS BELIEVED. An event only asks for a look; the paid
-- state comes from Lazywait's own order, read with our key.
--
-- WHAT IT DOES NOT DO. It redefines no existing function (four are asserted
-- unmoved, the money path among them), changes no order when applied, and sends
-- no message itself.
--
-- ROLLBACK (safe, immediate; orders already marked paid stay paid):
--   select cron.unschedule('lazywait-payment-sync');
--   drop function if exists public.request_pos_payment_check(text);
--   drop function if exists public.run_pos_payment_sync_if_due();
--   drop function if exists public.record_pos_payment(uuid);
--   drop function if exists public.claim_pos_payment_checks(integer);
--   drop function if exists public.pos_payment_checks_due();
--   drop table if exists public.pos_payment_checks;
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).
-- Order: apply this file, deploy push-dispatch, lazywait-payment-sync and
-- lazywait-webhook, then switch the job on.

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_n   integer;
  v_pre jsonb;
begin
  if to_regprocedure('public.lazywait_pos_ref_is_usable(text)') is null then
    raise exception 'PRECONDITION: lazywait_pos_ref_is_usable(text) is missing';
  end if;
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot',
                       'admin_set_order_status', 'invoke_lazywait_sync_processor');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 4 then raise exception 'PRECONDITION: expected 4 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261220120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. What has been looked up
-- ---------------------------------------------------------------------------
create table public.pos_payment_checks (
  order_id     uuid primary key references public.orders (id) on delete cascade,
  requested_at timestamptz,
  checked_at   timestamptz,
  recorded_at  timestamptz
);
comment on table public.pos_payment_checks is
  'Per cash order: when a Lazywait order.paid event asked for a payment check, when one last ran, and when the payment was recorded. Closed to client roles.';

alter table public.pos_payment_checks enable row level security;
revoke all on table public.pos_payment_checks from public, anon, authenticated;
grant select on table public.pos_payment_checks to service_role;

-- ---------------------------------------------------------------------------
-- 2. Which orders are due, the ones an event named first
-- ---------------------------------------------------------------------------
create function public.pos_payment_checks_due()
returns table (order_id uuid, lazywait_ref text, lazywait_branch_id text)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.lazywait_ref, b.lazywait_branch_id
    from public.orders o
    join public.branches b on b.id = o.branch_id
    left join public.pos_payment_checks c on c.order_id = o.id
   where o.payment_method = 'cash'
     and o.payment_status <> 'paid'
     and o.status <> 'cancelled'
     and o.lazywait_sync_state = 'synced'
     and public.lazywait_pos_ref_is_usable(o.lazywait_ref)
     and btrim(coalesce(b.lazywait_branch_id, '')) <> ''
     and o.created_at > now() - interval '48 hours'
     and (
       -- An event: until a check has run 20 s or more after it, so one that ran
       -- before Lazywait's own data caught up is repeated once.
       (c.requested_at is not null
        and (c.checked_at is null
             or (c.checked_at < c.requested_at + interval '20 seconds'
                 and c.checked_at < now() - interval '15 seconds')))
       -- No event: the timer, counted from the order until the first look.
       or coalesce(c.checked_at, o.created_at) <= now() - case
            when o.created_at > now() - interval '3 hours' then interval '15 minutes'
            else interval '3 hours' end
     )
   order by (c.requested_at is not null) desc, c.checked_at nulls first, o.created_at
$$;

revoke all on function public.pos_payment_checks_due() from public, anon, authenticated;
grant execute on function public.pos_payment_checks_due() to service_role;
comment on function public.pos_payment_checks_due() is
  'Cash orders whose payment should be looked up in Lazywait now. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. Take them: the clock moves first, so a failed look waits its turn
-- ---------------------------------------------------------------------------
create function public.claim_pos_payment_checks(p_limit integer default 5)
returns table (order_id uuid, lazywait_ref text, lazywait_branch_id text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  -- One claimer at a time, so two overlapping runs cannot take the same order.
  perform pg_advisory_xact_lock(hashtext('claim_pos_payment_checks'));
  return query
  with due as (
    select d.* from public.pos_payment_checks_due() d
     limit least(greatest(coalesce(p_limit, 5), 1), 20)
  ), taken as (
    insert into public.pos_payment_checks as c (order_id, checked_at)
    select due.order_id, clock_timestamp() from due
    on conflict (order_id) do update set checked_at = excluded.checked_at
    returning c.order_id
  )
  select due.order_id, due.lazywait_ref, due.lazywait_branch_id
    from due join taken on taken.order_id = due.order_id;
end;
$$;

revoke all on function public.claim_pos_payment_checks(integer) from public, anon, authenticated;
grant execute on function public.claim_pos_payment_checks(integer) to service_role;
comment on function public.claim_pos_payment_checks(integer) is
  'lazywait-payment-sync takes the orders that are due and stamps checked_at. service_role only.';

-- ---------------------------------------------------------------------------
-- 4. Record one payment
-- ---------------------------------------------------------------------------
create function public.record_pos_payment(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  -- The same rule as pos_payment_checks_due, re-read under the lock: the order
  -- may have been cancelled or recorded while Lazywait was being asked.
  if v_order.id is null
     or v_order.payment_method is distinct from 'cash'
     or v_order.payment_status = 'paid'
     or v_order.status = 'cancelled'
     or v_order.lazywait_sync_state is distinct from 'synced' then
    return jsonb_build_object('recorded', false, 'notify', false);
  end if;

  update public.orders
     set payment_status = 'paid', paid_at = now(), updated_at = now()
   where id = p_order_id;

  insert into public.pos_payment_checks as c (order_id, checked_at, recorded_at)
  values (p_order_id, now(), now())
  on conflict (order_id) do update set recorded_at = excluded.recorded_at;

  -- A payment found hours later (a late till entry, or the first run after this
  -- went live) is recorded without a message, so nobody is woken by old news.
  return jsonb_build_object(
    'recorded', true,
    'notify', v_order.created_at > now() - interval '3 hours');
end;
$$;

revoke all on function public.record_pos_payment(uuid) from public, anon, authenticated;
grant execute on function public.record_pos_payment(uuid) to service_role;
comment on function public.record_pos_payment(uuid) is
  'Marks one synced, uncancelled CASH order paid after lazywait-payment-sync read is_paid = true from Lazywait. Never an online order. Returns {recorded, notify}. service_role only.';

-- ---------------------------------------------------------------------------
-- 5. Start the edge function when an order is due
-- ---------------------------------------------------------------------------
create function public.run_pos_payment_sync_if_due()
returns boolean
language plpgsql
security definer
set search_path = public, vault, extensions, net
as $$
declare
  v_row_count      integer;
  v_enabled        boolean;
  v_trigger_secret text;
  v_project_url    text;
  v_request_id     bigint;
begin
  if not exists (select 1 from public.pos_payment_checks_due()) then
    return false;
  end if;

  select count(*) into v_row_count
    from public.integration_settings where provider_type = 'lazywait';
  if v_row_count <> 1 then return false; end if;      -- missing or duplicate row

  select enabled, secret_config ->> 'sync_trigger_secret'
    into v_enabled, v_trigger_secret
    from public.integration_settings where provider_type = 'lazywait';
  if not coalesce(v_enabled, false) or btrim(coalesce(v_trigger_secret, '')) = '' then
    return false;                                     -- disabled, or no secret
  end if;

  select decrypted_secret into v_project_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if v_project_url is null then return false; end if; -- no project URL

  select net.http_post(
    url := rtrim(v_project_url, '/') || '/functions/v1/lazywait-payment-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', v_trigger_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_request_id;
  return v_request_id is not null;
end;
$$;

revoke all on function public.run_pos_payment_sync_if_due() from public, anon, authenticated;
grant execute on function public.run_pos_payment_sync_if_due() to service_role;
comment on function public.run_pos_payment_sync_if_due() is
  'pg_cron, every minute: one POST to lazywait-payment-sync when a cash order is due for a payment check, nothing otherwise. service_role only.';

select cron.schedule(
  'lazywait-payment-sync',
  '* * * * *',
  'select public.run_pos_payment_sync_if_due();'
);
select cron.alter_job(
  (select jobid from cron.job where jobname = 'lazywait-payment-sync'),
  active => false
);

-- ---------------------------------------------------------------------------
-- 6. A signed order.paid event asks for a check
-- ---------------------------------------------------------------------------
create function public.request_pos_payment_check(p_ref text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  -- Lazywait sends this for every order of every branch and channel. One that is
  -- not a waiting cash order of ours is ignored here, and nobody is contacted.
  insert into public.pos_payment_checks as c (order_id, requested_at)
  select o.id, clock_timestamp()
    from public.orders o
   where o.lazywait_ref = p_ref
     and o.payment_method = 'cash'
     and o.payment_status <> 'paid'
     and o.status <> 'cancelled'
  on conflict (order_id) do update set requested_at = excluded.requested_at;
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;
  perform public.run_pos_payment_sync_if_due();
  return true;
end;
$$;

revoke all on function public.request_pos_payment_check(text) from public, anon, authenticated;
grant execute on function public.request_pos_payment_check(text) to service_role;
comment on function public.request_pos_payment_check(text) is
  'lazywait-webhook, on a signed order.paid event: asks for a payment check of the matching cash order and starts it. False when the reference is not a waiting cash order of ours. service_role only.';

-- ---------------------------------------------------------------------------
-- 7. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_job   record;
  v_n     integer;
  v_pre   jsonb;
  v_sig   text;
  v_role  text;
  r       record;
begin
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'lazywait-payment-sync';
  if v_job.schedule is distinct from '* * * * *' or v_job.active is distinct from false
     or v_job.command is distinct from 'select public.run_pos_payment_sync_if_due();' then
    raise exception 'VERIFY: unexpected job (% / % / %)', v_job.schedule, v_job.active, v_job.command;
  end if;

  foreach v_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(v_role, 'public.pos_payment_checks', 'select, insert, update, delete') then
      raise exception 'VERIFY: % can reach pos_payment_checks', v_role;
    end if;
    foreach v_sig in array array['public.pos_payment_checks_due()',
                                 'public.claim_pos_payment_checks(integer)',
                                 'public.record_pos_payment(uuid)',
                                 'public.run_pos_payment_sync_if_due()',
                                 'public.request_pos_payment_check(text)'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
      if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
        raise exception 'VERIFY: service_role cannot execute %', v_sig;
      end if;
    end loop;
  end loop;

  -- CALLED, not only stored: a plpgsql body is not name-resolved at creation.
  -- None of these calls can match an order, so nothing is changed or sent.
  if public.record_pos_payment(gen_random_uuid()) is distinct from
     '{"recorded": false, "notify": false}'::jsonb then
    raise exception 'VERIFY: an unknown order was recorded';
  end if;
  if public.request_pos_payment_check('no-such-ref-' || gen_random_uuid()) is distinct from false then
    raise exception 'VERIFY: an unknown reference was accepted';
  end if;
  select count(*) into v_n from public.pos_payment_checks_due();
  select count(*) into v_n from public.pos_payment_checks;
  if v_n <> 0 then raise exception 'VERIFY: applying this recorded % checks', v_n; end if;

  v_pre := nullif(current_setting('sma_20261220120000.preimage', true), '')::jsonb;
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
