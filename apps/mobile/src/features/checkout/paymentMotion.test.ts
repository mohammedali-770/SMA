import { describe, expect, it } from 'vitest';

import { TAP_INPUT, TAP_POSES, tapPose, TOUCH, waveAt } from './paymentMotion';

describe('the payment motion graphic', () => {
  it('has no seam: the still parts end where they began', () => {
    const first = tapPose(0);
    const last = tapPose(1);
    for (const key of ['reach', 'recoil', 'lock', 'badge'] as const) {
      expect(last[key]).toBeCloseTo(first[key], 5);
    }
  });

  it('the card does not move before the finger reaches it', () => {
    expect(tapPose(TOUCH).reach).toBeCloseTo(1, 5);
    TAP_INPUT.forEach((t, i) => {
      if (t <= TOUCH) expect(TAP_POSES[i].recoil).toBe(0);
    });
    expect(tapPose(TOUCH + 0.05).recoil).toBeGreaterThan(0.3);
  });

  it('the padlock shuts after the tap and stays shut most of the time', () => {
    expect(tapPose(TOUCH).lock).toBe(0);
    expect(tapPose(0.5).lock).toBe(1);
    expect(tapPose(0.9).lock).toBe(1);
  });

  it('a wave starts at the touch and is gone before the next one', () => {
    expect(waveAt(TOUCH, 0)).toBe(0);
    expect(waveAt(1, 0.1)).toBe(1);
  });
});
