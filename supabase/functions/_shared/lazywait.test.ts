import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildCreateOrderPayload, classifyCreateOrderResult, classifyLazywaitError, composeItemDetails, CUSTOMER_NOTE_LABEL, DELIVERY_TICKET_PREFIX,
  computeBackoffMs, computePosNextAttempt, DEFAULT_BASE_URL, extractOrderRef, hmacSha256Hex,
  LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED,
  LAZYWAIT_BASE_URL_INVALID, LAZYWAIT_BASE_URL_NOT_CONFIGURED, LazywaitConfigError, lazywaitFetch, MAX_POS_ATTEMPTS,
  MAX_SYNC_ATTEMPTS, normalizePhone, parseRetryAfterMs, POS_DEADLINE_MINUTES, POS_RETRY_OFFSETS_MIN,
  netOfVat, resolveLazywaitBaseUrl, round2, mapOrderItemRows, ORDER_ITEM_SELECT, posLineName, shouldResendCreateOrder,
  splitPhoneForPos, STALE_SYNC_TIMEOUT_MINUTES, verifyWebhookSignature, type LazywaitConfig,
} from './lazywait';

const items = [{ menuItemId: 'ITEM_1', name: 'Burger', quantity: 2, unitPrice: 25 }];

describe('buildCreateOrderPayload — confirmed contract (owner-supplied 2026-08-24)', () => {
  it('builds the confirmed pickup payload with server-trusted fields + our own source name', () => {
    const r = buildCreateOrderPayload({ clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'Ahmed', items });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload).toEqual({
      client_id: 'C', branch_id: 'B', order_type: 'pickup',
      order_items: [{
        menu_item_id: 'ITEM_1', name: 'Burger', names: { en: 'Burger' }, quantity: 2, price: 25,
      }],
      customer_name: 'Ahmed', source: 'Spicy Meal App',
    });
    // Nothing the contract does not carry, and no totals (see the Q9 note).
    expect(JSON.stringify(r.payload))
      .not.toMatch(/delivery|latitude|longitude|subtotal|tax|total|is_paid/i);
  });

  it('builds the FULL confirmed pickup body — names, details, price_id, menu_category_id, addons, phone split', () => {
    const r = buildCreateOrderPayload({
      clientId: 'CID_1', branchId: 'BR_RUH', orderType: 'pickup', customerName: 'Ahmed',
      orderDetails: '  Ring the bell twice  ',
      customerId: 'CRM_42',
      customerPhone: '0541234567',
      items: [{
        menuItemId: 'IT_BURGER', name: 'Beef Burger', nameAr: 'برجر لحم',
        quantity: 2, unitPrice: 30, menuCategoryId: 'CAT_MAIN', priceId: 'PR_SINGLE',
        note: 'No onions',
        addons: [{ addonId: 'AD_CHEESE', nameEn: 'Extra Cheese', nameAr: 'جبن إضافي', price: 5 }],
      }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload).toEqual({
      client_id: 'CID_1',
      branch_id: 'BR_RUH',
      order_type: 'pickup',
      order_items: [{
        menu_item_id: 'IT_BURGER',
        name: 'Beef Burger',
        names: { en: 'Beef Burger', ar: 'برجر لحم' },
        quantity: 2,
        // 30 (modifier-inclusive unit price) − 5 (the add-on) = the bare item price.
        price: 25,
        menu_category_id: 'CAT_MAIN',
        price_id: 'PR_SINGLE',
        details: 'No onions',
        addons: [{
          addon_id: 'AD_CHEESE',
          name: 'Extra Cheese',
          names: { en: 'Extra Cheese', ar: 'جبن إضافي' },
          quantity: 1,
          price: 5,
        }],
      }],
      customer_name: 'Ahmed',
      source: 'Spicy Meal App',
      order_details: 'ملاحظة العميل / CUSTOMER NOTE: Ring the bell twice',
      customer_id: 'CRM_42',
      customer_cell: '541234567',
      country_code: '+966',
    });
  });

  it('keeps `name` ALONGSIDE `names` — undocumented but Production-proven, so it is not dropped', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{ menuItemId: 'I', name: 'Fries', nameAr: 'بطاطس', quantity: 1, unitPrice: 10 }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Record<string, unknown>[])[0];
    expect(item.name).toBe('Fries');
    expect(item.names).toEqual({ en: 'Fries', ar: 'بطاطس' });
  });

  it('emits `details` for an item WITH a note and OMITS the key entirely for one without', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [
        { menuItemId: 'I1', name: 'Burger', quantity: 1, unitPrice: 25, note: 'No onions' },
        { menuItemId: 'I2', name: 'Cola', quantity: 1, unitPrice: 5 },
        { menuItemId: 'I3', name: 'Salad', quantity: 1, unitPrice: 12, note: '   ' },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [withNote, without, blank] = r.payload.order_items as Record<string, unknown>[];
    expect(withNote.details).toBe('No onions');
    // Pinned: the key is ABSENT, not present-and-null.
    expect('details' in without).toBe(false);
    expect('details' in blank).toBe(false);
  });

  it('still OMITS `details` when there is neither a note nor an unmapped modifier', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [
        { menuItemId: 'I1', name: 'Cola', quantity: 1, unitPrice: 5 },
        {
          menuItemId: 'I2', name: 'Burger', quantity: 1, unitPrice: 30,
          addons: [{ addonId: 'AD_CHEESE', nameEn: 'Extra Cheese', price: 5 }],
        },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [plain, allMapped] = r.payload.order_items as Record<string, unknown>[];
    expect('details' in plain).toBe(false);
    // A fully MAPPED add-on is untouched by the fold: addons[] carries it and
    // `details` never appears.
    expect('details' in allMapped).toBe(false);
    expect(allMapped.price).toBe(25);
  });

  it('composeItemDetails composes the note and the unmapped choices, or returns null', () => {
    expect(composeItemDetails(null, [])).toBeNull();
    expect(composeItemDetails('  ', [])).toBeNull();
    expect(composeItemDetails('  ', [{ addonId: null, nameEn: '  ', nameAr: '  ' }])).toBeNull();
    expect(composeItemDetails('No onions', [])).toBe('No onions');
    expect(composeItemDetails(null, [{ addonId: null, nameEn: 'Hot' }])).toBe('Hot');
    // Arabic-only modifier falls back to names.ar rather than printing nothing.
    expect(composeItemDetails(null, [{ addonId: null, nameEn: '', nameAr: 'حار' }])).toBe('حار');
    // Quantity is appended only above 1, and a missing or <1 quantity means 1.
    expect(composeItemDetails(null, [{ addonId: null, nameEn: 'Hot', quantity: 1 }])).toBe('Hot');
    expect(composeItemDetails(null, [{ addonId: null, nameEn: 'Hot', quantity: 0 }])).toBe('Hot');
    expect(composeItemDetails(null, [{ addonId: null, nameEn: 'Hot', quantity: 3 }])).toBe('Hot ×3');
    expect(composeItemDetails('No onions', [
      { addonId: null, nameEn: 'Volcano' },
      { addonId: null, nameEn: 'Extra Hot', quantity: 2 },
    ])).toBe('Volcano, Extra Hot ×2 — ملاحظة العميل / CUSTOMER NOTE: No onions');
  });

  it('sends the order-level note as `order_details` and omits it when there is none', () => {
    const base = { clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items } as const;
    const withNote = buildCreateOrderPayload({ ...base, orderDetails: 'Extra napkins' });
    expect(withNote.ok && withNote.payload.order_details).toBe('ملاحظة العميل / CUSTOMER NOTE: Extra napkins');
    const without = buildCreateOrderPayload({ ...base, orderDetails: '  ' });
    expect(without.ok && 'order_details' in without.payload).toBe(false);
  });

  // Owner, 2026-12-28: the complimentary line is off the invoice. The builder no
  // longer takes the comp flag, so a comped order's note line is any order's.
  it('a comped order prints only the customer note, and no line at all without one', () => {
    const base = {
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      money: { subtotal: 9, discount: 9, tax: 0, total: 0 },
    } as const;
    const noted = buildCreateOrderPayload({ ...base, orderDetails: 'Extra napkins' });
    if (!noted.ok) throw new Error('expected a payload');
    expect(noted.payload.order_details).toBe(`${CUSTOMER_NOTE_LABEL}: Extra napkins`);
    const bare = buildCreateOrderPayload({ ...base, orderDetails: null });
    if (!bare.ok) throw new Error('expected a payload');
    expect('order_details' in bare.payload).toBe(false);
    // Never marked paid: nothing was settled.
    expect(bare.payload.is_paid).toBeUndefined();
  });

  /*
   * F-X10-001. The ticket line is system markers and the customer's note joined
   * by an em dash. A note that spells a marker must come out AFTER the label that
   * says whose words they are, on every order type.
   */
  describe('a customer note cannot pass for the system marker', () => {
    const base = { clientId: 'C', branchId: 'B', customerName: 'A', items } as const;
    const FORGED_COMP = '*** COMPLIMENTARY / \u0636\u064a\u0627\u0641\u0629 ***';
    const FORGED_DELIVERY = `${DELIVERY_TICKET_PREFIX}: Somewhere Else`;

    it('a forged comp label on a paid pickup order is preceded by the note label', () => {
      const r = buildCreateOrderPayload({ ...base, orderType: 'pickup', orderDetails: FORGED_COMP });
      if (!r.ok) throw new Error('expected a payload');
      const line = String(r.payload.order_details);
      expect(line).toBe(`${CUSTOMER_NOTE_LABEL}: ${FORGED_COMP}`);
      // The first thing on the line is who wrote it, never the marker itself.
      expect(line.startsWith(CUSTOMER_NOTE_LABEL)).toBe(true);
    });

    it('a forged destination follows the real one, and only after the label', () => {
      const r = buildCreateOrderPayload({
        ...base, orderType: 'delivery', deliveryAddress: addr, orderDetails: FORGED_DELIVERY,
      });
      if (!r.ok) throw new Error('expected a payload');
      const line = String(r.payload.order_details);
      const real = line.indexOf(`${DELIVERY_TICKET_PREFIX}: Home`);
      const label = line.indexOf(CUSTOMER_NOTE_LABEL);
      const forged = line.lastIndexOf(`${DELIVERY_TICKET_PREFIX}: Somewhere Else`);
      expect(real).toBeGreaterThan(-1);
      expect(label).toBeGreaterThan(real);
      expect(forged).toBeGreaterThan(label);
    });

    it('an item note that follows modifier choices is labelled; a note alone is left as it was', () => {
      expect(composeItemDetails('Extra Hot', [{ addonId: null, nameEn: 'Volcano' }]))
        .toBe(`Volcano \u2014 ${CUSTOMER_NOTE_LABEL}: Extra Hot`);
      expect(composeItemDetails('No onions', [])).toBe('No onions');
      expect(composeItemDetails(null, [{ addonId: null, nameEn: 'Volcano' }])).toBe('Volcano');
    });

    it('an empty or blank note adds no label', () => {
      const r = buildCreateOrderPayload({ ...base, orderType: 'pickup', orderDetails: '   ' });
      expect(r.ok && 'order_details' in r.payload).toBe(false);
    });
  });

  it('splits the phone: customer_cell is the LOCAL number and country_code is separate — never E.164', () => {
    for (const stored of ['0541234567', '+966541234567', '966541234567', '054 123 4567']) {
      const r = buildCreateOrderPayload({
        clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
        customerPhone: stored,
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.payload.customer_cell).toBe('541234567');
      expect(r.payload.country_code).toBe('+966');
      expect(String(r.payload.customer_cell)).not.toMatch(/^\+/);
      expect(String(r.payload.customer_cell)).not.toContain('966');
    }
  });

  it('sends NEITHER phone field for a non-Saudi or unusable number rather than guessing the split', () => {
    for (const stored of ['+14155550123', '', null, 'not-a-phone']) {
      const r = buildCreateOrderPayload({
        clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
        customerPhone: stored,
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect('customer_cell' in r.payload).toBe(false);
      expect('country_code' in r.payload).toBe(false);
    }
    expect(splitPhoneForPos('+14155550123')).toBeNull();
    expect(splitPhoneForPos('0541234567')).toEqual({ countryCode: '+966', cell: '541234567' });
  });

  it('decomposes the price so add-ons are never charged twice: price + Σ add-ons === unit_price', () => {
    const unitPrice = 41.5;                       // burger 30 + cheese 5 + bacon 6.5
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{
        menuItemId: 'I', name: 'Burger', quantity: 3, unitPrice,
        addons: [
          { addonId: 'AD_CHEESE', nameEn: 'Cheese', price: 5 },
          { addonId: 'AD_BACON', nameEn: 'Bacon', price: 6.5 },
        ],
      }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Record<string, unknown>[])[0];
    const addons = item.addons as Array<{ price: number; quantity: number }>;
    expect(item.price).toBe(30);
    const implied = Number(item.price) + addons.reduce((s, a) => s + a.price * a.quantity, 0);
    expect(implied).toBe(unitPrice);
  });

  // --- Delivery, enabled 2026-08-27 --------------------------------------
  // Previously this asserted delivery was BLOCKED. It no longer is: the gate
  // cost a real customer order (SM-2026-000057) and the contract confirms every
  // field needed to send one.

  const addr = {
    label: 'Home',
    national_short_address: 'RIYD2929',
    description: 'Second gate, third floor',
  };

  it('sends a delivery order using only confirmed contract fields', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: addr,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.order_type).toBe('delivery');
    expect(r.payload.delivery_address).toBe('Home · RIYD2929 · Second gate, third floor');
    // Nothing invented: no order_deliveries element, no coordinates, and no
    // money field (Q9 is unanswered and the fee is 0.00 today).
    expect(r.payload.order_deliveries).toBeUndefined();
    expect(r.payload.latitude).toBeUndefined();
    expect(r.payload.longitude).toBeUndefined();
    expect(r.payload.order_delivery_fee).toBeUndefined();
    expect(r.payload.order_status_id).toBeUndefined();
  });

  it('repeats the destination in order_details, because delivery_address may not render', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: addr, orderDetails: 'Ring the bell',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const details = String(r.payload.order_details);
    expect(details).toContain('عنوان التوصيل: Home · RIYD2929');
    // The customer's own note must survive alongside it.
    expect(details).toContain('Ring the bell');
  });

  it('sends the picked point in location and metadata, never in the text', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { ...addr, latitude: 24.7136, longitude: '46.6753' },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const point = { latitude: 24.7136, longitude: 46.6753 };
    const text = 'Home · RIYD2929 · Second gate, third floor';
    expect(r.payload.location).toEqual(point);
    expect(r.payload.metadata).toEqual({ address: { line1: text, location: point } });
    expect(r.payload.delivery_address).toBe(text);
    expect(String(r.payload.order_details)).toBe(`عنوان التوصيل: ${text}`);
  });

  it('sends no location without a usable point, nor on a pickup order', () => {
    for (const [latitude, longitude] of [
      [null, null], [24.7, null], [null, 46.6], ['', ''], [0, 0], [91, 46], [24, 181], ['abc', 46],
    ]) {
      const r = buildCreateOrderPayload({
        clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
        deliveryAddress: { label: 'Home', latitude, longitude },
      });
      expect(r.ok && r.payload.delivery_address).toBe('Home');
      expect(r.ok && 'location' in r.payload).toBe(false);
      expect(r.ok && 'metadata' in r.payload).toBe(false);
    }
    const pickup = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      deliveryAddress: { ...addr, latitude: 24.7136, longitude: 46.6753 },
    });
    expect(pickup.ok && 'location' in pickup.payload).toBe(false);
  });

  it('a point alone is not an address: the order still blocks', () => {
    expect(buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { latitude: 24.7136, longitude: 46.6753 },
    })).toEqual({ ok: false, blockedReason: 'missing_delivery_address' });
  });

  it('puts the destination before the note', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: addr, orderDetails: 'Ring the bell',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const details = String(r.payload.order_details);
    expect(details.startsWith(DELIVERY_TICKET_PREFIX)).toBe(true);
    expect(details.indexOf(DELIVERY_TICKET_PREFIX)).toBeLessThan(details.indexOf('Ring the bell'));
  });

  it('BLOCKS a delivery order with no usable address — a ticket with no destination is worse than none', () => {
    for (const bad of [undefined, null, {}, { label: '  ', description: null, national_short_address: '' }]) {
      expect(buildCreateOrderPayload({
        clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
        deliveryAddress: bad as never,
      })).toEqual({ ok: false, blockedReason: 'missing_delivery_address' });
    }
  });

  it('builds a partial address rather than blocking when only one part is present', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { national_short_address: 'RIYD2929' },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.delivery_address).toBe('RIYD2929');
  });

  it('DEDUPES a repeated address part — SM-2026-000059 carried its address four times', () => {
    // The live defect: the app let the same text be saved as BOTH the label and
    // the directions, so the composed line repeated it, and order_details then
    // repeated the whole line again. Synthetic address on purpose — the real one
    // is a customer's home (CLAUDE.md §9). Kept in Arabic because that is the
    // case that matters here: `toLowerCase()` is a no-op on Arabic, so dedupe
    // has to work on exact match alone.
    const same = 'حي الاختبار، مبنى ٣';
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { label: same, description: same, national_short_address: null },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.delivery_address).toBe(same);
    expect(String(r.payload.order_details)).toBe(`عنوان التوصيل: ${same}`);
  });

  it('dedupes case-insensitively and on surrounding whitespace, keeping the first casing', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { label: 'Home Gate', national_short_address: 'RIYD2929', description: '  home gate  ' },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.delivery_address).toBe('Home Gate · RIYD2929');
  });

  it('leaves genuinely different parts alone — dedupe must not swallow detail', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', items,
      deliveryAddress: { label: 'Home', national_short_address: 'RIYD2929', description: 'Second gate' },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.delivery_address).toBe('Home · RIYD2929 · Second gate');
  });

  it('pickup is unchanged — no delivery fields leak onto it', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      deliveryAddress: addr, orderDetails: 'Ring the bell',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.order_type).toBe('pickup');
    expect(r.payload.delivery_address).toBeUndefined();
    expect(String(r.payload.order_details)).toBe('ملاحظة العميل / CUSTOMER NOTE: Ring the bell');
  });

  it('sends order money VERBATIM — the numbers on the ticket are the ones charged', () => {
    // Modelled on SM-2026-000059, the order whose ticket printed Total 0.00.
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      money: { subtotal: 28, discount: 0, tax: 3.65, total: 28, deliveryFee: 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.subtotal).toBe(28);
    expect(r.payload.total).toBe(28);
    expect(r.payload.tax).toBe(3.65);
    // Zero-valued optionals are omitted, not sent as 0.
    expect(r.payload.discount).toBeUndefined();
    expect(r.payload.order_delivery_fee).toBeUndefined();
    // NEVER sent: a percentage could invite the POS to recompute subtotal x 1.15,
    // and is_paid remains the CLAUDE.md §6 signal reserved for the owner.
    expect(r.payload.tax_percentage).toBeUndefined();
    expect(r.payload.is_paid).toBeUndefined();
  });

  it('tax is the VAT CONTAINED WITHIN total, never added to it', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      money: { subtotal: 28, tax: 3.65, total: 28 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // The trap this pins: total must NOT be subtotal + tax (31.65), and must NOT
    // be subtotal x 1.15 (32.20). It is what the customer pays.
    expect(r.payload.total).toBe(28);
    expect(Number(r.payload.total) + Number(r.payload.tax)).not.toBe(28);
  });

  it('a comped order sends Total 0.00 and the discount that got it there', () => {
    // SM-2026-000056: subtotal 9.00, comp discount 9.00, VAT 0.00, total 0.00.
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      money: { subtotal: 9, discount: 9, tax: 0, total: 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.subtotal).toBe(9);
    expect(r.payload.discount).toBe(9);
    expect(r.payload.total).toBe(0);
    // A 0.00 VAT line is noise on a free ticket.
    expect(r.payload.tax).toBeUndefined();
    // No complimentary line since 2026-12-28: these figures say it is free.
    expect('order_details' in r.payload).toBe(false);
  });

  it('order_delivery_fee rides only on a delivery order, and only when charged', () => {
    const base = {
      clientId: 'C', branchId: 'B', customerName: 'A', items,
      deliveryAddress: { label: 'Home' },
      money: { subtotal: 28, tax: 3.65, total: 33, deliveryFee: 5 },
    };
    const del = buildCreateOrderPayload({ ...base, orderType: 'delivery' });
    expect(del.ok).toBe(true);
    if (!del.ok) return;
    expect(del.payload.order_delivery_fee).toBe(5);

    // Same money on a pickup: the fee is meaningless and must not appear.
    const pick = buildCreateOrderPayload({ ...base, orderType: 'pickup' });
    expect(pick.ok).toBe(true);
    if (!pick.ok) return;
    expect(pick.payload.order_delivery_fee).toBeUndefined();

    // A zero fee on a delivery order is omitted too (Nasserah today).
    const free = buildCreateOrderPayload({
      ...base, orderType: 'delivery',
      money: { subtotal: 28, tax: 3.65, total: 28, deliveryFee: 0 },
    });
    expect(free.ok).toBe(true);
    if (!free.ok) return;
    expect(free.payload.order_delivery_fee).toBeUndefined();
  });

  it('omitting money sends NO money field at all — the pre-2026-08-27 shape', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const k of ['subtotal', 'total', 'tax', 'discount', 'tax_percentage', 'order_delivery_fee']) {
      expect(r.payload[k]).toBeUndefined();
    }
  });

  it('rounds to 2dp rather than emitting a float artefact', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items,
      money: { subtotal: 28.005, tax: 3.6522, total: 28.004 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.payload.subtotal).toBe(28.01);
    expect(r.payload.tax).toBe(3.65);
    expect(r.payload.total).toBe(28);
  });

  it('sends lines, add-ons, subtotal, discount and fee WITHOUT VAT, and total and tax as charged', () => {
    // SM-2026-000120 printed 1.15 for a 1.00 line: the production POS adds VAT.
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'delivery', customerName: 'A', vatPercentage: 15,
      deliveryAddress: { label: 'Home' },
      items: [{
        menuItemId: 'I', name: 'Meal', quantity: 1, unitPrice: 18,
        addons: [{ addonId: 'WEDGES', nameEn: 'Wedges', price: 3 }],
      }],
      money: { subtotal: 18, discount: 2.3, tax: 2.7, total: 20.7, deliveryFee: 5 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Array<{ price: number; addons: Array<{ price: number }> }>)[0];
    expect(item.price).toBe(13.0435);
    expect(item.addons[0].price).toBe(2.6087);
    // Adding the VAT back gives the menu prices exactly.
    expect(round2(item.price * 1.15)).toBe(15);
    expect(round2(item.addons[0].price * 1.15)).toBe(3);
    expect(r.payload.subtotal).toBe(15.65);
    expect(r.payload.discount).toBe(2);
    expect(r.payload.order_delivery_fee).toBe(4.35);
    expect(r.payload.total).toBe(20.7);
    expect(r.payload.tax).toBe(2.7);
    // The POS's own identity: subtotal - discount + fee + VAT = total.
    expect(round2(15.65 - 2 + 4.35 + 2.7)).toBe(20.7);
  });

  it('adds back to the menu price for every whole and half riyal price up to 500', () => {
    for (let gross = 0.5; gross <= 500; gross += 0.5) {
      expect(round2(netOfVat(gross, 15, 4) * 1.15)).toBe(gross);
    }
  });

  it.each([null, undefined, 0, -15, Number.NaN])('takes nothing out for a rate of %s', (rate) => {
    expect(netOfVat(28, rate, 2)).toBe(28);
  });

  it('BLOCKS an order type it has never seen rather than guessing', () => {
    expect(buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'dine_in', customerName: 'A', items,
    })).toEqual({ ok: false, blockedReason: 'unsupported_order_type' });
  });

  it('BLOCKS when branch mapping is missing', () => {
    const r = buildCreateOrderPayload({ clientId: 'C', branchId: null, orderType: 'pickup', customerName: 'A', items });
    expect(r).toEqual({ ok: false, blockedReason: 'missing_branch_mapping' });
  });

  it('BLOCKS when any item is missing its lazywait_item_id', () => {
    const bad = [{ menuItemId: null, name: 'X', quantity: 1, unitPrice: 5 }];
    const r = buildCreateOrderPayload({ clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items: bad });
    expect(r).toEqual({ ok: false, blockedReason: 'missing_item_mapping' });
  });

  it('FOLDS an unmapped modifier into `details` instead of blocking, leaving its money in `price`', () => {
    for (const addonId of [null, '', undefined as unknown as string]) {
      const r = buildCreateOrderPayload({
        clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
        items: [{
          menuItemId: 'I', name: 'Burger', quantity: 1, unitPrice: 30,
          addons: [{ addonId, nameEn: 'Cheese', price: 5 }],
        }],
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const item = (r.payload.order_items as Record<string, unknown>[])[0];
      // There is no mapped add-on, so the contract array is not emitted at all.
      expect('addons' in item).toBe(false);
      // The kitchen still sees the choice...
      expect(item.details).toBe('Cheese');
      // ...and the 5.00 stays inside the price the customer was charged, exactly
      // as the pre-add-on worker sent it.
      expect(item.price).toBe(30);
    }
  });

  it('MIXES mapped and unmapped modifiers on one line without moving any money', () => {
    const unitPrice = 37;                     // burger 30 + cheese 5 + volcano 2
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{
        menuItemId: 'I', name: 'Burger', quantity: 1, unitPrice,
        addons: [
          { addonId: 'AD_CHEESE', nameEn: 'Extra Cheese', nameAr: 'جبن', price: 5 },
          { addonId: null, nameEn: 'Volcano', nameAr: 'بركان', price: 2 },
        ],
      }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Record<string, unknown>[])[0];
    // Only the MAPPED add-on becomes a contract line...
    expect(item.addons).toEqual([{
      addon_id: 'AD_CHEESE', name: 'Extra Cheese',
      names: { en: 'Extra Cheese', ar: 'جبن' }, quantity: 1, price: 5,
    }]);
    // ...and only the mapped add-on is subtracted: 37 − 5 = 32 (the 2.00 stays).
    expect(item.price).toBe(32);
    expect(item.details).toBe('Volcano');
    // THE INVARIANT: what the POS ticket implies is what the customer was charged.
    const addons = item.addons as Array<{ price: number; quantity: number }>;
    const implied = Number(item.price) + addons.reduce((s, a) => s + a.price * a.quantity, 0);
    expect(implied).toBe(unitPrice);
  });

  it('keeps a PRICED unmapped modifier price on the line — Volcano (+2) is never given away', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{
        menuItemId: 'I', name: 'Chicken Burger', quantity: 3, unitPrice: 22,
        addons: [{ addonId: null, nameEn: 'Volcano (+2)', nameAr: 'بركان', price: 2 }],
      }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Record<string, unknown>[])[0];
    expect(item.price).toBe(22);            // NOT 20 — nothing is subtracted
    expect(item.details).toBe('Volcano (+2)');
    expect('addons' in item).toBe(false);
  });

  it('combines the note and the unmapped modifiers in the documented order', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{
        menuItemId: 'I', name: 'Burger', quantity: 1, unitPrice: 30, note: '  No onions  ',
        addons: [
          { addonId: null, nameEn: 'Volcano', price: 2, quantity: 2 },
          { addonId: '', nameEn: '', nameAr: 'حار', price: 0 },
        ],
      }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const item = (r.payload.order_items as Record<string, unknown>[])[0];
    expect(item.details).toBe('Volcano ×2, حار — ملاحظة العميل / CUSTOMER NOTE: No onions');
  });

  it('skips an unmapped modifier with NO usable name rather than emitting an empty fragment', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [
        {
          menuItemId: 'I1', name: 'Burger', quantity: 1, unitPrice: 30,
          addons: [{ addonId: null, nameEn: '   ', nameAr: '  ', price: 0 }],
        },
        {
          menuItemId: 'I2', name: 'Fries', quantity: 1, unitPrice: 10, note: 'Crispy',
          addons: [{ addonId: null, nameEn: '', nameAr: null, price: 0 }],
        },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [nameless, withNote] = r.payload.order_items as Record<string, unknown>[];
    // No fragment, no separator, no `details` key at all.
    expect('details' in nameless).toBe(false);
    // The note survives alone — it is not prefixed with a dangling em dash.
    expect(withNote.details).toBe('Crispy');
  });

  it('BLOCKS when the add-on money exceeds the line price (the decomposition would be unsafe)', () => {
    const r = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{
        menuItemId: 'I', name: 'Burger', quantity: 1, unitPrice: 4,
        addons: [{ addonId: 'AD', nameEn: 'Cheese', price: 5 }],
      }],
    });
    expect(r).toEqual({ ok: false, blockedReason: 'addon_price_exceeds_item_price' });
  });

  it('BLOCKS an empty cart and rounds prices to 2dp', () => {
    expect(buildCreateOrderPayload({ clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items: [] }))
      .toEqual({ ok: false, blockedReason: 'no_items' });
    const r = buildCreateOrderPayload({ clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: [{ menuItemId: 'I', name: 'N', quantity: 1, unitPrice: 25.005 }] });
    expect(r.ok && (r.payload.order_items as { price: number }[])[0].price).toBe(25.01);
  });

  it('sends is_paid only when the caller sets it', () => {
    const base = { clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items } as const;
    expect(buildCreateOrderPayload(base).ok && 'is_paid' in (buildCreateOrderPayload(base) as { payload: Record<string, unknown> }).payload).toBe(false);
    const paid = buildCreateOrderPayload({ ...base, isPaid: false });
    expect(paid.ok && paid.payload.is_paid).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The worker's order query -> Create Order items. Pure, so the join that feeds
// a live POS ticket is testable without a database.
// ---------------------------------------------------------------------------
describe('mapOrderItemRows — order_items join -> Create Order items', () => {
  const row = {
    id: 'oi-1', name_en: 'Beef Burger', name_ar: 'برجر لحم', note: 'No onions',
    quantity: 2, unit_price: 35, product_id: 'p-1',
    products: {
      lazywait_item_id: 'IT_BURGER',
      lazywait_price_id: 'PR_SINGLE',
      categories: { lazywait_category_id: 'CAT_MAIN' },
    },
    order_item_modifiers: [
      { modifier_id: 'm-1', name_en: 'Extra Cheese', name_ar: 'جبن', price: 5,
        modifiers: { lazywait_addon_id: 'AD_CHEESE' } },
    ],
  };

  it('carries the catalog mappings and the snapshots through to the payload', () => {
    const built = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: mapOrderItemRows([row]),
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.payload.order_items).toEqual([{
      menu_item_id: 'IT_BURGER',
      name: 'Beef Burger',
      names: { en: 'Beef Burger', ar: 'برجر لحم' },
      quantity: 2,
      price: 30,                              // 35 − the 5.00 add-on
      menu_category_id: 'CAT_MAIN',
      price_id: 'PR_SINGLE',
      details: 'No onions',
      addons: [{
        addon_id: 'AD_CHEESE', name: 'Extra Cheese',
        names: { en: 'Extra Cheese', ar: 'جبن' }, quantity: 1, price: 5,
      }],
    }]);
  });

  it('a modifier with NO lazywait_addon_id reaches the kitchen in `details` instead of vanishing', () => {
    const unmapped = {
      ...row,
      order_item_modifiers: [
        { modifier_id: 'm-1', name_en: 'Extra Cheese', name_ar: 'جبن', price: 5, modifiers: { lazywait_addon_id: null } },
      ],
    };
    expect(mapOrderItemRows([unmapped])[0].addons?.[0].addonId).toBeNull();
    const built = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: mapOrderItemRows([unmapped]),
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const item = (built.payload.order_items as Record<string, unknown>[])[0];
    expect('addons' in item).toBe(false);
    expect(item.details).toBe('Extra Cheese — ملاحظة العميل / CUSTOMER NOTE: No onions');
    // 35 is the stored unit_price; nothing is subtracted, so the ticket implies
    // exactly what place_order charged.
    expect(item.price).toBe(35);

    // Same when the modifier row itself was orphaned (modifier_id set null).
    const orphan = { ...row, order_item_modifiers: [{ modifier_id: null, name_en: 'X', name_ar: 'X', price: 0, modifiers: null }] };
    const builtOrphan = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: mapOrderItemRows([orphan]),
    });
    expect(builtOrphan.ok).toBe(true);
    if (!builtOrphan.ok) return;
    const orphanItem = (builtOrphan.payload.order_items as Record<string, unknown>[])[0];
    expect('addons' in orphanItem).toBe(false);
    expect(orphanItem.details).toBe('X — ملاحظة العميل / CUSTOMER NOTE: No onions');
    expect(orphanItem.price).toBe(35);
  });

  it('survives a row with no modifiers, no note and no catalog extras', () => {
    const bare = {
      name_en: 'Cola', name_ar: 'كولا', quantity: 1, unit_price: 5,
      products: { lazywait_item_id: 'IT_COLA', lazywait_price_id: null, categories: null },
      order_item_modifiers: [],
    };
    const built = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A', items: mapOrderItemRows([bare]),
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.payload.order_items).toEqual([
      { menu_item_id: 'IT_COLA', name: 'Cola', names: { en: 'Cola', ar: 'كولا' }, quantity: 1, price: 5 },
    ]);
  });

  // A tiered line MUST ticket the tier the customer chose. `products` names
  // only the cheapest tier, so reading it for a Large would tell the POS the
  // customer bought a Small — the right money, the wrong food.
  it('sends the CHOSEN tier price_id, not the product default', () => {
    const tiered = {
      ...row,
      variant_id: 'v-large',
      products: { ...row.products, lazywait_price_id: 'PR_SMALL' },
      product_variants: { lazywait_price_id: 'PR_LARGE' },
    };
    expect(mapOrderItemRows([tiered])[0].priceId).toBe('PR_LARGE');
  });

  it('falls back to the product price_id when the line has no tier', () => {
    const untiered = { ...row, variant_id: null, product_variants: null };
    expect(mapOrderItemRows([untiered])[0].priceId).toBe('PR_SINGLE');
  });

  it('ORDER_ITEM_SELECT actually asks for everything the mapper reads', () => {
    for (const fragment of [
      'name_ar', 'note', 'unit_price',
      'lazywait_item_id', 'lazywait_price_id',
      'categories(lazywait_category_id)',
      'variant_id', 'product_variants(lazywait_price_id)',
      'variant_name_en', 'variant_name_ar',
      'order_item_modifiers(', 'modifiers(lazywait_addon_id)',
    ]) {
      expect(ORDER_ITEM_SELECT).toContain(fragment);
    }
  });

  it('folds the chosen tier into the name the POS prints', () => {
    // Ticket #2 / invoice 19 on 2026-08-26 printed "Chicken Wings" for a line
    // ordered as صغير, despite carrying the correct price_id. The POS renders
    // the name we send, so the tier has to be in it.
    const tiered = {
      ...row,
      name_en: 'Chicken Wings', name_ar: 'أجنحة الدجاج',
      variant_name_en: 'Small', variant_name_ar: 'صغير',
      order_item_modifiers: [],
    };
    const mapped = mapOrderItemRows([tiered])[0];
    expect(mapped.name).toBe('Chicken Wings \u2014 Small');
    expect(mapped.nameAr).toBe('أجنحة الدجاج \u2014 صغير');

    const built = buildCreateOrderPayload({
      clientId: 'C', branchId: 'B', orderType: 'pickup', customerName: 'A',
      items: mapOrderItemRows([tiered]),
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const line = (built.payload.order_items as Record<string, unknown>[])[0];
    // BOTH the bare `name` and the localized `names` must carry it — the ticket
    // may render either.
    expect(line.name).toBe('Chicken Wings \u2014 Small');
    expect(line.names).toEqual({ en: 'Chicken Wings \u2014 Small', ar: 'أجنحة الدجاج \u2014 صغير' });
  });

  it('leaves an untiered line exactly as it was', () => {
    const mapped = mapOrderItemRows([{ ...row, variant_name_en: null, variant_name_ar: null }])[0];
    expect(mapped.name).toBe('Beef Burger');
    expect(mapped.nameAr).toBe('برجر لحم');
  });
});

