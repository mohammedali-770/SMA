-- ===========================================================================
-- Lazywait's snooze webhook starts the snooze check; the timer becomes a
-- safety net (owner request 2026-12-27; docs/LAZYWAIT.md, "Snoozed items")
-- ===========================================================================
--
-- WHY. The snooze check asks Lazywait every 2 minutes, 2 requests each time:
-- about 44,000 a month of the plan's 100,000. Lazywait can send an event when
-- something is snoozed or unsnoozed, so the check only has to run then.
--
-- WHAT THIS FILE ADDS:
--   1. public.lazywait_snooze_sync_state: one row, closed to client roles. When a
--      check was last asked for, when one last started, and check_every.
--   2. public.run_lazywait_snooze_sync_if_due(): starts a check when one is due.
--   3. public.request_lazywait_snooze_sync(): called by lazywait-webhook for a
--      signed snooze event. Records the request, then does the same.
--   4. The cron job 'lazywait-snooze-sync' now ticks every minute and calls (2).
--      A tick that finds nothing due contacts nobody. Its active flag is kept.
--
-- WHEN A CHECK IS DUE:
--   - check_every has passed since the last one started; or
--   - an event arrived, no check has started 20 s or more after it, and the last
--     one started at least 15 s ago.
-- So an event starts a check at once, and the next tick repeats it in case
-- Lazywait's menu had not caught up. A burst of events cannot start more than one
-- check per 15 s (8 requests a minute, under the key's 60, which orders share).
--
-- APPLYING IT CHANGES NO BEHAVIOUR. check_every starts at 2 minutes, today's
-- pace. Once the webhook is proven, one approved write slows the timer:
--   update public.lazywait_snooze_sync_state set check_every = interval '30 minutes';
--
-- WHAT IT DOES NOT DO. It redefines no existing function (four are asserted
-- unmoved, the money path among them) and touches no availability row.
--
-- ROLLBACK (safe, immediate):
--   select cron.alter_job(jobid, schedule => '*/2 * * * *',
--          command => 'select public.invoke_lazywait_snooze_sync();')
--     from cron.job where jobname = 'lazywait-snooze-sync';
--   drop function if exists public.request_lazywait_snooze_sync();
--   drop function if exists public.run_lazywait_snooze_sync_if_due();
--   drop table if exists public.lazywait_snooze_sync_state;
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).
-- Order: apply this file, then deploy lazywait-webhook.

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_n   integer;
  v_job record;
  v_pre jsonb;
