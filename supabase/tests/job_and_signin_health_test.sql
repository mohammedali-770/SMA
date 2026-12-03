-- ============================================================================
-- Job health reads what the automation engines recorded, the alert mail
-- dispatcher is a monitored job, and the email and sign-in-code cards report
-- delivery (migration 20261211120000_job_and_signin_health; audit item 12:
-- F-DBM-09-001, F-X16-006, F-X16-004).
--
--   CASE 1  an evaluator run that failed inside reads failing even though
--           pg_cron says succeeded, and derives engine_failure (warning); a
--           newer successful run clears it; a skipped run does not fail it; a
--           failure older than the job's window does not hold it
--   CASE 2  the same for the digest
--   CASE 3  operations-alert-dispatch is a monitored, non-critical job (7 jobs,
--           3 critical, 4 automation)
--   CASE 4  sign-in codes, the owner's thresholds: idle with no sends; healthy;
--           degraded on 1 failure; failing at 5 of 10; degraded at 5 of 11 and
--           at 4 of 4; a delivery report counts; sends older than 30 minutes do
--           not; conditions critical / warning; no phone number anywhere
--   CASE 5  alert mail: not_monitored while off; configuration_error with no
--           recipients; healthy; failing with a 20-minute-old pending row;
--           degraded with a failed row in 24 hours; conditions
--   CASE 6  a disabled or unconfigured card is not read for delivery
--
-- Transactional; every case raises 'CASE n FAILED: ...'. Nothing is sent.
-- ============================================================================
begin;

create temporary table t_now (k text primary key, v text);

create function pg_temp.snap() returns jsonb language sql as $$
  select public.operations_health_snapshot_internal();
$$;
create function pg_temp.sys(p_id text) returns jsonb language sql as $$
  select x from jsonb_array_elements(pg_temp.snap() -> 'systems') x where x ->> 'id' = p_id;
$$;
create function pg_temp.job(p_name text) returns jsonb language sql as $$
  select j from jsonb_array_elements(pg_temp.sys('database_jobs') -> 'details' -> 'jobs') j
   where j ->> 'job_name' = p_name;
$$;
create function pg_temp.cond(p_fp text) returns jsonb language sql as $$
  select c from jsonb_array_elements(public.operations_alerts_derive_pre_stranded(pg_temp.snap(), '{}'::jsonb)) c
   where c ->> 'fingerprint' = p_fp;
$$;
create function pg_temp.cron_ok(p_name text, p_schedule text) returns void language sql as $$
  update cron.job set active = true, schedule = p_schedule where jobname = p_name;
  delete from cron.job_run_details where jobid in (select jobid from cron.job where jobname = p_name);
  insert into cron.job_run_details (jobid, status, start_time, end_time)
  select jobid, 'succeeded', now() - interval '70 seconds', now() - interval '60 seconds'
    from cron.job where jobname = p_name;
$$;
create function pg_temp.run(p_kind text, p_status text, p_age interval) returns void language sql as $$
  insert into public.operations_alert_runs (kind, status, started_at, finished_at, safe_error_code)
  values (p_kind, p_status, now() - p_age - interval '5 seconds', now() - p_age,
          case when p_status = 'failed' then 'XX000' end);
$$;
-- n sign-in sends, f of them failed, all p_age old.
create function pg_temp.sends(p_n int, p_failed int, p_age interval default interval '1 minute') returns void
language plpgsql as $$
declare i int;
begin
  for i in 1 .. p_n loop
    insert into public.whatsapp_message_logs (phone_e164, message_type, template_name, provider_message_id, provider_status, created_at)
    values ('+966500000001', case when i % 2 = 0 then 'otp_send' else 'auth_login' end, 'test_tpl',
            'wamid.T' || i || '-' || floor(random() * 1e9)::bigint,
            case when i <= p_failed then 'failed' else 'sent' end, now() - p_age);
  end loop;
end $$;
create function pg_temp.reset_wa() returns void language sql as $$
  delete from public.whatsapp_message_logs;
$$;

-- Configure the WhatsApp and email integrations as a working deployment would.
update public.integration_settings
   set enabled = true,
       public_config = public_config || jsonb_build_object('phone_number_id', '123', 'otp_template_name_en', 'otp'),
       secret_config = secret_config || jsonb_build_object('access_token', 'test')
 where provider_type = 'whatsapp';
