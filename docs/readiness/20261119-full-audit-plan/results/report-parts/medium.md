## Medium findings

Every medium finding as recorded (final severity may differ where a reconciliation re-graded it; see the package file). Low and info findings are in [index/all-findings-raw.tsv](index/all-findings-raw.tsv).

| Finding | Title | Effective | Record |
| --- | --- | --- | --- |
| F-CIW-01-001 | A production EAS build with TestFlight auto-submit can be started from any branch or tag, with no confirmation and no environment | yes | [CIW-01.md](findings/CIW-01.md) |
| F-CIW-01-S001 | The "guard is still registered" check passes for a hook that no longer runs the guard | yes | [CIW-01.second.md](findings/CIW-01.second.md) |
| F-CIW-01-S002 | The SQL replay is skipped when a migration or SQL suite is renamed out of its directory | yes | [CIW-01.second.md](findings/CIW-01.second.md) |
| F-CIW-01-S003 | EAS builds, including the production profile and the iOS TestFlight submit, can be started from any ref with no confirmation, unli | yes | [CIW-01.second.md](findings/CIW-01.second.md) |
| F-CIW-01-S004 | The seven-function payment deploy runs sequentially, opener first, with no rollback and no concurrency group, although its own hea | yes | [CIW-01.second.md](findings/CIW-01.second.md) |
| F-DBM-01-S001 | No test covers the admin loyalty adjustment, the integration-settings RPC gates, or record_order_sync, and the harness hides AAL1 | yes | [DBM-01.second.md](findings/DBM-01.second.md) |
| F-DBM-01-S002 | The early place_order bodies credit spendable loyalty points when the order is placed, unpaid, with no reversal on cancel | no | [DBM-01.second.md](findings/DBM-01.second.md) |
| F-DBM-02-S001 | import_lazywait_catalog deactivates the whole menu when the pulled cache is empty or partial | yes | [DBM-02.second.md](findings/DBM-02.second.md) |
| F-DBM-02-S004 | The 2026-07-08 reaper re-sends an order that has no ref on the claim that no POS ticket can exist | no | [DBM-02.second.md](findings/DBM-02.second.md) |
| F-DBM-02-S005 | The queue claim and the admin retry ignore orders.status = 'cancelled' | no | [DBM-02.second.md](findings/DBM-02.second.md) |
| F-DBM-02-S011 | confirm_order_payment accepted a second, different payment for an already paid order | no | [DBM-02.second.md](findings/DBM-02.second.md) |
| F-DBM-03-S001 | place_order (file 2) never enforced modifier group cardinality or duplicate modifiers | no | [DBM-03.second.md](findings/DBM-03.second.md) |
| F-DBM-04-003 | Account erasure does not wait for an expired session whose payment can still be captured | yes | [DBM-04.md](findings/DBM-04.md) |
| F-DBM-04-S004 | Expired card sessions stay `pending_payment` for ever, which blocks account deletion for 30 days | yes | [DBM-04.second.md](findings/DBM-04.second.md) |
| F-DBM-04-S005 | `finalize_checkout_session` can attach one provider charge to two sessions and mark both orders paid | yes | [DBM-04.second.md](findings/DBM-04.second.md) |
| F-DBM-04-S011 | No SQL test at the pinned commit exercises `finalize_checkout_session`, the push registration RPCs or the scheduler secret check | yes | [DBM-04.second.md](findings/DBM-04.second.md) |
| F-DBM-05-001 | A proven non-final POS failure produces a pos_failed event that is always superseded, so the customer is never told | yes | [DBM-05.md](findings/DBM-05.md) |
| F-DBM-05-S001 | The reaper's "safe requeue" branch can never survive: the stale lease equals the deadline, and a requeued row is dead-lettered in  | yes | [DBM-05.second.md](findings/DBM-05.second.md) |
| F-DBM-05-S002 | The 10-minute deadline runs from first eligibility, not from the first attempt: an outage of the worker or of its configuration de | yes | [DBM-05.second.md](findings/DBM-05.second.md) |
| F-DBM-08-001 | A failing alert evaluator or digest generator looks healthy to the scheduled-jobs monitor, so alerting can stop with no alert | yes. | [DBM-08.md](findings/DBM-08.md) |
| F-DBM-09-001 | Job health judges the evaluator and digest crons by pg_cron status only, and both functions trap every error and return normally,  | yes | [DBM-09.md](findings/DBM-09.md) |
| F-DBM-09-S001 | The alert evaluator monitors its own cron, so a dead evaluator emits no alert on any channel, and the documentation says external  | yes | [DBM-09.second.md](findings/DBM-09.second.md) |
| F-DBM-11-S005 | The stale-refund reaper has no executing test, and the scheduler's self-verification skips the driver's grants | yes | [DBM-11.second.md](findings/DBM-11.second.md) |
| F-DBM-12-001 | The order-flow baseline drops zero-order weeks, so it can never read below 1 and the card reports a critical "orders stopped" for  | yes | [DBM-12.md](findings/DBM-12.md) |
| F-DBM-12-002 | A completed order whose POS sync is blocked keeps Order Integrity failing for ever, and the only exits are a POS resend or direct  | yes | [DBM-12.md](findings/DBM-12.md) |
| F-DBM-12-S001 | The order-flow card fires a critical `failing` on ordinary quiet hours, and its "quiet hour means idle" guard is unreachable | yes | [DBM-12.second.md](findings/DBM-12.second.md) |
| F-DBM-12-S002 | Stranded-order health counts handled orders that have no way out, so the platform can stay `failing` indefinitely | yes | [DBM-12.second.md](findings/DBM-12.second.md) |
| F-DBM-13-001 | The modifier-group rule (required, min, max, no duplicates) is enforced only for cash orders; the card path prices and admits cart | yes | [DBM-13.md](findings/DBM-13.md) |
| F-DBM-13-S001 | Online checkout snapshots are never checked for modifier required, minimum, maximum or duplicate rules | yes | [DBM-13.second.md](findings/DBM-13.second.md) |
| F-DBM-14-001 | Branch staff and call centre can undo an administrator's untimed closure, directly or by converting it into a timed one the sweepe | yes | [DBM-14.md](findings/DBM-14.md) |
| F-DBM-14-002 | The online checkout snapshot does not enforce per-branch option availability, so a card order can be paid for an option the branch | yes | [DBM-14.md](findings/DBM-14.md) |
| F-DBM-14-S001 | A branch operator can overwrite or reopen an admin's untimed closure of an item or option | yes | [DBM-14.second.md](findings/DBM-14.second.md) |
| F-DBM-14-S002 | The call centre can convert or clear an admin's untimed delivery pause | yes | [DBM-14.second.md](findings/DBM-14.second.md) |
| F-DBM-14-S007 | Modifier availability is enforced only in `place_order`; the online checkout snapshot still ignores it | yes | [DBM-14.second.md](findings/DBM-14.second.md) |
| F-DBM-15-001 | The cron allowlist watches 6 of the 12 scheduled jobs; the refund worker was already left out when this file closed the same gap f | yes | [DBM-15.md](findings/DBM-15.md) |
| F-DBM-15-S001 | The order-flow card goes critical `failing` on any hour that merely tends to be quiet, and its "normally quiet" guard can never fi | no | [DBM-15.second.md](findings/DBM-15.second.md) |
| F-DBM-17-002 | The importer sets a tiered product's "from" price and POS price id from a price row it then deactivates in the same run | yes | [DBM-17.md](findings/DBM-17.md) |
| F-DBM-17-S002 | compute_order_snapshot, the online price check, enforces neither per-branch modifier availability nor modifier cardinality, and ch | no | [DBM-17.second.md](findings/DBM-17.second.md) |
| F-DBM-17-S003 | begin_session_attempt (provider-generic) was written without the loyalty multi-spend guard its Tap twin had, while its header says | no. | [DBM-17.second.md](findings/DBM-17.second.md) |
| F-DBM-17-S004 | the product_variants read policy calls is_staff(), which anon cannot execute, so every signed-out read of price tiers fails | no. | [DBM-17.second.md](findings/DBM-17.second.md) |
| F-DBM-17-S005 | begin_payment_attempt opens a payment on a cancelled order | no. | [DBM-17.second.md](findings/DBM-17.second.md) |
| F-DBM-17-S006 | this file's place_order and insert_order_from_snapshot credit spendable loyalty points at order creation | no. | [DBM-17.second.md](findings/DBM-17.second.md) |
| F-DBM-18-002 | The online snapshot skips per-branch option availability and ignores snooze expiry, so it disagrees with place_order on the same c | yes | [DBM-18.md](findings/DBM-18.md) |
| F-DBM-18-S002 | The online snapshot ignores per-branch option closures and snooze expiry that `place_order` enforces | yes | [DBM-18.second.md](findings/DBM-18.second.md) |
| F-DBM-18-S003 | The online path enforces no modifier contract and no quantity cap | yes | [DBM-18.second.md](findings/DBM-18.second.md) |
| F-DBM-19-001 | The comp columns were added to orders without the customer column grant, breaking every customer order read for three weeks | no | [DBM-19.md](findings/DBM-19.md) |
| F-DBM-19-S002 | The online path accepts options a branch has closed; the cash path refuses them | yes. | [DBM-19.second.md](findings/DBM-19.second.md) |
| F-DBM-19-S003 | The online path does not enforce modifier-group cardinality; the importer in this package creates required groups | yes | [DBM-19.second.md](findings/DBM-19.second.md) |
| F-DBM-19-S004 | place_order replays the first order for a reused idempotency key without comparing the request | yes | [DBM-19.second.md](findings/DBM-19.second.md) |
| F-DBM-20-010 | The concurrent-retry recovery branch of begin_checkout_session has no automated test | yes | [DBM-20.md](findings/DBM-20.md) |
| F-DBM-20-S002 | admin_search_role_candidates matches a digit fragment of any query against every phone, so a name or e-mail containing a digit flo | yes | [DBM-20.second.md](findings/DBM-20.second.md) |
| F-DBM-20-S006 | erasure clears comp_member_audit.target_phone only for the customer's current number, so an earlier number stays on the permanent  | no | [DBM-20.second.md](findings/DBM-20.second.md) |
| F-DBM-21-S001 | Any third party can exhaust a victim's login OTP budget and keep their login in cooldown | yes | [DBM-21.second.md](findings/DBM-21.second.md) |
| F-DBM-22-001 | The alert-mail driver ignores failed rows, so a failed alert is never retried on its own | yes | [DBM-22.md](findings/DBM-22.md) |
| F-DBM-22-003 | The online-order snapshot does not enforce per-branch modifier availability, and refuses products whose snooze has already expired | no | [DBM-22.md](findings/DBM-22.md) |
| F-DBM-22-S001 | The dispatch driver never invokes the dispatcher for a row in status failed, so the advertised retry does not happen | yes | [DBM-22.second.md](findings/DBM-22.second.md) |
| F-DBM-22-S003 | compute_order_snapshot does not apply two availability rules that place_order applies, although the header and the code say the tw | yes | [DBM-22.second.md](findings/DBM-22.second.md) |
| F-DBM-23-001 | The online-order snapshot skips modifier availability and the product snooze expiry that place_order enforces | yes | [DBM-23.md](findings/DBM-23.md) |
| F-DBM-23-S001 | The item-exclusion migration cannot enforce the apply order it documents; applied without the pickup-only step it lands, passes it | yes | [DBM-23.second.md](findings/DBM-23.second.md) |
| F-DBM-23-S004 | Points expiry has no minimum lead time: the first wipe can be the next day, and editing the anchor or period while enabled pulls t | yes | [DBM-23.second.md](findings/DBM-23.second.md) |
| F-DBM-23-S007 | The card-checkout snapshot never checks per-branch modifier availability, although the cash path does | yes | [DBM-23.second.md](findings/DBM-23.second.md) |
| F-DBM-24-002 | The data export tells the customer it holds everything personal to them, but omits several sources of their personal data | yes | [DBM-24.md](findings/DBM-24.md) |
| F-DBM-24-005 | This rewrite carries the online snapshot's missing availability checks again | yes | [DBM-24.md](findings/DBM-24.md) |
| F-DBM-24-S002 | The online snapshot path still lacks the lazy-expiry rule and any modifier-availability check | yes | [DBM-24.second.md](findings/DBM-24.second.md) |
| F-DBM-24-S005 | export_my_data says it returns everything personal, and omits tables the erasure path deletes | yes | [DBM-24.second.md](findings/DBM-24.second.md) |
| F-DBM-25-001 | Accepting a branch delivery request overwrites an existing closure, turning an untimed pause into a timed one or shortening a long | yes | [DBM-25.md](findings/DBM-25.md) |
| F-DBM-25-002 | Deleting a reference entry, or its branch, erases the audit trail of who revealed that credential | yes | [DBM-25.md](findings/DBM-25.md) |
| F-DBM-25-S001 | The platform rollup is dropped when a driver has any critical condition, even one that does not express the driver's state | yes | [DBM-25.second.md](findings/DBM-25.second.md) |
| F-DBM-25-S002 | Accepting a delivery request can shorten a closure the call centre already set | yes | [DBM-25.second.md](findings/DBM-25.second.md) |
| F-DBM-25-S003 | Reveal audit rows are deleted with their entry, and credential writes leave no audit at all | yes | [DBM-25.second.md](findings/DBM-25.second.md) |
| F-DBM-26-001 | Loyalty points are credited only when an administrator manually marks the order delivered in the console; nothing else ever promot | yes | [DBM-26.md](findings/DBM-26.md) |
| F-DBM-26-007 | Three of the five hardening items have no SQL test, and the migration's own checks for them are source-level only | yes | [DBM-26.md](findings/DBM-26.md) |
| F-DBM-26-S002 | `deactivate_push_device` is owner-scoped, but `register_push_device` still lets any signed-in user take over any known token and s | yes. | [DBM-26.second.md](findings/DBM-26.second.md) |
| F-DBM-27-S002 | The call-centre exclusion on the tier snooze RPCs is claimed to be tested and is not | yes | [DBM-27.second.md](findings/DBM-27.second.md) |
| F-DBM-28-001 | The card-payment path (`compute_order_snapshot`) accepts a modifier the branch has closed; only the cash path refuses it | yes | [DBM-28.md](findings/DBM-28.md) |
| F-DBM-28-S001 | compute_order_snapshot never checks per-branch modifier availability, so a closed option can be sold on the card path | yes. | [DBM-28.second.md](findings/DBM-28.second.md) |
| F-DBM-28-S003 | Nothing pins the branch scope of the new tier check; a mutant that drops it survives the file's own verification and the paired su | yes | [DBM-28.second.md](findings/DBM-28.second.md) |
| F-DBM-28-S006 | place_order replays the existing order for the same idempotency key without looking at what this call asks for | yes | [DBM-28.second.md](findings/DBM-28.second.md) |
| F-DBM-30-002 | The scheduler signature verifier has no executing test | yes | [DBM-30.md](findings/DBM-30.md) |
| F-DBM-30-S001 | A demoted or removed admin keeps receiving closure notifications and cannot unsubscribe | yes | [DBM-30.second.md](findings/DBM-30.second.md) |
| F-DBM-30-S002 | The scheduler signature verifier, the only gate on a `verify_jwt = false` function, has no database test | yes | [DBM-30.second.md](findings/DBM-30.second.md) |
| F-DBM-31-S001 | The prune job and the database size are not monitored, so a silent stop is found only when Production turns read-only | yes | [DBM-31.second.md](findings/DBM-31.second.md) |
| F-DBM-33-001 | The 50-per-line cap is bypassed by splitting one item across many lines | yes. | [DBM-33.md](findings/DBM-33.md) |
| F-DBM-33-S001 | The per-line quantity cap of 50 is bypassed by sending many lines; nothing bounds line count, units per order or order total | yes | [DBM-33.second.md](findings/DBM-33.second.md) |
| F-DBM-36-001 | R15, R16 and order-less R17 incidents have no reachable exit, so after the decided hand refund they stay critical for good and pin | yes | [DBM-36.md](findings/DBM-36.md) |
| F-DBM-36-S001 | R15 and R16 incidents (and R17 after a hand refund) have no way to resolve, so one duplicate payment leaves platform health failin | yes | [DBM-36.second.md](findings/DBM-36.second.md) |
| F-DBM-36-S002 | PG-25 removes the only signal for a payment that Moyasar captured but nothing verified, and the reconciliation sweep that was to r | yes | [DBM-36.second.md](findings/DBM-36.second.md) |
| F-DBM-38-001 | A refund the worker never claims is reported nowhere, and the refund worker's cron job is missing from the health card's allowlist | yes. | [DBM-38.md](findings/DBM-38.md) |
| F-DBM-38-002 | R15, R16 and order-less R17 incidents still have no reachable exit in the effective watchdog | yes. | [DBM-38.md](findings/DBM-38.md) |
| F-DBM-38-S001 | A re-detected incident loses the administrator's acknowledgement note on the next scan | yes | [DBM-38.second.md](findings/DBM-38.second.md) |
| F-DBT-02-001 | The subscription suite says it pins `is_admin()` (role and AAL2) on all three RPCs, but a role-only gate passes it | yes | [DBT-02.md](findings/DBT-02.md) |
| F-DBT-08-005 | Lazywait add-on import suite accepts any VAT gross-up above the net price | yes | [DBT-08.md](findings/DBT-08.md) |
| F-DBT-09-001 | The quarantined mapping suite leaves the api_token non-leak check and the customer gate unguarded in CI, for a stale fixture count | yes | [DBT-09.md](findings/DBT-09.md) |
| F-DBT-10-001 | The reaper suite runs the reaper with all triggers off and asserts an auto-retry schedule that production removes | yes | [DBT-10.md](findings/DBT-10.md) |
| F-DBT-10-002 | Seven reaper mutations survive every suite that calls the reaper, including removing the lease timeout and nulling the POS referen | yes | [DBT-10.md](findings/DBT-10.md) |
| F-DBT-10-003 | The requeue suite's rejection helper cannot fail, so the eligibility gate can be removed or a may-have-sent order made requeueable | yes | [DBT-10.md](findings/DBT-10.md) |
| F-DBT-11-005 | No suite asserts that `import_lazywait_catalog` refuses a non-admin, although `authenticated` can execute it and it deactivates th | yes | [DBT-11.md](findings/DBT-11.md) |
| F-DBT-12-001 | The preview-parity assertions cannot fail when the preview returns NULL, so the checkout figure these suites exist to pin is ungua | yes | [DBT-12.md](findings/DBT-12.md) |
| F-DBT-12-003 | The multiplier resolver's ordering below product-over-category, its window end and its upper bound are untested, though the header | yes | [DBT-12.md](findings/DBT-12.md) |
| F-DBT-13-001 | The customer-scan checks on payment_records, integration_sync_logs and order_refunds cannot fail, and no suite catches those table | yes | [DBT-13.md](findings/DBT-13.md) |
| F-DBT-13-007 | Case 11 is presented as closing loyalty multi-spend, but it tests only the attempt-time check; the paths that still double-spend a | yes | [DBT-13.md](findings/DBT-13.md) |
| F-DBT-14-001 | The one-payment refusal suite never models the production call shape, so the paid-status filter on the replay check is untested | yes | [DBT-14.md](findings/DBT-14.md) |
| F-DBT-14-003 | The activation suite's privilege checks cannot see a PUBLIC grant or a NULL ACL | yes | [DBT-14.md](findings/DBT-14.md) |
| F-DBT-16-001 | The earn-shortfall case cannot see a missing ledger row, so a cancellation that moves the balance without recording it passes | yes | [DBT-16.md](findings/DBT-16.md) |
| F-DBT-17-001 | No suite fails when the refund ledger's read policy is opened to every signed-in user | yes | [DBT-17.md](findings/DBT-17.md) |
| F-DBT-18-002 | The authorization gates on three integrity RPCs that the console calls are exercised by no suite | yes | [DBT-18.md](findings/DBT-18.md) |
| F-DBT-19-001 | order_read_contracts CASE 6 cannot fail: no order_items row exists when it runs, so an order_items policy open to every signed-in  | yes | [DBT-19.md](findings/DBT-19.md) |
| F-DBT-20-001 | place_order_variants never checks the tier on a paid online order line, so an online Large can be ticketed to the kitchen as a Sma | yes | [DBT-20.md](findings/DBT-20.md) |
| F-DBT-22-001 | A refund the worker never attempts is reported by nothing, and the suite pins that silence | yes | [DBT-22.md](findings/DBT-22.md) |
| F-DBT-23-001 | No suite examines the production `jwt_has_aal2()` body: the harness replaces it before any suite runs, so the staff MFA suite pass | yes | [DBT-23.md](findings/DBT-23.md) |
| F-DELTA-04-001 | The widened session lookup ignores an attempt that already carries a captured payment once its window has lapsed, so the same cart | yes | [DELTA-04.md](delta/DELTA-04.md) |
| F-DELTA-07-001 | A payment on a sibling invoice is acknowledged and dropped when Moyasar answers the invoice read with 401, 403 or 429 | yes | [DELTA-07.md](delta/DELTA-07.md) |
| F-DELTA-08-001 | The on-entry resume of an interrupted card checkout still reopens the old session without comparing its total, and a test pins tha | yes | [DELTA-08.md](delta/DELTA-08.md) |
| F-DELTA-09-001 | A connection that provably never opened now parks the order in `failed`, where its customer message is superseded and nothing retr | yes | [DELTA-09.md](delta/DELTA-09.md) |
| F-DELTA-11-001 | The Payment (and Email, SMS) enable switch still saves with no prompt; the stated reason, the payment freeze, is no longer in CLAU | yes | [DELTA-11.md](delta/DELTA-11.md) |
| F-DLG-01-002 | `is_paid` stated as not sent, in two rows that contradict three other places | yes | [DLG-01.md](findings/DLG-01.md) |
| F-DLG-01-006 | "A test-mode attempt never confirms" omits the testing-phase switch that lifts it | yes | [DLG-01.md](findings/DLG-01.md) |
| F-DLG-01-007 | Refund-resolution table says an unreconciled partial refund is parked; the code retries it | yes | [DLG-01.md](findings/DLG-01.md) |
| F-DLG-01-008 | Section 4 names the unique indexes as "the protection" against two invoices; concurrent starts could create two | no | [DLG-01.md](findings/DLG-01.md) |
| F-DLG-04-001 | The draft says a cancelled paid order is refunded by hand; the code and the app now refund it automatically | yes | [DLG-04.md](findings/DLG-04.md) |
| F-DLG-04-002 | The "do not resend a cancelled order" sentence and its evidence are obsolete: cancelled orders can no longer be resent | yes | [DLG-04.md](findings/DLG-04.md) |
| F-DLG-04-003 | Refund visibility claims are false at the pin: there is an attempt cap, a back-off, an alert rule and a console card | yes | [DLG-04.md](findings/DLG-04.md) |
| F-DLG-05-001 | The published v2.2 text, reproduced as current, says points are added at order placement; since 2026-09-14 they are not | yes | [DLG-05.md](findings/DLG-05.md) |
| F-DLG-05-002 | Sections 1 and 3 and 4 assert, as implemented behaviour, the earning timing the code no longer has, so the draft counsel is meant  | yes | [DLG-05.md](findings/DLG-05.md) |
| F-DLG-06-002 | The refund-promise decision (PAYING ONLINE paragraph 5 brackets, Open decision 3, PAY-4) rests on premises that are stale in three | yes | [DLG-06.md](findings/DLG-06.md) |
| F-DLG-07-002 | The default proposed text still promises that payment records are deleted when the account is deleted; since 2026-11-22 the code k | yes | [DLG-07.md](findings/DLG-07.md) |
| F-DLG-07-003 | PRIV-5 (gap PG-27) says the order-first payment path is open to any signed-in caller; `place_customer_order` has refused online or | yes | [DLG-07.md](findings/DLG-07.md) |
| F-DLG-08-001 | Map-processor correction is still presented as an open draft, and its replacement text re-introduces the sentence that was retract | yes | [DLG-08.md](findings/DLG-08.md) |
| F-DLG-08-003 | Terms draft's product-gap notes TC-1 and TC-4 are superseded by code in the pinned tree | yes | [DLG-08.md](findings/DLG-08.md) |
| F-DLG-09-002 | The draft's premise that online payment is off, "so every current text below is still true today", is false: the switch was read t | yes | [DLG-09.md](findings/DLG-09.md) |
| F-DLG-09-003 | "Customer checkout is refused in TEST mode" omits the testing-phase exception, so "a tester's payment is a real charge" is not alw | yes. | [DLG-09.md](findings/DLG-09.md) |
| F-DLG-09-004 | Refund and duplicate-payment statements (no automatic refund on cancellation, nothing alerts on a duplicate) are overtaken by the  | yes | [DLG-09.md](findings/DLG-09.md) |
| F-DLG-09-005 | "Deleting the account deletes the payment records" (PG-06) and "both ON DELETE CASCADE" are no longer true once the retention migr | yes | [DLG-09.md](findings/DLG-09.md) |
| F-DLG-10-001 | The "Payment" text says cash only, while the document itself records online payment as switched on | yes | [DLG-10.md](findings/DLG-10.md) |
| F-DMG-01-001 | The verified-phone rule and the open/hourly order limits do not apply to online (card) orders, and the section records this as "on | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-002 | Ledger rows 122 and 123 and sections 69 and 70 say NOT APPLIED for two migrations that were already applied before the pinned comm | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-003 | The file gives incompatible answers to "which migrations are unapplied", and nowhere states the current position in one place | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-004 | Section 1 opens with the oldest outstanding-set banners, which contradict the newer ones directly below them | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-005 | Section 5 is titled "Complete authoritative migration ledger" and the file calls it the full mapping, yet 39 of the 162 migration  | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-006 | "Schema alignment" says every repository migration is applied and verified, with no date, while the document's own header says fil | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-007 | Section 21 (and the notes that point at it) present the payment freeze as standing; it was lifted 2026-11-11 and the refund job wa | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-008 | The "rollback is superseded and unsafe" note in section 25 under-counts the later redefinitions and points at the wrong "current b | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-009 | Section 9-B says "two documented rollbacks are already unsafe (section 25, section 27)"; at least four more in this slice are unsa | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-010 | Section 35 says the app build is "safe to ship now" because the two new columns exist; they existed but `authenticated` could not  | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-011 | Sections 40 and 41 are headed "WRITTEN, NOT APPLIED" for two migrations that were applied on 2026-09-01 | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-01-012 | Section 41 says the OTP migration "implies two" function deploys; the ledger and the login document retract that, and following it | yes | [DMG-01.md](findings/DMG-01.md) |
| F-DMG-02-001 | The reconciliation record presents 79 files / 85 rows as the current snapshot and is still linked as "latest" from six places | yes | [DMG-02.md](findings/DMG-02.md) |
| F-DOC-01-001 | Checklist item asks for migration history to be "aligned", which CLAUDE.md forbids repairing | yes | [DOC-01.md](findings/DOC-01.md) |
| F-DOC-01-007 | The "static chip carrying the remedy" shows the remedy only as a hover title and screen-reader label | yes | [DOC-01.md](findings/DOC-01.md) |
| F-DOC-02-001 | Paste-ready App Store text says card payment is off and cash only; the 2026-11-24 read says it is on | yes | [DOC-02.md](findings/DOC-02.md) |
| F-DOC-02-002 | Architecture says customer checkout is refused in TEST mode without the testing-phase exception | yes | [DOC-02.md](findings/DOC-02.md) |
| F-DOC-03-002 | The recovery runbook is missing the Moyasar-era recovery steps and secrets | yes | [DOC-03.md](findings/DOC-03.md) |
| F-DOC-03-005 | BRANCH_DELETION and the confirmation dialog name two cascades; at least ten tables cascade | yes | [DOC-03.md](findings/DOC-03.md) |
| F-DOC-04-002 | DEPENDENCY_ADVISORIES.md says no credential is present while dependencies install; the document's own facts make that doubtful on  | unknown | [DOC-04.md](findings/DOC-04.md) |
| F-DOC-05-010 | Step A1 is written as a no-code, five-minute TEST-mode check; today it needs a Production secret, a TEST-mode gateway while card p | unknown | [DOC-05.md](findings/DOC-05.md) |
| F-DOC-06-001 | G5 (and the "cash launch" gate) says nothing live promises card payment, while the repository's newest read says online payment is | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-002 | The sign-off block still describes the system as a cash system "end to end"; the G1 row (same file) now records online payment on  | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-003 | G7 contradicts itself and G2: "FROZEN under section 6", "refund job's cron is still inactive", and a "known gap" that has a surfac | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-004 | The go/no-go list says iOS is "~54 commits stale", the device gate "never performed", and gives a git test that now returns 210 fi | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-005 | The go/no-go list still describes X4 as unshipped and X3 as three owner actions, after later rows record both as largely done | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-006 | The count of hard blockers is stated as nine, ten, eleven and twelve, and the order counts as 62, 66, 68 and 72 | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-06-007 | Line 258 says the app has no iOS privacy manifest; the measured build says it has one | yes | [DOC-06.md](findings/DOC-06.md) |
| F-DOC-07-001 | The payment section says card payments are off and any card payment is unexpected; the repository's own newest read says they are  | yes | [DOC-07.md](findings/DOC-07.md) |
| F-DOC-07-002 | Three statements in the payment section told responders the opposite of what the code and the owner's decisions said; corrected in | no | [DOC-07.md](findings/DOC-07.md) |
| F-DOC-07-005 | The people the runbook depends on are not named, including the one whose 72-hour clock the runbook starts | yes | [DOC-07.md](findings/DOC-07.md) |
| F-DOC-08-001 | The retry section describes an automatic retry schedule that the database discards, and numbers the code does not use | yes | [DOC-08.md](findings/DOC-08.md) |
| F-DOC-08-002 | The stale-syncing reaper section gives the wrong attempt ceiling and leaves out the branch that stops a duplicate ticket | yes | [DOC-08.md](findings/DOC-08.md) |
| F-DOC-08-003 | An ambiguous 2xx is documented as `blocked`; the worker records `confirmation_required` | yes | [DOC-08.md](findings/DOC-08.md) |
| F-DOC-08-004 | The CRM section says `customer_id` and `customer_cell` are not sent to Create Order; the payload sends both | yes | [DOC-08.md](findings/DOC-08.md) |
| F-DOC-08-005 | The deployment runbook told the reader to run `supabase db push`, which CLAUDE.md section 8 forbids against Production | yes | [DOC-08.md](findings/DOC-08.md) |
| F-DOC-09-001 | The pilot runbook says the worker is not scheduled and gives a `cron.schedule` snippet that would replace the live scheduler with  | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-002 | The failure table and the GO criteria describe automatic retry and an 8-attempt dead-letter that the worker no longer performs | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-003 | The recovery recipes (Retry, raw-SQL requeue, "mark it synced manually") do not work as written and one contradicts the worker's s | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-004 | The GO / NO-GO decision still requires a delivery order to be blocked and treats a transmitted delivery order as a halt condition | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-005 | The "preferred" Admin UI path cannot set the one secret the worker requires, and the SQL alternative replaces the whole configurat | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-006 | The "fastest kill switch" omits that orders queued while the integration is off are dead-lettered and customers are told they fail | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-011 | The legal audit's "Verified accurate" verdicts on the payment, cancellation and terms documents are presented without a note that  | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-09-012 | The corrected loyalty wording recorded here, "added when the order is placed", has been false since earning moved to delivery on 2 | yes | [DOC-09.md](findings/DOC-09.md) |
| F-DOC-10-001 | LOYALTY.md says points are credited when an order is placed, that the code and the customer terms agree, and that points are being | yes | [DOC-10.md](findings/DOC-10.md) |
| F-DOC-11-003 | Rollback document names a function signature the snapshot no longer calls and describes a rollback that would drop four months of  | yes | [DOC-11.md](findings/DOC-11.md) |
| F-DOC-11-004 | Alerts rollback plan and "safe disable" block omit a job that would then fail daily, and restore a body that no longer exists | yes | [DOC-11.md](findings/DOC-11.md) |
| F-DOC-12-001 | The document gives three incompatible accounts of how a cancelled paid card order is refunded, and of whether a refund job runs | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-12-002 | "What this does not cover" says a cancelled paid card order is not refunded automatically, directly after the section that says it | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-12-003 | The refund worker is described as disabled, and "Refund worker scheduling is manual", while OWNER_ACTIONS records it switched on 2 | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-12-004 | The first "Known gaps" bullet says customers can read `order_number` and `pos_create_attempt_token` through a table-wide grant, `p | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-12-005 | §10a calls the `NOT VALID` CHECK on `loyalty_transactions.reason` a live backstop and ends its remediation SQL with `validate cons | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-12-006 | The deploy-bundle count for `order-intake` is four in the text and five in the code, and a hand deploy that follows the text fails | yes | [DOC-12.md](findings/DOC-12.md) |
| F-DOC-13-009 | The documented web autofill path (WebOTP, "the guaranteed web channel") cannot receive a WhatsApp-delivered code | yes | [DOC-13.md](findings/DOC-13.md) |
| F-DOC-13-010 | The owner follow-ups point at the wrong Android mechanism and a template step that may already be done | yes | [DOC-13.md](findings/DOC-13.md) |
| F-DOC-16-001 | Data Safety table said precise location and address go nowhere, though the map is Google's and the address lookup is Google's or A | yes | [DOC-16.md](findings/DOC-16.md) |
| F-DOC-17-002 | Rollback runbook tells an operator to keep the refund worker off, but it was switched on 2026-11-19 | yes | [DOC-17.md](findings/DOC-17.md) |
| F-DOC-17-003 | Record of processing described the sign-in path as holding a code hash and an IP hash, which the login hook does not | yes | [DOC-17.md](findings/DOC-17.md) |
| F-DOC-17-004 | Record of processing was silent that erasure does not reach the POS, and incomplete about what the POS receives | yes | [DOC-17.md](findings/DOC-17.md) |
| F-DOC-17-005 | Record of processing omitted the checkout-attempt table, which keeps a copy of the whole address row and the notes with no retenti | yes | [DOC-17.md](findings/DOC-17.md) |
| F-DOC-18-001 | SECURITY_REVIEW.md still states, as verified controls, that both payment webhooks verify an HMAC signature and that a forged callb | yes | [DOC-18.md](findings/DOC-18.md) |
| F-DOC-18-002 | SECURITY_REVIEW.md's deploy checklist tells the operator to run `supabase db push` and to deploy payment functions, with no banner | yes | [DOC-18.md](findings/DOC-18.md) |
| F-DOC-18-003 | SECURITY_REVIEW.md records a confirmed deep-link finding in `payment/return.tsx` that it never describes, and the same file says b | yes | [DOC-18.md](findings/DOC-18.md) |
| F-DOC-19-001 | STAFF_MANUAL tells staff that refunds are owner actions in the Moyasar dashboard, with no word that a cancelled paid card order is | yes | [DOC-19.md](findings/DOC-19.md) |
| F-DOC-19-008 | SUPABASE_API_KEYS says the order-intake deploy bundle is four files; the repository's own test pins five, so a hand deploy that fo | yes | [DOC-19.md](findings/DOC-19.md) |
| F-DOC-20-001 | The open-questions log says the POS worker does not set `is_paid`; it has set it since 2026-11-19 | yes | [DOC-20.md](findings/DOC-20.md) |
| F-DOC-20-002 | Q10 is described as inert because no modifier is mapped, but the add-on importer maps every imported modifier | yes | [DOC-20.md](findings/DOC-20.md) |
| F-DOC-21-001 | A rule is satisfied by editing any one of its documents, and four rules list CLAUDE.md or OWNER_ACTIONS.md, the two most-edited do | yes | [DOC-21.md](findings/DOC-21.md) |
| F-DOC-21-002 | At the pinned commit two sensitive code areas fired no rule: the `staff-accounts` function and `_shared/paymentTestCheckout.ts` | no | [DOC-21.md](findings/DOC-21.md) |
| F-DOC-21-003 | Money- and access-deciding shared modules are still unmapped: `_shared/posPaidFlag.ts`, `adminAuth.ts` and `secrets.ts` | yes | [DOC-21.md](findings/DOC-21.md) |
| F-DOC-21-004 | The `watchdog-rules` rule matches on a file name, and two migrations that redefine the watchdog function do not carry that name | yes | [DOC-21.md](findings/DOC-21.md) |
| F-DOW-01-002 | Section 47 says customer checkout is refused in TEST mode, so a test card can never pay a real order; the code lets a secret switc | yes | [DOW-01.md](findings/DOW-01.md) |
| F-DOW-01-003 | Section 60's testing-phase switch is presented as safe for the owner's own test orders, but at the pinned commit it let any signed | yes | [DOW-01.md](findings/DOW-01.md) |
| F-DOW-01-004 | 47.18 step 4 tells the owner "cancelling the order does not refund it", which is false once the cancelled-paid-order refund is app | yes | [DOW-01.md](findings/DOW-01.md) |
| F-DOW-01-005 | Sections 59 and 61 present two applied migrations as open owner steps, and the current tree admits the applies were never recorded | yes | [DOW-01.md](findings/DOW-01.md) |
| F-DRF-01-001 | The modifier-contract note says every new order item is validated; the database only validates cash orders | yes | [DRF-01.md](findings/DRF-01.md) |
| F-DRF-03-001 | The register says points that cover the whole order settle with no charge; any total that is not a multiple of 0.10 SAR leaves 0.0 | yes | [DRF-03.md](findings/DRF-03.md) |
| F-DRF-03-002 | The register still lists PG-07 and PG-13 as open and says the refund job is inactive; all three changed in the repository or live  | yes | [DRF-03.md](findings/DRF-03.md) |
| F-DRF-05-001 | environment.md omits two Edge Function secrets, including the switch that lets test-mode card payments through | yes | [DRF-05.md](findings/DRF-05.md) |
| F-DRF-05-003 | The "RLS policies" column counts create statements, so it is wrong for 11 tables and gives a false "none declared" for two reachab | yes | [DRF-05.md](findings/DRF-05.md) |
| F-DYN-deno-001 | The Deno handler-test gate executes one handler; 17 of 24 Edge Functions have no test that runs their handler | yes | [deno-findings.md](dynamic/deno-findings.md) |
| F-DYN-gates-004 | Handlers that carry access gates and money-adjacent writes have 0% line coverage in the unit suite | yes | [gates-findings.md](dynamic/gates-findings.md) |
| F-DYN-mutA-001 |  | yes, | [mutation-mutA-findings.md](dynamic/mutation-mutA-findings.md) |
| F-DYN-mutA-002 |  | yes | [mutation-mutA-findings.md](dynamic/mutation-mutA-findings.md) |
| F-DYN-mutA-003 |  | yes | [mutation-mutA-findings.md](dynamic/mutation-mutA-findings.md) |
| F-DYN-mutB-001 |  | yes, | [mutation-mutB-findings.md](dynamic/mutation-mutB-findings.md) |
| F-DYN-mutB-002 |  | yes, | [mutation-mutB-findings.md](dynamic/mutation-mutB-findings.md) |
| F-DYN-mutB-003 |  | yes, | [mutation-mutB-findings.md](dynamic/mutation-mutB-findings.md) |
| F-DYN-mutB-004 |  | yes, | [mutation-mutB-findings.md](dynamic/mutation-mutB-findings.md) |
| F-DYN-mutB-005 |  | yes, | [mutation-mutB-findings.md](dynamic/mutation-mutB-findings.md) |
| F-DYN-mutC-001 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-002 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-003 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-004 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-006 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-007 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-008 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-011 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-012 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-014 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-015 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-016 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutC-018 |  | yes, | [mutation-mutC-findings.md](dynamic/mutation-mutC-findings.md) |
| F-DYN-mutD-001 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-002 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-003 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-005 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-006 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-007 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-009 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-DYN-mutD-010 |  | effective | [mutation-mutD-findings.md](dynamic/mutation-mutD-findings.md) |
| F-EFA-01-001 | Account deletion never clears the financial blocker for a customer who holds a cancelled, unpaid online order | yes | [EFA-01.md](findings/EFA-01.md) |
| F-EFA-01-S001 | The admin-gate tripwire suite omits `lazywait-catalog`, so nothing fails if its `is_admin()` gate is deleted | yes | [EFA-01.second.md](findings/EFA-01.second.md) |
| F-EFA-01-S002 | `isServiceCall`'s length guard is unpinned: removing it makes the bare prefix `sb_secret_` a service credential and every test sti | yes | [EFA-01.second.md](findings/EFA-01.second.md) |
| F-EFA-03-001 | The account-deletion OTP cap does not bound guesses: concurrent submits each get one, on an irreversible action | yes | [EFA-03.md](findings/EFA-03.md) |
| F-EFA-03-S002 | A deletion request waits on any order that is not delivered or cancelled, and orders rarely reach either, so self-service deletion | yes | [EFA-03.second.md](findings/EFA-03.second.md) |
| F-EFA-03-S003 | The OTP attempt cap on deletion is read, compare, then increment, and a blocked newest challenge revives an older one | yes. | [EFA-03.second.md](findings/EFA-03.second.md) |
| F-EFA-03-S011 | `timingSafeEqual` and `hmacSha256Hex` in `whatsapp.ts` have no test, although the Meta webhook signature check and every OTP compa | yes. | [EFA-03.second.md](findings/EFA-03.second.md) |
| F-EFA-04-S003 | No test pins the target-role guard of staff-accounts reset and delete, the self-target guard, or the role check on create | yes | [EFA-04.second.md](findings/EFA-04.second.md) |
| F-EFA-04-S005 | When the audit write for a reset or deletion fails, the log line that is documented as "the record" names neither the actor nor th | yes | [EFA-04.second.md](findings/EFA-04.second.md) |
| F-EFL-01-S001 | The HMAC and sync-secret comparison `timingSafeEqual` has no direct test, and removing its length guard leaves all 115 tests green | yes | [EFL-01.second.md](findings/EFL-01.second.md) |
| F-EFL-01-S004 | The customer's order note is forwarded to the kitchen ticket without a label (pinned tree), and the later label can still be defea | yes | [EFL-01.second.md](findings/EFL-01.second.md) |
| F-EFL-03-S001 | The base-URL wiring test pins "guard before reaper", which was the F-X09-002 defect: a switched-off or misconfigured POS froze the | yes | [EFL-03.second.md](findings/EFL-03.second.md) |
| F-EFL-04-S006 | Nothing pins that the order-payments retry fires only on a 400 | yes | [EFL-04.second.md](findings/EFL-04.second.md) |
| F-EFL-04-S007 | No handler-level test of the paid-card order when the payment lookup errors | no | [EFL-04.second.md](findings/EFL-04.second.md) |
| F-EFL-05-001 | A failed branch or order-items read blocks the order permanently under a false reason | yes | [EFL-05.md](findings/EFL-05.md) |
| F-EFL-05-S001 | A failed item or branch read is discarded and becomes a terminal "blocked" order with a misleading reason | yes | [EFL-05.second.md](findings/EFL-05.second.md) |
| F-EFL-05-S003 | A TEST-mode payment is sent to the POS as an ordinary approved card payment | yes | [EFL-05.second.md](findings/EFL-05.second.md) |
| F-EFL-05-S004 | A failed payment lookup sends a card-paid order to the POS as unpaid, with nothing to correct it afterwards | yes | [EFL-05.second.md](findings/EFL-05.second.md) |
| F-EFN-02-S001 | The SMTP guard lets CR and LF through the From name, From address and Reply-To, which denomailer writes into the header block | yes. | [EFN-02.second.md](findings/EFN-02.second.md) |
| F-EFN-03-001 | An unreachable SMTP relay burns an attempt on every claimed alert, because the "could not connect: release every claim" branch nev | unknown | [EFN-03.md](findings/EFN-03.md) |
| F-EFN-03-S001 | An SMTP outage of about 25 minutes permanently strands every queued alert email, and the release path that should prevent it canno | yes. | [EFN-03.second.md](findings/EFN-03.second.md) |
| F-EFN-03-S002 | Broadcasts and device lookups are not paginated, so past the API row cap only part of the audience is reached while the console pr | yes | [EFN-03.second.md](findings/EFN-03.second.md) |
| F-EFN-03-S003 | Expo messages carry no `ttl`, so a stale order update or an expired offer can be delivered up to four weeks late | yes | [EFN-03.second.md](findings/EFN-03.second.md) |
| F-EFP-01-001 | The refund-queue fake models the superseded claim and finalize, so two refund tests assert behaviour production no longer has | yes | [EFP-01.md](findings/EFP-01.md) |
| F-EFP-01-S001 | The refund-queue fakes model superseded SQL: no back-off, no 10-attempt cap | yes | [EFP-01.second.md](findings/EFP-01.second.md) |
| F-EFP-01-S002 | The fixtures cannot tell the caller's client from the service-role client: ownership and RLS are not executable in the handler tes | yes | [EFP-01.second.md](findings/EFP-01.second.md) |
| F-EFP-02-S001 | The suite cannot detect a `timingSafeEqual` that accepts a prefix, and that function gates the webhook and the refund trigger | yes | [EFP-02.second.md](findings/EFP-02.second.md) |
| F-EFP-02-S002 | `invoiceCancelConfirmed` treats a cancelled invoice with an in-flight payment as confirmed, and the test names a stronger property | yes | [EFP-02.second.md](findings/EFP-02.second.md) |
| F-EFP-02-S003 | `olderInvoiceVerdict` test covers two of the four "our own step failed" reasons; the other two dropped a paid session | no | [EFP-02.second.md](findings/EFP-02.second.md) |
| F-EFP-03-001 | A closed invoice writes off a payment still in flight, against three of the module's own comments | yes | [EFP-03.md](findings/EFP-03.md) |
| F-EFP-03-S002 | `closedInvoiceOutcome` ignores payments that are still in flight, so `abandonInvoiceVerdict` and `invoiceCancelConfirmed` return t | yes | [EFP-03.second.md](findings/EFP-03.second.md) |
| F-EFP-04-001 | A failed `finalize_checkout_session` or `confirm_order_payment` call on a genuine paid payment is answered as a terminal failure a | yes | [EFP-04.md](findings/EFP-04.md) |
| F-EFP-04-002 | The refund reconcile reads any 200 body without the payment's fields as "nothing refunded", which is the one answer that permits a | yes | [EFP-04.md](findings/EFP-04.md) |
| F-EFP-04-S003 | The lookup that adopts an earlier invoice reads one page of 40, so "no match" can mean "not on page one" and a second invoice is c | yes | [EFP-04.second.md](findings/EFP-04.second.md) |
| F-EFP-04-S004 | A 2xx Moyasar answer with an unreadable body is returned as ok with an empty object, so a paid payment is acknowledged by the webh | yes | [EFP-04.second.md](findings/EFP-04.second.md) |
| F-EFP-06-S002 | A TEST-mode payment becomes a normal "paid" ticket with an approved card line at the POS | yes | [EFP-06.second.md](findings/EFP-06.second.md) |
| F-EFP-06-S003 | "Leaves no second way to a confirmation" checks three handlers and one module, not the tree | yes | [EFP-06.second.md](findings/EFP-06.second.md) |
| F-EFP-07-S002 | Two concurrent payment-initiate calls for one attempt can create two Moyasar invoices, and the one whose id is overwritten is paya | yes | [EFP-07.second.md](findings/EFP-07.second.md) |
| F-EFP-08-001 | A failed attempt lookup acknowledges a genuine paid webhook as "unknown payment", so Moyasar never redelivers it | yes | [EFP-08.md](findings/EFP-08.md) |
| F-EFP-08-S001 | Webhook answers 200 and drops the only delivery for three states the owner can correct | yes | [EFP-08.second.md](findings/EFP-08.second.md) |
| F-EFP-08-S002 | A transient failure of the confirming RPC is answered as a terminal failure and acknowledged | yes | [EFP-08.second.md](findings/EFP-08.second.md) |
| F-EFP-08-S003 | A failed read of `payment_records` in the webhook is treated as "unknown payment" and acknowledged | yes | [EFP-08.second.md](findings/EFP-08.second.md) |
| F-GOV-01-001 | The Supabase forbidden-command rule is bypassed by ordinary invocation forms | yes | [GOV-01.md](findings/GOV-01.md) |
| F-GOV-01-002 | The remote-reset rule keys on deprecated flags, and `migration up` against a remote is not covered at all | yes | [GOV-01.md](findings/GOV-01.md) |
| F-GOV-01-003 | The guard fails open on long commands: its cost is quadratic and the 30-second timeout does not block | yes | [GOV-01.md](findings/GOV-01.md) |
| F-GOV-01-004 | Protected-ref push rules are bypassed when git receives its arguments from somewhere the scanner does not read | yes | [GOV-01.md](findings/GOV-01.md) |
| F-GOV-01-006 | The protected-branch "read-only" allowlist lets commands write files and run programs | yes | [GOV-01.md](findings/GOV-01.md) |
| F-GOV-01-S003 | The any-branch scanner keys on the literal word `git`, and quote-masking hides substitutions that still run | yes | [GOV-01.second.md](findings/GOV-01.second.md) |
| F-GOV-01-S004 | The hook does not run for, or understand, any tool or command that moves a ref through GitHub's API | yes | [GOV-01.second.md](findings/GOV-01.second.md) |
| F-GOV-01-S005 | On a protected branch, "read-only" can be turned into arbitrary command execution with allowlisted words | yes | [GOV-01.second.md](findings/GOV-01.second.md) |
| F-GOV-01-S006 | Fail-closed holds only for explicit denials: the cost of the scan grows quadratically with command length and a timeout or crash i | yes | [GOV-01.second.md](findings/GOV-01.second.md) |
| F-GOV-01-S007 | Most of the guard is unpinned by tests, and some cases cannot fail | yes | [GOV-01.second.md](findings/GOV-01.second.md) |
| F-GOV-02-002 | The guard hook does not catch common forms of the forbidden Supabase commands that AGENTS.md P0 relies on | yes | [GOV-02.md](findings/GOV-02.md) |
| F-GOV-02-003 | The guard hook does not deny remote `supabase migration up`, or `db reset --remote` (the reset flag the current CLI documents) | yes | [GOV-02.md](findings/GOV-02.md) |
| F-GOV-03-001 | A bare `git push` from a protected checkout entered by `GIT_DIR`, `env`, `pushd` or a subshell `cd` moves the protected ref, so F- | yes | [GOV-03.md](findings/GOV-03.md) |
| F-GOV-03-002 | `git subtree push … main` and `gh repo sync --branch <protected> --force` pass the guard from any branch, and the first creates an | yes | [GOV-03.md](findings/GOV-03.md) |
| F-GOV-03-003 | No rule names a change to the GitHub ruleset or to the default branch as an owner action, and the guard allows both from any branc | yes | [GOV-03.md](findings/GOV-03.md) |
| F-GOV-03-004 | §11 describes the guard as stronger than it is: "from any branch", "fail closed", "every writing tool" and "writing about these co | yes | [GOV-03.md](findings/GOV-03.md) |
| F-GOV-03-005 | `CLAUDE.md` says the console's Online Payment switch opens only for a LIVE Moyasar row; since #493 it also opens in TEST mode | yes | [GOV-03.md](findings/GOV-03.md) |
| F-GOV-03-S001 | The guard "covers every writing tool", but the matcher lists five local tools and every MCP write tool is outside it | yes | [GOV-03.second.md](findings/GOV-03.second.md) |
| F-GOV-03-S002 | Section 6 and Section 7 say the refund job is inactive; the same file records it switched on 2026-11-19 | yes | [GOV-03.second.md](findings/GOV-03.second.md) |
| F-GOV-03-S003 | A Production migration was applied without a repository record, and the file cannot say who applied it | yes | [GOV-03.second.md](findings/GOV-03.second.md) |
| F-GOV-03-S008 | The documented test-card exception is a global switch with no code tie to the online-payment switch | unknown | [GOV-03.second.md](findings/GOV-03.second.md) |
| F-MCA-03-002 | Editing a flagged cart line keeps the withdrawn size or option, clears the flag, and moves the refusal to checkout | yes | [MCA-03.md](findings/MCA-03.md) |
| F-MCO-01-S003 | The loyalty balance is not re-read at submission, so points spent elsewhere leave the customer charged more than the screen showed | yes | [MCO-01.second.md](findings/MCO-01.second.md) |
| F-MCO-01-S004 | A coupon answer that arrives late is accepted for a code or basket it was not validated for | yes | [MCO-01.second.md](findings/MCO-01.second.md) |
| F-MCO-02-001 | A checkout session the signed-in customer cannot see blocks every order on the device, cash included, with no way out in the app | yes | [MCO-02.md](findings/MCO-02.md) |
| F-MCO-04-S002 | The dialog test names behaviours it never asserts, so swapping the action handlers passes | yes | [MCO-04.second.md](findings/MCO-04.second.md) |
| F-MLB-01-S005 | Mobile Mapbox token has no public-token guard, unlike the web copy it claims to mirror | yes | [MLB-01.second.md](findings/MLB-01.second.md) |
| F-MLB-01-S006 | Nothing re-checks the catalog select lists against the database; the header claims a "database check" | yes | [MLB-01.second.md](findings/MLB-01.second.md) |
| F-MLB-05-001 | Sign-out ignores a failed logout, so an offline sign-out leaves the customer signed in | yes | [MLB-05.md](findings/MLB-05.md) |
| F-MLB-05-S001 | `auth.myProfile` reports "no profile" when the network fails, so the profile cache is treated as authoritatively empty | yes | [MLB-05.second.md](findings/MLB-05.second.md) |
| F-MLB-05-S002 | `auth.signOut` discards the SDK's error, so a failed sign-out looks successful while the session stays stored | yes | [MLB-05.second.md](findings/MLB-05.second.md) |
| F-MLB-05-S003 | `variantAvailability` turns every read failure into "no size is closed", and the foreground refresh uses that answer as a confirme | yes | [MLB-05.second.md](findings/MLB-05.second.md) |
| F-MLB-06-001 | The RPC argument-name parity check stops at the two client trees, so Edge Function RPC calls on the payment and POS paths are unch | yes | [MLB-06.md](findings/MLB-06.md) |
| F-MLB-06-003 | The cart's idempotency key lives only in memory, so a relaunch after a lost order response gives the same persisted cart a new key | yes | [MLB-06.md](findings/MLB-06.md) |
| F-MLB-06-009 | The three providers' lifecycle logic has no executed test; only reducers and source-text pins are tested | yes | [MLB-06.md](findings/MLB-06.md) |
| F-MLB-06-S001 | Sign-out clears the app's signed-in state even when the server call failed, so the session survives in storage | yes | [MLB-06.second.md](findings/MLB-06.second.md) |
| F-MLB-06-S002 | The cart's idempotency key is regenerated on every cold start that has a saved cart, so it never survives a restart | yes | [MLB-06.second.md](findings/MLB-06.second.md) |
| F-MLB-07-001 | The submission-time refresh re-reads prices but returns only availability, so a price change that lands at submit is charged witho | yes | [MLB-07.md](findings/MLB-07.md) |
| F-MOR-03-001 | The receipt hero groups the Resend button, its error and the refund status into one accessibility element, so VoiceOver cannot rea | yes | [MOR-03.md](findings/MOR-03.md) |
| F-MUI-01-001 | The payment-return route writes any well-formed session id from a link into the single device-wide pending slot before checking it | yes | [MUI-01.md](findings/MUI-01.md) |
| F-SCR-01-001 | The bundle scan silently does nothing when the checkout path contains a symlink | yes | [SCR-01.md](findings/SCR-01.md) |
| F-SCR-02-001 | Two CI checks silently do nothing when run through a symlinked path | yes | [SCR-02.md](findings/SCR-02.md) |
| F-SCR-02-002 | The phone-number guard misses common written forms, including a number at the end of a sentence | yes | [SCR-02.md](findings/SCR-02.md) |
| F-SCR-02-003 | The workflow-pin gate only bans the word `latest`, while its success line claims every downloaded tool is exact | yes | [SCR-02.md](findings/SCR-02.md) |
| F-SCR-03-001 | The compression gate passed a compressed file that was diluted with new short lines, not reformatted | yes | [SCR-03.md](findings/SCR-03.md) |
| F-SKL-01-001 | expo-ui's `allowed-tools` wildcard pre-approves far more than its one script | yes | [SKL-01.md](findings/SKL-01.md) |
| F-SKL-01-002 | find-skills tells an agent to install unreviewed third-party skills globally with confirmation skipped | yes | [SKL-01.md](findings/SKL-01.md) |
| F-SQH-01-001 | The vault stub view is updatable, so `lazywait_sync_scheduler_test` is quarantined for a reason its own record says is fixed, and  | yes | [SQH-01.md](findings/SQH-01.md) |
| F-SQH-01-002 | `lazywait_mapping_test` fails only because `run.sh` loads the seed, so the one check that the mapping status never leaks the Lazyw | yes | [SQH-01.md](findings/SQH-01.md) |
| F-SQH-01-S001 | The cast meant to make `vault.decrypted_secrets.decrypted_secret` read-only is a no-op; the quarantined Lazywait scheduler suite s | yes | [SQH-01.second.md](findings/SQH-01.second.md) |
| F-SQH-01-S002 | `lazywait_mapping_test.sql` is quarantined only because `run.sh` loads `seed.sql` before the suites; it passes on an empty catalog | yes | [SQH-01.second.md](findings/SQH-01.second.md) |
| F-SQH-01-S003 | The existing-data stage is report-only and its invariants cannot fail on corrupted values; a mutant that rewrites order totals pas | yes | [SQH-01.second.md](findings/SQH-01.second.md) |
| F-WAD-01-001 | Branch editor Save does not wait for the branch write: it closes as saved, writes hours anyway, and shows no failure | yes | [WAD-01.md](findings/WAD-01.md) |
| F-WAD-01-002 | Branch editor saves every field from a snapshot taken at open, undoing a concurrent close or fee change | yes | [WAD-01.md](findings/WAD-01.md) |
| F-WAD-01-003 | Typing a fee or coordinate in the branch editor drops digits (`10.05` becomes `105`) | yes | [WAD-01.md](findings/WAD-01.md) |
| F-WAD-01-004 | The test that guards the hours data-loss fix cannot fail; the bug it names survives a mutant | yes | [WAD-01.md](findings/WAD-01.md) |
| F-WAD-01-005 | Branch delete confirmation names two things deleted; the delete cascades through a dozen tables and orphans secrets | yes | [WAD-01.md](findings/WAD-01.md) |
| F-WAD-02-001 | Comped Customers shows "No comped customers." and "No comp changes recorded." beside a failed load | yes | [WAD-02.md](findings/WAD-02.md) |
| F-WAD-02-002 | Delivery-zone Save and Clear change the live zone at once, with no confirmation and no sanity bound | yes | [WAD-02.md](findings/WAD-02.md) |
| F-WAD-02-004 | Mapbox provider cannot re-save an existing zone, and silently drops it beside a newly drawn one | unknown | [WAD-02.md](findings/WAD-02.md) |
| F-WAD-02-005 | The delivery-zone modal has no test of any kind | yes | [WAD-02.md](findings/WAD-02.md) |
| F-WAD-03-001 | "Import to App" is enabled by any cached row and can hide the whole menu after a partial first pull | yes | [WAD-03.md](findings/WAD-03.md) |
| F-WAD-03-002 | Generic "Enable this integration" checkbox switches live systems on and off with one click and no confirmation (only the payment L | yes | [WAD-03.md](findings/WAD-03.md) |
| F-WAD-03-003 | One `has_secret` boolean stamps every secret field "configured", including a LIVE key or webhook token that was never entered | yes | [WAD-03.md](findings/WAD-03.md) |
| F-WAD-03-004 | The mapping table pre-selects the best suggestion, including `low` and `medium` matches, so "Confirm" maps a possibly wrong POS id | yes | [WAD-03.md](findings/WAD-03.md) |
| F-WAD-03-005 | A card built from a stale row saves its whole copy of `public_config` and `enabled` over newer values | yes | [WAD-03.md](findings/WAD-03.md) |
| F-WAD-04-001 | Loyalty point adjustments commit on one click with no confirmation, no reason and no upper bound | yes. | [WAD-04.md](findings/WAD-04.md) |
| F-WAD-04-002 | The legal-documents editor saves live customer-facing text on one click, accepts blank text, and can switch a policy off | yes. | [WAD-04.md](findings/WAD-04.md) |
| F-WAD-04-003 | The receipt shows a status the database never reached, and never refreshes while open | yes | [WAD-04.md](findings/WAD-04.md) |
| F-WAD-04-004 | Advancing an order's status commits on the select's change event, and each advance messages the customer and cannot be undone | yes | [WAD-04.md](findings/WAD-04.md) |
| F-WAD-04-012 | The shipped tests leave the money-adjacent behaviour of these panels unpinned; seven of twelve mutants survived | yes | [WAD-04.md](findings/WAD-04.md) |
| F-WAD-05-001 | Replacing or cancelling an image can delete a photo another product still uses | yes | [WAD-05.md](findings/WAD-05.md) |
| F-WAD-05-002 | Importing a menu sheet twice adds every product a second time | yes | [WAD-05.md](findings/WAD-05.md) |
| F-WAD-05-003 | Editing the price of a product that has size tiers changes the card but not the charge | yes | [WAD-05.md](findings/WAD-05.md) |
| F-WAD-05-004 | The delete confirmations did not say what the delete does | yes | [WAD-05.md](findings/WAD-05.md) |
| F-WAD-06-001 | "External delivery ON (email)" and "critical alerts are emailed" rest on one flag, and three other gates can stop the mail without | yes | [WAD-06.md](findings/WAD-06.md) |
| F-WAD-06-002 | The consequence text for the email switch omits what it also sends, and the Arabic version omits a sentence the English has | yes | [WAD-06.md](findings/WAD-06.md) |
| F-WAD-06-006 | A fetched alert timeline is cached for the whole session, Refresh does not renew it, and a failed fetch reads "No events." | yes | [WAD-06.md](findings/WAD-06.md) |
| F-WAD-07-001 | The "coupon" discount figures are `(subtotal + delivery fee) - total`, so they also contain loyalty redemptions and the full value | yes | [WAD-07.md](findings/WAD-07.md) |
| F-WAD-07-002 | English labels call VAT-inclusive totals "Net", and "Gross" names two different numbers; the CSV headers that say so are pinned by | yes | [WAD-07.md](findings/WAD-07.md) |
| F-WAD-07-005 | The report tests contain checks that cannot fail, and the money columns are never exercised with non-zero data | yes | [WAD-07.md](findings/WAD-07.md) |
| F-WAD-07-011 | The broadcast confirmation quoted a count read once at mount, and allowed an unrecallable send with the audience shown as "?" | yes | [WAD-07.md](findings/WAD-07.md) |
| F-WAD-07-012 | A broadcast whose response is lost can be sent twice: the server has no idempotency and the form is kept on error | yes | [WAD-07.md](findings/WAD-07.md) |
| F-WAD-08-001 | Loyalty rate, redemption and expiry-date inputs turn a blank into 0 or 1 and persist it, and send out-of-range values the server r | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-08-002 | If the Support & Contact settings fail to load, the form is blank but Save stays enabled, and saving wipes all three customer supp | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-08-003 | The Brand tab showed eight editable fields that saved nothing, under a permanent green "updated automatically" message | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-08-004 | The Payments tab never says whether the gateway is in TEST mode, although an administrator can switch online payment on in TEST mo | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-08-005 | Loyalty switches, including points expiry, take effect 600 ms after the select changes, with no confirmation | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-08-006 | The Loyalty and Support sections of `SettingsPanel`, 500 lines that write rates, expiry and customer contact channels, have no tes | yes | [WAD-08.md](findings/WAD-08.md) |
| F-WAD-09-001 | The first dashboard tile is labelled "Today's Gross Sales" but shows all-time delivered revenue | yes | [WAD-09.md](findings/WAD-09.md) |
| F-WAD-09-002 | Branch sales, average ticket and "active orders" count cancelled and never-paid orders, so the tiles do not reconcile with each ot | yes | [WAD-09.md](findings/WAD-09.md) |
| F-WAD-09-003 | The branch-deletion confirmation names two cascades; the database removes at least a dozen kinds of dependent rows | yes | [WAD-09.md](findings/WAD-09.md) |
| F-WAD-10-001 | The toggle chooses turn-off or turn-on from the local browser subscription, not from the state shown, so one click can do the oppo | yes | [WAD-10.md](findings/WAD-10.md) |
| F-WAV-01-001 | Escape in a numeric admin field writes the value it claims to abandon | yes | [WAV-01.md](findings/WAV-01.md) |
| F-WAV-03-001 | The status select commits a terminal "Delivered" (and "Out for Delivery") on one change event with no confirmation, though the fil | yes | [WAV-03.md](findings/WAV-03.md) |
| F-WAV-03-002 | The cancel confirmation did not state that a paid card order is refunded automatically, nor that the customer is notified | yes | [WAV-03.md](findings/WAV-03.md) |
| F-WAV-04-001 | The POS-verification card hides itself on any failed read, so an outage looks the same as "nothing to verify" | yes | [WAV-04.md](findings/WAV-04.md) |
| F-WAV-05-001 | "Branch Sales" and per-branch "Avg ticket" count cancelled and unpaid orders, beside a revenue tile that does not | yes. | [WAV-05.md](findings/WAV-05.md) |
| F-WCO-02-001 | The branch map picker builds a Mapbox map even under the Google provider, and with no Mapbox token that throws | unknown. | [WCO-02.md](findings/WCO-02.md) |
| F-WCO-03-001 | The admin live-orders channel keeps its AAL1 token after TOTP verification, so it receives no events while reporting "realtime" | yes | [WCO-03.md](findings/WCO-03.md) |
| F-WCO-03-002 | A failed sign-out shows the sign-in screen while the (AAL2) session stays stored | no | [WCO-03.md](findings/WCO-03.md) |
| F-WCO-06-001 | A stray opening quote closed by a later row merges two menu rows silently and imports the wrong price | yes | [WCO-06.md](findings/WCO-06.md) |
| F-WLB-01-007 | Four defects in this file already recorded by other packages (sign-out, stale integration save, image delete, stranded counters) | no | [WLB-01.md](findings/WLB-01.md) |
| F-WOP-01-001 | A failed refresh leaves the console saying "Everything is available" beside an error banner, and one unrelated read failing blanks | yes | [WOP-01.md](findings/WOP-01.md) |
| F-WOP-01-002 | A branch operator can reopen an item the administration withdrew, one tap at a time or all at once, and the confirm does not say s | yes | [WOP-01.md](findings/WOP-01.md) |
| F-WOP-02-001 | A branch with a waiting or lapsed delivery request is a red tile that says nothing, and a lapsed one stays red with nothing to act | yes | [WOP-02.md](findings/WOP-02.md) |
| F-WOP-03-001 | A required option group emptied takes an item off the menu while the items strip says "Everything is available", and the item shee | yes | [WOP-03.md](findings/WOP-03.md) |
| F-WOP-03-002 | The delivery-request card reports an older answered request as the current answer when the newest request expired or was withdrawn | yes | [WOP-03.md](findings/WOP-03.md) |
| F-X01-001 | An administrator's direct writes to add-on prices, delivery fees, campaigns, loyalty multipliers, legal documents, banners and cus | yes | [X01-access-control.md](cross/X01-access-control.md) |
| F-X01-002 | A customer can make their profile indistinguishable from a staff candidate in the console's role and comp search, so an administra | yes | [X01-access-control.md](cross/X01-access-control.md) |
| F-X02-002 | The card path does not reserve a coupon's limited uses, so every open session that validated the code is honoured at payment and t | yes | [X02-money-path.md](cross/X02-money-path.md) |
| F-X02-003 | A card order refunded because it never reached the kitchen keeps the customer's spent points and its coupon use, and stays "paid" | yes | [X02-money-path.md](cross/X02-money-path.md) |
| F-X02-004 | The sales reports and their CSV exports cannot tell a refunded order from a settled one, so returned money is reported as sales an | yes | [X02-money-path.md](cross/X02-money-path.md) |
| F-X03-003 | A refunded order can still be marked Delivered, which credits its loyalty points and counts it as delivered revenue | yes | [X03-payments-refunds.md](cross/X03-payments-refunds.md) |
| F-X04-003 | Cancelling an order that has reached the POS never reaches the POS, and neither the console nor the staff manual says so | yes | [X04-order-lifecycle-pos.md](cross/X04-order-lifecycle-pos.md) |
| F-X04-004 | What the POS reports about an order is stored and read by nothing, so a ticket voided at the till leaves the order live | yes | [X04-order-lifecycle-pos.md](cross/X04-order-lifecycle-pos.md) |
| F-X05-001 | Any staff account, an administrator included, can delete itself with only a password: no AAL2, no last-admin guard, no role check | yes | [X05-authentication-session.md](cross/X05-authentication-session.md) |
| F-X05-003 | Anyone can spend a named customer's login budget, so one unauthenticated caller can keep that customer from requesting a code | yes | [X05-authentication-session.md](cross/X05-authentication-session.md) |
| F-X05-004 | The real login code's length, expiry and verification attempt limit are not set or checked anywhere in the repository | unknown. | [X05-authentication-session.md](cross/X05-authentication-session.md) |
| F-X06-001 | Erasure never reaches the copy of the customer's name, number and address that the POS holds, and no document or screen says so | yes | [X06-privacy.md](cross/X06-privacy.md) |
| F-X07-002 | The Lazywait token recorded as compromised has no record of being rotated, while orders reach the POS | unknown. | [X07-secrets.md](cross/X07-secrets.md) |
| F-X08-001 | A customer's push language is fixed at registration; switching the app language later never reaches the server, so every push stay | yes | [X08-notifications.md](cross/X08-notifications.md) |
| F-X08-002 | Pending POS-outcome messages have no age limit, so when the push master flag is switched off and back on, every stale event is sen | unknown | [X08-notifications.md](cross/X08-notifications.md) |
| F-X09-002 | `lazywait-sync` answers its early exits before it reaps or sweeps, so a disabled or misconfigured POS integration freezes the whol | yes | [X09-concurrency-reliability.md](cross/X09-concurrency-reliability.md) |
| F-X09-003 | A POS outage turns every order placed during it into a manual-verification case, including failures that cannot have reached the P | yes | [X09-concurrency-reliability.md](cross/X09-concurrency-reliability.md) |
| F-X09-004 | The integration settings cards save a whole stale form, so one admin can silently undo another's change to `enabled`, the push mas | yes | [X09-concurrency-reliability.md](cross/X09-concurrency-reliability.md) |
| F-X11-001 | A customer or staff account held in manual review has no way out from any client, and the hold locks the account | yes | [X11-contracts.md](cross/X11-contracts.md) |
| F-X12-001 | The refund state-transition guard is covered by tests that cannot fail, and a version of it with no checks passes every refund sui | yes | [X12-tests.md](cross/X12-tests.md) |
| F-X12-004 | The "order updates" preference is not tested: dropping its filter from either order-push path passes every test | yes | [X12-tests.md](cross/X12-tests.md) |
| F-X12-005 | Eight tables with RLS have no role-switched suite, and widening the write policies of `legal_documents` passes every suite | yes | [X12-tests.md](cross/X12-tests.md) |
| F-X12-006 | Thirty-three SQL functions are named by no suite, among them the ones that adjust points, write provider secrets and verify one-ti | yes | [X12-tests.md](cross/X12-tests.md) |
| F-X12-007 | Seventeen of 24 Edge Function handlers have no behavioural test; four have no test at all | yes | [X12-tests.md](cross/X12-tests.md) |
| F-X13-001 | Twenty-one of 24 Edge Functions run an unlocked, floating `supabase-js@2` beside the service-role key, and two run an unhashed URL | yes | [X13-dependencies.md](cross/X13-dependencies.md) |
| F-X14-001 | The console shell around the branch and call-centre consoles is English-only, although those consoles default to Arabic | yes | [X14-i18n-accessibility.md](cross/X14-i18n-accessibility.md) |
| F-X14-002 | The shell's Sign out button has no accessible name below 640 px, and is a 26 px target | yes | [X14-i18n-accessibility.md](cross/X14-i18n-accessibility.md) |
| F-X14-003 | The customer app exposes one heading in total, so a screen reader cannot navigate by heading on any screen | yes | [X14-i18n-accessibility.md](cross/X14-i18n-accessibility.md) |
| F-X14-004 | The console's status pills and success, info and danger text draw the hue colours, which measure below AA; the customer app fixed  | yes | [X14-i18n-accessibility.md](cross/X14-i18n-accessibility.md) |
| F-X14-016 | Whether an Arabic-language iPhone mirrors the whole app twice is an open check with no recorded outcome | unknown | [X14-i18n-accessibility.md](cross/X14-i18n-accessibility.md) |
| F-X15-001 | Nothing watches database size against the 500 MB read-only cap, and the largest per-order tables have no retention | unknown | [X15-performance.md](cross/X15-performance.md) |
| F-X16-001 | A paid or unpaid order the branch fulfilled by hand is parked `blocked` / `order_progressed`, which the stranded alert, R1, R12 an | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X16-002 | One alert identity per card means a standing critical silences every later critical, and the alert and the mail say only which sub | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X16-003 | An order whose POS outcome is unknown (`confirmation_required`) raises no rule, no alert and no health state, and its only surface | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X16-004 | Nothing watches customer sign-in code delivery or provider-level push delivery, so either can fail with every card green | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X16-005 | `INCIDENT_RESPONSE.md` sends staff to the retired manual refund and says nothing alerts on a duplicate payment, so following it pr | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X16-006 | The mail channel has no failure signal of its own, so with the flag on it can stay silent for ever: no recipients, a dead dispatch | yes | [X16-observability.md](cross/X16-observability.md) |
| F-X17-001 | Every document still says the refund job is off; the repository's own record says it was switched on on 2026-11-19 and refunds run | yes | [X17-documentation-truth.md](cross/X17-documentation-truth.md) |
| F-X17-002 | The documents disagree on whether card payment is on, and the staff manual and the store answers tell staff and reviewers it is of | yes | [X17-documentation-truth.md](cross/X17-documentation-truth.md) |
| F-X17-003 | Retry and "retrying" are documented as live behaviour, but the database made a failed POS send inert on 2026-08-13 | yes | [X17-documentation-truth.md](cross/X17-documentation-truth.md) |
| F-X18-001 | The CI check that the guard is registered passes on settings that switch the guard off, and nothing checks that the registered com | yes | [X18-change-control-ci.md](cross/X18-change-control-ci.md) |
| F-X18-002 | The merge gates are judged by workflow files the pull request itself can edit, and nothing on the server requires a second person, | yes | [X18-change-control-ci.md](cross/X18-change-control-ci.md) |
| F-X18-003 | No repository path ties a deployed Edge Function or an applied migration to a merged, green commit, and the one workflow that look | yes | [X18-change-control-ci.md](cross/X18-change-control-ci.md) |
| F-X19-001 | The in-app deletion text promises automatic completion within 30 days, but for a customer who has ever ordered, the code only wait | yes | [X19-store-legal.md](cross/X19-store-legal.md) |
| F-X20-001 | Console Settings, Brand tab: eight fields accept edits and save nothing | yes | [X20-dead-code.md](cross/X20-dead-code.md) |
