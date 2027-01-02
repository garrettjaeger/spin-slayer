/* Enemy sprites. Each is drawn around (0, 0) and faces right; the caller
 * flips it toward the hero. Projectile and particle helpers are in weapon.js. */
import { TAU, clamp } from '../utils.js';
import { BANGERS, rgba, ellipse, poly, starPath, glow } from './draw.js';

/* ------------------------------ base roster ------------------------------ */

export function drawGrunt(ctx, e, t) {
  ctx.lineJoin = 'round';
  ellipse(ctx, -8, 17, 6, 4); ctx.fillStyle = '#2c6e2a'; ctx.fill(); ctx.strokeStyle = '#173d19'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 8, 17, 6, 4); ctx.fill(); ctx.stroke();

  let g = ctx.createLinearGradient(0, -18, 0, 20);
  g.addColorStop(0, '#8fe25c'); g.addColorStop(1, '#3f9b32');
  ellipse(ctx, 0, 0, 18, 19); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1d4b1f'; ctx.lineWidth = 2.6; ctx.stroke();

  poly(ctx, [[-13, 9], [13, 9], [10, 20], [-10, 20]]); ctx.fillStyle = '#7a4a2a'; ctx.fill(); ctx.strokeStyle = '#3c2312'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 0, 13, 2.4, 2.4); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();

  poly(ctx, [[-15, -11], [-26, -19], [-16, -4]]); ctx.fillStyle = '#f1e3c2'; ctx.fill(); ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 2; ctx.stroke();
  poly(ctx, [[15, -11], [26, -19], [16, -4]]); ctx.fill(); ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-17, -6); ctx.quadraticCurveTo(-16, -23, 0, -24); ctx.quadraticCurveTo(16, -23, 17, -6);
  ctx.lineTo(13, -2); ctx.quadraticCurveTo(0, -8, -13, -2); ctx.closePath();
  g = ctx.createLinearGradient(0, -24, 0, -2); g.addColorStop(0, '#59627a'); g.addColorStop(1, '#252b3e');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#121622'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(-4, -15, 8, Math.PI * 1.08, Math.PI * 1.45); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2; ctx.stroke();

  ellipse(ctx, -6.5, -2, 4, 4.4); ctx.fillStyle = '#fff6e0'; ctx.fill();
  ellipse(ctx, 6.5, -2, 4, 4.4); ctx.fill();
  ellipse(ctx, -5.3, -2, 2.1, 2.5); ctx.fillStyle = '#ff3b3b'; ctx.fill();
  ellipse(ctx, 7.7, -2, 2.1, 2.5); ctx.fill();
  ctx.strokeStyle = '#17221a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(-3, -5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(3, -5); ctx.stroke();

  ctx.strokeStyle = '#173d19'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5, 9); ctx.quadraticCurveTo(0, 11, 5, 9); ctx.stroke();
  poly(ctx, [[-7, 8], [-4, 4], [-3, 10]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.2; ctx.stroke();
  poly(ctx, [[7, 8], [4, 4], [3, 10]]); ctx.fill(); ctx.stroke();
}

export function drawGoblin(ctx, e, t) {
  ctx.lineJoin = 'round';
  ellipse(ctx, -5, 13, 4, 3); ctx.fillStyle = '#6e9a1e'; ctx.fill(); ctx.strokeStyle = '#38520f'; ctx.lineWidth = 1.8; ctx.stroke();
  ellipse(ctx, 5, 13, 4, 3); ctx.fill(); ctx.stroke();

  poly(ctx, [[-9, -3], [-25, -11], [-11, 6]]); ctx.fillStyle = '#c7f266'; ctx.fill(); ctx.strokeStyle = '#4c6d15'; ctx.lineWidth = 2.2; ctx.stroke();
  poly(ctx, [[9, -3], [25, -11], [11, 6]]); ctx.fill(); ctx.stroke();
  poly(ctx, [[-11, -2], [-20, -8], [-12, 3]]); ctx.fillStyle = '#ff9b9b'; ctx.fill();
  poly(ctx, [[11, -2], [20, -8], [12, 3]]); ctx.fill();

  let g = ctx.createLinearGradient(0, -14, 0, 14);
  g.addColorStop(0, '#c9f76a'); g.addColorStop(1, '#7bb82f');
  ellipse(ctx, 0, 0, 13.5, 14); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3d5a14'; ctx.lineWidth = 2.4; ctx.stroke();

  poly(ctx, [[-7, 9], [7, 9], [5, 15], [-5, 15]]); ctx.fillStyle = '#6b4226'; ctx.fill(); ctx.strokeStyle = '#32200f'; ctx.lineWidth = 1.6; ctx.stroke();

  ellipse(ctx, -4.5, -3.5, 2.9, 3.4); ctx.fillStyle = '#fff2b0'; ctx.fill();
  ellipse(ctx, 4.5, -3.5, 2.9, 3.4); ctx.fill();
  ellipse(ctx, -4, -3.4, 1.4, 1.8); ctx.fillStyle = '#ff4d3d'; ctx.fill();
  ellipse(ctx, 5, -3.4, 1.4, 1.8); ctx.fill();
  ctx.strokeStyle = '#2b3d0e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(-2, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(2, -6); ctx.stroke();

  poly(ctx, [[1, -1], [12, 3], [1, 5]]); ctx.fillStyle = '#9bd640'; ctx.fill(); ctx.strokeStyle = '#3d5a14'; ctx.lineWidth = 1.8; ctx.stroke();
  poly(ctx, [[1, 8], [5, 8], [3.2, 12.5]]); ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.1; ctx.stroke();
}

export function drawArcher(ctx, e, t) {
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(-13, -3);
  ctx.rotate(0.32);
  ctx.beginPath(); ctx.roundRect(-4, -10, 8, 17, 3); ctx.fillStyle = '#7a4a2a'; ctx.fill(); ctx.strokeStyle = '#3c2312'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(-3, -16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(3, -16); ctx.stroke();
  ctx.restore();

  let g = ctx.createLinearGradient(0, -20, 0, 18);
  g.addColorStop(0, '#8466ff'); g.addColorStop(1, '#3b2398');
  ctx.beginPath();
  ctx.moveTo(-13, 17); ctx.quadraticCurveTo(-16, -3, -10, -13); ctx.quadraticCurveTo(0, -20, 10, -13);
  ctx.quadraticCurveTo(16, -3, 13, 17); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1d114e'; ctx.lineWidth = 2.5; ctx.stroke();

  poly(ctx, [[-8, -12], [-2, -26], [7, -13]]); ctx.fillStyle = '#5b3fd6'; ctx.fill(); ctx.strokeStyle = '#1d114e'; ctx.lineWidth = 2.2; ctx.stroke();

  ellipse(ctx, 0, -5, 8, 8.6); ctx.fillStyle = '#171033'; ctx.fill(); ctx.strokeStyle = '#0f0a22'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -3.2, -5, 2.1, 2.7); ctx.fillStyle = '#ffe066'; ctx.fill();
  ellipse(ctx, 3.2, -5, 2.1, 2.7); ctx.fill();
  ellipse(ctx, -2.8, -4.8, 0.9, 1.4); ctx.fillStyle = '#1a0b22'; ctx.fill();
  ellipse(ctx, 3.6, -4.8, 0.9, 1.4); ctx.fill();

  ctx.beginPath(); ctx.moveTo(-10, 3); ctx.quadraticCurveTo(0, 7, 10, 3); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.2; ctx.stroke();

  const drawing = e.state === 'windup' && e.attackKind === 'shoot';
  const pull = drawing ? clamp(e.t / e.windupTime, 0, 1) * 6.5 : 0;
  ctx.beginPath(); ctx.moveTo(13, 8); ctx.quadraticCurveTo(26, -3, 13, -15); ctx.strokeStyle = '#c98a45'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(13 - pull, -3.5); ctx.lineTo(13, -15); ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 1.3; ctx.stroke();
  if (drawing) {
    ctx.beginPath(); ctx.moveTo(13 - pull, -3.5); ctx.lineTo(29, -3.5); ctx.strokeStyle = '#f0e4c6'; ctx.lineWidth = 2.2; ctx.stroke();
    poly(ctx, [[32, -3.5], [27, -6.5], [27, -0.5]]); ctx.fillStyle = '#eef4ff'; ctx.fill(); ctx.strokeStyle = '#27304f'; ctx.lineWidth = 1.2; ctx.stroke();
    ellipse(ctx, 26, -3.5, 2 + pull * 0.25, 2 + pull * 0.25); ctx.fillStyle = rgba('#ffd166', 0.35 + pull * 0.08); ctx.fill();
  }
}

export function drawShaman(ctx, e, t) {
  ctx.lineJoin = 'round';
  let g = ctx.createLinearGradient(0, -18, 0, 18);
  g.addColorStop(0, '#3ad4c4'); g.addColorStop(1, '#0f6478');
  ctx.beginPath();
  ctx.moveTo(-14, 18); ctx.quadraticCurveTo(-12, -2, -6, -12); ctx.quadraticCurveTo(0, -18, 6, -12);
  ctx.quadraticCurveTo(12, -2, 14, 18); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#083847'; ctx.lineWidth = 2.5; ctx.stroke();

  ctx.beginPath(); ctx.moveTo(-11, 15); ctx.quadraticCurveTo(0, 18, 11, 15); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6; ctx.stroke();

  ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(0, -27); ctx.lineTo(8, -11); ctx.closePath();
  ctx.fillStyle = '#1a8c99'; ctx.fill(); ctx.strokeStyle = '#083847'; ctx.lineWidth = 2.2; ctx.stroke();

  ctx.save(); ctx.translate(-9, -15); ctx.rotate(-0.6);
  ellipse(ctx, 0, 0, 2.4, 7); ctx.fillStyle = '#ff6b6b'; ctx.fill(); ctx.strokeStyle = '#5a1a1a'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.rotate(0.5); ellipse(ctx, 0, -2, 2.2, 6); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.stroke();
  ctx.restore();

  ellipse(ctx, 0, -4, 7.2, 8.2); ctx.fillStyle = '#f1e3c2'; ctx.fill(); ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -2.9, -4.5, 2, 2.6); ctx.fillStyle = '#b388ff'; ctx.fill();
  ellipse(ctx, 2.9, -4.5, 2, 2.6); ctx.fill();
  ellipse(ctx, -2.7, -4.4, 0.8, 1.1); ctx.fillStyle = '#ffffff'; ctx.fill();
  ellipse(ctx, 3.1, -4.4, 0.8, 1.1); ctx.fill();
  ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-3, 1); ctx.lineTo(0, 1.8); ctx.lineTo(3, 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, 1); ctx.lineTo(-3, 2.5); ctx.moveTo(0, 1.8); ctx.lineTo(0, 3.2); ctx.moveTo(3, 1); ctx.lineTo(3, 2.5); ctx.stroke();

  const casting = e.state === 'windup' && e.attackKind === 'cast';
  const p = casting ? clamp(e.t / e.windupTime, 0, 1) : 0;
  ctx.beginPath(); ctx.moveTo(15, 17); ctx.lineTo(20, -17); ctx.strokeStyle = '#8a5a2f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(20.5, -19, 4, 0, TAU); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.save(); glow(ctx, '#b388ff', 10 + p * 10);
  const orbR = 4 + p * 2.5;
  ellipse(ctx, 20.5, -26, orbR, orbR); ctx.fillStyle = p > 0.2 ? '#e6d4ff' : '#b388ff'; ctx.fill(); ctx.strokeStyle = '#3a1c6e'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

