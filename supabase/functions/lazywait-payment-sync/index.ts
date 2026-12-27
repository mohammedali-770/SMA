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

/**
 * lazywait-payment-sync — a cash order that staff marked paid in Lazywait is
 * marked paid here, and the customer is told (docs/LAZYWAIT.md, "Payments taken
 * at the till").
 *
 * ONE WAY, Lazywait to app. One GET per order that is due, at most five a run.
 * Nothing is ever written to Lazywait.
 *
 * ONLY A CLEAR "PAID" CHANGES ANYTHING: a good answer, for the very order that
 * was asked about, with `is_paid` exactly true and a status that is not
 * cancelled, void or refunded. Anything else means "unknown" and the order is
 * looked up again later. Which orders may be recorded at all is the database's
 * rule (record_pos_payment): never an online order.
 *
 * verify_jwt = false (config.toml): the caller is Postgres
 * (run_pos_payment_sync_if_due), gated by the same shared secret as
 * lazywait-sync, compared in constant time, failing CLOSED.
 */
const TIMEOUT_MS = 20_000;
const BATCH = 5;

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

  const summary = { status: 'ok', checked: due.length, paid: 0, notified: 0, failed: 0 };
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
      if (!isPaid(answer.data, row.lazywait_ref)) return;

      const { data: result, error: recordError } = await admin.rpc('record_pos_payment', {
        p_order_id: row.order_id,
      });
      if (recordError) {
        console.error(`lazywait-payment-sync: record failed ${recordError.code ?? 'unknown'}`);
        summary.failed += 1;
        return;
      }
      const outcome = result as { recorded?: boolean; notify?: boolean } | null;
      if (outcome?.recorded !== true) return;
      summary.paid += 1;
      if (outcome.notify === true && (await tellCustomer(row.order_id))) summary.notified += 1;
    }),
  );

  console.log(`lazywait-payment-sync ${JSON.stringify(summary)}`);
  return json(summary, 200);
});

function isPaid(data: unknown, ref: string): boolean {
  // Documented as a bare object; a `data` wrapper is what other endpoints send.
  const body = (data ?? {}) as Record<string, unknown>;
  const order = (body.data ?? body) as Record<string, unknown>;
  return (
    order.is_paid === true &&
    order.order_ref === ref &&
    !/cancel|void|refund/i.test(String(order.order_status_id ?? ''))
  );
}

/** Best effort: the payment is already recorded, and a lost push must not undo it. */
async function tellCustomer(orderId: string): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = secretKey();
  if (!url || !key) return false;
  try {
    const res = await fetch(internalFunctionUrl(url, 'push-dispatch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...serviceCallHeaders(key) },
      body: JSON.stringify({ action: 'order_status', orderId, status: 'payment_received' }),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = (await res.json().catch(() => null)) as { send_status?: string } | null;
    return res.ok && answer?.send_status === 'sent';
  } catch {
    console.error('lazywait-payment-sync: the payment message was not sent');
    return false;
  }
}

/** Nothing was changed. 502 so the failure shows in the function's own logs. */
function stopped(reason: string): Response {
  console.error(`lazywait-payment-sync stopped, nothing changed: ${reason}`);
  return json({ status: 'stopped', reason }, 502);
}
