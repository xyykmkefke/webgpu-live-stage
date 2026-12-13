# P3 · WebGPU 二次元 Live 舞台与音频律动伴侣

## 定位
不再把「坐在任务栏」当唯一卖点，而是结合 P1 的渲染管线与 P2 的透明穿透壳，主打「WebGPU 电影级 Live 舞台演出 + 实时音频物理律动 + 轻量桌面伴侣」双模一体化体验。

## 归属边界
- **负责**：VRM 1.0 WebGPU 卡通着色与防穿模物理、多频段音频口型 / 舞台律动、Live 舞台 ↔ 桌面伴侣双模切换、`.vrm` 拖拽热替换。
- **不负责**：从零实现渲染管线 / 窗口外壳——分别复用 P1、P2。
- **上游依赖**：**P1**（Bloom / 描边 / 粒子插件）、**P2**（Tauri 透明穿透外壳）。

## 技术栈
- **渲染**：Three.js `^0.169.0`（`three/webgpu` 的 `WebGPURenderer` + `three/tsl` 节点材质）
- **模型**：`@pixiv/three-vrm` / `@pixiv/three-vrm-animation` `^3.0.0`
- **构建**：Vite `^5.4.0` + TypeScript `^5.6.0`，测试 Vitest `^2.1.0`
- **桌面壳**：Tauri 2（`@tauri-apps/cli` / `@tauri-apps/api` `^2.0.0`）

## 前置条件
- 支持 **WebGPU** 的浏览器（最新版 Chrome / Edge，或已开启 WebGPU 的同类浏览器）
- **Node 18+**（推荐 Node 20）与 npm
- **Rust** 工具链 + 各平台 Tauri 系统依赖（详见 [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/)）
- **Git LFS**（`.vrm` / 音频 / 大纹理走 LFS，clone 前请 `git lfs install`）

## 快速开始
```bash
# 1. 安装依赖
npm install

# 2A. 纯前端预览（浏览器内 WebGPU 实时渲染）
npm run dev

# 2B. 桌面壳模式（Tauri 透明/无边框/置顶窗口）
npm run tauri:dev
```

首次运行桌面壳会自动调用 `npm run dev` 拉起前端（`beforeDevCommand`），前端固定监听 `http://localhost:1421`。

## 脚本
| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器（端口 1421） |
| `npm run build` | `tsc -b` 类型检查后 `vite build` 产出 `dist/` |
| `npm run preview` | 预览已构建的产物 |
| `npm run typecheck` | `tsc --noEmit` 纯类型检查 |
| `npm test` | `vitest run` 运行单元测试 |
| `npm run tauri` | 透传 Tauri CLI |
| `npm run tauri:dev` | `tauri dev` 启动桌面壳开发模式 |
| `npm run tauri:build` | `tauri build` 打包桌面应用 |

## 目录结构
| 路径 | 用途 |
|---|---|
| `docs/` | 技术规格 `spec.md` 与参考资料 |
| `src/main.ts` | WebGPU 入口：场景 / 相机 / 旋转立方体 / 渲染循环 / VRM 加载桩 |
| `src/vrm/loader.ts` | `loadVRM(url)`：GLTFLoader + VRMLoaderPlugin 封装 |
| `src/audio/vibe.ts` | 音频律动纯函数工具（音量/节拍映射，便于单测） |
| `tests/smoke.test.ts` | Vitest 纯函数单测，不依赖 WebGPU / three 运行时 |
| `assets/` | `.vrm` 模型 / 音频 / 舞台贴图（默认不入库，建议 LFS） |
| `src-tauri/` | Tauri 2 桌面壳（Rust + `tauri.conf.json` + capabilities） |
| `.github/workflows/ci.yml` | CI：类型检查 / 测试 / 构建 / `cargo check` |

## 素材放置
- 大素材（`.vrm` / `.vrma` / `.glb` / `.hdr` / `.ktx2` / 音频）默认 **不入库**，由 `.gitignore` 忽略、`.gitattributes` 标记为 **Git LFS**。
- 将模型放到 `assets/`，文件名默认 `default.vrm`；素材目录可通过 `.env` 的 `VITE_VRM_ASSETS_DIR` 覆盖（见 `.env.example`）。

## 许可
MIT，详见 [`LICENSE`](LICENSE)。

技术细节见 [`docs/spec.md`](docs/spec.md)。