export function drawWarg(ctx, e, t) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, 3); ctx.quadraticCurveTo(-29, -4 + Math.sin(t * 8 + e.bob) * 4, -26, -15);
  ctx.strokeStyle = '#5f6f9b'; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.strokeStyle = '#9dadde'; ctx.lineWidth = 2.2; ctx.stroke();

  ellipse(ctx, -11, 15, 5.5, 4); ctx.fillStyle = '#3a4568'; ctx.fill(); ctx.strokeStyle = '#151c30'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 8, 15, 5.5, 4); ctx.fill(); ctx.stroke();

  let g = ctx.createLinearGradient(0, -14, 0, 18);
  g.addColorStop(0, '#93a5d4'); g.addColorStop(1, '#48557b');
  ellipse(ctx, -3, 3, 20, 14); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1e2742'; ctx.lineWidth = 2.6; ctx.stroke();

  poly(ctx, [[4, -8], [13, -4], [8, 3], [14, 8], [3, 12], [0, 2]]); ctx.fillStyle = '#c3cfee'; ctx.fill(); ctx.strokeStyle = '#36425f'; ctx.lineWidth = 1.5; ctx.stroke();

  poly(ctx, [[7, -13], [8, -28], [17, -14]]); ctx.fillStyle = '#7f90be'; ctx.fill(); ctx.strokeStyle = '#1e2742'; ctx.lineWidth = 2.2; ctx.stroke();
  poly(ctx, [[16, -12], [22, -24], [24, -9]]); ctx.fill(); ctx.stroke();
  poly(ctx, [[9.5, -15], [9.5, -23], [14, -15]]); ctx.fillStyle = '#ff9b9b'; ctx.fill();
  poly(ctx, [[18.5, -12], [21.5, -20], [22, -11]]); ctx.fill();

  g = ctx.createLinearGradient(0, -16, 0, 6);
  g.addColorStop(0, '#a7b8e6'); g.addColorStop(1, '#6f80ae');
  ellipse(ctx, 13, -4, 11, 10.5); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1e2742'; ctx.lineWidth = 2.4; ctx.stroke();

  ellipse(ctx, 23, 1, 8.5, 6.2); ctx.fillStyle = '#c3cfee'; ctx.fill(); ctx.strokeStyle = '#1e2742'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 29, -1, 2.7, 2.3); ctx.fillStyle = '#1b2038'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(20, 5.5); ctx.lineTo(29, 5); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 1.8; ctx.stroke();
  poly(ctx, [[21, 6], [24, 6], [22.5, 10]]); ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.1; ctx.stroke();
  poly(ctx, [[26, 6], [29, 6], [27.5, 9.5]]); ctx.fill(); ctx.stroke();

  ctx.save(); glow(ctx, '#ff4d4d', 8);
  ellipse(ctx, 14, -6, 2.8, 2.3); ctx.fillStyle = '#ff4d4d'; ctx.fill(); ctx.restore();
  ellipse(ctx, 14.5, -6.2, 0.9, 1); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  ctx.strokeStyle = '#1b2340'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8, -11); ctx.lineTo(18, -7.5); ctx.stroke();
}

