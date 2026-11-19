# Cross-references from EFL-01

These are for later packages. Each item was seen while checking
`lazywait.test.ts` against the code it tests. None is an EFL-01 finding except
where one is named.

## For EFL-02 (`supabase/functions/_shared/lazywait.ts`)

- Dead exports. `classifyLazywaitError` (`:259`), `computeBackoffMs`
  (`:1080`) and `MAX_SYNC_ATTEMPTS` (`:44`) have no caller outside tests.
  `retryAfterMs` (`:1110`, `:1190`) is computed but never read. The comment at
  `:86` still reasons about `classifyLazywaitError(0)`. See F-EFL-01-002.
- `isAllowedLazywaitHost` (`:228-246`) accepts any `LAZYWAIT_ALLOWED_HOSTS`
  entry unvalidated. Measured with the entry `com`: `https://attacker.com/v1`
  resolves. The variable needs deploy-level access to set. See F-EFL-01-004
  for the test gap.
- Stale comments about `is_paid`. `:461-465` says "the live worker
  deliberately does not set it" and `:998-1000` says "`is_paid` is still NOT
  sent". The worker has set it via `posIsPaidFlag` since #503
  (`lazywait-sync/index.ts:247`, `:347`). See F-EFL-01-003.
- `lazywaitFetch` (`:1140-1207`) calls `fetch` with the default redirect mode
  and a Bearer header. Whether Deno strips `Authorization` on a cross-origin
  redirect from an allowed host was not verified. Worth an explicit
  `redirect: 'manual'` or `'error'` check. Also for X07.
- `computePosNextAttempt` (`:363-372`) matches `public.pos_next_attempt_at` on
  its offsets (read on a clone of `sma_chain_template`). The SQL helper has no
  deadline argument, so "Mirrors" at `:356` covers the offsets only.

## For EFL-05 (`supabase/functions/lazywait-sync/index.ts`)

- `reqMeta` (`:568`) is `{ order_items_count, branch_id }` today, which is
  correct. The only test guarding it is weak (F-EFL-01-001). `trimmedResponse`
  (`:562-567`) logs `posWarnings(res.data?.warnings)`. Whether POS warnings can
  echo customer fields was not checked.
- Two Create Order POSTs per attempt are possible (`:543`, `:549`, the
  `order_payments` retry). Confirm that the second fires only on the 400 the
  §5.4 POS lens names.

## For EFL-03 (`lazywaitApi.test.ts`, `lazywaitApi.ts`)

- The `items.json` fixture is not the Production item shape
  (F-EFL-01-005). The `createItem` serializer in `lazywaitApi.ts:683-699` also
  writes `category_id` and `priceWithVat`. Check it against the reference
  `:229-262`.
