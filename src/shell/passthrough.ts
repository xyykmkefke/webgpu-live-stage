import * as THREE from 'three/webgpu';
import type { VRM } from '@pixiv/three-vrm';

interface ScreenBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * 桌面穿透：监听后端 `cursor-pos`（物理像素），判断光标是否落在角色屏幕包围盒内：
 * 盒内 → 可交互（不穿透）；盒外 → 穿透到桌面（setIgnoreCursorEvents(true)）。
 * 仅在 Tauri 桌面环境生效；纯浏览器 dev 下静默跳过。
 */
export class Passthrough {
  private win: { setIgnoreCursorEvents: (ignore: boolean) => Promise<void> } | null = null;
  private lastIgnore = true;
  private box: ScreenBox = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  private readonly dpr = window.devicePixelRatio || 1;
  private readonly margin = 10; // 包围盒外扩（逻辑像素，做滞回缓冲）
  private static readonly HOLD_MS = 120;
  private lastInside = false;
  private lastSwitch = 0;

  async init(): Promise<void> {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const { listen } = await import('@tauri-apps/api/event');
      this.win = getCurrentWindow();
      await this.win.setIgnoreCursorEvents(true); // 默认全穿透
      await listen<[number, number]>('cursor-pos', (e) => this.onCursor(e.payload[0], e.payload[1]));
      console.info('[Shell] 桌面穿透已启用');
    } catch (error) {
      console.warn('[Shell] 非 Tauri 环境，跳过穿透', error);
    }
  }

  /** 每帧调用：把 VRM 世界包围盒投影为屏幕物理像素矩形。 */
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

  private onCursor(x: number, y: number): void {
    const b = this.box;
    const inside = x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
    const now = performance.now();
    // 滞回：状态变化需保持一小段时间，避免边界抖动导致高频 toggle。
    if (inside === this.lastInside || now - this.lastSwitch < Passthrough.HOLD_MS) {
      return;
    }
    this.lastInside = inside;
    this.lastSwitch = now;
    const ignore = !inside;
    if (ignore !== this.lastIgnore && this.win) {
      this.lastIgnore = ignore;
      void this.win.setIgnoreCursorEvents(ignore);
    }
  }
}