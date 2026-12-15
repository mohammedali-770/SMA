-- ============================================================================
-- is_https_image_url does what its header promised (audit F-DELTA-04-002, low).
--
-- THE DEFECT. 20261124130000_catalog_image_url_checks.sql defines "an https
-- URL" as: the scheme https, a host that is not empty and carries no userinfo,
-- no whitespace or control character anywhere, no backslash in the host. Its
-- pattern,
--   ^https://[^[:space:][:cntrl:]/?#@\\]+([/?#][^[:space:][:cntrl:]]*)?$
-- treats a port as part of the host, so `https://:443/x.png` (no host at all)
-- and `https://./x` passed; and it excludes only the POSIX space and control
-- classes, whose members outside ASCII depend on the database's locale. On a
-- C.UTF-8 database the audit measured U+200E and U+202E (bidi marks and
-- overrides) and U+00A0 (no-break space) all passing. The Production
-- collation was not read, so which of them pass there is unknown; this file
-- makes the answer independent of it.
--
-- THE CHANGE. public.is_https_image_url(text) is redefined, same signature,
-- same language (sql), IMMUTABLE, PARALLEL SAFE, not strict, search_path
-- pinned to empty, so `create or replace` keeps the function's oid, its ACL
-- (asserted) and its callers' bindings. The new pattern:
--   * the host is at least one character, does not START with `.`, and holds
--     no `:` -- so a port needs a host before it, and is written `:` and 1 to
--     5 digits; `https://host:/x` and `https://host:abc/x` are refused;
--   * every character after `https://` excludes, besides [:space:] and
--     [:cntrl:], an explicit Unicode list that does not depend on the locale:
--       U+0080-U+009F  C1 controls             U+00A0         no-break space
--       U+061C         Arabic letter mark      U+1680         Ogham space mark
--       U+2000-U+200A  spaces                  U+200B-U+200F  zero-width, LRM, RLM
--       U+2028-U+2029  line/para separators    U+202A-U+202E  bidi embeddings/overrides
--       U+202F         narrow no-break space   U+205F         medium math space
--       U+2060-U+2064  word joiner, invisible operators
--       U+2066-U+2069  bidi isolates           U+3000         ideographic space
--       U+FEFF         zero-width no-break space / BOM
--     It contains the twelve bidi characters 20261005120000 refuses in names,
--     every Unicode White_Space character, and the invisible format characters.
--   * unchanged: https only (case-insensitive), 9 to 2048 characters, no `@`
--     or backslash in the host, NULL and '' are false.
-- CONSEQUENCE, stated: an IPv6 literal host (`https://[::1]/a.png`) is now
-- refused, because the host may not hold `:`. No image URL in this product is
-- one; an administrator who needs one is told by the CHECK.
--
-- The characters are written as \uXXXX regex escapes so no invisible character
-- sits in this file. An inline apply has decoded such escapes before (CLAUDE.md
-- section 8, rows 111 and 115), so every hash below is taken over a CANONICAL
-- form of prosrc in which each such literal character is put back as its
-- escape; both forms are the same regex in PostgreSQL.
--
-- RE-VALIDATING THE CHECKS. Two validated CHECKs call the helper:
-- products_image_url_safe and homepage_banners_image_url_safe (the third,
-- homepage_banners_action_value_safe, does not call it and is not touched).
-- PostgreSQL never re-checks stored rows when a function a CHECK calls is
-- redefined, and `ALTER TABLE ... VALIDATE CONSTRAINT` is a no-op on a
-- constraint that is already valid. So after the redefinition this file DROPS
-- and RE-ADDS both constraints, validated, with the identical definition text:
-- PostgreSQL itself then scans every row against the new rule, and
-- pg_constraint.convalidated means "checked against the current helper". The
-- cost is an ACCESS EXCLUSIVE lock on products and homepage_banners for the
-- scan of two small tables, inside the apply's transaction. A query-only
-- assertion would have left convalidated resting on this file's word rather
-- than on the server's scan; the two are combined instead, as below.
--
-- WHY THE APPLY COUNTS FIRST, as 20261124130000 did: a row that fails the new
-- rule would make the re-add fail with a bare 23514. Section 1 counts such
-- rows per table BEFORE anything is redefined, using a pg_temp copy of the new
-- body (asserted identical to the public one after section 2), and refuses
-- with the counts, never a value. Nothing is changed by a refusal.
--
-- NOT CHANGED: no row is written; import_lazywait_catalog is not redefined (it
-- calls the helper by name and gets the stricter rule: a POS photo holding one
-- of these characters is now ignored rather than stored); no money-path
-- function; no client code (the console and the app hold no copy of this
-- rule). NO DEPLOY IMPLIED.
--
-- PRE-IMAGE (live = repository; the ledger's stored body for 20261124130000):
--   md5(prosrc)                       bd60fcadc01a5804d037d5f121084de3
--   md5(pg_get_functiondef)           39532ef59da147198cfacbbd7195085e
--   normalized md5 (comments and whitespace removed) aef1f14782d28ad99116f13f64b80e6e
-- The file refuses anything else and accepts its own post-image, so a replay
-- of the chain is a no-op rather than a refusal.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Helpers for this apply (pg_temp, dropped at the end)
-- ---------------------------------------------------------------------------
-- Puts back as \uXXXX every escaped character this file's pattern names that a
-- transport may have decoded, so a hash compares the regex, not its spelling.
create or replace function pg_temp.m20261215_canon(p text)
returns text
language plpgsql
immutable
as $$
declare
  v  text := p;
  cp integer;
begin
  foreach cp in array array[128, 160, 1564, 5760, 8192, 8207, 8232, 8239,
                            8287, 8292, 8294, 8297, 12288, 65279] loop
    v := replace(v, chr(cp), '\u' || lpad(to_hex(cp), 4, '0'));
  end loop;
  return v;
end $$;

create or replace function pg_temp.m20261215_norm(p text)
returns text
language sql
immutable
as $$
  select md5(regexp_replace(regexp_replace(pg_temp.m20261215_canon(p), '--[^\n]*', '', 'g'), '\s+', '', 'g'))
$$;

-- The new body, once, under a temporary name, so section 1 can count with the
-- rule before the public helper changes. Section 4 asserts the two are equal.
create or replace function pg_temp.m20261215_is_https_image_url(p_url text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(
    pg_catalog.length(p_url) between 9 and 2048
    and p_url ~* '^https://[^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff/?#@\\:.][^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff/?#@\\:]*(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff]*)?$',
    false)
$$;

-- ---------------------------------------------------------------------------
-- 1. Preconditions: the pre-image, and no existing row fails the new rule
-- ---------------------------------------------------------------------------
do $$
declare
  v_n        integer;
  v_products integer;
  v_images   integer;
begin
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'is_https_image_url';
  if v_n <> 1 then
    raise exception 'PRECONDITION: expected exactly one is_https_image_url, found %', v_n;
  end if;
  if to_regprocedure('public.is_https_image_url(text)') is null then
    raise exception 'PRECONDITION: is_https_image_url(text) does not exist';
  end if;
  if (select pg_temp.m20261215_norm(p.prosrc) from pg_proc p
       where p.oid = 'public.is_https_image_url(text)'::regprocedure)
     not in ('aef1f14782d28ad99116f13f64b80e6e', '2b50266d0844332eb3bd72e6943f1f6d') then
    raise exception 'PRECONDITION: is_https_image_url is neither the 20261124130000 body nor this file''s result';
  end if;
  if (select count(*) from pg_constraint
       where (conrelid, conname) in (('public.products'::regclass, 'products_image_url_safe'),
                                     ('public.homepage_banners'::regclass, 'homepage_banners_image_url_safe'))
         and contype = 'c' and convalidated) <> 2 then
    raise exception 'PRECONDITION: the two image CHECKs from 20261124130000 are not both present and validated';
  end if;

  select count(*) into v_products from public.products
   where not (image_url is null or image_url = '' or pg_temp.m20261215_is_https_image_url(image_url));
  select count(*) into v_images from public.homepage_banners
   where not pg_temp.m20261215_is_https_image_url(image_url);
  if v_products + v_images > 0 then
    raise exception
      'existing rows would fail the stricter image URL rule (products.image_url: %, homepage_banners.image_url: %). Read them read-only, fix them, then apply this file. Nothing was changed.',
      v_products, v_images;
  end if;
end $$;

-- What sections 3 and 4 compare against: the helper's ACL and the two
-- constraints' oids before the change.
drop table if exists pg_temp._m20261215_before;
create temp table _m20261215_before as
  select (select coalesce(p.proacl::text, '') from pg_proc p
           where p.oid = 'public.is_https_image_url(text)'::regprocedure) as acl,
         (select oid from pg_constraint where conrelid = 'public.products'::regclass
             and conname = 'products_image_url_safe') as products_con,
         (select oid from pg_constraint where conrelid = 'public.homepage_banners'::regclass
             and conname = 'homepage_banners_image_url_safe') as banners_con;

-- ---------------------------------------------------------------------------
-- 2. The helper
-- ---------------------------------------------------------------------------
create or replace function public.is_https_image_url(p_url text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(
    pg_catalog.length(p_url) between 9 and 2048
    and p_url ~* '^https://[^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff/?#@\\:.][^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff/?#@\\:]*(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]\u0080-\u00a0\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u2069\u3000\ufeff]*)?$',
    false)
$$;

comment on function public.is_https_image_url(text) is
  'True for an https URL of 9 to 2048 characters whose host is not empty, does not start with a dot and carries no userinfo, backslash or colon (a port is :1-5 digits after the host), with no whitespace, control, no-break-space, zero-width or bidirectional formatting character anywhere (an explicit Unicode list, independent of the locale). NULL and the empty string are false. Used by the image_url CHECKs and by import_lazywait_catalog. F-X10-002; tightened by 20261215120000 (F-DELTA-04-002).';

-- ---------------------------------------------------------------------------
-- 3. Re-validate the two CHECKs that call it
-- ---------------------------------------------------------------------------
-- Dropped and re-added validated, with the definition text of 20261124130000,
-- so the server scans every row against the helper as it now is (VALIDATE
-- CONSTRAINT would not: both are already valid). Section 1 has shown no row
-- fails; if one did, the re-add would refuse with 23514 and the apply rolls
-- back.
alter table public.products drop constraint if exists products_image_url_safe;
alter table public.products
  add constraint products_image_url_safe
  check (image_url is null or image_url = '' or public.is_https_image_url(image_url));

alter table public.homepage_banners drop constraint if exists homepage_banners_image_url_safe;
alter table public.homepage_banners
  add constraint homepage_banners_image_url_safe
  check (public.is_https_image_url(image_url));

-- ---------------------------------------------------------------------------
-- 4. Self-verification (outcomes; the probes write nothing that survives)
-- ---------------------------------------------------------------------------
do $$
declare
  v_hash text;
  v_def  text;
  v_name text;
  v_code text;
  v_s    text;
  v_cp   integer;
  v_good text[] := array[
    'https://example.test/a.jpg',
    'https://abc.supabase.co/storage/v1/object/public/product-images/products/1-2.webp',
    'HTTPS://EXAMPLE.TEST/A.JPG',
    'https://example.test',
    'https://a',
    'https://example.test:443/a.png',
    'https://example.test:8443/a?x=1#y',
    'https://example.test?w=600&h=400',
    'https://cdn.example.test/a%20b.png',
    'https://images.unsplash.com/photo-1627662236973-4f8259149f71?auto=format&fit=crop&w=600&h=400&q=80',
    'https://example.test/' || chr(1605) || chr(1606) || chr(1610) || chr(1608) || '.png',  -- Arabic letters
    'https://example.test/' || repeat('a', 2027)];                                         -- 2048
  v_bad  text[] := array[
    'http://example.test/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA',
    '//example.test/a.jpg', 'https://', 'https:///a.jpg',
    'https://user@example.test/a.jpg', 'https://example.test\evil.test/a.jpg',
    'https://exa mple.test/a.jpg', 'https://example.test/a b.jpg',
    ' https://example.test/a.jpg', 'https://example.test/a.jpg ', '', 'x',
    'https://example.test/' || repeat('a', 2028),                                           -- 2049
    -- F-DELTA-04-002
    'https://:443/x.png', 'https://./x', 'https://.example.test/a.png',
    'https://example.test:/a.png', 'https://example.test:abc/a.png',
    'https://example.test:123456/a.png', 'https://[::1]/a.png'];
  -- Every code point the pattern names, both ends of each range and one inside.
  v_cps  integer[] := array[128, 133, 159, 160, 1564, 5760, 8192, 8202, 8203, 8205,
                            8206, 8207, 8232, 8233, 8234, 8238, 8239, 8287, 8288,
                            8292, 8294, 8297, 12288, 65279];
begin
  -- 4.1 One overload, same shape as before.
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'is_https_image_url') <> 1 then
    raise exception 'VERIFY: expected one is_https_image_url';
  end if;
  if not exists (select 1 from pg_proc p join pg_language l on l.oid = p.prolang
                  where p.oid = 'public.is_https_image_url(text)'::regprocedure
                    and l.lanname = 'sql' and p.provolatile = 'i' and p.proparallel = 's'
                    and not p.proisstrict and not p.prosecdef
                    and p.prorettype = 'boolean'::regtype
                    and p.proconfig = array['search_path=""']) then
    raise exception 'VERIFY: is_https_image_url is not sql, immutable, parallel safe, non-strict, invoker, boolean, search_path=""';
  end if;

  -- 4.2 The post-image, and the guard in section 1 counted with the same body.
  if (select pg_temp.m20261215_norm(p.prosrc) from pg_proc p
       where p.oid = 'public.is_https_image_url(text)'::regprocedure)
     is distinct from '2b50266d0844332eb3bd72e6943f1f6d' then
    raise exception 'VERIFY: is_https_image_url is not the expected post-image';
  end if;
  if (select md5(pg_temp.m20261215_canon(p.prosrc)) from pg_proc p
       where p.oid = 'public.is_https_image_url(text)'::regprocedure)
     is distinct from (select md5(pg_temp.m20261215_canon(p.prosrc)) from pg_proc p
       where p.oid = 'pg_temp.m20261215_is_https_image_url(text)'::regprocedure) then
    raise exception 'VERIFY: the body section 1 counted with is not the body installed';
  end if;

  -- 4.3 Grants unchanged, as outcomes. A CHECK runs as the writing role, so
  -- every role that writes these tables keeps EXECUTE.
  if (select coalesce(p.proacl::text, '') from pg_proc p
       where p.oid = 'public.is_https_image_url(text)'::regprocedure)
     is distinct from (select acl from _m20261215_before) then
    raise exception 'VERIFY: is_https_image_url''s grants changed';
  end if;
  if not has_function_privilege('anon', 'public.is_https_image_url(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.is_https_image_url(text)', 'execute')
     or not has_function_privilege('service_role', 'public.is_https_image_url(text)', 'execute') then
    raise exception 'VERIFY: a client role lost EXECUTE on is_https_image_url';
  end if;

  -- 4.4 Behaviour, by calling it. Fixtures built with chr(), so no transport
  -- can change what is tested.
  foreach v_s in array v_good loop
    if public.is_https_image_url(v_s) is distinct from true then
      raise exception 'VERIFY: is_https_image_url must accept %', left(v_s, 60);
    end if;
  end loop;
  foreach v_s in array v_bad loop
    if public.is_https_image_url(v_s) is distinct from false then
      raise exception 'VERIFY: is_https_image_url must refuse %', left(v_s, 60);
    end if;
  end loop;
  if public.is_https_image_url(null) is distinct from false then
    raise exception 'VERIFY: is_https_image_url(NULL) must be false';
  end if;
  foreach v_cp in array v_cps loop
    if public.is_https_image_url('https://exa' || chr(v_cp) || 'mple.test/a.png') is distinct from false
       or public.is_https_image_url('https://example.test/a' || chr(v_cp) || 'b.png') is distinct from false
       or public.is_https_image_url('https://example.test/a.png?x=' || chr(v_cp)) is distinct from false then
      raise exception 'VERIFY: U+% is not refused in the host, the path and the query', upper(lpad(to_hex(v_cp), 4, '0'));
    end if;
  end loop;

  -- 4.5 Both CHECKs were re-added (new oids), are validated, read as before.
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
   where c.conrelid = 'public.products'::regclass and c.conname = 'products_image_url_safe'
     and c.contype = 'c' and c.convalidated
     and c.oid is distinct from (select products_con from _m20261215_before);
  if v_def is distinct from 'CHECK (((image_url IS NULL) OR (image_url = ''''::text) OR is_https_image_url(image_url)))' then
    raise exception 'VERIFY: products_image_url_safe is not re-added and validated as before: %', coalesce(v_def, 'NULL');
  end if;
  v_def := null;
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
   where c.conrelid = 'public.homepage_banners'::regclass and c.conname = 'homepage_banners_image_url_safe'
     and c.contype = 'c' and c.convalidated
     and c.oid is distinct from (select banners_con from _m20261215_before);
  if v_def is distinct from 'CHECK (is_https_image_url(image_url))' then
    raise exception 'VERIFY: homepage_banners_image_url_safe is not re-added and validated as before: %', coalesce(v_def, 'NULL');
  end if;

  -- 4.6 The CHECKs enforce the new rule: rolled-back probes, each expected to
  -- stop at the CHECK (no BEFORE INSERT trigger on either table; the AFTER
  -- audit trigger is never reached).
  foreach v_s in array array['https://:443/x.png', 'https://example.test/a' || chr(8238) || 'b.png'] loop
    v_code := 'none'; v_name := null;
    begin
      insert into public.homepage_banners(image_url) values (v_s);
      raise exception 'm20261215 probe inserted';
    exception when others then
      v_code := sqlstate;
      get stacked diagnostics v_name = constraint_name;
    end;
    if v_code is distinct from '23514' or v_name is distinct from 'homepage_banners_image_url_safe' then
      raise exception 'VERIFY: homepage_banners accepted or refused differently (% %)', v_code, v_name;
    end if;
    v_code := 'none'; v_name := null;
    begin
      insert into public.products(category_id, name_en, name_ar, price, image_url)
      values (gen_random_uuid(), 'm20261215 probe', 'm20261215 probe', 1, v_s);
      raise exception 'm20261215 probe inserted';
    exception when others then
      v_code := sqlstate;
      get stacked diagnostics v_name = constraint_name;
    end;
    if v_code is distinct from '23514' or v_name is distinct from 'products_image_url_safe' then
      raise exception 'VERIFY: products accepted or refused differently (% %)', v_code, v_name;
    end if;
  end loop;

  -- 4.7 The money path is not touched.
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

drop table pg_temp._m20261215_before;
drop function pg_temp.m20261215_is_https_image_url(text);
drop function pg_temp.m20261215_norm(text);
drop function pg_temp.m20261215_canon(text);

-- ---------------------------------------------------------------------------
-- Rollback
-- ---------------------------------------------------------------------------
-- Re-apply section 1's helper and comment from 20261124130000. The two CHECKs
-- need nothing: a looser rule accepts every row the stricter one did.
