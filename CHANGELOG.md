# Changelog

All notable changes to **Deepseek Intelligent UI** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [1.9.0] - 2027-01-01 (V1.9)

### Fixed
- **SVG 沙箱与电路图角标正确渲染**：
  - 在 `SandboxView.tsx` 新增并导出 `promoteSvgBareScripts(rawCode)`，将 DeepSeek 在 `<SvgView>` / `<HtmlView>` 内输出的裸工程下标、上标、LaTeX 希腊符号与并联符（如 `u_gs≈uᵢ`、`gₘu_gs`、`i_b`、`r_be`、`βi_b`、`u_o`、`R₁||R₂||R₃`、`R₆||R₇`、`R_L'`、`V_{CC}`、`10^-3`）自动升格为不带 `x` 偏移的 `<tspan dy>` 内联上下标与 `∥`，同时保留已有 `<tspan dy=...>` 并跳过 `view_state` / `a_id` / `x_pos` 等代码标识符。
  - 沙箱内嵌脚本新增幂等 `upgradeSvgTextScripts(svg)`（在 `resolveSvgTextCollisions(svg)` 之前执行），动态脚本生成的 `<text>` 也能实时修复且不会触发 `MutationObserver` 循环。
  - 精修 `circuitSymbols.tsx` 中的 `renderCircuitLabel()`：为 `βi_b` 这类希腊系数 + 拉丁变量保持 `β` 正体、`i` 斜体、`b` 下标，并将 `R_L'` 的撇号 `'` 留在基线下标之外；同步转换 `||` 为 `∥`。

### Changed
- **ChatGPT 风格中性 `<Callout>` 与更新公告栏**：
  - 重构 `RichBlocks.tsx` 中的 `<Callout tone="info">`：移除刺眼的深海蓝底、蓝框与全蓝正文（`#1A2436` / `#1E3A8A` / `#93C5FD`），改用浅色 `#F7F8FA` / 深色 `#28292D` 中性卡片、`1px` 微边框、`24×24` 圆形图标胶囊与高对比主前景色正文，并同步柔和化 `warn` 与 `neutral` 样式。
  - `UpdateModal.tsx` 顶部公告栏同步切换为相同中性卡片风格。
- **苹果 iOS 26 液态玻璃（Liquid Glass）按键与界面体系**：
  - 在 `main.css` 新增浅/深色 `--glass-*` 语义令牌与 `@layer components` 玻璃原语（`.ios-glass-surface`、`.ios-glass-header`、`.ios-glass-dock`、`.ios-glass-track`、`.ios-glass-lens`、`.ios-glass-lens-accent`、`.ios-glass-btn`、`.ios-glass-btn-primary`、`.ios-glass-icon-btn`、`.ios-glass-active-row`），采用 `backdrop-filter: blur(20px) saturate(185%)`、masked `::before` 顶部镜面高光边、多层内高光与环境投影、全圆角胶囊与统一弹簧参数 `{ stiffness: 460, damping: 32, mass: 0.85 }`。
  - `ChromeControls.tsx` 新增 `LiquidGlassButton` 并升级 `AppTooltip`、`ChromeIconButton`、`ShimmerNewChatButton`、`SpringSegmentedControl` 与 `CommandTriggerButton`。
  - 全面应用至 `App.tsx`（毛玻璃顶栏、液态玻璃侧栏底栏 Dock、当前会话玻璃高亮、圆形 `+` 与发送/停止按钮、毛玻璃下拉菜单）、`MessageTurn.tsx`（视图切换器、导出/重置/复制全文/重新生成）、`CommandPalette.tsx`、`SettingsModal.tsx`、`UpdateModal.tsx`、`CloseConfirmModal.tsx`、`FeedbackModal.tsx` 与 `SandboxView.tsx` 画布切换按钮，并同步更新 `DESIGN.md`。

### Tested
- 新增 `tests/v19Features.test.ts`（8 条用例，覆盖截图 1 全部角标与幂等性、代码变量零误伤、`upgradeSvgTextScripts` 与 `new Function()` 沙箱脚本校验、`renderCircuitLabel('βi_b')` / `"R_L'"`、中性 `<Callout>` / `UpdateModal` 公告栏以及 `LiquidGlassButton` / `ShimmerNewChatButton` / `SpringSegmentedControl`），双端 `typecheck` 0 报错，全量 **13 个测试套件、101 条用例** 全部通过。