describe('posLineName', () => {
  it('joins product and tier with the same separator the app receipt uses', () => {
    expect(posLineName('Chicken Wings', 'Small')).toBe('Chicken Wings \u2014 Small');
  });

  it('drops a tier that merely repeats the product name', () => {
    // A "Cola" whose only tier is "Cola" must not print as "Cola \u2014 Cola".
    expect(posLineName('Cola', 'Cola')).toBe('Cola');
  });

  it('returns the bare name when there is no tier', () => {
    expect(posLineName('Fries', null)).toBe('Fries');
    expect(posLineName('Fries', undefined)).toBe('Fries');
    expect(posLineName('Fries', '   ')).toBe('Fries');
  });

  it('is null-safe on the base and trims both sides', () => {
    expect(posLineName(null, 'Small')).toBe('Small');
    expect(posLineName('  Wings  ', '  Small  ')).toBe('Wings \u2014 Small');
    expect(posLineName(null, null)).toBe('');
  });
});

describe('lazywait-sync worker wiring (source contract)', () => {
  const workerSrc = readFileSync(
    fileURLToPath(new URL('../lazywait-sync/index.ts', import.meta.url)), 'utf8',
  );

  it('builds its items from the shared select + mapper, not a hand-rolled query', () => {
    expect(workerSrc).toContain('ORDER_ITEM_SELECT');
    expect(workerSrc).toContain('mapOrderItemRows(');
  });

  // Changed 2026-11-19 (owner: send a card order to Lazywait as paid only when
  // the payment is certain, never mark it paid afterwards). The worker now sets
  // is_paid, and ONLY through posIsPaidFlag, which needs a captured payment.
  it('forwards the order note, the CRM id and the phone, and sets is_paid only via posIsPaidFlag', () => {
    expect(workerSrc).toContain('orderDetails: (order.notes as string | null)');
    expect(workerSrc).toContain('customerId: crmCustomerId');
    expect(workerSrc).toContain('customerPhone: (order.customer_phone as string | null)');
    expect(workerSrc.match(/\bisPaid\s*:/g) ?? []).toHaveLength(1);
    expect(workerSrc).toContain('isPaid: posIsPaid,');
    expect(workerSrc).toContain('const posIsPaid = posIsPaidFlag(');
    expect(workerSrc).toMatch(
      /from\('payment_records'\)\.select\('id, provider_ref, card_scheme, card_last_four, raw, mode'\)\s*\.eq\('order_id', orderId\)\.eq\('status', 'paid'\)/,
    );
    // The payment line (2026-11-19) rides on the same certainty: built only by
    // posOrderPayments from posIsPaid, and attached in exactly one place.
    expect(workerSrc).toContain('const orderPayments = posOrderPayments(\n        posIsPaid,');
    expect(workerSrc.match(/payload\.order_payments\s*=/g) ?? []).toHaveLength(1);
  });

  // With the complimentary line gone (owner, 2026-12-28), the comp discount and
  // the 0.00 total are what tells the branch the order is free.
  it('sends the comp discount and the total, the only comp signal the branch gets', () => {
    expect(workerSrc).not.toMatch(/is_?comped/i);
    expect(workerSrc).toContain('+ Number(order.comp_discount_amount ?? 0)');
    expect(workerSrc).toContain('total: Number(order.total ?? 0)');
  });

  it('never logs the customer phone into the sync request metadata', () => {
    const reqMeta = workerSrc.slice(workerSrc.indexOf('const reqMeta'));
    expect(reqMeta.slice(0, 200)).not.toMatch(/phone|cell|customer_name/);
  });
});

