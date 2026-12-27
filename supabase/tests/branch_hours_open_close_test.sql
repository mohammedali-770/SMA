-- ============================================================================
-- Branches open and close at their working hours (migration 20261219120000).
--
-- HERMETIC: everything is rolled back. Time is the function's argument, so every
-- instant below is written in Riyadh time (+03). 2030-01-06 is a Sunday. That
-- place_order refuses a closed branch is checkout_session_input_match_test's job.
--   1. The hours themselves: a day window, one past midnight, 24 hours, a closed
--      day, no hours at all, and seven closed days.
--   2. Closes at closing time, stays closed all night, opens at opening time.
--   3. A branch a person closed inside its hours is not reopened, that day or the
--      next; once a person opens it, the schedule closes and reopens it again.
--   4. A branch a person opens outside its hours stays open until its next closing.
--   5. A person's close just after an automatic opening holds, and so does opening
--      and closing again while the schedule has it closed.
--   6. Missed ticks are caught up.
--   7. A branch with no hours is never touched; giving an OPEN one hours starts
--      its schedule, and a CLOSED one waits to be opened by a person.
--   8. New hours that put a branch outside them close it at the next tick.
--   9. An unrelated edit to a branch does not take it out of the schedule.
--  10. No client role can call the functions or reach the state; the job is on.
-- ============================================================================
begin;

create function pg_temp.at(p text) returns timestamptz language sql as
  $$ select (p || '+03')::timestamptz $$;
create function pg_temp.hours(p_branch uuid, p_open time, p_close time) returns void language sql as
  $$ delete from public.branch_working_hours where branch_id = p_branch;
     insert into public.branch_working_hours (branch_id, day_of_week, opens_at, closes_at)
     select p_branch, d, p_open, p_close from generate_series(0, 6) d $$;
create function pg_temp.is_open(p_branch uuid) returns boolean language sql as
  $$ select is_active from public.branches where id = p_branch $$;
create function pg_temp.want(p_case text, p_branch uuid, p_at text, p_open boolean) returns void language plpgsql as $$
begin
  perform public.apply_branch_schedule(pg_temp.at(p_at));
  if pg_temp.is_open(p_branch) is distinct from p_open then
    raise exception 'CASE % FAILED: at % expected open=%', p_case, p_at, p_open;
  end if;
end $$;

do $$
declare
  a uuid; b uuid; c uuid;
  v_role text;
  r record;
