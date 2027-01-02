/* Procedural hero: made once per run from the run seed. */
import { TAU, clamp, rpick } from '../utils.js';
import { ellipse, poly, starPath, shade, glow, cachedGrad } from './draw.js';

const PALETTES = [
  { id: 'azure', body: ['#86efff', '#36b7f5', '#1f7cda'], dark: '#0d2f66', trim: '#ffd166', cape: ['#ff6b7d', '#c92f4a'], capeLine: '#5c1230' },
  { id: 'crimson', body: ['#ffb199', '#ff6b6b', '#c92f4a'], dark: '#4a0f1c', trim: '#ffe08a', cape: ['#ffe08a', '#e09a1e'], capeLine: '#5c3a05' },
  { id: 'emerald', body: ['#c6ffb0', '#5fe08a', '#1f9a5c'], dark: '#0b3a22', trim: '#ffe066', cape: ['#ffd166', '#e09a1e'], capeLine: '#5c3a05' },
  { id: 'violet', body: ['#e3ccff', '#a27bff', '#5b34c9'], dark: '#1c0d4a', trim: '#7dffcf', cape: ['#7dffcf', '#18a08a'], capeLine: '#084238' },
  { id: 'amber', body: ['#ffe9a8', '#ffb347', '#d96a12'], dark: '#4a2200', trim: '#fff3c4', cape: ['#ff8a5c', '#c9421e'], capeLine: '#5a1a08' },
  { id: 'obsidian', body: ['#c2cbe6', '#5a6688', '#2b3352'], dark: '#0c1024', trim: '#ff8a5c', cape: ['#ff8a5c', '#b33a1c'], capeLine: '#4a160a' },
  { id: 'coral', body: ['#ffd7e2', '#ff7fa3', '#c93a6c'], dark: '#4a0f2c', trim: '#9ff5ff', cape: ['#9ff5ff', '#2a9ad6'], capeLine: '#0b3454' },
  { id: 'mint', body: ['#d6fff4', '#5fe6cf', '#1f9a94'], dark: '#08403e', trim: '#ff9fd0', cape: ['#ff9fd0', '#c9428e'], capeLine: '#4a0f34' },
  { id: 'royal', body: ['#bfd4ff', '#5a7bff', '#2438b8'], dark: '#0c1450', trim: '#ffd166', cape: ['#b388ff', '#5b34c9'], capeLine: '#1c0d4a' },
  { id: 'copper', body: ['#ffd9b0', '#e08a4a', '#9a4a1c'], dark: '#3e1a08', trim: '#8ff5ff', cape: ['#8ff5ff', '#1e86b8'], capeLine: '#06304a' },
];

const HEADS = ['helm', 'hood', 'horned', 'crown', 'mushroom', 'knight'];
const CRESTS = ['plume', 'plume', 'fin', 'antenna', 'flames', 'ears', 'none'];
const EMBLEMS = ['star', 'bolt', 'drop', 'eye', 'moon', 'gem'];
const CAPES = ['long', 'long', 'short', 'none'];
const EYE_COLORS = ['#ffffff', '#ffe066', '#9ff5ff', '#ffb3d1', '#b9ffdd'];

/** Build a hero look from a seeded rng (call once per run). */
export function makeHeroLook(rng) {
  const pal = rpick(rng, PALETTES);
  const head = rpick(rng, HEADS);
  let crest = rpick(rng, CRESTS);
  if (head === 'hood' || head === 'mushroom') crest = crest === 'plume' ? 'none' : crest;
  const capeType = rpick(rng, CAPES);
  return {
    pal: pal.id,
    body: pal.body.slice(),
    dark: pal.dark,
    trim: pal.trim,
    capeA: pal.cape[0],
    capeB: pal.cape[1],
    capeLine: pal.capeLine,
    head,
    crest: head === 'knight' ? (crest === 'plume' ? 'plume' : 'none') : crest,
    emblem: rpick(rng, EMBLEMS),
    cape: capeType,
    eye: rpick(rng, EYE_COLORS),
    size: 0.92 + rng() * 0.16,
    blush: rng() < 0.45,
  };
}

