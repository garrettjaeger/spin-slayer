/* Shared canvas drawing helpers and the low-FX switch. */
import { TAU } from '../utils.js';

export const BANGERS = '"Bangers", "Arial Black", Impact, sans-serif';

// Quality tier: 2 = High, 1 = Medium (blur shadows off), 0 = Low (fewer effects).
let FX_TIER = 2;
export function setFxTier(v) { FX_TIER = Math.max(0, Math.min(2, v | 0)); }
export function fxTier() { return FX_TIER; }
export function lowFx() { return FX_TIER < 2; }
// Old on/off helper: false = High, true = Low.
export function setLowFx(v) { FX_TIER = v ? 0 : 2; }

// Canvas gradients belong to the context that made them. Most of ours use fixed
// local coordinates, so build each one once per context and key and reuse it.
const GRAD_CACHE = new WeakMap();
export function cachedGrad(ctx, key, make) {
  let m = GRAD_CACHE.get(ctx);
  if (!m) { m = new Map(); GRAD_CACHE.set(ctx, m); }
  let g = m.get(key);
  if (!g) {
    if (m.size >= 800) m.clear();
    g = make(ctx);
    m.set(key, g);
  }
  return g;
}

export function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Mix two hex colors (k = 0..1) and return a hex string. */
export function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k);
  const g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k);
  const bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

/** Lighten (k > 0) or darken (k < 0) a hex color. */
export function shade(hex, k) {
  return mixHex(hex, k >= 0 ? '#ffffff' : '#000000', Math.abs(k));
}

export function tierCol(charge) {
  if (charge >= 0.68) return '#ff5d73';
  if (charge >= 0.34) return '#ffa94d';
  return '#ffe66d';
}

export function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}

export function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function starPath(ctx, x, y, outer, inner, points, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function glow(ctx, color, blur) {
  if (FX_TIER < 2) { ctx.shadowBlur = 0; return; }
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

export function noGlow(ctx) {
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
}
