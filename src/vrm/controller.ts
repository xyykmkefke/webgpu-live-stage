import * as THREE from 'three/webgpu';
import type { VRM } from '@pixiv/three-vrm';
import { clamp01 } from '../audio/vibe';

const BLINK_DURATION = 0.16; // 一次眨眼时长（秒）
const HEAD_YAW_LIMIT = 0.5; // 头部左右转上限（弧度，≈28°）
const HEAD_PITCH_LIMIT = 0.3; // 头部俯仰上限（弧度，≈17°）

/**
 * VRM 运行时控制器：驱动眨眼、呼吸、视线（眼睛 + 头部）、口型，并统一调用 `vrm.update`
 * （含 SpringBone 物理）。`main.ts` 每帧调用 `update(delta)` 即可。
 */
export class VrmController {
  private readonly vrm: VRM;
  private readonly scene: THREE.Scene;
  private readonly lookTarget = new THREE.Object3D();
  private readonly headWorld = new THREE.Vector3();
  private elapsed = 0;
  private blinkClock = BLINK_DURATION; // >= DURATION 表示当前不在眨眼中
  private nextBlinkGap = 2.5;
  private mouthOpen = 0;
  private mouthIh = 0;

  constructor(vrm: VRM, scene: THREE.Scene) {
    this.vrm = vrm;
    this.scene = scene;
    scene.add(this.lookTarget);
    this.lookTarget.position.set(0, 1.2, 2.5);
    this.lookTarget.updateMatrixWorld();
    if (vrm.lookAt) {
      // 眼睛跟随：设置目标并启用自动更新（VRM.update 内会驱动 lookAt.update）。
      vrm.lookAt.target = this.lookTarget;
      vrm.lookAt.autoUpdate = true;
    }
  }

  /** 释放（换装时移除视线目标节点）。 */
  dispose(): void {
    this.scene.remove(this.lookTarget);
  }

  /** 外部（鼠标/相机/其他角色）驱动视线目标的世界坐标。 */
  setLookTarget(x: number, y: number, z: number): void {
    this.lookTarget.position.set(x, y, z);
    // 关键：立即刷新世界矩阵，否则 lookAt.update 读到的 target 世界坐标是过期值。
    this.lookTarget.updateMatrixWorld();
  }

  /** 口型：0..1 的张嘴幅度（驱动元音 aa）。 */
  setMouthOpen(value: number): void {
    this.mouthOpen = clamp01(value);
  }

  /** 辅口型：高频驱动的 ih（齿音/闭口音）幅度。 */
  setMouthIh(value: number): void {
    this.mouthIh = clamp01(value);
  }

  update(delta: number): void {
    this.elapsed += delta;
    this.applyBreath();
    this.applyBlink(delta);
    this.applyMouth();
    this.applyHeadFollow();
    this.vrm.update(delta); // 驱动 expression / lookAt(眼) / springBone 物理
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

  /** 口型：把当前张嘴幅度写进表达式 aa。 */
  private applyMouth(): void {
    const em = this.vrm.expressionManager;
    if (em) {
      em.setValue('aa', this.mouthOpen);
      em.setValue('ih', this.mouthIh);
    }
  }

  /**
   * 头部跟随：在骨型 lookAt（仅转眼球，幅度 ~10°）之外，让头也朝目标轻转，
   * 使"跟随鼠标"肉眼可见（类似 VTuber 应用）。作用于 normalized 骨骼，vrm.update 会同步到 raw。
   */
  private applyHeadFollow(): void {
    const head = this.vrm.humanoid?.getNormalizedBoneNode('head');
    const rawHead = this.vrm.humanoid?.getRawBoneNode('head');
    if (!head || !rawHead) return;

    rawHead.getWorldPosition(this.headWorld);
    const dx = this.lookTarget.position.x - this.headWorld.x;
    const dy = this.lookTarget.position.y - this.headWorld.y;
    const dz = this.lookTarget.position.z - this.headWorld.z;
    const yaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));

    head.rotation.y = THREE.MathUtils.clamp(yaw, -HEAD_YAW_LIMIT, HEAD_YAW_LIMIT);
    head.rotation.x = THREE.MathUtils.clamp(-pitch, -HEAD_PITCH_LIMIT, HEAD_PITCH_LIMIT);
  }
}