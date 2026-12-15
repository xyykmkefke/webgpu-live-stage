# P3 全量实施计划（Roadmap · 一次做完全部）

> **进度（2026-12-15）**：**M1 渲染核心 / M2 音频律动 / M3 自建透明壳 已全部完成**，并真机跑通（透明背景、点击穿透、视线跟随、拖动条移动、音频加载、`.vrm` 换装、双模切换）+ 产出 release exe。剩余增强项：NSIS installer 打包（需 GitHub 下载 NSIS，本机网络受限）、P3 真实负载 worst-case soak、干净机复验。

> 目标：把 P3 做成「二次元 Live 舞台 + 桌面伴侣」完整闭环。本文是把 `spec.md` 落成可执行任务与顺序的路线图。
> 策略核心：**P3 自成一体系**，不被 P1/P2 拖住——P1/P2 只作「设计参考」，不作「运行时依赖」。

## 0. 三条总决策（已定）
1. **前端自包含**：`three/webgpu` + `@pixiv/three-vrm`；后处理（Bloom/描边）与粒子一律用 **three 的 TSL 生态**（`PostProcessing`、compute/Points）实现，**不引入 P1 代码**（P1 是原生 WebGPU 栈，无法插入 three 场景；仅作参数/效果参考）。
2. **桌面壳自建**：P3 在自己的 `src-tauri` 里**复刻 P2 的透明穿透壳**（`noRedirectionBitmap` + 穿透轮询 + 窗口事件 + hide-to-tray），**不依赖 P2 的 app/crate**。
3. **资产本地化**：VRM 1.0 模型与音频放 `assets/`（默认不入库 / Git LFS）。

## 1. 现状基线（起点）
| 模块 | 现状 |
|---|---|
| `src/main.ts` | `WebGPURenderer` 已初始化、占位立方体、VRM 加载桩（try/catch 降级）、渲染循环已调 `vrm.update(delta)` |
| `src/vrm/loader.ts` | `loadVRM()` 封装（GLTFLoader + VRMLoaderPlugin），未接真实模型 |
| `src/audio/vibe.ts` | 仅纯函数（clamp/lerp/beatPulse），无 FFT/口型 |
| `src-tauri/` | 空壳：`lib.rs` 仅 `run()`；`tauri.conf` 缺 `noRedirectionBitmap`/`fullscreen`；无 `windows-sys` |
| `assets/` | 空（仅 `.gitkeep`） |

## 2. 里程碑与任务

### M1 · 渲染核心（≈1–2 周）
| # | 任务 | 落点 | 验收 |
|---|---|---|---|
| T1 | 真实 VRM 1.0 加载（替换占位）| `vrm/loader.ts`、`assets/default.vrm`；失败降级占位（已有桩）| 任意标准 `.vrm 1.0` 零配置显示 |
| T2 | MToon 卡通着色 | `MToonMaterial`/`MToonNodeMaterial`：三层赛璐璐色阶阴影、MatCap 天使环、Rim 边缘光调参 | 卡通风格正确、光照随视角变化 |
| T3 | SpringBone 防穿模 | `VRM.springBoneManager` + 胶囊碰撞体（躯干/手/裙摆）| 动态舞蹈/风场下头发衣物不穿模 |
| T4 | 眨眼/呼吸/视线 | `expressionManager`(blink)、`lookAt`(鼠标/相机)、呼吸 sine 曲线 | 自然眨眼、呼吸起伏、视线跟随 |
| T5 | 渲染循环/性能 | 帧率自适应降档、resize、DPR 上限 | 稳定 60fps（伴侣模式可降帧） |

### M2 · 音频律动引擎（≈2 周）
| # | 任务 | 落点 | 验收 |
|---|---|---|---|
| T6 | 音频采集 | `AnalyserNode` 或 AudioWorklet 实时 FFT | 本地音频实时取帧 |
| T7 | 频段拆分 | 低 20–150Hz / 中 300Hz–3kHz / 高 4kHz+ | 三频段能量可用 |
| T8 | 口型 | 中频→元音 `aa/ih/ou/ee/oh` 映射 VRM expression，平滑包络（复用 `vibe.ts` 纯函数）| 口型自然、无跳变 |
| T9 | 舞台律动 | 低频→聚光灯/地面波纹/相机节拍微震；高频→three 粒子（Points/compute）爆发 | 灯光/运镜/粒子随节奏联动 |
| T10 | 延迟优化 | 优先 AudioWorklet，端到端 <30ms | 音画同步、延迟达标 |