## [1.8.0] - 2027-01-01 (V1.8)

### Added
- **中国大陆可用多节点自动更新体系（零成本开箱即用 + SHA-512 防篡改校验）**：
  - 正式绑定公开仓库 `Jaysonsu808888/deepseek-intelligent-ui` 与独立 `updates` 分支元数据。
  - 新增 `src/shared/chinaDistribution.ts` 与 `src/main/updater/updateSources.ts`：默认通过 **jsDelivr 多节点 CDN**（`fastly` / `cdn` / `gcore`）+ 国内代理回退拉取 `config.json` 与 `manifest.json`，并在启动前对每个候选镜像节点的 `latest.yml`/`beta.yml` 执行 **严格 SHA-512 匹配校验**，自动按最快延迟优选节点并在下载失败时无缝切换下一个候选源。
  - 新增 `updateSourceMode`（`中国大陆自动优选` / `仅自定义更新源` / `GitHub 直连`）、`updateFeedUrl`（预留国内 OSS/COS/CDN）与设置页 **「测速体检」** 面板。
  - 智能识别 Portable 便携版：不再触发无效自动覆盖，直接展示 **「国内加速手动下载通道」**（NSIS / Portable 镜像加速直链 + 镜像发布页）。
  - 支持远程 `updates/config.json` 热更新中转地址、镜像列表与顶部公告，后续升级自有域名/国内云无需重新打包客户端。
- **用户反馈系统全面升级（离线可用 + 进度追踪）**：
  - 窗口截图在 PNG 超过阈值时自动压缩为 JPEG，适配中国大陆网络上传。
  - 新增「附带最近运行日志（已自动脱敏）」可选项。
  - 新增 **「我的记录」** 标签页：持久化本地反馈记录与中转工单编号，支持一键刷新处理状态与开发者回复。
  - 无中转网关或网络受限时提供三轨兜底：**一键导出脱敏反馈包 (`.json`，可直接导入 `Deepseek UI Admin`)**、**一键复制脱敏内容** 与 **国内镜像站 (`kkgithub.com` / `bgithub.xyz`) 预填 Issue 链接**。
- **双平台中国大陆一体化中转网关模板**：
  - 升级 `relay/cloudflare-worker`（新增 `/api/health`、`POST /api/feedback` 截图归档 `feedback-assets` 分支、`GET /api/feedback/:number` 状态追踪与 `/updates/*` 流式代理，并补充绑定自定义域名避开 `*.workers.dev` 阻断说明）。
  - 新增零依赖 `relay/china-node-gateway`（Node.js >= 20 / Docker），方便直接部署至国内服务器或云函数。
- **GitHub Actions 自动同步**：`.github/workflows/release.yml` 在打包发布后自动生成并推送 `updates/<channel>/manifest.json` + `latest.yml`/`beta.yml` 并刷新 jsDelivr 缓存。

### Tested
- 新增 `tests/v18UpdateFeedback.test.ts`，覆盖 SemVer 对比、CDN 多源回退、SHA-512 篡改拦截、镜像链接生成、日志脱敏预览、多中转失败切换及新 UI 交互。

## [1.7.0] - 2026-12-31

### Added
- **统一设计系统（`DESIGN.md` + `designTokens.ts`）与语义校验评分（`evaluator.ts`）**：
  - 吸收 `wzc520pyfm/open-intelligent-ui`、`thesysdev/generative-ui-bench` 与 OpenAI Intelligent UI 架构实践：建立 `DESIGN.md` 单一设计规范源，自动生成注入沙箱 `<HtmlView>` / `<SvgView>` 的语义 CSS 变量与 `.iui-card` / `.iui-badge` / `.iui-grid` / `.iui-metric` 样式类。
  - 新增静态语义校验 `checkCompiledSemantics()`（检测未声明的 `stateKey`、悬空的 `Flowchart`/`BlockDiagram` 边端点、越界 `Quiz.answerIndex`、非法对数 `xDomain` 与下标 `<tspan x="...">`）并接入 1 轮自修复环；新增 5 维可靠性评分 `evaluateCompiledDocument()`，在每条回答的「诊断」标签展示 `可靠性评分 XX/100`、`首字延迟` 与 5 项检查状态。
  - 流式未闭合原生组件标签时渲染渐进式脉冲骨架（`streaming-skeleton`），不再干等整块完成。
