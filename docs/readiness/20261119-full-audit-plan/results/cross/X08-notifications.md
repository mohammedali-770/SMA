# X08 Notifications

## Scope and method

Read at the default-branch tip (`dee0044`), read-only: `supabase/functions/push-dispatch/index.ts` and `broadcastLog.ts`, `admin-push-dispatch/index.ts`, `_shared/adminPush.ts`, `operations-alert-dispatch/index.ts`, `_shared/whatsappSend.ts`, `auth-send-sms-whatsapp`, `account-delete-request`, `lazywait-sync/index.ts` (the drain at `:836-910`), `order-intake/index.ts` (`:388-414`), the console `PushToolsPanel.tsx`, `api.ts` (`setStatus`, `pushAdmin`), the mobile `features/notifications/*`, `I18nProvider.tsx`, `ProfileScreen.tsx`, `strings.ts`, and the SQL: `claim_pos_sync_notification`, `pos_sync_status_matches`, `normalize_manual_pos_sync_notification`, `register_push_device`, `customer_push_device_counts`, `admin_set_order_status` (loyalty-reservation version), the two admin-push migrations, `operations_alerts_dispatch_recipients`, `operations_alerts_outbox_for_event`.

Enumerated with grep: every caller of `push-dispatch`, every `insert into notification_log`, every `admin_push` and `push_devices` reference in functions, migrations, console and mobile, every `smtp`/mail client, every Meta Graph call. The only senders are the ones tabled below. There is no customer email, no customer SMS, and no WhatsApp message other than the OTP template.

Prior ids cited rather than repeated: F-EFN-03-003..006, F-EFN-03-005, F-EFN-01-002, F-EFN-02-001..003, F-EFN-03-001/002/012, F-X04-005, F-DBM-12-003, F-MOR-02-004, F-MOR-03-007, F-DBM-04-006, F-DBM-26-004/006, F-MAU-02-003, F-MAU-03-007, F-TAA1-003, F-X01-007, F-EFA-03/04, F-X05-005, F-EFL-05-003.

Nothing was run against a live system. No personal data is recorded here.

## Sender enumeration

| # | Message | Channel and sender | Trigger | Audience predicate | Consent basis |
| --- | --- | --- | --- | --- | --- |
| 1 | Order status: preparing, ready, out for delivery, delivered, cancelled (received only on a no-op) | Expo, `push-dispatch` `order_status` | Console `orders.setStatus` calls the RPC, then fires `invoke('push-dispatch')` without waiting (`api.ts:1037-1048`). No other caller exists (F-EFN-03-003). | the order's `customer_id`, devices `is_active` and `order_updates_enabled` (`index.ts:432-436`) | OS permission, then `order_updates_enabled` (on by default) |
| 2 | POS outcome: confirmed, retrying, verifying, failed | Expo, `push-dispatch` `pos_sync`, drained by `lazywait-sync` every tick and by `order-intake` | `record_lazywait_sync` and the reaper enqueue a `notification_log` row (`pending`) | same device predicate (`index.ts:618-622`) | same |
| 3 | Promotional broadcast | Expo, `push-dispatch` `broadcast` | admin button, AAL2 | every device `is_active` and `promos_enabled` (`:519-522`) | `promos_enabled`, opt-in since 2026-11-18 for new registrations; legacy rows may still be on |
| 4 | Test notification | Expo, `push-dispatch` `test` | admin button | the caller's own devices (`:485`) | none needed (self) |
| 5 | Closure notices: item closed, size closed, delivery paused | Web push, `admin-push-dispatch` queue mode | AFTER INSERT triggers on `branch_availability_events` and `branch_delivery_events`, flag `admin_push_enabled` | every row in `admin_push_subscriptions` (no role re-check at send, F-TAA1-003) | administrator enabled the bell on their own console |
| 6 | Admin push test | Web push, `admin-push-dispatch` direct | admin button | `scope = self` | self |
| 7 | Operations alert email | SMTP, `operations-alert-dispatch` | scheduler tick drains `operations_alert_outbox` channel `email` | `profiles.role = 'admin'` with an email, all in one `To` | none recorded; staff duty |
| 8 | Login code | Meta WhatsApp authentication template, `auth-send-sms-whatsapp` (Auth hook) | customer asks for a code | the number the customer typed | transactional |
| 9 | Account-deletion code | same template, `account-delete-request` `send_otp` | signed-in customer asks | the auth user's own phone | transactional |
| 10 | Phone-verification code | same template, `whatsapp-send-otp` (no caller, F-EFA-04-003) and `whatsapp-test-config` | admin test, or nothing | the number typed | admin action |

