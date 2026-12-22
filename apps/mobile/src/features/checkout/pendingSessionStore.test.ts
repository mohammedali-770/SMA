import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage: the store's only dependency.
const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      mem.delete(k);
    },
  },
}));

import { LEGACY_PENDING_SESSION_KEY, pendingSessionKey, recoverPendingSession, serializePendingSession } from './pendingSession';
import {
  clearPendingSession,
  clearUnownedPendingSession,
  loadPendingSession,
  pendingSessionStoreFor,
  savePendingSession,
} from './pendingSessionStore';

const A = 'user-a';
const B = 'user-b';

describe('savePendingSession keeps a checkout tied to the cart it was begun for', () => {
  beforeEach(() => mem.clear());

  it('records the cart key given when a checkout is begun', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal');
    expect(await loadPendingSession(A)).toEqual({ sessionId: 's1', at: 10, cartKey: 'cart-meal', checkoutKey: null });
  });

  it('a resume (no key given) keeps the key already saved for the same session', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal');
    await savePendingSession(A, 's1', 20);
    expect(await loadPendingSession(A)).toEqual({ sessionId: 's1', at: 20, cartKey: 'cart-meal', checkoutKey: null });
  });

  it('records the card checkout key alongside, and a resume keeps both', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal', 'chk-pickup');
    await savePendingSession(A, 's1', 20);
    expect(await loadPendingSession(A)).toEqual({ sessionId: 's1', at: 20, cartKey: 'cart-meal', checkoutKey: 'chk-pickup' });
  });

  it('records what was in the cart, and a resume keeps it', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal', null, 'print-meal');
    await savePendingSession(A, 's1', 20);
    expect((await loadPendingSession(A))?.cartPrint).toBe('print-meal');
    await savePendingSession(A, 's2', 30);
    expect((await loadPendingSession(A))?.cartPrint).toBeUndefined();
  });

  it('never carries a checkout key over to a different session', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal', 'chk-pickup');
    await savePendingSession(A, 's2', 20, 'cart-meal');
    expect(await loadPendingSession(A)).toEqual({ sessionId: 's2', at: 20, cartKey: 'cart-meal', checkoutKey: null });
  });

  it('never carries a key over to a different session', async () => {
    await savePendingSession(A, 's1', 10, 'cart-meal');
    await savePendingSession(A, 's2', 20);
    expect(await loadPendingSession(A)).toEqual({ sessionId: 's2', at: 20, cartKey: null, checkoutKey: null });
  });
});

describe('one pointer per account (audit H07)', () => {
  beforeEach(() => mem.clear());

  it("another account never sees, clears or overwrites this account's checkout", async () => {
    await savePendingSession(A, 'sA', 10, 'cart-a');
    expect(await loadPendingSession(B)).toBeNull();
    await clearPendingSession(B);
    await savePendingSession(B, 'sB', 20);
    expect((await loadPendingSession(A))?.sessionId).toBe('sA');
    expect((await loadPendingSession(B))?.sessionId).toBe('sB');
  });

  it('nothing is read or written without an account', async () => {
    await savePendingSession(null, 's1', 10);
    expect(mem.size).toBe(0);
    expect(await loadPendingSession(null)).toBeNull();
    mem.set(LEGACY_PENDING_SESSION_KEY, serializePendingSession('legacy', 1));
    expect(await loadPendingSession(undefined)).toBeNull();
    expect(mem.has(LEGACY_PENDING_SESSION_KEY)).toBe(true);
  });

  it('the old device-wide record is moved into the first account that reads it, once', async () => {
    mem.set(LEGACY_PENDING_SESSION_KEY, serializePendingSession('legacy', 5, 'cart-x', 'chk-x'));
    expect(await loadPendingSession(A)).toEqual({ sessionId: 'legacy', at: 5, cartKey: 'cart-x', checkoutKey: 'chk-x' });
    expect(mem.has(LEGACY_PENDING_SESSION_KEY)).toBe(false);
    expect(mem.has(pendingSessionKey(A))).toBe(true);
    expect(await loadPendingSession(B)).toBeNull();
  });

  it("an account's own pointer wins over an old record, which then stays for nobody else to take", async () => {
    await savePendingSession(A, 'sA', 10);
    mem.set(LEGACY_PENDING_SESSION_KEY, serializePendingSession('legacy', 5));
    expect((await loadPendingSession(A))?.sessionId).toBe('sA');
  });

  it('a corrupt old record is dropped, not adopted', async () => {
    mem.set(LEGACY_PENDING_SESSION_KEY, '{not json');
    expect(await loadPendingSession(A)).toBeNull();
    expect(mem.has(LEGACY_PENDING_SESSION_KEY)).toBe(false);
  });

  it("sign-out removes only the ownerless old record; the account's own pointer survives it", async () => {
    await savePendingSession(A, 'sA', 10);
    mem.set(LEGACY_PENDING_SESSION_KEY, serializePendingSession('legacy', 5));
    await clearUnownedPendingSession();
    expect(mem.has(LEGACY_PENDING_SESSION_KEY)).toBe(false);
    expect((await loadPendingSession(A))?.sessionId).toBe('sA');
  });

  it('the shared-phone case: B signing in after A left a card checkout open places orders normally', async () => {
    await savePendingSession(A, 'sA', 10, 'cart-a');
    const store = pendingSessionStoreFor(B);
    const verify = vi.fn();
    const rec = await recoverPendingSession({ read: store.load, verify, clear: store.clear });
    expect(rec).toEqual({ kind: 'none' });
    expect(verify).not.toHaveBeenCalled();
    // And A finds it again after signing back in.
    expect((await pendingSessionStoreFor(A).load())?.sessionId).toBe('sA');
  });
});
