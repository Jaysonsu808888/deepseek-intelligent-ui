# Changelog

All notable changes to **Deepseek Intelligent UI** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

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
