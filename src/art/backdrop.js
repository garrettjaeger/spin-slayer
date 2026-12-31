/* Semi-procedural arena backdrop. The theme cycles by level (8 themes) and
 * the run seed + level seed every layout choice: star field, moon, skyline
 * silhouettes, floor pattern cell size, decor positions and frame gems.
 * The result is painted once into an offscreen canvas and reused. */
import { TAU, mulberry32, clamp } from '../utils.js';
import { mixHex, shade, rgba } from './draw.js';

export const THEMES = [
  {
    name: 'Ember Keep', pattern: 'bricks', decor: 'embers', silhouette: 'towers',
    sky: ['#160a14', '#2a1018', '#3a1414'], glow: ['rgba(255,120,70,0.20)', 'rgba(255,80,60,0.15)', 'rgba(255,170,80,0.14)'],
    frame: ['#7a3124', '#4c1c1c', '#2c0f16'], frameLine: '#ffb347', gems: ['#ffd166', '#ff6b6b', '#ffb347', '#ff8a3d'],
    floor: ['#2c1418', '#200e15', '#150810'], accent: '#ff9f43', moon: '#ffd9a8',
  },
  {
    name: 'Moonlit Marsh', pattern: 'waves', decor: 'fireflies', silhouette: 'reeds',
    sky: ['#05141a', '#08242a', '#0c3034'], glow: ['rgba(125,255,207,0.14)', 'rgba(90,200,180,0.12)', 'rgba(150,255,220,0.12)'],
    frame: ['#17474f', '#0e303a', '#082028'], frameLine: '#7dffcf', gems: ['#7dffcf', '#9ff5ff', '#6fe7a8', '#d6ffb0'],
    floor: ['#0e2a2c', '#0a2026', '#06141a'], accent: '#7dffcf', moon: '#c8fff0',
  },
  {
    name: 'Frost Spire', pattern: 'cobble', decor: 'snow', silhouette: 'spires',
    sky: ['#081226', '#0e1e3e', '#162c56'], glow: ['rgba(140,200,255,0.18)', 'rgba(100,160,255,0.14)', 'rgba(200,235,255,0.12)'],
    frame: ['#2f5292', '#1e366a', '#12224a'], frameLine: '#bfe9ff', gems: ['#bfe9ff', '#8fd3ff', '#e6f7ff', '#6fa8ff'],
    floor: ['#152a4c', '#0f1e3a', '#08142a'], accent: '#9fe8ff', moon: '#f2fbff',
  },
  {
    name: 'Honeycomb Cavern', pattern: 'hex', decor: 'drips', silhouette: 'stalagmites',
    sky: ['#1c1206', '#2e1c08', '#3e280c'], glow: ['rgba(255,190,60,0.18)', 'rgba(255,150,40,0.13)', 'rgba(255,220,120,0.12)'],
    frame: ['#845a1a', '#5a3a10', '#33200a'], frameLine: '#ffd166', gems: ['#ffd166', '#ffb347', '#ffe9a0', '#ff9f43'],
    floor: ['#3a260e', '#2a1a08', '#1a1006'], accent: '#ffcf5c', moon: '#ffe9b0',
  },
  {
    name: 'Void Rift', pattern: 'diamonds', decor: 'runes', silhouette: 'crystals',
    sky: ['#0c0618', '#1a0a34', '#28104e'], glow: ['rgba(190,120,255,0.20)', 'rgba(120,80,255,0.15)', 'rgba(255,110,240,0.12)'],
    frame: ['#44257e', '#2b1456', '#170a32'], frameLine: '#c58cff', gems: ['#c58cff', '#ff6bf0', '#8f7dff', '#5ef2ff'],
    floor: ['#1c1038', '#140a2c', '#0c0620'], accent: '#c58cff', moon: '#e8ccff',
  },
  {
    name: 'Sunken Temple', pattern: 'radial', decor: 'bubbles', silhouette: 'ruins',
    sky: ['#04141c', '#082a38', '#0c3e4c'], glow: ['rgba(94,242,255,0.16)', 'rgba(60,190,220,0.13)', 'rgba(120,255,235,0.12)'],
    frame: ['#1f646c', '#134650', '#0a2c34'], frameLine: '#7fe9e0', gems: ['#5ef2ff', '#7fe9e0', '#b0fff4', '#3ac6d6'],
    floor: ['#0e3038', '#0a242c', '#061820'], accent: '#5ef2ff', moon: '#d6fff8',
  },
  {
    name: 'Autumn Rampart', pattern: 'planks', decor: 'leaves', silhouette: 'autumnTrees',
    sky: ['#1a0e08', '#30180c', '#44240e'], glow: ['rgba(255,150,70,0.18)', 'rgba(220,110,50,0.14)', 'rgba(255,200,110,0.12)'],
    frame: ['#82461a', '#5a2e12', '#331a0c'], frameLine: '#ffb347', gems: ['#ffb347', '#ff7a59', '#ffd166', '#d9542b'],
    floor: ['#33200f', '#26170b', '#180e07'], accent: '#ff9f43', moon: '#ffe0b0',
  },
  {
    name: 'Mushroom Grove', pattern: 'checker', decor: 'spores', silhouette: 'mushrooms',
    sky: ['#0a0c22', '#141436', '#1e1a4a'], glow: ['rgba(255,150,210,0.16)', 'rgba(130,200,255,0.13)', 'rgba(170,140,255,0.13)'],
    frame: ['#42327e', '#2c205e', '#1a143c'], frameLine: '#ff9fd0', gems: ['#ff9fd0', '#8ff5ff', '#ffe066', '#b388ff'],
    floor: ['#1c1840', '#151234', '#0e0c24'], accent: '#ff9fd0', moon: '#ffe6f4',
  },
];

