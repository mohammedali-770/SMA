import { corsHeaders, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import {
  lazywaitFetch,
  resolveLazywaitBaseUrl,
  timingSafeEqual,
  type LazywaitConfig,
} from '../_shared/lazywait.ts';
import { readLazywaitSnoozes } from '../_shared/lazywaitSnooze.ts';

/**
 * lazywait-snooze-sync — a size snoozed in Lazywait stops selling in the app at
 * that branch, and comes back when the snooze ends (docs/LAZYWAIT.md, "Snoozed
 * items").
 *
 * ONE WAY, Lazywait to app: two GETs, then one RPC (apply_lazywait_snoozes).
 * Nothing is ever written to Lazywait.
 *
 * IT CHANGES NOTHING UNLESS BOTH ANSWERS ARE GOOD. A failed, empty or
 * unrecognised answer means "unknown": treating it as "nothing is snoozed" would
 * put sold-out food back on sale, so the run stops before the RPC. A closure made
 * earlier still ends by itself, because every one carries its end time and
 * branch_availability_sweep reopens it.
 *
 * verify_jwt = false (config.toml): the caller is pg_cron
 * (invoke_lazywait_snooze_sync), gated by the same shared secret as
 * lazywait-sync, compared in constant time, failing CLOSED.
 */
const TIMEOUT_MS = 20_000;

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

  const get = (path: string) => lazywaitFetch<unknown>(lw, { method: 'GET', path, timeoutMs: TIMEOUT_MS });
  const [items, categories] = await Promise.all([
    get('/menu/products/items'),
    get('/menu/products/categories'),
  ]);
  // The status only: a POS error message is free text and stays out of the log.
  if (!items.ok) return stopped(`items_http_${items.status}`);
  if (!categories.ok) return stopped(`categories_http_${categories.status}`);

  const reading = readLazywaitSnoozes(items.data, categories.data, Date.now());
  if (!reading.ok) return stopped(reading.reason);

  const { data, error } = await admin.rpc('apply_lazywait_snoozes', {
    p_closures: reading.closures,
    p_seen_prices: reading.prices,
  });
  if (error) return stopped(`apply_failed_${error.code ?? 'unknown'}`);

  const summary = { status: 'ok', untimed: reading.untimed, ...(data as Record<string, unknown>) };
  console.log(`lazywait-snooze-sync ${JSON.stringify(summary)}`);
  return json(summary, 200);
});

/** Nothing was changed. 502 so the failure shows in the function's own logs. */
function stopped(reason: string): Response {
  console.error(`lazywait-snooze-sync stopped, nothing changed: ${reason}`);
  return json({ status: 'stopped', reason }, 502);
}
