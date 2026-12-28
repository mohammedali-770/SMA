-- ============================================================================
-- No Lazywait snooze check while every branch is closed (migration 20261223120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue, so
-- "sent" means one row in it. 2030-01-06 is a Sunday; instants are Riyadh time.
--   1. An open branch, with hours or without, wants checks at any time.
--   2. All closed by the schedule: no checks, until 5 minutes before the first
--      opening.
--   3. Changed hours count at once, earlier or later, with nothing else touched.
--   4. A branch a person closed does not count as about to open.
--   5. Every branch closed and the timer overdue: a tick sends nothing.
--   6. An event then sends nothing either, but is remembered.
--   7. The first branch opens: the next tick sends, though check_every has not
--      passed, because of the remembered event.
--   8. No client role can call the new function.
-- ============================================================================
begin;

create function pg_temp.at(p text) returns timestamptz language sql as
  $$ select (p || '+03')::timestamptz $$;
create function pg_temp.hours(p_branch uuid, p_open time, p_close time) returns void language sql as
  $$ delete from public.branch_working_hours where branch_id = p_branch;
     insert into public.branch_working_hours (branch_id, day_of_week, opens_at, closes_at)
     select p_branch, d, p_open, p_close from generate_series(0, 6) d $$;
create function pg_temp.want(p_case text, p_at text, p_wanted boolean) returns void language plpgsql as $$
begin
  if public.lazywait_snooze_checks_wanted(pg_temp.at(p_at)) is distinct from p_wanted then
    raise exception 'CASE % FAILED: at % expected wanted=%', p_case, p_at, p_wanted;
  end if;
end $$;
create function pg_temp.sent() returns bigint language sql as
  $$ select count(*) from net.http_request_queue $$;

do $$
declare
  a uuid; b uuid;
  v_n    bigint;
  v_role text;
begin
  if not exists (select 1 from vault.secrets where name = 'lazywait_sync_project_url') then
    perform vault.create_secret('https://proj-ref.supabase.co', 'lazywait_sync_project_url', 'snooze test');
  end if;
  delete from public.integration_settings where provider_type = 'lazywait';
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":"ok"}'::jsonb);
  delete from public.branch_working_hours;
  delete from public.branch_schedule_state;
  update public.branches set is_active = false where is_active;
  insert into public.branches (name_en, name_ar, is_active) values ('Pause A', 'أ', true) returning id into a;
  insert into public.branches (name_en, name_ar, is_active) values ('Pause B', 'ب', true) returning id into b;

  -- ---- CASE 1 --------------------------------------------------------------
  perform pg_temp.want('1', '2030-01-06 05:00', true);
  perform pg_temp.hours(a, '12:00', '03:00');
  perform pg_temp.hours(b, '17:00', '00:30');
  perform public.apply_branch_schedule(pg_temp.at('2030-01-06 18:00'));
  perform public.apply_branch_schedule(pg_temp.at('2030-01-07 01:00'));      -- b closed, a open
  perform pg_temp.want('1', '2030-01-07 02:59', true);

  -- ---- CASE 2 --------------------------------------------------------------
  perform public.apply_branch_schedule(pg_temp.at('2030-01-07 03:00'));
  if exists (select 1 from public.branches where is_active) then raise exception 'CASE 2 FAILED: setup'; end if;
  perform pg_temp.want('2', '2030-01-07 03:00', false);
  perform pg_temp.want('2', '2030-01-07 11:54', false);
  perform pg_temp.want('2', '2030-01-07 11:55', true);

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.hours(a, '09:00', '03:00');
  perform pg_temp.want('3', '2030-01-07 08:54', false);
  perform pg_temp.want('3', '2030-01-07 08:55', true);
  perform pg_temp.hours(a, '18:00', '03:00');
  perform pg_temp.want('3', '2030-01-07 11:55', false);
  perform pg_temp.want('3', '2030-01-07 16:55', true);                       -- b is now first

  -- ---- CASE 4 --------------------------------------------------------------
  update public.branches set is_active = true  where id = b;
  update public.branches set is_active = false where id = b;                 -- a person's closing
  perform pg_temp.want('4', '2030-01-07 16:55', false);
  perform pg_temp.want('4', '2030-01-07 17:55', true);

  -- ---- CASES 5 and 6: real clock, no branch about to open ------------------
  delete from public.branch_working_hours;
  update public.lazywait_snooze_sync_state
     set check_every = interval '30 minutes', requested_at = null,
         started_at = clock_timestamp() - interval '2 hours';
  v_n := pg_temp.sent();
  if public.run_lazywait_snooze_sync_if_due() or pg_temp.sent() <> v_n then
    raise exception 'CASE 5 FAILED';
  end if;
  update public.lazywait_snooze_sync_state set started_at = clock_timestamp() - interval '10 minutes';
  if public.request_lazywait_snooze_sync() or pg_temp.sent() <> v_n then
    raise exception 'CASE 6 FAILED: sent';
  end if;
  if (select requested_at from public.lazywait_snooze_sync_state) is null then
    raise exception 'CASE 6 FAILED: not remembered';
  end if;

  -- ---- CASE 7 --------------------------------------------------------------
  update public.branches set is_active = true where id = a;
  if not public.run_lazywait_snooze_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 7 FAILED';
  end if;

  -- ---- CASE 8 --------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.lazywait_snooze_checks_wanted(timestamptz)', 'execute') then
      raise exception 'CASE 8 FAILED: %', v_role;
    end if;
  end loop;

  raise notice 'lazywait_snooze_closed_pause_test: all 8 cases passed';
end $$;

rollback;
