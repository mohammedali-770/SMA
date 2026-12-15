/**
 * F-X14-014: every console form that schedules a window (coupons, loyalty
 * campaigns, banners) reads its `datetime-local` fields through the one Riyadh
 * helper, so none can drift back to the browser's zone. Read from source: the
 * banner and campaign panels keep their converter private.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

const FILES = [
  'src/lib/couponsApi.ts',
  'src/components/admin/LoyaltyCampaignsPanel.tsx',
  'src/components/admin/BannerManagementPanel.tsx',
];

describe('scheduling windows are Riyadh time', () => {
  it.each(FILES)('%s converts through riyadhInputToIso', (file) => {
    const src = read(file);
    expect(src).toMatch(/riyadhInputToIso/);
    // The browser-zone parse this replaced.
    expect(src).not.toMatch(/new Date\(v\)\.toISOString\(\)/);
  });
});
