-- ===========================================================================
-- A captured payment holds its checkout key until it is finalized, not only
-- until its attempt window closes
-- (audit finding F-DELTA-04-001, medium, read 2026-11-24 at the 6220ee3 tip)
-- ===========================================================================
--
-- THE DEFECT. begin_checkout_session finds the session a retry belongs to. Since
-- 20261024120000 it also finds an EXPIRED session, but only while that session
-- still has an attempt that can be paid: 'authorized', or 'initiated' with its
-- own window (coalesce(expires_at, created_at + 60 minutes)) not yet over.
--
-- moyasarVerify.ts stamps the Moyasar payment id into payment_records.provider_ref
-- BEFORE it calls finalize_checkout_session, and answers 'pending' with reason
-- finalize_unknown when finalize times out or errors, so Moyasar redelivers.
-- Such a row is 'initiated' and carries a provider_ref: Moyasar has CAPTURED the
-- money, and nothing has turned it into an order yet. Once that attempt's window
-- passes, the lookup no longer sees the session, so the SAME key with the SAME
-- inputs opens a second session and a second invoice. If the customer pays it,
-- finalize_checkout_session (null idempotency key into insert_order_from_snapshot)
-- turns each payment into an order: one cart, two charges, two kitchen tickets.
-- Reproduced on the local chain by the audit: 'sessions for key = 2', then
-- 'orders created for the one cart/key = 2, payments paid = 2'.
--
-- THE FIX. The 'initiated' arm of the lookup is also true when the attempt carries
-- a provider_ref. That is one added disjunct in one statement, and it is the rule
-- loyalty_points_reserved (20261019120000, `or pr.provider_ref is not null`)
-- already applies to the same row. A captured, unfinalised payment now holds the
-- key until finalize runs, so:
--   * the same inputs are refused with 'checkout_session_mismatch: payment_open'
--     (an expired session is never handed back: begin_session_attempt refuses it
--     as not payable) instead of opening a second invoice;
--   * different inputs hit the existing payment_open refusal as well;
--   * once finalize consumes the session, order_id is set and the retry returns
--     that consumed session exactly as it always did.
-- The sentence already maps to the shipped customer text, so every installed
-- build says the right thing and no app change is needed.
--
-- WHY NOT ONE SHARED PREDICATE. The audit suggests sharing the rule between this
-- lookup, loyalty_points_reserved and checkout_session_may_still_capture. The
-- three ask different questions (a retry's key, held points, a catalogue delete
-- with a 24-hour grace), and redefining the other two to share a helper would move
-- two more functions on the money path's edge for no behavioural gain. The drift
-- risk the audit names is closed by a test instead: the paired suite asserts that
-- loyalty_points_reserved and this lookup agree on the same captured row.
--
-- WHAT THIS DOES NOT CHANGE
--   * place_order, compute_order_snapshot, insert_order_from_snapshot,
--     finalize_checkout_session, begin_session_attempt, place_customer_order,
--     checkout_input_fingerprint, checkout_session_may_still_capture and
--     loyalty_points_reserved are asserted unmoved against pre-images read at the
--     top of this file. The money-path pair is untouched.
--   * A failed or lapsed attempt that carries NO payment still holds nothing, and
--     a 'failed' attempt with a provider_ref (a recorded duplicate, a declined
--     charge) still holds nothing: only 'initiated' + provider_ref is a captured,
--     unfinalised payment.
--   * No row is written, no grant moves, no Edge Function or app changes.
--
-- A RESIDUAL, STATED RATHER THAN BURIED. A captured payment that is never
-- finalized keeps its cart key blocked: the customer sees the existing "an earlier
-- payment is open" message on every retry of that cart. That is the safe side
-- (they have paid; a second charge would be the harm) and the ways out already
-- exist: Moyasar redelivering the webhook, the app's payment-verify resolve-first
-- step, and the console's re-verify. What does NOT exist is a job that finalizes a
-- stuck captured payment on its own (audit H03), which is a separate piece of work.
--
-- PRE-IMAGES (md5 of pg_get_functiondef, read on the local chain at
-- 20261124130000 and recorded for 20261024120000 in docs/MIGRATIONS.md ledger row
-- 129 as the live post-apply values; the live read is part of the apply steps and
-- must match before this file is sent):
--
--   begin_checkout_session      6bbcfb658a8573c9bc59e4258738f412   (md5(prosrc) ea2b09b6ae8596608b1361171615819b)
--   place_order (unmoved)       7078c7ddc36eb5eb0f7b0fc86b26dc8d
--   compute_order_snapshot      22e2d42935459e7bf93abb2941b56325   (unmoved)
--   insert_order_from_snapshot  da9e57fe5da7ed0d5fc9895a4fb118de   (unmoved)
--
-- POST-IMAGE, what this file stores (md5(pg_get_functiondef)). THIS ONE HASH
-- CHANGES; THE MONEY-PATH PAIR DOES NOT:
--
--   begin_checkout_session      f8634751d50d84219efe690287f21413
--
-- FIDELITY, asserted by the closing block rather than claimed: the new body, with
-- this file's one statement edit reversed and with comments and whitespace
-- normalised, hashes to the pre-image's normalised md5
-- (517105236ae4b4983eaf468a784855b7). Every statement that is not the listed edit
-- is byte-identical to what ran before.
--
-- Apply by version, never as "the outstanding migrations": name this file's
-- target explicitly (CLAUDE.md section 8). Moyasar is live; nothing here touches it.

