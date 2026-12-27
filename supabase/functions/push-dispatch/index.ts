import { corsHeaders, json } from '../_shared/cors.ts';
import { decideAdminAuthorization } from '../_shared/adminAuth.ts';
import { adminClient, userClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import { isServiceCall } from '../_shared/apiKeys.ts';
import { logBroadcast } from './broadcastLog.ts';
import { expoPushHeaders } from './expoHeaders.ts';

/**
 * push-dispatch — Expo Push sender (COMPLETE implementation; replaces the old
 * 501 placeholder).
 *
 * Actions (POST, JSON body { action, ... }):
 *   order_status  { orderId, status }
 *       Caller: service role (internal — order-intake / lazywait-webhook) OR
 *       an authenticated ADMIN (dashboard status changes). The order's owner
 *       is looked up server-side; the push targets ONLY that customer's
 *       active devices with order_updates_enabled. IDEMPOTENT: the
 *       notification_log unique(order_id,status) insert happens FIRST — a
 *       second call for the same transition is a no-op.
 *   test          {}
 *       Caller: authenticated ADMIN. Sends a test notification to the
 *       calling admin's OWN registered devices (sign into the mobile app
 *       with the same account first).
 *   broadcast     { titleEn, titleAr, bodyEn, bodyAr }
 *       Caller: authenticated ADMIN. Immediate promotional broadcast to
 *       OPTED-IN devices only (is_active AND promos_enabled), and never a
 *       customer with an in-flight account-deletion request. Returns
 *       delivery counts. No scheduling / segmentation / topics / sounds.
 *       Its notification_log row also records the sending admin and the four
 *       strings (sent_by, content; 20261007120000, see broadcastLog.ts).
 *
 *   order_follow_up  { orderId, token }
 *       Caller: Postgres (run_order_follow_ups), 90 minutes after an order was
 *       paid. The single-use token is the authorization: only a row the database
 *       just handed out can be claimed, and the database decides which message it
 *       is (docs/ORDER_FOLLOW_UPS.md). Nothing in the request chooses the copy or
 *       the customer.
 *
 * MASTER FLAG: integration_settings (provider_type='push') must be ENABLED
 * with provider 'expo' — otherwise every action no-ops with
 * {status:'disabled'}. It was seeded DISABLED and enabled by the owner on
 * 2026-08-17, so this function is LIVE and reaches real customer devices.
 * Disabling that row remains the kill switch for ALL sending, order updates
 * included (see functions/README.md).
 *
 * PAYLOAD SAFETY: notification data carries ONLY { type, orderId, followUp } — never
 * customer, order-content, amount, or payment data; titles/bodies are fixed
 * localized status strings. Tap navigation in the app resolves through an
 * allow-list (notificationPolicy.resolveNotificationRoute).
 *
 * Expo Push API: chunks of 100; a ticket-level DeviceNotRegistered
 * immediately deactivates that device row. (Receipt polling is a documented
 * follow-up — ticket-level handling covers the dominant failure mode.)
 *
 * verify_jwt = false (service-role callers carry no user JWT; admin actions
 * re-verify the caller's JWT + role explicitly below).
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100;
// How long one Expo request may take, headers and body together. Past it the
// request is abandoned and its whole chunk counts as failed (the catch in
// sendToDevices). 10 s is what admin-push-dispatch gives the browser push
// services. Until 2026-11-11 there was no limit: against a socket that accepts
// and never answers, a pos_sync dispatch was still pending at 20 s, holding a
// 'processing' claim that is never reclaimed. Now a send slower than 10 s is
// recorded as failed instead of waited on: pos_sync finalizes terminal 'failed'
// (never resent), order_status records 'failed' (reclaimable within
// MAX_SEND_ATTEMPTS), and test/broadcast count the chunk as failed. Expo may
// still have accepted a request that timed out, so 'failed' here means "not
// confirmed", not "not delivered". Exported so a test that loads this module can
// read the value instead of repeating it.
export const EXPO_SEND_TIMEOUT_MS = 10_000;
// Bounded retry: a TOTAL send failure may be reclaimed until this many
// attempts have been made; after that the failure is TERMINAL (exhausted).
const MAX_SEND_ATTEMPTS = 5;
// A 'processing' claim is a LEASE, not a permanent lock: if the function
// crashed/timed out mid-send, the row would otherwise stay 'processing'
// forever and the notification would never retry. The lease MUST exceed the
// platform's maximum invocation wall-clock (Supabase Edge Functions: 400s) —
// a shorter lease could "reclaim" a claim whose owner is still alive waiting
// on Expo I/O and double-send (review finding). 10 min > 400s, so an expired
// lease is provably a dead owner.
const PROCESSING_LEASE_MS = 10 * 60_000;
// A queued "Order confirmed" is only worth sending while it is still news
// (F-X08-002). The producers enqueue the moment something happens and the drain
// runs every minute, so a healthy row is dispatched within a couple of minutes.
// A row older than this was held back by something else: the master flag was
// switched off for an incident, or this function was failing. Sending it when
// the flag comes back would tell a customer "Order confirmed" about an order that
// may be days old and already eaten, and `pos_confirmed` always passes the
// claim's state check because the order stays 'synced'. Such a row is closed as
// 'superseded', the terminal no-send state the claim already writes for an event
// that no longer holds. 30 minutes is three times the 10-minute POS deadline
// (pos_sync_deadline_at), so no message about a live order is ever this old.
//
// ONLY `pos_confirmed` IS CLOSED BY AGE. The other three (`pos_retrying`,
// `pos_confirmation_required`, `pos_failed`) are claimed against the order's
// CURRENT sync state, so a row whose state has moved on is superseded by the
// claim itself, and one whose state still holds is still true and still
// something the customer needs to read: "Order not confirmed" is exactly the
// message that must reach them after an outage, however late. Dropping them by
// age would silence the customers an outage hurt most.
const POS_SYNC_MAX_AGE_MS = 30 * 60_000;
// Account-deletion requests that are still in flight, i.e. the customer has
// asked to be erased and erasure has not finished. Same six values as the
// partial unique index `account_deletion_requests_one_active`; `completed` and
// `failed` are terminal and are not in it.
const DELETION_IN_FLIGHT = [
  'queued', 'waiting_for_active_order', 'waiting_for_financial_process',
  'processing', 'retry_scheduled', 'manual_review',
];

type OrderStatus = 'received' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';

// Fixed, localized, data-free copy per status (EN/AR chosen per device.lang).
const STATUS_COPY: Record<OrderStatus, { en: { title: string; body: string }; ar: { title: string; body: string } }> = {
  received: {
    en: { title: 'Order received 🧾', body: 'We received your order and sent it to the kitchen.' },
    ar: { title: 'تم استلام طلبك 🧾', body: 'استلمنا طلبك وتم إرساله إلى المطبخ.' },
  },
  preparing: {
    en: { title: 'Preparing your order 🔥', body: 'Your order is being prepared now.' },
    ar: { title: 'جارٍ تحضير طلبك 🔥', body: 'يتم تحضير طلبك الآن.' },
  },
  // PICKUP wording. `ready` is the one status whose meaning differs by fulfilment:
  // a delivery order passes through it on the way to `out_for_delivery`, so this
  // body would tell a delivery customer to come and collect. READY_DELIVERY_COPY
  // below overrides it, selected from the ORDER ROW — see the note there.
  ready: {
    en: { title: 'Order ready ✅', body: 'Your order is ready for pickup.' },
    ar: { title: 'طلبك جاهز ✅', body: 'طلبك جاهز للاستلام.' },
  },
  out_for_delivery: {
    en: { title: 'On the way 🛵', body: 'Your order is out for delivery.' },
    ar: { title: 'في الطريق 🛵', body: 'طلبك في الطريق إليك.' },
  },
  delivered: {
    en: { title: 'Delivered 🎉', body: 'Enjoy your meal! Thanks for ordering Spicy Meal.' },
    ar: { title: 'تم التوصيل 🎉', body: 'بالهناء والشفاء! شكراً لطلبك من سبايسي ميل.' },
  },
  cancelled: {
    en: { title: 'Order cancelled', body: 'Your order was cancelled. Contact support if this is unexpected.' },
    ar: { title: 'تم إلغاء الطلب', body: 'تم إلغاء طلبك. تواصل مع الدعم إذا كان ذلك غير متوقع.' },
  },
};

/**
 * `ready` for a DELIVERY order.
 *
 * Delivery went live 2026-08-27 and the ladder is
 * `preparing -> ready -> out_for_delivery -> delivered`, so every delivery order
 * passes through `ready`. Until this existed it was sent the pickup body, in both
 * languages, and then contradicted minutes later by "On the way". The in-app label
 * is neutral ("Ready" / the Arabic equivalent), so the push was the only surface
 * making the claim.
 *
 * The wording deliberately promises no time and does not pre-empt
 * `out_for_delivery`, which is the message that actually announces departure.
 *
 * WHY THIS IS SELECTED FROM THE ORDER ROW rather than from the request:
 * `order-intake` (index.ts:331-347) records that the pickup-only assumption had
 * been written down in FIVE separate places before delivery went live, and each
 * one rotted independently. Deriving it from `orders.order_type` — server-side,
 * not-null, enum('delivery','pickup') — is the version that cannot become a sixth.
 * Reading it from the request body would additionally let a caller choose which
 * copy a customer receives.
 */
const READY_DELIVERY_COPY = {
  en: { title: 'Order ready ✅', body: 'Your order is ready and will be on its way shortly.' },
  ar: { title: 'طلبك جاهز ✅', body: 'طلبك جاهز وسيكون في الطريق إليك قريباً.' },
};

/**
 * `delivered` for a PICKUP order (F-X08-004).
 *
 * A pickup order is completed by `ready` -> `delivered` (`admin_set_order_status`),
 * so the one `delivered` entry in STATUS_COPY told a customer who walked in and
 * collected their food that it had been "Delivered" / «تم التوصيل». It is the
 * same defect as `ready`, found one status later, and is fixed the same way:
 * selected from `orders.order_type` on the row this function already reads.
 *
 * ONLY THE TITLE CHANGES. The bodies are byte-identical to STATUS_COPY.delivered,
 * which is the copy delivery customers keep receiving unchanged — the English
 * thanks and the Arabic «بالهناء والشفاء!» are not about the handover. The new
 * Arabic is the two words «تم الاستلام» ("collected"), engineering-drafted and
 * not yet read by a native speaker (docs/OWNER_ACTIONS.md §35).
 */
const DELIVERED_PICKUP_COPY = {
  en: { title: 'Collected 🎉', body: STATUS_COPY.delivered.en.body },
  ar: { title: 'تم الاستلام 🎉', body: STATUS_COPY.delivered.ar.body },
};

/**
 * A cash order was paid at the till or to the driver (lazywait-payment-sync,
 * 2026-12-27). Not an order status: it is announced once, whatever step the order
 * is at, and only the server may ask for it. No amount and no method, because the
 * customer may have paid by card at the counter. The Arabic is engineering-drafted
 * and has not had a native read (docs/OWNER_ACTIONS.md §35).
 */
const PAYMENT_RECEIVED = 'payment_received';
const PAYMENT_RECEIVED_COPY = {
  en: { title: 'Payment received ✅', body: 'Your order is paid. Thank you for choosing Spicy Meal.' },
  ar: { title: 'تم استلام الدفع ✅', body: 'تم استلام دفعة طلبك. شكراً لاختيارك سبايسي ميل.' },
};

/**
 * The one message after a completed order (docs/ORDER_FOLLOW_UPS.md). `type` is
 * what the app does on a tap: `order` with a `followUp` opens that step, and an app
 * build that does not know `followUp` opens the receipt. The thank-you has no
 * destination on purpose (owner, 2026-12-27: no link, nothing).
 */
type FollowUpStep = 'rate_app' | 'survey' | 'google_review' | 'thanks';
type FollowUpClaim = { step: FollowUpStep; customer_id: string; branch_ar: string; branch_en: string };
function followUpCopy({ step, branch_ar, branch_en }: FollowUpClaim) {
  switch (step) {
    case 'rate_app':
      return {
        en: { title: 'How is our app? ⭐', body: 'Rate the Spicy Meal app. Your opinion matters to us.' },
        ar: { title: 'كيف تجربتك مع التطبيق؟ ⭐', body: 'قيّم تطبيق سبايسي ميل، رأيك يهمنا.' },
      };
    case 'survey':
      return {
        en: { title: 'How was your order?', body: 'Three quick questions to help us do better.' },
        ar: { title: 'كيف كان طلبك؟', body: 'ثلاثة أسئلة سريعة تساعدنا نتحسن.' },
      };
    case 'google_review':
      return {
        en: { title: 'Enjoy your meal ❤️', body: 'Don’t forget to rate us on Google Maps.' },
        ar: { title: 'بالعافية عليك ❤️', body: 'ولا تنسى تقيمنا على قوقل ماب.' },
      };
    case 'thanks':
      return {
        en: {
          title: 'Enjoy your meal ❤️',
          body: branch_en ? `How was your order from our ${branch_en} branch?` : 'How was your order?',
        },
        ar: {
          title: 'بالعافية عليك ❤️',
          body: branch_ar ? `كيف كان طلبك من فرع ${branch_ar}؟` : 'كيف كان طلبك؟',
        },
      };
  }
}

// POS confirmation-lifecycle copy (EN/AR). Body strings are the EXACT approved
// customer messages. Data-free like STATUS_COPY. These correspond to the four
// deduplicated pos_sync transitions the sync worker/reaper enqueue.
//
// WORDING, corrected 2026-08-27. `pos_retrying` and `pos_confirmation_required`
// used to end "Please do not place another order." / "فضلاً لا تنشئ طلبًا
// جديدًا." The intent was "do not DUPLICATE this order while we sort it out";
// what it actually reads as — and the owner read it this way, in Arabic — is
// "do not order from us again". Telling a customer that at the exact moment
// something has gone wrong is the worst possible time to sound like a rejection.
//
// Both now say "no need to place it again" and pair it with what we are doing
// about it, so the same instruction lands as reassurance rather than a ban. Keep
// that shape: this copy is read by someone who is already worried.
type PosSyncStatus = 'pos_retrying' | 'pos_confirmed' | 'pos_confirmation_required' | 'pos_failed';
const POS_SYNC_COPY: Record<PosSyncStatus, { en: { title: string; body: string }; ar: { title: string; body: string } }> = {
  pos_confirmed: {
    en: { title: 'Order confirmed ✅', body: 'Your order has been confirmed by the restaurant' },
    ar: { title: 'تم تأكيد الطلب ✅', body: 'تم تأكيد وصول طلبك إلى المطعم' },
  },
  pos_retrying: {
    en: {
      title: 'Confirming your order…',
      body: 'We have your order and are confirming it with the restaurant. No need to place it again — we will update you shortly.',
    },
    ar: {
      title: 'جارٍ تأكيد طلبك…',
      body: 'طلبك لدينا ونعمل على تأكيده مع المطعم.\nلا داعي لإعادة إرساله — سنوافيك بالتحديث قريبًا.',
    },
  },
  pos_confirmation_required: {
    en: {
      title: 'Verifying your order',
      body: 'We are checking whether your order reached the restaurant. No need to place it again — our team is on it and will update you.',
    },
    ar: {
      title: 'جارٍ التحقق من طلبك',
      body: 'نتحقق من وصول طلبك إلى المطعم.\nلا داعي لإعادة إرساله — فريقنا يتابع الأمر وسيوافيك.',
    },
  },
  pos_failed: {
    en: {
      title: 'Order not confirmed',
      body: 'We could not send your order to the restaurant, and the order was not confirmed. Our team will follow up.',
    },
    ar: {
      title: 'لم يتم تأكيد الطلب',
      body: 'تعذر إرسال طلبك إلى المطعم، ولم يتم تأكيد الطلب.\nفريقنا سيتابع الحالة.',
    },
  },
};

interface DeviceRow {
  id: string;
  expo_push_token: string;
  lang: 'en' | 'ar';
}

interface SendResult { targeted: number; sent: number; failed: number; deactivated: number }

/** Send one localized message to a set of devices via Expo Push (chunked). */
async function sendToDevices(
  admin: ReturnType<typeof adminClient>,
  devices: DeviceRow[],
  copy: { en: { title: string; body: string }; ar: { title: string; body: string } },
  data: Record<string, string>,
): Promise<SendResult> {
  const result: SendResult = { targeted: devices.length, sent: 0, failed: 0, deactivated: 0 };
  const deadTokens: string[] = [];

  for (let i = 0; i < devices.length; i += CHUNK) {
    const chunk = devices.slice(i, i + CHUNK);
    const messages = chunk.map((d) => ({
      to: d.expo_push_token,
      title: (d.lang === 'ar' ? copy.ar : copy.en).title,
      body: (d.lang === 'ar' ? copy.ar : copy.en).body,
      data,
      sound: 'default',
      channelId: 'default',
    }));
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: expoPushHeaders(Deno.env.get('EXPO_ACCESS_TOKEN')),
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS),
      });
      const payload = await res.json().catch(() => null) as
        { data?: { status: string; details?: { error?: string } }[] } | null;
      const tickets = payload?.data ?? [];
      tickets.forEach((ticket, idx) => {
        if (ticket?.status === 'ok') {
          result.sent += 1;
        } else {
          result.failed += 1;
          if (ticket?.details?.error === 'DeviceNotRegistered') deadTokens.push(chunk[idx].expo_push_token);
        }
      });
      // A malformed/failed batch response counts every message as failed.
      if (tickets.length === 0) result.failed += chunk.length;
    } catch {
      result.failed += chunk.length;
    }
  }

  if (deadTokens.length > 0) {
    const { error } = await admin.from('push_devices')
      .update({ is_active: false })
      .in('expo_push_token', deadTokens);
    if (!error) result.deactivated = deadTokens.length;
  }
  return result;
}

