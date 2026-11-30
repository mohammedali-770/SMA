-- ===========================================================================
-- The reconciliation sweep for a captured payment nobody confirmed: its claim
-- query, its pg_cron driver and its (INACTIVE) schedule
-- (audit finding F-X09-001 / H03; design: docs/PAYMENTS.md section 12)
-- ===========================================================================
--
-- THE GAP. Confirming a captured Moyasar payment needs an outside trigger:
-- Moyasar's webhook, the customer's app calling payment-verify, or an
-- administrator's Re-verify. If none of them lands, the attempt stays
-- 'initiated', reads exactly like an abandoned checkout, and no watchdog rule
-- sees it. Since 20261201120000 such an attempt also holds its cart's checkout
-- key, so the customer who paid cannot retry that cart either.
--
-- WHAT THIS FILE ADDS (all of it inert until the owner takes the live steps):
--   1. public.claim_payment_reconcile_batch(p_limit, p_mode, p_dry_run): the
--      attempts that could hold an unconfirmed payment, oldest first, stamped
--      attempts (a payment id is already on them) before the rest. service_role
--      only. With p_dry_run true it READS and writes nothing; otherwise it takes
--      the rows with FOR UPDATE SKIP LOCKED and touches last_verified_at, which is
--      the throttle, so two overlapping runs cannot work the same attempt.
--   2. public.invoke_payment_reconcile_processor(): the pg_cron driver, shaped
--      exactly like invoke_payment_refund_processor. It reads the trigger secret
--      LIVE from integration_settings.secret_config ('reconcile_trigger_secret'),
--      sends it verbatim in x-reconcile-secret, and returns NULL without sending
--      anything unless there is one enabled Moyasar payment row, a non-blank
--      secret and the project URL. It sends dry_run:false, so what it triggers is
--      the real sweep; a hand call that omits the field is a dry run.
--   3. The cron job 'payment-reconcile-sweep', every 5 minutes, created INACTIVE.
--      Turning it on is its own owner approval (cron.alter_job(..., active =>
--      true)), after the function is deployed, the secret exists and one dry run
--      has been read.
--
-- WHAT THIS FILE DOES NOT DO. It redefines no existing function (place_order,
-- compute_order_snapshot and insert_order_from_snapshot are asserted unmoved at
-- the end), writes no row, adds no table, no column and no index (payment_records
-- is tiny, 27 rows when read on 2026-11-30; an index would be unused-index advisor noise), moves no
-- grant on an existing object and refunds nothing.
--
-- WHICH ATTEMPTS THE CLAIM RETURNS. A Moyasar attempt that is 'initiated', has an
-- invoice, is not a recorded duplicate (failure_code duplicate_payment), was opened
-- in the gateway's CURRENT mode (p_mode), and is older than 5 minutes so a
-- payment in flight is left to the normal paths. Either a payment id is already on
-- it (a captured payment, any age) or it is under 24 hours old (a payment that may
-- have settled with no webhook). An attempt is looked at again after 5 minutes, or
-- after 1 hour once it is older than 3 hours, which is the confirmation window
-- (paymentReconcile.ts): beyond it the sweep only flags.
--
-- ROLLBACK (safe, immediate, touches no payment or order):
--   select cron.unschedule('payment-reconcile-sweep');
--   drop function if exists public.invoke_payment_reconcile_processor();
--   drop function if exists public.claim_payment_reconcile_batch(integer, text, boolean);
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).
-- Applying it implies NO deploy: nothing calls these until payment-reconcile is
-- deployed and the job is activated, each its own approval. Deploy order when the
-- owner takes those steps: apply this file FIRST, so the function never calls an
-- RPC that is not there.

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

do $pre$
declare
  v_n   integer;
  v_pre jsonb;
begin
  select count(*) into v_n from cron.job where jobname = 'payment-reconcile-sweep';
  if v_n <> 0 then
    raise exception 'PRECONDITION: a cron job named payment-reconcile-sweep already exists';
  end if;

  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('claim_payment_reconcile_batch', 'invoke_payment_reconcile_processor');
  if v_n <> 0 then
    raise exception 'PRECONDITION: a reconcile function already exists (%)', v_n;
  end if;

  -- Every column the claim reads must exist: a plpgsql body is not name-resolved
  -- at creation, so a wrong name would store cleanly and fail at the first call.
  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'payment_records'
     and column_name in ('id', 'order_id', 'checkout_session_id', 'provider', 'provider_ref',
                         'provider_checkout_ref', 'reference_transaction', 'reference_order',
                         'amount', 'currency', 'mode', 'status', 'failure_code', 'created_at',
                         'last_verified_at');
  if v_n <> 15 then
    raise exception 'PRECONDITION: payment_records is missing a column the claim reads (found % of 15)', v_n;
  end if;

  -- The functions this file must not move, read before anything else runs.
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                       'begin_checkout_session', 'finalize_checkout_session',
                       'invoke_payment_refund_processor');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 6 then raise exception 'PRECONDITION: expected 6 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261202120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. The claim