describe('classifyLazywaitError', () => {
  it('classifies terminal vs retryable per the confirmed error codes', () => {
    expect(classifyLazywaitError(200).kind).toBe('ok');
    expect(classifyLazywaitError(429).kind).toBe('retryable');   // rate limit
    expect(classifyLazywaitError(0).kind).toBe('retryable');     // network/timeout
    expect(classifyLazywaitError(503).kind).toBe('retryable');   // 5xx
    expect(classifyLazywaitError(401).kind).toBe('terminal');    // INVALID_KEY
    expect(classifyLazywaitError(401).reason).toBe('auth_invalid_key');
    expect(classifyLazywaitError(403, 'LICENSE_EXPIRED').reason).toBe('license_expired');
    expect(classifyLazywaitError(400).kind).toBe('terminal');    // bad payload/mapping
  });
});

describe('verifyWebhookSignature (HMAC-SHA256 hex)', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ order: { order_ref: 'r1', order_status_id: 'new-order' } });

  it('matches an independent Node HMAC reference and accepts it', async () => {
    const ref = createHmac('sha256', secret).update(body).digest('hex');
    expect(await hmacSha256Hex(body, secret)).toBe(ref); // Web Crypto == node crypto
    expect(await verifyWebhookSignature([body], ref, secret)).toBe(true);
  });

  it('rejects a tampered signature and a missing signature', async () => {
    const bad = createHmac('sha256', 'wrong').update(body).digest('hex');
    expect(await verifyWebhookSignature([body], bad, secret)).toBe(false);
    expect(await verifyWebhookSignature([body], null, secret)).toBe(false);
    expect(await verifyWebhookSignature([body], 'abc', '')).toBe(false); // no secret
  });
});

