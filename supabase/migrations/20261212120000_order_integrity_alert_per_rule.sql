-- ============================================================================
-- One alert per order-integrity problem type, named in words (audit item 12,
-- F-X16-002; owner decisions 2026-12-06: "one alert per problem type" and
-- "problem name in EN + AR").
--
-- THE DEFECT.
--   Every watchdog rule shared one alert, `order_integrity:incidents`. While it
--   was open at critical, a NEW and DIFFERENT critical incident (a double
--   charge beside a failed refund, a captured payment with no order) took the
--   evaluator's same-severity branch: it bumped a counter and replaced the
--   evidence, with no event, no in-app notice and no mail. The only later
--   signal was the 4-hourly reminder, whose text named the subsystem and the
--   code `critical_incidents`, never the rule, the count or the age.
--
-- THE CHANGE. Three functions, each DERIVED from its current definition by
-- anchored substitutions asserted to match once. The alert engine
-- (operations_alerts_evaluate) is NOT touched.
--   order_integrity_health_summary (from 20261210120000): adds
--     `open_critical_rules`, the unresolved critical incidents grouped by rule:
--     [{rule_code, count, oldest_at}]. Codes, counts and times only.
--   operations_alerts_derive_pre_stranded (from 20261211120000): each critical
--     rule in that list becomes its own condition,
--     `order_integrity:rule:<rule>`, condition code = the rule in lower case,
--     evidence {rule_code, open_count, oldest_open_at, open_critical_count,
--     open_warning_count, state}. Warnings stay grouped under
--     `order_integrity:incidents`; criticals fall back to it, as before, only
--     when no usable list arrived, so a critical is never dropped.
--   operations_alerts_render_event (from 20261003120000): an order-integrity
--     rule code is named in words in English and Arabic, with the code kept in
--     the body. Every other condition renders byte-identically to before.
--
-- WHAT STILL UPDATES SILENTLY. A second case of a type that is already open
-- (a second failed refund) takes the same-severity branch as before; its count
-- and oldest age are in the alert's evidence and the next reminder. Re-alerting
-- on a rising count would change the alert engine itself, and was not chosen.
--
-- ON APPLY. If `order_integrity:incidents` is open at critical, the next
-- evaluation stops deriving it at critical: it recovers (or downgrades to
-- warning when warnings are open), and the per-rule alerts open. Read live
-- before writing: no incident and no alert was open, so nothing moves.
--
-- NOT CHANGED: the watchdog, its rules and severities; the platform roll-up
-- correlation (it matches on subsystem, and every per-rule alert carries
-- subsystem order_integrity); the stranded-orders condition; no money-path
-- function; no grant (`create or replace` keeps each ACL, and the file checks
-- that). NO DEPLOY IS IMPLIED; the console shows the condition code as it is.
--
-- PRE-IMAGES (normalized md5 of prosrc, comments and whitespace removed; live
-- = repository for all three, read 2026-12-06):
--   order_integrity_health_summary          2c169398cb5b4dc7b9bda0d5b7a14764
--   operations_alerts_derive_pre_stranded   3fe2f24c585bd2c896b965fa05fedce8
--   operations_alerts_render_event          c7f6719b908d0f49a0ed223f60c8e46a
-- The file refuses anything else and accepts its own post-images.
-- ============================================================================

do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('order_integrity_health_summary',
                           'operations_alerts_derive_pre_stranded',
                           'operations_alerts_render_event')) <> 3 then
    raise exception 'PRECONDITION: expected exactly one of each function this file redefines';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_health_summary')
     not in ('2c169398cb5b4dc7b9bda0d5b7a14764', '745f6cd486d6274205e4401810cafc0f') then
    raise exception 'PRECONDITION: order_integrity_health_summary is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_derive_pre_stranded')
     not in ('3fe2f24c585bd2c896b965fa05fedce8', '4eeb12532df5ab2738111fbf193b56a7') then
    raise exception 'PRECONDITION: operations_alerts_derive_pre_stranded is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_render_event')
     not in ('c7f6719b908d0f49a0ed223f60c8e46a', '16c2809cad25c127504855be8982d7ca') then
    raise exception 'PRECONDITION: operations_alerts_render_event is not the expected pre-image';
  end if;
end $$;

-- The three ACLs as they stand, compared again after the redefinitions.
drop table if exists pg_temp._m20261212_acl;
create temp table _m20261212_acl as
  select p.proname::text as proname, coalesce(p.proacl::text, '') as acl
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('order_integrity_health_summary',
                       'operations_alerts_derive_pre_stranded',
                       'operations_alerts_render_event');

-- ---------------------------------------------------------------------------
-- 1. order_integrity_health_summary
-- ---------------------------------------------------------------------------
create or replace function public.order_integrity_health_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cron_active   boolean := false;
  v_latest_at     timestamptz;
  v_latest_status text;
  v_dec_status    text;
  v_dec_code      text;
  v_success_at    timestamptz;
  v_open_crit     integer := 0;
  v_open_warn     integer := 0;
  v_ack           integer := 0;
  v_supp          integer := 0;
  v_oldest_crit   timestamptz;
  v_crit_rules    jsonb := '[]'::jsonb;  -- 20261212120000: open criticals by rule
  v_latest_inc    jsonb;
  v_opened_24h    integer := 0;
  v_resolved_24h  integer := 0;
  v_success_recent boolean;

  -- Non-cancelled orders in a terminal/non-retrying POS-sync state. Intentional
  -- delivery-schema blocking is excluded below; everything left requires a
  -- human/configuration action and therefore must make health fail visibly.
  v_stranded      integer := 0;
  v_missing_map   integer := 0;
  v_dead_letter   integer := 0;
  v_oldest_stranded timestamptz;
  v_excluded      uuid[] := '{}';   -- 20261210120000: the watchdog's exclusions

  v_state         text;
