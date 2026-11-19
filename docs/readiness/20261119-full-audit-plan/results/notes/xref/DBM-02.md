# Cross-references from DBM-02

For later packages. Each line is something DBM-02 could not settle alone.

- **Order-number width (F-DBM-02-001).** `set_order_number` (effective
  `20261006120000`) still pads to six digits with truncation. Packages reading
  `place_order` (latest `20260924120000`), `place_customer_order` (latest
  `20261005120000`) and `insert_order_from_snapshot` (latest `20260921120000`)
  should confirm the `unique_violation` handling stated there. X03 should trace
  what the Moyasar finalize path does when `insert_order_from_snapshot` raises
  after a capture.
- **Abuse limits count committed orders only.** `place_customer_order`
  (`20261005120000`) limits open and hourly orders; refused calls that reach the
  insert still draw `order_number_seq` values (measured: 3 refused calls, +3).
- **`confirm_order_payment` (effective `20261003120000`).** The `failed` record
  before the raise is always rolled back (F-DBM-02-002). It does not check
  `payment_method` or order status itself; X03 should confirm the callers in
  `supabase/functions/_shared/moyasarVerify.ts` and any cancelled-order trigger
  cover this.
- **`import_lazywait_catalog` (effective `20260826080000`).** No server-side
  guard against an empty item cache (F-DBM-02-003); the console guard is
  `src/components/admin/LazywaitCatalogMapping.tsx:236` (`items.length === 0`).
- **`set_lazywait_initial_sync` (effective `20260827120000`).** A NULL
  `payment_method` is queued to the POS (F-DBM-02-006). Whoever reads the
  snapshot path should note whether any caller can pass NULL.
- **`integration_sync_logs`.** No retention sweep found:
  `grep -ln "delete from public.integration_sync_logs" supabase/migrations/*.sql`
  returned nothing, while the same shape finds the known positive
  `delete from public.otp_challenges` in `20260715120000_account_deletion.sql`.
  The current worker logs only counts and refs, not customer fields
  (`supabase/functions/lazywait-sync/index.ts:562-568`).
- **Trigger-function ACLs.** On the chain clone `set_updated_at()` and
  `set_order_number()` keep EXECUTE for PUBLIC, anon and authenticated; a direct
  call fails because they are trigger functions. `20260714130000` revoked only
  the three functions it names.
- **`lazywait_mapping_status`** is effective from this package and gated on
  `is_staff()`; X01 should confirm what `is_staff()` covers today (branch
  operators, call centre).