/** Theme index for a level. Each level advances one theme; every 8 levels it cycles. */
export function themeForLevel(level) {
  const n = Math.max(1, Math.floor(level || 1));
  return (n - 1) % THEMES.length;
}

/* ------------------------------ skyline ------------------------------ */

function silhouettePath(c, kind, rng, W, fy, col, col2) {
  c.fillStyle = col;
  c.strokeStyle = col;
  if (kind === 'towers') {
    const n = 7 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * W + (rng() - 0.5) * 30;
      const w = 22 + rng() * 26, h = 26 + rng() * 46;
      c.fillRect(x - w / 2, fy - h, w, h + 20);
      c.beginPath(); c.moveTo(x - w / 2 - 6, fy - h); c.lineTo(x, fy - h - 16 - rng() * 14); c.lineTo(x + w / 2 + 6, fy - h); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,200,120,0.5)';
      for (let k = 0; k < 2; k++) if (rng() < 0.6) c.fillRect(x - 4 + rng() * 8 - 3, fy - h + 10 + rng() * (h - 22), 4, 7);
      c.fillStyle = col;
    }
  } else if (kind === 'reeds') {
    for (let i = 0; i < 26; i++) {
      const x = rng() * W, h = 18 + rng() * 38;
      c.lineWidth = 3 + rng() * 2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, fy + 10); c.quadraticCurveTo(x + (rng() - 0.5) * 16, fy - h * 0.6, x + (rng() - 0.5) * 22, fy - h); c.stroke();
      if (rng() < 0.35) { c.beginPath(); c.ellipse(x + (rng() - 0.5) * 10, fy - h, 3.4, 8, 0.2, 0, TAU); c.fill(); }
    }
    c.fillStyle = col2; c.beginPath(); c.ellipse(W * 0.5, fy + 8, W * 0.6, 12, 0, 0, TAU); c.fill();
  } else if (kind === 'spires') {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * W + (rng() - 0.5) * 40, h = 30 + rng() * 56, w = 16 + rng() * 22;
      c.beginPath(); c.moveTo(x - w, fy + 12); c.lineTo(x - w * 0.3, fy - h * 0.6); c.lineTo(x, fy - h); c.lineTo(x + w * 0.3, fy - h * 0.6); c.lineTo(x + w, fy + 12); c.closePath(); c.fill();
      c.fillStyle = 'rgba(210,240,255,0.35)';
      c.beginPath(); c.moveTo(x, fy - h); c.lineTo(x + w * 0.3, fy - h * 0.6); c.lineTo(x + w, fy + 12); c.lineTo(x + w * 0.25, fy + 12); c.closePath(); c.fill();
      c.fillStyle = col;
    }
  } else if (kind === 'stalagmites') {
    for (let i = 0; i < 22; i++) {
      const top = rng() < 0.45;
      const x = rng() * W, h = 20 + rng() * 44, w = 16 + rng() * 20;
      c.beginPath();
      if (top) { c.moveTo(x - w, -6); c.lineTo(x, h * 0.7); c.lineTo(x + w, -6); }
      else { c.moveTo(x - w, fy + 14); c.lineTo(x, fy - h); c.lineTo(x + w, fy + 14); }
      c.closePath(); c.fill();
    }
  } else if (kind === 'crystals') {
    for (let i = 0; i < 14; i++) {
      const x = rng() * W, h = 22 + rng() * 52, w = 12 + rng() * 20, lean = (rng() - 0.5) * 26;
      c.beginPath(); c.moveTo(x - w, fy + 14); c.lineTo(x - w * 0.4 + lean, fy - h * 0.7); c.lineTo(x + lean, fy - h); c.lineTo(x + w * 0.4 + lean, fy - h * 0.7); c.lineTo(x + w, fy + 14); c.closePath(); c.fill();
      c.fillStyle = col2; c.beginPath(); c.moveTo(x + lean, fy - h); c.lineTo(x + w * 0.4 + lean, fy - h * 0.7); c.lineTo(x + w, fy + 14); c.lineTo(x + w * 0.2, fy + 14); c.closePath(); c.fill();
      c.fillStyle = col;
    }
  } else if (kind === 'ruins') {
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * W + (rng() - 0.5) * 40, h = 24 + rng() * 42, w = 14 + rng() * 12;
      c.fillRect(x - w / 2, fy - h, w, h + 20);
      c.fillRect(x - w / 2 - 6, fy - h - 6, w + 12, 8);
      if (rng() < 0.5) { c.fillRect(x - w / 2 - 6, fy - h * 0.55, w + 12, 6); }
    }
    c.fillStyle = col2; c.fillRect(0, fy + 2, W, 12);
  } else if (kind === 'autumnTrees') {
    for (let i = 0; i < 12; i++) {
      const x = rng() * W, h = 26 + rng() * 44, r = 14 + rng() * 16;
      c.fillRect(x - 3, fy - h * 0.55, 6, h * 0.55 + 16);
      c.beginPath(); c.arc(x, fy - h * 0.62, r, 0, TAU); c.fill();
      c.beginPath(); c.arc(x - r * 0.7, fy - h * 0.42, r * 0.7, 0, TAU); c.fill();
      c.beginPath(); c.arc(x + r * 0.7, fy - h * 0.46, r * 0.72, 0, TAU); c.fill();
    }
  } else if (kind === 'mushrooms') {
    for (let i = 0; i < 13; i++) {
      const x = rng() * W, h = 20 + rng() * 44, w = 18 + rng() * 26;
      c.beginPath(); c.roundRect(x - w * 0.16, fy - h * 0.7, w * 0.32, h * 0.7 + 16, 5); c.fill();
      c.beginPath(); c.ellipse(x, fy - h * 0.7, w, w * 0.55, 0, Math.PI, TAU); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.28)';
      for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x - w * 0.45 + rng() * w * 0.9, fy - h * 0.72 - rng() * w * 0.25, 2 + rng() * 2.5, 0, TAU); c.fill(); }
      c.fillStyle = col;
    }
  }
}

