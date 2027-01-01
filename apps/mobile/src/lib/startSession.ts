/**
 * Who is signed in when the app opens.
 *
 * `getSession()` answers `null` both when nobody is signed in and when the
 * stored session could not be refreshed because there is no connection. The app
 * used to read the two alike, so opening it offline an hour after the last
 * visit showed a signed-in customer the guest screens.
 *
 * With a retryable error the session is still in storage (supabase-js removes it
 * only when Auth refuses it), so the customer stays signed in with
 * `ready: false` until the first refresh succeeds. Pure: reads are injected.
 */
export interface StartedSession {
  userId: string;
  /** False while the session still has to be refreshed before requests work. */
  ready: boolean;
}

export async function resolveStartSession(deps: {
  getSession: () => Promise<{ userId: string | null; error: unknown }>;
  isRetryable: (error: unknown) => boolean;
  readStored: () => Promise<string | null>;
}): Promise<StartedSession | null> {
  const { userId, error } = await deps.getSession();
  if (userId) return { userId, ready: true };
  if (!error || !deps.isRetryable(error)) return null;
  const stored = storedUserId(await deps.readStored());
  return stored ? { userId: stored, ready: false } : null;
}

/** The user id inside the JSON supabase-js stores, or null. */
export function storedUserId(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { refresh_token?: unknown; user?: { id?: unknown } } | null;
    const id = parsed?.user?.id;
    return parsed?.refresh_token && typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}