## Per-message verdicts

| # | Copy (EN / AR) | Fires twice? | Wrong-fire cases checked | Verdict |
| --- | --- | --- | --- | --- |
| 1 | `STATUS_COPY` (`index.ts:78-117`). Examples: "Preparing your order" / «جارٍ تحضير طلبك»; "Your order is out for delivery." / «طلبك في الطريق إليك.»; cancelled: "Your order was cancelled. Contact support if this is unexpected." / «تم إلغاء طلبك. تواصل مع الدعم إذا كان ذلك غير متوقع.» The Arabic reads correctly. | No. The claim is `unique(order_id,status)` with a lease and token (`:360-420`). Forward-only ladder, so a status cannot recur. Two admins racing is serialised by the RPC row lock. | pickup "out for delivery" is F-DBM-12-003. Pickup "Delivered" copy is F-X08-004. Cancelled and unpaid orders are told "cancelled", which is true. A status overtaken before the push call is skipped for good (`status mismatch`), so a fast two-step change loses the first message. A closed tab or failed call loses the message with no retry (F-EFN-03-003). Language: F-X08-001. | One new defect on copy selection, one on language. |
| 2 | `POS_SYNC_COPY` (`:130-170`). "Order confirmed" / «تم تأكيد الطلب»; "Order not confirmed … Our team will follow up." / «لم يتم تأكيد الطلب … فريقنا سيتابع الحالة.» Reads correctly. | No: fenced claim, terminal rows are no-ops. After the first failure no later failure is sent (F-X04-005). | Cancelled orders are skipped (`:603-612`). `pos_retrying` is rewritten to `pos_failed` by a trigger (F-EFL-05-003). Master flag off then on: F-X08-002. | One new defect. |
| 3 | Supplied by the admin, four required strings, no length bound (F-EFN-03-005). | No server idempotency (F-EFN-03-005). An admin can re-click with the form still filled (F-X08-005). | A customer with a pending deletion request is still targeted (F-X08-003). Dead tokens count as devices (F-X08-006). | Gate, AAL2 and audit row are right; see findings. |
| 4 | "Test notification" / «إشعار تجريبي ✅» | Not guarded, harmless. | Reaches only the caller. | Clean. |
| 5 | "Size closed — <branch>" / «إغلاق حجم — <branch>»; duration phrases in Arabic follow the 1, 2, 3-10, 11+ rule (`20260928_120000_admin_push_closure_notifications.sql:167-182`). Correct. | Source row is `unique(source_table, source_id)`; the lease is five minutes against a ten-second send timeout. Each pause or extension is a new event, hence F-X01-007. | Reopen, add-on and area events are filtered out. A demoted admin keeps receiving (F-TAA1-003). | Covered by earlier ids. |
| 6 | admin text | n/a | self scope only | Clean. |
| 7 | Rendered from event type and condition code; no order, phone or name enters the body. | At least once by design (documented). | `To` carries every admin address in one header. A relay that is down burns attempts (F-EFN-03-001/002). Recipient addresses are unproven for some staff (F-X05-007). | Covered. |
| 8 | Copy lives in the Meta template, not in the repository; language is a global setting (F-X08-008). | Budget reserved first; released on a send error. | n/a | Info only. |
| 9 | Same template as login, so the message does not say it authorises erasure. Copy is not in the repository. | Same reservation. | Sent only to the auth-owned phone, never a profile field. | Clean in code. |
| 10 | Same template. | n/a | F-EFA-04-011. | Covered. |

## Channel separation (CLAUDE.md section 7)

