import { beforeEach, describe, expect, it } from 'vitest';

import { fetchLog, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * payment-admin-test-return, driven through the REAL handler (audit
 * F-DYN-deno-001).
 *
 * The page an administrator's browser lands on after the sandbox invoice in
 * payment-test-config. It is informational only: whatever is appended to the
 * URL, it makes no request, touches no table, reflects nothing, and serves the
 * same fixed page.
 */

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  stubFetch();
});

const handler = () =>
  loadHandler('payment-admin-test-return', () => import('../payment-admin-test-return/index.ts'));

async function page(query: string, method = 'GET') {
  const res = await send(await handler(), 'payment-admin-test-return', { method, query });
  expect(fetchLog).toHaveLength(0);
  expect(db.rpcLog).toHaveLength(0);
  expect(db.writes).toHaveLength(0);
  return res;
}

describe('payment-admin-test-return', () => {
  it('answers a preflight', async () => {
    expect((await page('', 'OPTIONS')).status).toBe(200);
  });

  it('serves the fixed sandbox page as HTML the platform will not rewrite', async () => {
    const res = await page('');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/HTML; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.text).toContain('SANDBOX &middot; TEST');
    expect(res.text).toContain('no money was charged');
    // No link and no redirect: it sends the browser nowhere.
    expect(res.text).not.toMatch(/href=|http-equiv="refresh"|<script/i);
  });

  it('ignores every query parameter: the page is byte-identical and reflects none of it', async () => {
    const plain = (await page('')).text;
    const res = await page(
      '?id=pay_fixture&status=paid&message=%3Cscript%3Ealert(1)%3C/script%3E&invoice_id=inv_fixture',
    );
    expect(res.text).toBe(plain);
    expect(res.text).not.toContain('pay_fixture');
    expect(res.text).not.toContain('inv_fixture');
    // Any method gets the same page and changes nothing.
    expect((await page('?status=paid', 'POST')).text).toBe(plain);
  });
});
