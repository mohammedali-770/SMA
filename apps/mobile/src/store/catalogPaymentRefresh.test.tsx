// @vitest-environment jsdom
//
// The payment switches must follow the console while the app stays open.
//
// WHAT WENT WRONG. The settings row was read once, when the app started. On
// 2026-12-27 card payment was switched off at 08:08 UTC; an app opened before
// that kept offering it, and the server refused the customer's order three
// times with a general error.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// One copy of React for the provider and the renderer (see catalogLanguage.test.tsx).
const ROOT_REACT = vi.hoisted(
  () => new URL('../../../../node_modules/react/index.js', import.meta.url).pathname,
);
const SCREEN = vi.hoisted(() =>
  decodeURIComponent(import.meta.url.replace('file://', '')).replace(
    /store\/[^/]+$/,
    'features/checkout/CheckoutScreen.tsx',
  ),
);
vi.mock('react', async () => vi.importActual(ROOT_REACT));

const app = vi.hoisted(() => ({ listeners: new Set<(state: string) => void>() }));
const api = vi.hoisted(() => ({ all: vi.fn(), readPaymentSettings: vi.fn() }));

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_event: string, fn: (state: string) => void) => {
      app.listeners.add(fn);
      return { remove: () => app.listeners.delete(fn) };
    },
  },
}));
vi.mock('../i18n/I18nProvider', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../services/api', () => ({ catalog: api }));
vi.mock('../lib/errors/reportFailure', () => ({ reportFailure: () => ({ messageKey: 'errorNetwork' }) }));

import { CatalogProvider, useCatalog } from './CatalogProvider';

const CARD_ON = { onlineEnabled: true, cashEnabled: true, defaultMethod: null, outageMode: false };
const CARD_OFF = { ...CARD_ON, onlineEnabled: false };
const CATALOG = {
  branches: [],
  categories: [],
  products: [],
  links: [],
  productVariants: [],
  modifierGroups: [],
  modifiers: [],
  availability: [],
  modifierAvailability: [],
  variantAvailability: [],
  deliveryZones: [],
  settings: { online_payment_enabled: true, cash_payment_enabled: true },
};

let refresh: ReturnType<typeof useCatalog>['refreshPayment'];

function Probe() {
  const { loading, payment, refreshPayment } = useCatalog();
  refresh = refreshPayment;
  return React.createElement(
    'span',
    { 'data-testid': 'card' },
    loading ? 'loading' : payment.onlineEnabled ? 'on' : 'off',
  );
}

const card = () => screen.getByTestId('card').textContent;
const send = (state: string) =>
  act(async () => {
    app.listeners.forEach((fn) => fn(state));
  });

beforeEach(async () => {
  app.listeners.clear();
  api.all.mockReset().mockResolvedValue(CATALOG);
  api.readPaymentSettings.mockReset();
  render(React.createElement(CatalogProvider, null, React.createElement(Probe)));
  await waitFor(() => expect(card()).toBe('on'));
});
afterEach(cleanup);

describe('payment settings follow the console', () => {
  it('drops card payment when the app returns to the foreground', async () => {
    api.readPaymentSettings.mockResolvedValue(CARD_OFF);
    await send('background');
    expect(card()).toBe('on');
    await send('active');
    expect(card()).toBe('off');
  });

  it('keeps the settings it has when the read fails, and says it could not read', async () => {
    api.readPaymentSettings.mockResolvedValue(null);
    await act(async () => {
      await expect(refresh()).resolves.toBeNull();
    });
    api.readPaymentSettings.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await expect(refresh()).resolves.toBeNull();
    });
    expect(card()).toBe('on');
  });

  it('ignores an older read that answers after a newer one', async () => {
    let settleOld: (value: unknown) => void = () => undefined;
    api.readPaymentSettings
      .mockImplementationOnce(() => new Promise((resolve) => (settleOld = resolve)))
      .mockResolvedValueOnce(CARD_OFF);
    await act(async () => {
      void refresh();
    });
    await act(async () => {
      await refresh();
    });
    await act(async () => settleOld(CARD_ON));
    expect(card()).toBe('off');
  });
});

describe('CheckoutScreen acts on the fresh settings', () => {
  // Source-level: the screen cannot be rendered here.
  const source = readFileSync(SCREEN, 'utf8');

  it('re-reads when checkout opens', () => {
    expect(source).toContain('useEffect(() => { void refreshPayment(); }, [refreshPayment]);');
  });

  it('stops before any order or payment when the chosen method was switched off', () => {
    const placeOrder = source.slice(source.indexOf('const placeOrder = async () => {'));
    const guard = placeOrder.indexOf(
      'if (freshPayment && !clearIfUnavailable(freshPayment, paymentMethod, Platform.OS)) {\n' +
        "        setError(t('paymentMethodChanged'));\n        return;\n      }",
    );
    expect(guard).toBeGreaterThan(placeOrder.indexOf('const freshPayment = await refreshPayment();'));
    for (const later of ['recoverPendingSession(', 'checkout.begin(', 'orders.placeAndSync(']) {
      expect(placeOrder.indexOf(later)).toBeGreaterThan(guard);
    }
  });
});
