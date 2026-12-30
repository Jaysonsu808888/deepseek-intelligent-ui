# Deepseek Intelligent UI — V1.0.0 开发日志

> 记录日期：2026-12-29 ~ 2026-12-30  
> 版本：`v1.0.0`（Windows x64 · Electron + React 19 + QuickJS WASM）

本文档记录 **Deepseek Intelligent UI** V1 版本的完整设计决策、踩坑修复、真实 DeepSeek API 四题验收记录以及后续演进方向，方便复盘与分享。

---

## 一、项目定位与参考资料吸收

目标是构建一款可在 Windows 上双击使用的桌面软件，接入 DeepSeek API（`deepseek-flash` / `deepseek-v4-pro`，开启思考与 `reasoning_effort`）后，获得对标 ChatGPT Intelligent UI 的白底黑字交互式体验。

综合调研后吸收的关键要点：

| 参考来源 | 吸收的核心设计 |
| --- | --- |
| OpenAI Intelligent UI 官方博文 | 类 MDX 声明式格式（Markdown + JSX + JS）、组件零属性默认美观、流式自动闭合且状态逻辑前置、HTML 逃生舱、形态由问题决定 |
| Thesys 逆向分析 (`model_dil_v2`) | 模型不碰像素坐标、Schema 校验并剔除非法属性记录诊断、客户端沙箱本地计算零模型调用 |
| `thesysdev/open-intelligent-ui` (MIT) | OpenAI 兼容参数体系与组件分类经验 |
| `XiaoDuoYa/openblocks-ui` | **QuickJS (WASM) 沙箱隔离**与命名共享状态 |
| `Disdjj/intelligent-ui-demo` | **`view_state` 状态回环**（追问时把滑杆位置带回上下文）与降级 Markdown |
| `yunyv/dsh-intelligent-ui` / `@ruofeng_x` | 四层声明式契约 + 原生组件轨与沙箱逃生舱轨双轨渲染 |

---

## 二、核心技术选型与架构

1. **为什么选 Electron 而非 Tauri？**  
   本机具备 Node v24 + pnpm v12，无 Rust/Cargo 工具链，且运营能力明确要求 `electron-updater` + GitHub Releases + NSIS 自动更新生态，Electron + `electron-vite` + `electron-builder` 可一次完成开发、测试与双形态打包。
2. **为什么自研轻量化 MDX-DIL v1 编译器 + QuickJS 单文件 WASM？**  
   - 相比行式 DSL，类 MDX 更贴近 DeepSeek 的预训练语料分布；
   - 配合 `@dagrejs/dagre` 自动拓扑布局与专门的模电/波形组件，排版零重叠与防裁切完全可控；
   - 使用 `@jitl/quickjs-singlefile-browser-release-sync` 将 WASM 内联打包，彻底规避 Electron ASAR `file://` 加载外部 `.wasm` 的路径风险，并施加 50ms 中断保护与 16MB 内存上限。
3. **DeepSeek 适配与稳定性闭环**：
   - 主进程 SSE 流同时解析 `delta.reasoning_content`（思考折叠区）与 `delta.content`（正文与组件）；
   - 空内容响应自动指数退避重试（最多 2 次）；
   - 流结束若存在阻断级编译/Schema 错误，自动回喂错误详情执行 **1 轮静默自修复**；仍失败则明确标注降级为纯 Markdown。
4. **安全与隐私底线**：
   - API Key 使用 Windows DPAPI（`safeStorage`）加密存于本机 `userData/deepseek-secret.bin`，渲染进程永不触碰原文；
   - 意见反馈强制「发送前脱敏预览」，GitHub Token 通过可选的 Cloudflare Worker 隔离；
   - Sentry 崩溃上报主/渲染双端严格脱敏且默认关闭。

---

## 三、开发与实机自检中的 7 个真实踩坑与修复

