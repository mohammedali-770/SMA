-- ============================================================================
-- Erasure and retention match what the documents say (audit item 22:
-- F-X06-003, F-X06-004, F-X06-008, F-X15-001).
--
-- The owner's decision of 2026-12-16, in conversation. Four changes, each
-- small and independent; this file makes all four. Nothing is deleted or
-- rewritten by applying it: the 90-day clean-up runs on its schedule, never
-- here.
--
--   1. ERASURE CLEARS TWO MORE TEXTS (F-X06-003, F-X06-008).
--      anonymize_account_data, DERIVED from 20261023120000 section 1c by four
--      anchored substitutions, each asserted to match once:
--      - the customer's orders: a POS error that is free text
--        (orders.sync_last_error, the POS reply's own message, which can echo
--        the name or number) becomes the fixed code
--        'cleared_on_account_erasure'. Codes our worker writes (lowercase words
--        and underscores, optionally one code in brackets) are kept. Never
--        NULL: the watchdog reads `sync_last_error is not null` as evidence;
--      - the comp audit: the administrator's typed reason on a row about this
--        customer (by account, or by number before the number is removed)
--        becomes 'cleared on account erasure'. The row, who changed what and
--        when, is kept; the reason column is NOT NULL with a 3-500 CHECK;
--      - two summary keys: comp_audit_reasons_cleared, pos_error_texts_cleared.
--      Same signature, so account-delete-process binds to the new body.
--
--   2. CHECKOUT ATTEMPTS KEEP NO PERSONAL COPY AFTER 90 DAYS (F-X06-004).
--      checkout_sessions keeps, per online checkout attempt, the order note,
--      and in its snapshot the name and number, the whole saved-address row
--      and each item's note. New:
--      - column personal_data_cleared_at;
--      - checkout_snapshot_without_personal_data(jsonb): the snapshot with
--        customer_name, customer_phone and address_snapshot set to null and
--        every item's note set to null; amounts, items, branch and coupon are
--        kept (a financial row, not deleted);
--      - prune_checkout_session_personal_data(p_batch default 5000): for a
--        session created more than 90 days ago, not already cleared, that is
--        NOT still able to take money (checkout_session_may_still_capture,
--        the rule the catalogue guard and the erasure blocker use), has no
--        payment attempt still 'initiated' or 'authorized' (an unresolved
--        payment the reconcile sweep may still finalise from this snapshot),
--        and is not an open 'pending_payment' session unless its window closed
--        more than 90 days ago: notes -> null, snapshot -> the function above,
--        personal_data_cleared_at -> now(). Oldest first, bounded, SKIP LOCKED;
--      - pg_cron job 'checkout-personal-data-prune', daily at 01:25 UTC, after
--        the run-history prune (01:10).
--
--   3. THE DATABASE SIZE IS WATCHED (F-X15-001).
--      - operations_alert_settings.database_size_cap_bytes, default 8 GB (the
--        Pro plan's included disk; the owner sets the plan's real figure);
--      - operations_health_snapshot_internal, DERIVED from 20261211120000 by
--        four anchored substitutions: the database_jobs card's details carry
--        database_size_mb / _cap_mb / _percent / _state ('degraded' at 80 per
--        cent of the cap or more, else 'healthy'; 'unavailable' when it cannot
--        be read), and a WARNING attention item DATABASE_SIZE_NEAR_CAP. The
--        card's own state, the platform's overall state and every other key
--        are unchanged;
--      - operations_alerts_derive_pre_stranded, DERIVED from 20261212120000 by
--        one anchored substitution: a degraded size raises the WARNING alert
--        `database_jobs:database_size` (condition database_size_near_cap),
--        muted with the database_jobs card.
--
--   4. Not changed here: the deletion processor's blocker rule (an Edge
--      Function change, deployed separately; it needs nothing from this file),
--      what the POS keeps (F-X06-001, a question to Lazywait), and an Auth user
--      deleted outside the queue (F-X06-002, documented).
--
-- MONEY PATH: untouched. place_order and compute_order_snapshot are neither
-- read nor redefined; their hashes are asserted below.
-- NO DEPLOY IS IMPLIED by this file.
--
-- PRE-IMAGES (normalized md5 of prosrc, comments and whitespace removed):
--   anonymize_account_data                 629070db1d6585eefd8ea1b84c0e6713
--   operations_health_snapshot_internal    3366078f6a86edb1f070dfa6fa0239c2
--   operations_alerts_derive_pre_stranded  4eeb12532df5ab2738111fbf193b56a7
--   checkout_session_may_still_capture     dd89864f071a7425f2bcf86baae9b24e (read, not redefined)
-- The file refuses anything else and accepts its own post-images, so it
-- re-applies cleanly.
-- ============================================================================

do $$
declare
  v_cmd text;
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('anonymize_account_data', 'operations_health_snapshot_internal',
                           'operations_alerts_derive_pre_stranded',
                           'checkout_session_may_still_capture')) <> 4 then
    raise exception 'PRECONDITION: expected exactly one of each function this file reads or redefines';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'anonymize_account_data')
     not in ('629070db1d6585eefd8ea1b84c0e6713', '493f8a8fd179cea0e62e3900c6d6512d') then
    raise exception 'PRECONDITION: anonymize_account_data is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_health_snapshot_internal')
     not in ('3366078f6a86edb1f070dfa6fa0239c2', 'ee153344787997ddeecc955a7e39f496') then
    raise exception 'PRECONDITION: operations_health_snapshot_internal is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_derive_pre_stranded')
     not in ('4eeb12532df5ab2738111fbf193b56a7', 'd182a29ee03050af805488a034cfa7b7') then
    raise exception 'PRECONDITION: operations_alerts_derive_pre_stranded is not the expected pre-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'checkout_session_may_still_capture')
     is distinct from 'dd89864f071a7425f2bcf86baae9b24e' then
    raise exception 'PRECONDITION: checkout_session_may_still_capture is not the rule this file relies on';
  end if;
  -- A job by this name that is not ours.
  select command into v_cmd from cron.job where jobname = 'checkout-personal-data-prune' limit 1;
  if v_cmd is not null and v_cmd not ilike '%prune_checkout_session_personal_data%' then
    raise exception 'PRECONDITION: a cron job named checkout-personal-data-prune exists and is not this one';
  end if;
end $$;

-- Grants on the redefined functions, to prove `create or replace` kept them.
create temporary table _m20261216_acl as
  select p.proname::text as proname, coalesce(p.proacl::text, '<default>') as acl
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('anonymize_account_data', 'operations_health_snapshot_internal',
                       'operations_alerts_derive_pre_stranded');