-- ---------------------------------------------------------------------------
create or replace function public.claim_payment_reconcile_batch(
  p_limit   integer default 20,
  p_mode    text    default null,
  p_dry_run boolean default true
)
returns table (
  id                    uuid,
  order_id              uuid,
  checkout_session_id   uuid,
  provider_ref          text,
  provider_checkout_ref text,
  reference_transaction text,
  reference_order       text,
  amount                numeric,
  currency              text,
  mode                  text,
  status                text,
  created_at            timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 20));
begin
  if coalesce(p_dry_run, true) then
    -- A dry run reads and writes nothing: no lock, no throttle touch.
    return query
      select pr.id, pr.order_id, pr.checkout_session_id, pr.provider_ref, pr.provider_checkout_ref,
             pr.reference_transaction, pr.reference_order, pr.amount, pr.currency, pr.mode,
             pr.status, pr.created_at
        from public.payment_records pr
       where pr.provider = 'moyasar'
         and pr.status = 'initiated'
         and pr.provider_checkout_ref is not null
         and (pr.failure_code is null or pr.failure_code <> 'duplicate_payment')
         and (p_mode is null or pr.mode = p_mode)
         and pr.created_at < now() - interval '5 minutes'
         and (pr.provider_ref is not null or pr.created_at >= now() - interval '24 hours')
         and (pr.last_verified_at is null
              or pr.last_verified_at < now() - case
                   when pr.created_at < now() - interval '3 hours' then interval '1 hour'
                   else interval '5 minutes' end)
       order by (pr.provider_ref is not null) desc, pr.created_at asc
       limit v_limit;
    return;
  end if;

  return query
    with picked as (
      select pr.id
        from public.payment_records pr
       where pr.provider = 'moyasar'
         and pr.status = 'initiated'
         and pr.provider_checkout_ref is not null
         and (pr.failure_code is null or pr.failure_code <> 'duplicate_payment')
         and (p_mode is null or pr.mode = p_mode)
         and pr.created_at < now() - interval '5 minutes'
         and (pr.provider_ref is not null or pr.created_at >= now() - interval '24 hours')
         and (pr.last_verified_at is null
              or pr.last_verified_at < now() - case
                   when pr.created_at < now() - interval '3 hours' then interval '1 hour'
                   else interval '5 minutes' end)
       order by (pr.provider_ref is not null) desc, pr.created_at asc
       limit v_limit
       for update skip locked
    ), touched as (
      update public.payment_records u
         set last_verified_at = now()
        from picked
       where u.id = picked.id
      returning u.id, u.order_id, u.checkout_session_id, u.provider_ref, u.provider_checkout_ref,
                u.reference_transaction, u.reference_order, u.amount, u.currency, u.mode,
                u.status, u.created_at
    )
    select t.id, t.order_id, t.checkout_session_id, t.provider_ref, t.provider_checkout_ref,
           t.reference_transaction, t.reference_order, t.amount, t.currency, t.mode,
           t.status, t.created_at
      from touched t
     order by (t.provider_ref is not null) desc, t.created_at asc;
end;
$$;

-- `from public, anon, authenticated`: this project's default privileges grant
-- EXECUTE on new functions to anon and authenticated DIRECTLY, so `from public`
-- alone leaves them able to call it (CLAUDE.md section 8).
revoke all on function public.claim_payment_reconcile_batch(integer, text, boolean)
  from public, anon, authenticated;
grant execute on function public.claim_payment_reconcile_batch(integer, text, boolean)
  to service_role;

comment on function public.claim_payment_reconcile_batch(integer, text, boolean) is
  'The attempts payment-reconcile examines: Moyasar, initiated, with an invoice, not a recorded duplicate, in the gateway mode p_mode, older than 5 minutes; a stamped attempt at any age or an unstamped one under 24 hours; not looked at within 5 minutes (1 hour once older than 3). p_dry_run (the default) reads only; otherwise FOR UPDATE SKIP LOCKED and last_verified_at is touched. service_role only.';