-- ---------------------------------------------------------------------------
-- 0. Preconditions and pre-images
-- ---------------------------------------------------------------------------
create or replace function pg_temp.sma_nrm(t text) returns text language sql immutable as $f$
  select btrim(regexp_replace(regexp_replace(t, '--[^\n]*', '', 'g'), '\s+', ' ', 'g'));
$f$;

do $pre$
declare
  v_n   integer;
  v_raw text;
  v_pre jsonb;
begin
  -- Cardinality first: every read below takes ONE body.
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'begin_checkout_session';
  if v_n <> 1 then raise exception 'PRECONDITION: expected 1 begin_checkout_session, found %', v_n; end if;

  -- 20261024120000 must be in place: its body is what this file edits.
  select p.prosrc into v_raw from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'begin_checkout_session';
  if md5(v_raw) is distinct from 'ea2b09b6ae8596608b1361171615819b'
     and position('pr.provider_ref is not null' in v_raw) = 0 then
    raise exception 'PRECONDITION: begin_checkout_session is neither the 20261024120000 body nor this file''s (md5 %)', md5(v_raw);
  end if;

  -- The functions this file must NOT move, read before anything else runs. A
  -- session setting rather than a temporary table, so it survives whether or not
  -- the file runs inside one transaction.
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                       'finalize_checkout_session', 'begin_session_attempt',
                       'checkout_session_may_still_capture', 'loyalty_points_reserved',
                       'place_customer_order', 'checkout_input_fingerprint');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 9 then raise exception 'PRECONDITION: expected 9 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261201120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. begin_checkout_session: a captured, unfinalised attempt holds the key
-- ---------------------------------------------------------------------------
create or replace function public.begin_checkout_session(
  p_branch_id       uuid,
  p_order_type      public.order_type,
  p_items           jsonb,
  p_address_id      uuid    default null,
  p_coupon_code     text    default null,
  p_notes           text    default null,
  p_loyalty_points  integer default 0,
  p_idempotency_key uuid    default null
)
returns public.checkout_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer uuid := auth.uid();
  v_settings public.app_settings;
  v_snapshot jsonb;
  v_session  public.checkout_sessions;
  v_existing public.checkout_sessions;
  v_order    public.orders;
  v_fingerprint text;
