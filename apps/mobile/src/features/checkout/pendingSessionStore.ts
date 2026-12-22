/**
 * Thin AsyncStorage wrappers for the pending checkout session. Kept separate from
 * pendingSession.ts so the recovery LOGIC stays pure/unit-testable while the
 * storage side-effects live here. Never throws — a storage hiccup must not break
 * checkout (worst case: recovery no-ops and the existing server-side guards hold).
 *
 * ONE POINTER PER ACCOUNT (audit H07, F-MCO-01-S001, F-MCO-02-S001,
 * F-MCO-02-001). The pointer used to be a single device-wide key, so a checkout
 * left open by one account on a shared phone was resumed by the next account to
 * sign in, and recovery runs before every order, cash included. It is now keyed
 * by the signed-in user id: another account never reads it, and the account
 * that began the payment still finds it after signing out and back in, which is
 * the point of keeping it (a captured payment still opens its receipt).
 *
 * Without a user id every function is a no-op that finds nothing: there is no
 * account to resume a payment for.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  LEGACY_PENDING_SESSION_KEY,
  parsePendingSession,
  pendingSessionKey,
  serializePendingSession,
  type PendingSession,
} from './pendingSession';

/**
 * `cartKey` names the order this checkout is for, and `checkoutKey` the order
 * details it was begun with (checkoutSessionKey). Omitted when resuming (or
 * from the payment return link), the keys already saved for the SAME session
 * are kept, so resuming never makes an old checkout look like the current
 * cart's.
 */
export async function savePendingSession(
  userId: string | null | undefined,
  sessionId: string,
  at: number,
  cartKey?: string | null,
  checkoutKey?: string | null,
  cartPrint?: string | null,
): Promise<void> {
  if (!userId) return;
  try {
    const storageKey = pendingSessionKey(userId);
    let key = cartKey ?? null;
    let cKey = checkoutKey ?? null;
    let print = cartPrint ?? null;
    if (cartKey === undefined || checkoutKey === undefined || cartPrint === undefined) {
      const prev = parsePendingSession(await AsyncStorage.getItem(storageKey));
      const same = prev && prev.sessionId === sessionId ? prev : null;
      if (cartKey === undefined) key = same?.cartKey ?? null;
      if (checkoutKey === undefined) cKey = same?.checkoutKey ?? null;
      if (cartPrint === undefined) print = same?.cartPrint ?? null;
    }
    await AsyncStorage.setItem(storageKey, serializePendingSession(sessionId, at, key, cKey, print));
  } catch {
    /* ignore */
  }
}

/**
 * The signed-in account's pointer. A record under the old device-wide key,
 * written by a build before this change, is moved into this account's slot
 * once and removed. It may belong to another account; recovery then gets
 * payment-verify's not-found answer and drops it, exactly as it did before.
 * Dropping it unread instead could lose a captured payment of THIS account.
 */
export async function loadPendingSession(userId: string | null | undefined): Promise<PendingSession | null> {
  if (!userId) return null;
  try {
    const own = parsePendingSession(await AsyncStorage.getItem(pendingSessionKey(userId)));
    if (own) return own;
    const legacyRaw = await AsyncStorage.getItem(LEGACY_PENDING_SESSION_KEY);
    if (legacyRaw === null) return null;
    const legacy = parsePendingSession(legacyRaw);
    if (legacy) {
      await AsyncStorage.setItem(
        pendingSessionKey(userId),
        serializePendingSession(legacy.sessionId, legacy.at, legacy.cartKey ?? null, legacy.checkoutKey ?? null),
      );
    }
    await AsyncStorage.removeItem(LEGACY_PENDING_SESSION_KEY);
    return legacy;
  } catch {
    return null;
  }
}

export async function clearPendingSession(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(pendingSessionKey(userId));
  } catch {
    /* ignore */
  }
}

/**
 * At sign-out: remove the old device-wide record, which has no owner and would
 * otherwise be adopted by whichever account signs in next. The signed-out
 * account's OWN pointer is kept on purpose: no other account can read it, and
 * it still resolves that account's payment when it signs back in. Account
 * deletion removes it (clearPendingSession).
 */
export async function clearUnownedPendingSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LEGACY_PENDING_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** The three operations bound to one account, for callers that hold a user id. */
export interface PendingSessionStore {
  load: () => Promise<PendingSession | null>;
  save: (sessionId: string, at: number, cartKey?: string | null, checkoutKey?: string | null, cartPrint?: string | null) => Promise<void>;
  clear: () => Promise<void>;
}

export function pendingSessionStoreFor(userId: string | null | undefined): PendingSessionStore {
  return {
    load: () => loadPendingSession(userId),
    save: (sessionId, at, cartKey, checkoutKey, cartPrint) =>
      savePendingSession(userId, sessionId, at, cartKey, checkoutKey, cartPrint),
    clear: () => clearPendingSession(userId),
  };
}
