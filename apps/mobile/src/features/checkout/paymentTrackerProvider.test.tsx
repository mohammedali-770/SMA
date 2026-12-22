// @vitest-environment jsdom
//
// The app-wide payment tracker, rendered: a customer pays, closes the app and
// opens it again on Home. Everything it imports that would load React Native is
// replaced; the rules and the store it uses are the real ones.
import { act, cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The component and the renderer must share one copy of React, and two are
// installed: point the app's at the root's (as catalogLanguage.test.tsx does).
const ROOT_REACT = vi.hoisted(
  () => new URL('../../../../../node_modules/react/index.js', import.meta.url).pathname,
);
vi.mock('react', async () => vi.importActual(ROOT_REACT));

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  path: '/',
  userId: 'user-a' as string | null,
  hydrated: true,
  items: ['meal'],
  clear: vi.fn(),
  verify: vi.fn(),
  latest: vi.fn(),
  appState: null as null | ((s: string) => void),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      h.mem.set(k, v);
    },
    removeItem: async (k: string) => {
      h.mem.delete(k);
    },
  },
}));
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_: string, f: (s: string) => void) => {
      h.appState = f;
      return { remove: () => {} };
    },
  },
}));
vi.mock('expo-router', () => ({ usePathname: () => h.path }));
vi.mock('../../store', () => ({
  useAuth: () => ({ status: h.userId ? 'signed_in' : 'signed_out', userId: h.userId }),
  useCart: () => ({ hydrated: h.hydrated, toOrderItems: () => h.items, clear: h.clear }),
}));
vi.mock('../../services/api', () => ({
  checkout: { latestOpenSession: h.latest },
  payments: { verifySession: h.verify },
}));

import { cartFingerprint } from './checkoutSessionKey';
import { PaymentTrackerProvider, usePaymentTracker } from './PaymentTrackerProvider';
import { loadPendingSession, savePendingSession } from './pendingSessionStore';

let seen: ReturnType<typeof usePaymentTracker>['notice'];
const Probe = () => {
  seen = usePaymentTracker().notice;
  return null;
};
const tree = () => React.createElement(PaymentTrackerProvider, null, React.createElement(Probe));
const wait = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const PRINT = cartFingerprint(JSON.stringify(['meal']));
const PROCESSING = { status: 'pending', processing: true };

beforeEach(() => {
  vi.useFakeTimers();
  h.mem.clear();
  Object.assign(h, { path: '/', userId: 'user-a', hydrated: true, items: ['meal'] });
  h.clear.mockReset();
  h.verify.mockReset();
  h.latest.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('after the app was closed during a payment', () => {
  it('says it is being processed, then that it is paid, and empties the cart it paid for', async () => {
    await savePendingSession('user-a', 's1', 1, 'key-before-restart', null, PRINT);
    h.verify.mockResolvedValueOnce(PROCESSING).mockResolvedValue({ status: 'paid', orderId: 'o1' });
    render(tree());
    await wait();
    expect(seen).toEqual({ kind: 'processing' });
    expect(h.clear).not.toHaveBeenCalled();
    await wait(3_000);
    expect(seen).toEqual({ kind: 'paid', orderId: 'o1' });
    expect(h.clear).toHaveBeenCalledTimes(1);
    expect(await loadPendingSession('user-a')).toBeNull();
    await wait(600_000);
    expect(h.verify).toHaveBeenCalledTimes(2);
  });

  it('keeps a cart the customer has filled with something else since', async () => {
    await savePendingSession('user-a', 's1', 1, 'k', null, PRINT);
    h.items = ['another meal'];
    h.verify.mockResolvedValue({ status: 'paid', orderId: 'o1' });
    render(tree());
    await wait();
    expect(seen).toEqual({ kind: 'paid', orderId: 'o1' });
    expect(h.clear).not.toHaveBeenCalled();
  });

  it('a failed check keeps the record and tries again', async () => {
    await savePendingSession('user-a', 's1', 1);
    h.verify.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(PROCESSING);
    render(tree());
    await wait();
    expect(seen).toEqual({ kind: 'idle' });
    expect(await loadPendingSession('user-a')).not.toBeNull();
    await wait(3_000);
    expect(seen).toEqual({ kind: 'processing' });
  });

  it('checks at once when the app returns to the foreground, and not while it is away', async () => {
    await savePendingSession('user-a', 's1', 1);
    h.verify.mockResolvedValue(PROCESSING);
    render(tree());
    await wait();
    act(() => h.appState!('background'));
    await wait(120_000);
    expect(h.verify).toHaveBeenCalledTimes(1);
    act(() => h.appState!('active'));
    await wait();
    expect(h.verify).toHaveBeenCalledTimes(2);
  });
});

describe('when it must stay out', () => {
  it.each([
    [
      'on checkout, which has its own dialog',
      () => {
        h.path = '/checkout';
      },
    ],
    [
      'on the payment return page',
      () => {
        h.path = '/payment/return';
      },
    ],
    [
      'before the saved cart is loaded',
      () => {
        h.hydrated = false;
      },
    ],
    [
      'signed out',
      () => {
        h.userId = null;
      },
    ],
  ])('%s', async (_l, arrange) => {
    await savePendingSession('user-a', 's1', 1);
    arrange();
    render(tree());
    await wait(60_000);
    expect(h.verify).not.toHaveBeenCalled();
    expect(h.latest).not.toHaveBeenCalled();
  });

  it("another account never sees this one's payment", async () => {
    await savePendingSession('user-a', 's1', 1);
    h.verify.mockResolvedValue(PROCESSING);
    const view = render(tree());
    await wait();
    expect(seen).toEqual({ kind: 'processing' });
    h.userId = 'user-b';
    view.rerender(tree());
    await wait();
    expect(seen).toEqual({ kind: 'idle' });
    expect(h.verify).toHaveBeenCalledTimes(1);
  });
});

describe('nothing saved on this phone', () => {
  it('finds a payment begun elsewhere, remembers it, and never empties this cart', async () => {
    h.latest.mockResolvedValue('s9');
    h.verify.mockResolvedValueOnce(PROCESSING).mockResolvedValue({ status: 'paid', orderId: 'o9' });
    render(tree());
    await wait();
    expect((await loadPendingSession('user-a'))?.sessionId).toBe('s9');
    await wait(3_000);
    expect(seen).toEqual({ kind: 'paid', orderId: 'o9' });
    expect(h.clear).not.toHaveBeenCalled();
  });

  it('leaves an unpaid one alone, and asks the server once per sign-in', async () => {
    h.latest.mockResolvedValue('s9');
    h.verify.mockResolvedValue({ status: 'pending' });
    render(tree());
    await wait();
    act(() => h.appState!('background'));
    act(() => h.appState!('active'));
    await wait(60_000);
    expect(seen).toEqual({ kind: 'idle' });
    expect(await loadPendingSession('user-a')).toBeNull();
    expect(h.latest).toHaveBeenCalledTimes(1);
  });
});