begin
  if v_customer is null then
    raise exception 'Authentication is required to place an order' using errcode = '28000';
  end if;

  -- Every input this call prices from, hashed by the ONE function the cash path
  -- also uses (checkout_input_fingerprint, above), so the two cannot drift. The
  -- value is byte-for-byte what the inline expression of 20261020120000 produced.
  v_fingerprint := public.checkout_input_fingerprint(
    p_branch_id, p_order_type, p_items, p_address_id, p_coupon_code, p_notes, p_loyalty_points);

  -- Expire this customer's stale sessions FIRST: frees the partial unique index
  -- (customer_id, idempotency_key) WHERE status='pending_payment', which would
  -- otherwise raise on a retried Confirm after the 30-minute window.
  update public.checkout_sessions
     set status = 'expired'
   where customer_id = v_customer and status = 'pending_payment' and expires_at <= now();

  -- Refused before the lookup, so a session for this key cannot answer for a
  -- branch that does not exist. Same sentence as compute_order_snapshot.
  if p_branch_id is null or not exists (select 1 from public.branches where id = p_branch_id) then
    raise exception 'The selected branch is not available' using errcode = 'P0001';
  end if;

  if p_idempotency_key is not null then
    -- Two kinds of session are reusable, and until now only the first was found.
    --
    --   * still live      - pending_payment and inside its window, the ordinary
    --                       "customer tapped Confirm twice" case;
    --   * already settled - order_id is not null. A zero-total session is
    --                       created, consumed and given its order inside a
    --                       SINGLE call, so by the time a retry arrives it is no
    --                       longer 'pending_payment' and the old lookup missed
    --                       it entirely - falling through to create a SECOND
    --                       session and a SECOND free order. Matching on
    --                       order_id rather than on a status list also covers a
    --                       session consumed by finalize_checkout_session.
    --
    --   * expired but still payable (F-D1-003) - the session window is 30
    --                       minutes, but an attempt opened inside it lives for
    --                       up to 60 more, bounded by the attempt and not by the
    --                       session (payment-initiate, invoiceExpiryForAttempt),
    --                       and finalize_checkout_session accepts 'expired'. The
    --                       lookup skipped such a session, so the same key and
    --                       the same inputs opened a SECOND session and a second
    --                       invoice while the first could still be paid. "Still
    --                       payable" is the attempt's own window: an 'initiated'
    --                       attempt that has not reached its expires_at, or an
    --                       'authorized' one.
    --
    --                       AND ONE THAT IS ALREADY PAID (F-DELTA-04-001): an
    --                       'initiated' attempt that carries a provider_ref.
    --                       moyasarVerify.ts stamps the payment id on the
    --                       attempt before it calls finalize_checkout_session, so
    --                       such a row is a payment Moyasar has CAPTURED that has
    --                       not yet become an order, and it stays so until a
    --                       webhook or the customer's verify finalizes it, which
    --                       can be after the attempt's window. Judged only by the
    --                       window, the lookup stopped seeing the session at that
    --                       moment and the same key opened a second session and a
    --                       second invoice, so one cart could be charged and
    --                       ordered twice. A captured payment holds the key until
    --                       it is finalized, exactly as loyalty_points_reserved
    --                       (20261019120000) already counts it.
    --
    --                       A failed or lapsed attempt that carries NO payment
    --                       does not hold the key; the 24-hour late-settlement
    --                       grace of checkout_session_may_still_capture is
    --                       deliberately not extended to a customer's retry.
    --
    -- Locked, because a mismatch below may retire it: begin_session_attempt
    -- takes the same row lock before it opens an attempt.
    select * into v_existing from public.checkout_sessions cs
      where cs.customer_id = v_customer and cs.idempotency_key = p_idempotency_key
        and (cs.order_id is not null
             or (cs.status = 'pending_payment' and cs.expires_at > now())
             or (cs.status = 'expired'
                 and exists (
                   select 1 from public.payment_records pr
                    where pr.checkout_session_id = cs.id
                      and (pr.status = 'authorized'
                           or (pr.status = 'initiated'
                               and (coalesce(pr.expires_at, pr.created_at + interval '60 minutes') > now()
                                    or pr.provider_ref is not null))))))
      order by cs.created_at desc limit 1
      for update of cs;
    if found then
      -- Reused ONLY for the inputs it was priced on (F-X02-001).
      if v_existing.input_fingerprint is not distinct from v_fingerprint then
        -- An expired session is never handed back: begin_session_attempt
        -- refuses it as not payable, so the caller could do nothing with it.
        -- The payment on it can still be completed, so this retry waits for it
        -- instead of opening a second invoice (F-D1-003).
        if v_existing.order_id is null and v_existing.status = 'expired' then
          raise exception 'checkout_session_mismatch: payment_open'
            using errcode = 'P0001',
                  detail  = 'A checkout for this idempotency key has a payment that may still be completed; its session has timed out, but the payment page is still open.',
                  hint    = 'Wait for that payment to finish or expire, then try again.';
        end if;
        return v_existing;
      end if;

      if v_existing.order_id is not null then
        raise exception 'checkout_session_mismatch: order_placed'
          using errcode = 'P0001',
                detail  = 'An order already exists for this idempotency key, placed with different inputs.',
                hint    = 'Use a new idempotency key for a changed order.';
      end if;

      -- Still pending_payment. Replace it only when nothing on it can still be
      -- paid; see "WHAT DEAD MEANS" in this file's header.
      if exists (
        select 1 from public.payment_records pr
         where pr.checkout_session_id = v_existing.id
           and not (pr.status = 'failed'
                    and (pr.failure_code = 'invoice_canceled'
                         or (pr.provider_checkout_ref is null and pr.provider_ref is null)))
      ) then
        raise exception 'checkout_session_mismatch: payment_open'
          using errcode = 'P0001',
                detail  = 'A checkout for this idempotency key has a payment that may still be completed, for different inputs.',
                hint    = 'Abandon or resolve that checkout, or use a new idempotency key.';
      end if;

      -- 'expired', never 'cancelled': finalize_checkout_session still accepts
      -- an expired session, so a captured payment is never refused.
      update public.checkout_sessions
         set status = 'expired'
       where id = v_existing.id;
    end if;
  end if;

  select * into v_settings from public.app_settings where id = true;
  if not coalesce(v_settings.online_payment_enabled, false) then
    raise exception 'Online payment is not available' using errcode = 'P0001';
  end if;

  v_snapshot := public.compute_order_snapshot(
    v_customer, p_branch_id, p_order_type, p_items, p_address_id, p_coupon_code, p_loyalty_points);

  insert into public.checkout_sessions (
    customer_id, status, order_type, payment_method, branch_id, address_id, coupon_code, notes,
    loyalty_points, snapshot, subtotal, delivery_fee, discount_amount, loyalty_discount_amount,
    vat_amount, total, currency, idempotency_key, input_fingerprint
  ) values (
    v_customer, 'pending_payment', p_order_type, 'online', p_branch_id,
    nullif(v_snapshot->>'address_id','')::uuid, p_coupon_code, p_notes,
    greatest(0, coalesce(p_loyalty_points,0)), v_snapshot,
    (v_snapshot->>'subtotal')::numeric, (v_snapshot->>'delivery_fee')::numeric,
    (v_snapshot->>'discount_amount')::numeric, (v_snapshot->>'loyalty_discount_amount')::numeric,
    (v_snapshot->>'vat_amount')::numeric, (v_snapshot->>'total')::numeric, 'SAR', p_idempotency_key,
    v_fingerprint
  )
  returning * into v_session;

  -- Zero-total (fully covered): nothing to charge — settle immediately.
  if v_session.total <= 0 then
    begin
      -- The key is now carried onto the ORDER as well. The lookup above stops a
      -- sequential retry; this stops a concurrent one, because
      -- orders_idempotency_idx (20260707121400:14) refuses the second insert
      -- instead of letting two free orders exist for one cart.
      v_order := public.insert_order_from_snapshot(
        v_customer, v_snapshot || jsonb_build_object('notes', p_notes),
        'online', 'paid', p_idempotency_key, null);
    exception when unique_violation then
      -- Only the idempotency index may be recovered from. Without a key it
      -- cannot have been that index, so the error is something else and must
      -- not be swallowed; the same is true if the supposed winner is absent.
      if p_idempotency_key is null then raise; end if;
      select * into v_order from public.orders
        where customer_id = v_customer and idempotency_key = p_idempotency_key;
      if not found then raise; end if;

      -- Another call won the race, and its session is already settled against
      -- this order. Hand back THAT session and drop the one this call just
      -- inserted, so one key still means one session.
      --
      -- The session-level index cannot do this on its own: it is partial on
      -- status = 'pending_payment', so the winner leaves it the moment it
      -- consumes itself, and this call's insert then succeeds. Without the
      -- delete the money would still be right - one order, recovered above -
      -- but two settled sessions would exist for one key, which is precisely
      -- what the lookup at the top of this function promises does not happen.
      --
      -- Deleting is safe here and only here: the row was inserted by THIS
      -- transaction moments ago, it is still 'pending_payment', and a
      -- zero-total session never reaches a payment attempt, so no
      -- payment_records row references it.
      --
      -- NOT COVERED BY THE SUITE, and said plainly rather than left to be
      -- assumed. This branch is reachable only when two transactions overlap:
      -- the loser's reuse lookup has to run BEFORE the winner commits, and its
      -- recovery lookup AFTER. A single psql connection cannot produce that
      -- ordering - any state that hides the winner from the first lookup hides
      -- it from the second as well - so `comp_members_test.sql` exercises the
      -- sequential retry (which the lookup above handles) and stops there.
      -- Writing a case that merely appeared to cover this would be worse than
      -- the gap.
      select * into v_existing from public.checkout_sessions
        where customer_id = v_customer and idempotency_key = p_idempotency_key
          and order_id = v_order.id and id <> v_session.id
        order by created_at limit 1;
      if found then
        delete from public.checkout_sessions where id = v_session.id;
        return v_existing;
      end if;
    end;
    update public.checkout_sessions
      set status = 'consumed', order_id = v_order.id, consumed_at = now()
      where id = v_session.id
      returning * into v_session;
  end if;

  return v_session;
