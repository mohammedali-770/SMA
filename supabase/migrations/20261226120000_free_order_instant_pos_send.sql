-- ===========================================================================
-- A free card order is sent to the POS at once
-- (owner request 2026-12-28; docs/LAZYWAIT.md, "Free orders")
-- ===========================================================================
--
-- WHY. An order that costs nothing and was placed with card payment is created
-- by begin_checkout_session itself: there is nothing to pay, so no payment
-- function runs, and those functions are what send a card order to Lazywait at
-- once. Nothing else did, so it waited for the once-a-minute job. Measured
-- 2026-12-28: SM-2026-000129 took 21 s and SM-2026-000130 took 46 s to reach the
-- branch; the 9 orders before them took 4 to 6 s.
--
-- WHAT THIS FILE ADDS. Two functions and one trigger; it redefines nothing.
--   1. kick_lazywait_sync_for_order(uuid): asks lazywait-sync, through pg_net,
--      to send that ONE order. Same address, secret and header as the minute job.
--   2. kick_free_order_pos_send(): the trigger function that calls it.
--   3. orders_kick_free_order_pos_send: AFTER INSERT on orders, only for an
--      online order with a total of 0, already paid and pending for the POS.
--
-- SAFE BECAUSE
--   * pg_net sends only after the transaction commits, so the worker cannot look
--     for an order or its lines before they exist, and a rolled-back order sends
--     nothing.
--   * The worker claims an order before sending it (claim_lazywait_sync_batch,
--     FOR UPDATE SKIP LOCKED), so this and the minute job cannot both send it.
--   * Any failure here is contained: the order is still placed, and the minute
--     job sends it as it does today.
--   * Cash orders and paid card orders never match, so they are sent as before.
--
-- WHAT APPLYING IT DOES. Sends nothing and changes no order. The next free card
-- order goes to the POS within a few seconds. No deploy and no app update.
--
-- ROLLBACK:
--   drop trigger if exists orders_kick_free_order_pos_send on public.orders;
--   drop function if exists public.kick_free_order_pos_send();
--   drop function if exists public.kick_lazywait_sync_for_order(uuid);
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

-- ---------------------------------------------------------------------------
-- 0. Preconditions, and the functions that must not move
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_pre jsonb;
  v_n   integer;
begin
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                       'begin_checkout_session', 'claim_lazywait_sync_batch',
                       'invoke_lazywait_sync_processor');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 6 then raise exception 'PRECONDITION: expected 6 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261226120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Ask the worker to send one order
-- ---------------------------------------------------------------------------
create or replace function public.kick_lazywait_sync_for_order(p_order_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_url    text;
  v_id     bigint;
begin
  if p_order_id is null then return null; end if;

  -- STRICT: two integration rows is a fault the minute job already reports.
  select secret_config ->> 'sync_trigger_secret' into strict v_secret
    from public.integration_settings where provider_type = 'lazywait';
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if v_secret is null or btrim(v_secret) = '' or v_url is null then
    return null;
  end if;

  -- The secret is sent verbatim, as the minute job sends it.
  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/lazywait-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    body := jsonb_build_object('orderId', p_order_id),
    timeout_milliseconds := 60000
  ) into v_id;
  return v_id;
exception when others then
  -- Never fail the order over this. SQLSTATE only: the text could name settings.
  raise warning 'kick_lazywait_sync_for_order: not sent (%)', sqlstate;
  return null;
end;
$$;

revoke all on function public.kick_lazywait_sync_for_order(uuid) from public, anon, authenticated;
grant execute on function public.kick_lazywait_sync_for_order(uuid) to service_role;

comment on function public.kick_lazywait_sync_for_order(uuid) is
  'Asks lazywait-sync to send one order now (pg_net, after commit). Null when it could not ask; the minute job is the backstop. Service role only.';

-- ---------------------------------------------------------------------------
-- 2. The trigger
-- ---------------------------------------------------------------------------
create or replace function public.kick_free_order_pos_send()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.kick_lazywait_sync_for_order(new.id);
  return null;
end;
$$;

revoke all on function public.kick_free_order_pos_send() from public, anon, authenticated;

drop trigger if exists orders_kick_free_order_pos_send on public.orders;
create trigger orders_kick_free_order_pos_send
  after insert on public.orders
  for each row
  when (new.payment_method = 'online'
        and new.payment_status = 'paid'
        and new.total <= 0
        and new.lazywait_sync_state = 'pending')
  execute function public.kick_free_order_pos_send();

-- ---------------------------------------------------------------------------
-- 3. Self-verification
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre  jsonb;
  v_role text;
  v_sig  text;
  r      record;
begin
  if (select count(*) from pg_trigger
       where tgrelid = 'public.orders'::regclass
         and tgname = 'orders_kick_free_order_pos_send'
         and tgenabled = 'O' and not tgisinternal and tgqual is not null) <> 1 then
    raise exception 'VERIFY: the trigger is missing, disabled or unconditional';
  end if;

  foreach v_sig in array array['public.kick_lazywait_sync_for_order(uuid)',
                               'public.kick_free_order_pos_send()'] loop
    foreach v_role in array array['anon', 'authenticated'] loop
      if has_function_privilege(v_role, v_sig, 'execute') is distinct from false then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
  end loop;
  if has_function_privilege('service_role', 'public.kick_lazywait_sync_for_order(uuid)', 'execute')
       is distinct from true then
    raise exception 'VERIFY: service_role cannot execute kick_lazywait_sync_for_order(uuid)';
  end if;

  v_pre := nullif(current_setting('sma_20261226120000.preimage', true), '')::jsonb;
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