/** Fallback look if a save or test run has none. */
export function defaultHeroLook() {
  return makeHeroLook(() => 0.42);
}

/** Floppy cape or scarf that trails opposite facing. Drawn before the body. */
export function drawHeroCape(ctx, p, look, t, moveK) {
  if (look.cape === 'none') return;
  const short = look.cape === 'short';
  const mk = Math.min(2.1, moveK + (p.dashT > 0 ? 0.85 : 0));
  ctx.save();
  ctx.translate(p.x, p.y + 3 + Math.sin(p.walkT) * 1.3);
  ctx.rotate(Math.atan2(p.faceY, p.faceX));
  const wave = Math.sin(p.walkT * 1.4) * (2 + mk * 2.5);
  const len = short ? 16 : 29;
  moveK = mk;
  const cg = cachedGrad(ctx, `cape|${look.capeA}|${look.capeB}|${len}`, (c) => {
    const g = c.createLinearGradient(-8, 0, -len, 0);
    g.addColorStop(0, look.capeA); g.addColorStop(1, look.capeB);
    return g;
  });
  if (short) {
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.quadraticCurveTo(-13, -7 + wave, -len - moveK * 4, wave); ctx.quadraticCurveTo(-12, 5 + wave, -6, 6); ctx.closePath();
  } else {
    ctx.beginPath(); ctx.moveTo(-7, -9); ctx.quadraticCurveTo(-19, -11 + wave, -len - moveK * 5.5, wave * 1.2); ctx.quadraticCurveTo(-19, 10 + wave, -7, 9); ctx.closePath();
  }
  ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

/* ------------------------------ head gear ------------------------------ */

function drawCrestBack(ctx, look, moveK) {
  const pw = Math.sin(ctx._walkT * 1.1 + 0.6) * (1.5 + moveK * 2.2);
  const c = look.crest;
  if (c === 'plume') {
    for (let i = 2; i >= 0; i--) {
      const px = -3 - i * 7.5;
      const py = -16 - i * 3.2 + pw * (0.4 + i * 0.3) + i * i * 0.7;
      const pr = 6.4 - i * 0.9;
      ellipse(ctx, px, py, pr, pr); ctx.fillStyle = i === 0 ? look.capeA : look.capeB; ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 2; ctx.stroke();
    }
  } else if (c === 'ears') {
    for (const s of [-1, 1]) {
      poly(ctx, [[s * 5 - 3, -14], [s * 9 - 2 - s * 3, -32 + pw * 0.6], [s * 5 + 5, -15]]);
      ctx.fillStyle = look.body[1]; ctx.fill(); ctx.strokeStyle = look.dark; ctx.lineWidth = 2; ctx.stroke();
      poly(ctx, [[s * 5 - 1, -15], [s * 8 - 2 - s * 2, -27 + pw * 0.5], [s * 5 + 2.5, -15]]);
      ctx.fillStyle = look.capeA; ctx.fill();
    }
  } else if (c === 'fin') {
    poly(ctx, [[-12, -12], [-2, -27 + pw * 0.5], [8, -13], [2, -16], [-4, -13]]);
    ctx.fillStyle = look.capeA; ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 2; ctx.stroke();
  } else if (c === 'antenna') {
    for (const [ox, tip] of [[-4, -25], [4, -23]]) {
      ctx.strokeStyle = look.dark; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox, -15); ctx.quadraticCurveTo(ox - 2, -21, ox - 1 + sgn(ox) * 2 + pw * 0.3, tip); ctx.stroke();
      ellipse(ctx, ox - 1 + sgn(ox) * 2 + pw * 0.3, tip, 3.2, 3.2); ctx.fillStyle = look.trim; ctx.fill(); ctx.strokeStyle = look.dark; ctx.lineWidth = 1.6; ctx.stroke();
    }
  } else if (c === 'flames') {
    for (let i = 0; i < 3; i++) {
      const fx = -2 - i * 6, fh = 13 - i * 2, fl = Math.sin(ctx._walkT * 8 + i * 1.7) * 1.6;
      ctx.beginPath(); ctx.moveTo(fx - 4.5, -14); ctx.quadraticCurveTo(fx - 3 + fl, -14 - fh * 0.6, fx - 1 + fl * 0.6, -14 - fh); ctx.quadraticCurveTo(fx + 2 + fl, -14 - fh * 0.5, fx + 4.5, -14); ctx.closePath();
      ctx.fillStyle = i === 0 ? look.trim : look.capeA; ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 1.8; ctx.stroke();
    }
  }
}
function sgn(v) { return v < 0 ? -1 : 1; }

