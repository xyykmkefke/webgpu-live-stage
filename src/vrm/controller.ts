import * as THREE from 'three/webgpu';
import type { VRM } from '@pixiv/three-vrm';

const BLINK_DURATION = 0.16; // 一次眨眼时长（秒）

/**
 * VRM 运行时控制器：驱动眨眼、呼吸、视线，并统一调用 `vrm.update`（含 SpringBone 物理）。
 * 与渲染解耦——`main.ts` 每帧调用 `update(delta)` 即可。
 */
export class VrmController {
  private readonly vrm: VRM;
  private readonly lookTarget = new THREE.Object3D();
  private elapsed = 0;
  private blinkClock = BLINK_DURATION; // >= DURATION 表示当前不在眨眼中
  private nextBlinkGap = 2.5;

  constructor(vrm: VRM, scene: THREE.Scene) {
    this.vrm = vrm;
    scene.add(this.lookTarget);
    this.lookTarget.position.set(0, 1.2, 2);
    if (vrm.lookAt) {
      vrm.lookAt.target = this.lookTarget;
    }
  }

  /** 外部（鼠标/相机/其他角色）驱动视线目标的世界坐标。 */
  setLookTarget(x: number, y: number, z: number): void {
    this.lookTarget.position.set(x, y, z);
  }

  update(delta: number): void {
    this.elapsed += delta;
    this.applyBreath();
    this.applyBlink(delta);
    this.vrm.update(delta); // 驱动 expression / lookAt / springBone 物理
  }

  /** 呼吸：胸/脊骨骼沿 X 轴做极轻微起伏。 */
  private applyBreath(): void {
    const chest =
      this.vrm.humanoid?.getNormalizedBoneNode('chest') ??
      this.vrm.humanoid?.getNormalizedBoneNode('spine');
    if (chest) {
      chest.rotation.x = Math.sin(this.elapsed * 1.6) * 0.02;
    }
  }

  /** 眨眼：随机间隔触发一次 0→1→0 的闭眼曲线。 */
  private applyBlink(delta: number): void {
    const em = this.vrm.expressionManager;
    if (!em) return;

    let blink = 0;
    if (this.blinkClock < BLINK_DURATION) {
      this.blinkClock += delta;
      const t = Math.min(1, this.blinkClock / BLINK_DURATION);
      blink = t < 0.5 ? t * 2 : (1 - t) * 2;
    } else {
      this.nextBlinkGap -= delta;
      if (this.nextBlinkGap <= 0) {
        this.blinkClock = 0;
        this.nextBlinkGap = 2 + Math.random() * 3;
      }
    }
    em.setValue('blink', blink);
  }
}