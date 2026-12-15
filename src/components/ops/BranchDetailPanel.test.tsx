// @vitest-environment jsdom
/**
 * F-X14-007: the branch phone and email are each their own left-to-right
 * isolate, not one joined string inside an Arabic panel.
 */
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../context/AppContext', () => ({
  AppContext: React.createContext(undefined),
  useApp: () => ({}),
}));

import type { Branch } from '../../types';
import { BranchDetailPanel } from './BranchDetailPanel';
import type { BranchClosureSummary } from './callCentre';
import { opsT } from './opsStrings';
import type { OpsLangValue } from './useOpsLang';

afterEach(cleanup);

const i18n: OpsLangValue = {
  t: (k) => opsT('ar', k),
  isRTL: true,
  lang: 'ar',
  dir: 'rtl',
  toggle: () => {},
};

function branch(over: Partial<Branch> = {}): Branch {
  return {
    id: 'b1',
    nameEn: 'Riyadh',
    nameAr: 'الرياض',
    addressAr: 'العنوان',
    addressEn: 'Address',
    phone: '+966112345678',
    email: 'riyadh@example.com',
    latitude: 0,
    longitude: 0,
    isActive: true,
    deliveryFee: 0,
    minDeliveryOrder: 0,
    ...over,
  };
}

function summary(b: Branch): BranchClosureSummary {
  return {
    branch: b,
    closedProducts: [],
    blockedProducts: [],
    blockingIncidents: [],
    closedOptions: [],
    closedTiers: [],
    sizeBlockedProducts: [],
    deliveryPaused: false,
    deliveryUntil: null,
  } as unknown as BranchClosureSummary;
}

function renderPanel(b: Branch) {
  return render(
    <BranchDetailPanel
      summary={summary(b)}
      hours={[]}
      areas={[]}
      now={Date.parse('2026-12-15T09:00:00Z')}
      busy={false}
      error={null}
      i18n={i18n}
      onClose={() => {}}
      onResumeDelivery={() => {}}
      onPauseDelivery={() => {}}
      onToggleArea={() => {}}
    />,
  );
}

describe('BranchDetailPanel contact line (F-X14-007)', () => {
  it('puts the phone and the email in separate left-to-right isolates', () => {
    renderPanel(branch());
    const isolated = Array.from(document.querySelectorAll('span[dir="ltr"]')).map((e) => e.textContent);
    expect(isolated).toContain('+966112345678');
    expect(isolated).toContain('riyadh@example.com');
    // The phone span holds the phone only, never the joined line.
    const phone = Array.from(document.querySelectorAll('span[dir="ltr"]')).find((e) =>
      e.textContent?.includes('+966'),
    );
    expect(phone?.textContent).toBe('+966112345678');
  });

  it('shows a dash when the branch has neither', () => {
    renderPanel(branch({ phone: '', email: undefined }));
    expect(document.querySelectorAll('span[dir="ltr"]').length).toBe(0);
    expect(document.body.textContent).toContain('—');
  });
});
