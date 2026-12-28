/**
 * The payment motion graphic, as numbers: the mascot taps a bank card, the card
 * rocks back, and a padlock on it snaps shut.
 *
 * Sampled once into keyframes, because the native driver can only interpolate
 * (as in orders/waitingMotion.ts). The tap ends in the pose it starts in, so
 * the loop has no seam.
 */
export const TAP_MS = 1900;

/** The moment the finger meets the card. */
export const TOUCH = 0.26;
const WIND_UP = 0.12;
const RETREAT = 0.46;
const SETTLED = 0.8;
const LOCK_FROM = 0.4;
const LOCK_TO = 0.48;
const UNLOCK_FROM = 0.94;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 0.5 - 0.5 * Math.cos(clamp(v) * Math.PI);
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));

export interface TapPose {
  /** The mascot: below 0 while it winds up, 1 when the finger meets the card. */
  reach: number;
  /** The card: 0 at rest, positive when pushed away. */
  recoil: number;
  /** The padlock: 0 open, 1 shut. */
  lock: number;
  /** The padlock's badge, 1 at rest. */
  badge: number;
  /** A light crossing the card, 0 to 1. */
  shine: number;
}

export function tapPose(t: number): TapPose {
  const reach =
    t < WIND_UP
      ? -0.5 * ease(t / WIND_UP)
      : t < TOUCH
        ? -0.5 + 1.5 * ease(span(t, WIND_UP, TOUCH))
        : 1 - ease(span(t, TOUCH, RETREAT));
  // Pushed away, then swings back past its place once and settles.
  const u = span(t, TOUCH, SETTLED);
  const recoil = Math.sin(u * Math.PI * 3) * (1 - u) ** 2 * 1.35;
  const lock = t < UNLOCK_FROM ? span(t, LOCK_FROM, LOCK_TO) : 1 - ease(span(t, UNLOCK_FROM, 1));
  const badge = 1 + 0.28 * Math.sin(span(t, LOCK_FROM, LOCK_FROM + 0.2) * Math.PI);
  return { reach, recoil, lock, badge, shine: ease(span(t, TOUCH + 0.02, 0.68)) };
}

/** A ring leaving the point of contact: 0 at the touch, 1 when it has faded. */
export function waveAt(t: number, delay: number): number {
  return t < TOUCH + delay ? 0 : span(t, TOUCH + delay, TOUCH + delay + 0.34);
}

const SAMPLES = 96;
export const TAP_INPUT = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
export const TAP_POSES = TAP_INPUT.map(tapPose);
