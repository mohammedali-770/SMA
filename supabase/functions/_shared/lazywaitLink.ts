/**
 * What the database needs to decide whether one Lazywait order is an order of ours
 * whose answer was lost (record_pos_link_check). Pure: names in, facts out. A field
 * that is missing stays null, and a null never matches.
 *
 * Returns null when the answer is not the order asked about.
 */
export function linkFacts(data: unknown, ref: string): Record<string, unknown> | null {
  const body = record(data);
  const order = isRecord(body.data) ? body.data : body;
  if (order.order_ref !== ref) return null;
  const appNumber = record(order.metadata).app_order_number;
  return {
    app_order_number: typeof appNumber === 'string' ? appNumber : null,
    phone: text(order.customer_cell),
    order_type: text(order.order_type),
    total: finite(order.total),
    items: Array.isArray(order.order_items)
      ? order.order_items
          .map(record)
          .map((i) => ({ id: text(i.menu_item_id), quantity: finite(i.quantity) ?? 0 }))
      : [],
    created_at: instant(order.order_date),
    number: text(order.order_number),
    cancelled:
      order.is_void === true ||
      order.is_refund === true ||
      /cancel|void|refund/i.test(text(order.order_status_id) ?? ''),
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function record(v: unknown): Record<string, unknown> {
  return isRecord(v) ? v : {};
}
function text(v: unknown): string | null {
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 128) || null : null;
}
function finite(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}
/** Epoch milliseconds, or a date WITH its offset: one without it would be guessed. */
function instant(v: unknown): string | null {
  if (typeof v === 'string' && !/(Z|[+-]\d\d:?\d\d)$/.test(v.trim())) return null;
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