- **启动与模型连接/回复提速优化**：
  - 顶部思考强度新增 **「极速」（`off`）** 档位（发送 `thinking: { type: 'disabled' }` 且不传 `reasoning_effort`，遇 HTTP 400 自动省略 `thinking` 重试一次），实现首字秒出。
  - 主进程新增 `store.ts` 内存缓存消除重复同步读盘、`createWindow()` 优先建窗并延迟初始化 Sentry、启动后 250ms 异步 `HEAD /models` 预热 DNS+TCP+TLS（新增 `deepseek:warmup` IPC）。
  - 主进程实现 **28ms SSE 合并批处理**（首 token 0ms 直发，不增 TTFT）；渲染层流式增量期间跳过磁盘写入（仅 `done`/`error`/`aborted`/`model` 落盘），并空闲预热 QuickJS WASM Worker。
  - 将 `MessageTurn` 流式计时拆分为独立叶组件 `LiveDurationText` 并以 `React.memo` 包裹 `RenderedCompiledDoc`，彻底消除每 100ms 重绘整篇组件树的开销。
  - 精简压缩系统提示词（体积下降约 35%），降低首字预填充耗时并提升 DeepSeek Context Cache 命中率。
- **基于 `/frontend-pro-stack` 的非聊天区按键与命令面板升级**：
  - 按需引入 `radix-ui`、`motion`（`motion/react`）与 `cmdk`（零多余依赖），在 `<MotionConfig reducedMotion="user">` 与 `<Tooltip.Provider>` 下重塑非聊天区交互：
  - 新增全局 **`Ctrl+K` 命令面板**（`CommandPalette`），支持中英文/拼音模糊搜索常用操作、模型/思考强度切换、浅深主题、页面缩放与历史对话跳转。
  - 顶栏升级为共享 `layoutId` 弹簧切换胶囊（`SpringSegmentedControl`）与 `命令 Ctrl K` 按钮；侧栏升级为微光泽 `新建对话 (Ctrl+N)`、统一按压反馈 `ChromeIconButton`（`Ctrl+B` 折叠）、底栏状态点与更新小红点、Radix Tooltip 快捷键提示；输入框 `+` 上传菜单升级为 Radix `DropdownMenu`（支持键盘方向键与 `Esc`）。

### Fixed
- **彻底修复回答生成界面曲线/文字遮挡**：
  - 升级 `SandboxView.tsx` 碰撞引擎：增加 `data-orig-x`/`data-orig-y` 幂等锚点（反复拖动不漂移）、4 轮文字防撞、**曲线/折线采样点与浮动文字避让**（自动挑选无遮挡候选偏移位置）、浮动文字背景光晕（`paint-order: stroke fill; stroke: var(--bg); stroke-width: 4.5px`）及带防重入锁的 `MutationObserver` 动态重排，并改用 `<InlineMathText>` 渲染沙箱卡片标题中的 `R_pu / C_bus` 角标。
  - 修复 `WaveformChart.tsx` 硬编码 `id="wf-clip"` 导致同页多图相互裁切的 bug（改为 `useId()` 唯一 ID），并新增 `annotations` 数据点标注（圆点 + 短引线 + 不透明圆角胶囊）。

### Tested
- 新增 `tests/v17Features.test.ts`（10 条用例，覆盖设计令牌与沙箱曲线防遮挡脚本语法校验、4 套演示场景 ≥90 评分与语义报错检测、流式骨架、`极速` 模式与 TTFT、预热与内存缓存、唯一 `clipPath`、`CommandPalette` 与 `SpringSegmentedControl`），全量 **11 个测试套件、86 条用例** 全部通过。

## [1.6.0] - 2026-12-31