begin
  begin
    select coalesce(bool_and(active), false) into v_cron_active
      from cron.job where jobname = 'order-integrity-watchdog' having count(*) > 0;
    v_cron_active := coalesce(v_cron_active, false);
  exception when undefined_table or insufficient_privilege then
    v_cron_active := false;
  end;

  -- Literal latest run (for the visible latest_run_at / age fields).
  select started_at, status into v_latest_at, v_latest_status
    from public.order_integrity_runs order by started_at desc, id desc limit 1;

  -- Latest DECISIVE run (for state selection): success OR non-benign failure.
  -- running / overlap_skipped are skipped so they cannot mask a config failure.
  select status, safe_error_code into v_dec_status, v_dec_code
    from public.order_integrity_runs
   where status = 'success'
      or (status = 'failed' and coalesce(safe_error_code, '') <> 'overlap_skipped')
   order by started_at desc, id desc limit 1;

  select completed_at into v_success_at
    from public.order_integrity_runs where status='success'
    order by completed_at desc nulls last, id desc limit 1;

  -- UNRESOLVED (open + acknowledged + suppressed) active incidents by severity.
  select count(*) filter (where severity='critical'),
         count(*) filter (where severity='warning')
    into v_open_crit, v_open_warn
    from public.order_integrity_incidents where status <> 'resolved';

  select count(*) into v_ack
    from public.order_integrity_incidents where status='acknowledged';
  select count(*) into v_supp
    from public.order_integrity_incidents
   where status='suppressed' and (suppression_until is null or suppression_until > now());
  select min(first_detected_at) into v_oldest_crit
    from public.order_integrity_incidents
   where status <> 'resolved' and severity='critical';

  -- 20261212120000 (audit item 12, F-X16-002): the same unresolved critical
  -- incidents, grouped by rule, so the alert engine can give each problem type
  -- its own alert. Rule codes, counts and the oldest first detection only: no
  -- order, payment or customer identity.
  select coalesce(jsonb_agg(jsonb_build_object(
           'rule_code', r.rule_code,
           'count', r.n,
           'oldest_at', r.oldest) order by r.rule_code), '[]'::jsonb)
    into v_crit_rules
    from (select rule_code, count(*)::integer as n, min(first_detected_at) as oldest
            from public.order_integrity_incidents
           where status <> 'resolved' and severity = 'critical'
           group by rule_code) r;

  select count(*) into v_opened_24h
    from public.order_integrity_incidents
   where created_at >= now() - interval '24 hours';
  select count(*) into v_resolved_24h
    from public.order_integrity_incidents
   where resolved_at is not null and resolved_at >= now() - interval '24 hours';

  select jsonb_build_object(
           'id', id,
           'rule_code', rule_code,
           'severity', severity,
           'status', status,
           'entity_type', entity_type,
           'order_id', order_id,
           'branch_id', branch_id,
           'last_detected_at', last_detected_at,
           'occurrence_count', occurrence_count)
    into v_latest_inc
    from public.order_integrity_incidents
   order by last_detected_at desc, created_at desc
   limit 1;

  -- 20261210120000 (audit item 12, F-X16-001, F-DBM-12-002): honour the same
  -- excluded_order_ids the watchdog honours, read the same way (an entry counts
  -- only with a usable order_id and an `until` in the future). A malformed
  -- config excludes nothing here; the watchdog itself fails closed on it, which
  -- already turns this card to configuration_error.
  begin
    select coalesce(array_remove(array_agg((e->>'order_id')::uuid), null), '{}')
      into v_excluded
      from public.order_integrity_config c,
           jsonb_array_elements(c.value) e
     where c.key = 'excluded_order_ids'
       and jsonb_typeof(c.value) = 'array'
       and nullif(e->>'order_id', '') is not null
       and (e->>'until') is not null
       and (e->>'until')::timestamptz > now();
  exception when others then
    v_excluded := '{}';
  end;
  v_excluded := coalesce(v_excluded, '{}');

  -- The state itself is the evidence. A blocked/dead-letter order has no normal
  -- retry path left. Exclude the one intentional safety block explicitly instead
  -- of maintaining an allowlist of failures we happen to know about today.
  -- 20261210120000: two more reasons need nobody — order_progressed (the branch
  -- already had the order) and handled_manually (an administrator said so, with
  -- a note and an audit row). See order_integrity_watchdog's parked-order note.
  select
    count(*)::integer,
    count(*) filter (where sync_blocked_reason = 'missing_branch_mapping')::integer,
    count(*) filter (where lazywait_sync_state = 'dead_letter')::integer,
    min(created_at)
  into v_stranded, v_missing_map, v_dead_letter, v_oldest_stranded
  from public.orders
  where status <> 'cancelled'
    and lazywait_sync_state in ('blocked', 'dead_letter')
    and coalesce(sync_blocked_reason, '') not in
          ('delivery_schema_unconfirmed', 'order_progressed', 'handled_manually')
    and id <> all (v_excluded);

  v_success_recent := v_success_at is not null
                      and now() - v_success_at <= interval '4 minutes';

  v_state := case
    when v_dec_status = 'failed'      -- latest decisive run is a non-benign failure
      then 'configuration_error'
    when (not v_cron_active)
      or v_success_at is null
      or now() - v_success_at > interval '6 minutes'
      or v_open_crit > 0
      or v_stranded > 0
      then 'failing'
    when v_open_warn > 0 or not v_success_recent
      then 'degraded'
    else 'healthy'
  end;

  return jsonb_build_object(
    'generated_at',                now(),
    'overall_state',               v_state,
    'watchdog_cron_active',        v_cron_active,
    'latest_run_at',               v_latest_at,
    'latest_successful_run_at',    v_success_at,
    'latest_run_age_seconds',      case when v_latest_at is null then null
                                        else floor(extract(epoch from (now() - v_latest_at)))::bigint end,
    'open_critical_count',         v_open_crit,
    'open_warning_count',          v_open_warn,
    'acknowledged_count',          v_ack,
    'suppressed_count',            v_supp,
    'oldest_open_critical_at',     v_oldest_crit,
    'open_critical_rules',         v_crit_rules,
    'latest_incident',             v_latest_inc,
    'incidents_opened_last_24h',   v_opened_24h,
    'incidents_resolved_last_24h', v_resolved_24h,

    -- Safe aggregate-only evidence for the Health Center / alerts engine. No
    -- customer name, phone, address, note, provider payload or secret is exposed.
    'stranded_order_count',        v_stranded,
    'stranded_missing_mapping_count', v_missing_map,
    'stranded_dead_letter_count',  v_dead_letter,
    'oldest_stranded_order_at',    v_oldest_stranded
  );
end $$;