// A secret key on `apikey`, matched against every key in SUPABASE_SECRET_KEYS —
// see _shared/apiKeys.ts. Constant-time. The legacy `Bearer <service_role>`
// form is no longer accepted.
const isServiceRoleCall = isServiceCall;

/** Either the caller's admin id, or the refusal to return verbatim. */
type AdminCaller =
  | { ok: true; userId: string }
  | { ok: false; status: number; error: string; code: string };

/**
 * Resolve the caller as an administrator — role AND MFA assurance level.
 *
 * THIS USED TO CHECK THE ROLE ALONE:
 *
 *     return profile?.role === 'admin' ? user.id : null;
 *
 * which admitted an administrator signed in with email and password who had not
 * completed TOTP. Everywhere in SQL, admin authority is
 * `is_admin() = current_app_role() = 'admin' AND jwt_has_aal2()`
 * (20260810142000_staff_mfa_aal2.sql) — and this function acts through the
 * SERVICE-ROLE client, which bypasses RLS, so that work ran at AAL1.
 *
 * THAT MATTERED MORE HERE THAN ANYWHERE ELSE. `config.toml` sets
 * `verify_jwt = false` for this function, so this check is the ONLY gate on the
 * path; push has been live since 2026-08-17; and `broadcast` reaches every
 * device with `is_active` and `promos_enabled` — since the 2026-08-20 opt-out
 * decision, close to the whole active base — immediately and with no recall.
 *
 * `order_status` and `pos_sync` were less exposed but not safe: both re-read the
 * order's REAL status before sending, and `admin_set_order_status` already
 * required `is_admin()`, so an AAL1 caller could not invent a transition — only
 * re-announce one that had genuinely happened.
 *
 * The decision is the same pure predicate the other admin functions use, so
 * there is one implementation of "may this caller act as an admin" and one place
 * to change it. See _shared/adminAuth.ts for why it asks Postgres rather than
 * decoding the JWT here.
 */
