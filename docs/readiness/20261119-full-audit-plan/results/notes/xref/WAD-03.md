# WAD-03 cross-references

Client call to server object, as found in the integrations console package.

| Client (pinned tree)                                                        | Calls                                                              | Server object                                         | Gate                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------- |
| `IntegrationCard.tsx:189` via `AppContext.saveIntegration` and `api.ts:457` | RPC `upsert_integration_settings`                                  | `20260710170000_email_integration.sql:16-70`          | `is_admin()` at `:39`                       |
| `AppContext.tsx:456-465`                                                    | RPC `list_integration_settings`                                    | `20260707121000_integration_settings.sql`             | admin only                                  |
| `EmailServerPanel.tsx:34,44`                                                | function `email-test-config` (`status`, `test_send`)               | `supabase/functions/email-test-config/index.ts`       | `decideAdminAuthorization` (admin and AAL2) |
| `LazywaitCatalogMapping.tsx:112`                                            | function `lazywait-catalog` (`pull`)                               | `supabase/functions/lazywait-catalog/index.ts`        | `is_admin` rpc at `:37`                     |
| `LazywaitCatalogMapping.tsx:134`                                            | RPC `import_lazywait_catalog`                                      | `20260826080000_import_lazywait_addon_groups.sql:295` | `is_admin()` at `:335`                      |
| `LazywaitCatalogMapping.tsx:178,191`                                        | RPC `set_lazywait_mapping`, `clear_lazywait_mapping`               | `20260824120000_product_variants.sql:151-242`         | `is_admin()`                                |
| `LazywaitCatalogMapping.tsx:97`                                             | RPC `lazywait_mapping_status`; table read `lazywait_catalog_items` | `20260708150000_lazywait_catalog_mapping.sql:180`     | `is_staff()`                                |
| `LazywaitPanel.tsx:55`                                                      | RPC `admin_lazywait_sync_monitor`                                  | `20261009120000_admin_lazywait_sync_monitor.sql`      | `is_staff()`                                |
| `LazywaitPanel.tsx:69`                                                      | RPC `requeue_lazywait_order`                                       | `20261015120000_cancelled_order_followups.sql:253`    | `is_admin()`                                |

Mirror pair: `lib/lazywaitRequeue.ts` (client) and SQL `lazywait_requeue_eligibility`; the state list the monitor must
render is the CHECK in `20260721120000_lazywait_confirmation_lifecycle.sql:62-64` (nine states; the panel's `STATE_TONE` knows seven).

Server keys the card cannot set: `statement_descriptor` and `moyasar_webhook_secret_token` (read in `_shared/moyasar.ts`).