Verified in code, not by the assertions:
- `admin-push-dispatch/index.ts` and `_shared/adminPush.ts`, `_shared/webPush.ts`, `src/lib/adminPushApi.ts` and `public/sw.js` contain `push_devices` or `promos_enabled` only inside comments (`index.ts:33,38`; `adminPushApi.ts:6,10`).
- Every `.from()` and `.rpc()` in `admin-push-dispatch` names `admin_push_subscriptions`, `admin_push_outbox`, `app_settings`, `profiles` or an `admin_push` RPC.
- No SQL function body references both `admin_push` and `push_devices`: the `push_devices` lines in the three admin-push migrations are comments and the self-check queries. The only writers of `admin_push_outbox` are the two triggers on `branch_*_events`, and no customer action inserts into those tables.
- Subscriptions are created only by an `is_admin()`-gated RPC, so no customer browser can hold one.
- `push-dispatch` has no reference to `admin_push`, `webPush` or `vapid`.

The separation holds. Its residual weakness is the one already filed: a subscription outlives the role (F-TAA1-003).

## Broadcast, checked most closely

- Gate: `callingAdmin` asks Postgres for `is_admin()` (role and AAL2) with no service-role branch on `broadcast` (`index.ts:505-508` region), and `decideAdminAuthorization` is shared with the other admin functions. Confirmed.
- Audience: `is_active AND promos_enabled`, and `customer_push_device_counts` counts the same predicate, so the confirm number and the send agree on the day. Confirmed.
- Audit: `broadcastLog.ts` records sender and text, and a log failure never changes the response. Confirmed.
- Not recallable and no idempotency: F-EFN-03-005.
- Confirm step: see F-X08-005. Marketing to a person who has asked for erasure: F-X08-003. Counts include dead tokens: F-X08-006.

## Findings

### F-X08-001  A customer's push language is fixed at registration; switching the app language later never reaches the server, so every push stays in the old language

