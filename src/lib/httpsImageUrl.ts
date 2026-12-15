/**
 * The catalog's image URL rule, in the browser.
 *
 * THIS MIRRORS SQL. `public.is_https_image_url(text)`, as redefined by
 * `supabase/migrations/20261215120000_image_url_check_strict.sql`, is the rule
 * the `products_image_url_safe` and `homepage_banners_image_url_safe` CHECKs
 * enforce. The database is the boundary; this copy only lets the console refuse
 * a value before it writes anything (the CSV menu import, F-DELTA-04-003 and
 * F-DELTA-15-001), instead of learning it from a constraint name part-way
 * through. Change both together: `httpsImageUrl.test.ts` carries the
 * migration's own accept and refuse lists (its section 4.4).
 *
 * The rule: https only (any letter case), 9 to 2048 characters, a host that is
 * not empty, does not start with `.` and holds no `:`, `@` or `\`, an optional
 * `:port` of 1 to 5 digits, then optionally a path, query or fragment. No
 * character anywhere after `https://` may be whitespace, a control character
 * or one of an explicit Unicode list (C1 controls, no-break spaces, zero-width
 * and bidirectional formatting characters). NULL and the empty string are
 * false, as in SQL; a caller that allows an empty image checks for it first.
 *
 * Two deliberate equivalences: SQL counts length in characters, so this counts
 * code points, not UTF-16 units; and SQL's `[:space:][:cntrl:]` is written as
 * U+0000-U+0020 and U+007F, the characters those classes hold in every locale.
 * A locale that adds more to them makes the server stricter than this copy,
 * never looser, and the server still refuses.
 */

/** The characters refused anywhere after `https://` (SQL: `[:space:][:cntrl:]` plus the list). */
const FORBIDDEN =
  '\\u0000-\\u0020\\u007f-\\u00a0\\u061c\\u1680\\u2000-\\u200f\\u2028-\\u202f' +
  '\\u205f-\\u2064\\u2066-\\u2069\\u3000\\ufeff';

const PATTERN = new RegExp(
  `^https://[^${FORBIDDEN}/?#@\\\\:.][^${FORBIDDEN}/?#@\\\\:]*(:[0-9]{1,5})?([/?#][^${FORBIDDEN}]*)?$`,
  'iu',
);

/** True when the database's image URL rule would accept `url`. */
export function isHttpsImageUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const length = Array.from(url).length;
  return length >= 9 && length <= 2048 && PATTERN.test(url);
}