update public.integration_settings
   set enabled = true,
       public_config = public_config || jsonb_build_object('host', 'smtp.example.test', 'from_email', 'alerts@example.test')
 where provider_type = 'email';

-- CASE 1
do $$
declare j jsonb; c jsonb;
begin
  perform pg_temp.cron_ok('operations-alerts-evaluator', '*/5 * * * *');
  delete from public.operations_alert_runs;
  perform pg_temp.run('evaluate', 'success', interval '6 minutes');
  if pg_temp.job('operations-alerts-evaluator') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 1 FAILED: setup, the evaluator reads %', pg_temp.job('operations-alerts-evaluator') ->> 'state';
  end if;
  perform pg_temp.run('evaluate', 'failed', interval '1 minute');
  j := pg_temp.job('operations-alerts-evaluator');
  if j ->> 'state' is distinct from 'failing' or j ->> 'engine_status' is distinct from 'failed' or j ->> 'engine_safe_error_code' is distinct from 'XX000'
     or j ->> 'latest_terminal_status' is distinct from 'succeeded' then
    raise exception 'CASE 1 FAILED: a failed evaluator run reads %', j;
  end if;
  c := pg_temp.cond('database_jobs:job_health:operations-alerts-evaluator');
  if c ->> 'condition_code' is distinct from 'engine_failure' or c ->> 'severity' is distinct from 'warning' then
    raise exception 'CASE 1 FAILED: the condition is %', c;
  end if;
  perform pg_temp.run('evaluate', 'success', interval '30 seconds');
  if pg_temp.job('operations-alerts-evaluator') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 1 FAILED: a newer success did not clear it';
  end if;
  perform pg_temp.run('evaluate', 'skipped', interval '10 seconds');
  if pg_temp.job('operations-alerts-evaluator') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 1 FAILED: a skipped run failed the job';
  end if;
  -- Switched off after a failure: the latest finished run is the skip, and it
  -- decides. Evaluation that is off is not failing.
  perform pg_temp.run('evaluate', 'failed', interval '8 seconds');
  perform pg_temp.run('evaluate', 'skipped', interval '4 seconds');
  if pg_temp.job('operations-alerts-evaluator') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 1 FAILED: a skip after a failure still reads %', pg_temp.job('operations-alerts-evaluator') ->> 'state';
  end if;
  delete from public.operations_alert_runs;
  perform pg_temp.run('evaluate', 'failed', interval '20 minutes');
  if pg_temp.job('operations-alerts-evaluator') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 1 FAILED: a failure older than the 15-minute window held the job';
  end if;
  raise notice 'CASE 1 ok: the evaluator is judged by its own runs';
end $$;

-- CASE 2
do $$
begin
  perform pg_temp.cron_ok('operations-digest-generator', '0 * * * *');
  delete from public.operations_alert_runs where kind = 'digest';
  perform pg_temp.run('digest', 'failed', interval '5 minutes');
  if pg_temp.job('operations-digest-generator') ->> 'state' is distinct from 'failing'
     or pg_temp.cond('database_jobs:job_health:operations-digest-generator') ->> 'condition_code' is distinct from 'engine_failure' then
    raise exception 'CASE 2 FAILED: a failed digest run reads %', pg_temp.job('operations-digest-generator');
  end if;
  raise notice 'CASE 2 ok: the digest too';
end $$;

-- CASE 3
do $$
declare d jsonb := pg_temp.sys('database_jobs') -> 'details'; j jsonb;
begin
  if (d ->> 'expected_jobs')::int is distinct from 7 or (d ->> 'critical_jobs')::int is distinct from 3 or (d ->> 'automation_jobs')::int is distinct from 4
     or jsonb_array_length(d -> 'jobs') <> 7 then
    raise exception 'CASE 3 FAILED: the counts are %', d - 'jobs';
  end if;
  j := pg_temp.job('operations-alert-dispatch');
  if j is null or (j ->> 'critical')::boolean or j ->> 'expected_schedule' is distinct from '*/5 * * * *' then
    raise exception 'CASE 3 FAILED: the dispatcher job is %', j;
  end if;
  perform pg_temp.cron_ok('operations-alert-dispatch', '*/5 * * * *');
  if pg_temp.job('operations-alert-dispatch') ->> 'state' is distinct from 'healthy' then
    raise exception 'CASE 3 FAILED: a dispatcher with a recent success reads %', pg_temp.job('operations-alert-dispatch') ->> 'state';
  end if;
  update cron.job_run_details set end_time = now() - interval '20 minutes', start_time = now() - interval '21 minutes'
   where jobid = (select jobid from cron.job where jobname = 'operations-alert-dispatch');
  if pg_temp.job('operations-alert-dispatch') ->> 'state' is distinct from 'failing'
     or pg_temp.cond('database_jobs:job_health:operations-alert-dispatch') ->> 'severity' is distinct from 'warning' then
    raise exception 'CASE 3 FAILED: a dispatcher silent for 20 minutes reads %', pg_temp.job('operations-alert-dispatch') ->> 'state';
  end if;
  raise notice 'CASE 3 ok: the dispatcher is monitored, non-critical';