-- ---------------------------------------------------------------------------
-- 1. anonymize_account_data
-- ---------------------------------------------------------------------------
-- Same signature; `create or replace` keeps the ACL (service_role only).
create or replace function public.anonymize_account_data(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_phone        text;
  v_phone            text;
  v_orders_anon      integer := 0;
  v_addresses        integer := 0;
  v_devices          integer := 0;
  v_sessions         integer := 0;
  v_loyalty          integer := 0;
  v_otp              integer := 0;
  v_logs             integer := 0;
  v_comp             integer := 0;
  v_comp_unclaimed   integer := 0;
  v_comp_audit       integer := 0;
  v_payments_kept    integer := 0;
  v_pos_errors       integer := 0;
  v_comp_reasons     integer := 0;
begin
  if p_user_id is null then
    raise exception 'user id required' using errcode = '22004';
  end if;

  -- auth.users.phone FIRST: it is set by verified OTP and is not writable by the
  -- customer, whereas profiles.phone_number was in the `authenticated` update
  -- grant until this migration. Fall back to the profile so an account whose
  -- Auth row has already lost its phone still purges.
  select u.phone into v_raw_phone from auth.users u where u.id = p_user_id;
  if v_raw_phone is null or btrim(v_raw_phone) = '' then
    select p.phone_number into v_raw_phone from public.profiles p where p.id = p_user_id;
  end if;

  v_phone := public.normalize_ksa_e164(v_raw_phone);

  update public.orders
     set customer_name    = null,
         customer_phone   = null,
         notes            = null,
         address_snapshot = null
   where customer_id = p_user_id
     and (customer_name is not null
       or customer_phone is not null
       or notes is not null
       or address_snapshot is not null);
  get diagnostics v_orders_anon = row_count;

  -- THE PER-ITEM NOTE. Added 2026-09-14 (audit finding 2.5). Same class of data
  -- as orders.notes -- customer free text, in practice often an address or a
  -- phone number -- and it was the one copy erasure left behind.
  update public.order_items oi
     set note = null
   where oi.note is not null
     and oi.order_id in (select o.id from public.orders o where o.customer_id = p_user_id);

  -- THE POINT-OF-SALE ERROR TEXT. Added 2026-12-16 (audit F-X06-003, item 22).
  -- sync_last_error holds either a code our worker wrote (lowercase words and
  -- underscores, sometimes with one code in brackets) or the POS reply's own
  -- message, cut to 500 characters, which can echo the customer's name or
  -- number. The free text is replaced with a fixed code; our own codes carry
  -- nothing personal and are kept for diagnosis. Never nulled: the watchdog
  -- reads `sync_last_error is not null` as evidence, and erasure must not
  -- change what it sees.
  update public.orders
     set sync_last_error = 'cleared_on_account_erasure'
   where customer_id = p_user_id
     and sync_last_error is not null
     and sync_last_error !~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$';
  get diagnostics v_pos_errors = row_count;

  delete from public.addresses where customer_id = p_user_id;
  get diagnostics v_addresses = row_count;

  delete from public.push_devices where customer_id = p_user_id;
  get diagnostics v_devices = row_count;

  -- PAYMENT RECORDS OF RETAINED ORDERS. Added 2026-11-22 (audit finding
  -- F-DBM-04-001). finalize_checkout_session links the paid record to BOTH the
  -- order and its session, and the session link used to cascade, so the delete
  -- below took the paid record of every card order with it. The order is kept;
  -- its payment record is a financial record of that order and is kept too. It
  -- carries no name, number or address (RECORD_OF_PROCESSING.md activity 15),
  -- so detaching it from the session is all erasure needs to do to it. The FK
  -- is ON DELETE SET NULL from 20261023120000 as well; this step exists so the
  -- summary says how many were kept. A record with no order is an attempt that
  -- never became one: trg_checkout_sessions_drop_attempt_records removes it
  -- with its session, as the cascade always did.
  update public.payment_records pr
     set checkout_session_id = null
   where pr.order_id is not null
     and pr.checkout_session_id in
         (select s.id from public.checkout_sessions s where s.customer_id = p_user_id);
  get diagnostics v_payments_kept = row_count;

  delete from public.checkout_sessions where customer_id = p_user_id;
  get diagnostics v_sessions = row_count;

  delete from public.loyalty_transactions where profile_id = p_user_id;
  get diagnostics v_loyalty = row_count;

  -- The claimed membership, by FK. Deleting it here rather than relying on the
  -- cascade matters for the anonymize-without-delete path: a comp that outlived
  -- its account would silently re-apply if the number were ever re-registered.
  delete from public.comp_members where profile_id = p_user_id;
  get diagnostics v_comp = row_count;

  -- THE COMP AUDIT REASON. Added 2026-12-16 (audit F-X06-008, item 22). The
  -- administrator's typed reason (3 to 500 characters) is free text that can
  -- name the person; the membership's copy of it is deleted above. The audit
  -- row is kept, with who changed what and when, and its reason becomes a
  -- fixed text that satisfies the table's length CHECK. Matched by account and
  -- by number, BEFORE the number is removed from the row below.
  update public.comp_member_audit a
     set reason = 'cleared on account erasure'
   where a.reason is distinct from 'cleared on account erasure'
     and (a.target_user_id = p_user_id
          or (v_phone is not null
              and public.normalize_ksa_e164(a.target_phone) = v_phone));
  get diagnostics v_comp_reasons = row_count;

  -- Phone-keyed rows carry no FK to the user, so they are matched by value.
  -- BOTH sides are normalized: the stored column may predate the normalizer, and
  -- the source may or may not carry a '+' depending on which trigger wrote it.
  if v_phone is not null then
    delete from public.otp_challenges
     where public.normalize_ksa_e164(phone_e164) = v_phone;
    get diagnostics v_otp = row_count;

    delete from public.whatsapp_message_logs
     where public.normalize_ksa_e164(phone_e164) = v_phone;
    get diagnostics v_logs = row_count;

    -- An unclaimed comp for this number: no FK, so no cascade would reach it.
    delete from public.comp_members
     where profile_id is null
       and public.normalize_ksa_e164(phone_e164) = v_phone;
    get diagnostics v_comp_unclaimed = row_count;

    -- Keep the audit row, drop the number from it.
    update public.comp_member_audit
       set target_phone = null
     where public.normalize_ksa_e164(target_phone) = v_phone;
    get diagnostics v_comp_audit = row_count;
  end if;

  return jsonb_build_object(
    'orders_anonymized', v_orders_anon,
    'addresses_deleted', v_addresses,
    'push_devices_deleted', v_devices,
    'checkout_sessions_deleted', v_sessions,
    'payment_records_detached', v_payments_kept,
    'loyalty_transactions_deleted', v_loyalty,
    'otp_challenges_purged', v_otp,
    'whatsapp_logs_purged', v_logs,
    'comp_memberships_deleted', v_comp + v_comp_unclaimed,
    'comp_audit_phones_cleared', v_comp_audit,
    'comp_audit_reasons_cleared', v_comp_reasons,
    'pos_error_texts_cleared', v_pos_errors,
    -- Was `phone_purged`, which reported true whenever a phone STRING existed
    -- rather than when anything was deleted — a purge the summary claimed but
    -- had not performed. The two counts above are the honest record; this flag
    -- now says only whether a usable Saudi mobile was resolved to purge BY.
    'phone_purge_attempted', (v_phone is not null)
  );
end $$;

revoke all on function public.anonymize_account_data(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account_data(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Checkout attempts: the personal copy is cleared after 90 days
-- ---------------------------------------------------------------------------
alter table public.checkout_sessions
  add column if not exists personal_data_cleared_at timestamptz;

comment on column public.checkout_sessions.personal_data_cleared_at is
  'When prune_checkout_session_personal_data cleared this attempt''s note, name, number, address copy and item notes (90 days after it was created, once it can no longer take money). 20261216120000, audit F-X06-004.';

create or replace function public.checkout_snapshot_without_personal_data(p_snapshot jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then p_snapshot
    else p_snapshot
         || jsonb_build_object('customer_name', null, 'customer_phone', null,
                               'address_snapshot', null)
         || case when jsonb_typeof(p_snapshot -> 'items') = 'array' then
              jsonb_build_object('items', (
                select coalesce(jsonb_agg(
                         case when jsonb_typeof(t.item) = 'object'
                              then t.item || jsonb_build_object('note', null)
                              else t.item end
                         order by t.ord), '[]'::jsonb)
                  from jsonb_array_elements(p_snapshot -> 'items')
                       with ordinality as t(item, ord)))
            else '{}'::jsonb end
  end;
$$;

comment on function public.checkout_snapshot_without_personal_data(jsonb) is
  'A checkout snapshot with customer_name, customer_phone and address_snapshot set to null and every item''s note set to null; amounts, lines, branch and coupon kept. 20261216120000, audit F-X06-004.';

revoke all on function public.checkout_snapshot_without_personal_data(jsonb) from public, anon, authenticated;
grant execute on function public.checkout_snapshot_without_personal_data(jsonb) to service_role;

create or replace function public.prune_checkout_session_personal_data(p_batch integer default 5000)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_batch   integer := greatest(coalesce(p_batch, 5000), 0);
  v_cleared integer := 0;
begin
  -- 90 days after the attempt was created, and only once nothing can still
  -- need its copy: no capture still possible (the same rule the catalogue guard
  -- and the erasure blocker use), no payment attempt still open (the reconcile
  -- sweep finalises a captured one from this snapshot, at any age), and no
  -- 'pending_payment' session whose window closed less than 90 days ago.
  with doomed as (
    select cs.id
      from public.checkout_sessions cs
     where cs.created_at < now() - interval '90 days'
       and cs.personal_data_cleared_at is null
       and (cs.status <> 'pending_payment'
            or cs.expires_at < now() - interval '90 days')
       and not public.checkout_session_may_still_capture(cs)
       and not exists (
             select 1
               from public.payment_records pr
              where pr.checkout_session_id = cs.id
                and pr.status in ('initiated', 'authorized'))
     order by cs.created_at, cs.id
     limit v_batch
     for update of cs skip locked
  )
  update public.checkout_sessions s
     set notes = null,
         snapshot = public.checkout_snapshot_without_personal_data(s.snapshot),
         personal_data_cleared_at = now()
    from doomed d
   where s.id = d.id;
  get diagnostics v_cleared = row_count;

  return jsonb_build_object('ran', true, 'batch', v_batch, 'sessions_cleared', v_cleared);
end $$;

comment on function public.prune_checkout_session_personal_data(integer) is
  'Clears the note, name, number, address copy and item notes of checkout attempts older than 90 days that can no longer take money and have no open payment attempt. Oldest first, at most p_batch rows. Run daily by pg_cron job checkout-personal-data-prune. 20261216120000, audit F-X06-004.';

-- No client ever calls this. The cron job runs as the function's owner.
revoke all on function public.prune_checkout_session_personal_data(integer) from public, anon, authenticated;
grant execute on function public.prune_checkout_session_personal_data(integer) to service_role;

-- Daily at 01:25 UTC (04:25 in Riyadh), after the run-history prune at 01:10.
-- cron.job stores only this bare internal call. cron.schedule upserts by name.
select cron.schedule(
  'checkout-personal-data-prune',
  '25 1 * * *',
  'select public.prune_checkout_session_personal_data();'
);

-- ---------------------------------------------------------------------------
-- 3. The database size cap
-- ---------------------------------------------------------------------------
alter table public.operations_alert_settings
  add column if not exists database_size_cap_bytes bigint not null default 8589934592;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.operations_alert_settings'::regclass
                    and conname = 'operations_alert_settings_database_size_cap_ck') then
    alter table public.operations_alert_settings
      add constraint operations_alert_settings_database_size_cap_ck
      check (database_size_cap_bytes between 104857600 and 70368744177664);
  end if;
end $$;

comment on column public.operations_alert_settings.database_size_cap_bytes is
  'The database disk the plan allows, in bytes. The health snapshot warns at 80 per cent of it. Default 8 GB (the Pro plan''s included disk); set it to the plan''s real figure. 20261216120000, audit F-X15-001.';

-- ---------------------------------------------------------------------------
-- 4. operations_health_snapshot_internal
-- ---------------------------------------------------------------------------
-- Same signature; `create or replace` keeps the ACL (service_role only).
create or replace function public.operations_health_snapshot_internal()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_generated_at timestamptz := now();

  v_lazywait jsonb;
  v_order_integrity jsonb;
  v_lazywait_state text := 'unavailable';
  v_integrity_state text := 'unavailable';

  v_jobs jsonb := '[]'::jsonb;
  v_database_jobs_state text := 'unavailable';
  -- Rollup over the NON-critical automation crons only (evaluator + digest).
  -- Kept separate from v_database_jobs_state so it never affects overall state.
  v_automation_jobs_state text := 'unavailable';
  v_jobs_error_code text;

  v_ad_active boolean := false;
  v_ad_latest_status text;
  v_ad_latest_run_at timestamptz;
  v_ad_latest_success_at timestamptz;
  v_ad_latest_terminal_status text;
  v_ad_latest_terminal_at timestamptz;
  v_ad_due_count integer := 0;
  v_ad_manual_review integer := 0;
  v_ad_oldest_due timestamptz;
  v_ad_counts jsonb := '{}'::jsonb;
  v_ad_state text := 'unavailable';
  v_ad_error_code text;

  v_payment_exists boolean := false;
  v_payment_enabled boolean := false;
  v_payment_configured boolean := false;
  v_payment_provider text;
  v_payment_mode text;
  v_payment_currency text;
  v_payment_updated_at timestamptz;
  v_payment_counts_24h jsonb := '{}'::jsonb;
  v_payment_stale_initiated integer := 0;
  v_payment_oldest_stale timestamptz;
  v_payment_open_unverified integer := 0;
  v_payment_oldest_initiated timestamptz;
  v_payment_latest_paid timestamptz;
  v_payment_integrity_critical integer := 0;
  v_payment_state text := 'unavailable';
  v_payment_error_code text;

  v_push_exists boolean := false;
  v_push_enabled boolean := false;
  v_push_configured boolean := false;
  v_push_provider text;
  v_push_updated_at timestamptz;
  v_push_active_devices integer := 0;
  v_push_promos_opt_in integer := 0;
  v_push_log_counts jsonb := '{}'::jsonb;
  v_push_failed_deliveries_24h integer := 0;
  v_push_failed_events_24h integer := 0;
  v_push_latest_log timestamptz;
  v_push_state text := 'unavailable';
  v_push_error_code text;

  v_email_exists boolean := false;
  v_email_enabled boolean := false;
  v_email_configured boolean := false;
  v_email_provider text;
  v_email_updated_at timestamptz;
  v_email_state text := 'unavailable';
  v_email_error_code text;

  v_otp_exists boolean := false;
  v_otp_enabled boolean := false;
  v_otp_configured boolean := false;
  v_otp_provider text;
  v_otp_updated_at timestamptz;
  v_otp_state text := 'unavailable';
  v_otp_error_code text;
  -- 20261211120000 (audit item 12): alert mail and sign-in code delivery.
  v_email_dispatch_enabled boolean := false;
  v_email_recipients integer := 0;
  v_email_pending integer := 0;
  v_email_oldest_pending timestamptz;
  v_email_failed_24h integer := 0;
  c_otp_window_minutes constant integer := 30;
  v_otp_sends integer := 0;
  v_otp_failed integer := 0;
  v_otp_latest_failure timestamptz;

  -- 20261216120000 (audit F-X15-001): database size against the plan's disk.
  v_db_size_mb integer;
  v_db_cap_mb integer;
  v_db_percent numeric;
  v_db_size_state text := 'unavailable';

  v_systems jsonb := '[]'::jsonb;
  v_attention jsonb := '[]'::jsonb;
  v_overall_state text := 'healthy';
  v_critical_attention integer := 0;

  -- Order flow (added 20260807). Deliberately declared with the other rollup
  -- state so it is obvious this participates in overall_state.
  v_of_state           text := 'unavailable';
  v_of_window_minutes  integer := 60;
  v_of_recent          integer := 0;
  v_of_open_branches   integer := 0;
  v_of_total_branches  integer := 0;
  v_of_baseline        numeric;
  v_of_samples         integer := 0;
  v_of_min_samples     constant integer := 3;
  v_of_error_code      text;
  v_warning_attention integer := 0;
  v_unavailable integer := 0;
  v_disabled integer := 0;
  v_not_configured integer := 0;
  v_not_monitored integer := 0;
  -- Branch availability (20260820160000). NON-critical: a stalled sweeper
  -- over-blocks and never over-sells, so it must be loud without being able to
  -- turn the platform red. Deliberately absent from `critical_systems` and from
  -- the operations_health_overall_state() call below.
  v_ba_state           text := 'unavailable';
  v_ba_closed_products integer := 0;
  v_ba_closed_options  integer := 0;
  v_ba_closed_sizes    integer := 0;
  v_ba_paused_branches integer := 0;
  v_ba_disabled_areas  integer := 0;
  v_ba_untimed         integer := 0;
  v_ba_overdue         integer := 0;
  v_ba_worst_minutes   integer := 0;
  v_ba_latest_run_at   timestamptz;
  v_ba_latest_status   text;
  v_ba_latest_success  timestamptz;
  v_ba_ledger_failing  boolean := false;
  v_ba_runs_seen       boolean := false;
  v_ba_error_code      text;
  c_ba_overdue_grace   constant interval := interval '5 minutes';
  c_ba_stalled_after   constant interval := interval '30 minutes';
begin
  -- Existing authoritative health functions remain the source of truth. Dynamic
  -- invocation allows a missing/temporarily unavailable source to fail only its
  -- own card rather than the entire Operations Health Center.
  begin
    execute 'select public.lazywait_sync_health_summary()' into v_lazywait;
    v_lazywait_state := coalesce(v_lazywait->>'overall_state', 'unavailable');
  exception when others then
    v_lazywait := jsonb_build_object(
      'overall_state', 'unavailable',
      'safe_error_code', sqlstate
    );
    v_lazywait_state := 'unavailable';
  end;

  begin
    execute 'select public.order_integrity_health_summary()' into v_order_integrity;
    v_integrity_state := coalesce(v_order_integrity->>'overall_state', 'unavailable');
  exception when others then
    v_order_integrity := jsonb_build_object(
      'overall_state', 'unavailable',
      'safe_error_code', sqlstate
    );
    v_integrity_state := 'unavailable';
  end;

  -- Allowlisted pg_cron jobs only. Commands, usernames, databases and return
  -- messages are deliberately excluded from the safe projection. Each expected
  -- job carries its own staleness tolerance (`stale_after`) sized to its cadence:
  -- the every-1–2-minute critical jobs keep the original 6-minute window, while
  -- the sparser automation crons get windows that survive one full missed tick
  -- (evaluator */5 -> 15m; hourly digest -> 130m) so a healthy-but-idle job
  -- between ticks is never mislabelled failing. `is_critical` marks the three
  -- application jobs whose health feeds the overall platform state; the three
  -- automation crons are non-critical (optional) observability.
  --
  -- `branch-availability-sweep` (20260820111000) is deliberately NON-critical.
  -- It reopens expired item/option snoozes and delivery pauses; if it stops,
  -- things stay closed longer than intended, which is fail-safe. That is worth
  -- a warning, not a platform-red.
  begin
    -- 20261211120000 (audit item 12, F-DBM-09-001, F-X16-006): `engine_kind`
    -- names the operations_alert_runs kind a job's command writes, and the
    -- alert mail dispatcher's cron joins the list as a non-critical job.
    with expected(jobname, subsystem, expected_schedule, is_critical, stale_after, engine_kind) as (
      values
        ('account-deletion-processor'::text, 'account_deletion'::text, '* * * * *'::text, true,  interval '6 minutes', null::text),
        ('lazywait-sync'::text,              'lazywait'::text,         '* * * * *'::text, true,  interval '6 minutes', null::text),
        ('order-integrity-watchdog'::text,   'order_integrity'::text,  '*/2 * * * *'::text, true, interval '6 minutes', null::text),
        ('operations-alerts-evaluator'::text,'operations_alerts'::text,'*/5 * * * *'::text, false, interval '15 minutes', 'evaluate'::text),
        ('operations-digest-generator'::text,'operations_digest'::text,'0 * * * *'::text,   false, interval '130 minutes', 'digest'::text),
        ('branch-availability-sweep'::text,  'branch_availability'::text,'* * * * *'::text, false, interval '6 minutes', null::text),
        ('operations-alert-dispatch'::text,  'operations_alert_dispatch'::text,'*/5 * * * *'::text, false, interval '15 minutes', null::text)
    ),
    snap as (
      select
        e.jobname, e.subsystem, e.expected_schedule, e.is_critical,
        j.jobid, j.schedule, coalesce(j.active, false) as active,
        -- latest-any: the newest run of any kind (may be an in-flight `running`
        -- row with a null end_time). Used ONLY for safe display.
        lr.status as latest_status, lr.start_time as latest_run_at,
        lr.end_time as latest_completed_at,
        -- latest-terminal: the most recently COMPLETED run (end_time not null).
        -- Used to decide whether a recent execution actually failed. pg_cron marks
        -- an in-flight run `running` with a null end_time; such a row is never a
        -- failure and never hides an earlier terminal failure.
        lt.status as latest_terminal_status, lt.end_time as latest_terminal_at,
        ls.end_time as latest_success_at,
        er.status as engine_status, er.finished_at as engine_finished_at,
        er.safe_error_code as engine_safe_error_code,
        case
          when j.jobid is null or not coalesce(j.active, false) then 'failing'
          -- A recent TERMINAL non-success (e.g. `failed`) is a real failure and is
          -- checked BEFORE the no-success fallback, so a first completed run that
          -- fails (before any success ever exists) reads `failing`, not `degraded`.
          -- A newer terminal success clears an older terminal failure because lt is
          -- the most recently completed run; a `running` row has no end_time and is
          -- excluded from lt, so it never fails the job. The recency window is the
          -- job's own per-cadence tolerance, so a sparse job's older-but-cleared
          -- failure is not held against it forever.
          when lt.status is not null and lt.status <> 'succeeded'
               and lt.end_time >= now() - e.stale_after then 'failing'
          -- 20261211120000 (F-DBM-09-001): the evaluator and the digest trap
          -- their own errors and return normally, so pg_cron records
          -- `succeeded` for a run that failed inside. Their own run table says
          -- what happened, and its latest finished run decides. A `skipped`
          -- run (switched off) is not a failure.
          when er.status = 'failed' and er.finished_at >= now() - e.stale_after then 'failing'
          -- No completed successful run yet (and no recent terminal failure above):
          -- conservative first-run / retained-history-gap state.
          when ls.end_time is null then 'degraded'
          when now() - ls.end_time > e.stale_after then 'failing'
          when j.schedule is distinct from e.expected_schedule then 'degraded'
          else 'healthy'
        end as state
      from expected e
      left join cron.job j on j.jobname = e.jobname
      left join lateral (
        select r.status, r.start_time, r.end_time
        from cron.job_run_details r
        where r.jobid = j.jobid
        order by r.start_time desc
        limit 1
      ) lr on true
      left join lateral (
        select r.status, r.start_time, r.end_time
        from cron.job_run_details r
        where r.jobid = j.jobid and r.end_time is not null
        order by r.end_time desc
        limit 1
      ) lt on true
      left join lateral (
        select r.end_time
        from cron.job_run_details r
        where r.jobid = j.jobid and r.status = 'succeeded' and r.end_time is not null
        order by r.end_time desc nulls last
        limit 1
      ) ls on true
      left join lateral (
        select ar.status, ar.finished_at, ar.safe_error_code
        from public.operations_alert_runs ar
        where e.engine_kind is not null
          and ar.kind = e.engine_kind
          and ar.status <> 'running'
        order by ar.started_at desc, ar.id desc
        limit 1
      ) er on true
    )
    select
      coalesce(jsonb_agg(jsonb_build_object(
        'job_name', jobname,
        'subsystem', subsystem,
        'critical', is_critical,
        'job_id', jobid,
        'schedule', schedule,
        'expected_schedule', expected_schedule,
        'active', active,
        'state', state,
        'latest_status', latest_status,
        'latest_run_at', latest_run_at,
        'latest_completed_at', latest_completed_at,
        'latest_terminal_status', latest_terminal_status,
        'latest_terminal_at', latest_terminal_at,
        'latest_success_at', latest_success_at,
        'latest_success_age_seconds', case when latest_success_at is null then null
          else floor(extract(epoch from (now() - latest_success_at)))::bigint end,
        'engine_status', engine_status,
        'engine_finished_at', engine_finished_at,
        'engine_safe_error_code', engine_safe_error_code
      ) order by jobname), '[]'::jsonb),
      -- Platform-critical rollup: CRITICAL jobs only. The non-critical automation
      -- crons deliberately do NOT influence this value, so overall Operations
      -- Health state behaves exactly as before this migration.
      case
        when bool_or(state = 'failing') filter (where is_critical) then 'failing'
        when bool_or(state = 'degraded') filter (where is_critical) then 'degraded'
        else 'healthy'
      end,
      -- Separate rollup for the non-critical automation crons (surfaced as a
      -- warning-level attention item; never affects overall state).
      case
        when bool_or(state = 'failing') filter (where not is_critical) then 'failing'
        when bool_or(state = 'degraded') filter (where not is_critical) then 'degraded'
        else 'healthy'
      end
    into v_jobs, v_database_jobs_state, v_automation_jobs_state
    from snap;
  exception when others then
    v_jobs_error_code := sqlstate;
    v_database_jobs_state := 'unavailable';
    v_automation_jobs_state := 'unavailable';
    v_jobs := jsonb_build_array(
      jsonb_build_object('job_name','account-deletion-processor','subsystem','account_deletion',
        'critical',true,'job_id',null,'schedule',null,'expected_schedule','* * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','lazywait-sync','subsystem','lazywait',
        'critical',true,'job_id',null,'schedule',null,'expected_schedule','* * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','order-integrity-watchdog','subsystem','order_integrity',
        'critical',true,'job_id',null,'schedule',null,'expected_schedule','*/2 * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','operations-alerts-evaluator','subsystem','operations_alerts',
        'critical',false,'job_id',null,'schedule',null,'expected_schedule','*/5 * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','operations-digest-generator','subsystem','operations_digest',
        'critical',false,'job_id',null,'schedule',null,'expected_schedule','0 * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','branch-availability-sweep','subsystem','branch_availability',
        'critical',false,'job_id',null,'schedule',null,'expected_schedule','* * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null),
      jsonb_build_object('job_name','operations-alert-dispatch','subsystem','operations_alert_dispatch',
        'critical',false,'job_id',null,'schedule',null,'expected_schedule','*/5 * * * *',
        'active',false,'state','unavailable','latest_status',null,'latest_run_at',null,
        'latest_completed_at',null,'latest_terminal_status',null,'latest_terminal_at',null,
        'latest_success_at',null,'latest_success_age_seconds',null)
    );
  end;

  -- Account deletion: cron execution evidence + safe queue aggregates only.
  begin
    select
      coalesce((j->>'active')::boolean, false),
      j->>'latest_status',
      (j->>'latest_run_at')::timestamptz,
      (j->>'latest_success_at')::timestamptz,
      j->>'latest_terminal_status',
      (j->>'latest_terminal_at')::timestamptz
    into v_ad_active, v_ad_latest_status, v_ad_latest_run_at, v_ad_latest_success_at,
      v_ad_latest_terminal_status, v_ad_latest_terminal_at
    from jsonb_array_elements(v_jobs) j
    where j->>'job_name' = 'account-deletion-processor'
    limit 1;

    select
      count(*) filter (
        where status in ('queued','retry_scheduled','processing','waiting_for_active_order','waiting_for_financial_process')
        and (next_attempt_at is null or next_attempt_at <= now())
        and (locked_until is null or locked_until <= now())
      )::integer,
      count(*) filter (where status = 'manual_review')::integer,
      min(coalesce(next_attempt_at, requested_at)) filter (
        where status in ('queued','retry_scheduled','processing','waiting_for_active_order','waiting_for_financial_process')
        and (next_attempt_at is null or next_attempt_at <= now())
        and (locked_until is null or locked_until <= now())
      )
    into v_ad_due_count, v_ad_manual_review, v_ad_oldest_due
    from public.account_deletion_requests;

    select coalesce(jsonb_object_agg(status, cnt), '{}'::jsonb)
      into v_ad_counts
    from (
      select status, count(*)::integer as cnt
      from public.account_deletion_requests
      group by status
    ) s;

    v_ad_state := case
      when v_database_jobs_state = 'unavailable' then 'unavailable'
      when not v_ad_active then 'failing'
      -- A recent TERMINAL non-success is a real failure and takes precedence. An
      -- in-flight `running` row has no terminal outcome and never fails here.
      when v_ad_latest_terminal_status is not null and v_ad_latest_terminal_status <> 'succeeded'
        and v_ad_latest_terminal_at >= now() - interval '6 minutes' then 'failing'
      -- No completed successful run yet (fresh deploy / retained-history gap).
      -- Kept SEPARATE from the stale-success case and, consistent with the
      -- scheduled-job snapshot's no-success rule, is `degraded` — not `failing` —
      -- so the platform does not report failing before any terminal failure.
      when v_ad_latest_success_at is null then 'degraded'
      -- A successful run exists but is stale beyond the freshness threshold.
      when now() - v_ad_latest_success_at > interval '6 minutes' then 'failing'
      when v_ad_manual_review > 0 then 'degraded'
      when v_ad_due_count > 0
        and v_ad_oldest_due < now() - interval '10 minutes' then 'degraded'
      when v_ad_due_count = 0 then 'idle'
      else 'healthy'
    end;
  exception when others then
    v_ad_error_code := sqlstate;
    v_ad_state := 'unavailable';
  end;

  -- Payment/Moyasar: database evidence only. enabled/configured never implies
  -- provider health; without a provider availability probe the normal state is
  -- not_monitored. Recent stale attempts and Order Integrity incidents are shown.
  begin
    -- "configured" mirrors the runtime resolver (_shared/moyasar.ts
    -- resolveMoyasarConfig), check for check:
    --   * provider_name must be 'moyasar';
    --   * the secret key for the SELECTED mode must be present and carry that
    --     mode's prefix, sk_test_ or sk_live_. A live key filed under test is
    --     refused at runtime (key_mode_mismatch), so it is not ready here;
    --   * a webhook secret token must exist for that mode, or the shared
    --     moyasar_webhook_secret_token. coalesce() is JavaScript's `??`: an
    --     EMPTY mode-specific token does not fall through to the shared one,
    --     at runtime or here;
    --   * no merchant id is required: Moyasar has none.
    -- Both values are trimmed of exactly the characters String.prototype.trim()
    -- removes, so a value the resolver reads as blank is blank here too. They
    -- are written as \u escapes because PostgreSQL has no \v escape: E'\v' is
    -- the letter v. Only booleans leave this statement; no key or token is
    -- selected into a returned column.
    select
      true,
      enabled,
      (lower(coalesce(provider_name, '')) = 'moyasar'
        and starts_with(
              btrim(
                coalesce(secret_config->>(
                  case when lower(coalesce(public_config->>'mode', 'test')) = 'live'
                       then 'moyasar_live_secret_key' else 'moyasar_test_secret_key' end
                ), ''),
                js_ws.chars),
              case when lower(coalesce(public_config->>'mode', 'test')) = 'live'
                   then 'sk_live_' else 'sk_test_' end)
        and btrim(
              coalesce(
                secret_config->>(
                  case when lower(coalesce(public_config->>'mode', 'test')) = 'live'
                       then 'moyasar_live_webhook_secret_token'
                       else 'moyasar_test_webhook_secret_token' end),
                secret_config->>'moyasar_webhook_secret_token',
                ''),
              js_ws.chars) <> ''),
      provider_name,
      nullif(public_config->>'mode',''),
      nullif(public_config->>'currency',''),
      updated_at
    into v_payment_exists, v_payment_enabled, v_payment_configured,
      v_payment_provider, v_payment_mode, v_payment_currency, v_payment_updated_at
    from public.integration_settings
    cross join (
      -- 20261211120000: the same 25 characters as before, written as chr() calls
      -- so that no transport can rewrite a \\u escape (see the file header).
      select chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160)
          || chr(5760) || chr(8192) || chr(8193) || chr(8194) || chr(8195) || chr(8196) || chr(8197)
          || chr(8198) || chr(8199) || chr(8200) || chr(8201) || chr(8202) || chr(8232) || chr(8233)
          || chr(8239) || chr(8287) || chr(12288) || chr(65279) as chars
    ) js_ws
    where provider_type = 'payment'
    order by updated_at desc
    limit 1;

    v_payment_exists := coalesce(v_payment_exists, false);
    v_payment_enabled := coalesce(v_payment_enabled, false);
    v_payment_configured := coalesce(v_payment_configured, false);

    select coalesce(jsonb_object_agg(status, cnt), '{}'::jsonb)
      into v_payment_counts_24h
    from (
      select status, count(*)::integer cnt
      from public.payment_records
      where created_at >= now() - interval '24 hours'
      group by status
    ) s;

    select
      count(*)::integer,
      min(coalesce(initiated_at, created_at))
    into v_payment_stale_initiated, v_payment_oldest_stale
    from public.payment_records
    where status = 'initiated'
      -- 20261013120000 (gap PG-25): only an attempt a payment SETTLED on.
      -- provider_ref is written on an attempt only by stampPaymentRef
      -- (moyasarVerify.ts), for a paid payment that binds to it, just
      -- before the order is confirmed; a confirmation moves the row on.
      -- An abandoned checkout never gets one, so it no longer counts.
      and provider_ref is not null
      and created_at >= now() - interval '24 hours'
      and coalesce(initiated_at, created_at) < now() - interval '30 minutes';

    -- 20261013120000 (gap PG-25): what the count above no longer covers,
    -- kept readable. The same window, on attempts NO payment was verified
    -- on. Nearly all are abandoned checkouts, so it does not move the
    -- state. But a payment Moyasar captured whose webhook never arrived,
    -- and whose customer never came back, looks exactly like this too:
    -- nothing verified it, so nothing stamped it. Nothing else counts it.
    select count(*)::integer
      into v_payment_open_unverified
    from public.payment_records
    where status = 'initiated'
      and provider_ref is null
      and created_at >= now() - interval '24 hours'
      and coalesce(initiated_at, created_at) < now() - interval '30 minutes';

    select min(coalesce(initiated_at, created_at))
      into v_payment_oldest_initiated
    from public.payment_records
    where status = 'initiated';

    select max(coalesce(confirmed_at, updated_at))
      into v_payment_latest_paid
    from public.payment_records
    where status = 'paid';

    select count(*)::integer
      into v_payment_integrity_critical
    from public.order_integrity_incidents
    where status <> 'resolved'
      and severity = 'critical'
      and rule_code in (
        'PAID_ORDER_AWAITING_PAYMENT',
        'CAPTURED_PAYMENT_WITHOUT_ORDER',
        'PAYMENT_AMOUNT_MISMATCH',
        'DUPLICATE_PROVIDER_REFERENCE',
        'MULTIPLE_SUCCESSFUL_CAPTURES',
        -- 20261013120000: the four refund and payment rules R14-R17.
        'REFUND_FAILED',
        'DUPLICATE_PAYMENT_RECORDED',
        'PAYMENT_VERIFICATION_MISMATCH',
        'PAYMENT_CONFIRMATION_FAILED',
        -- 20261016120000: R18, which is critical only for a refund still
        -- pending more than 24 hours after it was opened.
        'REFUND_STUCK'
      );

    v_payment_state := case
      when not v_payment_exists then 'not_configured'
      when not v_payment_enabled then 'disabled'
      when not v_payment_configured then 'not_configured'
      when v_payment_integrity_critical > 0 then 'failing'
      when v_payment_stale_initiated > 0 then 'degraded'
      else 'not_monitored'
    end;
  exception when others then
    v_payment_error_code := sqlstate;
    v_payment_state := 'unavailable';
  end;

  -- Push: configuration, device counts and safe send-ledger aggregates. No send
  -- or test-message endpoint is invoked.
  begin
    -- "configured" mirrors the runtime push-dispatch gate exactly:
    --   provider = String(public_config.provider ?? provider_name ?? '')
    --   and that provider must equal 'expo' (case-sensitive; an empty-string
    --   provider does NOT fall through to provider_name, matching JS `??`).
    -- Expo push carries no integration_settings.secret_config (EAS credentials
    -- live outside the DB), so a DB secret is deliberately NOT required here.
    select
      true,
      enabled,
      (coalesce(public_config->>'provider', provider_name, '') = 'expo'),
      provider_name,
      updated_at
    into v_push_exists, v_push_enabled, v_push_configured,
      v_push_provider, v_push_updated_at
    from public.integration_settings
    where provider_type = 'push'
    order by updated_at desc
    limit 1;

    v_push_exists := coalesce(v_push_exists, false);
    v_push_enabled := coalesce(v_push_enabled, false);
    v_push_configured := coalesce(v_push_configured, false);

    select
      count(*) filter (where is_active)::integer,
      count(*) filter (where is_active and promos_enabled)::integer
    into v_push_active_devices, v_push_promos_opt_in
    from public.push_devices;

    -- Grouped lifecycle counts (unchanged safe projection).
    select coalesce(jsonb_object_agg(send_status, cnt), '{}'::jsonb)
      into v_push_log_counts
    from (
      select send_status, count(*)::integer cnt
      from public.notification_log
      where created_at >= now() - interval '24 hours'
      group by send_status
    ) s;

    -- Two DISTINCT units, never summed together:
    --   * failed_deliveries = sum of the per-row `failed` device counter. Push
    --     records PARTIAL sends as send_status='sent' with failed>0, and
    --     test/broadcast rows as send_status='processing' with failed>0, so a
    --     lifecycle-status filter alone misses real delivery failures.
    --   * failed_events = rows whose lifecycle status is 'failed' (total send
    --     failure OR a pre-send/device-lookup failure that reached zero devices,
    --     so failed=0). Counting events separately avoids mixing device counts
    --     with event counts. `failed` is NOT NULL default 0; guarded anyway.
    select
      coalesce(sum(greatest(coalesce(failed, 0), 0)), 0)::integer,
      count(*) filter (where send_status = 'failed')::integer
    into v_push_failed_deliveries_24h, v_push_failed_events_24h
    from public.notification_log
    where created_at >= now() - interval '24 hours';

    select max(created_at)
      into v_push_latest_log
    from public.notification_log;

    v_push_state := case
      when not v_push_exists then 'not_configured'
      when not v_push_enabled then 'disabled'
      when not v_push_configured then 'not_configured'
      when v_push_failed_deliveries_24h > 0 or v_push_failed_events_24h > 0 then 'degraded'
      else 'not_monitored'
    end;
  exception when others then
    v_push_error_code := sqlstate;
    v_push_state := 'unavailable';
  end;

  -- Email/SMTP: configuration status only. Host/from-address presence is checked
  -- without returning either value, and no email is sent.
  --
  -- "configured" mirrors the runtime SMTP readiness (email-test-config): it needs
  -- host and from_email (both trimmed there), and SMTP auth is OPTIONAL
  -- (auth = username ? {...} : undefined), so a password/secret is NOT required.
  -- Requiring provider_name or a non-empty secret_config here would over-report
  -- not_configured for a valid no-auth SMTP relay.
  begin
    select
      true,
      enabled,
      (nullif(btrim(public_config->>'host', E' \t\n\r\f\v'),'') is not null
        and nullif(btrim(public_config->>'from_email', E' \t\n\r\f\v'),'') is not null),
      provider_name,
      updated_at
    into v_email_exists, v_email_enabled, v_email_configured,
      v_email_provider, v_email_updated_at
    from public.integration_settings
    where provider_type = 'email'
    order by updated_at desc
    limit 1;

    v_email_exists := coalesce(v_email_exists, false);
    v_email_enabled := coalesce(v_email_enabled, false);
    v_email_configured := coalesce(v_email_configured, false);

    v_email_state := case
      when not v_email_exists then 'not_configured'
      when not v_email_enabled then 'disabled'
      when not v_email_configured then 'not_configured'
      else 'not_monitored'
    end;

    -- 20261211120000 (audit item 12, F-X16-006): with alert mail switched on
    -- (operations_alert_settings.external_dispatch_enabled), the card reads the
    -- mail itself. No recipients is a configuration error (the dispatcher then
    -- answers no_recipients and claims nothing, for ever); a row still waiting
    -- 15 minutes after it was queued means the dispatcher (every 5 minutes) has
    -- stopped sending; a failed row in the last 24 hours is degraded. With mail
    -- off the card stays not_monitored, as before.
    if v_email_state = 'not_monitored' then
      select coalesce(bool_or(s.external_dispatch_enabled), false)
        into v_email_dispatch_enabled
        from public.operations_alert_settings s;
      if v_email_dispatch_enabled then
        select count(*)::integer into v_email_recipients
          from public.operations_alerts_dispatch_recipients();
        select count(*)::integer, min(o.created_at)
          into v_email_pending, v_email_oldest_pending
          from public.operations_alert_outbox o
         where o.channel = 'email' and o.status in ('pending', 'processing');
        select count(*)::integer into v_email_failed_24h
          from public.operations_alert_outbox o
         where o.channel = 'email' and o.status = 'failed'
           and o.updated_at >= now() - interval '24 hours';
        v_email_state := case
          when v_email_recipients = 0 then 'configuration_error'
          when v_email_oldest_pending < now() - interval '15 minutes' then 'failing'
          when v_email_failed_24h > 0 then 'degraded'
          else 'healthy'
        end;
      end if;
    end if;
  exception when others then
    v_email_error_code := sqlstate;
    v_email_state := 'unavailable';
  end;

  -- OTP: the WhatsApp integration row ONLY. Configuration only; no OTP or
  -- provider test message is sent.
  --
  -- The runtime OTP send path reads exactly the 'whatsapp' row —
  -- resolveWhatsAppConfig / getOtpPepper call getProviderConfig(admin, 'whatsapp')
  -- (_shared/whatsappSend.ts:71,62), a single .eq('provider_type','whatsapp')
  -- .maybeSingle() lookup. The separate 'sms' integration slot is never consulted
  -- for WhatsApp OTP, so it must not influence this card's exists/enabled/provider/
  -- configured state. provider_type is UNIQUE, so this selects one deterministic row.
  --
  -- "configured" mirrors resolveWhatsAppConfig, which fails closed unless
  -- phone_number_id (public), access_token (secret) and an OTP template name are
  -- present. The resolver uses a non-trimming str(), so presence (not
  -- whitespace-trim) is the correct mirror. A template for at least one language
  -- makes the send path succeed for that language; with none, OTP cannot send in
  -- any language -> not_configured.
  begin
    select
      true,
      enabled,
      (nullif(public_config->>'phone_number_id','') is not null
        and nullif(secret_config->>'access_token','') is not null
        and (nullif(public_config->>'otp_template_name_ar','') is not null
             or nullif(public_config->>'otp_template_name_en','') is not null)),
      provider_name,
      updated_at
    into v_otp_exists, v_otp_enabled, v_otp_configured,
      v_otp_provider, v_otp_updated_at
    from public.integration_settings
    where provider_type = 'whatsapp'
    limit 1;

    v_otp_exists := coalesce(v_otp_exists, false);
    v_otp_enabled := coalesce(v_otp_enabled, false);
    v_otp_configured := coalesce(v_otp_configured, false);

    v_otp_state := case
      when not v_otp_exists then 'not_configured'
      when not v_otp_enabled then 'disabled'
      when not v_otp_configured then 'not_configured'
      else 'not_monitored'
    end;

    -- 20261211120000 (audit item 12, F-X16-004; owner decision 2026-12-03,
    -- "5+ fails, 50%+ in 30 min"): read the codes actually sent. A send is a
    -- whatsapp_message_logs row of type auth_login (sign-in) or otp_send
    -- (phone verification); it failed when the send itself recorded `failed`
    -- or Meta's delivery report for its message id did. Failing at 5 or more
    -- failures that are at least half of the window's sends; degraded on any
    -- failure; idle when nothing was sent. Counts only, never a number.
    if v_otp_state = 'not_monitored' then
      select count(*)::integer,
             count(*) filter (where f.failed)::integer,
             max(f.created_at) filter (where f.failed)
        into v_otp_sends, v_otp_failed, v_otp_latest_failure
        from (
          select l.created_at,
                 (l.provider_status = 'failed'
                  or exists (select 1 from public.whatsapp_message_logs d
                              where d.message_type = 'status'
                                and d.provider_status = 'failed'
                                and d.provider_message_id = l.provider_message_id
                                and d.created_at >= l.created_at)) as failed
            from public.whatsapp_message_logs l
           where l.message_type in ('auth_login', 'otp_send')
             and l.created_at >= now() - make_interval(mins => c_otp_window_minutes)
        ) f;
      v_otp_state := case
        when v_otp_sends = 0 then 'idle'
        when v_otp_failed >= 5 and v_otp_failed * 2 >= v_otp_sends then 'failing'
        when v_otp_failed >= 1 then 'degraded'
        else 'healthy'
      end;
    end if;
  exception when others then
    v_otp_error_code := sqlstate;
    v_otp_state := 'unavailable';
  end;

  -- --------------------------------------------------------------------
  -- Order flow: are orders still arriving while branches are open?
  -- --------------------------------------------------------------------
  -- Every other card watches a SUBSYSTEM. This one watches the business
  -- outcome those subsystems exist to produce, which is the failure the
  -- console could not previously see: checkout silently broken, orders at
  -- zero, every subsystem reporting healthy because none of them is broken.
  --
  -- Baselined against the SAME ROLLING WINDOW shifted back whole weeks, because
  -- order volume is strongly weekly-periodic — Friday 21:00 and Tuesday 04:00
  -- are not comparable, and a flat threshold would either scream all night or
  -- never fire at all. This is the first statistical baseline in this schema;
  -- everything else here is a fixed interval against now().
  --
  -- It FAILS QUIET. With fewer than v_of_min_samples comparable weeks it
  -- reports 'idle', never 'failing' — mirroring the alert engine's existing
  -- first-run baseline suppression. A monitor that cries wolf during its own
  -- warm-up teaches people to ignore it.
  begin
    select count(*) filter (where is_active),
           count(*)
      into v_of_open_branches, v_of_total_branches
      from public.branches;

    select count(*)
      into v_of_recent
      from public.orders
     where created_at >= v_generated_at - make_interval(mins => v_of_window_minutes);

    -- Trailing baseline: THE SAME ROLLING WINDOW, shifted back whole weeks.
    --
    -- The obvious version of this compares the rolling last-60-minutes against
    -- historical `date_trunc('hour')` buckets. That is wrong, and wrong in a way
    -- that fires: at 21:05 it measures 20:05-21:05 and compares it against full
    -- 21:00-22:00 hours, so at any demand boundary — lunch, dinner, closing —
    -- the two sides cover materially different trade and the card degrades or
    -- goes quiet for no real reason.
    --
    -- Using the CURRENT clock hour instead is worse still: at 21:05 it would
    -- compare 5 minutes of orders against a full hour and read as a ~92%
    -- collapse, every hour, at five past.
    --
    -- So each historical sample is the identical construct: the same
    -- v_of_window_minutes span ending at the same wall-clock instant, k whole
    -- weeks ago. Whole weeks preserve both weekday and time of day for free,
    -- and Saudi Arabia has no daylight saving, so there is no offset to correct
    -- and no timezone conversion is needed here at all.
    --
    -- A week with zero orders in that window is NOT a sample. Counting it would
    -- drag the mean toward zero and quietly disarm the card — the opposite of
    -- what a baseline is for. `v_of_samples` therefore counts weeks that
    -- actually traded at this time.
    select avg(c)::numeric, count(*)::integer
      into v_of_baseline, v_of_samples
    from (
      select (
        select count(*)
          from public.orders o
         where o.created_at >  v_generated_at
                              - make_interval(weeks => w)
                              - make_interval(mins => v_of_window_minutes)
           and o.created_at <= v_generated_at - make_interval(weeks => w)
      ) as c
      from generate_series(1, 8) as w
    ) s
    where c > 0;

    v_of_state := case
      -- Nothing open: zero orders is the CORRECT reading, not an incident.
      when v_of_open_branches = 0                  then 'idle'
      -- Not enough comparable history yet.
      when coalesce(v_of_samples,0) < v_of_min_samples then 'idle'
      -- History says this hour is normally quiet anyway.
      when coalesce(v_of_baseline,0) < 1           then 'idle'
      -- Branches open, history says orders are expected, none arrived.
      when v_of_recent = 0                         then 'failing'
      when v_of_recent::numeric < v_of_baseline * 0.4 then 'degraded'
      else 'healthy'
    end;
  exception when others then
    v_of_error_code := sqlstate;
    v_of_state := 'unavailable';
  end;

  -- Branch availability: does what staff closed actually reopen?
  --
  -- This is NOT the `branch-availability-sweep` cron entry above, and the
  -- difference is the whole reason this card exists. `branch_availability_sweep`
  -- catches its own exceptions, writes status='failed' to its ledger and then
  -- RETURNS NORMALLY, so pg_cron records the run as `succeeded`. The
  -- database_jobs card would read the sweeper healthy while every single sweep
  -- failed. Only the ledger plus the availability state can see that.
  --
  -- Counts only. No branch id or name ever reaches this payload — the
  -- call-centre console answers "which branch?"; Operations Health is read-only
  -- by definition and must not become an operations surface.
  begin
    select
      count(*) filter (where p.snoozed_until is not null),
      count(*) filter (where p.snoozed_until is null)
    into v_ba_closed_products, v_ba_untimed
    from public.branch_product_availability p
    where p.is_available = false;

    select
      v_ba_closed_options + count(*) filter (where m.snoozed_until is not null),
      v_ba_untimed        + count(*) filter (where m.snoozed_until is null)
    into v_ba_closed_options, v_ba_untimed
    from public.branch_modifier_availability m
    where m.is_available = false;

    -- A SIZE IS A THIRD LEVEL, NOT A KIND OF OPTION. Folding closed tiers into
    -- `closed_options` would have needed no new key and no console change, and
    -- would have made the card say "options" for something that is not one --
    -- on a menu where 59 of 61 products carry tiers and exactly ONE carries a
    -- modifier group, so almost every number under that label would have been
    -- a size.
    select
      count(*) filter (where v.snoozed_until is not null),
      v_ba_untimed + count(*) filter (where v.snoozed_until is null)
    into v_ba_closed_sizes, v_ba_untimed
    from public.branch_variant_availability v
    where v.is_available = false;

    select count(*)::int into v_ba_paused_branches
    from public.branches b where b.delivery_temporarily_closed;

    select count(*)::int into v_ba_disabled_areas
    from public.branch_delivery_areas a where a.is_disabled;

    -- Overdue restores: a timer that ran out and was never honoured. The grace
    -- window is five ticks of a one-minute sweep, so a single unlucky run is
    -- never reported as a backlog.
    select
      count(*)::int,
      coalesce(max(floor(extract(epoch from (now() - due)) / 60))::int, 0)
    into v_ba_overdue, v_ba_worst_minutes
    from (
      select snoozed_until as due from public.branch_product_availability
       where is_available = false and snoozed_until is not null
      union all
      select snoozed_until from public.branch_modifier_availability
       where is_available = false and snoozed_until is not null
      union all
      -- THIS ARM IS THE WHOLE POINT OF THE FILE. Without it a variant snooze
      -- whose timer ran out and was never honoured is overdue in the data and
      -- invisible to every state, so the sweeper could die with tiers stuck
      -- closed and the card would keep reporting `healthy`.
      select snoozed_until from public.branch_variant_availability
       where is_available = false and snoozed_until is not null
      union all
      select delivery_closed_until from public.branches
       where delivery_temporarily_closed and delivery_closed_until is not null
      union all
      select disabled_until from public.branch_delivery_areas
       where is_disabled and disabled_until is not null
    ) overdue(due)
    where due <= now() - c_ba_overdue_grace;

    select r.started_at, r.status into v_ba_latest_run_at, v_ba_latest_status
    from public.branch_availability_runs r
    order by r.id desc limit 1;

    select max(r.started_at) into v_ba_latest_success
    from public.branch_availability_runs r where r.status = 'success';

    v_ba_runs_seen := v_ba_latest_run_at is not null;
    -- "The most recent run failed" — and that is the whole test. A failure a
    -- later success has already cleared cannot reach here, because that success
    -- would itself be the most recent row. Ordering is by the ledger's identity
    -- column, never by timestamp: two runs inside one transaction share a
    -- `now()` and a timestamp comparison silently ties.
    v_ba_ledger_failing := v_ba_latest_status = 'failed';

    v_ba_state := case
      when v_ba_worst_minutes > extract(epoch from c_ba_stalled_after) / 60 then 'failing'
      when v_ba_overdue > 0 then 'degraded'
      when v_ba_ledger_failing then 'degraded'
      -- Fail-quiet warm-up, exactly as the order_flow card does it: a freshly
      -- applied database with nothing closed and no tick yet is not a problem.
      when not v_ba_runs_seen
           and v_ba_closed_products = 0 and v_ba_closed_options = 0
           and v_ba_closed_sizes = 0
           and v_ba_paused_branches = 0 and v_ba_disabled_areas = 0 then 'idle'
      else 'healthy'
    end;
  exception when others then
    v_ba_error_code := sqlstate;
    v_ba_state := 'unavailable';
  end;

  -- 20261216120000 (audit F-X15-001). The database's size against the cap in
  -- operations_alert_settings.database_size_cap_bytes: 'degraded' at 80 per
  -- cent or more, else 'healthy'; 'unavailable' if either cannot be read.
  -- Reported inside the database_jobs card and as a WARNING attention item;
  -- it never changes that card's state or the platform's overall state.
  begin
    select (pg_database_size(current_database()) / 1048576)::integer,
           (s.database_size_cap_bytes / 1048576)::integer
      into v_db_size_mb, v_db_cap_mb
      from public.operations_alert_settings s
     where s.id;
    if v_db_size_mb is null or coalesce(v_db_cap_mb, 0) <= 0 then
      v_db_size_state := 'unavailable';
    else
      v_db_percent := round(100.0 * v_db_size_mb / v_db_cap_mb, 1);
      v_db_size_state := case when v_db_percent >= 80 then 'degraded' else 'healthy' end;
    end if;
  exception when others then
    v_db_size_state := 'unavailable';
  end;

  v_systems := jsonb_build_array(
    jsonb_build_object(
      'id','lazywait',
      'critical',true,
      'state',v_lazywait_state,
      'source','lazywait_sync_health_summary',
      'details',v_lazywait
    ),
    jsonb_build_object(
      'id','order_integrity',
      'critical',true,
      'state',v_integrity_state,
      'source','order_integrity_health_summary',
      'details',v_order_integrity
    ),
    jsonb_build_object(
      'id','account_deletion',
      'critical',true,
      'state',v_ad_state,
      'source','cron_and_queue',
      'details',jsonb_build_object(
        'cron_active',v_ad_active,
        'latest_run_status',v_ad_latest_status,
        'latest_run_at',v_ad_latest_run_at,
        'latest_success_at',v_ad_latest_success_at,
        'due_count',v_ad_due_count,
        'manual_review_count',v_ad_manual_review,
        'oldest_due_at',v_ad_oldest_due,
        'counts_by_status',v_ad_counts,
        'safe_error_code',v_ad_error_code
      )
    ),
    jsonb_build_object(
      'id','payment',
      'critical',false,
      'state',v_payment_state,
      'source','database_aggregates',
      'details',jsonb_build_object(
        'provider',v_payment_provider,
        'enabled',v_payment_enabled,
        'configured',v_payment_configured,
        'mode',v_payment_mode,
        'currency',v_payment_currency,
        'settings_updated_at',v_payment_updated_at,
        'counts_24h',v_payment_counts_24h,
        'stale_initiated_24h',v_payment_stale_initiated,
        'oldest_stale_initiated_at',v_payment_oldest_stale,
        'open_unverified_24h',v_payment_open_unverified,
        'oldest_initiated_at',v_payment_oldest_initiated,
        'latest_paid_at',v_payment_latest_paid,
        'integrity_critical_count',v_payment_integrity_critical,
        'provider_probe',false,
        'safe_error_code',v_payment_error_code
      )
    ),
    jsonb_build_object(
      'id','push',
      'critical',false,
      'state',v_push_state,
      'source','configuration_and_send_ledger',
      'details',jsonb_build_object(
        'provider',v_push_provider,
        'enabled',v_push_enabled,
        'configured',v_push_configured,
        'settings_updated_at',v_push_updated_at,
        'active_devices',v_push_active_devices,
        'promotions_opt_in',v_push_promos_opt_in,
        'send_status_counts_24h',v_push_log_counts,
        'failed_deliveries_24h',v_push_failed_deliveries_24h,
        'failed_send_events_24h',v_push_failed_events_24h,
        -- Backward-compatible alias for the existing UI field; now reports actual
        -- failed device deliveries (the more truthful metric).
        'failed_sends_24h',v_push_failed_deliveries_24h,
        'latest_log_at',v_push_latest_log,
        'provider_probe',false,
        'safe_error_code',v_push_error_code
      )
    ),
    jsonb_build_object(
      'id','email',
      'critical',false,
      'state',v_email_state,
      'source',case when v_email_dispatch_enabled then 'configuration_and_alert_outbox'
                    else 'configuration_only' end,
      'details',jsonb_build_object(
        'provider',v_email_provider,
        'enabled',v_email_enabled,
        'configured',v_email_configured,
        'settings_updated_at',v_email_updated_at,
        'provider_probe',false,
        'safe_error_code',v_email_error_code,
        'alert_dispatch_enabled',v_email_dispatch_enabled,
        'recipient_count',v_email_recipients,
        'pending_count',v_email_pending,
        'oldest_pending_at',v_email_oldest_pending,
        'failed_24h',v_email_failed_24h
      )
    ),
    jsonb_build_object(
      'id','otp',
      'critical',false,
      'state',v_otp_state,
      'source',case when v_otp_state in ('idle','healthy','degraded','failing')
                    then 'configuration_and_send_log' else 'configuration_only' end,
      'details',jsonb_build_object(
        'provider',v_otp_provider,
        'enabled',v_otp_enabled,
        'configured',v_otp_configured,
        'settings_updated_at',v_otp_updated_at,
        'provider_probe',false,
        'safe_error_code',v_otp_error_code,
        'window_minutes',c_otp_window_minutes,
        'sends',v_otp_sends,
        'failed',v_otp_failed,
        'latest_failure_at',v_otp_latest_failure
      )
    ),
    jsonb_build_object(
      'id','order_flow',
      'critical',true,
      'state',v_of_state,
      'source','orders_vs_trailing_weekly_window_baseline',
      'details',jsonb_build_object(
        'window_minutes',v_of_window_minutes,
        'orders_in_window',v_of_recent,
        'open_branches',v_of_open_branches,
        'total_branches',v_of_total_branches,
        'baseline_orders',round(coalesce(v_of_baseline,0),2),
        'baseline_samples',coalesce(v_of_samples,0),
        'baseline_min_samples',v_of_min_samples,
        'baseline_ready',(coalesce(v_of_samples,0) >= v_of_min_samples),
        'safe_error_code',v_of_error_code
      )
    ),
    jsonb_build_object(
      'id','branch_availability',
      'critical',false,
      'state',v_ba_state,
      'source','branch_availability_runs',
      'details',jsonb_build_object(
        'closed_products',v_ba_closed_products,
        'closed_options',v_ba_closed_options,
        'closed_sizes',v_ba_closed_sizes,
        'paused_branches',v_ba_paused_branches,
        'disabled_areas',v_ba_disabled_areas,
        -- Reported, never a state driver: an admin delisting is a decision.
        'untimed_closures',v_ba_untimed,
        'overdue_restores',v_ba_overdue,
        'worst_overdue_minutes',v_ba_worst_minutes,
        'overdue_grace_minutes',(extract(epoch from c_ba_overdue_grace) / 60)::int,
        'stalled_after_minutes',(extract(epoch from c_ba_stalled_after) / 60)::int,
        'latest_run_at',v_ba_latest_run_at,
        'latest_run_status',v_ba_latest_status,
        'latest_success_at',v_ba_latest_success,
        'safe_error_code',v_ba_error_code
      )
    ),
    jsonb_build_object(
      'id','database_jobs',
      'critical',true,
      'state',v_database_jobs_state,
      'source','pg_cron',
      'details',jsonb_build_object(
        -- Total allowlisted jobs = 3 critical application crons + 4 optional
        -- internal automation crons (the alert mail dispatcher since
        -- 20261211120000). `automation_state` is the non-critical rollup; it
        -- never affects `state` or the overall platform health.
        'expected_jobs',7,
        'critical_jobs',3,
        'automation_jobs',4,
        'automation_state',v_automation_jobs_state,
        'jobs',v_jobs,
        'safe_error_code',v_jobs_error_code,
        -- 20261216120000 (audit F-X15-001).
        'database_size_mb',v_db_size_mb,
        'database_size_cap_mb',v_db_cap_mb,
        'database_size_percent',v_db_percent,
        'database_size_state',v_db_size_state
      )
    )
  );

  select coalesce(jsonb_agg(item), '[]'::jsonb)
    into v_attention
  from (values
    (case when v_lazywait_state not in ('healthy','idle') then jsonb_build_object(
      'code','LAZYWAIT_HEALTH_'||upper(v_lazywait_state),
      'subsystem','lazywait',
      'severity',case when v_lazywait_state in ('failing','configuration_error') then 'critical' else 'warning' end,
      'count',1
    ) end),
    (case when v_integrity_state not in ('healthy','idle') then jsonb_build_object(
      'code','ORDER_INTEGRITY_'||upper(v_integrity_state),
      'subsystem','order_integrity',
      'severity',case when v_integrity_state in ('failing','configuration_error') then 'critical' else 'warning' end,
      'count',greatest(
        coalesce((v_order_integrity->>'open_critical_count')::integer,0),
        coalesce((v_order_integrity->>'open_warning_count')::integer,0),
        1
      )
    ) end),
    (case when v_ad_state not in ('healthy','idle') then jsonb_build_object(
      'code','ACCOUNT_DELETION_'||upper(v_ad_state),
      'subsystem','account_deletion',
      'severity',case when v_ad_state in ('failing','configuration_error') then 'critical' else 'warning' end,
      'count',greatest(v_ad_due_count+v_ad_manual_review,1),
      'oldest_at',v_ad_oldest_due
    ) end),
    (case when v_payment_integrity_critical > 0 then jsonb_build_object(
      'code','PAYMENT_INTEGRITY_INCIDENTS',
      'subsystem','payment',
      'severity','critical',
      'count',v_payment_integrity_critical
    ) end),
    (case when v_payment_stale_initiated > 0 then jsonb_build_object(
      'code','STALE_PAYMENT_INITIATIONS',
      'subsystem','payment',
      'severity','warning',
      'count',v_payment_stale_initiated,
      'oldest_at',v_payment_oldest_stale
    ) end),
    (case when v_push_enabled and (v_push_failed_deliveries_24h > 0 or v_push_failed_events_24h > 0)
      then jsonb_build_object(
      'code','PUSH_SEND_FAILURES_24H',
      'subsystem','push',
      'severity','warning',
      -- Single unit only (never delivery + event added together): prefer the
      -- actual failed-delivery count; fall back to the failed-event count when the
      -- only evidence is a zero-delivery lifecycle failure.
      'count',case when v_push_failed_deliveries_24h > 0
                   then v_push_failed_deliveries_24h
                   else v_push_failed_events_24h end
    ) end),
    (case when v_database_jobs_state <> 'healthy' then jsonb_build_object(
      'code','SCHEDULED_JOBS_'||upper(v_database_jobs_state),
      'subsystem','database_jobs',
      'severity',case when v_database_jobs_state='failing' then 'critical' else 'warning' end,
      'count',1
    ) end),
    -- 20261216120000 (audit F-X15-001): always a warning.
    (case when v_db_size_state = 'degraded' then jsonb_build_object(
      'code','DATABASE_SIZE_NEAR_CAP',
      'subsystem','database_jobs',
      'severity','warning',
      'count',1
    ) end),
    -- Non-critical automation crons (evaluator + digest). Always WARNING — a
    -- stuck internal automation is worth surfacing but must never read as a
    -- platform-critical incident. `unavailable` is intentionally omitted: that
    -- path is the snapshot query error already covered by SCHEDULED_JOBS_*.
    (case when v_automation_jobs_state in ('failing','degraded') then jsonb_build_object(
      'code','OPERATIONS_AUTOMATION_JOBS_'||upper(v_automation_jobs_state),
      'subsystem','operations_automation',
      'severity','warning',
      'count',1
    ) end),
    (case when v_of_state in ('failing','degraded') then jsonb_build_object(
      'code','ORDER_FLOW_'||upper(v_of_state),
      'subsystem','order_flow',
      'severity',case when v_of_state = 'failing' then 'critical' else 'warning' end,
      'count',greatest(v_of_open_branches,1)
    ) end)
    ,
    (case when v_ba_state in ('failing','degraded') then jsonb_build_object(
      'code','BRANCH_AVAILABILITY_'||upper(v_ba_state),
      'subsystem','branch_availability',
      'severity',case when v_ba_state = 'failing' then 'critical' else 'warning' end,
      'count',greatest(v_ba_overdue,1)
    ) end),
    -- 20261211120000: sign-in codes and alert mail.
    (case when v_otp_state in ('failing','degraded') then jsonb_build_object(
      'code','OTP_DELIVERY_'||upper(v_otp_state),
      'subsystem','otp',
      'severity',case when v_otp_state = 'failing' then 'critical' else 'warning' end,
      'count',greatest(v_otp_failed,1),
      'oldest_at',v_otp_latest_failure
    ) end),
    (case when v_email_state in ('failing','degraded','configuration_error') then jsonb_build_object(
      'code','ALERT_EMAIL_'||upper(v_email_state),
      'subsystem','email',
      'severity',case when v_email_state = 'degraded' then 'warning' else 'critical' end,
      'count',greatest(v_email_pending + v_email_failed_24h,1),
      'oldest_at',v_email_oldest_pending
    ) end)
  ) a(item)
  where item is not null;

  select
    count(*) filter (where e->>'severity'='critical')::integer,
    count(*) filter (where e->>'severity'='warning')::integer
  into v_critical_attention, v_warning_attention
  from jsonb_array_elements(v_attention) e;

  select
    count(*) filter (where s->>'state'='unavailable')::integer,
    count(*) filter (where s->>'state'='disabled')::integer,
    count(*) filter (where s->>'state'='not_configured')::integer,
    count(*) filter (where s->>'state'='not_monitored')::integer
  into v_unavailable, v_disabled, v_not_configured, v_not_monitored
  from jsonb_array_elements(v_systems) s;

  v_overall_state := public.operations_health_overall_state(
    v_lazywait_state,
    v_integrity_state,
    v_ad_state,
    v_database_jobs_state,
    v_of_state
  );

  return jsonb_build_object(
    'generated_at',v_generated_at,
    'overall_state',v_overall_state,
    'critical_attention_count',coalesce(v_critical_attention,0),
    'warning_attention_count',coalesce(v_warning_attention,0),
    'systems_unavailable_count',coalesce(v_unavailable,0),
    'systems_disabled_count',coalesce(v_disabled,0),
    'systems_not_configured_count',coalesce(v_not_configured,0),
    'systems_not_monitored_count',coalesce(v_not_monitored,0),
    'critical_systems',jsonb_build_array(
      'lazywait','order_integrity','account_deletion','database_jobs','order_flow'
    ),
    'systems',v_systems,
    'jobs',v_jobs,
    'attention',v_attention
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. operations_alerts_derive_pre_stranded
-- ---------------------------------------------------------------------------
-- Same signature; `create or replace` keeps the ACL.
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
      -- 20261216120000 (audit F-X15-001): the database at 80 per cent or more
      -- of the cap in operations_alert_settings. A warning, one identity, muted
      -- with the database_jobs card. Sizes in whole megabytes.
      if v_details ->> 'database_size_state' = 'degraded' then
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          'fingerprint', 'database_jobs:database_size',
          'subsystem', 'database_jobs', 'condition_code', 'database_size_near_cap',
          'severity', 'warning',
          'safe_evidence', public.operations_alerts_sanitize_evidence(
            jsonb_build_object(
              'database_size_mb', public.operations_alerts_safe_int(v_details, 'database_size_mb'),
              'database_size_cap_mb', public.operations_alerts_safe_int(v_details, 'database_size_cap_mb'),
              'database_size_percent', v_details -> 'database_size_percent'))));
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
-- 6. Verification. Reads and calls only; the prune is called with a batch of
--    0, which resolves every name it uses and changes no row.
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_hash  text;
  v_code  text;
  v_n     integer;
  v_res   jsonb;
  v_snap  jsonb;
  v_sys   jsonb;
  v_conds jsonb;
begin
  -- 6.1 Post-images, and grants unchanged.
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'anonymize_account_data')
     is distinct from '493f8a8fd179cea0e62e3900c6d6512d' then
    raise exception 'VERIFY: anonymize_account_data is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_health_snapshot_internal')
     is distinct from 'ee153344787997ddeecc955a7e39f496' then
    raise exception 'VERIFY: operations_health_snapshot_internal is not the expected post-image';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'operations_alerts_derive_pre_stranded')
     is distinct from 'd182a29ee03050af805488a034cfa7b7' then
    raise exception 'VERIFY: operations_alerts_derive_pre_stranded is not the expected post-image';
  end if;
  select count(*) into v_n
    from _m20261216_acl b
    join pg_proc p on p.proname = b.proname
    join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
   where coalesce(p.proacl::text, '<default>') = b.acl;
  if v_n <> 3 then
    raise exception 'VERIFY: the grants of a redefined function changed';
  end if;

  -- 6.2 Erasure: SECURITY DEFINER kept, the two new statements present
  --     (comment-stripped, so a comment cannot satisfy a check), the reason
  --     cleared before the number, and every earlier cleanup still there.
  select regexp_replace(prosrc, '--[^\n]*', '', 'g') into v_code from pg_proc
   where oid = 'public.anonymize_account_data(uuid)'::regprocedure
     and prosecdef and proconfig = array['search_path=public'];
  if v_code is null then
    raise exception 'VERIFY: anonymize_account_data lost SECURITY DEFINER or its search_path';
  end if;
  if v_code !~ 'update\s+public\.orders\s+set\s+sync_last_error\s*=\s*''cleared_on_account_erasure''\s+where\s+customer_id\s*=\s*p_user_id' then
    raise exception 'VERIFY: erasure does not clear the POS error text';
  end if;
  if v_code !~ 'update\s+public\.comp_member_audit\s+a\s+set\s+reason\s*=\s*''cleared on account erasure''' then
    raise exception 'VERIFY: erasure does not clear the comp audit reason';
  end if;
  if position('set reason = ' in v_code) > position('set target_phone = null' in v_code) then
    raise exception 'VERIFY: the comp audit reason is cleared after the number it is matched by';
  end if;
  if v_code !~ '''pos_error_texts_cleared''\s*,\s*v_pos_errors'
     or v_code !~ '''comp_audit_reasons_cleared''\s*,\s*v_comp_reasons' then
    raise exception 'VERIFY: the erasure summary does not report the two new counts';
  end if;
  if v_code !~ 'set\s+customer_name\s*=\s*null'
     or v_code not like '%update public.order_items%'
     or v_code not like '%delete from public.addresses%'
     or v_code not like '%delete from public.push_devices%'
     or v_code not like '%update public.payment_records pr%'
     or v_code not like '%delete from public.checkout_sessions%'
     or v_code not like '%delete from public.loyalty_transactions%'
     or v_code not like '%delete from public.comp_members%'
     or v_code not like '%delete from public.otp_challenges%'
     or v_code not like '%delete from public.whatsapp_message_logs%'
     or v_code not like '%set target_phone = null%' then
    raise exception 'VERIFY: erasure lost one of its existing cleanups';
  end if;
  if has_function_privilege('anon', 'public.anonymize_account_data(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.anonymize_account_data(uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.anonymize_account_data(uuid)', 'execute') then
    raise exception 'VERIFY: anonymize_account_data grants are not service_role only';
  end if;
  -- Name resolution for the two new statements: run them read-only, identical
  -- predicates, for a customer id that cannot exist.
  select count(*) into v_n from public.orders
   where customer_id = '00000000-0000-0000-0000-000000000000'::uuid
     and sync_last_error is not null
     and sync_last_error !~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$';
  if v_n is distinct from 0 then
    raise exception 'VERIFY: the POS-error predicate matched % rows for a nonexistent customer', v_n;
  end if;
  select count(*) into v_n from public.comp_member_audit a
   where a.reason is distinct from 'cleared on account erasure'
     and (a.target_user_id = '00000000-0000-0000-0000-000000000000'::uuid
          or public.normalize_ksa_e164(a.target_phone) = '+966500000000');
  if v_n is distinct from 0 then
    raise exception 'VERIFY: the comp-reason predicate matched % rows for a nonexistent customer', v_n;
  end if;
  -- The code pattern: what it keeps and what it clears.
  if not ('client_error_422' ~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$'
          and 'ambiguous_create_order (timeout)' ~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$'
          and 'unknown' ~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$'
          and 'cleared_on_account_erasure' ~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$'
          and 'Customer Sara 0501234567 not found' !~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$'
          and 'invalid customer_name' !~ '^[a-z0-9_]{1,80}( \([a-z0-9_]{1,80}\))?$') then
    raise exception 'VERIFY: the POS-code pattern keeps or clears the wrong text';
  end if;
  -- The fixed reason satisfies the column's CHECK.
  if length(btrim('cleared on account erasure')) not between 3 and 500 then
    raise exception 'VERIFY: the fixed comp reason fails the reason CHECK';
  end if;

  -- 6.3 Checkout attempts.
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'checkout_sessions'
                    and column_name = 'personal_data_cleared_at'
                    and data_type = 'timestamp with time zone' and is_nullable = 'YES') then
    raise exception 'VERIFY: checkout_sessions.personal_data_cleared_at is missing';
  end if;
  v_res := public.checkout_snapshot_without_personal_data(jsonb_build_object(
    'customer_name', 'Sara', 'customer_phone', '+966501234567', 'total', 42.5,
    'address_snapshot', jsonb_build_object('label', 'Home', 'latitude', 24.7),
    'coupon_code', 'X10',
    'items', jsonb_build_array(
      jsonb_build_object('product_id', 'p1', 'quantity', 2, 'note', 'call 0501234567'),
      jsonb_build_object('product_id', 'p2', 'quantity', 1))));
  if v_res is distinct from jsonb_build_object(
       'customer_name', null, 'customer_phone', null, 'total', 42.5,
       'address_snapshot', null, 'coupon_code', 'X10',
       'items', jsonb_build_array(
         jsonb_build_object('product_id', 'p1', 'quantity', 2, 'note', null),
         jsonb_build_object('product_id', 'p2', 'quantity', 1, 'note', null))) then
    raise exception 'VERIFY: checkout_snapshot_without_personal_data gave %', v_res;
  end if;
  if public.checkout_snapshot_without_personal_data('{}'::jsonb)
       is distinct from '{"customer_name": null, "customer_phone": null, "address_snapshot": null}'::jsonb
     or public.checkout_snapshot_without_personal_data(null) is not null then
    raise exception 'VERIFY: checkout_snapshot_without_personal_data mishandles an empty or null snapshot';
  end if;
  select regexp_replace(prosrc, '--[^\n]*', '', 'g') into v_code from pg_proc
   where oid = 'public.prune_checkout_session_personal_data(integer)'::regprocedure
     and prosecdef and proconfig = array['search_path=public, pg_temp'];
  if v_code is null then
    raise exception 'VERIFY: the prune is not SECURITY DEFINER with a pinned search_path';
  end if;
  if v_code !~ 'cs\.created_at\s*<\s*now\(\)\s*-\s*interval\s*''90 days'''
     or v_code !~ 'not\s+public\.checkout_session_may_still_capture\(cs\)'
     or v_code !~ 'pr\.status\s+in\s*\(\s*''initiated''\s*,\s*''authorized''\s*\)'
     or v_code !~ 'cs\.status\s*<>\s*''pending_payment''' then
    raise exception 'VERIFY: the prune is not limited to settled attempts older than 90 days';
  end if;
  if v_code ~* 'delete\s+from' then
    raise exception 'VERIFY: the prune deletes rows';
  end if;
  if has_function_privilege('anon', 'public.prune_checkout_session_personal_data(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.prune_checkout_session_personal_data(integer)', 'execute')
     or has_function_privilege('anon', 'public.checkout_snapshot_without_personal_data(jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.checkout_snapshot_without_personal_data(jsonb)', 'execute') then
    raise exception 'VERIFY: a client role can execute a checkout-retention function';
  end if;
  -- A batch of 0 resolves every name in the statement and changes nothing.
  v_res := public.prune_checkout_session_personal_data(0);
  if v_res is distinct from '{"ran": true, "batch": 0, "sessions_cleared": 0}'::jsonb then
    raise exception 'VERIFY: a zero-batch prune gave %', v_res;
  end if;
  if (select count(*) from cron.job where jobname = 'checkout-personal-data-prune') <> 1
     or (select count(*) from cron.job
          where jobname = 'checkout-personal-data-prune' and schedule = '25 1 * * *'
            and btrim(command) = 'select public.prune_checkout_session_personal_data();') <> 1 then
    raise exception 'VERIFY: checkout-personal-data-prune is not in its single canonical state';
  end if;

  -- 6.4 The size cap, the snapshot and the alert.
  if (select database_size_cap_bytes from public.operations_alert_settings where id) is null then
    raise exception 'VERIFY: operations_alert_settings has no database_size_cap_bytes';
  end if;
  if has_function_privilege('anon', 'public.operations_health_snapshot_internal()', 'execute')
     or has_function_privilege('authenticated', 'public.operations_health_snapshot_internal()', 'execute') then
    raise exception 'VERIFY: the snapshot is reachable by a client role';
  end if;
  v_snap := public.operations_health_snapshot_internal();
  select x into v_sys from jsonb_array_elements(v_snap -> 'systems') x
   where x ->> 'id' = 'database_jobs';
  if v_sys is null
     or (v_sys -> 'details' ->> 'database_size_state') not in ('healthy', 'degraded')
     or (v_sys -> 'details' ->> 'database_size_mb') is null
     or (v_sys -> 'details' ->> 'database_size_cap_mb')::integer
          is distinct from ((select database_size_cap_bytes from public.operations_alert_settings where id) / 1048576)::integer
     or jsonb_array_length(v_sys -> 'details' -> 'jobs') <> 7 then
    raise exception 'VERIFY: the database_jobs card does not carry the size reading: %', v_sys -> 'details';
  end if;
  if ((v_sys -> 'details' ->> 'database_size_state') = 'degraded')
     is distinct from exists (select 1 from jsonb_array_elements(v_snap -> 'attention') a
                               where a ->> 'code' = 'DATABASE_SIZE_NEAR_CAP'
                                 and a ->> 'severity' = 'warning') then
    raise exception 'VERIFY: the size attention item does not follow the size state';
  end if;
  -- The alert, on synthetic snapshots (the function is pure over its arguments).
  v_conds := public.operations_alerts_derive_pre_stranded(
    jsonb_build_object('overall_state', 'healthy', 'systems', jsonb_build_array(
      jsonb_build_object('id', 'database_jobs', 'state', 'healthy', 'details', jsonb_build_object(
        'database_size_state', 'degraded', 'database_size_mb', 6600,
        'database_size_cap_mb', 8192, 'database_size_percent', 80.6)))),
    '{}'::jsonb);
  if (select count(*) from jsonb_array_elements(v_conds) c
       where c ->> 'fingerprint' = 'database_jobs:database_size'
         and c ->> 'condition_code' = 'database_size_near_cap'
         and c ->> 'severity' = 'warning'
         and (c -> 'safe_evidence' ->> 'database_size_mb')::integer = 6600) <> 1
     or jsonb_array_length(v_conds) <> 1 then
    raise exception 'VERIFY: a degraded size did not raise exactly one warning: %', v_conds;
  end if;
  v_conds := public.operations_alerts_derive_pre_stranded(
    jsonb_build_object('overall_state', 'healthy', 'systems', jsonb_build_array(
      jsonb_build_object('id', 'database_jobs', 'state', 'healthy', 'details', jsonb_build_object(
        'database_size_state', 'healthy', 'database_size_mb', 100,
        'database_size_cap_mb', 8192, 'database_size_percent', 1.2)))),
    '{}'::jsonb);
  if jsonb_array_length(v_conds) <> 0 then
    raise exception 'VERIFY: a healthy size raised %', v_conds;
  end if;
  v_conds := public.operations_alerts_derive_pre_stranded(
    jsonb_build_object('overall_state', 'healthy', 'systems', jsonb_build_array(
      jsonb_build_object('id', 'database_jobs', 'state', 'healthy', 'details', jsonb_build_object(
        'database_size_state', 'degraded')))),
    '{"system_rule_overrides": {"database_jobs": {"muted": true}}}'::jsonb);
  if jsonb_array_length(v_conds) <> 0 then
    raise exception 'VERIFY: a muted database_jobs card still raised the size alert';
  end if;

  -- 6.5 The money path is not touched.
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
end $verify$;

drop table if exists pg_temp._m20261216_acl;
