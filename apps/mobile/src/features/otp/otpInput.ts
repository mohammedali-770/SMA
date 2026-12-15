/**
 * Small OTP-flow helpers for the WhatsApp login screen (PhoneOtpLogin). PURE
 * and framework-free so they are unit-tested under Node (otpInput.test.ts).
 *
 * Extracted VERBATIM from the screens that used them; nothing here changes
 * send/verify behavior, API payloads, or timing. They were shared with the
 * profile phone-verification card until that surface was deleted on 2026-09-02
 * (its entry point had been gone since 99dc6dd). The account-deletion code field
 * (DeleteAccountScreen) uses `sanitizeOtpDigits`; login uses the cooldown.
 */
import { normalizeCode } from './otpAutofill';

/** Seconds the resend button stays disabled after a code is sent (both flows). */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

/**
 * Digits only, capped at `maxLen` — the shared code-input sanitizer. Arabic-Indic
 * (٠-٩) and Extended Arabic-Indic (۰-۹) digits are folded to ASCII first, as the
 * sign-in field does (`normalizeCode`); before, they were dropped and an Arabic
 * keyboard left the deletion code field empty (F-X14-010).
 */
export function sanitizeOtpDigits(raw: string, maxLen: number): string {
  return normalizeCode(raw, maxLen);
}

/** One 1-second tick of the resend countdown (0 is the floor, never negative). */
export function tickCooldown(secondsLeft: number): number {
  return secondsLeft <= 1 ? 0 : secondsLeft - 1;
}
