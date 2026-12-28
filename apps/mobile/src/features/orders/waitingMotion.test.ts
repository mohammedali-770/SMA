import { describe, expect, it } from 'vitest';

import { BEAT_POSES, LANDINGS, beatPose, rippleAt } from './waitingMotion';

describe('the waiting mascot’s hop', () => {
  it('starts and ends standing still, so the loop has no seam', () => {
    for (const pose of [BEAT_POSES[0], BEAT_POSES[BEAT_POSES.length - 1], beatPose(0.5)]) {
      expect(pose.lift).toBeCloseTo(0);
      expect(pose.scaleX).toBeCloseTo(1);
      expect(pose.scaleY).toBeCloseTo(1);
      expect(pose.leanDeg).toBeCloseTo(0);
    }
  });

  it('never sinks below the ground, and never rises past the top', () => {
    for (const pose of BEAT_POSES) {
      expect(pose.lift).toBeGreaterThanOrEqual(0);
      expect(pose.lift).toBeLessThanOrEqual(1);
    }
  });

  it('hops twice, leaning to each side once', () => {
    expect(Math.max(...BEAT_POSES.map((p) => p.leanDeg))).toBeGreaterThan(5);
    expect(Math.min(...BEAT_POSES.map((p) => p.leanDeg))).toBeLessThan(-5);
  });

  it('sends a ripple out at each landing, finished before the next', () => {
    for (const landing of LANDINGS) {
      expect(rippleAt(landing)).toBe(0);
      expect(rippleAt(landing - 0.001)).toBe(1);
    }
    expect(rippleAt(0)).toBeCloseTo(rippleAt(1));
  });
});
