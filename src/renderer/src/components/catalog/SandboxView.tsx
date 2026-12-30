import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

interface SandboxViewProps {
  kind: 'html' | 'svg'
  title?: string
  initialHeight: number
  viewBox?: string
  code: string
  state: Record<string, unknown>
  computed: Record<string, unknown>
  isDark?: boolean
  onSetState: (key: string, value: unknown) => void
}

/**
 * Pure SVG markup sanitizer exported for unit tests.
 * Fixes DeepSeek's #1 SVG text-overlap defect: putting `x="..."` on inline subscript
 * `<tspan>` elements inside `<text>`, which pulls the subscript right on top of the base letter
 * (e.g. `v` + `i` overlapping as a garbled glyph).
 */
export function sanitizeSvgSubscriptMarkup(rawCode: string): string {
  if (!rawCode || !rawCode.includes('<tspan')) return rawCode
  return rawCode.replace(/<text\b[^>]*>([\s\S]*?)<\/text>/gi, (fullTextTag) => {
    let tspanIndex = 0
    return fullTextTag.replace(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/gi, (fullSpan, attrs: string, inner: string) => {
      tspanIndex++
      const trimmedInner = inner.trim()
      const looksLikeSubscript =
        trimmedInner.length > 0 &&
        trimmedInner.length <= 5 &&
        (/dy\s*=\s*["']?[+0-9]/.test(attrs) ||
          /baseline-shift\s*=\s*["']?sub/i.test(attrs) ||
          /font-size\s*=\s*["']?(?:[6-9]|1[0-2])/.test(attrs))
      if (tspanIndex >= 1 && looksLikeSubscript && /\bx\s*=\s*["'][^"']*["']/.test(attrs)) {
        const cleanedAttrs = attrs.replace(/\s+\bx\s*=\s*["'][^"']*["']/gi, '')
        return `<tspan${cleanedAttrs}>${inner}</tspan>`
      }
      return fullSpan
    })
  })
}

function buildSandboxSrcDoc(
  kind: 'html' | 'svg',
  code: string,
  darkCanvas: boolean,
  viewBox?: string
): string {
  const sanitizedCode = sanitizeSvgSubscriptMarkup(code)
  const bodyHtml =
    kind === 'svg'
      ? sanitizedCode.trim().toLowerCase().startsWith('<svg')
        ? `<div class="svg-wrap">${sanitizedCode}</div>`
        : `<div class="svg-wrap"><svg viewBox="${viewBox || '0 0 440 240'}" xmlns="http://www.w3.org/2000/svg">${sanitizedCode}</svg></div>`
      : sanitizedCode

  const bg = darkCanvas ? '#212121' : '#ffffff'
  const fg = darkCanvas ? '#ececec' : '#111827'
  const muted = darkCanvas ? '#9b9b9b' : '#6b7280'
  const card = darkCanvas ? '#2a2a2a' : '#fafafa'
  const border = darkCanvas ? '#3d3d3d' : '#e5e7eb'

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${darkCanvas ? 'dark' : 'light'}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />
  <style>
    :root {
      --bg: ${bg};
      --fg: ${fg};
      --muted: ${muted};
      --card: ${card};
      --border: ${border};
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1.5;
      overflow-x: hidden;
    }
    .svg-wrap {
      padding: 8px;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .svg-wrap svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      display: block;
    }
  </style>
  <script>
    window.__listeners = [];
    window.__latestPayload = { state: {}, computed: {} };
    window.onStateUpdate = function(fn) {
      if (typeof fn !== 'function') return;
      window.__listeners.push(fn);
      try { fn(window.__latestPayload); } catch (e) {}
    };
    window.setState = function(key, value) {
      window.parent.postMessage({ type: 'DIL_SET_STATE', key: String(key), value: value }, '*');
    };
    window.addEventListener('message', function(event) {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'DIL_STATE_UPDATE') {
        window.__latestPayload = { state: msg.state || {}, computed: msg.computed || {} };
        for (let i = 0; i < window.__listeners.length; i++) {
          try { window.__listeners[i](window.__latestPayload); } catch (e) {}
        }
        if (typeof window.__fitAndReport === 'function') {
          window.__fitAndReport();
        }
      }
    });
  </script>
</head>
<body>
  <div id="sandbox-root">${bodyHtml}</div>
  <script>
    (function() {
      function boxesOverlap(a, b) {
        return a.x < b.x + b.width - 1 &&
               a.x + a.width > b.x + 1 &&
               a.y < b.y + b.height - 1 &&
               a.y + a.height > b.y + 1;
      }

      function resolveSvgTextCollisions(svg) {
        const texts = Array.from(svg.querySelectorAll('text'));
        for (let i = 0; i < texts.length; i++) {
          for (let j = i + 1; j < texts.length; j++) {
            try {
              const tA = texts[i];
              const tB = texts[j];
              const bA = tA.getBBox();
              const bB = tB.getBBox();
              if (!bA.width || !bA.height || !bB.width || !bB.height) continue;
              if (!boxesOverlap(bA, bB)) continue;

              const txtA = (tA.textContent || '').trim();
              const txtB = (tB.textContent || '').trim();
              const isSubB = txtB.length <= 3 && (bB.height <= bA.height + 2);
              const isSubA = txtA.length <= 3 && (bA.height <= bB.height + 2);

              if (isSubB && txtA.length <= 3 && Math.abs(bB.y - bA.y) <= 14) {
                // Separate overlapping v+i / v+o labels cleanly side-by-side
                tB.setAttribute('text-anchor', 'start');
                tB.setAttribute('x', (bA.x + bA.width + 1.5).toFixed(1));
              } else if (isSubA && txtB.length <= 3 && Math.abs(bA.y - bB.y) <= 14) {
                tA.setAttribute('text-anchor', 'start');
                tA.setAttribute('x', (bB.x + bB.width + 1.5).toFixed(1));
              } else {
                const shiftY = (bA.y + bA.height) - bB.y + 5;
                if (shiftY > 0 && shiftY < 40) {
                  const curY = parseFloat(tB.getAttribute('y') || String(bB.y + bB.height));
                  tB.setAttribute('y', (curY + shiftY).toFixed(1));
                }
              }
            } catch (e) {}
          }
        }
      }

      function adaptHardcodedColorsForDark(root) {
        if (document.documentElement.getAttribute('data-theme') !== 'dark') return;
        const nodes = root.querySelectorAll('rect, line, path, polygon, polyline, circle, ellipse, text');
        for (let i = 0; i < nodes.length; i++) {
          const el = nodes[i];
          const stroke = (el.getAttribute('stroke') || '').toLowerCase();
          const fill = (el.getAttribute('fill') || '').toLowerCase();
          if (stroke === '#111827' || stroke === '#000' || stroke === '#000000' || stroke === 'black' || stroke === '#1f2937' || stroke === '#374151') {
            el.setAttribute('stroke', '#e5e7eb');
          } else if (stroke === '#4b5563' || stroke === '#6b7280' || stroke === '#555' || stroke === '#555555' || stroke === '#666' || stroke === '#666666') {
            el.setAttribute('stroke', '#a3a3a3');
          }
          if (fill === '#111827' || fill === '#000' || fill === '#000000' || fill === 'black' || fill === '#1f2937' || fill === '#374151') {
            el.setAttribute('fill', '#e5e7eb');
          } else if (fill === '#4b5563' || fill === '#6b7280' || fill === '#555' || fill === '#555555' || fill === '#666' || fill === '#666666') {
            el.setAttribute('fill', '#a3a3a3');
          } else if (fill === '#fff' || fill === '#ffffff' || fill === 'white') {
            el.setAttribute('fill', '#212121');
          } else if (fill === '#fafafa' || fill === '#f9fafb') {
            el.setAttribute('fill', '#2a2a2a');
          }
        }
      }

      function fitSvgViewBoxes() {
        const root = document.getElementById('sandbox-root');
        if (!root) return;
        adaptHardcodedColorsForDark(root);
        const svgs = root.querySelectorAll('svg');
        const pad = 16;
        for (let i = 0; i < svgs.length; i++) {
          const svg = svgs[i];
          try {
            svg.style.width = '100%';
            svg.style.height = 'auto';
            svg.style.maxWidth = '100%';
            svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
            resolveSvgTextCollisions(svg);
            const bbox = svg.getBBox();
            if (!bbox || bbox.width <= 0 || bbox.height <= 0) continue;
            const bx = bbox.x - pad;
            const by = bbox.y - pad;
            const br = bbox.x + bbox.width + pad;
            const bb = bbox.y + bbox.height + pad;
            const rawVb = svg.getAttribute('viewBox');
            if (rawVb) {
              const parts = rawVb.trim().split(/[\\s,]+/).map(Number);
              if (parts.length === 4 && parts.every(Number.isFinite)) {
                const vx = parts[0], vy = parts[1], vw = parts[2], vh = parts[3];
                const vr = vx + vw, vb = vy + vh;
                if (bx < vx || by < vy || br > vr || bb > vb) {
                  const nx = Math.min(vx, bx);
                  const ny = Math.min(vy, by);
                  const nr = Math.max(vr, br);
                  const nb = Math.max(vb, bb);
                  svg.setAttribute('viewBox', nx.toFixed(1) + ' ' + ny.toFixed(1) + ' ' + (nr - nx).toFixed(1) + ' ' + (nb - ny).toFixed(1));
                }
                continue;
              }
            }
            svg.setAttribute('viewBox', bx.toFixed(1) + ' ' + by.toFixed(1) + ' ' + (br - bx).toFixed(1) + ' ' + (bb - by).toFixed(1));
          } catch (e) {}
        }
      }

      function reportHeight() {
        const root = document.getElementById('sandbox-root');
        const h = Math.ceil((root ? root.getBoundingClientRect().height : document.body.scrollHeight) + 2);
        window.parent.postMessage({ type: 'DIL_RESIZE', height: Math.max(120, Math.min(920, h)) }, '*');
      }
      function fitAndReport() {
        fitSvgViewBoxes();
        reportHeight();
      }
      window.__fitAndReport = fitAndReport;
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(reportHeight).observe(document.body);
      }
      window.addEventListener('load', function() {
        fitAndReport();
        setTimeout(fitAndReport, 80);
        setTimeout(fitAndReport, 220);
        window.parent.postMessage({ type: 'DIL_READY' }, '*');
      });
    })();
  </script>
</body>
</html>`
}

export const SandboxView: React.FC<SandboxViewProps> = ({
  kind,
  title,
  initialHeight,
  viewBox,
  code,
  state,
  computed,
  isDark = false,
  onSetState
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [height, setHeight] = useState<number>(initialHeight || (kind === 'svg' ? 240 : 280))
  const [ready, setReady] = useState(false)
  const [overrideCanvasDark, setOverrideCanvasDark] = useState<boolean | null>(null)

  // Reset per-card override whenever global theme switches
  useEffect(() => {
    setOverrideCanvasDark(null)
  }, [isDark])

  const effectiveDark = overrideCanvasDark ?? isDark

  const srcDoc = useMemo(
    () => buildSandboxSrcDoc(kind, code, effectiveDark, viewBox),
    [kind, code, effectiveDark, viewBox]
  )

  const sendState = () => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'DIL_STATE_UPDATE', state, computed },
      '*'
    )
  }

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'DIL_RESIZE' && typeof data.height === 'number') {
        setHeight(Math.max(120, Math.min(920, Math.ceil(data.height))))
      } else if (data.type === 'DIL_SET_STATE' && typeof data.key === 'string') {
        onSetState(data.key, data.value)
      } else if (data.type === 'DIL_READY') {
        setReady(true)
        sendState()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [state, computed, onSetState])

  useEffect(() => {
    if (ready) {
      sendState()
    }
  }, [ready, state, computed])

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2">
        <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
          {title || (kind === 'svg' ? 'SVG 图形视图' : 'HTML 交互视图')}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOverrideCanvasDark((prev) => !(prev ?? isDark))}
            title="切换该卡片的浅底 / 深底画布"
            className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            {effectiveDark ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
            {effectiveDark ? '浅底' : '深底'}
          </button>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            {kind === 'svg' ? 'SVG 沙箱' : 'HTML 沙箱'}
          </span>
        </div>
      </div>
      <iframe
        ref={iframeRef}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        title={title || (kind === 'svg' ? 'SVG 图形视图' : '交互沙箱视图')}
        style={{
          height: `${height}px`,
          backgroundColor: effectiveDark ? '#212121' : '#ffffff'
        }}
        className="block w-full border-0"
        scrolling="no"
      />
    </div>
  )
}
