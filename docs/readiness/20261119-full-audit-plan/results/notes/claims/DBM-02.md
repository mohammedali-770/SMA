# Claims checked in DBM-02

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| "Idempotent: guarded so it can be re-applied safely." | `20260708130000_lazywait_integration.sql:17` | false | line 62 skips every pending order on a re-apply (F-DBM-02-004) |
| "Fast admin lookups / dedupe of the mapping." | `20260708130000_lazywait_integration.sql:31` | false for "dedupe" | the indexes are not unique (F-DBM-02-008) |
| The 10-minute lease is "comfortably longer than the worker's per-order network budget" | `20260708140000_lazywait_stale_reap.sql:35-37` | incomplete | the claim flips a batch of up to 100 at once (F-DBM-02-005) |
| "identical body ... with ONE change" | `20260708160000_sec_coupon_usage_race.sql:10-17` | true | `diff` against `20260707121400` shows only the coupon bump |
| "Pure `create or replace` with the SAME body" | `20260709120000_sec_trigger_search_path.sql:13-16` | true | bodies match `20260707120000_extensions_enums_helpers.sql:35-42` and `20260707120500_orders.sql:73-84` line for line; only `set search_path = public` is added |
| "orders are only ever inserted via the SECURITY DEFINER place_order" | `20260709120000_sec_trigger_search_path.sql:9-10` | stale | `insert_order_from_snapshot` also inserts orders today |
| "a Lazywait item with no usable price_with_vat is imported INACTIVE" | `20260709130000_import_lazywait_catalog.sql:14-15` | true for this body | `:90-93` |
| "paid is only ever set by the service-role confirm_order_payment" | `20260709140000_payment_methods.sql:12-13` | unknown | an admin RLS update path on `orders` was not checked (X03) |
| "secrets-configured BOOLEAN — never the secret" | `20260708150000_lazywait_catalog_mapping.sql:22` | true | `:220-227`, only a boolean is returned |