function drawHeadGear(ctx, look, t) {
  const [b0, b1, b2] = look.body;
  const dk = look.dark;
  const head = look.head;
  if (head === 'helm') {
    // Classic round helm: face plate over the body edge, nose guard and brow band.
    ctx.beginPath(); ctx.arc(0, 0, 16.2, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath();
    const g = cachedGrad(ctx, `helm|${b0}|${b1}`, (c) => {
      const gr = c.createLinearGradient(0, -17, 0, -2); gr.addColorStop(0, shade(b0, 0.25)); gr.addColorStop(1, shade(b1, -0.1));
      return gr;
    });
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = dk; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-3.3, -10.5, 6.6, 13, 3); ctx.fillStyle = look.trim; ctx.fill(); ctx.strokeStyle = shade(look.trim, -0.55); ctx.lineWidth = 1.8; ctx.stroke();
    ellipse(ctx, -11, -5, 2, 2); ctx.fillStyle = look.trim; ctx.fill();
    ellipse(ctx, 11, -5, 2, 2); ctx.fill();
  } else if (head === 'hood') {
    // Hood shell over the top and sides, with a pointed tip leaning back.
    ctx.beginPath();
    ctx.moveTo(-17.5, 2);
    ctx.quadraticCurveTo(-19, -15, -6, -19);
    ctx.quadraticCurveTo(-2, -27, -14, -33);
    ctx.quadraticCurveTo(6, -30, 9, -18);
    ctx.quadraticCurveTo(19, -13, 17.5, 2);
    ctx.quadraticCurveTo(17, -9, 12, -11);
    ctx.quadraticCurveTo(0, -15, -12, -11);
    ctx.quadraticCurveTo(-17, -9, -17.5, 2);
    ctx.closePath();
    const g = cachedGrad(ctx, `hood|${b1}|${b2}`, (c) => {
      const gr = c.createLinearGradient(0, -30, 0, 2); gr.addColorStop(0, shade(b1, 0.1)); gr.addColorStop(1, b2);
      return gr;
    });
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = dk; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -11); ctx.quadraticCurveTo(0, -15, 12, -11);
    ctx.strokeStyle = look.trim; ctx.lineWidth = 2.6; ctx.stroke();
    // Cloak clasp
    ellipse(ctx, 0, -11, 2.6, 2.6); ctx.fillStyle = look.trim; ctx.fill(); ctx.strokeStyle = shade(look.trim, -0.5); ctx.lineWidth = 1.4; ctx.stroke();
  } else if (head === 'horned') {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 8, -13);
      ctx.quadraticCurveTo(s * 19, -19, s * 16, -31);
      ctx.quadraticCurveTo(s * 11, -22, s * 3, -15); ctx.closePath();
      ctx.fillStyle = '#f1e3c2'; ctx.fill(); ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 15.5, -29.5); ctx.quadraticCurveTo(s * 18, -22, s * 12, -16);
      ctx.strokeStyle = shade(look.trim, -0.2); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.beginPath(); ctx.roundRect(-15, -15, 30, 6, 3); ctx.fillStyle = look.trim; ctx.fill(); ctx.strokeStyle = shade(look.trim, -0.55); ctx.lineWidth = 1.8; ctx.stroke();
  } else if (head === 'crown') {
    poly(ctx, [[-11, -12], [-13, -24], [-5, -18], [0, -28], [5, -18], [13, -24], [11, -12]]);
    const g = cachedGrad(ctx, 'crown', (c) => {
      const gr = c.createLinearGradient(0, -28, 0, -12); gr.addColorStop(0, '#fff0a0'); gr.addColorStop(1, '#d79b1e');
      return gr;
    });
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2.2; ctx.stroke();
    ellipse(ctx, 0, -16, 2.3, 2.3); ctx.fillStyle = look.capeB; ctx.fill(); ctx.strokeStyle = dk; ctx.lineWidth = 1.2; ctx.stroke();
    ellipse(ctx, -8, -15, 1.5, 1.5); ctx.fillStyle = look.trim; ctx.fill();
    ellipse(ctx, 8, -15, 1.5, 1.5); ctx.fill();
  } else if (head === 'mushroom') {
    // Big mushroom cap with spots.
    ctx.beginPath(); ctx.ellipse(0, -13, 21, 12, 0, Math.PI, TAU); ctx.closePath();
    const g = cachedGrad(ctx, `mush|${look.capeA}|${look.capeB}`, (c) => {
      const gr = c.createLinearGradient(0, -25, 0, -13); gr.addColorStop(0, look.capeA); gr.addColorStop(1, look.capeB);
      return gr;
    });
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-15, -14, 30, 4, 2); ctx.fillStyle = shade('#fff3e0', 0.1); ctx.fill(); ctx.strokeStyle = look.capeLine; ctx.lineWidth = 1.6; ctx.stroke();
    for (const [sx, sy, sr] of [[-9, -19, 3.2], [3, -22, 2.6], [11, -17, 2.8], [-1, -16, 1.8]]) {
      ellipse(ctx, sx, sy, sr, sr * 0.85); ctx.fillStyle = '#fff6ea'; ctx.fill();
    }
  } else { // knight: full bucket helm with glowing visor slit
    ctx.beginPath(); ctx.arc(0, 0, 16.2, 0, TAU);
    const g = cachedGrad(ctx, `knight|${b0}|${b1}|${b2}`, (c) => {
      const gr = c.createLinearGradient(0, -17, 0, 17); gr.addColorStop(0, shade(b0, 0.15)); gr.addColorStop(0.5, b1); gr.addColorStop(1, b2);
      return gr;
    });
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = dk; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-11, -6, 22, 7.5, 3.5); ctx.fillStyle = '#0d1228'; ctx.fill(); ctx.strokeStyle = dk; ctx.lineWidth = 2; ctx.stroke();
    ctx.save();
    if (typeof ctx.shadowBlur === 'number') glow(ctx, look.eye, 8);
    ellipse(ctx, -4.4, -2.2, 2.4, 2.1); ctx.fillStyle = look.eye; ctx.fill();
    ellipse(ctx, 4.4, -2.2, 2.4, 2.1); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = look.trim; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, -6); ctx.moveTo(0, 1.5); ctx.lineTo(0, 8); ctx.stroke();
    for (const y of [5, 8.5]) { ctx.beginPath(); ctx.moveTo(-5, y); ctx.lineTo(5, y); ctx.strokeStyle = rgbaDark(dk, 0.8); ctx.lineWidth = 1.8; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, -1, 13.2, Math.PI * 1.12, Math.PI * 1.42); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
  }
}
function rgbaDark(hex, a) { return hex; }

