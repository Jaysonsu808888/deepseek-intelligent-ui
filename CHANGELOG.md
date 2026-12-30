# Changelog

All notable changes to **Deepseek Intelligent UI** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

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
