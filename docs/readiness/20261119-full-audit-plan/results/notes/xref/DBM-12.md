# Cross-references: DBM-12

- `operations_health_snapshot_internal`: the order-flow block written here
  (`where c > 0` baseline) is carried verbatim into the effective
  20261016120000:1886-1911. Any package auditing 20260820150000, 20260820160000,
  20260925120000, 20261003120000, 20261013120000 or 20261016120000 inherits
  F-DBM-12-001 and the email-card half of F-DBM-12-004.
- `operations_alerts_derive`: the `order_flow:health` arm (20260807170000:243-259)
  survives into 20260914120000. The platform-rollup duplication (F-DBM-12-005)
  is fixed there.
- `operations_alerts_render_event`: the payment label `Payment / Tap` here is
  `Payment / Moyasar` in the effective 20261003120000.
- `operations_health_overall_state(text,text,text,text)` (20260722100000:18):
  no effective caller; only `supabase/tests/operations_health_center_test.sql`
  uses it (F-DBM-12-006).
- `admin_set_order_status`: the transition table (20260810100000:58-66) is
  unchanged in the effective 20260918120000:601. Its client mirror is
  `src/context/AppContext.tsx:256-262`. Neither is order-type aware
  (F-DBM-12-003). `push-dispatch/index.ts:99-101` sends the delivery copy for
  `out_for_delivery` without a type check. That should be confirmed in the
  EFP or push package.
- `order_integrity_health_summary` (effective here): the "no exit for a
  delivered and blocked order" half of F-DBM-12-002 needs the console's order
  and POS actions checked (src/components/admin) and every `public` function
  that writes `lazywait_sync_state` enumerated (X04).
