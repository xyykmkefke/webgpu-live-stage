import { describe, it, expect } from 'vitest';
import { screenToNdc } from '../src/shell/coords';

describe('screenToNdc 屏幕坐标→窗口内 NDC', () => {
  const winX = 100;
  const winY = 50;
  const w = 800;
  const h = 600;

  it('窗口中心 → (0,0)', () => {
    const p = screenToNdc(winX + w / 2, winY + h / 2, winX, winY, w, h);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });

  it('左上角 → (-1, 1)', () => {
    const p = screenToNdc(winX, winY, winX, winY, w, h);
    expect(p.x).toBeCloseTo(-1, 6);
    expect(p.y).toBeCloseTo(1, 6);
  });

  it('右下角 → (1, -1)', () => {
    const p = screenToNdc(winX + w, winY + h, winX, winY, w, h);
    expect(p.x).toBeCloseTo(1, 6);
    expect(p.y).toBeCloseTo(-1, 6);
  });

  it('窗口偏移时也按窗口内换算（不是整屏）', () => {
    // 光标在窗口左上，无论窗口在屏幕何处，都应映射到 (-1,1)
    const a = screenToNdc(300, 200, 300, 200, w, h);
    expect(a.x).toBeCloseTo(-1, 6);
    expect(a.y).toBeCloseTo(1, 6);
  });

  it('尺寸为 0 时不产生 NaN/Infinity', () => {
    const p = screenToNdc(10, 10, 0, 0, 0, 0);
    expect(Number.isFinite(p.x)).toBe(true);
    expect(Number.isFinite(p.y)).toBe(true);
  });

  it('副屏负坐标窗口同样按窗口内换算', () => {
    // 窗口位于副屏 (-800, 0)，光标落在窗口中心
    const p = screenToNdc(-800 + w / 2, 0 + h / 2, -800, 0, w, h);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });
});