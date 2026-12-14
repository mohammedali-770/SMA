/**
 * F-TAA4-005: `productImages.removeByUrl` deletes only an object of THIS
 * project's bucket, and only when no other row still points at it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { remove, counts, calls } = vi.hoisted(() => ({
  remove: vi.fn(),
  counts: {
    products: 0,
    homepage_banners: 0,
    error: null as null | { message: string },
    errorOn: null as null | 'products' | 'homepage_banners',
  },
  // What the code actually asked (F-DELTA-15-004): the table, the select, the
  // like() column and pattern, and the storage bucket.
  calls: {
    like: [] as Array<{ table: string; select: unknown[]; column: string; pattern: string }>,
    buckets: [] as string[],
  },
}));
vi.mock('./supabase', () => ({
  supabase: {
    from: (table: 'products' | 'homepage_banners') => ({
      select: (...select: unknown[]) => ({
        like: async (column: string, pattern: string) => {
          calls.like.push({ table, select, column, pattern });
          const failing = counts.errorOn === null || counts.errorOn === table;
          return { count: counts[table], error: failing ? counts.error : null };
        },
      }),
    }),
    storage: {
      from: (bucket: string) => {
        calls.buckets.push(bucket);
        return { remove };
      },
    },
  },
}));

import { productImages } from './api';

const PROJECT = 'https://ref.supabase.co';

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', PROJECT);
  remove.mockReset().mockResolvedValue({ data: [], error: null });
  counts.products = 0;
  counts.homepage_banners = 0;
  counts.error = null;
  counts.errorOn = null;
  calls.like.length = 0;
  calls.buckets.length = 0;
});

const own = `${PROJECT}/storage/v1/object/public/product-images/products/a.jpg`;

describe('productImages.removeByUrl', () => {
  it('removes an unreferenced object of this project', async () => {
    await productImages.removeByUrl(own);
    expect(remove).toHaveBeenCalledWith(['products/a.jpg']);
  });

  it('keeps the file while another product still uses it', async () => {
    counts.products = 1;
    await productImages.removeByUrl(own);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps the file while a banner still uses it', async () => {
    counts.homepage_banners = 1;
    await productImages.removeByUrl(own);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps the file when the reference check itself fails', async () => {
    counts.error = { message: 'boom' };
    await productImages.removeByUrl(own);
    expect(remove).not.toHaveBeenCalled();
  });

  it('asks both tables by image_url with the object path anywhere in the value, then deletes from product-images', async () => {
    await productImages.removeByUrl(own);
    // `%path%`, not `path%`: a stored value is the FULL public URL, so a prefix
    // match would never find a reference and the file would be deleted while
    // still in use.
    expect(calls.like).toEqual([
      { table: 'products', select: ['id', { count: 'exact', head: true }], column: 'image_url', pattern: '%products/a.jpg%' },
      {
        table: 'homepage_banners',
        select: ['id', { count: 'exact', head: true }],
        column: 'image_url',
        pattern: '%products/a.jpg%',
      },
    ]);
    expect(calls.buckets).toEqual(['product-images']);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('a stored full URL is matched by the pattern the code sends', async () => {
    await productImages.removeByUrl(own);
    const pattern = calls.like[0].pattern;
    // SQL LIKE with only `%` wildcards, evaluated on the value a product row holds.
    const re = new RegExp(`^${pattern.split('%').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    expect(re.test(own)).toBe(true);
    expect(re.test(`${own}?v=2`)).toBe(true);
  });

  it.each(['products', 'homepage_banners'] as const)(
    'keeps the file when only the %s check fails',
    async (table) => {
      counts.error = { message: 'boom' };
      counts.errorOn = table;
      await productImages.removeByUrl(own);
      expect(remove).not.toHaveBeenCalled();
      expect(calls.buckets).toEqual([]);
    },
  );

  it('ignores a URL on another host that carries the bucket marker', async () => {
    await productImages.removeByUrl(
      'https://evil.example/storage/v1/object/public/product-images/products/a.jpg',
    );
    expect(remove).not.toHaveBeenCalled();
  });
});
