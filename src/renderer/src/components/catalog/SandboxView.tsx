import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { buildSandboxDesignCss } from '@shared/ui-engine/designTokens'
import { InlineMathText } from './RichBlocks'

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

const SVG_GREEK_CMD_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  omega: 'ω',
  Omega: 'Ω',
  infty: '∞',
  parallel: '∥',
  approx: '≈',
  times: '×',
  cdot: '·',
  pm: '±',
  le: '≤',
  ge: '≥',
  neq: '≠'
}

const SVG_CODE_SUB_BLOCKLIST = new Set([
  'id', 'idx', 'ptr', 'pos', 'len', 'cnt', 'num', 'val', 'str', 'key', 'url',
  'buf', 'err', 'req', 'res', 'src', 'dst', 'fn', 'cb', 'el', 'tmp', 'var',
  'arg', 'msg', 'cfg', 'ctx'
])

function transformSvgTextSegment(raw: string): string {
  if (!raw || !/[_^\\|]/.test(raw)) return raw
  let text = raw.replace(/\\([A-Za-z]+)(?![A-Za-z])/g, (full, cmd: string) => SVG_GREEK_CMD_MAP[cmd] ?? full)
  if (!/\b(?:if|while|return)\s*\(|&&/.test(text)) {
    text = text.replace(/\s*\|\|\s*/g, ' ∥ ')
  }
  const scriptRe =
    /(?<![A-Za-z0-9_])(?:([A-Za-zα-ωΑ-Ω])_(?:\{([^}]{1,8})\}|([A-Za-z0-9]{1,4}))(['′]?)|(\d+|[A-Za-zα-ωΑ-Ω)])\^(?:\{([^}]{1,8})\}|([+-]?[A-Za-z0-9]{1,4})))(?![A-Za-z0-9_])/g
  return text.replace(
    scriptRe,
    (
      full,
      subBase: string | undefined,
      subBraced: string | undefined,
      subPlain: string | undefined,
      prime: string | undefined,
      supBase: string | undefined,
      supBraced: string | undefined,
      supPlain: string | undefined
    ) => {
      if (subBase !== undefined) {
        const sub = subBraced ?? subPlain ?? ''
        if (!sub || (!subBraced && SVG_CODE_SUB_BLOCKLIST.has(sub.toLowerCase()))) return full
        return `${subBase}<tspan dy="3.2" font-size="0.72em">${sub}</tspan><tspan dy="-3.2" font-size="0.01em">&#8203;</tspan>${prime || ''}`
      }
      if (supBase !== undefined) {
        const sup = supBraced ?? supPlain ?? ''
        if (!sup) return full
        return `${supBase}<tspan dy="-4.0" font-size="0.72em">${sup}</tspan><tspan dy="4.0" font-size="0.01em">&#8203;</tspan>`
      }
      return full
    }
  )
}

/**
 * Pure SVG text script promoter exported for unit tests.
 * Converts bare engineering subscripts/superscripts (`u_gs`, `gₘu_gs`, `i_b`, `r_be`,
 * `βi_b`, `u_o`, `R_L'`, `10^-3`, `V_{CC}`), LaTeX Greek commands, and parallel `||`
 * inside SVG `<text>` nodes into inline `<tspan dy>` markup WITHOUT resetting `x`.
 */
export function promoteSvgBareScripts(rawCode: string): string {
  if (!rawCode || !/<text\b/i.test(rawCode)) return rawCode
  return rawCode.replace(/(<text\b[^>]*>)([\s\S]*?)(<\/text>)/gi, (_full, open: string, inner: string, close: string) => {
    const upgraded = inner.replace(
      /(<tspan\b[^>]*>[\s\S]*?<\/tspan>)|([^<]+)/gi,
      (chunk, tspanBlock: string | undefined, plainText: string | undefined) => {
        if (tspanBlock !== undefined) {
          const match = tspanBlock.match(/^(<tspan\b([^>]*)>)([\s\S]*?)(<\/tspan>)$/i)
          if (!match) return tspanBlock
          const [, tsOpen, attrs, tsInner, tsClose] = match
          if (
            /<tspan\b/i.test(tsInner) ||
            /\bdy\s*=/i.test(attrs) ||
            /\bbaseline-shift\s*=/i.test(attrs)
          ) {
            return tspanBlock
          }
          return `${tsOpen}${transformSvgTextSegment(tsInner)}${tsClose}`
        }
        return plainText !== undefined ? transformSvgTextSegment(plainText) : chunk
      }
    )
    return `${open}${upgraded}${close}`
  })
}

export function buildSandboxSrcDoc(
  kind: 'html' | 'svg',
  code: string,
  darkCanvas: boolean,
  viewBox?: string
): string {
  const repairedCode = repairIncompleteSvgMarkup(code)
  const sanitizedCode = promoteSvgBareScripts(sanitizeSvgSubscriptMarkup(repairedCode))
  const bodyHtml =
    kind === 'svg'
      ? sanitizedCode.trim().toLowerCase().startsWith('<svg')
        ? `<div class="svg-wrap">${sanitizedCode}</div>`
        : `<div class="svg-wrap"><svg viewBox="${viewBox || '0 0 440 240'}" xmlns="http://www.w3.org/2000/svg">${sanitizedCode}</svg></div>`
      : sanitizedCode

  const designCss = buildSandboxDesignCss(darkCanvas)

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${darkCanvas ? 'dark' : 'light'}">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />
  <style>
    ${designCss}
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

      function getSvgBounds(svg) {
        const rawVb = svg.getAttribute('viewBox');
        if (rawVb) {
          const parts = rawVb.trim().split(/[\\s,]+/).map(Number);
          if (parts.length === 4 && parts.every(Number.isFinite)) {
            return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
          }
        }
        try {
          const bb = svg.getBBox();
          if (bb && bb.width > 0 && bb.height > 0) return { x: bb.x, y: bb.y, w: bb.width, h: bb.height };
        } catch (e) {}
        return { x: 0, y: 0, w: 600, h: 300 };
      }

      function sampleCurvePoints(svg, vb) {
        const pts = [];
        const shapes = svg.querySelectorAll('path, polyline');
        for (let i = 0; i < shapes.length; i++) {
          const el = shapes[i];
          const stroke = (el.getAttribute('stroke') || (el.style && el.style.stroke) || '').trim().toLowerCase();
          if (!stroke || stroke === 'none' || stroke === 'transparent') continue;
          if (typeof el.getTotalLength !== 'function' || typeof el.getPointAtLength !== 'function') continue;
          try {
            const len = el.getTotalLength();
            if (!Number.isFinite(len) || len < 28) continue;
            const dash = (el.getAttribute('stroke-dasharray') || '').trim();
            // Skip tiny flat horizontal/vertical legend swatches
            const bb = el.getBBox();
            if (bb.height < 2 && bb.width < 36) continue;
            if (bb.width < 2 && bb.height < 36) continue;
            if (dash && bb.height > vb.h * 0.12 && bb.width < 2) continue;
            const step = Math.max(6, len / 140);
            for (let d = 0; d <= len; d += step) {
              const p = el.getPointAtLength(d);
              pts.push({ x: p.x, y: p.y });
            }
            const endP = el.getPointAtLength(len);
            pts.push({ x: endP.x, y: endP.y });
          } catch (e) {}
        }
        return pts;
      }

      function isTextInsideRectPill(svg, box) {
        const rects = svg.querySelectorAll('rect');
        for (let i = 0; i < rects.length; i++) {
          try {
            const r = rects[i].getBBox();
            if (r.width >= box.width - 2 && r.height >= box.height - 2 &&
                r.width <= box.width + 36 && r.height <= box.height + 24 &&
                box.x >= r.x - 2 && box.x + box.width <= r.x + r.width + 2 &&
                box.y >= r.y - 2 && box.y + box.height <= r.y + r.height + 2) {
              return true;
            }
          } catch (e) {}
        }
        return false;
      }

      function isFloatingPlotText(svg, t, box, vb) {
        const tf = (t.getAttribute('transform') || '').toLowerCase();
        if (tf.indexOf('rotate') !== -1) return false;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        // Exclude axis tick labels / titles near outer frame margins
        if (cx < vb.x + vb.w * 0.11 || cx > vb.x + vb.w * 0.96) return false;
        if (cy < vb.y + vb.h * 0.08 || cy > vb.y + vb.h * 0.80) return false;
        if (isTextInsideRectPill(svg, box)) return false;
        return true;
      }

      function countCurveHits(pts, x0, y0, x1, y1) {
        let hits = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
            hits++;
          }
        }
        return hits;
      }

      function shiftTextNode(t, dx, dy) {
        const curX = parseFloat(t.getAttribute('data-orig-x') || t.getAttribute('x') || '0');
        const curY = parseFloat(t.getAttribute('data-orig-y') || t.getAttribute('y') || '0');
        if (Number.isFinite(curX)) t.setAttribute('x', (curX + dx).toFixed(1));
        if (Number.isFinite(curY)) t.setAttribute('y', (curY + dy).toFixed(1));
      }

      function resolveSvgTextCollisions(svg) {
        const texts = Array.from(svg.querySelectorAll('text'));
        if (texts.length === 0) return;

        // 1. Idempotently restore original x/y so repeated slider/resize runs never drift
        for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          if (t.getAttribute('data-orig-x') === null) {
            const ox = t.getAttribute('x');
            if (ox !== null) t.setAttribute('data-orig-x', ox);
          } else {
            t.setAttribute('x', t.getAttribute('data-orig-x'));
          }
          if (t.getAttribute('data-orig-y') === null) {
            const oy = t.getAttribute('y');
            if (oy !== null) t.setAttribute('data-orig-y', oy);
          } else {
            t.setAttribute('y', t.getAttribute('data-orig-y'));
          }
        }

        // 2. Multi-pass text-vs-text separation (keeps short subscript v+i / v+o side-by-side)
        for (let pass = 0; pass < 4; pass++) {
          let moved = false;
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
                  tB.setAttribute('text-anchor', 'start');
                  tB.setAttribute('x', (bA.x + bA.width + 1.5).toFixed(1));
                  moved = true;
                } else if (isSubA && txtB.length <= 3 && Math.abs(bA.y - bB.y) <= 14) {
                  tA.setAttribute('text-anchor', 'start');
                  tA.setAttribute('x', (bB.x + bB.width + 1.5).toFixed(1));
                  moved = true;
                } else {
                  const shiftY = (bA.y + bA.height) - bB.y + 5;
                  if (shiftY > 0 && shiftY < 40) {
                    const curY = parseFloat(tB.getAttribute('y') || String(bB.y + bB.height));
                    tB.setAttribute('y', (curY + shiftY).toFixed(1));
                    moved = true;
                  }
                }
              } catch (e) {}
            }
          }
          if (!moved) break;
        }

        // 3. Text-vs-Curve collision avoidance + legibility halo for floating plot labels
        const vb = getSvgBounds(svg);
        const curvePts = sampleCurvePoints(svg, vb);
        if (curvePts.length === 0) return;

        const candidates = [
          [0, -18], [0, -26], [14, -16], [-14, -16],
          [0, 20], [0, 28], [16, 18], [-16, 18],
          [30, -14], [-30, -14]
        ];
        const boxes = texts.map(function(t) {
          try { return t.getBBox(); } catch (e) { return null; }
        });

        for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          const b = boxes[i];
          if (!b || !b.width || !b.height) continue;
          if (!isFloatingPlotText(svg, t, b, vb)) continue;

          // Always apply crisp background halo so no stroke visually slices through glyphs
          t.style.paintOrder = 'stroke fill';
          t.style.stroke = 'var(--bg)';
          t.style.strokeWidth = '4.5px';
          t.style.strokeLinejoin = 'round';

          const pad = 3;
          const baseHits = countCurveHits(curvePts, b.x - pad, b.y - pad, b.x + b.width + pad, b.y + b.height + pad);
          if (baseHits === 0) continue;

          let bestOffset = [0, 0];
          let bestHits = baseHits;
          for (let c = 0; c < candidates.length; c++) {
            const dx = candidates[c][0];
            const dy = candidates[c][1];
            const nx0 = b.x + dx;
            const ny0 = b.y + dy;
            const nx1 = nx0 + b.width;
            const ny1 = ny0 + b.height;
            if (nx0 < vb.x + 8 || nx1 > vb.x + vb.w - 8 || ny0 < vb.y + 6 || ny1 > vb.y + vb.h - 24) {
              continue;
            }
            const candBox = { x: nx0, y: ny0, width: b.width, height: b.height };
            let hitsText = false;
            for (let j = 0; j < boxes.length; j++) {
              if (j === i || !boxes[j]) continue;
              if (boxesOverlap(candBox, boxes[j])) {
                hitsText = true;
                break;
              }
            }
            if (hitsText) continue;
            const hCount = countCurveHits(curvePts, nx0 - pad, ny0 - pad, nx1 + pad, ny1 + pad);
            if (hCount < bestHits) {
              bestHits = hCount;
              bestOffset = [dx, dy];
              if (bestHits === 0) break;
            }
          }
          if (bestOffset[0] !== 0 || bestOffset[1] !== 0) {
            shiftTextNode(t, bestOffset[0], bestOffset[1]);
            try { boxes[i] = t.getBBox(); } catch (e) {}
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

      function upgradeSvgTextScripts(svg) {
        const SVG_NS = 'http://www.w3.org/2000/svg';
        const GREEK = {
          alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ',
          epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π',
          sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', varphi: 'φ',
          omega: 'ω', Omega: 'Ω', infty: '∞', parallel: '∥', approx: '≈',
          times: '×', cdot: '·', pm: '±', le: '≤', ge: '≥', neq: '≠'
        };
        const BLOCK = {
          id: 1, idx: 1, ptr: 1, pos: 1, len: 1, cnt: 1, num: 1, val: 1,
          str: 1, key: 1, url: 1, buf: 1, err: 1, req: 1, res: 1, src: 1,
          dst: 1, fn: 1, cb: 1, el: 1, tmp: 1, var: 1, arg: 1, msg: 1, cfg: 1, ctx: 1
        };
        const NEED_RE = /[_^\\\\]|\\|\\|/;
        const SCRIPT_RE = /(?<![A-Za-z0-9_])(?:([A-Za-zα-ωΑ-Ω])_(?:\\{([^}]{1,8})\\}|([A-Za-z0-9]{1,4}))(['′]?)|(\\d+|[A-Za-zα-ωΑ-Ω)])\\^(?:\\{([^}]{1,8})\\}|([+-]?[A-Za-z0-9]{1,4})))(?![A-Za-z0-9_])/g;

        function buildFragment(raw) {
          let text = raw.replace(/\\\\([A-Za-z]+)(?![A-Za-z])/g, function(full, cmd) {
            return GREEK[cmd] || full;
          });
          if (!/\\b(?:if|while|return)\\s*\\(|&&/.test(text)) {
            text = text.replace(/\\s*\\|\\|\\s*/g, ' ∥ ');
          }
          const frag = document.createDocumentFragment();
          let last = 0;
          let changed = text !== raw;
          SCRIPT_RE.lastIndex = 0;
          let m;
          while ((m = SCRIPT_RE.exec(text)) !== null) {
            const subBase = m[1], subBraced = m[2], subPlain = m[3], prime = m[4];
            const supBase = m[5], supBraced = m[6], supPlain = m[7];
            if (subBase !== undefined) {
              const sub = subBraced !== undefined ? subBraced : (subPlain || '');
              if (!sub || (!subBraced && BLOCK[sub.toLowerCase()])) continue;
              if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
              frag.appendChild(document.createTextNode(subBase));
              const ts = document.createElementNS(SVG_NS, 'tspan');
              ts.setAttribute('dy', '3.2');
              ts.setAttribute('font-size', '0.72em');
              ts.textContent = sub;
              frag.appendChild(ts);
              const rst = document.createElementNS(SVG_NS, 'tspan');
              rst.setAttribute('dy', '-3.2');
              rst.setAttribute('font-size', '0.01em');
              rst.textContent = '\\u200B';
              frag.appendChild(rst);
              if (prime) frag.appendChild(document.createTextNode(prime));
              last = m.index + m[0].length;
              changed = true;
            } else if (supBase !== undefined) {
              const sup = supBraced !== undefined ? supBraced : (supPlain || '');
              if (!sup) continue;
              if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
              frag.appendChild(document.createTextNode(supBase));
              const ts = document.createElementNS(SVG_NS, 'tspan');
              ts.setAttribute('dy', '-4.0');
              ts.setAttribute('font-size', '0.72em');
              ts.textContent = sup;
              frag.appendChild(ts);
              const rst = document.createElementNS(SVG_NS, 'tspan');
              rst.setAttribute('dy', '4.0');
              rst.setAttribute('font-size', '0.01em');
              rst.textContent = '\\u200B';
              frag.appendChild(rst);
              last = m.index + m[0].length;
              changed = true;
            }
          }
          if (!changed) return null;
          if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
          return frag;
        }

        const texts = svg.querySelectorAll('text');
        for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          const txt = t.textContent || '';
          if (!NEED_RE.test(txt)) continue;
          if (t.getAttribute('data-scripts-upgraded') === txt) continue;
          const children = Array.from(t.childNodes);
          for (let j = 0; j < children.length; j++) {
            const node = children[j];
            if (node.nodeType === 3) {
              const val = node.nodeValue || '';
              if (!NEED_RE.test(val)) continue;
              const frag = buildFragment(val);
              if (frag) t.replaceChild(frag, node);
            } else if (node.nodeType === 1 && node.tagName.toLowerCase() === 'tspan') {
              if (node.getAttribute('dy') || node.getAttribute('baseline-shift') || node.children.length > 0) continue;
              const val = node.textContent || '';
              if (!NEED_RE.test(val)) continue;
              const frag = buildFragment(val);
              if (frag) {
                node.textContent = '';
                node.appendChild(frag);
              }
            }
          }
          t.setAttribute('data-scripts-upgraded', t.textContent || '');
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
            upgradeSvgTextScripts(svg);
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
      let __isFitting = false;
      let __mutTimer = null;
      function fitAndReport() {
        if (__isFitting) return;
        __isFitting = true;
        try {
          fitSvgViewBoxes();
          reportHeight();
        } finally {
          __isFitting = false;
        }
      }
      window.__fitAndReport = fitAndReport;
      const rootEl = document.getElementById('sandbox-root');
      if (typeof ResizeObserver !== 'undefined' && rootEl) {
        new ResizeObserver(reportHeight).observe(rootEl);
      }
      if (typeof MutationObserver !== 'undefined' && rootEl) {
        new MutationObserver(function() {
          if (__isFitting) return;
          if (__mutTimer) clearTimeout(__mutTimer);
          __mutTimer = setTimeout(fitAndReport, 40);
        }).observe(rootEl, { childList: true, subtree: true, characterData: true });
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
          <InlineMathText text={title || (kind === 'svg' ? 'SVG 图形视图' : 'HTML 交互视图')} />
        </span>
        <div className="flex items-center gap-1.5">
          {!isStreamingIncomplete && (
            <button
              type="button"
              onClick={() => setOverrideCanvasDark((prev) => !(prev ?? isDark))}
              title="切换该卡片的浅底 / 深底画布"
              className="ios-glass-btn inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            >
              {effectiveDark ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
              {effectiveDark ? '浅底' : '深底'}
            </button>
          )}
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-main)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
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
