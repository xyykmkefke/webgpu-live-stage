import * as THREE from 'three/webgpu';
import { loadVRM } from './vrm/loader';

const VRM_ASSETS_DIR = import.meta.env.VITE_VRM_ASSETS_DIR ?? './assets';
const DEFAULT_VRM_FILE = 'default.vrm';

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
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.set(0, 1.4, 3);
camera.lookAt(0, 1, 0);

scene.add(new THREE.AmbientLight(0xffffff, 1.2));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
keyLight.position.set(3, 5, 2);
scene.add(keyLight);

// 占位演示几何：接真实 VRM 前先以呼吸色调的立方体验证渲染管线是否通路。
// 后续可替换为 TSL 节点材质做风格化着色（见 docs/spec.md）。
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x66ccff }),
);
cube.position.y = 1;
scene.add(cube);

let vrm: Awaited<ReturnType<typeof loadVRM>> | null = null;

/**
 * TODO: 加载默认 VRM 模型。
 * 1. 将 .vrm 素材放入 assets/（默认不入库，建议 Git LFS 管理）。
 * 2. 通过 import.meta.env.VITE_VRM_ASSETS_DIR 配置素材目录（见 .env.example）。
 * 3. 加载后 scene.add(vrm.scene)，并在渲染循环中调用 vrm.update(delta)。
 */
async function loadDefaultVRM(): Promise<void> {
  const url = `${VRM_ASSETS_DIR}/${DEFAULT_VRM_FILE}`;
  try {
    vrm = await loadVRM(url);
    scene.add(vrm.scene);
    console.info(`[VRM] 已加载默认模型：${url}`);
  } catch (error) {
    console.warn(`[VRM] 未找到默认模型 ${url}，先以占位立方体演示。`, error);
  }
}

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

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const delta = clock.getDelta();
    cube.rotation.x += delta * 0.6;
    cube.rotation.y += delta * 0.9;
    if (vrm) {
      vrm.update(delta);
    }
    renderer.render(scene, camera);
  });
}

void main();