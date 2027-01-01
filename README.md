# Deepseek Intelligent UI (V1.9)

> 一款对标 ChatGPT Intelligent UI 的 **Windows 原生桌面软件**：填入 DeepSeek API Key 即可开箱使用。回答不再是大段纯文字，而是根据问题现场生成的**自适应浅色 / 深色极简交互界面**（流程图、声明式电路图、**真实参考自动配图**、双电路对比、参数滑杆、实时波形、对比表、独立公式与随堂自测）。

![Deepseek Intelligent UI 首页](./docs/assets/00-home.png)

---

## 一、核心亮点

- **形态自适应（拒绝万物皆滑杆）**
  - **流程 / 设计步骤 / 判断逻辑** → 自动拓扑流程图（Dagre 布局 + 菱形判断分支 + 白底 `是`/`否` 标签胶囊）
  - **参数影响 / 滤波 / 频响** → 滑杆 + 实时读数卡 + 对数/线性波形曲线（QuickJS 本地 60fps 计算，零 API 调用）
  - **双拓扑 / 方案对比** → 并排电路图（SVG/HTML 沙箱）+ 滑杆 + 实时读数 + 对比表
  - **纯概念 / 公式推导** → 精简 Markdown + 居中卡片化 KaTeX 公式，不硬凑滑杆
- **四层双轨架构**：MDX-DIL v1 声明式输出 → 流式增量编译器（自动闭合、Zod Schema 校验、禁传像素坐标、1 轮自动修复、降级兜底）→ 白底黑字原生组件目录 + 沙箱 `HtmlView`/`SvgView` 逃生舱 → QuickJS WASM 离线沙箱与 `view_state` 追问回环。
- **V1.9（v1.9.0）SVG 角标修复、ChatGPT 中性提示卡与 iOS 26 液态玻璃按键体系**
  - **SVG 与电路图角标全量修复**：`SandboxView` 新增 `promoteSvgBareScripts()` 与运行时幂等 `upgradeSvgTextScripts(svg)`，自动升格 `<SvgView>` / `<HtmlView>` 中的 `u_gs`、`gₘu_gs`、`i_b`、`r_be`、`βi_b`、`u_o`、`R₁||R₂||R₃`、`R_L'`、`10^-3` 等裸写法为内联 `<tspan dy>` 与 `∥`；`renderCircuitLabel()` 保持 `βi_b` 系数正体、撇号 `'` 留在基线下标之外。
  - **ChatGPT 风格中性 `<Callout>` 与公告栏**：重构 `info` 提示卡与更新公告为浅色 `#F7F8FA` / 深色 `#28292D` 中性卡片 + `24×24` 圆形图标胶囊 + 高对比主前景色正文，彻底告别刺眼深蓝底块。
  - **苹果 iOS 26 液态玻璃（Liquid Glass）UI**：参考 GitHub 开源液态玻璃设计与 iOS 26 HIG，引入 `backdrop-filter` 磨砂折射、masked 镜面高光边、`rounded-full` 同心胶囊与统一弹性弹簧，升级顶栏、侧栏 Dock、下拉菜单、命令面板、弹窗按钮与消息操作栏；完整规范见 [DESIGN.md](./DESIGN.md)。
- **V1.8（v1.8.0）中国大陆可用更新、反馈闭环与开发者管理台对接**
  - **多节点自动更新 + SHA-512 防篡改**：绑定 `Jaysonsu808888/deepseek-intelligent-ui`，默认走 `fastly/cdn/gcore.jsdelivr.net` 拉取 `updates` 分支清单，多国内代理镜像测速优选与失败自动切换，内置严格 SHA-512 校验；智能识别 Portable 便携版并提供「国内加速手动下载通道」。
  - **反馈双轨闭环**：截图自动压缩 JPEG、可选脱敏运行日志、新增「我的记录」追踪工单状态与开发者回复；支持多中转网关与 `updates/config.json` 热更新，无网关时一键导出 `.json` 反馈包（直连 `Deepseek UI Admin` 管理台）、复制脱敏内容或打开国内镜像 Issue。
  - **设置页测速体检 & 双平台中转网关**：新增更新加速策略、`自定义更新源` 与实时「测速体检」面板；提供升级版 Cloudflare Worker（需绑自定义域名）与零依赖 Node/Docker 国内网关 `relay/china-node-gateway`。