/* ----------------------------- floor tiles ----------------------------- */

function floorPattern(c, pattern, rng, FX, FY, FW, FH, col, cell) {
  c.save();
  c.strokeStyle = col; c.fillStyle = col; c.lineJoin = 'round';
  const cs = Math.round(cell);
  if (pattern === 'checker') {
    for (let row = 0; row * cs < FH; row++) {
      for (let k = 0; k * cs < FW; k++) {
        if ((row + k) % 2 === 0) c.fillRect(FX + k * cs, FY + row * cs, cs, cs);
      }
    }
    c.globalAlpha = 0.7; c.lineWidth = 2;
    for (let k = 0; k * cs < FW + cs; k += 2) {
      const x = FX + k * cs;
      c.beginPath(); c.moveTo(x, FY); c.lineTo(x, FY + FH); c.stroke();
    }
  } else if (pattern === 'bricks') {
    const bh = Math.round(cs * 0.62), bw = Math.round(cs * 1.5);
    c.lineWidth = 1.6;
    for (let row = 0, y = FY; y < FY + FH; row++, y += bh) {
      c.beginPath(); c.moveTo(FX, y); c.lineTo(FX + FW, y); c.stroke();
      const off = row % 2 ? bw / 2 : 0;
      for (let x = FX - off; x < FX + FW; x += bw) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, Math.min(FY + FH, y + bh)); c.stroke();
        if (rng() < 0.12) c.fillRect(x + 4, y + 4, bw - 8, bh - 8);
      }
    }
  } else if (pattern === 'planks') {
    const pw = Math.round(cs * 1.25);
    c.lineWidth = 1.8;
    for (let x = FX + pw; x < FX + FW; x += pw) {
      c.beginPath(); c.moveTo(x, FY); c.lineTo(x, FY + FH); c.stroke();
    }
    for (let y = FY + 54; y < FY + FH; y += 118) {
      c.beginPath(); c.moveTo(FX, y); c.lineTo(FX + FW, y); c.stroke();
      for (let x = FX + pw * 0.5; x < FX + FW; x += pw) {
        for (const dx of [-7, 7]) { c.beginPath(); c.arc(x + dx, y + (Math.floor(x / pw) % 2 ? 12 : -12), 2.2, 0, TAU); c.fill(); }
      }
    }
  } else if (pattern === 'waves') {
    c.lineWidth = 2;
    const amp = 7 + rng() * 5, len = 120 + rng() * 50;
    for (let y = FY + 26; y < FY + FH + 20; y += 42) {
      c.beginPath();
      for (let x = FX; x <= FX + FW; x += 14) {
        const yy = y + Math.sin((x / len) * TAU + y * 0.05) * amp;
        if (x === FX) c.moveTo(x, yy); else c.lineTo(x, yy);
      }
      c.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 10 + rng() * 16;
      c.beginPath(); c.ellipse(x, y, r, r * 0.4, 0, 0, TAU); c.fill();
    }
  } else if (pattern === 'hex') {
    const r = cs * 0.52;
    const w = Math.sqrt(3) * r, h = 1.5 * r;
    c.lineWidth = 2;
    let row = 0;
    for (let y = FY - r; y < FY + FH + r; y += h, row++) {
      const off = row % 2 ? w / 2 : 0;
      for (let x = FX - w + off; x < FX + FW + w; x += w) {
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6 + Math.PI / 6;
          const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
          if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); c.stroke();
        if ((row + Math.round(x / w)) % 4 === 0) c.fill();
      }
    }
  } else if (pattern === 'cobble') {
    for (let row = 0, y = FY; y < FY + FH; row++, y += cs) {
      const off = row % 2 ? cs / 2 : 0;
      for (let x = FX - off; x < FX + FW; x += cs) {
        const jw = cs * (0.72 + rng() * 0.2), jh = cs * (0.68 + rng() * 0.2);
        const jx = x + rng() * (cs - jw), jy = y + rng() * (cs - jh);
        c.beginPath(); c.roundRect(jx + 3, jy + 3, jw - 6, jh - 6, 10);
        c.globalAlpha = 0.06 + rng() * 0.05; c.fill();
        c.globalAlpha = 0.65; c.lineWidth = 1.6; c.stroke();
      }
    }
  } else if (pattern === 'diamonds') {
    c.lineWidth = 1.8;
    const step = cs;
    c.save();
    c.beginPath(); c.rect(FX, FY, FW, FH); c.clip();
    for (let d = -FH; d < FW + FH; d += step) {
      c.beginPath(); c.moveTo(FX + d, FY); c.lineTo(FX + d + FH, FY + FH); c.stroke();
      c.beginPath(); c.moveTo(FX + d, FY); c.lineTo(FX + d - FH, FY + FH); c.stroke();
    }
    // Intersection stars
    for (let i = 0; i < 16; i++) {
      const x = FX + Math.round(rng() * (FW / step)) * step + (rng() < 0.5 ? 0 : step / 2);
      const y = FY + Math.round(rng() * (FH / (step / 2))) * (step / 2);
      c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill();
    }
    c.restore();
  } else if (pattern === 'radial') {
    const cx = FX + FW / 2, cy = FY + FH / 2;
    c.lineWidth = 2;
    const maxR = Math.hypot(FW, FH) / 2;
    for (let r = cs * 0.8; r < maxR; r += cs) {
      c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * cs * 0.8, cy + Math.sin(a) * cs * 0.8); c.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR); c.stroke();
    }
  }
  c.restore();
}

