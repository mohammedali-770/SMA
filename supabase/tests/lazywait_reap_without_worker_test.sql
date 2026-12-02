-- ============================================================================
-- The POS queue keeps being reaped when the pg_cron driver cannot reach the
-- lazywait-sync worker (migration 20261204120000, audit F-DELTA-07-002).
--
-- HERMETIC: the harness's net.http_post only queues a row in
-- net.http_request_queue, so no HTTP leaves the database; HTTP calls are
-- counted there. Everything is rolled back. Each case RAISES on failure.
--
--   1. Enabled integration, BLANK trigger secret: the tick records
--      preflight_failed / sync_secret_missing, makes no HTTP call, and still
--      dead-letters a past-deadline order (queuing its pos_failed message) and
--      requeues a stale proven-not-sent 'syncing' claim.
--   2. Valid secret, MISSING project-URL vault secret: same, with
--      project_url_missing.
--   3. NO integration row: same, with lazywait_integration_missing.
--   4. Healthy configuration: the tick invokes the worker and does NOT reap in
--      SQL; the past-deadline order is left for the worker.
--   5. A failing reaper is contained: the tick still records its preflight,
--      returns null and raises nothing; the helper reports the SQLSTATE.
--   6. The helper is not client-callable.
-- ============================================================================
begin;


set local session_replication_role = replica;  -- fixtures without triggers/FKs

do $$
declare
  v_secret uuid;
  v_calls  int;
  v_rid    bigint;
  v_outcome text;
  v_ec     text;
  v_state  text;
  v_err    text;
  v_res    jsonb;
  v_o1 uuid := gen_random_uuid();  -- pending, past deadline
  v_s1 uuid := gen_random_uuid();  -- stale 'syncing', no ref, not sent
  v_o2 uuid := gen_random_uuid();
  v_o3 uuid := gen_random_uuid();
  v_o4 uuid := gen_random_uuid();
  v_o5 uuid := gen_random_uuid();
