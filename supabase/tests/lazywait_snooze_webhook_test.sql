-- ============================================================================
-- When a Lazywait snooze check runs (migration 20261218120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue, so
-- "sent" below means one row in it. Time is moved by editing the state row.
--   1. Not configured: nothing is sent and nothing is recorded as started.
--   2. The first tick sends; the next one, inside check_every, does not.
--   3. A tick a few seconds short of check_every still counts as due.
--   4. An event sends at once, whatever check_every says.
--   5. More events inside 15 s send nothing more.
--   6. The next tick repeats the check once, and the one after it does not.
--   7. check_every = 30 minutes is respected without an event.
--   8. No client role can call either function or read the state; the job runs
--      the due check every minute.
--   9. check_every cannot be set to zero, and there is only ever one row.
-- ============================================================================
begin;

create function pg_temp.sent() returns bigint language sql as
  $$ select count(*) from net.http_request_queue $$;
create function pg_temp.age(p_started interval, p_requested interval) returns void language sql as
  $$ update public.lazywait_snooze_sync_state
        set started_at = clock_timestamp() - p_started, requested_at = clock_timestamp() - p_requested $$;

do $$
declare
  v_n    bigint;
  v_role text;
begin
  if not exists (select 1 from vault.secrets where name = 'lazywait_sync_project_url') then
    perform vault.create_secret('https://proj-ref.supabase.co', 'lazywait_sync_project_url', 'snooze test');
  end if;
  delete from public.integration_settings where provider_type = 'lazywait';
  v_n := pg_temp.sent();

  -- ---- CASE 1 --------------------------------------------------------------
  if public.run_lazywait_snooze_sync_if_due() or public.request_lazywait_snooze_sync()
     or pg_temp.sent() <> v_n
     or (select started_at from public.lazywait_snooze_sync_state) is not null then
    raise exception 'CASE 1 FAILED';
  end if;

  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":"ok"}'::jsonb);
  update public.lazywait_snooze_sync_state set requested_at = null;

  -- ---- CASE 2 --------------------------------------------------------------
  if not public.run_lazywait_snooze_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 2 FAILED: first tick';
  end if;
  perform pg_temp.age('60 seconds', null);
  if public.run_lazywait_snooze_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 2 FAILED: early tick sent';
  end if;

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.age('117 seconds', null);
  if not public.run_lazywait_snooze_sync_if_due() then raise exception 'CASE 3 FAILED'; end if;

  -- ---- CASES 4 and 5 -------------------------------------------------------
  update public.lazywait_snooze_sync_state set check_every = interval '30 minutes';
  perform pg_temp.age('60 seconds', null);
  v_n := pg_temp.sent();
  if not public.request_lazywait_snooze_sync() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 4 FAILED';
  end if;
  if public.request_lazywait_snooze_sync() or public.request_lazywait_snooze_sync()
     or public.run_lazywait_snooze_sync_if_due() or pg_temp.sent() <> v_n + 1 then
    raise exception 'CASE 5 FAILED';
  end if;

  -- ---- CASE 6 --------------------------------------------------------------
  perform pg_temp.age('40 seconds', '40 seconds');
  if not public.run_lazywait_snooze_sync_if_due() then raise exception 'CASE 6 FAILED: not repeated'; end if;
  perform pg_temp.age('60 seconds', '100 seconds');
  if public.run_lazywait_snooze_sync_if_due() then raise exception 'CASE 6 FAILED: repeated twice'; end if;

  -- ---- CASE 7 --------------------------------------------------------------
  perform pg_temp.age('29 minutes', '2 hours');
  if public.run_lazywait_snooze_sync_if_due() then raise exception 'CASE 7 FAILED: early'; end if;
  perform pg_temp.age('30 minutes', '2 hours');
  if not public.run_lazywait_snooze_sync_if_due() then raise exception 'CASE 7 FAILED: late'; end if;

  -- ---- CASE 8 --------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.run_lazywait_snooze_sync_if_due()', 'execute')
       or has_function_privilege(v_role, 'public.request_lazywait_snooze_sync()', 'execute')
       or has_table_privilege(v_role, 'public.lazywait_snooze_sync_state', 'select, insert, update, delete') then
      raise exception 'CASE 8 FAILED: %', v_role;
    end if;
  end loop;
  if (select schedule || ' ' || command from cron.job where jobname = 'lazywait-snooze-sync')
     is distinct from '* * * * * select public.run_lazywait_snooze_sync_if_due();' then
    raise exception 'CASE 8 FAILED: job';
  end if;

  -- ---- CASE 9 --------------------------------------------------------------
  begin
    update public.lazywait_snooze_sync_state set check_every = interval '0';
    raise exception 'CASE 9 FAILED: zero accepted' using errcode = 'XX000';
  exception when check_violation then null;
  end;
  begin
    insert into public.lazywait_snooze_sync_state default values;
    raise exception 'CASE 9 FAILED: second row' using errcode = 'XX000';
  exception when unique_violation then null;
  end;

  raise notice 'lazywait_snooze_webhook_test: all 9 cases passed';
end $$;

rollback;
