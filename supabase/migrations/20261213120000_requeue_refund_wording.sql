-- ============================================================================
-- The admin Retry says what is true of a refund (audit item 12, F-DELTA-03-003;
-- owner decision 2026-12-09: "keep refusing, fix the message").
--
-- THE DEFECT. requeue_lazywait_order refused every refund state with one
-- sentence: "This order's payment is being refunded or has been refunded
-- (refund failed). An order whose money is going back is never sent to the
-- branch." For a FAILED refund that is false: the automatic refund gave up,
-- and whether the customer's money went back is not confirmed.
--
-- THE DECISION. The refusal stays for every refund state, failed included. A
-- failed refund's outcome is often unknown (a worker lease that expired
-- mid-call, a refund Moyasar refused because one was already made by hand,
-- amounts that did not reconcile), and the customer's app already says a
-- refund is coming. If the branch makes the food anyway, staff record it with
-- "Handled by hand" (admin_mark_pos_handled_manually, 20261210120000).
--
-- THE CHANGE. requeue_lazywait_order, DERIVED from 20261022120000 by one
-- anchored substitution: the single refusal becomes three, by refund state.
--   failed      P0001 refund_failed: the refund failed (<failure code>), not
--               confirmed; check Moyasar and the "Refunds and payments needing
--               attention" card; not sent; Handled by hand if made anyway.
--   refunded    P0001 refund_in_progress: has been refunded to the customer.
--   pending /
--   processing  P0001 refund_in_progress: is being refunded (refund <state>).
-- Nothing else moves: same checks in the same order, same update, same
-- signature, so `create or replace` keeps the grants (asserted).
--
-- NOT CHANGED: the pre-send gate (begin_lazywait_create_attempt) still parks
-- any refund state as refund_started; the status guard's wording
-- (20261208120000) already distinguishes a failed refund; no money-path
-- function. NO DEPLOY IS IMPLIED; the console shows the server's message.
--
-- PRE-IMAGE (normalized md5 of prosrc, comments and whitespace removed; live =
-- repository, read 2026-12-09): requeue_lazywait_order 030ff5fae66108a3812ad0c204d9aea5.
-- The file refuses anything else and accepts its own post-image.
-- ============================================================================

do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'requeue_lazywait_order') <> 1 then
    raise exception 'PRECONDITION: expected exactly one requeue_lazywait_order';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'requeue_lazywait_order')
     not in ('030ff5fae66108a3812ad0c204d9aea5', '8565e5c96feaed91ecaabd7c57ce1fe5') then
    raise exception 'PRECONDITION: requeue_lazywait_order is not the expected pre-image';
  end if;
end $$;

drop table if exists pg_temp._m20261213_acl;
create temp table _m20261213_acl as
  select coalesce(p.proacl::text, '') as acl
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'requeue_lazywait_order';

create or replace function public.requeue_lazywait_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_elig  text;
begin
  if not public.is_admin() then
    raise exception 'Only admins may requeue Lazywait sync' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found: Order not found' using errcode = 'P0002';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'order_cancelled: This order was cancelled. A cancelled order is never sent to the branch.'
      using errcode = 'P0001';
  end if;

  v_elig := public.lazywait_requeue_eligibility(
    v_order.lazywait_sync_state, v_order.lazywait_ref, v_order.pos_sync_deadline_at,
    v_order.sync_attempt_count, v_order.pos_create_attempted_at, v_order.order_type::text,
    v_order.sync_blocked_reason);

  if v_elig <> 'requeued' then
    raise exception '%', v_elig || ': ' || case v_elig
      when 'deadline_expired'      then 'Automatic POS retry window has expired. Verify the order manually.'
      when 'confirmation_required' then 'Order needs manual verification; automatic retry is disabled.'
      when 'already_synced'        then 'Order already has a usable POS reference / is synced; never resend.'
      when 'ref_present_unverified' then 'An existing POS reference marker requires manual verification; automatic resend is disabled.'
      when 'may_have_sent'         then 'A Create Order request may already have been sent; verify manually before any resend.'
      when 'attempt_limit_reached' then 'Maximum POS retry attempts reached. Verify the order manually.'
      else                              'Order is not in a safe, retryable state.'
    end
    using errcode = 'P0001';
  end if;

  -- 20261213120000 (audit item 12, F-DELTA-03-003; owner decision 2026-12-09,
  -- "keep refusing, fix the message"): every refund state is still refused,
  -- and each refusal now says what is true of it. A FAILED refund is not money
  -- going back: the automatic refund gave up, and whether the customer was
  -- paid is not confirmed (a lease that expired mid-call, a refund Moyasar
  -- refused because one was already made by hand, amounts that did not
  -- reconcile). So it gets its own code and tells staff what to check.
  if coalesce(v_order.refund_state, 'none') <> 'none' then
    if v_order.refund_state = 'failed' then
      raise exception 'refund_failed: This order''s automatic refund failed (%), so it is not confirmed whether the customer''s money went back. Check the payment in Moyasar and the "Refunds and payments needing attention" card first. The order is not sent to the branch; if the branch makes it anyway, mark it Handled by hand.',
        coalesce(nullif(v_order.refund_failure_code, ''), 'no reason recorded')
        using errcode = 'P0001';
    elsif v_order.refund_state = 'refunded' then
      raise exception 'refund_in_progress: This order''s payment has been refunded to the customer. An order whose money went back is never sent to the branch.'
        using errcode = 'P0001';
    else
      raise exception 'refund_in_progress: This order''s payment is being refunded to the customer (refund %). An order whose money is going back is never sent to the branch.',
        v_order.refund_state
        using errcode = 'P0001';
    end if;
  end if;

  if v_order.status <> 'received' then
    raise exception 'order_in_progress: This order is already %. The branch is handling it, so it is not sent to the POS again.',
      replace(v_order.status::text, '_', ' ')
      using errcode = 'P0001';
  end if;

  update public.orders set
    lazywait_sync_state  = 'pending',
    sync_next_attempt_at = now(),
    sync_last_error      = null,
    sync_blocked_reason  = null,
    sync_status          = 'not_synced'::public.sync_status,
    updated_at           = now()
  where id = p_order_id
  returning * into v_order;

  return v_order;
