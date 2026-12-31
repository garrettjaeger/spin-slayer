/* Weapon, friendly shot and Starfall drawing. The floppy chain, trails and
 * hit windows are shared by every weapon; only the head art differs. */
import { TAU, clamp } from '../utils.js';
import { BANGERS, rgba, tierCol, ellipse, poly, starPath, glow, noGlow, lowFx, fxTier, cachedGrad } from './draw.js';
import { drawHeroArms, drawHeroHands, defaultHeroLook } from './hero.js';

/* Widecleave: one long blade drawn from the grip to the tip. The whole edge
 * is a hit zone (see Weapon.weaponHeads), so the blade is one solid shape. */
function drawSwordBlade(ctx, w, hr, spin, chargeCol, revOn) {
  const rx = w.root.x, ry = w.root.y;
  const hx = w.head.x, hy = w.head.y;
  const ang = Math.atan2(hy - ry, hx - rx);
  const len = Math.hypot(hx - rx, hy - ry) || 1;
  const hw = hr * 0.62; // half width of the blade at its widest
  const runeCol = revOn ? '#ffe08a' : chargeCol;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(ang);
  if (spin > 0.08) glow(ctx, runeCol, 10 + 18 * spin);
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(len * 0.07, -hw * 0.55);
    ctx.lineTo(len * 0.17, -hw);
    ctx.lineTo(len * 0.82, -hw * 0.88);
    ctx.quadraticCurveTo(len * 0.95, -hw * 0.52, len, 0);
    ctx.quadraticCurveTo(len * 0.95, hw * 0.52, len * 0.82, hw * 0.88);
    ctx.lineTo(len * 0.17, hw);
    ctx.lineTo(len * 0.07, hw * 0.55);
    ctx.closePath();
  };
  // Steel body, bright top edge, darker lower bevel.
  const grad = cachedGrad(ctx, `swordBlade|${hw.toFixed(1)}`, (c) => {
    const g = c.createLinearGradient(0, -hw, 0, hw);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#dbe6ff'); g.addColorStop(0.52, '#9fb0dc');
    g.addColorStop(0.74, '#e6eeff'); g.addColorStop(1, '#7a8cbc');
    return g;
  });
  noGlow(ctx);
  outline(); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = '#1c2244'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.lineCap = 'round';
  // Fuller groove down the middle.
  ctx.beginPath(); ctx.moveTo(len * 0.12, 0); ctx.lineTo(len * 0.72, 0);
  ctx.strokeStyle = 'rgba(58,72,124,0.5)'; ctx.lineWidth = Math.max(2, hw * 0.3); ctx.stroke();
  // Glinting cutting edge along the leading side.
  ctx.beginPath();
  ctx.moveTo(len * 0.17, -hw * 0.9); ctx.lineTo(len * 0.82, -hw * 0.78);
  ctx.quadraticCurveTo(len * 0.95, -hw * 0.44, len * 0.985, 0);
  ctx.lineTo(len * 0.94, 0);
  ctx.quadraticCurveTo(len * 0.9, -hw * 0.34, len * 0.8, -hw * 0.6);
  ctx.lineTo(len * 0.17, -hw * 0.72); ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fill();
  // Rune zigzag that lights up with momentum.
  if (spin > 0.15) { ctx.save(); glow(ctx, runeCol, 8 + 10 * spin); }
  ctx.beginPath();
  const r0 = len * 0.2, r1 = len * 0.64;
  ctx.moveTo(r0, 0);
  for (let i = 1; i <= 6; i++) {
    const x = r0 + (r1 - r0) * (i / 6);
    ctx.lineTo(x, (i % 2 ? -1 : 1) * hw * 0.36);
  }
  ctx.lineTo(r1 + len * 0.07, 0);
  ctx.strokeStyle = rgba(runeCol, spin > 0.15 ? 0.45 + 0.5 * spin : 0.4);
  ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  if (spin > 0.15) ctx.restore();
  // Crossguard with two gem studs.
  ctx.beginPath(); ctx.roundRect(len * 0.015, -hw * 1.75, len * 0.055, hw * 3.5, 5);
  ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 2.4; ctx.stroke();
  for (const s of [-1, 1]) {
    ellipse(ctx, len * 0.042, s * hw * 1.12, 2.2, 2.2); ctx.fillStyle = '#8ff5ff'; ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------ head art ------------------------------ */

function drawBall(ctx, W, w, hx, hy, r, spin, chargeCol) {
  if (spin > 0.08) {
    ctx.save(); glow(ctx, chargeCol, 8 + 22 * spin);
    ellipse(ctx, hx, hy, r + 1, r + 1); ctx.fillStyle = W.id === 'clackers' ? '#a9fff0' : '#cfd9ff'; ctx.fill();
    ctx.restore();
  }
  const bg = ctx.createRadialGradient(hx - r * 0.3, hy - r * 0.35, 2, hx, hy, r + 2);
  if (W.id === 'clackers') { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, '#b9fff1'); bg.addColorStop(1, '#3aa6a0'); }
  else { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, '#dbe4ff'); bg.addColorStop(1, '#8f9dca'); }
  ellipse(ctx, hx, hy, r, r); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * (TAU / 8) + 0.39;
    const sx = hx + Math.cos(a) * r * 0.82;
    const sy = hy + Math.sin(a) * r * 0.82;
    ellipse(ctx, sx, sy, r * 0.25, r * 0.25); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ellipse(ctx, hx, hy, r * 0.28, r * 0.28); ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill(); ctx.strokeStyle = '#5f6d99'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(hx - r * 0.16, hy - r * 0.2, r * 0.52, Math.PI * 1.05, Math.PI * 1.45); ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
  if (spin > 0.3) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(chargeCol, 0.2 + 0.4 * spin); ctx.lineWidth = 2.5;
    const hs = Math.sign(w.omega) || w.dir;
    const a0 = w._t * 7.5 * hs;
    ctx.beginPath(); ctx.arc(hx, hy, r + 6, a0, a0 + 1.2 + spin * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx, hy, r + 6, a0 + Math.PI, a0 + Math.PI + 1.0 + spin * 1.1); ctx.stroke();
    ctx.restore();
  }
  if (w.hitFlash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(w.hitFlash / 0.25, 0, 1) * 0.65;
    ctx.fillStyle = '#ffffff'; ellipse(ctx, hx, hy, r + 4, r + 4); ctx.fill(); ctx.restore();
  }
}

