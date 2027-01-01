# Deepseek Intelligent UI — DESIGN.md (V1.7.0)

> 单一设计真理源：对标 ChatGPT Intelligent UI 的克制、中性、高可读工程美学，供主界面与沙箱 `HtmlView` / `SvgView` 共同遵守。

## 一、语义色彩令牌（Light / Dark）

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#ffffff` | `#212121` | 主画布与卡片底色 |
| `--surface` | `#fafafa` | `#2a2a2a` | 标题栏、公式卡、表头与次级容器 |
| `--sidebar` | `#f9f9f9` | `#171717` | 左侧导航栏底色 |
| `--bubble` | `#f4f4f4` | `#2f2f2f` | 用户气泡与输入框底色 |
| `--fg` | `#111827` | `#f3f4f6` | 主正文、标题与高对比图标 |
| `--muted` | `#6b7280` | `#b8bdc6` | 次要说明、轴刻度与元数据 |
| `--border` | `#e5e7eb` | `#3a3a3a` | 常规发丝分割线（1px） |
| `--border-strong` | `#d1d5db` | `#525252` | 输入框、坐标轴与悬停强调边框 |
| `--accent` | `#111827` | `#f3f4f6` | 选中态胶囊与主操作按钮底色 |
| `--accent-fg` | `#ffffff` | `#111827` | 主操作按钮前景文字 |
| `--blue` | `#2563eb` | `#60a5fa` | 曲线对比色、思考态微标与来源链接 |
| `--amber` | `#d97706` | `#fbbf24` | 警告提醒与第二曲线强调色 |
| `--emerald` | `#059669` | `#34d399` | 完成状态与连通指示灯 |

## 二、排版与字号层级

- **字体栈**：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`
- **等宽字体**：`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **字号约束**：
  - 卡片标题：`13px`，`font-weight: 600`
  - 正文：`14.5px`，行高 `1.72`
  - 控件与表格：`12.5px–13px`
  - 数值指标与轴刻度：强制开启 `font-variant-numeric: tabular-nums`

## 三、间距、圆角与阴影

- **圆角**：小标签/按钮 `8px` (`--radius-sm`)、卡片/弹窗 `12px` (`--radius-md`)、主输入区/启动卡 `16px–24px` (`--radius-lg`)
- **边框哲学**：优先 1px `--border` 发丝线划分层级，避免厚重阴影与多余色块嵌套。
- **非聊天区控件规范（`/frontend-pro-stack`）**：
  - 弹窗、菜单、提示气泡优先使用 **Radix UI Primitives**（无障碍焦点陷阱、`Esc` 关闭、键盘方向键）。
  - 全局命令面板使用 **cmdk**（`Ctrl+K`），聚合高频操作、模型/思考切换、主题缩放与历史检索。
  - 状态切换与按键按压反馈统一使用 **Motion (`motion/react`)**（弹簧 `stiffness: 520, damping: 36`，遵循 `<MotionConfig reducedMotion="user">`）。

## 四、图表与 SVG 防遮挡铁律

1. 图例一律放在坐标轴外部或卡片顶栏，禁止压在曲线轨迹上。
2. 标注点优先使用 `<WaveformChart annotations={[...]} />`（圆点 + 短引线 + 不透明圆角徽标）；自定义 SVG 浮动标签必须添加背景光晕（`paint-order: stroke fill; stroke: var(--bg); stroke-width: 4.5px;`）并与曲线采样点保持最小间距。
3. 同一页内禁止硬编码重复的 SVG `<clipPath id>`，避免多个图表相互裁切。
4. 沙箱 `<HtmlView>` / `<SvgView>` 优先复用 `.iui-card`、`.iui-badge`、`.iui-grid`、`.iui-metric`、`.iui-btn` 与语义 CSS 变量，自动兼容浅/深色主题。

## 五、V1.9 苹果 iOS 26 液态玻璃按键与中性提示卡片规范

### 5.1 液态玻璃按钮系统（Liquid Glass）
- **核心材质**：`backdrop-filter: blur(20px) saturate(185%)`、多层半透明高光底色、通过 `mask-composite: exclude` 绘制的 1px 顶部镜面高光边（`::before`）、内高光 + 柔和环境投影，以及同心全圆角胶囊（`rounded-full`）。
- **浅/深色语义令牌**：统一定义在 `src/renderer/src/assets/main.css`（`--glass-bg`、`--glass-surface-bg`、`--glass-dock-bg`、`--glass-track-bg`、`--glass-lens-bg`、`--glass-primary-bg`、`--glass-specular`、`--glass-shadow` 等），深色模式严格对齐 ChatGPT `#212121` / `#171717` 灰黑基底。
- **核心组件与物理手感**：
  - 复用类：`.ios-glass-surface`、`.ios-glass-header`、`.ios-glass-dock`、`.ios-glass-track`、`.ios-glass-lens`、`.ios-glass-lens-accent`、`.ios-glass-btn`、`.ios-glass-btn-primary`、`.ios-glass-icon-btn`、`.ios-glass-active-row`（包裹于 `@layer components` 以兼容 Tailwind v4 定位工具类）。
  - 通用原语：`LiquidGlassButton`（`default` / `primary` / `subtle` / `danger`）、`ChromeIconButton`、`ShimmerNewChatButton`、`SpringSegmentedControl`、`CommandTriggerButton`。
  - 统一弹簧参数：`{ type: 'spring', stiffness: 460, damping: 32, mass: 0.85 }`，遵循 `<MotionConfig reducedMotion="user">`。

### 5.2 ChatGPT 风格中性提示卡（`<Callout>` & 更新公告）
- 摒弃高饱和深蓝底与全蓝正文；`info` 提示统一采用浅色 `#F7F8FA` / 深色 `#28292D` 中性卡片、`1px` 微边框与 `24×24` 圆形图标胶囊，标题与正文均使用主前景色（`--ink-primary`），确保长段公式与工程角标清晰可读。
