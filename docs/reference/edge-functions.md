<!-- ------------------------------------------------------------------
     GENERATED FILE — DO NOT EDIT.
     Regenerate with: npm run docs:generate
     CI fails if this file drifts from its source (npm run docs:check).
     Derived from: `supabase/functions/`, `.github/workflows/deploy-functions.yml`
     Describes the REPOSITORY, not live Production.
     ------------------------------------------------------------------ -->

# Edge Functions

Every Deno Edge Function in the repository, what it does, how it reaches production, and whether it can act with the service role.

**Read the deployment column carefully.** A function marked *by hand* has no automated deploy path, so the repository cannot tell you which commit is running in production. `.github/workflows/function-drift.yml` compares the deployed *set* of function names against this list; it cannot compare content. It runs on demand only — the schedule was removed on 2026-09-02 — and needs a `SUPABASE_ACCESS_TOKEN` that `docs/OWNER_ACTIONS.md` §15 recommends against creating.

**Privilege column.** *service role* means the function can obtain the service-role key — through `adminClient()`, through `serviceTarget()` on the dependency-free PostgREST path, through `secretKey()` (the API-key migration helper), or by reading `SUPABASE_SERVICE_ROLE_KEY` itself — and can therefore bypass RLS. Those functions are the ones to read first in a security review: the caller’s identity is not the thing limiting what they can touch. A function may hold it for one narrow read and still use the caller’s own JWT for everything customer-facing; `order-intake` does exactly that.

