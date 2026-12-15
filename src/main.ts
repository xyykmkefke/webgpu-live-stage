import * as THREE from 'three/webgpu';
import { loadVRM } from './vrm/loader';
import { VrmController } from './vrm/controller';

const VRM_ASSETS_DIR = import.meta.env.VITE_VRM_ASSETS_DIR ?? './assets';
const DEFAULT_VRM_FILE = 'default.vrm';
const LOOK_DISTANCE = 2.5; // 视线目标沿鼠标射线的前方距离

const canvas = document.querySelector<HTMLCanvasElement>('#app');
if (!canvas) {
  throw new Error('未找到 #app canvas 元素');
}

const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0b12);

const camera = new THREE.PerspectiveCamera(
  35,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
// VRM 约 1.5m 高；相机取半身/全身构图，从 +Z 看向原点。
camera.position.set(0, 1.25, 2.6);
camera.lookAt(0, 1.0, 0);

// MToon 卡通着色依赖光照环境：环境光保证阴影侧不过暗，方向光塑造主光。
scene.add(new THREE.AmbientLight(0xffffff, 1.5));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(2, 4, 3);
scene.add(keyLight);

// VRM 加载失败时的占位几何（呼吸色调立方体），默认隐藏。
const placeholder = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x66ccff }),
);
placeholder.position.y = 1;
placeholder.visible = false;
scene.add(placeholder);

let vrm: Awaited<ReturnType<typeof loadVRM>> | null = null;
let controller: VrmController | null = null;

// 视线：指针 NDC → 射线 → 目标点，驱动眼睛/头部跟随。
const pointerNdc = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();
const lookWorld = new THREE.Vector3();
window.addEventListener('pointermove', (event) => {
  pointerNdc.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(event.clientY / window.innerHeight) * 2 + 1;
});

function showFallback(message: string): void {
  const el = document.querySelector<HTMLDivElement>('#fallback');
  if (el) {
    el.textContent = message;
    el.style.display = 'flex';
  }
  const c = document.querySelector<HTMLCanvasElement>('#app');
  if (c) {
    c.style.display = 'none';
  }
}

/** 加载默认 VRM 模型；失败则退回占位立方体以保证渲染管线可用。 */
async function loadDefaultVRM(): Promise<void> {
  const url = `${VRM_ASSETS_DIR}/${DEFAULT_VRM_FILE}`;
  try {
    vrm = await loadVRM(url);
    // VRM 1.0 模型正面朝 +Z，相机位于 +Z，正对可见，无需额外旋转。
    scene.add(vrm.scene);
    controller = new VrmController(vrm, scene);
    placeholder.visible = false;
    console.info(`[VRM] 已加载默认模型：${url}`);
  } catch (error) {
    console.warn(
      `[VRM] 未找到默认模型 ${url}，先以占位立方体演示。`,
      error,
    );
    placeholder.visible = true;
  }
}

async function main(): Promise<void> {
  if (!('gpu' in navigator)) {
    showFallback(
      '当前浏览器不支持 WebGPU，无法启动实时 Live 舞台。请使用最新版 Chrome / Edge。',
    );
    return;
  }

  try {
    await renderer.init();
  } catch (error) {
    showFallback('WebGPU 初始化失败，请检查显卡驱动或浏览器 WebGPU 支持。');
    console.error('[WebGPU] 初始化失败', error);
    return;
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  await loadDefaultVRM();

  // 自适应渲染分辨率：每 60 帧按平均帧时间微调 pixelRatio（>20ms 降、<17ms 升）。
  const maxPixelRatio = Math.min(window.devicePixelRatio, 2);
  let pixelRatio = maxPixelRatio;
  let accTime = 0;
  let accFrames = 0;

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const delta = clock.getDelta();
    if (controller) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointerNdc, camera);
      lookWorld
        .copy(raycaster.ray.origin)
        .addScaledVector(raycaster.ray.direction, LOOK_DISTANCE);
      controller.setLookTarget(lookWorld.x, lookWorld.y, lookWorld.z);
      controller.update(delta);
    } else {
      placeholder.rotation.y += delta * 0.8;
    }
    renderer.render(scene, camera);

    accTime += delta;
    accFrames++;
    if (accFrames >= 60) {
      const avg = accTime / accFrames;
      let next = pixelRatio;
      if (avg > 1 / 50 && pixelRatio > 1) {
        next = Math.max(1, pixelRatio - 0.25);
      } else if (avg < 1 / 58 && pixelRatio < maxPixelRatio) {
        next = Math.min(maxPixelRatio, pixelRatio + 0.25);
      }
      if (next !== pixelRatio) {
        pixelRatio = next;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(window.innerWidth, window.innerHeight);
      }
      accTime = 0;
      accFrames = 0;
    }
  });
}

void main();