// Clacker ball: a smooth, glossy pearl orb with no studs (unlike the mace).
function drawClackerBall(ctx, w, hx, hy, r, second, spin, revOn) {
  const ang = second ? (w.angle2 ?? w.angle + Math.PI) : w.angle;
  const hs = second ? -(Math.sign(w.omega) || w.dir) : (Math.sign(w.omega) || w.dir);
  const glowCol = revOn ? '#ffd166' : (second ? '#55ccff' : '#5ff5e6');
  if (spin > 0.08) {
    ctx.save(); glow(ctx, glowCol, 9 + 22 * spin);
    ellipse(ctx, hx, hy, r + 1.5, r + 1.5); ctx.fillStyle = second ? '#7fe0ff' : '#a6fff2'; ctx.fill();
    ctx.restore();
  }
  const bg = ctx.createRadialGradient(hx - r * 0.36, hy - r * 0.4, r * 0.06, hx, hy, r * 1.08);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.2, '#e6fffb');
  bg.addColorStop(0.5, second ? '#5cc9f0' : '#55e3cc');
  bg.addColorStop(0.82, second ? '#1c6fb8' : '#148d94');
  bg.addColorStop(1, '#0a2f55');
  ellipse(ctx, hx, hy, r, r); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = '#0b2342'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.save();
  ellipse(ctx, hx, hy, r - 0.6, r - 0.6); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(ang);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = Math.max(2, r * 0.2);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, -0.85, 0.85); ctx.stroke();
  ctx.strokeStyle = second ? 'rgba(12,58,128,0.5)' : 'rgba(6,78,88,0.5)'; ctx.lineWidth = Math.max(1.4, r * 0.12);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(hx - r * 0.33, hy - r * 0.38); ctx.rotate(-0.55);
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.34, r * 0.19, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
  ctx.restore();
  ellipse(ctx, hx - r * 0.56, hy - r * 0.5, r * 0.09, r * 0.09); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.arc(hx, hy, r * 0.78, Math.PI * 0.14, Math.PI * 0.44);
  ctx.strokeStyle = 'rgba(170,255,255,0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
  if (spin > 0.3) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(glowCol, 0.24 + 0.42 * spin); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    const a0 = (w._t * 7.5 + (second ? Math.PI : 0)) * hs;
    ctx.beginPath(); ctx.arc(hx, hy, r + 6, a0, a0 + 1.1 + spin * 1.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx, hy, r + 6, a0 + Math.PI, a0 + Math.PI + 0.9 + spin * 1.0); ctx.stroke();
    ctx.restore();
  }
  if (w.hitFlash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(w.hitFlash / 0.25, 0, 1) * 0.6;
    ctx.fillStyle = '#ffffff'; ellipse(ctx, hx, hy, r + 4, r + 4); ctx.fill(); ctx.restore();
  }
}