-- ---------------------------------------------------------------------------
-- 2. operations_alerts_derive_pre_stranded
-- ---------------------------------------------------------------------------
create or replace function public.operations_alerts_derive_pre_stranded(
  p_snapshot jsonb,
  p_settings jsonb
)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_overall text;
  v_optional_alerts boolean;
  v_overrides jsonb;
  v_sys jsonb;
  v_id text;
  v_state text;
  v_details jsonb;
  v_job jsonb;
  v_jobname text;
  v_jstate text;
  v_code text;
  v_sev text;
  v_crit_ct integer;
  v_warn_ct integer;
  v_manual integer;
  v_due integer;
  v_deliv integer;
  v_events integer;
  v_rule jsonb;
  v_rule_code text;
  v_rules_emitted integer;
begin
  if p_snapshot is null
     or jsonb_typeof(p_snapshot) is distinct from 'object'
     or jsonb_typeof(p_snapshot -> 'systems') is distinct from 'array' then
    return '[]'::jsonb;
  end if;

  v_optional_alerts := public.operations_alerts_safe_bool(p_settings, 'optional_system_alerts_enabled');
  v_overrides := case when jsonb_typeof(p_settings -> 'system_rule_overrides') = 'object'
                      then p_settings -> 'system_rule_overrides' else '{}'::jsonb end;
  v_overall := p_snapshot ->> 'overall_state';

  -- Platform-level condition (spec: overall failing / configuration_error).
  if v_overall in ('failing', 'configuration_error')
     and not public.operations_alerts_safe_bool(v_overrides -> 'platform', 'muted') then
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'fingerprint', 'platform:health',
      'subsystem', 'platform',
      'condition_code', v_overall,
      'severity', 'critical',
      'safe_evidence', public.operations_alerts_sanitize_evidence(
        jsonb_build_object('overall_state', v_overall))));
  end if;

  for v_sys in select * from jsonb_array_elements(p_snapshot -> 'systems') loop
    v_id := coalesce(v_sys ->> 'id', 'unknown');
    if v_id !~ '^[a-z0-9_]{2,40}$' then
      continue; -- refuse to fingerprint an unexpected subsystem id
    end if;
    if public.operations_alerts_safe_bool(v_overrides -> v_id, 'muted') then
      continue;
    end if;
    v_state := coalesce(v_sys ->> 'state', 'unavailable');
    v_details := case when jsonb_typeof(v_sys -> 'details') = 'object'
                      then v_sys -> 'details' else '{}'::jsonb end;

    if v_id = 'lazywait' then
      v_code := case v_state
        when 'failing' then 'sync_failing'
        when 'configuration_error' then 'configuration_error'
        when 'degraded' then 'sync_degraded'
        when 'unavailable' then 'unavailable'
        else null end;
      if v_code is not null then
        v_sev := case when v_state in ('failing', 'configuration_error')
                      then 'critical' else 'warning' end;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'lazywait:sync_health',
          'subsystem', 'lazywait', 'condition_code', v_code, 'severity', v_sev,
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;

    elsif v_id = 'order_integrity' then
      v_crit_ct := public.operations_alerts_safe_int(v_details, 'open_critical_count');
      v_warn_ct := public.operations_alerts_safe_int(v_details, 'open_warning_count');
      if v_crit_ct > 0 or v_warn_ct > 0 then
        -- 20261212120000 (audit item 12, F-X16-002; owner decision 2026-12-06,
        -- "one alert per problem type"): each critical rule with open incidents
        -- gets ITS OWN alert, `order_integrity:rule:<rule>`, whose condition code
        -- is the rule itself. Until this, every rule shared one alert, so while
        -- one critical was open a DIFFERENT critical (a double charge beside a
        -- failed refund) took the evaluator's same-severity branch: no event,
        -- no mail. Now a new problem type opens a new alert and notifies. A
        -- second case of a type already open still updates silently; its count
        -- and oldest age are in the evidence and the next reminder.
        v_rules_emitted := 0;
        if v_crit_ct > 0 and jsonb_typeof(v_details -> 'open_critical_rules') = 'array' then
          for v_rule in select * from jsonb_array_elements(v_details -> 'open_critical_rules') loop
            v_rule_code := case when jsonb_typeof(v_rule) = 'object' then v_rule ->> 'rule_code' end;
            if v_rule_code is null or v_rule_code !~ '^[A-Z0-9_]{2,60}$' then
              continue; -- refuse to fingerprint an unexpected rule code
            end if;
            v_out := v_out || jsonb_build_array(jsonb_build_object(
              'fingerprint', 'order_integrity:rule:' || lower(v_rule_code),
              'subsystem', 'order_integrity',
              'condition_code', lower(v_rule_code),
              'severity', 'critical',
              'safe_evidence', public.operations_alerts_sanitize_evidence(
                jsonb_build_object('rule_code', v_rule_code,
                  'open_count', public.operations_alerts_safe_int(v_rule, 'count'),
                  'oldest_open_at', v_rule ->> 'oldest_at',
                  'open_critical_count', v_crit_ct,
                  'open_warning_count', v_warn_ct, 'state', v_state))));
            v_rules_emitted := v_rules_emitted + 1;
          end loop;
        end if;
        -- Warnings stay grouped under one alert. Criticals fall back to it, as
        -- before, only when no usable per-rule list arrived (an older summary,
        -- or a malformed one): a critical is never dropped for want of a list.
        if (v_crit_ct > 0 and v_rules_emitted = 0) or v_warn_ct > 0 then
          v_out := v_out || jsonb_build_array(jsonb_build_object(
            'fingerprint', 'order_integrity:incidents',
            'subsystem', 'order_integrity',
            'condition_code', case when v_crit_ct > 0 and v_rules_emitted = 0
                                   then 'critical_incidents' else 'warning_incidents' end,
            'severity', case when v_crit_ct > 0 and v_rules_emitted = 0
                             then 'critical' else 'warning' end,
            'safe_evidence', public.operations_alerts_sanitize_evidence(
              jsonb_build_object('open_critical_count', v_crit_ct,
                'open_warning_count', v_warn_ct, 'state', v_state))));
        end if;
      elsif v_state in ('failing', 'configuration_error', 'degraded', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'order_integrity:health',
          'subsystem', 'order_integrity', 'condition_code', v_state,
          'severity', case when v_state in ('failing', 'configuration_error')
                           then 'critical' else 'warning' end,
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;

    elsif v_id = 'account_deletion' then
      v_manual := public.operations_alerts_safe_int(v_details, 'manual_review_count');
      v_due := public.operations_alerts_safe_int(v_details, 'due_count');
      if v_state in ('failing', 'configuration_error') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'account_deletion:health',
          'subsystem', 'account_deletion', 'condition_code', v_state,
          'severity', 'critical',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state, 'due_count', v_due,
              'manual_review_count', v_manual))));
      elsif v_state = 'degraded' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'account_deletion:health',
          'subsystem', 'account_deletion',
          'condition_code', case when v_due > 0 then 'due_backlog' else 'degraded' end,
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state, 'due_count', v_due,
              'oldest_due_at', v_details ->> 'oldest_due_at'))));
      elsif v_state = 'unavailable' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'account_deletion:health',
          'subsystem', 'account_deletion', 'condition_code', 'unavailable',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;
      -- Manual-review backlog is a DISTINCT ongoing condition with its own
      -- identity (it can persist while the processor itself is healthy).
      if v_manual > 0 then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'account_deletion:manual_review_backlog',
          'subsystem', 'account_deletion', 'condition_code', 'manual_review_backlog',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('manual_review_count', v_manual))));
      end if;

    elsif v_id = 'database_jobs' then
      if v_state = 'unavailable' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'database_jobs:unavailable',
          'subsystem', 'database_jobs', 'condition_code', 'unavailable',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;
      -- per-job conditions are derived from the jobs[] array below

    elsif v_id = 'order_flow' then
      -- Added 20260807. The order-flow card (migration 20260807150000) watches
      -- the business OUTCOME rather than a subsystem, so it is the one card that
      -- can be red while every other card is green. Until this arm existed it had
      -- no fingerprint here at all: the card would read `failing` in the
      -- Operations Health Center and on the sidebar badge while the alerts inbox
      -- stayed completely silent. That is the gap this closes.
      --
      -- `idle` and `healthy` deliberately produce NOTHING. `idle` is the card's
      -- fail-quiet state — no branch open, or fewer than its minimum comparable
      -- weeks of history — and alerting on it would defeat the whole design and
      -- teach people to ignore the alert during its own warm-up.
      --
      -- ONE fingerprint across all three alertable states, matching the
      -- convention documented on this function: a shortfall that worsens into a
      -- full stop ESCALATES the same alert rather than recovering one identity
      -- and opening another.
      if v_state in ('failing', 'degraded', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'order_flow:health',
          'subsystem', 'order_flow',
          'condition_code', case v_state
            when 'failing'  then 'flow_stopped'
            when 'degraded' then 'flow_below_baseline'
            else 'unavailable' end,
          'severity', case when v_state = 'failing' then 'critical' else 'warning' end,
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'orders_in_window', public.operations_alerts_safe_int(v_details, 'orders_in_window'),
              'baseline_orders', v_details -> 'baseline_orders',
              'baseline_samples', public.operations_alerts_safe_int(v_details, 'baseline_samples'),
              'open_branches', public.operations_alerts_safe_int(v_details, 'open_branches'),
              'window_minutes', public.operations_alerts_safe_int(v_details, 'window_minutes'),
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;

    elsif v_id = 'branch_availability' then
      -- Added 20260820. The card watches whether closures actually REOPEN, which
      -- the database_jobs card structurally cannot see: branch_availability_sweep
      -- catches its own exceptions and returns normally, so pg_cron records every
      -- failed sweep as `succeeded`.
      --
      -- `idle` and `healthy` produce NOTHING. `idle` is the card's fail-quiet
      -- warm-up — nothing closed anywhere and no sweep recorded yet.
      --
      -- ONE fingerprint across all three alertable states, per this function's
      -- contract: a backlog that grows from overdue to stalled ESCALATES the same
      -- alert instead of recovering one identity and opening another. Severity
      -- follows it up — warning while restores are merely late, critical once
      -- they have plainly stopped.
      --
      -- Not gated behind `optional_system_alerts_enabled`: that flag is for the
      -- CONFIGURATION states of optional integrations, not for a real failure of
      -- an always-on internal mechanism.
      if v_state in ('failing', 'degraded', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'branch_availability:health',
          'subsystem', 'branch_availability',
          'condition_code', case
            when v_state = 'failing' then 'restores_stalled'
            when v_state = 'unavailable' then 'unavailable'
            when public.operations_alerts_safe_int(v_details, 'overdue_restores') > 0
              then 'restores_overdue'
            else 'sweep_failing' end,
          'severity', case when v_state = 'failing' then 'critical' else 'warning' end,
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state,
              'overdue_restores', public.operations_alerts_safe_int(v_details, 'overdue_restores'),
              'worst_overdue_minutes', public.operations_alerts_safe_int(v_details, 'worst_overdue_minutes'),
              'closed_products', public.operations_alerts_safe_int(v_details, 'closed_products'),
              'closed_options', public.operations_alerts_safe_int(v_details, 'closed_options'),
              'closed_sizes', public.operations_alerts_safe_int(v_details, 'closed_sizes'),
              'paused_branches', public.operations_alerts_safe_int(v_details, 'paused_branches'),
              'latest_run_status', v_details ->> 'latest_run_status',
              'safe_error_code', v_details ->> 'safe_error_code'))));
      end if;

    elsif v_id = 'payment' then
      if v_state = 'failing' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'payment:health',
          'subsystem', 'payment', 'condition_code', 'integrity_incidents',
          'severity', 'critical',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('integrity_critical_count',
              public.operations_alerts_safe_int(v_details, 'integrity_critical_count')))));
      elsif v_state = 'degraded' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'payment:health',
          'subsystem', 'payment', 'condition_code', 'stale_initiations',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('stale_initiated_24h',
              public.operations_alerts_safe_int(v_details, 'stale_initiated_24h')))));
      end if;
      if v_optional_alerts and v_state in ('disabled', 'not_configured', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'payment:configuration',
          'subsystem', 'payment', 'condition_code', v_state,
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state))));
      end if;

    elsif v_id = 'push' then
      v_deliv := public.operations_alerts_safe_int(v_details, 'failed_deliveries_24h');
      v_events := public.operations_alerts_safe_int(v_details, 'failed_send_events_24h');
      if v_state = 'degraded' and v_deliv > 0 then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'push:failed_deliveries',
          'subsystem', 'push', 'condition_code', 'failed_deliveries',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('failed_deliveries_24h', v_deliv))));
      end if;
      if v_state = 'degraded' and v_events > 0 then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'push:failed_send_events',
          'subsystem', 'push', 'condition_code', 'failed_send_events',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('failed_send_events_24h', v_events))));
      end if;
      if v_optional_alerts and v_state in ('disabled', 'not_configured', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'push:configuration',
          'subsystem', 'push', 'condition_code', v_state,
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state))));
      end if;

    elsif v_id in ('email', 'otp') then
      if v_optional_alerts and v_state in ('disabled', 'not_configured', 'unavailable') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', v_id || ':configuration',
          'subsystem', v_id, 'condition_code', v_state,
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state))));
      end if;
      -- 20261211120000 (audit item 12): sign-in codes or alert mail actually
      -- failing. Not an optional alert: failing and configuration_error are
      -- critical, degraded is a warning. Counts only.
      if v_state in ('failing', 'configuration_error', 'degraded') then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', v_id || ':delivery',
          'subsystem', v_id, 'condition_code', v_state,
          'severity', case when v_state = 'degraded' then 'warning' else 'critical' end,
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object('state', v_state)
            || case when v_id = 'otp' then jsonb_build_object(
                 'sends', public.operations_alerts_safe_int(v_details, 'sends'),
                 'failed', public.operations_alerts_safe_int(v_details, 'failed'),
                 'window_minutes', public.operations_alerts_safe_int(v_details, 'window_minutes'))
               else jsonb_build_object(
                 'recipient_count', public.operations_alerts_safe_int(v_details, 'recipient_count'),
                 'pending_count', public.operations_alerts_safe_int(v_details, 'pending_count'),
                 'failed_24h', public.operations_alerts_safe_int(v_details, 'failed_24h')) end)));
      end if;
    end if;
  end loop;

  -- Per-job conditions: one stable identity per allowlisted job. The job name
  -- is a safe entity key (strict charset); the classification code follows the
  -- backend-decided state and its safe explanatory fields. Severity follows the
  -- job's own `critical` flag so the non-critical automation crons stay warning-
  -- level (the three critical application jobs remain critical).
  if jsonb_typeof(p_snapshot -> 'jobs') = 'array'
     and not public.operations_alerts_safe_bool(v_overrides -> 'database_jobs', 'muted') then
    for v_job in select * from jsonb_array_elements(p_snapshot -> 'jobs') loop
      v_jobname := coalesce(v_job ->> 'job_name', '');
      if v_jobname !~ '^[a-z0-9-]{1,60}$' then
        continue;
      end if;
      v_jstate := coalesce(v_job ->> 'state', 'unavailable');
      if v_jstate = 'failing' then
        if v_job ->> 'job_id' is null then
          v_code := 'job_missing';
        elsif not public.operations_alerts_safe_bool(v_job, 'active') then
          v_code := 'job_inactive';
        elsif v_job ->> 'latest_terminal_status' is not null
              and v_job ->> 'latest_terminal_status' <> 'succeeded' then
          v_code := 'terminal_failure';
        -- 20261211120000 (F-DBM-09-001): pg_cron says succeeded, the engine's
        -- own run table says failed.
        elsif v_job ->> 'engine_status' = 'failed' then
          v_code := 'engine_failure';
        else
          v_code := 'stale_success';
        end if;
        -- A failing CRITICAL job is critical; a failing non-critical automation
        -- cron is a warning. `critical` is a safe boolean carried on every job.
        v_sev := case when public.operations_alerts_safe_bool(v_job, 'critical')
                      then 'critical' else 'warning' end;
      elsif v_jstate = 'degraded' then
        if v_job ->> 'latest_success_at' is null then
          v_code := 'no_success_yet';
        elsif (v_job ->> 'schedule') is distinct from (v_job ->> 'expected_schedule') then
          v_code := 'schedule_mismatch';
        else
          v_code := 'job_degraded';
        end if;
        v_sev := 'warning';
      else
        continue;
      end if;
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'fingerprint', 'database_jobs:job_health:' || v_jobname,
        'subsystem', 'database_jobs', 'condition_code', v_code, 'severity', v_sev,
        'safe_evidence', public.operations_alerts_sanitize_evidence(jsonb_build_object(
          'job_name', v_jobname, 'state', v_jstate,
          'latest_terminal_status', v_job ->> 'latest_terminal_status',
          'latest_success_at', v_job ->> 'latest_success_at',
          'schedule', v_job ->> 'schedule',
          'expected_schedule', v_job ->> 'expected_schedule'))));
    end loop;
  end if;

  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. operations_alerts_render_event
