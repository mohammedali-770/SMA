import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * F-DBM-04-003 (migration 20261206120000). The deletion processor must block on
 * every checkout session whose payment can still be captured, an EXPIRED one
 * included, not on `status = 'pending_payment'` alone. The rule itself lives in
 * SQL (`account_capturable_checkout_sessions`, proven by
 * supabase/tests/erasure_capturable_sessions_test.sql); this pins that the
 * handler asks it, before anonymising, and fails closed on an error.
 */
const src = readFileSync(new URL('../account-delete-process/index.ts', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter((l) => !/^\s*\/\//.test(l))
  .join('\n');

describe('account-delete-process blocks on capturable checkout sessions', () => {
  it('asks account_capturable_checkout_sessions, not a pending_payment-only count', () => {
    expect(src).toContain("admin.rpc('account_capturable_checkout_sessions', { p_user_id: userId })");
    expect(src).not.toMatch(/from\('checkout_sessions'\)[\s\S]{0,200}\.eq\('status', 'pending_payment'\)/);
  });

  it('feeds it into the blocker classification before anonymize_account_data', () => {
    const counts = src.indexOf('capturableSessionsOrThrow(admin, userId)');
    const classify = src.indexOf(
      'classifyBlockers({ activeOrders, pendingOnlineOrders, pendingCheckoutSessions })',
    );
    const anonymize = src.indexOf("rpc('anonymize_account_data'");
    expect(counts).toBeGreaterThan(-1);
    expect(classify).toBeGreaterThan(counts);
    expect(anonymize).toBeGreaterThan(classify);
  });

  it('throws on an RPC error, so the run stops at the blocker stage', () => {
    const fn = src.slice(src.indexOf('async function capturableSessionsOrThrow'));
    expect(fn.slice(0, 400)).toMatch(/if \(error\) throw error;/);
  });
});
