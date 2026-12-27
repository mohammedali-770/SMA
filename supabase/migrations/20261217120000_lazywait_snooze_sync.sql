-- ===========================================================================
-- A size snoozed in Lazywait stops selling in the app at that branch
-- (owner request 2026-12-27; docs/LAZYWAIT.md, "Snoozed items")
-- ===========================================================================
--
-- WHAT THIS FILE ADDS (inert until the owner takes the live steps):
--   1. public.apply_lazywait_snoozes(p_closures jsonb, p_seen_prices text[]):
--      service_role only. Makes branch_variant_availability agree with what
--      Lazywait says is snoozed now. p_closures is [{branch, price, until}] in
--      Lazywait's own ids; p_seen_prices is every price id in Lazywait's answer.
--   2. public.invoke_lazywait_snooze_sync(): the pg_cron driver, shaped like
--      invoke_payment_reconcile_processor. NULL without sending unless there is
--      one enabled lazywait row, a non-blank sync_trigger_secret and the project
--      URL. The secret is read live and never stored.
--   3. The cron job 'lazywait-snooze-sync', every 2 minutes, created INACTIVE.
--      Turning it on is its own owner approval, after the function is deployed.
--
-- THE RULES THE FIRST FUNCTION KEEPS:
--   - a closure staff made in our console (source 'manual') is never changed;
--   - it reopens only a row it closed itself (source 'lazywait'), and only when
--     that size was in Lazywait's answer: a size missing from the answer is
--     unknown, and its own end time still reopens it;
--   - every closure must carry a future end time, so if this link ever stops,
--     branch_availability_sweep still reopens everything it closed;
--   - a row is written only when something changes, so the audit history and the
--     console's live signal are not filled by a run that found nothing new.
--   A size staff reopen in our console while Lazywait still has it snoozed is
--   closed again by the next run: the snooze has to be ended in Lazywait.
--
-- WHAT IT DOES NOT DO. It redefines no existing function (six are asserted
-- unmoved, the money path among them), adds no table or column and writes no row.
--
-- ROLLBACK (safe, immediate):
--   select cron.unschedule('lazywait-snooze-sync');
--   update public.branch_variant_availability set is_available = true
--    where source = 'lazywait' and not is_available;
--   drop function if exists public.invoke_lazywait_snooze_sync();
--   drop function if exists public.apply_lazywait_snoozes(jsonb, text[]);
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).
-- Order: apply this file, deploy lazywait-snooze-sync, then activate the job.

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
  select count(*) into v_n from cron.job where jobname = 'lazywait-snooze-sync';
  if v_n <> 0 then
    raise exception 'PRECONDITION: a cron job named lazywait-snooze-sync already exists';
  end if;

  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('apply_lazywait_snoozes', 'invoke_lazywait_snooze_sync');
  if v_n <> 0 then
    raise exception 'PRECONDITION: a snooze-sync function already exists (%)', v_n;
  end if;

  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'set_variant_snooze',
                       'clear_variant_snooze', 'branch_availability_sweep',
                       'invoke_lazywait_sync_processor');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 6 then raise exception 'PRECONDITION: expected 6 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261217120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Apply Lazywait's snoozes
-- ---------------------------------------------------------------------------
create function public.apply_lazywait_snoozes(
  p_closures    jsonb,
  p_seen_prices text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_closed   integer;
  v_reopened integer;
begin
  -- An unusable argument means "unknown", never "nothing is snoozed".
  if p_closures is null or jsonb_typeof(p_closures) <> 'array' then
    raise exception 'closures must be an array' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_seen_prices), 0) = 0 then
    raise exception 'the prices Lazywait answered with are required' using errcode = '22023';
  end if;

  -- Two overlapping runs would otherwise each reopen what the other closed.
  perform pg_advisory_xact_lock(hashtext('apply_lazywait_snoozes'));
  perform set_config('sma.availability_note', 'Snoozed in Lazywait', true);

  with wanted as (
    select b.id as branch_id, v.id as variant_id, max(c.until) as until
      from jsonb_to_recordset(p_closures) as c(branch text, price text, until timestamptz)
      join public.branches b on b.lazywait_branch_id = c.branch
      join public.product_variants v on v.lazywait_price_id = c.price and v.is_active
     where c.until > now()
     group by b.id, v.id
  ), written as (
    insert into public.branch_variant_availability as a
      (branch_id, variant_id, is_available, snoozed_until, reason_code, source)
    select w.branch_id, w.variant_id, false, w.until, 'out_of_stock', 'lazywait'
      from wanted w
    on conflict (branch_id, variant_id) do update
      set is_available  = false,
          snoozed_until = excluded.snoozed_until,
          reason_code   = excluded.reason_code,
          source        = 'lazywait'
      where a.is_available
         or (a.source = 'lazywait' and a.snoozed_until is distinct from excluded.snoozed_until)
    returning 1
  )
  select count(*) into v_closed from written;

  update public.branch_variant_availability a
     set is_available = true
    from public.branches b, public.product_variants v
   where b.id = a.branch_id
     and v.id = a.variant_id
     and a.source = 'lazywait'
     and not a.is_available
     and v.lazywait_price_id = any (p_seen_prices)
     and not exists (
       select 1
         from jsonb_to_recordset(p_closures) as c(branch text, price text, until timestamptz)
        where c.branch = b.lazywait_branch_id
          and c.price = v.lazywait_price_id
          and c.until > now());
  get diagnostics v_reopened = row_count;

  perform set_config('sma.availability_note', '', true);

  return jsonb_build_object(
    'closed', v_closed,
    'reopened', v_reopened,
    'in_effect', (select count(*) from public.branch_variant_availability
                   where source = 'lazywait' and not is_available));