describe('computeBackoffMs', () => {
  it('is exponential (30s,60s,120s…), capped at 1h; jitter injectable', () => {
    const noJitter = () => 0.5; // -> jitter factor 1.0
    expect(computeBackoffMs(1, noJitter)).toBe(30_000);
    expect(computeBackoffMs(2, noJitter)).toBe(60_000);
    expect(computeBackoffMs(3, noJitter)).toBe(120_000);
    expect(computeBackoffMs(MAX_SYNC_ATTEMPTS, noJitter)).toBeLessThanOrEqual(3_600_000);
  });
});

describe('normalizePhone (KSA E.164)', () => {
  it('normalizes common KSA formats', () => {
    expect(normalizePhone('0501234567')).toBe('+966501234567');
    expect(normalizePhone('+966501234567')).toBe('+966501234567');
    expect(normalizePhone('966501234567')).toBe('+966501234567');
    expect(normalizePhone('501234567')).toBe('+966501234567');
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });
});

describe('round2', () => {
  it('rounds to 2 decimals', () => {
    expect(round2(25.005)).toBe(25.01);
    expect(round2(25)).toBe(25);
  });
});

describe('shouldResendCreateOrder (duplicate-send guard)', () => {
  it('NEVER re-sends Create Order once a Lazywait ref exists', () => {
    expect(shouldResendCreateOrder({ lazywait_ref: 'ORDER_REF_1' })).toBe(false);
  });
  it('allows the first send when no ref is stored yet', () => {
    expect(shouldResendCreateOrder({ lazywait_ref: null })).toBe(true);
    expect(shouldResendCreateOrder({ lazywait_ref: '' })).toBe(true);
    expect(shouldResendCreateOrder({})).toBe(true);
  });
});

