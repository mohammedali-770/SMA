/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { formatAmount } from '../design-system/generated/money';
import { Product, Category } from '../types';
import { readCsv } from './csvReader';
import { isHttpsImageUrl } from '../lib/httpsImageUrl';

/**
 * Calculates distance in kilometers between two coordinates using the Haversine formula.
 */
export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return Number(d.toFixed(1));
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

/**
 * Saudi Arabia VAT calculation helper.
 * Since prices must be displayed VAT-inclusive, we can extract the VAT portion
 * and the subtotal pre-VAT.
 */
export function getVATBreakdown(totalInclusive: number, vatPercentage: number = 15) {
  const vatRate = vatPercentage / 100;
  // totalInclusive = subtotalExcludingVat * (1 + vatRate)
  const subtotalExcludingVat = totalInclusive / (1 + vatRate);
  const vatAmount = totalInclusive - subtotalExcludingVat;
  return {
    subtotalExcludingVat: Number(subtotalExcludingVat.toFixed(2)),
    vatAmount: Number(vatAmount.toFixed(2)),
    totalInclusive: Number(totalInclusive.toFixed(2))
  };
}

/** Generate a short unique-enough id of the form "<prefix>-<9 base36 chars>". */
export function generateId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Formats a numeric amount as a Saudi-Riyal currency string with the locale's
 * currency label — "123.00 SAR" (en) / "123.00 ر.س" (ar).
 *
 * Centralises the `amount.toFixed(2)` + label pattern that was duplicated across
 * the mobile and admin views. The admin views previously hardcoded " SAR" even
 * in Arabic; routing them through here makes the label follow the active
 * language ("ر.س" is the abbreviation used everywhere else in the app).
 *
 * STRING CONTEXTS ONLY. Where the amount is rendered as JSX, use the `Price`
 * component instead — it draws the official SAMA riyal symbol rather than a
 * text code. A textual label is unavoidable here because the remaining call
 * sites interpolate the amount into a sentence, where an element cannot go.
 *
 * The number comes from the shared design-system money module, so decimals and
 * grouping are identical to `Price`: one implementation of "how much" in the
 * product, differing only in the label.
 */
export function formatSAR(amount: number, lang: 'en' | 'ar' = 'en'): string {
  return `${formatAmount(amount)} ${lang === 'ar' ? 'ر.س' : 'SAR'}`;
}

const RIYADH_TZ = 'Asia/Riyadh';

/**
 * Formats an ISO timestamp as "YYYY-MM-DD HH:mm" in Saudi (Riyadh, UTC+3) local
 * time. Receipts and history previously rendered raw UTC via toISOString(),
 * which showed the wrong wall-clock time to Saudi users.
 */
export function formatRiyadhDateTime(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-CA', { timeZone: RIYADH_TZ }); // YYYY-MM-DD
  const time = d.toLocaleTimeString('en-GB', { timeZone: RIYADH_TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  return `${date} ${time}`;
}

/**
 * The console's clock: Riyadh wall time, Latin digits, 24-hour, whatever the
 * device's zone and whatever language the console is showing.
 *
 * Audit trails and hover times used `toLocaleString()` in the DEVICE zone with
 * no label, while reports and receipts were already Riyadh — so an owner
 * abroad read 21:30 for a 00:30 Riyadh event. In Arabic, `ar-SA` also rendered
 * Arabic-Indic digits and a 12-hour clock beside Latin-digit prices, which is
 * what `design-system/money.ts` rules out for numbers.
 *
 * Assembled from `formatToParts`, so the shape is fixed here rather than
 * borrowed from a locale's punctuation, which differs between ICU builds.
 */
const RIYADH_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: RIYADH_TZ,
  numberingSystem: 'latn',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

type ClockInput = string | number | Date | null | undefined;

function riyadhClock(input: ClockInput): { date: string; time: string } | null {
  if (input === null || input === undefined || input === '') return null;
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const { type, value } of RIYADH_CLOCK.formatToParts(d)) part[type] = value;
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    time: `${part.hour}:${part.minute}:${part.second}`,
  };
}

