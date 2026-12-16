import * as THREE from 'three/webgpu';
import { loadVRM, loadVRMAnimation } from './vrm/loader';
import { createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { VrmController } from './vrm/controller';
import { AudioReactor } from './audio/analyser';
import { vowelWeightsFromBands } from './audio/vibe';
import { Tts } from './audio/tts';
import { Stt } from './audio/stt';
import { chat, loadLlmConfig, loadPersistedConfig, saveLlmConfig, type ChatMsg } from './ai/llm';
import { Stage } from './stage/stage';
import { Passthrough } from './shell/passthrough';

const VRM_ASSETS_DIR = import.meta.env.VITE_VRM_ASSETS_DIR ?? './assets';
const DEFAULT_VRM_FILE = 'default.vrm';
const LOOK_DISTANCE = 2.5; // 视线目标沿鼠标射线的前方距离
const BASE_KEY_INTENSITY = 2.2;
const BASE_CAMERA_Z = 2.6;

const canvas = document.querySelector<HTMLCanvasElement>('#app');
if (!canvas) {
  throw new Error('未找到 #app canvas 元素');
}

const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearAlpha(0);

const scene = new THREE.Scene();
scene.background = null; // 透明：桌面伴侣模式下透出桌面

const camera = new THREE.PerspectiveCamera(
  35,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
// VRM 约 1.5m 高；相机取半身/全身构图，从 +Z 看向原点。
camera.position.set(0, 1.25, BASE_CAMERA_Z);
camera.lookAt(0, 1.0, 0);

// MToon 卡通着色依赖光照环境：环境光保证阴影侧不过暗，方向光塑造主光。
scene.add(new THREE.AmbientLight(0xffffff, 1.5));
const keyLight = new THREE.DirectionalLight(0xffffff, BASE_KEY_INTENSITY);
keyLight.position.set(2, 4, 3);
scene.add(keyLight);

// 舞台场景（地面 / 霓虹环 / 星光粒子），由音频能量驱动。
const stage = new Stage(scene);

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

// 桌面穿透（仅 Tauri 生效；浏览器下自动跳过）。实例在视线变量之后创建，
// 以便复用同一份 cursor-pos 事件驱动视线（避免重复监听）。

// 视线：指针 NDC → 射线 → 目标点，驱动眼睛/头部跟随。
const pointerNdc = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();
const lookWorld = new THREE.Vector3();
window.addEventListener('pointermove', (event) => {
  pointerNdc.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(event.clientY / window.innerHeight) * 2 + 1;
});

// 穿透命中复用同一份 cursor-pos 事件，顺带驱动视线（消除重复监听）。
const passthrough = new Passthrough({
  onCursorNdc: (x, y) => pointerNdc.set(x, y),
});

// —— 音频律动：拖入 / 选择本地音频文件 ——
const reactor = new AudioReactor();
const audioHint = document.createElement('div');
audioHint.textContent = '♪ 拖入音频文件，或点击选择（驱动口型与灯光）';
audioHint.style.cssText =
  'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);color:#aab;background:rgba(20,22,30,.72);padding:7px 16px;border-radius:999px;font:13px system-ui,sans-serif;cursor:pointer;z-index:9;user-select:none';
document.body.appendChild(audioHint);
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = 'audio/*';
fileInput.style.display = 'none';
document.body.appendChild(fileInput);

// TTS：输入文字回车 → 角色开口朗读（驱动说话口型）。
const tts = new Tts();
const chatInput = document.createElement('input');
chatInput.type = 'text';
chatInput.placeholder = '输入让角色说的话，回车朗读';
chatInput.style.cssText =
  'position:fixed;left:12px;top:10px;width:190px;color:#cde;background:rgba(20,22,30,.72);border:1px solid #345;border-radius:999px;padding:5px 12px;font:12px system-ui,sans-serif;z-index:9;outline:none';
document.body.appendChild(chatInput);
// 对话：回车 → LLM 回复（未配置 LLM 则直接朗读原文）。
const CHAT_HISTORY: ChatMsg[] = [
  { role: 'system', content: '你是桌面上的二次元角色，用简短、自然的中文口语回答。' },
];
const replyBubble = document.createElement('div');
replyBubble.style.cssText =
  'position:fixed;left:12px;top:44px;max-width:320px;color:#cde;background:rgba(20,22,30,.72);padding:6px 12px;border-radius:12px;font:12px system-ui,sans-serif;z-index:9;display:none;white-space:pre-wrap';
document.body.appendChild(replyBubble);

function showReply(text: string): void {
  replyBubble.textContent = text;
  replyBubble.style.display = text ? 'block' : 'none';
}

// 对话历史最多保留的往返条数（system 之外），防止 token 与内存无限膨胀。
const HISTORY_LIMIT = 12;
function trimHistory(): void {
  if (CHAT_HISTORY.length > HISTORY_LIMIT + 1) {
    const system = CHAT_HISTORY[0];
    const recent = CHAT_HISTORY.slice(-HISTORY_LIMIT);
    CHAT_HISTORY.length = 0;
    CHAT_HISTORY.push(system, ...recent);
  }
}

async function sendChat(text: string): Promise<void> {
  const cfg = loadLlmConfig();
  if (!cfg) {
    showReply(text);
    tts.speak(text); // 未配置 LLM：直接朗读
    return;
  }
  CHAT_HISTORY.push({ role: 'user', content: text });
  trimHistory();
  showReply('…思考中');
  try {
    const reply = await chat(CHAT_HISTORY, cfg);
    CHAT_HISTORY.push({ role: 'assistant', content: reply });
    trimHistory();
    showReply(reply);
    tts.speak(reply);
  } catch (error) {
    showReply('（对话服务连接失败，请检查 ⚙ LLM 设置）');
    console.warn('[LLM] 请求失败', error);
  }
}

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const text = chatInput.value.trim();
    if (text) {
      chatInput.value = '';
      void sendChat(text);
    }
  }
});