1. **pnpm v12 阻止依赖构建脚本（`ERR_PNPM_IGNORED_BUILDS`）**  
   - 现象：`electron`、`esbuild`、`electron-winstaller` 安装脚本被拦截；旧版 `package.json` 的 `pnpm.onlyBuiltDependencies` 在 pnpm v12 中已忽略。  
   - 修复：改用 `pnpm-workspace.yaml` 声明 `allowBuilds` 白名单。
2. **Vitest 环境下导入 `electron` 报 `does not provide an export named 'app'`**  
   - 现象：脱敏单测导入主进程 `sentry.ts` 时间接引入了 Electron 运行时。  
   - 修复：将纯脱敏函数 `scrubSecrets` 与 `scrubSentryEvent` 抽离至零依赖的 [src/shared/privacy.ts](../src/shared/privacy.ts)，主进程、渲染进程与单测共用同一套逻辑。
3. **点击「新建对话」被瞬间拉回旧会话（重大实机 Bug）**  
   - 现象：实机点击左侧「新建对话」后界面闪回上一条演示会话。  
   - 根因：`App.tsx` 初始化加载 `loadState()` 的 `useEffect` 依赖了 `mutateAssistantMessage` 与 `triggerRepairRound`，而前者间接依赖 `activeConvId`，导致每次切换会话都会重新从磁盘读取旧的 `activeConversationId`。  
   - 修复：引入 `activeConvIdRef`，让初始化 `useEffect` 仅在挂载时执行一次（`[]`），并在 `handleNewChat` 中显式持久化 `null`。
4. **波形图顶部多个标记胶囊横向重叠**  
   - 现象：RC 低通演示图中 `f = 1k` 与 `fc = 1.6k` 同处于 `y = 6` 导致边框重叠。  
   - 修复：在 `WaveformChart.tsx` 中实现贪心分层避让算法（按 x 排序并维持 8px 水平间距，自动增加顶边距 `M.top`），实测用户拖动电容到 `850 nF` 时 `fc = 187` 与 `f = 1k` 零重叠。
5. **单行 `$$...$$` 公式未居中卡片化**  
   - 现象：`remark-math` v6 将单行 `$$...$$` 当作行内公式左对齐显示。  
   - 修复：在 `RichBlocks.tsx` 新增 `normalizeDisplayMath()` 预处理（跳过围栏代码块），将独立单行 `$$...$$` 展开为多行块级公式，统一渲染为居中灰底公式卡。
6. **品牌更名导致 DPAPI 加密 Key 无法解密**  
   - 现象：软件更名为 **Deepseek Intelligent UI** 后，仅迁移 `deepseek-secret.bin` 与 `state.json` 仍无法解密原 Key。  
   - 根因：Windows Electron 的 `safeStorage` 依赖同目录下的 Chromium `Local State`（含 `os_crypt.encrypted_key`）。  
   - 修复：在 `migrateLegacyUserData()` 中同步迁移 `Local State`、`deepseek-secret.bin` 与 `state.json`，重启后自动恢复余额 `¥9.41` 与全部历史对话。
7. **真实 DeepSeek 生成的 `<SvgView>` 右侧标签轻微裁切**  
   - 现象：第 2 题实测中，模型在 `viewBox="0 0 440 250"` 右侧写入 `电压采样 (并联取 v_o)` 未设置 `text-anchor="end"`，导致右端文字被 SVG 边界裁切。  
   - 修复：在 `SandboxView.tsx` 沙箱注入 `fitSvgViewBoxes()`，在加载及每次状态更新后通过 `svg.getBBox()` 检测实际内容包围盒并与原 `viewBox` 取并集（额外留出 16px 安全边距），强制 `preserveAspectRatio="xMidYMid meet"`；同时在 `prompts.ts` 补充右侧文本锚点与运放标注间隙提示。复验后双电路图右侧文字完整无裁切。

---

## 四、真实 DeepSeek API 四题验收结果（`deepseek-flash` + `High`）

验收期间余额由 `¥9.42` 降至 `¥9.32`（含 4 次主提问与 1 次 `view_state` 追问，总消耗约 **¥0.10**）：