- **V1.7.0 架构精进、极速启动、防遮挡与 `/frontend-pro-stack` 控件升级**
  - **统一设计系统与 5 维可靠度评分**：建立 [DESIGN.md](./DESIGN.md) 与 `designTokens.ts` 注入沙箱语义变量；新增 `evaluator.ts` 静态语义检查（并入 1 轮自修复环）与 5 维 `可靠性评分 XX/100` 诊断面板；流式未闭合标签显示渐进骨架。
  - **启动与回复提速**：新增 **「极速」** 无思考档位（首字秒出）、`store.ts` 内存缓存、DNS/TLS 连接预热、28ms SSE 合并批处理（首 token 0ms 直发）、QuickJS 空闲预热、计时叶节点隔离与精简系统提示词（降低约 35% 体积）。
  - **曲线/文字防遮挡升级**：`SandboxView` 升级为曲线采样避让 + 背景光晕（`paint-order: stroke fill`）+ `MutationObserver` 动态重排 + 标题角标渲染；`WaveformChart` 修复唯一 `clipPath` 并新增 `annotations` 不透明胶囊标注。
  - **非聊天区控件重塑（`radix-ui` / `motion` / `cmdk`）**：新增 `Ctrl+K` 全局命令面板、弹簧胶囊模型/思考切换器、微光泽 `新建对话 (Ctrl+N)`、快捷键 Tooltip 与 Radix `DropdownMenu` 上传菜单。
- **V1.6.0 侧边栏加载状态、AI 标题总结、页面缩放与裸角标渲染**
  - **侧边栏思考/生成状态指示**：对应对话在思考、生成、重试、修复阶段显示旋转 `Loader2` 与状态徽标（`思考中` / `生成中` / `重试中` / `修复中`）；标题总结时显示 `总结中`。
  - **AI 自动与手动总结标题**：首轮回答完成后自动调用 `deepseek-flash` 生成 6–14 字简洁标题（拒绝「解决这道题」等泛化词、永不覆盖手动改名），侧栏悬停新增 `✨` 按钮可随时重新总结旧对话。
  - **页面缩放设置与快捷键**：设置页新增 `75%–150%` 缩放滑块与快捷预设（`85%` / `100%` / `110%` / `125%` / `140%`），同步支持 `Ctrl + +` / `Ctrl + -` / `Ctrl + 0`。
  - **裸工程角标与并联符号自动渲染**：`<Callout>`、表格、提示卡与正文中的 `r_ce`、`R_o = R_8 // r_ce`、`10^-6` 等裸写法自动升格为 KaTeX 下标、并联符 `∥` 与上标，同时零误伤代码块、URL 与编程变量名。
- **V1.4.0 关闭选择弹窗、电路图比例精修与自动共地总线**
  - **关闭窗口行为可选 + 记住选择**：点击右上角 `×` 可选择「最小化到系统托盘」或「直接退出程序」并勾选「记住我的选择」；「设置 → 窗口与后台」与托盘右键菜单同步提供 `每次询问 / 最小化到托盘 / 直接退出`。
  - **电路图大比例清晰排版与矢量灯箱**：剔除冗余空白 `cols`/`rows`、自适应压缩级间空列、放大元件与字号（`15px` / `15.5px`），卡片头部新增「放大」灯箱（`适应 / 100% / 125% / 150%`）。
  - **自动合并共地总线**：同底行多个零散接地自动合并为一条连贯水平公共参考地总线 + T 形节点 + 1 个居中 `⏚`（自动避开变压器隔离、底行水平元件与异名地 `AGND`/`DGND`）。