async function callingAdmin(
  req: Request,
  admin: ReturnType<typeof adminClient>,
): Promise<AdminCaller> {
  const unauthorized = { ok: false, status: 401, error: 'unauthorized', code: 'unauthorized' } as const;
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return unauthorized;

  // Resolve the user FIRST: supabase-js sends the anon key when a session
  // refresh fails, so gating earlier would report an expired session as
  // "two-factor required" and send the admin to the wrong remedy.
  const caller = userClient(authHeader);
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return unauthorized;

  const [profileRes, rpcRes] = await Promise.all([
    admin.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    caller.rpc('is_admin'),
  ]);
  const decision = decideAdminAuthorization(
    { data: rpcRes.data, error: rpcRes.error },
    profileRes.data?.role,
  );
  if (!decision.allowed) {
    return { ok: false, status: decision.status, error: decision.error, code: decision.code };
  }
  return { ok: true, userId: user.id };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();

  // MASTER FLAG — seeded disabled; every action no-ops until an admin enables
  // the push integration with provider 'expo'.
  const cfg = await getProviderConfig(admin, 'push');
  if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'push integration disabled' }, 200);
  const provider = String((cfg.publicConfig.provider as string | undefined) ?? cfg.providerName ?? '');
  if (provider !== 'expo') {
    return json({ status: 'disabled', reason: 'unsupported push provider (expected expo)' }, 200);
  }

  let body: {
    action?: string; orderId?: string; status?: string; token?: string;
    titleEn?: string; titleAr?: string; bodyEn?: string; bodyAr?: string;
  };
  try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }

  // ---------------------------------------------------------------- order_status
  if (body.action === 'order_status') {
    const fromService = isServiceRoleCall(req);
    let adminId: string | null = null;
    if (!fromService) {
      const who = await callingAdmin(req, admin);
      if (!who.ok) return json({ error: who.error, code: who.code }, who.status);
      adminId = who.userId;
    }

    const paymentReceived = fromService && body.status === PAYMENT_RECEIVED;
    const status = String(body.status ?? '') as OrderStatus;
    if (!paymentReceived && !(status in STATUS_COPY)) return json({ error: 'unknown status' }, 400);
    const orderId = String(body.orderId ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      return json({ error: 'invalid orderId' }, 400);
    }

    // Anti-spoof: the order must exist and actually BE in this status — a push
    // can only ever announce a status change that really happened server-side.
    // `order_type` rides along on the row already being read here — no extra round
    // trip, no new authorization surface (service-role client, RLS already
    // bypassed) — and is what picks the `ready` copy further down.
    const { data: order } = await admin.from('orders')
      .select('id, customer_id, status, order_type, payment_method, payment_status').eq('id', orderId).maybeSingle();
    if (!order) return json({ error: 'order not found' }, 404);
    const isTrue = paymentReceived
      ? order.payment_method === 'cash' && order.payment_status === 'paid' && order.status !== 'cancelled'
      : order.status === status;
    if (!isTrue) return json({ status: 'skipped', reason: 'status mismatch' }, 200);

    // CLAIM FIRST (unique(order_id,status) + send_status lifecycle):
    //  - fresh transition → INSERT 'processing' wins the claim;
    //  - conflict → inspect the existing row:
    //      sent/no_targets → terminal, idempotent no-op;
    //      processing      → another call is in flight, back off (no double send);
    //      failed          → atomically reclaim (…SET 'processing' WHERE
    //                        send_status='failed') for a controlled retry —
    //                        only TOTAL failures are retryable, so no device
    //                        can ever receive the same status twice.
    // The attempt number this invocation claims is a FENCING TOKEN: every
    // completion write below is guarded by it, so even if a zombie owner
    // outlives its lease its late write matches zero rows (review finding).
    let myAttempt = 1; // fresh insert → attempt_count default 1
    const { error: claimError } = await admin.from('notification_log')
      .insert({ kind: 'order_status', order_id: orderId, status, send_status: 'processing' });
    if (claimError) {
      const { data: existing } = await admin.from('notification_log')
        .select('id, send_status, attempt_count, updated_at')
        .eq('kind', 'order_status').eq('order_id', orderId).eq('status', status)
        .maybeSingle();
      if (!existing) return json({ status: 'retry', reason: 'claim race, call again' }, 200);
      if (existing.send_status === 'sent' || existing.send_status === 'no_targets') {
        return json({ status: 'duplicate', reason: `already ${existing.send_status}` }, 200);
      }
      if (existing.send_status === 'processing') {
        // LIVE lease → back off. EXPIRED lease (crashed/timed-out run) →
        // atomically reclaim, still bounded by the attempt budget.
        const leaseAge = Date.now() - new Date(existing.updated_at as string).getTime();
        if (!(leaseAge > PROCESSING_LEASE_MS)) {
          return json({ status: 'in_progress', reason: 'another dispatch call owns this send' }, 200);
        }
        if ((existing.attempt_count ?? 1) >= MAX_SEND_ATTEMPTS) {
          return json({ status: 'exhausted', reason: `retry attempts exhausted (${MAX_SEND_ATTEMPTS})` }, 200);
        }
        const { data: released } = await admin.from('notification_log')
          .update({ send_status: 'processing', attempt_count: (existing.attempt_count ?? 1) + 1, last_error_safe: 'stale processing lease reclaimed' })
          .eq('id', existing.id).eq('send_status', 'processing')
          .eq('attempt_count', existing.attempt_count ?? 1)
          .lt('updated_at', new Date(Date.now() - PROCESSING_LEASE_MS).toISOString())
          .select('id')
          .maybeSingle();
        if (!released) return json({ status: 'in_progress', reason: 'stale lease already reclaimed elsewhere' }, 200);
        myAttempt = (existing.attempt_count ?? 1) + 1;
      } else {
        // failed → BOUNDED reclaim: exhausted failures are terminal (review
        // finding — reclaiming must not retry forever against a dead provider).
        if ((existing.attempt_count ?? 1) >= MAX_SEND_ATTEMPTS) {
          return json({ status: 'exhausted', reason: `retry attempts exhausted (${MAX_SEND_ATTEMPTS})` }, 200);
        }
        // Atomic reclaim: the send_status + attempt_count guards make exactly
        // one racer win; the loser matches zero rows and backs off.
        const { data: reclaimed } = await admin.from('notification_log')
          .update({ send_status: 'processing', attempt_count: (existing.attempt_count ?? 1) + 1 })
          .eq('id', existing.id).eq('send_status', 'failed')
          .eq('attempt_count', existing.attempt_count ?? 1)
          .lt('attempt_count', MAX_SEND_ATTEMPTS)
          .select('id')
          .maybeSingle();
        if (!reclaimed) return json({ status: 'in_progress', reason: 'retry already claimed elsewhere' }, 200);
        myAttempt = (existing.attempt_count ?? 1) + 1;
      }
    }

    const { data: devices, error: devicesError } = await admin.from('push_devices')
      .select('id, expo_push_token, lang')
      .eq('customer_id', order.customer_id)
      .eq('is_active', true)
      .eq('order_updates_enabled', true);
    if (devicesError) {
      // A FAILED device lookup is NOT an empty audience (review finding):
      // release the claim as 'failed' (retryable via the bounded reclaim
      // path) instead of terminally recording no_targets — nobody was
      // targeted, so a later retry can still deliver the notification.
      await admin.from('notification_log')
        .update({ send_status: 'failed', last_error_safe: 'device lookup failed (transient)' })
        .eq('kind', 'order_status').eq('order_id', orderId).eq('status', status)
        .eq('send_status', 'processing').eq('attempt_count', myAttempt);
      return json({ status: 'error', send_status: 'failed', reason: 'device lookup failed (transient)' }, 500);
    }

    const targets = (devices ?? []) as DeviceRow[];
    if (targets.length === 0) {
      await admin.from('notification_log')
        .update({ send_status: 'no_targets', targeted: 0, sent: 0, failed: 0, deactivated: 0 })
        .eq('kind', 'order_status').eq('order_id', orderId).eq('status', status)
        .eq('send_status', 'processing').eq('attempt_count', myAttempt);
      return json({ status: 'ok', send_status: 'no_targets', targeted: 0, sent: 0, failed: 0, deactivated: 0 }, 200);
    }

    // Only `ready` and `delivered` differ by fulfilment; every other status reads
    // the same to a pickup and a delivery customer, so the table stays the default.
    // `delivered` is the other one (F-X08-004): a pickup customer collected it.
    // Keyed on 'pickup' rather than "not delivery" so an unexpected order type
    // keeps the copy it has always had.
    const copy = paymentReceived
      ? PAYMENT_RECEIVED_COPY
      : status === 'ready' && order.order_type === 'delivery'
      ? READY_DELIVERY_COPY
      : status === 'delivered' && order.order_type === 'pickup'
        ? DELIVERED_PICKUP_COPY
        : STATUS_COPY[status];
    const result = await sendToDevices(admin, targets, copy, { type: 'order', orderId });
    // Outcome: any successful delivery → terminal 'sent' (partial failures
    // recorded but NOT retryable — already-delivered devices stay protected);
    // zero deliveries → 'failed' (safe to retry: nobody received anything).
    const sendStatus = result.sent > 0 ? 'sent' : 'failed';
    const lastError =
      sendStatus === 'failed' ? 'total send failure (transient?)'
      : result.failed > 0 ? `partial: ${result.failed}/${result.targeted} failed (not retryable)`
      : null;
    await admin.from('notification_log')
      .update({ send_status: sendStatus, last_error_safe: lastError, ...result })
      .eq('kind', 'order_status').eq('order_id', orderId).eq('status', status)
      .eq('send_status', 'processing').eq('attempt_count', myAttempt);
    return json({ status: 'ok', send_status: sendStatus, ...result }, 200);
  }

  // ------------------------------------------------------------- order_follow_up
  if (body.action === 'order_follow_up') {
    const orderId = String(body.orderId ?? '');
    const token = String(body.token ?? '');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuid.test(orderId) || !uuid.test(token)) return json({ error: 'invalid request' }, 400);

    const { data, error: claimError } = await admin.rpc('claim_order_follow_up', {
      p_order_id: orderId, p_token: token,
    });
    if (claimError) return json({ status: 'error', reason: 'claim failed (transient)' }, 500);
    const claim = data as FollowUpClaim | null;
    if (!claim) return json({ status: 'skipped' }, 200);
    const finish = async (result: 'sent' | 'no_targets' | 'failed' | 'pending') => {
      const { error } = await admin.rpc('finish_order_follow_up', {
        p_order_id: orderId, p_token: token, p_result: result,
      });
      if (error) console.error(`push-dispatch: follow-up not closed (${error.code ?? 'unknown'})`);
    };

    const { data: devices, error: devicesError } = await admin.from('push_devices')
      .select('id, expo_push_token, lang')
      .eq('customer_id', claim.customer_id)
      .eq('is_active', true)
      .eq('order_updates_enabled', true);
    if (devicesError) {
      // Nobody was messaged, so the row goes back and is tried again.
      await finish('pending');
      return json({ status: 'error', reason: 'device lookup failed (transient)' }, 500);
    }
    if (!devices || devices.length === 0) {
      await finish('no_targets');
      return json({ status: 'ok', send_status: 'no_targets' }, 200);
    }
    const result = await sendToDevices(admin, devices as DeviceRow[], followUpCopy(claim),
      claim.step === 'thanks' ? { type: 'thanks' } : { type: 'order', orderId, followUp: claim.step });
    const sendStatus = result.sent > 0 ? 'sent' : 'failed';
    await finish(sendStatus);
    // The caller is anonymous until the token is checked, and Postgres reads nothing
    // from the answer, so it says nothing about the customer.
    return json({ status: 'ok', send_status: sendStatus }, 200);
  }

  // ------------------------------------------------------------------------ test
  if (body.action === 'test') {
    const who = await callingAdmin(req, admin);
    if (!who.ok) return json({ error: who.error, code: who.code }, who.status);
    const adminId = who.userId;

    const { data: devices, error: devicesError } = await admin.from('push_devices')
      .select('id, expo_push_token, lang')
      .eq('customer_id', adminId)
      .eq('is_active', true);
    if (devicesError) return json({ status: 'error', reason: 'device lookup failed (transient)' }, 500);
    if (!devices || devices.length === 0) {
      return json({
        status: 'no_devices',
        hint: 'Sign into the mobile app with this admin account and enable notifications first.',
      }, 200);
    }
    const result = await sendToDevices(admin, devices as DeviceRow[], {
      en: { title: 'Test notification ✅', body: 'Push notifications are configured correctly.' },
      ar: { title: 'إشعار تجريبي ✅', body: 'تم إعداد الإشعارات بشكل صحيح.' },
    }, { type: 'promo' });
    await admin.from('notification_log').insert({ kind: 'test', ...result });
    return json({ status: 'ok', ...result }, 200);
  }

  // ------------------------------------------------------------------- broadcast
  if (body.action === 'broadcast') {
    const who = await callingAdmin(req, admin);
    if (!who.ok) return json({ error: who.error, code: who.code }, who.status);
    const adminId = who.userId;

    const titleEn = String(body.titleEn ?? '').trim();
    const titleAr = String(body.titleAr ?? '').trim();
    const bodyEn = String(body.bodyEn ?? '').trim();
    const bodyAr = String(body.bodyAr ?? '').trim();
    if (!titleEn || !titleAr || !bodyEn || !bodyAr) {
      return json({ error: 'titleEn/titleAr/bodyEn/bodyAr are all required' }, 400);
    }

    // OPT-IN ONLY: active devices whose owner opted into promotions.
    const { data: devices, error: devicesError } = await admin.from('push_devices')
      .select('id, expo_push_token, lang, customer_id')
      .eq('is_active', true)
      .eq('promos_enabled', true);
    if (devicesError) return json({ status: 'error', reason: 'device lookup failed (transient)' }, 500);

    // ... AND NOT SOMEONE WHO HAS ASKED TO BE ERASED (F-X08-003). Accepting a
    // deletion request writes only `account_deletion_requests`; the device rows go
    // at the very end of erasure, and while the request waits on an open order, a
    // financial process or manual review they stay active with the offers switch
    // as it was. Order-status pushes during that wait are still right; marketing
    // is not. This can only SHRINK the audience. A failed lookup refuses the send
    // rather than falling back to everyone, because the broadcast cannot be
    // recalled.
    const { data: leaving, error: leavingError } = await admin.from('account_deletion_requests')
      .select('user_id')
      .in('status', DELETION_IN_FLIGHT);
    if (leavingError) return json({ status: 'error', reason: 'deletion lookup failed (transient)' }, 500);
    const leavingIds = new Set((leaving ?? []).map((r: { user_id: string | null }) => r.user_id).filter(Boolean));
    const audience = ((devices ?? []) as (DeviceRow & { customer_id: string | null })[])
      .filter((d) => !d.customer_id || !leavingIds.has(d.customer_id));

    const result = await sendToDevices(admin, audience, {
      en: { title: titleEn, body: bodyEn },
      ar: { title: titleAr, body: bodyAr },
    }, { type: 'promo' });
    // Who sent it and what it said (20261007120000). The broadcast has already
    // gone out, so the log write must never change the response: an admin told
    // it failed would send it again. See broadcastLog.ts for the fallback.
    const logged = await logBroadcast(
      (row) => admin.from('notification_log').insert(row),
      adminId,
      { titleEn, titleAr, bodyEn, bodyAr },
      result,
    );
    if (logged !== 'logged') {
      console.error(`push-dispatch: broadcast sent; log row ${logged}`);
    }
    return json({ status: 'ok', ...result }, 200);
  }

  // ---------------------------------------------------------------- pos_sync
  // Customer-facing POS confirmation-lifecycle push. The sync worker/reaper have
  // already enqueued a deduplicated notification_log row (kind='pos_sync',
  // unique(order_id,status), send_status='pending'); this action renders + sends
  // it. Caller: service role (internal) or an authenticated admin. AT-MOST-ONCE
  // under concurrency: a token-fenced atomic claim (pending -> processing) lets
  // exactly one dispatcher send; 'processing' is never reclaimed and terminal
  // rows are no-ops, so a status reaches a device at most once even if two
  // dispatchers race. Push is live, so this path now delivers in prod.
  if (body.action === 'pos_sync') {
    const fromService = isServiceRoleCall(req);
    let adminId: string | null = null;
    if (!fromService) {
      const who = await callingAdmin(req, admin);
      if (!who.ok) return json({ error: who.error, code: who.code }, who.status);
      adminId = who.userId;
    }

    const status = String(body.status ?? '') as PosSyncStatus;
    if (!(status in POS_SYNC_COPY)) return json({ error: 'unknown status' }, 400);
    const orderId = String(body.orderId ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      return json({ error: 'invalid orderId' }, 400);
    }

    // `status` is read for the cancelled skip below; it is a column orders has
    // always had, so this deploys independently of any migration.
    const { data: order } = await admin.from('orders')
      .select('id, customer_id, status').eq('id', orderId).maybeSingle();
    if (!order) return json({ error: 'order not found' }, 404);

    // A STALE "Order confirmed" is closed, not sent (F-X08-002). The claim below decides by
    // the order's CURRENT sync state and never looks at how old the event is, so
    // after the master flag had been off for a while every queued row would go out
    // as the flag came back. Read the event's age first; close it under the
    // 'pending' guard so a concurrent dispatcher that claimed it in between wins
    // and this write matches nothing. A row whose age cannot be read is not
    // treated as stale: failing open here keeps today's behaviour, and the column
    // is `not null default now()`.
    const { data: queued } = await admin.from('notification_log')
      .select('created_at')
      .eq('kind', 'pos_sync').eq('order_id', orderId).eq('status', status)
      .eq('send_status', 'pending')
      .maybeSingle();
    const queuedAt = queued?.created_at ? Date.parse(String(queued.created_at)) : NaN;
    if (status === 'pos_confirmed' && Number.isFinite(queuedAt) && Date.now() - queuedAt > POS_SYNC_MAX_AGE_MS) {
      await admin.from('notification_log')
        .update({ send_status: 'superseded', updated_at: new Date().toISOString() })
        .eq('kind', 'pos_sync').eq('order_id', orderId).eq('status', status)
        .eq('send_status', 'pending');
      return json({ status: 'superseded', reason: 'event too old to send' }, 200);
    }

    // FENCED CLAIM (Finding 3): an atomic RPC flips the deduped 'pending' event
    // row to 'processing' with a per-dispatch lease token. Exactly ONE concurrent
    // caller wins ('claimed'); a 'processing' row is NOT reclaimable by anyone
    // else ('in_progress'), and terminal rows ('sent'/'no_targets'/'failed') are
    // idempotent no-ops ('duplicate'). Every later write is fenced by this token,
    // so at most one dispatcher ever reaches sendToDevices for a given event.
    const claimToken = crypto.randomUUID();
    const { data: claim, error: claimError } = await admin.rpc('claim_pos_sync_notification', {
      p_order_id: orderId, p_status: status, p_claim_token: claimToken,
    });
    if (claimError) return json({ status: 'error', reason: 'claim failed (transient)' }, 500);
    const claimResult = String(claim ?? '');
    // The dispatcher is a pure CONSUMER: it never creates events. If no lifecycle
    // producer (record_lazywait_sync / reaper) enqueued this transition, there is
    // nothing to send. A 'superseded' event no longer matches the order state.
    if (claimResult === 'no_event') return json({ status: 'no_event', reason: 'no pending pos_sync event to dispatch' }, 200);
    if (claimResult === 'superseded') return json({ status: 'superseded', reason: 'event no longer matches order state' }, 200);
    if (claimResult === 'duplicate') return json({ status: 'duplicate', reason: 'already delivered' }, 200);
    if (claimResult === 'in_progress') return json({ status: 'in_progress', reason: 'another dispatcher owns this send' }, 200);
    if (claimResult !== 'claimed') return json({ status: 'error', reason: `unexpected claim result: ${claimResult}` }, 500);

    // A CANCELLED order is told nothing about the POS (OWNER_ACTIONS §57). The
    // claim's match (`pos_sync_status_matches`) reads the sync state only, so
    // without this an order cancelled after its POS deadline ran out was sent
    // "We could not send your order to the restaurant", and one cancelled
    // moments after it reached the POS could be sent "confirmed". Every status
    // in POS_SYNC_COPY is about a ticket the customer no longer has.
    //
    // The event is closed as 'superseded', the state the claim itself writes
    // for an event that no longer matches the order, fenced by this claim's
    // token. It must be TERMINAL: lazywait-sync drains 'pending' rows oldest
    // first, 20 a run, so a row left pending would be re-sent here every
    // minute and, with enough of them, hold back every newer message. If the
    // write fails the row stays 'processing', which is never reclaimed, so it
    // is never sent either.
    if (order.status === 'cancelled') {
      await admin.from('notification_log')
        .update({ send_status: 'superseded', updated_at: new Date().toISOString() })
        .eq('kind', 'pos_sync').eq('order_id', orderId).eq('status', status)
        .eq('send_status', 'processing').eq('claim_token', claimToken);
      return json({ status: 'superseded', reason: 'order cancelled; not sent' }, 200);
    }

    const { data: devices, error: devicesError } = await admin.from('push_devices')
      .select('id, expo_push_token, lang')
      .eq('customer_id', order.customer_id)
      .eq('is_active', true)
      .eq('order_updates_enabled', true);
    if (devicesError) {
      // PROVEN pre-send failure (nobody was targeted): release the claim back to
      // 'pending' so a later dispatch can safely retry — this cannot double-send.
      await admin.rpc('release_pos_sync_notification', {
        p_order_id: orderId, p_status: status, p_claim_token: claimToken,
      });
      return json({ status: 'error', send_status: 'pending', reason: 'device lookup failed (transient)' }, 500);
    }

    const targets = (devices ?? []) as DeviceRow[];
    if (targets.length === 0) {
      // Terminal: finalize as no_targets under our token (owner-fenced).
      await admin.rpc('finalize_pos_sync_notification', {
        p_order_id: orderId, p_status: status, p_claim_token: claimToken,
        p_send_status: 'no_targets', p_targeted: 0, p_sent: 0, p_failed: 0, p_deactivated: 0,
      });
      return json({ status: 'ok', send_status: 'no_targets', targeted: 0, sent: 0, failed: 0, deactivated: 0 }, 200);
    }

    // FINAL token-fenced pre-send re-validation, immediately adjacent to the send.
    // The order can transition between the claim above and this point (e.g. the
    // sync worker succeeds, moving 'failed' -> 'synced' after a 'pos_retrying' was
    // claimed). The copy (POS_SYNC_COPY[status], a constant) and the device list
    // are ALREADY prepared, and NOTHING async happens between this check and the
    // send. A DB transaction cannot be held across the external Expo call, so the
    // only residual gap is the single synchronous step between this RPC committing
    // and fetch() starting — no awaited work sits in it. Only 'ready_to_send'
    // proceeds; a superseded event was atomically marked terminal by the RPC.
    const { data: preSend, error: preErr } = await admin.rpc('validate_pos_sync_notification_before_send', {
      p_order_id: orderId, p_status: status, p_claim_token: claimToken,
    });
    if (preErr) {
      // Transient validation failure BEFORE any send: release the claim back to
      // 'pending' (owner-fenced) so a later dispatch can safely retry — nothing
      // was delivered, so this cannot double-send. If the RPC actually committed
      // (e.g. a 'superseded' mark) and only the reply was lost, the release
      // matches zero rows and is a harmless no-op. Without this the 'processing'
      // row would strand (no notification_log reaper; the unique index blocks a
      // fresh 'pending' re-enqueue), silently losing a deliverable notification.
      await admin.rpc('release_pos_sync_notification', {
        p_order_id: orderId, p_status: status, p_claim_token: claimToken,
      });
      return json({ status: 'error', send_status: 'pending', reason: 'pre-send validation failed (transient)' }, 500);
    }
    const preResult = String(preSend ?? '');
    if (preResult === 'superseded') {
      return json({ status: 'superseded', reason: 'order state changed before send; not sent' }, 200);
    }
    if (preResult !== 'ready_to_send') {
      // 'lost_claim' / 'not_found' / anything unexpected -> we no longer own the
      // send (or the event is gone). Never send, never touch a foreign claim.
      return json({ status: 'no_send', reason: `pre-send validation: ${preResult}` }, 200);
    }

    const result = await sendToDevices(admin, targets, POS_SYNC_COPY[status], { type: 'order', orderId });
    // The requests have LEFT for at least some devices. Whether or not any ticket
    // succeeded, this is a post-send result and must be TERMINAL — never
    // auto-resent (an ambiguous post-send state could otherwise double-deliver).
    // 'sent' when any delivered, else 'failed' (terminal, NOT reclaimable).
    const sendStatus = result.sent > 0 ? 'sent' : 'failed';
    await admin.rpc('finalize_pos_sync_notification', {
      p_order_id: orderId, p_status: status, p_claim_token: claimToken,
      p_send_status: sendStatus,
      p_targeted: result.targeted, p_sent: result.sent, p_failed: result.failed, p_deactivated: result.deactivated,
    });
    return json({ status: 'ok', send_status: sendStatus, ...result }, 200);
  }

  return json({ error: 'unknown action' }, 400);
});
