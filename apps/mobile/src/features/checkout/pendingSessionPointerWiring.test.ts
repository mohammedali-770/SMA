import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SESSION_NOT_FOUND_CODE, SESSION_NOT_FOUND_MESSAGE } from './pendingSession';

/**
 * The saved-checkout pointer must not be steerable by a link or by another
 * account (audit findings F-TA5-001 and F-TA5-002). Both halves are call-site
 * facts that a unit test cannot call, so these read the source with comments
 * removed.
 */
const SRC = resolve(__dirname, '../..');
const REPO = resolve(SRC, '../../..');
const strip = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the client constant is the sentence the server really sends', () => {
  it('payment-verify answers a session the caller cannot see with exactly SESSION_NOT_FOUND_MESSAGE', () => {
    const server = strip(readFileSync(resolve(REPO, 'supabase/functions/payment-verify/index.ts'), 'utf8'));
    expect(server).toContain(`error: '${SESSION_NOT_FOUND_MESSAGE}', httpStatus: 404, code: '${SESSION_NOT_FOUND_CODE}'`);
  });

  it('and sends that code, not only the sentence, in its error body (audit H07)', () => {
    const server = strip(readFileSync(resolve(REPO, 'supabase/functions/payment-verify/index.ts'), 'utf8'));
    expect(server).toContain('json(a.code ? { error: a.error, code: a.code } : { error: a.error }, a.httpStatus)');
    expect(server).not.toMatch(/json\(\{ error: (first|after|answer)\.error \}/);
  });

  it('the app reads the code from the error body', () => {
    const api = strip(readFileSync(resolve(SRC, 'services/api.ts'), 'utf8'));
    expect(api).toContain("if (typeof b?.code === 'string') code = b.code;");
    expect(api).toContain('throw new PaymentFnError(msg, code);');
  });
});

describe('the pointer belongs to one account (audit H07)', () => {
  it('sign-out removes the old device-wide record and keeps nothing else shared', () => {
    const auth = strip(readFileSync(resolve(SRC, 'store/AuthProvider.tsx'), 'utf8'));
    const signOut = auth.slice(auth.indexOf('const signOut = useCallback'));
    expect(signOut.indexOf('await clearUnownedPendingSession();')).toBeGreaterThan(signOut.indexOf('await auth.signOut();'));
  });

  it('account deletion clears that account\'s pointer before signing out', () => {
    const del = strip(readFileSync(resolve(SRC, 'features/account/DeleteAccountScreen.tsx'), 'utf8'));
    const finish = del.slice(del.indexOf('const finish = useCallback'));
    const clear = finish.indexOf('await clearPendingSession(userId);');
    expect(clear).toBeGreaterThan(-1);
    expect(finish.indexOf('await signOut();')).toBeGreaterThan(clear);
  });

  it('every caller goes through the account-bound store, never the bare key', () => {
    for (const f of ['features/checkout/CheckoutScreen.tsx', 'app/payment/return.tsx']) {
      const src = strip(readFileSync(resolve(SRC, f), 'utf8'));
      expect(src).toContain('pendingSessionStoreFor(userId)');
      expect(src).not.toMatch(/\b(loadPendingSession|savePendingSession|clearPendingSession)\(/);
      expect(src).not.toContain('PENDING_SESSION_KEY');
    }
  });
});

describe('the payment return link', () => {
  const route = strip(readFileSync(resolve(SRC, 'app/payment/return.tsx'), 'utf8'));

  it('records a session only when none is pending or it is the one already pending', () => {
    expect(route).toContain('const existing = await pending.load();');
    expect(route).toMatch(
      /if \(!existing \|\| existing\.sessionId === sid\) await pending\.save\(sid, Date\.now\(\)\);/,
    );
  });

  it('never saves a link-supplied session unconditionally', () => {
    expect(route).not.toMatch(/if \(sid\) await (pending\.save|savePendingSession)/);
  });

  it('waits for sign-in state before reading the account\'s pointer', () => {
    expect(route).toContain("if (status === 'loading' || handled.current) return;");
  });
});