- Severity: medium
- Aspect: X08 notifications; X14 internationalisation and accessibility
- Where: `apps/mobile/src/features/profile/ProfileScreen.tsx:190,196` (language buttons); `apps/mobile/src/features/notifications/usePushDeviceSync.ts:105-134`; `supabase/functions/push-dispatch/index.ts:211-213` (message language chosen from `d.lang`)
- Effective: yes
- What is wrong: `push_devices.lang` is written only by `register_push_device`, which the app calls at first-run consent, at a sign-in claim when this token has no row, and when a Profile notification toggle is changed (`NotificationSettings.tsx:92`). Choosing a language in Profile only calls `setLang`, which stores the choice locally (`I18nProvider.tsx:55-58`). The sign-in hook takes `lang` as an effect dependency but returns at `if (!PUSH_CLIENT_ENABLED || claimed.current) return;`, and a found row is never rewritten. The server picks the copy per device from the stored value.
- Evidence: `ProfileScreen.tsx:190: onPress={() => setLang('en')}`; `usePushDeviceSync.ts:119: if (!PUSH_CLIENT_ENABLED || claimed.current) return;`; `index.ts:211: title: (d.lang === 'ar' ? copy.ar : copy.en).title`. Nothing in `apps/mobile/src` calls `pushDevices.register` on a language change.
- How to reproduce or confirm: Read the three locations above; then, locally, register a device row under one language, switch the language in Profile, and read `push_devices.lang`: it is unchanged, and `push-dispatch` picks the copy from that value.
- Impact: an Arabic-speaking customer who registered under English (or the reverse) receives every order-status push, every POS outcome message ("We have your order and are confirming it…") and every broadcast in the other language, until they happen to toggle a notification switch. Those messages include the one that tells a worried customer not to reorder. The in-app UI is in the right language, so the mismatch is visible only on the lock screen.
- Confidence: confirmed
- Suggested fix: re-register (or a narrow RPC that updates only `lang` on the caller's own row) when the language changes and a row exists, without touching the two preferences.
- Live step implied: a mobile build (EAS, owner action) for the client call; a migration apply (owner action, named by version) only if a narrow `lang` RPC is added.

### F-X08-002  Pending POS-outcome messages have no age limit, so when the push master flag is switched off and back on, every stale event is sent

- Severity: medium
- Aspect: X08 notifications; X09 concurrency and reliability
- Where: `supabase/functions/push-dispatch/index.ts:330` (flag check before the claim); `supabase/functions/lazywait-sync/index.ts:880-901` (drain); `supabase/migrations/20260721_120000_lazywait_confirmation_lifecycle.sql` `pos_sync_status_matches` (`:839-866`) and `claim_pos_sync_notification` (`:895-949`)
- Effective: unknown (depends on the flag having been off for a period; live state not read)
- What is wrong: with the flag off, `push-dispatch` answers `{status:'disabled'}` with HTTP 200 before it claims anything. The drain counts `res.ok` as dispatched and leaves the row `pending`. The producers keep enqueuing. The claim's only test is whether the order's current sync state still matches the status, with no look at the event's age. So after the flag is turned on again each pending row is claimed in turn, 20 per tick, and sent. For `pos_confirmed` the state is `synced` for ever, so the match always passes.
- Evidence: `index.ts:330: if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'push integration disabled' }, 200);` and `lazywait-sync/index.ts:900: if (res.ok) out.dispatched++;`. `pos_sync_status_matches` for `pos_confirmed` is `p_state = 'synced' and public.lazywait_pos_ref_is_usable(p_ref)`. Nothing prunes `notification_log` (grep over all migrations finds no delete or prune of it).
- How to reproduce or confirm: On a template clone, leave a `pending` `pos_confirmed` row for an order that is long `synced`, run the claim, and observe it succeed whatever the age; with the handler fakes, call `push-dispatch` with the flag off (expect 200 `disabled`, row still `pending`), then on.
- Impact: the flag is the documented kill switch for all customer push. Using it for an incident and then restoring it sends "Order confirmed ✅, confirmed by the restaurant" to customers for orders that may be days old and already delivered, one tick at a time. Order-status pushes do not replay, because they are fire-and-forget from the console and never queued.
- Confidence: confirmed on the code path; whether it has happened is unknown.
- Suggested fix: have the drain skip (or the claim close as `superseded`) events older than a short window, and have the drain treat a `disabled` answer as "do not count".
- Live step implied: a deploy of `push-dispatch` and `lazywait-sync` (owner action); a migration apply if the claim function gains an age test.

### F-X08-003  A customer who has asked for their account to be deleted keeps receiving promotional broadcasts until erasure completes

- Severity: low
- Aspect: X08 notifications; X06 privacy and data protection
- Where: `supabase/functions/push-dispatch/index.ts:519-522`; `supabase/migrations/20260715_120000_account_deletion.sql` `create_account_deletion_request`; `supabase/functions/account-delete-process/index.ts:129-148`
- Effective: yes (conditional on `promos_enabled` and on a blocker keeping the request waiting)
- What is wrong: the broadcast query reads `push_devices` alone. Accepting a deletion request writes only `account_deletion_requests` and revokes the sessions; the device rows are deleted by the processor at the end (`anonymize` step). While the request waits for an active order or a financial process (and in `manual_review`) the row stays active with its promotions switch as it was.
- Evidence: `index.ts:521-522: .eq('is_active', true).eq('promos_enabled', true)`. `create_account_deletion_request` inserts the request and returns. Statuses that wait: `waiting_for_active_order`, `waiting_for_financial_process`, `manual_review`.
- How to reproduce or confirm: On a template clone, create a deletion request in `waiting_for_active_order` for a customer with an active device and `promos_enabled`, then run the broadcast audience query from `index.ts:519-522` and count the device.
- Impact: marketing to someone who has just asked to be erased, for as long as the wait lasts. Order-status pushes during an active order are appropriate; the broadcast is not.
- Confidence: confirmed
- Suggested fix: exclude customers with an in-flight deletion request from the broadcast audience (and from the count), or set `promos_enabled = false` when the request is accepted.
- Live step implied: a deploy of `push-dispatch` (owner action); changing who a broadcast reaches is an owner decision (CLAUDE.md section 7); a migration apply if the request RPC is changed instead.

### F-X08-004  The "delivered" push says "Delivered / تم التوصيل" and "Enjoy your meal" to a pickup customer; only `ready` was made order-type aware

- Severity: low
- Aspect: X08 notifications; X14 internationalisation and accessibility
- Where: `supabase/functions/push-dispatch/index.ts:103-106` (`delivered` copy), `:460-462` (only `ready` branches on `order_type`)
- Effective: yes
- What is wrong: a pickup order is completed by `ready` to `delivered` (`admin_set_order_status`, `when 'ready' then p_status in ('out_for_delivery', 'delivered', 'cancelled')`). The push for that transition is the single `delivered` entry for both fulfilment types. F-MOR-02-004 records the same wording defect for the in-app history label; the push copy is a separate surface and was not fixed by, or listed in, that finding.
- Evidence: `delivered: { en: { title: 'Delivered 🎉', body: 'Enjoy your meal! …' }, ar: { title: 'تم التوصيل 🎉', …` and `const copy = status === 'ready' && order.order_type === 'delivery' ? READY_DELIVERY_COPY : STATUS_COPY[status];`.
- How to reproduce or confirm: Read `index.ts:103-106` and `:460-462`; with the handler fakes, move a pickup order from `ready` to `delivered` and read the title and body chosen.
- Impact: a customer collecting an order is told it was delivered. Cosmetic, but it is customer-facing copy on a live channel, and the same `ready` reasoning in the file's own comment applies.
- Confidence: confirmed
- Suggested fix: a `delivered` copy for pickup ("Collected" / «تم الاستلام», native read needed), selected from `orders.order_type` as `ready` is.
- Live step implied: a deploy of `push-dispatch` (owner action); the Arabic needs a native read first (owner).

### F-X08-005  The broadcast confirm line shows a count read once when the panel opened, still allows the send when that count failed to load, and the form keeps the sent text

- Severity: low
- Aspect: X08 notifications; X09 concurrency and reliability
- Where: `src/components/admin/PushToolsPanel.tsx:42-44` (count read once), `:154-155` (`counts?.promoOptIns ?? '?'`), `:142-163` (confirm), `:51-55` (`runBroadcast` does not clear the form)
- Effective: yes
- What is wrong: the number the confirm sentence quotes is fetched in a mount effect and never refreshed, so on a panel left open it can be hours old. If the fetch failed, the sentence reads "Send now to ? device(s)" and the Confirm button is still enabled. The message text is not repeated in the confirm line, and after a successful send the four fields keep their values, so the next click on "Broadcast promotion…" re-sends the same text. The server has no idempotency (F-EFN-03-005).
- Evidence: `useEffect(() => { void pushAdmin.deviceCounts().then(setCounts).catch(() => setCounts(null)); }, []);` and `{counts?.promoOptIns ?? '?'}`.
- How to reproduce or confirm: Render `PushToolsPanel` with `pushAdmin.deviceCounts` rejecting: the confirm reads "?" and Confirm stays enabled; run a send and observe the four fields keep their values.
- Impact: the one control meant to make an unrecallable send deliberate is weaker than its header says ("the confirm line still names the live opt-in count"). No wrong audience results (the server predicate is unchanged); the risk is a mistaken or repeated send.
- Confidence: confirmed
- Suggested fix: re-read the count when the confirm opens, disable Confirm while it is unknown, show the title and body in the confirm, and clear the form after a successful send.
- Live step implied: none for the audit; a console change reaches Production on merge (CLAUDE.md section 13), with no apply or deploy.

### F-X08-006  Expo receipts are never read, so a "sent" ticket is counted as delivered and uninstalled devices are never deactivated

- Severity: low
- Aspect: X08 notifications; X16 observability and operations
- Where: `supabase/functions/push-dispatch/index.ts:44-46` (stated as a follow-up), `:226-238`
- Effective: unknown (depends on Expo returning `DeviceNotRegistered` at receipt rather than ticket level for an uninstalled app; not exercised here)
- What is wrong: the handler records a message as sent when the ticket status is `ok`. Delivery results, including `DeviceNotRegistered` for a removed app, arrive in a later receipt that nothing fetches (no `getReceipts` call anywhere). Only a ticket-level `DeviceNotRegistered` deactivates a row.
- Evidence: `if (ticket?.status === 'ok') { result.sent += 1; }` and the header "Receipt polling is a documented follow-up".
- How to reproduce or confirm: Search the functions for a receipts call (none exists) and read `index.ts:226-238`; the receipt behaviour of Expo itself was not run.
- Impact: `notification_log.sent` over-states delivery, rows for removed apps stay active and are counted by `customer_push_device_counts`, so the broadcast confirm number and its result line over-state the people reached. No customer receives a wrong message.
- Confidence: likely
- Suggested fix: a receipt pass for tickets older than a short delay, deactivating on `DeviceNotRegistered`.
- Live step implied: a deploy of `push-dispatch` (owner action), plus a scheduler or call site for the receipt pass (owner decision).

### F-X08-007  No message is ever sent to a customer when a refund completes or fails, although the app copy promises that the team "will contact you"

- Severity: info
- Aspect: X08 notifications; X03 payments and refunds
- Where: `apps/mobile/src/i18n/strings.ts:408-409,418-421` (`oc_failed_refund_failed_body`, `oc_cancelled_refund_failed_body`); grep of every function for a send on refund shows none (`payment-refund` does not touch `notification_log` or `push-dispatch`)
- Effective: yes
- What is wrong: the cancelled push says "Contact support if this is unexpected" and does not mention a refund; the refund result appears only on the order screen. The app promises contact on a failed refund, and no sender exists in the repository (no email, SMS or WhatsApp to customers), so contact depends on staff acting by hand. This is a gap in what a customer can receive rather than a defect in what is sent.
- Evidence: the strings above; the sender enumeration in this file.
- How to reproduce or confirm: Search every function for a send on refund completion or failure (`notification_log`, `push-dispatch`, mail): none; read the two strings cited.
- Impact: a customer refunded or not refunded learns only by opening the order. Related: F-TAA4-001, F-X03-002.
- Confidence: confirmed
- Suggested fix: decide whether a refund message is wanted (an owner decision under section 5 of CLAUDE.md, since it adds live customer messaging).
- Live step implied: an owner decision (new live customer messaging, CLAUDE.md section 5); refund work is frozen under section 6, so any fix also needs that exception.

### F-X08-008  Login-code language is a deployment-wide setting, not the customer's language

- Severity: info
- Aspect: X08 notifications; X14 internationalisation and accessibility
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:33-35` (`pickLanguage` reads `otp_default_language`)
- Effective: yes
- What is wrong: the Auth hook payload carries no language, so every login code is sent with one template language. The deletion code takes a language from the request (`account-delete-request` `lang(body.language)`), so the two codes can differ. The template wording itself is held in Meta and cannot be checked here.
- Evidence: `auth-send-sms-whatsapp/index.ts:33-35`: `return String(pub?.otp_default_language ?? '').toLowerCase() === 'ar' ? 'ar' : 'en';`, used at `:80`: `resolveWhatsAppConfig(admin, pickLanguage(publicConfig))`. `account-delete-request/index.ts:100`: `sendOtpViaWhatsApp(admin, norm.e164, OTP_PURPOSE, lang(body.language))`.
- How to reproduce or confirm: Read the three lines above; no per-customer language reaches `pickLanguage`.
- Impact: an Arabic-speaking customer gets an English code message if the default is English. The code digits are the same.
- Confidence: confirmed
- Suggested fix: none needed unless the owner wants per-customer language; the hook would have to look the language up from the profile by phone.
- Live step implied: none (information only); a deploy of `auth-send-sms-whatsapp` (owner action) only if per-customer language is wanted.

## Not covered

- The wording of the Meta authentication template (held by Meta) and any Arabic in it.
- The Arabic of the engineering-drafted `ready` delivery copy, the POS outcome copy and the closure notices reads correctly to me, but the native read is the owner's.
- Live state: whether the push master flag has ever been off, how many legacy devices still have offers on, how many subscriptions exist, whether any broadcast was ever repeated. None of it was read.
- Behaviour of Expo and the browser push services (receipt timing, redirects), which was reasoned from the code only.
- The in-app operations inbox and the daily digest rows (`channel in_app`), which send nothing outside the console.
- Execution: no handler was run; the claims above are from reading the code and the SQL bodies.