| 题号 | 提问内容 | 耗时 / 状态 | 实际生成形态 | 验收结论 |
| --- | --- | --- | --- | --- |
| **Q1** | 请说明负反馈放大电路的设计流程 | `8.0s` · 零报错直出 | 居中公式 + Dagre 流程图（含菱形判断与 `是`/`否` 分支回环）+ `易错点` 提示框，无滑杆 | **通过** |
| **Q2** | 电压并联负反馈和电流并联负反馈区别 | `64.1s` · 零报错直出 | 双 `<SvgView>` 电路图 + 滑杆 + QuickJS 读数（`10.0 kΩ` / `20.0 倍` / `10.00 V` / `20.00 mA`）+ 对比表 + `Callout` + 随堂自测 | **修复 `fitSvgViewBoxes()` 后通过** |
| **Q3** | RC 低通滤波为什么衰减高频 | `7.8s` · 零报错直出 | 推导公式 + 双滑杆 + QuickJS 精确读数（`fc=1591.5 Hz` / `τ=0.100 ms` / `-45°` / `-20.0 dB`）+ 对数波特幅值图 + 随堂自测 | **通过** |
| **Q3 追问** | 按我现在滑杆的参数，10 kHz 时的增益大约是多少 dB？ | `4.5s` · 状态回环 | 用户气泡标注 `已附带界面参数状态`；模型准确算出 `R=1000 Ω, C=100 nF` 下 `10 kHz` 增益约 **`-16.1 dB`（15.7%）** | **通过** |
| **Q4** | 什么是深度负反馈条件？它在电路分析中有什么物理意义？ | `12.8s` · 零报错直出 | 纯 Markdown 讲解 + 独立居中 KaTeX 公式块 + 数值示例 + 注意事项，**无任何多余滑杆** | **通过** |

自动化基线：`pnpm run typecheck` 双端 0 报错；`pnpm run test` 5 个测试套件、17 条用例全部通过；`pnpm run build` 成功。

---

## 五、打包产物与运营准备

- `electron-builder.yml` 为 `nsis` 与 `portable` 指定独立 `artifactName`，并行构建：
  - `release/Deepseek-Intelligent-UI-Setup-1.0.0.exe`（NSIS 安装版，主推自动更新）
  - `release/Deepseek-Intelligent-UI-Portable-1.0.0.exe`（Portable 便携版）
  - `release/latest.yml`（供 `electron-updater` 读取，指向 NSIS 安装版）
- 仓库配套：[relay/cloudflare-worker/](../relay/cloudflare-worker/) 与 [.github/workflows/release.yml](../.github/workflows/release.yml)。

---

## 六、V2 演进规划

1. **电路符号增强组件库**：沉淀标准化的运放/BJT/MOSFET/RLC 声明式原语，减少模型手写 SVG 路径误差。
2. **多模型 Provider 抽象**：除 DeepSeek 官方外，可扩展兼容 OpenAI / 本地 Ollama / 其他 OpenAI 兼容网关。
3. **代码签名与正式上线**：申请 OV/EV 代码签名消除 SmartScreen 提示，部署正式反馈 Worker 与 Sentry 告警看板。
4. **实验报告辅助导出**：支持将对话中的交互图表、读数表与 KaTeX 推导一键导出为 Markdown / PDF。
5. **更精细的滑杆联动体验**：为 `HtmlView` 增加更多双向交互模板，并支持在设置中自定义默认思考强度与字号缩放。

---

## 七、V1.1.0 迭代开发日志（2026-12-30）

### 1. 迭代来源（V1.0.0 验收反馈）
1. 左侧对话名称支持自定义修改（悬停铅笔图标 + 双击行内编辑）。
2. 增加图片与文档上传入口（`+` 菜单 + `Ctrl+V` 剪贴板图片 + 拖拽）。
3. 增加 ChatGPT 风格深色模式（设置页 `浅色 / 深色 / 跟随系统` 三档 + 同步 `nativeTheme.themeSource` + 每卡 `深底 / 浅底` 切换）。
4. 回答结束后底部显示提示文字（`✓ 回答已生成完毕 · 耗时 X.Xs` + `复制全文` + `重新生成`）。
5. 移除输入框底下冗余提示行。
6. 针对 DeepSeek 手写 SVG 电路图容易出现的文字/下标重叠（如 `v`+`i`、`v`+`o` 叠在一起）做专项优化。

