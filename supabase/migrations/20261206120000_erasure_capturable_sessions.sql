-- ============================================================================
-- 20261206120000_erasure_capturable_sessions
--
-- Audit F-DBM-04-003 (medium), the erasure half of item 10: account deletion
-- did not wait for an EXPIRED checkout session whose payment can still be
-- captured.
--
-- `finalize_checkout_session` accepts `expired` on purpose: an invoice can
-- outlive its 30-minute session, and a captured payment must never be refused.
-- But `account-delete-process` counted only `status = 'pending_payment'` as a
-- financial blocker, and `anonymize_account_data` deletes the customer's
-- sessions whatever their status. So an expired session with an open invoice
-- was erased, its payment record with it, and a capture that arrived afterwards
-- found no session: the customer was charged with no order and no record.
--
-- THE FIX. `account_capturable_checkout_sessions(user)` counts the customer's
-- sessions that are still `pending_payment` OR that
-- `checkout_session_may_still_capture` (20261021120000) says can still take
-- money: an open window, or an unsettled attempt within 24 hours of its invoice
-- closing. The processor blocks on that count instead of on `pending_payment`
-- alone. `pending_payment` is kept in the count even past its window, so this
-- can only block MORE than before, never less.
--
-- The same predicate already guards catalogue deletes (F-X03-001), so the two
-- "can money still arrive for this session" questions get one answer.
--
-- New function only; service_role only. No table, column, row or existing
-- function changed. Money path untouched. Needs a deploy of
-- account-delete-process, AFTER this is applied: a processor that calls the
-- function before it exists throws at the blocker stage and deletes nothing.
-- ============================================================================

create or replace function public.account_capturable_checkout_sessions(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::integer
    from public.checkout_sessions cs
   where cs.customer_id = p_user_id
     and (cs.status = 'pending_payment'
          or public.checkout_session_may_still_capture(cs));
$$;

revoke all on function public.account_capturable_checkout_sessions(uuid) from public, anon, authenticated;
grant execute on function public.account_capturable_checkout_sessions(uuid) to service_role;

comment on function public.account_capturable_checkout_sessions(uuid) is
  'F-DBM-04-003: checkout sessions that block account erasure: pending_payment, or any session checkout_session_may_still_capture says can still take money.';

-- ---------------------------------------------------------------------------
-- Self-verification
-- ---------------------------------------------------------------------------
do $$
declare v_src text;
begin
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname = 'account_capturable_checkout_sessions') <> 1 then
    raise exception 'account_capturable_checkout_sessions: expected exactly one overload';
  end if;
  if to_regprocedure('public.checkout_session_may_still_capture(public.checkout_sessions)') is null then
    raise exception 'checkout_session_may_still_capture(checkout_sessions) does not exist';
  end if;
  select prosrc into v_src from pg_proc where pronamespace = 'public'::regnamespace
     and proname = 'account_capturable_checkout_sessions';
  if position('checkout_session_may_still_capture(cs)' in v_src) = 0
     or position('cs.status = ''pending_payment''' in v_src) = 0 then
    raise exception 'account_capturable_checkout_sessions must count pending_payment OR may_still_capture';
  end if;
  if has_function_privilege('anon', 'public.account_capturable_checkout_sessions(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.account_capturable_checkout_sessions(uuid)', 'execute') then
    raise exception 'account_capturable_checkout_sessions must not be client-callable';
  end if;
  if not has_function_privilege('service_role', 'public.account_capturable_checkout_sessions(uuid)', 'execute') then
    raise exception 'service_role must be able to execute account_capturable_checkout_sessions';
  end if;
  -- Read-only call: an unknown user has nothing to block on.
  if public.account_capturable_checkout_sessions(gen_random_uuid()) <> 0 then
    raise exception 'account_capturable_checkout_sessions counted sessions for an unknown user';
  end if;
end $$;
