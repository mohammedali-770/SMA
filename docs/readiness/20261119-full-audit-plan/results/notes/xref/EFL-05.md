# Cross-references from EFL-05

- `lazywait-sync` depends on `aa_normalize_known_pos_failure_for_manual_resend`
  and `normalize_manual_pos_sync_notification`
  (the 2026-08-13 migration `…_manual_only_pos_resend.sql`) to neutralise its own retry
  schedule and `pos_retrying` event. Whoever audits that migration and
  `push-dispatch`: the worker's comments still describe the pre-2026-08-13
  model (F-EFL-05-003).
- `lazywait-sync` ignores read errors on `branches` and `order_items`
  (F-EFL-05-001). `_shared/__fixtures__/handlerFakes.ts` (EFL/other package)
  cannot model a failing table read, so no test can cover it today.
- `docs/LAZYWAIT.md:1113-1117` repeats the webhook's per-event handling claim
  (F-EFL-05-005), for the docs package.
- `lazywait-webhook` writes `orders.updated_at`, which
  `reap_stale_lazywait_syncs` uses as its staleness clock (F-EFL-05-009), for
  the DBM package that owns the reaper.
- `/crm/customers/search` is called by `lazywait-sync` but is absent from
  `docs/integrations/Lazywait_API_Reference.md` (F-EFL-05-007).
