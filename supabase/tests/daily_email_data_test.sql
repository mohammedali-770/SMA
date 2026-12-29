-- ============================================================================
-- operations_daily_email_data (20261228120000): what the morning email is told.
--   CASE 1  a digest email row is answered for ITS period: completed, sales,
--           cancelled and refunded, by period edge, and no customer data
--   CASE 2  open incidents carry order, branch and total; unsettled, silenced
--           and resolved ones are left out; `silenced` says a person did it
--   CASE 3  alerts that restate an incident are dropped, others kept; stranded
--           orders are dropped only when a POS incident names every one of them
--   CASE 4  an in-app row, an alert email and an unknown id answer NULL
--   CASE 5  reading writes nothing, and only service_role may call it
-- Single transaction, rolled back. Disposable/local database only.
-- ============================================================================
begin;

do $$
declare
  v_branch uuid := gen_random_uuid();
  v_start  timestamptz := (((now() at time zone 'Asia/Riyadh')::date - 1)::timestamp) at time zone 'Asia/Riyadh';
  v_end    timestamptz := ((now() at time zone 'Asia/Riyadh')::date::timestamp) at time zone 'Asia/Riyadh';
  v_o      uuid;
  v_row    uuid;
  v_event  uuid;
  v_d      jsonb;
  v_n      bigint;
  r        record;