describe('parseRetryAfterMs', () => {
  it('parses delta-seconds, keeping a valid 0 (retry now)', () => {
    expect(parseRetryAfterMs('120')).toBe(120_000);
    expect(parseRetryAfterMs('0')).toBe(0);              // must NOT become null
  });
  it('parses an HTTP-date relative to now', () => {
    const now = Date.parse('2026-07-08T00:00:00Z');
    expect(parseRetryAfterMs('Wed, 08 Jul 2026 00:00:30 GMT', now)).toBe(30_000);
    // A past date clamps to 0 rather than going negative.
    expect(parseRetryAfterMs('Wed, 08 Jul 2026 00:00:00 GMT', now + 5_000)).toBe(0);
  });
  it('returns null for absent/blank/garbage values (falls back to backoff)', () => {
    expect(parseRetryAfterMs(null)).toBeNull();
    expect(parseRetryAfterMs(undefined)).toBeNull();
    expect(parseRetryAfterMs('')).toBeNull();
    expect(parseRetryAfterMs('soon')).toBeNull();
  });
});

describe('STALE_SYNC_TIMEOUT_MINUTES', () => {
  it('is a safe 5–10 min lease window, longer than the worker network budget', () => {
    expect(STALE_SYNC_TIMEOUT_MINUTES).toBeGreaterThanOrEqual(5);
    expect(STALE_SYNC_TIMEOUT_MINUTES).toBeLessThanOrEqual(10);
  });
});