/** "YYYY-MM-DD HH:mm:ss" in Riyadh time; "—" when there is no usable instant. */
export function formatRiyadhDateTimeSeconds(input: ClockInput): string {
  const clock = riyadhClock(input);
  return clock ? `${clock.date} ${clock.time}` : '—';
}

/** "HH:mm:ss" in Riyadh time; "—" when there is no usable instant. */
export function formatRiyadhTimeSeconds(input: ClockInput): string {
  const clock = riyadhClock(input);
  return clock ? clock.time : '—';
}

/**
 * Returns the "YYYY-MM-DD" calendar date of an ISO timestamp in Riyadh local
 * time, for date-range filtering that must agree with the branch's local day
 * (slicing the UTC string put late-evening orders on the wrong day).
 */
export function riyadhDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: RIYADH_TZ });
}

/**
 * First and last calendar day ("YYYY-MM-DD", Riyadh local) of the month that
 * contains `now` (defaults to the current instant). Used to default report date
 * ranges to the current month instead of a hardcoded window that never rolls
 * over. Kept in Riyadh time so the boundaries agree with riyadhDateOnly().
 */
export function riyadhMonthRange(now: Date = new Date()): { start: string; end: string } {
  const today = now.toLocaleDateString('en-CA', { timeZone: RIYADH_TZ }); // YYYY-MM-DD
  const [year, month] = today.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  // Day 0 of the *next* month is the last day of this month (handles 28–31).
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(lastDay)}` };
}

/**
 * Saudi Arabia is UTC+3 year-round — it has no daylight saving — so a Riyadh
 * calendar day maps to a fixed UTC instant with no seasonal correction. Written
 * as a literal offset rather than derived from `Intl`, because the derivation
 * would only ever return this value and the constant is checkable by eye.
 */
const RIYADH_UTC_OFFSET = '+03:00';
/** The same offset in milliseconds, for reading an instant as Riyadh wall time. */
const RIYADH_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * The UTC instant at which a Riyadh calendar day ("YYYY-MM-DD") begins.
 *
 * The inverse of `riyadhDateOnly`, and the reason the reports can now filter
 * server-side: the database stores `created_at` as an instant, while the report
 * form collects Riyadh calendar dates.
 */
export function riyadhDayStartIso(date: string): string {
  assertCalendarDate(date, 'riyadhDayStartIso');
  return new Date(`${date}T00:00:00${RIYADH_UTC_OFFSET}`).toISOString();
}

/** The next Riyadh calendar day ("YYYY-MM-DD"), rolling month and year. */
export function riyadhNextDay(date: string): string {
  assertCalendarDate(date, 'riyadhNextDay');
  const [year, month, day] = date.split('-').map(Number);
  // Date.UTC normalises an out-of-range day, so day+1 past the month end rolls.
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/** The shapes an `<input type="datetime-local">` produces: minutes, seconds or milliseconds. */
const DATETIME_LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

/**
 * A `datetime-local` value read as RIYADH wall time, as the instant it names
 * (ISO, UTC); `null` for an empty field (F-X14-014).
 *
 * The field yields a wall clock with no offset. The console shows every stored
 * window in Riyadh (`riyadhDateOnly`, `formatRiyadhDateTimeSeconds`), so the
 * field is read in Riyadh too, whatever zone the administrator's browser is in.
 * Reading it in the browser's zone meant an administrator abroad typed one clock
 * and the list then showed another. Riyadh has no daylight saving, so every wall
 * time names exactly one instant, and this and `isoToRiyadhInput` are exact
 * inverses.
 *
 * Throws on a value that is not a `datetime-local` shape rather than returning
 * `null`, which would silently clear a bound.
 */
export function riyadhInputToIso(value: string): string | null {
  if (value === '') return null;
  const m = DATETIME_LOCAL.exec(value);
  const instant = m
    ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}.${(m[5] ?? '0').padEnd(3, '0')}${RIYADH_UTC_OFFSET}`)
    : null;
  if (!instant || Number.isNaN(instant.getTime())) {
    throw new Error(`riyadhInputToIso: expected a datetime-local value, received ${JSON.stringify(value)}`);
  }
  return instant.toISOString();
}

