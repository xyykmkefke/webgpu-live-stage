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

## 5. 对 P2 的依赖与规避

> 背景：P2 透明外壳的判定级 soak 未闭合（仅 G0 8h 得 CONDITIONAL GO，未跑 G2 30Hz / G4 hide-show，且非干净机）。P3 复用 P2 透明穿透窗口，必须规避其未验证的极限工况。

**依赖点**：P3「伴侣模式」直接复用 P2 的 Tauri 透明穿透外壳（透明 / 无边框 / 置顶 + 低频穿透 + hide-to-tray 回退）作为运行底座，P3 不自研窗口外壳。故 P2 的未闭合项会沿外壳传导到 P3 伴侣模式的稳定性验收。

**复用范围（只许用 P2 已验证的稳定子集）**
- 透明窗口 + `noRedirectionBitmap` + 状态去抖穿透 + 30Hz 轮询 + 窗口事件/吸附条。
- **禁止**复制或依赖 P2 的高频 `setIgnoreCursorEvents` 翻转、窗口 hide/show 切换逻辑。

**红线 R1 — 双模切换禁用 hide/show**
- 伴侣 ↔ 舞台切换只在一个常驻窗口内完成：透明度/尺寸/内容渐变 + 穿透开合；**不得隐藏/销毁/新建窗口**，不得走 minimize/restore（#15947 触发路径）。

**红线 R2 — 绝不高频 toggle**
- LookAt / 点击微反馈 / 眨眼等交互不得导致 `setIgnoreCursorEvents` 高频翻转；沿用 P2 滞回去抖 + 低频切换。

**红线 R3 — 黑屏自恢复**
- 检测 DWM/合成异常时，重绘同窗口内容恢复，**不靠 hide/show 重建**。

**红线 R4 — 独立 worst-case 验收**
- P3 不替 P2 的 CONDITIONAL 背书；P3 用真实负载（WebGPU 渲染 + 双模切换 + 伴侣点击）独立跑一次 worst-case soak。
- 验收只认：≥60fps、音画 <30ms、且该 worst-case 下零黑屏/零崩溃。

**验收前置**：P3 M3 验收中「伴侣模式长时间稳定无黑屏」一项，以上述 worst-case soak 通过或 P2 判定级闭合为前置；未闭合前该项标记「待判定」，不得以短时冒烟冒充。

**闭合联动**
- 待 P2 判定级（G2/G4 + 干净机）出 GO → 可放宽 R1 采用更多形态；出 NO-GO → R1 的「同窗口切换」即回退形态，P3 不改架构即成立。

## 6. 关键参考链接
- moeru-ai/airi、pixiv/three-vrm、portwatcher/headless-three-renderer
- vlapky/three-vrm-lip-sync、mrxz/wLipSync、MisoraRyo/vrm-lipsync 博文
- 竞品对照：shinyflvre/Mate-Engine、KADHIRAVANEG/DesktopCompanion

> 完整链接见根目录 `interest_projects_handbook.md` 第三章。
## 7. 实现状态与已知差异（v0.1.0）

**已实现**：VRM 1.0 + `MToonNodeMaterial` WebGPU 卡通着色、SpringBone 物理、眨眼/呼吸/视线（头+眼）、口型（aa/ih）、FFT 三频段驱动、舞台（地面/霓虹环/星光）、双模同窗口切换（无 hide/show）、透明穿透点击、拖放换装、托盘 hide-to-tray、AI 对话 / 语音输入 / 朗读 / 多动作 / 主动搭话。

**未落地（规划中）**：Bloom / 屏幕空间描边、MatCap 天使环、视角边缘光（Rim Light）、Orbit/Dolly 预设运镜、SpringBone 胶囊碰撞体、伴侣模式低功耗限帧、AudioWorklet（现用 AnalyserNode，<30ms 待实测）、五元音完整口型（现 aa/ih）。

**验收待判定**：红线 R3（黑屏自恢复）代码层尚未实现兜底；R4 worst-case soak 未执行；伴侣模式长时间稳定性依赖 P2 黑屏判定级闭合（见 §5）。