// ---------------------------------------------------------------------------
// Customer-confirmation lifecycle helpers
// ---------------------------------------------------------------------------
describe('extractOrderRef', () => {
  it('returns a trimmed non-empty order_ref, else null', () => {
    expect(extractOrderRef({ order: { order_ref: 'REF_1' } })).toBe('REF_1');
    expect(extractOrderRef({ order: { order_ref: '  REF_2 ' } })).toBe('REF_2');
    expect(extractOrderRef({ order: { order_ref: '' } })).toBeNull();
    expect(extractOrderRef({ order: { order_ref: null } })).toBeNull();
    expect(extractOrderRef({ order: {} })).toBeNull();
    expect(extractOrderRef({})).toBeNull();
    expect(extractOrderRef(null)).toBeNull();
    expect(extractOrderRef('nonsense')).toBeNull();
  });
});

describe('classifyCreateOrderResult (customer-confirmation safety)', () => {
  it('OK only for 2xx + success:true + a usable order_ref', () => {
    const r = classifyCreateOrderResult({ status: 200, data: { success: true, order: { order_ref: 'R1' } } });
    expect(r.kind).toBe('ok');
    expect(r.orderRef).toBe('R1');
  });
  it('2xx + success:true but NO ref is AMBIGUOUS (missing_ref) — never resent', () => {
    const r = classifyCreateOrderResult({ status: 200, data: { success: true, order: {} } });
    expect(r.kind).toBe('ambiguous');
    expect(r.confirmationReason).toBe('missing_ref');
    expect(r.orderRef).toBeNull();
  });
  it('2xx without success/ref is AMBIGUOUS (ambiguous_response)', () => {
    const r = classifyCreateOrderResult({ status: 200, data: { foo: 'bar' } });
    expect(r.kind).toBe('ambiguous');
    expect(r.confirmationReason).toBe('ambiguous_response');
  });
  it('429 is the ONLY safe_retry (explicit not-processed)', () => {
    expect(classifyCreateOrderResult({ status: 429 }).kind).toBe('safe_retry');
  });
  it('status 0 timeout vs network map to distinct ambiguous reasons', () => {
    expect(classifyCreateOrderResult({ status: 0, error: 'timeout' }).confirmationReason).toBe('timeout');
    expect(classifyCreateOrderResult({ status: 0, error: 'connection reset' }).confirmationReason).toBe('connection');
    expect(classifyCreateOrderResult({ status: 0, error: 'timeout' }).kind).toBe('ambiguous');
  });
  it('5xx is AMBIGUOUS (provider_5xx) — the POS may have created it', () => {
    const r = classifyCreateOrderResult({ status: 503 });
    expect(r.kind).toBe('ambiguous');
    expect(r.confirmationReason).toBe('provider_5xx');
  });
  it('401/403/other-4xx are TERMINAL known failures (never confirmation_required)', () => {
    expect(classifyCreateOrderResult({ status: 401 }).kind).toBe('terminal');
    expect(classifyCreateOrderResult({ status: 403 }).kind).toBe('terminal');
    expect(classifyCreateOrderResult({ status: 400 }).kind).toBe('terminal');
    expect(classifyCreateOrderResult({ status: 422 }).kind).toBe('terminal');
  });
});

