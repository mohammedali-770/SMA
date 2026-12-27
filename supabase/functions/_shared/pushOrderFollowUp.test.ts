import { beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';

/**
 * The post-order message through the REAL push-dispatch handler
 * (docs/ORDER_FOLLOW_UPS.md). Which message is due, and that a token works once, is
 * the database's decision (supabase/tests/order_follow_ups_test.sql). Pinned here:
 * the caller chooses nothing, the copy, what a tap carries, and how a row is closed.
 */
vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

const ORDER = 'a1b2c3d4-0000-4000-8000-000000000001';
const TOKEN = 'a1b2c3d4-0000-4000-8000-0000000000aa';
type Message = { to: string; title: string; body: string; data: Record<string, string> };

let db: FakeDb;
let sent: Message[];
let finished: unknown[];
let expoOk: boolean;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: '{"default":"sb_secret_fixture0000"}',
  });
  db.rows('integration_settings').push({
    provider_type: 'push',
    enabled: true,
    provider_name: 'expo',
    public_config: { provider: 'expo' },
    secret_config: {},
  });
  for (const [customer_id, tag, over] of [
    ['c1', 'ar', { lang: 'ar' }],
    ['c1', 'en', {}],
    ['c1', 'silenced', { order_updates_enabled: false }],
    ['c1', 'gone', { is_active: false }],
    ['c2', 'stranger', {}],
  ] as [string, string, Row][]) {
    db.rows('push_devices').push({
      id: tag,
      customer_id,
      expo_push_token: tag,
      lang: 'en',
      is_active: true,
      order_updates_enabled: true,
      ...over,
    });
  }
  sent = [];
  finished = [];
  expoOk = true;
  db.rpcs.finish_order_follow_up = (_db, args) => {
    finished.push(args.p_result);
    return true;
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const messages = JSON.parse(String(init.body)) as Message[];
      sent.push(...messages);
      return new Response(
        JSON.stringify({ data: messages.map(() => ({ status: expoOk ? 'ok' : 'error' })) }),
        { status: 200 },
      );
    }),
  );
});

function due(step: string | null, over: Row = {}) {
  db.rpcs.claim_order_follow_up = (_db, args) =>
    step && args.p_order_id === ORDER && args.p_token === TOKEN
      ? { step, customer_id: 'c1', branch_ar: 'الناصرة', branch_en: 'Nasserah', ...over }
      : null;
}

async function call(body: Record<string, unknown> = {}) {
  const handler = await loadHandler('push-dispatch', () => import('../push-dispatch/index.ts'));
  const res = await handler(
    new Request('https://project.example/functions/v1/push-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'order_follow_up', orderId: ORDER, token: TOKEN, ...body }),
    }),
  );
  return { status: res.status, body: (await res.json()) as Row };
}

describe('order_follow_up', () => {
  it.each([
    [
      'rate_app',
      'قيّم تطبيق سبايسي ميل، رأيك يهمنا.',
      { type: 'order', orderId: ORDER, followUp: 'rate_app' },
    ],
    ['survey', 'ثلاثة أسئلة سريعة تساعدنا نتحسن.', { type: 'order', orderId: ORDER, followUp: 'survey' }],
    [
      'google_review',
      'ولا تنسى تقيمنا على قوقل ماب.',
      { type: 'order', orderId: ORDER, followUp: 'google_review' },
    ],
    ['thanks', 'كيف كان طلبك من فرع الناصرة؟', { type: 'thanks' }],
  ])('sends %s to the customer’s own reachable phones', async (step, arabic, data) => {
    due(step);
    expect((await call()).body).toEqual({ status: 'ok', send_status: 'sent' });
    expect(sent.map((m) => m.to)).toEqual(['ar', 'en']);
    expect(sent[0].body).toBe(arabic);
    expect(sent[0].data).toEqual(data);
    expect(finished).toEqual(['sent']);
  });

  it('sends nothing for a token the database does not know, or a malformed one', async () => {
    due('thanks');
    expect((await call({ token: ORDER })).body).toEqual({ status: 'skipped' });
    expect((await call({ token: 'x' })).status).toBe(400);
    expect(sent).toEqual([]);
  });

  it('takes nothing from the request but the order and the token', async () => {
    due('thanks');
    await call({ step: 'rate_app', customer_id: 'c2', titleEn: 'spoof' });
    expect(sent.map((m) => m.to)).toEqual(['ar', 'en']);
    expect(sent[1].body).toBe('How was your order from our Nasserah branch?');
  });

  it('records a customer with no phone, and a send Expo refused', async () => {
    due('survey', { customer_id: 'nobody' });
    await call();
    due('survey');
    expoOk = false;
    await call();
    expect(finished).toEqual(['no_targets', 'failed']);
  });

  it('sends nothing while push is switched off', async () => {
    due('thanks');
    db.rows('integration_settings')[0].enabled = false;
    expect((await call()).body.status).toBe('disabled');
    expect(sent).toEqual([]);
  });
});