end $$;

-- CASE 4
do $$
declare s jsonb; c jsonb;
begin
  perform pg_temp.reset_wa();
  insert into t_now values ('overall', pg_temp.snap() ->> 'overall_state');
  if pg_temp.sys('otp') ->> 'state' is distinct from 'idle' then raise exception 'CASE 4 FAILED: no sends reads %', pg_temp.sys('otp') ->> 'state'; end if;
  perform pg_temp.sends(10, 0);
  if pg_temp.sys('otp') ->> 'state' is distinct from 'healthy' then raise exception 'CASE 4 FAILED: 0 of 10 reads %', pg_temp.sys('otp') ->> 'state'; end if;
  if pg_temp.cond('otp:delivery') is not null then raise exception 'CASE 4 FAILED: healthy raised a condition'; end if;

  perform pg_temp.reset_wa(); perform pg_temp.sends(10, 1);
  s := pg_temp.sys('otp');
  if s ->> 'state' is distinct from 'degraded' or (s -> 'details' ->> 'failed')::int is distinct from 1 or (s -> 'details' ->> 'sends')::int is distinct from 10 then
    raise exception 'CASE 4 FAILED: 1 of 10 reads %', s;
  end if;
  c := pg_temp.cond('otp:delivery');
  if c ->> 'severity' is distinct from 'warning' or c ->> 'condition_code' is distinct from 'degraded' then raise exception 'CASE 4 FAILED: degraded condition %', c; end if;

  perform pg_temp.reset_wa(); perform pg_temp.sends(10, 5);
  s := pg_temp.sys('otp');
  if s ->> 'state' is distinct from 'failing' then raise exception 'CASE 4 FAILED: 5 of 10 reads %', s ->> 'state'; end if;
  c := pg_temp.cond('otp:delivery');
  if c ->> 'severity' is distinct from 'critical' or (c -> 'safe_evidence' ->> 'failed')::int is distinct from 5 then
    raise exception 'CASE 4 FAILED: failing condition %', c;
  end if;
  if pg_temp.snap()::text like '%966500000001%' or c::text like '%966500000001%' then
    raise exception 'CASE 4 FAILED: a phone number reached the snapshot or the condition';
  end if;
  if not exists (select 1 from jsonb_array_elements(pg_temp.snap() -> 'attention') a
                  where a ->> 'code' = 'OTP_DELIVERY_FAILING' and a ->> 'severity' = 'critical') then
    raise exception 'CASE 4 FAILED: no OTP_DELIVERY_FAILING attention item';
  end if;
  if pg_temp.snap() ->> 'overall_state' is distinct from (select v from t_now where k = 'overall') then
    raise exception 'CASE 4 FAILED: failing sign-in codes moved the platform state';
  end if;

  perform pg_temp.reset_wa(); perform pg_temp.sends(11, 5);
  if pg_temp.sys('otp') ->> 'state' is distinct from 'degraded' then raise exception 'CASE 4 FAILED: 5 of 11 reads %', pg_temp.sys('otp') ->> 'state'; end if;
  perform pg_temp.reset_wa(); perform pg_temp.sends(4, 4);
  if pg_temp.sys('otp') ->> 'state' is distinct from 'degraded' then raise exception 'CASE 4 FAILED: 4 of 4 reads %', pg_temp.sys('otp') ->> 'state'; end if;

  -- A send accepted by Meta whose delivery report says failed.
  perform pg_temp.reset_wa(); perform pg_temp.sends(2, 0);
  insert into public.whatsapp_message_logs (phone_e164, message_type, provider_message_id, provider_status)
  select '+966500000001', 'status', provider_message_id, 'failed'
    from public.whatsapp_message_logs where message_type in ('auth_login', 'otp_send') limit 1;
  if (pg_temp.sys('otp') -> 'details' ->> 'failed')::int is distinct from 1 or (pg_temp.sys('otp') -> 'details' ->> 'sends')::int is distinct from 2 then
    raise exception 'CASE 4 FAILED: a failed delivery report was not counted (%)', pg_temp.sys('otp') -> 'details';
  end if;

  perform pg_temp.reset_wa(); perform pg_temp.sends(10, 10, interval '31 minutes');
  if pg_temp.sys('otp') ->> 'state' is distinct from 'idle' then raise exception 'CASE 4 FAILED: sends 31 minutes old were read'; end if;
  raise notice 'CASE 4 ok: sign-in codes at the owner''s thresholds';