/* ------------------------------- body ------------------------------- */

/** Draw the hero body at (p.x, p.y + bob). Caller handles shadow, buffs, alpha. */
export function drawHero(ctx, p, look, t, moveK) {
  ctx._walkT = p.walkT;
  const flip = p.faceX < -0.05 ? -1 : 1;
  const mk = Math.max(0, moveK || 0);
  const dashK = p.dashT > 0 ? 1 : 0;
  const bob = Math.sin(p.walkT) * 1.3 * Math.min(1, mk + 0.15);
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  // Lean into movement; stretch along the dash direction during a dash burst.
  ctx.rotate(clamp(mk, 0, 1.2) * 0.07 + dashK * 0.1);
  const stretch = 1 + dashK * 0.16;
  const pinch = 1 - dashK * 0.09;
  ctx.scale(flip * look.size * stretch, look.size * pinch);

  // Feet
  const step = Math.sin(p.walkT) * 2.2 * Math.min(1, mk);
  ellipse(ctx, -7, 15.5 + step, 5.2, 3.6); ctx.fillStyle = shade(look.dark, 0.15); ctx.fill(); ctx.strokeStyle = look.dark; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 7, 15.5 - step, 5.2, 3.6); ctx.fill(); ctx.stroke();

  // Crest behind the body (plume, ears, fin...)
  drawCrestBack(ctx, look, moveK);

  // Body
  const bg = cachedGrad(ctx, `body|${look.body[0]}|${look.body[1]}|${look.body[2]}`, (c) => {
    const g = c.createLinearGradient(-10, -16, 10, 16);
    g.addColorStop(0, look.body[0]); g.addColorStop(0.55, look.body[1]); g.addColorStop(1, look.body[2]);
    return g;
  });
  ellipse(ctx, 0, 0, 17, 17); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = look.dark; ctx.lineWidth = 2.8; ctx.stroke();

  // Belt / trim arc + emblem buckle
  ctx.beginPath(); ctx.arc(0, 0, 17, Math.PI * 0.18, Math.PI * 0.82);
  ctx.strokeStyle = look.trim; ctx.lineWidth = 4; ctx.lineCap = 'butt'; ctx.stroke();
  drawEmblem(ctx, look.emblem, 0, 12.6, look);

  // Helmet shine
  ctx.beginPath(); ctx.arc(0, 0, 13.5, Math.PI * 1.08, Math.PI * 1.42);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();

  // Face plate (not for knight: its visor is part of the helm)
  if (look.head !== 'knight') {
    ctx.beginPath(); ctx.roundRect(-10.5, -8, 21, 12.5, 6); ctx.fillStyle = look.head === 'hood' ? '#101a36' : '#13224a'; ctx.fill(); ctx.strokeStyle = '#0a1530'; ctx.lineWidth = 2; ctx.stroke();
    ellipse(ctx, -4.3, -1.7, 3.1, 3.5); ctx.fillStyle = '#ffffff'; ctx.fill();
    ellipse(ctx, 4.5, -1.7, 3.1, 3.5); ctx.fill();
    ellipse(ctx, -3.2, -1.4, 1.65, 2.1); ctx.fillStyle = look.head === 'mushroom' ? '#3a1a2a' : '#12224a'; ctx.fill();
    ellipse(ctx, 5.8, -1.4, 1.65, 2.1); ctx.fill();
    ellipse(ctx, -4.6, -2.8, 0.8, 0.8); ctx.fillStyle = '#ffffff'; ctx.fill();
    ellipse(ctx, 4.4, -2.8, 0.8, 0.8); ctx.fill();
    if (look.blush) {
      ellipse(ctx, -8.2, 2.2, 2, 1.2); ctx.fillStyle = 'rgba(255,130,150,0.55)'; ctx.fill();
      ellipse(ctx, 8.2, 2.2, 2, 1.2); ctx.fill();
    }
  } else {
    // Bullet eyes on the knight visor already drawn by head gear; add cheek plate line
    ctx.beginPath(); ctx.moveTo(-8, 6); ctx.quadraticCurveTo(0, 9, 8, 6);
    ctx.strokeStyle = look.dark; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
  }

  // Head gear
  drawHeadGear(ctx, look, t);

  // Hurt flash overlay
  if (p.hurtFlash > 0) {
    ctx.globalAlpha = clamp(p.hurtFlash * 1.5, 0, 0.75);
    ctx.fillStyle = '#ff5d73';
    ellipse(ctx, 0, 0, 17.5, 17.5); ctx.fill();
  }
  ctx.restore();
}

