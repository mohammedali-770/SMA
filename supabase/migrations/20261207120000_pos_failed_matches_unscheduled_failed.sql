-- ============================================================================
-- A POS send that provably never reached the branch tells the customer so
-- (audit item 6, F-DELTA-09-001; relates to F-X09-003).
--
-- THE DEFECT. Since 20260813143000 a `failed` order is manual-resend only:
-- `normalize_known_pos_failure_for_manual_resend` clears `sync_next_attempt_at`
-- on every transition to `failed`, and `normalize_manual_pos_sync_notification`
-- rewrites the worker's `pos_retrying` event for such an order to `pos_failed`
-- ("We could not send your order to the restaurant... Our team will follow
-- up."). But `pos_sync_status_matches` accepted `pos_failed` only for
-- `blocked` and `dead_letter`. So the claim marked that event `superseded` and
-- sent nothing, and when the deadline sweep later dead-lettered the order its
-- own `pos_failed` insert hit the per-order unique index and was dropped. The
-- customer was never told.
--
-- It became reachable through the most ordinary POS outage when lazywait-sync
-- began classifying a connection that provably never opened (DNS, refused,
-- TLS) as `safe_retry` (`connect_failed`), which records `failed` with
-- `pos_retrying`. Before that, the same failure went to
-- `confirmation_required` and was told "Verifying your order".
--
-- THE FIX. `pos_failed` also matches a `failed` order with NO automatic
-- schedule and NO usable POS reference: exactly the state the manual-resend
-- design leaves a proven, unsent order in, and the state the event was
-- rewritten for. Nothing else changes:
--   * a `failed` order WITH a schedule still matches only `pos_retrying`;
--   * a `failed` order carrying a usable reference matches neither;
--   * `blocked` and `dead_letter` still match `pos_failed`;
--   * every other status is unchanged.
-- The signature, `language sql stable`, `search_path` and grants are
-- unchanged, so every caller (`claim_pos_sync_notification` and its sibling,
-- 20260721120000) binds to the new body without a deploy.
--
-- PRE-IMAGE. Production stores this body without its comments, so the body is
-- compared after removing comments and whitespace (normalized md5
-- d7de100ccc5f8b57bb8c3b17ea02b822, read live and on the chain 2026-12-03).
-- The file refuses to apply over anything else, and accepts its own
-- post-image, so it can be applied again.
--
-- Money path untouched. No table, column, row or grant changes.
-- ============================================================================

do $$
declare
  v_n    integer;
  v_norm text;
begin
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'pos_sync_status_matches';
  if v_n <> 1 then
    raise exception 'PRECONDITION: expected one pos_sync_status_matches, found %', v_n;
  end if;
  select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g')) into v_norm
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'pos_sync_status_matches';
  if v_norm not in ('d7de100ccc5f8b57bb8c3b17ea02b822', '7e0b843318b98f4d6e97638da2dd86ac') then
    raise exception 'PRECONDITION: pos_sync_status_matches is not the expected pre-image (normalized md5 %)', v_norm;
  end if;
end $$;

create or replace function public.pos_sync_status_matches(
  p_status          text,
  p_state           text,
  p_ref             text,
  p_next_attempt_at timestamptz,
  p_deadline_at     timestamptz
)
returns boolean
language sql
stable
set search_path = public
as $$
  select case p_status
    when 'pos_confirmed' then
      -- Customer confirmation requires 'synced' AND a USABLE ref (the canonical
      -- helper trims JS .trim() whitespace incl. Unicode/BOM). A whitespace-only
      -- or otherwise-blank ref is NOT proof of confirmation.
      p_state = 'synced' and public.lazywait_pos_ref_is_usable(p_ref)
    when 'pos_confirmation_required' then
      p_state = 'confirmation_required'
    when 'pos_retrying' then
      p_state = 'failed'
      and p_next_attempt_at is not null and p_next_attempt_at > now()
      and (p_deadline_at is null or now() < p_deadline_at)
    when 'pos_failed' then
      p_state in ('blocked','dead_letter')
      -- A proven, unsent order parked for a manual resend (20260813143000):
      -- no automatic schedule and no usable POS reference (F-DELTA-09-001).
      or (p_state = 'failed' and p_next_attempt_at is null
          and not public.lazywait_pos_ref_is_usable(p_ref))
    else false
  end;
$$;

revoke all on function public.pos_sync_status_matches(text, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.pos_sync_status_matches(text, text, text, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Self-verification: the post-image, the grants, and the whole truth table.
-- ---------------------------------------------------------------------------
do $$
declare
  v_norm   text;
  v_future timestamptz := now() + interval '5 minutes';
  v_past   timestamptz := now() - interval '5 minutes';
  f        regprocedure := 'public.pos_sync_status_matches(text, text, text, timestamptz, timestamptz)';
begin
  select md5(regexp_replace(regexp_replace(prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g')) into v_norm
    from pg_proc where oid = f;
  if v_norm <> '7e0b843318b98f4d6e97638da2dd86ac' then
    raise exception 'VERIFY: unexpected post-image (normalized md5 %)', v_norm;
  end if;

  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')
     or not has_function_privilege('service_role', f, 'execute') then
    raise exception 'VERIFY: grants moved';
  end if;

  -- The fix.
  if not public.pos_sync_status_matches('pos_failed', 'failed', null, null, null) then
    raise exception 'VERIFY: pos_failed must match an unscheduled failed order with no ref';
  end if;
  if not public.pos_sync_status_matches('pos_failed', 'failed', '   ', null, v_past) then
    raise exception 'VERIFY: a blank ref is not a ref; pos_failed must still match';
  end if;
  -- What it must not widen.
  if public.pos_sync_status_matches('pos_failed', 'failed', null, v_future, null) then
    raise exception 'VERIFY: a scheduled failed order must not match pos_failed';
  end if;
  if public.pos_sync_status_matches('pos_failed', 'failed', 'LW-123', null, null) then
    raise exception 'VERIFY: a failed order with a usable ref must not match pos_failed';
  end if;
  if public.pos_sync_status_matches('pos_failed', 'pending', null, null, null)
     or public.pos_sync_status_matches('pos_failed', 'syncing', null, null, null)
     or public.pos_sync_status_matches('pos_failed', 'confirmation_required', null, null, null)
     or public.pos_sync_status_matches('pos_failed', 'synced', 'LW-1', null, null) then
    raise exception 'VERIFY: pos_failed matched a state it must not';
  end if;
  -- Unchanged.
  if not public.pos_sync_status_matches('pos_failed', 'blocked', null, null, null)
     or not public.pos_sync_status_matches('pos_failed', 'dead_letter', 'LW-9', null, null) then
    raise exception 'VERIFY: pos_failed no longer matches blocked or dead_letter';
  end if;
  if not public.pos_sync_status_matches('pos_retrying', 'failed', null, v_future, null)
     or public.pos_sync_status_matches('pos_retrying', 'failed', null, null, null)
     or public.pos_sync_status_matches('pos_retrying', 'failed', null, v_future, v_past) then
    raise exception 'VERIFY: pos_retrying changed';
  end if;
  if not public.pos_sync_status_matches('pos_confirmed', 'synced', 'LW-1', null, null)
     or public.pos_sync_status_matches('pos_confirmed', 'synced', '  ', null, null)
     or not public.pos_sync_status_matches('pos_confirmation_required', 'confirmation_required', null, null, null)
     or public.pos_sync_status_matches('received', 'failed', null, null, null) then
    raise exception 'VERIFY: an unchanged status changed';
  end if;
end $$;