- **V1.3.0 标准图元库、文档扩展、公式根治与托盘常驻**
  - **44 类标准电路元件矢量库（`<CircuitDiagram>`）**：覆盖无源元件、独立与受控源（含菱形 `vcvs/vccs/ccvs/cccs`）、二极管/开关、BJT/MOSFET/JFET、运放、变压器、6 类逻辑门及电源轨/仪表/分区框，支持 `IEC / 国标` 与 `IEEE / 美标` 一键切换。
  - **通用标准库 & 图元浏览器**：新增 `<BlockDiagram>`（12 类系统/控制框图原语 + 自动反馈回环 + 分组框）、`<SymbolTable>`（6 套速查预设）与 `<TruthTable>`（数电真值表），侧栏底部新增 **「图元」** 弹窗一键预览。
  - **扩展支持文档类型**：新增 `.xlsx/.xls/.xlsm/.ods`、`.pptx/.odp`、`.doc/.odt`、`.epub`、`.rtf`、`.ipynb`、`.tex`/`.m`/`.svg`/多种代码与网表以及 `.bmp` 图片（自动转 PNG），`+` 菜单清晰列出三分类格式。
  - **彻底根治数学公式乱码**：4 层修复（跳过含反斜杠的 `JSON.parse` 快路径、`.trim()` 前恢复历史控制字符、整文扫描支持跨行 `\[...\]` / `\(...\)` 与裸 `[ ... ]` 公式兜底、全组件接入 `<InlineMathText>` 与 `strict: false`）。
  - **关闭窗口托盘化后台运行**：设置页新增「关闭窗口时最小化到系统托盘」，支持单实例唤醒、托盘右键菜单与首次气泡提示。
- **V1.2.0 自动配图与可靠性升级**
  - **回答自动配图（`<SearchImage>`）**：模型仅输出搜图意图（永不编造 URL），后端走 **DeepSeek Search API (`text_to_image`) → Serper 降级链**，6 天本地 `app-cache://` 缩略图缓存、白底电路图画布、灯箱放大、`来源：站点名 ↗` 署名与零破图回退。
  - **思考计时显示**：流式阶段实时显示 `正在深度思考 · X.Xs`，完成后固定显示 `已深度思考 X.Xs · 查看思考过程`。
  - **深色模式高对比度与 SVG 幂等适配**：提亮文字与表格正文，亮度解析算法自动转换 `<svg fill="#111827">` 并以 `data-dark-adapted` 保证幂等。
  - **公式与 SVG 完整性修复**：修复 JSX 属性吞反斜杠导致的 KaTeX 失效、兼容 `\[...\]`/`\(...\)` 与表格 `$|H|$`、流式骨架防半截 SVG，恢复 DeepSeek 思考模式官方默认 64K 输出预算。
- **V1.1.0 体验与可靠性升级**
  - **ChatGPT 风格深色模式**：设置页支持 `浅色` / `深色` / `跟随系统` 三档即时切换并同步系统标题栏，每个沙箱卡片支持独立 `深底 / 浅底` 切换。
  - **图片与文档上传**：输入框 `+` 菜单、`Ctrl+V` 粘贴图片、拖拽上传；支持 `PNG/JPG/WebP/GIF` 多模态（`deepseek-v4-pro` 自动路由至 `deepseek-flash`）以及 `PDF`（`unpdf`）、`DOCX`（`mammoth`）、常见文本/代码本地解析。
  - **侧边栏对话自定义重命名**：悬停铅笔图标或双击标题行内修改，持久化保存。
  - **回答结束提示栏 & 清爽输入区**：底部显示 `✓ 回答已生成完毕 · 耗时`、`复制全文`、`重新生成`，并移除输入框底部冗余提示行。
  - **三层电路/SVG 防错位优化**：新增原生声明式 `<CircuitDiagram>` + `sanitizeSvgSubscriptMarkup()` + 运行时 `getBBox()` 文字碰撞推开。
- **开箱分享体验**：内置 4 个学科示例卡、**无 Key 离线演示模式**（没 Key 也能直接试玩 4 类交互界面）、回答右上角「交互 / 源码 / 诊断」切换、一键导出高清 PNG 截图。
- **安全与真 App 运营能力**：
  - API Key 仅通过 Windows DPAPI（`safeStorage`）加密存于本机，不上传、不写日志、不上报。
  - 软件内预览式意见反馈（截图 + 版本/系统信息，默认不含聊天原文、绝不含 Key），配套 Cloudflare Worker 安全中转（GitHub Token 不进安装包）。
  - `electron-updater` + GitHub Releases 自动更新（NSIS 安装版，`stable`/`beta` 双通道，失败可手动下载）。
  - `@sentry/electron` 主/渲染双端脱敏崩溃上报（默认关闭，尊重用户隐私开关）。

---

## 二、真机实测效果（真实 DeepSeek `deepseek-flash` + `High`）

| 1. 流程图（设计步骤与判断分支） | 2. 双电路对比（SVG 自动防裁切 + 滑杆 + 对比表） |
| --- | --- |
| ![负反馈放大电路设计流程](./docs/assets/01-flowchart.png) | ![电压并联与电流并联负反馈双电路](./docs/assets/02-dual-circuits.png) |
| **8.0s 零报错直出**：Dagre 自动布局、无多余滑杆 | **双 `<SvgView>` 沙箱零裁切** + QuickJS 读数 + 自测题 |

