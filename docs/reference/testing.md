<!-- ------------------------------------------------------------------
     GENERATED FILE — DO NOT EDIT.
     Regenerate with: npm run docs:generate
     CI fails if this file drifts from its source (npm run docs:check).
     Derived from: `vitest.config.ts`, the test files it collects, `supabase/tests/*.sql`, `supabase/functions/*/*_test.ts`, `e2e/*.spec.ts`
     Describes the REPOSITORY, not live Production.
     ------------------------------------------------------------------ -->

# Test inventory

What is tested, where those tests live, and how to run them. Use it to find whether a behaviour you are about to change already has coverage.

**391 TypeScript test files declaring 5501 test blocks, plus 146 SQL suites.**

> The block count is a **floor, not the executed total**. A parameterised `it.each([...])` is one declared block that runs once per row, so vitest reports more cases than are counted here. `npm test` is the authoritative number; this table is for finding files, not for reporting coverage.

## Running the tests

| Command | Runs |
| --- | --- |
| `npm test` | Every Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run lint` | TypeScript, no emit |
| `npm run design-system:check` | Design-system mirrors and hygiene |
| `npm run docs:check` | Documentation drift and ownership |
| `npm run test:e2e` | The Playwright specs in `e2e/`, against a built `dist/` (run `npm run build` first) |
| `deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts` | The Edge Function handler tests, with Deno as CI pins it |

Vitest runs under the **Node** environment, not jsdom or a device; suites that need a DOM opt in per file with a `@vitest-environment jsdom` docblock. A mobile test file therefore cannot import `react-native`. This is why feature modules keep their rules in pure, framework-free files — those are the parts under test.

## SQL suites

SQL suites run against a **disposable** database, never Production (CLAUDE.md §10). `.github/workflows/sql-suites.yml` gates them, and the heavier migration-chain job is path-gated so it only runs when SQL changes.

The same job ends with `.github/sql-ci/existing-data.sh`: the change's migrations applied onto a database that already holds rows (`.github/sql-ci/existing-data.sql`, written through the real RPCs), with invariants and a fingerprint diff. It is report-only until `SQL_CI_EXISTING_DATA_BLOCKING` is set.

- `supabase/tests/account_deletion_fencing_test.sql`
- `supabase/tests/account_deletion_lock_test.sql`
- `supabase/tests/account_deletion_manual_review_resolution_test.sql`
- `supabase/tests/account_deletion_resolution_note_privacy_test.sql`
- `supabase/tests/account_deletion_test.sql`
- `supabase/tests/address_single_default_test.sql`
- `supabase/tests/admin_audit_coverage_test.sql`
- `supabase/tests/admin_gates_and_read_isolation_test.sql`
- `supabase/tests/admin_lazywait_sync_monitor_test.sql`
- `supabase/tests/admin_loyalty_stats_test.sql`
- `supabase/tests/admin_push_closure_notifications_test.sql`
- `supabase/tests/admin_push_subscriptions_test.sql`
- `supabase/tests/admin_ranged_orders_and_stats_test.sql`
- `supabase/tests/admin_search_phone_normalization_test.sql`
- `supabase/tests/advisor_fixes_test.sql`
- `supabase/tests/alert_recovery_email_pairing_test.sql`
- `supabase/tests/anon_role_helper_exposure_test.sql`
- `supabase/tests/audit_trail_test.sql`
- `supabase/tests/branch_availability_health_card_test.sql`
- `supabase/tests/branch_availability_retention_test.sql`
- `supabase/tests/branch_availability_snooze_test.sql`
- `supabase/tests/branch_delivery_control_test.sql`
- `supabase/tests/branch_delivery_requests_test.sql`
- `supabase/tests/branch_hours_open_close_test.sql`
- `supabase/tests/branch_reference_entries_test.sql`
- `supabase/tests/branch_variant_availability_test.sql`
- `supabase/tests/cancelled_order_followups_test.sql`
- `supabase/tests/cancelled_orders_guard_test.sql`
- `supabase/tests/card_coupon_reservation_test.sql`
- `supabase/tests/cash_order_input_match_test.sql`
- `supabase/tests/catalog_delete_open_checkout_guard_test.sql`
- `supabase/tests/catalog_image_url_checks_test.sql`
- `supabase/tests/checkout_captured_attempt_lookup_test.sql`
- `supabase/tests/checkout_preview_parity_test.sql`
- `supabase/tests/checkout_session_address_fk_test.sql`
- `supabase/tests/checkout_session_input_match_test.sql`
- `supabase/tests/comp_members_test.sql`
- `supabase/tests/complete_paid_orders_test.sql`
- `supabase/tests/coupon_code_identity_guard_test.sql`
- `supabase/tests/customer_push_device_counts_test.sql`
- `supabase/tests/daily_email_data_test.sql`
- `supabase/tests/db_advisor_hardening_test.sql`
- `supabase/tests/delivery_minimum_after_discount_test.sql`
- `supabase/tests/discounts_campaigns_test.sql`
- `supabase/tests/drop_push_devices_admin_select_test.sql`
- `supabase/tests/drop_tap_payment_rpcs_test.sql`
- `supabase/tests/erasure_and_retention_test.sql`
- `supabase/tests/erasure_capturable_sessions_test.sql`
- `supabase/tests/erasure_phone_normalization_test.sql`
- `supabase/tests/export_my_data_test.sql`
- `supabase/tests/fewer_lazywait_checks_test.sql`
- `supabase/tests/first_order_discount_test.sql`
- `supabase/tests/free_order_instant_pos_send_test.sql`
- `supabase/tests/gift_order_earns_no_points_test.sql`
- `supabase/tests/health_card_variant_coverage_test.sql`
- `supabase/tests/image_url_check_strict_test.sql`
- `supabase/tests/job_and_signin_health_test.sql`
- `supabase/tests/lazywait_addon_group_import_test.sql`
- `supabase/tests/lazywait_confirmation_lifecycle_test.sql`
- `supabase/tests/lazywait_delivery_sync_test.sql`
- `supabase/tests/lazywait_fencing_test.sql`
- `supabase/tests/lazywait_mapping_test.sql`
- `supabase/tests/lazywait_presend_concurrency_test.sql`
- `supabase/tests/lazywait_reap_test.sql`
- `supabase/tests/lazywait_reap_without_worker_test.sql`
- `supabase/tests/lazywait_requeue_test.sql`
- `supabase/tests/lazywait_snooze_closed_pause_test.sql`
- `supabase/tests/lazywait_snooze_sync_test.sql`
- `supabase/tests/lazywait_snooze_webhook_test.sql`
- `supabase/tests/lazywait_sync_health_summary_test.sql`
- `supabase/tests/lazywait_sync_scheduler_test.sql`
- `supabase/tests/lazywait_variant_import_test.sql`
- `supabase/tests/link_lost_pos_orders_test.sql`
- `supabase/tests/live_data_safety_lock_test.sql`
- `supabase/tests/loyalty_earn_on_settlement_test.sql`
- `supabase/tests/loyalty_earn_snapshot_path_test.sql`
- `supabase/tests/loyalty_expiry_test.sql`
- `supabase/tests/loyalty_item_exclusion_test.sql`
- `supabase/tests/loyalty_multipliers_test.sql`
- `supabase/tests/loyalty_pickup_only_test.sql`
- `supabase/tests/loyalty_points_reservation_test.sql`
- `supabase/tests/loyalty_reason_history_safe_test.sql`
- `supabase/tests/loyalty_reason_no_order_number_test.sql`
- `supabase/tests/manual_only_pos_resend_test.sql`
- `supabase/tests/menu_display_order_test.sql`
- `supabase/tests/money_path_mutation_survivors_test.sql`
- `supabase/tests/money_path_residuals_test.sql`
- `supabase/tests/moyasar_begin_attempt_test.sql`
- `supabase/tests/moyasar_only_payments_test.sql`
- `supabase/tests/no_points_with_another_discount_test.sql`
- `supabase/tests/operations_alert_email_dispatch_test.sql`
- `supabase/tests/operations_alerts_activation_test.sql`
- `supabase/tests/operations_alerts_digest_test.sql`
- `supabase/tests/operations_automation_cron_health_test.sql`
- `supabase/tests/operations_digest_external_delivery_line_test.sql`
- `supabase/tests/operations_health_center_test.sql`
- `supabase/tests/ops_change_events_test.sql`
- `supabase/tests/ops_roles_test.sql`
- `supabase/tests/order_cancellation_integrity_test.sql`
- `supabase/tests/order_confirmation_state_machine_test.sql`
- `supabase/tests/order_flow_alert_condition_test.sql`
- `supabase/tests/order_flow_health_card_test.sql`
- `supabase/tests/order_give_up_returns_test.sql`
- `supabase/tests/order_integrity_alert_per_rule_test.sql`
- `supabase/tests/order_integrity_stranded_health_test.sql`
- `supabase/tests/order_integrity_watchdog_test.sql`
- `supabase/tests/order_item_notes_test.sql`
- `supabase/tests/order_modifier_contract_test.sql`
- `supabase/tests/order_note_length_test.sql`
- `supabase/tests/order_read_contracts_test.sql`
- `supabase/tests/order_refund_claim_liveness_test.sql`
- `supabase/tests/otp_login_rate_limit_test.sql`
- `supabase/tests/otp_retention_sweep_test.sql`
- `supabase/tests/parked_order_exits_test.sql`
- `supabase/tests/payment_reconcile_sweep_test.sql`
- `supabase/tests/payment_records_retention_and_limits_test.sql`
- `supabase/tests/payment_refund_visibility_test.sql`
- `supabase/tests/place_order_modifier_availability_test.sql`
- `supabase/tests/place_order_variants_test.sql`
- `supabase/tests/platform_rollup_suppression_test.sql`
- `supabase/tests/pos_cancel_cancels_order_test.sql`
- `supabase/tests/pos_failed_never_connected_test.sql`
- `supabase/tests/pos_order_status_test.sql`
- `supabase/tests/pos_payment_status_test.sql`
- `supabase/tests/pos_resend_refund_guards_test.sql`
- `supabase/tests/product_default_options_test.sql`
- `supabase/tests/product_variants_guest_read_test.sql`
- `supabase/tests/promo_disclosure_test.sql`
- `supabase/tests/prune_operational_run_history_test.sql`
- `supabase/tests/refund_cancelled_paid_orders_test.sql`
- `supabase/tests/refund_retry_backoff_test.sql`
- `supabase/tests/refund_trigger_execute_privilege_test.sql`
- `supabase/tests/requeue_refund_wording_test.sql`
- `supabase/tests/require_address_description_test.sql`
- `supabase/tests/rls_initplan_live_board_order_year_test.sql`
- `supabase/tests/safwa_delivery_night_cutoff_test.sql`
- `supabase/tests/security_performance_hardening_test.sql`
- `supabase/tests/server_input_bounds_test.sql`
- `supabase/tests/short_order_numbers_test.sql`
- `supabase/tests/show_closed_branches_test.sql`
- `supabase/tests/staff_access_directory_test.sql`
- `supabase/tests/staff_account_deletion_test.sql`
- `supabase/tests/staff_mfa_aal2_test.sql`
- `supabase/tests/staff_mfa_pinned_factor_test.sql`
- `supabase/tests/staff_role_administration_test.sql`
- `supabase/tests/suggestion_sales_test.sql`

## Edge Function handler tests (Deno)

Each calls a function's real request handler, exported from a module beside its `index.ts`, with `fetch` stubbed and without `--allow-net`, so nothing leaves the machine. The `Edge Function typecheck (Deno)` CI job runs them after `deno check`.

| File | Tests |
| --- | --- |
| `supabase/functions/account-delete-scheduler/handler_test.ts` | 10 |

## End-to-end specs

Playwright, against the **built** web app: `npm run build` produces `dist/`, `e2e/serve-dist.mjs` serves it with `vercel.json`'s headers and rewrites, and every Supabase and Sentry request is answered or refused inside the browser, so nothing reaches Production. The `Production build` CI job runs them straight after the build.

| File | Tests |
| --- | --- |
| `e2e/guest-journey.spec.ts` | 2 |

## TypeScript suites

Collected from the `include` patterns in `vitest.config.ts`: `src/**/*.test.{ts,tsx}`, `supabase/functions/**/*.test.ts`, `apps/mobile/src/**/*.test.{ts,tsx}`, `apps/mobile/plugins/**/*.test.ts`.

### `apps/mobile/plugins/`

1 files, 9 declared test blocks.

| File | Blocks | First suite |
| --- | --- | --- |
| `apps/mobile/plugins/withAndroidRtlLock.test.ts` | 9 | addAndroidRtlLock |

### `apps/mobile/src/`

135 files, 1722 declared test blocks.

| File | Blocks | First suite |
| --- | --- | --- |
| `apps/mobile/src/components/headerBack.test.ts` | 5 | resolveBack |
| `apps/mobile/src/components/headerInset.test.ts` | 6 | header top inset — exactly one source per screen |
| `apps/mobile/src/components/iosPurposeStrings.test.ts` | 11 | iOS Info.plist purpose strings (GO_LIVE_READINESS B8, N1) |
| `apps/mobile/src/components/legacyButtonBehaviour.test.ts` | 5 | legacy Button — behaviour is unchanged by the consolidation |
| `apps/mobile/src/components/locationControl.test.ts` | 25 | shouldStartLocate |
| `apps/mobile/src/components/stateHierarchy.test.ts` | 9 | looksTechnical |
| `apps/mobile/src/design-system/designSystem.test.ts` | 5 | mobile design-system mirror |
| `apps/mobile/src/design-system/ui/a11yState.test.ts` | 10 | selectedButtonState |
| `apps/mobile/src/design-system/ui/headingsChevronsButton.test.ts` | 11 | headingA11y (F-X14-003) |
| `apps/mobile/src/design-system/ui/productCardA11y.test.ts` | 6 | productCardAccessibilityLabel |
| `apps/mobile/src/design-system/ui/statusInkWiring.test.ts` | 8 | StatusPill foregrounds are inks |
| `apps/mobile/src/dev/fixtureGate.test.ts` | 10 | fixture gate — fails closed |
| `apps/mobile/src/dev/fixtureSafety.test.ts` | 8 | fixture mechanism cannot reach production systems |
| `apps/mobile/src/features/account/accountDeletion.test.ts` | 19 | isActiveDeletionStatus |
| `apps/mobile/src/features/auth/guestBrowsingWiring.test.ts` | 13 | the menu is open to a guest |
| `apps/mobile/src/features/auth/loginAvailability.test.ts` | 18 | confirmed flag ON |
| `apps/mobile/src/features/auth/ordersTabGate.test.tsx` | 4 | the Orders tab renders OrdersScreen only for a signed-in customer |
| `apps/mobile/src/features/auth/returnPath.test.ts` | 8 | safeReturnPath — what is allowed through |
| `apps/mobile/src/features/auth/signInA11yWiring.test.ts` | 4 | PhoneOtpLogin errors are announced |
| `apps/mobile/src/features/auth/signOutFailure.test.ts` | 6 | signOutFailureSurface |
| `apps/mobile/src/features/cart/quantityLimit.test.ts` | 7 | MAX_LINE_QUANTITY |
| `apps/mobile/src/features/cart/repriceCart.test.ts` | 24 | repriceCart — the price the cart shows is the price the menu now asks |
| `apps/mobile/src/features/cart/suggestedLines.test.ts` | 5 | lines added from the |
| `apps/mobile/src/features/cart/suggestionFocus.test.ts` | 2 | side dishes only |
| `apps/mobile/src/features/cart/suggestionScoring.test.ts` | 49 | classifyAddability |
| `apps/mobile/src/features/cart/suggestionState.test.ts` | 38 | parseSuggestionState |
| `apps/mobile/src/features/checkout/checkoutGuards.test.ts` | 32 | decideQuantityChange |
| `apps/mobile/src/features/checkout/checkoutHandoff.test.ts` | 7 | checkoutHandoff |
| `apps/mobile/src/features/checkout/checkoutNameWiring.test.ts` | 4 | the name asked once at checkout |
| `apps/mobile/src/features/checkout/checkoutSessionKey.test.ts` | 9 | checkoutSessionKey |
| `apps/mobile/src/features/checkout/checkoutSessionKeyWiring.test.ts` | 9 | the card checkout key covers every input sent to begin_checkout_session |
| `apps/mobile/src/features/checkout/checkoutTimeline.test.ts` | 14 | checkout timeline |
| `apps/mobile/src/features/checkout/deliveryLocationWarning.test.ts` | 14 | mismatchDistanceKm — silence is the default |
| `apps/mobile/src/features/checkout/deliveryMapOnRequest.test.ts` | 2 | the delivery map at checkout |
| `apps/mobile/src/features/checkout/firstOrderGift.test.ts` | 10 | mapFirstOrderOffer |
| `apps/mobile/src/features/checkout/locationChange.test.ts` | 6 | changing the delivery location at checkout |
| `apps/mobile/src/features/checkout/loyaltySettingsReread.test.ts` | 25 | mapLoyaltyRedemption — a bad row is never looser than no row |
| `apps/mobile/src/features/checkout/paymentCallTimeout.test.ts` | 4 | withPaymentTimeout |
| `apps/mobile/src/features/checkout/paymentMotion.test.ts` | 4 | the payment motion graphic |
| `apps/mobile/src/features/checkout/paymentTrackerProvider.test.tsx` | 8 | after the app was closed during a payment |
| `apps/mobile/src/features/checkout/paymentTracking.test.ts` | 12 | trackerStep |
| `apps/mobile/src/features/checkout/paymentUxWiring.test.ts` | 15 | the customer never reads raw server text after a payment error |
| `apps/mobile/src/features/checkout/paymentWebViewWiring.test.ts` | 15 | CheckoutScreen opens the hosted page only in the in-app WebView |
| `apps/mobile/src/features/checkout/pendingSession.test.ts` | 48 | parsePendingSession |
| `apps/mobile/src/features/checkout/pendingSessionPointerWiring.test.ts` | 9 | the client constant is the sentence the server really sends |
| `apps/mobile/src/features/checkout/pendingSessionStore.test.ts` | 13 | savePendingSession keeps a checkout tied to the cart it was begun for |
| `apps/mobile/src/features/checkout/previewParity.test.ts` | 9 | checkout preview matches compute_order_snapshot (PG-31) |
| `apps/mobile/src/features/checkout/previewTotals.test.ts` | 53 | lineTotal |
| `apps/mobile/src/features/checkout/vatLabel.test.ts` | 8 | the checkout VAT label carries the configured rate |
| `apps/mobile/src/features/checkout/view/paymentStatusDialog.test.tsx` | 9 | payment dialog actions |
| `apps/mobile/src/features/checkout/webviewPolicy.test.ts` | 19 | decideNavigation — allow (Moyasar hosted page and 3-D Secure) |
| `apps/mobile/src/features/menu/bannerFetchOwnership.test.ts` | 5 | banner fetch ownership |
| `apps/mobile/src/features/menu/bannerRoute.test.ts` | 5 | bannerHref |
| `apps/mobile/src/features/menu/categoryArrivalWiring.test.ts` | 7 | category tap: the screen checks that it arrived |
| `apps/mobile/src/features/menu/categoryFocus.test.ts` | 26 | categoryFocusReducer |
| `apps/mobile/src/features/menu/menuSections.test.ts` | 28 | menuItemKey (branch-selection crash regression) |
| `apps/mobile/src/features/notifications/languageSyncWiring.test.ts` | 15 | syncDeviceLang sends the new language through register_push_device with the stored preferences |
| `apps/mobile/src/features/notifications/notificationPolicy.test.ts` | 44 | resolveNotificationRoute (allow-listed internal routes ONLY) |
| `apps/mobile/src/features/notifications/pushDeviceOwnership.test.ts` | 8 | cross-account token transfer (Codex P1 scenarios) |
| `apps/mobile/src/features/notifications/sendLifecycle.test.ts` | 12 | order-status send lifecycle (claim / retry semantics) |
| `apps/mobile/src/features/onboarding/firstRun.test.ts` | 19 | shouldRequestFirstRunPermissions |
| `apps/mobile/src/features/onboarding/permissionPromptsWiring.test.ts` | 10 | location is asked only where it is used |
| `apps/mobile/src/features/order/brandMarkPriority.test.ts` | 2 | first-screen brand marks load eagerly at high priority |
| `apps/mobile/src/features/order/browseWhileClosedWiring.test.ts` | 4 | nothing holds the customer while no branch is open |
| `apps/mobile/src/features/order/cartValidation.test.ts` | 21 | validateCartForBranch |
| `apps/mobile/src/features/order/itemNote.test.ts` | 8 | makeCartItemId — the note is part of the identity |
| `apps/mobile/src/features/order/locationDescription.test.ts` | 26 | checkDescription |
| `apps/mobile/src/features/order/orderContext.test.ts` | 26 | isBranchOpen |
| `apps/mobile/src/features/order/orderNote.test.ts` | 16 | checkOrderNote |
| `apps/mobile/src/features/order/stackedTabsWiring.test.ts` | 4 | screens opened above another route go back to it |
| `apps/mobile/src/features/order/variantSelection.test.ts` | 13 | makeCartItemId — the tier is part of the identity |
| `apps/mobile/src/features/orders/branchNumberCard.test.ts` | 5 | the receipt never shows a pending branch number |
| `apps/mobile/src/features/orders/cancelledOrderWiring.test.ts` | 6 | cancelled order wiring |
| `apps/mobile/src/features/orders/loyaltyEarnState.test.ts` | 7 | loyaltyEarnState |
| `apps/mobile/src/features/orders/orderConfirmation.test.ts` | 26 | reference and channel safety |
| `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts` | 8 | customer_order_state — SQL/TS parity |
| `apps/mobile/src/features/orders/ordersRefresh.test.ts` | 14 | isTerminalOrderStatus |
| `apps/mobile/src/features/orders/receiptGate.test.ts` | 10 | the order page appears only with the branch order number (owner, 2026-11-18) |
| `apps/mobile/src/features/orders/vatInvoiceNote.test.ts` | 6 | VAT invoice note on the receipt |
| `apps/mobile/src/features/orders/waitingMotion.test.ts` | 4 | the waiting mascot’s hop |
| `apps/mobile/src/features/otp/otpAutofill.test.ts` | 23 | normalizeCode |
| `apps/mobile/src/features/otp/otpInput.test.ts` | 8 | sanitizeOtpDigits |
| `apps/mobile/src/features/product/defaultOptions.test.ts` | 6 | defaultOptions |
| `apps/mobile/src/features/profile/addressForm.test.ts` | 34 | validateAddressForm — a complete address |
| `apps/mobile/src/features/profile/customerName.test.ts` | 31 | normalizeCustomerName |
| `apps/mobile/src/features/profile/dataExport.test.ts` | 22 | shouldStartExport |
| `apps/mobile/src/features/profile/loyaltyExpiry.test.ts` | 8 | formatExpiryDate |
| `apps/mobile/src/features/profile/profileEdit.test.ts` | 4 | profile email |
| `apps/mobile/src/features/update/updatePolicy.test.ts` | 9 | isNewer |
| `apps/mobile/src/i18n/documentLang.test.ts` | 6 | applyDocumentLang |
| `apps/mobile/src/i18n/rtl.test.ts` | 2 | rtlText |
| `apps/mobile/src/i18n/strings.test.ts` | 11 | STRINGS |
| `apps/mobile/src/lib/catalogSelect.test.ts` | 5 | catalog select lists |
| `apps/mobile/src/lib/chunkedSecureStorage.test.ts` | 20 | splitByUtf8Bytes |
| `apps/mobile/src/lib/env.test.ts` | 11 | SUPABASE_PUBLIC_KEY |
| `apps/mobile/src/lib/errors/orderRefusalWiring.test.ts` | 3 | order refusal wiring |
| `apps/mobile/src/lib/errors/userMessage.test.ts` | 17 | describeFailure |
| `apps/mobile/src/lib/functionRegion.test.ts` | 4 | regionalFunction |
| `apps/mobile/src/lib/maps.test.ts` | 10 | hasUsableCoordinates |
| `apps/mobile/src/lib/navigationLatch.test.ts` | 12 | createNavigationLatch |
| `apps/mobile/src/lib/observability/classify.test.ts` | 6 | expected (breadcrumb-only) failures |
| `apps/mobile/src/lib/observability/config.test.ts` | 19 | Sentry identity |
| `apps/mobile/src/lib/observability/sanitize.test.ts` | 28 | isSensitiveKey |
| `apps/mobile/src/lib/observability/webClassify.test.ts` | 3 | web expected-error classification |
| `apps/mobile/src/lib/observability/webConfig.test.ts` | 14 | web Sentry identity |
| `apps/mobile/src/lib/observability/webRoutes.test.ts` | 9 | normalizeWebRoute |
| `apps/mobile/src/lib/orderability.test.ts` | 25 | requiredCount |
| `apps/mobile/src/lib/orderSelect.test.ts` | 13 | customer order select — no internal columns |
| `apps/mobile/src/lib/orderSelectGrantParity.test.ts` | 6 | customer order select ↔ database grant parity |
| `apps/mobile/src/lib/otaUpdates.test.ts` | 11 | app update configuration |
| `apps/mobile/src/lib/payment.test.ts` | 16 | online payment is offered only in the native app |
| `apps/mobile/src/lib/phone.test.ts` | 20 | toSaudiE164 — accepts every Saudi input pattern |
| `apps/mobile/src/lib/readTimeoutFetch.test.ts` | 17 | isTimedRead — the boundary |
| `apps/mobile/src/lib/sentryAndroidMapping.test.ts` | 5 | Sentry Android R8 mapping upload |
| `apps/mobile/src/lib/staySignedIn.test.ts` | 11 | opening the app after the access token ran out |
| `apps/mobile/src/lib/storageKeys.test.ts` | 4 | storageKeys |
| `apps/mobile/src/lib/variantAvailabilityMatrix.test.ts` | 10 | buildVariantAvailabilityMatrix |
| `apps/mobile/src/lib/webExportConfig.test.ts` | 1 | web export bundling |
| `apps/mobile/src/lib/webExportSourceMaps.test.ts` | 18 | planWebExport without SENTRY_AUTH_TOKEN |
| `apps/mobile/src/lib/webIndexTemplate.test.ts` | 5 | apps/mobile/public/index.html |
| `apps/mobile/src/services/addressPayload.test.ts` | 34 | ownership |
| `apps/mobile/src/services/catalogVariantAvailability.test.ts` | 5 | catalog.variantAvailability |
| `apps/mobile/src/services/rpcContractParity.test.ts` | 23 | the SQL reader |
| `apps/mobile/src/store/addressBook.test.ts` | 43 | loading and listing |
| `apps/mobile/src/store/cartSchema.test.ts` | 9 | cheapestVariant — the assumed tier must match the advertised price |
| `apps/mobile/src/store/catalogLanguage.test.tsx` | 4 | the menu does not reload when the language changes |
| `apps/mobile/src/store/catalogMapping.test.ts` | 1 | mapPricedMenu |
| `apps/mobile/src/store/catalogPaymentRefresh.test.tsx` | 5 | payment settings follow the console |
| `apps/mobile/src/store/profileCache.test.ts` | 10 | applyProfileEvent |
| `apps/mobile/src/theme/darkContrastContract.test.ts` | 15 | dark inks clear WCAG AA for normal text |
| `apps/mobile/src/theme/introLook.test.ts` | 9 | introLook |
| `apps/mobile/src/theme/paletteBinding.test.ts` | 2 | runtime palette binding |
| `apps/mobile/src/types/webviewTypeShim.test.ts` | 4 | react-native-webview type shim |
| `apps/mobile/src/utils/formatSAR.test.ts` | 6 | formatSAR after migration |
| `apps/mobile/src/utils/orderLineLabel.test.ts` | 6 | orderLineLabel |

### `src/`

165 files, 2178 declared test blocks.

| File | Blocks | First suite |
| --- | --- | --- |
| `src/App.test.tsx` | 22 | console shell — unknown identity (#415 P1) |
| `src/components/admin/AccountDeletionReviewPanel.test.tsx` | 9 | AccountDeletionReviewPanel |
| `src/components/admin/adminLocales.test.ts` | 4 | admin console copy (ADMIN_LOCALES) |
| `src/components/admin/BranchDataImportPanel.test.tsx` | 7 | BranchDataImportPanel — working hours |
| `src/components/admin/branchDeletion.test.ts` | 7 | branchDeletionConfirmation |
| `src/components/admin/BranchEditModal.test.tsx` | 16 | BranchEditModal — working hours |
| `src/components/admin/BranchPoliciesPanel.test.tsx` | 18 | BranchPoliciesPanel — branch deletion |
| `src/components/admin/CandidateIdentity.test.tsx` | 5 | CandidateIdentity (audit F-X01-002) |
| `src/components/admin/CompMembersPanel.test.tsx` | 13 | CompMembersPanel |
| `src/components/admin/CouponsPanel.test.tsx` | 29 | the standing answer to |
| `src/components/admin/DefaultOptionsSection.test.tsx` | 6 | DefaultOptionsSection |
| `src/components/admin/DeliveryMapEditor.test.tsx` | 12 | drawing and giving an area to a branch |
| `src/components/admin/IntegrationCard.payment.test.tsx` | 9 | payment card |
| `src/components/admin/IntegrationCard.switches.test.tsx` | 16 | Lazywait POS |
| `src/components/admin/IntegrationCard.test.ts` | 10 | Lazywait base_url placeholder |
| `src/components/admin/IntegrationsPanel.test.tsx` | 1 | Integrations → Payments |
| `src/components/admin/LazywaitCatalogMapping.test.tsx` | 4 | LazywaitCatalogMapping in Arabic |
| `src/components/admin/LazywaitPanel.test.tsx` | 16 | LazywaitPanel |
| `src/components/admin/LegalDocumentsPanel.save.test.tsx` | 11 | Save |
| `src/components/admin/LegalDocumentsPanel.test.tsx` | 1 | requires-acceptance control |
| `src/components/admin/LiveOrdersPanel.test.tsx` | 27 | permission gate |
| `src/components/admin/LoyaltyCampaignsPanel.test.tsx` | 3 | LoyaltyCampaignsPanel — the dates in the list |
| `src/components/admin/loyaltyCampaignState.test.ts` | 10 | campaignState |
| `src/components/admin/LoyaltyLedgerSection.test.tsx` | 14 | LoyaltyLedgerSection |
| `src/components/admin/MenuManagementPanel.image.test.tsx` | 4 | old product image cleanup |
| `src/components/admin/MenuManagementPanel.test.tsx` | 25 | product price validation — the money contract |
| `src/components/admin/MoyasarPaymentPanel.test.tsx` | 14 | against the payment-test-config deployed before Moyasar |
| `src/components/admin/OperationsAlertsPanel.states.test.tsx` | 20 | in-flight states |
| `src/components/admin/OperationsAlertsPanel.test.tsx` | 20 | OperationsAlertsPanel — summary + inbox |
| `src/components/admin/OperationsHealthPanel.test.tsx` | 7 | OperationsHealthPanel — push failure metrics |
| `src/components/admin/PushToolsPanel.test.tsx` | 10 | PushToolsPanel device counts |
| `src/components/admin/ReportsPanel.test.tsx` | 21 | CSV export — the machine contract |
| `src/components/admin/SettingsPanel.brand.test.tsx` | 5 | Settings -> Brand tab |
| `src/components/admin/SettingsPanel.loyalty.test.tsx` | 11 | the rewards programme switch |
| `src/components/admin/SettingsPanel.payments.test.tsx` | 8 | the Online Payment caption |
| `src/components/admin/StaffAccessPanel.test.tsx` | 9 | StaffAccessPanel |
| `src/components/admin/staffAccounts.test.ts` | 10 | validateNewOpsAccount |
| `src/components/admin/StatsPanel.test.tsx` | 28 | the ranked chart |
| `src/components/admin/view/adminNav.test.ts` | 23 | grouping is total |
| `src/components/admin/view/AdminSidebar.test.tsx` | 29 | structure |
| `src/components/admin/view/adminTime.test.ts` | 4 | exactTime |
| `src/components/admin/view/alerts/alertsView.test.ts` | 18 | load contract |
| `src/components/admin/view/branches/workingHours.test.ts` | 16 | WEEKDAYS |
| `src/components/admin/view/consoleClock.test.tsx` | 5 | a banner row shows its window as Riyadh calendar dates |
| `src/components/admin/view/health/HealthSystemCard.test.tsx` | 11 | branch_availability health card |
| `src/components/admin/view/health/healthView.test.ts` | 25 | polling contract |
| `src/components/admin/view/integrity/integrityRuleParity.test.ts` | 7 | admin rule filter ↔ watchdog rule set |
| `src/components/admin/view/integrity/IntegritySummary.test.tsx` | 4 | IntegritySummary stranded orders |
| `src/components/admin/view/integrity/integrityView.test.ts` | 21 | ageLabel |
| `src/components/admin/view/NumericCommitField.test.tsx` | 14 | NumericCommitField |
| `src/components/admin/view/orders/OrderReceiptModal.test.tsx` | 9 | OrderReceiptModal — customer note |
| `src/components/admin/view/orders/OrdersRequiringVerificationCard.test.tsx` | 4 | OrdersRequiringVerificationCard |
| `src/components/admin/view/orders/ordersView.test.ts` | 28 | needsPaymentConfirm — the money contract |
| `src/components/admin/view/orders/PaymentDetails.test.tsx` | 8 | a Moyasar payment |
| `src/components/admin/view/orders/paymentsAttentionView.test.ts` | 8 | which failed reads hide the card |
| `src/components/admin/view/orders/PaymentsNeedingAttentionCard.test.tsx` | 10 | what staff are shown |
| `src/components/admin/view/PushBell.test.tsx` | 9 | pushBellLabel |
| `src/components/admin/view/shared/ModalShell.test.tsx` | 21 | modality is claimed only because it is enforced |
| `src/components/admin/view/stats/branchSales.test.ts` | 38 | buildBranchSalesRows |
| `src/components/AuthScreen.test.tsx` | 7 | AuthScreen |
| `src/components/ObservabilityErrorBoundary.test.tsx` | 5 | admin ObservabilityErrorBoundary |
| `src/components/ops/branchConsole.test.ts` | 56 | duration and reason vocabularies |
| `src/components/ops/BranchConsole.test.tsx` | 43 | BranchConsole |
| `src/components/ops/BranchDetailPanel.test.tsx` | 2 | BranchDetailPanel contact line (F-X14-007) |
| `src/components/ops/branchReference.test.ts` | 20 | delivery request state |
| `src/components/ops/BranchReferenceCard.test.tsx` | 9 | BranchReferenceCard |
| `src/components/ops/callCentre.test.ts` | 65 | buildClosureSummaries and closed price tiers |
| `src/components/ops/CallCentreConsole.test.tsx` | 33 | CallCentreConsole |
| `src/components/ops/opsRefreshQueue.test.ts` | 5 | makeRefreshQueue |
| `src/components/ops/opsStrings.test.ts` | 4 | ops console copy |
| `src/components/ops/RequestsWaitingCard.test.tsx` | 7 | RequestsWaitingCard |
| `src/components/ops/useOpsLang.test.ts` | 17 | useOpsLang |
| `src/components/Price.contract.test.tsx` | 17 | digits render mono |
| `src/components/Price.test.tsx` | 6 | Price (web) |
| `src/components/PriceMigration.test.tsx` | 9 | Price migration — two decimals, grouped thousands |
| `src/components/StaffMfaGate.test.tsx` | 21 | StaffMfaGate |
| `src/context/AppContext.test.ts` | 18 | ORDER_STATUS_TRANSITIONS |
| `src/context/consoleLoadWiring.test.ts` | 9 | Lazywait monitor |
| `src/context/firstOrderLoad.test.tsx` | 1 | first order load |
| `src/context/signOutWiring.test.ts` | 2 | sign-out only resets the screen after the session really ended |
| `src/context/staffInitialLoad.test.ts` | 5 | runStaffInitialLoad |
| `src/design-system/buttonState.test.ts` | 10 | resolveButtonState |
| `src/design-system/contrastContract.test.ts` | 14 | muted ink clears WCAG AA for normal text |
| `src/design-system/fieldState.test.ts` | 15 | resolveFieldState — accessibility wiring |
| `src/design-system/money.test.ts` | 27 | formatAmount — en-SA |
| `src/design-system/ui/Button.test.tsx` | 8 | Button (web) |
| `src/design-system/ui/consolePrimitives.test.ts` | 6 | admin console primitives |
| `src/design-system/ui/Field.test.tsx` | 9 | Field (web) — accessibility |
| `src/design-system/ui/FieldAccessibility.test.tsx` | 12 | required indicator is excluded from the accessible name |
| `src/design-system/ui/statusInkWiring.test.ts` | 5 | Text tones resolve to the inks |
| `src/design-system/ui/Text.bidi.test.tsx` | 4 | Text numeric isolates its content (F-X14-007) |
| `src/design-system/ui/typographyLanguage.test.tsx` | 10 | console typography follows the active language |
| `src/legal/backLink.test.ts` | 2 | legal page back link direction |
| `src/legal/legalPage.test.ts` | 26 | slugForType |
| `src/legal/prerender.test.ts` | 17 | escapeHtml — the whole reason this module can use string concatenation |
| `src/lib/accountDeletionReviewApi.test.ts` | 7 | accountDeletionReview.list |
| `src/lib/adminPushApi.test.ts` | 7 | sendAdminPushConfirmation |
| `src/lib/api.test.ts` | 8 | admin.deleteBranch |
| `src/lib/auditGate.test.ts` | 26 | audit gate — the real 2026-11-18 web shape |
| `src/lib/authSignOut.test.ts` | 2 | auth.signOut |
| `src/lib/banners.test.ts` | 17 | selectActiveBanners |
| `src/lib/branchDeletion.test.ts` | 9 | branchHasBlockingDependencies |
| `src/lib/branchImport.test.ts` | 34 | splitRows |
| `src/lib/bundleForbiddenLibs.test.ts` | 12 | forbidden-library signatures — positive control |
| `src/lib/campaigns.test.ts` | 12 | selectLiveCampaigns (mirrors the public RLS) |
| `src/lib/codePins.test.ts` | 12 | check-workflow-pins |
| `src/lib/confirmCopy.test.ts` | 6 | cancel-order confirmation |
| `src/lib/consoleAudience.test.ts` | 12 | console audience |
| `src/lib/consoleLoadApi.test.ts` | 15 | orders.lazywaitMonitor |
| `src/lib/couponsApi.test.ts` | 46 | normaliseCode — the difference between a working code and a dead one |
| `src/lib/deliveryMap.test.ts` | 14 | zones and areas |
| `src/lib/documentLang.test.ts` | 6 | applyDocumentLang |
| `src/lib/e2eServeDist.test.ts` | 3 | e2e/serve-dist.mjs source patterns |
| `src/lib/geo.test.ts` | 11 | pointInPolygon (UX pre-check) |
| `src/lib/googleMaps.test.ts` | 11 | closeRing / openRing — GeoJSON rings are closed, editor paths are open |
| `src/lib/httpsImageUrl.test.ts` | 7 | isHttpsImageUrl mirrors public.is_https_image_url |
| `src/lib/imageUpload.test.ts` | 21 | fitWithin |
| `src/lib/immutableAssetNames.test.ts` | 3 | findUnhashedAssets |
| `src/lib/integrationProvider.test.ts` | 4 | initialProviderName |
| `src/lib/integrationsUpsertStale.test.ts` | 6 | integrations.upsert stale-form guard |
| `src/lib/lazywaitMatch.test.ts` | 11 | normalizeName |
| `src/lib/lazywaitRequeue.test.ts` | 15 | lazywaitRequeueEligibility (mirror of SQL rule) |
| `src/lib/legal.test.ts` | 6 | legal document registry |
| `src/lib/loyaltyRulesSummary.test.ts` | 15 | loyaltyRulesSummary |
| `src/lib/loyaltyStats.test.ts` | 8 | loyaltyTiles |
| `src/lib/mappers.test.ts` | 32 | catalog mappers |
| `src/lib/maps.test.ts` | 8 | isPlottable |
| `src/lib/menuOrdering.test.ts` | 13 | sortRows |
| `src/lib/mirrorParity.test.ts` | 4 | cross-app lib mirrors stay identical |
| `src/lib/moyasarAdminTest.test.ts` | 20 | canRunMoyasarAdminTestCheckout |
| `src/lib/moyasarWebhookVerification.test.ts` | 6 | webhookVerificationNotice |
| `src/lib/numericField.test.ts` | 13 | parseNumericCommit — inputs that must never persist a zero |
| `src/lib/observability/devTest.test.ts` | 3 | admin dev Sentry test facility |
| `src/lib/onlinePaymentGate.test.ts` | 6 | canEnableOnlinePayment |
| `src/lib/operationsAlertsApi.test.ts` | 13 | safeAlertCount |
| `src/lib/operationsAlertsCapability.test.ts` | 6 | classifyOperationsAlertsProbe |
| `src/lib/operationsHealthApi.test.ts` | 10 | pushFailureMetrics |
| `src/lib/operationsHealthCapability.test.ts` | 12 | classifyOperationsHealthProbe |
| `src/lib/opsApiResilience.test.ts` | 9 | opsApi.branchReference — missing-table resilience |
| `src/lib/opsVariantClosing.test.ts` | 11 | branchVariantAvailability |
| `src/lib/orderIntegrityCapability.test.ts` | 17 | classifyWatchdogProbe |
| `src/lib/orderIntegrityTriage.test.ts` | 7 | canTriageRole (admin-only triage) |
| `src/lib/otpDigits.test.ts` | 7 | foldArabicDigits |
| `src/lib/payment.test.ts` | 17 | checkout payment availability |
| `src/lib/paymentGatewayApi.test.ts` | 5 | paymentGateway.testCheckoutResult |
| `src/lib/productEditMapper.test.ts` | 2 | product write mapping |
| `src/lib/productImages.test.ts` | 21 | product image type gate |
| `src/lib/productImagesRemove.test.ts` | 8 | productImages.removeByUrl |
| `src/lib/pwa/adminPushState.test.ts` | 9 | resolveAdminPushState |
| `src/lib/pwa/pushSubscription.test.ts` | 13 | urlBase64ToUint8Array |
| `src/lib/pwa/pushSupport.test.ts` | 16 | pushReadiness |
| `src/lib/pwa/serviceWorkerPush.test.ts` | 21 | sw.js — push handler |
| `src/lib/reports.test.ts` | 12 | buildCouponUsage |
| `src/lib/riyadhWindowWiring.test.ts` | 1 | scheduling windows are Riyadh time |
| `src/lib/roles.test.ts` | 6 | role surface routing |
| `src/lib/sessionPersistence.test.ts` | 3 | supabase client session persistence |
| `src/lib/staleAssetRecovery.test.ts` | 18 | failedAssetUrl |
| `src/lib/supabaseKey.test.ts` | 18 | publicSupabaseKey |
| `src/lib/supportContact.test.ts` | 16 | placeholder guard (no placeholder ever reaches a customer) |
| `src/lib/vercelConfig.test.ts` | 13 | vercel.json is expressible by this model |
| `src/lib/vercelIgnoreBuild.test.ts` | 6 | which changes Vercel builds |
| `src/lib/webBudget.test.ts` | 8 | startupFontNames |
| `src/lib/westernDigits.guard.test.ts` | 7 | Western digits in source (F-X14-011) |
| `src/utils/calculations.test.ts` | 80 | getVATBreakdown |
| `src/utils/csvReader.test.ts` | 15 | readCsv — fields and records |

### `supabase/functions/`

90 files, 1592 declared test blocks.

| File | Blocks | First suite |
| --- | --- | --- |
| `supabase/functions/_shared/accountDeleteProcessHandler.test.ts` | 22 | account-delete-process caller gate |
| `supabase/functions/_shared/accountDeleteRequestHandler.test.ts` | 17 | account-delete-request gates |
| `supabase/functions/_shared/accountDeletion.test.ts` | 30 | classifyBlockers — only real, prioritized states |
| `supabase/functions/_shared/accountDeletionCapturableWiring.test.ts` | 3 | account-delete-process blocks on capturable checkout sessions |
| `supabase/functions/_shared/accountDeletionStaffWiring.test.ts` | 6 | account-delete-request refuses staff before any verification or enqueue |
| `supabase/functions/_shared/adminAuth.test.ts` | 9 | decideAdminAuthorization |
| `supabase/functions/_shared/adminAuthWiring.test.ts` | 19 | %s admin gate wiring |
| `supabase/functions/_shared/adminPush.test.ts` | 50 | scopeFor |
| `supabase/functions/_shared/adminPushDispatchHandler.test.ts` | 24 | admin-push-dispatch caller gate |
| `supabase/functions/_shared/adminPushWiring.test.ts` | 29 | the admin channel is separate from the customer channel |
| `supabase/functions/_shared/alertDispatchWiring.test.ts` | 18 | operations-alert-dispatch is inert until deliberately enabled |
| `supabase/functions/_shared/apiKeys.test.ts` | 16 | key selection |
| `supabase/functions/_shared/auditTrailWiring.test.ts` | 11 | push-dispatch broadcast: targeting and send unchanged |
| `supabase/functions/_shared/authHook.test.ts` | 14 | normalizeHookSecret |
| `supabase/functions/_shared/authSendSmsWhatsappHandler.test.ts` | 16 | auth-send-sms-whatsapp signature gate |
| `supabase/functions/_shared/dailyEmail.test.ts` | 14 | the headline answers whether the owner has to act |
| `supabase/functions/_shared/deployFunctionsWiring.test.ts` | 9 | deploy-functions.yml |
| `supabase/functions/_shared/emailTestConfigHandler.test.ts` | 11 | email-test-config admin gate |
| `supabase/functions/_shared/emailTestConfigWiring.test.ts` | 7 | email-test-config validates the SMTP endpoint before connecting |
| `supabase/functions/_shared/functionRegion.test.ts` | 3 | internalFunctionUrl |
| `supabase/functions/_shared/lazywait.test.ts` | 110 | buildCreateOrderPayload — confirmed contract (owner-supplied 2026-08-24) |
| `supabase/functions/_shared/lazywaitApi.test.ts` | 50 | request serialization — paths/methods/query |
| `supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts` | 11 | %s base-URL guard |
| `supabase/functions/_shared/lazywaitCancelledGate.test.ts` | 2 | lazywait-sync, told %s by the gate |
| `supabase/functions/_shared/lazywaitCatalog.test.ts` | 27 | extractCatalogList (response envelope) |
| `supabase/functions/_shared/lazywaitCatalogHandler.test.ts` | 10 | lazywait-catalog admin gate |
| `supabase/functions/_shared/lazywaitConnectFailure.test.ts` | 15 | classifyConnectFailure — only a PROVEN never-connected failure is reported |
| `supabase/functions/_shared/lazywaitCrm.test.ts` | 10 | matchCrmCustomer |
| `supabase/functions/_shared/lazywaitGateLogWiring.test.ts` | 6 | lazywait-sync: a gate refusal that writes no row logs the order id |
| `supabase/functions/_shared/lazywaitLink.test.ts` | 4 | linkFacts |
| `supabase/functions/_shared/lazywaitOrderPayments.test.ts` | 17 | a card order certain to be paid |
| `supabase/functions/_shared/lazywaitPaidLookupDeferral.test.ts` | 7 | a card-paid order whose payment lookup fails is deferred, never sent unpaid |
| `supabase/functions/_shared/lazywaitPaymentSyncHandler.test.ts` | 13 | lazywait-payment-sync |
| `supabase/functions/_shared/lazywaitReapWithoutWorkerWiring.test.ts` | 2 | the SQL reap matches the worker |
| `supabase/functions/_shared/lazywaitSnooze.test.ts` | 7 | readLazywaitSnoozes |
| `supabase/functions/_shared/lazywaitSnoozeSyncHandler.test.ts` | 7 | lazywait-snooze-sync |
| `supabase/functions/_shared/lazywaitSweepsWiring.test.ts` | 9 | lazywait-sync sweeps run when the integration is off or misconfigured |
| `supabase/functions/_shared/lazywaitWebhookHandler.test.ts` | 23 | lazywait-webhook gate |
| `supabase/functions/_shared/legacyKeyGuard.test.ts` | 6 | the legacy Supabase API keys stay out of the tree |
| `supabase/functions/_shared/moyasar.test.ts` | 123 | minor units (halalas) |
| `supabase/functions/_shared/moyasarBindingMismatch.test.ts` | 5 | a paid Moyasar payment that does not match its attempt (%s flow) |
| `supabase/functions/_shared/moyasarDuplicatePayment.test.ts` | 30 | a declined payment no longer closes its attempt (C1 part 1) |
| `supabase/functions/_shared/moyasarHttp.test.ts` | 10 | parseMoyasarProxyUrl |
| `supabase/functions/_shared/moyasarRefund.test.ts` | 49 | moyasarRefundUrl / moyasarPaymentUrl |
| `supabase/functions/_shared/operationsAlertDispatchHandler.test.ts` | 22 | operations-alert-dispatch caller gate |
| `supabase/functions/_shared/orderIntakeHandler.test.ts` | 12 | order-intake refuses before placing anything |
| `supabase/functions/_shared/orderIntakeSyncWiring.test.ts` | 36 | order-intake — immediate POS sync, and no premature promise |
| `supabase/functions/_shared/paymentAdminTestReturnHandler.test.ts` | 3 | payment-admin-test-return |
| `supabase/functions/_shared/paymentAfterResponse.test.ts` | 3 | runAfterResponse |
| `supabase/functions/_shared/paymentInitiateGuards.test.ts` | 11 | no invoice outlives its attempt (C1 part 4) |
| `supabase/functions/_shared/paymentInitiateSingleInvoice.test.ts` | 14 | two concurrent initiates, %s flow |
| `supabase/functions/_shared/paymentPosTiming.test.ts` | 3 | a confirmation never posts the payment to the POS |
| `supabase/functions/_shared/paymentReconcile.test.ts` | 22 | decideReconcile |
| `supabase/functions/_shared/paymentReconcileSweep.test.ts` | 24 | the sweep confirms a captured payment the webhook never delivered |
| `supabase/functions/_shared/paymentReconcileWiring.test.ts` | 20 | payment-reconcile can only read from Moyasar and confirm through the existing path |
| `supabase/functions/_shared/paymentRefundQueue.test.ts` | 8 | one stuck refund no longer takes every claim of a run |
| `supabase/functions/_shared/paymentRefundUnreadableLookup.test.ts` | 4 | an unreadable reconciliation lookup never permits a second refund |
| `supabase/functions/_shared/paymentReturnHandler.test.ts` | 5 | payment-return |
| `supabase/functions/_shared/paymentSyncDisclosure.test.ts` | 8 | what the POS receives about a card payment |
| `supabase/functions/_shared/paymentSyncKick.test.ts` | 4 | triggerLazywaitSyncOnce — the post-payment POS kick |
| `supabase/functions/_shared/paymentTestCheckout.test.ts` | 20 | allowTestModeCheckout() |
| `supabase/functions/_shared/paymentTestConfigHandler.test.ts` | 23 | payment-test-config admin gate |
| `supabase/functions/_shared/paymentVerifyProcessing.test.ts` | 11 | invoicePaymentProcessing |
| `supabase/functions/_shared/paymentVerifyTerminal.test.ts` | 26 | a session with nothing payable is answered terminal, without a key |
| `supabase/functions/_shared/paymentWebhookDeferral.test.ts` | 15 | a switched-off provider asks for the event to come back |
| `supabase/functions/_shared/paymentWebhookSiblingInvoiceRead.test.ts` | 13 | siblingInvoiceReadFailure |
| `supabase/functions/_shared/paymentWiring.test.ts` | 80 | payment functions talk to Moyasar only |
| `supabase/functions/_shared/posPaidFlag.test.ts` | 32 | posIsPaidFlag: a ticket is created paid only when the payment is certain |
| `supabase/functions/_shared/pushAdminGateBehaviour.test.ts` | 9 | push-dispatch %s: the admin gate |
| `supabase/functions/_shared/pushDispatchTimeoutWiring.test.ts` | 7 | push-dispatch: the Expo send is bounded |
| `supabase/functions/_shared/pushOrderUpdatesPreference.test.ts` | 3 | push-dispatch honours order_updates_enabled = false |
| `supabase/functions/_shared/pushPosSyncCancelled.test.ts` | 6 | push-dispatch pos_sync: a cancelled order is told nothing about the POS |
| `supabase/functions/_shared/pushReadyCopyWiring.test.ts` | 5 | push-dispatch ready copy is order-type aware |
| `supabase/functions/_shared/pushStaleAudienceCopy.test.ts` | 20 | pos_sync: a queued message that has gone stale is closed, not sent |
| `supabase/functions/_shared/rest.test.ts` | 42 | cleanSelect — whitespace stripped exactly as postgrest-js stripped it |
| `supabase/functions/_shared/restNoSupabaseJs.test.ts` | 5 | order-intake carries no npm dependency |
| `supabase/functions/_shared/smtpTarget.test.ts` | 33 | parseSmtpTarget |
| `supabase/functions/_shared/staffAccountsHandler.test.ts` | 17 | staff-accounts admin gate |
| `supabase/functions/_shared/syncLog.test.ts` | 8 | syncLogOutcome |
| `supabase/functions/_shared/webhookReliabilityWiring.test.ts` | 11 | lazywait-webhook |
| `supabase/functions/_shared/webPush.test.ts` | 29 | base64url |
| `supabase/functions/_shared/whatsapp.test.ts` | 18 | normalizePhoneE164 |
| `supabase/functions/_shared/whatsappLoginSendWiring.test.ts` | 14 | whatsappSend.ts — the Meta send has a deadline |
| `supabase/functions/_shared/whatsappTestConfigHandler.test.ts` | 12 | whatsapp-test-config admin gate |
| `supabase/functions/_shared/whatsappWebhookHandler.test.ts` | 13 | whatsapp-webhook GET (subscription handshake) |
| `supabase/functions/payment-return/returnLink.test.ts` | 11 | sanitizeUuid |
| `supabase/functions/push-dispatch/broadcastLog.test.ts` | 9 | broadcast log row |
| `supabase/functions/push-dispatch/expoHeaders.test.ts` | 7 | expoPushHeaders |
| `supabase/functions/staff-accounts/audit.test.ts` | 4 | staffAuditArgs |
| `supabase/functions/staff-accounts/guards.test.ts` | 9 | staff-accounts manageable-role allow-list |