function drawAxeHead(ctx, hx, hy, ang, hr, spin, chargeCol) {
  const s = hr / 25;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(s, s);
  if (spin > 0.08) glow(ctx, chargeCol, 9 + 20 * spin);
  poly(ctx, [[-6, -5], [-30, 0], [-6, 5]]); ctx.fillStyle = '#c8d4f0'; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
  const blade = () => { ctx.beginPath(); ctx.moveTo(-6, -31); ctx.quadraticCurveTo(19, -20, 17, 0); ctx.quadraticCurveTo(19, 20, -6, 31); ctx.lineTo(-15, 23); ctx.quadraticCurveTo(-5, 11, -5, 0); ctx.quadraticCurveTo(-5, -11, -15, -23); ctx.closePath(); };
  const sg = cachedGrad(ctx, 'axeBlade', (c) => {
    const g = c.createLinearGradient(0, -32, 0, 32);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#cbd7f2'); g.addColorStop(0.52, '#95a6cf'); g.addColorStop(0.75, '#dbe5fb'); g.addColorStop(1, '#ffffff');
    return g;
  });
  blade(); ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 3; ctx.stroke();
  noGlow(ctx);
  ctx.beginPath(); ctx.moveTo(0, -27); ctx.quadraticCurveTo(13, -16, 12, 0); ctx.quadraticCurveTo(13, 16, 0, 27);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  if (spin > 0.3) {
    ctx.save(); glow(ctx, chargeCol, 10);
    ctx.beginPath(); ctx.moveTo(-6, -31); ctx.quadraticCurveTo(19, -20, 17, 0); ctx.quadraticCurveTo(19, 20, -6, 31);
    ctx.strokeStyle = rgba(chargeCol, 0.35 + 0.55 * spin); ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.roundRect(-15, -9, 12, 18, 3.5); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, -9, -4, 1.7, 1.7); ctx.fillStyle = '#fff3c4'; ctx.fill();
  ellipse(ctx, -9, 4, 1.7, 1.7); ctx.fill();
  ctx.restore();
}

function drawPickHead(ctx, hx, hy, ang, hr, spin, chargeCol) {
  const s = hr / 22;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(s, s);
  if (spin > 0.08) glow(ctx, chargeCol, 9 + 20 * spin);
  const pick = () => {
    ctx.beginPath();
    ctx.moveTo(-2, -25);
    ctx.quadraticCurveTo(10, -14, 7, 0);
    ctx.quadraticCurveTo(10, 14, -2, 25);
    ctx.quadraticCurveTo(2, 13, 0, 0);
    ctx.quadraticCurveTo(2, -13, -2, -25);
    ctx.closePath();
  };
  const sg = cachedGrad(ctx, 'pickBlade', (c) => {
    const g = c.createLinearGradient(-6, 0, 12, 0);
    g.addColorStop(0, '#8e9cc2'); g.addColorStop(0.6, '#e6eeff'); g.addColorStop(1, '#ffffff');
    return g;
  });
  pick(); ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
  noGlow(ctx);
  if (spin > 0.3) {
    ctx.save(); glow(ctx, chargeCol, 10);
    ctx.beginPath(); ctx.moveTo(-2, -25); ctx.quadraticCurveTo(10, -14, 7, 0); ctx.quadraticCurveTo(10, 14, -2, 25);
    ctx.strokeStyle = rgba(chargeCol, 0.35 + 0.55 * spin); ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.roundRect(-14, -8, 14, 16, 3.5); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 2.2; ctx.stroke();
  poly(ctx, [[-14, -6], [-24, -5], [-24, 5], [-14, 6]]); ctx.fillStyle = '#b9c4e2'; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, -7, 0, 2.2, 2.2); ctx.fillStyle = '#8ff5ff'; ctx.fill();
  ctx.restore();
}

