import { lazywaitFetch, normalizePhone, splitPhoneForPos, type LazywaitConfig } from './lazywait.ts';

/**
 * Find the customer's own record in Lazywait by phone number, so the ticket can
 * carry the name the restaurant already knows them by (owner, 2026-12-27).
 *
 * Lazywait stores a Saudi number as its local part ("541234567"), and a search
 * for the +966 form finds nothing, which is why no profile was ever linked
 * before. The search may also match on part of a number or on a name, so a row
 * counts only when its whole number is the customer's.
 *
 * READ-ONLY. It never creates a customer: Lazywait's create endpoint is not
 * documented to us.
 */
export interface CrmCustomer {
  id: string;
  name: string | null;
}

export interface CrmLookup {
  customer: CrmCustomer | null;
  /** Safe to log: never carries a name, a number or an id. */
  outcome: string;
}

type Row = Record<string, unknown>;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

const text = (v: unknown): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v).trim();
  return s.length ? s : null;
};

const first = (row: Row, keys: string[]): string | null => {
  for (const k of keys) {
    const s = text(row[k]);
    if (s) return s;
  }
  return null;
};

/**
 * The rows of a search answer, or null when it holds no list. The response
 * format is not documented, so a bare list and the usual wrappers are accepted.
 */
function rowsOf(data: unknown): Row[] | null {
  if (Array.isArray(data)) return data.filter(isRow);
  if (!isRow(data)) return null;
  for (const k of ['customers', 'data', 'results', 'items']) {
    const v = data[k];
    if (Array.isArray(v)) return v.filter(isRow);
    if (isRow(v) && Array.isArray(v.customers)) return v.customers.filter(isRow);
  }
  return null;
}

/** The first row whose full phone number is `phone`. */
export function matchCrmCustomer(data: unknown, phone: string | null | undefined): CrmLookup {
  const wanted = normalizePhone(phone);
  const rows = rowsOf(data);
  if (!wanted || !rows) return { customer: null, outcome: 'unexpected_response' };
  let sawPhone = false;
  for (const row of rows) {
    const cell = first(row, ['phone', 'customer_cell', 'cell', 'customer_phone', 'phone_number', 'mobile']);
    if (!cell) continue;
    sawPhone = true;
    if (normalizePhone(cell) !== wanted) continue;
    // A local number that belongs to another country is a different number.
    const country = (first(row, ['country_code', 'customer_country_code']) ?? '')
      .replace(/\D/g, '')
      .replace(/^00/, '');
    if (country && !wanted.startsWith(`+${country}`)) continue;
    const id = first(row, ['id', 'customer_id']);
    if (!id) continue;
    const joined = [text(row.first_name), text(row.last_name)].filter(Boolean).join(' ');
    return {
      customer: { id, name: first(row, ['name', 'customer_name', 'full_name']) ?? (joined || null) },
      outcome: 'matched',
    };
  }
  return { customer: null, outcome: rows.length && !sawPhone ? 'unexpected_response' : 'no_match' };
}

/**
 * Search Lazywait for this phone number. Never throws: any failure answers "no
 * customer", and the order goes out with the name from the app.
 */
export async function findCrmCustomer(
  cfg: LazywaitConfig,
  phone: string | null | undefined,
  timeoutMs: number,
): Promise<CrmLookup> {
  const local = splitPhoneForPos(phone);
  if (!local) return { customer: null, outcome: 'no_local_number' };
  try {
    const res = await lazywaitFetch(cfg, {
      method: 'GET',
      path: '/crm/customers/search',
      query: { query: local.cell },
      timeoutMs,
    });
    if (!res.ok) {
      return {
        customer: null,
        outcome:
          res.status > 0 ? `http_${res.status}` : res.error === 'timeout' ? 'timeout' : 'network_error',
      };
    }
    return matchCrmCustomer(res.data, phone);
  } catch {
    return { customer: null, outcome: 'error' };
  }
}
