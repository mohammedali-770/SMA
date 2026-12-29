-- 20261228120000_daily_email_data.sql
--
-- What the morning email needs in order to say, in plain Arabic, whether the
-- owner has to do anything (owner request 2026-12-29).
--
-- operations_daily_email_data(outbox id) answers NULL for any outbox row that
-- is not a daily digest email, and otherwise returns figures and open problems:
--   sales      yesterday's app orders (the digest's own period, by order time),
--              and refunds that completed in that period;
--   systems    the health cards' states, read NOW;
--   incidents  open order problems, with the order number, branch and total;
--   alerts     every other open alert, by code;
--   opened / recovered  counts from the stored digest.
-- operations-alert-dispatch turns it into the email. If this function is absent
-- or fails, that handler sends the old plain text, so neither half has to land
-- first and the morning email is never lost to a rendering problem.
--
-- NO CUSTOMER DATA. An order is named by its number, branch and total only:
-- never a name, a phone number, an address or a note.
--
-- WHAT IT DOES NOT DO. It redefines no existing function, adds no table, writes
-- no row and sends nothing. The stored digests, the console and alert mail are
-- unchanged. The money path is untouched (asserted below).

drop table if exists _m20261228_pre;
create temp table _m20261228_pre as
select p.proname, md5(pg_get_functiondef(p.oid)) as h
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('place_order', 'compute_order_snapshot',
                     'operations_digest_build', 'operations_digest_generate',
                     'claim_operations_alert_emails');

