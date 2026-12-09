-- ============================================================================
-- Administrator writes leave an audit row on every table an admin can write
-- directly, and the role and comp search shows who a candidate really is
-- (audit item 14: F-X01-001, F-X01-002).
--
-- ---- PART 1 (F-X01-001): audit coverage -------------------------------------
--
-- THE DEFECT. 20261007120000 attached audit_admin_table_change to five tables
-- (products, product_variants, coupons, categories, app_settings). An
-- administrator at AAL2 can also write nine more directly through PostgREST,
-- and a change there recorded who made it nowhere: an add-on's price, a
-- branch's delivery fee and minimum order, a discount campaign, a loyalty
-- multiplier, the published legal text, the home banners, and another
-- person's profile.
--
-- THE CHANGE. The same trigger function, UNCHANGED (its body is asserted
-- below, before and after), is attached to:
--   modifiers, modifier_groups, product_modifier_groups, branches, campaigns,
--   loyalty_multipliers, legal_documents, homepage_banners  (insert, update,
--   delete), and profiles (update only, see below).
-- Each records the actor, the role, the NAMES of the changed columns, and
-- VALUES only for that table's allowlist: prices, limits, flags, windows,
-- ordering and the keys that say what a row belongs to. Free text (names,
-- descriptions, the legal documents' content, addresses, phone and email) is
-- recorded by name only. admin_action_audit is append-only and cannot be
-- erased, so it must not hold a customer's personal data: a profile change
-- records which columns moved, and the value only for role.
--
-- NOT COUNTED AS A CHANGE ON ITS OWN (besides created_at and updated_at):
--   * updated_by on campaigns, loyalty_multipliers, legal_documents and
--     homepage_banners: the console sets it alongside a real change;
--   * branches.delivery_temporarily_closed, delivery_closed_until and
--     delivery_closed_at: the delivery pause, which branch_delivery_events
--     already records with its actor (emit_branch_delivery_event) and the
--     resume sweeper clears on a schedule;
--   * profiles.loyalty_points: moved by order paths, each with its own
--     loyalty_transactions row and created_by.
--
-- PROFILES ARE DIFFERENT. A customer edits their own name and email, and the
-- system writes profiles as service_role (phone verification, the POS
-- customer id, erasure). Neither is an administrator's change. So the
-- profiles trigger fires only WHEN auth.uid() is set and is not the row's own
-- id: someone signed in editing another person's profile. The policy allows
-- that to an administrator only (profiles_update_own_or_admin). A role change
-- is also in role_change_audit; recording it here too costs one row.
--
-- WHAT IT DOES NOT CATCH. A write made as service_role or by a migration has
-- no auth.uid(): on the eight catalog tables it is recorded with a null actor,
-- on profiles it is not recorded. The branch-availability tables keep their
-- own event log (emit_branch_availability_event) and get no trigger here.
--
-- TRIGGER-FAILURE POLICY: 20261007120000's. The function has no foreign key
-- and no constraint it can violate, so an audit row cannot block the write.
--
-- ---- PART 2 (F-X01-002): the candidate search ------------------------------
--
-- THE DEFECT. admin_search_role_candidates returned full_name and email, and
-- the console identified a candidate by them. A customer can set both
-- (grant update (full_name, email) to authenticated), so they could make their
-- row identical to a staff candidate's in the role editor and the comp editor.
--
-- THE CHANGE. admin_search_role_candidates, DERIVED from 20260827090000 by one
-- anchored substitution, also returns phone_verified, sign_in_email and
-- sign_in_email_confirmed (from auth.users, left joined on id). Same
-- signature, same jsonb return, same gate, same matching; `create or replace`
-- keeps the grants (asserted). The console shows these, and warns when the
-- profile email is not the sign-in email.
--
-- MONEY PATH: untouched (asserted). NO DEPLOY IS IMPLIED. The console half
-- reads the new fields when present and works without them.
--
-- PRE-IMAGES (md5 of prosrc; live = repository, read 2026-12-09):
--   audit_admin_table_change      042131b25fd7417bcea9541a15dcd958
--   admin_search_role_candidates  5812e65f82e9302478ac75eeb9fe58c5
-- ============================================================================

do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('audit_admin_table_change', 'admin_search_role_candidates')) <> 2 then
    raise exception 'PRECONDITION: expected exactly one audit_admin_table_change and one admin_search_role_candidates';
  end if;
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'audit_admin_table_change')
     is distinct from '042131b25fd7417bcea9541a15dcd958' then
    raise exception 'PRECONDITION: audit_admin_table_change is not the expected body';
  end if;
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'admin_search_role_candidates')
     not in ('5812e65f82e9302478ac75eeb9fe58c5', 'cb12a74b7694dfe62bf4386a85edf420') then
    raise exception 'PRECONDITION: admin_search_role_candidates is not the expected pre-image';
  end if;