// ⚙ LLM 设置（OpenAI 兼容：baseUrl / apiKey / model；baseUrl/model 存本地，apiKey 仅内存）。
const settingsBtn = document.createElement('div');
settingsBtn.textContent = '⚙ LLM';
settingsBtn.style.cssText =
  'position:fixed;left:262px;top:10px;color:#aab;background:rgba(20,22,30,.6);padding:5px 10px;border-radius:999px;font:12px system-ui,sans-serif;z-index:9;cursor:pointer;user-select:none';
document.body.appendChild(settingsBtn);

// 🎤 语音输入：点麦克风识别中文 → 送入对话。
const micBtn = document.createElement('div');
micBtn.textContent = '🎤';
micBtn.style.cssText =
  'position:fixed;left:208px;top:10px;color:#aab;background:rgba(20,22,30,.6);padding:5px 9px;border-radius:999px;font:13px system-ui,sans-serif;z-index:9;cursor:pointer;user-select:none';
document.body.appendChild(micBtn);
const stt = new Stt();
micBtn.addEventListener('click', () => {
  // 隐私告知：Web Speech 识别通常由浏览器语音服务（可能云端）完成。
  showReply('🎤 语音识别由浏览器语音服务提供，可能上传云端');
  if (!stt.supported) {
    showReply('当前环境不支持语音识别，请用 Chrome / Edge 浏览器打开');
    return;
  }
  micBtn.textContent = '● 听…';
  const ok = stt.start(
    (text) => {
      showReply(`🎤 ${text}`);
      void sendChat(text);
    },
    () => {
      micBtn.textContent = '🎤';
    },
  );
  if (!ok) {
    micBtn.textContent = '🎤';
    showReply('语音识别启动失败');
  }
});

const settingsPanel = document.createElement('div');
settingsPanel.style.cssText =
  'position:fixed;left:12px;top:44px;width:290px;color:#cde;background:rgba(20,22,30,.94);border:1px solid #345;border-radius:12px;padding:10px;font:12px system-ui,sans-serif;z-index:11;display:none;flex-direction:column;gap:6px';