### M3 · 桌面壳 + 双模（≈1 周）
| # | 任务 | 落点 | 验收 |
|---|---|---|---|
| T11 | 自建透明壳配置 | `src-tauri/Cargo.toml` 升 tauri 2.12 + `noRedirectionBitmap`/fullscreen/transparent/alwaysOnTop；加 `windows-sys` | 窗口透明置顶、无黑屏底座 |
| T12 | 穿透 | 复刻 P2 `pointer.rs`（30Hz 光标轮询 + 滞回 + 低频 `setIgnoreCursorEvents` toggle）；碰撞盒跟随角色 | 角色区可交互、其余穿透；无高频 toggle |
| T13 | 窗口事件/吸附 | 复刻 P2 `window_events.rs`（前台窗口 rect），伴侣模式停靠顶栏 | 伴侣吸附活跃窗口 |
| T14 | 双模切换 | **同一常驻窗口内**透明度/尺寸/内容渐变；**禁 hide/show/minimize**（红线 R1）| 伴侣↔舞台平滑过渡 |
| T15 | 生命周期/换装 | hide-to-tray + 托盘 + `.vrm` 拖拽热替换 | 退出走托盘、拖文件换模型 |
| T16 | 权限 | `capabilities` 补窗口控制/事件等 | 各功能权限齐 |

## 3. 验收标准（总）
双模式稳定 **60fps**（伴侣模式自动降帧省电）；音画延迟 **<30ms**；任意标准 `.vrm 1.0` 零配置拖拽加载；伴侣模式 **8h 稳定无黑屏/无崩溃/无泄漏**。

## 4. 依赖与红线（承接 `spec.md §5`）
- P2 黑屏结论 **CONDITIONAL** 背书可用；**不替 P2 的 CONDITIONAL 背书**，M3 完成后 P3 用**真实 WebGPU 负载**独立跑一次 worst-case soak（`spec §5 R4`）。
- 四条硬红线：**R1 禁 hide/show 双模切换**、**R2 绝不高频 toggle**、**R3 黑屏自恢复**、**R4 独立 worst-case 验收**。

## 5. 风险与应对
| 风险 | 应对 |
|---|---|
| three-vrm 的 MToon 在 `three 0.169` WebGPU 下的 NodeMaterial 兼容性 | T2 先做最小验证；若不支持则评估 `WebGLRenderer` 回退或降级材质，作为决策点 |
| 透明合成黑屏（#15947）| 复刻 P2 已调好的 `noRedirectionBitmap`+低频 toggle+hide-to-tray；M3 后 soak |
| 跨栈复用 P1 特效 | 直接放弃，TSL 自实现（栈统一、零风险）|
| VRM 素材缺失 | 用 pixiv `three-vrm` 官方示例模型或用户提供 |
| 本机无 Rust，M3 无法本地编译 | 走云端 CI（`build-windows.yml`）或用户机器 `tauri build`；M1/M2 纯浏览器本机可验 |
| 性能/发热 | 自适应降档、伴侣模式限帧 |

## 6. 时间线
M1（1–2 周）→ M2（2 周，可与 M1 尾段并行）→ M3（1 周）。合计 **≈4–5 周**。

## 7. 第一步可运行切片（立即开工）
**T1 + T2**：接入真实 VRM + `MToonNodeMaterial` 卡通着色，本机浏览器（Edge/Chrome WebGPU）即可验证。
前置：一份 `.vrm 1.0` 素材放进 `assets/`（官方示例或用户提供）。

## 8. 待拍板（需你确认）
1. **VRM 素材来源**：我用 pixiv 官方示例模型，还是你指定/提供？
2. **M1/M2 是否并行**（我按 M1→M2 顺序，建议串行先稳渲染）。
3. **M3 壳**：自建复刻（本方案推荐）还是抽 P2 为共享 crate？