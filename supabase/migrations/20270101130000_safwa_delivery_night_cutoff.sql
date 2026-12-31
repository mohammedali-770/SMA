-- ===========================================================================
-- Safwa takes its last delivery order at 02:30; pickup goes on until 03:00
-- (owner request 2026-12-31; docs/BRANCH_ONBOARDING.md section 5)
-- ===========================================================================
--
-- WHAT IT DOES. Every night at 02:30 Riyadh time a cron job uses the existing
-- delivery pause on Safwa: delivery_temporarily_closed, with a reopening time of
-- 11:30. branch_availability_sweep reopens delivery then, before the branch
-- itself opens at 12:00. The apps and place_order already obey that pause.
--
-- THE RULES:
--   - A pause somebody already set is kept if it has no end or ends later; one
--     that would end during the night is extended to 11:30.
--   - The job runs each minute from 02:30 to 02:34, so one missed run does not
--     lose the night. Repeats do nothing. A person who resumes delivery after
--     02:34 is left alone until the next night.
--   - Riyadh has no daylight saving, so 23:30 UTC is always 02:30 there.
--
-- WHAT IT DOES NOT DO. It redefines no existing function (place_order and
-- compute_order_snapshot are asserted unmoved), drops nothing, touches no other
-- branch, and does not change pickup or working hours. Applying it writes no
-- branch row; the first pause is at the next 02:30. No deploy.
--
-- TO CHANGE THE TIME for this branch, or add another: reschedule the job.
--
-- ROLLBACK (then resume delivery in the console if it is paused):
--   select cron.unschedule('safwa-delivery-night-cutoff');
--   drop function if exists public.pause_delivery_until(uuid, time);
-- (with select public.safety_unlock('why'); first, once 20270101120000 is applied)
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

do $pre$
declare v_pre jsonb;
begin
  select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))) into v_pre
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('place_order', 'compute_order_snapshot');
  if (select count(*) from jsonb_object_keys(v_pre)) is distinct from 2 then
    raise exception 'PRECONDITION: expected 2 unmoved functions';
  end if;
  perform set_config('sma_20270101130000.preimage', v_pre::text, false);
end $pre$;

create function public.pause_delivery_until(p_branch_id uuid, p_reopen time)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local timestamp := now() at time zone 'Asia/Riyadh';
  v_until timestamptz;
  v_done  boolean;
begin
  if p_branch_id is null or p_reopen is null then
    raise exception 'branch and reopening time are required' using errcode = '22004';
  end if;
  -- The next time the clock in Riyadh shows p_reopen.
  v_until := (v_local::date + p_reopen
              + case when v_local::time >= p_reopen then interval '1 day' else interval '0' end)
             at time zone 'Asia/Riyadh';

  perform set_config('sma.delivery_reason', 'other', true);
  perform set_config('sma.delivery_note', 'Last delivery order of the night', true);
  update public.branches
     set delivery_temporarily_closed = true, delivery_closed_until = v_until
   where id = p_branch_id
     and (not delivery_temporarily_closed or delivery_closed_until < v_until);
  v_done := found;
  perform set_config('sma.delivery_reason', '', true);
  perform set_config('sma.delivery_note', '', true);
  return v_done;
end;
$$;
revoke all on function public.pause_delivery_until(uuid, time) from public, anon, authenticated;
grant execute on function public.pause_delivery_until(uuid, time) to service_role;
comment on function public.pause_delivery_until(uuid, time) is
  'pg_cron: pauses one branch''s delivery until the next p_reopen, Riyadh time. Keeps a pause with no end or a later one. True when it changed the branch. service_role only.';

-- Safwa (branches.id). A branch that no longer exists is simply not matched.
select cron.schedule('safwa-delivery-night-cutoff', '30-34 23 * * *',
  $$select public.pause_delivery_until('3aa76a73-b52a-459a-8dac-244bd988ce62', '11:30');$$);

do $verify$
declare
  v_pre  jsonb := nullif(current_setting('sma_20270101130000.preimage', true), '')::jsonb;
  v_role text;
begin
  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  if exists (select 1 from jsonb_each_text(v_pre) e
               left join pg_proc p on p.oid::regprocedure::text = e.key
              where md5(pg_get_functiondef(p.oid)) is distinct from e.value) then
    raise exception 'VERIFY: a money-path function moved';
  end if;
  if (select count(*) from cron.job
       where jobname = 'safwa-delivery-night-cutoff' and schedule = '30-34 23 * * *' and active) <> 1 then
    raise exception 'VERIFY: expected one active job';
  end if;
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.pause_delivery_until(uuid, time)', 'execute') then
      raise exception 'VERIFY: % can execute pause_delivery_until', v_role;
    end if;
  end loop;
  -- Runs the body, matches no branch.
  if public.pause_delivery_until('00000000-0000-0000-0000-000000000000', '11:30') then
    raise exception 'VERIFY: a branch that does not exist was changed';
  end if;
end $verify$;