| 3. 波形与滑杆（RC 低通波特幅值图） | 4. 纯概念推导（独立居中公式，零多余滑杆） |
| --- | --- |
| ![RC 低通滤波幅频响应](./docs/assets/03-rc-lowpass.png) | ![深度负反馈条件概念推导](./docs/assets/04-concept-formula.png) |
| **7.8s 零报错直出**：`fc=1591.5 Hz`，追问自动回环 `view_state` | **零滑杆硬凑**：独立卡片化 KaTeX 公式与数值示例 |

| 5. V1.1.0 ChatGPT 深色模式 + 双电路沙箱 | 6. V1.1.0 声明式 `<CircuitDiagram>`（零错位） |
| --- | --- |
| ![ChatGPT 深色模式与双电路对比](./docs/assets/05-dark-mode.png) | ![一阶 RC 低通滤波器声明式电路图](./docs/assets/06-circuit-diagram.png) |
| **`#212121 / #171717` 灰黑配色** + 每卡独立 `浅底/深底` 切换 | **5.5s 零报错直出**：`v_i` / `v_o` 标准内联下标，`R` / `C` 清晰无重叠 |

| 7. V1.2.0 自动配图（`<SearchImage>` + 来源署名） | 8. V1.2.0 公式修复与深色高对比（第 13 题） |
| --- | --- |
| ![自动配图与来源署名](./docs/assets/07-auto-image-dark.png) | ![第 13 题三张公式卡修复效果](./docs/assets/08-problem13-formula-fix.png) |
| **DeepSeek Search API 直出**：本地 `app-cache://` 缓存 + 灯箱预览 | **零反斜杠吞没**：`\dot A_u` / `\frac` / `\parallel` 完整还原 |

| 9. V1.9.0 iOS 26 液态玻璃 + 中性提示卡 | 10. V1.9.0 SVG 沙箱电路符号角标修复 |
| --- | --- |
| ![iOS 26 液态玻璃按键与 ChatGPT 风格提示卡](./docs/assets/19-v19-liquid-glass-ui.png) | ![SVG 沙箱交流小信号等效电路角标修复](./docs/assets/20-v19-svg-subscripts-callout.png) |
| **全圆角磨砂折射玻璃胶囊** + 中性 `#28292D` `关键点` 卡片 | **`u_gs` / `gₘu_gs` / `i_b` / `r_be` / `βi_b` / `u_o` 与 `∥` 清晰无重叠** |

---

## 三、下载与安装（Windows x64）

前往 Releases 页面下载（或从本地 `release/` 目录获取）：

| 版本 | 安装包文件名 | 说明 |
| --- | --- | --- |
| **NSIS 安装版（推荐）** | `Deepseek-Intelligent-UI-Setup-1.9.0.exe` | 支持桌面/开始菜单快捷方式，**支持国内自动优选检查与更新** |
| **Portable 便携版** | `Deepseek-Intelligent-UI-Portable-1.9.0.exe` | 免安装双击即用（提供国内加速手动下载入口） |

### 首次运行遇到 Windows SmartScreen 提示怎么办？

V1.9 为个人开源构建，暂未购买 OV/EV 代码签名证书，首次双击可能会弹出「Windows 已保护你的电脑」：
1. 点击弹窗中的 **「更多信息」**；
2. 点击右下角 **「仍要运行」** 即可正常安装或启动。

---

## 四、快速上手（3 步开始）

