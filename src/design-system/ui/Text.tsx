/**
 * Design-system typography (admin console).
 *
 * The mirror of `apps/mobile/src/design-system/ui/Text.tsx`, and deliberately
 * the same API — `variant` / `tone` — so a component ported between the two
 * products reads identically. The type scale matches `design-system/tokens.ts`.
 *
 * Font family follows the ACTIVE LANGUAGE, not the string's content: Arabic
 * copy gets IBM Plex Sans Arabic, Latin copy IBM Plex Sans. They are one
 * superfamily drawn to the same skeleton, so a console that mixes them stays
 * coherent. On the web the browser resolves weights normally, so unlike React
 * Native there is one family per language rather than one per weight.
 */
import React from 'react';

import { useDsFontClass } from './useDsLang';

export type TextVariant =
  | 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
export type TextTone =
  | 'primary' | 'secondary' | 'tertiary' | 'ember' | 'success' | 'danger' | 'warning' | 'info' | 'onEmber';

/** Size + weight per variant. Matches the canonical scale. */
const VARIANT: Record<TextVariant, string> = {
  display: 'text-[26px] leading-8 font-bold',
  title: 'text-xl leading-[26px] font-bold',
  heading: 'text-[17px] leading-[23px] font-bold',
  body: 'text-[15px] leading-[22px] font-normal',
  label: 'text-[13px] leading-[18px] font-semibold',
  caption: 'text-[11.5px] leading-4 font-medium',
};

const TONE: Record<TextTone, string> = {
  primary: 'text-con-text',
  secondary: 'text-con-text-2',
  tertiary: 'text-con-text-3',
  ember: 'text-ember',
  success: 'text-mint-ink',
  danger: 'text-danger-ink',
  warning: 'text-amber-ink',
  info: 'text-sky-ink',
  onEmber: 'text-on-ember',
};

type Element = 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'div' | 'label';

interface Props extends React.HTMLAttributes<HTMLElement> {
  variant?: TextVariant;
  tone?: TextTone;
  /**
   * The rendered tag. Variant chooses SIZE, not semantics — a heading-sized
   * label is still a label — so the element is always explicit.
   */
  as?: Element;
  /**
   * Structured numbers (money, counts, refs, phones, timestamps) render mono,
   * and their content is bidi-isolated with its direction taken from the
   * content itself (F-X14-007). See the comment in the body.
   */
  numeric?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Text({
  variant = 'body',
  tone = 'primary',
  as: Tag = 'p',
  numeric,
  className = '',
  children,
  ...rest
}: Props) {
  // Via the shared defensive hook, not useApp(): useApp throws without a
  // provider, which would make this primitive unrenderable in a unit test.
  const family = useDsFontClass(numeric);

  // A numeric run is wrapped in `<bdi dir="auto">` (F-X14-007). Without it, a
  // phone such as "+9665…" inside an Arabic paragraph is resolved right to
  // left and its plus sign is drawn after the digits.
  //
  // NOT the `.num` class, deliberately. `.num` forces `direction: ltr`, and many
  // `numeric` call sites hold a number INSIDE an Arabic phrase ("3 عناصر غير
  // متاحة", "12.00 ر.س", "يعود خلال 5 د"); forcing those left to right would
  // reverse the phrase's word order. `dir="auto"` takes the direction from the
  // first strong character instead: a run with none (a phone, a date, a time,
  // a count) or a Latin first letter (an order number, an email) reads left to
  // right, and a run that starts with an Arabic word stays right to left as
  // before. The wrapper is inline and inside the element, so the element keeps
  // the page's direction and its alignment does not move.
  return (
    <Tag
      {...rest}
      className={[family, VARIANT[variant], TONE[tone], className].filter(Boolean).join(' ')}
    >
      {numeric ? <bdi dir="auto">{children}</bdi> : children}
    </Tag>
  );
}
