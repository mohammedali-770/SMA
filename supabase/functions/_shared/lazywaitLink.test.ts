import { describe, expect, it } from 'vitest';
import { linkFacts } from './lazywaitLink.ts';

const answer = {
  order_ref: 'R1',
  order_number: '#146',
  order_status_id: 'confirmed',
  order_type: 'pickup',
  customer_cell: '500000001',
  total: 45.9,
  order_date: '2026-12-31T19:24:17.638+00:00',
  order_items: [{ menu_item_id: 'a', quantity: 2, name: 'x' }],
  metadata: { app_order_number: 'SM-424' },
};

describe('linkFacts', () => {
  it('passes on only what the comparison needs', () => {
    expect(linkFacts(answer, 'R1')).toEqual({
      app_order_number: 'SM-424',
      phone: '500000001',
      order_type: 'pickup',
      total: 45.9,
      items: [{ id: 'a', quantity: 2 }],
      created_at: '2026-12-31T19:24:17.638Z',
      number: '#146',
      cancelled: false,
    });
    expect(linkFacts({ data: answer }, 'R1')).toEqual(linkFacts(answer, 'R1'));
  });
  it('refuses an answer for another order, and nonsense', () => {
    for (const bad of [answer, null, 'x', [], {}]) expect(linkFacts(bad, 'R2')).toBeNull();
  });
  it('leaves a missing or unclear field null instead of guessing', () => {
    expect(linkFacts({ order_ref: 'R1', total: 'abc', order_date: '2026-12-31 19:24:17' }, 'R1')).toEqual({
      app_order_number: null,
      phone: null,
      order_type: null,
      total: null,
      items: [],
      created_at: null,
      number: null,
      cancelled: false,
    });
  });
  it('marks a cancelled or refunded order', () => {
    expect(linkFacts({ ...answer, order_status_id: 'canceled' }, 'R1')?.cancelled).toBe(true);
    expect(linkFacts({ ...answer, is_void: true }, 'R1')?.cancelled).toBe(true);
  });
});