begin
  select id into v_secret from vault.secrets where name = 'lazywait_sync_project_url';
  if v_secret is null then
    v_secret := vault.create_secret('https://proj-ref.supabase.co', 'lazywait_sync_project_url', 'reap without worker test');
  else
    perform vault.update_secret(v_secret, new_secret := 'https://proj-ref.supabase.co');
  end if;

  -- ---- CASE 1: enabled, blank trigger secret -------------------------------
  delete from public.integration_settings where provider_type = 'lazywait';
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"api_token":"x"}'::jsonb);

  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, lazywait_sync_state, lazywait_ref,
     pos_create_attempted_at, pos_sync_started_at, pos_sync_deadline_at, sync_attempt_count, updated_at)
  values
    (v_o1, 'RW-1', gen_random_uuid(), 'pickup', 10, 10, 'pending', null, null,
     now() - interval '20 minutes', now() - interval '1 minute', 0, now() - interval '20 minutes'),
    (v_s1, 'RW-1S', gen_random_uuid(), 'pickup', 10, 10, 'syncing', null, null,
     now() - interval '2 minutes', now() + interval '8 minutes', 1, now() - interval '30 minutes');

  select count(*) into v_calls from net.http_request_queue;
  v_rid := public.invoke_lazywait_sync_processor();
  if v_rid is not null then raise exception 'CASE 1 FAILED: returned a request id %', v_rid; end if;
  select outcome, error_code into v_outcome, v_ec from public.lazywait_sync_requests order by id desc limit 1;
  if v_outcome <> 'preflight_failed' or v_ec <> 'sync_secret_missing' then
    raise exception 'CASE 1 FAILED: outcome=% ec=%', v_outcome, v_ec;
  end if;
  if (select count(*) from net.http_request_queue) <> v_calls then raise exception 'CASE 1 FAILED: HTTP call made'; end if;
  select lazywait_sync_state, sync_last_error into v_state, v_err from public.orders where id = v_o1;
  if v_state <> 'dead_letter' or v_err <> 'pos_sync_deadline_exceeded' then
    raise exception 'CASE 1 FAILED: past-deadline order not swept (state=% err=%)', v_state, v_err;
  end if;
  if not exists (select 1 from public.notification_log
                  where kind = 'pos_sync' and order_id = v_o1 and status = 'pos_failed' and send_status = 'pending') then
    raise exception 'CASE 1 FAILED: no pos_failed message queued for the swept order';
  end if;
  select lazywait_sync_state, sync_last_error into v_state, v_err from public.orders where id = v_s1;
  if v_state <> 'failed' or v_err <> 'reclaimed_stale_syncing_no_ref' then
    raise exception 'CASE 1 FAILED: stale claim not requeued (state=% err=%)', v_state, v_err;
  end if;

  -- ---- CASE 2: valid secret, missing project-URL vault secret --------------
  perform vault.update_secret(v_secret, new_name := 'lazywait_sync_project_url__unset_for_test');
  update public.integration_settings set secret_config = '{"sync_trigger_secret":"ok"}'::jsonb
   where provider_type = 'lazywait';
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, lazywait_sync_state,
     pos_sync_started_at, pos_sync_deadline_at, sync_attempt_count, updated_at)
  values (v_o2, 'RW-2', gen_random_uuid(), 'pickup', 10, 10, 'pending',
          now() - interval '20 minutes', now() - interval '1 minute', 0, now() - interval '20 minutes');
  select count(*) into v_calls from net.http_request_queue;
  perform public.invoke_lazywait_sync_processor();
  select outcome, error_code into v_outcome, v_ec from public.lazywait_sync_requests order by id desc limit 1;
  if v_outcome <> 'preflight_failed' or v_ec <> 'project_url_missing' then
    raise exception 'CASE 2 FAILED: outcome=% ec=%', v_outcome, v_ec;
  end if;
  if (select count(*) from net.http_request_queue) <> v_calls then raise exception 'CASE 2 FAILED: HTTP call made'; end if;
  if (select lazywait_sync_state from public.orders where id = v_o2) <> 'dead_letter' then
    raise exception 'CASE 2 FAILED: past-deadline order not swept';
  end if;
  perform vault.update_secret(v_secret, new_name := 'lazywait_sync_project_url');

  -- ---- CASE 3: no integration row -----------------------------------------
  delete from public.integration_settings where provider_type = 'lazywait';
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, lazywait_sync_state,
     pos_sync_started_at, pos_sync_deadline_at, sync_attempt_count, updated_at)
  values (v_o3, 'RW-3', gen_random_uuid(), 'pickup', 10, 10, 'pending',
          now() - interval '20 minutes', now() - interval '1 minute', 0, now() - interval '20 minutes');
  perform public.invoke_lazywait_sync_processor();
  select outcome, error_code into v_outcome, v_ec from public.lazywait_sync_requests order by id desc limit 1;
  if v_outcome <> 'preflight_failed' or v_ec <> 'lazywait_integration_missing' then
    raise exception 'CASE 3 FAILED: outcome=% ec=%', v_outcome, v_ec;
  end if;
  if (select lazywait_sync_state from public.orders where id = v_o3) <> 'dead_letter' then
    raise exception 'CASE 3 FAILED: past-deadline order not swept';
  end if;

  -- ---- CASE 4: healthy configuration: the worker reaps, not the driver -----
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":"ok"}'::jsonb);
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, lazywait_sync_state,
     pos_sync_started_at, pos_sync_deadline_at, sync_attempt_count, updated_at)
  values (v_o4, 'RW-4', gen_random_uuid(), 'pickup', 10, 10, 'pending',
          now() - interval '20 minutes', now() - interval '1 minute', 0, now() - interval '20 minutes');
  select count(*) into v_calls from net.http_request_queue;
  v_rid := public.invoke_lazywait_sync_processor();
  if v_rid is null then raise exception 'CASE 4 FAILED: the worker was not invoked'; end if;
  if (select count(*) from net.http_request_queue) <> v_calls + 1 then raise exception 'CASE 4 FAILED: expected one HTTP call'; end if;
  if (select lazywait_sync_state from public.orders where id = v_o4) <> 'pending' then
    raise exception 'CASE 4 FAILED: the driver reaped although it invoked the worker';
  end if;

  -- ---- CASE 5: a failing reaper is contained ------------------------------
  execute $sql$
    create or replace function public.reap_stale_lazywait_syncs(p_timeout_minutes integer default 10, p_max_attempts integer default 5)
    returns jsonb language plpgsql as $b$ begin raise exception 'simulated reaper failure'; end $b$
  $sql$;
  update public.integration_settings set secret_config = '{}'::jsonb where provider_type = 'lazywait';
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, lazywait_sync_state,
     pos_sync_started_at, pos_sync_deadline_at, sync_attempt_count, updated_at)
  values (v_o5, 'RW-5', gen_random_uuid(), 'pickup', 10, 10, 'pending',
          now() - interval '20 minutes', now() - interval '1 minute', 0, now() - interval '20 minutes');
  v_rid := public.invoke_lazywait_sync_processor();
  if v_rid is not null then raise exception 'CASE 5 FAILED: returned a request id'; end if;
  select outcome, error_code into v_outcome, v_ec from public.lazywait_sync_requests order by id desc limit 1;
  if v_outcome <> 'preflight_failed' or v_ec <> 'sync_secret_missing' then
    raise exception 'CASE 5 FAILED: a reaper failure changed the preflight record (outcome=% ec=%)', v_outcome, v_ec;
  end if;
  if (select lazywait_sync_state from public.orders where id = v_o5) <> 'pending' then
    raise exception 'CASE 5 FAILED: order changed although the reaper failed';
  end if;
  v_res := public.lazywait_reap_without_worker();
  if v_res ->> 'error' is distinct from 'P0001' then
    raise exception 'CASE 5 FAILED: helper did not report the reaper failure (%)', v_res;
  end if;

  -- ---- CASE 6: not client-callable -----------------------------------------
  if has_function_privilege('anon', 'public.lazywait_reap_without_worker()', 'execute')
     or has_function_privilege('authenticated', 'public.lazywait_reap_without_worker()', 'execute') then
    raise exception 'CASE 6 FAILED: helper is client-callable';
  end if;

  raise notice 'lazywait_reap_without_worker_test: all 6 cases passed';
end $$;

rollback;