1. 在 [DeepSeek 开放平台](https://platform.deepseek.com/) 创建 API Key（`sk-...`）。
2. 打开 **Deepseek Intelligent UI** → 左下角 **「设置」** → 粘贴 Key → 点击 **「保存 Key」** 与 **「测试连接并查余额」**。
3. 直接提问，或点击首页 4 张学科示例卡开始体验。

> 暂时没有 API Key？点击首页 **「无 Key 离线试玩」** 或任意卡片底部的 **「查看离线演示」**，即可零成本体验全部 4 类交互界面。更多操作与 FAQ 见 [使用手册 `docs/USER_GUIDE.md`](./docs/USER_GUIDE.md)。

---

## 五、四层双轨架构

```mermaid
flowchart TB
    subgraph Main["Electron Main Process"]
        Key["safeStorage 密钥库\n(Windows DPAPI)"]
        DS["DeepSeek API 客户端\n(SSE / reasoning_content / 重试 / 余额)"]
        Ops["autoUpdater / Feedback Relay / Sentry 脱敏"]
    end

    subgraph Renderer["Electron Renderer (React 19 + Tailwind v4)"]
        Compiler["Layer 2: 流式编译器 & 校验器\n(自动闭合 / Zod / 禁像素坐标 / 1轮自修复)"]
        State["Layer 4: 本地状态管理\n(dirtyKeys 防回弹 / view_state 回环)"]
        QJS["QuickJS WASM Worker 沙箱\n(单文件内联 / 50ms 中断 / 16MB 限制)"]
        Native["Layer 3: 原生声明式组件轨\n(Flowchart / Waveform / Compare / Table / Quiz / KaTeX)"]
        Escape["逃生舱轨: Sandboxed iframe\n(HtmlView / SvgView / getBBox 防裁切 / postMessage)"]
    end

    DS -- "SSE" --> Compiler --> State
    State <--> QJS
    State --> Native
    State <--> Escape
    State -- "view_state 快照" --> DS
    DS --- Key
    Ops --- Main
```

---

## 六、本地开发与维护者发布配置

```bash
# 1. 安装依赖（pnpm v12 已在 pnpm-workspace.yaml 配置构建脚本白名单）
pnpm install

# 2. 启动开发预览
pnpm dev

# 3. 类型检查 / 单元测试 / 生产构建
pnpm run typecheck
pnpm run test
pnpm run build

# 4. 打包 Windows NSIS + Portable 双安装包（输出至 release/）
pnpm run dist:win
```

### 发布到 GitHub 与开启运营能力（维护者）

1. 将 [electron-builder.yml](./electron-builder.yml)、[package.json](./package.json) 与 [src/shared/appConfig.ts](./src/shared/appConfig.ts) 中的 `YOUR_GITHUB_OWNER` 替换为你的 GitHub 用户名/组织名（或在 GitHub Actions Variables 中配置 `VITE_GH_OWNER` / `VITE_GH_REPO`）。
2. 如需开启无账号直提 GitHub Issues 的意见反馈：按 [relay/cloudflare-worker/README.md](./relay/cloudflare-worker/README.md) 部署免费 Cloudflare Worker，并在仓库 Variables 中填入 `VITE_FEEDBACK_RELAY_URL`（留空时自动降级为预填 Issue 跳转/导出本地反馈包）。
3. 如需开启脱敏崩溃上报：在仓库 Variables 中填入 `VITE_SENTRY_DSN`（默认关闭，且严格遵守软件内隐私开关）。
4. 推送语义化 Tag（如 `v1.0.0` 或 `v1.1.0-beta.1`）即可由 [.github/workflows/release.yml](./.github/workflows/release.yml) 自动构建并发布 Windows 双安装包及 `latest.yml` / `beta.yml`。

---

## 七、相关文档

- [用户使用手册 (`docs/USER_GUIDE.md`)](./docs/USER_GUIDE.md)
- [V1.0.0 ~ V1.2.0 开发日志 (`docs/DEV_LOG.md`)](./docs/DEV_LOG.md)
- [变更记录 (`CHANGELOG.md`)](./CHANGELOG.md)
- [反馈中转服务部署指南 (`relay/cloudflare-worker/README.md`)](./relay/cloudflare-worker/README.md)

---

## 八、致谢与开源协议

本项目基于 **MIT License** 开源（见 [LICENSE](./LICENSE)）。架构设计与交互思路参考并致谢以下公开资料与开源项目：

- OpenAI: *How we built Intelligent UI in ChatGPT*
- Thesys / [thesysdev/open-intelligent-ui](https://github.com/thesysdev/open-intelligent-ui)（MIT License）
- [XiaoDuoYa/openblocks-ui](https://github.com/XiaoDuoYa/openblocks-ui)（QuickJS 沙箱与共享状态思路）
- [Disdjj/intelligent-ui-demo](https://github.com/Disdjj/intelligent-ui-demo)（流式 DSL 编译与 `view_state` 回环思路）
- `yunyv/dsh-intelligent-ui` 与 `@ruofeng_x`（四层声明式契约与双轨渲染分析）
