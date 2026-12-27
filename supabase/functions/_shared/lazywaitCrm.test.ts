import { afterEach, describe, expect, it, vi } from 'vitest';
import { findCrmCustomer, matchCrmCustomer } from './lazywaitCrm.ts';

const cfg = { baseUrl: 'https://apiv2.lazywait.com/v1', clientId: 'c', apiToken: 't' };
const PHONE = '+966500000001';
const row = { id: 'A1', name: 'Registered Name', phone: '500000001' };

function answer(body: unknown, status = 200) {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
}
afterEach(() => vi.unstubAllGlobals());

describe('matchCrmCustomer', () => {
  it('finds the row in a bare list and in the usual wrappers', () => {
    for (const data of [
      [row],
      { customers: [row] },
      { data: [row] },
      { data: { customers: [row] } },
      { results: [row] },
    ]) {
      expect(matchCrmCustomer(data, PHONE)).toEqual({
        customer: { id: 'A1', name: 'Registered Name' },
        outcome: 'matched',
      });
    }
  });

  it('accepts the stored number in any Saudi form', () => {
    for (const phone of ['500000001', '0500000001', '966500000001', '+966 50 000 0001']) {
      expect(matchCrmCustomer([{ ...row, phone }], PHONE).customer?.id).toBe('A1');
    }
  });

  it('never takes a row whose number is not the whole number', () => {
    const others = [
      { ...row, phone: '500000012' },
      { ...row, phone: '50000000' },
      { ...row, phone: '5000000011' },
    ];
    expect(matchCrmCustomer(others, PHONE)).toEqual({ customer: null, outcome: 'no_match' });
    expect(matchCrmCustomer([...others, { ...row, id: 'B2' }], PHONE).customer?.id).toBe('B2');
  });

  it('refuses the same local number under another country code', () => {
    expect(matchCrmCustomer([{ ...row, country_code: '+971' }], PHONE).customer).toBeNull();
    expect(matchCrmCustomer([{ ...row, country_code: '+966' }], PHONE).customer?.id).toBe('A1');
  });

  it('reads the customer_* field names, and a match with no name gives a null name', () => {
    expect(
      matchCrmCustomer([{ customer_id: 7, customer_name: 'N', customer_cell: '500000001' }], PHONE).customer,
    ).toEqual({ id: '7', name: 'N' });
    expect(matchCrmCustomer([{ ...row, name: '  ' }], PHONE).customer).toEqual({ id: 'A1', name: null });
  });

  it('tells an empty list from an answer it cannot read', () => {
    expect(matchCrmCustomer([], PHONE).outcome).toBe('no_match');
    expect(matchCrmCustomer({ ok: true }, PHONE).outcome).toBe('unexpected_response');
    expect(matchCrmCustomer([{ id: 'A1', name: 'N' }], PHONE).outcome).toBe('unexpected_response');
    expect(matchCrmCustomer(null, PHONE).outcome).toBe('unexpected_response');
  });
});

describe('findCrmCustomer', () => {
  it('searches with the LOCAL number, because +966 finds nothing', async () => {
    const f = answer([row]);
    expect((await findCrmCustomer(cfg, PHONE, 1000)).outcome).toBe('matched');
    const url = new URL(f.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/v1/crm/customers/search');
    expect(url.searchParams.get('query')).toBe('500000001');
    expect((f.mock.calls[0][1] as RequestInit).method).toBe('GET');
  });

  it('makes no request without a Saudi number', async () => {
    const f = answer([row]);
    expect(await findCrmCustomer(cfg, null, 1000)).toEqual({ customer: null, outcome: 'no_local_number' });
    expect(await findCrmCustomer(cfg, '+971501234567', 1000)).toEqual({
      customer: null,
      outcome: 'no_local_number',
    });
    expect(f).not.toHaveBeenCalled();
  });

  it('answers "no customer" on a refusal, a network fault and a bad config, without throwing', async () => {
    answer({ message: 'module off' }, 403);
    expect(await findCrmCustomer(cfg, PHONE, 1000)).toEqual({ customer: null, outcome: 'http_403' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom')));
    expect(await findCrmCustomer(cfg, PHONE, 1000)).toEqual({ customer: null, outcome: 'network_error' });
    expect(await findCrmCustomer({ ...cfg, baseUrl: '' }, PHONE, 1000)).toEqual({
      customer: null,
      outcome: 'error',
    });
  });

  it('gives up at the time limit', async () => {
    vi.stubGlobal(
      'fetch',
      (_u: string, init: RequestInit) =>
        new Promise((_r, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        }),
    );
    expect(await findCrmCustomer(cfg, PHONE, 20)).toEqual({ customer: null, outcome: 'timeout' });
  });
});