end $$;

comment on function public.requeue_lazywait_order(uuid) is
  'Admin Retry for a Lazywait POS sync. is_admin() only. Refuses a cancelled order with P0001 order_cancelled (since 20261015120000), every order lazywait_requeue_eligibility does not answer requeued (20260721120000, 20260827120000), and, since 20261022120000, an order with any refund lifecycle or whose status has left received (order_in_progress); otherwise re-queues it as pending. Since 20261213120000 the refund refusal is worded by state: refund_failed for a failed refund (outcome not confirmed), refund_in_progress for pending, processing and refunded.';

-- ---------------------------------------------------------------------------
-- Verification (reads only; the function needs an administrator, so its
-- behaviour is proven by the paired suite)
-- ---------------------------------------------------------------------------
do $$
declare
  v_src  text;
  v_hash text;
  v_code text;
begin
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'requeue_lazywait_order') is distinct from '8565e5c96feaed91ecaabd7c57ce1fe5' then
    raise exception 'VERIFY: requeue_lazywait_order is not the expected post-image';
  end if;

  if (select coalesce(p.proacl::text, '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'requeue_lazywait_order')
     is distinct from (select acl from _m20261213_acl) then
    raise exception 'VERIFY: requeue_lazywait_order''s grants changed';
  end if;
  if has_function_privilege('anon', 'public.requeue_lazywait_order(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.requeue_lazywait_order(uuid)', 'execute') then
    raise exception 'VERIFY: requeue_lazywait_order must be callable by authenticated and not by anon';
  end if;

  -- The three refusals, comment-stripped so a comment cannot satisfy them, all
  -- before the update that re-queues.
  select regexp_replace(p.prosrc, '--[^\n]*', '', 'g') into v_src
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'requeue_lazywait_order';
  if position('''refund_failed: This order''''s automatic refund failed (%)' in v_src) = 0
     or position('has been refunded to the customer.' in v_src) = 0
     or position('is being refunded to the customer (refund %)' in v_src) = 0
     or position('being refunded or has been refunded' in v_src) <> 0 then
    raise exception 'VERIFY: the refund refusal is not worded by state';
  end if;
  -- The branches themselves, not only their sentences: a failed refund has its
  -- own branch, refunded its own, an empty failure code is caught, and the
  -- failed refusal names what to check and what to do.
  if position('if v_order.refund_state = ''failed'' then' in v_src) = 0
     or position('elsif v_order.refund_state = ''refunded'' then' in v_src) = 0
     or position('coalesce(nullif(v_order.refund_failure_code, ''''), ''no reason recorded'')' in v_src) = 0
     or position('Check the payment in Moyasar and the "Refunds and payments needing attention" card first.' in v_src) = 0
     or position('mark it Handled by hand.' in v_src) = 0 then
    raise exception 'VERIFY: the refund refusal''s branches are not as written';
  end if;
  if position('refund_failed: ' in v_src) > position('update public.orders set' in v_src)
     or position('if coalesce(v_order.refund_state, ''none'') <> ''none'' then' in v_src) = 0 then
    raise exception 'VERIFY: the refund refusal is not ahead of the update';
  end if;

  -- The gate still answers before anything else.
  v_code := 'none';
  begin
    perform public.requeue_lazywait_order(gen_random_uuid());
  exception when others then
    v_code := sqlstate;
  end;
  if v_code is distinct from '42501' then
    raise exception 'VERIFY: requeue_lazywait_order without an administrator answered % instead of 42501', v_code;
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
end $$;

drop table pg_temp._m20261213_acl;

-- ---------------------------------------------------------------------------
-- Rollback
-- ---------------------------------------------------------------------------
-- Re-apply requeue_lazywait_order's block from 20261022120000 (function,
-- grants and comment). Only the refusal wording returns to what it was.
