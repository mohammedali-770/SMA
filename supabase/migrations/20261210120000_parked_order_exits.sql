-- ============================================================================
-- Stuck orders that need nobody stop alarming, an administrator can say an order
-- was handled by hand, and an order waiting on POS verification raises a warning
-- (audit item 12: F-X16-001, F-X16-003, F-DELTA-03-004, F-DBM-12-002).
--
-- THE DEFECTS.
--   1. The POS gate parks an order as blocked / order_progressed when it finds
--      the order already ready, out for delivery or delivered: the branch had it
--      without the POS. R1 (paid) and R12 (cash) still reported it as CRITICAL,
--      order_integrity_health_summary counted it as stranded (so the Order
--      Integrity card read failing), and nothing in the product could end any of
--      it. The only exits were a POS resend, which would print a second ticket
--      for food already made, or direct SQL.
--   2. The health summary ignored order_integrity_config.excluded_order_ids, so
--      an order excluded from the watchdog still turned the card red.
--   3. An order whose POS outcome is unknown (confirmation_required) raised no
--      rule, no alert and no health state. Its only surface was a card.
--
-- THE CHANGE (owner decisions, 2026-12-03: "Exempt + clear button", "Warning
-- after 15 min").
--   1. order_integrity_watchdog: R1 and R12 exclude order_progressed and the new
--      handled_manually reason; R7 and R13 (dead letter) exclude
--      handled_manually; new R19 POS_CONFIRMATION_REQUIRED at WARNING once the
--      order has waited 15 minutes, cancelled and delivered orders excluded.
--      DERIVED, NOT RETYPED from 20261016120000 by anchored substitutions, each
--      asserted to match the expected number of times (R1/R12 twice, R7/R13
--      twice, the confirmation_required scope note once, replaced by R19 and a
--      parked-order note). Every other rule is byte-identical.
--   2. order_integrity_health_summary: the stranded count excludes the same two
--      reasons and honours excluded_order_ids. Derived from 20260810113000.
--   3. lazywait_requeue_eligibility: handled_manually is not_retryable, so an
--      administrator cannot requeue it into a second kitchen ticket. Derived from
--      20260827120000. The console mirror (src/lib/lazywaitRequeue.ts) moves
--      with it.
--   4. NEW admin_mark_pos_handled_manually(order, note): is_admin() only (role
--      AND AAL2). Sets sync_blocked_reason = 'handled_manually' on an order that
--      is blocked, dead-lettered or awaiting verification, and writes an
--      admin_action_audit row with the note and an integration_sync_logs row
--      without it. It changes neither the order's status nor its sync state, so
--      what the customer sees does not move (customer_order_state reads the
--      reason only for delivery_schema_unconfirmed). While the customer could
--      still resend the order (status received, no refund, not awaiting
--      verification) it refuses: move the order forward first, so it cannot
--      reach the kitchen twice.
--
-- NOT CHANGED: refund_started stays reported (its refund rules carry it); R10's
-- pending/failed orders cannot be marked (they are still being sent); no money
-- path function. NO DEPLOY IS IMPLIED. The console's "Handled by hand" button is a
-- separate pull request, merged only after this file is applied (AGENTS.md:
-- client code never merges ahead of the migration it calls).
--
-- PRE-IMAGES, read live 2026-12-03 and equal to the repository (normalized md5
-- of prosrc, comments and whitespace removed):
--   order_integrity_watchdog        00c84882c1bdcf888ff2c96018a7fe08
--   order_integrity_health_summary  8f342cdfed76bc5221189d444ba451cd
--   lazywait_requeue_eligibility    222068d6be87a1eb864d9e42993737f1
-- The file refuses anything else and accepts its own post-images.
--
-- Read live 2026-12-03: no order is parked order_progressed, none awaits
-- verification, no incident is open and excluded_order_ids is empty, so
-- applying it changes no alert, card or customer screen today.
-- ============================================================================

do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('order_integrity_watchdog', 'order_integrity_health_summary',
                           'lazywait_requeue_eligibility')) <> 3 then
    raise exception 'PRECONDITION: expected exactly one of each function this file redefines';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_watchdog')
     not in ('00c84882c1bdcf888ff2c96018a7fe08', '1f5b6b5113db0cb44e9085a15a99da96') then
    raise exception 'PRECONDITION: order_integrity_watchdog is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_health_summary')
     not in ('8f342cdfed76bc5221189d444ba451cd', '2c169398cb5b4dc7b9bda0d5b7a14764') then
    raise exception 'PRECONDITION: order_integrity_health_summary is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'lazywait_requeue_eligibility')
     not in ('222068d6be87a1eb864d9e42993737f1', '426726c471ece532a8e03c3d26e1df08') then
    raise exception 'PRECONDITION: lazywait_requeue_eligibility is not the expected pre-image';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. order_integrity_watchdog: parked orders that need nobody, and R19
-- ---------------------------------------------------------------------------
-- Same signature, same ACL (service_role only).
create or replace function public.order_integrity_watchdog()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  c_lock_key   constant bigint := 748291035;   -- fixed advisory key for this watchdog
  v_run_id     bigint;
  v_start      timestamptz := clock_timestamp();
  v_stage      text := 'init';                  -- which phase failed (for a safe error message)
  v_rules      jsonb;
  v_since      timestamptz;
  v_since_raw  jsonb;
  v_excl_raw   jsonb;
  v_excluded   uuid[];
  v_evaluated  integer := 0;
  v_detected   integer := 0;
  v_opened     integer := 0;
  v_updated    integer := 0;
  v_resolved   integer := 0;
