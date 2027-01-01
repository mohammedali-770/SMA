/**
 * Supabase client for React Native / Expo.
 *
 * Differences from the web client (src/lib/supabase.ts in the web app):
 *  - Session is persisted in the DEVICE KEYSTORE via `secureSessionStorage`,
 *    not in browser localStorage (which does not exist in React Native) and no
 *    longer in AsyncStorage: the blob holds the refresh token, and AsyncStorage
 *    travels in device backups. See that module for the trade-offs.
 *  - `detectSessionInUrl: false` — there is no URL/hash to parse on native;
 *    leaving it on throws in RN.
 *  - `react-native-url-polyfill/auto` is imported first so supabase-js's use of
 *    the WHATWG `URL` API works on Hermes.
 *  - Token auto-refresh is tied to app foreground/background via AppState.
 *  - Database READS time out (`readTimeoutFetch`). Nothing underneath does:
 *    React Native's Android networking sets no timeout and supabase-js adds
 *    none, so a stalled catalogue read left the first screen on a spinner with
 *    no Retry. Writes, RPCs, Edge Functions and auth calls pass through it
 *    untouched; see that module for why each is excluded.
 *  - A failed session REFRESH removes the sign-in only when Auth itself refuses
 *    it (`refreshGuardFetch`), not when a gateway or a rate limit answers.
 *
 * The security model is identical to the web app: the app holds only the anon
 * key and every request is authorized by Postgres RLS. No service-role key and
 * no provider secret ever lives here.
 */
import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, SUPABASE_PUBLIC_KEY, isSupabaseConfigured } from './env';
import { readTimeoutFetch } from './readTimeoutFetch';
import { guardSessionRefresh } from './refreshGuardFetch';
import { sessionStorage } from './secureSessionStorage';
import { AUTH_SESSION_STORAGE_KEY } from './storageKeys';

if (!isSupabaseConfigured) {
  // Surfaced once at startup. The app cannot load real data without these; the
  // UI shows a clear error state instead of crashing.
  console.warn(
    '[Spicy Meal] Supabase env not set (EXPO_PUBLIC_SUPABASE_URL / ' +
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY). Copy .env.example to .env.local and fill it in.',
  );
}

export const supabase = createClient(
  SUPABASE_URL || 'http://localhost',
  SUPABASE_PUBLIC_KEY || 'public-anon-key',
  {
    auth: {
      storage: sessionStorage,
      storageKey: AUTH_SESSION_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch: guardSessionRefresh(readTimeoutFetch) },
  },
);

/** The stored session as text, also when supabase-js could not refresh it. */
export const readStoredSession = () => sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);

// Refresh the session only while the app is in the foreground. Supabase's RN
// guide recommends this so tokens don't refresh in the background needlessly.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
});

export { isSupabaseConfigured };
