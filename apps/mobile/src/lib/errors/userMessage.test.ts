import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { STRINGS } from '../../i18n/strings';
import { describeFailure, isConnectivityFailure, technicalText } from './userMessage';

/**
 * The string a customer actually saw printed on the login screen, on a
 * corporate Wi-Fi that intercepts TLS. Pinned verbatim: this is the exact
 * regression this module exists to prevent.
 */
const TLS_ON_CORPORATE_WIFI =
  'fetch failed: UnexpectedException: A TLS error caused the secure connection to fail. (at ExpoModulesCore/Promise.swift:56)';

describe('describeFailure', () => {
  it('reads the reported corporate-Wi-Fi TLS failure as a blocked network, not offline', () => {
    const f = describeFailure(new Error(TLS_ON_CORPORATE_WIFI));
    // The ordering guarantee: the string also contains "fetch failed", so a
    // naive offline check would win and tell the customer to check a
    // connection that is working fine.
    expect(f.kind).toBe('network_blocked');
    expect(f.messageKey).toBe('errNetworkBlocked');
  });

  it('never leaks the technical text through the message key', () => {
    const f = describeFailure(new Error(TLS_ON_CORPORATE_WIFI));
    expect(f.messageKey).not.toContain('TLS');
    expect(f.messageKey).not.toContain('Swift');
    // …but keeps it for diagnostics.
    expect(f.technical).toBe(TLS_ON_CORPORATE_WIFI);
  });

  it.each([
    ['SSL handshake failed', 'network_blocked'],
    ['certificate has expired', 'network_blocked'],
    ['Network request failed', 'offline'],
    ['TypeError: Failed to fetch', 'offline'],
    ['Could not connect to the server', 'offline'],
    ['The request timed out', 'timeout'],
    ['AbortError: aborted', 'timeout'],
    ['429 Too Many Requests', 'rate_limited'],
    ['rate limit exceeded, retry later', 'rate_limited'],
    // The login code hook's own refusal, and Supabase Auth's resend cooldown.
    ['Too many verification codes requested. Please wait and try again.', 'rate_limited'],
    ['For security purposes, you can only request this after 60 seconds.', 'rate_limited'],
    ['500 Internal Server Error', 'server'],
    ['503 Service Unavailable', 'server'],
    ['Coupon has expired', 'unknown'],
  ] as const)('classifies %j as %s', (raw, kind) => {
    expect(describeFailure(new Error(raw)).kind).toBe(kind);
  });

  it('falls back to the generic apology for anything unrecognised', () => {
    expect(describeFailure(new Error('something odd')).messageKey).toBe('somethingWentWrong');
  });

  it('survives non-Error throws without crashing the screen', () => {
    expect(describeFailure('plain string').kind).toBe('unknown');
    expect(describeFailure(null).kind).toBe('unknown');
    expect(describeFailure(undefined).technical).toBe('');
    expect(describeFailure({ message: 'SSL error' }).kind).toBe('network_blocked');
  });
});

describe('technicalText', () => {
  it('prefers Error.message, then string, then a message property', () => {
    expect(technicalText(new Error('boom'))).toBe('boom');
    expect(technicalText('boom')).toBe('boom');
    expect(technicalText({ message: 'boom' })).toBe('boom');
  });
});

describe('isConnectivityFailure', () => {
  it('separates the network fault from ours', () => {
    expect(isConnectivityFailure('offline')).toBe(true);
    expect(isConnectivityFailure('network_blocked')).toBe(true);
    expect(isConnectivityFailure('timeout')).toBe(true);
    expect(isConnectivityFailure('server')).toBe(false);
    expect(isConnectivityFailure('unknown')).toBe(false);
  });
});

/**
 * The order refusals added by 20261005120000. order-intake passes the
 * server's English sentence through unchanged; these cases pin that each one
 * reaches the customer as copy in their own language, never as the generic
 * apology and never as the English sentence.
 */
