/**
 * The rules of the app-wide payment tracker — PURE (no React Native / Supabase),
 * so they are unit-tested here and only wired in PaymentTrackerProvider.
 *
 * Why it exists (owner, 2026-12-22): a customer pays, closes the app while the
 * bank is still processing, comes back and sees a full cart and no order. Until
 * then the saved checkout was resolved only when they opened checkout again, so
 * nothing on Home or Orders said the payment was being confirmed.
 */
import {
  decidePendingAction,
  describeVerifyResult,
  isPaymentProcessing,
  type VerifyOutcome,
} from './pendingSession';
import type { StringKey } from '../../i18n/strings';

/** What the tracker tells the customer. `idle` shows nothing. */
export type TrackerNotice =
  | { kind: 'idle' }
  | { kind: 'processing' }
  | { kind: 'paid'; orderId: string }
  /** It was being processed and then did not go through. */
  | { kind: 'ended'; messageKey: StringKey };

const CHECK_DELAYS_MS = [3_000, 5_000, 5_000, 10_000, 10_000, 20_000, 30_000];
const CHECK_DELAY_MAX_MS = 60_000;

/** Wait before the next check, given how many have already been made. */
export function nextCheckDelayMs(checksMade: number): number {
  return CHECK_DELAYS_MS[Math.max(0, checksMade)] ?? CHECK_DELAY_MAX_MS;
}

/** A checkout older than this is not looked up on the server: its invoice is long closed. */
export const OPEN_SESSION_LOOKBACK_MS = 3 * 60 * 60_000;

export interface TrackerStep {
  notice: TrackerNotice;
  /** Drop the saved checkout: it is settled. */
  settled: boolean;
  /** Check again after nextCheckDelayMs. */
  again: boolean;
}

/**
 * One check's answer (null: could not find out) → what to show and do next.
 *
 * Quiet on purpose about a checkout nobody paid: the customer who only opened
 * the payment page and left is not nagged. Only a payment they were told is
 * being processed gets an ending, whichever way it goes. A failed check changes
 * nothing on screen, because it says nothing about the payment.
 */
export function trackerStep(
  prev: TrackerNotice,
  res: (VerifyOutcome & { messageKey?: string | null }) | null,
): TrackerStep {
  if (!res) return { notice: prev, settled: false, again: true };
  const action = decidePendingAction(res);
  if (action.kind === 'receipt') {
    return { notice: { kind: 'paid', orderId: action.orderId }, settled: true, again: false };
  }
  if (isPaymentProcessing(res)) return { notice: { kind: 'processing' }, settled: false, again: true };
  const wasProcessing = prev.kind === 'processing';
  const ended: TrackerNotice = wasProcessing
    ? { kind: 'ended', messageKey: describeVerifyResult(res, { dismissed: true }).messageKey }
    : prev;
  const settled = action.kind === 'clear';
  return { notice: ended, settled, again: !settled };
}

/** Checkout and the payment page resolve the payment themselves; the tracker stands aside there. */
export function trackerStandsAside(pathname: string): boolean {
  return pathname === '/checkout' || pathname.startsWith('/payment/');
}
