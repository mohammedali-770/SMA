/**
 * Keeps following a card payment wherever the customer is in the app, and after
 * the app was closed. On start, on return to the foreground and on leaving
 * checkout it asks payment-verify about the saved checkout, and keeps asking
 * while a payment may still settle. The rules are in paymentTracking.ts; the
 * notice is PaymentStatusNotice, on Home and Orders.
 *
 * It opens no payment page, starts no payment and navigates nowhere. The server
 * decides every outcome (payment-verify creates the order when Moyasar says the
 * payment is paid), so running beside the webhook or checkout is harmless.
 */
import { usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { checkout, payments } from '../../services/api';
import { useAuth, useCart } from '../../store';
import { cartFingerprint } from './checkoutSessionKey';
import {
  nextCheckDelayMs,
  OPEN_SESSION_LOOKBACK_MS,
  trackerStandsAside,
  trackerStep,
  type TrackerNotice,
} from './paymentTracking';
import { cartWasPaidBy, isPaymentProcessing, isSessionGoneError } from './pendingSession';
import { pendingSessionStoreFor } from './pendingSessionStore';

interface TrackerValue {
  notice: TrackerNotice;
  dismiss: () => void;
}
/** Cart marks of a checkout that was not begun with the cart on this phone. */
const ELSEWHERE = 'elsewhere';
const IDLE: TrackerNotice = { kind: 'idle' };
const TrackerContext = createContext<TrackerValue>({ notice: IDLE, dismiss: () => {} });
export const usePaymentTracker = () => useContext(TrackerContext);

export function PaymentTrackerProvider({ children }: { children: React.ReactNode }) {
  const { status, userId } = useAuth();
  const cart = useCart();
  const aside = trackerStandsAside(usePathname());
  const [notice, setNotice] = useState<TrackerNotice>(IDLE);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const noticeRef = useRef<TrackerNotice>(IDLE);
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  });
  const show = useCallback((n: TrackerNotice) => {
    noticeRef.current = n;
    setNotice(n);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  // Another account must never see this one's payment.
  const lookedUpFor = useRef<string | null>(null);
  useEffect(() => {
    lookedUpFor.current = null;
    show(IDLE);
  }, [userId, show]);

  // Checkout has its own dialog for the same payment; an old notice would
  // contradict it when the customer comes back.
  useEffect(() => {
    if (aside) show(IDLE);
  }, [aside, show]);

  const active = status === 'signed_in' && !!userId && cart.hydrated && foreground && !aside;
  useEffect(() => {
    if (!active || !userId) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const store = pendingSessionStoreFor(userId);

    const check = async (made: number): Promise<void> => {
      const saved = await store.load();
      if (!live) return;
      let sessionId = saved?.sessionId ?? null;
      if (!sessionId) {
        // Nothing saved on this phone: ask the server once per sign-in.
        if (lookedUpFor.current === userId) return;
        sessionId = await checkout.latestOpenSession(userId, Date.now() - OPEN_SESSION_LOOKBACK_MS);
        if (!live) return;
        lookedUpFor.current = userId;
        if (!sessionId) return;
      }

      let res: Awaited<ReturnType<typeof payments.verifySession>> | null = null;
      try {
        res = await payments.verifySession(sessionId);
      } catch (e) {
        if (live && saved && isSessionGoneError(e)) {
          await store.clear();
          return;
        }
      }
      if (!live) return;

      // Found on the server only: keep it here from now on if it is being paid,
      // so checkout on this phone waits for it too. An unpaid one is left alone;
      // it may be open on the customer's other phone. The marks say "not this
      // phone's cart", so a payment made elsewhere never empties it.
      if (!saved) {
        if (isPaymentProcessing(res)) await store.save(sessionId, Date.now(), ELSEWHERE, null, ELSEWHERE);
        else if (!(res?.status === 'paid' && res.orderId)) return;
        if (!live) return;
      }

      const step = trackerStep(noticeRef.current, res);
      if (step.notice.kind === 'paid' && saved) {
        const now = cartRef.current;
        if (cartWasPaidBy(saved, cartFingerprint(JSON.stringify(now.toOrderItems())))) now.clear();
      }
      if (step.settled && saved) void store.clear();
      if (step.notice !== noticeRef.current) show(step.notice);
      if (step.again) timer = setTimeout(() => void check(made + 1), nextCheckDelayMs(made));
    };

    void check(0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, userId, show]);

  const value = useMemo(() => ({ notice, dismiss: () => show(IDLE) }), [notice, show]);
  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}