export function drawBrute(ctx, e, t) {
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(26, 6); ctx.rotate(0.4);
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(3, -28); ctx.strokeStyle = '#8a5a2f'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-12, -46, 30, 19, 5); ctx.fillStyle = '#8792b2'; ctx.fill(); ctx.strokeStyle = '#1e2438'; ctx.lineWidth = 2.6; ctx.stroke();
  ellipse(ctx, -5, -37, 2.2, 2.2); ctx.fillStyle = '#ffd166'; ctx.fill();
  ellipse(ctx, 11, -37, 2.2, 2.2); ctx.fill();
  ctx.restore();

  ellipse(ctx, -13, 25, 9, 6); ctx.fillStyle = '#2c6e2a'; ctx.fill(); ctx.strokeStyle = '#143414'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, 13, 25, 9, 6); ctx.fill(); ctx.stroke();

  let g = ctx.createLinearGradient(0, -26, 0, 30);
  g.addColorStop(0, '#78cc55'); g.addColorStop(1, '#2f7a2d');
  ellipse(ctx, 0, 2, 28, 27); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#153d18'; ctx.lineWidth = 3; ctx.stroke();

  g = ctx.createLinearGradient(0, -2, 0, 22);
  g.addColorStop(0, '#a6633a'); g.addColorStop(1, '#5c2f1a');
  ctx.beginPath(); ctx.roundRect(-19, -1, 38, 23, 8); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2c140a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-2, 6); ctx.moveTo(10, 12); ctx.lineTo(15, 16); ctx.stroke();
  for (const [x, y] of [[-14, 3], [14, 3], [-14, 17], [14, 17]]) {
    ellipse(ctx, x, y, 2.2, 2.2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 1.2; ctx.stroke();
  }

  for (const s of [-1, 1]) {
    ellipse(ctx, s * 25, -9, 10.5, 10.5); ctx.fillStyle = '#4c3a55'; ctx.fill(); ctx.strokeStyle = '#1e1426'; ctx.lineWidth = 2.5; ctx.stroke();
    poly(ctx, [[s * 22, -17], [s * 30, -30], [s * 32, -15]]); ctx.fillStyle = '#d9d2ea'; ctx.fill(); ctx.strokeStyle = '#1e1426'; ctx.lineWidth = 2; ctx.stroke();
  }

  g = ctx.createLinearGradient(0, -36, 0, -6);
  g.addColorStop(0, '#8ee062'); g.addColorStop(1, '#3d8f31');
  ellipse(ctx, 0, -20, 14.5, 14); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#153d18'; ctx.lineWidth = 2.6; ctx.stroke();

  ctx.beginPath(); ctx.moveTo(-13, -24); ctx.quadraticCurveTo(-12, -39, 0, -39); ctx.quadraticCurveTo(12, -39, 13, -24);
  ctx.quadraticCurveTo(0, -29, -13, -24); ctx.closePath();
  g = ctx.createLinearGradient(0, -39, 0, -24); g.addColorStop(0, '#4a526a'); g.addColorStop(1, '#242a3d');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#121622'; ctx.lineWidth = 2.5; ctx.stroke();
  ellipse(ctx, 0, -34, 2.5, 2.5); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 1.2; ctx.stroke();

  ellipse(ctx, -5.5, -20, 3.4, 3.6); ctx.fillStyle = '#fff6e0'; ctx.fill();
  ellipse(ctx, 5.5, -20, 3.4, 3.6); ctx.fill();
  ellipse(ctx, -4.5, -20, 1.8, 2.2); ctx.fillStyle = '#ff3b3b'; ctx.fill();
  ellipse(ctx, 6.5, -20, 1.8, 2.2); ctx.fill();
  ctx.strokeStyle = '#12261a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -26); ctx.lineTo(-2, -22.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(11, -26); ctx.lineTo(2, -22.5); ctx.stroke();

  poly(ctx, [[-8, -13], [-4, -15], [-6.5, -6]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.4; ctx.stroke();
  poly(ctx, [[8, -13], [4, -15], [6.5, -6]]); ctx.fill(); ctx.stroke();
}

export function drawGolem(ctx, e, t) {
  ctx.lineJoin = 'round';
  const open = !!e.armorBroken;
  const cracked = !open && ((e.armorStage || 0) >= 1);
  for (const [x, y, rot] of [[-37, 4, -0.15], [29, 8, 0.15]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.roundRect(-8, -10, 16, 24, 5);
    ctx.fillStyle = '#6b7596'; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 2.6; ctx.stroke();
    ellipse(ctx, 0, 12, 3, 2.2); ctx.fillStyle = '#ffb347'; ctx.fill();
    ctx.restore();
  }
  const pts = [[-26, -12], [-14, -28], [10, -31], [27, -16], [30, 8], [18, 27], [-8, 31], [-25, 18]];
  const g = ctx.createRadialGradient(-10, -12, 4, 0, 2, 42);
  g.addColorStop(0, '#b3bbd6'); g.addColorStop(0.6, '#66708f'); g.addColorStop(1, '#3d4564');
  poly(ctx, pts); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 3.2; ctx.stroke();

  poly(ctx, [[-22, -10], [-12, -25], [8, -28], [0, -12], [-14, -4]]); ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
  poly(ctx, [[6, 12], [18, 6], [25, 8], [16, 24], [4, 26]]); ctx.fillStyle = 'rgba(10,14,36,0.2)'; ctx.fill();

  ellipse(ctx, -16, -21, 7, 3.6); ctx.fillStyle = 'rgba(104,180,82,0.9)'; ctx.fill();
  ellipse(ctx, 16, 19, 6, 3.4); ctx.fill();
  ellipse(ctx, -22, 12, 4, 2.5); ctx.fill();

  const pulse = 0.5 + 0.5 * Math.sin(t * 6 + e.bob);
  if (open) {
    ctx.save(); glow(ctx, '#ff9f43', 12 + pulse * 6); ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(2, -12); ctx.lineTo(10, -10); ctx.lineTo(22, -18); ctx.moveTo(-24, -16); ctx.lineTo(-15, -9); ctx.moveTo(-18, 24); ctx.lineTo(-6, 18); ctx.lineTo(4, 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(12, 14); ctx.lineTo(19, 24); ctx.moveTo(22, -2); ctx.lineTo(14, 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-22, 15); ctx.stroke();
    ctx.restore();
  } else if (cracked) {
    ctx.save(); glow(ctx, '#ff9f43', 6 + pulse * 3); ctx.strokeStyle = '#ffb861'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(2, -12); ctx.lineTo(10, -10); ctx.lineTo(22, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(12, 14); ctx.lineTo(19, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-22, 15); ctx.moveTo(-24, -16); ctx.lineTo(-15, -9); ctx.moveTo(-18, 24); ctx.lineTo(-6, 18); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save(); ctx.strokeStyle = 'rgba(17,21,44,0.7)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(2, -12); ctx.lineTo(10, -10); ctx.lineTo(22, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(12, 14); ctx.lineTo(19, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-22, 15); ctx.stroke();
    ctx.restore();
  }

  if (open) {
    ctx.save(); glow(ctx, '#ff9f43', 16 + pulse * 6);
    ellipse(ctx, 0, 5, 8.5, 8.5); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a2c00'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#5a2c00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, 5); ctx.lineTo(0, 1); ctx.lineTo(4, 5); ctx.lineTo(0, 9); ctx.closePath(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.roundRect(-14, -6, 28, 22, 7);
    const pg = ctx.createLinearGradient(0, -6, 0, 16); pg.addColorStop(0, '#97a2c2'); pg.addColorStop(1, '#59648a');
    ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.fillStyle = '#c7d0e8';
    for (const [rx, ry] of [[-10, -2], [10, -2], [-10, 12], [10, 12]]) { ellipse(ctx, rx, ry, 1.8, 1.8); ctx.fill(); }
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(0, 1.5); ctx.lineTo(5, 5); ctx.lineTo(0, 8.5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.stroke();
    ellipse(ctx, 0, 5, 2, 2); ctx.fillStyle = '#ffb347'; ctx.fill();
    if (cracked) {
      ctx.strokeStyle = '#ffb861'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-12, -3); ctx.lineTo(-4, 2); ctx.lineTo(-8, 9); ctx.moveTo(11, 1); ctx.lineTo(5, 6); ctx.lineTo(10, 13); ctx.stroke();
    }
  }

  const hg = ctx.createLinearGradient(0, -45, 0, -28);
  hg.addColorStop(0, '#98a2c2'); hg.addColorStop(1, '#5d6688');
  ctx.beginPath(); ctx.roundRect(-12, -45, 24, 17, 5); ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 2.7; ctx.stroke();
  ctx.save(); glow(ctx, '#ff9f43', 9);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.roundRect(-7, -38, 5, 3.2, 1.5); ctx.fill();
  ctx.beginPath(); ctx.roundRect(2, -38, 5, 3.2, 1.5); ctx.fill();
  ctx.restore();
}

export function drawWarlock(ctx, e, t) {
  ctx.lineJoin = 'round';
  const casting = e.state === 'windup' && e.attackKind === 'cast';
  const p = casting ? clamp(e.t / e.windupTime, 0, 1) : 0;

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3a2c1a'; ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(-8, -11); ctx.quadraticCurveTo(-19, -16, -16, -29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -11); ctx.quadraticCurveTo(19, -16, 16, -29); ctx.stroke();
  ctx.strokeStyle = '#f1e3c2'; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.moveTo(-8, -11); ctx.quadraticCurveTo(-19, -16, -16, -29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -11); ctx.quadraticCurveTo(19, -16, 16, -29); ctx.stroke();

  let g = ctx.createLinearGradient(0, -18, 0, 19);
  g.addColorStop(0, '#a23be0'); g.addColorStop(1, '#3c0d68');
  ctx.beginPath();
  ctx.moveTo(-9, -12); ctx.quadraticCurveTo(-15, 0, -14, 17); ctx.lineTo(-8, 14); ctx.lineTo(-4, 19); ctx.lineTo(0, 15);
  ctx.lineTo(4, 19); ctx.lineTo(8, 14); ctx.lineTo(14, 17); ctx.quadraticCurveTo(15, 0, 9, -12);
  ctx.quadraticCurveTo(0, -19, -9, -12); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1c0632'; ctx.lineWidth = 2.5; ctx.stroke();

  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9, 14); ctx.lineTo(-4, 17); ctx.lineTo(0, 13.5); ctx.lineTo(4, 17); ctx.lineTo(9, 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, 11); ctx.moveTo(-3.5, 3); ctx.lineTo(3.5, 3); ctx.stroke();

  ellipse(ctx, 0, -5, 7.5, 8.2); ctx.fillStyle = '#12051f'; ctx.fill(); ctx.strokeStyle = '#07020d'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); glow(ctx, '#ff6bf0', 9);
  ellipse(ctx, -3, -5, 2.2, 2.7); ctx.fillStyle = '#ff6bf0'; ctx.fill();
  ellipse(ctx, 3, -5, 2.2, 2.7); ctx.fill();
  ctx.restore();
  ellipse(ctx, -2.8, -5.2, 0.8, 1.1); ctx.fillStyle = '#ffe3fb'; ctx.fill();
  ellipse(ctx, 3.2, -5.2, 0.8, 1.1); ctx.fill();

  const hy = 4 - p * 6;
  ctx.save(); glow(ctx, '#ff6bf0', 8 + p * 8);
  ellipse(ctx, -20, hy, 4.6 + p * 1.2, 4.6 + p * 1.2); ctx.fillStyle = '#c084fc'; ctx.fill(); ctx.strokeStyle = '#3c0d68'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 20, hy, 4.6 + p * 1.2, 4.6 + p * 1.2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawWarchief(ctx, e, t) {
  ctx.lineJoin = 'round';
  const capeWave = Math.sin(t * 3 + e.bob) * 3;
  ctx.beginPath(); ctx.moveTo(-20, -8); ctx.quadraticCurveTo(-38 + capeWave, 10, -27, 40); ctx.lineTo(22, 40);
  ctx.quadraticCurveTo(30, 10, 18, -8); ctx.closePath();
  let g = ctx.createLinearGradient(0, -8, 0, 40); g.addColorStop(0, '#d13452'); g.addColorStop(1, '#6a1228');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3a0a16'; ctx.lineWidth = 3; ctx.stroke();

  ctx.save(); ctx.translate(30, 6); ctx.rotate(0.42);
  ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(3, -42); ctx.strokeStyle = '#8a5a2f'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  poly(ctx, [[2, -40], [-18, -56], [-6, -70], [20, -64], [24, -44]]);
  g = ctx.createLinearGradient(-18, -68, 24, -42); g.addColorStop(0, '#f0f4ff'); g.addColorStop(0.5, '#aebde0'); g.addColorStop(1, '#8796be');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1e2438'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, -54); ctx.lineTo(15, -48); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();

  ellipse(ctx, -14, 34, 10, 7); ctx.fillStyle = '#2c6e2a'; ctx.fill(); ctx.strokeStyle = '#143414'; ctx.lineWidth = 2.5; ctx.stroke();
  ellipse(ctx, 14, 34, 10, 7); ctx.fill(); ctx.stroke();

  g = ctx.createLinearGradient(0, -28, 0, 40);
  g.addColorStop(0, '#86d65a'); g.addColorStop(1, '#317b2e');
  ellipse(ctx, 0, 6, 35, 33); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#153d18'; ctx.lineWidth = 3.2; ctx.stroke();

  g = ctx.createLinearGradient(0, 2, 0, 31); g.addColorStop(0, '#69728c'); g.addColorStop(1, '#2b3145');
  ctx.beginPath(); ctx.roundRect(-24, 2, 48, 28, 9); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#12141f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-21, 9); ctx.lineTo(21, 9); ctx.stroke();
  for (const [x, y] of [[-18, 16], [18, 16], [-18, 25], [18, 25]]) {
    ellipse(ctx, x, y, 2.6, 2.6); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 1.3; ctx.stroke();
  }
  ctx.save(); ctx.translate(0, 20); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-12, -3); ctx.lineTo(-4, 1); ctx.moveTo(5, 2); ctx.lineTo(13, 6); ctx.stroke(); ctx.restore();

  for (const s of [-1, 1]) {
    ellipse(ctx, s * 31, -10, 13, 13); ctx.fillStyle = '#3e4459'; ctx.fill(); ctx.strokeStyle = '#12141f'; ctx.lineWidth = 3; ctx.stroke();
    poly(ctx, [[s * 27, -20], [s * 38, -36], [s * 41, -18]]); ctx.fillStyle = '#d9d2ea'; ctx.fill(); ctx.strokeStyle = '#12141f'; ctx.lineWidth = 2.2; ctx.stroke();
  }

  g = ctx.createLinearGradient(0, -42, 0, -8); g.addColorStop(0, '#93e065'); g.addColorStop(1, '#3f9232');
  ellipse(ctx, 0, -24, 17, 16.5); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#153d18'; ctx.lineWidth = 3; ctx.stroke();

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3a2c1a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(-14, -39); ctx.quadraticCurveTo(-35, -42, -31, -64); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -39); ctx.quadraticCurveTo(35, -42, 31, -64); ctx.stroke();
  ctx.strokeStyle = '#f1e3c2'; ctx.lineWidth = 6.2;
  ctx.beginPath(); ctx.moveTo(-14, -39); ctx.quadraticCurveTo(-35, -42, -31, -64); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -39); ctx.quadraticCurveTo(35, -42, 31, -64); ctx.stroke();

  ctx.beginPath(); ctx.moveTo(-17, -30); ctx.quadraticCurveTo(-16, -52, 0, -53); ctx.quadraticCurveTo(16, -52, 17, -30);
  ctx.quadraticCurveTo(0, -36, -17, -30); ctx.closePath();
  g = ctx.createLinearGradient(0, -53, 0, -30); g.addColorStop(0, '#737d98'); g.addColorStop(1, '#2e3448');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#0e1220'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-19, -34, 38, 8, 4); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 0, -48, 3, 3); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 1.3; ctx.stroke();

  ctx.save(); glow(ctx, '#ff3b3b', 8);
  ellipse(ctx, -6.5, -25, 4, 3.6); ctx.fillStyle = '#ff3b3b'; ctx.fill();
  ellipse(ctx, 6.5, -25, 4, 3.6); ctx.fill();
  ctx.restore();
  ellipse(ctx, -5.7, -25, 1.3, 1.7); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  ellipse(ctx, 7.3, -25, 1.3, 1.7); ctx.fill();
  ctx.strokeStyle = '#12261a'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-13, -32); ctx.lineTo(-2, -28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(13, -32); ctx.lineTo(2, -28); ctx.stroke();

  poly(ctx, [[-10, -16], [-4, -18], [-7, -6]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.7; ctx.stroke();
  poly(ctx, [[10, -16], [4, -18], [7, -6]]); ctx.fill(); ctx.stroke();
}

export function drawOgre(ctx, e, t) {
  ctx.lineJoin = 'round';
  ctx.save(); ctx.translate(34, 12); ctx.rotate(0.48);
  ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(4, -30); ctx.strokeStyle = '#7a5334'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = '#4a2f1b'; ctx.lineWidth = 2; ctx.stroke();
  const cg = ctx.createLinearGradient(0, -26, 0, -60); cg.addColorStop(0, '#b09a80'); cg.addColorStop(1, '#66523f');
  ctx.beginPath(); ctx.roundRect(-20, -62, 42, 32, 10); ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#2e2419'; ctx.lineWidth = 3.4; ctx.stroke();
  for (const [x, y] of [[-11, -52], [9, -50], [-2, -38], [15, -40]]) {
    ellipse(ctx, x, y, 3, 3); ctx.fillStyle = '#d9c8ae'; ctx.fill(); ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 1.3; ctx.stroke();
  }
  ctx.restore();

  ellipse(ctx, -17, 42, 12, 8); ctx.fillStyle = '#7a4a2a'; ctx.fill(); ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 3; ctx.stroke();
  ellipse(ctx, 18, 42, 12, 8); ctx.fill(); ctx.stroke();

  let g = ctx.createLinearGradient(0, -32, 0, 48);
  g.addColorStop(0, '#e0b27c'); g.addColorStop(1, '#8f5b38');
  ellipse(ctx, 0, 8, 44, 40); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 3.5; ctx.stroke();

  g = ctx.createLinearGradient(0, -6, 0, 44); g.addColorStop(0, '#f3d4a6'); g.addColorStop(1, '#c69363');
  ellipse(ctx, 0, 18, 27, 25); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(122,74,42,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 26, 3.5, 0.2, Math.PI - 0.2); ctx.strokeStyle = 'rgba(90,58,34,0.6)'; ctx.lineWidth = 2.2; ctx.stroke();

  for (const s of [-1, 1]) {
    const sg = ctx.createRadialGradient(s * 38 - 5, -14, 3, s * 38, -8, 20);
    sg.addColorStop(0, '#a8b0cc'); sg.addColorStop(1, '#535b78');
    ellipse(ctx, s * 38, -8, 16.5, 16); ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = '#1b2038'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.save(); glow(ctx, '#ffb347', 5); ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s * 34, -16); ctx.lineTo(s * 42, -10); ctx.lineTo(s * 38, -2); ctx.stroke(); ctx.restore();
    ellipse(ctx, s * 36, -20, 5, 2.6); ctx.fillStyle = 'rgba(104,180,82,0.9)'; ctx.fill();
  }

  g = ctx.createLinearGradient(0, -48, 0, -8); g.addColorStop(0, '#e5ba84'); g.addColorStop(1, '#9b6640');
  ellipse(ctx, 0, -28, 24, 20); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 3.2; ctx.stroke();
  ellipse(ctx, -25, -28, 6, 6.5); ctx.fillStyle = '#d3a26d'; ctx.fill(); ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, 25, -28, 6, 6.5); ctx.fill(); ctx.stroke();

  ctx.strokeStyle = '#5b3b22'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-5, -46); ctx.quadraticCurveTo(-2, -53, 2, -47); ctx.moveTo(3, -46); ctx.quadraticCurveTo(8, -52, 9, -44); ctx.stroke();

  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(-16, -34); ctx.quadraticCurveTo(0, -39, 16, -34); ctx.stroke();
  ellipse(ctx, -8, -28, 3, 3.1); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.strokeStyle = '#3a2400'; ctx.lineWidth = 1.3; ctx.stroke();
  ellipse(ctx, 8, -28, 3, 3.1); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.stroke();
  ellipse(ctx, -7, -27.6, 1.2, 1.6); ctx.fillStyle = '#2a1600'; ctx.fill();
  ellipse(ctx, 9, -27.6, 1.2, 1.6); ctx.fill();

  ellipse(ctx, 0, -20, 6.2, 5.2); ctx.fillStyle = '#c08a5c'; ctx.fill(); ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 2; ctx.stroke();

  ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(-12, -13); ctx.quadraticCurveTo(0, -8, 12, -13); ctx.stroke();
  poly(ctx, [[-13, -13], [-7, -15], [-10, -5]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.6; ctx.stroke();
  poly(ctx, [[13, -13], [7, -15], [10, -5]]); ctx.fill(); ctx.stroke();
}

export function drawLich(ctx, e, t) {
  ctx.lineJoin = 'round';
  let g = ctx.createLinearGradient(0, -7, 0, 32);
  g.addColorStop(0, '#4632a0'); g.addColorStop(0.55, '#231457'); g.addColorStop(1, 'rgba(16,8,46,0.15)');
  ctx.beginPath();
  ctx.moveTo(-24, -7); ctx.quadraticCurveTo(-27, 8, -14, 22); ctx.lineTo(-8, 16); ctx.lineTo(-4, 30); ctx.lineTo(2, 20);
  ctx.lineTo(7, 33); ctx.lineTo(12, 18); ctx.lineTo(18, 23); ctx.quadraticCurveTo(27, 8, 24, -7); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#0b0622'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-14, 20); ctx.lineTo(-8, 15); ctx.lineTo(-4, 27); ctx.moveTo(12, 17); ctx.lineTo(17, 21); ctx.stroke();

  for (const s of [-1, 1]) {
    ellipse(ctx, s * 24, -3, 10.5, 10); ctx.fillStyle = '#3b2a8a'; ctx.fill(); ctx.strokeStyle = '#0b0622'; ctx.lineWidth = 2.5; ctx.stroke();
    ellipse(ctx, s * 24, -3, 3.2, 3.2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 1.3; ctx.stroke();
  }

  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(0, 17); ctx.stroke();
  for (const y of [7, 12]) {
    ctx.beginPath(); ctx.moveTo(-7, y); ctx.quadraticCurveTo(0, y + 3, 7, y); ctx.stroke();
  }

  g = ctx.createLinearGradient(0, -38, 0, -8); g.addColorStop(0, '#fdf8e8'); g.addColorStop(1, '#c9c0a4');
  ellipse(ctx, 0, -22, 15, 15.5); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#4a432f'; ctx.lineWidth = 2.8; ctx.stroke();

  ctx.beginPath(); ctx.roundRect(-8, -12, 16, 8, 3); ctx.fillStyle = '#f1ead4'; ctx.fill(); ctx.strokeStyle = '#4a432f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-3.5, -10); ctx.lineTo(-3.5, -6); ctx.moveTo(0, -10); ctx.lineTo(0, -5.5); ctx.moveTo(3.5, -10); ctx.lineTo(3.5, -6); ctx.stroke();

  ellipse(ctx, -5.5, -24, 4.1, 4.9); ctx.fillStyle = '#100a1e'; ctx.fill();
  ellipse(ctx, 5.5, -24, 4.1, 4.9); ctx.fill();
  ctx.save(); glow(ctx, '#5ef2ff', 11);
  ellipse(ctx, -5.3, -24, 2.1, 2.4); ctx.fillStyle = '#5ef2ff'; ctx.fill();
  ellipse(ctx, 5.7, -24, 2.1, 2.4); ctx.fill();
  ctx.restore();
  poly(ctx, [[0, -21], [-2.2, -16.5], [2.2, -16.5]]); ctx.fillStyle = '#100a1e'; ctx.fill();

  poly(ctx, [[-13, -34], [-16, -47], [-7, -41], [0, -52], [7, -41], [16, -47], [13, -34]]);
  g = ctx.createLinearGradient(0, -52, 0, -34); g.addColorStop(0, '#ffe98c'); g.addColorStop(1, '#d79b1e');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2.3; ctx.stroke();
  ellipse(ctx, 0, -38.5, 2.6, 2.6); ctx.fillStyle = '#5ef2ff'; ctx.fill(); ctx.strokeStyle = '#0b3a4a'; ctx.lineWidth = 1.2; ctx.stroke();

  const casting = e.state === 'windup' && e.attackKind === 'ring';
  const p = casting ? clamp(e.t / e.windupTime, 0, 1) : 0;
  ctx.save(); glow(ctx, '#5ef2ff', 8 + p * 8);
  ellipse(ctx, -29, 4 - p * 5, 4.8, 4.8); ctx.fillStyle = '#efe7d0'; ctx.fill(); ctx.strokeStyle = '#4a432f'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 29, 4 - p * 5, 4.8, 4.8); ctx.fill(); ctx.stroke();
  ctx.restore();

  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * 2.094 + e.bob;
    const ox = Math.cos(a) * 31;
    const oy = -10 + Math.sin(a) * 18;
    ctx.save(); glow(ctx, '#5ef2ff', 9);
    ellipse(ctx, ox, oy, 2.8, 2.8); ctx.fillStyle = '#aef8ff'; ctx.fill(); ctx.restore();
  }
}

export function drawBulwark(ctx, e, t) {
  ctx.lineJoin = 'round';
  const wind = e.state === 'windup' ? clamp(e.t / e.windupTime, 0, 1) : 0;
  ellipse(ctx, -9, 19, 7.5, 4.8); ctx.fillStyle = '#3c4664'; ctx.fill(); ctx.strokeStyle = '#13182c'; ctx.lineWidth = 2.4; ctx.stroke();
  ellipse(ctx, 8, 19, 7.5, 4.8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#2a3552'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-13, -2); ctx.lineTo(-27, 8 - wind * 10); ctx.stroke();
  ctx.strokeStyle = '#8a96b8'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(-32, 5 - wind * 14); ctx.stroke();
  ellipse(ctx, -34, 4 - wind * 15, 7.5, 7.5); ctx.fillStyle = '#c7d2ec'; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 2.4; ctx.stroke();
  for (let i = 0; i < 5; i++) { const a = i * (TAU / 5) + 0.3; ellipse(ctx, -34 + Math.cos(a) * 7, 4 - wind * 15 + Math.sin(a) * 7, 2.3, 2.3); ctx.fillStyle = '#ffd166'; ctx.fill(); }
  let g = ctx.createLinearGradient(0, -20, 0, 18);
  g.addColorStop(0, '#8f9cc0'); g.addColorStop(0.55, '#5a678d'); g.addColorStop(1, '#333d5e');
  ellipse(ctx, -2, 1, 19, 21); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#12172c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(-2, -12, 8, -8);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-17, 10, 31, 6, 3); ctx.fillStyle = '#7a4a2a'; ctx.fill(); ctx.strokeStyle = '#2c1a0e'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -2, 13, 3.2, 3.2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 1.4; ctx.stroke();
  g = ctx.createLinearGradient(0, -40, 0, -14); g.addColorStop(0, '#9be866'); g.addColorStop(1, '#3f8f32');
  ellipse(ctx, -1, -22, 14, 14); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#173d19'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, -25); ctx.quadraticCurveTo(-13, -40, -1, -40); ctx.quadraticCurveTo(11, -40, 13, -25);
  ctx.lineTo(8, -22); ctx.quadraticCurveTo(-1, -28, -10, -22); ctx.closePath();
  g = ctx.createLinearGradient(0, -40, 0, -20); g.addColorStop(0, '#b9c4e2'); g.addColorStop(1, '#5c678a'); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#12172c'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-3.5, -31, 5, 15, 2.5); ctx.fillStyle = '#9aa6c6'; ctx.fill(); ctx.strokeStyle = '#12172c'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -8, -19, 3, 2.6); ctx.fillStyle = '#ffec9e'; ctx.fill();
  ellipse(ctx, 6, -19, 3, 2.6); ctx.fill();
  ellipse(ctx, -8, -19, 1.3, 1.8); ctx.fillStyle = '#d62828'; ctx.fill();
  ellipse(ctx, 6, -19, 1.3, 1.8); ctx.fill();
  ctx.strokeStyle = '#173d19'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-7, -11); ctx.quadraticCurveTo(-1, -7, 6, -11); ctx.stroke();
  poly(ctx, [[-7, -11], [-2, -12], [-5, -5]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.4; ctx.stroke();
  poly(ctx, [[6, -11], [2, -12], [4, -5]]); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.translate(11, 2);
  ctx.rotate(-0.12 + wind * 0.25);
  ellipse(ctx, 0, 0, 19, 23); ctx.fillStyle = '#d9c07a'; ctx.fill(); ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 3; ctx.stroke();
  g = ctx.createLinearGradient(-15, -19, 15, 19); g.addColorStop(0, '#dfe7fb'); g.addColorStop(0.5, '#9aa9ce'); g.addColorStop(1, '#55648c');
  ellipse(ctx, 0, 0, 14.6, 18.6); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2a3354'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(42,51,84,0.6)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(0, -18.6); ctx.lineTo(0, 18.6); ctx.moveTo(-14.6, 0); ctx.lineTo(14.6, 0); ctx.stroke();
  ellipse(ctx, 0, 0, 6, 6); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -1.8, -2, 1.8, 1.8); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
  for (let i = 0; i < 8; i++) { const a = i * (TAU / 8) + 0.2; ellipse(ctx, Math.cos(a) * 16.7, Math.sin(a) * 20.5, 1.6, 1.6); ctx.fillStyle = '#fff3c4'; ctx.fill(); }
  ctx.restore();
}

/** Rotation arrow around a shieldbearer: the arrow shows the spin the hero MUST use to hit it. */
export function drawShieldGuide(ctx, e, t) {
  const dir = -e.shieldSide;
  const col = dir > 0 ? '#ffd166' : '#5ef2ff';
  const pop = e.shieldTurn > 0 ? 1 - e.shieldTurn / 0.35 : 0;
  const r = e.radius + 15 + pop * 5 + (e.shieldPulse > 0 ? 3 : 0);
  const a0 = -2.4;
  const a1 = dir > 0 ? a0 + 4.9 : a0 - 4.9;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8,6,22,0.62)'; ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.arc(0, 0, r, a0, a1, dir < 0); ctx.stroke();
  ctx.save();
  if (!glow(ctx, col, 8)) { /* low fx */ }
  ctx.strokeStyle = col; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.arc(0, 0, r, a0, a1, dir < 0); ctx.stroke();
  const tang = a1 + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  ctx.translate(Math.cos(a1) * r, Math.sin(a1) * r);
  ctx.rotate(tang);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-4, -6.8); ctx.lineTo(-4, 6.8); ctx.closePath(); ctx.fill();
  ctx.restore();
  const oa = a1 + Math.PI * (dir > 0 ? 0.6 : -0.6);
  ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 6 + e.bob);
  ctx.fillStyle = '#b9ffdd';
  starPath(ctx, Math.cos(oa) * (r + 1), Math.sin(oa) * (r + 1), 5, 2.1, 4, t * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (e.shieldPulse > 0) {
    const k = clamp(e.shieldPulse / 0.28, 0, 1);
    ctx.strokeStyle = `rgba(255,255,255,${k * 0.85})`;
    ctx.lineWidth = 3 + 5 * k;
    ctx.beginPath(); ctx.arc(0, 0, r + 5 + (1 - k) * 8, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.font = `18px ${BANGERS}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const label = `${dir > 0 ? '↻' : '↺'} HIT THIS WAY`;
  const ly = e.y - e.radius * 1.55 - 27;
  ctx.strokeStyle = 'rgba(8,6,22,0.88)'; ctx.lineWidth = 5; ctx.strokeText(label, e.x, ly);
  ctx.fillStyle = col; ctx.fillText(label, e.x, ly);
  ctx.restore();
}

export function drawSlime(ctx, e, t) {
  const squash = 0.86 + 0.14 * Math.sin(e.anim * 5 + e.bob);
  const sy = 1 + (1 - squash) * 0.6;
  const g = ctx.createRadialGradient(-6, -8, 2, 0, 2, 24);
  g.addColorStop(0, '#dcffa6'); g.addColorStop(0.45, '#7be06b'); g.addColorStop(1, '#2c8a44');
  ctx.beginPath();
  ctx.moveTo(-21, 11);
  ctx.quadraticCurveTo(-23, -3 - 8 * squash, -8, -8 - 10 * squash);
  ctx.quadraticCurveTo(0, -22 * sy, 8, -8 - 10 * squash);
  ctx.quadraticCurveTo(23, -3 - 8 * squash, 21, 11);
  ctx.quadraticCurveTo(12, 20, 0, 19);
  ctx.quadraticCurveTo(-12, 20, -21, 11);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1c4a26'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
  ellipse(ctx, -9, -9 - 4 * squash, 5, 2.8); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  ellipse(ctx, 9, 5, 3, 3); ctx.fillStyle = 'rgba(20,60,30,0.35)'; ctx.fill();
  ellipse(ctx, -4, 10, 2, 2); ctx.fill();
  ellipse(ctx, -15, 15, 2.6, 4); ctx.fillStyle = '#7be06b'; ctx.fill();
  ellipse(ctx, 13, 16, 2.2, 3.4); ctx.fill();
  ellipse(ctx, -6, 0, 4.2, 4.8); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#173d19'; ctx.lineWidth = 1.8; ctx.stroke();
  ellipse(ctx, 7, 0, 4.2, 4.8); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  ellipse(ctx, -4.4, 1, 2.1, 2.5); ctx.fillStyle = '#132a16'; ctx.fill();
  ellipse(ctx, 8.6, 1, 2.1, 2.5); ctx.fill();
  ctx.beginPath(); ctx.arc(1, 6, 3.6, 0.15, Math.PI - 0.15); ctx.strokeStyle = '#173d19'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke();
}

/* ------------------------------- new foes -------------------------------- */

/** Cave Bat: tiny, fast lunger with flapping wings. */
export function drawBat(ctx, e, t) {
  ctx.lineJoin = 'round';
  const flap = Math.sin(t * 16 + e.bob) * 0.55;
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 6, -2); ctx.rotate(s * (0.25 + flap * s));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 13, -12, s * 26, -4);
    ctx.quadraticCurveTo(s * 20, 0, s * 18, 6);
    ctx.quadraticCurveTo(s * 13, 2, s * 10, 8);
    ctx.quadraticCurveTo(s * 5, 3, 0, 8);
    ctx.closePath();
    ctx.fillStyle = '#4a3470'; ctx.fill(); ctx.strokeStyle = '#1a0f2e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(179,136,255,0.55)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(s * 3, 2); ctx.lineTo(s * 22, -3); ctx.moveTo(s * 4, 5); ctx.lineTo(s * 15, 5); ctx.stroke();
    ctx.restore();
  }
  // Ears
  poly(ctx, [[-7, -8], [-5, -19], [0, -9]]); ctx.fillStyle = '#6b4fa0'; ctx.fill(); ctx.strokeStyle = '#1a0f2e'; ctx.lineWidth = 2; ctx.stroke();
  poly(ctx, [[7, -8], [5, -19], [0, -9]]); ctx.fill(); ctx.stroke();
  // Body
  const g = ctx.createLinearGradient(0, -10, 0, 10);
  g.addColorStop(0, '#8a6cd0'); g.addColorStop(1, '#3a2568');
  ellipse(ctx, 0, 0, 10, 10.5); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1a0f2e'; ctx.lineWidth = 2.4; ctx.stroke();
  // Cheek fur
  poly(ctx, [[-8, 1], [-12, 5], [-7, 6]]); ctx.fillStyle = '#a98be6'; ctx.fill(); ctx.stroke();
  poly(ctx, [[8, 1], [12, 5], [7, 6]]); ctx.fill(); ctx.stroke();
  // Eyes
  ellipse(ctx, -3.6, -2, 2.4, 2.6); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.strokeStyle = '#2a1540'; ctx.lineWidth = 1.1; ctx.stroke();
  ellipse(ctx, 3.6, -2, 2.4, 2.6); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.stroke();
  ellipse(ctx, -3.2, -1.8, 1, 1.6); ctx.fillStyle = '#2a1020'; ctx.fill();
  ellipse(ctx, 4, -1.8, 1, 1.6); ctx.fill();
  // Fangs
  poly(ctx, [[-3, 3], [0, 3], [-1.5, 8]]); ctx.fillStyle = '#fff6e0'; ctx.fill();
  poly(ctx, [[3, 3], [0, 3], [1.5, 8]]); ctx.fill();
}

/** Iron Tusk: armored boar that winds up and charges in a straight line. */
export function drawBoar(ctx, e, t) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const run = e.state === 'charge' ? 0.16 : 0.08;
  // Tail
  ctx.beginPath(); ctx.moveTo(-24, -2); ctx.quadraticCurveTo(-33, -8 + Math.sin(t * 12 + e.bob) * 4, -30, -15);
  ctx.strokeStyle = '#5c3320'; ctx.lineWidth = 3; ctx.stroke();
  // Back legs
  ellipse(ctx, -15, 18, 6.5, 4.6); ctx.fillStyle = '#4c2a1a'; ctx.fill(); ctx.strokeStyle = '#1f0f08'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, 10, 19, 6.5, 4.6); ctx.fill(); ctx.stroke();
  // Bristly back mane
  for (let i = 0; i < 5; i++) {
    const bx = -16 + i * 7;
    poly(ctx, [[bx - 4, -12], [bx, -23 - (i % 2) * 3], [bx + 4, -13]]);
    ctx.fillStyle = i % 2 ? '#d98a4e' : '#a85a32'; ctx.fill(); ctx.strokeStyle = '#3a1c0e'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  // Body
  let g = ctx.createLinearGradient(0, -18, 0, 22);
  g.addColorStop(0, '#c9763f'); g.addColorStop(0.55, '#8e4a26'); g.addColorStop(1, '#4f2614');
  ellipse(ctx, -2, 2, 27, 19); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#241008'; ctx.lineWidth = 3; ctx.stroke();
  // Iron flank plates
  ctx.beginPath(); ctx.roundRect(-17, -7, 21, 16, 5); ctx.fillStyle = '#7c88a8'; ctx.fill(); ctx.strokeStyle = '#1c2238'; ctx.lineWidth = 2.4; ctx.stroke();
  ellipse(ctx, -12, -3, 2, 2); ctx.fillStyle = '#cfd8ee'; ctx.fill();
  ellipse(ctx, -3, 5, 2, 2); ctx.fill();
  ellipse(ctx, -12, 6, 2, 2); ctx.fill();
  // Front legs
  ellipse(ctx, 14 + run * 6, 21, 7, 5); ctx.fillStyle = '#6e3a20'; ctx.fill(); ctx.strokeStyle = '#1f0f08'; ctx.lineWidth = 2.2; ctx.stroke();
  // Head
  g = ctx.createLinearGradient(0, -14, 0, 14);
  g.addColorStop(0, '#d98a52'); g.addColorStop(1, '#7c3f20');
  ellipse(ctx, 17, 1, 15, 14); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#241008'; ctx.lineWidth = 2.8; ctx.stroke();
  // Snout
  ellipse(ctx, 31, 5, 7.5, 6); ctx.fillStyle = '#e2a375'; ctx.fill(); ctx.strokeStyle = '#3a1c0e'; ctx.lineWidth = 2.2; ctx.stroke();
  ellipse(ctx, 33, 3.6, 1.6, 2); ctx.fillStyle = '#2a1208'; ctx.fill();
  ellipse(ctx, 33, 7, 1.6, 2); ctx.fill();
  // Ears
  poly(ctx, [[9, -11], [12, -22], [19, -12]]); ctx.fillStyle = '#a85a32'; ctx.fill(); ctx.strokeStyle = '#241008'; ctx.lineWidth = 2; ctx.stroke();
  // Eye + brow
  ctx.save(); glow(ctx, '#ff5d3d', 7);
  ellipse(ctx, 19, -4, 3, 2.6); ctx.fillStyle = '#ffb03d'; ctx.fill(); ctx.restore();
  ellipse(ctx, 19.6, -4, 1, 1.8); ctx.fillStyle = '#2a0d00'; ctx.fill();
  ctx.strokeStyle = '#2a1208'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(11, -10); ctx.lineTo(23, -7); ctx.stroke();
  // Iron tusks: big, curved, steel-colored
  for (const [ox, oy, sz, light] of [[27, 8, 1, '#f2f6ff'], [24, 9, 0.8, '#c5d0ea']]) {
    ctx.save(); ctx.translate(ox, oy);
    ctx.beginPath(); ctx.moveTo(-4 * sz, 2 * sz); ctx.quadraticCurveTo(8 * sz, 2 * sz, 10 * sz, -14 * sz);
    ctx.quadraticCurveTo(3 * sz, -6 * sz, -4 * sz, -3 * sz); ctx.closePath();
    ctx.fillStyle = light; ctx.fill(); ctx.strokeStyle = '#1c2238'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
  }
  // Charge dust when running
  if (e.state === 'charge') {
    ctx.strokeStyle = 'rgba(255,220,180,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-30, 8); ctx.lineTo(-44, 8); ctx.moveTo(-28, 16); ctx.lineTo(-40, 16); ctx.stroke();
  }
}

/** Jelly: wobbling arcane ooze used by the Split Ooze and its Oozelets. */
export function drawJelly(ctx, e, t) {
  const big = e.def && e.def.id === 'splitter';
  const wob = Math.sin(e.anim * 6 + e.bob);
  const rx = big ? 22 : 12, ry = big ? 19 : 11;
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.4, 2, 0, 0, rx + 6);
  g.addColorStop(0, '#f7c2ff'); g.addColorStop(0.45, '#c45cf0'); g.addColorStop(1, '#5d1b96');
  ctx.beginPath();
  ctx.moveTo(-rx, ry * 0.55);
  ctx.bezierCurveTo(-rx * 1.1, -ry * 0.6 + wob * 2, -rx * 0.45, -ry * 1.25 - wob * 2, 0, -ry * 1.05 + wob * 1.5);
  ctx.bezierCurveTo(rx * 0.45, -ry * 1.25 - wob * 2, rx * 1.1, -ry * 0.6 + wob * 2, rx, ry * 0.55);
  ctx.quadraticCurveTo(rx * 0.6, ry * 1.05, 0, ry * 0.95);
  ctx.quadraticCurveTo(-rx * 0.6, ry * 1.05, -rx, ry * 0.55);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2e0f52'; ctx.lineWidth = big ? 2.8 : 2.2; ctx.lineJoin = 'round'; ctx.stroke();
  // Nucleus core
  ctx.save(); glow(ctx, '#ff7bf0', big ? 10 : 5);
  ellipse(ctx, 0, 1, rx * 0.28, ry * 0.28); ctx.fillStyle = '#ffe3ff'; ctx.fill(); ctx.restore();
  ellipse(ctx, -rx * 0.42, -ry * 0.45, rx * 0.22, ry * 0.12); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  // Bubbles
  ellipse(ctx, rx * 0.42, ry * 0.3, 2.6, 2.6); ctx.fillStyle = 'rgba(60,15,100,0.4)'; ctx.fill();
  ellipse(ctx, -rx * 0.2, ry * 0.48, 2, 2); ctx.fill();
  if (big) {
    // Small inner blobs hint that it will split.
    ellipse(ctx, -10, 6, 5, 4.4); ctx.fillStyle = 'rgba(255,220,255,0.35)'; ctx.fill();
    ellipse(ctx, 11, 7, 4.4, 4); ctx.fill();
    // Crown drip
    poly(ctx, [[-6, -ry * 1.02], [-2, -ry * 1.5], [2, -ry * 1.05], [6, -ry * 1.4], [8, -ry * 0.95]]);
    ctx.fillStyle = '#c45cf0'; ctx.fill(); ctx.strokeStyle = '#2e0f52'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Eyes
  const ex = rx * 0.3, ey = -ry * 0.05, er = big ? 4.4 : 2.8;
  ellipse(ctx, -ex, ey, er, er * 1.1); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#2e0f52'; ctx.lineWidth = 1.6; ctx.stroke();
  ellipse(ctx, ex, ey, er, er * 1.1); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  ellipse(ctx, -ex + er * 0.35, ey + er * 0.2, er * 0.45, er * 0.55); ctx.fillStyle = '#2a0a4a'; ctx.fill();
  ellipse(ctx, ex + er * 0.35, ey + er * 0.2, er * 0.45, er * 0.55); ctx.fill();
  // Mouth
  ctx.beginPath(); ctx.arc(0, ry * 0.3, big ? 4 : 2.4, 0.15, Math.PI - 0.15); ctx.strokeStyle = '#2e0f52'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke();
}

/** Skeleton: light minion raised by the Bone Caller. */
export function drawSkeleton(ctx, e, t) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const wind = e.state === 'windup' ? clamp(e.t / e.windupTime, 0, 1) : 0;
  const step = Math.sin(e.anim * 9 + e.bob) * 1.5;
  // Leg bones
  ctx.strokeStyle = '#e9e2cc'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-4, 8); ctx.lineTo(-5 + step, 19); ctx.moveTo(4, 8); ctx.lineTo(5 - step, 19); ctx.stroke();
  ellipse(ctx, -5 + step, 20, 4, 2.4); ctx.fillStyle = '#d6cfb8'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.4; ctx.stroke();
  ellipse(ctx, 5 - step, 20, 4, 2.4); ctx.fillStyle = '#d6cfb8'; ctx.fill(); ctx.stroke();
  // Ribcage / spine
  ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(-7, -6, 14, 16, 5); ctx.fillStyle = 'rgba(233,226,204,0.92)'; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#8d8468'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-6, -1); ctx.lineTo(6, -1); ctx.moveTo(-6, 4); ctx.lineTo(6, 4); ctx.moveTo(0, -5); ctx.lineTo(0, 9); ctx.stroke();
  // Shield arm
  ctx.strokeStyle = '#e9e2cc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(-14, 4); ctx.stroke();
  // Rusty sword arm
  ctx.save(); ctx.translate(8, -3); ctx.rotate(-0.5 - wind * 0.9);
  ctx.strokeStyle = '#e9e2cc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(8, 2); ctx.stroke();
  poly(ctx, [[7, -2], [24, -9], [26, -7], [10, 2]]); ctx.fillStyle = '#c3cde2'; ctx.fill(); ctx.strokeStyle = '#232a44'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = '#8a5a2f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(4, 5); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(10, 4); ctx.stroke();
  ctx.restore();
  // Skull
  const g = ctx.createLinearGradient(0, -24, 0, -6);
  g.addColorStop(0, '#fffdf2'); g.addColorStop(1, '#cdc4a8');
  ellipse(ctx, 0, -14, 9.5, 9); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-5, -10, 10, 6, 2); ctx.fillStyle = '#f1ead4'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-2, -9); ctx.lineTo(-2, -6); ctx.moveTo(2, -9); ctx.lineTo(2, -6); ctx.stroke();
  ellipse(ctx, -3.8, -15, 2.6, 3); ctx.fillStyle = '#140c1e'; ctx.fill();
  ellipse(ctx, 3.8, -15, 2.6, 3); ctx.fill();
  ctx.save(); glow(ctx, '#b04bff', 6);
  ellipse(ctx, -3.6, -15, 1.2, 1.4); ctx.fillStyle = '#c98cff'; ctx.fill();
  ellipse(ctx, 4, -15, 1.2, 1.4); ctx.fill();
  ctx.restore();
  // Crack in skull
  ctx.strokeStyle = '#6b634c'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(1, -23); ctx.lineTo(3, -19); ctx.lineTo(1, -17); ctx.stroke();
}

/** Bone Caller: hooded necromancer that raises skeletons. */
export function drawNecro(ctx, e, t) {
  ctx.lineJoin = 'round';
  const casting = e.state === 'windup' && e.attackKind === 'summon';
  const p = casting ? clamp(e.t / e.windupTime, 0, 1) : 0;
  // Tattered robe
  let g = ctx.createLinearGradient(0, -22, 0, 22);
  g.addColorStop(0, '#3f8f74'); g.addColorStop(0.6, '#1e4d40'); g.addColorStop(1, '#12291f');
  ctx.beginPath();
  ctx.moveTo(-12, -14); ctx.quadraticCurveTo(-20, 6, -16, 21); ctx.lineTo(-10, 17); ctx.lineTo(-7, 23); ctx.lineTo(-2, 18);
  ctx.lineTo(2, 23); ctx.lineTo(7, 17); ctx.lineTo(11, 21); ctx.lineTo(13, 17); ctx.quadraticCurveTo(20, 6, 12, -14);
  ctx.quadraticCurveTo(0, -22, -12, -14); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#0a1a14'; ctx.lineWidth = 2.6; ctx.stroke();
  // Bone charms on the hem
  for (const [bx, by] of [[-11, 16], [0, 19], [10, 15]]) {
    ctx.beginPath(); ctx.roundRect(bx - 1.4, by - 3, 2.8, 7, 1.4); ctx.fillStyle = '#f1e3c2'; ctx.fill(); ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Shoulder bone pauldrons
  for (const s of [-1, 1]) {
    ellipse(ctx, s * 15, -8, 6.5, 5.4); ctx.fillStyle = '#e9e2cc'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 2; ctx.stroke();
    ellipse(ctx, s * 15, -8, 2, 2); ctx.fillStyle = '#1e4d40'; ctx.fill();
  }
  // Hood + tall collar
  poly(ctx, [[-15, -10], [-13, -29], [-4, -18]]); ctx.fillStyle = '#2c6e59'; ctx.fill(); ctx.strokeStyle = '#0a1a14'; ctx.lineWidth = 2.2; ctx.stroke();
  poly(ctx, [[15, -10], [13, -29], [4, -18]]); ctx.fillStyle = '#2c6e59'; ctx.fill(); ctx.strokeStyle = '#0a1a14'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-11, -12); ctx.quadraticCurveTo(-12, -32, 0, -33); ctx.quadraticCurveTo(12, -32, 11, -12); ctx.closePath();
  ctx.fillStyle = '#2c6e59'; ctx.fill(); ctx.strokeStyle = '#0a1a14'; ctx.lineWidth = 2.4; ctx.stroke();
  // Skull mask inside the hood
  ellipse(ctx, 0, -12, 8, 8.6); ctx.fillStyle = '#f4eedb'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(ctx, -3.2, -13, 2.4, 2.8); ctx.fillStyle = '#141018'; ctx.fill();
  ellipse(ctx, 3.2, -13, 2.4, 2.8); ctx.fill();
  ctx.save(); glow(ctx, '#7dffb2', 8);
  ellipse(ctx, -3, -13, 1.2, 1.5); ctx.fillStyle = '#7dffb2'; ctx.fill();
  ellipse(ctx, 3.4, -13, 1.2, 1.5); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-3, -8); ctx.lineTo(-3, -6); ctx.moveTo(0, -8); ctx.lineTo(0, -5.5); ctx.moveTo(3, -8); ctx.lineTo(3, -6); ctx.stroke();
  // Staff with a skull lantern
  ctx.save(); ctx.translate(17, 0);
  ctx.beginPath(); ctx.moveTo(1, 20); ctx.lineTo(4, -14); ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = '#2e1c0e'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.save(); glow(ctx, '#7dffb2', 10 + p * 12);
  ellipse(ctx, 4, -19, 5.6, 5.2); ctx.fillStyle = '#7dffb2'; ctx.fill();
  ellipse(ctx, 4, -19, 5.2, 4.8); ctx.fillStyle = '#f4eedb'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ellipse(ctx, 2.6, -20, 1.3, 1.6); ctx.fillStyle = '#14231c'; ctx.fill();
  ellipse(ctx, 5.6, -20, 1.3, 1.6); ctx.fill();
  ctx.restore();
  // Free hand raised while summoning
  const hy = 2 - p * 8;
  ctx.save(); glow(ctx, '#7dffb2', 6 + p * 10);
  ellipse(ctx, -19, hy, 4.2 + p * 1.4, 4.2 + p * 1.4); ctx.fillStyle = '#f4eedb'; ctx.fill(); ctx.strokeStyle = '#3a3527'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // Rising green motes while summoning
  if (p > 0.15) {
    for (let i = 0; i < 4; i++) {
      const a = t * 3 + i * 1.57;
      ellipse(ctx, Math.cos(a) * 26, 14 - p * 22 + Math.sin(a) * 4, 2.2, 2.2);
      ctx.fillStyle = `rgba(125,255,178,${0.35 + p * 0.5})`; ctx.fill();
    }
  }
}

/** Aegis Warden: rune-armored statue. Its ward is a sealed shell that breaks in ONE
 *  hit (and stops the weapon spin). After that the shell is gone and it is a
 *  smaller, open foe with a glowing core. */
export function drawWarden(ctx, e, t) {
  ctx.lineJoin = 'round';
  const open = !!e.armorBroken;
  const flash = e.armorFlash > 0 ? clamp(e.armorFlash * 3, 0, 1) : 0;
  const pulse = 0.5 + 0.5 * Math.sin(t * 5 + e.bob);
  // Feet
  for (const x of [-11, 11]) {
    ellipse(ctx, x, 23, 8, 5); ctx.fillStyle = '#3c4668'; ctx.fill(); ctx.strokeStyle = '#141a30'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  if (open) {
    // Open body: dark stone core with a glowing cyan heart (vulnerable).
    const g = ctx.createLinearGradient(0, -14, 0, 22); g.addColorStop(0, '#7f90bc'); g.addColorStop(1, '#2f3858');
    ellipse(ctx, 0, 4, 14, 16); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#141a30'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.save(); glow(ctx, '#62e6ff', 12 + pulse * 6);
    poly(ctx, [[0, -8], [7, 4], [0, 15], [-7, 4]]); ctx.fillStyle = '#9ef3ff'; ctx.fill(); ctx.strokeStyle = '#0d4a63'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    // Shards of the broken ward shell on the floor.
    poly(ctx, [[-24, 24], [-15, 14], [-9, 22], [-15, 28]]); ctx.fillStyle = '#8fa0cc'; ctx.fill(); ctx.strokeStyle = '#1b2440'; ctx.lineWidth = 2; ctx.stroke();
    poly(ctx, [[22, 25], [14, 15], [10, 22], [16, 28]]); ctx.fillStyle = '#8fa0cc'; ctx.fill(); ctx.strokeStyle = '#1b2440'; ctx.lineWidth = 2; ctx.stroke();
    // Eyes
    ellipse(ctx, -4.5, -1, 2.4, 2.0); ctx.fillStyle = '#e9ffff'; ctx.fill();
    ellipse(ctx, 4.5, -1, 2.4, 2.0); ctx.fill();
  } else {
    // Sealed ward shell: pauldrons, helmet slit, glowing rune plate.
    const g = ctx.createLinearGradient(0, -30, 0, 28); g.addColorStop(0, '#a9b9e6'); g.addColorStop(0.55, '#7385b8'); g.addColorStop(1, '#46527c');
    for (const s of [-1, 1]) {
      ellipse(ctx, s * 21, -6, 11, 13); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#18203c'; ctx.lineWidth = 2.6; ctx.stroke();
      ellipse(ctx, s * 21, -10, 2.2, 2.2); ctx.fillStyle = '#c7d2f0'; ctx.fill();
    }
    ctx.beginPath(); ctx.roundRect(-19, -14, 38, 40, 11); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#18203c'; ctx.lineWidth = 2.8; ctx.stroke();
    // Helmet
    const hg = ctx.createLinearGradient(0, -32, 0, -8); hg.addColorStop(0, '#c3d0f2'); hg.addColorStop(1, '#7d8fbe');
    ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI, TAU); ctx.lineTo(13, -12); ctx.lineTo(-13, -12); ctx.closePath();
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = '#18203c'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-10.5, -21, 21, 5, 2.5); ctx.fillStyle = '#0d1228'; ctx.fill();
    ctx.save(); glow(ctx, '#ffe066', 8);
    ellipse(ctx, -4.6, -18.5, 2.0, 1.7); ctx.fillStyle = '#ffe066'; ctx.fill();
    ellipse(ctx, 4.6, -18.5, 2.0, 1.7); ctx.fill();
    ctx.restore();
    // Rune plate with the pulsing ward sigil (the one-hit break point).
    ctx.beginPath(); ctx.roundRect(-12, 2, 24, 22, 6); ctx.fillStyle = '#33406a'; ctx.fill(); ctx.strokeStyle = '#18203c'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.save(); glow(ctx, '#8ff5ff', 8 + pulse * 8);
    ctx.strokeStyle = '#9ef3ff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(6, 13); ctx.lineTo(0, 21); ctx.lineTo(-6, 13); ctx.closePath(); ctx.stroke();
    ellipse(ctx, 0, 13, 2.4, 2.4); ctx.fillStyle = '#d6fbff'; ctx.fill();
    ctx.restore();
    // Rivets
    ctx.fillStyle = '#c7d2f0';
    for (const [rx, ry] of [[-15, -10], [15, -10], [-15, 22], [15, 22]]) { ellipse(ctx, rx, ry, 1.8, 1.8); ctx.fill(); }
  }
  if (flash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = flash * 0.32;
    ctx.fillStyle = '#bfe9ff'; ellipse(ctx, 0, 0, e.radius * 0.8, e.radius * 0.95); ctx.fill();
    ctx.restore();
  }
}

/** Orc Pikeman: a long spear makes its reach clear at a glance. The spear pulls
 *  back during the windup and thrusts forward on the strike. */
export function drawPikeman(ctx, e, t) {
  ctx.lineJoin = 'round';
  const wind = e.state === 'windup' ? clamp(e.t / e.windupTime, 0, 1) : 0;
  const thrust = e.state === 'recover' ? 1 : 0;
  const tipX = 62 + thrust * 14 - wind * 18;
  const tipY = -3 - wind * 6;

  // Feet
  for (const x of [-9, 9]) {
    ellipse(ctx, x, 18, 6.5, 4.2); ctx.fillStyle = '#3c6a26'; ctx.fill(); ctx.strokeStyle = '#173010'; ctx.lineWidth = 2; ctx.stroke();
  }

  // Long spear: shaft runs behind the body, the steel head is far past the hand.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 5.2;
  ctx.beginPath(); ctx.moveTo(-30, tipY + 3); ctx.lineTo(tipX - 12, tipY); ctx.stroke();
  ctx.strokeStyle = '#b98345'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(-29, tipY + 3); ctx.lineTo(tipX - 12, tipY); ctx.stroke();
  // Red tassel under the spear head
  poly(ctx, [[tipX - 22, tipY + 1], [tipX - 12, tipY + 1], [tipX - 17, tipY + 10]]); ctx.fillStyle = '#e2443a'; ctx.fill(); ctx.strokeStyle = '#6a1812'; ctx.lineWidth = 1.4; ctx.stroke();
  // Steel spear head
  poly(ctx, [[tipX - 14, tipY - 4.5], [tipX, tipY], [tipX - 14, tipY + 4.5], [tipX - 9, tipY]]);
  ctx.fillStyle = '#dfe8ff'; ctx.fill(); ctx.strokeStyle = '#1c2238'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(tipX - 12, tipY - 1.4); ctx.lineTo(tipX - 3, tipY - 0.4); ctx.stroke();
  ctx.restore();

  // Body: brown leather armor over darker green skin.
  let g = ctx.createLinearGradient(0, -18, 0, 20);
  g.addColorStop(0, '#7cc257'); g.addColorStop(1, '#3a7d2c');
  ellipse(ctx, 0, 0, 18, 19); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#143414'; ctx.lineWidth = 2.6; ctx.stroke();
  g = ctx.createLinearGradient(0, 2, 0, 19);
  g.addColorStop(0, '#c16a3a'); g.addColorStop(1, '#7a3a1d');
  ctx.beginPath(); ctx.roundRect(-13, 3, 26, 15, 5); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3a1a0c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-2, 9); ctx.stroke();
  ellipse(ctx, 0, 10, 2, 2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5c3a05'; ctx.lineWidth = 1; ctx.stroke();

  // Front hand gripping the spear, and the back hand on the shaft.
  ellipse(ctx, -15, -1 + tipY * 0.2, 4.4, 4.4); ctx.fillStyle = '#5fa844'; ctx.fill(); ctx.strokeStyle = '#143414'; ctx.lineWidth = 1.8; ctx.stroke();
  ellipse(ctx, 13, tipY - 1, 4.8, 4.6); ctx.fillStyle = '#6fb650'; ctx.fill(); ctx.strokeStyle = '#143414'; ctx.lineWidth = 1.8; ctx.stroke();

  // Iron helmet with a red crest, so the silhouette reads apart from a Grunt.
  ctx.beginPath();
  ctx.moveTo(-16, -8); ctx.quadraticCurveTo(-15, -25, 0, -26); ctx.quadraticCurveTo(15, -25, 16, -8);
  ctx.lineTo(12, -4); ctx.quadraticCurveTo(0, -9, -12, -4); ctx.closePath();
  g = ctx.createLinearGradient(0, -26, 0, -4); g.addColorStop(0, '#6a7590'); g.addColorStop(1, '#2b3247');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#101522'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-1.5, -37, 3, 13, 1.5); ctx.fillStyle = '#d23b32'; ctx.fill();
  poly(ctx, [[-1.5, -32], [-11, -36], [-1.5, -26]]); ctx.fillStyle = '#e2443a'; ctx.fill(); ctx.strokeStyle = '#6a1812'; ctx.lineWidth = 1.4; ctx.stroke();
  poly(ctx, [[1.5, -32], [11, -36], [1.5, -26]]); ctx.fill(); ctx.stroke();

  // Face
  ellipse(ctx, -6, -6, 3.4, 3.8); ctx.fillStyle = '#fff6e0'; ctx.fill();
  ellipse(ctx, 6, -6, 3.4, 3.8); ctx.fill();
  ellipse(ctx, -5, -6, 1.8, 2.2); ctx.fillStyle = '#ff3b3b'; ctx.fill();
  ellipse(ctx, 7, -6, 1.8, 2.2); ctx.fill();
  ctx.strokeStyle = '#12261a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(-2, -9); ctx.moveTo(11, -11); ctx.lineTo(2, -9); ctx.stroke();
  ctx.strokeStyle = '#143414'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5, 15); ctx.quadraticCurveTo(0, 17, 5, 15); ctx.stroke();
  // Tusks
  poly(ctx, [[-7, 14], [-4, 10], [-3, 16]]); ctx.fillStyle = '#fff3d6'; ctx.fill(); ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.2; ctx.stroke();
  poly(ctx, [[7, 14], [4, 10], [3, 16]]); ctx.fill(); ctx.stroke();

  // Windup glint on the spear head warns of the long stab.
  if (e.state === 'windup' && wind > 0.2) {
    ctx.save(); glow(ctx, '#ffd166', 5 + wind * 12);
    ellipse(ctx, tipX - 2, tipY, 3.2 + wind * 1.6, 3.2 + wind * 1.6);
    ctx.fillStyle = rgba('#fff1b8', 0.55 + wind * 0.4); ctx.fill(); ctx.restore();
  }
}

export const SPRITES = {
  grunt: drawGrunt, goblin: drawGoblin, archer: drawArcher, shaman: drawShaman, warg: drawWarg,
  brute: drawBrute, bulwark: drawBulwark, golem: drawGolem, warden: drawWarden, warlock: drawWarlock, warchief: drawWarchief,
  ogre: drawOgre, lich: drawLich, slime: drawSlime, skeleton: drawSkeleton,
  bat: drawBat, boar: drawBoar, jelly: drawJelly, necro: drawNecro, pikeman: drawPikeman,
};
