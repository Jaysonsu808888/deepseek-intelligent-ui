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


---

## 八、V1.2.0 迭代开发日志（2026-12-30）

### 1. 迭代来源（V1.1.0 审核反馈与 `antigravity-auto-image-prompt.md`）
1. 按规范接入「回答自动配图」功能（`<SearchImage>` + DeepSeek Search API `text_to_image` → Serper 降级链 + 缓存 + 灯箱 + 来源署名）。
2. 深色模式下部分文字（旧 SVG 深色继承字、表格正文）对比度不足，难以辨认。
3. 模型思考时增加实时思考耗时显示，完成后保留耗时。
4. 新对话中 `<FormulaBlock>` 出现 `dotAu = fracdotUodotUi` 等公式乱码。
5. 新对话中偶发 SVG 截断不完整。
6. 使用用户提供的第 13 题电路照片进行端到端测试。

### 2. 根因定位与核心修复
- **公式乱码根因**：`streamingCompiler.ts` 的 `parseJsxAttributes` 与 `parseSafeLiteral` 将双引号属性里的 `\dot`、`\frac`、`\beta`、`\parallel`、`\quad`、`\text` 当作普通 JS 转义剥掉了反斜杠。修复后完整保留 LaTeX 命令反斜杠，仅对 `\\frac` 这类误双转义做折叠（保留矩阵换行 `\\ `）；同时在 `RichBlocks.tsx` 中兼容 `\[...\]`、`\(...\)`、未换行的多行 `$$` 以及 GFM 表格行内 `$|H|$` 竖线转义。
- **深色文字偏暗根因（连抓 3 层 Bug）**：
  1. 原 `SandboxView.tsx` 未覆盖 `<svg fill="#111827">` 根继承色与暗灰字，且 `DataTable`/Markdown `<td>` 使用了次级灰字。升级为感知亮度解析 + `#f3f4f6` / `#b8bdc6` 高对比变量。
  2. 实机回归 `推挽 vs 开漏` 时发现模板字符串中 `parseRgb` 的正则未双转义（`/^rgba?\(\s*.../`），导致内联脚本直接抛 `SyntaxError`。双转义后增加 `new Function()` 语法校验单测锁定。
  3. 紧接着发现 `adaptHardcodedColorsForDark` 在 `load / 60ms / 200ms / 500ms` 多次调用时缺乏幂等锁，把刚改暗的 `#212121` 矩形反复反转成灰白。加入 `data-dark-adapted="1"` 锁后彻底稳定。
- **半截 SVG 与空正文根因**：
  - 流式未闭合沙箱改用骨架占位避免反复重载 iframe；结束仍未闭合时标为阻断错误触发自动修复，并用 `repairIncompleteSvgMarkup()` 兜底补全 `</svg>`。
  - **重大实测发现**：V1.2 初版曾显式传入 `max_tokens: 8192`，但 DeepSeek 官方文档明确思考模式**不传 `max_tokens` 时默认给足 `64K`（`max` 档 `128K`）**！显式设 8K 反而让复杂图片题在思考阶段就耗尽预算导致空正文重试。移除该字段后恢复默认 64K 预算。
- **自动配图后端（`src/main/imageSearch/imageSearchService.ts`）**：
  - `POST /v1/tools/search`（`type: "text_to_image"`）→ Serper 降级链，`<400px`/`.svg`/头像过滤，中文技术站加权，6 天本地缩略图缓存 + `app-cache://` 自定义安全协议（绝不存 Base64 进 `state.json`）。
- **重启异常状态收口**：`App.tsx` 加载历史会话时，自动将因强退残留的 `streaming`/`retrying`/`repairing` 状态收口为 `aborted`，避免死读秒。