end $$;


-- ============================================================================
-- PART 1: audit triggers
-- ============================================================================

drop trigger if exists audit_admin_action on public.modifiers;
create trigger audit_admin_action
  after insert or update or delete on public.modifiers
  for each row execute function public.audit_admin_table_change(
    'price,is_active,group_id,sort_order,lazywait_addon_id', '');

drop trigger if exists audit_admin_action on public.modifier_groups;
create trigger audit_admin_action
  after insert or update or delete on public.modifier_groups
  for each row execute function public.audit_admin_table_change(
    'min_select,max_select,is_required,lazywait_group_id', '');

-- No id column: product_id and group_id are its key, so both are recorded.
drop trigger if exists audit_admin_action on public.product_modifier_groups;
create trigger audit_admin_action
  after insert or update or delete on public.product_modifier_groups
  for each row execute function public.audit_admin_table_change(
    'product_id,group_id,sort_order', '');

drop trigger if exists audit_admin_action on public.branches;
create trigger audit_admin_action
  after insert or update or delete on public.branches
  for each row execute function public.audit_admin_table_change(
    'delivery_fee,min_delivery_order,is_active,delivery_enabled,pickup_enabled,'
    'estimated_delivery_minutes,lazywait_branch_id,latitude,longitude',
    'delivery_temporarily_closed,delivery_closed_until,delivery_closed_at');

drop trigger if exists audit_admin_action on public.campaigns;
create trigger audit_admin_action
  after insert or update or delete on public.campaigns
  for each row execute function public.audit_admin_table_change(
    'type,value,code,starts_at,ends_at,min_order_amount,max_discount_amount,'
    'per_user_limit,global_limit,branch_id,is_active',
    'updated_by');

drop trigger if exists audit_admin_action on public.loyalty_multipliers;
create trigger audit_admin_action
  after insert or update or delete on public.loyalty_multipliers
  for each row execute function public.audit_admin_table_change(
    'multiplier,starts_at,ends_at,branch_id,product_id,category_id,is_active',
    'updated_by');

drop trigger if exists audit_admin_action on public.legal_documents;
create trigger audit_admin_action
  after insert or update or delete on public.legal_documents
  for each row execute function public.audit_admin_table_change(
    'document_type,version,effective_date,is_active,requires_acceptance',
    'updated_by');

drop trigger if exists audit_admin_action on public.homepage_banners;
create trigger audit_admin_action
  after insert or update or delete on public.homepage_banners
  for each row execute function public.audit_admin_table_change(
    'is_active,sort_order,starts_at,ends_at,action_type,action_value',
    'updated_by');

drop trigger if exists audit_admin_action on public.profiles;
create trigger audit_admin_action
  after update on public.profiles
  for each row
  when (auth.uid() is not null and auth.uid() is distinct from new.id)
  execute function public.audit_admin_table_change('role', 'loyalty_points');


-- ============================================================================
-- PART 2: admin_search_role_candidates
-- ============================================================================

