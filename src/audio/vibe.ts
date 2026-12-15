export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function volumeToScale(volume: number, min = 0.9, max = 1.15): number {
  return min + clamp01(volume) * (max - min);
}

export function beatPulse(secondsSinceBeat: number, decay = 6): number {
  if (secondsSinceBeat <= 0) return 0;
  return Math.exp(-decay * secondsSinceBeat);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}
export interface AudioBands {
  low: number;
  mid: number;
  high: number;
}

/**
 * 计算 `[loHz, hiHz]` 频段内的平均能量（0..1）。
 * 输入为 AnalyserNode 的 `getByteFrequencyData`（0..255），按 `sampleRate/fftSize` 换算 bin 中心频率。
 */
export function bandEnergy(
  freqDb: Uint8Array,
  sampleRate: number,
  fftSize: number,
  loHz: number,
  hiHz: number,
): number {
  const binHz = sampleRate / fftSize;
  if (binHz <= 0 || freqDb.length === 0) return 0;
  const start = Math.max(0, Math.floor(loHz / binHz));
  const end = Math.min(freqDb.length - 1, Math.ceil(hiHz / binHz));
  if (end < start) return 0;
  let sum = 0;
  let count = 0;
  for (let i = start; i <= end; i++) {
    sum += freqDb[i];
    count++;
  }
  if (count === 0) return 0;
  return clamp01(sum / count / 255);
}

/** 把频域数据拆成低/中/高三段能量（鼓点 / 人声共振峰 / 高频泛音）。 */
export function splitBands(
  freqDb: Uint8Array,
  sampleRate: number,
  fftSize: number,
): AudioBands {
  const nyquist = sampleRate / 2;
  return {
    low: bandEnergy(freqDb, sampleRate, fftSize, 20, 150),
    mid: bandEnergy(freqDb, sampleRate, fftSize, 300, 3000),
    high: bandEnergy(freqDb, sampleRate, fftSize, 4000, Math.min(12000, nyquist)),
  };
}

/** 中频（人声）能量 → 张嘴幅度（元音 aa），放大并限幅。 */
export function mouthOpenFromMid(mid: number): number {
  return clamp01(mid * 1.4);
}