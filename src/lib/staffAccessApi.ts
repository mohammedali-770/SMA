import { supabase } from './supabase';

// The full role vocabulary. admin_search_role_candidates can return an
// operations account, so this union must cover them even though the role
// editor deliberately refuses to edit those (they are managed in Accounts).
export type { UserRole } from './roles';
import type { UserRole } from './roles';
export type StaffRole = UserRole;

export interface StaffAccount {
  id: string;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  role: StaffRole;
  created_at: string;
  updated_at?: string | null;
  /**
   * admin_list_staff only (20261203120000): whether this account's authenticator
   * is the one another administrator confirmed. Without it the account holds
   * the role but no authority. Absent on search results and before the
   * migration is applied.
   */
  mfa_confirmed?: boolean;
  /** admin_list_staff only: verified second factors on the account. */
  verified_factors?: number;
  /**
   * admin_search_role_candidates only (20261214120000): what the account
   * holder cannot set, so a customer who copies a candidate's name and email
   * is still told apart (audit F-X01-002). Absent before that migration.
   */
  phone_verified?: boolean | null;
  sign_in_email?: string | null;
  sign_in_email_confirmed?: boolean | null;
}

/** What staff_mfa_status() answers for the signed-in caller. */
export interface StaffMfaStatus {
  role: StaffRole;
  pinned: boolean;
  verified_factors: number;
}

export interface RoleAuditEntry {
  id: number;
  target_user_id: string | null;
  target_name: string | null;
  target_email: string | null;
  target_phone: string | null;
  old_role: StaffRole;
  new_role: StaffRole;
  reason: string;
  changed_by: string | null;
  changed_by_name: string | null;
  changed_by_email: string | null;
  changed_at: string;
}

function unwrap<T>(result: { data: unknown; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export const staffAccess = {
  async listStaff(): Promise<StaffAccount[]> {
    return unwrap<StaffAccount[]>(await supabase.rpc('admin_list_staff'));
  },

  async searchCandidates(query: string, limit = 20): Promise<StaffAccount[]> {
    return unwrap<StaffAccount[]>(await supabase.rpc('admin_search_role_candidates', {
      p_query: query,
      p_limit: limit,
    }));
  },

  async setRole(userId: string, role: StaffRole, reason: string): Promise<{ id: string; role: StaffRole; changed: boolean }> {
    return unwrap(await supabase.rpc('admin_set_user_role', {
      p_user_id: userId,
      p_role: role,
      p_reason: reason,
    }));
  },

  /**
   * Confirm a colleague's authenticator (admin_pin_staff_factor). Server rules:
   * the caller is a confirmed admin at AAL2, never for themselves, and the
   * target holds exactly one verified TOTP factor.
   */
  async confirmAuthenticator(userId: string, reason: string): Promise<{ user_id: string; pinned: boolean }> {
    return unwrap(await supabase.rpc('admin_pin_staff_factor', {
      p_user_id: userId,
      p_reason: reason,
    }));
  },

  async listAudit(limit = 50): Promise<RoleAuditEntry[]> {
    return unwrap<RoleAuditEntry[]>(await supabase.rpc('admin_list_role_change_audit', { p_limit: limit }));
  },
};