begin
  select count(*) into v_n from cron.job where jobname = 'lazywait-snooze-sync';
  if v_n <> 1 then
    raise exception 'PRECONDITION: expected one lazywait-snooze-sync job, found % (apply 20261217120000 first)', v_n;
  end if;
  select active into v_job from cron.job where jobname = 'lazywait-snooze-sync';

  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot',
                       'apply_lazywait_snoozes', 'invoke_lazywait_snooze_sync');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 4 then raise exception 'PRECONDITION: expected 4 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261218120000.preimage', v_pre::text, false);
  perform set_config('sma_20261218120000.active', v_job.active::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. State: one row
-- ---------------------------------------------------------------------------
create table public.lazywait_snooze_sync_state (
  id           boolean primary key default true check (id),
  requested_at timestamptz,
  started_at   timestamptz,
  check_every  interval not null default interval '2 minutes'
               check (check_every between interval '1 minute' and interval '6 hours')
);
comment on table public.lazywait_snooze_sync_state is
  'One row: when a Lazywait snooze check was last asked for by a webhook, when one last started, and how often to check without one. Closed to client roles.';

alter table public.lazywait_snooze_sync_state enable row level security;
revoke all on table public.lazywait_snooze_sync_state from public, anon, authenticated;
grant select, update on table public.lazywait_snooze_sync_state to service_role;

insert into public.lazywait_snooze_sync_state default values;

-- ---------------------------------------------------------------------------
-- 2. Start a check when one is due
-- ---------------------------------------------------------------------------
create function public.run_lazywait_snooze_sync_if_due()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_state public.lazywait_snooze_sync_state;
  v_now   timestamptz;
begin
  -- The lock makes two callers take turns; the clock is read after it.
  select * into v_state from public.lazywait_snooze_sync_state for update;
  v_now := clock_timestamp();

  -- 10 s of slack: a tick lands a moment before or after the exact minute.
  if v_state.started_at is null
     or v_state.started_at <= v_now - v_state.check_every + interval '10 seconds'
     or (v_state.started_at < v_state.requested_at + interval '20 seconds'
         and v_state.started_at <= v_now - interval '15 seconds') then
    if public.invoke_lazywait_snooze_sync() is null then
      return false;                       -- not configured: nothing was sent
    end if;
    update public.lazywait_snooze_sync_state set started_at = v_now where id;
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.run_lazywait_snooze_sync_if_due() from public, anon, authenticated;
grant execute on function public.run_lazywait_snooze_sync_if_due() to service_role;
comment on function public.run_lazywait_snooze_sync_if_due() is
  'pg_cron, every minute: starts lazywait-snooze-sync when check_every has passed, or when a webhook asked for a check that has not been repeated since. True when a check was started. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. A signed snooze event asks for a check
-- ---------------------------------------------------------------------------
create function public.request_lazywait_snooze_sync()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.lazywait_snooze_sync_state set requested_at = clock_timestamp() where id;
  return public.run_lazywait_snooze_sync_if_due();
end;
$$;

revoke all on function public.request_lazywait_snooze_sync() from public, anon, authenticated;
grant execute on function public.request_lazywait_snooze_sync() to service_role;
comment on function public.request_lazywait_snooze_sync() is
  'lazywait-webhook, on a signed snooze event: records the request and starts a check now unless one started under 15 s ago (the next tick then does it). service_role only.';

-- ---------------------------------------------------------------------------
-- 4. The job: every minute, due or not; its active flag is not touched
-- ---------------------------------------------------------------------------
select cron.alter_job(
  (select jobid from cron.job where jobname = 'lazywait-snooze-sync'),
  schedule => '* * * * *',
  command  => 'select public.run_lazywait_snooze_sync_if_due();'
);

-- ---------------------------------------------------------------------------
-- 5. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_job   record;
  v_state public.lazywait_snooze_sync_state;
  v_n     integer;
  v_pre   jsonb;
  v_sig   text;
  v_role  text;
  r       record;
begin
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'lazywait-snooze-sync';
  if v_job.schedule is distinct from '* * * * *'
     or v_job.command is distinct from 'select public.run_lazywait_snooze_sync_if_due();' then
    raise exception 'VERIFY: unexpected job (% / %)', v_job.schedule, v_job.command;
  end if;
  if v_job.active::text is distinct from current_setting('sma_20261218120000.active', true) then
    raise exception 'VERIFY: the job''s active flag changed';
  end if;

  select count(*) into v_n from public.lazywait_snooze_sync_state;
  if v_n <> 1 then raise exception 'VERIFY: expected one state row, found %', v_n; end if;
  select * into v_state from public.lazywait_snooze_sync_state;
  if v_state.check_every is distinct from interval '2 minutes'
     or v_state.started_at is not null or v_state.requested_at is not null then
    raise exception 'VERIFY: unexpected first state (%)', v_state;
  end if;

  foreach v_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(v_role, 'public.lazywait_snooze_sync_state', 'select, insert, update, delete') then
      raise exception 'VERIFY: % can reach the state table', v_role;
    end if;
    foreach v_sig in array array['public.run_lazywait_snooze_sync_if_due()',
                                 'public.request_lazywait_snooze_sync()'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
      if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
        raise exception 'VERIFY: service_role cannot execute %', v_sig;
      end if;
    end loop;
  end loop;

  -- CALLED, not only stored: a plpgsql body is not name-resolved at creation. A
  -- check that has just started is not due, so this call sends nothing.
  update public.lazywait_snooze_sync_state set started_at = clock_timestamp() where id;
  if public.request_lazywait_snooze_sync() is distinct from false then
    raise exception 'VERIFY: a check started seconds after another';
  end if;
  update public.lazywait_snooze_sync_state set started_at = null, requested_at = null where id;

  v_pre := nullif(current_setting('sma_20261218120000.preimage', true), '')::jsonb;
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