### 3. V1.2.0 验证基线
- `pnpm run typecheck`：双端 0 报错。
- `pnpm run test`：**7 个测试套件、42 条用例全部通过**（含新增 `tests/v12Features.test.ts` 15 条）。
- 实机验证通过：
  - `RC 低通` 旧 `<svg>` 全白提亮且 `v_i`/`v_o` 零重叠；`推挽 vs 开漏` 幂等锁正常。
  - `解决这道题` 三张 `<FormulaBlock>`（`A_u`、`R_i`、`R_o`）完美恢复标准 KaTeX。
  - 真实 DeepSeek `电流并联负反馈和电压并联负反馈`（`deepseek-flash` + `High`）：实时思考计时（`深度思考中 · 31.4s` → `已深度思考 54.0s`），首次直连命中 **DeepSeek Search API `text_to_image`**（`rerankScore: 3`，含 CSDN 博客来源，6 张 `.webp` 本地缓存），界面渲染双真实电路图 + 图注 + `来源：CatalyzeX ↗` / `randomelectronicdreams.com ↗` + 灯箱放大预览。
  - 设置页「回答自动配图」面板、剪贴板 `Ctrl+V` 粘贴第 13 题原图预览均实机确认。


---

## 九、V1.3.0 迭代开发日志（2026-12-31）

### 1. 迭代需求（来自 V1.2.0 验收反馈）
1. Built-in 标准电路元件库（电压源、电流源、电阻、电容、电感、受控源、有源器件、逻辑门等），由前端高质量矢量绘制定型供 DeepSeek 声明式直接调用。
2. 在输入框 `+` 上传菜单扩展支持的文档类型并明确列出格式。
3. 增加通用标准图元库（系统/控制框图、常用符号/图例表、数电真值表）与软件内预览弹窗。
4. 彻底排查并修复依然存在的数学公式乱码（如用户截图中的 `[ R_{i2}=R_6\parallel R_7\parallel r_{be} ]`、`[ \boxed{ A_u=\frac{u_o}{u_i}... } ]`）。
5. 增加关闭页面后最小化到系统托盘在后台运行的设置选项。