end;
$$;

-- `from public, anon, authenticated`: default privileges here grant EXECUTE on
-- new functions to the client roles directly (CLAUDE.md section 8).
revoke all on function public.apply_lazywait_snoozes(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.apply_lazywait_snoozes(jsonb, text[]) to service_role;

comment on function public.apply_lazywait_snoozes(jsonb, text[]) is
  'Makes branch_variant_availability agree with the sizes Lazywait has snoozed now. Never changes a manual closure; reopens only rows it closed (source lazywait) whose size was in the answer; every closure carries its end time. service_role only (lazywait-snooze-sync).';

-- ---------------------------------------------------------------------------
-- 2. The driver
-- ---------------------------------------------------------------------------
create function public.invoke_lazywait_snooze_sync()
returns bigint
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
  select count(*) into v_row_count
    from public.integration_settings where provider_type = 'lazywait';
  if v_row_count <> 1 then
    return null;                                    -- missing or duplicate row
  end if;

  select enabled, secret_config ->> 'sync_trigger_secret'
    into v_enabled, v_trigger_secret
    from public.integration_settings where provider_type = 'lazywait';
  if not coalesce(v_enabled, false) or btrim(coalesce(v_trigger_secret, '')) = '' then
    return null;                                    -- disabled, or no secret
  end if;

  select decrypted_secret into v_project_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if v_project_url is null then
    return null;                                    -- no project URL
  end if;

  -- 60 s: two GETs of at most 20 s each, in parallel, then one RPC.
  select net.http_post(
    url := rtrim(v_project_url, '/') || '/functions/v1/lazywait-snooze-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', v_trigger_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_request_id;
  return v_request_id;

exception when others then
  return null;                                      -- a cron tick never raises
end;
$$;

revoke all on function public.invoke_lazywait_snooze_sync() from public, anon, authenticated;
grant execute on function public.invoke_lazywait_snooze_sync() to service_role;

comment on function public.invoke_lazywait_snooze_sync() is
  'pg_cron driver for lazywait-snooze-sync. Fail-closed preflight (one enabled lazywait row, a non-blank sync_trigger_secret, the project URL), then one POST. NULL without sending otherwise.';

-- ---------------------------------------------------------------------------
-- 3. The schedule, created INACTIVE
-- ---------------------------------------------------------------------------
select cron.schedule(
  'lazywait-snooze-sync',
  '*/2 * * * *',
  'select public.invoke_lazywait_snooze_sync();'
);
select cron.alter_job(
  (select jobid from cron.job where jobname = 'lazywait-snooze-sync'),
  active => false
);

-- ---------------------------------------------------------------------------
-- 4. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_job    record;
  v_n      integer;
  v_pre    jsonb;
  v_before integer;
  v_res    jsonb;
  r        record;
begin
  select count(*) into v_n from cron.job where jobname = 'lazywait-snooze-sync';
  if v_n <> 1 then raise exception 'VERIFY: expected one lazywait-snooze-sync job, found %', v_n; end if;
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'lazywait-snooze-sync';
  if v_job.schedule is distinct from '*/2 * * * *'
     or v_job.command is distinct from 'select public.invoke_lazywait_snooze_sync();' then
    raise exception 'VERIFY: unexpected job (% / %)', v_job.schedule, v_job.command;
  end if;
  if v_job.active is distinct from false then
    raise exception 'VERIFY: lazywait-snooze-sync must be created INACTIVE (active = %)', v_job.active;
  end if;

  for r in select * from (values
      ('public.apply_lazywait_snoozes(jsonb, text[])'),
      ('public.invoke_lazywait_snooze_sync()')) as t(sig)
  loop
    if has_function_privilege('anon', r.sig, 'execute')
       or has_function_privilege('authenticated', r.sig, 'execute') then
      raise exception 'VERIFY: a client role can execute %', r.sig;
    end if;
    if has_function_privilege('service_role', r.sig, 'execute') is distinct from true then
      raise exception 'VERIFY: service_role cannot execute %', r.sig;
    end if;
  end loop;

  -- CALLED, not only stored: a plpgsql body is not name-resolved at creation. No
  -- branch or price has these ids, so on real data it can match nothing.
  select count(*) into v_before from public.branch_variant_availability;
  v_res := public.apply_lazywait_snoozes(
    jsonb_build_array(jsonb_build_object(
      'branch', 'verify-no-such-branch', 'price', 'verify-no-such-price', 'until', now() + interval '1 hour')),
    array['verify-no-such-price']);
  if (v_res ->> 'closed')::integer is distinct from 0
     or (v_res ->> 'reopened')::integer is distinct from 0 then
    raise exception 'VERIFY: a call that matches nothing changed something (%)', v_res;
  end if;
  select count(*) into v_n from public.branch_variant_availability;
  if v_n is distinct from v_before then raise exception 'VERIFY: a row was written'; end if;

  v_pre := nullif(current_setting('sma_20261217120000.preimage', true), '')::jsonb;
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