/* ---------------------------- arms and hands ---------------------------- */

// The arm look follows the chest armor: sleeve colors and a small detail.
const ARM_STYLES = {
  jerkin: { a: '#b07a46', b: '#6e4520', trim: '#ffd166', kind: 'cloth' },
  cuirass: { a: '#a7b3d2', b: '#4c5674', trim: '#dfe7ff', kind: 'plate' },
  thornmail: { a: '#5a9a52', b: '#254a22', trim: '#c9f27e', kind: 'spikes' },
  stoneplate: { a: '#9a958c', b: '#4a4640', trim: '#d9d2c4', kind: 'plate' },
  aegis_plate: { a: '#4d8fe2', b: '#1c3f80', trim: '#9ef3ff', kind: 'glow' },
  bulwark: { a: '#cfa73f', b: '#6e5314', trim: '#ffe9a0', kind: 'plate' },
  cinder_mail: { a: '#6a3535', b: '#2a1212', trim: '#ff9c54', kind: 'lava' },
  magma_core: { a: '#57413d', b: '#1e1414', trim: '#ff7a3d', kind: 'lava' },
};
// The glove look follows the equipped gloves.
const GLOVE_STYLES = {
  lucky_charm: { a: '#7dffb2', b: '#1f6e42', trim: '#ffe066' },
  grip_gloves: { a: '#a9b4d0', b: '#3e4864', trim: '#dfe7ff' },
  thorn_grips: { a: '#6fbe5c', b: '#224a1e', trim: '#d4ff8a' },
  swift_gloves: { a: '#62d9ff', b: '#1a5a7a', trim: '#fff3c4' },
};

