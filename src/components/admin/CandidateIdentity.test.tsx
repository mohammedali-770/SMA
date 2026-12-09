// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { CandidateIdentity, profileEmailDiffers } from './CandidateIdentity';

afterEach(cleanup);

const real = {
  id: '0a1b2c3d-0000-0000-0000-000000000001',
  email: 'new.manager@example.test',
  phone_number: '+966500000003',
  created_at: '2026-08-02T10:00:00Z',
  phone_verified: true,
  sign_in_email: 'new.manager@example.test',
  sign_in_email_confirmed: true,
};
// A customer who copied the candidate's name and profile email.
const copy = {
  id: '9f8e7d6c-0000-0000-0000-000000000002',
  email: 'new.manager@example.test',
  phone_number: '+966500000001',
  created_at: '2026-11-30T10:00:00Z',
  phone_verified: true,
  sign_in_email: null,
  sign_in_email_confirmed: false,
};

describe('CandidateIdentity (audit F-X01-002)', () => {
  it('shows what the account holder cannot set', () => {
    render(<CandidateIdentity person={real} isRTL={false} />);
    expect(
      screen.getByText(
        'Phone +966500000003 ✓ · Sign-in email new.manager@example.test (confirmed) · Joined 2026-08-02 · ID 0a1b2c3d',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Profile email is not the sign-in email/)).toBeNull();
  });

  it('tells a copied profile apart and warns', () => {
    render(<CandidateIdentity person={copy} isRTL={false} />);
    expect(
      screen.getByText(
        'Phone +966500000001 ✓ · No sign-in email · Profile email new.manager@example.test · Joined 2026-11-30 · ID 9f8e7d6c',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Profile email is not the sign-in email: check the phone')).toBeTruthy();
  });

  it('says nothing about sign-in when the server did not send it', () => {
    const { sign_in_email: _a, sign_in_email_confirmed: _b, ...old } = copy;
    render(<CandidateIdentity person={old} isRTL={false} />);
    expect(screen.queryByText(/sign-in/i)).toBeNull();
    expect(profileEmailDiffers(old)).toBe(false);
  });

  it('compares emails without case or spaces', () => {
    expect(profileEmailDiffers({ ...real, email: ' New.Manager@Example.test ' })).toBe(false);
    expect(profileEmailDiffers({ ...real, email: 'other@example.test' })).toBe(true);
    expect(profileEmailDiffers({ ...real, email: null })).toBe(false);
  });

  it('renders in Arabic', () => {
    render(<CandidateIdentity person={copy} isRTL />);
    expect(screen.getByText('بريد الملف الشخصي ليس بريد الدخول: تحقّق من الهاتف')).toBeTruthy();
  });
});