const persisted = loadPersistedConfig();
const mkInput = (ph: string, val: string): HTMLInputElement => {
  const el = document.createElement('input');
  el.placeholder = ph;
  el.value = val;
  el.style.cssText =
    'background:rgba(10,12,18,.9);border:1px solid #345;border-radius:8px;padding:4px 8px;color:#cde;font:12px system-ui';
  return el;
};
const baseUrlIn = mkInput('baseUrl 如 https://api.deepseek.com/v1', persisted.baseUrl);
const apiKeyIn = mkInput('apiKey（仅本次会话，不落盘）', '');
apiKeyIn.type = 'password'; // 不明文回显
const modelIn = mkInput('model 如 deepseek-chat', persisted.model);
const saveBtn = document.createElement('div');
saveBtn.textContent = '保存';
saveBtn.style.cssText =
  'text-align:center;background:#25608f;border-radius:8px;padding:4px;cursor:pointer;color:#fff';
settingsPanel.append(baseUrlIn, apiKeyIn, modelIn, saveBtn);
document.body.appendChild(settingsPanel);
settingsBtn.addEventListener('click', () => {
  settingsPanel.style.display = settingsPanel.style.display === 'flex' ? 'none' : 'flex';
});
saveBtn.addEventListener('click', () => {
  saveLlmConfig({
    baseUrl: baseUrlIn.value.trim(),
    apiKey: apiKeyIn.value.trim(),
    model: modelIn.value.trim(),
  });
  settingsPanel.style.display = 'none';
  showReply('已保存（baseUrl/model 本地保存，API Key 仅本次会话有效）');
});

// 屏幕感知：前台窗口变化 → 气泡主动搭话（30s 冷却，仅气泡不自动语音）。
let lastActiveExe = '';
let lastTalkAt = 0;
const APP_QUIPS: { re: RegExp; text: string }[] = [
  { re: /code|vscode|idea|devenv|webstorm|sublime/i, text: '又在敲代码呀，记得让眼睛休息一下～' },
  { re: /chrome|edge|firefox|browser/i, text: '在刷网页呢，看到什么有趣的了？' },
  { re: /explorer|finder/i, text: '在整理文件呀～' },
  { re: /mumu|emulator|game/i, text: '在玩游戏呀？' },
];
function onActiveApp(exe: string): void {
  if (!exe || exe === lastActiveExe) return;
  lastActiveExe = exe;
  const now = performance.now();
  if (now - lastTalkAt < 30000) return;
  const hit = APP_QUIPS.find((q) => q.re.test(exe));
  if (!hit) return;
  lastTalkAt = now;
  showReply(hit.text);
}

// 顶部拖动条：无边框窗口靠它移动（data-tauri-drag-region），并设为可交互不穿透。
const dragHandle = document.createElement('div');
dragHandle.setAttribute('data-tauri-drag-region', '');
dragHandle.textContent = '✥ 按住拖动移动窗口';
dragHandle.style.cssText =
  'position:fixed;left:50%;top:10px;transform:translateX(-50%);color:#aab;background:rgba(20,22,30,.6);padding:4px 14px;border-radius:999px;font:12px system-ui,sans-serif;z-index:9;user-select:none;cursor:move';
document.body.appendChild(dragHandle);

// 双模切换按钮：舞台(全身+地面/星光) ↔ 伴侣(近景半身)。
let companion = false;
const modeBtn = document.createElement('div');
modeBtn.textContent = '舞台';
modeBtn.style.cssText =
  'position:fixed;right:12px;top:10px;color:#aab;background:rgba(20,22,30,.6);padding:4px 12px;border-radius:999px;font:12px system-ui,sans-serif;z-index:9;user-select:none;cursor:pointer';
document.body.appendChild(modeBtn);
modeBtn.addEventListener('click', () => {
  companion = !companion;
  modeBtn.textContent = companion ? '伴侣' : '舞台';
  stage.setCompanion(companion);
});

// 多动作切换：右上角「动作」按钮循环切 VRMA 动作；"待机"回程序化待机。
const ACTIONS: { name: string; file: string | null }[] = [
  { name: '测试', file: 'default.vrma' },
  { name: '挥手', file: 'anim/wave_fast.vrma' },
  { name: '走路', file: 'anim/walk_left.vrma' },
  { name: '坐下', file: 'anim/sit.vrma' },
  { name: '奔跑', file: 'anim/running.vrma' },
  { name: '转圈', file: 'anim/spinning.vrma' },
  { name: '思考', file: 'anim/thinking.vrma' },
  { name: '待机', file: null },
];
let actionIdx = 0;
const actionBtn = document.createElement('div');
actionBtn.textContent = '动作：测试';
actionBtn.style.cssText =
  'position:fixed;right:12px;top:46px;color:#aab;background:rgba(20,22,30,.6);padding:4px 12px;border-radius:999px;font:12px system-ui,sans-serif;z-index:9;user-select:none;cursor:pointer';
