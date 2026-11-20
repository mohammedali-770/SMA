# MLB-01 cross-references

- `apps/mobile/src/lib/catalogSelect.ts` lists 80 columns over `branches`,
  `categories`, `products`, `product_variants`, `modifier_groups`, `modifiers`
  and `app_settings`. All exist and are SELECT-granted to anon and
  authenticated on the chain clone. Any migration that drops, renames or
  column-revokes one of them blanks the menu on every installed build
  (`catalogSelect.ts:10-13`). DBM and X01 readers: check this list before
  calling a column revoke harmless.
- `app_settings.payment_updated_by` is kept out of the app's select only by
  convention (`APP_SETTINGS_NEVER_SELECTED`); anon can still read it
  (F-DBM-02-007).
- `services/api.ts:147` and `:154` read `branch_product_availability` and
  `branch_modifier_availability` with `select('*')` (not covered by the
  catalog contract test). `mappers.ts` ignores their `snoozed_until`, while
  `place_order` lapses it (F-MLB-01-003). The sweeper is
  `branch-availability-sweep`, every minute.
- `place_customer_order`'s refusal sentences are matched literally by
  `lib/errors/userMessage.ts:95-101`. The effective definition is
  `20261012120000_cancelled_orders_guard.sql`, but the drift test reads
  `20261005120000` (F-MLB-01-005). A wording change to those four sentences
  is a customer-copy change.
- Every Edge Function call from the app goes through
  `regionalFunction()`, so it carries `?forceFunctionRegion=eu-central-1`.
  The functions' CORS allow-headers (`_shared/cors.ts:4`) do not include
  `x-region`.
- Edge Function transport failures reach the app's classifier as fixed
  functions-js sentences and classify as `unknown` (F-MLB-01-002; compare
  F-MAU-01-003 and F-MCO-01-001).