/* ------------------------------- decor ------------------------------- */

function floorDecor(c, decor, rng, FX, FY, FW, FH, accent) {
  const n = 16 + Math.floor(rng() * 10);
  c.save();
  if (decor === 'embers') {
    c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let x = FX + rng() * FW, y = FY + rng() * FH;
      c.strokeStyle = rgba(accent, 0.16 + rng() * 0.12); c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rng() - 0.5) * 70; y += (rng() - 0.5) * 46; c.lineTo(clamp(x, FX + 10, FX + FW - 10), clamp(y, FY + 10, FY + FH - 10)); }
      c.stroke();
    }
    for (let i = 0; i < n; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 2 + rng() * 3.5;
      const g = c.createRadialGradient(x, y, 0, x, y, r * 4);
      g.addColorStop(0, rgba('#ffd08a', 0.75)); g.addColorStop(1, rgba('#ff8a3d', 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4, 0, TAU); c.fill();
    }
  } else if (decor === 'fireflies') {
    for (let i = 0; i < n + 4; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 16 + rng() * 22;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(214,255,150,0.55)'); g.addColorStop(0.4, rgba(accent, 0.2)); g.addColorStop(1, rgba(accent, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  } else if (decor === 'snow') {
    for (let i = 0; i < n * 2; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH;
      c.fillStyle = `rgba(230,246,255,${0.18 + rng() * 0.3})`;
      c.beginPath(); c.arc(x, y, 1.4 + rng() * 2, 0, TAU); c.fill();
    }
    for (let i = 0; i < 8; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 9 + rng() * 9;
      c.save(); c.translate(x, y); c.rotate(rng() * Math.PI);
      c.strokeStyle = rgba('#e6f7ff', 0.3); c.lineWidth = 2; c.lineCap = 'round';
      for (let k = 0; k < 3; k++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); }
      c.restore();
    }
  } else if (decor === 'drips') {
    for (let i = 0; i < 10; i++) {
      const x = FX + rng() * FW, y = FY + rng() * 60;
      c.fillStyle = rgba('#ffcf5c', 0.22 + rng() * 0.15);
      c.beginPath(); c.ellipse(x, y, 5 + rng() * 5, 12 + rng() * 22, 0, 0, TAU); c.fill();
    }
    for (let i = 0; i < n; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 10 + rng() * 14;
      c.strokeStyle = rgba('#ffe08a', 0.16 + rng() * 0.12); c.lineWidth = 2;
      c.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6 + Math.PI / 6; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (k === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.closePath(); c.stroke();
    }
  } else if (decor === 'runes') {
    const glyphs = [
      [[0, -1, 0, 1], [-0.7, -0.5, 0, 0.1, 0.7, -0.5]],
      [[-0.7, 0.8, 0, -1, 0.7, 0.8], [0, -1, 0, 1]],
      [[-0.6, -0.8, 0.6, -0.8, -0.6, 0.8, 0.6, 0.8], [-0.6, 0, 0.6, 0]],
      [[0, -1, 0, 1], [-0.6, -0.3, 0.6, 0.3]],
    ];
    for (let i = 0; i < 10; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 13 + rng() * 9, g = glyphs[Math.floor(rng() * glyphs.length)];
      c.save(); c.translate(x, y); c.rotate((rng() - 0.5) * 0.5);
      c.strokeStyle = rgba(accent, 0.18 + rng() * 0.12); c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.arc(0, 0, r * 1.5, 0, TAU); c.stroke();
      c.beginPath();
      for (const seg of g) for (let k = 0; k < seg.length; k += 2) { if (k === 0) c.moveTo(seg[0] * r, seg[1] * r); else c.lineTo(seg[k] * r, seg[k + 1] * r); }
      c.stroke(); c.restore();
    }
    for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(230,210,255,${0.25 + rng() * 0.3})`; c.beginPath(); c.arc(FX + rng() * FW, FY + rng() * FH, 1.2 + rng() * 1.6, 0, TAU); c.fill(); }
  } else if (decor === 'bubbles') {
    for (let i = 0; i < n; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 5 + rng() * 13;
      c.strokeStyle = rgba('#b0fff4', 0.14 + rng() * 0.16); c.lineWidth = 1.8;
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
      c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.28, Math.PI, Math.PI * 1.5); c.stroke();
    }
  } else if (decor === 'leaves') {
    const cols = ['#ffb347', '#ff7a59', '#ffd166', '#d9542b', '#e89a3d'];
    for (let i = 0; i < n + 6; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, len = 7 + rng() * 8;
      c.save(); c.translate(x, y); c.rotate(rng() * TAU);
      c.globalAlpha = 0.16 + rng() * 0.16; c.fillStyle = cols[Math.floor(rng() * cols.length)];
      c.beginPath(); c.ellipse(0, 0, len, len * 0.42, 0, 0, TAU); c.fill();
      c.restore();
    }
  } else if (decor === 'spores') {
    const cols = ['#ff9fd0', '#8ff5ff', '#ffe066', '#b388ff', '#9fffc0'];
    for (let i = 0; i < n + 4; i++) {
      const x = FX + rng() * FW, y = FY + rng() * FH, r = 10 + rng() * 16, col = cols[Math.floor(rng() * cols.length)];
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(col, 0.4)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  }
  c.restore();
}

/* ------------------------------ backdrop ------------------------------ */

/**
 * Paint one full backdrop into c (a 2D context already sized W*dpr x H*dpr).
 * level: level number (>=1). seed: run seed. Same inputs give the same picture.
 */
export function buildBackdrop(c, W, H, FIELD, dpr, level, seed, themeIndex) {
  const ti = themeIndex != null ? ((themeIndex % THEMES.length) + THEMES.length) % THEMES.length : themeForLevel(level);
  const th = THEMES[ti];
  const rng = mulberry32(((seed | 0) ^ Math.imul(level | 0, 2654435761)) >>> 0);
  const jitter = (hex, amt = 0.12) => {
    const k = (rng() - 0.5) * 2 * amt;
    return mixHex(hex, k > 0 ? '#ffffff' : '#000000', Math.abs(k));
  };
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  const fx = FIELD.x - 20, fy = FIELD.y - 22, fw = FIELD.w + 40, fh = FIELD.h + 44;

  // Sky
  let g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, jitter(th.sky[0], 0.1)); g.addColorStop(0.55, th.sky[1]); g.addColorStop(1, jitter(th.sky[2], 0.1));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (H > W) { // portrait: stretch the horizon glow down the sides
    const pg = c.createLinearGradient(W, 0, 0, H);
    pg.addColorStop(0, rgba(th.accent, 0.06)); pg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = pg; c.fillRect(0, 0, W, H);
  }

  // Stars
  const starN = 70 + Math.floor(rng() * 50);
  for (let i = 0; i < starN; i++) {
    const x = rng() * W, y = rng() * (fy - 4);
    const r = 0.7 + rng() * 1.6;
    c.fillStyle = `rgba(230,236,255,${0.2 + rng() * 0.5})`;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  // Moon / sun disc in the top band, seeded position and size
  const mr = 16 + rng() * 12;
  const mx = W * (0.12 + rng() * 0.76), my = 26 + rng() * 22;
  const halo = c.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.2);
  halo.addColorStop(0, rgba(th.moon, 0.4)); halo.addColorStop(0.4, rgba(th.moon, 0.14)); halo.addColorStop(1, rgba(th.moon, 0));
  c.fillStyle = halo; c.fillRect(0, 0, W, fy + 20);
  c.save();
  c.shadowColor = th.moon; c.shadowBlur = 22;
  c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fillStyle = th.moon; c.fill();
  c.restore();
  c.fillStyle = rgba(shade(th.moon, -0.18), 0.55);
  for (let i = 0; i < 3; i++) {
    const a = rng() * TAU, d = rng() * mr * 0.5;
    c.beginPath(); c.arc(mx + Math.cos(a) * d, my + Math.sin(a) * d, mr * (0.1 + rng() * 0.16), 0, TAU); c.fill();
  }

  // Outer glows from the theme
  const gx = [70 + rng() * 60, W - 60 - rng() * 60, W / 2];
  const gy = [110 + rng() * 40, 120 + rng() * 40, H + 40];
  const gr = [260, 280, 380];
  for (let i = 0; i < 3; i++) {
    const ex = i === 2 ? W / 2 : gx[i], rg = c.createRadialGradient(ex, gy[i], 10, ex, gy[i], gr[i]);
    rg.addColorStop(0, th.glow[i]); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, H);
  }

  // Skyline silhouette rising from behind the top frame edge
  const silA = shade(mixHex(th.sky[1], th.frame[1], 0.35), -0.35);
  const silB = shade(mixHex(th.sky[1], th.frame[1], 0.2), -0.22);
  silhouettePath(c, th.silhouette, rng, W, fy + 10, silA, silB);
  // Horizon haze in front of the skyline feet
  const hz = c.createLinearGradient(0, fy - 34, 0, fy + 22);
  hz.addColorStop(0, rgba(th.accent, 0)); hz.addColorStop(1, rgba(th.accent, 0.16));
  c.fillStyle = hz; c.fillRect(0, fy - 34, W, 60);

  // Arena drop shadow
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 36; c.shadowOffsetY = 14;
  c.beginPath(); c.roundRect(fx, fy, fw, fh, 36);
  c.fillStyle = shade(th.frame[2], -0.25); c.fill();
  c.restore();

  // Frame
  g = c.createLinearGradient(0, fy, 0, fy + fh);
  g.addColorStop(0, jitter(th.frame[0], 0.08)); g.addColorStop(0.5, th.frame[1]); g.addColorStop(1, th.frame[2]);
  c.beginPath(); c.roundRect(fx, fy, fw, fh, 36);
  c.fillStyle = g; c.fill();
  c.lineWidth = 5; c.strokeStyle = th.frameLine; c.stroke();
  c.beginPath(); c.roundRect(fx + 8, fy + 8, fw - 16, fh - 16, 30);
  c.lineWidth = 2; c.strokeStyle = rgba('#fff0d8', 0.22); c.stroke();
  // Top rail highlight + corner inlays
  c.save();
  c.beginPath(); c.roundRect(fx + 16, fy + 15, fw - 32, 7, 4); c.fillStyle = rgba(th.frameLine, 0.28); c.fill();
  c.restore();
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(fx + fw / 2 + s * 34, fy + 4); c.lineTo(fx + fw / 2 + s * 0.42 * fw, fy + 4);
    c.lineTo(fx + fw / 2 + s * 0.38 * fw, fy + 22); c.lineTo(fx + fw / 2 + s * 40, fy + 22); c.closePath();
    c.fillStyle = rgba(th.frameLine, 0.16); c.fill();
    c.strokeStyle = rgba(th.frameLine, 0.4); c.lineWidth = 1.6; c.stroke();
  }

  // Frame gems (order shuffled a little per seed)
  const gemPos = [[fx + 14, fy + 14], [fx + fw - 14, fy + 14], [fx + 14, fy + fh - 14], [fx + fw - 14, fy + fh - 14]];
  for (let i = 0; i < 4; i++) {
    const [x, y] = gemPos[i];
    const col = th.gems[i];
    c.save(); c.shadowColor = col; c.shadowBlur = 14;
    c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fillStyle = col; c.fill();
    c.restore();
    c.beginPath(); c.arc(x, y, 7, 0, TAU); c.strokeStyle = shade(th.frame[2], -0.3); c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.arc(x - 2, y - 2, 2.2, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fill();
  }
  for (const [x, y] of [[fx + 46, fy + 14], [fx + fw - 46, fy + 14], [fx + 46, fy + fh - 14], [fx + fw - 46, fy + fh - 14]]) {
    c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fillStyle = rgba(th.frameLine, 0.6); c.fill();
  }

  // Floor
  c.save();
  c.beginPath(); c.roundRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 18); c.clip();
  g = c.createLinearGradient(0, FIELD.y, 0, FIELD.y2);
  g.addColorStop(0, jitter(th.floor[0], 0.08)); g.addColorStop(0.5, th.floor[1]); g.addColorStop(1, th.floor[2]);
  c.fillStyle = g; c.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  const cellBase = FIELD.w > 900 ? 68 : 56;
  const cell = cellBase * (0.86 + rng() * 0.3);
  floorPattern(c, th.pattern, rng, FIELD.x, FIELD.y, FIELD.w, FIELD.h, rgba(th.accent, 0.075), cell);
  floorDecor(c, th.decor, rng, FIELD.x, FIELD.y, FIELD.w, FIELD.h, th.accent);

  // Center light
  const rg = c.createRadialGradient(FIELD.cx, FIELD.cy, 20, FIELD.cx, FIELD.cy, Math.max(430, Math.min(FIELD.w, FIELD.h) * 0.78));
  rg.addColorStop(0, rgba(th.accent, 0.16)); rg.addColorStop(0.55, rgba(th.accent, 0.05)); rg.addColorStop(1, 'rgba(0,0,0,0.3)');
  c.fillStyle = rg; c.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // Faint watermark emblem
  c.save(); c.translate(FIELD.cx, FIELD.cy); c.rotate(-0.08 + (rng() - 0.5) * 0.06);
  const wmSize = FIELD.w > 900 ? 120 : 58;
  c.font = `${wmSize}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(255,255,255,0.032)'; c.fillText('SPIN SLAYER', 0, 6);
  c.strokeStyle = rgba(th.accent, 0.08); c.lineWidth = 10;
  if (FIELD.w > 900) { c.beginPath(); c.arc(0, 0, 156, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, 252, 0, TAU); c.stroke(); }
  c.restore();

  // Vignette
  const vg = c.createRadialGradient(FIELD.cx, FIELD.cy, 260, FIELD.cx, FIELD.cy, Math.max(720, FIELD.h * 0.72));
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,2,14,0.52)');
  c.fillStyle = vg; c.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  c.restore();

  // Inner rim
  c.beginPath(); c.roundRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 18);
  c.lineWidth = 2.5; c.strokeStyle = rgba(th.frameLine, 0.32); c.stroke();
}