drop table if exists pg_temp._m20261214_acl;
create temp table _m20261214_acl as
  select coalesce(p.proacl::text, '') as acl
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'admin_search_role_candidates';

create or replace function public.admin_search_role_candidates(
  p_query text,
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_query  text    := btrim(coalesce(p_query, ''));
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_e164   text;
  v_digits text;
  v_rows   jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins may search role candidates' using errcode = '42501';
  end if;

  if length(v_query) < 2 then
    raise exception 'Search requires at least 2 characters' using errcode = '22023';
  end if;

  -- A COMPLETE Saudi mobile, in any of the shapes a person types it:
  -- +9665XXXXXXXX · 009665XXXXXXXX · 9665XXXXXXXX · 05XXXXXXXX · 5XXXXXXXX.
  -- normalize_ksa_e164 returns null for anything that is not one, which is what
  -- keeps the exact-match arm below from firing on a partial or a name.
  v_e164 := public.normalize_ksa_e164(v_query);

  -- A PARTIAL number — someone typing the first digits, or the last four to
  -- confirm a match. Reduce it to the national fragment so a partial typed with
  -- a country code or a trunk zero still lines up with the stored digits. Each
  -- strip is length-guarded so a short query cannot be reduced to the empty
  -- string, which would otherwise make `like '%%'` match every customer.
  v_digits := regexp_replace(v_query, '[^0-9]', '', 'g');
  if length(v_digits) > 5 and v_digits like '00966%' then
    v_digits := substr(v_digits, 6);
  elsif length(v_digits) > 3 and v_digits like '966%' then
    v_digits := substr(v_digits, 4);
  end if;
  if length(v_digits) > 1 and v_digits like '0%' then
    v_digits := substr(v_digits, 2);
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.full_name nulls last, t.id), '[]'::jsonb)
    into v_rows
    from (
      select p.id, p.full_name, p.email, p.phone_number, p.role, p.created_at, p.updated_at,
             -- 20261214120000 (audit F-X01-002): what the account holder cannot
             -- set. phone_number is mirrored from the verified login and
             -- phone_verified with it; the sign-in email is Supabase Auth's own,
             -- unique across accounts, and only counts once confirmed. The
             -- console shows these beside full_name and email, which the
             -- account holder writes.
             p.phone_verified,
             u.email                           as sign_in_email,
             (u.email_confirmed_at is not null) as sign_in_email_confirmed
        from public.profiles p
        left join auth.users u on u.id = p.id
        -- The stored number reduced to ONE comparable shape. Fall back to the
        -- bare digits when the row is not a Saudi mobile (a landline, an
        -- imported oddity, a test fixture) so those stay findable rather than
        -- dropping out of the search entirely.
        cross join lateral (
          select coalesce(
                   public.normalize_ksa_e164(p.phone_number),
                   regexp_replace(coalesce(p.phone_number, ''), '[^0-9]', '', 'g')
                 ) as hay
        ) ph
       where coalesce(p.full_name, '') ilike '%' || v_query || '%'
          or coalesce(p.email, '')     ilike '%' || v_query || '%'
          -- Exact, when a whole number was typed: no false positives at all.
          or (v_e164 is not null and ph.hay = v_e164)
          -- Forgiving, when it was not. Guarded on a non-empty fragment.
          or (v_digits <> '' and ph.hay like '%' || v_digits || '%')
       order by p.full_name nulls last, p.id
       limit v_limit
    ) t;

  return v_rows;
end $$;

comment on function public.admin_search_role_candidates(text, integer) is
  'Admin customer search by name, email or phone. Phone matching normalizes BOTH '
  'sides through normalize_ksa_e164, so +9665…, 009665…, 9665…, 05… and 5… all '
  'find the same person regardless of the shape stored in profiles.phone_number. '
  'Since 20261214120000 each row also carries phone_verified, sign_in_email and '
  'sign_in_email_confirmed, which the account holder cannot set.';


