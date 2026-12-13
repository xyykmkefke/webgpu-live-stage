# P3 技术规格 · WebGPU Live 舞台与音频律动伴侣

## 1. 技术栈与参考基座
- **核心**：Three.js（`three/webgpu` `WebGPURenderer`）+ `@pixiv/three-vrm`（`MToonNodeMaterial` + `SpringBone`）+ Web Audio API + Tauri 2 外壳（复用 P2）
- **上游复用**：P1 的 Bloom / 描边后处理与粒子；P2 的透明穿透窗口
- **参考**：`moeru-ai/airi`（WebGPU 二次元伴侣天花板）、`pixiv/three-vrm`、`vlapky/three-vrm-lip-sync` / `mrxz/wLipSync`

## 2. 核心模块与技术难点
### 模块 1：VRM 1.0 WebGPU 卡通着色与防穿模物理
- 加载标准 `.vrm 1.0`，精调 `MToonNodeMaterial` 三层赛璐璐色阶阴影、MatCap 天使环头发高光、视角依赖边缘光（Rim Light）。
- 为躯干/手部/裙摆配置胶囊碰撞体（SpringBone Collider），避免高动态舞蹈/风场下头发、衣物穿模。

### 模块 2：多频段音频驱动的口型与舞台律动引擎
- `AnalyserNode` 做实时 FFT 拆分：
  - **低频 20–150Hz（鼓点）**：驱动聚光灯脉冲、地面波纹、相机节拍微震。
  - **中频 300Hz–3kHz（人声共振峰）**：平滑映射 VRM 元音 `aa/ih/ou/ee/oh`，叠加随机眨眼与呼吸曲线。
  - **高频 4kHz+**：触发 P1 风格 GPU 粒子爆发与背景星光。
- 延迟目标 < 30ms，优先 AudioWorklet / WASM 方案。

### 模块 3：Live 舞台 ↔ 桌面伴侣双模切换
- **伴侣模式**：透明无边框，角色停靠屏幕角落或活跃窗口顶栏，支持 LookAt 视线追踪、点击微反馈、低功耗限帧。
- **舞台模式**：一键展开暗色调舞台，虚拟霓虹灯柱、体积光束、预设运镜轨道（Orbit/Dolly），支持拖拽本地 `.vrm` 热替换。

## 3. 里程碑（5 周）
- **M1（1–2 周）**：跑通 `three/webgpu` + `three-vrm`，调通 MToonNodeMaterial 光照、SpringBone 物理、视线追踪、眨眼呼吸。
- **M2（3–4 周）**：接入本地音频 FFT 多频段驱动，完成元音口型同步、舞台灯光/运镜、粒子特效联动。
- **M3（5 周）**：装入 P2 的 Tauri 透明穿透窗口，调通「伴侣 ↔ 舞台」平滑过渡与 `.vrm` 拖拽换装。

## 4. 验收标准
双模式稳定 **60fps**（伴侣模式支持自动降帧省电）；音画同步自然、音频-动作延迟 **< 30ms**；任意标准 `.vrm 1.0` 零配置拖拽加载。

## 5. 关键参考链接
- moeru-ai/airi、pixiv/three-vrm、portwatcher/headless-three-renderer
- vlapky/three-vrm-lip-sync、mrxz/wLipSync、MisoraRyo/vrm-lipsync 博文
- 竞品对照：shinyflvre/Mate-Engine、KADHIRAVANEG/DesktopCompanion

> 完整链接见根目录 `interest_projects_handbook.md` 第三章。