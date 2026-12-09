-- ============================================================================
-- One alert per order-integrity problem type (migration 20261212120000; audit
-- item 12, F-X16-002). Transactional, rolled back, no external calls.
--
--   CASE 1  the summary lists unresolved criticals by rule (acknowledged
--           counted, resolved and warnings not), sorted by rule
--   CASE 2  THE DEFECT: with one critical alert open, a DIFFERENT critical
--           problem opens its own alert, with its own event and notices, named
--           in English and Arabic. Before this file it was a silent update.
--   CASE 3  a second case of a type already open updates silently and its
--           count moves
--   CASE 4  resolving one type recovers that alert only
--   CASE 5  without a usable list a critical still raises the grouped alert
--   CASE 6  every watchdog rule has a name in both languages; other
--           conditions render exactly as before
-- ============================================================================
begin;

-- A clean alert and incident slate inside this rolled-back transaction.
delete from public.operations_alert_outbox;
delete from public.operations_alert_events;
delete from public.operations_alert_state;
delete from public.order_integrity_incidents;
update public.operations_alert_settings
   set alert_evaluation_enabled = true, baseline_completed_at = now() - interval '1 day'
 where id;

create function pg_temp.oip_inc(p_rule text, p_n integer, p_sev text, p_status text default 'open')
returns void language sql as $$
  insert into public.order_integrity_incidents (fingerprint, rule_code, severity, entity_type, status)
  select p_rule || ':' || gen_random_uuid(), p_rule, p_sev, 'order', p_status
    from generate_series(1, p_n);
$$;
create function pg_temp.oip_open(p_fp text) returns public.operations_alert_state
language sql as $$
  select s from public.operations_alert_state s where s.fingerprint = p_fp and s.status = 'open';
$$;
create function pg_temp.oip_events(p_fp text, p_type text) returns integer
language sql as $$
  select count(*)::integer from public.operations_alert_events
   where fingerprint = p_fp and event_type = p_type;
$$;

-- ---- CASE 1 -----------------------------------------------------------------
do $$
declare
  v jsonb;
begin
  perform pg_temp.oip_inc('RULE_B', 1, 'critical');
  perform pg_temp.oip_inc('RULE_A', 1, 'critical');
  perform pg_temp.oip_inc('RULE_A', 1, 'critical', 'acknowledged');
  perform pg_temp.oip_inc('RULE_C', 1, 'critical', 'resolved');
  perform pg_temp.oip_inc('RULE_D', 1, 'warning');
  v := public.order_integrity_health_summary() -> 'open_critical_rules';
  if jsonb_array_length(v) is distinct from 2
     or v -> 0 ->> 'rule_code' is distinct from 'RULE_A' or v -> 0 ->> 'count' is distinct from '2'
     or v -> 1 ->> 'rule_code' is distinct from 'RULE_B' or v -> 1 ->> 'count' is distinct from '1'
     or v -> 0 ->> 'oldest_at' is null then
    raise exception 'CASE 1 FAILED: open_critical_rules is %', v;
  end if;
  delete from public.order_integrity_incidents;
  if public.order_integrity_health_summary() -> 'open_critical_rules' is distinct from '[]'::jsonb then
    raise exception 'CASE 1 FAILED: with nothing open the list is not empty';
  end if;
  raise notice 'CASE 1 ok';
end $$;

-- ---- CASE 2 -----------------------------------------------------------------
do $$
declare
  v_a public.operations_alert_state;
  v_en text;
  v_ar text;
