import * as THREE from 'three/webgpu';
import type { VRM } from '@pixiv/three-vrm';
import { screenToNdc } from './coords';

interface ScreenBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface CssRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 桌面穿透命中：后端 `cursor-pos` 是【屏幕绝对物理像素】，而角色盒/交互条是
 * 【窗口内物理像素】——必须减去窗口位置(winPos)换算到窗口内再比较，否则窗口不在屏幕(0,0)
 * 时命中会整体偏移（点按钮穿透到后层 / 全部 miss）。
 *
 * 默认「不穿透」(可交互)；光标落在角色盒/交互条之外的空白 → 才穿透到桌面。
 * 仅在 Tauri 生效，浏览器 dev 下跳过。
 */
export class Passthrough {
  private win: {
    setIgnoreCursorEvents: (ignore: boolean) => Promise<void>;
    outerPosition?: () => Promise<{ x: number; y: number }>;
  } | null = null;
  private lastIgnore = false;
  private lastInside = true;
  private box: ScreenBox = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  private extras: ScreenBox[] = [];
  private winPos = { x: 0, y: 0 };
  private readonly dpr = window.devicePixelRatio || 1;
  private readonly margin = 14; // 热区外扩（逻辑像素）

  async init(): Promise<void> {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const { listen } = await import('@tauri-apps/api/event');
      this.win = getCurrentWindow();
      // 默认不穿透：先保证按钮/角色可交互，鼠标移到空白区才穿透。
      await this.win.setIgnoreCursorEvents(false);
      this.lastIgnore = false;
      this.lastInside = true;
      await this.refreshWinPos();
      setInterval(() => void this.refreshWinPos(), 250); // 窗口被拖动后同步位置
      await listen<[number, number]>('cursor-pos', (e) => this.onCursor(e.payload[0], e.payload[1]));
      console.info('[Shell] 穿透命中已启用（默认可交互）');
    } catch (error) {
      console.warn('[Shell] 非 Tauri 环境，跳过穿透', error);
    }
  }

  private async refreshWinPos(): Promise<void> {
    if (!this.win?.outerPosition) return;
    try {
      const p = await this.win.outerPosition();
      this.winPos = { x: p.x, y: p.y };
    } catch {
      /* 忽略 */
    }
  }

  /** 屏幕绝对坐标 → 窗口内 NDC（供视线使用，修正非全屏窗口的偏移）。 */
  cursorToNdc(screenX: number, screenY: number): { x: number; y: number } {
    return screenToNdc(
      screenX,
      screenY,
      this.winPos.x,
      this.winPos.y,
      window.innerWidth * this.dpr,
      window.innerHeight * this.dpr,
    );
  }

  /** 每帧调用：把 VRM 世界包围盒投影为【窗口内】物理像素矩形。 */
  updateBox(vrm: VRM, camera: THREE.Camera): void {
    if (!this.win) return;
    const box3 = new THREE.Box3().setFromObject(vrm.scene);
    const { min, max } = box3;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const v = new THREE.Vector3();
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          v.set(x, y, z).project(camera);
          const sx = (v.x * 0.5 + 0.5) * window.innerWidth * this.dpr;
          const sy = (-v.y * 0.5 + 0.5) * window.innerHeight * this.dpr;
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          minY = Math.min(minY, sy);
          maxY = Math.max(maxY, sy);
        }
      }
    }
    const m = this.margin * this.dpr;
    this.box = { minX: minX - m, maxX: maxX + m, minY: minY - m, maxY: maxY + m };
  }

  /** 设置额外可交互矩形（拖动条/音频条/模式按钮，窗口内 CSS 像素），命中即不穿透。 */
  setExtraRects(rects: CssRect[]): void {
    const m = this.margin * this.dpr;
    this.extras = rects.map((r) => ({
      minX: r.left * this.dpr - m,
      maxX: (r.left + r.width) * this.dpr + m,
      minY: r.top * this.dpr - m,
      maxY: (r.top + r.height) * this.dpr + m,
    }));
  }

  private onCursor(screenX: number, screenY: number): void {
    // 屏幕绝对坐标 → 窗口内坐标
    const x = screenX - this.winPos.x;
    const y = screenY - this.winPos.y;
    const b = this.box;
    let inside = x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
    if (!inside) {
      inside = this.extras.some(
        (e) => x >= e.minX && x <= e.maxX && y >= e.minY && y <= e.maxY,
      );
    }
    if (inside === this.lastInside) return;
    this.lastInside = inside;
    const ignore = !inside;
    if (ignore !== this.lastIgnore && this.win) {
      this.lastIgnore = ignore;
      void this.win.setIgnoreCursorEvents(ignore);
    }
  }
}