### Added
- **侧边栏实时加载与状态提示**：模型处于思考、生成、重试或自修复阶段时，左侧栏对应对话项的图标替换为旋转蓝色 `Loader2`，并实时显示状态徽标（`思考中` / `生成中` / `重试中` / `修复中`）；AI 总结标题期间显示 `总结中` 徽标。
- **AI 自动总结对话标题**：
  - 主进程新增 `generateConversationTitle()` 与 `deepseek:summarize-title` IPC，首轮回答完成后自动调用 `deepseek-flash`（`stream: false`、`max_tokens: 48`、`temperature: 0.3`、`thinking: { type: 'disabled' }`，遇 HTTP 400 自动回退去掉 `thinking` 重试一次）生成 6–14 字简洁中文标题。
  - 自动剔除 `<SvgView>` / `<HtmlView>` 原始代码并截断长文；清洗引号、书名号、前缀与句末标点，拦截「解决这道题」「分析这张图」等泛化标题。
  - 新增 `titleSource: 'seed' | 'ai' | 'user'` 字段，永不覆盖用户手动重命名的标题；侧边栏非演示历史项悬停新增 `✨` 按钮（「AI 重新总结标题」），支持随时重新总结旧会话标题。
- **可调页面缩放（`pageZoom`）**：
  - 「设置 → 外观主题」下方新增「页面缩放」控制区：支持百分比读数、`−` / `+` 微调、滑块（`75%–150%`，步长 `5%`）、`重置` 及 5 档快捷预设（`85%` / `100%` / `110%` / `125%` / `140%`），通过主进程 `webContents.setZoomFactor()` 即时生效并持久化。
  - 支持全局快捷键 `Ctrl + =` / `Ctrl + +`（放大 5%）、`Ctrl + -`（缩小 5%）、`Ctrl + 0`（重置 100%），并弹出 Toast 提示。

### Fixed
- **裸工程角标、并联符号与科学计数法正确渲染**：
  - 在 `RichBlocks.tsx` 新增 `promoteBareMathScripts()`，自动识别纯文本中的裸工程角标（如 `r_ce`、`R_L'`、`V_CC`、`g_m`）、并联等式链（如 `R_o = R_8 // r_ce`、`R_8 || R_L` 转为 `\parallel`）及科学计数/上标（`10^4`、`10^{-3}`、`10^-6`、`s^2`），并同时接入 `normalizeDisplayMath()` 与 `<InlineMathText>`（覆盖 `<Callout>`、`<FormulaBlock note>`、`<DataTable>`、`<ComparePanel>`、`<Timeline>`、`<QuizCard>` 等全部组件）。
  - 严格保护 URL、Markdown 链接目标、行内反引号代码、围栏代码块与常见 `snake_case` 编程标识符（如 `view_state`、`api_key`、`close_to_tray`、`a_id`、`x_pos`、`foo_bar_baz`）。
  - 同步在系统提示词中提醒模型在 `<Callout>`、`<FormulaBlock note>` 与表格内同样使用标准 `$...$` 格式。

### Tested
- 新增 `tests/v16Features.test.ts`（8 条用例，覆盖截图 1 原文 `<Callout>` 渲染、并联链与科学计数法、代码标识符零误伤、标题清洗与 HTTP 400 重试、`clampPageZoom` 与设置页缩放交互），全量 **10 个测试套件、76 条用例全部通过**，双端 `typecheck` 0 报错。

## [1.4.0] - 2026-12-31

### Added
- **关闭窗口选择弹窗与「记住我的选择」**：
  - 将原单一托盘开关升级为三态 `closeBehavior: 'ask' | 'tray' | 'exit'`（默认 `'ask'`，自动兼容迁移老版 `closeToTray` 设置）。
  - 点击右上角 `×` 时弹出深浅主题自适应的 `<CloseConfirmModal>`，可选「最小化到系统托盘」或「直接退出程序」，底部提供「记住我的选择」勾选框（支持 `Esc` 取消、`Enter` 确认）。
  - 「设置 → 窗口与后台」升级为三段式选择器（`每次询问` / `最小化到托盘` / `直接退出`）；托盘右键菜单升级为「关闭窗口行为」单选子菜单，双向实时同步。
- **电路图全屏矢量放大灯箱**：`<CircuitDiagram>` 头部新增「放大」按钮，弹出全屏矢量灯箱，支持 `适应` / `100%` / `125%` / `150%` 无损缩放与 `Esc` 关闭。

### Changed
- **电路图自动合并共地总线（`mergeGrounds` 默认 `true`）**：
  - `normalizeCircuitGroundBus()` 自动识别同一参考行上多个零散 `ground`，合并为一条连贯水平公共地总线 + T 形交点圆点 + 1 个居中接地符号；智能保留 `transformer` 电气隔离、避开底行水平元件且不合并不同名地（如 `AGND` / `DGND`）。
