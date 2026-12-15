-- ============================================================================
-- F-DELTA-04-002: is_https_image_url refuses a URL with no host before its
-- port, a host starting with a dot, and any invisible or bidirectional
-- formatting character or no-break space, whatever the database locale; the
-- two image CHECKs enforce it on INSERT and UPDATE.
--
-- Pairs with supabase/migrations/20261215120000_image_url_check_strict.sql.
-- Every "refused" case below was ACCEPTED by the 20261124130000 helper on a
-- C.UTF-8 database (the host-less and dot-host cases on any database), so the
-- suite fails against the old body. Runs against a throwaway Postgres with the
-- whole chain applied. RAISES on any failed assertion. Fixtures are built with
-- chr(), so no invisible character sits in this file.
-- ============================================================================
begin;
set local session_replication_role = replica;  -- skip FK/triggers for fixtures

do $$
declare
  v_cat  uuid := gen_random_uuid();
  v_name text;
  v_s    text;
  v_cp   integer;
  v_bad  text[] := array[
    'https://:443/x.png',               -- port with no host
    'https://:443',
    'https://./x',                      -- the audit's dot host
    'https://.example.test/a.png',
    'https://example.test:/a.png',      -- empty port
    'https://example.test:abc/a.png',   -- not a port
    'https://example.test:123456/a.png',
    'https://[::1]/a.png'];             -- IPv6 literal: a colon in the host
  -- The code points the audit named (U+00A0, U+200E, U+200F, U+202A-U+202E,
  -- U+2066-U+2069), and the rest of the list the migration states.
  v_cps  integer[] := array[160, 8206, 8207, 8234, 8235, 8236, 8237, 8238,
                            8294, 8295, 8296, 8297,
                            128, 133, 159, 1564, 5760, 8192, 8202, 8203, 8204,
                            8205, 8232, 8233, 8239, 8287, 8288, 8292, 12288, 65279];
  v_good text[] := array[
    'https://example.test:443/a.png',
    'https://example.test:8443/a.png?w=600&h=400#top',
    'https://abc.supabase.co/storage/v1/object/public/product-images/products/1-2.webp',
    'https://images.unsplash.com/photo-1627662236973-4f8259149f71?auto=format&fit=crop&w=600&h=400&q=80',
    'https://example.test/' || chr(1605) || chr(1606) || chr(1610) || chr(1608) || '.png',
    'https://a',
    -- the length limit, with a port and a query: exactly 2048 characters
    'https://example.test:8443/a.png?x=' || repeat('a', 2014)];
begin
  if length(v_good[array_length(v_good, 1)]) <> 2048 then
    raise exception '0. the long fixture is % characters, not 2048', length(v_good[array_length(v_good, 1)]);
  end if;
  if public.is_https_image_url(v_good[array_length(v_good, 1)] || 'a') is distinct from false then
    raise exception '0. 2049 characters must be refused';
  end if;

  -- ---- 1. the helper --------------------------------------------------------
  foreach v_s in array v_good loop
    if public.is_https_image_url(v_s) is distinct from true then
      raise exception '1. a valid URL was refused: %', left(v_s, 60);
    end if;
  end loop;
  foreach v_s in array v_bad loop
    if public.is_https_image_url(v_s) is distinct from false then
      raise exception '1. accepted %', v_s;
    end if;
  end loop;
  foreach v_cp in array v_cps loop
    if public.is_https_image_url('https://exa' || chr(v_cp) || 'mple.test/a.png') is distinct from false then
      raise exception '1. U+% accepted in the host', upper(lpad(to_hex(v_cp), 4, '0'));
    end if;
    if public.is_https_image_url('https://example.test/a' || chr(v_cp) || 'b.png') is distinct from false then
      raise exception '1. U+% accepted in the path', upper(lpad(to_hex(v_cp), 4, '0'));
    end if;
    if public.is_https_image_url('https://example.test/a.png?q=' || chr(v_cp)) is distinct from false then
      raise exception '1. U+% accepted in the query', upper(lpad(to_hex(v_cp), 4, '0'));
    end if;
    if public.is_https_image_url('https://example.test/a.png#' || chr(v_cp)) is distinct from false then
      raise exception '1. U+% accepted in the fragment', upper(lpad(to_hex(v_cp), 4, '0'));
    end if;
  end loop;

  -- ---- 2. the CHECKs enforce it -----------------------------------------------
  insert into public.categories(id, name_en, name_ar) values (v_cat, 'C', 'C');
  insert into public.products(category_id, name_en, name_ar, price, image_url)
  select v_cat, 'P-good-' || g.i, 'P', 1, g.u from unnest(v_good) with ordinality as g(u, i);
  insert into public.homepage_banners(image_url) select u from unnest(v_good) as g(u);
  insert into public.products(category_id, name_en, name_ar, price, image_url)
  values (v_cat, 'P-target', 'P', 1, null);
  insert into public.homepage_banners(image_url, title_en) values ('https://example.test/a.png', 'B-target');

  foreach v_s in array v_bad || array['https://example.test/a' || chr(8238) || 'b.png',
                                       'https://example.test/a' || chr(160) || 'b.png',
                                       'https://example.test/a' || chr(8206) || 'b.png'] loop
    begin
      insert into public.products(category_id, name_en, name_ar, price, image_url)
      values (v_cat, 'P-bad', 'P', 1, v_s);
      raise exception '2. products INSERT accepted %', v_s;
    exception when check_violation then
      get stacked diagnostics v_name = constraint_name;
      if v_name is distinct from 'products_image_url_safe' then
        raise exception '2. wrong constraint % for products INSERT', v_name;
      end if;
    end;
    begin
      update public.products set image_url = v_s where name_en = 'P-target';
      raise exception '2. products UPDATE accepted %', v_s;
    exception when check_violation then null;
    end;
    begin
      insert into public.homepage_banners(image_url) values (v_s);
      raise exception '2. banner INSERT accepted %', v_s;
    exception when check_violation then
      get stacked diagnostics v_name = constraint_name;
      if v_name is distinct from 'homepage_banners_image_url_safe' then
        raise exception '2. wrong constraint % for banner INSERT', v_name;
      end if;
    end;
    begin
      update public.homepage_banners set image_url = v_s where title_en = 'B-target';
      raise exception '2. banner UPDATE accepted %', v_s;
    exception when check_violation then null;
    end;
  end loop;

  -- ---- 3. the constraints were re-added validated, definitions unchanged ----
  if (select count(*) from pg_constraint
       where contype = 'c' and convalidated
         and ((conrelid = 'public.products'::regclass and conname = 'products_image_url_safe'
               and pg_get_constraintdef(oid) = 'CHECK (((image_url IS NULL) OR (image_url = ''''::text) OR is_https_image_url(image_url)))')
           or (conrelid = 'public.homepage_banners'::regclass and conname = 'homepage_banners_image_url_safe'
               and pg_get_constraintdef(oid) = 'CHECK (is_https_image_url(image_url))'))) <> 2 then
    raise exception '3. the two image CHECKs are not both present, validated and unchanged';
  end if;

  raise notice 'image_url_check_strict_test: all assertions passed';
end $$;

rollback;
