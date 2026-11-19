# Claims checked in EFL-02

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| `POS_RETRY_OFFSETS_MIN` mirrors `public.pos_next_attempt_at` | `lazywait.ts:58-64`, `:357` | true | SQL offsets 0/1/3/6/9 in the 2026-07-21 `…_lazywait_confirmation_lifecycle.sql:436-443` |
| `STALE_SYNC_TIMEOUT_MINUTES` "must match the RPC default" | `lazywait.ts:72-74` | true | `p_timeout_minutes integer default 10`, same file `:468` |
| Per-order network budget is "8s CRM + 15s Create Order" | `lazywait.ts:70-71` | stale | 400-retry adds a second 15 s call (F-EFL-02-009) |
| `DEFAULT_BASE_URL`'s remaining `??` consumer is `paymentSync.ts` | `lazywait.ts:36-41` | false | `paymentSync.ts:14-17` imports no Lazywait module (F-EFL-02-002) |
| The live base URL is pinned as passing in `lazywait.test.ts` | `lazywait.ts:167-168` | true | `lazywait.test.ts:1044-1045`, `:1108` |
| The placeholder fix is pinned by `IntegrationCard.test.ts` | `lazywait.ts:111-113` | true | `src/components/admin/IntegrationCard.test.ts:30` |
| Changing `LAZYWAIT_ALLOWED_HOSTS` requires a deploy | `lazywait.ts:223-226` | false | Supabase docs: secrets are read immediately (F-EFL-02-003) |
| The allowlist is not evadable by redirects | `lazywait.ts:205-207` | partly | first hop only; `fetch` follows redirects (F-EFL-02-004) |
| The live worker does not set `is_paid` | `lazywait.ts:462-465`, `:998` | false | `lazywait-sync/index.ts:347` (F-EFL-02-001) |
| `order_payments[]` is not populated by the caller | `lazywait.ts:867-870` | false | `lazywait-sync/index.ts:539` (F-EFL-02-001) |
| `posLineName` mirrors `orderLineLabel` | `lazywait.ts:775-778` | true (minor: also trims base) | `apps/mobile/src/utils/format.ts:114-122` |
| `price + Σ(addon.price × addon.quantity) === unitPrice` | `lazywait.ts:434-435`, `:711` | true for the bare line | probe: 25 + 5 × 1 = 30; per-unit semantics unknown (F-EFL-02-010) |
| The token never appears in logs | `lazywait.ts:10-11`, `:1103` | true in module | the token is used only in the `Authorization` header (`:1173`); the module logs nothing |