begin
  perform pg_temp.oip_inc('REFUND_FAILED', 1, 'critical');
  perform public.operations_alerts_evaluate();
  v_a := pg_temp.oip_open('order_integrity:rule:refund_failed');
  if v_a.id is null or v_a.severity is distinct from 'critical'
     or v_a.condition_code is distinct from 'refund_failed' then
    raise exception 'CASE 2 FAILED: the failed refund did not open its own critical alert';
  end if;
  if pg_temp.oip_events('order_integrity:rule:refund_failed', 'opened') <> 1 then
    raise exception 'CASE 2 FAILED: no opened event for the failed refund';
  end if;

  -- The defect: a different critical problem while the first is still open.
  perform pg_temp.oip_inc('MULTIPLE_SUCCESSFUL_CAPTURES', 1, 'critical');
  perform public.operations_alerts_evaluate();
  v_a := pg_temp.oip_open('order_integrity:rule:multiple_successful_captures');
  if v_a.id is null or v_a.severity is distinct from 'critical' then
    raise exception 'CASE 2 FAILED: a second critical problem opened no alert of its own';
  end if;
  if pg_temp.oip_events('order_integrity:rule:multiple_successful_captures', 'opened') <> 1 then
    raise exception 'CASE 2 FAILED: the second critical problem raised no opened event';
  end if;
  select max(o.body_safe) filter (where o.language = 'en'),
         max(o.body_safe) filter (where o.language = 'ar')
    into v_en, v_ar
    from public.operations_alert_outbox o
    join public.operations_alert_events e on e.id = o.alert_event_id
   where e.fingerprint = 'order_integrity:rule:multiple_successful_captures'
     and e.event_type = 'opened';
  if v_en is distinct from 'Alert opened: Order Integrity — Order charged more than once (code multiple_successful_captures, severity: critical).' then
    raise exception 'CASE 2 FAILED: the English notice reads %', v_en;
  end if;
  if position('الطلب محصّل أكثر من مرة' in coalesce(v_ar, '')) = 0
     or position('multiple_successful_captures' in coalesce(v_ar, '')) = 0 then
    raise exception 'CASE 2 FAILED: the Arabic notice reads %', v_ar;
  end if;
  if (pg_temp.oip_open('order_integrity:incidents')).id is not null then
    raise exception 'CASE 2 FAILED: the grouped alert opened with no warning to hold';
  end if;
  raise notice 'CASE 2 ok';
end $$;

-- ---- CASE 3 -----------------------------------------------------------------
do $$
declare
  v_a public.operations_alert_state;
begin
  perform pg_temp.oip_inc('REFUND_FAILED', 1, 'critical');
  perform public.operations_alerts_evaluate();
  v_a := pg_temp.oip_open('order_integrity:rule:refund_failed');
  if public.operations_alerts_safe_int(v_a.safe_evidence, 'open_count') <> 2 then
    raise exception 'CASE 3 FAILED: the count did not move: %', v_a.safe_evidence;
  end if;
  if pg_temp.oip_events('order_integrity:rule:refund_failed', 'opened') <> 1
     or pg_temp.oip_events('order_integrity:rule:refund_failed', 'escalated') <> 0 then
    raise exception 'CASE 3 FAILED: a second case of an open type raised an event';
  end if;
  raise notice 'CASE 3 ok';
end $$;

-- ---- CASE 4 -----------------------------------------------------------------
do $$
begin
  update public.order_integrity_incidents set status = 'resolved', resolved_at = now()
   where rule_code = 'REFUND_FAILED';
  perform public.operations_alerts_evaluate();
  if (pg_temp.oip_open('order_integrity:rule:refund_failed')).id is not null
     or pg_temp.oip_events('order_integrity:rule:refund_failed', 'recovered') <> 1 then
    raise exception 'CASE 4 FAILED: the resolved type did not recover';
  end if;
  if (pg_temp.oip_open('order_integrity:rule:multiple_successful_captures')).id is null then
    raise exception 'CASE 4 FAILED: the other type recovered with it';
  end if;
  -- A warning beside an open per-rule critical stays a WARNING under the
  -- grouped alert; the critical is already reported by its own alert.
  perform pg_temp.oip_inc('OVERDUE_SYNC_RETRY', 1, 'warning');
  perform public.operations_alerts_evaluate();
  if (pg_temp.oip_open('order_integrity:incidents')).severity is distinct from 'warning'
     or (pg_temp.oip_open('order_integrity:incidents')).condition_code is distinct from 'warning_incidents' then
    raise exception 'CASE 4 FAILED: the grouped alert is not a warning: %',
      (pg_temp.oip_open('order_integrity:incidents')).severity;
  end if;
  raise notice 'CASE 4 ok';
