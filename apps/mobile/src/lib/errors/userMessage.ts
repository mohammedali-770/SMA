/**
 * Turn any thrown value into something a CUSTOMER can act on.
 *
 * Why this exists: a customer on a corporate Wi-Fi that intercepts TLS saw
 *
 *   fetch failed: UnexpectedException: A TLS error caused the secure
 *   connection to fail. (at ExpoModulesCore/Promise.swift:56)
 *
 * printed on the login screen. That text tells them nothing they can do, names
 * an internal Swift file, and reads like the app is broken when the network is
 * the thing at fault. Screens used to render `err.message` verbatim, so ANY
 * transport failure could surface like that.
 *
 * This module is the single place that decides what a failure means. It is
 * pure and framework-free (no React Native, Expo or Sentry imports) so the unit
 * suite can exercise every branch directly; the reporting side lives in
 * `reportFailure.ts`.
 *
 * The technical text is never discarded — it is handed to the caller for
 * Sentry, so the friendly message costs us nothing diagnostically.
 */
import type { StringKey } from '../../i18n/strings';

export type FailureKind =
  /** No usable connection at all. */
  | 'offline'
  /** Reachable network, but something between us and the server refused the
   *  connection — captive portals and TLS-inspecting corporate proxies. */
  | 'network_blocked'
  | 'timeout'
  | 'rate_limited'
  /** The server answered, and it was a server-side fault. */
  | 'server'
  /**
   * The order was refused by a rule the customer can act on
   * (place_customer_order, 20261005120000). The server's English sentence is
   * matched here and replaced with copy in the customer's language.
   */
  | 'order_phone_unverified'
  | 'order_open_limit'
  | 'order_hourly_limit'
  | 'order_quantity_limit'
  /**
   * begin_checkout_session refused to answer a card checkout with a session
   * priced for different inputs under the same key (20261020120000, audit
   * F-X02-001). 'open': that session has a payment that may still complete;
   * 'placed': an order already exists for the key.
   */
  | 'checkout_session_open'
  | 'checkout_session_placed'
  /**
   * Loyalty points held by the customer's own card checkout that is still open
   * (place_order and the points-covered checkout, 20261019120000).
   */
  | 'order_points_reserved'
  /** Points asked for on an order that has another discount (20261231160000). */
  | 'order_points_with_discount'
  /** The first-order gift can no longer be used (validate_coupon, 20261227120000). */
  | 'order_gift_refused'
  /** Goods after the discount are under the branch's delivery minimum (20261231120000). */
  | 'order_below_minimum'
  /** Anything we have not taught this module to recognise. */
  | 'unknown';

export interface Failure {
  kind: FailureKind;
  /** Localized, customer-safe copy. */
  messageKey: StringKey;
  /** The original text, for diagnostics ONLY — never render this. */
  technical: string;
}

const MESSAGE_KEY: Record<FailureKind, StringKey> = {
  offline: 'errOffline',
  network_blocked: 'errNetworkBlocked',
  timeout: 'errTimeout',
  rate_limited: 'errRateLimited',
  server: 'errServer',
  order_phone_unverified: 'errOrderPhoneUnverified',
  order_open_limit: 'errOrderOpenLimit',
  order_hourly_limit: 'errOrderHourlyLimit',
  order_quantity_limit: 'errOrderQuantityLimit',
  checkout_session_open: 'checkoutEarlierPaymentOpen',
  checkout_session_placed: 'checkoutAlreadyPlaced',
  order_points_reserved: 'errOrderPointsReserved',
  order_points_with_discount: 'errOrderPointsWithDiscount',
  order_gift_refused: 'giftEnded',
  order_below_minimum: 'errOrderBelowMinimum',
  unknown: 'somethingWentWrong',
};

/** The raw text of whatever was thrown, without assuming it was an Error. */
export function technicalText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === 'string' && m) return m;
  }
  return String(err ?? '');
}

/**
 * Classify a thrown value.
 *
 * ORDER MATTERS. A TLS failure arrives wrapped as "fetch failed: … A TLS error
 * …", so the interception case must be tested BEFORE the generic fetch-failure
 * case or every blocked corporate network would be reported to the customer as
 * "you appear to be offline" — which is both wrong and unactionable, since
 * their connection is fine.
 */
export function describeFailure(err: unknown): Failure {
  const technical = technicalText(err);
  const s = technical.toLowerCase();

  // The order refusals come FIRST. They are the server's own sentences, passed
  // through order-intake unchanged, and one of them carries a count that the
  // generic classifiers below could misread.
  const kind: FailureKind = /verify your phone number before placing an order/.test(s)
    ? 'order_phone_unverified'
    : /orders in progress\. please wait/.test(s)
      ? 'order_open_limit'
      : /orders in the last hour\. please try again later/.test(s)
        ? 'order_hourly_limit'
        : /order_items_quantity_max/.test(s)
          ? 'order_quantity_limit'
          : /checkout_session_mismatch: payment_open/.test(s)
            ? 'checkout_session_open'
            : /checkout_session_mismatch: order_placed/.test(s)
              ? 'checkout_session_placed'
              : /loyalty points are held by a card payment that is still open/.test(s)
                ? 'order_points_reserved'
                : /loyalty points cannot be used with another discount/.test(s)
                ? 'order_points_with_discount'
                : /coupon rejected: this offer is (for your first order only|held by a card payment)/.test(s)
                ? 'order_gift_refused'
                : /below the branch delivery minimum/.test(s)
                ? 'order_below_minimum'
                : /\btls\b|\bssl\b|certificate|secure connection|sslhandshake|cert_authority/.test(s)
                  ? 'network_blocked'
                  : /rate.?limit|too many (requests|attempts|verification codes)|\b429\b|you can only request this after/.test(s)
                    ? 'rate_limited'
                    : /timeout|timed out|\baborted\b|abort ?error/.test(s)
                      ? 'timeout'
                      : /network request failed|failed to fetch|fetch failed|network error|no internet|offline|unable to resolve host|could not connect/.test(
                            s,
                          )
                        ? 'offline'
                        : /\b5\d\d\b|internal server error|service unavailable|bad gateway|gateway timeout/.test(
                              s,
                            )
                          ? 'server'
                          : 'unknown';

  return { kind, messageKey: MESSAGE_KEY[kind], technical };
}

/** True when the failure is the network's fault rather than ours. */
export function isConnectivityFailure(kind: FailureKind): boolean {
  return kind === 'offline' || kind === 'network_blocked' || kind === 'timeout';
}