begin
  delete from public.branch_working_hours;
  delete from public.branch_schedule_state;
  insert into public.branches (name_en, name_ar, is_active) values ('Hours A', 'أ', true)  returning id into a;
  insert into public.branches (name_en, name_ar, is_active) values ('Hours B', 'ب', true)  returning id into b;
  insert into public.branches (name_en, name_ar, is_active) values ('Hours C', 'ج', false) returning id into c;

  -- ---- CASE 1 --------------------------------------------------------------
  if public.branch_is_within_hours(a, now()) is not null then raise exception 'CASE 1 FAILED: no hours'; end if;
  insert into public.branch_working_hours (branch_id, day_of_week, is_closed)
  select a, d, true from generate_series(0, 6) d;
  if public.branch_is_within_hours(a, now()) is not null then raise exception 'CASE 1 FAILED: seven closed days'; end if;
  perform pg_temp.hours(a, '14:00', '23:30');
  for r in select * from (values ('2030-01-06 13:59:59', false), ('2030-01-06 14:00', true),
                                 ('2030-01-06 23:29:59', true), ('2030-01-06 23:30', false),
                                 ('2030-01-07 00:10', false)) v(t, want) loop
    if public.branch_is_within_hours(a, pg_temp.at(r.t)) is distinct from r.want then
      raise exception 'CASE 1 FAILED: day window at %', r.t; end if;
  end loop;
  perform pg_temp.hours(a, '12:00', '00:30');
  -- Saturday closed: Friday's window still runs past midnight into it, and Sunday
  -- just after midnight belongs to Saturday, so it is closed.
  update public.branch_working_hours set is_closed = true where branch_id = a and day_of_week = 6;
  for r in select * from (values ('2030-01-05 00:29', true), ('2030-01-05 00:30', false),
                                 ('2030-01-05 13:00', false), ('2030-01-06 00:10', false),
                                 ('2030-01-06 12:00', true), ('2030-01-07 00:10', true),
                                 ('2030-01-07 00:30', false), ('2030-01-07 11:59', false)) v(t, want) loop
    if public.branch_is_within_hours(a, pg_temp.at(r.t)) is distinct from r.want then
      raise exception 'CASE 1 FAILED: past midnight at %', r.t; end if;
  end loop;
  perform pg_temp.hours(a, '09:00', '09:00');
  if not public.branch_is_within_hours(a, pg_temp.at('2030-01-06 08:59'))
     or not public.branch_is_within_hours(a, pg_temp.at('2030-01-06 09:00')) then
    raise exception 'CASE 1 FAILED: 24 hours'; end if;

  -- ---- CASE 2 --------------------------------------------------------------
  perform pg_temp.hours(a, '12:00', '00:30');
  perform pg_temp.want('2', a, '2030-01-06 20:00', true);
  perform pg_temp.want('2', a, '2030-01-07 00:29', true);
  perform pg_temp.want('2', a, '2030-01-07 00:30', false);
  perform pg_temp.want('2', a, '2030-01-07 06:00', false);
  perform pg_temp.want('2', a, '2030-01-07 11:59', false);
  perform pg_temp.want('2', a, '2030-01-07 12:00', true);

  -- ---- CASE 3 --------------------------------------------------------------
  update public.branches set is_active = false where id = a;
  perform pg_temp.want('3', a, '2030-01-07 15:00', false);
  perform pg_temp.want('3', a, '2030-01-08 01:00', false);
  perform pg_temp.want('3', a, '2030-01-08 12:00', false);
  perform pg_temp.want('3', a, '2030-01-09 12:00', false);
  update public.branches set is_active = true where id = a;
  perform pg_temp.want('3', a, '2030-01-09 13:00', true);
  perform pg_temp.want('3', a, '2030-01-10 00:30', false);
  perform pg_temp.want('3', a, '2030-01-10 12:00', true);

  -- ---- CASE 4 --------------------------------------------------------------
  perform pg_temp.want('4', a, '2030-01-11 00:30', false);
  update public.branches set is_active = true where id = a;
  perform pg_temp.want('4', a, '2030-01-11 00:31', true);
  perform pg_temp.want('4', a, '2030-01-11 12:00', true);
  perform pg_temp.want('4', a, '2030-01-12 00:30', false);

  -- ---- CASE 5 --------------------------------------------------------------
  perform pg_temp.want('5', a, '2030-01-12 12:00', true);
  update public.branches set is_active = false where id = a;
  perform pg_temp.want('5', a, '2030-01-12 12:01', false);
  update public.branches set is_active = true where id = a;
  perform pg_temp.want('5', a, '2030-01-13 00:30', false);
  update public.branches set is_active = true where id = a;
  update public.branches set is_active = false where id = a;
  perform pg_temp.want('5', a, '2030-01-13 12:00', false);
  update public.branches set is_active = true where id = a;

  -- ---- CASE 6 --------------------------------------------------------------
  perform pg_temp.want('6', a, '2030-01-14 05:00', false);   -- 4.5 hours late
  perform pg_temp.want('6', a, '2030-01-14 18:00', true);    -- 6 hours late

  -- ---- CASE 7 --------------------------------------------------------------
  if not pg_temp.is_open(b) or pg_temp.is_open(c)
     or exists (select 1 from public.branch_schedule_state where branch_id in (b, c)) then
    raise exception 'CASE 7 FAILED: a branch with no hours was touched';
  end if;
  perform pg_temp.hours(b, '17:00', '00:30');
  perform pg_temp.hours(c, '17:00', '00:30');
  perform pg_temp.want('7', b, '2030-01-14 18:01', true);
  perform pg_temp.want('7', b, '2030-01-15 02:00', false);
  perform pg_temp.want('7', c, '2030-01-15 17:00', false);
  if not pg_temp.is_open(b) then raise exception 'CASE 7 FAILED: B did not open'; end if;

  -- ---- CASE 8 --------------------------------------------------------------
  perform pg_temp.hours(b, '20:00', '23:00');
  perform pg_temp.want('8', b, '2030-01-15 17:01', false);
  perform pg_temp.want('8', b, '2030-01-15 20:00', true);

  -- ---- CASE 9 --------------------------------------------------------------
  perform pg_temp.want('9', b, '2030-01-15 23:00', false);
  update public.branches set delivery_fee = 7, is_active = false where id = b;
  perform pg_temp.want('9', b, '2030-01-16 20:00', true);

  -- ---- CASE 10 -------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.apply_branch_schedule(timestamptz)', 'execute')
       or has_function_privilege(v_role, 'public.branch_is_within_hours(uuid, timestamptz)', 'execute')
       or has_table_privilege(v_role, 'public.branch_schedule_state', 'select, insert, update, delete') then
      raise exception 'CASE 10 FAILED: %', v_role;
    end if;
  end loop;
  if (select count(*) from cron.job where jobname = 'branch-hours-open-close' and active
        and schedule = '* * * * *' and command = 'select public.apply_branch_schedule();') <> 1 then
    raise exception 'CASE 10 FAILED: job';
  end if;

  raise notice 'branch_hours_open_close_test: all 10 cases passed';
end $$;

rollback;
