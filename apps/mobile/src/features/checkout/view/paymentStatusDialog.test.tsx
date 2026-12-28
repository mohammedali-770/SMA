// @vitest-environment jsdom
//
// Which actions the payment dialog offers in each state, observed by rendering.
// Every React Native import is replaced, so no native module loads here.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  StyleSheet: { create: (s: unknown) => s },
  View: ({ children }: { children?: React.ReactNode }) => React.createElement('div', null, children),
}));
vi.mock('../../../design-system/generated/tokens', () => ({
  color: {},
  space: new Proxy({}, { get: () => 0 }),
}));
vi.mock('../../../design-system/ui/Button', () => ({
  Button: ({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) =>
    React.createElement('button', { onClick: onPress, disabled }, label),
}));
vi.mock('../../../design-system/ui/Chip', () => ({
  StatusPill: ({ label }: { label: string }) => React.createElement('span', null, label),
}));
vi.mock('../../../design-system/ui/Text', () => ({
  Text: ({ children }: { children?: React.ReactNode }) => React.createElement('p', null, children),
}));
vi.mock('./Dialog', () => ({
  // Any key stands for Android back.
  Dialog: ({ visible, onRequestClose, children }: { visible: boolean; onRequestClose: () => void; children?: React.ReactNode }) =>
    visible ? React.createElement('div', { role: 'dialog', onKeyDown: onRequestClose }, children) : null,
}));
vi.mock('../../../theme/makeStyles', () => ({ makeStyles: () => () => ({}) }));
vi.mock('./PaymentMotion', () => ({ PaymentMotion: () => null }));

import { PaymentStatusDialog, type PayReason, type PayState } from './PaymentStatusDialog';

const labels = {
  title: 'Payment',
  opening: 'Opening',
  verifying: 'Verifying',
  close: 'Close',
  continuePayment: 'Continue payment',
  verifyAgain: 'Check again',
  tryAgain: 'Try again',
  statusPending: 'Pending',
  statusFailed: 'Declined',
  statusCancelled: 'Cancelled',
  statusExpired: 'Expired',
  statusUnavailable: 'Unavailable',
  statusUnverified: 'Could not check',
  useCash: 'Pay in cash instead',
  getHelp: 'Contact support',
};

function show(state: PayState, opts: { cash?: boolean; reason?: PayReason } = {}) {
  const handlers = {
    onContinue: vi.fn(),
    onVerifyAgain: vi.fn(),
    onResume: vi.fn(),
    onRetryFresh: vi.fn(),
    onClose: vi.fn(),
    onUseCash: vi.fn(),
    onGetHelp: vi.fn(),
  };
  render(
    <PaymentStatusDialog
      state={state}
      message="msg"
      reason={opts.reason}
      busy={false}
      labels={labels}
      onContinue={handlers.onContinue}
      onVerifyAgain={handlers.onVerifyAgain}
      onResume={handlers.onResume}
      onRetryFresh={handlers.onRetryFresh}
      onClose={handlers.onClose}
      onUseCash={opts.cash === false ? undefined : handlers.onUseCash}
      onGetHelp={handlers.onGetHelp}
    />,
  );
  return handlers;
}

const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent);

afterEach(cleanup);

describe('payment dialog actions', () => {
  it.each(['failed', 'cancelled', 'expired'] as const)(
    '%s offers Try again, Pay in cash instead, Contact support and Close',
    (state) => {
      const h = show(state);
      expect(buttons()).toEqual(['Try again', 'Pay in cash instead', 'Contact support', 'Close']);
      fireEvent.click(screen.getByText('Pay in cash instead'));
      expect(h.onUseCash).toHaveBeenCalledTimes(1);
      // Switching method never starts a new payment by itself.
      expect(h.onRetryFresh).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Contact support'));
      expect(h.onGetHelp).toHaveBeenCalledTimes(1);
    },
  );

  it('does not offer cash when cash is not available', () => {
    show('failed', { cash: false });
    expect(buttons()).toEqual(['Try again', 'Contact support', 'Close']);
  });

  it('says "not completed" only for a customer who left without paying', () => {
    show('pending', { reason: 'left' });
    expect(screen.queryByText(labels.statusCancelled)).not.toBeNull();
    expect(screen.queryByText(labels.statusPending)).toBeNull();
    cleanup();
    // The page finished, or money is on its way: never "not completed".
    show('pending');
    expect(screen.queryByText(labels.statusPending)).not.toBeNull();
    cleanup();
    show('processing', { reason: 'left' });
    expect(screen.queryByText(labels.statusPending)).not.toBeNull();
  });

  it('an error is never called a failed payment', () => {
    show('error', { reason: 'unavailable' });
    expect(screen.queryByText(labels.statusUnavailable)).not.toBeNull();
    expect(screen.queryByText(labels.statusFailed)).toBeNull();
    cleanup();
    show('error');
    expect(screen.queryByText(labels.statusUnverified)).not.toBeNull();
    expect(screen.queryByText(labels.statusFailed)).toBeNull();
  });

  it('a payment that may still settle never offers cash', () => {
    // Paying cash beside a still-open card charge could mean paying twice.
    show('pending');
    expect(buttons()).toEqual(['Continue payment', 'Check again', 'Contact support', 'Close']);
  });

  it('a payment being processed offers no way to pay again, by card or cash', () => {
    const h = show('processing');
    expect(buttons()).toEqual(['Check again', 'Contact support', 'Close']);
    fireEvent.click(screen.getByText('Check again'));
    expect(h.onVerifyAgain).toHaveBeenCalledTimes(1);
    expect(h.onContinue).not.toHaveBeenCalled();
  });

  it('a transient error resumes the same session and never offers cash', () => {
    show('error');
    expect(buttons()).toEqual(['Try again', 'Contact support', 'Close']);
  });

  it.each(['opening', 'verifying'] as const)('%s offers no way to leave, Android back included', (state) => {
    const h = show(state);
    expect(buttons()).toEqual([]);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('Android back closes a settled dialog', () => {
    const h = show('error');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });
});