create or replace function public.operations_daily_email_data(p_outbox_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c_max_incidents constant integer := 40;
  v_d         public.operations_digest_runs%rowtype;
  v_sales     jsonb;
  v_systems   jsonb := '[]'::jsonb;
  v_incidents jsonb;
  v_alerts    jsonb;
  v_covered   integer;
  v_stranded  integer;
begin
  select d.* into v_d
    from public.operations_alert_outbox o
    join public.operations_digest_runs d on d.id = o.digest_run_id
   where o.id = p_outbox_id
     and o.channel = 'email';
  if not found then
    return null;
  end if;

  select jsonb_build_object(
           'completed', count(*) filter (where o.status = 'delivered'),
           'sales', coalesce(sum(o.total) filter (where o.status = 'delivered'), 0),
           'cancelled', count(*) filter (where o.status = 'cancelled'),
           'refunded', (select coalesce(sum(r.amount), 0)
                          from public.order_refunds r
                         where r.status = 'succeeded'
                           and r.completed_at >= v_d.period_start_utc
                           and r.completed_at < v_d.period_end_utc))
    into v_sales
    from public.orders o
   where o.created_at >= v_d.period_start_utc
     and o.created_at < v_d.period_end_utc;

  -- A health read that fails must not lose the email. It leaves the list empty,
  -- which the email shows as "not confirmed", never as fine.
  begin
    select coalesce(jsonb_agg(jsonb_build_object('id', s ->> 'id', 'state', s ->> 'state')
                              order by s ->> 'id'), '[]'::jsonb)
      into v_systems
      from jsonb_array_elements(public.operations_health_snapshot_internal() -> 'systems') s;
  exception when others then
    v_systems := '[]'::jsonb;
  end;

  -- The watchdog's own settling rule: two detections for a critical, 15 minutes
  -- for a warning. A suppressed incident was silenced by a person.
  select coalesce(jsonb_agg(jsonb_build_object(
             'rule', x.rule_code, 'severity', x.severity, 'order_number', x.order_number,
             'branch', x.branch_name_ar, 'total', x.total)
           order by x.first_detected_at, x.id), '[]'::jsonb),
         count(distinct x.order_id) filter (
           where x.rule_code in ('PAID_ORDER_NOT_SYNCED', 'PAID_ORDER_DEAD_LETTER',
                                 'UNPAID_ORDER_NOT_SYNCED', 'UNPAID_ORDER_DEAD_LETTER',
                                 'POS_CONFIRMATION_REQUIRED', 'REFERENCE_WITH_NON_SYNCED_STATE')
             and x.lazywait_sync_state in ('blocked', 'dead_letter'))
    into v_incidents, v_covered
    from (select i.id, i.order_id, o.lazywait_sync_state, i.rule_code, i.severity, i.first_detected_at,
                 o.order_number, o.branch_name_ar, o.total
            from public.order_integrity_incidents i
            left join public.orders o on o.id = i.order_id
           where i.status in ('open', 'acknowledged')
             and ((i.severity = 'critical' and i.consecutive_detection_count >= 2)
               or (i.severity = 'warning' and now() - i.first_detected_at >= interval '15 minutes'))
           order by (i.severity = 'critical') desc, i.first_detected_at, i.id
           limit c_max_incidents) x;

  -- The order alerts that only restate the incidents above are left out, so one
  -- problem is never shown twice. The stranded-orders alert restates them only
  -- when a listed POS incident names every stranded order: one that is newer
  -- than the settling rule, or listed only for its refund, must still be told.
  -- An unreadable count keeps the alert.
  begin
    v_stranded := (public.order_integrity_health_summary() ->> 'stranded_order_count')::integer;
  exception when others then
    v_stranded := null;
  end;
  select coalesce(jsonb_agg(jsonb_build_object(
             'subsystem', s.subsystem, 'code', s.condition_code, 'severity', s.severity)
           order by (s.severity = 'critical') desc, s.first_seen_at, s.fingerprint), '[]'::jsonb)
    into v_alerts
    from public.operations_alert_state s
   where s.status = 'open'
     and s.fingerprint not like 'order\_integrity:rule:%'
     and s.fingerprint <> 'order_integrity:incidents'
     and not (s.fingerprint = 'order_integrity:stranded_orders'
              and v_covered > 0 and coalesce(v_covered >= v_stranded, false));

  return jsonb_build_object(
    'digest_date', v_d.digest_date,
    'opened', v_d.opened_count,
    'recovered', v_d.recovered_count,
    'sales', v_sales,
    'systems', v_systems,
    'incidents', v_incidents,
    'alerts', v_alerts,
    'silenced', exists (select 1 from public.order_integrity_incidents i
                         where i.status = 'suppressed'));
end;
$$;

comment on function public.operations_daily_email_data(uuid) is
  'Figures and open problems for the daily digest email, by outbox row. NULL for any other row. No customer data. service_role only.';

revoke all on function public.operations_daily_email_data(uuid) from public, anon, authenticated;
grant execute on function public.operations_daily_email_data(uuid) to service_role;

do $verify$
declare
  r record;
begin
  if (select count(*) from _m20261228_pre) <> 5 then
    raise exception 'VERIFY: the pre-images were not recorded';
  end if;
  for r in
    select pre.proname, pre.h, md5(pg_get_functiondef(p.oid)) as now_h
      from _m20261228_pre pre
      left join pg_proc p on p.proname = pre.proname and p.pronamespace = 'public'::regnamespace
  loop
    if r.now_h is distinct from r.h then raise exception 'VERIFY: % moved', r.proname; end if;
  end loop;

  if has_function_privilege('anon', 'public.operations_daily_email_data(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.operations_daily_email_data(uuid)', 'execute')
     or has_function_privilege('service_role', 'public.operations_daily_email_data(uuid)', 'execute') is distinct from true then
    raise exception 'VERIFY: operations_daily_email_data grants are wrong';
  end if;

  -- An unknown row is NULL. The full path is proven by
  -- supabase/tests/daily_email_data_test.sql.
  if public.operations_daily_email_data(gen_random_uuid()) is not null then
    raise exception 'VERIFY: an unknown outbox row was answered';
  end if;
end $verify$;

drop table if exists _m20261228_pre;