/**
 * A stored instant as the `datetime-local` value that names it in RIYADH wall
 * time: the inverse of `riyadhInputToIso`. Blank for no value or a value that is
 * not an instant. Seconds and milliseconds are appended only when present: a
 * value the console wrote is minute-aligned and renders as `YYYY-MM-DDTHH:mm`,
 * the shape a browser normalises such a value to.
 */
export function isoToRiyadhInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Shift by the fixed offset and read the UTC fields: that IS Riyadh wall time.
  const r = new Date(d.getTime() + RIYADH_UTC_OFFSET_MS);
  const two = (n: number) => String(n).padStart(2, '0');
  const date = `${String(r.getUTCFullYear()).padStart(4, '0')}-${two(r.getUTCMonth() + 1)}-${two(r.getUTCDate())}`;
  let value = `${date}T${two(r.getUTCHours())}:${two(r.getUTCMinutes())}`;
  const seconds = r.getUTCSeconds();
  const millis = r.getUTCMilliseconds();
  if (seconds !== 0 || millis !== 0) value += `:${two(seconds)}`;
  if (millis !== 0) value += `.${String(millis).padStart(3, '0')}`;
  return value;
}

/** "YYYY-MM-DD", the shape an `<input type="date">` produces when it has a value. */
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a string is a usable calendar date for the helpers below.
 *
 * Exported because callers need to CHECK before converting rather than catch
 * afterwards: a cleared `<input type="date">` yields `''`, and these helpers are
 * called synchronously inside effects where a throw takes the panel down instead
 * of landing in a `.catch()`.
 */
