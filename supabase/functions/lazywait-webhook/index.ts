import { corsHeaders, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import { verifyWebhookSignature } from '../_shared/lazywait.ts';
import { syncLogOutcome } from '../_shared/syncLog.ts';

/**
 * lazywait-webhook — inbound receiver for Lazywait POS callbacks.
 *
 * Auth = HMAC-SHA256 (hex) of the body with the webhook secret, sent in
 * X-LazyWait-Signature; the event name is in X-LazyWait-Event. A forged callback
 * (bad signature) is rejected 401 and never touches an order. For UNKNOWN events
 * we still verify the signature, log safely, and return 200 (never throw).
 *
 * An event this file does not name updates only `lazywait_status` (the POS status
 * string) on the mapped order. The customer-facing status is never set here:
 * lazywait-payment-sync moves it from what Lazywait's own order says.
 *
 * SNOOZE EVENTS (2026-12-27) only ask for a snooze check
 * (request_lazywait_snooze_sync). Nothing in the payload is trusted or used: the
 * check reads Lazywait's own menu, so a missing, repeated or reordered event
 * cannot close or reopen the wrong size. A failed request answers 500, because a
 * retry is harmless here and the timer is the fallback (docs/LAZYWAIT.md).
 *
 * ORDER EVENTS (order.paid 2026-12-27; order.updated, order.completed and the
 * drivers' app's driver.order.accepted and driver.order.delivered 2026-12-28) only ask for a check of that order (request_pos_payment_check). The
 * payload supplies the order reference and nothing else: its status and payment
 * are read back from Lazywait with our own key, so a replayed or late event cannot
 * move an order. They arrive for every order of every branch and channel, so one
 * that is not a waiting order of ours is accepted and leaves no log row.
 *
 * THREE SECRETS: each webhook created in Lazywait has its own, and the snooze,
 * Orders and Driver App modules each have one. A signature made with any of them
 * is accepted.
 *
 * verify_jwt = false (config.toml): the caller is Lazywait, authenticated by the
 * signature, not a Supabase user JWT.
 *
 * TWO FAILURE MODES WERE FIXED HERE ON 2026-09-02, both of the same kind — a
 * result that was never looked at.
 *
 * 1. An unconfigured webhook secret returned 200 `{status:'ignored'}`. A 200 is
 *    an acknowledgement: it tells Lazywait the delivery succeeded, so it never
 *    retries, and a misconfiguration silently discards real POS events forever.
 *    It now returns 503, which is what `whatsapp-webhook` already did for the
 *    identical condition — two functions, one rule.
 * 2. The `orders` update was fired with `.then(() => {}, () => {})`, discarding
 *    its result, and the log row that followed hardcoded `status: 'success'`.
 *    A dropped status change left behind a row asserting it had landed. The
 *    outcome now comes from `syncLogOutcome`, and a failed log insert is at
 *    least printed rather than swallowed in silence.
 *
 * What deliberately did NOT change: an unmatched `order_ref` is still a 200, and
 * an authenticated request is still never failed back to the POS after the
 * signature check. Lazywait retrying a callback we simply have no local order for
 * would achieve nothing.
 */
const SNOOZE_EVENTS = new Set([
  'product.snoozed',
  'product.unsnoozed',
  'category.snoozed',
  'category.unsnoozed',
]);
const ORDER_CHECK_EVENTS = new Set([
  // Matters only while an order of ours waits for a lost answer (LAZYWAIT.md).
  'order.created',
  'order.paid',
  'order.updated',
  'order.completed',
  // The driver ACCEPTING is not the food leaving, so it moves nothing by itself.
  'driver.order.accepted',
  'driver.order.delivered',
]);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();
  const cfg = await getProviderConfig(admin, 'lazywait');
  const secrets = ['webhook_secret', 'webhook_secret_orders', 'webhook_secret_driver']
    .map((key) => String(cfg?.secretConfig[key] ?? ''))
    .filter((value) => value !== '');
  const rawBody = await req.text();
  const signature = req.headers.get('x-lazywait-signature');
  const event = req.headers.get('x-lazywait-event') ?? 'unknown';

  if (secrets.length === 0) {
    // Can't verify without the secret — do not trust the payload, and do NOT
    // acknowledge it either. 503 keeps the event in Lazywait's retry queue so a
    // fixed configuration recovers it; the old 200 threw it away.
    return json({ error: 'webhook not configured' }, 503);
  }

  // Verify against the raw body AND the re-serialized JSON (proxy whitespace).
  const candidates = [rawBody];
  try { candidates.push(JSON.stringify(JSON.parse(rawBody))); } catch { /* not JSON */ }
  let valid = false;
  for (const secret of secrets) {
    if (await verifyWebhookSignature(candidates, signature, secret)) { valid = true; break; }
  }
  if (!valid) {
    // Lengths only, so a wrong secret can be told from an unexpected format.
    console.warn(`lazywait-webhook: refused, signature length ${signature?.length ?? 0} (64 expected)`);
    return json({ error: 'invalid signature' }, 401);
  }

  if (SNOOZE_EVENTS.has(event)) {
    const { data: started, error: requestError } = await admin.rpc('request_lazywait_snooze_sync');
    const snoozeOutcome = syncLogOutcome(requestError);
    const { error: snoozeLogError } = await admin.from('integration_sync_logs').insert({
      provider: 'lazywait',
      direction: 'webhook',
      status: snoozeOutcome.status,
      request: { event, check_started: started === true },
      error: snoozeOutcome.error,
    });
    if (snoozeLogError) {
      console.error('lazywait-webhook: integration_sync_logs insert failed', syncLogOutcome(snoozeLogError).error);
    }
    if (requestError) return json({ error: 'snooze check not requested' }, 500);
    return json({ status: 'accepted', event }, 200);
  }

  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(rawBody) as Record<string, unknown>; } catch { payload = {}; }

  if (ORDER_CHECK_EVENTS.has(event)) {
    const ref = eventOrderRef(payload);
    if (!ref) {
      // Lazywait does not document these events' shape. Names only, never values.
      console.warn(`lazywait-webhook: ${event} without an order_ref, keys: ${keyNames(payload)}`);
      return json({ status: 'accepted', event, matched: false }, 200);
    }
    const { data: matched, error: requestError } = await admin.rpc('request_pos_payment_check', { p_ref: ref });
    if (requestError) {
      console.error('lazywait-webhook: order check not requested', syncLogOutcome(requestError).error);
      return json({ error: 'order check not requested' }, 500);
    }
    return json({ status: 'accepted', event, matched: matched === true }, 200);
  }

  const order = ((payload.order ?? payload) as Record<string, unknown>);
  const orderRef = order.order_ref != null ? String(order.order_ref) : null;
  const posStatus = order.order_status_id != null ? String(order.order_status_id) : null;

  // Map back to the local order (only if we recognize the ref) and record the
  // POS status. Never fail the webhook if the order isn't found locally.
  let localOrderId: string | null = null;
  let writeError: { message?: string | null; code?: string | null } | null = null;
  if (orderRef) {
    const { data: local, error: lookupError } = await admin
      .from('orders').select('id').eq('lazywait_ref', orderRef).maybeSingle();
    localOrderId = (local as { id?: string } | null)?.id ?? null;
    // A lookup that ERRORED is not the same as a ref we do not recognise: the
    // first leaves us unable to say whether the order exists, the second is a
    // normal outcome. Only the first is a failure worth recording.
    if (lookupError) writeError = lookupError;
    if (localOrderId && posStatus) {
      const { error: updateError } = await admin
        .from('orders').update({ lazywait_status: posStatus, updated_at: new Date().toISOString() })
        .eq('id', localOrderId);
      if (updateError) writeError = updateError;
    }
  }

  // Log safely — store only the event + refs/status, never the full customer payload.
  const outcome = syncLogOutcome(writeError);
  const { error: logError } = await admin.from('integration_sync_logs').insert({
    provider: 'lazywait',
    order_id: localOrderId,
    direction: 'webhook',
    status: outcome.status,
    request: { event, order_ref: orderRef, pos_status: posStatus, matched_local: !!localOrderId },
    error: outcome.error,
  });
  // The log is best-effort — losing it must not fail an authenticated callback —
  // but "best-effort" is not "unobservable". If this insert is failing, every
  // row in the table is a survivor of a filter nobody can see.
  if (logError) {
    console.error('lazywait-webhook: integration_sync_logs insert failed', syncLogOutcome(logError).error);
  }

  // Known events get status handling above; unknown events are accepted safely.
  return json({ status: 'accepted', event, matched: !!localOrderId }, 200);
});

/** Key names on top and one level down, for the log. Never a value. */
function keyNames(payload: Record<string, unknown>): string {
  return Object.entries(payload)
    .map(([key, value]) =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? `${key}{${Object.keys(value).join(',')}}`
        : key,
    )
    .join(',');
}

/** The reference, wherever the event puts it: on top, or under order / data. */
function eventOrderRef(payload: unknown): string | null {
  const at = (value: unknown, key: string): unknown =>
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
  const data = at(payload, 'data');
  for (const holder of [payload, at(payload, 'order'), data, at(data, 'order')]) {
    const ref = at(holder, 'order_ref');
    if (typeof ref === 'string' && ref.trim() !== '') return ref;
  }
  return null;
}
