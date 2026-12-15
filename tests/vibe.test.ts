import { describe, it, expect } from 'vitest';
import {
  bandEnergy,
  splitBands,
  mouthOpenFromMid,
  clamp01,
} from '../src/audio/vibe';

const SR = 48000;
const FFT = 2048; // binHz ≈ 23.4375

function makeFreq(length: number): Uint8Array {
  return new Uint8Array(length);
}

describe('audio vibe 纯函数', () => {
  it('clamp01 边界', () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(NaN)).toBe(0);
  });

  it('bandEnergy 命中低频 bin', () => {
    const d = makeFreq(1024);
    // 20–150Hz 覆盖 bin 0..7，全部置满
    for (let i = 0; i <= 7; i++) d[i] = 255;
    expect(bandEnergy(d, SR, FFT, 20, 150)).toBeGreaterThan(0.9);
    // 中频段无能量
    expect(bandEnergy(d, SR, FFT, 300, 3000)).toBe(0);
  });

  it('splitBands 三段分别对应各频段', () => {
    const d = makeFreq(1024);
    // 高频段 4000–12000Hz → bin 171..512 全置满
    for (let i = 171; i <= 512; i++) d[i] = 255;
    const b = splitBands(d, SR, FFT);
    expect(b.high).toBeGreaterThan(0.9);
    expect(b.low).toBe(0);
    expect(b.mid).toBe(0);
  });

  it('空数据返回 0', () => {
    const b = splitBands(makeFreq(1024), SR, FFT);
    expect(b).toEqual({ low: 0, mid: 0, high: 0 });
    expect(bandEnergy(new Uint8Array(0), SR, FFT, 20, 150)).toBe(0);
  });

  it('mouthOpenFromMid 放大并限幅', () => {
    expect(mouthOpenFromMid(0)).toBe(0);
    expect(mouthOpenFromMid(2)).toBe(1);
    expect(mouthOpenFromMid(0.5)).toBeCloseTo(0.7, 5);
  });
});