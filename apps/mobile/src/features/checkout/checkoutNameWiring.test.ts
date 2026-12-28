/**
 * Source-level, like the other checkout wiring tests: the suite may not render
 * React Native. It pins the order of events the feature depends on.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
const screen = read('./CheckoutScreen.tsx');
const service = read('../profile/profileService.ts');

describe('the name asked once at checkout', () => {
  it('is saved before either kind of order is sent, because the server reads it from the profile', () => {
    const save = screen.indexOf('await saveCustomerName(nameDraft');
    expect(save).toBeGreaterThan(-1);
    expect(save).toBeLessThan(screen.indexOf('await checkout.begin(orderInput)'));
    expect(save).toBeLessThan(screen.indexOf('await orders.placeAndSync(orderInput)'));
  });

  it('sends no order when the name did not save', () => {
    expect(screen).toMatch(/if \(saved\.status === 'failed'\) \{\s*setError\([^;]*;\s*return;/);
  });

  it('shows the field only while the account has no name', () => {
    expect(screen).toContain('const askName = needsCustomerName(profile);');
    expect(screen).toMatch(/\{askName \? \(\s*<Section title=\{nameCopy\[lang\]\.label\}>/);
  });

  it('never writes the email, so asking for a name cannot erase one', () => {
    const body = service.slice(service.indexOf('export async function saveCustomerNameOnly'));
    expect(body).toContain('.update({ full_name: fullName })');
    expect(body).not.toMatch(/email/);
  });
});
