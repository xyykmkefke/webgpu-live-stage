import * as THREE from 'three/webgpu';
import type { VRM } from '@pixiv/three-vrm';
import { clamp01, type VowelWeights } from '../audio/vibe';

const BLINK_DURATION = 0.16; // 一次眨眼时长（秒）
const HEAD_YAW_LIMIT = 0.5; // 头部左右转上限（弧度，≈28°）
const HEAD_PITCH_LIMIT = 0.3; // 头部俯仰上限（弧度，≈17°）

/**
 * VRM 运行时控制器：驱动待机动作、表情、眨眼、呼吸、视线、口型，并统一调用 `vrm.update`。
 * - 默认：程序化待机动作（身体微摆 / 重心微移 / 手臂微晃）+ 微表情。
 * - 若提供了 VRMA 动作（`playClip`），则用 AnimationMixer 播放替代程序化待机。
 */
export class VrmController {
  private readonly vrm: VRM;
  private readonly scene: THREE.Scene;
  private readonly lookTarget = new THREE.Object3D();
  private readonly headWorld = new THREE.Vector3();
  private mixer: THREE.AnimationMixer | null = null;
  private currentAction: THREE.AnimationAction | null = null;
  private elapsed = 0;
  private blinkClock = BLINK_DURATION; // >= DURATION 表示当前不在眨眼中
  private nextBlinkGap = 2.5;
  private mouth: VowelWeights = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };

  constructor(vrm: VRM, scene: THREE.Scene) {
    this.vrm = vrm;
    this.scene = scene;
    scene.add(this.lookTarget);
    this.lookTarget.position.set(0, 1.2, 2.5);
    this.lookTarget.updateMatrixWorld();
    if (vrm.lookAt) {
      vrm.lookAt.target = this.lookTarget;
      vrm.lookAt.autoUpdate = true;
    }
  }

  /** 释放（换装时移除视线目标、停止动画）。 */
  dispose(): void {
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.currentAction = null;
    this.scene.remove(this.lookTarget);
  }

  /** 外部（鼠标/相机/其他角色）驱动视线目标的世界坐标。 */
  setLookTarget(x: number, y: number, z: number): void {
    this.lookTarget.position.set(x, y, z);
    this.lookTarget.updateMatrixWorld();
  }

  /** 口型：0..1 的张嘴幅度（驱动元音 aa）。 */
  setMouthOpen(value: number): void {
    this.mouth.aa = clamp01(value);
  }

  /** 辅口型：高频驱动的 ih（齿音/闭口音）幅度。 */
  setMouthIh(value: number): void {
    this.mouth.ih = clamp01(value);
  }

  /** 直接设置五元音权重（音频驱动 / 说话口型），逐项限幅到 0..1。 */
  setMouthVowels(weights: VowelWeights): void {
    this.mouth = {
      aa: clamp01(weights.aa),
      ih: clamp01(weights.ih),
      ou: clamp01(weights.ou),
      ee: clamp01(weights.ee),
      oh: clamp01(weights.oh),
    };
  }

  /** 播放 VRMA 动作片段（与上一动作交叉淡入淡出，过渡自然）。 */
  playClip(clip: THREE.AnimationClip): void {
    this.mixer ??= new THREE.AnimationMixer(this.vrm.scene);
    const previous = this.currentAction;
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.setEffectiveWeight(1);
    next.fadeIn(0.35).play();
    if (previous && previous !== next) {
      previous.fadeOut(0.35);
    }
    this.currentAction = next;
  }

  /** 停止 VRMA，回到程序化待机。 */
  stopClip(): void {
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.currentAction = null;
  }

  update(delta: number): void {
    this.elapsed += delta;
    if (this.currentAction && this.mixer) {
      this.mixer.update(delta);
    } else {
      this.applyIdle();
    }
    this.applyBlink(delta);
    this.applyMouth();
    this.applyMicroExpression();
    this.applyHeadFollow();
    this.vrm.update(delta);
  }

  /** 程序化待机：呼吸 + 身体微摆 + 重心微移 + 手臂轻晃。 */
  private applyIdle(): void {
    const h = this.vrm.humanoid;
    if (!h) return;
    const t = this.elapsed;

    const chest = h.getNormalizedBoneNode('chest') ?? h.getNormalizedBoneNode('spine');
    if (chest) chest.rotation.x = Math.sin(t * 1.6) * 0.02; // 呼吸

    const spine = h.getNormalizedBoneNode('spine');
    if (spine) {
      spine.rotation.z = Math.sin(t * 0.8) * 0.025; // 左右轻摆
      spine.rotation.y = Math.sin(t * 0.6) * 0.03;
    }

    const hips = h.getNormalizedBoneNode('hips');
    if (hips) {
      hips.rotation.y = Math.sin(t * 0.5) * 0.04; // 重心微转
      hips.position.x = Math.sin(t * 0.5) * 0.008;
    }

    const lArm = h.getNormalizedBoneNode('leftUpperArm');
    const rArm = h.getNormalizedBoneNode('rightUpperArm');
    if (lArm) lArm.rotation.z = Math.sin(t * 0.9) * 0.03; // 手臂轻晃
    if (rArm) rArm.rotation.z = -Math.sin(t * 0.9) * 0.03;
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

  /** 口型：写入五元音权重（aa/ih/ou/ee/oh）。 */
  private applyMouth(): void {
    const em = this.vrm.expressionManager;
    if (!em) return;
    em.setValue('aa', this.mouth.aa);
    em.setValue('ih', this.mouth.ih);
    em.setValue('ou', this.mouth.ou);
    em.setValue('ee', this.mouth.ee);
    em.setValue('oh', this.mouth.oh);
  }

  /** 微表情：常驻温和 relaxed + 缓慢 happy 波动，让面部有生气。 */
  private applyMicroExpression(): void {
    const em = this.vrm.expressionManager;
    if (!em) return;
    const happy = (Math.sin(this.elapsed * 0.35) * 0.5 + 0.5) * 0.3;
    em.setValue('relaxed', 0.25);
    em.setValue('happy', happy);
  }

  /**
   * 头部跟随：让头朝视线目标轻转，使"跟随鼠标"肉眼可见。
   * 作用于 normalized 骨骼，vrm.update 会同步到 raw。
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