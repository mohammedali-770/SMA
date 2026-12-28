import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * While every branch is closed the customer can still use the app.
 *
 * WHAT WENT WRONG. Branches close by themselves at their working hours since
 * 2026-12-27, and a closed branch is hidden from customers. So every night the
 * order-type pop-up covered every tab, and /select behind it was an empty list
 * with no way back. The menu itself was loaded the whole time.
 */
const read = (rel: string) => readFileSync(resolve(__dirname, '../..', rel), 'utf8');

describe('nothing holds the customer while no branch is open', () => {
  it('the order-type pop-up stays away', () => {
    expect(read('app/(tabs)/_layout.tsx')).toMatch(/const requireOrderChoice =[^;]*!orderCtx\.browseOnly/);
  });

  it('the menu renders instead of waiting for a branch', () => {
    const home = read('features/menu/HomeMenuScreen.tsx');
    expect(home).toContain(') : !orderCtx.valid && !orderCtx.browseOnly ? (');
    expect(home).toContain('browseOnly: orderCtx.browseOnly,');
  });

  it('the branch screen can be left, by its button and by Android Back', () => {
    const select = read('features/order/OrderTypeSelectScreen.tsx');
    expect(select).toContain('const canLeave = valid || browseOnly;');
    expect(select).toContain('showBack={canLeave}');
    expect(select).toContain('if (canLeave) {');
  });

  it('checkout is still offered only with a valid choice', () => {
    expect(read('features/cart/CartScreen.tsx')).toContain('{orderCtx.valid ? <Pressable');
  });
});
