import * as THREE from 'three/webgpu';
import type { AudioBands } from '../audio/vibe';

/**
 * 舞台场景：地面 + 霓虹环 + 星光粒子，由音频频段能量驱动律动。
 * 用 Mesh/InstancedMesh（WebGPURenderer 稳定支持），避免 Points/Lines 兼容性坑。
 */
export class Stage {
  private readonly ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly stars: THREE.InstancedMesh<
    THREE.OctahedronGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly floor: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;

  constructor(scene: THREE.Scene) {
    // 地面：深色圆盘（承接主光与霓虹）。
    this.floor = new THREE.Mesh(
      new THREE.CircleGeometry(4, 64),
      new THREE.MeshStandardMaterial({
        color: 0x101018,
        metalness: 0.2,
        roughness: 0.9,
      }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    scene.add(this.floor);

    // 霓虹环：角色脚下的发光环，随低频脉冲。
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.02, 16, 128),
      new THREE.MeshBasicMaterial({ color: 0x35e0ff }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    scene.add(this.ring);

    // 星光：环绕角色的发光小八面体群，随高频爆发。
    const count = 200;
    this.stars = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.035),
      new THREE.MeshBasicMaterial({ color: 0xbfe9ff }),
      count,
    );
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const r = 1.2 + Math.random() * 2.2;
      const a = Math.random() * Math.PI * 2;
      d.position.set(Math.cos(a) * r, Math.random() * 2.6, Math.sin(a) * r);
      d.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      d.scale.setScalar(0.6);
      d.updateMatrix();
      this.stars.setMatrixAt(i, d.matrix);
    }
    this.stars.instanceMatrix.needsUpdate = true;
    scene.add(this.stars);
  }

  /** 伴侣模式：隐藏舞台元素（地面/霓虹环/星光），只留角色。 */
  setCompanion(on: boolean): void {
    this.floor.visible = !on;
    this.ring.visible = !on;
    this.stars.visible = !on;
  }

  update(bands: AudioBands, delta: number): void {
    // 霓虹环：低频脉冲 + 颜色变亮。
    this.ring.scale.setScalar(1 + bands.low * 0.18);
    this.ring.material.color.setHSL(0.52, 1, 0.5 + bands.low * 0.3);

    // 星光：高频爆发（整体放大 + 加速旋转 + 变亮）。
    this.stars.rotation.y += delta * (0.15 + bands.high * 1.2);
    this.stars.scale.setScalar(1 + bands.high * 1.5);
    this.stars.material.color.setHSL(0.55, 1, 0.6 + bands.high * 0.35);
  }
}