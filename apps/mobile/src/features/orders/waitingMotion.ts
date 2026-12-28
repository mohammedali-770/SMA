/**
 * The hop of the waiting window's mascot, as numbers.
 *
 * The native driver can only interpolate, so the hop is sampled here once into
 * keyframes rather than computed every frame. One beat is two hops, leaning
 * one way and then the other. It ends in the pose it starts in, so the loop
 * has no seam.
 */

/** One beat: two hops. */
export const BEAT_MS = 2400;

/** Share of a hop spent crouching before take-off, and where it lands. */
const TAKE_OFF = 0.2;
const LANDING = 0.68;
const SQUASH = 0.1;
const STRETCH = 0.07;
const LEAN_DEG = 7;

export interface HopPose {
  /** 0 on the ground, 1 at the top of the hop. */
  lift: number;
  scaleX: number;
  scaleY: number;
  leanDeg: number;
}

function hopPose(t: number, side: 1 | -1): HopPose {
  let lift = 0;
  let stretch = 0;
  let lean = 0;
  if (t < TAKE_OFF) {
    stretch = -SQUASH * Math.sin((t / TAKE_OFF) * Math.PI);
  } else if (t < LANDING) {
    const u = (t - TAKE_OFF) / (LANDING - TAKE_OFF);
    lift = 4 * u * (1 - u);
    stretch = STRETCH * Math.sin(u * Math.PI);
    lean = Math.sin(u * Math.PI);
  } else {
    // A squash on impact that rings once and settles.
    const u = (t - LANDING) / (1 - LANDING);
    stretch = -SQUASH * Math.sin(u * Math.PI * 2) * (1 - u) * 1.6;
  }
  return { lift, scaleX: 1 - stretch * 0.8, scaleY: 1 + stretch, leanDeg: side * lean * LEAN_DEG };
}

/** The pose at a point in the beat, 0 to 1. */
export function beatPose(beat: number): HopPose {
  return beat < 0.5 ? hopPose(beat * 2, 1) : hopPose(beat * 2 - 1, -1);
}

/** The points in the beat at which the mascot lands. */
export const LANDINGS = [LANDING / 2, 0.5 + LANDING / 2] as const;

const SAMPLES = 96;
export const BEAT_INPUT = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
export const BEAT_POSES = BEAT_INPUT.map(beatPose);

/** 0 to 1 from the latest landing: a ripple's progress. 1 before the first. */
export function rippleAt(beat: number): number {
  const RIPPLE = 0.3;
  for (const landing of [LANDINGS[1], LANDINGS[0], LANDINGS[1] - 1]) {
    if (beat >= landing) return Math.min(1, (beat - landing) / RIPPLE);
  }
  return 1;
}
