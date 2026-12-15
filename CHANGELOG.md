# Changelog

## [Unreleased]

### Added

- `docs(spec)`：新增「5. 对 P2 的依赖与规避」一节——明确 P3 复用 P2 透明穿透外壳的稳定子集，制定红线 R1–R4（双模切换禁 hide/show、绝不高频 toggle、黑屏自恢复、独立 worst-case 验收），并补充验收前置与闭合联动；原「关键参考链接」顺延为 §6。
- **M1 / T1+T2（可运行切片）**：接入真实 VRM 1.0——`src/vrm/loader.ts` 改用 `MToonMaterialLoaderPlugin({ materialType: MToonNodeMaterial })` 支持 WebGPU 卡通着色；`src/main.ts` 加载 `assets/default.vrm`、接入场景与光照、渲染循环驱动 `vrm.update`，加载失败降级占位立方体。
- `docs(plan)`：新增 `docs/implementation-plan.md`（M1→M2→M3 全量实施路线图）。

### Changed

- 依赖升级 `three` 0.169 → 0.186、`@types/three` 0.186（`MToonNodeMaterial` 要求 three r174+）。

## [0.1.0] - 2026-12-13

### Added

- 初始工程骨架：Three.js（`three/webgpu` WebGPURenderer + `three/tsl`）+ `@pixiv/three-vrm` + Vite + TypeScript。
- Tauri 2 桌面外壳（透明 / 无边框 / 置顶窗口）。
- VRM 加载桩 `src/vrm/loader.ts`、音频律动纯函数工具 `src/audio/vibe.ts` 与 `tests/smoke.test.ts`。
- CI 工作流、MIT 许可、`.editorconfig` / `.gitattributes` 等工程规范文件。