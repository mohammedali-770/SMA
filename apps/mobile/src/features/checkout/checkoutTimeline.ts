/**
 * How long each step of a card checkout took, measured on the device.
 *
 * Until 2026-11-19 every checkout timing in this project was measured by hand
 * from screenshots and database timestamps. This records milliseconds from the
 * customer's "Place order" tap to each step, and CheckoutScreen sends them as
 * at most ONE info-level Sentry message per card checkout ("card checkout
 * timeline").
 *
 * Only a checkout worth looking at is sent (`worthReporting`): one that went
 * wrong, or one that kept the customer waiting. Until 2027-01-01 every checkout
 * was, and on launch day those ordinary payments were the largest single use of
 * Sentry's monthly event allowance, which real crashes need.
 *
 * It carries durations and an outcome word ONLY: no session id, order id,
 * amount, card detail, phone or name. Pure and clock-injected so it is tested
 * without a device.
 */
export type CheckoutStep =
  | 'checkout_begun' // begin_checkout_session answered (a key with "session" in it is redacted by sanitize.ts)
  | 'page_requested' // payment-initiate answered with a page to open
  | 'page_ready' // Moyasar's page first painted in the WebView
  | 'page_left' // the WebView handed back (paid page or closed)
  | 'verified'; // payment-verify answered

export type CheckoutOutcome = 'paid' | 'processing' | 'pending' | 'failed' | 'cancelled' | 'expired' | 'error' | 'refused';

/** The customer paid, or looked at the page and left: nothing went wrong. */
const ORDINARY_OUTCOMES: ReadonlySet<CheckoutOutcome> = new Set(['paid', 'pending']);

/** A single wait this long is a slow checkout, whatever its outcome. */
export const SLOW_STEP_MS = 10_000;

/**
 * Whether this checkout is worth a Sentry event. The three waits are the ones
 * the customer cannot shorten: the tap to having a page to open, the page's
 * first paint, and the check after it closed. The time spent ON the page is
 * theirs (card entry, the bank's code), so it never makes a checkout slow. A
 * page that never painted counts from its request until the customer left it.
 */
export function worthReporting(
  outcome: CheckoutOutcome,
  marks: Partial<Record<CheckoutStep, number>>,
): boolean {
  if (!ORDINARY_OUTCOMES.has(outcome)) return true;
  const { page_requested: requested, page_left: left, verified } = marks;
  const ready = marks.page_ready ?? left;
  const waits = [
    requested ?? 0,
    requested != null && ready != null ? ready - requested : 0,
    left != null && verified != null ? verified - left : 0,
  ];
  return waits.some((ms) => ms >= SLOW_STEP_MS);
}

export interface CheckoutTimeline {
  /** Record a step once; a repeated step keeps its first time. */
  mark: (step: CheckoutStep, at?: number) => void;
  /** Milliseconds from the tap to each recorded step. */
  marks: () => Partial<Record<CheckoutStep, number>>;
  /** True the first time it is called, false after: one report per checkout. */
  claimReport: () => boolean;
}

export function createCheckoutTimeline(now: () => number = Date.now): CheckoutTimeline {
  const startedAt = now();
  const recorded: Partial<Record<CheckoutStep, number>> = {};
  let reported = false;
  return {
    mark(step, at) {
      if (recorded[step] != null) return;
      recorded[step] = Math.max(0, Math.round((at ?? now()) - startedAt));
    },
    marks: () => ({ ...recorded }),
    claimReport() {
      if (reported) return false;
      reported = true;
      return true;
    },
  };
}