end $$;

-- ---- CASE 5 -----------------------------------------------------------------
do $$
declare
  v_c jsonb;
begin
  v_c := public.operations_alerts_derive_pre_stranded(jsonb_build_object('systems', jsonb_build_array(
    jsonb_build_object('id', 'order_integrity', 'state', 'failing',
      'details', jsonb_build_object('open_critical_count', 2, 'open_warning_count', 0)))), '{}'::jsonb);
  if not exists (select 1 from jsonb_array_elements(v_c) c
                  where c ->> 'fingerprint' = 'order_integrity:incidents'
                    and c ->> 'severity' = 'critical' and c ->> 'condition_code' = 'critical_incidents') then
    raise exception 'CASE 5 FAILED: no list, no critical: %', v_c;
  end if;
  v_c := public.operations_alerts_derive_pre_stranded(jsonb_build_object('systems', jsonb_build_array(
    jsonb_build_object('id', 'order_integrity', 'state', 'failing',
      'details', jsonb_build_object('open_critical_count', 1, 'open_warning_count', 0,
        'open_critical_rules', jsonb_build_array(jsonb_build_object('rule_code', 'x; drop'), 7, null))))), '{}'::jsonb);
  if exists (select 1 from jsonb_array_elements(v_c) c where c ->> 'fingerprint' like 'order_integrity:rule:%')
     or not exists (select 1 from jsonb_array_elements(v_c) c
                     where c ->> 'fingerprint' = 'order_integrity:incidents' and c ->> 'severity' = 'critical') then
    raise exception 'CASE 5 FAILED: an unusable list: %', v_c;
  end if;
  raise notice 'CASE 5 ok';
end $$;

-- ---- CASE 6 -----------------------------------------------------------------
do $$
declare
  v_code text;
  v_n    integer := 0;
  v_en   jsonb;
  v_ar   jsonb;
begin
  -- Every rule the watchdog can raise, read from its own source.
  for v_code in
    select distinct lower(m[1])
      from pg_proc p, regexp_matches(p.prosrc, '''([A-Z_]{6,}):''\s*\|\|', 'g') m
     where p.proname = 'order_integrity_watchdog'
  loop
    v_n := v_n + 1;
    v_en := public.operations_alerts_render_event('reminder', 'en', 'order_integrity', v_code, 'critical');
    v_ar := public.operations_alerts_render_event('reminder', 'ar', 'order_integrity', v_code, 'critical');
    if position('(code ' || v_code || ', severity: critical).' in v_en ->> 'body') = 0
       or position(' condition ' in v_en ->> 'body') <> 0 then
      raise exception 'CASE 6 FAILED: % has no English name: %', v_code, v_en;
    end if;
    if position('(الرمز ' || v_code || '،' in v_ar ->> 'body') = 0 then
      raise exception 'CASE 6 FAILED: % has no Arabic name: %', v_code, v_ar;
    end if;
  end loop;
  if v_n <> 19 then
    raise exception 'CASE 6 FAILED: expected 19 watchdog rules, read %', v_n;
  end if;
  -- Unchanged elsewhere, byte for byte.
  v_en := public.operations_alerts_render_event('opened', 'en', 'order_integrity', 'stranded_orders', 'critical');
  if v_en ->> 'body' is distinct from 'Alert opened: Order Integrity condition stranded_orders (severity: critical).'
     or v_en ->> 'subject' is distinct from '[CRITICAL] Order Integrity — Alert opened' then
    raise exception 'CASE 6 FAILED: stranded_orders changed: %', v_en;
  end if;
  v_ar := public.operations_alerts_render_event('opened', 'ar', 'payment', 'refund_failed', 'warning');
  if position(' — الحالة refund_failed ' in v_ar ->> 'body') = 0 then
    raise exception 'CASE 6 FAILED: a rule name leaked into another subsystem: %', v_ar;
  end if;
  raise notice 'CASE 6 ok';
end $$;

rollback;