begin
  -- Durable run row FIRST (before any validation) so failures are always visible.
  insert into public.order_integrity_runs (status) values ('running') returning id into v_run_id;

  -- Overlap prevention: skip if another run holds the lock. Recorded as failed
  -- with a benign code so it is visible but does not count as success.
  if not pg_try_advisory_xact_lock(c_lock_key) then
    update public.order_integrity_runs
       set status='failed', completed_at=now(),
           safe_error_code='overlap_skipped',
           safe_error_message='another watchdog run holds the advisory lock',
           duration_ms = floor(extract(epoch from (clock_timestamp() - v_start)) * 1000)::int
     where id = v_run_id;
    return v_run_id;
  end if;

  begin
    -- Load + STRICTLY validate ALL required config keys (fail-CLOSED). Each key
    -- is PRIMARY KEY so at most one row can exist; a missing, null or wrong-typed
    -- value raises into the handler, marking the run failed with a safe config
    -- error — the scanner NEVER silently proceeds without the cutoff/exclusions.
    v_stage := 'config';

    -- rule_enabled: present + JSON object.
    select value into v_rules from public.order_integrity_config where key = 'rule_enabled';
    if v_rules is null then
      raise exception 'config key rule_enabled is missing' using errcode = 'P0001';
    end if;
    if jsonb_typeof(v_rules) <> 'object' then
      raise exception 'config key rule_enabled must be a JSON object' using errcode = 'P0001';
    end if;

    -- abandoned_awaiting_payment_since: present + non-null valid timestamp.
    select value into v_since_raw from public.order_integrity_config
      where key = 'abandoned_awaiting_payment_since';
    if v_since_raw is null then
      raise exception 'config key abandoned_awaiting_payment_since is missing' using errcode = 'P0001';
    end if;
    if jsonb_typeof(v_since_raw) = 'null' then
      raise exception 'config key abandoned_awaiting_payment_since is null' using errcode = 'P0001';
    end if;
    begin
      v_since := (v_since_raw #>> '{}')::timestamptz;
    exception when others then
      raise exception 'config key abandoned_awaiting_payment_since is not a valid timestamp' using errcode = 'P0001';
    end;
    if v_since is null then
      raise exception 'config key abandoned_awaiting_payment_since is null' using errcode = 'P0001';
    end if;

    -- excluded_order_ids: present + JSON array.
    select value into v_excl_raw from public.order_integrity_config where key = 'excluded_order_ids';
    if v_excl_raw is null then
      raise exception 'config key excluded_order_ids is missing' using errcode = 'P0001';
    end if;
    if jsonb_typeof(v_excl_raw) <> 'array' then
      raise exception 'config key excluded_order_ids must be a JSON array' using errcode = 'P0001';
    end if;
    -- FAIL-CLOSED, never fail-OPEN: a malformed entry (missing/blank order_id)
    -- must NOT inject a NULL into v_excluded — `o.id <> all('{null}')` evaluates
    -- to NULL, which would silently suppress EVERY detection for EVERY rule. Skip
    -- entries without a usable order_id and strip any NULL defensively.
    select coalesce(array_remove(array_agg((e->>'order_id')::uuid), null), '{}')
      into v_excluded
      from jsonb_array_elements(v_excl_raw) e
     where nullif(e->>'order_id', '') is not null
       and (e->>'until') is not null
       and (e->>'until')::timestamptz > now();
    v_excluded := coalesce(v_excluded, '{}');

    v_stage := 'scan';

    -- Detections for this run. `if not exists` + truncate so repeated calls in a
    -- single session/transaction (e.g. tests) are safe; `on commit drop` clears
    -- it between real (committed) cron invocations.
    if to_regclass('pg_temp._det') is null then
      create temporary table _det (
        fingerprint       text primary key,
        rule_code         text not null,
        severity          text not null,
        entity_type       text not null,
        order_id          uuid,
        payment_record_id uuid,
        session_id        uuid,
        branch_id         uuid,
        safe_details      jsonb not null
      ) on commit drop;
    end if;
    truncate table _det;
    if to_regclass('pg_temp._resolved') is null then
      create temporary table _resolved (id uuid primary key) on commit drop;
    end if;
    truncate table _resolved;

    -- helper macro (inline): a rule is enabled unless explicitly false.
    -- R1 PAID_ORDER_NOT_SYNCED (critical)
    if coalesce((v_rules->>'PAID_ORDER_NOT_SYNCED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAID_ORDER_NOT_SYNCED:'||o.id, 'PAID_ORDER_NOT_SYNCED', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'order_type', o.order_type,
          'lazywait_sync_state', o.lazywait_sync_state, 'sync_attempt_count', o.sync_attempt_count,
          'paid_age_seconds', floor(extract(epoch from (now() - o.paid_at)))::bigint,
          'sync_blocked_reason', o.sync_blocked_reason)
      from public.orders o
      where o.payment_status = 'paid' and o.status <> 'cancelled'
        and o.paid_at is not null and o.paid_at < now() - interval '5 minutes'
        and o.lazywait_sync_state in ('pending','failed','syncing','blocked')
        -- 20261210120000: an order parked because the branch already had it
        -- (order_progressed) or marked handled by an administrator
        -- (handled_manually) needs no one; see the parked-order note below.
        and coalesce(o.sync_blocked_reason,'') not in
              ('delivery_schema_unconfirmed', 'order_progressed', 'handled_manually')
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R2 PAID_ORDER_AWAITING_PAYMENT (critical)
    if coalesce((v_rules->>'PAID_ORDER_AWAITING_PAYMENT'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAID_ORDER_AWAITING_PAYMENT:'||o.id, 'PAID_ORDER_AWAITING_PAYMENT', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'order_type', o.order_type,
          'lazywait_sync_state', o.lazywait_sync_state,
          'paid_age_seconds', floor(extract(epoch from (now() - o.paid_at)))::bigint)
      from public.orders o
      where o.payment_status = 'paid' and o.lazywait_sync_state = 'awaiting_payment'
        and o.status <> 'cancelled' and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R3 CAPTURED_PAYMENT_WITHOUT_ORDER (critical) — DB-invariant variant.
    if coalesce((v_rules->>'CAPTURED_PAYMENT_WITHOUT_ORDER'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'CAPTURED_PAYMENT_WITHOUT_ORDER:'||pr.id, 'CAPTURED_PAYMENT_WITHOUT_ORDER', 'critical', 'payment',
        pr.order_id, pr.id, pr.checkout_session_id, null,
        jsonb_build_object('provider', pr.provider,
          'capture_age_seconds', floor(extract(epoch from (now() - coalesce(pr.confirmed_at, pr.updated_at))))::bigint,
          'has_order_id', (pr.order_id is not null),
          'ref_fingerprint', md5(pr.provider||':'||coalesce(pr.provider_ref, pr.reference_transaction, '')))
      from public.payment_records pr
      where pr.status = 'paid'
        and coalesce(pr.confirmed_at, pr.updated_at) < now() - interval '3 minutes'
        and not exists (select 1 from public.orders o
                         where o.id = pr.order_id and o.payment_status = 'paid')
        -- honor per-order exclusions (keeps genuinely order-less captures)
        and (pr.order_id is null or pr.order_id <> all (v_excluded))
      on conflict do nothing;
    end if;

    -- R4 PAYMENT_AMOUNT_MISMATCH (critical) — currency-safe numeric compare.
    if coalesce((v_rules->>'PAYMENT_AMOUNT_MISMATCH'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAYMENT_AMOUNT_MISMATCH:'||pr.id, 'PAYMENT_AMOUNT_MISMATCH', 'critical', 'payment',
        o.id, pr.id, pr.checkout_session_id, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'provider', pr.provider,
          'captured_amount', round(pr.amount, 2), 'order_total', round(o.total, 2),
          'currency', pr.currency)
      from public.payment_records pr
      join public.orders o on o.id = pr.order_id
      where pr.status = 'paid' and round(pr.amount, 2) is distinct from round(o.total, 2)
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R5 DUPLICATE_PROVIDER_REFERENCE (critical) — one paid ref on >1 order.
    if coalesce((v_rules->>'DUPLICATE_PROVIDER_REFERENCE'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det
      select
        'DUPLICATE_PROVIDER_REFERENCE:'||g.ref_fp, 'DUPLICATE_PROVIDER_REFERENCE', 'critical', 'payment',
        null, null, null, null,
        jsonb_build_object('provider', g.provider, 'ref_fingerprint', g.ref_fp,
          'distinct_orders', g.n_orders)
      from (
        select pr.provider,
               md5(pr.provider||':'||coalesce(pr.reference_transaction, pr.provider_ref)) as ref_fp,
               count(distinct pr.order_id) as n_orders
        from public.payment_records pr
        where pr.status = 'paid' and coalesce(pr.reference_transaction, pr.provider_ref) is not null
          -- Honor per-order exclusions BEFORE grouping: an excluded (authorized
          -- test) order must not contribute to the distinct-order count, or it
          -- could push a clean production order's shared reference over the
          -- threshold and open a false DUPLICATE_PROVIDER_REFERENCE incident.
          and (pr.order_id is null or pr.order_id <> all (v_excluded))
        group by pr.provider, md5(pr.provider||':'||coalesce(pr.reference_transaction, pr.provider_ref))
        having count(distinct pr.order_id) > 1
      ) g
      on conflict do nothing;
    end if;

    -- R6 MULTIPLE_SUCCESSFUL_CAPTURES (critical) — >1 paid record per order.
    if coalesce((v_rules->>'MULTIPLE_SUCCESSFUL_CAPTURES'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det
      select
        'MULTIPLE_SUCCESSFUL_CAPTURES:'||g.order_id, 'MULTIPLE_SUCCESSFUL_CAPTURES', 'critical', 'order',
        g.order_id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'paid_capture_count', g.n)
      from (
        select pr.order_id, count(*) as n
        from public.payment_records pr
        where pr.status = 'paid' and pr.order_id is not null
        group by pr.order_id having count(*) > 1
      ) g
      join public.orders o on o.id = g.order_id
      where g.order_id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R7 PAID_ORDER_DEAD_LETTER (critical)
    if coalesce((v_rules->>'PAID_ORDER_DEAD_LETTER'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAID_ORDER_DEAD_LETTER:'||o.id, 'PAID_ORDER_DEAD_LETTER', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'sync_attempt_count', o.sync_attempt_count,
          -- sync_last_error is set from safeErr(provider error), which only redacts
          -- Bearer tokens; a provider error body can echo our request (customer_name).
          -- Store only a boolean signal, never the raw text, to keep safe_details PII-free.
          'has_last_error', (o.sync_last_error is not null))
      from public.orders o
      where o.payment_status = 'paid'
        and o.lazywait_sync_state = 'dead_letter' and o.status <> 'cancelled'
        and o.sync_blocked_reason is distinct from 'handled_manually'  -- 20261210120000
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R8 SYNCED_WITHOUT_USABLE_REFERENCE (critical)
    if coalesce((v_rules->>'SYNCED_WITHOUT_USABLE_REFERENCE'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'SYNCED_WITHOUT_USABLE_REFERENCE:'||o.id, 'SYNCED_WITHOUT_USABLE_REFERENCE', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'lazywait_sync_state', o.lazywait_sync_state,
          'has_ref_marker', (o.lazywait_ref is not null))
      from public.orders o
      where o.lazywait_sync_state = 'synced'
        and not public.lazywait_pos_ref_is_usable(o.lazywait_ref)
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R9 REFERENCE_WITH_NON_SYNCED_STATE (critical)
    if coalesce((v_rules->>'REFERENCE_WITH_NON_SYNCED_STATE'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'REFERENCE_WITH_NON_SYNCED_STATE:'||o.id, 'REFERENCE_WITH_NON_SYNCED_STATE', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'lazywait_sync_state', o.lazywait_sync_state)
      from public.orders o
      where public.lazywait_pos_ref_is_usable(o.lazywait_ref)
        and o.lazywait_sync_state is distinct from 'synced'
        and o.status <> 'cancelled'
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R10 OVERDUE_SYNC_RETRY (warning) — due AND overdue >10m; never before due.
    if coalesce((v_rules->>'OVERDUE_SYNC_RETRY'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'OVERDUE_SYNC_RETRY:'||o.id, 'OVERDUE_SYNC_RETRY', 'warning', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'lazywait_sync_state', o.lazywait_sync_state,
          'overdue_seconds', floor(extract(epoch from (now() - coalesce(o.sync_next_attempt_at, o.updated_at))))::bigint,
          'sync_attempt_count', o.sync_attempt_count)
      from public.orders o
      where o.lazywait_sync_state in ('pending','failed') and o.status <> 'cancelled'
        and (o.sync_next_attempt_at is null or o.sync_next_attempt_at <= now())
        and coalesce(o.sync_next_attempt_at, o.updated_at) < now() - interval '10 minutes'
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R11 ABANDONED_AWAITING_PAYMENT (warning) — unpaid >24h, legacy excluded.
    if coalesce((v_rules->>'ABANDONED_AWAITING_PAYMENT'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'ABANDONED_AWAITING_PAYMENT:'||o.id, 'ABANDONED_AWAITING_PAYMENT', 'warning', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number,
          'age_hours', floor(extract(epoch from (now() - o.created_at))/3600)::bigint)
      from public.orders o
      where o.lazywait_sync_state = 'awaiting_payment'
        and o.payment_status is distinct from 'paid'
        and o.status <> 'cancelled'
        and o.created_at < now() - interval '24 hours'
        and (v_since is null or o.created_at >= v_since)
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R12 UNPAID_ORDER_NOT_SYNCED (critical) — the cash blind spot.
    -- R1 requires payment_status='paid' and a non-null paid_at. A cash order is
    -- 'pending' with paid_at NULL for its entire life, so R1 cannot see it —
    -- which is why SM-2026-000057 died silently and why three orders sat blocked
    -- for ~18 days raising nothing. This is R1 for the population R1 excludes.
    --
    -- SCOPED TO ('syncing','blocked') DELIBERATELY, and this is the whole design.
    -- R10 OVERDUE_SYNC_RETRY carries NO payment filter, so cash orders in
    -- 'pending'/'failed' are ALREADY covered by it, at warning severity. Adding
    -- them here would double-report every one of them under two rule codes.
    -- 'syncing' and 'blocked' are the states R10 excludes and R1 cannot reach —
    -- the actual gap. Whether a stuck 'pending' cash order deserves critical
    -- rather than warning is a severity POLICY question, not a coverage gap, and
    -- is left to the owner rather than changed quietly here.
    --
    -- The clock is created_at, not paid_at, because there is no payment moment.
    -- 15 minutes is far past the observed 5-8 SECOND happy path, so a match
    -- means the order is genuinely not arriving.
    --
    -- The delivery_schema_unconfirmed exclusion is load-bearing and is the same
    -- one R1 carries: four historical orders are deliberately parked with that
    -- reason and are not_retryable. Measured before this was written — with the
    -- exclusion the rule matches 0 rows today, without it exactly those 4.
    if coalesce((v_rules->>'UNPAID_ORDER_NOT_SYNCED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'UNPAID_ORDER_NOT_SYNCED:'||o.id, 'UNPAID_ORDER_NOT_SYNCED', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'order_type', o.order_type,
          'payment_method', o.payment_method,
          'lazywait_sync_state', o.lazywait_sync_state, 'sync_attempt_count', o.sync_attempt_count,
          'age_minutes', floor(extract(epoch from (now() - o.created_at))/60)::bigint,
          'sync_blocked_reason', o.sync_blocked_reason)
      from public.orders o
      where o.payment_status is distinct from 'paid' and o.status <> 'cancelled'
        and o.created_at < now() - interval '15 minutes'
        and o.lazywait_sync_state in ('syncing','blocked')
        -- 20261210120000: an order parked because the branch already had it
        -- (order_progressed) or marked handled by an administrator
        -- (handled_manually) needs no one; see the parked-order note below.
        and coalesce(o.sync_blocked_reason,'') not in
              ('delivery_schema_unconfirmed', 'order_progressed', 'handled_manually')
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R13 UNPAID_ORDER_DEAD_LETTER (critical) — R7 for the same population.
    -- No age threshold, matching R7: dead_letter is terminal, reached only after
    -- retries are exhausted, so it is wrong the moment it exists.
    -- sync_last_error is reduced to a boolean for the same reason R7 does it: the
    -- provider error body can echo our request, which carries customer_name.
    if coalesce((v_rules->>'UNPAID_ORDER_DEAD_LETTER'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'UNPAID_ORDER_DEAD_LETTER:'||o.id, 'UNPAID_ORDER_DEAD_LETTER', 'critical', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'order_type', o.order_type,
          'payment_method', o.payment_method,
          'sync_attempt_count', o.sync_attempt_count,
          'has_last_error', (o.sync_last_error is not null))
      from public.orders o
      where o.payment_status is distinct from 'paid'
        and o.lazywait_sync_state = 'dead_letter' and o.status <> 'cancelled'
        and o.sync_blocked_reason is distinct from 'handled_manually'  -- 20261210120000
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- ---- R14-R17: refunds and payments that need a person (20261013120000) ----
    -- Each is a DEFINITE event the payment code already records, with no age or
    -- count threshold: whether, and how soon, a person must act is not decided
    -- here. Each incident ends only when the record itself moves on, never on
    -- acknowledgement ("Acknowledge is not Fixed", docs/ORDER_INTEGRITY_WATCHDOG.md
    -- section 7). A refund made by hand in Moyasar's dashboard is recorded
    -- nowhere today (gap PG-14, an owner decision), so after one the incident
    -- stays open until that is decided.

    -- R14 REFUND_FAILED (critical) — an automatic refund gave up. A 'failed'
    -- order_refunds row is terminal for that row: the worker writes it for a
    -- definite rejection, a refund it can never send (missing_charge_reference,
    -- unsupported_provider), an answer it cannot reconcile
    -- (refund_ambiguous_needs_review), or a lease nobody finished
    -- (lease_expired). One incident per ORDER. It ends when a newer refund row
    -- for the order is pending, processing or succeeded (a deliberate retry),
    -- or when the order's refund_state reads 'refunded'. The error text is
    -- reduced to a boolean, the R7 precedent: safe_details stays PII-free.
    if coalesce((v_rules->>'REFUND_FAILED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'REFUND_FAILED:'||o.id, 'REFUND_FAILED', 'critical', 'order',
        o.id, r.payment_record_id, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number,
          'failure_code', r.failure_code, 'attempt_count', r.attempt_count,
          'amount', round(r.amount, 2), 'currency', r.currency,
          'failed_age_seconds', floor(extract(epoch from (now() - r.updated_at)))::bigint,
          'has_last_error', (r.last_error_safe is not null))
      from (
        select distinct on (fr.order_id) fr.*
          from public.order_refunds fr
         where fr.status = 'failed'
         order by fr.order_id, fr.updated_at desc, fr.created_at desc, fr.id desc
      ) r
      join public.orders o on o.id = r.order_id
      where not exists (select 1 from public.order_refunds lr
                         where lr.order_id = r.order_id
                           and lr.status in ('pending','processing','succeeded'))
        and o.refund_state is distinct from 'refunded'
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R15 DUPLICATE_PAYMENT_RECORDED (critical) — a second payment for
    -- something already paid. moyasarVerify.ts records it as a 'failed'
    -- payment_records row with failure_code 'duplicate_payment', deliberately
    -- never 'paid', so R6 (paid rows only) cannot see it. Nothing refunds it
    -- automatically (refund draft D2 is the owner's decision); a person
    -- refunds it in Moyasar's dashboard (docs/PAYMENTS.md section 10). It ends
    -- when the row is no longer a failed duplicate, for example 'refunded'.
    if coalesce((v_rules->>'DUPLICATE_PAYMENT_RECORDED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'DUPLICATE_PAYMENT_RECORDED:'||pr.id, 'DUPLICATE_PAYMENT_RECORDED', 'critical', 'payment',
        pr.order_id, pr.id, pr.checkout_session_id, o.branch_id,
        jsonb_build_object('provider', pr.provider, 'order_number', o.order_number,
          'has_order_id', (pr.order_id is not null),
          'amount', round(pr.amount, 2), 'currency', pr.currency,
          'age_seconds', floor(extract(epoch from (now() - pr.created_at)))::bigint,
          'ref_fingerprint', md5(pr.provider||':'||coalesce(pr.provider_ref, '')))
      from public.payment_records pr
      left join public.orders o on o.id = pr.order_id
      where pr.status = 'failed' and pr.failure_code = 'duplicate_payment'
        and (pr.order_id is null or pr.order_id <> all (v_excluded))
      on conflict do nothing;
    end if;

    -- R16 PAYMENT_VERIFICATION_MISMATCH (critical) — Moyasar reports the
    -- payment settled, but its invoice, amount, currency or mode does not
    -- match the attempt, so it confirmed nothing. moyasarVerify.ts marks the
    -- attempt 'failed' with failure_code 'verification_mismatch' and never
    -- stamps the payment id on it; the sanitized payment's id is in raw. It
    -- ends when the row is no longer a failed mismatch.
    if coalesce((v_rules->>'PAYMENT_VERIFICATION_MISMATCH'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAYMENT_VERIFICATION_MISMATCH:'||pr.id, 'PAYMENT_VERIFICATION_MISMATCH', 'critical', 'payment',
        pr.order_id, pr.id, pr.checkout_session_id, o.branch_id,
        jsonb_build_object('provider', pr.provider, 'order_number', o.order_number,
          'has_order_id', (pr.order_id is not null),
          'amount', round(pr.amount, 2), 'currency', pr.currency,
          'age_seconds', floor(extract(epoch from (now() - pr.created_at)))::bigint,
          'ref_fingerprint', md5(pr.provider||':'||coalesce(pr.provider_ref, pr.raw->>'id', '')))
      from public.payment_records pr
      left join public.orders o on o.id = pr.order_id
      where pr.status = 'failed' and pr.failure_code = 'verification_mismatch'
        and (pr.order_id is null or pr.order_id <> all (v_excluded))
      on conflict do nothing;
    end if;

    -- R17 PAYMENT_CONFIRMATION_FAILED (critical) — Moyasar took the money and
    -- our confirmation failed. moyasarVerify.ts logs error 'finalize_failed'
    -- when finalize_checkout_session errors on the session path (no order is
    -- created) and 'confirm_failed' when confirm_order_payment errors on the
    -- order path (the order is not marked paid). Each writes only an
    -- integration_sync_logs row and leaves the attempt 'initiated', so R3
    -- (paid rows only) cannot see it. One incident per PAYMENT, fingerprinted
    -- like R5, so the payment id itself never enters watchdog tables: a
    -- webhook and two verifies can log the same payment three times. It ends
    -- when a payment_records row carrying the payment id is 'paid' (a later
    -- verify confirmed it) or 'refunded', or has become a duplicate or
    -- mismatch record, which R15/R16 then report.
    if coalesce((v_rules->>'PAYMENT_CONFIRMATION_FAILED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'PAYMENT_CONFIRMATION_FAILED:'||md5('moyasar:'||g.payment_ref),
        'PAYMENT_CONFIRMATION_FAILED', 'critical', 'payment',
        o.id, att.id, att.checkout_session_id, o.branch_id,
        jsonb_build_object('provider', 'moyasar', 'error', g.error,
          'order_number', o.order_number, 'has_order_id', (o.id is not null),
          'log_count', g.log_count,
          'first_logged_age_seconds', floor(extract(epoch from (now() - g.first_logged_at)))::bigint,
          'ref_fingerprint', md5('moyasar:'||g.payment_ref))
      from (
        select l.request->>'payment_id' as payment_ref,
               (array_agg(l.error order by l.created_at desc))[1] as error,
               (array_agg(l.order_id order by l.created_at desc)
                  filter (where l.order_id is not null))[1] as order_id,
               count(*)::integer as log_count,
               min(l.created_at) as first_logged_at
          from public.integration_sync_logs l
         where l.provider = 'moyasar' and l.status = 'failed'
           and l.error in ('finalize_failed', 'confirm_failed')
           and coalesce(l.request->>'payment_id', '') <> ''
         group by l.request->>'payment_id'
      ) g
      left join public.orders o on o.id = g.order_id
      left join lateral (
        select pr.id, pr.checkout_session_id
          from public.payment_records pr
         where pr.provider = 'moyasar' and pr.provider_ref = g.payment_ref
         limit 1
      ) att on true
      where not exists (
              select 1 from public.payment_records pr
               where pr.provider = 'moyasar' and pr.provider_ref = g.payment_ref
                 and (pr.status in ('paid','refunded')
                      or pr.failure_code in ('duplicate_payment','verification_mismatch')))
        and (g.order_id is null or g.order_id <> all (v_excluded))
      on conflict do nothing;
    end if;

    -- R18 REFUND_STUCK (warning, then critical; 20261016120000) — a refund the
    -- worker has tried and released, still 'pending'. The owner's thresholds
    -- (gap PG-01, 2026-11-17): a warning once the refund has been open for
    -- more than 1 hour, a critical once more than 24 hours, measured from
    -- order_refunds.created_at, the moment it was opened. A refund never tried
    -- (attempt_count 0) is waiting for its first run and raises nothing here.
    -- The back-off stops a refund at 10 attempts, after about 23 hours of
    -- waiting on the 5-minute schedule, and R14 reports it from then on, so the
    -- critical tier mostly means the worker has not been running. One incident
    -- per ORDER (order_refunds_one_active_uq allows one live refund per order);
    -- its severity follows the age, which the update in (a) carries over.
    -- The error text is reduced to a boolean, the R7 precedent.
    if coalesce((v_rules->>'REFUND_STUCK'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'REFUND_STUCK:'||o.id, 'REFUND_STUCK',
        case when r.created_at < now() - interval '24 hours' then 'critical' else 'warning' end,
        'order', o.id, r.payment_record_id, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number,
          'failure_code', r.failure_code, 'attempt_count', r.attempt_count,
          'amount', round(r.amount, 2), 'currency', r.currency,
          'refund_age_seconds', floor(extract(epoch from (now() - r.created_at)))::bigint,
          'next_attempt_in_seconds',
            greatest(0, floor(extract(epoch from (coalesce(r.next_attempt_at, now()) - now()))))::bigint,
          'has_last_error', (r.last_error_safe is not null))
      from public.order_refunds r
      join public.orders o on o.id = r.order_id
      where r.status = 'pending' and r.attempt_count >= 1
        and r.created_at < now() - interval '1 hour'
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- R19 POS_CONFIRMATION_REQUIRED (warning; 20261210120000, audit item 12,
    -- F-X16-003). An order whose POS outcome is unknown sits in
    -- 'confirmation_required' until a person checks the POS. Until this rule it
    -- raised nothing: its only surface was the "Orders Requiring Verification"
    -- card, which nobody is paged about. The owner chose (2026-12-03) a WARNING
    -- once the order has waited 15 minutes; cancelled and delivered orders are
    -- excluded (nobody is waiting on either).
    --
    -- The clock is the order's first POS failure, the same column the
    -- verification card sorts by. Every path into this state stamps it
    -- (lazywait-sync sets it when it records confirmation_required if it was not
    -- already set; the reaper keeps it), so it is never later than the moment
    -- the order arrived here, and the warning therefore never comes late. It can
    -- come slightly early when an earlier failed attempt preceded the ambiguous
    -- one, by at most the POS send window. created_at is the fallback for a row
    -- that predates the column.
    --
    -- No payment filter: a cash order whose ticket may not exist is the same
    -- problem for the branch. An administrator's "Handled by hand" mark
    -- (admin_mark_pos_handled_manually) ends it, as for R1, R7, R12 and R13.
    if coalesce((v_rules->>'POS_CONFIRMATION_REQUIRED'), 'true') <> 'false' then
      v_evaluated := v_evaluated + 1;
      insert into _det select
        'POS_CONFIRMATION_REQUIRED:'||o.id, 'POS_CONFIRMATION_REQUIRED', 'warning', 'order',
        o.id, null, null, o.branch_id,
        jsonb_build_object('order_number', o.order_number, 'order_type', o.order_type,
          'payment_method', o.payment_method, 'order_status', o.status,
          'confirmation_reason', coalesce(o.pos_confirmation_reason, 'ambiguous_response'),
          'waiting_minutes',
            floor(extract(epoch from (now() - coalesce(o.first_pos_sync_failure_at, o.created_at)))/60)::bigint)
      from public.orders o
      where o.lazywait_sync_state = 'confirmation_required'
        and o.status not in ('cancelled', 'delivered')
        and coalesce(o.first_pos_sync_failure_at, o.created_at) < now() - interval '15 minutes'
        and o.sync_blocked_reason is distinct from 'handled_manually'
        and o.id <> all (v_excluded)
      on conflict do nothing;
    end if;

    -- PARKED-ORDER NOTE (20261210120000, audit item 12: F-X16-001,
    -- F-DELTA-03-004, F-DBM-12-002). Two parking reasons mean nobody has to act:
    --   order_progressed  the gate found the order already ready, out for
    --                     delivery or delivered, so the branch had it without
    --                     the POS. Until this file R1 and R12 reported such an
    --                     order as critical for ever, and nothing in the product
    --                     could end it.
    --   handled_manually  an administrator checked the order in the POS, or
    --                     fulfilled it by hand, and said so with a note
    --                     (admin_mark_pos_handled_manually, which also writes
    --                     admin_action_audit). It is excluded from R1, R7, R12,
    --                     R13 and R19, and can no longer be requeued.
    -- refund_started is NOT exempt: its refund rules carry the follow-up, and an
    -- administrator who has finished with one marks it handled.

    select count(*) into v_detected from _det;

    -- (a) Update existing ACTIVE incidents that re-detected this run.
    with upd as (
      update public.order_integrity_incidents i
         set last_detected_at = now(),
             occurrence_count = i.occurrence_count + 1,
             consecutive_detection_count = i.consecutive_detection_count + 1,
             consecutive_clean_count = 0,
             status = case when i.status = 'suppressed'
                            and (i.suppression_until is null or i.suppression_until <= now())
                           then 'open' else i.status end,
             -- 20261016120000: the severity is the detection's. For R1-R17 it is
             -- fixed by the rule code, so this changes nothing for them; R18
             -- rises from warning to critical as its refund ages, and the
             -- incident must say so, because order_integrity_health_summary
             -- counts unresolved incidents by severity.
             severity = d.severity,
             safe_details = d.safe_details,
             updated_at = now()
        from _det d
       where i.fingerprint = d.fingerprint and i.status <> 'resolved'
      returning i.id )
    select count(*) into v_updated from upd;

    -- (b) Open NEW incidents for detections without an active incident.
    with ins as (
      insert into public.order_integrity_incidents
        (fingerprint, rule_code, severity, entity_type, order_id, payment_record_id, session_id, branch_id, status, safe_details)
      select d.fingerprint, d.rule_code, d.severity, d.entity_type, d.order_id, d.payment_record_id, d.session_id, d.branch_id, 'open', d.safe_details
        from _det d
       where not exists (select 1 from public.order_integrity_incidents i
                          where i.fingerprint = d.fingerprint and i.status <> 'resolved')
      returning id )
    select count(*) into v_opened from ins;

    -- (c) Clean/resolve ACTIVE incidents NOT detected this run (enabled rules
    --     only). Resolve ONLY after two consecutive clean scans.
    with cleaned as (
      update public.order_integrity_incidents i
         set consecutive_clean_count = i.consecutive_clean_count + 1,
             consecutive_detection_count = 0,
             status = case when i.consecutive_clean_count + 1 >= 2 then 'resolved' else i.status end,
             resolved_at = case when i.consecutive_clean_count + 1 >= 2 then now() else i.resolved_at end,
             resolution_reason = case when i.consecutive_clean_count + 1 >= 2
                                      then 'auto_two_consecutive_clean_scans' else i.resolution_reason end,
             updated_at = now()
       where i.status <> 'resolved'
         and not exists (select 1 from _det d where d.fingerprint = i.fingerprint)
         and coalesce((v_rules->>i.rule_code), 'true') <> 'false'
      returning i.id, (i.status = 'resolved') as just_resolved ),
    r as ( insert into _resolved (id) select id from cleaned where just_resolved returning id )
    select count(*) into v_resolved from r;

    -- (d) Alert eligibility -> outbox (POPULATED ONLY; never dispatched in v1).
    --     'opened' once per incident (until it resolves), for non-suppressed
    --     active incidents: critical after >=2 consecutive detections; warning
    --     after persisting >=15 minutes. Dedup: not exists any opened row for
    --     the incident (cooldown for the incident's lifetime).
    insert into public.order_integrity_alert_outbox (incident_id, alert_type, severity, payload_safe)
    select i.id, 'opened', i.severity,
           jsonb_build_object('rule_code', i.rule_code, 'fingerprint', i.fingerprint,
             'severity', i.severity, 'first_detected_at', i.first_detected_at,
             -- strip admin-entered free text (ack_note): it is potential PII and is
             -- already redacted from non-admin staff, so it must never enter the
             -- (future-dispatchable) alert outbox.
             'occurrence_count', i.occurrence_count, 'safe_details', (i.safe_details - 'ack_note'))
      from public.order_integrity_incidents i
     where i.status in ('open','acknowledged')
       and (i.suppression_until is null or i.suppression_until <= now())
       and (
         (i.severity = 'critical' and i.consecutive_detection_count >= 2)
         or (i.severity = 'warning' and now() - i.first_detected_at >= interval '15 minutes')
       )
       and not exists (select 1 from public.order_integrity_alert_outbox a
                        where a.incident_id = i.id and a.alert_type = 'opened')
    on conflict do nothing;

    --     'escalated' (20261016120000) once, when an incident whose 'opened'
    --     alert was written at warning has turned critical. R18 is the only rule
    --     whose severity rises (see (a)).
    insert into public.order_integrity_alert_outbox (incident_id, alert_type, severity, payload_safe)
    select i.id, 'escalated', i.severity,
           jsonb_build_object('rule_code', i.rule_code, 'fingerprint', i.fingerprint,
             'severity', i.severity, 'first_detected_at', i.first_detected_at,
             'occurrence_count', i.occurrence_count, 'safe_details', (i.safe_details - 'ack_note'))
      from public.order_integrity_incidents i
     where i.status in ('open','acknowledged')
       and (i.suppression_until is null or i.suppression_until <= now())
       and i.severity = 'critical'
       and exists (select 1 from public.order_integrity_alert_outbox a
                    where a.incident_id = i.id and a.alert_type = 'opened' and a.severity = 'warning')
       and not exists (select 1 from public.order_integrity_alert_outbox a
                        where a.incident_id = i.id and a.alert_type = 'escalated')
    on conflict do nothing;

    --     'recovery' when a previously alert-eligible incident resolves THIS run
    --     (identified by id via _resolved, not a timestamp compare).
    insert into public.order_integrity_alert_outbox (incident_id, alert_type, severity, payload_safe)
    select i.id, 'recovery', i.severity,
           jsonb_build_object('rule_code', i.rule_code, 'fingerprint', i.fingerprint,
             'resolved_at', i.resolved_at, 'resolution_reason', i.resolution_reason)
      from public.order_integrity_incidents i
      join _resolved rr on rr.id = i.id
     where exists (select 1 from public.order_integrity_alert_outbox a
                    where a.incident_id = i.id and a.alert_type in ('opened','escalated'))
       and not exists (select 1 from public.order_integrity_alert_outbox a
                    where a.incident_id = i.id and a.alert_type = 'recovery')
    on conflict do nothing;

    -- Success.
    update public.order_integrity_runs
       set status='success', completed_at=now(),
           rules_evaluated=v_evaluated, incidents_detected=v_detected,
           incidents_opened=v_opened, incidents_updated=v_updated, incidents_resolved=v_resolved,
           duration_ms = floor(extract(epoch from (clock_timestamp() - v_start)) * 1000)::int
     where id = v_run_id;
    return v_run_id;

  exception when others then
    -- Fail-closed: mark the run failed with a SQLSTATE-only safe code and a
    -- stage-scoped (never PII-bearing) message. The inner block's changes
    -- (incident upserts/resolutions) roll back to the implicit savepoint, so NO
    -- incident is resolved on a failed run. A config-stage failure surfaces as a
    -- configuration error (safe_error_code = SQLSTATE, never 'overlap_skipped'),
    -- which the health summary classifies as configuration_error.
    update public.order_integrity_runs
       set status='failed', completed_at=now(),
           safe_error_code = sqlstate,
           safe_error_message = left(
             case when v_stage = 'config' then 'watchdog configuration invalid'
                  else 'watchdog rule evaluation failed' end, 200),
           duration_ms = floor(extract(epoch from (clock_timestamp() - v_start)) * 1000)::int
     where id = v_run_id;
    return v_run_id;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 2. order_integrity_health_summary: the stranded count
-- ---------------------------------------------------------------------------
-- Same signature, same ACL (service_role only).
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

comment on function public.order_integrity_health_summary() is
  'Service-role-only aggregate health for the order-integrity watchdog. Any non-cancelled blocked/dead-letter Lazywait order is a failing condition unless its block reason is delivery_schema_unconfirmed, order_progressed or handled_manually, or it is in excluded_order_ids (20261210120000). Returns aggregate stranded counts/oldest timestamp only; no customer PII, secrets or raw provider payloads.';

-- ---------------------------------------------------------------------------
-- 3. lazywait_requeue_eligibility: a handled order is never requeued
-- ---------------------------------------------------------------------------
create or replace function public.lazywait_requeue_eligibility(
  p_state text,
  p_ref text,
  p_deadline_at timestamptz,
  p_attempt_count integer,
  p_marker_at timestamptz,
  p_order_type text,
  p_blocked_reason text default null
)
returns text
language sql
stable
set search_path = public
as $$
  select case
    -- Retired gate: these rows predate delivery sync and were never attempted.
    when p_blocked_reason = 'delivery_schema_unconfirmed' then 'not_retryable'
    -- 20261210120000: an administrator marked it handled by hand; a resend
    -- would put a second ticket in the kitchen.
    when p_blocked_reason = 'handled_manually' then 'not_retryable'
    when public.lazywait_pos_ref_is_usable(p_ref) then 'already_synced'
    when p_ref is not null then 'ref_present_unverified'
    when p_state = 'synced' then 'ref_present_unverified'
    when p_state = 'confirmation_required' then 'confirmation_required'
    when p_marker_at is not null then 'may_have_sent'
    when p_state not in ('failed','blocked','dead_letter','skipped') then 'not_retryable'
    when coalesce(p_attempt_count, 0) >= 5 then 'attempt_limit_reached'
    when p_deadline_at is not null and now() >= p_deadline_at then 'deadline_expired'
    else 'requeued'
  end;
$$;

-- ---------------------------------------------------------------------------
-- 4. admin_mark_pos_handled_manually
-- ---------------------------------------------------------------------------
create or replace function public.admin_mark_pos_handled_manually(p_order_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_note  text := btrim(coalesce(p_note, ''));
  v_actor uuid := auth.uid();
  v_role  text;
begin
  if not public.is_admin() then
    raise exception 'Only admins may mark an order handled by hand' using errcode = '42501';
  end if;
  if char_length(v_note) < 3 or char_length(v_note) > 500 then
    raise exception 'note_required: Say what was done, in 3 to 500 characters.' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found: Order not found' using errcode = 'P0002';
  end if;

  if v_order.sync_blocked_reason = 'handled_manually' then
    return jsonb_build_object('outcome', 'already_handled', 'order_id', v_order.id);
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'order_cancelled: A cancelled order raises no alert, so there is nothing to mark.'
      using errcode = 'P0001';
  end if;
  if v_order.lazywait_sync_state is null
     or v_order.lazywait_sync_state not in ('blocked', 'dead_letter', 'confirmation_required') then
    raise exception 'not_stuck: Only an order that is blocked, gave up, or awaits POS verification can be marked handled.'
      using errcode = 'P0001';
  end if;
  if v_order.sync_blocked_reason = 'delivery_schema_unconfirmed' then
    raise exception 'not_applicable: This order was never meant to reach the POS.'
      using errcode = 'P0001';
  end if;
  -- While the customer can still press Resend, marking it would leave a second
  -- ticket one tap away. Moving the order forward closes that door first.
  if v_order.lazywait_sync_state <> 'confirmation_required'
     and v_order.status = 'received'
     and coalesce(v_order.refund_state, 'none') = 'none' then
    raise exception 'still_resendable: The customer can still resend this order. Move it to Preparing or later first, so it cannot reach the kitchen twice.'
      using errcode = 'P0001';
  end if;

  update public.orders
     set sync_blocked_reason = 'handled_manually',
         updated_at          = now()
   where id = p_order_id;

  if v_actor is not null then
    select p.role::text into v_role from public.profiles p where p.id = v_actor;
  end if;
  -- The note is free text an administrator typed: it goes only to the
  -- admin-only audit table, never to the sync log or an incident.
  insert into public.admin_action_audit
    (actor, actor_role, action, target_table, target_id, changed_columns, detail)
  values
    (v_actor, v_role, 'pos_handled_manually', 'orders', p_order_id::text,
     array['sync_blocked_reason'],
     jsonb_build_object('order_number', v_order.order_number,
       'lazywait_sync_state', v_order.lazywait_sync_state,
       'previous_reason', v_order.sync_blocked_reason,
       'order_status', v_order.status,
       'note', v_note));
  insert into public.integration_sync_logs (provider, order_id, direction, status, request, error)
  values ('lazywait', p_order_id, 'push', 'skipped',
          jsonb_build_object('action', 'handled_manually'), 'handled_manually');

  return jsonb_build_object('outcome', 'handled', 'order_id', p_order_id);
end $$;

revoke all on function public.admin_mark_pos_handled_manually(uuid, text) from public, anon;
grant execute on function public.admin_mark_pos_handled_manually(uuid, text) to authenticated;

comment on function public.admin_mark_pos_handled_manually(uuid, text) is
  'Admin (is_admin: role and AAL2) marks a stuck order (blocked, dead_letter or confirmation_required) as handled by hand, with a 3-500 character note. Sets sync_blocked_reason = handled_manually, which ends its watchdog rules, its stranded count and any requeue; writes admin_action_audit (with the note) and integration_sync_logs (without). Refuses while the customer could still resend it (20261210120000).';

-- ---------------------------------------------------------------------------
-- 5. Verification
-- ---------------------------------------------------------------------------
do $$
declare
  v_n    integer;
  v_src  text;
  v_hash text;
begin
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('order_integrity_watchdog', 'order_integrity_health_summary',
                       'lazywait_requeue_eligibility', 'admin_mark_pos_handled_manually');
  if v_n <> 4 then
    raise exception 'VERIFY: expected exactly one of each of the four functions, found %', v_n;
  end if;

  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_watchdog') is distinct from '1f5b6b5113db0cb44e9085a15a99da96' then
    raise exception 'VERIFY: order_integrity_watchdog is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'order_integrity_health_summary') is distinct from '2c169398cb5b4dc7b9bda0d5b7a14764' then
    raise exception 'VERIFY: order_integrity_health_summary is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'lazywait_requeue_eligibility') is distinct from '426726c471ece532a8e03c3d26e1df08' then
    raise exception 'VERIFY: lazywait_requeue_eligibility is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'admin_mark_pos_handled_manually') is distinct from 'eca24a0e8bc3e1c4936aa87b903b3533' then
    raise exception 'VERIFY: admin_mark_pos_handled_manually is not the body this file defines';
  end if;

  select regexp_replace(p.prosrc, '--[^\n]*', '', 'g') into v_src
    from pg_proc p where p.oid = to_regprocedure('public.order_integrity_watchdog()');
  select count(distinct m[1]) into v_n from regexp_matches(v_src, 'v_rules->>''([A-Z_]+)''', 'g') m;
  if v_n <> 19 then
    raise exception 'VERIFY: the watchdog guards % rules, expected 19 (18 + R19)', v_n;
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

  -- Grants: both halves.
  if (select p.prosecdef from pg_proc p where p.oid = to_regprocedure('public.admin_mark_pos_handled_manually(uuid, text)')) is distinct from true
     or not coalesce((select 'search_path=public' = any (p.proconfig) from pg_proc p
                       where p.oid = to_regprocedure('public.admin_mark_pos_handled_manually(uuid, text)')), false) then
    raise exception 'VERIFY: admin_mark_pos_handled_manually is not SECURITY DEFINER with search_path pinned';
  end if;
  if has_function_privilege('anon', 'public.admin_mark_pos_handled_manually(uuid, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_mark_pos_handled_manually(uuid, text)', 'execute') then
    raise exception 'VERIFY: admin_mark_pos_handled_manually must be callable by authenticated and not by anon';
  end if;
  if has_function_privilege('anon', 'public.order_integrity_watchdog()', 'execute')
     or has_function_privilege('authenticated', 'public.order_integrity_watchdog()', 'execute')
     or has_function_privilege('anon', 'public.order_integrity_health_summary()', 'execute')
     or has_function_privilege('authenticated', 'public.order_integrity_health_summary()', 'execute')
     or not has_function_privilege('service_role', 'public.order_integrity_health_summary()', 'execute') then
    raise exception 'VERIFY: the watchdog or the health summary is reachable by a client role';
  end if;
  if has_function_privilege('anon', 'public.lazywait_requeue_eligibility(text, text, timestamptz, integer, timestamptz, text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.lazywait_requeue_eligibility(text, text, timestamptz, integer, timestamptz, text, text)', 'execute') then
    raise exception 'VERIFY: lazywait_requeue_eligibility grants changed';
  end if;

  -- The new reason is not retryable; the old ones answer as before.
  if public.lazywait_requeue_eligibility('dead_letter', null, null, 0, null, 'pickup', 'handled_manually') <> 'not_retryable'
     or public.lazywait_requeue_eligibility('dead_letter', null, null, 0, null, 'pickup', null) <> 'requeued'
     or public.lazywait_requeue_eligibility('blocked', null, null, 0, null, 'delivery', 'delivery_schema_unconfirmed') <> 'not_retryable' then
    raise exception 'VERIFY: lazywait_requeue_eligibility does not answer as designed';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Behaviour probe, rolled back
-- ---------------------------------------------------------------------------
-- Probe orders are inserted with replication role `replica`, so no order
-- trigger runs for them; everything the probe writes is undone by the final
-- raise, and that is proven afterwards rather than assumed. It holds the
-- watchdog's own advisory lock first, so a cron run cannot overlap it.
-- admin_mark_pos_handled_manually is called only to prove it refuses a caller
-- that is not an admin; its effect is set directly here and exercised end to
-- end, as an administrator, in supabase/tests/parked_order_exits_test.sql.
do $probe$
declare
  c_tag    constant text := 'zzprobe-20261210120000';
  v_branch uuid := gen_random_uuid();
  v_prog   uuid := gen_random_uuid();   -- paid, order_progressed: no R1
  v_progc  uuid := gen_random_uuid();   -- cash, order_progressed: no R12
  v_ctl    uuid := gen_random_uuid();   -- cash, missing mapping: R12 (control)
  v_cr20   uuid := gen_random_uuid();   -- confirmation_required 20 min: R19
  v_cr10   uuid := gen_random_uuid();   -- confirmation_required 10 min: nothing
  v_crdel  uuid := gen_random_uuid();   -- confirmation_required, delivered: nothing
  v_dl     uuid := gen_random_uuid();   -- cash dead letter, handled: no R13
  v_before integer;
  v_after  integer;
  v_run    bigint;
  v_status text;
  v_err    text;
  v_n      integer;
  v_inc    record;
begin
  v_before := (public.order_integrity_health_summary() ->> 'stranded_order_count')::integer;
  begin
    set local session_replication_role = replica;
    insert into public.branches (id, name_en, name_ar) values (v_branch, c_tag, c_tag);
    insert into public.orders (id, order_number, branch_id, order_type, subtotal, total,
                               payment_method, payment_status, paid_at, status,
                               lazywait_sync_state, sync_blocked_reason, created_at,
                               first_pos_sync_failure_at)
    values
      (v_prog,  'ZZPROBE-PX-1', v_branch, 'pickup', 10, 10, 'online', 'paid', now() - interval '1 hour', 'delivered',
       'blocked', 'order_progressed', now() - interval '1 hour', null),
      (v_progc, 'ZZPROBE-PX-2', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'ready',
       'blocked', 'order_progressed', now() - interval '1 hour', null),
      (v_ctl,   'ZZPROBE-PX-3', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'received',
       'blocked', 'missing_branch_mapping', now() - interval '1 hour', null),
      (v_cr20,  'ZZPROBE-PX-4', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'received',
       'confirmation_required', null, now() - interval '1 hour', now() - interval '20 minutes'),
      (v_cr10,  'ZZPROBE-PX-5', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'received',
       'confirmation_required', null, now() - interval '1 hour', now() - interval '10 minutes'),
      (v_crdel, 'ZZPROBE-PX-6', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'delivered',
       'confirmation_required', null, now() - interval '1 hour', now() - interval '1 hour'),
      (v_dl,    'ZZPROBE-PX-7', v_branch, 'pickup', 10, 10, 'cash', 'pending', null, 'preparing',
       'dead_letter', 'handled_manually', now() - interval '1 hour', now() - interval '1 hour');
    set local session_replication_role = origin;

    -- The stranded count: only the control is new. order_progressed and
    -- handled_manually need nobody.
    v_after := (public.order_integrity_health_summary() ->> 'stranded_order_count')::integer;
    if v_after is distinct from v_before + 1 then
      raise exception 'VERIFY: the stranded count moved from % to %, expected +1 (the control only)', v_before, v_after;
    end if;
    -- An excluded order is not stranded either.
    update public.order_integrity_config
       set value = value || jsonb_build_array(jsonb_build_object('order_id', v_ctl, 'until', now() + interval '1 day'))
     where key = 'excluded_order_ids';
    v_after := (public.order_integrity_health_summary() ->> 'stranded_order_count')::integer;
    if v_after is distinct from v_before then
      raise exception 'VERIFY: an order in excluded_order_ids still counts as stranded (% vs %)', v_after, v_before;
    end if;
    update public.order_integrity_config
       set value = (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(value) e
                     where e->>'order_id' is distinct from v_ctl::text)
     where key = 'excluded_order_ids';

    perform pg_advisory_xact_lock(748291035);
    v_run := public.order_integrity_watchdog();
    select r.status into v_status from public.order_integrity_runs r where r.id = v_run;
    if v_status is distinct from 'success' then
      raise exception 'VERIFY: the probe watchdog run did not succeed (%)', coalesce(v_status, 'NULL');
    end if;

    select count(*) into v_n from public.order_integrity_incidents
     where order_id in (v_prog, v_progc, v_cr10, v_crdel, v_dl);
    if v_n <> 0 then
      raise exception 'VERIFY: % incident(s) for an order that needs nobody', v_n;
    end if;
    if not exists (select 1 from public.order_integrity_incidents
                    where fingerprint = 'UNPAID_ORDER_NOT_SYNCED:' || v_ctl and severity = 'critical') then
      raise exception 'VERIFY: R12 no longer reports a blocked cash order (the control)';
    end if;
    select * into v_inc from public.order_integrity_incidents
     where fingerprint = 'POS_CONFIRMATION_REQUIRED:' || v_cr20;
    if v_inc.id is null or v_inc.severity <> 'warning' or v_inc.status <> 'open'
       or (v_inc.safe_details ->> 'waiting_minutes')::integer < 20 then
      raise exception 'VERIFY R19: an order awaiting verification for 20 minutes raised no warning';
    end if;

    -- Marking it handled ends R19 on the next run.
    update public.orders set sync_blocked_reason = 'handled_manually' where id = v_cr20;
    v_run := public.order_integrity_watchdog();
    if not exists (select 1 from public.order_integrity_incidents
                    where id = v_inc.id and consecutive_clean_count = 1) then
      raise exception 'VERIFY R19: a handled order was detected again';
    end if;

    -- The RPC refuses a caller that is not an administrator.
    begin
      perform public.admin_mark_pos_handled_manually(v_ctl, 'probe note');
      v_err := 'returned';
    exception when others then
      v_err := sqlstate;
    end;
    if v_err is distinct from '42501' then
      raise exception 'VERIFY: admin_mark_pos_handled_manually answered % to a non-admin caller', v_err;
    end if;

    raise exception 'ROLLBACK_PROBE';
  exception
    when others then
      if sqlerrm is distinct from 'ROLLBACK_PROBE' then raise; end if;
  end;

  if exists (select 1 from public.orders where order_number like 'ZZPROBE-PX-%')
     or exists (select 1 from public.branches where id = v_branch)
     or exists (select 1 from public.order_integrity_incidents
                 where order_id in (v_ctl, v_cr20))
     or exists (select 1 from public.order_integrity_config c, jsonb_array_elements(c.value) e
                 where c.key = 'excluded_order_ids' and e->>'order_id' = v_ctl::text) then
    raise exception 'VERIFY: a probe row survived the sub-transaction';
  end if;
end
$probe$;

-- ---------------------------------------------------------------------------
-- Rollback
-- ---------------------------------------------------------------------------
-- Re-apply the previous definitions from their own files:
--   order_integrity_watchdog          20261016120000 (its function block);
--   order_integrity_health_summary    20260810113000 (its function block,
--                                     grants and comment);
--   lazywait_requeue_eligibility      20260827120000 (its function block and
--                                     grants);
-- then:
--   drop function if exists public.admin_mark_pos_handled_manually(uuid, text);
-- Orders already marked handled_manually keep the reason. Under the old
-- functions it is an unknown reason: R1/R12/R7/R13 report them again and they
-- count as stranded, so clear it (`set sync_blocked_reason = null`) only after
-- deciding each one. R19 incidents stay as history and resolve after two scans.