describe('computePosNextAttempt (5 attempts / 10-minute deadline)', () => {
  const t0 = Date.parse('2026-07-20T00:00:00.000Z');
  const deadline = t0 + POS_DEADLINE_MINUTES * 60_000;

  it('exposes the fixed schedule contract', () => {
    expect(MAX_POS_ATTEMPTS).toBe(5);
    expect(POS_DEADLINE_MINUTES).toBe(10);
    expect([...POS_RETRY_OFFSETS_MIN]).toEqual([0, 1, 3, 6, 9]);
  });
  it('schedules attempt N+1 at started + offset[N] within the window', () => {
    expect(computePosNextAttempt(t0, 1, deadline)).toEqual({ final: false, nextAttemptAtMs: t0 + 1 * 60_000 });
    expect(computePosNextAttempt(t0, 2, deadline)).toEqual({ final: false, nextAttemptAtMs: t0 + 3 * 60_000 });
    expect(computePosNextAttempt(t0, 3, deadline)).toEqual({ final: false, nextAttemptAtMs: t0 + 6 * 60_000 });
    expect(computePosNextAttempt(t0, 4, deadline)).toEqual({ final: false, nextAttemptAtMs: t0 + 9 * 60_000 });
  });
  it('is FINAL once the attempt ceiling is hit', () => {
    expect(computePosNextAttempt(t0, 5, deadline)).toEqual({ final: true });
    expect(computePosNextAttempt(t0, 6, deadline)).toEqual({ final: true });
  });
  it('is FINAL when the next scheduled attempt would fall past the deadline', () => {
    const tightDeadline = t0 + 2 * 60_000; // only room for +1min
    expect(computePosNextAttempt(t0, 1, tightDeadline)).toEqual({ final: false, nextAttemptAtMs: t0 + 60_000 });
    expect(computePosNextAttempt(t0, 2, tightDeadline)).toEqual({ final: true }); // +3min > deadline
  });
  it('with no deadline, only the attempt ceiling bounds it', () => {
    expect(computePosNextAttempt(t0, 4, null)).toEqual({ final: false, nextAttemptAtMs: t0 + 9 * 60_000 });
    expect(computePosNextAttempt(t0, 5, null)).toEqual({ final: true });
  });
});

// ===========================================================================
// Base URL — FAIL CLOSED (no implicit production fallback)
//
// A blank `integration_settings.public_config.base_url` used to fall back to
// DEFAULT_BASE_URL, the PRODUCTION Lazywait host. The live pilot posts to the
// DEV host, so that fallback would have started sending live customer orders to
// a POS nobody watches. These tests pin the replacement behaviour: a
// configuration fault is TERMINAL and NAMED, it never becomes an HTTP request,
// and it never enters the retry / customer-confirmation classifiers.
// ===========================================================================
describe('resolveLazywaitBaseUrl (fail closed)', () => {
  it('names the terminal reason as a stable machine string', () => {
    expect(LAZYWAIT_BASE_URL_NOT_CONFIGURED).toBe('lazywait_base_url_not_configured');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['empty string', ''],
    ['spaces', '   '],
    ['tabs + newline', '\t\n '],
  ])('rejects %s with the named terminal reason — never DEFAULT_BASE_URL', (_label, raw) => {
    const r = resolveLazywaitBaseUrl(raw);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe(LAZYWAIT_BASE_URL_NOT_CONFIGURED);
    expect(JSON.stringify(r)).not.toContain('apiv2.lazywait.com');
  });

  it('accepts a configured host and normalises trailing slashes', () => {
    expect(resolveLazywaitBaseUrl('https://apiv2-dev.lazywait.com/v1'))
      .toEqual({ ok: true, baseUrl: 'https://apiv2-dev.lazywait.com/v1' });
    expect(resolveLazywaitBaseUrl('  https://apiv2-dev.lazywait.com/v1///  '))
      .toEqual({ ok: true, baseUrl: 'https://apiv2-dev.lazywait.com/v1' });
  });

  it('DEFAULT_BASE_URL still names the production host, but is never returned as a default', () => {
    expect(DEFAULT_BASE_URL).toBe('https://apiv2.lazywait.com/v1');
    for (const blank of [undefined, null, '', '   ']) {
      const r = resolveLazywaitBaseUrl(blank);
      expect(r).not.toEqual({ ok: true, baseUrl: DEFAULT_BASE_URL });
    }
  });

  // -------------------------------------------------------------------------
  // Shape, not just emptiness. A non-blank but unusable value would otherwise
  // reach `fetch`, throw, and come back as `status: 0` — which
  // classifyCreateOrderResult reads as ambiguous -> confirmation_required on a
  // REAL customer order. Same bad outcome as the blank case, reached by a typo.
  // -------------------------------------------------------------------------
  it('names the malformed reason as a stable machine string, distinct from blank', () => {
    expect(LAZYWAIT_BASE_URL_INVALID).toBe('lazywait_base_url_invalid');
    expect(LAZYWAIT_BASE_URL_INVALID).not.toBe(LAZYWAIT_BASE_URL_NOT_CONFIGURED);
  });

  it.each([
    ['no scheme (the likeliest typo)', 'apiv2-dev.lazywait.com/v1'],
    ['misspelled scheme', 'htp://apiv2-dev.lazywait.com/v1'],
    ['free text', 'not a url'],
    ['scheme only', 'https://'],
    ['a bare path', '/v1'],
    ['a number', 12345],
    ['non-http scheme', 'ftp://apiv2-dev.lazywait.com/v1'],
    ['javascript scheme', 'javascript:alert(1)'],
  ])('rejects %s as INVALID, so it never reaches fetch', (_label, raw) => {
    const r = resolveLazywaitBaseUrl(raw);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe(LAZYWAIT_BASE_URL_INVALID);
    expect(JSON.stringify(r)).not.toContain('apiv2.lazywait.com');
  });

  /*
   * REVISED 2026-09-14, deliberately, and recorded rather than quietly edited.
   *
   * This case used to assert the guard was "shape only" and listed
   * `https://some-new-pos.example.com/api/v3`, `http://localhost:54321/v1` and
   * `https://10.0.0.4:8443/v1` as values that MUST resolve. That was a real
   * contract — the intent was that a POS host change should never be blocked by
   * a validator — and it is now wrong: the 2026-09-13 audit showed the same
   * permissiveness let a browser-writable DB column send the live POS Bearer
   * token to any host on the internet, or to link-local metadata.
   *
   * This is #332's lesson in reverse. A test that pins a deliberate limitation
   * must be revisited when the limitation is lifted; equally, a test that pins
   * deliberate permissiveness must be revisited when that permissiveness turns
   * out to be the vulnerability. Left alone, it would have stood as an argument
   * against the fix.
   *
   * The original intent is still honoured: every legitimate Lazywait host, dev
   * and production, still resolves. What no longer resolves is everything else.
   */
  it('does NOT reject a legitimately reconfigured POS — any lazywait.com host', () => {
    for (const good of [
      'https://apiv2-dev.lazywait.com/v1',   // the live value, pinned
      'https://apiv2.lazywait.com/v1',
      'https://some-new-pos.lazywait.com/api/v3',
      'https://lazywait.com/v1',
    ]) {
      expect(resolveLazywaitBaseUrl(good).ok, good).toBe(true);
    }
  });

  it('blank still reports NOT_CONFIGURED, not INVALID — the two stay distinguishable', () => {
    for (const blank of [undefined, null, '', '   ', '\t\n ']) {
      const r = resolveLazywaitBaseUrl(blank);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe(LAZYWAIT_BASE_URL_NOT_CONFIGURED);
    }
  });
});

