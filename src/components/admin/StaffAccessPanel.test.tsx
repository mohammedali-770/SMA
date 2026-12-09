// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  listStaff: vi.fn(),
  searchCandidates: vi.fn(),
  setRole: vi.fn(),
  listAudit: vi.fn(),
  confirmAuthenticator: vi.fn(),
}));

vi.mock('../../lib/staffAccessApi', () => ({ staffAccess: api }));

import { StaffAccessPanel } from './StaffAccessPanel';

const admin = {
  id: 'admin-1', full_name: 'Owner Admin', email: 'owner@example.test',
  phone_number: '+966500000001', role: 'admin' as const,
  created_at: '2026-08-01T00:00:00Z', updated_at: null,
};
const candidate = {
  id: 'customer-1', full_name: 'Candidate User', email: 'candidate@example.test',
  phone_number: '+966500000002', role: 'customer' as const,
  created_at: '2026-08-02T00:00:00Z', updated_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.listStaff.mockResolvedValue([admin]);
  api.listAudit.mockResolvedValue([]);
  api.searchCandidates.mockResolvedValue([candidate]);
  api.setRole.mockResolvedValue({ id: candidate.id, role: 'accountant', changed: true });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StaffAccessPanel', () => {
  it('loads current staff and keeps the signed-in admin self-role controls disabled', async () => {
    render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
    expect(await screen.findByText('Owner Admin')).toBeTruthy();
    expect((screen.getByLabelText('Owner Admin role') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Owner Admin reason') as HTMLInputElement).disabled).toBe(true);
    expect(api.listStaff).toHaveBeenCalledTimes(1);
    expect(api.listAudit).toHaveBeenCalledWith(50);
  });

  it('tells a customer who copied a candidate apart from the candidate (F-X01-002)', async () => {
    api.searchCandidates.mockResolvedValue([
      { ...candidate, sign_in_email: 'candidate@example.test', sign_in_email_confirmed: true, phone_verified: true },
      { ...candidate, id: 'impostor-1', phone_number: '+966500000009', sign_in_email: null,
        sign_in_email_confirmed: false, phone_verified: true },
    ]);
    render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
    await screen.findByText('Owner Admin');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'Candidate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(screen.getAllByText('Candidate User')).toHaveLength(2));
    expect(screen.getByText(/Phone \+966500000002 ✓ · Sign-in email candidate@example\.test \(confirmed\)/)).toBeTruthy();
    expect(screen.getByText(/Phone \+966500000009 ✓ · No sign-in email · Profile email candidate@example\.test/)).toBeTruthy();
    expect(screen.getAllByText('Profile email is not the sign-in email: check the phone')).toHaveLength(1);
  });

  it('requires at least two search characters before calling the server', async () => {
    render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
    await screen.findByText('Owner Admin');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Enter at least 2 characters to search.')).toBeTruthy();
    expect(api.searchCandidates).not.toHaveBeenCalled();
  });

  it('searches existing accounts and refuses a role change without an audit reason', async () => {
    render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
    await screen.findByText('Owner Admin');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'Candidate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Candidate User')).toBeTruthy();
    expect(api.searchCandidates).toHaveBeenCalledWith('Candidate', 20);

    fireEvent.change(screen.getByLabelText('Candidate User role'), { target: { value: 'accountant' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Apply' }).at(-1)!);
    expect(await screen.findByText('A reason is required (at least 3 characters).')).toBeTruthy();
    expect(api.setRole).not.toHaveBeenCalled();
  });

  it('applies an audited role change only after confirmation and refreshes the feeds', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
    await screen.findByText('Owner Admin');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'Candidate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText('Candidate User');

    fireEvent.change(screen.getByLabelText('Candidate User role'), { target: { value: 'accountant' } });
    fireEvent.change(screen.getByLabelText('Candidate User reason'), { target: { value: 'Finance access' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Apply' }).at(-1)!);

    await waitFor(() => expect(api.setRole).toHaveBeenCalledWith('customer-1', 'accountant', 'Finance access'));
    await waitFor(() => expect(api.listStaff.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(api.searchCandidates.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText('Role change saved and written to the audit trail.')).toBeTruthy();
  });

  describe('authenticator confirmation (20261203120000)', () => {
    const colleague = {
      id: 'acct-1', full_name: 'New Accountant', email: 'acct@example.test',
      phone_number: null, role: 'accountant' as const,
      created_at: '2026-12-01T00:00:00Z', updated_at: null,
      mfa_confirmed: false, verified_factors: 1,
    };

    it('marks each staff row confirmed or not, and offers Confirm only for one enrolled factor, never on yourself', async () => {
      api.listStaff.mockResolvedValue([
        { ...admin, mfa_confirmed: true, verified_factors: 1 },
        colleague,
        { ...colleague, id: 'acct-2', full_name: 'Not Enrolled', verified_factors: 0 },
        { ...colleague, id: 'acct-3', full_name: 'Two Factors', verified_factors: 2 },
      ]);
      render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
      await screen.findByText('New Accountant');
      expect(screen.getByText('Authenticator confirmed')).toBeTruthy();
      expect(screen.getByText('No authenticator yet')).toBeTruthy();
      expect(screen.getAllByText('Authenticator not confirmed')).toHaveLength(2);
      // exactly one Confirm button: the colleague with exactly one factor
      expect(screen.getAllByRole('button', { name: 'Confirm authenticator' })).toHaveLength(1);
    });

    it('needs a reason and a confirmation, then calls the server and refreshes', async () => {
      api.listStaff.mockResolvedValue([{ ...admin, mfa_confirmed: true, verified_factors: 1 }, colleague]);
      api.confirmAuthenticator.mockResolvedValue({ user_id: 'acct-1', pinned: true });
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
      await screen.findByText('New Accountant');

      fireEvent.click(screen.getByRole('button', { name: 'Confirm authenticator' }));
      expect(await screen.findByText(/Write a reason in the reason box first/)).toBeTruthy();
      expect(api.confirmAuthenticator).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('New Accountant reason'), { target: { value: 'checked in person' } });
      fireEvent.click(screen.getByRole('button', { name: 'Confirm authenticator' }));
      await waitFor(() => expect(api.confirmAuthenticator).toHaveBeenCalledWith('acct-1', 'checked in person'));
      expect(confirm).toHaveBeenCalled();
      expect(await screen.findByText('Authenticator confirmed.')).toBeTruthy();
      expect(api.listStaff.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('shows nothing about authenticators before the migration adds the fields', async () => {
      render(<StaffAccessPanel lang="en" currentUserId="admin-1" />);
      await screen.findByText('Owner Admin');
      expect(screen.queryByText('Authenticator confirmed')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Confirm authenticator' })).toBeNull();
    });
  });

  it('times each audit row in Riyadh, in Latin digits, whatever the device zone', async () => {
    // It used toLocaleString('ar-SA') in the DEVICE zone: an Arabic console in
    // London read this 00:30 Riyadh change as 9:30 PM the evening before, in
    // Arabic-Indic digits.
    const zoneBefore = process.env.TZ;
    process.env.TZ = 'Europe/London';
    try {
      api.listAudit.mockResolvedValue([{
        id: 7, target_user_id: candidate.id, target_name: 'Candidate User', target_email: null,
        target_phone: null, old_role: 'customer', new_role: 'accountant', reason: 'Finance access',
        changed_by: admin.id, changed_by_name: 'Owner Admin', changed_by_email: null,
        changed_at: '2026-11-11T21:30:00Z',
      }]);
      render(<StaffAccessPanel lang="ar" currentUserId="admin-1" />);
      expect(await screen.findByText('2026-11-12 00:30:00')).toBeTruthy();
    } finally {
      if (zoneBefore === undefined) delete process.env.TZ;
      else process.env.TZ = zoneBefore;
    }
  });
});
