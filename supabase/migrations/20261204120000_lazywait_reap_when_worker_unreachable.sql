-- ============================================================================
-- 20261204120000_lazywait_reap_when_worker_unreachable
--
-- Audit F-DELTA-07-002 (low), item 2's residual: when the `lazywait-sync`
-- worker cannot run, nothing reaps the POS queue, so every queued order waits
-- on "sending to the branch" with no deadline and the backlog is dead-lettered
-- in one burst on the next good run.
--
-- WHY THE WORKER CANNOT FIX THIS ITSELF. The finding pointed at the worker's
-- early 503 for an enabled integration with a blank `sync_trigger_secret`. But
-- with a blank secret NOTHING CALLS THE WORKER: this driver returns
-- `preflight_failed / sync_secret_missing` before its HTTP request, and the two
-- other callers (order-intake's kick and the post-payment handoff in
-- _shared/paymentSync.ts) skip the call when the secret is blank. Making the
-- worker sweep for an unauthenticated caller would therefore open an
-- unauthenticated write path on an internet-reachable function and still
-- sweep nothing. The worker keeps refusing unauthenticated callers.
--
-- THE FIX. This driver already runs every minute inside Postgres, and the
-- reaper is SQL. On every preflight path that returns WITHOUT invoking the
-- worker (no integration row, duplicate rows, blank trigger secret, missing
-- `lazywait_sync_project_url` vault secret) it now calls
-- `lazywait_reap_without_worker()`, which runs `reap_stale_lazywait_syncs`
-- with the worker's own constants (10 minutes, 5 attempts). When the driver
-- DOES invoke the worker, the worker reaps as before and this file adds
-- nothing to that path.
--
-- The missing-vault-secret case is the one the worker's own comment names as
-- the reason it keeps two reaping drivers; it is covered here too.
--
-- WHAT IT DOES NOT DO. The reaper queues `pos_failed` / `pos_confirmation_
-- required` customer messages in `notification_log`; sending them is the
-- worker's drain (it forwards them to push-dispatch), so while the worker is
-- unreachable a dead-lettered order shows its state in the app at once and its
-- push arrives on the next good run. The reaper never contacts the POS, so
-- running it without credentials is safe; it is time-thresholded and its
-- updates re-check their predicates, so a concurrent worker run cannot
-- double-process a row, and every notification insert is `on conflict do
-- nothing`.
--
-- Redefines `invoke_lazywait_sync_processor()` ONLY, derived from
-- 20260720120000 by four anchored insertions (one `perform` before each
-- preflight `return null;`), fidelity asserted by hash. Adds one function.
-- Money path untouched. No table, column, grant to clients, or row written.
-- No deploy implied: the worker is unchanged.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Pre-image: the driver must be exactly the 20260720120000 body (or this
--    file's own, on a re-run).
-- ---------------------------------------------------------------------------
do $$
declare v_md5 text;
begin
  select md5(prosrc) into v_md5 from pg_proc
   where pronamespace = 'public'::regnamespace and proname = 'invoke_lazywait_sync_processor';
  if v_md5 is null then
    raise exception 'invoke_lazywait_sync_processor() does not exist';
  end if;
  if v_md5 not in ('265d4eec0f7a5487a8298d7387929ff7', '119434839fdf685ce82f18892bcbfe34') then
    raise exception 'invoke_lazywait_sync_processor() is not the 20260720120000 body (md5(prosrc) %): re-derive this file', v_md5;
  end if;
  if to_regprocedure('public.reap_stale_lazywait_syncs(integer, integer)') is null then
    raise exception 'reap_stale_lazywait_syncs(integer, integer) does not exist';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. The reap a tick runs when it will not reach the worker
-- ---------------------------------------------------------------------------
-- The constants are the worker's: STALE_SYNC_TIMEOUT_MINUTES = 10 and
-- MAX_POS_ATTEMPTS = 5 in supabase/functions/_shared/lazywait.ts
-- (lazywaitReapWithoutWorkerWiring.test.ts pins that they agree). A failure is
-- contained here, so it can never change how the tick records its preflight.
create or replace function public.lazywait_reap_without_worker()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  begin
    v_result := public.reap_stale_lazywait_syncs(10, 5);
  exception when others then
    return jsonb_build_object('error', sqlstate);
  end;
  return v_result;
end $$;

revoke all on function public.lazywait_reap_without_worker() from public, anon, authenticated;
grant execute on function public.lazywait_reap_without_worker() to service_role;

-- ---------------------------------------------------------------------------
-- 2. The driver: unchanged except for the four preflight paths
-- ---------------------------------------------------------------------------
create or replace function public.invoke_lazywait_sync_processor()
returns bigint
language plpgsql
security definer
set search_path = public, vault, extensions, net
as $$
declare
  v_run_id         bigint;
  v_row_count      integer;
  v_secret_config  jsonb;
  v_trigger_secret text;
  v_project_url    text;
  v_request_id     bigint;
begin
  -- FIX 2 (transaction-safe): persist the run row BEFORE any validation, in the
  -- OUTER block, so the inner handler's rollback-to-savepoint cannot erase it.
  insert into public.lazywait_sync_requests (outcome, started_at)
  values ('starting', now())
  returning id into v_run_id;

  -- Retention runs FIRST, in the OUTER block, so it executes on EVERY path
  -- (preflight_failed / driver_error / pending / success) — even prolonged
  -- configuration failures — and is never rolled back by the inner handler's
  -- savepoint. Idempotent + concurrency-safe: a plain indexed DELETE of rows
  -- older than 14 days by started_at. The just-inserted run row (started_at =
  -- now()) and anything newer are excluded, so the current run and recent rows
  -- are never deleted. Never touches integration_sync_logs, orders, payment
  -- records, or any business/audit record.
  delete from public.lazywait_sync_requests
   where started_at < now() - interval '14 days';

  begin
    -- FIX 1: reconcile prior non-terminal rows into a DURABLE snapshot. Best
    -- effort: a reconcile hiccup must never abort the tick.
    begin
      -- (a) snapshot rows that now have an OBSERVED pg_net response.
      update public.lazywait_sync_requests led
         set responded_at = r.created,
             completed_at = r.created,
             http_status  = r.status_code,
             timed_out    = coalesce(r.timed_out, false),
             safe_error_message = left(r.error_msg, 200),
             error_code = case
               when coalesce(r.timed_out, false)      then 'timeout'
               when r.status_code is null             then 'transport_error'
               when r.status_code between 200 and 299 then null
               else 'http_' || r.status_code::text
             end,
             outcome = case
               when coalesce(r.timed_out, false)      then 'timeout'
               when r.status_code is null             then 'transport_error'
               when r.status_code between 200 and 299 then 'success_2xx'
               when r.status_code in (401, 403)       then 'auth_failed'
               when r.status_code = 429               then 'rate_limited'
               when r.status_code >= 500              then 'server_error_5xx'
               when r.status_code >= 400              then 'client_error_4xx'
               else 'transport_error'
             end
        from net._http_response r
       where led.request_id = r.id
         and led.outcome in ('starting', 'pending');   -- terminal rows immutable

      -- (b) age out rows with no observed response beyond the conservative
      -- window (15 min >> the 140s HTTP timeout, << pg_net's ~6h response retention).
      update public.lazywait_sync_requests led
         set outcome = 'expired_unknown', completed_at = now()
       where led.outcome in ('starting', 'pending')
         and led.id <> v_run_id
         and led.started_at < now() - interval '15 minutes'
         and not exists (select 1 from net._http_response r where r.id = led.request_id);
    exception when others then
      null;  -- reconciliation is best-effort
    end;

    -- FIX 2 preflight: expected failures UPDATE the run row and RETURN (no
    -- re-raise). No HTTP request, no claim, no worker invocation.
    select count(*) into v_row_count
      from public.integration_settings where provider_type = 'lazywait';
    if v_row_count = 0 then
      update public.lazywait_sync_requests
         set outcome='preflight_failed', error_code='lazywait_integration_missing', completed_at=now()
       where id = v_run_id;
      perform public.lazywait_reap_without_worker();
      return null;
    elsif v_row_count > 1 then
      update public.lazywait_sync_requests
         set outcome='preflight_failed', error_code='lazywait_integration_duplicate', completed_at=now()
       where id = v_run_id;
      perform public.lazywait_reap_without_worker();
      return null;
    end if;

    select secret_config into v_secret_config
      from public.integration_settings where provider_type = 'lazywait';
    -- RAW value: btrim only decides blankness; the value SENT is unchanged.
    v_trigger_secret := v_secret_config ->> 'sync_trigger_secret';
    if v_secret_config is null or v_trigger_secret is null or btrim(v_trigger_secret) = '' then
      update public.lazywait_sync_requests
         set outcome='preflight_failed', error_code='sync_secret_missing', completed_at=now()
       where id = v_run_id;
      perform public.lazywait_reap_without_worker();
      return null;
    end if;

    select decrypted_secret into v_project_url
      from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
    if v_project_url is null then
      update public.lazywait_sync_requests
         set outcome='preflight_failed', error_code='project_url_missing', completed_at=now()
       where id = v_run_id;
      perform public.lazywait_reap_without_worker();
      return null;
    end if;

    -- Send. Secret passed VERBATIM. Bounded batch. Async fire-and-forget.
    -- Timeout must cover the worker's worst-case SEQUENTIAL batch: up to 5 orders
    -- (claim_lazywait_sync_batch p_limit=5), each up to 8s CRM lookup
    -- (lazywaitFetch timeoutMs 8000) + 15s Create Order (timeoutMs 15000) = 23s,
    -- so ~115s, plus reaper/claim/record overhead. 140s safely covers that and
    -- stays below Supabase's 150s HTTP request idle timeout, while still
    -- surfacing a genuinely stalled request. The worker itself is UNCHANGED.
    select net.http_post(
      url := rtrim(v_project_url, '/') || '/functions/v1/lazywait-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_trigger_secret),
      body := jsonb_build_object('limit', 5),
      timeout_milliseconds := 140000
    ) into v_request_id;

    update public.lazywait_sync_requests
       set request_id = v_request_id, queued_at = now(), outcome = 'pending'
     where id = v_run_id;

    return v_request_id;

  exception when others then
    -- Unexpected internal error: record a DURABLE driver_error with only the
    -- SQLSTATE (never raw SQLERRM, which could disclose configuration). The
    -- 'starting' insert survives the savepoint rollback (it is in the outer block).
    update public.lazywait_sync_requests
       set outcome='driver_error', error_code = nullif(sqlstate, ''),
           safe_error_message = 'internal error', completed_at = now()
     where id = v_run_id;
    return null;
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Self-verification
-- ---------------------------------------------------------------------------
do $$
declare
  v_src text;
begin
  select prosrc into v_src from pg_proc
   where pronamespace = 'public'::regnamespace and proname = 'invoke_lazywait_sync_processor';
  if md5(v_src) <> '119434839fdf685ce82f18892bcbfe34' then
    raise exception 'driver body is not the derived post-image (md5 %)', md5(v_src);
  end if;
  -- One reap per preflight return, and none on the path that invokes the worker.
  if (length(v_src) - length(replace(v_src, 'perform public.lazywait_reap_without_worker();', '')))
       / length('perform public.lazywait_reap_without_worker();') <> 4 then
    raise exception 'the driver must reap on exactly the four preflight paths';
  end if;
  if position('perform public.lazywait_reap_without_worker();' in
              substr(v_src, position('select net.http_post(' in v_src))) > 0 then
    raise exception 'the driver must not reap on the path that invokes the worker';
  end if;
  -- The helper uses the worker's constants and contains a reaper failure.
  select prosrc into v_src from pg_proc
   where pronamespace = 'public'::regnamespace and proname = 'lazywait_reap_without_worker';
  if position('public.reap_stale_lazywait_syncs(10, 5)' in v_src) = 0 then
    raise exception 'lazywait_reap_without_worker() must call the reaper with the worker''s constants (10, 5)';
  end if;
  if v_src !~ 'begin\s+v_result := public\.reap_stale_lazywait_syncs\(10, 5\);\s+exception when others then' then
    raise exception 'lazywait_reap_without_worker() must contain a reaper failure in its own block';
  end if;
  -- The helper is not client-callable, and the driver's grants are unchanged.
  if has_function_privilege('anon', 'public.lazywait_reap_without_worker()', 'execute')
     or has_function_privilege('authenticated', 'public.lazywait_reap_without_worker()', 'execute')
     or has_function_privilege('anon', 'public.invoke_lazywait_sync_processor()', 'execute')
     or has_function_privilege('authenticated', 'public.invoke_lazywait_sync_processor()', 'execute') then
    raise exception 'lazywait reap/driver functions must not be client-callable';
  end if;
  if not has_function_privilege('service_role', 'public.lazywait_reap_without_worker()', 'execute') then
    raise exception 'service_role must be able to execute lazywait_reap_without_worker()';
  end if;
end $$;
