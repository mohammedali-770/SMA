-- ============================================================================
-- The branch delivery minimum is judged AFTER the discount.
--
-- Owner request 2026-12-30: the delivery minimum is SAR 25, and an order that a
-- discount takes under 25 must not be deliverable. Until now both order
-- functions compared the goods BEFORE the discount, so 28.00 less the 15%
-- first-order gift was delivered for 23.80.
--
-- THE CHANGE. place_order (cash) and compute_order_snapshot (card) compare
-- `v_subtotal - v_discount`, where v_discount is the order's promo code or
-- first-order gift. The refusal's sentence says "after discount"; the part the
-- app matches, "below the branch delivery minimum", is unchanged.
--
-- UNCHANGED:
--   * the delivery fee never counts towards the minimum;
--   * pickup has no minimum;
--   * a comped customer: a comp is not a discount here (v_discount is 0), so
--     the minimum still reads the goods' real value;
--   * loyalty points do not count as a discount. They cannot be spent on a
--     delivery order while loyalty_pickup_only is on.
--   * a card checkout already open keeps the price and terms it was opened with.
--
-- EACH FUNCTION IS EDITED IN PLACE: two exact substitutions in the stored
-- definition, refused unless each matches once and the result has the expected
-- hash. Signatures and grants do not move.
--
-- THIS MOVES THE MONEY-PATH HASHES, BY INTENT. md5(pg_get_functiondef):
--   place_order             389fede58e44087478334480897b2f8e -> 456905395427c2dea28f3ba8601d7971
--   compute_order_snapshot  22e2d42935459e7bf93abb2941b56325 -> 300c59c2e7d894a00682985310b340d6
-- The pre-images were read live 2026-12-30. The file refuses anything else and
-- accepts its own post-images.
--
-- ROLLBACK: the same block with the two pairs of strings swapped.
-- ============================================================================

do $mig$
declare
  c_old  constant text := 'v_subtotal < v_branch.min_delivery_order';
  c_new  constant text := 'v_subtotal - v_discount < v_branch.min_delivery_order';
  c_mold constant text := 'Order subtotal is below the branch delivery minimum of %';
  c_mnew constant text := 'Order total after discount is below the branch delivery minimum of %';
  r      record;
  v_oid  oid;
  v_def  text;
  v_acl  text;
begin
  for r in
    select * from (values
      ('place_order',            '389fede58e44087478334480897b2f8e', '456905395427c2dea28f3ba8601d7971'),
      ('compute_order_snapshot', '22e2d42935459e7bf93abb2941b56325', '300c59c2e7d894a00682985310b340d6')
    ) as t(fn, pre, post)
  loop
    if (select count(*) from pg_proc where proname = r.fn and pronamespace = 'public'::regnamespace) <> 1 then
      raise exception 'PRECONDITION: expected exactly one %', r.fn;
    end if;
    select p.oid, pg_get_functiondef(p.oid), p.proacl::text into v_oid, v_def, v_acl
      from pg_proc p where p.proname = r.fn and p.pronamespace = 'public'::regnamespace;

    if md5(v_def) = r.post then continue; end if;
    if md5(v_def) <> r.pre then
      raise exception 'PRECONDITION: % is not the expected pre-image (%)', r.fn, md5(v_def);
    end if;
    if (length(v_def) - length(replace(v_def, c_old, ''))) <> length(c_old)
       or (length(v_def) - length(replace(v_def, c_mold, ''))) <> length(c_mold) then
      raise exception 'PRECONDITION: % does not hold each anchor exactly once', r.fn;
    end if;

    execute replace(replace(v_def, c_old, c_new), c_mold, c_mnew);

    if md5(pg_get_functiondef(v_oid)) is distinct from r.post then
      raise exception 'VERIFY: % is not the expected post-image (%)', r.fn, md5(pg_get_functiondef(v_oid));
    end if;
    if (select p.proacl::text from pg_proc p where p.oid = v_oid) is distinct from v_acl then
      raise exception 'VERIFY: the grants on % moved', r.fn;
    end if;
  end loop;
end $mig$;
