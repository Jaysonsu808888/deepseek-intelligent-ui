export interface DesignTokenSet {
  bg: string
  surface: string
  sidebar: string
  bubble: string
  fg: string
  muted: string
  border: string
  borderStrong: string
  accent: string
  accentFg: string
  accentSoft: string
  blue: string
  amber: string
  emerald: string
  grid: string
  radiusSm: string
  radiusMd: string
  radiusLg: string
  shadowSm: string
}

export const DESIGN_TOKENS: Record<'light' | 'dark', DesignTokenSet> = {
  light: {
    bg: '#ffffff',
    surface: '#fafafa',
    sidebar: '#f9f9f9',
    bubble: '#f4f4f4',
    fg: '#111827',
    muted: '#6b7280',
    border: '#e5e7eb',
    borderStrong: '#d1d5db',
    accent: '#111827',
    accentFg: '#ffffff',
    accentSoft: '#f3f4f6',
    blue: '#2563eb',
    amber: '#d97706',
    emerald: '#059669',
    grid: '#f3f4f6',
    radiusSm: '8px',
    radiusMd: '12px',
    radiusLg: '16px',
    shadowSm: '0 1px 2px rgba(0, 0, 0, 0.05)'
  },
  dark: {
    bg: '#212121',
    surface: '#2a2a2a',
    sidebar: '#171717',
    bubble: '#2f2f2f',
    fg: '#f3f4f6',
    muted: '#b8bdc6',
    border: '#3a3a3a',
    borderStrong: '#525252',
    accent: '#f3f4f6',
    accentFg: '#111827',
    accentSoft: '#2f2f2f',
    blue: '#60a5fa',
    amber: '#fbbf24',
    emerald: '#34d399',
    grid: '#2f2f2f',
    radiusSm: '8px',
    radiusMd: '12px',
    radiusLg: '16px',
    shadowSm: '0 1px 3px rgba(0, 0, 0, 0.32)'
  }
}

/**
 * Generates unified CSS variables and subtle ChatGPT-style helper classes
 * injected into every sandboxed `<HtmlView>` / `<SvgView>` iframe.
 */
export function buildSandboxDesignCss(darkCanvas: boolean): string {
  const t = darkCanvas ? DESIGN_TOKENS.dark : DESIGN_TOKENS.light
  return `:root {
  --bg: ${t.bg};
  --surface: ${t.surface};
  --card: ${t.surface};
  --fg: ${t.fg};
  --muted: ${t.muted};
  --border: ${t.border};
  --border-strong: ${t.borderStrong};
  --accent: ${t.accent};
  --accent-fg: ${t.accentFg};
  --accent-soft: ${t.accentSoft};
  --blue: ${t.blue};
  --amber: ${t.amber};
  --emerald: ${t.emerald};
  --radius-sm: ${t.radiusSm};
  --radius-md: ${t.radiusMd};
  --radius-lg: ${t.radiusLg};
  --shadow-sm: ${t.shadowSm};
}
.iui-card {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  box-shadow: var(--shadow-sm);
}
.iui-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
  font-size: 13px;
  color: var(--fg);
  margin-bottom: 8px;
}
.iui-badge, .iui-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  font-size: 11px;
  font-weight: 500;
}
.iui-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.iui-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.iui-metric {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-variant-numeric: tabular-nums;
}
.iui-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--fg);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.iui-btn:hover { background: var(--accent-soft); }
.iui-divider {
  height: 1px;
  background: var(--border);
  border: 0;
  margin: 10px 0;
}`
}

export const DESIGN_PROMPT_GUIDE = `设计规范（DESIGN.md）：
- 极简中性配色、1px 发丝边框、清晰字号层级与 tabular-nums 数值对齐；浅/深色通过 CSS 变量自适应。
- 沙箱 HTML/SVG 可直接用 \`var(--bg)\`/\`var(--surface)\`/\`var(--fg)\`/\`var(--muted)\`/\`var(--border)\`/\`var(--blue)\`/\`var(--amber)\` 及 \`.iui-card\`/\`.iui-badge\`/\`.iui-grid\`/\`.iui-metric\`。
- 波形与曲线**优先使用 \`<WaveformChart>\`（配 \`markers\` / \`annotations\`）**；避免手写 SVG 把文字压在曲线上。
- 若确需在 SVG 内标曲线关键点，标签须避开线条轨迹或置于圆角白/暗底胶囊内。`