### 2. 核心实现与关键决策
- **三层电路/SVG 防错位优化**：
  - **Layer 1（声明式 `<CircuitDiagram>`）**：新增网格坐标电路组件（`resistor`/`capacitor`/`inductor`/`opamp`/`vsource`/`isource`/`node`/`terminal`/`ground`/`wire`），模型不再计算像素坐标，下标统一使用内联 `<tspan dy="3.5">` 且不重置 `x`。
  - **Layer 2（沙箱净化与碰撞消解）**：在 `SandboxView.tsx` 新增导出纯函数 `sanitizeSvgSubscriptMarkup()` 剔除下标 `<tspan>` 的异常 `x` 属性，并在运行时利用 `getBBox()` 检测两两 `<text>` 包围盒碰撞，按水平（下标）或垂直（标注）自动推开。
  - **Layer 3（提示词引导）**：在 `prompts.ts` 中将 `<CircuitDiagram>` 设为标准原理图首选，并明确禁止用多个 `<text>` 或带 `x` 的 `<tspan>` 拼装下标。
- **多模态与文档解析流水线**：
  - `src/main/attachments/attachmentService.ts` 使用纯 JS 依赖 `unpdf`（调用 `pdf.loadingTask.destroy()` 防泄漏）与 `mammoth.extractRawText`，零原生 C++ 编译风险；单文档提取文本上限 30,000 字符。
  - `src/main/deepseek/client.ts` 新增 `resolveEffectiveModel()`：当 `deepseek-v4-pro`（纯文本）收到 `image_url` 多模态请求时自动切换至 `deepseek-flash`，并向前端推送 `model` 事件展示提示。
- **ChatGPT 语义主题变量体系**：
  - `main.css` 声明 `@custom-variant dark (&:where(.dark, .dark *));` 与 `:root` / `html.dark` 语义变量（`#212121` / `#171717` / `#2F2F2F` / `#383838` / `#ECECEC`），全面迁移目录组件、三大弹窗、`MessageTurn` 与 `App`。

### 3. 实机验收发现并顺手修复的 4 个细节
1. `SandboxView.tsx` 模板字符串注释中误写反引号（`` `v` + `i` ``）导致编译报错 → 移除反引号后双端 `typecheck` 零报错。
2. 深色模式下旧版 `<SvgView>` 里的次要灰字（`#4b5563` / `#6b7280`）对比度偏低 → 在 `adaptHardcodedColorsForDark()` 增加灰字提亮映射至 `#a3a3a3`，实机 `05-dark-mode.png` 清晰度显著提升。
3. 设置页主题说明文案在弹窗中孤字换行（`"栏。"`）→ 精简为单行 `切换即时生效；深色模式采用 ChatGPT 灰黑配色（#212121 / #171717）。`。
4. 真实 DeepSeek 首次命中 `<CircuitDiagram>`（5.5s）时传入了 `{ label: "R", value: "R" }` 与 `{ label: "C", value: "C" }`，导致渲染成 `R (R)` / `C (C)` → 增加大小写无关去重判断，复验 `06-circuit-diagram.png` 中干净显示为 `R` / `C`，且 `v_i` / `v_o` 零重叠。

### 4. V1.1.0 验证基线
- `pnpm run typecheck`：双端 0 报错。
- `pnpm run test`：**6 个测试套件、27 条用例全部通过**（含新增 `tests/v11Features.test.ts` 10 条）。
- `pnpm run build`：通过（`main` / `preload` / `renderer` 全部正常打包）。
- 实机 GUI 验证通过：深色首页、深色双电路与对比表、每卡独立 `浅底 / 深底` 切换、`+` 上传菜单、侧边栏双击行内重命名及恢复、回答结束提示栏、真实 DeepSeek `<CircuitDiagram>` 5.5s 零错位直出。