/** Rumble Mallet: a heavy stone drum bound in bronze, rune face on the striking side. */
function drawMalletHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn) {
  const s = hr / 27;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(ang + Math.PI / 2); ctx.scale(s, s);
  if (spin > 0.08) glow(ctx, chargeCol, 10 + 20 * spin);
  // Bronze collar where the chain meets the head
  ctx.beginPath(); ctx.roundRect(-10, -36, 20, 14, 5); ctx.fillStyle = '#c98a3a'; ctx.fill(); ctx.strokeStyle = '#4a2a08'; ctx.lineWidth = 2.4; ctx.stroke();
  // Stone drum
  const g = cachedGrad(ctx, 'malletDrum', (c) => {
    const gr = c.createLinearGradient(-30, 0, 30, 0);
    gr.addColorStop(0, '#5a6488'); gr.addColorStop(0.45, '#a7b2d2'); gr.addColorStop(0.7, '#7c88ac'); gr.addColorStop(1, '#3d4564');
    return gr;
  });
  ctx.beginPath(); ctx.roundRect(-30, -24, 60, 48, 13); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 3.2; ctx.stroke();
  // Bronze bands
  for (const y of [-20, 12]) {
    ctx.beginPath(); ctx.roundRect(-31, y, 62, 8, 4); ctx.fillStyle = '#ffb347'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 2; ctx.stroke();
    for (const x of [-22, -8, 8, 22]) { ellipse(ctx, x, y + 4, 1.8, 1.8); ctx.fillStyle = '#fff0c0'; ctx.fill(); }
  }
  // Rune on the striking face
  ctx.save();
  if (!lowFx()) glow(ctx, chargeCol, 8 + 10 * spin);
  ctx.strokeStyle = revOn ? '#fff0b0' : '#ffe08a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 10); ctx.moveTo(-10, -4); ctx.lineTo(0, 4); ctx.lineTo(10, -4); ctx.moveTo(-7, 9); ctx.lineTo(7, 9); ctx.stroke();
  ctx.restore();
  // Stone crack details
  ctx.strokeStyle = 'rgba(17,21,44,0.55)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(-16, -2); ctx.lineTo(-20, 6); ctx.moveTo(18, -10); ctx.lineTo(24, -4); ctx.stroke();
  // Speed smear at high spin
  if (spin > 0.35) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(chargeCol, 0.2 + 0.4 * spin); ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 37, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 37, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Duskfang Glaive: a long curved moon blade with a violet edge. */
function drawGlaiveHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn) {
  const s = hr / 20;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(s, s);
  if (spin > 0.08) glow(ctx, chargeCol, 9 + 20 * spin);
  // Haft socket
  ctx.beginPath(); ctx.roundRect(-20, -8, 16, 16, 4); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, -12, -2, 1.8, 1.8); ctx.fillStyle = '#b388ff'; ctx.fill();
  // Crescent blade
  const blade = () => {
    ctx.beginPath();
    ctx.moveTo(-8, -33);
    ctx.quadraticCurveTo(30, -24, 34, 2);
    ctx.quadraticCurveTo(28, 26, -8, 33);
    ctx.quadraticCurveTo(4, 18, 6, 2);
    ctx.quadraticCurveTo(4, -16, -8, -33);
    ctx.closePath();
  };
  const g = cachedGrad(ctx, 'glaiveBlade', (c) => {
    const gr = c.createLinearGradient(-10, -30, 30, 24);
    gr.addColorStop(0, '#f4f0ff'); gr.addColorStop(0.45, '#b9c4ee'); gr.addColorStop(1, '#6a5ac0');
    return gr;
  });
  blade(); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#241a52'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
  noGlow(ctx);
  // Moonlit inner edge
  ctx.beginPath(); ctx.moveTo(-2, -26); ctx.quadraticCurveTo(22, -17, 25, 2); ctx.quadraticCurveTo(21, 18, -2, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke();
  // Rune groove
  ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(14, -4); ctx.lineTo(10, 4); ctx.lineTo(16, 12);
  ctx.strokeStyle = 'rgba(179,136,255,0.85)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  if (spin > 0.3) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(chargeCol, 0.4 + 0.5 * spin); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -33); ctx.quadraticCurveTo(30, -24, 34, 2); ctx.quadraticCurveTo(28, 26, -8, 33); ctx.stroke();
    ctx.restore();
  }
  if (revOn) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,224,138,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-8, -33); ctx.quadraticCurveTo(30, -24, 34, 2); ctx.quadraticCurveTo(28, 26, -8, 33); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* ---------------------- weapon head sprite cache (Step 3) ---------------------- */

// The head art only changes with the spin bucket, reversal state and quality
// tier, so each variant is drawn to a small offscreen canvas once and then
// placed with one rotated drawImage per frame.
const HEAD_BUCKETS = 10;
const HEAD_SPRITES = new Map();
const HEAD_BOUNDS = new Map();
const SWORD_LEN_REF = 175;
let headProbe = null;

function headCall(ctx, W, w, hx, hy, ang, hr, spin, chargeCol, revOn, second) {
  if (W.id === 'axe') drawAxeHead(ctx, hx, hy, ang, hr, spin, chargeCol);
  else if (W.id === 'pickaxe') drawPickHead(ctx, hx, hy, ang, hr, spin, chargeCol);
  else if (W.id === 'mallet') drawMalletHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn);
  else if (W.id === 'glaive') drawGlaiveHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn);
  else if (W.id === 'clackers') drawClackerBall(ctx, w, hx, hy, hr, !!second, spin, revOn);
  else drawBall(ctx, W, w, hx, hy, hr, spin, chargeCol);
}

function headFakeW() {
  return { angle: 0, angle2: 0, hitFlash: 0, _t: 0, omega: 1, dir: 1 };
}

