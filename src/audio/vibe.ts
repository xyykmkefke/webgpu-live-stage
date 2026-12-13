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