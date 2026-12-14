import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';
import { hmacSha256Hex } from './whatsapp.ts';

/**
 * whatsapp-webhook, driven through its REAL handler (audit F-DYN-deno-001).
 *
 * `verify_jwt = false`: Meta calls it, so the two checks in the handler are the
 * only gate. GET is the subscription handshake (verify token), POST carries
 * delivery reports (app-secret HMAC in `x-hub-signature-256`). Both must fail
 * closed when their secret is absent. webhookReliabilityWiring.test.ts pins the
 * RPC-error logging as text; this runs the gate:
 *   - GET echoes `hub.challenge` only for mode=subscribe and the exact token;
 *     a wrong, empty or unconfigured token is 403 and echoes nothing;
 *   - POST with no app secret configured is 503, unsigned or mis-signed is
 *     401, and none of them records a row;
 *   - a signed status callback records one sanitized row per status;
 *   - PUT is 405.
 *
 * No outbound call is ever made: fetch is a stub that throws.
 */

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

const APP_SECRET = 'meta_app_secret_fixture0000';
const VERIFY_TOKEN = 'meta_verify_token_fixture0000';
const URL_BASE = 'https://project.example/functions/v1/whatsapp-webhook';

let db: FakeDb;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
  });
  db.rows('integration_settings').push({
    provider_type: 'whatsapp',
    enabled: true,
    provider_name: 'meta',
    public_config: {},
    secret_config: { app_secret: APP_SECRET, webhook_verify_token: VERIFY_TOKEN },
  });
  db.rpcs.record_whatsapp_message = () => null;
  fetchSpy = vi.fn(async (url: unknown) => {
    throw new Error(`unexpected fetch ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () => loadHandler('whatsapp-webhook', () => import('../whatsapp-webhook/index.ts'));

async function get(params: Record<string, string>): Promise<Response> {
  const q = new URLSearchParams(params).toString();
  return (await handler())(new Request(`${URL_BASE}?${q}`, { method: 'GET' }));
}

async function post(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return (await handler())(new Request(URL_BASE, { method: 'POST', headers, body }));
}

async function signed(body: string, secret = APP_SECRET): Promise<Response> {
  return post(body, { 'x-hub-signature-256': `sha256=${await hmacSha256Hex(body, secret)}` });
}

const STATUS_BODY = JSON.stringify({
  entry: [
    {
      changes: [
        {
          value: {
            statuses: [
              { id: 'wamid.fixture1', status: 'delivered', recipient_id: '966500000000' },
              {
                id: 'wamid.fixture2',
                status: 'failed',
                recipient_id: '966500000000',
                errors: [{ code: 131047, title: 'x' }],
              },
            ],
          },
        },
      ],
    },
  ],
});

function recorded() {
  return db.rpcLog.filter((c) => c.name === 'record_whatsapp_message');
}

describe('whatsapp-webhook GET (subscription handshake)', () => {
  const challenge = 'challenge-1234';

  it('echoes the challenge for mode=subscribe and the configured token', async () => {
    const res = await get({
      'hub.mode': 'subscribe',
      'hub.verify_token': VERIFY_TOKEN,
      'hub.challenge': challenge,
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(challenge);
  });

  it('refuses a wrong token with 403 and does not echo the challenge', async () => {
    const res = await get({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'wrong',
      'hub.challenge': challenge,
    });
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain(challenge);
  });

  it('refuses the right token under another mode with 403', async () => {
    const res = await get({
      'hub.mode': 'unsubscribe',
      'hub.verify_token': VERIFY_TOKEN,
      'hub.challenge': challenge,
    });
    expect(res.status).toBe(403);
  });

  it('refuses an empty token when none is configured (no empty-equals-empty pass)', async () => {
    db.rows('integration_settings')[0].secret_config = { app_secret: APP_SECRET };
    const res = await get({ 'hub.mode': 'subscribe', 'hub.verify_token': '', 'hub.challenge': challenge });
    expect(res.status).toBe(403);
  });

  it('refuses when the integration row cannot be read', async () => {
    db.failTables.integration_settings = { message: 'down' };
    const res = await get({
      'hub.mode': 'subscribe',
      'hub.verify_token': VERIFY_TOKEN,
      'hub.challenge': challenge,
    });
    expect(res.status).toBe(403);
  });
});

describe('whatsapp-webhook POST gate', () => {
  it('refuses PUT with 405', async () => {
    const res = await (await handler())(new Request(URL_BASE, { method: 'PUT', body: '{}' }));
    expect(res.status).toBe(405);
  });

  it('answers 503 when no app secret is configured, even for a "signed" body', async () => {
    db.rows('integration_settings')[0].secret_config = { webhook_verify_token: VERIFY_TOKEN };
    const res = await signed(STATUS_BODY, APP_SECRET);
    expect(res.status).toBe(503);
    expect(recorded()).toEqual([]);
  });

  it('refuses an unsigned callback with 401 and records nothing', async () => {
    const res = await post(STATUS_BODY);
    expect(res.status).toBe(401);
    expect(recorded()).toEqual([]);
  });

  it('refuses a callback signed with another secret with 401', async () => {
    const res = await signed(STATUS_BODY, 'another-secret');
    expect(res.status).toBe(401);
    expect(recorded()).toEqual([]);
  });

  it('refuses a bare hex digest without the sha256= prefix', async () => {
    const res = await post(STATUS_BODY, {
      'x-hub-signature-256': await hmacSha256Hex(STATUS_BODY, APP_SECRET),
    });
    expect(res.status).toBe(401);
    expect(recorded()).toEqual([]);
  });
});

describe('whatsapp-webhook POST after a valid signature', () => {
  it('records one sanitized row per delivery status', async () => {
    const res = await signed(STATUS_BODY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
    const calls = recorded();
    expect(calls).toHaveLength(2);
    expect(calls[0].args).toMatchObject({
      p_phone: '+966500000000',
      p_message_type: 'status',
      p_template_name: null,
      p_provider_message_id: 'wamid.fixture1',
      p_provider_status: 'delivered',
    });
    expect(calls[1].args).toMatchObject({ p_provider_status: 'failed', p_error_code: '131047' });
    // The raw row keeps only status, id and error code.
    expect(Object.keys(calls[1].args.p_raw as object).sort()).toEqual(['error_code', 'id', 'status']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('still answers 200 to Meta when the record RPC fails', async () => {
    db.rpcErrors.record_whatsapp_message = { message: 'permission denied', code: '42501' };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await signed(STATUS_BODY);
    expect(res.status).toBe(200);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('accepts a signed body that is not JSON without recording anything', async () => {
    const res = await signed('not json');
    expect(res.status).toBe(200);
    expect(recorded()).toEqual([]);
  });
});