/** One-time bounds scan for a weapon head (or the sword blade) at default size. */
function headBoundsFor(W, second) {
  const key = `${W.id}|${second ? 1 : 0}`;
  let b = HEAD_BOUNDS.get(key);
  if (b) return b;
  const S = 420, O = 210, OX = W.blade ? 40 : O;
  if (!headProbe) headProbe = document.createElement('canvas');
  if (headProbe.width !== S) { headProbe.width = S; headProbe.height = S; }
  const pc = headProbe.getContext('2d', { willReadFrequently: true });
  const fw = headFakeW();
  const swordW = { root: { x: 0, y: 0 }, head: { x: SWORD_LEN_REF, y: 0 } };
  const probes = [[0.05, false], [0.55, false], [0.55, true], [0.95, false]];
  let x0 = O, y0 = O, x1 = -O, y1 = -O;
  for (const [sp, rev] of probes) {
    pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, S, S);
    pc.setTransform(1, 0, 0, 1, OX, O);
    pc.save();
    try {
      const col = rev ? '#ffd166' : tierCol(sp);
      if (W.blade) drawSwordBlade(pc, swordW, W.headRadius, sp, col, rev);
      else headCall(pc, W, fw, 0, 0, 0, W.headRadius, sp, col, rev, second);
    } catch { /* keep the bounds of the other probes */ }
    pc.restore();
    let img;
    try { img = pc.getImageData(0, 0, S, S).data; } catch { continue; }
    for (let y = 0; y < S; y += 2) {
      const row = y * S * 4;
      for (let x = 0; x < S; x += 2) {
        if (img[row + x * 4 + 3] > 6) {
          const lx = x - OX, ly = y - O;
          if (lx < x0) x0 = lx; if (lx > x1) x1 = lx;
          if (ly < y0) y0 = ly; if (ly > y1) y1 = ly;
        }
      }
    }
  }
  const pad = 14;
  b = { x0: Math.floor(x0 - pad), y0: Math.floor(y0 - pad), x1: Math.ceil(x1 + pad), y1: Math.ceil(y1 + pad) };
  HEAD_BOUNDS.set(key, b);
  return b;
}

/** Pre-rendered head sprite for the current weapon, spin bucket and reversal state. */
function headSprite(W, second, spin, revOn, tier) {
  if (typeof document === 'undefined') return null;
  const bucket = Math.min(HEAD_BUCKETS - 1, Math.floor(Math.max(0, Math.min(1, spin)) * HEAD_BUCKETS));
  const res = tier >= 2 ? 2 : tier >= 1 ? 1.5 : 1.25;
  const key = `${W.id}|${second ? 1 : 0}|${revOn ? 1 : 0}|${bucket}|${res}|${tier}`;
  if (HEAD_SPRITES.has(key)) return HEAD_SPRITES.get(key);
  if (HEAD_SPRITES.size > 90) HEAD_SPRITES.clear();
  const b = headBoundsFor(W, second);
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(bw * res)); cv.height = Math.max(1, Math.ceil(bh * res));
  const x = cv.getContext('2d');
  const spinRep = (bucket + 0.5) / HEAD_BUCKETS;
  const colRep = revOn ? '#ffd166' : tierCol(spinRep);
  let sp = null;
  try {
    x.setTransform(res, 0, 0, res, -b.x0 * res, -b.y0 * res);
    if (W.blade) drawSwordBlade(x, { root: { x: 0, y: 0 }, head: { x: SWORD_LEN_REF, y: 0 } }, W.headRadius, spinRep, colRep, revOn);
    else headCall(x, W, headFakeW(), 0, 0, 0, W.headRadius, spinRep, colRep, revOn, second);
    sp = { cv, x0: b.x0, y0: b.y0, w: bw, h: bh };
  } catch { sp = null; }
  HEAD_SPRITES.set(key, sp);
  return sp;
}

function drawHeadCached(ctx, w, W, hx, hy, ang, second, spin, hr, revOn, tier) {
  const sp = headSprite(W, second, spin, revOn, tier);
  if (!sp) return false;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  const k = hr / W.headRadius;
  if (k !== 1) ctx.scale(k, k);
  ctx.drawImage(sp.cv, sp.x0, sp.y0, sp.w, sp.h);
  ctx.restore();
  // Ball heads keep their hit flash live so it can fade every frame.
  if (w.hitFlash > 0 && (W.id === 'mace' || W.id === 'clackers')) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(w.hitFlash / 0.25, 0, 1) * 0.65;
    ctx.fillStyle = '#ffffff'; ellipse(ctx, hx, hy, hr + 4, hr + 4); ctx.fill(); ctx.restore();
  }
  return true;
}

function drawSwordCached(ctx, w, W, hr, spin, revOn, tier) {
  const rx = w.root.x, ry = w.root.y;
  const dx = w.head.x - rx, dy = w.head.y - ry;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const sp = headSprite(W, false, spin, revOn, tier);
  if (!sp) { drawSwordBlade(ctx, w, hr, spin, revOn ? '#ffd166' : tierCol(spin), revOn); return; }
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(ang);
  ctx.scale(len / SWORD_LEN_REF, hr / W.headRadius);
  ctx.drawImage(sp.cv, sp.x0, sp.y0, sp.w, sp.h);
  ctx.restore();
}