-- ---------------------------------------------------------------------------
create or replace function public.operations_alerts_render_event(
  p_event_type text,
  p_language text,
  p_subsystem text,
  p_condition_code text,
  p_severity text
)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_sys text;
  v_event text;
  v_sev text;
  v_cond text;  -- 20261212120000: an order-integrity rule's plain name
begin
  if p_language = 'ar' then
    v_sys := case p_subsystem
      when 'platform' then 'المنصة'
      when 'lazywait' then 'مزامنة Lazywait'
      when 'order_integrity' then 'سلامة الطلبات'
      when 'order_flow' then 'تدفق الطلبات'
      when 'account_deletion' then 'حذف الحسابات'
      when 'database_jobs' then 'المهام المجدولة'
      when 'branch_availability' then 'إتاحة الأصناف بالفروع'
      when 'payment' then 'الدفع / Moyasar'
      when 'push' then 'الإشعارات الفورية'
      when 'email' then 'البريد / SMTP'
      when 'otp' then 'واتساب / رمز التحقق'
      else left(coalesce(p_subsystem, '?'), 40) end;
    v_event := case p_event_type
      when 'opened' then 'تنبيه جديد'
      when 'escalated' then 'تصعيد تنبيه'
      when 'downgraded' then 'خفض درجة تنبيه'
      when 'reminder' then 'تذكير بتنبيه قائم'
      when 'recovered' then 'تعافي تنبيه'
      when 'baseline_observed' then 'حالة قائمة عند خط الأساس'
      else left(coalesce(p_event_type, '?'), 40) end;
    v_sev := case p_severity
      when 'critical' then 'حرج' when 'warning' then 'تحذير' else 'معلومة' end;
    -- 20261212120000 (audit item 12, F-X16-002): an order-integrity alert is
    -- now one per rule, and its condition code IS the rule. Name it in words;
    -- keep the code for copying into an incident channel. Every other
    -- condition renders exactly as before.
    v_cond := case when p_subsystem = 'order_integrity' then case p_condition_code
      when 'paid_order_not_synced' then 'طلب مدفوع لم يُرسل إلى الفرع'
      when 'paid_order_awaiting_payment' then 'طلب مدفوع ما زال بانتظار الدفع'
      when 'captured_payment_without_order' then 'دفعة محصّلة دون طلب مدفوع'
      when 'payment_amount_mismatch' then 'مبلغ الدفعة لا يطابق الطلب'
      when 'duplicate_provider_reference' then 'مرجع دفع واحد على أكثر من طلب'
      when 'multiple_successful_captures' then 'الطلب محصّل أكثر من مرة'
      when 'paid_order_dead_letter' then 'تعذّر إيصال طلب مدفوع إلى الفرع'
      when 'synced_without_usable_reference' then 'أُرسل إلى الفرع دون مرجع من نقطة البيع'
      when 'reference_with_non_synced_state' then 'مرجع نقطة بيع على طلب غير مُعلَّم كمُرسل'
      when 'overdue_sync_retry' then 'إعادة الإرسال إلى الفرع متأخرة'
      when 'abandoned_awaiting_payment' then 'طلب متروك بانتظار الدفع'
      when 'unpaid_order_not_synced' then 'طلب غير مدفوع لم يُرسل إلى الفرع'
      when 'unpaid_order_dead_letter' then 'تعذّر إيصال طلب غير مدفوع إلى الفرع'
      when 'refund_failed' then 'فشل الاسترداد'
      when 'duplicate_payment_recorded' then 'دفعة ثانية لطلب مدفوع مسبقاً'
      when 'payment_verification_mismatch' then 'دفعة مسوّاة لا تطابق أي عملية دفع'
      when 'payment_confirmation_failed' then 'دفعة محصّلة دون تأكيد الطلب'
      when 'refund_stuck' then 'استرداد عالق'
      when 'pos_confirmation_required' then 'استلام الفرع غير مؤكد'
      else null end end;
    if v_cond is not null then
      return jsonb_build_object(
        'subject', '[' || v_sev || '] ' || v_sys || ': ' || v_cond || ' — ' || v_event,
        'body', v_event || ': ' || v_sys || ' — ' || v_cond || ' (الرمز ' ||
                p_condition_code || '، الخطورة: ' || v_sev || ').');
    end if;
    return jsonb_build_object(
      'subject', '[' || v_sev || '] ' || v_sys || ' — ' || v_event,
      'body', v_event || ': ' || v_sys || ' — الحالة ' ||
              left(coalesce(p_condition_code, '?'), 80) || ' (الخطورة: ' || v_sev || ').');
  end if;

  v_sys := case p_subsystem
    when 'platform' then 'Platform'
    when 'lazywait' then 'Lazywait Sync'
    when 'order_integrity' then 'Order Integrity'
    when 'order_flow' then 'Order Flow'
    when 'account_deletion' then 'Account Deletion'
    when 'database_jobs' then 'Scheduled Jobs'
    when 'branch_availability' then 'Branch Availability'
    when 'payment' then 'Payment / Moyasar'
    when 'push' then 'Push Notifications'
    when 'email' then 'Email / SMTP'
    when 'otp' then 'WhatsApp / OTP'
    else left(coalesce(p_subsystem, '?'), 40) end;
  v_event := case p_event_type
    when 'opened' then 'Alert opened'
    when 'escalated' then 'Alert escalated'
    when 'downgraded' then 'Alert downgraded'
    when 'reminder' then 'Alert reminder'
    when 'recovered' then 'Alert recovered'
    when 'baseline_observed' then 'Baseline condition observed'
    else left(coalesce(p_event_type, '?'), 40) end;
  v_sev := coalesce(p_severity, 'info');
  -- 20261212120000: see the Arabic branch.
  v_cond := case when p_subsystem = 'order_integrity' then case p_condition_code
    when 'paid_order_not_synced' then 'Paid order not sent to the branch'
    when 'paid_order_awaiting_payment' then 'Paid order still waiting for payment'
    when 'captured_payment_without_order' then 'Payment taken with no paid order'
    when 'payment_amount_mismatch' then 'Payment amount does not match the order'
    when 'duplicate_provider_reference' then 'One payment reference on several orders'
    when 'multiple_successful_captures' then 'Order charged more than once'
    when 'paid_order_dead_letter' then 'Paid order could not reach the branch'
    when 'synced_without_usable_reference' then 'Sent to the branch without a POS reference'
    when 'reference_with_non_synced_state' then 'POS reference on an order not marked sent'
    when 'overdue_sync_retry' then 'Retry to the branch overdue'
    when 'abandoned_awaiting_payment' then 'Order left waiting for payment'
    when 'unpaid_order_not_synced' then 'Unpaid order not sent to the branch'
    when 'unpaid_order_dead_letter' then 'Unpaid order could not reach the branch'
    when 'refund_failed' then 'Refund failed'
    when 'duplicate_payment_recorded' then 'Second payment for something already paid'
    when 'payment_verification_mismatch' then 'Settled payment matched no checkout'
    when 'payment_confirmation_failed' then 'Payment taken but the order was not confirmed'
    when 'refund_stuck' then 'Refund stuck'
    when 'pos_confirmation_required' then 'Branch receipt not confirmed'
    else null end end;
  if v_cond is not null then
    return jsonb_build_object(
      'subject', '[' || upper(v_sev) || '] ' || v_sys || ': ' || v_cond || ' — ' || v_event,
      'body', v_event || ': ' || v_sys || ' — ' || v_cond || ' (code ' ||
              p_condition_code || ', severity: ' || v_sev || ').');
  end if;
  return jsonb_build_object(
    'subject', '[' || upper(v_sev) || '] ' || v_sys || ' — ' || v_event,
    'body', v_event || ': ' || v_sys || ' condition ' ||
            left(coalesce(p_condition_code, '?'), 80) || ' (severity: ' || v_sev || ').');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Verification (reads and pure calls only)
