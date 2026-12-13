import { describe, expect, it } from 'vitest';
import { beatPulse, clamp01, lerp, volumeToScale } from '../src/audio/vibe';

describe('clamp01', () => {
  it('将越界值夹取到 0..1', () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
  });
});

describe('volumeToScale', () => {
  it('把音量线性映射到缩放区间', () => {
    expect(volumeToScale(0)).toBeCloseTo(0.9);
    expect(volumeToScale(1)).toBeCloseTo(1.15);
    expect(volumeToScale(0.5)).toBeCloseTo(1.025);
    expect(volumeToScale(2)).toBeCloseTo(1.15);
  });
});

describe('beatPulse', () => {
  it('节拍后随时间指数衰减，且不早于节拍触发', () => {
    expect(beatPulse(0)).toBe(0);
    expect(beatPulse(-1)).toBe(0);
    expect(beatPulse(1, 6)).toBeCloseTo(Math.exp(-6));
    expect(beatPulse(0.5, 6)).toBeGreaterThan(beatPulse(1, 6));
  });
});

describe('lerp', () => {
  it('线性插值并对 t 夹取', () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 1)).toBe(10);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(lerp(0, 10, 2)).toBe(10);
  });
});