document.body.appendChild(actionBtn);

async function applyAction(index: number): Promise<void> {
  actionIdx = index;
  const action = ACTIONS[index];
  actionBtn.textContent = `动作：${action.name}`;
  if (!vrm || !controller) return;
  if (!action.file) {
    controller.stopClip();
    return;
  }
  try {
    const anim = await loadVRMAnimation(`${VRM_ASSETS_DIR}/${action.file}`);
    controller.playClip(createVRMAnimationClip(anim, vrm));
  } catch (error) {
    console.warn(`[VRM] 动作加载失败：${action.file}`, error);
    actionBtn.textContent = `动作：${action.name}(不支持)`;
  }
}

actionBtn.addEventListener('click', () => {
  void applyAction((actionIdx + 1) % ACTIONS.length);
});

// ✕ 退出：无边框窗口没有系统关闭按钮，这里提供真退出（Rust quit_app）。
const closeBtn = document.createElement('div');
closeBtn.textContent = '✕ 退出';
closeBtn.style.cssText =
  'position:fixed;right:12px;top:82px;color:#e99;background:rgba(40,20,24,.72);padding:4px 12px;border-radius:999px;font:12px system-ui,sans-serif;z-index:9;cursor:pointer;user-select:none';
document.body.appendChild(closeBtn);
closeBtn.addEventListener('click', () => {
  import('@tauri-apps/api/core')
    .then(({ invoke }) => invoke('quit_app'))
    .catch(() => window.close());
});

async function loadAudio(file: File): Promise<void> {
  try {
    await reactor.loadFile(file);
    audioHint.textContent = `♪ ${file.name}（播放中）`;
  } catch (error) {
    audioHint.textContent = '音频加载失败，请换一个文件';
    console.error('[Audio] 加载失败', error);
  }
}

audioHint.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const f = fileInput.files?.[0];
  if (f) void loadAudio(f);
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer?.files?.[0];
  if (!f) return;
  if (/\.(vrm|glb)$/i.test(f.name)) {
    void loadCustomVrm(f); // 拖入模型 → 换装
  } else {
    void loadAudio(f); // 其它 → 当作音频
  }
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