### 2. 核心实现与根因修复
- **数学公式乱码 4 层根治**：
  1. `streamingCompiler.ts`：`parseSafeLiteral()` 检测到字符串含 `\` 时跳过 `JSON.parse()` 快路径，直接交由保留 LaTeX 转义的递归下降 `parseString()` 处理，杜绝 `\frac`/`\beta`/`\text`/`\neq`/`\right` 变为 `\x0c`/`\x08`/`\x09`/`\x0d` 控制字符。
  2. `RichBlocks.tsx`：`normalizeLatex()` 在 `.trim()` **之前**执行控制字符逆向恢复（单测实测发现先 `.trim()` 会裁掉 `\x0crac` 开头的 `\x0c`！），随后再剥离定界符与折叠误双转义命令。
  3. `RichBlocks.tsx`：重写 `normalizeDisplayMath()` 为整文字符扫描状态机，解决此前按行 `split` 无法匹配跨行 `\[...\]` / `\(...\)` 的核心问题；支持夹杂中文的 `$$...$$` 与裸 `\begin{cases/align/...}`，并加入严格防误伤的裸方括号 `[ ... ]` 兜底转换（跳过代码块、行内反引号、Markdown 链接 `[x](y)` 与 `[1]` 引用）。
  4. 全组件统一启用 `{ strict: false, throwOnError: false }` 并新增 `<InlineMathText>` 接入 `DataTable`、`ComparePanel`、`Callout`、`Timeline`、`QuizCard` 及 `FormulaBlock.note`。
- **标准电路库（44 类）与通用标准库（12 类框图原语 + 6 套符号预设 + 真值表）**：
  - 统一注册中心 `src/shared/ui-engine/symbolCatalog.ts`。
  - 矢量引擎 `src/renderer/src/components/catalog/symbols/circuitSymbols.tsx`：二端元件按 `atan2` 旋转居中、电源与电表字符始终正立、三端 BJT/MOS/JFET 与运放/变压器/逻辑门严格对齐整数/半格网格，按 Z-Order 分层绘制，`IEC/IEEE` 一键切换。
  - 新增 `BlockDiagram.tsx`（Dagre 自动布局 + `feedback` 底部/右侧正交避让 + 虚线 `groups`）、`SymbolTable.tsx`、`TruthTable.tsx` 及左侧栏「图元」浏览弹窗 `SymbolLibraryModal.tsx`。
- **扩展文档解析 (`attachmentService.ts`)**：
  - 引入 `xlsx`、`jszip`、`word-extractor`（补齐 `src/main/types/word-extractor.d.ts`），新增 `.xlsx/.xls/.xlsm/.ods`、`.pptx`（含演讲者备注）、`.odt/.odp`、`.doc`、`.epub`、`.rtf`、`.ipynb` 及大量文本/LaTeX/代码/HDL/SPICE 网表后缀；`.bmp` 经 `nativeImage` 转 PNG。
- **系统托盘后台运行 (`src/main/index.ts`)**：
  - 启用 `requestSingleInstanceLock()` 与 `second-instance` 唤醒；`electron-builder.yml` 增加 `asarUnpack` 释放物理图标路径；支持托盘左/双击显示、右键菜单、首次隐藏气泡提示，并在 `before-quit` / `updater:install` 时正确置位 `isQuitting = true`。

### 3. 测试与构建验证
- 新增 `tests/v13Features.test.ts`（17 条用例），测试首跑发现 `normalizeLatex` 先 `.trim()` 吞掉 `\x0c` 的 bug，立即修复后重跑：双端 `typecheck` 0 报错，全量 **8 个测试套件、59/59 条用例全部通过**。


---

## 十、V1.4.0 迭代开发日志（2026-12-31）

### 1. 迭代需求（来自 V1.3.0 验收反馈）
1. 关闭窗口 `×` 时弹出选择框（最小化到系统托盘 / 直接退出程序），并支持勾选「记住我的选择」。
2. 生成的电路图及文字偏小、空白留白太多，优化整体比例并支持放大浏览。
3. 多个支路的接地端被分别单独接地，改为连贯的公共参考地总线，让电路图更符合教科书审美。

### 2. 核心实现与关键决策
- **三态关闭行为 (`closeBehavior: 'ask' | 'tray' | 'exit'`)**：保留 `closeToTray` 兼容老数据，在 `store.ts` 读写两处自动同步并平滑迁移；`main/index.ts` 新增 `hideToTray()`、`app:confirm-close-action` 与托盘右键「关闭窗口行为」单选子菜单；新增深浅主题自适应 `<CloseConfirmModal>`（支持 `Esc`/`Enter`）。
- **共地总线自动合并 (`normalizeCircuitGroundBus`)**：按 `(rowY, label)` 分簇，遇 `transformer` 或同底行水平元件自动断簇保隔离；同簇 ≥ 2 个接地合并为 1 条水平总线 + T 形实心 `node` + 1 个居中 `ground`（优先对齐距中点最近的支路）。
- **紧凑自适应布局与大图浏览 (`computeCircuitLayout`)**：抛弃未使用的 `cols`/`rows` 死白，对多列空白间隔自适应压缩（级间大空隙 `68~90px`、竖直二端元件跨度 `86~116px`）；全部三端/多端器件引脚改用 `toPx()` 动态对齐；统一抬升标签字号至 `15px`/`15.5px`、线宽至 `2.0/2.15/2.4`，并新增全屏矢量灯箱（`适应 / 100% / 125% / 150%`）。

---

## 十一、V1.6.0 迭代开发日志（2026-12-31）

### 1. 迭代需求（来自 V1.4.0 验收反馈）
1. 模型思考/生成时，左侧边栏要有加载提示。
2. 左侧栏对话标题改由模型总结返回，避免出现多个「解决这道题」或截断的长提问。
3. 设置页提供可调的页面缩放（并支持快捷键）。
4. `<Callout>` / 正文中的裸角标与并联写法（如 `r_ce`、`R_o = R_8 // r_ce`、`R_o = R_8`）需要正确显示。

### 2. 核心实现与关键决策
- **侧边栏实时加载与状态徽标 (`App.tsx`)**：依据对应对话中 assistant 消息的 `status`（`streaming`/`retrying`/`repairing`）与 `content` 是否为空，切换 `Loader2` 旋转图标与 `思考中` / `生成中` / `重试中` / `修复中` 状态标签；标题总结中显示 `总结中`。
- **AI 标题总结 (`client.ts`, `index.ts`, `preload/index.ts`, `App.tsx`)**：
  - 使用 `deepseek-flash`、`stream: false`、`max_tokens: 48`、`temperature: 0.3`、`thinking: { type: 'disabled' }`；若 HTTP 400 则自动省略 `thinking` 重试一次。
  - 发送前剔除 `<SvgView>`/`<HtmlView>` 原始标签并限长（用户 300 字、回答 1200 字）；通过 `sanitizeGeneratedTitle()` 清洗前缀、引号、书名号与句末标点（先联合剥离末尾标点与引号/书名号，修复 `《...》。` 残余右书名号问题），拒绝泛化词并限长 24 字。
  - 引入 `titleSource: 'seed' | 'ai' | 'user'` 保护手动命名不被覆盖，并通过 `summarizingInFlightRef` 防重入；悬停提供 `Sparkles` 按钮手动重总结旧会话。
