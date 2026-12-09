import React from 'react';

import { StatusPill } from '../../design-system/ui/StatusPill';
import { Text } from '../../design-system/ui/Text';

/**
 * What tells two people apart in the role and comp searches (audit F-X01-002).
 *
 * A customer writes their own profile `full_name` and `email`, so a customer
 * can copy both from a staff candidate and look identical in a search. This
 * line shows what the account holder cannot set: the phone number (mirrored
 * from the verified login), the sign-in email Supabase Auth holds (unique
 * across accounts) and whether it is confirmed, the join date and the start of
 * the account id. It warns when the profile email is not the sign-in email.
 *
 * `sign_in_email` and the rest come from admin_search_role_candidates since
 * 20261214120000. Absent (an older server, or admin_list_staff), that part is
 * left out rather than shown as missing.
 */
export interface IdentityFields {
  id: string;
  email: string | null;
  phone_number: string | null;
  created_at?: string | null;
  phone_verified?: boolean | null;
  sign_in_email?: string | null;
  sign_in_email_confirmed?: boolean | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/** True when the server sent the sign-in email and the profile email differs from it. */
export function profileEmailDiffers(p: IdentityFields): boolean {
  if (p.sign_in_email === undefined) return false;
  if (!p.email?.trim()) return false;
  return !same(p.email, p.sign_in_email);
}

export const CandidateIdentity: React.FC<{ person: IdentityFields; isRTL: boolean }> = ({
  person,
  isRTL,
}) => {
  const parts: string[] = [];

  if (person.phone_number?.trim()) {
    parts.push(
      `${isRTL ? 'الهاتف' : 'Phone'} ${person.phone_number.trim()}${person.phone_verified ? ' ✓' : ''}`,
    );
  } else {
    parts.push(isRTL ? 'بلا رقم هاتف' : 'No phone');
  }

  if (person.sign_in_email !== undefined) {
    if (person.sign_in_email?.trim()) {
      const state = person.sign_in_email_confirmed
        ? isRTL
          ? 'مؤكد'
          : 'confirmed'
        : isRTL
          ? 'غير مؤكد'
          : 'not confirmed';
      parts.push(`${isRTL ? 'بريد الدخول' : 'Sign-in email'} ${person.sign_in_email.trim()} (${state})`);
    } else {
      parts.push(isRTL ? 'لا بريد للدخول' : 'No sign-in email');
    }
  }

  if (person.email?.trim() && !same(person.email, person.sign_in_email)) {
    parts.push(`${isRTL ? 'بريد الملف الشخصي' : 'Profile email'} ${person.email.trim()}`);
  }

  if (person.created_at) {
    parts.push(`${isRTL ? 'انضم' : 'Joined'} ${person.created_at.slice(0, 10)}`);
  }

  parts.push(`${isRTL ? 'المعرّف' : 'ID'} ${person.id.slice(0, 8)}`);

  return (
    <>
      <Text variant="caption" tone="tertiary" as="p" className="mt-1 break-all">
        {parts.join(' · ')}
      </Text>
      {profileEmailDiffers(person) ? (
        <div className="mt-1">
          <StatusPill
            tone="warning"
            label={
              isRTL
                ? 'بريد الملف الشخصي ليس بريد الدخول: تحقّق من الهاتف'
                : 'Profile email is not the sign-in email: check the phone'
            }
          />
        </div>
      ) : null}
    </>
  );
};