-- ---------------------------------------------------------------------------
-- 2. The driver
-- ---------------------------------------------------------------------------
create or replace function public.invoke_payment_reconcile_processor()
returns bigint
language plpgsql
security definer
set search_path = public, vault, extensions, net
as $$
declare
  v_row_count      integer;
  v_enabled        boolean;
  v_provider       text;
  v_secret_config  jsonb;
  v_trigger_secret text;
  v_project_url    text;
  v_request_id     bigint;
begin
  -- ---- Preflight, fail closed. Every branch returns NULL without sending. ----
  select count(*) into v_row_count
    from public.integration_settings where provider_type = 'payment';
  if v_row_count <> 1 then
    return null;                                    -- missing or duplicate row
  end if;

  select enabled, provider_name, secret_config
    into v_enabled, v_provider, v_secret_config
    from public.integration_settings where provider_type = 'payment';

  if not coalesce(v_enabled, false) then
    return null;                                    -- provider disabled
  end if;
  if lower(coalesce(v_provider, '')) <> 'moyasar' then
    return null;                                    -- not the Moyasar provider
  end if;

  -- RAW value: btrim only decides blankness; the value SENT is unchanged.
  v_trigger_secret := v_secret_config ->> 'reconcile_trigger_secret';
  if v_secret_config is null
     or v_trigger_secret is null
     or btrim(v_trigger_secret) = '' then
    return null;                                    -- no trigger secret
  end if;

  select decrypted_secret into v_project_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if v_project_url is null then
    return null;                                    -- no project URL
  end if;

  -- ---- Send. Secret passed VERBATIM. dry_run:false is what makes this the real
  -- sweep. Timeout 100 s: the function stops starting attempts after 75 s.
  select net.http_post(
    url := rtrim(v_project_url, '/') || '/functions/v1/payment-reconcile',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reconcile-secret', v_trigger_secret),
    body := jsonb_build_object('limit', 20, 'dry_run', false),
    timeout_milliseconds := 100000
  ) into v_request_id;

  return v_request_id;

exception when others then
  -- An unexpected internal error must not raise out of a cron tick. Nothing was
  -- claimed or confirmed by a driver that failed before sending.
  return null;
end;
$$;

revoke all on function public.invoke_payment_reconcile_processor()
  from public, anon, authenticated;
grant execute on function public.invoke_payment_reconcile_processor()
  to service_role;

comment on function public.invoke_payment_reconcile_processor() is
  'pg_cron driver for payment-reconcile. Fail-closed preflight (one enabled Moyasar payment row, a non-blank reconcile_trigger_secret, the project URL), then one POST with dry_run false. Returns NULL without sending otherwise. The secret is read live and never copied into cron.job or any table.';

-- ---------------------------------------------------------------------------
-- 3. The schedule, created INACTIVE
-- ---------------------------------------------------------------------------
select cron.schedule(
  'payment-reconcile-sweep',
  '*/5 * * * *',
  'select public.invoke_payment_reconcile_processor();'
);
select cron.alter_job(
  (select jobid from cron.job where jobname = 'payment-reconcile-sweep'),
  active => false
);

-- ---------------------------------------------------------------------------
-- 4. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_n     integer;
  v_job   record;
  v_src   text;
  v_pre   jsonb;
  v_rows  integer;
  r       record;
