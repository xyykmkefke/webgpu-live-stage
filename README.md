# P3 · WebGPU 二次元 Live 舞台与音频律动伴侣

> **已封存（2026-12-18）**：本仓库不再维护、不接受功能改动；内容保留供查阅与复用。封存原因与复用提示见 [STATUS.md](STATUS.md)；解封须先在工作区 TODO.md 封存登记表登记原因。

## 定位
「WebGPU 实时 Live 舞台演出 + 音频物理律动 + 轻量桌面伴侣」双模一体。VRM 1.0 卡通角色随音乐口型/灯光/粒子联动，可作为透明穿透的桌面伴侣悬浮运行。

## 技术栈
- **渲染**：Three.js `^0.186`（`three/webgpu` WebGPURenderer + TSL）— 选 0.186 因 `MToonNodeMaterial` 需 r174+
- **模型**：`@pixiv/three-vrm` / `three-vrm-animation` `^3.6`（MToon 卡通着色、SpringBone、表情、lookAt）
- **桌面壳**：Tauri 2.12（`no_redirection_bitmap` 透明防黑屏 + 自建穿透/窗口事件/托盘，复刻 P2）
- **AI 交互**：Web Speech（STT 识别 + TTS 朗读）+ OpenAI 兼容 LLM 对话（`/chat/completions`，Key 仅存内存）
- **构建/测试**：Vite 5 + TypeScript 5 + Vitest 2

> 说明：P3 自包含——前端用 three 生态实现后处理/粒子（不引 P1 代码），桌面壳在自身 `src-tauri` 内实现（不依赖 P2 crate）；P1/P2 仅作设计参考。

## 前置条件
- **WebGPU 浏览器**（最新 Chrome / Edge）
- **Node 18+** + npm
- **Rust + MSVC（VS Build Tools）**（Tauri 编译；crates 建议配 rsproxy 镜像）
- `.vrm` 模型 / 音频放 `assets/`（不入库，见「素材」）

## 快速开始
```bash
npm install
npm run dev            # 纯浏览器预览（WebGPU，端口 1422）
npm run tauri dev      # 桌面透明壳模式（自起前端 + 编译 Rust 并弹窗）
npm run tauri build -- --bundles nsis   # 打 NSIS 安装包（msi 同理）
```

## 操作说明（桌面壳）
| 操作 | 效果 |
|---|---|
| 拖入**音频文件**到窗口底部「♪ 条」或点击它 | 播放并驱动口型 / 灯光 / 粒子律动 |
| 拖入 **`.vrm` / `.glb`** 到窗口 | 热替换角色模型 |
| 按住顶部「✥ 拖动」条 | 移动窗口（无边框窗口的拖动手柄） |
| 点右上角「舞台 / 伴侣」 | 切换 近景半身(伴侣) ↔ 全身+地面+星光(舞台) |
| 鼠标移到角色/按钮之外的空白区 | 点击**穿透**到桌面；移回角色/控件即可交互 |
| 关闭窗口 | 隐藏到系统托盘（不退出，规避 #15947）|
| 输入框回车 | 未配置 LLM 时朗读输入文字；已配置时进入对话（回复后朗读）|
| 点右上「🎤」 | 语音输入（Web Speech 中文识别）→ 送入对话 |
| 点右上「⚙ LLM」 | 配置 OpenAI 兼容网关（baseUrl/model 本地保存，API Key 仅本次会话、不落盘）|
| 点右上「动作」 | 循环切换 VRMA 动作，或回程序化待机 |
| 前台应用切换 | 屏幕感知，按前台程序以气泡主动搭话（30s 冷却）|
| 点「✕ 退出」 | 真正退出应用（无边框窗口无系统关闭按钮）|

> 穿透命中基于「光标屏幕坐标 − 窗口位置」换算到窗口内，故窗口可任意移动。

## 打包产物（`src-tauri/target/release/`）
| 产物 | 路径 |
|---|---|
| 免安装可执行 | `webgpu-live-stage.exe` |
| NSIS 安装包 | `bundle/nsis/webgpu-live-stage_0.1.0_x64-setup.exe` |
| MSI 安装包 | `bundle/msi/webgpu-live-stage_0.1.0_x64_en-US.msi` |

> 构建产物在 `target/`（不入库），分发直接给 `setup.exe` / `.msi` 即可。

## 脚本
| 脚本 | 说明 |
|---|---|
| `npm run dev` | Vite 开发服务器（端口 1422） |
| `npm run build` | 类型检查 + `vite build` → `dist/` |
| `npm test` | Vitest 单测（vibe 频谱 / coords 坐标映射 / smoke） |
| `npm run tauri dev` | 桌面壳开发模式 |
| `npm run tauri build` | 打包桌面应用（`-- --bundles nsis/msi` 选格式） |

## 目录结构
| 路径 | 用途 |
|---|---|
| `src/main.ts` | 入口：WebGPURenderer / 场景 / 相机 / 音频 / 舞台 / 穿透 / 渲染循环 |
| `src/vrm/loader.ts` | `loadVRM(url)`：GLTFLoader + VRMLoaderPlugin + `MToonNodeMaterial` |
| `src/vrm/controller.ts` | 眨眼 / 呼吸 / 视线(头+眼) / 口型(aa+ih) 驱动 |
| `src/audio/analyser.ts` | 本地音频 → AnalyserNode 实时 FFT |
| `src/audio/vibe.ts` | 频谱分频 / 口型映射纯函数（含单测） |
| `src/stage/stage.ts` | 舞台地面 / 霓虹环 / 星光粒子，随频段律动 |
| `src/shell/passthrough.ts` | 桌面穿透命中（坐标换算 + 盒/控件热区） |
| `src/shell/coords.ts` | 屏幕坐标→窗口内 NDC 纯函数（含单测） |
| `src/audio/stt.ts` | 语音识别（Web Speech，zh-CN） |
| `src/audio/tts.ts` | 文本朗读（speechSynthesis，中文音色） |
| `src/ai/llm.ts` | OpenAI 兼容对话调用；API Key 仅存内存、不落盘 |
| `src-tauri/` | 自建 Tauri 透明壳（`pointer.rs` 光标轮询 / `window_events.rs` / tray） |

## 素材
- 大素材（`.vrm/.vrma/.glb/.hdr/.ktx2/音频`）默认不入库、`.gitignore` 忽略。
- 默认模型放 `assets/default.vrm`；目录可用 `.env` 的 `VITE_VRM_ASSETS_DIR` 覆盖。

## 许可
MIT，详见 [`LICENSE`](LICENSE)。规格见 [`docs/spec.md`](docs/spec.md)，计划见 [`docs/implementation-plan.md`](docs/implementation-plan.md)。