- **电路图紧凑比例缩放与字号全面放大**：
  - `computeCircuitLayout()` 按实际使用坐标裁掉冗余 `cols`/`rows` 留白，并自适应压缩独立支路/放大级之间的空白多列间隙（如 2–3 列大空隙压至 `68~90px`）。
  - 全部三端/多端有源器件与逻辑门引脚改用 `toPx()` 动态对齐；放大标签字号（元件 `15px`、端口 `15.5px`、电源轨与节点 `14px`）及线宽/本体尺寸（电阻 `54×20`、电源圆 `r=21`、菱形受控源 `dR=25`、接地 `±16/±10/±4.5`），超宽图保留最小可读宽度并支持横向滚动。
  - 同步在系统提示词中引导模型优先画底部公共地总线并保持紧凑网格排布。

### Tested
- 新增 `tests/v14Features.test.ts`（9 条用例，覆盖三态关闭设置与弹窗、截图 2 的 6 支路共地合并、变压器/水平元件/异名地隔离、稀疏 13×6 布局压缩与灯箱缩放），全量 **9 个测试套件、68 条用例全部通过**，双端 `typecheck` 0 报错。

## [1.3.0] - 2026-12-31

### Added
- **内置 44 类标准电路元件矢量库（`<CircuitDiagram>`）**：
  - 统一注册于 `src/shared/ui-engine/symbolCatalog.ts` 与高标准矢量绘制库 `src/renderer/src/components/catalog/symbols/circuitSymbols.tsx`，涵盖无源元件（电阻/电位器/可变电阻/无极性电容/电解电容/电感/熔断器）、独立与受控源（通用电压源/直流电池/交流源/电流源/菱形 VCVS·VCCS·CCVS·CCCS）、二极管与开关（整流/稳压/LED/肖特基/开关）、三端与多端有源器件（NPN/PNP/NMOS/PMOS/NJFET/PJFET/运放/变压器）、6 类数字逻辑门（AND/OR/NOT/NAND/NOR/XOR）以及电源轨/地/端子/节点/多点折线导线/电表/箭头/分区框。
  - 支持 `IEC / 国标矩形` 与 `IEEE / 美标锯齿` 电阻样式一键切换，三端器件与逻辑门严格对齐整数/半格网格，按 Z-Order 分层遮盖底线，内联 `renderCircuitLabel()` 渲染上下标与希腊字母不重置 `x`。
- **内置通用标准图元与符号库**：
  - `<BlockDiagram>`：基于 Dagre 的系统/控制/嵌入式架构框图组件，内置 12 类原语（`block`/`sum`/`gain`/`branch`/`io`/`database`/`cloud`/`mcu`/`sensor`/`actuator`/`mux`/`group`），支持 `feedback: true` 自动底部/右侧回环避让与虚线分组框。
  - `<SymbolTable>`：6 套即用符号速查与图例预设（`circuit`、`feedback`、`greek`、`math`、`logic`、`units`），直接复用真实矢量元件图标与 KaTeX。
  - `<TruthTable>`：数字逻辑真值表/状态表组件，双线分隔输入与输出列，自动渲染 `1/H`、`0/L`、`X/Z/↑/↓` 状态徽标与布尔表达式。
  - 应用内「图元库」浏览弹窗（左侧栏底部入口）：支持按分类预览全部 44 类电路元件（含 `IEC/IEEE` 实时切换）、12 类框图原语及 6 套符号预设。
- **扩展上传文档类型与三分类 `+` 菜单**：
  - 新增纯 JS/Node 本地解析：`xlsx`/`xls`/`xlsm`/`ods`（`xlsx` 转 Markdown 表格）、`pptx`（`jszip` 逐页提取正文与演讲者备注）、`odt`/`odp`（OpenDocument）、`doc`（`word-extractor`）、`epub`（`jszip` 按 OPF spine 顺序解析）、`rtf`（跳过头部表并解码 Unicode）、`ipynb`（Jupyter Notebook 单元与输出），并扩充 `.tex`/`.bib`/`.m`/`.ino`/`.asm`/`.rs`/`.go`/`.java`/`.cs`/`.vue`/`.svg`/`.net`/`.xdc`/`.qsf` 等代码与网表后缀，图片补充 `.bmp`（经 Electron `nativeImage` 自动转 PNG）。
  - 输入框 `+` 菜单升级为三分类带格式说明副标题（「上传图片」「上传文档」「上传代码与数据」），拖拽提示同步更新。
