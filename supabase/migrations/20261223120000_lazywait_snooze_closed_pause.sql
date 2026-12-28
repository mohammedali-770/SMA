-- ===========================================================================
-- No Lazywait snooze check while every branch is closed
-- (owner request 2026-12-28; docs/LAZYWAIT.md, "Snoozed items")
-- ===========================================================================
--
-- WHY. The snooze check runs every 30 minutes, and on every snooze event, around
-- the clock. While every branch is closed nobody can order, so those requests to
-- Lazywait buy nothing.
--
-- WHAT THIS FILE CHANGES:
--   1. Adds public.lazywait_snooze_checks_wanted(timestamptz): true while a branch
--      is open, and in the last 5 minutes before the schedule opens one.
--   2. public.run_lazywait_snooze_sync_if_due() starts nothing while (1) is false.
--      The rest of its body is unchanged.
--
-- IT FOLLOWS THE BRANCHES, NOT A COPY OF THEIR HOURS. Both are read on every tick
-- (each minute), so edited working hours, and a branch opened or closed by hand,
-- count from the next minute. Nothing has to be told.
--
-- THE MENU IS RIGHT WHEN THE FIRST BRANCH OPENS. The timer is overdue by then, so
-- the first tick inside the 5 minutes checks. An event that arrives while all are
-- closed is still recorded (requested_at) and is answered by that check. A snooze
-- that ends overnight ends by itself (branch_availability_sweep).
--
-- A branch that a person closed does not count as about to open: the schedule
-- leaves it closed (20261219120000).
--
-- WHAT IT DOES NOT DO. No table, row, job or grant changes, and no deploy follows.
-- Four functions are asserted unmoved, the money path among them.
--
-- ROLLBACK (safe, immediate): run section 2 of 20261218120000 again with
-- "create or replace function", then
--   drop function if exists public.lazywait_snooze_checks_wanted(timestamptz);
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
  if to_regprocedure('public.branch_is_within_hours(uuid, timestamptz)') is null then
    raise exception 'PRECONDITION: apply 20261219120000 first';
  end if;
  if (select md5(prosrc) from pg_proc
       where oid = to_regprocedure('public.run_lazywait_snooze_sync_if_due()'))
     is distinct from 'ec7ba7be20ddc23ea6d209b0090c659e' then
    raise exception 'PRECONDITION: run_lazywait_snooze_sync_if_due is not the body this file was derived from';
  end if;

  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot',
                       'request_lazywait_snooze_sync', 'invoke_lazywait_snooze_sync');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 4 then raise exception 'PRECONDITION: expected 4 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261223120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Is a check worth making now?
-- ---------------------------------------------------------------------------
create function public.lazywait_snooze_checks_wanted(p_now timestamptz default now())
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (select 1 from public.branches b where b.is_active)
      or exists (select 1
                   from public.branch_schedule_state s
                  where s.closed_by_schedule
                    and public.branch_is_within_hours(s.branch_id, p_now + interval '5 minutes'));
$$;
revoke all on function public.lazywait_snooze_checks_wanted(timestamptz) from public, anon, authenticated;
grant execute on function public.lazywait_snooze_checks_wanted(timestamptz) to service_role;
comment on function public.lazywait_snooze_checks_wanted(timestamptz) is
  'True while any branch is open, or the schedule opens one within 5 minutes. False means a Lazywait snooze check would help nobody. service_role only.';

-- ---------------------------------------------------------------------------
-- 2. Start a check when one is due, unless every branch is closed
-- ---------------------------------------------------------------------------
create or replace function public.run_lazywait_snooze_sync_if_due()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_state public.lazywait_snooze_sync_state;
  v_now   timestamptz;
begin
  -- Every branch closed: nobody can order, so nothing is asked of Lazywait.
  if not public.lazywait_snooze_checks_wanted() then
    return false;
  end if;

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
comment on function public.run_lazywait_snooze_sync_if_due() is
  'pg_cron, every minute: starts lazywait-snooze-sync when check_every has passed, or when a webhook asked for a check that has not been repeated since; never while every branch is closed (lazywait_snooze_checks_wanted). True when a check was started. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre  jsonb;
  v_role text;
  v_sig  text;
  r      record;
begin
  foreach v_sig in array array['public.run_lazywait_snooze_sync_if_due()',
                               'public.lazywait_snooze_checks_wanted(timestamptz)'] loop
    foreach v_role in array array['anon', 'authenticated'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
    if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
      raise exception 'VERIFY: service_role cannot execute %', v_sig;
    end if;
  end loop;

  if public.lazywait_snooze_checks_wanted() is null then
    raise exception 'VERIFY: no answer on whether checks are wanted';
  end if;
  if exists (select 1 from public.branches where is_active)
     and not public.lazywait_snooze_checks_wanted() then
    raise exception 'VERIFY: a branch is open and checks are paused';
  end if;
  -- CALLED, not only stored: a plpgsql body is not name-resolved at creation. If a
  -- check happens to be due, this starts the one the next tick would have started.
  if public.run_lazywait_snooze_sync_if_due() is null then
    raise exception 'VERIFY: the due check gave no answer';
  end if;

  v_pre := nullif(current_setting('sma_20261223120000.preimage', true), '')::jsonb;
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