end $$;

-- Grants re-stated exactly as 20261020120000 left them. `from public, anon`
-- matters: this project's default privileges grant EXECUTE to anon directly
-- (CLAUDE.md section 8).
revoke all on function public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid) from public, anon;
grant execute on function public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_n     integer;
  v_src   text;
  v_norm  text;
  v_def   boolean;
  v_cfg   text[];
  v_state text;
  v_msg   text;
  v_branch uuid;
  v_pre   jsonb;
  v_a     text;
  v_b     text;
  r       record;
begin
  -- ---- one overload, definer, search_path, grants ----------------------------
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'begin_checkout_session';
  if v_n is distinct from 1 then raise exception 'VERIFY: expected one begin_checkout_session, found %', v_n; end if;
  select p.prosecdef, p.proconfig into v_def, v_cfg
    from pg_proc p
   where p.oid = 'public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid)'::regprocedure;
  if v_def is distinct from true then raise exception 'VERIFY: begin_checkout_session is not SECURITY DEFINER'; end if;
  if v_cfg is null or not ('search_path=public' = any (v_cfg)) then
    raise exception 'VERIFY: begin_checkout_session lost search_path=public (%)', v_cfg;
  end if;
  if has_function_privilege('anon', 'public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid)', 'execute') then
    raise exception 'VERIFY: anon can execute begin_checkout_session';
  end if;
  if not has_function_privilege('authenticated', 'public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid)', 'execute') then
    raise exception 'VERIFY: authenticated lost EXECUTE on begin_checkout_session';
  end if;

  -- ---- the new rule is a STATEMENT in the lookup (comments stripped, so a
  -- comment cannot satisfy it) ------------------------------------------------
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'begin_checkout_session';
  v_src := regexp_replace(v_src, '--[^\n]*', '', 'g');
  select count(*) into v_n from regexp_matches(v_src, 'pr\.provider_ref is not null', 'g');
  if v_n is distinct from 1 then raise exception 'VERIFY: expected 1 provider_ref rule, found %', v_n; end if;
  if position('pr.provider_ref is not null' in v_src) < position('select * into v_existing' in v_src)
     or position('pr.provider_ref is not null' in v_src) > position('for update of cs;' in v_src) then
    raise exception 'VERIFY: the provider_ref rule is not inside the session lookup';
  end if;
  -- It sits INSIDE the 'initiated' arm: the same group as the attempt-window test.
  if position($m$(pr.status = 'initiated'
                               and (coalesce(pr.expires_at, pr.created_at + interval '60 minutes') > now()
                                    or pr.provider_ref is not null))$m$ in v_src) = 0 then
    raise exception 'VERIFY: the provider_ref rule is not in the initiated arm';
  end if;
  for r in select * from (values
      ('authorized holds the key',  'pr.status = ''authorized'''),
      ('expired branch in lookup',  'or (cs.status = ''expired'''),
      ('lookup locked',             'for update of cs;'),
      ('expired same-input refusal','if v_existing.order_id is null and v_existing.status = ''expired'' then'),
      ('fingerprint compared',      'if v_existing.input_fingerprint is not distinct from v_fingerprint then'),
      ('shared fingerprint',        'v_fingerprint := public.checkout_input_fingerprint('),
      ('settled refusal',           '''checkout_session_mismatch: order_placed'''),
      ('dead predicate',            'pr.failure_code = ''invoice_canceled'''),
      ('gate kept',                 'Online payment is not available'),
      ('zero-total kept',           '''online'', ''paid'', p_idempotency_key, null)')
    ) as t(label, needle)
  loop
    if position(r.needle in v_src) = 0 then raise exception 'VERIFY: begin_checkout_session lost: %', r.label; end if;
  end loop;
  select count(*) into v_n from regexp_matches(v_src, 'raise exception ''checkout_session_mismatch: payment_open''', 'g');
  if v_n is distinct from 2 then raise exception 'VERIFY: expected 2 payment_open refusals, found %', v_n; end if;
  if position('''cancelled''' in v_src) > 0 then raise exception 'VERIFY: begin_checkout_session writes status cancelled'; end if;

  -- ---- unrelated behaviour is byte-identical ----------------------------------
  -- Reverse this file's one statement edit in the stored body and compare, with
  -- comments and whitespace normalised, against the pre-image's normalised hash.
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'begin_checkout_session';
  v_norm := pg_temp.sma_nrm(v_src);
  v_a := pg_temp.sma_nrm($sma$and (pr.status = 'authorized'
                           or (pr.status = 'initiated'
                               and (coalesce(pr.expires_at, pr.created_at + interval '60 minutes') > now()
                                    or pr.provider_ref is not null))))))
      order by cs.created_at desc limit 1$sma$);
  v_b := pg_temp.sma_nrm($sma$and (pr.status = 'authorized'
                           or (pr.status = 'initiated'
                               and coalesce(pr.expires_at, pr.created_at + interval '60 minutes') > now())))))
      order by cs.created_at desc limit 1$sma$);
  v_n := (length(v_norm) - length(replace(v_norm, v_a, ''))) / greatest(length(v_a), 1);
  if v_n is distinct from 1 then raise exception 'VERIFY: the edit occurs % times in the stored body', v_n; end if;
  v_norm := replace(v_norm, v_a, v_b);
  if md5(pg_temp.sma_nrm(v_norm)) is distinct from '517105236ae4b4983eaf468a784855b7' then
    raise exception 'VERIFY: begin_checkout_session with this file''s edit reversed hashes %, expected the pre-image 517105236ae4b4983eaf468a784855b7',
      md5(pg_temp.sma_nrm(v_norm));
  end if;

  -- ---- CALLED, not only stored: a plpgsql body is not name-resolved at creation.
  -- Each probe runs as a caller who owns nothing and raises before any write.
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  begin
    perform public.begin_checkout_session(gen_random_uuid(), 'pickup', '[]'::jsonb, null, null, null, 0, gen_random_uuid());
    v_state := 'no error';
  exception when others then
    v_state := sqlstate; v_msg := sqlerrm;
  end;
  if v_state is distinct from 'P0001' or v_msg is distinct from 'The selected branch is not available' then
    perform set_config('request.jwt.claim.sub', '', true);
    raise exception 'VERIFY: unknown branch not refused (% / %)', v_state, v_msg;
  end if;
  select id into v_branch from public.branches order by id limit 1;
  if v_branch is not null then
    -- Resolves the lookup with the new column reference. Any error is accepted
    -- EXCEPT an unresolved name.
    begin
      perform public.begin_checkout_session(v_branch, 'pickup', '[]'::jsonb, null, null, null, 0, gen_random_uuid());
      v_state := 'no error';
    exception when others then
      v_state := sqlstate; v_msg := sqlerrm;
    end;
    if v_state in ('no error', '42703', '42883', '42P01', '42702') then
      perform set_config('request.jwt.claim.sub', '', true);
      raise exception 'VERIFY: begin_checkout_session probe with a fresh key ended %: %', v_state, v_msg;
    end if;
  end if;
  perform set_config('request.jwt.claim.sub', '', true);

  -- ---- nothing else moved ------------------------------------------------------
  v_pre := nullif(current_setting('sma_20261201120000.preimage', true), '')::jsonb;
  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n is distinct from 9 then raise exception 'VERIFY: expected 9 pre-images, recorded %', v_n; end if;
  for r in
    select pre.key as sig, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.oid::regprocedure::text = pre.key
  loop
    if r.now_h is distinct from r.h then
      raise exception 'VERIFY: % moved (% -> %)', r.sig, r.h, coalesce(r.now_h, 'NULL');
    end if;
  end loop;
end $verify$;
