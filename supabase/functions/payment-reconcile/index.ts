import { corsHeaders, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import { resolveMoyasarConfig, timingSafeEqual } from '../_shared/moyasar.ts';
import {
  retrieveMoyasarInvoice,
  stampPaymentRef,
  verifyMoyasarAttempt,
  type MoyasarAttempt,
} from '../_shared/moyasarVerify.ts';
import {
  RECONCILE_RUN_BUDGET_MS,
  attemptAgeMs,
  decideReconcile,
  emptyCounts,
  parseReconcileBody,
  runSummaryLine,
  type ReconcileAction,
} from '../_shared/paymentReconcile.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';

/**
 * payment-reconcile — the sweep for a captured Moyasar payment nobody confirmed
 * (audit F-X09-001 and H03; docs/PAYMENTS.md section 12).
 *
 * Confirming a payment needs an outside trigger: Moyasar's webhook, the app
 * calling payment-verify, or an administrator's Re-verify. If none of them lands,
 * the attempt stays 'initiated', reads like an abandoned checkout, and, since
 * 20261201120000, holds its cart's checkout key. This function asks Moyasar about
 * such attempts and hands each one to the EXISTING confirmation path.
 *
 * IT ADDS NO CONFIRMATION RULE. A payment inside the window is confirmed by
 * verifyMoyasarAttempt, the call payment-verify and the console's Re-verify
 * make: the same binding checks, the same TEST-mode guard, the same idempotent
 * finalize. Nothing here refunds anything, creates an invoice or touches an order
 * directly.
 *
 * WHAT IT WILL NOT DO, ON PURPOSE. It never confirms a payment on an attempt
 * older than RECONCILE_CONFIRM_WINDOW_MS (paymentReconcile.ts): that would put a
 * paid order on the kitchen's ticket for a customer who gave up hours ago. Such a
 * payment is FLAGGED: the existing 'finalize_failed' / 'confirm_failed' log row
 * that watchdog rule R17 and the console's "Paid, but no confirmed order" list
 * already read, and the payment id is stamped on the attempt. An administrator
 * then chooses Re-verify or a refund.
 *
 * DRY RUN IS THE DEFAULT. A body without `dry_run: false` reads and reports and
 * writes nothing at all (the claim does not even touch the attempts). The pg_cron
 * driver sends `dry_run: false` explicitly.
 *
 * verify_jwt = false (config.toml): the caller is a scheduler, gated by a shared
 * secret in the payment settings row (`reconcile_trigger_secret`), compared in
 * constant time, failing CLOSED. Same contract as payment-refund.
 */

type Claimed = MoyasarAttempt & { created_at: string };

interface Item {
  attempt: string;
  stamped: boolean;
  age_minutes: number | null;
  action: ReconcileAction | 'skipped';
  outcome?: string;
  note?: string;
}

/** The log row watchdog rule R17 reads: money taken, no confirmed order. */
async function logUnconfirmed(admin: SupabaseClient, rec: Claimed, paymentId: string): Promise<boolean> {
  const { error } = await admin.from('integration_sync_logs').insert({
    provider: 'moyasar',
    order_id: rec.checkout_session_id ? null : (rec.order_id ?? null),
    direction: 'webhook',
    status: 'failed',
    request: {
      payment_id: paymentId.slice(0, 64),
      ...(rec.checkout_session_id ? { session: String(rec.checkout_session_id).slice(0, 64) } : {}),
    },
    error: rec.checkout_session_id ? 'finalize_failed' : 'confirm_failed',
  });
  return !error;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();
  const cfg = await getProviderConfig(admin, 'payment');
  if (!cfg || !cfg.enabled) {
    return json({ status: 'disabled', reason: 'payment provider not configured' }, 200);
  }
  if ((cfg.providerName ?? '').toLowerCase() !== 'moyasar') {
    return json({ status: 'ignored', reason: `provider is '${cfg.providerName}'` }, 200);
  }

  // Shared-secret gate: REQUIRED and constant-time, so a misconfigured row stops
  // the run instead of letting an unauthenticated caller trigger confirmations.
  const triggerSecret = String((cfg.secretConfig as Record<string, unknown>).reconcile_trigger_secret ?? '');
  if (!triggerSecret) return json({ error: 'reconcile trigger secret not configured' }, 503);
  if (!timingSafeEqual(req.headers.get('x-reconcile-secret') ?? '', triggerSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  let raw: unknown = null;
  try {
    raw = await req.json();
  } catch {
    /* no body: the defaults apply, and the default is a dry run */
  }
  const { dryRun, limit } = parseReconcileBody(raw);

  // Only attempts opened in the gateway's CURRENT mode. A TEST attempt on a live
  // gateway is the confirmation guard's business, not this sweep's.
  const gatewayMode: 'test' | 'live' =
    String(cfg.publicConfig.mode ?? 'test').toLowerCase() === 'live' ? 'live' : 'test';

  const { data: claimed, error: claimErr } = await admin.rpc('claim_payment_reconcile_batch', {
    p_limit: limit,
    p_mode: gatewayMode,
    p_dry_run: dryRun,
  });
  if (claimErr) {
    console.error('claim_payment_reconcile_batch failed', String(claimErr.message ?? '').slice(0, 200));
    return json({ status: 'error', reason: 'claim_failed' }, 503);
  }
  const rows = (Array.isArray(claimed) ? claimed : []) as Claimed[];

  const counts = emptyCounts();
  counts.claimed = rows.length;
  const items: Item[] = [];
  const startedAt = Date.now();

  for (const rec of rows) {
    const nowMs = Date.now();
    const ageMs = attemptAgeMs(rec.created_at, nowMs);
    const item: Item = {
      attempt: String(rec.id).slice(0, 8),
      stamped: !!rec.provider_ref,
      age_minutes: ageMs == null ? null : Math.floor(ageMs / 60_000),
      action: 'skipped',
    };
    items.push(item);

    if (nowMs - startedAt > RECONCILE_RUN_BUDGET_MS) {
      counts.skipped++;
      item.note = 'run_budget';
      continue;
    }

    // The secret key is chosen by the ATTEMPT's stored mode, as payment-verify
    // does, and only on a configuration that resolves cleanly.
    const resolved = resolveMoyasarConfig(
      cfg.enabled,
      cfg.providerName,
      cfg.publicConfig,
      cfg.secretConfig,
      (rec.mode as 'test' | 'live') ?? undefined,
    );
    const secretKey = resolved.ok ? resolved.secretKey : '';
    if (!secretKey || !rec.provider_checkout_ref) {
      counts.skipped++;
      item.note = secretKey ? 'no_invoice' : 'key_unavailable';
      continue;
    }

    const retrieved = await retrieveMoyasarInvoice(secretKey, String(rec.provider_checkout_ref));
    const decision = decideReconcile({
      invoice: retrieved.ok ? retrieved.body : null,
      attemptProviderRef: rec.provider_ref,
      ageMs,
    });
    item.action = decision.action;
    counts[decision.action]++;
    if (dryRun) continue;

    if (decision.action === 'confirm' || decision.action === 'close') {
      const result = await verifyMoyasarAttempt(admin, rec, secretKey);
      item.outcome = result.outcome;
      if (result.reason) item.note = result.reason;
    } else if (decision.action === 'flag_late' && decision.paymentId) {
      // Log FIRST: a log row without a stamp is harmless (watchdog rule R17 keeps
      // one incident per payment), a stamp without a log row would be invisible.
      const logged = await logUnconfirmed(admin, rec, decision.paymentId);
      item.note = logged ? 'flagged' : 'log_failed';
      if (logged && !rec.provider_ref) await stampPaymentRef(admin, rec.id, decision.paymentId);
    }
  }

  console.log(runSummaryLine(dryRun, counts));
  return json({ status: 'ok', dry_run: dryRun, counts, items }, 200);
});