begin
  insert into public.branches (id, name_en, name_ar, is_active) values (v_branch, 'Mail', 'فرع البريد', true);
  delete from public.order_integrity_incidents;
  delete from public.operations_alert_state;

  -- (status, total, created_at): two inside at the edges, two just outside.
  for r in select * from (values
      ('delivered', 100.5, v_start, 'DE-1'),
      ('delivered', 20.0, v_end - interval '1 second', 'DE-2'),
      ('delivered', 900.0, v_start - interval '1 second', 'DE-3'),
      ('delivered', 900.0, v_end, 'DE-4'),
      ('cancelled', 7.0, v_start + interval '1 hour', 'DE-5'),
      ('preparing', 50.0, v_start + interval '1 hour', 'DE-6')) t(st, total, at, num) loop
    v_o := gen_random_uuid();
    insert into public.orders (id, order_number, branch_id, branch_name_ar, order_type, status, subtotal, total,
                               payment_method, payment_status, customer_name, customer_phone)
    values (v_o, r.num, v_branch, 'فرع البريد', 'pickup', r.st::public.order_status, r.total, r.total,
            'cash', 'pending', 'SECRET NAME', 'SECRET PHONE');
    update public.orders set created_at = r.at, order_number = r.num where id = v_o;
  end loop;
  select id into v_o from public.orders where order_number = 'DE-5';
  insert into public.order_refunds (order_id, provider, idempotency_key, amount, currency, status, completed_at)
  values (v_o, 'moyasar', 'de-refund-1', 7, 'SAR', 'succeeded', v_start + interval '2 hours'),
         ((select id from public.orders where order_number = 'DE-1'), 'moyasar', 'de-refund-2', 70, 'SAR', 'succeeded', v_end),
         ((select id from public.orders where order_number = 'DE-2'), 'moyasar', 'de-refund-3', 700, 'SAR', 'failed', v_start + interval '2 hours');

  update public.operations_alert_settings
     set digest_generation_enabled = true, external_dispatch_enabled = true,
         dispatch_language = 'en', timezone = 'Asia/Riyadh', digest_local_time = '00:00';
  delete from public.operations_digest_runs;
  perform public.operations_digest_generate();
  select id into v_row from public.operations_alert_outbox where channel = 'email' and digest_run_id is not null;
  if v_row is null then raise exception 'FIXTURE: no digest email row'; end if;

  v_d := public.operations_daily_email_data(v_row);
  if (v_d #>> '{sales,completed}')::int is distinct from 2
     or (v_d #>> '{sales,sales}')::numeric is distinct from 120.5
     or (v_d #>> '{sales,cancelled}')::int is distinct from 1
     or (v_d #>> '{sales,refunded}')::numeric is distinct from 7 then
    raise exception 'CASE 1 FAILED: %', v_d -> 'sales';
  end if;
  if (v_d ->> 'digest_date')::date is distinct from (now() at time zone 'Asia/Riyadh')::date - 1
     or jsonb_array_length(v_d -> 'systems') is distinct from 10
     or v_d -> 'incidents' is distinct from '[]'::jsonb
     or (v_d ->> 'silenced')::boolean is distinct from false then
    raise exception 'CASE 1 FAILED: %', v_d;
  end if;

  insert into public.order_integrity_incidents
    (fingerprint, rule_code, severity, entity_type, order_id, status, consecutive_detection_count, first_detected_at)
  values ('DE:a', 'RULE_A', 'critical', 'order', v_o, 'open', 2, now()),
         ('DE:b', 'RULE_B', 'warning', 'order', null, 'acknowledged', 1, now() - interval '16 minutes'),
         ('DE:c', 'UNSETTLED', 'critical', 'order', v_o, 'open', 1, now()),
         ('DE:d', 'UNSETTLED', 'warning', 'order', v_o, 'open', 9, now()),
         ('DE:e', 'SILENCED', 'critical', 'order', v_o, 'suppressed', 9, now()),
         ('DE:f', 'RESOLVED', 'critical', 'order', v_o, 'resolved', 9, now());
  insert into public.operations_alert_state (fingerprint, subsystem, condition_code, severity, status, recovered_at)
  values ('order_integrity:rule:rule_a', 'order_integrity', 'rule_a', 'critical', 'open', null),
         ('order_integrity:incidents', 'order_integrity', 'open_incidents', 'warning', 'open', null),
         ('order_integrity:stranded_orders', 'order_integrity', 'stranded_orders', 'critical', 'open', null),
         ('lazywait:sync_health', 'lazywait', 'sync_failing', 'critical', 'open', null),
         ('push:failed_deliveries', 'push', 'failed_deliveries', 'warning', 'recovered', now());
  v_d := public.operations_daily_email_data(v_row);
  if jsonb_array_length(v_d -> 'incidents') is distinct from 2
     or not v_d -> 'incidents' @> '[{"rule":"RULE_A","order_number":"DE-5","branch":"فرع البريد","total":7.0},{"rule":"RULE_B","order_number":null}]'
     or (v_d ->> 'silenced')::boolean is distinct from true then
    raise exception 'CASE 2 FAILED: %', v_d;
  end if;
  if v_d::text like '%SECRET%' then raise exception 'CASE 1 FAILED: customer data in %', v_d; end if;
  if v_d -> 'alerts' @> '[{"code":"rule_a"}]' or v_d -> 'alerts' @> '[{"code":"open_incidents"}]'
     or not v_d -> 'alerts' @> '[{"subsystem":"lazywait","code":"sync_failing","severity":"critical"}]' then
    raise exception 'CASE 3 FAILED: %', v_d -> 'alerts';
  end if;

  -- One stranded order, listed only for its refund: still told.
  update public.orders set lazywait_sync_state = 'blocked', sync_blocked_reason = 'missing_branch_mapping'
   where order_number = 'DE-6' returning id into v_o;
  if (public.order_integrity_health_summary() ->> 'stranded_order_count')::int is distinct from 1 then
    raise exception 'FIXTURE: expected one stranded order';
  end if;
  insert into public.order_integrity_incidents
    (fingerprint, rule_code, severity, entity_type, order_id, status, consecutive_detection_count, first_detected_at)
  values ('DE:g', 'REFUND_STUCK', 'warning', 'order', v_o, 'open', 9, now() - interval '1 hour');
  if not public.operations_daily_email_data(v_row) -> 'alerts' @> '[{"code":"stranded_orders"}]' then
    raise exception 'CASE 3 FAILED: a refund warning hid a stranded order';
  end if;
  -- Named by its POS incident: not told twice.
  insert into public.order_integrity_incidents
    (fingerprint, rule_code, severity, entity_type, order_id, status, consecutive_detection_count, first_detected_at)
  values ('DE:h', 'UNPAID_ORDER_NOT_SYNCED', 'critical', 'order', v_o, 'open', 2, now());
  if public.operations_daily_email_data(v_row) -> 'alerts' @> '[{"code":"stranded_orders"}]' then
    raise exception 'CASE 3 FAILED: a named stranded order was told twice';
  end if;
  -- A second one with no incident yet: told again.
  update public.orders set lazywait_sync_state = 'dead_letter' where order_number = 'DE-1';
  if not public.operations_daily_email_data(v_row) -> 'alerts' @> '[{"code":"stranded_orders"}]' then
    raise exception 'CASE 3 FAILED: a second stranded order was hidden';
  end if;
  delete from public.order_integrity_incidents;
  if not public.operations_daily_email_data(v_row) -> 'alerts' @> '[{"code":"stranded_orders"}]' then
    raise exception 'CASE 3 FAILED: stranded orders with no incident were dropped';
  end if;

  insert into public.operations_alert_events (alert_id, fingerprint, event_type, severity)
  select id, fingerprint, 'opened', 'critical' from public.operations_alert_state
   where fingerprint = 'lazywait:sync_health' returning id into v_event;
  perform public.operations_alerts_outbox_for_event(v_event, 'opened', 'lazywait', 'sync_failing', 'critical');
  for r in select id from public.operations_alert_outbox where id <> v_row union all select gen_random_uuid() loop
    if public.operations_daily_email_data(r.id) is not null then
      raise exception 'CASE 4 FAILED: % was answered', r.id;
    end if;
  end loop;
  select count(*) into v_n from public.operations_alert_outbox where channel = 'email';
  if v_n is distinct from 2 then raise exception 'FIXTURE: expected the alert email too, got %', v_n; end if;

  if (select provolatile from pg_proc where proname = 'operations_daily_email_data') is distinct from 's'
     or has_function_privilege('anon', 'public.operations_daily_email_data(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.operations_daily_email_data(uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.operations_daily_email_data(uuid)', 'execute') then
    raise exception 'CASE 5 FAILED';
  end if;
  raise notice 'daily_email_data: 5 cases OK';
end $$;

rollback;