/** 递归释放 VRM 网格的几何 / 材质 / 纹理，防止反复换装累积 GPU 内存。 */
function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) {
        material.forEach(disposeMaterial);
      } else if (material) {
        disposeMaterial(material);
      }
    }
  });
}
function disposeMaterial(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

/** 挂载/替换 VRM 模型：移除旧模型与控制器，挂新的。 */
async function mountVrm(url: string): Promise<void> {
  const nextVrm = await loadVRM(url);
  if (vrm) {
    scene.remove(vrm.scene);
    controller?.dispose();
    disposeObject(vrm.scene); // 释放旧模型 GPU 资源
  }
  vrm = nextVrm;
  // VRM 1.0 正面朝 +Z，相机在 +Z，正对可见。
  scene.add(vrm.scene);
  controller = new VrmController(vrm, scene);
  placeholder.visible = false;
}

/** 加载默认 VRM 模型；失败则退回占位立方体以保证渲染管线可用。 */
async function loadDefaultVRM(): Promise<void> {
  const url = `${VRM_ASSETS_DIR}/${DEFAULT_VRM_FILE}`;
  try {
    await mountVrm(url);
    console.info(`[VRM] 已加载默认模型：${url}`);
    void applyAction(0);
  } catch (error) {
    console.warn(`[VRM] 未找到默认模型 ${url}，先以占位立方体演示。`, error);
    placeholder.visible = true;
  }
}

/** 拖入 .vrm/.glb 热换装。 */
async function loadCustomVrm(file: File): Promise<void> {
  const url = URL.createObjectURL(file);
  try {
    await mountVrm(url);
    console.info(`[VRM] 已换装：${file.name}`);
  } catch (error) {
    console.warn(`[VRM] 换装失败：${file.name}`, error);
  } finally {
    URL.revokeObjectURL(url);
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

  // GPU 设备丢失（驱动重置/切换）→ 停止渲染并提示，避免每帧抛错卡死无反馈。
  const backendDevice = (
    renderer as unknown as {
      backend?: { device?: { lost: Promise<{ reason: string }> } };
    }
  ).backend?.device;
  backendDevice?.lost.then((info: { reason: string }) => {
    renderer.setAnimationLoop(null);
    showFallback(`GPU 设备丢失（${info.reason}），请重启应用`);
    console.error('[WebGPU] device lost', info);
  });

  await passthrough.init();


  // 屏幕感知：监听前台窗口变化 → 主动搭话（复用后端 window_events）。
  try {
    const { listen } = await import('@tauri-apps/api/event');
    await listen<{ exe: string }>('active-window', (e) => onActiveApp(e.payload?.exe ?? ''));
  } catch {
    /* 浏览器环境忽略 */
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
  let camLookY = 1.0;

  const clock = new THREE.Clock();
  let lastRenderTs = 0;
  renderer.setAnimationLoop(() => {
    // 伴侣模式低功耗限帧：目标 ~30fps；舞台模式不限速。
    const frameNow = performance.now();
    if (companion && frameNow - lastRenderTs < 1000 / 30 - 0.5) return;
    lastRenderTs = frameNow;
    const delta = clock.getDelta();
    const bands = reactor.getBands();
    const now = frameNow;
    stage.update(bands, delta);
    // 顶部拖动条 + 底部音频条 + 模式按钮作为可交互不穿透区。
    passthrough.setExtraRects([
      dragHandle.getBoundingClientRect(),
      audioHint.getBoundingClientRect(),
      modeBtn.getBoundingClientRect(),
      actionBtn.getBoundingClientRect(),
      chatInput.getBoundingClientRect(),
      settingsBtn.getBoundingClientRect(),
      micBtn.getBoundingClientRect(),
      settingsPanel.getBoundingClientRect(),
      closeBtn.getBoundingClientRect(),
    ]);

    // 舞台律动：低频（鼓点）驱动灯光脉冲。
    keyLight.intensity = BASE_KEY_INTENSITY + bands.low * 3.2;

    // 双模：伴侣(近景半身) ↔ 舞台(全身+地面/星光)，相机平滑过渡 + 低频节拍微震。
    const camTarget = companion
      ? { y: 1.5, z: 1.75, look: 1.45 }
      : { y: 1.25, z: BASE_CAMERA_Z, look: 1.0 };
    const k = Math.min(1, delta * 3.5);
    camera.position.y += (camTarget.y - camera.position.y) * k;
    camera.position.z += (camTarget.z + Math.sin(now * 0.02) * bands.low * 0.03 - camera.position.z) * k;
    camLookY += (camTarget.look - camLookY) * k;
    camera.lookAt(0, camLookY, 0);

    if (controller) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointerNdc, camera);
      lookWorld
        .copy(raycaster.ray.origin)
        .addScaledVector(raycaster.ray.direction, LOOK_DISTANCE);
      controller.setLookTarget(lookWorld.x, lookWorld.y, lookWorld.z);
      if (tts.speaking) {
        // 说话口型：五元音随时间轻微轮动，模拟自然说话（Web Speech 无音量信息）。
        const wave = (f: number, ph: number) => Math.max(0, Math.sin(now * f + ph));
        controller.setMouthVowels({
          aa: 0.5 + Math.sin(now * 0.018) * 0.35,
          ih: wave(0.021, 1) * 0.35,
          ou: wave(0.015, 2) * 0.35,
          ee: wave(0.019, 3) * 0.3,
          oh: wave(0.017, 4) * 0.35,
        });
      } else {
        controller.setMouthVowels(vowelWeightsFromBands(bands));
      }
      controller.update(delta);
      if (vrm) passthrough.updateBox(vrm, camera);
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

// 卸载清理：关闭/刷新前释放音频、穿透定时器、朗读与识别，避免资源泄漏。
window.addEventListener('beforeunload', () => {
  try {
    reactor.dispose();
    passthrough.dispose();
    tts.cancel();
    stt.stop();
  } catch {
    /* 忽略清理异常 */
  }
});

void main();