begin
  -- ---- the job exists exactly once, on its schedule and command, and is OFF ----
  select count(*) into v_n from cron.job where jobname = 'payment-reconcile-sweep';
  if v_n <> 1 then raise exception 'VERIFY: expected one payment-reconcile-sweep job, found %', v_n; end if;
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'payment-reconcile-sweep';
  if v_job.schedule is distinct from '*/5 * * * *' then
    raise exception 'VERIFY: unexpected schedule %', v_job.schedule;
  end if;
  if v_job.active is distinct from false then
    raise exception 'VERIFY: payment-reconcile-sweep must be created INACTIVE (active = %)', v_job.active;
  end if;
  if v_job.command is distinct from 'select public.invoke_payment_reconcile_processor();' then
    raise exception 'VERIFY: unexpected command %', v_job.command;
  end if;

  -- ---- one overload each, definer, grants on BOTH client roles -----------------
  for r in select * from (values
      ('claim_payment_reconcile_batch'), ('invoke_payment_reconcile_processor')) as t(fn)
  loop
    select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = r.fn;
    if v_n <> 1 then raise exception 'VERIFY: expected one % , found %', r.fn, v_n; end if;
    if not (select p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = r.fn) then
      raise exception 'VERIFY: % is not SECURITY DEFINER', r.fn;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.claim_payment_reconcile_batch(integer, text, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.claim_payment_reconcile_batch(integer, text, boolean)', 'execute') then
    raise exception 'VERIFY: a client role can execute claim_payment_reconcile_batch';
  end if;
  if not has_function_privilege('service_role', 'public.claim_payment_reconcile_batch(integer, text, boolean)', 'execute') then
    raise exception 'VERIFY: service_role cannot execute claim_payment_reconcile_batch';
  end if;
  if has_function_privilege('anon', 'public.invoke_payment_reconcile_processor()', 'execute')
     or has_function_privilege('authenticated', 'public.invoke_payment_reconcile_processor()', 'execute') then
    raise exception 'VERIFY: a client role can execute invoke_payment_reconcile_processor';
  end if;
  if not has_function_privilege('service_role', 'public.invoke_payment_reconcile_processor()', 'execute') then
    raise exception 'VERIFY: service_role cannot execute invoke_payment_reconcile_processor';
  end if;

  -- ---- the claim's rules are statements, with comments stripped ---------------
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'claim_payment_reconcile_batch';
  v_src := regexp_replace(v_src, '--[^\n]*', '', 'g');
  for r in select * from (values
      ('moyasar only',          'pr.provider = ''moyasar'''),
      ('initiated only',        'pr.status = ''initiated'''),
      ('needs an invoice',      'pr.provider_checkout_ref is not null'),
      ('recorded duplicate out','pr.failure_code <> ''duplicate_payment'''),
      ('gateway mode',          'pr.mode = p_mode'),
      ('5 minute floor',        'pr.created_at < now() - interval ''5 minutes'''),
      ('stamped or recent',     'pr.provider_ref is not null or pr.created_at >= now() - interval ''24 hours'''),
      ('throttle',              'pr.last_verified_at < now() - case'),
      ('stamped first',         'order by (pr.provider_ref is not null) desc'),
      ('skip locked',           'for update skip locked'),
      ('dry run reads only',    'if coalesce(p_dry_run, true) then'),
      ('batch ceiling',         'least(coalesce(p_limit, 20), 20)')
    ) as t(label, needle)
  loop
    if position(r.needle in v_src) = 0 then
      raise exception 'VERIFY: claim_payment_reconcile_batch lost: %', r.label;
    end if;
  end loop;
  select count(*) into v_n from regexp_matches(v_src, 'for update skip locked', 'g');
  if v_n <> 1 then raise exception 'VERIFY: expected exactly one locking read, found %', v_n; end if;

  -- ---- the driver sends what the function expects ------------------------------
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'invoke_payment_reconcile_processor';
  v_src := regexp_replace(v_src, '--[^\n]*', '', 'g');
  for r in select * from (values
      ('moyasar gate',   'lower(coalesce(v_provider, '''')) <> ''moyasar'''),
      ('secret key',     'v_secret_config ->> ''reconcile_trigger_secret'''),
      ('header',         '''x-reconcile-secret'', v_trigger_secret'),
      ('function url',   '/functions/v1/payment-reconcile'),
      ('real sweep',     '''dry_run'', false'),
      ('fail closed',    'exception when others then')
    ) as t(label, needle)
  loop
    if position(r.needle in v_src) = 0 then
      raise exception 'VERIFY: invoke_payment_reconcile_processor lost: %', r.label;
    end if;
  end loop;

  -- ---- CALLED, not only stored: a plpgsql body is not name-resolved at creation.
  -- The dry run is read-only, so this is safe against real data too. Any error
  -- (an unresolved column above all) aborts the apply.
  select count(*) into v_rows from public.claim_payment_reconcile_batch(20, null, true);
  select count(*) into v_rows from public.claim_payment_reconcile_batch(20, 'live', true);

  -- ---- nothing else moved ------------------------------------------------------
  v_pre := nullif(current_setting('sma_20261202120000.preimage', true), '')::jsonb;
  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 6 then raise exception 'VERIFY: expected 6 pre-images, recorded %', v_n; end if;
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
