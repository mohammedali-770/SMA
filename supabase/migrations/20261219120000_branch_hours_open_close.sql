-- ===========================================================================
-- Branches open and close by themselves at their working hours
-- (owner request 2026-12-27; docs/BRANCH_ONBOARDING.md section 5)
-- ===========================================================================
--
-- WHY. branch_working_hours was advisory: a branch took orders around the clock
-- unless somebody closed it by hand. The owner asked for the saved hours to open
-- and close each branch. The apps are already in the stores, so this is done on
-- the server, by moving branches.is_active, which the apps and place_order obey.
--
-- WHAT THIS FILE ADDS:
--   1. public.branch_schedule_state: per branch, whether it was inside its hours
--      at the last look, and whether the schedule is what closed it. Closed to
--      client roles.
--   2. public.branch_is_within_hours(uuid, timestamptz): Riyadh time; a window
--      that crosses midnight counts from the day before; closes_at = opens_at is
--      24 hours; null for a branch with no opening hours.
--   3. public.apply_branch_schedule(timestamptz) and the cron job
--      'branch-hours-open-close', every minute.
--   4. A trigger on branches: an is_active change by anybody else takes the
--      branch out of the schedule's hands until its next closing time.
--
-- THE RULES:
--   - It acts when a branch's hours start or end, not on every tick. A missed tick
--     is caught up by the next one.
--   - Hours end: an open branch is closed, and marked as closed by the schedule.
--   - Hours start: only a branch the schedule closed is opened. One that a person
--     closed stays closed until a person opens it (owner's answer, 2026-12-27).
--   - To keep a branch closed that the schedule has already closed, open it and
--     close it again: the closing is then a person's.
--   - A branch a person opens outside its hours stays open until its next closing.
--   - A branch with no opening hours is never touched. Seven closed days count as
--     none: the console saves those for a branch whose hours nobody has entered,
--     whenever any of its details are edited.
--
-- APPLYING IT CHANGES WHO IS OPEN, AT ONCE. Every branch with opening hours follows
-- the schedule from the apply (owner, 2026-12-27: "all other branch shall be open
-- in thier working hours"), so a closed one that is inside its hours opens, and an
-- open one outside them closes. Read is_active and the hours first.
--
-- WHAT IT DOES NOT DO. It redefines no existing function (place_order and
-- compute_order_snapshot are asserted unmoved), and it does not touch pickup,
-- delivery, borders, fees or orders. Closing works as it does by hand.
--
-- ROLLBACK (safe, immediate; branches stay as they are at that moment):
--   select cron.unschedule('branch-hours-open-close');
--   drop trigger if exists branches_manual_open_close on public.branches;
--   drop function if exists public.note_manual_branch_open_close();
--   drop function if exists public.apply_branch_schedule(timestamptz);
--   drop function if exists public.branch_is_within_hours(uuid, timestamptz);
--   drop table if exists public.branch_schedule_state;
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

-- ---------------------------------------------------------------------------
-- 0. Preconditions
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
     and p.proname in ('place_order', 'compute_order_snapshot');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 2 then raise exception 'PRECONDITION: expected 2 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261219120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. State
-- ---------------------------------------------------------------------------
create table public.branch_schedule_state (
  branch_id          uuid primary key references public.branches(id) on delete cascade,
  within_hours       boolean,
  closed_by_schedule boolean not null default false,
  updated_at         timestamptz not null default now()
);
comment on table public.branch_schedule_state is
  'Per branch: was it inside its working hours when apply_branch_schedule last looked, and is the schedule (not a person) what closed it. Only a branch the schedule closed is reopened by it. Closed to client roles.';

alter table public.branch_schedule_state enable row level security;
revoke all on table public.branch_schedule_state from public, anon, authenticated;
grant select, insert, update, delete on table public.branch_schedule_state to service_role;

comment on table public.branch_working_hours is
  'Per-branch trading hours, day_of_week 0=Sunday, Riyadh time. A closes_at <= opens_at means the window crosses midnight; equal means 24 hours. ENFORCED through branches.is_active: apply_branch_schedule (cron, every minute) closes the branch when its hours end and reopens it when they start, unless a person closed it. A branch with no rows here, or seven closed days, is opened and closed by hand. No order path reads this table. Distinct from app_settings.support_hours_*, one global free-text SUPPORT-hours string on the customer Legal screen.';

-- ---------------------------------------------------------------------------
-- 2. Is a branch inside its hours?
-- ---------------------------------------------------------------------------
create function public.branch_is_within_hours(p_branch_id uuid, p_at timestamptz)
returns boolean
language sql
stable
set search_path = public
as $$
  -- Null (not false) when no day has hours: the branch has no schedule.
  select bool_or(
           not h.is_closed
           and case
                 when h.day_of_week = extract(dow from l.at_local)::int then
                   l.at_local::time >= h.opens_at
                   and (h.closes_at <= h.opens_at or l.at_local::time < h.closes_at)
                 when h.day_of_week = extract(dow from l.at_local - interval '1 day')::int then
                   h.closes_at <= h.opens_at and l.at_local::time < h.closes_at
                 else false
               end)
    from public.branch_working_hours h
   cross join (select p_at at time zone 'Asia/Riyadh' as at_local) l
   where h.branch_id = p_branch_id
  having bool_or(not h.is_closed);
$$;
revoke all on function public.branch_is_within_hours(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.branch_is_within_hours(uuid, timestamptz) to service_role;
comment on function public.branch_is_within_hours(uuid, timestamptz) is
  'True inside the branch''s working hours (Riyadh time, windows may cross midnight), false outside, null when no day has hours. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. Somebody else opened or closed the branch
-- ---------------------------------------------------------------------------
create function public.note_manual_branch_open_close()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.branch_schedule_state
     set closed_by_schedule = false, updated_at = now()
   where branch_id = new.id and closed_by_schedule;
  return null;
end;
$$;
revoke all on function public.note_manual_branch_open_close() from public, anon, authenticated;
comment on function public.note_manual_branch_open_close() is
  'Trigger: any is_active change clears closed_by_schedule; apply_branch_schedule sets it again right after its own closing, so only a person''s change leaves it cleared.';

create trigger branches_manual_open_close
  after update of is_active on public.branches
  for each row when (old.is_active is distinct from new.is_active)
  execute function public.note_manual_branch_open_close();

-- ---------------------------------------------------------------------------
-- 4. Open and close
-- ---------------------------------------------------------------------------
create function public.apply_branch_schedule(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r         record;
  v_active  boolean;
  v_ours    boolean;
  v_changed integer := 0;
begin
  for r in
    select b.id, w.within_hours
      from public.branches b
     cross join lateral (select public.branch_is_within_hours(b.id, p_now) as within_hours) w
      left join public.branch_schedule_state s on s.branch_id = b.id
     where w.within_hours is not null
       and w.within_hours is distinct from s.within_hours
     order by b.id
  loop
    -- Lock first, then read: a person may be opening or closing it right now.
    select is_active into v_active from public.branches where id = r.id for no key update;
    continue when not found;
    select closed_by_schedule into v_ours from public.branch_schedule_state where branch_id = r.id;
    v_ours := coalesce(v_ours, false);

    if v_active and not r.within_hours or not v_active and r.within_hours and v_ours then
      update public.branches set is_active = r.within_hours where id = r.id;
      v_ours := not r.within_hours;
      v_changed := v_changed + 1;
    end if;

    -- After the update, so this has the last word over the trigger in section 3.
    insert into public.branch_schedule_state (branch_id, within_hours, closed_by_schedule)
    values (r.id, r.within_hours, v_ours)
    on conflict (branch_id) do update
      set within_hours = excluded.within_hours,
          closed_by_schedule = excluded.closed_by_schedule,
          updated_at = now();
  end loop;
  return v_changed;
end;
$$;
revoke all on function public.apply_branch_schedule(timestamptz) from public, anon, authenticated;
grant execute on function public.apply_branch_schedule(timestamptz) to service_role;
comment on function public.apply_branch_schedule(timestamptz) is
  'pg_cron, every minute: closes a branch when its working hours end and reopens it when they start, unless a person closed it. Returns how many it changed. service_role only.';

-- ---------------------------------------------------------------------------
-- 5. Every branch with hours follows them from now on, starting with this call
-- ---------------------------------------------------------------------------
insert into public.branch_schedule_state (branch_id, closed_by_schedule)
select b.id, not b.is_active
  from public.branches b
 where exists (select 1 from public.branch_working_hours h where h.branch_id = b.id and not h.is_closed);

select public.apply_branch_schedule();

select cron.schedule('branch-hours-open-close', '* * * * *', 'select public.apply_branch_schedule();');

-- ---------------------------------------------------------------------------
-- 6. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_n    integer;
  v_pre  jsonb;
  v_role text;
  v_sig  text;
  r      record;
begin
  -- now() is fixed inside the transaction, so this is the moment of the call above.
  select count(*) into v_n
    from public.branches b
   where public.branch_is_within_hours(b.id, now()) is not null
     and b.is_active is distinct from public.branch_is_within_hours(b.id, now());
  if v_n <> 0 then raise exception 'VERIFY: % branches do not match their hours', v_n; end if;
  if public.apply_branch_schedule() <> 0 then raise exception 'VERIFY: a second call changed a branch'; end if;

  select count(*) into v_n from cron.job
   where jobname = 'branch-hours-open-close' and schedule = '* * * * *' and active
     and btrim(command) = 'select public.apply_branch_schedule();';
  if v_n <> 1 then raise exception 'VERIFY: expected one active job, found %', v_n; end if;

  if (select relrowsecurity from pg_class where oid = 'public.branch_schedule_state'::regclass) is distinct from true then
    raise exception 'VERIFY: RLS is off on the state table';
  end if;
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(v_role, 'public.branch_schedule_state', 'select, insert, update, delete') then
      raise exception 'VERIFY: % can reach the state table', v_role;
    end if;
    foreach v_sig in array array['public.branch_is_within_hours(uuid, timestamptz)',
                                 'public.apply_branch_schedule(timestamptz)',
                                 'public.note_manual_branch_open_close()'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
  end loop;

  v_pre := nullif(current_setting('sma_20261219120000.preimage', true), '')::jsonb;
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
