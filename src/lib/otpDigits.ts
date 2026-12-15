/**
 * One-time-code input for the staff console (F-X14-010).
 *
 * The console's MFA field used to keep only `\d` after `replace(/\D/g, '')`,
 * which in JavaScript is ASCII 0-9 only. A code typed on an Arabic keyboard, or
 * pasted from a phone set to Arabic, arrived as Arabic-Indic (U+0660-0669) or
 * Extended Arabic-Indic (U+06F0-06F9, the Persian/Urdu forms) digits and was
 * dropped whole, leaving the box empty with no message. The customer app's
 * sign-in field already folds them (`apps/mobile/src/features/otp/otpAutofill.ts`);
 * this is the console's equivalent.
 */

/** Arabic-Indic and Extended Arabic-Indic digits folded to ASCII 0-9; all else unchanged. */
export function foldArabicDigits(raw: string): string {
  return raw.replace(/[٠-٩۰-۹]/g, (d) => {
    const code = d.charCodeAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

/** The value a code field keeps: digits only (after folding), at most `maxLen`. */
export function sanitizeCodeDigits(raw: string, maxLen: number): string {
  return foldArabicDigits(raw)
    .replace(/[^0-9]/g, '')
    .slice(0, maxLen);
}
