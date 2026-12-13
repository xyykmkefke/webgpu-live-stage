# P3 参考 · 竞品评估与工程避坑

> 来源：工作区 `_local/interest_projects_handbook.md` 第三章「项目 3」，按项目切分。本仓库内独立维护；完整三项目版见工作区 `_local/`（仅本地、不入库）。

## 三、项目 3：WebGPU 二次元 Live 舞台与音频律动伴侣

### 1. 项目定位与目标
针对 Steam `Desktop Mate` 与开源 `Mate Engine` 在"纯桌面 VRM 看板娘"上的强红海挤压，本项目整合项目 1 的渲染管线与项目 2 的透明穿透壳，主打**"WebGPU 电影级 Live 舞台演出 + 多频段音频物理律动 + 极简桌面伴侣"双模切换体验**。

### 2. 技术栈与核心模块
- **核心技术栈**：Three.js（`three/webgpu` `WebGPURenderer`）+ `@pixiv/three-vrm`（`MToonNodeMaterial` + `SpringBone`）+ Web Audio API + Tauri 2 外壳
- **模块 1：VRM 1.0 WebGPU 卡通着色与物理调优**
  - 精调 `MToonNodeMaterial` 三层色阶阴影、天使环高光与边缘光（Rim Light）；配置 SpringBone 胶囊碰撞体防止高动态舞蹈下头发/裙摆穿模。
- **模块 2：多频段音频驱动与口型律动**
  - 利用 `AnalyserNode` 或 WASM MFCC 音素分类拆分音频：低频鼓点驱动灯光脉冲与相机微震，中频人声映射 VRM 元音表情（`aa/ih/ou/ee/oh`）并叠加自然眨眼呼吸，高频能量触发项目 1 风格粒子爆发。
- **模块 3：Live 舞台 ↔ 桌面伴侣双模切换**
  - 伴侣模式停靠屏幕或窗口顶栏，支持视线追踪与低功耗限帧；舞台模式一键展开聚光灯、体积光束与轨道运镜，支持本地 `.vrm` 拖拽一键热替换。

### 3. 里程碑与验收标准（5 周）
- **M1（第 1–2 周）**：跑通 `three/webgpu` + `three-vrm`，调通 `MToonNodeMaterial` 光照、SpringBone 物理与视线追踪。
- **M2（第 3–4 周）**：接入音频多频段驱动、口型同步、舞台灯光运镜与粒子特效。
- **M3（第 5 周）**：装入项目 2 的 Tauri 透明穿透壳，完成双模过渡动画与 `.vrm` 拖拽热替换。
- **验收标准**：双模式稳定 **60fps**；音频-口型/节拍同步延迟 **< 30ms**；支持任意 `.vrm 1.0` 模型零配置拖拽更换。

### 4. 精选参考资料库
- **WebGPU VRM 与动画核心**：[moeru-ai/airi](https://github.com/moeru-ai/airi)（近 4.9 万星的 WebGPU/WASM 优先二次元 AI 伴侣天花板）；[pixiv/three-vrm](https://github.com/pixiv/three-vrm/releases) 与 [MToonNodeMaterial 官方文档](https://pixiv.github.io/three-vrm/docs/modules/three-vrm-materials-mtoon.html)；[portwatcher/headless-three-renderer](https://github.com/portwatcher/headless-three-renderer)（含 `@pixiv/three-vrm-animation` `.vrma` 动作加载参考）。
- **音频口型同步方案**：[vlapky/three-vrm-lip-sync](https://github.com/vlapky/three-vrm-lip-sync/) 与底层 [mrxz/wLipSync](https://github.com/mrxz/wLipSync)（WASM + AudioWorklet MFCC 语言无关元音识别）；[MisoraRyo/vrm-lipsync 博文](https://misora.main.jp/blog/archives/1644)；[majiayu000/codia 技术文档](https://github.com/majiayu000/codia/blob/main/AI-Virtual-Companion-Technical-Doc.md)。
- **竞品对照**：[shinyflvre/Mate-Engine](https://github.com/shinyflvre/Mate-Engine)（完整对比 Desktop Mate 功能矩阵）；[KADHIRAVANEG/DesktopCompanion](https://github.com/KADHIRAVANEG/DesktopCompanion)。