export function isCalendarDate(date: string): boolean {
  if (!CALENDAR_DATE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  // ROUND-TRIP, not just "does it parse". Date silently ROLLS an impossible day:
  // '2026-02-30' parses happily and comes back as 2026-03-02, which would move a
  // report range by two days without telling anyone. Comparing the normalised
  // value against the input is what catches that.
  return parsed.toISOString().slice(0, 10) === date;
}

/**
 * Fail with a description instead of a bare `RangeError: Invalid time value`.
 *
 * `new Date('T00:00:00+03:00').toISOString()` throws that message with no
 * indication of which input was empty or which helper was called, which is a
 * miserable thing to find in a production stack trace.
 */
function assertCalendarDate(date: string, fn: string): void {
  if (!isCalendarDate(date)) {
    throw new Error(`${fn}: expected a YYYY-MM-DD calendar date, received ${JSON.stringify(date)}`);
  }
}

/**
 * A Riyadh calendar date range as the HALF-OPEN UTC instant window
 * `[from, to)` the ranged order feed expects.
 *
 * Half-open, and the upper bound is the start of the day AFTER `end`, so an
 * order placed at 23:59:59.7 Riyadh on the last day is included while one at
 * 00:00:00.0 the next day is not. A closed `<= end 23:59:59` bound would drop
 * the first and, at the next range's lower edge, count the second twice.
 */
export function riyadhRangeToUtc(start: string, end: string): { fromIso: string; toIso: string } {
  return {
    fromIso: riyadhDayStartIso(start),
    toIso: riyadhDayStartIso(riyadhNextDay(end)),
  };
}

/**
 * Creates a sample CSV data URL for menu import.
 *
 * `%EF%BB%BF` is the UTF-8 byte-order mark. Without it Excel opens the file in
 * the computer's legacy code page and the Arabic sample rows are unreadable —
 * and an administrator who then saves it gets a file the import refuses. The
 * text after the mark is the nine-column template, unchanged; the import strips
 * the mark again (`readCsv`, and `FileReader.readAsText` for a chosen file).
 */
export function getCSVTemplateData(): string {
  const headers = 'category_name_en,category_name_ar,product_name_en,product_name_ar,description_en,description_ar,price_sar,calories,image_url\n';
  const row1 = 'Burgers,برجر,Spicy Volcano Chicken,فولكانو دجاج مقرمش,Super spicy hand-breaded chicken,دجاج مقرمش حار جدا,29.00,710,https://images.unsplash.com/photo-1627662236973-4f8259149f71?auto=format&fit=crop&w=600&h=400&q=80\n';
  const row2 = 'Sides,المقبلات,Crispy French Fries,بطاطس مقلية مقرمشة,Classic golden fries,بطاطس ذهبية كلاسيكية,12.00,310,https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&h=400&q=80\n';
  const row3 = 'Drinks,المشروبات,Ice Cold Orange Juice,عصير برتقال مثلج,Fresh squeezed orange juice,عصير برتقال طازج معصور,10.00,120,\n';
  
  return 'data:text/csv;charset=utf-8,%EF%BB%BF' + encodeURIComponent(headers + row1 + row2 + row3);
}

/** The menu template's columns. A row may stop after the seventh, never run past the ninth. */
const MENU_CSV_COLUMNS = 9;

/** A price cell: digits, then optionally a point and one or two more. No separators, no currency. */
const MENU_CSV_PRICE = /^\d+(?:\.\d{1,2})?$/;

/**
 * A calories cell, when it is not blank: a whole number, digits only. A
 * trailing point and zeros ("450.0") is still that whole number — Excel writes
 * it so when the column is formatted with decimal places — and reads as 450.
 */
const MENU_CSV_CALORIES = /^\d+(?:\.0+)?$/;

/** The template's Arabic columns: category_name_ar, product_name_ar, description_ar. */
const MENU_CSV_ARABIC_COLUMNS = [1, 3, 5];

/** A character of the Arabic script, in the blocks a menu is written in (U+FEFF excluded). */
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;

/** A letter of any script. A cell of question marks, digits and spaces has none. */
const ANY_LETTER = /\p{L}/u;

/**
 * The import's refusals and row messages, in both console languages.
 */
const MENU_CSV_TEXT = {
  notUtf8: {
    en:
      'This file is not saved as UTF-8, so its Arabic text cannot be read, and nothing was imported. ' +
      'In Excel use Save As and choose "CSV UTF-8 (Comma delimited)", then import the new file.',
    ar:
      'هذا الملف غير محفوظ بترميز UTF-8، لذلك تعذّرت قراءة النص العربي فيه ولم يُستورد أي شيء. ' +
      'في Excel اختر «حفظ باسم» ونوع الملف «CSV UTF-8»، ثم استورد الملف الجديد.',
  },
  unclosedQuote: (row: number) => ({
    en:
      `Row ${row} opens a quoted cell that is never closed, so every row after it would be read ` +
      `into that one cell. Nothing was imported. Check the quotation marks on row ${row}.`,
    ar:
      `في الصف ${row} علامة اقتباس تفتح خلية ولا تُغلق، فتُقرأ كل الصفوف التي بعدها داخل تلك الخلية. ` +
      `لم يُستورد أي شيء. راجع علامات الاقتباس في الصف ${row}.`,
  }),
  tooWide: (row: number, count: number) => ({
    en:
      `Row ${row} has ${count} columns, but the template has ${MENU_CSV_COLUMNS}. A comma inside a cell ` +
      `must be inside quotes — saving from Excel as "CSV UTF-8" does this for you.`,
    ar:
      `عدد الأعمدة في الصف ${row} هو ${count}، بينما في النموذج ${MENU_CSV_COLUMNS} أعمدة. ` +
      'الفاصلة داخل الخلية يجب أن تكون بين علامتي اقتباس، والحفظ من Excel بصيغة «CSV UTF-8» يفعل ذلك تلقائياً.',
  }),
  duplicate: (row: number, name: string, category: string, inFile: boolean) => ({
    en: inFile
      ? `Row ${row} was skipped: "${name}" already appears earlier in this file under "${category}".`
      : `Row ${row} was skipped: "${name}" already exists on the menu under "${category}".`,
    ar: inFile
      ? `تم تخطي الصف ${row}: «${name}» مكرر في هذا الملف ضمن التصنيف «${category}».`
      : `تم تخطي الصف ${row}: «${name}» موجود أصلاً في المنيو ضمن التصنيف «${category}».`,
  }),
  badImage: (row: number, raw: string) => {
    // A long or invisible-character value is cut and quoted, never echoed whole.
    const shown = Array.from(raw).length > 80 ? `${Array.from(raw).slice(0, 80).join('')}…` : raw;
    return {
      en:
        `Row ${row} was skipped: its image cell is not an https image address the menu accepts: "${shown}". ` +
        'Use a full address that starts with https:// and has no spaces, or leave the cell empty.',
      ar:
        `تم تخطي الصف ${row}: خلية الصورة ليست عنوان صورة https يقبله المنيو: "${shown}". ` +
        'اكتب عنواناً كاملاً يبدأ بـ https:// وبلا مسافات، أو اترك الخلية فارغة.',
    };
  },
  empty: {
    en: 'The CSV file is empty or missing headers.',
    ar: 'ملف CSV فارغ أو ينقصه صف العناوين.',
  },
  tooFewColumns: (row: number) => ({
    en: `Row ${row} has insufficient columns (expected at least 7 columns).`,
    ar: `أعمدة الصف ${row} أقل من المطلوب (7 أعمدة على الأقل).`,
  }),
  missingFields: (row: number) => ({
    en: `Row ${row} contains missing required fields.`,
    ar: `في الصف ${row} حقول مطلوبة فارغة.`,
  }),
  badPrice: (row: number, raw: string) => ({
    en: `Row ${row} has an invalid price: "${raw}".`,
    ar: `السعر في الصف ${row} غير صالح: "${raw}".`,
  }),
  badCalories: (row: number, raw: string) => ({
    en:
      `Row ${row} has an invalid calories value: "${raw}". ` +
      'Write a whole number with no separators, such as 1200, or leave the cell empty.',
    ar:
      `قيمة السعرات الحرارية في الصف ${row} غير صالحة: "${raw}". ` +
      'اكتب رقماً صحيحاً بدون فواصل، مثل 1200، أو اترك الخلية فارغة.',
  }),
};

/**
 * The import's check before its first write (F-DELTA-15-001). The import is
 * not one transaction: it inserts row by row, so a row the database refuses
 * leaves the rows before it live. `parseCSVMenu` already skips a row whose
 * image would be refused; this checks EVERY product again right before the
 * write, so a list that did not come from the parser cannot start a partial
 * import over an image. Returns the refusal to show, or null when all pass.
 * A failure the browser cannot foresee (a network drop, another constraint)
 * can still stop an import part-way; only a server transaction closes that.
 */
export function importImageRefusal(
  products: readonly Pick<Product, 'nameEn' | 'imageUrl'>[],
  lang: 'en' | 'ar',
): string | null {
  const bad = products.filter((p) => (p.imageUrl ?? '') !== '' && !isHttpsImageUrl(p.imageUrl));
  if (bad.length === 0) return null;
  const names = bad.slice(0, 5).map((p) => `"${p.nameEn}"`).join(', ') + (bad.length > 5 ? ', …' : '');
  return lang === 'ar'
    ? `لم يُستورد أي شيء: صورة ${bad.length} من المنتجات ليست عنوان صورة https يقبله المنيو (${names}). ` +
      'صحّح خلية الصورة أو أفرغها، ثم افحص الجدول واستورده من جديد.'
    : `Nothing was imported: ${bad.length} product(s) have an image that is not an https image address ` +
      `the menu accepts (${names}). Correct or empty the image cell, then parse and import the sheet again.`;
}

/**
 * Parses a CSV string and returns new categories and products.
 *
 * Positional, in the template's nine-column order; the header row is skipped,
 * not read. Fields come from `readCsv`, so a quoted cell may hold commas, line
 * breaks and doubled quotes. Two problems refuse the WHOLE text, because no row
 * of it can be trusted: text that was not saved as UTF-8 (it holds U+FFFD, or
 * its Arabic columns hold question marks and no Arabic), and a quote that never
 * closes. Everything else is a per-row warning, and the other rows still go
 * through.
 */
export function parseCSVMenu(
  csvText: string,
  existingCategories: Category[],
  lang: 'en' | 'ar' = 'en',
  existingProducts: readonly Pick<Product, 'categoryId' | 'nameEn'>[] = [],
): {
  categories: Category[];
  products: Product[];
  errors: string[];
} {
  const products: Product[] = [];
  const newCategories: Category[] = [...existingCategories];
  const errors: string[] = [];
  // A product is the same product when its English name matches within the same
  // category, ignoring case and spacing - the rule categories already use.
  // Nothing was matched before, so re-importing a sheet, or one that overlapped
  // the Lazywait catalog, put every item on the live menu a second time.
  const dupKey = (categoryId: string, nameEn: string) => `${categoryId}\u0000${nameEn.trim().toLowerCase()}`;
  const onMenu = new Set(existingProducts.map(p => dupKey(p.categoryId, p.nameEn)));
  const inFile = new Set<string>();
  const refuse = (message: string) => {
    errors.push(message);
    return { categories: newCategories, products, errors };
  };

  // U+FFFD is what a UTF-8 decoder writes wherever the bytes were not UTF-8.
  // Excel's plain "CSV (Comma delimited)" on an Arabic Windows PC saves in
  // windows-1256, and `FileReader.readAsText` decodes as UTF-8, so every Arabic
  // name arrived as a run of U+FFFD — and used to be imported exactly so.
  if (csvText.includes('\uFFFD')) return refuse(MENU_CSV_TEXT.notUtf8[lang]);

  const { rows, unclosedQuoteRow } = readCsv(csvText);
  if (unclosedQuoteRow !== null) return refuse(MENU_CSV_TEXT.unclosedQuote(unclosedQuoteRow)[lang]);

  const isBlank = (cells: string[]) => cells.every((c) => c.trim() === '');
  if (rows.slice(1).every(isBlank)) return refuse(MENU_CSV_TEXT.empty[lang]);

  // The same mistake on a computer whose legacy code page has no Arabic at all
  // (English Windows, windows-1252): Excel writes "?" for every Arabic letter.
  // That is valid UTF-8, so there is no U+FFFD to find. The file is
  // recognised by two things together: not one Arabic letter in the Arabic
  // columns, and at least one Arabic cell with a "?" and no letter of any
  // script ("????", "12 ???? ????"), which is what an Arabic name becomes.
  // Neither alone is enough. One stray "?" in a real Arabic sheet has Arabic
  // beside it, and English placeholder text such as "Thirsty?" has letters, so
  // both import as before.
  const arabicCells = rows.slice(1).flatMap((r) => MENU_CSV_ARABIC_COLUMNS.map((c) => r[c] ?? ''));
  const replacedCell = (c: string) => c.includes('?') && !ANY_LETTER.test(c);
  if (arabicCells.some(replacedCell) && !arabicCells.some((c) => ARABIC_SCRIPT.test(c))) {
    return refuse(MENU_CSV_TEXT.notUtf8[lang]);
  }

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i].map((c) => c.trim());
    // A blank line, or a row of empty cells, which Excel writes for an empty
    // row inside the used range.
    if (isBlank(cells)) continue;

    if (cells.length < 7) {
      errors.push(MENU_CSV_TEXT.tooFewColumns(i + 1)[lang]);
      continue;
    }

    // Content past the ninth column means the row does not have the template's
    // shape — most often an UNQUOTED comma in a hand-typed row, which shifts
    // every later cell, the price among them. Empty trailing cells are fine.
    const lastFilled = cells.reduce((last, c, index) => (c !== '' ? index : last), -1);
    if (lastFilled >= MENU_CSV_COLUMNS) {
      errors.push(MENU_CSV_TEXT.tooWide(i + 1, lastFilled + 1)[lang]);
      continue;
    }

    const catNameEn = cells[0];
    const catNameAr = cells[1];
    const prodNameEn = cells[2];
    const prodNameAr = cells[3];
    const descEn = cells[4];
    const descAr = cells[5];
    const priceRaw = cells[6];
    const caloriesRaw = cells[7] ?? '';
    // An empty image cell stays empty. It used to become a stock BURGER photo,
    // so the template's own orange-juice row went live with a burger on it. The
    // menu renders a neutral dish icon for a product with no image, which is
    // honest; a confidently wrong photo is not (see handleSaveProduct, which
    // dropped the same default for hand-typed products).
    const imageUrl = cells[8] ?? '';

    if (!catNameEn || !catNameAr || !prodNameEn || !prodNameAr || !priceRaw) {
      errors.push(MENU_CSV_TEXT.missingFields(i + 1)[lang]);
      continue;
    }

    // A plain number, as the template writes it: "29" or "29.00". NOT
    // parseFloat, which reads the leading digits of anything — so a quoted
    // "1,000.00" became 1, and a description shifted into this column by an
    // unquoted comma ("12 قطعة") became 12, each a wrong price on the live menu.
    if (!MENU_CSV_PRICE.test(priceRaw) || Number(priceRaw) <= 0) {
      errors.push(MENU_CSV_TEXT.badPrice(i + 1, priceRaw)[lang]);
      continue;
    }
    const price = Number(priceRaw);

    // The same rule for calories, which the menu shows the customer. parseInt
    // read a quoted "1,200" as 1 — the quoted-comma defect again, on a
    // nutrition figure — and silently wrote 0 for anything it could not read.
    // Blank still means 0, as it always did.
    if (caloriesRaw !== '' && !MENU_CSV_CALORIES.test(caloriesRaw)) {
      errors.push(MENU_CSV_TEXT.badCalories(i + 1, caloriesRaw)[lang]);
      continue;
    }
    const calories = caloriesRaw === '' ? 0 : Number(caloriesRaw);

    // The database refuses a non-empty image that is not an https URL
    // (products_image_url_safe, public.is_https_image_url). The import writes
    // row by row, so that refusal used to arrive part-way through, after the
    // rows before it were live (F-DELTA-04-003, F-DELTA-15-001). The same rule
    // is checked here, before anything is written, and the row is skipped.
    if (imageUrl !== '' && !isHttpsImageUrl(imageUrl)) {
      errors.push(MENU_CSV_TEXT.badImage(i + 1, imageUrl)[lang]);
      continue;
    }

    // Find or create category
    let category = newCategories.find(c => c.nameEn.toLowerCase() === catNameEn.toLowerCase());
    if (!category) {
      const newCatId = generateId('cat-csv');
      category = {
        id: newCatId,
        nameEn: catNameEn,
        nameAr: catNameAr,
        sortOrder: newCategories.length + 1
      };
      newCategories.push(category);
    }

    const key = dupKey(category.id, prodNameEn);
    if (onMenu.has(key) || inFile.has(key)) {
      errors.push(MENU_CSV_TEXT.duplicate(i + 1, prodNameEn, category.nameEn, !onMenu.has(key))[lang]);
      continue;
    }
    inFile.add(key);

    const prodId = generateId('prod-csv');
    const newProduct: Product = {
      // CSV import carries a single price per row, so no tiers.
      variants: [],
      // A CSV row cannot express the loyalty exclusion, and defaulting it TRUE
      // matches the column default: an imported item earns until an
      // administrator says otherwise.
      earnsLoyaltyPoints: true,
      id: prodId,
      categoryId: category.id,
      nameEn: prodNameEn,
      nameAr: prodNameAr,
      descriptionEn: descEn,
      descriptionAr: descAr,
      price,
      calories,
      imageUrl,
      isActive: true,
      modifierGroupIds: ['mg-heat-level'] // default heat level modifier group assigned
    };

    products.push(newProduct);
  }

  return { categories: newCategories, products, errors };
}