describe('order refusals from place_customer_order', () => {
  // Exactly what the server sends, counts included.
  const REFUSALS = [
    ['Please verify your phone number before placing an order.', 'order_phone_unverified', 'errOrderPhoneUnverified'],
    ['You already have 5 orders in progress. Please wait until one is ready before placing another.', 'order_open_limit', 'errOrderOpenLimit'],
    ['You have placed 10 orders in the last hour. Please try again later.', 'order_hourly_limit', 'errOrderHourlyLimit'],
    ['order_items_quantity_max: at most 50 of one item per order line.', 'order_quantity_limit', 'errOrderQuantityLimit'],
    ['Some of your loyalty points are held by a card payment that is still open. Order without points, or try again after that payment finishes.', 'order_points_reserved', 'errOrderPointsReserved'],
    ['Loyalty points cannot be used with another discount. Turn off points, or remove the promo code.', 'order_points_with_discount', 'errOrderPointsWithDiscount'],
  ] as const;

  it.each(REFUSALS)('maps %j to its own copy', (raw, kind, key) => {
    const f = describeFailure(new Error(raw));
    expect(f.kind).toBe(kind);
    expect(f.messageKey).toBe(key);
    expect(STRINGS.en[key]).toBeTruthy();
    expect(STRINGS.ar[key]).toBeTruthy();
    expect(STRINGS.ar[key]).not.toBe(STRINGS.en[key]);
  });

  it('is matched before the generic classifiers', () => {
    // A 500-order count would otherwise read as an HTTP 500.
    expect(describeFailure(new Error('You have placed 500 orders in the last hour. Please try again later.')).kind)
      .toBe('order_hourly_limit');
  });

  it('matches the sentences the migration actually raises', () => {
    // If the server wording changes, the app silently falls back to the
    // generic apology. This reads the migration so that drift fails here.
    const sql = readFileSync(
      resolve(__dirname, '../../../../../supabase/migrations/20261005120000_server_input_bounds.sql'),
      'utf8',
    );
    expect(sql).toContain("message = 'Please verify your phone number before placing an order.'");
    expect(sql).toContain("'You already have %s orders in progress. Please wait until one is ready before placing another.'");
    expect(sql).toContain("'You have placed %s orders in the last hour. Please try again later.'");
    expect(sql).toContain("message    = 'order_items_quantity_max: at most 50 of one item per order line.';");
  });

  it('matches the held-points refusal 20261019120000 raises', () => {
    // place_order and the points-covered checkout raise it; the cash order and
    // checkout.begin both render through failureMessage.
    const sql = readFileSync(
      resolve(__dirname, '../../../../../supabase/migrations/20261019120000_loyalty_points_reservation.sql'),
      'utf8',
    );
    expect(sql).toContain(
      "message = 'Some of your loyalty points are held by a card payment that is still open. Order without points, or try again after that payment finishes.',",
    );
    expect(sql).toContain("hint    = 'loyalty_points_reserved';");
  });

  it('matches the points-with-a-discount refusal 20261231160000 raises', () => {
    const sql = readFileSync(
      resolve(__dirname, '../../../../../supabase/migrations/20261231160000_no_points_with_another_discount.sql'),
      'utf8',
    );
    expect(sql).toContain('Loyalty points cannot be used with another discount. Turn off points, or remove the promo code.');
  });

  it('leaves other order errors on the generic apology, as before', () => {
    expect(describeFailure(new Error('Delivery is currently closed for this branch.')).kind).toBe('unknown');
    expect(describeFailure(new Error('Edge Function returned a non-2xx status code')).kind).toBe('unknown');
  });
});

// Audit F-X02-001 (20261020120000): begin_checkout_session refuses to answer a
// card checkout with a session priced for different inputs under the same key.
describe('card checkout session refusals from begin_checkout_session', () => {
  const REFUSALS = [
    ['checkout_session_mismatch: payment_open', 'checkout_session_open', 'checkoutEarlierPaymentOpen'],
    ['checkout_session_mismatch: order_placed', 'checkout_session_placed', 'checkoutAlreadyPlaced'],
  ] as const;

  it.each(REFUSALS)('maps %j to its own copy in both languages', (raw, kind, key) => {
    const f = describeFailure(new Error(raw));
    expect(f.kind).toBe(kind);
    expect(f.messageKey).toBe(key);
    expect(STRINGS.en[key]).toBeTruthy();
    expect(STRINGS.ar[key]).toBeTruthy();
    expect(STRINGS.ar[key]).not.toBe(STRINGS.en[key]);
  });

  it('matches the messages the migration actually raises', () => {
    const sql = readFileSync(
      resolve(__dirname, '../../../../../supabase/migrations/20261020120000_checkout_session_input_match.sql'),
      'utf8',
    );
    expect(sql).toContain("raise exception 'checkout_session_mismatch: payment_open'");
    expect(sql).toContain("raise exception 'checkout_session_mismatch: order_placed'");
  });

  // Audit F-D1-001 / F-D1-003 (20261024120000): the cash wrapper and the card
  // lookup raise the SAME two sentences, so every installed build already
  // translates them. If either were reworded, a customer would see the generic
  // apology instead of "an order was already placed" / "a payment is open".
  it('maps the refusals the 20261024120000 migration adds, without a new sentence', () => {
    const sql = readFileSync(
      resolve(
        __dirname,
        '../../../../../supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql',
      ),
      'utf8',
    );
    // place_customer_order (cash) refuses a changed retry as an order already placed.
    expect(sql).toContain("raise exception 'checkout_session_mismatch: order_placed'");
    // begin_checkout_session waits for an expired session's open payment, and
    // still refuses different inputs, with the existing payment_open sentence.
    const payOpen = sql.match(/raise exception 'checkout_session_mismatch: payment_open'/g) ?? [];
    expect(payOpen.length).toBeGreaterThanOrEqual(2);
    expect(describeFailure(new Error('checkout_session_mismatch: order_placed')).kind).toBe(
      'checkout_session_placed',
    );
    expect(describeFailure(new Error('checkout_session_mismatch: payment_open')).kind).toBe(
      'checkout_session_open',
    );
  });
});

describe('delivery minimum refusal (20261231120000)', () => {
  it.each([
    'Order total after discount is below the branch delivery minimum of 25.00',
    'Order subtotal is below the branch delivery minimum of 25.00',
  ])('%s', (sentence) => {
    expect(describeFailure(new Error(sentence)).messageKey).toBe('errOrderBelowMinimum');
  });
});