- **页面缩放 (`store.ts`, `index.ts`, `SettingsModal.tsx`, `App.tsx`)**：`clampPageZoom()` 限幅 `75%–150%`、步长 `5%`；主进程 `applyPageZoom()` 在 `ready-to-show`、`did-finish-load` 与 `store:save-settings` 时调用 `webContents.setZoomFactor()`；渲染端监听 `Ctrl + =/+/-/0`。
- **裸角标/并联符号/科学计数法自动升格 (`RichBlocks.tsx`)**：新增 `promoteBareMathScripts()`，先占位保护行内反引号、Markdown 链接目标与 URL，再按「等式/并联链 → 独立工程下标（排除常见编程词）→ 科学计数/上标」顺序升格并占位防重复包裹；同时接入 `normalizeDisplayMath()` 与 `<InlineMathText>`（含提前放行含 `_` / `^` 的快速路径）。

### 3. 测试与构建验证
- 新增 `tests/v16Features.test.ts`（8 条用例），双端 `typecheck` 0 报错，全量 **10 个测试套件、76/76 条用例全部通过**，生产构建成功。

---

## 十二、V1.7.0 迭代开发日志（2026-12-31）

### 1. 迭代来源
1. 参考 `wzc520pyfm/open-intelligent-ui`（`DESIGN.md` 令牌 + `checkMarkup` 静态检查修复环）、`thesysdev/generative-ui-bench`（5 维可靠性评分）、OpenAI Intelligent UI 架构与中文深度拆解，进一步对齐 ChatGPT Intelligent UI 并针对 DeepSeek 优化。
2. 优化软件启动与连接模型/回复启动速度，让首字更轻更快。
3. 修复回答生成界面中曲线穿过文字造成的遮挡（截图 `上升沿对比` 中橙色曲线压住 `τ = 180.0 ns → 63.2%`）。
4. 按 `/frontend-pro-stack` 规范，使用 `radix-ui`、`motion`、`cmdk` 升级非聊天面板按键与全局命令面板。

### 2. 核心实现与关键决策
- **统一设计令牌与语义校验评分 (`DESIGN.md`, `designTokens.ts`, `evaluator.ts`)**：提炼浅/深色令牌注入沙箱 iframe；静态检查 `stateKey`、流程图/框图边端点、`Quiz.answerIndex`、`WaveformChart.xDomain` 与下标 `<tspan x="...">`，并与 1 轮自修复环联动；在诊断面板展示 `可靠性评分 XX/100` 与 `首字延迟`。
- **启动/连接/流式提速**：
  - `store.ts` 增加内存缓存，避免重复同步读盘；`main/index.ts` 先建窗后按需初始化 Sentry，并在 250ms 后异步预热 DeepSeek `HEAD /models` 连接。
  - 新增 `极速 (off)` 思考档位（`thinking: { type: 'disabled' }`，HTTP 400 自动回退去掉 `thinking`）。
  - 主进程增加 **28ms SSE 合并批处理**（首 token 0ms 直发），渲染层流式增量期间跳过写盘，并空闲预热 QuickJS Worker。
  - `MessageTurn` 拆出独立 `LiveDurationText` 叶节点，`RenderedCompiledDoc` 套 `React.memo`，杜绝 100ms 定时器反复重绘整棵组件树；提示词精简约 35%。