describe('lazywaitFetch — refuses to send without a configured base URL', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['undefined', undefined as unknown as string],
    ['empty string', ''],
    ['whitespace only', '  \t '],
  ])('throws LazywaitConfigError on %s and issues NO request', async (_label, baseUrl) => {
    const cfg = { baseUrl, clientId: 'CID_1', apiToken: 'lw_live_T' } as LazywaitConfig;
    await expect(
      lazywaitFetch(cfg, { method: 'POST', path: '/pos/orders/create', body: { a: 1 } }),
    ).rejects.toMatchObject({
      name: 'LazywaitConfigError',
      reason: LAZYWAIT_BASE_URL_NOT_CONFIGURED,
    });
    // The whole point: nothing left the process, so nothing reached production.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does NOT report the config fault as status 0 (which classifies as retryable/ambiguous)', async () => {
    const cfg = { baseUrl: '', clientId: 'CID_1', apiToken: 'lw_live_T' } as LazywaitConfig;
    const err = await lazywaitFetch(cfg, { method: 'POST', path: '/pos/orders/create' })
      .then(() => null, (e) => e);
    expect(err).toBeInstanceOf(LazywaitConfigError);
    // A returned `{status: 0}` would have been routed to network_error /
    // confirmation_required. Assert it is an exception, not a response.
    expect(err).not.toHaveProperty('status');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a present base URL behaves exactly as before — one request, to that host', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, order: { order_ref: 'REF_9' } }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    );
    const cfg: LazywaitConfig = {
      baseUrl: 'https://apiv2-dev.lazywait.com/v1', clientId: 'CID_1', apiToken: 'lw_live_T',
    };
    const res = await lazywaitFetch(cfg, { method: 'POST', path: '/pos/orders/create', body: { a: 1 } });
    expect(res.ok).toBe(true);
    expect(res.status).toBe(200);
    expect(extractOrderRef(res.data)).toBe('REF_9');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://apiv2-dev.lazywait.com/v1/pos/orders/create?client_id=CID_1');
    expect(String(url)).not.toContain('apiv2.lazywait.com/v1/pos');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer lw_live_T');
  });

  it('a trailing-slash base URL still produces the same single-slash path', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const cfg: LazywaitConfig = {
      baseUrl: 'https://apiv2-dev.lazywait.com/v1/', clientId: 'CID_1', apiToken: 'lw_live_T',
    };
    await lazywaitFetch(cfg, { method: 'GET', path: '/platform/branches' });
    expect(String(fetchMock.mock.calls[0][0]))
      .toBe('https://apiv2-dev.lazywait.com/v1/platform/branches?client_id=CID_1');
  });
});

describe('the config fault does NOT disturb the existing classifiers', () => {
  it('classifyLazywaitError is unchanged — status 0 is still retryable network_error', () => {
    expect(classifyLazywaitError(0)).toEqual({ kind: 'retryable', reason: 'network_error' });
    expect(classifyLazywaitError(429)).toEqual({ kind: 'retryable', reason: 'rate_limited' });
    expect(classifyLazywaitError(503)).toEqual({ kind: 'retryable', reason: 'server_error_503' });
    expect(classifyLazywaitError(401)).toEqual({ kind: 'terminal', reason: 'auth_invalid_key' });
    expect(classifyLazywaitError(403, 'LICENSE_EXPIRED')).toEqual({ kind: 'terminal', reason: 'license_expired' });
    expect(classifyLazywaitError(200)).toEqual({ kind: 'ok', reason: 'ok' });
  });

  it('classifyCreateOrderResult is unchanged — status 0 is still ambiguous -> confirmation', () => {
    expect(classifyCreateOrderResult({ status: 0, error: 'timeout' })).toEqual({
      kind: 'ambiguous', reason: 'timeout', orderRef: null, confirmationReason: 'timeout',
    });
    expect(classifyCreateOrderResult({ status: 0, error: 'boom' })).toEqual({
      kind: 'ambiguous', reason: 'network_error', orderRef: null, confirmationReason: 'connection',
    });
    expect(classifyCreateOrderResult({ status: 429 }))
      .toEqual({ kind: 'safe_retry', reason: 'rate_limited', orderRef: null });
    expect(classifyCreateOrderResult({ status: 500 })).toEqual({
      kind: 'ambiguous', reason: 'server_error_500', orderRef: null, confirmationReason: 'provider_5xx',
    });
    expect(classifyCreateOrderResult({ status: 200, data: { success: true, order: { order_ref: 'R' } } }))
      .toEqual({ kind: 'ok', reason: 'created', orderRef: 'R' });
    expect(classifyCreateOrderResult({ status: 401 }))
      .toEqual({ kind: 'terminal', reason: 'auth_invalid_key', orderRef: null });
  });

  it('neither classifier knows the config reason — it can only arrive as a pre-flight failure', () => {
    const reasons = [
      classifyLazywaitError(0).reason, classifyLazywaitError(429).reason,
      classifyLazywaitError(500).reason, classifyLazywaitError(401).reason,
      classifyCreateOrderResult({ status: 0 }).reason,
      classifyCreateOrderResult({ status: 429 }).reason,
      classifyCreateOrderResult({ status: 500 }).reason,
    ];
    expect(reasons).not.toContain(LAZYWAIT_BASE_URL_NOT_CONFIGURED);
  });

  it('the retry budget/schedule is untouched', () => {
    expect(MAX_POS_ATTEMPTS).toBe(5);
    expect(POS_DEADLINE_MINUTES).toBe(10);
    expect([...POS_RETRY_OFFSETS_MIN]).toEqual([0, 1, 3, 6, 9]);
  });
});


/*
 * SSRF allowlist — added 2026-09-14 for audit finding 2.2.
 *
 * `base_url` is a browser-writable DB column and `lazywaitFetch` attaches the
 * live POS Bearer token to every request built from it, so "is this a valid
 * URL" was never the right question. These pin the answer to "is this a host we
 * are allowed to send the token to".
 */
describe('resolveLazywaitBaseUrl — host allowlist (SSRF)', () => {
  it('accepts the host in use today and the production host', () => {
    expect(resolveLazywaitBaseUrl('https://apiv2-dev.lazywait.com/v1').ok).toBe(true);
    expect(resolveLazywaitBaseUrl('https://apiv2.lazywait.com/v1').ok).toBe(true);
    expect(resolveLazywaitBaseUrl('https://lazywait.com/v1').ok).toBe(true);
  });

  it('REFUSES an attacker-controlled host — the token-exfiltration case', () => {
    const r = resolveLazywaitBaseUrl('https://collector.attacker.example/v1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe(LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED);
  });

  it('REFUSES suffix confusion — a host that merely CONTAINS the brand', () => {
    expect(resolveLazywaitBaseUrl('https://lazywait.com.attacker.example/v1').ok).toBe(false);
    expect(resolveLazywaitBaseUrl('https://notlazywait.com/v1').ok).toBe(false);
  });

  it('REFUSES internal and metadata destinations in every notation', () => {
    for (const h of [
      'https://169.254.169.254/v1',
      'https://127.0.0.1/v1',
      'https://localhost/v1',
      'https://2130706433/v1',
      'https://0x7f000001/v1',
      'https://[::1]/v1',
    ]) {
      expect(resolveLazywaitBaseUrl(h).ok, h).toBe(false);
    }
  });

  it('REFUSES cleartext http even on an allowed host', () => {
    const r = resolveLazywaitBaseUrl('http://apiv2.lazywait.com/v1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe(LAZYWAIT_BASE_URL_INVALID);
  });

  it('is case-insensitive and tolerates a trailing dot on the host', () => {
    expect(resolveLazywaitBaseUrl('https://APIV2.LAZYWAIT.COM/v1').ok).toBe(true);
    expect(resolveLazywaitBaseUrl('https://apiv2.lazywait.com./v1').ok).toBe(true);
  });
});