/* ---------------------------- whole weapon ---------------------------- */

export function drawWeapon(ctx, g, wArg = null) {
  // wArg lets the renderer draw the Twin Wield off-hand weapon with the same art.
  const w = wArg || g.weapon;
  const off = w !== g.weapon;
  const W = w.def;
  const t = g.time;
  w._t = t;
  const spin = w.spin;
  const revOn = w.reversalT > 0;
  const chargeCol = revOn ? '#ffd166' : tierCol(spin);
  const hr = w.headR || W.headRadius;
  const tier = fxTier();
  const wide = W.id === 'axe' || W.id === 'pickaxe' || W.id === 'mallet' || W.id === 'glaive' || W.id === 'sword';
  const look = (g.run && g.run.heroLook) || defaultHeroLook();

  // The hero's arms reach from the body to the hand grip. Armor and gloves
  // change how the sleeves and hands look.
  drawHeroArms(ctx, g, look, w, off);

  // Trails: a smooth layered ribbon that brightens with momentum.
  const drawTrail = (pts, alt = false) => {
    if (!pts || pts.length < 2) return;
    const col = revOn ? '#ffd166' : W.id === 'clackers' ? (alt ? '#6fd0ff' : '#8ff8e6') : W.id === 'glaive' ? '#c9a8ff' : tierCol(spin);
    const mid = Math.floor(pts.length * 0.55);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const allLayers = wide
      ? [[20, 0.08 + 0.08 * spin], [13, 0.13 + 0.11 * spin], [6, 0.24 + 0.17 * spin]]
      : [[15, 0.09 + 0.09 * spin], [10, 0.16 + 0.12 * spin], [5, 0.26 + 0.2 * spin]];
    // Low quality draws one ribbon, Medium two, High all three.
    const layers = tier >= 2 ? allLayers : tier === 1 ? allLayers.slice(1) : [[wide ? 11 : 8, 0.26 + 0.2 * spin]];

    for (const [lw, al] of layers) {
      if (tier > 0 && mid > 1) {
        ctx.strokeStyle = rgba(col, al * 0.42); ctx.lineWidth = lw * 0.8;
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i <= mid && i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      const start = Math.max(0, mid - 1);
      ctx.strokeStyle = rgba(col, al); ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(pts[start].x, pts[start].y);
      for (let i = start + 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawTrail(w.trail);
  if (w.head2) drawTrail(w.trail2, true);

  // Floppy chain: every weapon uses the same bending chain.
  const drawChain = (pts) => {
    if (!pts || pts.length < 2) return;
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (spin > 0.25 && !lowFx()) {
      ctx.save(); glow(ctx, chargeCol, 8 + 10 * spin);
      trace(); ctx.strokeStyle = '#2a1438'; ctx.lineWidth = 10.5; ctx.stroke();
      ctx.restore();
    }
    trace(); ctx.strokeStyle = '#26123f'; ctx.lineWidth = 10.5; ctx.stroke();
    let chGrad;
    if (fxTier() === 0) {
      // Low quality: one solid chain color instead of a fresh gradient each frame.
      chGrad = W.chainA || '#ffcf7a';
    } else {
      chGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      chGrad.addColorStop(0, W.chainA || '#ffcf7a');
      chGrad.addColorStop(1, W.chainB || '#ff7a59');
    }
    trace(); ctx.strokeStyle = chGrad; ctx.lineWidth = 6; ctx.stroke();
    trace(); ctx.strokeStyle = 'rgba(255,246,220,0.5)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 9]); ctx.lineDashOffset = -t * 30; ctx.stroke(); ctx.setLineDash([]);
    for (const idx of [2, 4, 6]) {
      if (!pts[idx]) continue;
      ellipse(ctx, pts[idx].x, pts[idx].y, 4.2, 4.2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3300'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  };

  const drawHead = (hx, hy, ang, second) => {
    if (W.id === 'sword') return;
    if (drawHeadCached(ctx, w, W, hx, hy, ang, second, spin, hr, revOn, tier)) return;
    if (W.id === 'axe') drawAxeHead(ctx, hx, hy, ang, hr, spin, chargeCol);
    else if (W.id === 'pickaxe') drawPickHead(ctx, hx, hy, ang, hr, spin, chargeCol);
    else if (W.id === 'mallet') drawMalletHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn);
    else if (W.id === 'glaive') drawGlaiveHead(ctx, hx, hy, ang, hr, spin, chargeCol, revOn);
    else if (W.id === 'clackers') drawClackerBall(ctx, w, hx, hy, hr, !!second, spin, revOn);
    else if (W.id === 'sword') { /* the blade is drawn whole, tip included */ }
    else drawBall(ctx, W, w, hx, hy, hr, spin, chargeCol);
  };

  ctx.save();
  if (W.blade) {
    drawSwordCached(ctx, w, W, hr, spin, revOn, tier);
  } else if (W.dualHead) {
    drawChain(w.points2);
    drawChain(w.points);
  } else {
    drawChain(w.points);
  }

  const angles = w.pointAngles || [];
  const endAng = angles.length ? angles[angles.length - 1] : w.angle;
  drawHead(w.head.x, w.head.y, endAng, false);
  if (w.head2) {
    const a2 = w.pointAngles2 && w.pointAngles2.length ? w.pointAngles2[w.pointAngles2.length - 1] : w.angle + Math.PI;
    drawHead(w.head2.x, w.head2.y, a2, true);
  }

  // Stun stars orbiting the head(s)
  if (w.stun > 0) {
    const k = clamp(w.stun / (w.clankT > 0 ? Math.max(0.1, w.clankWindow) : 0.58), 0, 1);
    const drawStars = (hx, hy) => {
      ctx.save();
      ctx.globalAlpha = k;
      for (let i = 0; i < 3; i++) {
        const a = t * 8 + i * (TAU / 3);
        const sx = hx + Math.cos(a) * (hr + 12);
        const sy = hy - 8 + Math.sin(a) * 9;
        starPath(ctx, sx, sy, 6, 2.6, 5, a);
        ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.strokeStyle = '#4a3000'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.restore();
    };
    drawStars(w.head.x, w.head.y);
    if (w.head2) drawStars(w.head2.x, w.head2.y);
  }

  // Clank recovery window: timer ring plus the spin flip the hero must press now.
  if (!off && w.clankT > 0 && g.state === 'playing') {
    const frac = clamp(w.clankT / Math.max(0.05, w.clankWindow), 0, 1);
    const px = g.player.x, py = g.player.y;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8,27,42,0.7)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(px, py, 44, -Math.PI / 2, -Math.PI / 2 + TAU); ctx.stroke();
    ctx.strokeStyle = '#8ff5ff'; ctx.lineWidth = 4.5;
    if (!lowFx()) glow(ctx, '#8ff5ff', 10);
    ctx.beginPath(); ctx.arc(px, py, 44, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    ctx.shadowBlur = 0;
    const pulse = 1 + 0.12 * Math.sin(t * 22);
    const lbl = w.clankDir > 0 ? '↻' : '↺';
    ctx.translate(px, py - 62);
    ctx.scale(pulse, pulse);
    ctx.font = `34px ${BANGERS}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6,30,46,0.92)'; ctx.lineWidth = 7; ctx.strokeText(lbl, 0, 0);
    ctx.fillStyle = '#8ff5ff'; ctx.fillText(lbl, 0, 0);
    ctx.restore();
  }

  // Reversal backswing window: gold ring with a countdown arc and two turning arrows.
  if (!off && w.reversalT > 0 && g.state === 'playing') {
    const win = Math.max(0.2, g.stats.reversalWindow ?? 0.5);
    const frac = clamp(w.reversalT / win, 0, 1);
    const px = g.player.x, py = g.player.y;
    const pulse = 1 + 0.05 * Math.sin(t * 16);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(58,40,6,0.65)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(px, py, 37, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
    if (!lowFx()) glow(ctx, '#ffd166', 10);
    ctx.beginPath(); ctx.arc(px, py, 37, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    ctx.shadowBlur = 0;
    for (const s of [1, -1]) {
      const a0 = -0.55 + Math.sin(t * 6) * 0.16;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(s, 1);
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 50 * pulse, a0, a0 + 0.85); ctx.stroke();
      const ax = Math.cos(a0 + 0.85) * 50 * pulse, ay = Math.sin(a0 + 0.85) * 50 * pulse;
      ctx.translate(ax, ay); ctx.rotate(a0 + 0.85 + Math.PI / 2);
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5.2); ctx.lineTo(-4, 5.2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Fragile handle warning glow (both handles on dual-head weapons)
  if (w.handleFlash > 0) {
    const k = clamp(w.handleFlash / 0.28, 0, 1);
    const glowHandle = (hp) => {
      if (!hp || hp.length < 2) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = rgba('#ff6b3d', 0.7 * k); ctx.lineWidth = 15;
      if (!lowFx()) glow(ctx, '#ff6b3d', 14);
      ctx.beginPath(); ctx.moveTo(hp[0].x, hp[0].y);
      for (let i = 1; i < hp.length; i++) ctx.lineTo(hp[i].x, hp[i].y);
      ctx.stroke();
      ctx.restore();
    };
    glowHandle(w.handlePoints);
    if (w.head2) glowHandle(w.handlePoints2);
  }

  // Gloved hands closed around the grip (the look follows the equipped gloves)
  drawHeroHands(ctx, g, look, w, off);
  ctx.restore();
}

/* ------------------------- friendly crescent wave ------------------------- */

/** Duskfang Glaive crescent shot (kind 'wave'). */
export function drawWaveShot(ctx, pr, t) {
  const k = clamp(pr.life / Math.max(0.01, pr.maxLife || 0.85), 0, 1);
  ctx.save();
  ctx.translate(pr.x, pr.y);
  ctx.rotate(pr.angle || 0);
  ctx.globalCompositeOperation = 'lighter';
  // Motion ribbons behind
  for (let i = 1; i <= 2; i++) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba('#b388ff', 0.28 * k / i + 0.1);
    ctx.lineWidth = 5 - i * 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-i * 14, 0, 26, -1.05, 1.05); ctx.stroke();
    ctx.restore();
  }
  ctx.save(); glow(ctx, '#c9a8ff', 16);
  ctx.beginPath();
  ctx.moveTo(-6, -28);
  ctx.quadraticCurveTo(26, -20, 28, 0);
  ctx.quadraticCurveTo(26, 20, -6, 28);
  ctx.quadraticCurveTo(10, 14, 12, 0);
  ctx.quadraticCurveTo(10, -14, -6, -28);
  ctx.closePath();
  const g = cachedGrad(ctx, 'waveShot', (c) => {
    const gr = c.createLinearGradient(-8, 0, 28, 0);
    gr.addColorStop(0, '#7a5cff'); gr.addColorStop(0.55, '#e3d4ff'); gr.addColorStop(1, '#ffffff');
    return gr;
  });
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // Sparkle core
  ctx.fillStyle = `rgba(255,255,255,${0.5 * k})`;
  starPath(ctx, 10, 0, 6, 2, 4, t * 8);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------ Starfall ------------------------------ */

/** Falling star marker and impact burst. strike: {x, y, r, delay, t, color}. */
export function drawStrike(ctx, s, t) {
  const col = s.color || '#ffd166';
  const r = s.r || 96;
  if (s.t < s.delay) {
    const p = clamp(s.t / s.delay, 0, 1);
    ctx.save();
    ctx.translate(s.x, s.y);
    // Target circle
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = rgba(col, 0.05 + 0.1 * p); ctx.fill();
    ctx.setLineDash([16, 10]); ctx.lineDashOffset = -t * 70;
    ctx.strokeStyle = rgba('#fff1c4', 0.45 + 0.5 * p); ctx.lineWidth = 3.4; ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(0, 0, r * p, 0, TAU);
    ctx.strokeStyle = rgba(col, 0.55 + 0.3 * p); ctx.lineWidth = 2.4; ctx.stroke();
    // Crosshair ticks
    ctx.strokeStyle = rgba(col, 0.7); ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r * 0.62), Math.sin(a) * (r * 0.62)); ctx.lineTo(Math.cos(a) * (r * 0.76), Math.sin(a) * (r * 0.76)); ctx.stroke();
    }
    ctx.restore();
    // Falling star
    const fall = 1 - p;
    const sx = s.x - 90 * fall, sy = s.y - fall * fall * 620;
    ctx.save();
    ctx.translate(sx, sy);
    const tg = cachedGrad(ctx, 'strikeTrail', (c) => {
      const gr = c.createLinearGradient(0, 0, 130, -170);
      gr.addColorStop(0, rgba('#fff6d0', 0.9)); gr.addColorStop(1, rgba('#ffb347', 0));
      return gr;
    });
    ctx.strokeStyle = tg; ctx.lineWidth = 12 + p * 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(130, -170); ctx.stroke();
    ctx.save(); glow(ctx, col, 26);
    const g = cachedGrad(ctx, 'strikeCore', (c) => {
      const gr = c.createRadialGradient(-4, -4, 2, 0, 0, 18);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#ffe38a'); gr.addColorStop(1, '#ff8a3d');
      return gr;
    });
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.restore();
    ctx.restore();
  } else {
    const k = clamp(1 - (s.t - s.delay) / 0.32, 0, 1);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalAlpha = k;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fff1c4'; ctx.lineWidth = 10 * k + 3;
    ctx.beginPath(); ctx.arc(0, 0, r * (0.35 + 0.75 * (1 - k)), 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(col, 0.8); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r * (0.2 + 0.7 * (1 - k)), 0, TAU); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10 + 0.3;
      ctx.strokeStyle = rgba('#ffe38a', 0.8 * k); ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); ctx.lineTo(Math.cos(a) * r * (0.85 + 0.25 * (1 - k)), Math.sin(a) * r * (0.85 + 0.25 * (1 - k))); ctx.stroke();
    }
    ctx.restore();
  }
}
