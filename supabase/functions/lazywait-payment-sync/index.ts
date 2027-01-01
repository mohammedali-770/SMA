import { corsHeaders, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import { secretKey, serviceCallHeaders } from '../_shared/apiKeys.ts';
import { internalFunctionUrl } from '../_shared/functionRegion.ts';
import {
  lazywaitFetch,
  resolveLazywaitBaseUrl,
  timingSafeEqual,
  type LazywaitConfig,
} from '../_shared/lazywait.ts';
import { linkFacts } from '../_shared/lazywaitLink.ts';

/**
 * lazywait-payment-sync — what the branch and the driver do in Lazywait shows in
 * the app, and the customer is told (docs/LAZYWAIT.md, "Payments taken at the
 * till" and "Order status from Lazywait").
 *
 * ONE WAY, Lazywait to app. One GET per order that is due, at most fifteen a run
 * (the key's limit is 60 requests a minute). Nothing is ever written to Lazywait.
 *
 * ONLY AN ANSWER FOR THE VERY ORDER ASKED ABOUT COUNTS, and paid means `is_paid`
 * exactly true on an order that is not cancelled, void or refunded. What an answer
 * changes, and which single message follows, is the database's rule
 * (record_pos_order_state): forward steps only, never a payment on an online order.
 *
 * It also looks for an order of ours whose Create Order answer was lost: at most
 * eight references a run, noted from Lazywait's own events, compared and linked by
 * the database (record_pos_link_check). An order is never sent from here.
 *
 * The name dates from 2026-12-27, when it read payments only. The cron job and the
 * claim carry it too, so it was kept.
 *
 * verify_jwt = false (config.toml): the caller is Postgres
 * (run_pos_payment_sync_if_due), gated by the same shared secret as
 * lazywait-sync, compared in constant time, failing CLOSED.
 */
const TIMEOUT_MS = 20_000;
const BATCH = 15;
const LINK_BATCH = 8;

type Unread = { order_id: string; ref: string; lazywait_branch_id: string };
type Due = { order_id: string; lazywait_ref: string; lazywait_branch_id: string };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();
  const cfg = await getProviderConfig(admin, 'lazywait');
  const triggerSecret = String(cfg?.secretConfig.sync_trigger_secret ?? '');
  if (!cfg || !triggerSecret.trim()) {
    return json({ error: 'sync trigger secret not configured' }, 503);
  }
  if (!timingSafeEqual(req.headers.get('x-sync-secret') ?? '', triggerSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }
  if (!cfg.enabled) return json({ status: 'disabled' }, 200);

  const base = resolveLazywaitBaseUrl(cfg.publicConfig.base_url);
  if (!base.ok) return stopped(base.reason);
  const lw: LazywaitConfig = {
    baseUrl: base.baseUrl,
    clientId: String(cfg.publicConfig.client_id ?? ''),
    apiToken: String(cfg.secretConfig.api_token ?? ''),
  };
  if (!lw.clientId || !lw.apiToken) return stopped('config_incomplete');

  const { data, error } = await admin.rpc('claim_pos_payment_checks', { p_limit: BATCH });
  if (error) return stopped(`claim_failed_${error.code ?? 'unknown'}`);
  const due = (data ?? []) as Due[];

  const summary = { status: 'ok', checked: due.length, paid: 0, moved: 0, notified: 0, failed: 0 };
  await Promise.all(
    due.map(async (row) => {
      const answer = await lazywaitFetch<unknown>(lw, {
        method: 'GET',
        path: '/pos/order',
        query: { branch_id: row.lazywait_branch_id, order_ref: row.lazywait_ref },
        timeoutMs: TIMEOUT_MS,
      });
      if (!answer.ok) {
        // The status only: a POS error message is free text and stays out of the log.
        console.error(`lazywait-payment-sync: order lookup answered ${answer.status}`);
        summary.failed += 1;
        return;
      }
      const order = readOrder(answer.data, row.lazywait_ref);
      if (!order) return;

      const { data: result, error: recordError } = await admin.rpc('record_pos_order_state', {
        p_order_id: row.order_id,
        p_pos_status: order.status,
        p_paid: order.paid,
      });
      if (recordError) {
        console.error(`lazywait-payment-sync: record failed ${recordError.code ?? 'unknown'}`);
        summary.failed += 1;
        return;
      }
      const outcome = result as { paid?: boolean; status?: string; notify?: string } | null;
      if (outcome?.paid === true) summary.paid += 1;
      if (outcome?.status) summary.moved += 1;
      if (outcome?.notify && (await tellCustomer(row.order_id, outcome.notify))) summary.notified += 1;
    }),
  );

  const linked = await linkLostOrders(admin, lw);

  console.log(`lazywait-payment-sync ${JSON.stringify({ ...summary, linked })}`);
  return json({ ...summary, linked }, 200);
});

/** Best effort: whatever fails here is tried again, and staff keep their warning. */
async function linkLostOrders(admin: ReturnType<typeof adminClient>, lw: LazywaitConfig): Promise<number> {
  const { data, error } = await admin.rpc('claim_pos_link_checks', { p_limit: LINK_BATCH });
  if (error) {
    console.error(`lazywait-payment-sync: link claim failed ${error.code ?? 'unknown'}`);
    return 0;
  }
  let linked = 0;
  await Promise.all(
    ((data ?? []) as Unread[]).map(async (row) => {
      const answer = await lazywaitFetch<unknown>(lw, {
        method: 'GET',
        path: '/pos/order',
        query: { branch_id: row.lazywait_branch_id, order_ref: row.ref },
        timeoutMs: TIMEOUT_MS,
      });
      // Not found under this branch, most often: it belongs to another one.
      const facts = answer.ok ? linkFacts(answer.data, row.ref) : null;
      if (!facts) return;
      const { data: result, error: recordError } = await admin.rpc('record_pos_link_check', {
        p_order_id: row.order_id,
        p_ref: row.ref,
        p_facts: facts,
      });
      if (recordError) {
        console.error(`lazywait-payment-sync: link check failed ${recordError.code ?? 'unknown'}`);
      } else if (result === 'linked') linked += 1;
    }),
  );
  return linked;
}

/** The status word and the payment, or null when this is not the order asked about. */
function readOrder(data: unknown, ref: string): { status: string | null; paid: boolean } | null {
  // Documented as a bare object; a `data` wrapper is what other endpoints send.
  const body = (data ?? {}) as Record<string, unknown>;
  const order = (body.data ?? body) as Record<string, unknown>;
  if (order.order_ref !== ref) return null;
  const status = typeof order.order_status_id === 'string' ? order.order_status_id.slice(0, 40) : null;
  return { status, paid: order.is_paid === true && !/cancel|void|refund/i.test(status ?? '') };
}

/** Best effort: the step is already recorded, and a lost push must not undo it. */
async function tellCustomer(orderId: string, status: string): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = secretKey();
  if (!url || !key) return false;
  try {
    const res = await fetch(internalFunctionUrl(url, 'push-dispatch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...serviceCallHeaders(key) },
      body: JSON.stringify({ action: 'order_status', orderId, status }),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = (await res.json().catch(() => null)) as { send_status?: string } | null;
    return res.ok && answer?.send_status === 'sent';
  } catch {
    console.error('lazywait-payment-sync: the message was not sent');
    return false;
  }
}

/** Nothing was changed. 502 so the failure shows in the function's own logs. */
function stopped(reason: string): Response {
  console.error(`lazywait-payment-sync stopped, nothing changed: ${reason}`);
  return json({ status: 'stopped', reason }, 502);
}
