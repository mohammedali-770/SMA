import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A source-shape tripwire for payment-reconcile (audit H03), the same idiom as
 * paymentWiring.test.ts. The behaviour is driven end to end in
 * paymentReconcileSweep.test.ts; what only a structural check can pin is the
 * SHAPE that makes the sweep safe to run unattended against real money.
 *
 * The properties, each one a way a later edit could turn a safety net into a
 * hazard without any behavioural test noticing:
 *   - it can only READ from Moyasar and WRITE through the existing confirmation
 *     path: no refund, no invoice create or cancel, no direct order or
 *     finalize call of its own;
 *   - it stays behind its own secret, constant-time, failing closed;
 *   - a body that does not say dry_run:false is a dry run;
 *   - the migration creates its cron job INACTIVE and its functions closed to
 *     every client role.
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

/** The same source with comments removed, so an explanation cannot satisfy an assertion. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');
}

const handler = code(read('../payment-reconcile/index.ts'));
const decisions = code(read('./paymentReconcile.ts'));
const migration = read('../../migrations/20261202120000_payment_reconcile_sweep.sql')
  .split('\n')
  .filter((l) => !/^\s*--/.test(l))
  .join('\n');
const config = read('../../config.toml');

describe('payment-reconcile can only read from Moyasar and confirm through the existing path', () => {
  it('imports no refund code and no invoice-writing helper', () => {
    expect(handler).not.toMatch(/moyasarRefund/);
    expect(handler).not.toMatch(/cancelMoyasarInvoice/);
    expect(handler).not.toMatch(/moyasarRefundUrl|buildMoyasarRefundBody/);
    expect(handler).not.toMatch(/\/refund/);
  });

  it('never calls the order or session RPCs itself: confirmation is verifyMoyasarAttempt', () => {
    expect(handler).not.toMatch(/finalize_checkout_session/);
    expect(handler).not.toMatch(/confirm_order_payment/);
    expect(handler).not.toMatch(/finalize_order_refund|claim_order_refund/);
    expect(handler).toMatch(/verifyMoyasarAttempt\(admin, rec, secretKey\)/);
  });

  it('reads the invoice with the existing GET helper and makes no raw fetch of its own', () => {
    expect(handler).toMatch(/retrieveMoyasarInvoice\(/);
    expect(handler).not.toMatch(/\bfetch\(/);
    expect(handler).not.toMatch(/moyasarFetch/);
  });

  it('writes only through verifyMoyasarAttempt, the stamp, and one sync-log row', () => {
    const writes = [...handler.matchAll(/\.(update|insert|upsert|delete)\(/g)].map((m) => m[1]);
    expect(writes).toEqual(['insert']); // the sync-log row, nothing else
    expect(handler).toMatch(/from\('integration_sync_logs'\)\.insert/);
    expect(handler).toMatch(/stampPaymentRef\(admin, rec\.id, decision\.paymentId\)/);
  });

  it('writes the log row BEFORE it stamps, so a stamp is never invisible', () => {
    const log = handler.indexOf('logUnconfirmed(admin, rec, decision.paymentId)');
    const stamp = handler.indexOf('stampPaymentRef(admin, rec.id');
    expect(log).toBeGreaterThan(0);
    expect(stamp).toBeGreaterThan(log);
  });

  it('writes the exact rows watchdog rule R17 and the console card already read', () => {
    expect(handler).toMatch(/error: rec\.checkout_session_id \? 'finalize_failed' : 'confirm_failed'/);
    expect(handler).toMatch(/payment_id: paymentId\.slice\(0, 64\)/);
    expect(handler).toMatch(/provider: 'moyasar'/);
    expect(handler).toMatch(/status: 'failed'/);
  });

  it('only a settled payment inside the window reaches confirmation; a late one is flagged', () => {
    expect(decisions).toMatch(/inside \? 'confirm' : 'flag_late'/);
    expect(decisions).toMatch(/input\.ageMs != null && input\.ageMs <= window/);
    expect(handler).toMatch(/decision\.action === 'confirm' \|\| decision\.action === 'close'/);
    expect(handler).toMatch(/decision\.action === 'flag_late'/);
  });
});

describe('payment-reconcile is behind its own secret and fails closed', () => {
  it('requires reconcile_trigger_secret, compares it in constant time, and checks it before reading anything', () => {
    expect(handler).toMatch(/reconcile_trigger_secret/);
    expect(handler).toMatch(/timingSafeEqual\(req\.headers\.get\('x-reconcile-secret'\)/);
    expect(handler).not.toMatch(/refund_trigger_secret/);
    const secret = handler.indexOf('timingSafeEqual(');
    const claim = handler.indexOf("rpc('claim_payment_reconcile_batch'");
    expect(secret).toBeGreaterThan(0);
    expect(claim).toBeGreaterThan(secret);
  });

  it('answers 503 for no configured secret and 401 for a wrong one', () => {
    expect(handler).toMatch(/reconcile trigger secret not configured'\s*\}, 503\)/);
    expect(handler).toMatch(/unauthorized'\s*\}, 401\)/);
  });

  it('is Moyasar-only and refuses a disabled row', () => {
    expect(handler).toMatch(/!== 'moyasar'/);
    expect(handler).toMatch(/!cfg \|\| !cfg\.enabled/);
  });

  it("resolves the key by the attempt's own mode, on a configuration that resolves cleanly", () => {
    expect(handler).toMatch(/\(rec\.mode as 'test' \| 'live'\) \?\? undefined/);
    expect(handler).toMatch(/resolved\.ok \? resolved\.secretKey : ''/);
  });
});

describe('a dry run is the default, and the batch is bounded', () => {
  it('only the boolean false makes it live', () => {
    expect(decisions).toMatch(/const dryRun = b\.dry_run !== false/);
    expect(handler).toMatch(/p_dry_run: dryRun/);
    expect(handler).toMatch(/if \(dryRun\) continue;/);
  });

  it("asks the claim for the gateway's own mode only", () => {
    expect(handler).toMatch(/p_mode: gatewayMode/);
  });

  it('stops starting attempts once the run budget is spent', () => {
    expect(handler).toMatch(/nowMs - startedAt > RECONCILE_RUN_BUDGET_MS/);
  });
});

describe('the migration is inert until the owner turns it on', () => {
  it('creates the cron job and switches it off in the same file', () => {
    expect(migration).toMatch(/cron\.schedule\(\s*'payment-reconcile-sweep'/);
    expect(migration).toMatch(/cron\.alter_job\([\s\S]*?active => false/);
    expect(migration).toMatch(/must be created INACTIVE/);
  });

  it('closes both functions to every client role, on the grants that matter here', () => {
    expect(migration).toMatch(
      /revoke all on function public\.claim_payment_reconcile_batch\(integer, text, boolean\)\s+from public, anon, authenticated/,
    );
    expect(migration).toMatch(
      /revoke all on function public\.invoke_payment_reconcile_processor\(\)\s+from public, anon, authenticated/,
    );
    expect(migration).toMatch(/to service_role/);
  });

  it('the driver sends a live sweep, reads its secret from the payment row, and returns null on any error', () => {
    expect(migration).toMatch(/'dry_run', false/);
    expect(migration).toMatch(/v_secret_config ->> 'reconcile_trigger_secret'/);
    expect(migration).toMatch(/'x-reconcile-secret', v_trigger_secret/);
    expect(migration).toMatch(/exception when others then\s+[\s\S]*?return null;/);
  });

  it('adds no table, no column and no index, and redefines no existing function', () => {
    expect(migration).not.toMatch(/create table/i);
    expect(migration).not.toMatch(/alter table/i);
    expect(migration).not.toMatch(/create (unique )?index/i);
    const defined = [...migration.matchAll(/create or replace function public\.(\w+)/g)]
      .map((m) => m[1])
      .sort();
    expect(defined).toEqual(['claim_payment_reconcile_batch', 'invoke_payment_reconcile_processor']);
  });

  it('puts no secret in cron.job: the command is the bare call', () => {
    expect(migration).toMatch(/'select public\.invoke_payment_reconcile_processor\(\);'/);
  });
});

describe('the function is registered as a scheduled path, not a user path', () => {
  it('has verify_jwt = false in config.toml', () => {
    expect(config).toMatch(/\[functions\.payment-reconcile\]\s*\nverify_jwt = false/);
  });
});