function armLookFor(g, look) {
  const armor = (g.run && g.run.armor) || [];
  const chestId = armor.find((id) => ARM_STYLES[id]);
  const gloveId = armor.find((id) => GLOVE_STYLES[id]);
  return {
    arm: chestId ? ARM_STYLES[chestId] : { a: look.body[1], b: look.dark, trim: look.trim, kind: 'none' },
    glove: gloveId ? GLOVE_STYLES[gloveId] : { a: look.trim, b: shade(look.trim, -0.5), trim: '#ffffff' },
  };
}

/** Two short arms from the hero's body to the weapon hand grip. Drawn with the weapon. */
export function drawHeroArms(ctx, g, look, w = g.weapon, single = false) {
  const p = g.player;
  if (!p || !w || !w.root) return;
  const dx = w.root.x - p.x, dy = w.root.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  const nx = -uy, ny = ux;
  const st = armLookFor(g, look);
  const by = p.y + Math.sin(p.walkT) * 1.3;
  const bx = p.x;
  // Sleeve outline + fill, then a cuff near the wrist. far = the back arm.
  const arm = (side, far) => {
    const sx = bx + ux * 5 + nx * side * 6;
    const sy = by + uy * 5 + ny * side * 6;
    const hx = w.root.x + nx * side * (far ? 3.5 : 2.5) - ux * (far ? 3 : 1);
    const hy = w.root.y + ny * side * (far ? 3.5 : 2.5) - uy * (far ? 3 : 1);
    const wd = far ? 6.4 : 7.4;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy);
    ctx.strokeStyle = st.arm.b; ctx.lineWidth = wd + 3.4; ctx.stroke();
    ctx.strokeStyle = far ? shade(st.arm.a, -0.18) : st.arm.a; ctx.lineWidth = wd; ctx.stroke();
    // Cuff band near the hand.
    const cx = hx - ux * 5.6, cy = hy - uy * 5.6;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + ux * 3.4, cy + uy * 3.4);
    ctx.strokeStyle = st.arm.trim; ctx.lineWidth = wd - 1.6; ctx.stroke();
    // Small armor detail on the front arm only.
    if (!far) {
      const mx = sx + (hx - sx) * 0.45, my = sy + (hy - sy) * 0.45;
      if (st.arm.kind === 'plate') {
        ellipse(ctx, mx, my, 3.4, 3.4); ctx.fillStyle = st.arm.trim; ctx.fill(); ctx.strokeStyle = st.arm.b; ctx.lineWidth = 1.4; ctx.stroke();
      } else if (st.arm.kind === 'spikes') {
        for (const k of [-1, 1]) {
          poly(ctx, [
            [mx + nx * (side * 2) - ux * 3, my + ny * (side * 2) - uy * 3],
            [mx + nx * (side * 9) + ux * k * 2, my + ny * (side * 9) + uy * k * 2],
            [mx + nx * (side * 2) + ux * 3, my + ny * (side * 2) + uy * 3],
          ]);
          ctx.fillStyle = st.arm.trim; ctx.fill(); ctx.strokeStyle = st.arm.b; ctx.lineWidth = 1.2; ctx.stroke();
        }
      } else if (st.arm.kind === 'glow') {
        ctx.save(); glow(ctx, st.arm.trim, 8);
        ellipse(ctx, mx, my, 2.6, 2.6); ctx.fillStyle = st.arm.trim; ctx.fill(); ctx.restore();
      } else if (st.arm.kind === 'lava') {
        ctx.strokeStyle = st.arm.trim; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(sx + (hx - sx) * 0.25, sy + (hy - sy) * 0.25);
        ctx.lineTo(mx + nx * 2.2, my + ny * 2.2);
        ctx.lineTo(mx + (hx - sx) * 0.18 - nx * 1.6, my + (hy - sy) * 0.18 - ny * 1.6);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  arm(-1, true);   // back arm
  if (!single) arm(1, false);   // front arm
}

/** Gloved hands closed around the weapon grip. Drawn after the chain. */
export function drawHeroHands(ctx, g, look, w = g.weapon, single = false) {
  if (!w || !w.root) return;
  const p = g.player;
  const dx = w.root.x - (p ? p.x : 0), dy = w.root.y - (p ? p.y : 0);
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  const st = armLookFor(g, look);
  const hand = (ox, oy, r, far) => {
    const hx = w.root.x + ox, hy = w.root.y + oy;
    ellipse(ctx, hx, hy, r, r);
    ctx.fillStyle = far ? shade(st.glove.a, -0.16) : st.glove.a; ctx.fill();
    ctx.strokeStyle = st.glove.b; ctx.lineWidth = 2.2; ctx.stroke();
    ellipse(ctx, hx - 1.5, hy - 1.7, r * 0.36, r * 0.32); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  };
  if (!single) hand(-nx * 3.6 - (dx / d) * 2.2, -ny * 3.6 - (dy / d) * 2.2, 5.4, true);   // second hand on the shaft
  hand(nx * 1.6, ny * 1.6, 6.2, false);                                       // main hand on the grip
  // Knuckle stud in the glove trim color.
  ellipse(ctx, w.root.x + nx * 1.6, w.root.y + ny * 1.6, 2.0, 2.0); ctx.fillStyle = st.glove.trim; ctx.fill();
}

function drawEmblem(ctx, emblem, x, y, look) {
  ctx.save();
  ctx.translate(x, y);
  ellipse(ctx, 0, 0, 3.3, 3.3); ctx.fillStyle = look.trim; ctx.fill(); ctx.strokeStyle = shade(look.trim, -0.55); ctx.lineWidth = 1.5; ctx.stroke();
  const ink = shade(look.trim, -0.68);
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  if (emblem === 'star') {
    starPath(ctx, 0, 0, 2.2, 1, 5, -Math.PI / 2); ctx.fill();
  } else if (emblem === 'bolt') {
    ctx.beginPath(); ctx.moveTo(0.6, -2.2); ctx.lineTo(-1.2, 0.2); ctx.lineTo(0, 0.2); ctx.lineTo(-0.6, 2.3); ctx.lineTo(1.3, -0.3); ctx.lineTo(0.1, -0.3); ctx.closePath(); ctx.fill();
  } else if (emblem === 'drop') {
    ctx.beginPath(); ctx.moveTo(0, -2.2); ctx.quadraticCurveTo(1.9, 0.3, 0, 2.2); ctx.quadraticCurveTo(-1.9, 0.3, 0, -2.2); ctx.fill();
  } else if (emblem === 'eye') {
    ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 1.3, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, TAU); ctx.fill();
  } else if (emblem === 'moon') {
    ctx.beginPath(); ctx.arc(0.3, 0, 1.8, 0.6, TAU - 0.6); ctx.arc(1.2, 0, 1.5, TAU - 1.1, 1.1, true); ctx.closePath(); ctx.fill();
  } else { // gem
    poly(ctx, [[0, -2.2], [1.8, 0], [0, 2.2], [-1.8, 0]]); ctx.fill();
  }
  ctx.restore();
}
