/**
 * Selection state, exposed on BOTH native and the web export (R07#4).
 *
 * WHY NOT `accessibilityState`. React Native maps it natively, but
 * react-native-web 0.21 ignores it — only `disabled` is read, and only from the
 * `disabled` prop — so on the web export no radio, checkbox, switch or chip
 * reported whether it was on (WCAG 4.1.2, Level A; axe `aria-required-attr` on
 * every radio). React Native 0.88's `aria-*` props reach both: natively they
 * fold into the same accessibility state, and on the web they become the DOM
 * attributes. Checked and busy are a one-to-one swap (`aria-checked`,
 * `aria-busy`) and need no helper.
 *
 * SELECTED IS THE EXCEPTION, because ARIA allows `aria-selected` only on
 * tab, option, row and gridcell. A selected chip or branch card is a BUTTON, so
 * on the web it reports `aria-pressed` — the toggle-button state — while
 * natively it keeps the `selected` state VoiceOver and TalkBack already
 * announce. A radio reports `aria-checked` on the web and keeps both natively.
 *
 * Framework-free so it is unit-tested under Node; callers pass `Platform.OS`.
 */

/** A toggle-style button: a chip, a segment, the chosen branch card. */
export function selectedButtonState(
  selected: boolean,
  os: string,
): { 'aria-selected': boolean } | { 'aria-pressed': boolean } {
  return os === 'web' ? { 'aria-pressed': selected } : { 'aria-selected': selected };
}

/** A radio that also reported `selected` natively. */
export function selectedRadioState(
  selected: boolean,
  os: string,
): { 'aria-checked': boolean; 'aria-selected'?: boolean } {
  return os === 'web'
    ? { 'aria-checked': selected }
    : { 'aria-checked': selected, 'aria-selected': selected };
}

/** Heading levels the app uses: 1 is the screen title, 2 a section title. */
export type HeadingLevel = 1 | 2 | 3;

/**
 * A heading, on BOTH native and the web export (F-X14-003).
 *
 * `accessibilityRole="header"` is what VoiceOver's heading rotor and TalkBack's
 * heading navigation read. react-native-web 0.21 maps that role to `heading`
 * and renders `h<aria-level>`, defaulting to `h1` when no level is given, so the
 * level is passed too or every section title on the web would be an `h1`.
 * React Native ignores `aria-level` natively. Opt-in rather than tied to a
 * `Text` variant: `title` and `heading` also draw chevrons, emoji, row labels
 * and button text, none of which is a heading.
 */
export function headingA11y(level: HeadingLevel): {
  accessibilityRole: 'header';
  'aria-level': HeadingLevel;
} {
  return { accessibilityRole: 'header', 'aria-level': level };
}

/**
 * A decorative glyph inside a row that already has an accessible name, such as
 * a `›` chevron (F-X14-009): hidden from VoiceOver
 * (`accessibilityElementsHidden`), TalkBack (`importantForAccessibility`) and
 * the web (`aria-hidden`), so the row's spoken name does not end with the
 * character's name.
 */
export const decorativeA11y = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  'aria-hidden': true,
} as const;

/** The row chevron, pointing toward the row's trailing edge in either language. */
export function rowChevronGlyph(isRTL: boolean): '‹' | '›' {
  return isRTL ? '‹' : '›';
}
