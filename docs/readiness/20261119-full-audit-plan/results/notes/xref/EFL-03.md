# Cross-references from EFL-03

Seen while auditing `lazywaitApi.ts` and its tests. None is an EFL-03 finding
except where one is named.

## For EFL-02 (`supabase/functions/_shared/lazywait.ts`)

- `buildCreateOrderPayload` refuses a delivery fee on pickup (`:1017`), but the
  comment at `:996-998` still says "`is_paid` is still NOT sent", already
  recorded by EFL-01 (F-EFL-01-003).
- `lazywaitFetch` (`:1140-1207`) is the only transport, and the typed client
  adds nothing to it: redirect handling is as EFL-01 noted.

## For EFL-04 and EFL-05 (`posPaidFlag.ts`, `lazywait-sync/index.ts`)

- The worker attaches `order_payments` at `lazywait-sync/index.ts:539` and
  resends once without it only when `res.status === 400` (`:544-550`). The typed
  client has neither, so `docs/LAZYWAIT.md:1245-1247` ("cannot drift from the
  worker's payload") overstates (F-EFL-03-004).
- `lazywait-sync/index.ts:35` returns `json({ status: 'disabled', reason: ... })`
  before the base-URL guard. That line is what makes the wiring tripwire's
  early-return regex pass on its own (F-EFL-03-001).

## For the catalog and admin packages (`lazywait-catalog`, `src/**` mapping UI)

- `lazywait-catalog/index.ts` uses `lazywaitFetch` directly and does not use the
  typed client's `listItems` and the like. The product, category and add-on
  write builders in `lazywaitApi.ts:681-845` have no caller; their field names
  differ from the observed item shape (F-EFL-03-010).

## For X07 (outbound requests)

- No deployed code path reaches `/pos/orders/void-all`, the bulk-delete
  endpoints or `/pos/orders/update-online-payment`. A grep for those four path
  strings over every `.sql` and non-test `.ts` file under `supabase/` matched
  `lazywaitApi.ts` (the positive control) and, otherwise, only comments:
  `moyasarVerify.ts:509`, `posPaidFlag.ts:63`, `:71`, `:77` and
  `paymentSync.ts:10`, each saying the update-online-payment call was removed.
  No migration names them, so `pg_net` does not call them by these paths.

## For CI (`CIW-*`)

- `deno check` covers only `supabase/functions/*/index.ts`
  (`production-gates.yml:113`), so a `_shared` module no handler imports is
  never typechecked (F-EFL-03-002).