-- ============================================================================
-- Verification
-- ============================================================================
do $$
declare
  v_hash text;
  v_code text;
  v_args text;
  v_tables text[] := array['modifiers', 'modifier_groups', 'product_modifier_groups', 'branches',
                           'campaigns', 'loyalty_multipliers', 'legal_documents', 'homepage_banners',
                           'profiles', 'products', 'product_variants', 'coupons', 'categories',
                           'app_settings'];
  v_t text;
begin
  -- The trigger function did not move.
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'audit_admin_table_change')
     is distinct from '042131b25fd7417bcea9541a15dcd958' then
    raise exception 'VERIFY: audit_admin_table_change moved';
  end if;

  -- Fourteen tables, each with exactly one audit_admin_action trigger calling it.
  foreach v_t in array v_tables loop
    if (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
          join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
         where n.nspname = 'public' and c.relname = v_t and not t.tgisinternal
           and t.tgname = 'audit_admin_action' and p.proname = 'audit_admin_table_change') <> 1 then
      raise exception 'VERIFY: % has no audit_admin_action trigger', v_t;
    end if;
  end loop;

  -- No allowlisted value looks like a credential. tgargs holds both
  -- arguments NUL-separated; the first is the value allowlist.
  for v_t, v_args in
    select c.relname, split_part(encode(t.tgargs, 'escape'), '\000', 1)
      from pg_trigger t join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and t.tgname = 'audit_admin_action'
  loop
    if v_args ~* '(password|secret|token|key\M)' then
      raise exception 'VERIFY: % records a credential-like value: %', v_t, v_args;
    end if;
    -- Personal and free-text columns of the nine tables this file covers, by
    -- exact name: an append-only row cannot be erased later.
    if v_args ~* '(^|,)(full_name|email|phone|phone_number|address_en|address_ar|content_en|content_ar|description_en|description_ar|name_en|name_ar|title_en|title_ar|image_url|storage_path|lazywait_customer_id)(,|$)' then
      raise exception 'VERIFY: % records personal or free-text values: %', v_t, v_args;
    end if;
  end loop;

  -- The profiles trigger is UPDATE only and filtered on another person's row.
  if (select pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'profiles' and t.tgname = 'audit_admin_action')
     !~ 'AFTER UPDATE ON public\.profiles FOR EACH ROW WHEN \(\(\(auth\.uid\(\) IS NOT NULL\) AND \(auth\.uid\(\) IS DISTINCT FROM new\.id\)\)\)' then
    raise exception 'VERIFY: the profiles trigger is not update-only on another person''s row';
  end if;

  -- The search: post-image, grants, gate.
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'admin_search_role_candidates')
     is distinct from 'cb12a74b7694dfe62bf4386a85edf420' then
    raise exception 'VERIFY: admin_search_role_candidates is not the expected post-image';
  end if;
  if (select coalesce(p.proacl::text, '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'admin_search_role_candidates')
     is distinct from (select acl from _m20261214_acl) then
    raise exception 'VERIFY: admin_search_role_candidates''s grants changed';
  end if;
  if has_function_privilege('anon', 'public.admin_search_role_candidates(text, integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_search_role_candidates(text, integer)', 'execute') then
    raise exception 'VERIFY: admin_search_role_candidates must be callable by authenticated and not by anon';
  end if;
  v_code := 'none';
  begin
    perform public.admin_search_role_candidates('zz', 1);
  exception when others then
    v_code := sqlstate;
  end;
  if v_code is distinct from '42501' then
    raise exception 'VERIFY: admin_search_role_candidates without an administrator answered % instead of 42501', v_code;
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

drop table pg_temp._m20261214_acl;

-- ---------------------------------------------------------------------------
-- Rollback
-- ---------------------------------------------------------------------------
-- drop trigger audit_admin_action on each of the nine tables above (never on
-- the five from 20261007120000), and re-apply admin_search_role_candidates'
-- block from 20260827090000 (function, grants and comment). Audit rows already
-- written stay: the table is append-only.
