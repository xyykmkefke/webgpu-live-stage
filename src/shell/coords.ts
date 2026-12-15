export interface Ndc {
  x: number;
  y: number;
}

/**
 * 屏幕绝对坐标 → 窗口内 NDC（[-1,1]，y 向上）。
 * 用于把后端"屏幕物理坐标"换算到窗口内归一化坐标（修非全屏窗口偏移）。
 * width/height 为窗口物理尺寸（CSS 像素 × devicePixelRatio）。
 */
export function screenToNdc(
  screenX: number,
  screenY: number,
  winX: number,
  winY: number,
  width: number,
  height: number,
): Ndc {
  const w = width || 1;
  const h = height || 1;
  return {
    x: ((screenX - winX) / w) * 2 - 1,
    y: -(((screenY - winY) / h) * 2 - 1),
  };
}