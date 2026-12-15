// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAal: vi.fn(),
  listFactors: vi.fn(),
  enroll: vi.fn(),
  unenroll: vi.fn(),
  challenge: vi.fn(),
  verify: vi.fn(),
  reload: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
  rpc: vi.fn(),
}));

/** Fires the auth event the component subscribed to, as Supabase would. */
let emitAuthEvent: (event: string) => void = () => {
  throw new Error('the component did not subscribe to onAuthStateChange');
};

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: mocks.rpc,
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
      mfa: {
        getAuthenticatorAssuranceLevel: mocks.getAal,
        listFactors: mocks.listFactors,
        enroll: mocks.enroll,
        unenroll: mocks.unenroll,
        challenge: mocks.challenge,
        verify: mocks.verify,
      },
    },
  },
}));

vi.mock('../context/AppContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../context/AppContext')>();
  return {
    ...actual,
    useApp: () => ({ reload: mocks.reload, signOut: mocks.signOut }),
  };
});

import { StaffMfaGate } from './StaffMfaGate';

const aal = (currentLevel: 'aal1' | 'aal2', nextLevel: 'aal1' | 'aal2' = currentLevel) => ({
  data: { currentLevel, nextLevel, currentAuthenticationMethods: [] },
  error: null,
});
const factors = (totp: Array<{ id: string; status: 'verified' | 'unverified' }>) => ({
  data: { all: totp, totp, phone: [] },
  error: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.onAuthStateChange.mockImplementation((cb: (event: string, session: unknown) => void) => {
    emitAuthEvent = (event: string) => { cb(event, null); };
    return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
  });
  mocks.unenroll.mockResolvedValue({ data: {}, error: null });
  mocks.challenge.mockResolvedValue({ data: { id: 'challenge-1', expires_at: 0 }, error: null });
  mocks.verify.mockResolvedValue({ data: {}, error: null });
  mocks.reload.mockResolvedValue(undefined);
  mocks.signOut.mockResolvedValue(undefined);
  // staff_mfa_status: a confirmed admin unless a case says otherwise
  mocks.rpc.mockResolvedValue({ data: { role: 'admin', pinned: true, verified_factors: 1 }, error: null });
});
afterEach(cleanup);