| Function | Purpose | Deployment | Highest privilege |
| --- | --- | --- | --- |
| `account-delete-process` | service-role processor for the account-deletion queue (verify_jwt=false; authenticated by the service-role bearer or a Vault-backed shared secret… | by hand | service role |
| `account-delete-request` | authenticated customer requests deletion of their OWN account (verify_jwt=true). Two actions: | by hand | service role |
| `account-delete-scheduler` | Vault-authenticated scheduler gateway | by hand | service role |
| `admin-push-dispatch` | web push to the staff console installed on an admin's phone | by hand | service role |
| `auth-send-sms-whatsapp` | Supabase Auth **Send SMS Hook** (verify_jwt=false) | by hand | service role |
| `email-test-config` | ADMIN-only (verify_jwt=true + is_admin check) | by hand | service role |
| `lazywait-catalog` | admin-initiated, SERVER-SIDE catalog pull | by hand | service role |
| `lazywait-payment-sync` | what the branch and the driver do in Lazywait shows in the app, and the customer is told (docs/LAZYWAIT.md, "Payments taken at the till" and "Order… | by hand | service role |
| `lazywait-snooze-sync` | a size snoozed in Lazywait stops selling in the app at that branch, and comes back when the snooze ends (docs/LAZYWAIT.md, "Snoozed items") | by hand | service role |
| `lazywait-sync` | server-side POS sync worker (invoked by a schedule/cron, NOT by the app). Claims due orders (FOR UPDATE SKIP LOCKED), pushes each to the confirmed… | by hand | service role |
| `lazywait-webhook` | inbound receiver for Lazywait POS callbacks | by hand | service role |
| `operations-alert-dispatch` | the thing that finally tells a human | by hand | service role |
| `order-intake` | authenticated "create order + sync to POS" orchestration | by hand | service role |
| `payment-admin-test-return` | the HTTPS page the admin's browser lands on after the isolated sandbox test in payment-test-config (`test_checkout`). The test invoice uses it as… | workflow | caller JWT |
| `payment-initiate` | the authenticated customer starts paying for an order they already created (place_order left it payment_status='pending') | workflow | service role |
| `payment-reconcile` | the sweep for a captured Moyasar payment nobody confirmed (audit F-X09-001 and H03; docs/PAYMENTS.md section 12) | workflow | service role |
| `payment-refund` | the automatic refund worker for orders that were PAID but provably never reached the branch (Issue #94, step 7) | workflow | service role |
| `payment-return` | the HTTPS URL the payment provider redirects the customer's browser to after checkout (providers require a real https redirect target; a raw app… | workflow | caller JWT |
| `payment-test-config` | ADMIN-only (verify_jwt=true + is_admin(), role AND AAL2) | workflow | service role |
| `payment-verify` | the app calls this after returning from Moyasar's hosted checkout. It is the ONLY thing the app trusts: it retrieves the invoice and its payment… | workflow | service role |
| `payment-webhook` | called by Moyasar (not the app) after a payment event | workflow | service role |
| `push-dispatch` | Expo Push sender (COMPLETE implementation; replaces the old 501 placeholder) | by hand | service role |
| `staff-accounts` | ADMIN-only provisioning for the branch-operations roles | by hand | service role |
| `whatsapp-test-config` | ADMIN-only (verify_jwt=true + is_admin check) | by hand | service role |
| `whatsapp-webhook` | Meta Cloud API webhook (verify_jwt=false) | by hand | service role |

## Shared modules

Code under `supabase/functions/_shared/` is imported by the functions above and is not itself deployable.

- `_shared/__fixtures__/callerFakes.ts`
- `_shared/__fixtures__/handlerFakes.ts`
- `_shared/__fixtures__/paymentFakes.ts`
- `_shared/__fixtures__/paymentRuntime.ts`
- `_shared/accountDeleteProcessHandler.test.ts`
- `_shared/accountDeleteRequestHandler.test.ts`
- `_shared/accountDeletion.test.ts`
- `_shared/accountDeletion.ts`
- `_shared/accountDeletionCapturableWiring.test.ts`
- `_shared/accountDeletionStaffWiring.test.ts`
- `_shared/adminAuth.test.ts`
- `_shared/adminAuth.ts`
- `_shared/adminAuthWiring.test.ts`
- `_shared/adminPush.test.ts`
- `_shared/adminPush.ts`
- `_shared/adminPushDispatchHandler.test.ts`
- `_shared/adminPushWiring.test.ts`
- `_shared/alertDispatchWiring.test.ts`
- `_shared/apiKeys.test.ts`
- `_shared/apiKeys.ts`
- `_shared/auditTrailWiring.test.ts`
- `_shared/authHook.test.ts`
- `_shared/authHook.ts`
- `_shared/authSendSmsWhatsappHandler.test.ts`
- `_shared/cors.ts`
- `_shared/dailyEmail.test.ts`
- `_shared/dailyEmail.ts`
- `_shared/deployFunctionsWiring.test.ts`
- `_shared/emailTestConfigHandler.test.ts`
- `_shared/emailTestConfigWiring.test.ts`
- `_shared/functionRegion.test.ts`
- `_shared/functionRegion.ts`
- `_shared/lazywait.test.ts`
- `_shared/lazywait.ts`
- `_shared/lazywaitApi.test.ts`
- `_shared/lazywaitApi.ts`
- `_shared/lazywaitBaseUrlWiring.test.ts`
- `_shared/lazywaitCancelledGate.test.ts`
- `_shared/lazywaitCatalog.test.ts`
- `_shared/lazywaitCatalog.ts`
- `_shared/lazywaitCatalogHandler.test.ts`
- `_shared/lazywaitConnectFailure.test.ts`
- `_shared/lazywaitCrm.test.ts`
- `_shared/lazywaitCrm.ts`
- `_shared/lazywaitGateLogWiring.test.ts`
- `_shared/lazywaitLink.test.ts`
- `_shared/lazywaitLink.ts`
- `_shared/lazywaitOrderPayments.test.ts`
- `_shared/lazywaitPaidLookupDeferral.test.ts`
- `_shared/lazywaitPaymentSyncHandler.test.ts`
- `_shared/lazywaitReapWithoutWorkerWiring.test.ts`
- `_shared/lazywaitSnooze.test.ts`
- `_shared/lazywaitSnooze.ts`
- `_shared/lazywaitSnoozeSyncHandler.test.ts`
- `_shared/lazywaitSweepsWiring.test.ts`
- `_shared/lazywaitWebhookHandler.test.ts`
- `_shared/legacyKeyGuard.test.ts`
- `_shared/moyasar.test.ts`
- `_shared/moyasar.ts`
- `_shared/moyasarBindingMismatch.test.ts`
- `_shared/moyasarDuplicatePayment.test.ts`
- `_shared/moyasarHttp.test.ts`
- `_shared/moyasarHttp.ts`
- `_shared/moyasarRefund.test.ts`
- `_shared/moyasarRefund.ts`
- `_shared/moyasarVerify.ts`
- `_shared/operationsAlertDispatchHandler.test.ts`
- `_shared/orderIntakeHandler.test.ts`
- `_shared/orderIntakeSyncWiring.test.ts`
- `_shared/paymentAdminTestReturnHandler.test.ts`
- `_shared/paymentAfterResponse.test.ts`
- `_shared/paymentInitiateGuards.test.ts`
- `_shared/paymentInitiateSingleInvoice.test.ts`
- `_shared/paymentPosTiming.test.ts`
- `_shared/paymentReconcile.test.ts`
- `_shared/paymentReconcile.ts`
- `_shared/paymentReconcileSweep.test.ts`
- `_shared/paymentReconcileWiring.test.ts`
- `_shared/paymentRefundQueue.test.ts`
- `_shared/paymentRefundUnreadableLookup.test.ts`
- `_shared/paymentReturnHandler.test.ts`
- `_shared/paymentSync.ts`
- `_shared/paymentSyncDisclosure.test.ts`
- `_shared/paymentSyncKick.test.ts`
- `_shared/paymentTestCheckout.test.ts`
- `_shared/paymentTestCheckout.ts`
- `_shared/paymentTestConfigHandler.test.ts`
- `_shared/paymentVerifyProcessing.test.ts`
- `_shared/paymentVerifyTerminal.test.ts`
- `_shared/paymentWebhookDeferral.test.ts`
- `_shared/paymentWebhookSiblingInvoiceRead.test.ts`
- `_shared/paymentWiring.test.ts`
- `_shared/posPaidFlag.test.ts`
- `_shared/posPaidFlag.ts`
- `_shared/publicHost.ts`
- `_shared/pushAdminGateBehaviour.test.ts`
- `_shared/pushDispatchTimeoutWiring.test.ts`
- `_shared/pushOrderUpdatesPreference.test.ts`
- `_shared/pushPosSyncCancelled.test.ts`
- `_shared/pushReadyCopyWiring.test.ts`
- `_shared/pushStaleAudienceCopy.test.ts`
- `_shared/rest.test.ts`
- `_shared/rest.ts`
- `_shared/restNoSupabaseJs.test.ts`
- `_shared/secrets.ts`
- `_shared/smtpTarget.test.ts`
- `_shared/smtpTarget.ts`
- `_shared/staffAccountsHandler.test.ts`
- `_shared/supabaseClient.ts`
- `_shared/syncLog.test.ts`
- `_shared/syncLog.ts`
- `_shared/webPush.test.ts`
- `_shared/webPush.ts`
- `_shared/webhookReliabilityWiring.test.ts`
- `_shared/whatsapp.test.ts`
- `_shared/whatsapp.ts`
- `_shared/whatsappLoginSendWiring.test.ts`
- `_shared/whatsappSend.ts`
- `_shared/whatsappTestConfigHandler.test.ts`
- `_shared/whatsappWebhookHandler.test.ts`