- **关闭窗口托盘化后台运行**：
  - 新增 `closeToTray` 设置项（默认关闭），「设置 → 窗口与后台」提供开关，即时生效。
  - 主进程接入单实例锁（`second-instance` 唤醒隐藏窗口）、`asarUnpack` 物理路径托盘图标、点击/双击恢复窗口、右键菜单（显示主窗口 / 新建对话 / 关闭时最小化到托盘 / 退出），以及首次隐藏时的系统气泡提示；正常退出与自动更新安装时自动放行。

### Fixed
- **彻底根治数学公式乱码（4 层根因修复）**：
  1. `parseSafeLiteral()` 遇到含 `\` 的字面量时跳过 `JSON.parse` 快路径，避免 `\frac`/`\beta`/`\text`/`\neq`/`\right` 被静默解析成 `\x0c`/`\x08`/`\x09`/`\x0d` 控制字符。
  2. `normalizeLatex()` 在 `.trim()` **之前**恢复历史遗留控制字符（避免开头的 `\x0c` 被 `.trim()` 裁掉）并折叠误双转义命令。
  3. 重写 `normalizeDisplayMath()` 为整文扫描状态机（不再按行切分），支持单行与跨多行 `\[...\]` / `\(...\)`、夹在中文行内的 `$$...$$`、裸顶层 `\begin{cases/align/equation/...}` 环境，并安全兜底裸方括号公式（如 `[ \boxed{ ... } ]` / `[ R_{i2}=...\parallel... ]`），同时保护 Markdown 链接、引用、代码块与 GFM 表格列。
  4. 为 `rehype-katex` 与全部 `katex.renderToString()` 启用 `{ strict: false, throwOnError: false }`，新增 `<InlineMathText>` 接入 `DataTable`、`ComparePanel`、`Callout`、`Timeline`、`QuizCard` 与 `FormulaBlock.note`。
- 修复 `rendererHost.tsx` 中 `<Stack>` / `<Grid>` 递归渲染遗漏传递 `isStreaming`、`oriQuestion`、`imageSearchEnabled` 的问题。

### Tested
- 新增 `tests/v13Features.test.ts`（17 条用例），全量 **8 个测试套件、59 条用例全部通过**，双端 `typecheck` 0 报错。

## [1.2.0] - 2026-12-30

### Added
- **回答自动配图（`<SearchImage>`）**：
  - 遵循「模型永不编造 URL」原则：模型仅输出 `query` / `caption` / `alt` 搜图意图，真实图片由主进程后端检索回填。
  - **双源降级链**：优先使用 DeepSeek Search API（`POST /v1/tools/search`，`type: "text_to_image"`，复用现有 Key），失败或无图时自动降级 Serper（Google Images，可选 DPAPI 加密 Key）；过滤 `<400px` 小图、`.svg`/`.ico` 及头像图标，对中文技术与教材站（CSDN、知乎、电子发烧友等）加权排序。
  - **本地缩略图缓存与安全协议**：通过 `app-cache://image/<hash>.<ext>` 自定义特权协议读取 `userData/image-cache/` 中的 6 天缓存缩略图（绝不把 Base64 写入 `state.json`），支持多级回退（本地缓存 → 代理缩略图 → `no-referrer` 原图 → 下一候选 → 仅显示来源链接卡 → 干净收起，永不留破图）。
  - **灯箱与设置项**：白底画布（带 `原底 / 白底` 微切换）确保黑线电路图在深色模式下清晰，底部标注图注与 `来源：站点名 ↗`，点击放大灯箱（`Esc` 关闭）；设置页新增「回答自动配图」开关、搜图源切换、Serper Key 加密输入框与「清理配图缓存」按钮。
- **实时与持久化思考计时**：模型思考时在状态胶囊与折叠栏实时显示 `正在深度思考 · X.Xs`，进入正文/结束后固定为 `已深度思考 X.Xs · 查看思考过程`；重启时自动将异常中断的 `streaming`/`retrying` 状态收口为 `aborted`，避免死读秒。