-- ---------------------------------------------------------------------------
do $$
declare
  v_hash  text;
  v_snap  jsonb;
  v_conds jsonb;
  v_r     jsonb;
  v_n     integer;
begin
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_health_summary') is distinct from '745f6cd486d6274205e4401810cafc0f' then
    raise exception 'VERIFY: order_integrity_health_summary is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_derive_pre_stranded') is distinct from '4eeb12532df5ab2738111fbf193b56a7' then
    raise exception 'VERIFY: operations_alerts_derive_pre_stranded is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_render_event') is distinct from '16c2809cad25c127504855be8982d7ca' then
    raise exception 'VERIFY: operations_alerts_render_event is not the expected post-image';
  end if;

  -- No grant moved.
  if exists (select 1 from _m20261212_acl a
              join pg_proc p on p.proname = a.proname
              join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
             where coalesce(p.proacl::text, '') is distinct from a.acl) then
    raise exception 'VERIFY: a redefined function''s grants changed';
  end if;

  -- The money path is not touched.
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'place_order';
  if v_hash is distinct from '389fede58e44087478334480897b2f8e' then
    raise exception 'VERIFY: place_order moved to %', coalesce(v_hash, 'NULL');
  end if;
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'compute_order_snapshot';
  if v_hash is distinct from '22e2d42935459e7bf93abb2941b56325' then
    raise exception 'VERIFY: compute_order_snapshot moved to %', coalesce(v_hash, 'NULL');
  end if;

  -- The summary carries the list (an array, empty or not).
  if jsonb_typeof(public.order_integrity_health_summary() -> 'open_critical_rules') is distinct from 'array' then
    raise exception 'VERIFY: order_integrity_health_summary has no open_critical_rules array';
  end if;

  -- Two critical rules and a warning: two per-rule criticals, one grouped warning.
  v_snap := jsonb_build_object('overall_state', 'failing', 'systems', jsonb_build_array(
    jsonb_build_object('id', 'order_integrity', 'state', 'failing', 'details', jsonb_build_object(
      'open_critical_count', 3, 'open_warning_count', 1,
      'open_critical_rules', jsonb_build_array(
        jsonb_build_object('rule_code', 'MULTIPLE_SUCCESSFUL_CAPTURES', 'count', 1, 'oldest_at', '2026-12-06T00:00:00Z'),
        jsonb_build_object('rule_code', 'REFUND_FAILED', 'count', 2, 'oldest_at', '2026-12-05T00:00:00Z'))))));
  v_conds := public.operations_alerts_derive_pre_stranded(v_snap, '{}'::jsonb);
  select c into v_r from jsonb_array_elements(v_conds) c
   where c ->> 'fingerprint' = 'order_integrity:rule:refund_failed';
  if v_r ->> 'severity' is distinct from 'critical'
     or v_r ->> 'condition_code' is distinct from 'refund_failed'
     or v_r -> 'safe_evidence' ->> 'open_count' is distinct from '2'
     or v_r -> 'safe_evidence' ->> 'oldest_open_at' is distinct from '2026-12-05T00:00:00Z' then
    raise exception 'VERIFY: refund_failed did not become its own critical alert: %', v_conds;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_conds) c
                  where c ->> 'fingerprint' = 'order_integrity:rule:multiple_successful_captures'
                    and c ->> 'severity' = 'critical') then
    raise exception 'VERIFY: a second critical rule did not get its own alert: %', v_conds;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_conds) c
                  where c ->> 'fingerprint' = 'order_integrity:incidents'
                    and c ->> 'severity' = 'warning' and c ->> 'condition_code' = 'warning_incidents') then
    raise exception 'VERIFY: the open warning was not kept under the grouped alert: %', v_conds;
  end if;
  select count(*) into v_n from jsonb_array_elements(v_conds) c where c ->> 'subsystem' = 'order_integrity';
  if v_n <> 3 then
    raise exception 'VERIFY: expected 3 order_integrity conditions, got %: %', v_n, v_conds;
  end if;

  -- No list (an older summary): the grouped critical, exactly as before.
  v_snap := jsonb_build_object('systems', jsonb_build_array(jsonb_build_object(
    'id', 'order_integrity', 'state', 'failing',
    'details', jsonb_build_object('open_critical_count', 1, 'open_warning_count', 0))));
  v_conds := public.operations_alerts_derive_pre_stranded(v_snap, '{}'::jsonb);
  if not exists (select 1 from jsonb_array_elements(v_conds) c
                  where c ->> 'fingerprint' = 'order_integrity:incidents'
                    and c ->> 'severity' = 'critical' and c ->> 'condition_code' = 'critical_incidents') then
    raise exception 'VERIFY: without a list a critical was not kept: %', v_conds;
  end if;

  -- A list holding only unusable codes: still the grouped critical, nothing fingerprinted.
  v_snap := jsonb_build_object('systems', jsonb_build_array(jsonb_build_object(
    'id', 'order_integrity', 'state', 'failing',
    'details', jsonb_build_object('open_critical_count', 1, 'open_warning_count', 0,
      'open_critical_rules', jsonb_build_array(jsonb_build_object('rule_code', 'bad code!'), 'x')))));
  v_conds := public.operations_alerts_derive_pre_stranded(v_snap, '{}'::jsonb);
  if exists (select 1 from jsonb_array_elements(v_conds) c where c ->> 'fingerprint' like 'order_integrity:rule:%')
     or not exists (select 1 from jsonb_array_elements(v_conds) c
                     where c ->> 'fingerprint' = 'order_integrity:incidents' and c ->> 'severity' = 'critical') then
    raise exception 'VERIFY: an unusable list was not refused safely: %', v_conds;
  end if;

  -- The text names the rule in both languages and keeps the code.
  v_r := public.operations_alerts_render_event('opened', 'en', 'order_integrity', 'refund_failed', 'critical');
  if v_r ->> 'subject' is distinct from '[CRITICAL] Order Integrity: Refund failed — Alert opened'
     or v_r ->> 'body' is distinct from 'Alert opened: Order Integrity — Refund failed (code refund_failed, severity: critical).' then
    raise exception 'VERIFY: English text for refund_failed is %', v_r;
  end if;
  v_r := public.operations_alerts_render_event('opened', 'ar', 'order_integrity', 'refund_failed', 'critical');
  if position('فشل الاسترداد' in v_r ->> 'subject') = 0
     or position('refund_failed' in v_r ->> 'body') = 0 then
    raise exception 'VERIFY: Arabic text for refund_failed is %', v_r;
  end if;
  -- Any other condition renders exactly as it did.
  v_r := public.operations_alerts_render_event('opened', 'en', 'payment', 'not_configured', 'warning');
  if v_r ->> 'subject' is distinct from '[WARNING] Payment / Moyasar — Alert opened'
     or v_r ->> 'body' is distinct from 'Alert opened: Payment / Moyasar condition not_configured (severity: warning).' then
    raise exception 'VERIFY: an unrelated condition''s text changed: %', v_r;
  end if;
  v_r := public.operations_alerts_render_event('reminder', 'en', 'order_integrity', 'stranded_orders', 'critical');
  if v_r ->> 'body' is distinct from 'Alert reminder: Order Integrity condition stranded_orders (severity: critical).' then
    raise exception 'VERIFY: stranded_orders text changed: %', v_r;
  end if;
  v_r := public.operations_alerts_render_event('opened', 'ar', 'payment', 'not_configured', 'warning');
  if v_r ->> 'subject' is distinct from '[تحذير] الدفع / Moyasar — تنبيه جديد'
     or v_r ->> 'body' is distinct from 'تنبيه جديد: الدفع / Moyasar — الحالة not_configured (الخطورة: تحذير).' then
    raise exception 'VERIFY: an unrelated condition''s Arabic text changed: %', v_r;
  end if;
  -- A rule code under ANOTHER subsystem keeps the old wording in both languages.
  if position(' condition refund_failed ' in
       public.operations_alerts_render_event('opened', 'en', 'payment', 'refund_failed', 'warning') ->> 'body') = 0
     or position(' — الحالة refund_failed ' in
       public.operations_alerts_render_event('opened', 'ar', 'payment', 'refund_failed', 'warning') ->> 'body') = 0 then
    raise exception 'VERIFY: an order-integrity rule name reached another subsystem';
  end if;

  -- Every rule the watchdog can raise has a name in both languages, read from
  -- the watchdog's own source so a rule added later without a name fails here.
  v_n := 0;
  for v_hash in
    select distinct lower(m[1])
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
           regexp_matches(p.prosrc, '''([A-Z_]{6,}):''\s*\|\|', 'g') m
     where n.nspname = 'public' and p.proname = 'order_integrity_watchdog'
  loop
    v_n := v_n + 1;
    if position('(code ' || v_hash || ', severity: ' in
         public.operations_alerts_render_event('opened', 'en', 'order_integrity', v_hash, 'critical') ->> 'body') = 0
       or position('(الرمز ' || v_hash || '،' in
         public.operations_alerts_render_event('opened', 'ar', 'order_integrity', v_hash, 'critical') ->> 'body') = 0 then
      raise exception 'VERIFY: watchdog rule % has no name in both languages', v_hash;
    end if;
  end loop;
  if v_n <> 19 then
    raise exception 'VERIFY: expected 19 watchdog rules, read %', v_n;
  end if;
end $$;

drop table pg_temp._m20261212_acl;

-- ---------------------------------------------------------------------------
-- 5. Behaviour probe, rolled back
-- ---------------------------------------------------------------------------
-- Writes three critical incidents of two rules, reads the summary and what the
-- derivation makes of it, then undoes everything and proves it. Nothing reads
-- these rows inside the transaction but the two functions; no alert row, event
-- or mail is written (the evaluator is not called here; the paired suite runs it).
do $probe$
declare
  c_tag   constant text := 'ZZPROBE20261212';
  v_sum   jsonb;
  v_rules jsonb;
  v_conds jsonb;
begin
  begin
    insert into public.order_integrity_incidents (fingerprint, rule_code, severity, entity_type, status)
    values (c_tag || '_A:1', c_tag || '_A', 'critical', 'order', 'open'),
           (c_tag || '_A:2', c_tag || '_A', 'critical', 'order', 'acknowledged'),
           (c_tag || '_B:1', c_tag || '_B', 'critical', 'order', 'open'),
           (c_tag || '_C:1', c_tag || '_C', 'critical', 'order', 'resolved'),
           (c_tag || '_D:1', c_tag || '_D', 'warning',  'order', 'open');
    v_sum := public.order_integrity_health_summary();
    select jsonb_agg(r order by r ->> 'rule_code') into v_rules
      from jsonb_array_elements(v_sum -> 'open_critical_rules') r
     where r ->> 'rule_code' like c_tag || '%';
    if jsonb_array_length(coalesce(v_rules, '[]'::jsonb)) <> 2
       or v_rules -> 0 ->> 'rule_code' is distinct from c_tag || '_A'
       or v_rules -> 0 ->> 'count' is distinct from '2'
       or v_rules -> 1 ->> 'count' is distinct from '1' then
      raise exception 'VERIFY: open_critical_rules is %', v_rules;
    end if;
    v_conds := public.operations_alerts_derive_pre_stranded(
      jsonb_build_object('systems', jsonb_build_array(jsonb_build_object(
        'id', 'order_integrity', 'state', v_sum ->> 'overall_state', 'details', v_sum))),
      '{}'::jsonb);
    if not exists (select 1 from jsonb_array_elements(v_conds) c
                    where c ->> 'fingerprint' = 'order_integrity:rule:' || lower(c_tag) || '_a')
       or not exists (select 1 from jsonb_array_elements(v_conds) c
                       where c ->> 'fingerprint' = 'order_integrity:rule:' || lower(c_tag) || '_b') then
      raise exception 'VERIFY: the live summary did not split into per-rule alerts: %', v_conds;
    end if;
    raise exception 'ROLLBACK_PROBE';
  exception
    when others then
      if sqlerrm is distinct from 'ROLLBACK_PROBE' then raise; end if;
  end;

  if exists (select 1 from public.order_integrity_incidents where rule_code like c_tag || '%') then
    raise exception 'VERIFY: a probe incident survived the sub-transaction';
  end if;
end
$probe$;

-- ---------------------------------------------------------------------------
-- Rollback
-- ---------------------------------------------------------------------------
-- Re-apply the previous definitions from their own files:
--   order_integrity_health_summary          20261210120000 (its function block);
--   operations_alerts_derive_pre_stranded   20261211120000 (its function block);
--   operations_alerts_render_event          20261003120000 (its function block).
-- Open per-rule alerts then recover on the next evaluation, and the grouped
-- alert opens again for any critical still unresolved.
