import { beforeEach, describe, expect, it } from 'vitest';

import { fetchLog, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * payment-return, driven through the REAL handler (audit F-DYN-deno-001).
 * returnLink.test.ts tests the pure link builder; this runs the page.
 *
 * The page Moyasar sends the customer's browser back to. It marks NOTHING
 * paid: it makes no request and touches no table, and it only ever links to
 * the app's fixed scheme, forwarding at most one strict UUID. Every other
 * query parameter, Moyasar's unsigned `id` included, is ignored.
 */

const SESSION = '3f2a6c1e-8b4d-4e5f-9a0b-1c2d3e4f5a6b';
const ORDER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  stubFetch();
});

const handler = () => loadHandler('payment-return', () => import('../payment-return/index.ts'));

async function page(query: string, method = 'GET') {
  const res = await send(await handler(), 'payment-return', { method, query });
  // No provider call, no database read or write, whatever the query.
  expect(fetchLog).toHaveLength(0);
  expect(db.rpcLog).toHaveLength(0);
  expect(db.writes).toHaveLength(0);
  return res;
}

/** Every href and refresh target on the page. */
function targets(html: string): string[] {
  return [...html.matchAll(/(?:href="|url=)([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}

describe('payment-return', () => {
  it('answers a preflight', async () => {
    expect((await page('', 'OPTIONS')).status).toBe(200);
  });

  it('bounces a session back into the app, and serves HTML the platform will not rewrite', async () => {
    const res = await page(`?session=${SESSION}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/HTML; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(targets(res.text)).toEqual([
      `spicymeal://payment/return?session=${SESSION}`,
      `spicymeal://payment/return?session=${SESSION}`,
    ]);
  });

  it('forwards a legacy order id, and prefers the session when both are given', async () => {
    expect(targets((await page(`?order=${ORDER}`)).text)[0]).toBe(
      `spicymeal://payment/return?order=${ORDER}`,
    );
    expect(targets((await page(`?order=${ORDER}&session=${SESSION}`)).text)[0]).toBe(
      `spicymeal://payment/return?session=${SESSION}`,
    );
  });

  it('ignores Moyasar’s appended id and status, even after a second "?"', async () => {
    for (const q of [
      `?session=${SESSION}?id=pay_fixture&status=paid&message=APPROVED`,
      `?session=${SESSION}&id=pay_fixture%22%3E%3Cscript%3E&status=paid&message=APPROVED`,
    ]) {
      const res = await page(q);
      expect(targets(res.text)[0]).toBe(`spicymeal://payment/return?session=${SESSION}`);
      expect(res.text).not.toContain('pay_fixture');
      expect(res.text).not.toContain('APPROVED');
      expect(res.text).not.toContain('<script>');
    }
  });

  it('never links anywhere but the fixed scheme, and never reflects a non-UUID value', async () => {
    for (const q of [
      '?session=https://evil.example/',
      '?order=%22%3E%3Cscript%3Ealert(1)%3C/script%3E',
      '?session=not-a-uuid&order=javascript:alert(1)',
      '?next=https://evil.example/',
      '',
    ]) {
      const res = await page(q);
      expect(res.status).toBe(200);
      for (const t of targets(res.text)) expect(t).toBe('spicymeal://payment/return');
      expect(res.text).not.toContain('evil.example');
      expect(res.text).not.toContain('<script>');
      expect(res.text).not.toContain('javascript:');
    }
  });
});
