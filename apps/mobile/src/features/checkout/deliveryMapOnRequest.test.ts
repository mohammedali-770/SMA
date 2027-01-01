/**
 * Every mounted map is one billed Google load, so Checkout draws its preview
 * only when the customer asks (owner decision 2027-01-01). Source-level, like
 * the other checkout wiring tests: the suite may not render React Native.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const section = readFileSync(resolve(__dirname, './view/DeliveryLocationSection.tsx'), 'utf8');

describe('the delivery map at checkout', () => {
  it('is mounted in one place, only after the customer asks for it', () => {
    expect(section.match(/<LocationPickerMap\b/g)).toHaveLength(1);
    expect(section).toMatch(/\{mapShown \? \(\s*<LocationPickerMap\b/);
    expect(section).toContain('useState<string | null>(null)');
  });

  it('is asked for by one button and goes away when the location is being changed', () => {
    expect(section.match(/setMapShownFor\(locationKey\)/g)).toHaveLength(1);
    expect(section).toContain('setMapShownFor(null); onStartChange();');
  });
});