### Fixed
- **深色模式全面提亮与 SVG 幂等适配**：
  - 深色语义变量升级为 `--ink-primary: #f3f4f6`、`--ink-secondary: #b8bdc6`、`--border-hairline: #3a3a3a`、`--border-strong: #525252`；数据表格与对比摘要正文改用主文字高对比色；移除 `index.html` 硬编码浅色 `<body>` 类。
  - `SandboxView.tsx` 改用感知亮度解析（支持 `#rgb`/`#rrggbb`/`rgb()`/命名色）覆盖 `<svg>` 继承 `fill="#111827"` 与内联样式；修复模板字符串正则转义 bug（`parseRgb` 中 `\(`/`\s`/`\d`）并新增 `data-dark-adapted="1"` 幂等锁，避免多轮 `fitAndReport` 反复反转矩形底色。
- **数学公式渲染修复**：
  - 修复 `streamingCompiler.ts` 中 `parseJsxAttributes` 与 `parseSafeLiteral` 吞掉 LaTeX 单反斜杠的根因（`\dot` / `\frac` / `\beta` / `\parallel` / `\quad` / `\text` / `\left` / `\right` 等全部完整保留）。
  - 新增 `normalizeLatex()` 剥离多余外层定界符并折叠误双转义命令；升级 `normalizeDisplayMath()` 兼容 `\[...\]`、`\(...\)`、未单独换行的多行 `$$`，并自动将 GFM 表格行内 `$...$` 中的原始 `|` 转义为 `\vert `，防止拆裂表格列。
- **SVG/HTML 截断检测与骨架占位**：
  - 流式未闭合 `<SvgView>`/`<HtmlView>` 时显示加载骨架，不再反复重载半截 iframe；结束后若缺失 `</svg>` 或结束标签则标为阻断错误触发自动修复，并在渲染侧通过 `repairIncompleteSvgMarkup()` 安全收尾及移除固定 `width`/`height` 属性防裁切。
  - 移除此前误设的 `max_tokens: 8192`（恢复 DeepSeek 思考模式官方默认 **64K** / `max` 档 **128K** 输出预算），消除复杂多模态题目思考阶段耗尽额度返回空正文或截断 SVG 的问题。

### Tested
- 新增 `tests/v12Features.test.ts`（15 条用例，含内联沙箱脚本 `new Function()` 语法校验与 `data-dark-adapted` 幂等断言），全量 **7 个测试套件、42 条用例全部通过**，双端 `typecheck` 0 报错。

## [1.1.0] - 2026-12-30

### Added
- **侧边栏对话自定义重命名**：鼠标悬停对话项显示「重命名」铅笔图标，也支持双击标题直接进入行内编辑（`Enter` / 失焦保存，`Esc` 取消，自动持久化到本地）。
- **图片与文档上传入口**：输入框左侧新增圆形 `+` 菜单（「上传图片」「上传文档」），同时支持 `Ctrl+V` 粘贴剪贴板图片与窗口拖拽上传。
  - **图片多模态**：支持 `PNG / JPG / WebP / GIF`（≤ 15 MB），通过 Base64 `image_url` 发送；当顶部选中纯文本模型 `deepseek-v4-pro` 且附带图片时，自动路由至多模态模型 `deepseek-flash` 并显示提示徽章/Toast。
  - **本地文档解析**：纯 JS 方案解析 `PDF`（`unpdf`）、`DOCX`（`mammoth`）以及常见文本/代码文件（`.txt/.md/.csv/.json/.py/.c/.ts/.cir/.v` 等，单文件文本上限 30,000 字符并标注截断提示）。
  - **用户消息附件预览**：气泡上方展示可点击放大预览的图片缩略图与文档信息芯片（页数 / 体积 / 截断状态）。