describe('StaffMfaGate', () => {
  describe('authenticator confirmed by another administrator (20261203120000)', () => {
    it('holds an unconfirmed accountant at AAL2 on a waiting screen instead of the console', async () => {
      mocks.getAal.mockResolvedValue(aal('aal2'));
      mocks.rpc.mockResolvedValue({ data: { role: 'accountant', pinned: false, verified_factors: 1 }, error: null });
      render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
      expect(await screen.findByText('Waiting for an administrator to confirm your authenticator')).toBeTruthy();
      expect(screen.queryByText('Protected staff console')).toBeNull();
      expect(mocks.rpc).toHaveBeenCalledWith('staff_mfa_status');
    });

    it('lets the person in once confirmed, on Check again', async () => {
      mocks.getAal.mockResolvedValue(aal('aal2'));
      mocks.rpc.mockResolvedValueOnce({ data: { role: 'admin', pinned: false, verified_factors: 1 }, error: null });
      render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
      await screen.findByText('Waiting for an administrator to confirm your authenticator');
      mocks.rpc.mockResolvedValueOnce({ data: { role: 'admin', pinned: true, verified_factors: 1 }, error: null });
      fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
      expect(await screen.findByText('Protected staff console')).toBeTruthy();
    });

    it('fails open when the status cannot be read: the database is the gate', async () => {
      mocks.getAal.mockResolvedValue(aal('aal2'));
      mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Could not find the function public.staff_mfa_status' } });
      render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
      expect(await screen.findByText('Protected staff console')).toBeTruthy();
    });

    it('fails open when the call throws', async () => {
      mocks.getAal.mockResolvedValue(aal('aal2'));
      mocks.rpc.mockRejectedValue(new Error('network'));
      render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
      expect(await screen.findByText('Protected staff console')).toBeTruthy();
    });

    it('checks again after a successful verify, and waits if still unconfirmed', async () => {
      mocks.getAal.mockResolvedValueOnce(aal('aal1', 'aal2')).mockResolvedValue(aal('aal2'));
      mocks.listFactors.mockResolvedValue(factors([{ id: 'f-1', status: 'verified' }]));
      mocks.rpc.mockResolvedValue({ data: { role: 'admin', pinned: false, verified_factors: 1 }, error: null });
      render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
      fireEvent.change(await screen.findByLabelText('Authenticator code'), { target: { value: '123456' } });
      fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
      expect(await screen.findByText('Waiting for an administrator to confirm your authenticator')).toBeTruthy();
      expect(screen.queryByText('Protected staff console')).toBeNull();
    });
  });

  it('renders protected staff content immediately for an existing AAL2 session', async () => {
    mocks.getAal.mockResolvedValue(aal('aal2'));
    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);

    expect(await screen.findByText('Protected staff console')).toBeTruthy();
    expect(mocks.listFactors).not.toHaveBeenCalled();
    expect(mocks.reload).not.toHaveBeenCalled();
  });

  it('challenges an existing verified TOTP factor and reloads privileged data only after AAL2', async () => {
    mocks.getAal
      .mockResolvedValueOnce(aal('aal1', 'aal2'))
      .mockResolvedValueOnce(aal('aal2'));
    mocks.listFactors.mockResolvedValue(factors([{ id: 'factor-1', status: 'verified' }]));

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('Enter the current code from your authenticator app.')).toBeTruthy();
    expect(screen.queryByText('Protected staff console')).toBeNull();

    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));

    await waitFor(() => expect(mocks.challenge).toHaveBeenCalledWith({ factorId: 'factor-1' }));
    expect(mocks.verify).toHaveBeenCalledWith({ factorId: 'factor-1', challengeId: 'challenge-1', code: '123456' });
    await waitFor(() => expect(mocks.reload).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Protected staff console')).toBeTruthy();
  });

  it('enrolls a new TOTP factor, shows the setup key, then releases the console after verification', async () => {
    mocks.getAal
      .mockResolvedValueOnce(aal('aal1', 'aal2'))
      .mockResolvedValueOnce(aal('aal2'));
    mocks.listFactors
      .mockResolvedValueOnce(factors([]))
      .mockResolvedValueOnce(factors([{ id: 'abandoned', status: 'unverified' }]));
    mocks.enroll.mockResolvedValue({
      data: {
        id: 'factor-new', type: 'totp', friendly_name: 'Spicy Meal Staff', status: 'unverified',
        created_at: '', updated_at: '',
        totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', secret: 'ABCDEF123456', uri: 'otpauth://totp/test' },
      },
      error: null,
    });

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    fireEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' }));

    await waitFor(() => expect(mocks.unenroll).toHaveBeenCalledWith({ factorId: 'abandoned' }));
    expect(mocks.enroll).toHaveBeenCalledWith({ factorType: 'totp', friendlyName: 'Spicy Meal Staff' });
    expect(await screen.findByText('ABCDEF123456')).toBeTruthy();
    expect(screen.getByAltText('TOTP authenticator QR code')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Finish MFA setup' }));

    await waitFor(() => expect(mocks.verify).toHaveBeenCalledWith({ factorId: 'factor-new', challengeId: 'challenge-1', code: '654321' }));
    await waitFor(() => expect(mocks.reload).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Protected staff console')).toBeTruthy();
  });

  it('fails closed when the MFA assurance check errors', async () => {
    mocks.getAal.mockResolvedValue({ data: null, error: new Error('MFA unavailable') });
    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);

    expect(await screen.findByText('MFA unavailable')).toBeTruthy();
    expect(screen.queryByText('Protected staff console')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  // ---------------------------------------------------------------------------
  // Re-checking assurance after an auth change.
  //
  // The gate inspects once on mount. These cases pin the listener that keeps a
  // rendered console honest afterwards, and — just as important — pin that the
  // ordinary case does NOT disturb it. A token refresh happens on a timer; if
  // it remounted `children` the admin would lose open forms for no reason.
  // ---------------------------------------------------------------------------

  it('re-checks assurance on a token refresh without disturbing the open console', async () => {
    mocks.getAal.mockResolvedValue(aal('aal2'));
    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    const before = await screen.findByText('Protected staff console');
    expect(mocks.getAal).toHaveBeenCalledTimes(1);

    await act(async () => { emitAuthEvent('TOKEN_REFRESHED'); });

    await waitFor(() => expect(mocks.getAal).toHaveBeenCalledTimes(2));
    // The SAME DOM node, not an equal one: passing through mode='checking'
    // would have unmounted and remounted the subtree.
    expect(screen.getByText('Protected staff console')).toBe(before);
    expect(screen.queryByText('Checking session assurance…')).toBeNull();
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it('closes the console and challenges again when a refresh comes back below AAL2', async () => {
    mocks.getAal
      .mockResolvedValueOnce(aal('aal2'))
      .mockResolvedValueOnce(aal('aal1', 'aal2'))
      .mockResolvedValueOnce(aal('aal1', 'aal2'));
    mocks.listFactors.mockResolvedValue(factors([{ id: 'factor-1', status: 'verified' }]));

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('Protected staff console')).toBeTruthy();

    await act(async () => { emitAuthEvent('TOKEN_REFRESHED'); });

    expect(await screen.findByText('Enter the current code from your authenticator app.')).toBeTruthy();
    expect(screen.queryByText('Protected staff console')).toBeNull();
  });

  it('ignores MFA_CHALLENGE_VERIFIED, which is this component\'s own verify() completing', async () => {
    mocks.getAal.mockResolvedValue(aal('aal2'));
    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('Protected staff console')).toBeTruthy();

    await act(async () => { emitAuthEvent('MFA_CHALLENGE_VERIFIED'); });

    expect(mocks.getAal).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Protected staff console')).toBeTruthy();
  });

  it('leaves a half-typed code alone when an auth event arrives while the gate is showing', async () => {
    mocks.getAal.mockResolvedValue(aal('aal1', 'aal2'));
    mocks.listFactors.mockResolvedValue(factors([{ id: 'factor-1', status: 'verified' }]));

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    const input = await screen.findByLabelText('Authenticator code');
    fireEvent.change(input, { target: { value: '123456' } });

    await act(async () => { emitAuthEvent('TOKEN_REFRESHED'); });

    expect((screen.getByLabelText('Authenticator code') as HTMLInputElement).value).toBe('123456');
    expect(mocks.getAal).toHaveBeenCalledTimes(1);
  });

  it('keeps a code typed in Arabic-Indic or Extended Arabic-Indic digits (F-X14-010)', async () => {
    mocks.getAal.mockResolvedValue(aal('aal1', 'aal2'));
    mocks.listFactors.mockResolvedValue(factors([{ id: 'factor-1', status: 'verified' }]));

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    const input = await screen.findByLabelText('Authenticator code');
    fireEvent.change(input, { target: { value: '١٢٣٤٥٦' } });
    expect((screen.getByLabelText('Authenticator code') as HTMLInputElement).value).toBe('123456');
    fireEvent.change(input, { target: { value: '۶۵۴۳۲۱' } });
    expect((screen.getByLabelText('Authenticator code') as HTMLInputElement).value).toBe('654321');
    expect((screen.getByRole('button', { name: 'Verify and continue' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps the console up when the re-check itself fails', async () => {
    mocks.getAal
      .mockResolvedValueOnce(aal('aal2'))
      .mockResolvedValueOnce({ data: null, error: new Error('MFA unavailable') });

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    const before = await screen.findByText('Protected staff console');

    await act(async () => { emitAuthEvent('TOKEN_REFRESHED'); });

    await waitFor(() => expect(mocks.getAal).toHaveBeenCalledTimes(2));
    // A failed check is not proof of a lost session, and this gate is not the
    // security boundary — RLS and the admin RPCs refuse an AAL1 caller anyway.
    expect(screen.getByText('Protected staff console')).toBe(before);
    expect(screen.queryByText('MFA unavailable')).toBeNull();
  });

  it('keeps the console up when the re-check throws rather than returning an error', async () => {
    mocks.getAal
      .mockResolvedValueOnce(aal('aal2'))
      // getAuthenticatorAssuranceLevel() rejects — rather than returning an
      // error — when it cannot read the stored session or take the auth lock.
      // Neither says anything about the caller's assurance level, so this must
      // be as non-destructive as the returned-error case above.
      .mockRejectedValueOnce(new Error('Acquiring an exclusive Navigator LockManager lock timed out'));

    render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    const before = await screen.findByText('Protected staff console');

    await act(async () => { emitAuthEvent('TOKEN_REFRESHED'); });

    await waitFor(() => expect(mocks.getAal).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Protected staff console')).toBe(before);
    expect(screen.queryByText('Set up authenticator')).toBeNull();
  });

  it('unsubscribes the auth listener on unmount', async () => {
    mocks.getAal.mockResolvedValue(aal('aal2'));
    const { unmount } = render(<StaffMfaGate><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('Protected staff console')).toBeTruthy();

    expect(mocks.unsubscribe).not.toHaveBeenCalled();
    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('StaffMfaGate in Arabic (F-X14-005)', () => {
  it('shows the challenge screen in the shell language', async () => {
    mocks.getAal.mockResolvedValue(aal('aal1', 'aal2'));
    mocks.listFactors.mockResolvedValue(factors([{ id: 'factor-1', status: 'verified' }]));

    render(<StaffMfaGate lang="ar"><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('أدخل الرمز الحالي من تطبيق المصادقة.')).toBeTruthy();
    expect(screen.getByText('المصادقة متعددة العوامل للموظفين')).toBeTruthy();
    expect(screen.getByLabelText('رمز تطبيق المصادقة')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تحقّق ومتابعة' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('dir')).toBe('rtl');
    expect(screen.queryByText('Enter the current code from your authenticator app.')).toBeNull();
  });

  it('shows the enrolment screen and the QR image name in Arabic', async () => {
    mocks.getAal.mockResolvedValue(aal('aal1', 'aal1'));
    mocks.listFactors.mockResolvedValue(factors([]));
    mocks.enroll.mockResolvedValue({
      data: {
        id: 'factor-new',
        type: 'totp',
        totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', secret: 'ABCDEF123456', uri: 'otpauth://totp/test' },
      },
      error: null,
    });

    render(<StaffMfaGate lang="ar"><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('يلزم إعداد تطبيق المصادقة')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'إعداد تطبيق المصادقة' }));
    expect(await screen.findByAltText('رمز QR لتطبيق المصادقة (TOTP)')).toBeTruthy();
    expect(screen.getByText('مفتاح الإعداد اليدوي')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إكمال إعداد المصادقة' })).toBeTruthy();
  });

  it('shows the waiting screen in Arabic, naming where the confirmation is made', async () => {
    mocks.getAal.mockResolvedValue(aal('aal2'));
    mocks.rpc.mockResolvedValue({ data: { role: 'accountant', pinned: false, verified_factors: 1 }, error: null });

    render(<StaffMfaGate lang="ar"><div>Protected staff console</div></StaffMfaGate>);
    expect(await screen.findByText('بانتظار أن يؤكد أحد المشرفين تطبيق المصادقة لديك')).toBeTruthy();
    expect(screen.getByText(/«الربط والتكاملات» › «صلاحيات الموظفين»/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تحقّق مرة أخرى' })).toBeTruthy();
  });
});

describe('StaffMfaGate wiring', () => {
  it('is given the console shell language by App', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const app = readFileSync(join(__dirname, '..', 'App.tsx'), 'utf8');
    expect(app).toContain('<StaffMfaGate lang={shell.lang}>');
  });
});
