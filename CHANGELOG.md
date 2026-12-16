# Changelog

## [Unreleased]

### Added

- **AI 交互能力**：LLM 对话（OpenAI 兼容 `/chat/completions`，含 30s 超时 / 错误分类 / 历史裁剪 / max_tokens）、STT 语音输入（Web Speech）、TTS 朗读、VRMA 动作交叉淡入、屏幕感知主动搭话（30s 冷却）、✕ 退出按钮。安全：API Key 仅存内存不落盘、CSP 由 null 收紧为白名单、baseUrl 强制 https。
- `docs(spec)`：新增「5. 对 P2 的依赖与规避」一节——明确 P3 复用 P2 透明穿透外壳的稳定子集，制定红线 R1–R4（双模切换禁 hide/show、绝不高频 toggle、黑屏自恢复、独立 worst-case 验收），并补充验收前置与闭合联动；原「关键参考链接」顺延为 §6。
- **M1 渲染核心（T1–T5）**：真实 VRM 1.0 加载（`MToonMaterialLoaderPlugin({ materialType: MToonNodeMaterial })`，WebGPU 卡通着色）；SpringBone 物理；眨眼/呼吸/视线（眼睛 + 头部跟随，全局光标驱动）；口型；自适应分辨率降档。加载失败降级占位立方体。
- **M2 音频律动**：FFT 三频段分频（`splitBands/bandEnergy/mouthOpenFromMid` 纯函数 + 单测）；本地音频拖放/点选 → `AnalyserNode`；中频驱动元音口型 `aa`、低频驱动灯光/相机律动、高频驱动星光粒子；舞台场景（地面 / 霓虹环 / 星光 `InstancedMesh`）。
- **M3 桌面透明壳（自建复刻 P2）**：tauri 2.12 + `no_redirection_bitmap` + 光标轮询/活动窗口事件（复刻 P2 Rust）；透明置顶无边框窗口；角色碰撞盒**点击穿透**（光标屏幕坐标→窗口内换算）；拖动条移动 + 取消强制置顶；音频/模型拖放；`.vrm/.glb` 热换装；双模切换（舞台/伴侣，同窗口相机平滑过渡）；托盘 hide-to-tray；产出 release exe。
- `docs(plan)`：新增 `docs/implementation-plan.md`（M1→M2→M3 全量实施路线图）。

### Changed

- 依赖升级 `three` 0.169 → 0.186、`@types/three` 0.186（`MToonNodeMaterial` 要求 three r174+）。
- 本机新增 Rust 1.100 + MSVC 14.44 工具链（crates 走 rsproxy），Tauri 可本机编译/运行；dev 端口 1421→1422。

## [0.1.0] - 2026-12-13

### Added

- 初始工程骨架：Three.js（`three/webgpu` WebGPURenderer + `three/tsl`）+ `@pixiv/three-vrm` + Vite + TypeScript。
- Tauri 2 桌面外壳（透明 / 无边框 / 置顶窗口）。
- VRM 加载桩 `src/vrm/loader.ts`、音频律动纯函数工具 `src/audio/vibe.ts` 与 `tests/smoke.test.ts`。
- CI 工作流、MIT 许可、`.editorconfig` / `.gitattributes` 等工程规范文件。