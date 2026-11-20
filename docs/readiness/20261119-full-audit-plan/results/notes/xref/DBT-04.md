# DBT-04 cross-references (suite to function map, and gaps)

Measured on clones of `sma_chain_template` at the pinned commit. Every grep
below was checked on a known positive first (see `findings/DBT-04.md`).

## Suite to function map

| Suite                                 | Functions and objects it executes                                                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `branch_availability_snooze_test`     | `set_product_snooze`, `clear_product_snooze`, `branch_availability_sweep`, `place_order` (cash pickup), triggers `emit_branch_availability_event`, `normalize_branch_availability`; grants on `branch_availability_events` |
| `branch_delivery_control_test`        | `set_branch_delivery_zone`, `set_branch_delivery_pause`, `clear_branch_delivery_pause`, `admin_add_delivery_area`, `set_delivery_area_disabled`, `admin_upsert_branch_working_hours`, the sweeper, `place_order` (both types) |
| `branch_delivery_requests_test`       | `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `cancel_branch_delivery_request`, `set_branch_delivery_pause` (via accept); RLS `bdr_select_ops` (customer read only)                                     |
| `branch_reference_entries_test`       | `admin_upsert_branch_reference`, `branch_reference_reveal`, `admin_delete_branch_reference`, Vault stub; RLS `bre_select_ops`, `brr_select_admin`; check constraint on `branch_reference_entries`                            |
| `branch_variant_availability_test`    | `place_order`, `compute_order_snapshot`, `set_variant_snooze`, `clear_variant_snooze`, the sweeper; direct writes to `branch_variant_availability` as superuser                                                              |

## Functions called by shipped clients that no suite executes

- `public.clear_delivery_area_disabled(uuid)`: defined
  migration `20260820_120500` (`..._branch_delivery_rpcs.sql`) line 154, called
  `src/lib/opsApi.ts:476`. No file in `supabase/tests/` names it.
- `public.admin_update_delivery_area(...)`: defined `20260820_120500:270`,
  called `src/lib/branchConfigApi.ts:127`. No suite.
- `public.admin_delete_delivery_area(uuid)`: defined `20260820_120500:302`,
  called `src/lib/branchConfigApi.ts:135`. No suite.
- `app_settings.variant_closing_enabled`: no suite names it (the flag gates
  the console only, not the RPC; see F-DBM-29-001).

## For later packages

- All RPC calls in these five suites run as the superuser (F-DBT-04-007).
  Any claim elsewhere that "the paired suite proves the client can call X"
  should be checked against that: EXECUTE grants to `authenticated` are not
  exercised by these suites.
- `cancel_branch_delivery_request` returns a constant `status: cancelled`
  rather than the row's state (`resolve` likewise returns literals). Client
  code that trusts the returned status (console, `src/lib/opsApi.ts`) should
  be read with that in mind.
- The delivery audit trail (`branch_delivery_events` pause/resume rows) is
  guarded only by `branch_delivery_requests_test` CASE 10 (F-DBT-04-001).