- **ChatGPT 风格深色模式**：设置页新增「外观主题」三档即时切换（`浅色` / `深色` / `跟随系统`），采用 `#212121` 主画布、`#171717` 侧边栏、`#2F2F2F` 气泡与输入框、`#ECECEC` 正文配色，并同步切换 Windows 系统标题栏（`nativeTheme.themeSource`）；全部原生组件与 KaTeX 公式卡语义变量化，每个 `HtmlView` / `SvgView` 沙箱头部新增独立 `浅底 / 深底` 画布切换按钮。
- **回答生成完毕提示栏**：每条已完成回答底部显示轻量提示（`✓ 回答已生成完毕 · 耗时 X.Xs`，离线演示显示 `离线演示已就绪`），右侧附「复制全文」与「重新生成」快捷操作。
- **三层 DeepSeek 电路/SVG 防错位优化**：
  1. 新增声明式网格组件 `<CircuitDiagram>`（内置电阻、电容、电感、运放、电压/电流源、节点、端口、接地与导线原语，模型无需手写像素坐标，下标采用标准内联 `<tspan dy="3.5">` 无 `x` 重置，并对相同 `label`/`value` 自动去重）。
  2. `SandboxView.tsx` 新增 `sanitizeSvgSubscriptMarkup()` 剔除下标 `<tspan>` 上的异常 `x` 属性，并在运行时通过 `getBBox()` 自动检测并水平/垂直推开重叠 `<text>` 标签；同时增强深色模式下的 SVG 次要灰字提亮映射（`#4b5563/#6b7280/#555/#666` → `#a3a3a3`）。
  3. 系统提示词优先引导模型使用 `<CircuitDiagram>`，并禁止用两个独立 `<text>` 或 `<tspan x="...">` 拼装上下标。

### Removed
- 移除输入框底部冗余说明行（原「白底黑字声明式 UI + QuickJS WASM 本地沙箱 · 拖动滑杆零 API 调用」与右下角版本号行），界面更清爽。

### Tested
- 新增 `tests/v11Features.test.ts`（10 条单测），全量 **6 个测试套件、27 条用例全部通过**，双端 `typecheck` 零报错。

## [1.0.0] - 2026-12-29

### Added
- **Windows 原生桌面壳（Electron + electron-vite + React 19 + Tailwind CSS v4）**：极简白底黑字 ChatGPT 式聊天体验，支持可折叠多会话侧边栏、流式思考过程折叠区（`reasoning_content`）、DeepSeek 账号 CNY 余额实时查询。
- **四层交互 UI 引擎（MDX-DIL v1）**：
  - 流式增量解析器：未闭合标签自动闭合、安全字面量解析（无 `eval`）、Zod Schema 严格校验、自动剔除声明式像素坐标属性并记录诊断日志。
  - DeepSeek 稳定性闭环：空响应自动重试（最多 2 次退避）、校验失败自动触发 1 轮自修复、失败优雅降级为纯文字 Markdown 并明确标注。
  - QuickJS WASM 离线沙箱 Worker：单文件内联 WASM，50ms 中断保护与 16MB 内存限制，零 DOM/网络权限，拖动滑杆零 API 调用。
  - 状态防回弹与回环：`dirtyKeys` 保护流式更新不重置用户滑杆，追问自动附带 `view_state` 快照。
- **双轨渲染组件目录**：
  - 原生组件轨：`Flowchart`（`@dagrejs/dagre` 自动拓扑布局与零重叠保证）、`WaveformChart`（线性/对数坐标与实时采样）、`ComparePanel`、`DataTable`、`Timeline`、`Slider`、`Toggle`、`SegmentedControl`、`MetricGrid`、`FormulaBlock`（KaTeX）、`Callout`、`Tabs`、`Quiz`。
  - 逃生舱轨：`HtmlView` / `SvgView`（`sandbox="allow-scripts"` iframe、严格禁外网 CSP、白底黑字共享样式、`ResizeObserver` 自适应高度与 `postMessage` 双向联动）。
- **开箱分享体验**：首页 4 类学科一键示例卡、无 Key 离线演示模式（内置 4 个完整交互样板）、回答右上角「交互 / 源码 / 诊断」切换、一键导出卡片 PNG 截图。
- **安全与真 App 运营能力**：
  - Windows `safeStorage` (DPAPI) 加密存储 API Key，全链路脱敏工具 `scrubSecrets`。
  - 软件内预览式意见反馈（附窗口截图、默认不含聊天原文、绝不含 Key），配套 `relay/cloudflare-worker/` GitHub Issues 安全转发服务与降级链接。
  - `electron-updater` + GitHub Releases 自动更新（NSIS 安装版 + `stable`/`beta` 双通道 + 手动下载回退）。
  - `@sentry/electron` 主/渲染双端脱敏崩溃上报（默认关闭，尊重用户隐私开关）。
- **Windows 双形态打包与文档**：同时构建 NSIS 安装版（支持自动更新）与 Portable 便携版，附 GitHub Actions Release 工作流、`docs/USER_GUIDE.md`、`docs/DEV_LOG.md` 与 `README.md`。
