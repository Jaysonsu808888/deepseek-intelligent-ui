import React, { useEffect, useMemo, useRef, useState } from 'react'

interface SandboxViewProps {
  kind: 'html' | 'svg'
  title?: string
  initialHeight: number
  viewBox?: string
  code: string
  state: Record<string, unknown>
  computed: Record<string, unknown>
  onSetState: (key: string, value: unknown) => void
}

function buildSandboxSrcDoc(kind: 'html' | 'svg', code: string, viewBox?: string): string {
  const bodyHtml =
    kind === 'svg'
      ? code.trim().toLowerCase().startsWith('<svg')
        ? `<div class="svg-wrap">${code}</div>`
        : `<div class="svg-wrap"><svg viewBox="${viewBox || '0 0 420 220'}" xmlns="http://www.w3.org/2000/svg">${code}</svg></div>`
      : code

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #111827;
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
      function fitSvgViewBoxes() {
        const root = document.getElementById('sandbox-root');
        if (!root) return;
        const svgs = root.querySelectorAll('svg');
        const pad = 16;
        for (let i = 0; i < svgs.length; i++) {
          const svg = svgs[i];
          try {
            // Preserve crisp responsive scaling inside narrow columns
            svg.style.width = '100%';
            svg.style.height = 'auto';
            svg.style.maxWidth = '100%';
            svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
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
  onSetState
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [height, setHeight] = useState<number>(initialHeight || (kind === 'svg' ? 240 : 280))
  const [ready, setReady] = useState(false)

  const srcDoc = useMemo(() => buildSandboxSrcDoc(kind, code, viewBox), [kind, code, viewBox])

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
    <div className="my-3 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      {title && (
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#FAFAFA] px-4 py-2">
          <span className="text-[12.5px] font-semibold text-[#111827]">{title}</span>
          <span className="rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
            {kind === 'svg' ? 'SVG 沙箱' : 'HTML 沙箱'}
          </span>
        </div>
      )}
      <iframe
        ref={iframeRef}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        title={title || (kind === 'svg' ? 'SVG 图形视图' : '交互沙箱视图')}
        style={{ height: `${height}px` }}
        className="block w-full border-0 bg-white"
        scrolling="no"
      />
    </div>
  )
}
