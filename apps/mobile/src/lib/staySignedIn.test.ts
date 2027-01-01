/**
 * The app must not sign a customer out by itself, and an update must not either
 * (owner request, 2027-01-01). These run the REAL supabase-js client, so a
 * library update that changes what ends a session fails here first.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { guardSessionRefresh, isAuthRefusal } from './refreshGuardFetch';
import { resolveStartSession, storedUserId } from './startSession';
import { AUTH_SESSION_STORAGE_KEY } from './storageKeys';

const PRODUCTION_URL = 'https://wxfmmnihidsdyemasstf.supabase.co';
const jwt = (exp: number) =>
  [{ alg: 'HS256', typ: 'JWT' }, { sub: 'user-a', exp }, 'x']
    .map((p) => Buffer.from(JSON.stringify(p)).toString('base64url'))
    .join('.');
/** A session from a visit two hours ago: the access token has run out. */
const stored = () => {
  const exp = Math.floor(Date.now() / 1000) - 3600;
  return JSON.stringify({
    access_token: jwt(exp),
    refresh_token: 'refresh-a',
    expires_at: exp,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: 'user-a' },
  });
};

/** Opens the app two hours later against a server that answers `reply`. */
async function openApp(reply: () => Promise<Response>, guarded = true) {
  const mem = new Map([[AUTH_SESSION_STORAGE_KEY, stored()]]);
  const storage = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  };
  const fetch = guarded ? guardSessionRefresh(reply) : reply;
  const client = createClient(PRODUCTION_URL, 'anon', {
    auth: {
      storage,
      storageKey: AUTH_SESSION_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch },
  });
  const events: string[] = [];
  client.auth.onAuthStateChange((e) => void events.push(e));
  const started = resolveStartSession({
    getSession: async () => {
      const { data, error } = await client.auth.getSession();
      return { userId: data.session?.user?.id ?? null, error };
    },
    isRetryable: isAuthRetryableFetchError,
    readStored: () => storage.getItem(AUTH_SESSION_STORAGE_KEY),
  });
  await vi.advanceTimersByTimeAsync(40_000);
  await client.auth.stopAutoRefresh();
  return { session: await started, kept: mem.has(AUTH_SESSION_STORAGE_KEY), events };
}

const json = (status: number, body: unknown) => async () =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const html = (status: number) => async () => new Response('<html>busy</html>', { status });
const offline = async () => {
  throw new TypeError('Network request failed');
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('opening the app after the access token ran out', () => {
  it.each([
    ['there is no connection', offline],
    ['a gateway answers 429 with a page (seen 2026-12-31)', html(429)],
    ['Auth limits requests', json(429, { error_code: 'over_request_rate_limit', msg: 'slow down' })],
    ['a gateway answers 403 with a page', html(403)],
    ['a gateway answers 401 without an Auth code', json(401, { message: 'Invalid API key' })],
    ['the server is down', html(503)],
  ])('keeps the customer signed in when %s', async (_name, reply) => {
    const { session, kept, events } = await openApp(reply);
    expect(session).toEqual({ userId: 'user-a', ready: false });
    expect(kept).toBe(true);
    expect(events).not.toContain('SIGNED_OUT');
  });

  it('signs out when Auth itself refuses the session', async () => {
    const { session, kept, events } = await openApp(
      json(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }),
    );
    expect(session).toBeNull();
    expect(kept).toBe(false);
    expect(events).toContain('SIGNED_OUT');
  });

  it('is what the guard is for: without it the 429 page deletes the session', async () => {
    expect((await openApp(html(429), false)).kept).toBe(false);
  });
});

describe('guardSessionRefresh', () => {
  it('leaves every other request alone', async () => {
    const res = new Response('<html>', { status: 429 });
    const guarded = guardSessionRefresh(async () => res);
    expect(await guarded(`${PRODUCTION_URL}/auth/v1/otp`)).toBe(res);
    expect(await guarded(`${PRODUCTION_URL}/auth/v1/token?grant_type=password`)).toBe(res);
  });

  it('knows a refusal by its code, whichever field Auth puts it in', () => {
    expect(isAuthRefusal(400, '{"code":"session_expired"}')).toBe(true);
    expect(isAuthRefusal(403, '{"error_code":"user_banned"}')).toBe(true);
    expect(isAuthRefusal(400, '{"error":"invalid_grant"}')).toBe(true);
    expect(isAuthRefusal(400, 'null')).toBe(false);
  });
});

describe('storedUserId', () => {
  it('needs a whole session', () => {
    expect(storedUserId(stored())).toBe('user-a');
    expect(storedUserId('{"user":{"id":"user-a"}}')).toBeNull();
    expect(storedUserId('{"user":')).toBeNull();
    expect(storedUserId(null)).toBeNull();
  });
});

describe('an app update keeps the sign-in', () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const code = (rel: string) => strip(readFileSync(resolve(__dirname, '..', rel), 'utf8'));

  it('looks for it under the name every installed version used', () => {
    expect(AUTH_SESSION_STORAGE_KEY).toBe('sb-wxfmmnihidsdyemasstf-auth-token');
  });

  it('keeps the client options a session depends on', () => {
    const src = code('lib/supabase.ts');
    for (const line of [
      'storage: sessionStorage,',
      'storageKey: AUTH_SESSION_STORAGE_KEY,',
      'autoRefreshToken: true,',
      'persistSession: true,',
    ]) {
      expect(src).toContain(line);
    }
  });

  it('keeps reading sign-ins from the places earlier versions wrote them', () => {
    const src = code('lib/secureSessionStorage.ts');
    expect(src).toContain('createChunkedSecureStorage({ secure: keystore, legacy: asyncStorage })');
    expect(src).toContain('keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,');
    expect(src).not.toContain('keychainService');
  });

  it('does not read a launch without a connection as a sign-out', () => {
    expect(code('services/api.ts')).toContain("if (event === 'INITIAL_SESSION' && !session) return;");
  });
});

describe('signing out from Profile', () => {
  it('takes two steps: the button asks, and only the dialog signs out', () => {
    const src = readFileSync(resolve(__dirname, '../features/profile/ProfileScreen.tsx'), 'utf8');
    expect(src).toContain('onPress={() => setConfirmingSignOut(true)}');
    expect(src).toMatch(
      /visible=\{confirmingSignOut\}[\s\S]*onConfirm=\{\(\) => \{ void confirmSignOut\(\); \}\}/,
    );
    expect(src.match(/await signOut\(\)/g)).toHaveLength(1);
  });
});