- **沙箱防遮挡 (`SandboxView.tsx`, `WaveformChart.tsx`)**：实现 `data-orig-x/y` 幂等锚点、4 轮文字防撞、曲线点采样与候选偏移避让、`paint-order: stroke fill` 背景光晕与 `MutationObserver` 动态重排；`WaveformChart` 改用 `useId()` 唯一 `clipPath` 并支持 `annotations` 不透明胶囊标注。
- **非聊天区控件重塑 (`ChromeControls.tsx`, `CommandPalette.tsx`, `App.tsx`)**：按需安装 `radix-ui`、`motion`、`cmdk`；落地 `Ctrl+K` 全局命令面板、弹簧 `layoutId` 分段胶囊、微光泽 `新建对话 (Ctrl+N)`、快捷键 Tooltip 与 Radix `DropdownMenu` 上传菜单。
- **测试与验证**：新增 `tests/v17Features.test.ts`（10 条用例），双端 `typecheck` 0 报错，全量 **11 个测试套件、86/86 条用例全部通过**。

---

## 十三、V1.9.0 迭代开发日志（2027-01-01）

### 1. 迭代需求（来自 V1.8 验收反馈）
1. 修复电路图/SVG 沙箱内符号角标不能正确显示（如 `u_gs≈uᵢ`、`gₘu_gs`、`i_b`、`r_be`、`βi_b`、`u_o`、`R₁||R₂||R₃`、`R₆||R₇`）。
2. 美化回答末尾刺眼的深蓝色 `<Callout tone="info">` 提示卡片，对齐 ChatGPT 中性柔和质感。
3. 参考 GitHub 开源液态玻璃项目与 Apple iOS 26 HIG，将全软件按键与导航控件升级为液态玻璃风格。
4. 同步发布新版本（`v1.9.0`）至 GitHub 仓库与 Releases。

### 2. 核心实现与关键决策
- **SVG 沙箱与电路图角标全量修复 (`SandboxView.tsx`, `circuitSymbols.tsx`)**：
  - 根因定位：用户截图为 `<SvgView>` 卡片而非 `<CircuitDiagram>`；原先仅运行 `sanitizeSvgSubscriptMarkup()` 剔除错误 `x`，未把裸 ASCII 下标/上标与 `||` 转为 `<tspan dy>` 与 `∥`。
  - 静态阶段导出 `promoteSvgBareScripts(rawCode)`，单遍正则同时处理下标、上标、LaTeX 希腊命令与并联符 `||`，保留既有 `<tspan dy=...>` 并排除 `a_id`/`x_pos`/`view_state` 等代码标识符；动态阶段在沙箱内嵌脚本增加幂等 `upgradeSvgTextScripts(svg)`（先于 `resolveSvgTextCollisions(svg)` 执行），避免 `MutationObserver` 循环。
  - `renderCircuitLabel()` 拆离希腊系数前缀（`βi_b` 保持 `β` 正体、`i` 斜体、`b` 下标）并将撇号 `'` 留在基线下标之外（`R_L'`）。
- **ChatGPT 风格中性 `<Callout>` 与公告栏 (`RichBlocks.tsx`, `UpdateModal.tsx`)**：改用 `border-black/[0.08] bg-[#F7F8FA] dark:border-white/[0.09] dark:bg-[#28292D]` + `24×24` 圆形图标胶囊 + 主前景色正文。
- **iOS 26 Liquid Glass 设计系统 (`main.css`, `ChromeControls.tsx`, `App.tsx`, `MessageTurn.tsx`, `CommandPalette.tsx`, `SettingsModal.tsx`, `UpdateModal.tsx`, `CloseConfirmModal.tsx`, `FeedbackModal.tsx`, `DESIGN.md`)**：
  - 将全部 `.ios-glass-*` 类包裹于 `@layer components`（防止覆盖 Tailwind v4 的 `fixed` 定位工具类），使用 `backdrop-filter: blur(20px) saturate(185%)`、masked `::before` 镜面高光边与统一弹簧 `{ stiffness: 460, damping: 32, mass: 0.85 }`。
  - 升级全软件弹窗、顶栏、侧栏 Dock、下拉菜单、命令面板与消息工具栏按键，并完整保留 V1.8 所有可访问名称与功能。

### 3. 测试与构建验证
- 新增 `tests/v19Features.test.ts`（8 条用例），双端 `typecheck` 0 报错，全量 **13 个测试套件、101/101 条用例全部通过**，`electron-vite build` 一次构建成功。