end $$;

-- CASE 5
do $$
declare v_admin uuid := gen_random_uuid(); s jsonb; c jsonb;
begin
  delete from public.operations_alert_outbox where channel = 'email';
  update public.profiles set email = null where role = 'admin';
  update public.operations_alert_settings set external_dispatch_enabled = false;
  if pg_temp.sys('email') ->> 'state' is distinct from 'not_monitored' then
    raise exception 'CASE 5 FAILED: mail off reads %', pg_temp.sys('email') ->> 'state';
  end if;
  update public.operations_alert_settings set external_dispatch_enabled = true;
  s := pg_temp.sys('email');
  if s ->> 'state' is distinct from 'configuration_error' or (s -> 'details' ->> 'recipient_count')::int is distinct from 0 then
    raise exception 'CASE 5 FAILED: no recipients reads %', s;
  end if;
  if pg_temp.cond('email:delivery') ->> 'severity' is distinct from 'critical' then raise exception 'CASE 5 FAILED: no critical condition'; end if;

  insert into auth.users (id) values (v_admin);
  insert into public.profiles (id) values (v_admin) on conflict do nothing;
  update public.profiles set role = 'admin', email = 'ops@example.test' where id = v_admin;
  if pg_temp.sys('email') ->> 'state' is distinct from 'healthy' then raise exception 'CASE 5 FAILED: with a recipient reads %', pg_temp.sys('email') ->> 'state'; end if;
  if pg_temp.snap()::text like '%ops@example.test%' then raise exception 'CASE 5 FAILED: a recipient address reached the snapshot'; end if;

  set local session_replication_role = replica;
  insert into public.operations_alert_outbox
    (idempotency_key, alert_event_id, channel, language, subject_safe, body_safe, status, created_at)
  values ('t-mail-old', gen_random_uuid(), 'email', 'en', 's', 'b', 'pending', now() - interval '20 minutes');
  -- Replica stays on for the updates below: an update re-checks the foreign key
  -- of a row inserted in this transaction, and this row has no alert event.
  if pg_temp.sys('email') ->> 'state' is distinct from 'failing' then raise exception 'CASE 5 FAILED: a 20-minute pending row reads %', pg_temp.sys('email') ->> 'state'; end if;
  update public.operations_alert_outbox set created_at = now() - interval '5 minutes' where idempotency_key = 't-mail-old';
  if pg_temp.sys('email') ->> 'state' is distinct from 'healthy' then raise exception 'CASE 5 FAILED: a 5-minute pending row reads %', pg_temp.sys('email') ->> 'state'; end if;
  update public.operations_alert_outbox set status = 'failed' where idempotency_key = 't-mail-old';
  if pg_temp.sys('email') ->> 'state' is distinct from 'degraded' or pg_temp.cond('email:delivery') ->> 'severity' is distinct from 'warning' then
    raise exception 'CASE 5 FAILED: a failed row reads %', pg_temp.sys('email') ->> 'state';
  end if;
  set local session_replication_role = origin;
  raise notice 'CASE 5 ok: alert mail reports delivery';
end $$;

-- CASE 6
do $$
begin
  update public.integration_settings set enabled = false where provider_type in ('whatsapp', 'email');
  perform pg_temp.sends(10, 10);
  if pg_temp.sys('otp') ->> 'state' is distinct from 'disabled' or pg_temp.sys('email') ->> 'state' is distinct from 'disabled'
     or pg_temp.cond('otp:delivery') is not null or pg_temp.cond('email:delivery') is not null then
    raise exception 'CASE 6 FAILED: a switched-off card was read for delivery';
  end if;
  raise notice 'CASE 6 ok: switched-off cards are not read';
end $$;

rollback;
