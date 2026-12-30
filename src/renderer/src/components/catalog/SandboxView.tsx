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
  isStreamingIncomplete?: boolean
  onSetState: (key: string, value: unknown) => void
}

/**
 * Pure SVG markup sanitizer exported for unit tests.
 * Fixes DeepSeek's #1 SVG text-overlap defect: putting `x="..."` on inline subscript
 * `<tspan>` elements inside `<text>`, which pulls the subscript right on top of the base letter.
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

/**
 * Pure helper exported for unit tests.
 * Strips dangling unclosed trailing `<tag...` fragments and appends missing `</svg>`
 * so partially streamed/truncated markup stays renderable instead of breaking XML/HTML parsing.
 */
export function repairIncompleteSvgMarkup(rawCode: string): string {
  let code = (rawCode || '').trim()
  if (!code) return code
  // Remove a dangling incomplete opening/closing tag at the very end
  const danglingIdx = code.lastIndexOf('<')
  if (danglingIdx !== -1 && code.indexOf('>', danglingIdx) === -1) {
    code = code.slice(0, danglingIdx).trimEnd()
  }
  if (/<svg\b/i.test(code) && !/<\/svg>/i.test(code)) {
    code = `${code}\n</svg>`
  }
  return code
}

export function buildSandboxSrcDoc(
  kind: 'html' | 'svg',
  code: string,
  darkCanvas: boolean,
  viewBox?: string
): string {
  const repairedCode = repairIncompleteSvgMarkup(code)
  const sanitizedCode = sanitizeSvgSubscriptMarkup(repairedCode)
  const bodyHtml =
    kind === 'svg'
      ? sanitizedCode.trim().toLowerCase().startsWith('<svg')
        ? `<div class="svg-wrap">${sanitizedCode}</div>`
        : `<div class="svg-wrap"><svg viewBox="${viewBox || '0 0 440 240'}" xmlns="http://www.w3.org/2000/svg">${sanitizedCode}</svg></div>`
      : sanitizedCode

  const bg = darkCanvas ? '#212121' : '#ffffff'
  const fg = darkCanvas ? '#f3f4f6' : '#111827'
  const muted = darkCanvas ? '#b8bdc6' : '#6b7280'
  const card = darkCanvas ? '#2a2a2a' : '#fafafa'
  const border = darkCanvas ? '#3a3a3a' : '#e5e7eb'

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
      padding: 10px;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .svg-wrap svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      display: block;
      ${darkCanvas ? 'color: #f3f4f6; fill: #f3f4f6;' : ''}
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
      const NAMED_COLORS = {
        black: [0, 0, 0],
        white: [255, 255, 255],
        gray: [128, 128, 128],
        grey: [128, 128, 128],
        darkgray: [64, 64, 64],
        darkgrey: [64, 64, 64],
        dimgray: [105, 105, 105],
        dimgrey: [105, 105, 105],
        navy: [0, 0, 128],
        darkblue: [0, 0, 139],
        charcoal: [54, 69, 79]
      };

      function parseRgb(raw) {
        if (!raw) return null;
        const s = String(raw).trim().toLowerCase();
        if (!s || s === 'none' || s === 'transparent' || s === 'currentcolor' || s.startsWith('url(') || s.startsWith('var(')) {
          return null;
        }
        if (NAMED_COLORS[s]) return NAMED_COLORS[s];
        const hex3 = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
        if (hex3) {
          return [parseInt(hex3[1] + hex3[1], 16), parseInt(hex3[2] + hex3[2], 16), parseInt(hex3[3] + hex3[3], 16)];
        }
        const hex6 = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i);
        if (hex6) {
          return [parseInt(hex6[1], 16), parseInt(hex6[2], 16), parseInt(hex6[3], 16)];
        }
        const rgb = s.match(/^rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)/);
        if (rgb) {
          return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
        }
        return null;
      }

      function luminance(rgb) {
        return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
      }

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
        const nodes = root.querySelectorAll('svg, g, rect, line, path, polygon, polyline, circle, ellipse, text, tspan, marker, div, span, p, td, th, label');
        for (let i = 0; i < nodes.length; i++) {
          const el = nodes[i];
          if (el.getAttribute('data-dark-adapted') === '1') continue;
          el.setAttribute('data-dark-adapted', '1');
          const tag = el.tagName.toLowerCase();

          // SVG attributes
          const stroke = el.getAttribute('stroke');
          const strokeRgb = parseRgb(stroke);
          if (strokeRgb) {
            const lum = luminance(strokeRgb);
            if (lum < 0.14) el.setAttribute('stroke', '#f3f4f6');
            else if (lum < 0.35) el.setAttribute('stroke', '#b8bdc6');
          }

          const fill = el.getAttribute('fill');
          const fillRgb = parseRgb(fill);
          if (fillRgb) {
            const lum = luminance(fillRgb);
            if (lum < 0.14) {
              el.setAttribute('fill', '#f3f4f6');
            } else if (lum < 0.35) {
              el.setAttribute('fill', '#b8bdc6');
            } else if (lum > 0.85 && (tag === 'rect' || tag === 'circle' || tag === 'ellipse' || tag === 'polygon')) {
              el.setAttribute('fill', lum > 0.96 ? '#212121' : '#2a2a2a');
            }
          }

          // Inline style colors on HTML/SVG nodes
          if (el.style) {
            const colRgb = parseRgb(el.style.color);
            if (colRgb) {
              const lum = luminance(colRgb);
              if (lum < 0.14) el.style.color = '#f3f4f6';
              else if (lum < 0.35) el.style.color = '#b8bdc6';
            }
            const sFillRgb = parseRgb(el.style.fill);
            if (sFillRgb) {
              const lum = luminance(sFillRgb);
              if (lum < 0.14) el.style.fill = '#f3f4f6';
              else if (lum < 0.35) el.style.fill = '#b8bdc6';
              else if (lum > 0.85 && (tag === 'rect' || tag === 'circle' || tag === 'ellipse')) el.style.fill = '#212121';
            }
            const sStrokeRgb = parseRgb(el.style.stroke);
            if (sStrokeRgb) {
              const lum = luminance(sStrokeRgb);
              if (lum < 0.14) el.style.stroke = '#f3f4f6';
              else if (lum < 0.35) el.style.stroke = '#b8bdc6';
            }
            const bgRgb = parseRgb(el.style.backgroundColor);
            if (bgRgb && luminance(bgRgb) > 0.85) {
              el.style.backgroundColor = luminance(bgRgb) > 0.96 ? '#212121' : '#2a2a2a';
            }
          }
        }
      }

      function fitSvgViewBoxes() {
        const root = document.getElementById('sandbox-root');
        if (!root) return;
        adaptHardcodedColorsForDark(root);
        const svgs = root.querySelectorAll('svg');
        const pad = 20;
        for (let i = 0; i < svgs.length; i++) {
          const svg = svgs[i];
          try {
            // Strip fixed width/height attributes so responsive viewBox never clips
            svg.removeAttribute('width');
            svg.removeAttribute('height');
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
        const h = Math.ceil((root ? root.getBoundingClientRect().height : document.body.scrollHeight) + 6);
        window.parent.postMessage({ type: 'DIL_RESIZE', height: Math.max(140, Math.min(1200, h)) }, '*');
      }
      function fitAndReport() {
        fitSvgViewBoxes();
        reportHeight();
      }
      window.__fitAndReport = fitAndReport;
      const rootEl = document.getElementById('sandbox-root');
      if (typeof ResizeObserver !== 'undefined' && rootEl) {
        new ResizeObserver(reportHeight).observe(rootEl);
      }
      window.addEventListener('load', function() {
        fitAndReport();
        setTimeout(fitAndReport, 60);
        setTimeout(fitAndReport, 200);
        setTimeout(fitAndReport, 500);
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
  isStreamingIncomplete = false,
  onSetState
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [height, setHeight] = useState<number>(initialHeight || (kind === 'svg' ? 240 : 280))
  const [ready, setReady] = useState(false)
  const [overrideCanvasDark, setOverrideCanvasDark] = useState<boolean | null>(null)

  useEffect(() => {
    setOverrideCanvasDark(null)
  }, [isDark])

  const effectiveDark = overrideCanvasDark ?? isDark

  const srcDoc = useMemo(
    () => (isStreamingIncomplete ? '' : buildSandboxSrcDoc(kind, code, effectiveDark, viewBox)),
    [kind, code, effectiveDark, viewBox, isStreamingIncomplete]
  )

  const sendState = () => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'DIL_STATE_UPDATE', state, computed },
      '*'
    )
  }

  useEffect(() => {
    if (isStreamingIncomplete) return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'DIL_RESIZE' && typeof data.height === 'number') {
        setHeight(Math.max(140, Math.min(1200, Math.ceil(data.height))))
      } else if (data.type === 'DIL_SET_STATE' && typeof data.key === 'string') {
        onSetState(data.key, data.value)
      } else if (data.type === 'DIL_READY') {
        setReady(true)
        sendState()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [state, computed, onSetState, isStreamingIncomplete])

  useEffect(() => {
    if (ready && !isStreamingIncomplete) {
      sendState()
    }
  }, [ready, state, computed, isStreamingIncomplete])

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-main)]">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2">
        <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
          {title || (kind === 'svg' ? 'SVG 图形视图' : 'HTML 交互视图')}
        </span>
        <div className="flex items-center gap-1.5">
          {!isStreamingIncomplete && (
            <button
              type="button"
              onClick={() => setOverrideCanvasDark((prev) => !(prev ?? isDark))}
              title="切换该卡片的浅底 / 深底画布"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {effectiveDark ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
              {effectiveDark ? '浅底' : '深底'}
            </button>
          )}
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-main)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            {kind === 'svg' ? 'SVG 沙箱' : 'HTML 沙箱'}
          </span>
        </div>
      </div>

      {isStreamingIncomplete ? (
        <div
          style={{ height: `${Math.max(160, Math.min(360, initialHeight || 220))}px` }}
          className="flex flex-col items-center justify-center gap-2 bg-[var(--bg-subtle)]/50 text-[12.5px] text-[var(--ink-secondary)]"
        >
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--ink-primary)]" />
          <span>正在绘制交互图形，完成后自动呈现...</span>
        </div>
      ) : (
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
      )}
    </div>
  )
}
