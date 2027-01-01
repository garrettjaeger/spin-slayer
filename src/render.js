import { VIEW_W, VIEW_H, FIELD, WAVE_INTRO_TIME } from './config.js';
import { TAU, clamp, easeOutBack } from './utils.js';
import { BANGERS, rgba, glow, lowFx, setLowFx, setFxTier, ellipse, poly, starPath, cachedGrad } from './art/draw.js';
import { SPRITES, drawShieldGuide } from './art/enemies.js';

// Sprite functions that animate with game time or the walk cycle; these need a
// timed re-bake. All other sprites only change with their pose key.
const SPR_ANIMATED = new Set(['warg', 'golem', 'warchief', 'lich', 'bat', 'boar', 'necro', 'warden', 'slime', 'jelly', 'skeleton']);
import { makeHeroLook, drawHero, drawHeroCape } from './art/hero.js';
import { buildBackdrop, themeForLevel, THEMES } from './art/backdrop.js';
import { drawWeapon, drawWaveShot, drawStrike } from './art/weapon.js';

export { setLowFx, setFxTier };

const FALLBACK_LOOK = makeHeroLook(() => 0.37);
const SORT_BY_Y = (a, b) => a.y - b.y;

const POWERUP_ART = {
  heal: { color: '#7dff9b' },
  frenzy: { color: '#ffb347' },
  aegis: { color: '#62e6ff' },
  quake: { color: '#ffd166' },
};

/* ------------------------------------------------------------------ */
/* Renderer: owns the canvas, the cached backdrop and all draw passes.  */
/* ------------------------------------------------------------------ */

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.dpr = 0;
    this.viewW = 0; this.viewH = 0;
    this.tier = 2;      // 2 = High, 1 = Medium (no blur shadows), 0 = Low
    this.resScale = 1;  // adaptive internal resolution multiplier
    this.lowFx = false; // kept for old debug checks (true when tier < 2)
    this.bg = document.createElement('canvas');
    this._bgSeed = null; this._bgLvl = null; this._accent = '#5ef2ff';
    this._coin = null;
    this._glowSprites = new Map();  // cached soft glow dots per color
    this._dotSprites = new Map();   // cached plain dots per color
    this._sparkSprites = new Map(); // cached spark streaks per color
    this._alive = [];               // reused enemy sort list
    this._enemyBounds = new Map();  // sprite type -> local-space bounds
    this._probe = null;             // scratch canvas for one-time bounds scans
    this._sprRes = 2;               // enemy sprite resolution for the current tier
    this._sprEvery = 0.05;          // seconds between enemy sprite re-bakes
    this.resize();
  }

  /** Change quality tier and/or resolution scale. Returns true if anything changed. */
  setQuality(tier, resScale = 1) {
    const t = Math.max(0, Math.min(2, tier | 0));
    const s = Math.max(0.5, Math.min(1, resScale));
    if (t === this.tier && s === this.resScale) return false;
    this.tier = t;
    this.resScale = s;
    this.lowFx = t < 2;
    this.resize();
    return true;
  }

  resize() {
    // Internal resolution follows the quality tier, then the adaptive scale:
    // High up to 2x device pixels, Medium 1.5x, Low 1x (1.25x on tablets).
    // Small screens never go above 1x. The layout scales the canvas, so the
    // HUD and the play field do not move when the internal resolution changes.
    const shortSide = Math.min(window.innerWidth, window.innerHeight);
    const tierCap = this.tier === 2 ? 2 : this.tier === 1 ? 1.5 : (shortSide > 600 ? 1.25 : 1);
    const cap = shortSide > 600 ? tierCap : Math.min(tierCap, 1);
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap) * this.resScale);
    if (Math.abs(dpr - this.dpr) < 0.001 && VIEW_W === this.viewW && VIEW_H === this.viewH) return;
    this.dpr = dpr;
    this.viewW = VIEW_W; this.viewH = VIEW_H;
    this.canvas.width = Math.round(VIEW_W * dpr);
    this.canvas.height = Math.round(VIEW_H * dpr);
    this.bg.width = Math.round(VIEW_W * dpr);
    this.bg.height = Math.round(VIEW_H * dpr);
    this._bgSeed = null; this._bgLvl = null; this._bgTheme = null;
    this.buildBackground();
  }

  /** Repaint the cached backdrop only when the seed or level changed. */
  buildBackground(force = false) {
    const g = this.game;
    const seed = (g.run && g.run.seed) || 0;
    const lvl = g.level || 1;
    const ti = g.themeForLevel ? g.themeForLevel(lvl) : themeForLevel(lvl);
    if (!force && this._bgSeed === seed && this._bgLvl === lvl && this._bgTheme === ti) return;
    this._bgSeed = seed; this._bgLvl = lvl; this._bgTheme = ti;
    this._accent = THEMES[ti].accent;
    const c = this.bg.getContext('2d');
    buildBackdrop(c, VIEW_W, VIEW_H, FIELD, this.dpr, lvl, seed, ti);
  }

  /* ------------------------- small sprite caches ------------------------- */

  _makeCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }

  /** Soft radial glow dot, cached per color. Used by particles and portals. */
  glowSprite(color) {
    let cv = this._glowSprites.get(color);
    if (cv) return cv;
    cv = this._makeCanvas(64, 64);
    const x = cv.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(color, 1));
    g.addColorStop(0.26, rgba(color, 0.78));
    g.addColorStop(0.6, rgba(color, 0.22));
    g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    this._glowSprites.set(color, cv);
    return cv;
  }

  /** Plain round dot, cached per color (used by non-glow particles). */
  dotSprite(color) {
    let cv = this._dotSprites.get(color);
    if (cv) return cv;
    cv = this._makeCanvas(24, 24);
    const x = cv.getContext('2d');
    x.fillStyle = color;
    x.beginPath(); x.arc(12, 12, 10, 0, TAU); x.fill();
    this._dotSprites.set(color, cv);
    return cv;
  }

  /** Short streak, cached per color (used by spark particles). */
  sparkSprite(color) {
    let cv = this._sparkSprites.get(color);
    if (cv) return cv;
    cv = this._makeCanvas(48, 14);
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 48, 0);
    g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.28, rgba(color, 0.85));
    g.addColorStop(0.72, rgba(color, 1)); g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g;
    x.beginPath(); x.roundRect(0, 4, 48, 6, 3); x.fill();
    this._sparkSprites.set(color, cv);
    return cv;
  }

  /* ---------------------- enemy sprite cache (Step 3) ---------------------- */

  /** One-time bounds scan for an enemy sprite: a few poses give the safe box. */
  _enemyBoundsFor(key, sprite, e) {
    const S = 440, O = 220;
    if (!this._probe) this._probe = this._makeCanvas(S, S);
    if (this._probe.width !== S) { this._probe.width = S; this._probe.height = S; }
    const pc = this._probe.getContext('2d', { willReadFrequently: true });
    const base = {
      type: e.type, def: e.def, x: 0, y: 0, radius: e.radius, boss: !!e.boss, hp: 1, maxHp: 1,
      state: 'chase', attackKind: null, t: 0, windupTime: 1, bob: 0, anim: 0,
      armorBroken: false, armorStage: 0, armorFlash: 0, enraged: false, shieldSide: 0, shieldTurn: 0, shieldPulse: 0,
    };
    const poses = [
      { state: 'chase', t: 0, anim: 0, bob: 0 },
      { state: 'chase', t: 0.87, anim: 1.9, bob: 1.3 },
      { state: 'windup', attackKind: 'melee', t: 0.6 },
      { state: 'windup', attackKind: 'shoot', t: 0.95 },
      { state: 'windup', attackKind: 'cast', t: 0.95 },
      { state: 'windup', attackKind: 'ring', t: 0.95 },
      { state: 'windup', attackKind: 'summon', t: 0.95 },
      { state: 'windup', attackKind: 'charge', t: 0.7 },
      { state: 'charge', t: 0.2, anim: 2, bob: 0.5 },
      { state: 'chase', t: 0.4, anim: 3, bob: 2, armorBroken: true, armorStage: 1, armorFlash: 0.3 },
    ];
    let x0 = O, y0 = O, x1 = -O, y1 = -O;
    for (const pose of poses) {
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.clearRect(0, 0, S, S);
      pc.setTransform(1, 0, 0, 1, O, O);
      const pe = Object.assign({}, base, pose);
      pc.save();
      try { sprite(pc, pe, pose.t); } catch { /* keep the bounds of the other poses */ }
      pc.restore();
      let img;
      try { img = pc.getImageData(0, 0, S, S).data; } catch { continue; }
      for (let y = 0; y < S; y += 2) {
        const row = y * S * 4;
        for (let x = 0; x < S; x += 2) {
          if (img[row + x * 4 + 3] > 6) {
            const lx = x - O, ly = y - O;
            if (lx < x0) x0 = lx; if (lx > x1) x1 = lx;
            if (ly < y0) y0 = ly; if (ly > y1) y1 = ly;
          }
        }
      }
    }
    const pad = 14;
    const b = { x0: Math.floor(x0 - pad), y0: Math.floor(y0 - pad), x1: Math.ceil(x1 + pad), y1: Math.ceil(y1 + pad) };
    this._enemyBounds.set(key, b);
    return b;
  }

  /** Visual pose key: windup stages and shell state re-bake at once. */
  _enemyPoseKey(e) {
    let k = e.state || 'chase';
    if (e.state === 'windup') {
      const p = clamp(e.t / (e.windupTime || 1), 0, 1);
      k += `|${e.attackKind || ''}|${Math.min(3, Math.floor(p * 4))}`;
    }
    if (e.armorBroken) k += '|open';
    else if (e.armorStage) k += '|cracked';
    return k;
  }

  /** Draw the vector sprite into the enemy's own offscreen canvas. */
  _bakeEnemy(e, sprite, t, bounds, pose) {
    const res = this._sprRes;
    const w = bounds.x1 - bounds.x0, h = bounds.y1 - bounds.y0;
    const cw = Math.max(1, Math.ceil(w * res)), ch = Math.max(1, Math.ceil(h * res));
    let cv = e._spr;
    if (!cv) cv = e._spr = this._makeCanvas(cw, ch);
    else if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const sc = cv.getContext('2d');
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.clearRect(0, 0, cw, ch);
    sc.setTransform(res, 0, 0, res, -bounds.x0 * res, -bounds.y0 * res);
    sc.save();
    sprite(sc, e, t);
    sc.restore();
    e._sprPose = pose;
    e._sprRes = res;
    e._sprAt = t;
  }

  /** Draw one enemy from its cached offscreen sprite; re-bake on pose change or timer. */
  drawEnemySprite(ctx, e, sprite, t) {
    if (e._sprBroken) { sprite(ctx, e, t); return; }
    const key = `${e.type}|${e.def.id || ''}|${e.boss ? 'b' : ''}`;
    let bounds = this._enemyBounds.get(key);
    if (!bounds) bounds = this._enemyBoundsFor(key, sprite, e);
    const pose = this._enemyPoseKey(e);
    const res = this._sprRes;
    const stale = !e._spr || e._sprPose !== pose || e._sprRes !== res || t < (e._sprAt ?? 0);
    // Only foes whose art moves over time need a timed re-bake; the rest keep
    // their cached sprite until their pose changes.
    const due = !stale && SPR_ANIMATED.has(e.type) && (t - e._sprAt) >= this._sprEvery + ((e.id % 5) * 0.003);
    if (stale || due) {
      try { this._bakeEnemy(e, sprite, t, bounds, pose); }
      catch { e._sprBroken = true; }
    }
    if (e._sprBroken || !e._spr) { sprite(ctx, e, t); return; }
    ctx.drawImage(e._spr, bounds.x0, bounds.y0, bounds.x1 - bounds.x0, bounds.y1 - bounds.y0);
  }

  /** Cached coin sprite so a coin pile costs one drawImage per coin. */
  coinSprite() {
    if (this._coin) return this._coin;
    const cv = document.createElement('canvas');
    cv.width = 40; cv.height = 40;
    const x = cv.getContext('2d');
    x.translate(20, 20);
    const g = x.createLinearGradient(-10, -10, 10, 10);
    g.addColorStop(0, '#fff6b8'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#e79a12');
    x.beginPath(); x.arc(0, 0, 10, 0, TAU); x.fillStyle = g; x.fill();
    x.strokeStyle = '#7a4c00'; x.lineWidth = 2.2; x.stroke();
    x.beginPath(); x.arc(0, 0, 6.6, 0, TAU); x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 1.4; x.stroke();
    starPath(x, 0, 0, 4.8, 2.1, 5, -Math.PI / 2); x.fillStyle = '#9a6208'; x.fill();
    this._coin = cv;
    return cv;
  }

  render() {
    const ctx = this.ctx;
    const g = this.game;
    this.buildBackground();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    // Enemy sprite cache settings for this frame: sharper and fresher on High,
    // smaller and slower to re-bake on Low.
    this._sprRes = this.tier === 2 ? 2 : this.tier === 1 ? 1.5 : 1.25;
    this._sprEvery = this.tier === 2 ? 0.05 : this.tier === 1 ? 0.065 : 0.085;
    const sh = g.shake;
    const ox = sh > 0.2 ? (Math.random() * 2 - 1) * sh : 0;
    const oy = sh > 0.2 ? (Math.random() * 2 - 1) * sh : 0;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(this.bg, 0, 0, VIEW_W, VIEW_H);
    this.drawFloorFx(ctx);
    this.drawStrikes(ctx);
    this.drawTelegraphs(ctx);
    this.drawRings(ctx);
    this.drawPickups(ctx);
    this.drawChests(ctx);
    this.drawObstacles(ctx);
    this.drawDashes(ctx);
    this.drawEnemies(ctx);
    this.drawPlayer(ctx);
    this.drawMinis(ctx);
    if (g.offhand) drawWeapon(ctx, g, g.offhand);
    drawWeapon(ctx, g);
    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    this.drawImpacts(ctx);
    this.drawTexts(ctx);
    ctx.restore();

    this.drawVignettes(ctx);
  }

  /* --------------------------- floor fx --------------------------- */

  drawFloorFx(ctx) {
    const t = this.game.time;
    const ac = this._accent;
    ctx.save();
    ctx.translate(FIELD.cx, FIELD.cy);
    ctx.rotate(t * 0.05);
    ctx.strokeStyle = rgba(ac, 0.1); ctx.lineWidth = 3; ctx.setLineDash([22, 18]);
    ctx.beginPath(); ctx.arc(0, 0, 214, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(-t * 0.11);
    ctx.strokeStyle = 'rgba(255,209,102,0.07)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 170, 0, TAU); ctx.stroke();
    ctx.restore();
    if (this.game.waveStartT > 0 && this.game.state === 'playing') {
      // Soft golden "get ready" pulse under the hero.
      const k = clamp(1 - this.game.waveStartT / WAVE_INTRO_TIME, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.5;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(this.game.player.x, this.game.player.y, 30 + k * 90, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  /* --------------------------- telegraphs --------------------------- */

  drawTelegraphs(ctx) {
    const g = this.game;
    const t = g.time;
    const pr = g.player.radius; // warnings match the real collision shapes

    for (const e of g.enemies) {
      if (e.dead) continue;
      if (e.state === 'spawn') {
        this.drawPortal(ctx, e, t);
        continue;
      }
      if (e.state !== 'windup') continue;
      const p = clamp(e.t / e.windupTime, 0, 1);
      const kind = e.attackKind;
      const def = e.def;
      ctx.save();
      if (kind === 'melee') {
        const half = (def.arc || 1.3) / 2 + 0.12;
        const reach = def.range + pr * 0.65;
        ctx.translate(e.x, e.y);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, reach, e.aim - half, e.aim + half); ctx.closePath();
        ctx.fillStyle = rgba('#ff5d73', 0.08 + 0.17 * p); ctx.fill();
        ctx.strokeStyle = rgba('#ffd0a8', 0.35 + 0.45 * p); ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, reach * (0.35 + 0.65 * p), e.aim - half, e.aim + half);
        ctx.strokeStyle = rgba('#fff1d6', 0.2 + 0.35 * p); ctx.lineWidth = 5; ctx.stroke();
      } else if (kind === 'slam') {
        const reach = def.slamRadius + pr * 0.4;
        ctx.translate(e.x, e.y);
        ctx.beginPath(); ctx.arc(0, 0, reach, 0, TAU);
        ctx.fillStyle = rgba(e.solid ? '#ffb347' : '#ff7a8a', 0.05 + 0.11 * p); ctx.fill();
        ctx.setLineDash([14, 11]); ctx.lineDashOffset = -t * 46;
        ctx.strokeStyle = rgba(e.solid ? '#ffd166' : '#ff9b9b', 0.4 + 0.5 * p); ctx.lineWidth = 3.2; ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(0, 0, reach * p, 0, TAU);
        ctx.fillStyle = rgba(e.solid ? '#ffb347' : '#ff5d73', 0.14); ctx.fill();
        ctx.strokeStyle = rgba('#ffe6b0', 0.5); ctx.lineWidth = 2.4;
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8 + 0.2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * (reach - 12), Math.sin(a) * (reach - 12)); ctx.lineTo(Math.cos(a) * (reach + 4), Math.sin(a) * (reach + 4)); ctx.stroke();
        }
      } else if (kind === 'lunge') {
        const len = e.lungeSpeed * def.lungeTime;
        const wd = 2 * (e.radius + pr + 6);
        ctx.translate(e.x, e.y); ctx.rotate(e.aim);
        const gr = ctx.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, rgba('#ff5d73', 0.08 + 0.14 * p)); gr.addColorStop(1, rgba('#ff5d73', 0.04 + 0.06 * p));
        ctx.fillStyle = gr; ctx.fillRect(0, -wd / 2, len, wd);
        ctx.strokeStyle = rgba('#ffb199', 0.35 + 0.4 * p); ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 55;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke(); ctx.setLineDash([]);
        poly(ctx, [[len + 14, 0], [len - 8, -wd / 2 - 3], [len - 8, wd / 2 + 3]]);
        ctx.fillStyle = rgba('#ff8a8a', 0.35 + 0.45 * p); ctx.fill();
        ctx.strokeStyle = rgba('#ffe0c2', 0.4 + 0.4 * p); ctx.lineWidth = 2; ctx.stroke();
      } else if (kind === 'shoot' || kind === 'throw') {
        const col = kind === 'shoot' ? '#ffd166' : '#ff9f43';
        const pd = def.projectile || {};
        const count = kind === 'throw' ? Math.max(1, e.throwCount || 1) : Math.max(1, pd.count || 1);
        const spread = kind === 'throw' ? (e.throwSpread || 0.26) : (pd.spread || 0);
        const len = Math.min(760, (pd.speed || 300) * (pd.life || 4));
        ctx.translate(e.x, e.y);
        // One ray per projectile in the volley, including enraged Ogre boulders.
        for (let i = 0; i < count; i++) {
          const a = (e.aim || 0) + (i - (count - 1) / 2) * spread;
          ctx.save();
          ctx.rotate(a);
          if (kind === 'throw') {
            const gr = ctx.createLinearGradient(0, 0, len, 0);
            gr.addColorStop(0, rgba('#ff9f43', 0.2 + 0.2 * p)); gr.addColorStop(1, rgba('#ff9f43', 0));
            ctx.fillStyle = gr; ctx.fillRect(e.radius + 10, -18, len, 36);
          }
          ctx.strokeStyle = rgba(col, 0.25 + 0.5 * p); ctx.lineWidth = kind === 'shoot' ? 2.4 : 3.2;
          ctx.setLineDash([kind === 'shoot' ? 9 : 14, 10]); ctx.lineDashOffset = -t * 40;
          ctx.beginPath(); ctx.moveTo(e.radius + 12, 0); ctx.lineTo(len, 0); ctx.stroke();
          ctx.setLineDash([]);
          poly(ctx, [[len + 3, 0], [len - 13, -8], [len - 13, 8]]);
          ctx.fillStyle = rgba(col, 0.35 + 0.45 * p); ctx.fill();
          if (kind === 'throw') {
            ctx.save(); ctx.translate(e.radius + 26, 0); glow(ctx, '#ffd166', 12);
            ctx.beginPath(); ctx.arc(0, 0, 8 + p * 9, 0, TAU); ctx.fillStyle = '#cdbb9b'; ctx.fill(); ctx.strokeStyle = '#33271e'; ctx.lineWidth = 2.4; ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }
      } else if (kind === 'summon') {
        // Bone Caller: green circle and rising sparks where skeletons will rise.
        ctx.translate(e.x, e.y);
        ctx.strokeStyle = rgba('#7dffb2', 0.3 + 0.5 * p); ctx.lineWidth = 3;
        ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(0, 2, e.radius + 34 + p * 12, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.ellipse(0, e.radius * 0.7, 26 + p * 12, 10 + p * 5, 0, 0, TAU);
        ctx.fillStyle = rgba('#7dffb2', 0.08 + 0.14 * p); ctx.fill();
        for (let i = 0; i < 5; i++) {
          const a = t * 2 + i * 1.26;
          const rr = 22 + (i % 2) * 14;
          ellipse(ctx, Math.cos(a) * rr, e.radius * 0.7 - p * 26 + Math.sin(a) * 6, 2.6, 3.4);
          ctx.fillStyle = rgba('#b9ffdd', 0.4 + 0.4 * p); ctx.fill();
        }
      } else if (kind === 'cast' || kind === 'ring') {
        const isRing = kind === 'ring';
        const col = isRing ? '#5ef2ff' : (def.projectile && def.projectile.color) || '#b388ff';
        ctx.translate(e.x, e.y);
        const baseR = isRing ? e.radius + 34 : e.radius + 14;
        ctx.strokeStyle = rgba(col, 0.25 + 0.5 * p); ctx.lineWidth = 3;
        ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 50;
        ctx.beginPath(); ctx.arc(0, 0, baseR + p * 10, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(0, 0, (baseR + p * 10) * 0.55, 0, TAU);
        ctx.fillStyle = rgba(col, 0.06 + 0.12 * p); ctx.fill();
        if (isRing) {
          const count = e.enraged ? def.ringCount + 2 : def.ringCount;
          for (let i = 0; i < count; i++) {
            const a = e.ringOffset + (i * TAU) / count;
            const rr = 44 + p * 18;
            ctx.save(); glow(ctx, col, 8);
            ctx.beginPath(); ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 4 + p * 3, 0, TAU);
            ctx.fillStyle = rgba(col, 0.4 + 0.5 * p); ctx.fill(); ctx.restore();
          }
        } else {
          // Fan caster: draw every ray of the volley, not only the middle one.
          const pd = def.projectile || {};
          const count = Math.max(1, pd.count || 1);
          const spread = pd.spread || 0;
          const len = Math.min(760, (pd.speed || 220) * (pd.life || 4));
          ctx.save();
          ctx.rotate(e.aim || 0);
          ctx.strokeStyle = rgba(col, 0.2 + 0.3 * p); ctx.lineWidth = 2.2; ctx.setLineDash([4, 10]);
          for (let i = 0; i < count; i++) {
            ctx.save();
            ctx.rotate((i - (count - 1) / 2) * spread);
            ctx.beginPath(); ctx.moveTo(e.radius + 16, 0); ctx.lineTo(len, 0); ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }
      } else if (kind === 'nova') {
        // Close-range pulse: full danger circle, timed like a slam.
        // The final boss uses a gold ember pulse so it reads apart from casters.
        const reach = def.novaRadius || 135;
        const finalBoss = !!(e.boss && def.finalBoss);
        const novaCol = finalBoss ? '#ffd166' : '#5ef2ff';
        const novaEdge = finalBoss ? '#fff0c2' : '#8ff5ff';
        ctx.translate(e.x, e.y);
        ctx.beginPath(); ctx.arc(0, 0, reach, 0, TAU);
        ctx.fillStyle = rgba(novaCol, 0.05 + 0.12 * p); ctx.fill();
        ctx.setLineDash([12, 10]); ctx.lineDashOffset = -t * 46;
        ctx.strokeStyle = rgba(novaEdge, 0.4 + 0.5 * p); ctx.lineWidth = 3.2; ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(0, 0, Math.max(2, reach * p), 0, TAU);
        ctx.fillStyle = rgba(novaCol, 0.16); ctx.fill();
        ctx.strokeStyle = rgba(novaEdge, 0.55); ctx.lineWidth = 2.4; ctx.stroke();
      } else if (kind === 'charge') {
        const len = e.chargeSpeed * (e.enraged ? 1.12 : 1) * def.chargeTime + 40;
        const wd = 2 * (e.radius + pr + 8);
        ctx.translate(e.x, e.y); ctx.rotate(e.aim);
        const gr = ctx.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, rgba('#ff5d73', 0.16 + 0.2 * p)); gr.addColorStop(0.8, rgba('#ff5d73', 0.08 + 0.12 * p)); gr.addColorStop(1, rgba('#ff5d73', 0));
        ctx.fillStyle = gr; ctx.fillRect(0, -wd / 2, len, wd);
        ctx.strokeStyle = rgba('#ffb199', 0.4 + 0.45 * p); ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(0, -wd / 2); ctx.lineTo(len, -wd / 2); ctx.moveTo(0, wd / 2); ctx.lineTo(len, wd / 2); ctx.stroke();
        ctx.strokeStyle = rgba('#fff0d6', 0.22 + 0.5 * p); ctx.lineWidth = 4; ctx.lineCap = 'round';
        const shift = (t * 150) % 72;
        for (let x = 60 + shift; x < len - 30; x += 72) {
          ctx.beginPath(); ctx.moveTo(x - 14, -wd / 2 + 14); ctx.lineTo(x + 12, 0); ctx.lineTo(x - 14, wd / 2 - 14); ctx.stroke();
        }
        poly(ctx, [[len + 16, 0], [len - 18, -wd / 2 - 4], [len - 18, wd / 2 + 4]]);
        ctx.fillStyle = rgba('#ff7a8a', 0.35 + 0.45 * p); ctx.fill();
        ctx.strokeStyle = rgba('#ffe0c2', 0.5 + 0.3 * p); ctx.lineWidth = 2.4; ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawPortal(ctx, e, t) {
    const g = this.game;
    const p = clamp(1 - e.spawnT / e.spawnMax, 0, 1);
    const col = e.boss ? '#ff5d73' : e.solid ? '#ffb347' : e.spawnGreen ? '#7dffb2' : '#b388ff';
    const R = e.radius * (e.boss ? 1.85 : 1.65);
    ctx.save();
    ctx.translate(e.x, e.y + 4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + p * 0.5;
    if (!lowFx()) { ctx.shadowColor = col; ctx.shadowBlur = 18; }
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.rotate(t * 1.6 + e.bob);
    ctx.setLineDash([R * 0.4, R * 0.22]);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(-t * 3.2);
    ctx.beginPath(); ctx.arc(0, 0, R * 0.7, 0, TAU); ctx.stroke();
    ctx.restore();
    // Soft fill from the shared glow sprite instead of a new gradient every frame.
    ctx.globalAlpha = 0.32 + 0.3 * p;
    ctx.drawImage(this.glowSprite(col), -R * 0.9, -R * 0.9, R * 1.8, R * 1.8);
    ctx.globalAlpha = 1;
    if (Math.random() < (this.tier === 0 ? 0.16 : 0.35)) {
      g.addBurst(e.x, e.y + e.radius * 0.6, 1, { color: col, speed: 70, size: 2.8, life: 0.4, glow: true, drag: 1.5, gravity: -120 });
    }
    ctx.restore();
  }

  drawStrikes(ctx) {
    const list = this.game.strikes;
    if (!list || !list.length) return;
    const t = this.game.time;
    for (const s of list) drawStrike(ctx, s, t);
  }

  drawRings(ctx) {
    for (const r of this.game.rings) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color; ctx.lineWidth = r.fill ? 5 : 3.5;
      if (!lowFx()) { ctx.shadowColor = r.color; ctx.shadowBlur = 14; }
      if (r.fill) { ctx.fillStyle = rgba(r.color, 0.08); ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  drawObstacles(ctx) {
    const t = this.game.time;
    const ac = this._accent;
    for (const o of this.game.obstacles) {
      if (o.dead) continue;
      const ratio = o.maxHp ? clamp(o.hp / o.maxHp, 0, 1) : 1;
      const damage = 1 - ratio;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.fillStyle = 'rgba(4,3,16,0.4)';
      ellipse(ctx, 3, o.r * 0.82, o.r * 1.08, o.r * 0.44); ctx.fill();
      ctx.save();
      ctx.rotate(t * 0.35 + o.phase);
      ctx.strokeStyle = rgba(ac, 0.3 + 0.1 * Math.sin(t * 2 + o.phase));
      ctx.lineWidth = 2.4; ctx.setLineDash([7, 9]); ctx.lineDashOffset = -t * 12;
      ctx.beginPath(); ctx.arc(0, 0, o.r + 9, 0, TAU); ctx.stroke();
      ctx.restore();
      // Rock body outline points are computed once per pillar.
      let pts = o.pts;
      if (!pts) {
        pts = o.pts = [];
        for (let i = 0; i < 9; i++) {
          const a = (i * TAU) / 9 + 0.2 + o.seed * 0.01;
          const rr = o.r * (0.93 + 0.08 * Math.sin(i * 2.3 + o.seed));
          pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
        }
      }
      const g = cachedGrad(ctx, `obstacleRock|${o.r}`, (c) => {
        const gr = c.createRadialGradient(-10, -12, 3, 0, 0, o.r * 1.25);
        gr.addColorStop(0, '#9aa4c6'); gr.addColorStop(0.55, '#5a6488'); gr.addColorStop(1, '#333b5e');
        return gr;
      });
      poly(ctx, pts); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#161a34'; ctx.lineWidth = 3.4; ctx.stroke();
      poly(ctx, [[-19, -8], [-10, -22], [8, -24], [0, -8], [-11, 0]]); ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
      poly(ctx, [[6, 10], [18, 4], [22, 8], [11, 21], [2, 22]]); ctx.fillStyle = 'rgba(8,10,30,0.25)'; ctx.fill();
      ellipse(ctx, -13, -17, 6, 3.2); ctx.fillStyle = 'rgba(104,180,82,0.85)'; ctx.fill();
      ellipse(ctx, 12, 15, 5, 2.8); ctx.fill();
      // Glowing carved rune
      ctx.save();
      ctx.rotate(Math.sin(t * 0.8 + o.phase) * 0.12);
      glow(ctx, '#5ef2ff', 14);
      ctx.strokeStyle = '#8ff5ff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(0, 13);
      ctx.moveTo(-9, -8); ctx.lineTo(0, 1); ctx.lineTo(9, -8);
      ctx.moveTo(-8, 10); ctx.lineTo(0, 5); ctx.lineTo(8, 10);
      ctx.stroke();
      ctx.restore();
      // Cracks grow as the pillar loses health
      ctx.strokeStyle = 'rgba(20,24,52,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(10, -22); ctx.lineTo(17, -12); ctx.lineTo(13, -5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-22, 6); ctx.lineTo(-15, 12); ctx.stroke();
      if (damage > 0.2) {
        ctx.strokeStyle = 'rgba(10,12,32,0.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(2, -12); ctx.lineTo(-6, -2); ctx.lineTo(3, 8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(8, 4); ctx.lineTo(15, 14); ctx.stroke();
      }
      if (damage > 0.5) {
        ctx.strokeStyle = 'rgba(8,10,28,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-18, -14); ctx.lineTo(-8, -6); ctx.lineTo(-14, 6); ctx.lineTo(-4, 16); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(10, -8); ctx.stroke();
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba('#ffb347', 0.35 + 0.3 * damage); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(2, -12); ctx.lineTo(-6, -2); ctx.stroke();
        ctx.restore();
      }
      if (damage > 0.78) {
        ctx.strokeStyle = 'rgba(6,8,24,0.95)'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(-20, 2); ctx.lineTo(-6, 8); ctx.lineTo(2, 18); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(14, -18); ctx.lineTo(6, -8); ctx.lineTo(12, 2); ctx.stroke();
      }
      if (o.flash > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(o.flash / 0.16, 0, 1) * 0.55;
        ctx.fillStyle = '#ffffff';
        ellipse(ctx, 0, 0, o.r * 0.95, o.r * 0.95); ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      if (o.maxHp && (o.hp < o.maxHp) && (o.hurtT > 0 || ratio < 0.999)) {
        const alpha = o.hurtT > 0 ? 1 : 0.55;
        const bw = 52;
        const bx = o.x - bw / 2;
        const by = o.y - o.r - 16;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(12,7,28,0.85)';
        ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, bw + 4, 9, 4); ctx.fill();
        ctx.fillStyle = ratio > 0.5 ? '#ffd166' : ratio > 0.25 ? '#ffa94d' : '#ff6b81';
        ctx.beginPath(); ctx.roundRect(bx, by, bw * ratio, 5, 2.5); ctx.fill();
        ctx.restore();
      }
    }
  }

  drawPickups(ctx) {
    const t = this.game.time;
    const coin = this.coinSprite();
    for (const pk of this.game.pickups) {
      if (pk.dead) continue;
      const bob = Math.sin(t * 4 + pk.phase) * 2.4;
      const x = pk.x;
      const y = pk.y + bob - 3;
      if (pk.kind === 'power') {
        const cfg = POWERUP_ART[pk.ptype] || { color: '#ffd166' };
        const col = cfg.color;
        const expiring = pk.life - pk.age < 4;
        const blink = expiring ? 0.4 + 0.6 * Math.abs(Math.sin(t * 9)) : 1;
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.fillStyle = 'rgba(4,3,16,0.3)';
        ellipse(ctx, pk.x, pk.y + 13, 15, 6); ctx.fill();
        const pr = 20 + Math.sin(t * 5 + pk.phase) * 2.5;
        ctx.translate(x, y);
        ctx.strokeStyle = rgba(col, 0.5); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.stroke();
        ctx.save(); glow(ctx, col, 18);
        const g = cachedGrad(ctx, 'powerBody', (c) => {
          const gr = c.createRadialGradient(-5, -6, 2, 0, 0, 16);
          gr.addColorStop(0, '#3a2b72'); gr.addColorStop(1, '#150d38');
          return gr;
        });
        ellipse(ctx, 0, 0, 16, 16); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.8; ctx.stroke();
        ctx.restore();
        this.drawPowerIcon(ctx, pk.ptype, 0, 0, 1);
        ctx.restore();
      } else if (pk.kind === 'coin') {
        ctx.save();
        ctx.fillStyle = 'rgba(4,3,16,0.25)';
        ellipse(ctx, pk.x, pk.y + 8, 8, 3.5); ctx.fill();
        const flip = 0.55 + 0.45 * Math.abs(Math.cos(pk.age * 5 + pk.phase));
        ctx.translate(x, y); ctx.scale(flip, 1);
        if (!lowFx()) { ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8; }
        ctx.drawImage(coin, -9.7, -9.7, 19.4, 19.4);
        ctx.restore();
      } else if (pk.kind === 'xp') {
        ctx.save();
        ctx.translate(x, y);
        ctx.save(); glow(ctx, '#6fe7ff', 12);
        ctx.rotate(Math.PI / 4 + Math.sin(pk.age * 3 + pk.phase) * 0.15);
        const s = pk.value >= 8 ? 8 : 6.4;
        const g = cachedGrad(ctx, `xpGem|${s}`, (c) => {
          const gr = c.createLinearGradient(-s, -s, s, s);
          gr.addColorStop(0, '#e6fdff'); gr.addColorStop(0.5, '#5cdcff'); gr.addColorStop(1, '#1986e6');
          return gr;
        });
        ctx.beginPath(); ctx.roundRect(-s, -s, s * 2, s * 2, 2.5); ctx.fillStyle = g; ctx.fill();
        ctx.restore();
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = '#0b4a78'; ctx.lineWidth = 1.8;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-s + 2.5, -s + 2.5); ctx.lineTo(-s + 2.5, -1); ctx.stroke();
        ctx.restore();
      }
    }
  }

  /** Physical chests lying on the map: walk over one to open it. */
  drawChests(ctx) {
    const t = this.game.time;
    for (const ch of this.game.chests || []) {
      const bob = Math.sin(t * 3.2 + ch.phase) * 2.2;
      const x = ch.x, y = ch.y + bob;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.5 + ch.phase);
      ctx.save();
      ctx.fillStyle = 'rgba(4,3,16,0.32)';
      ellipse(ctx, ch.x, ch.y + 15, 24, 8); ctx.fill();
      ctx.strokeStyle = `rgba(255,209,102,${0.35 + 0.35 * pulse})`; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(ch.x, ch.y, 30 + pulse * 4, 0, TAU); ctx.stroke();
      ctx.setLineDash([5, 6]); ctx.strokeStyle = 'rgba(255,240,190,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ch.x, ch.y, 36 + pulse * 3, t * 0.8, t * 0.8 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.save(); glow(ctx, '#ffd166', 18);
      const g = ctx.createLinearGradient(x - 20, y - 8, x + 20, y + 16);
      g.addColorStop(0, '#b06a2c'); g.addColorStop(0.5, '#8a4d1e'); g.addColorStop(1, '#5c3112');
      ctx.beginPath(); ctx.roundRect(x - 20, y - 4, 40, 22, 4); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#2e1608'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x - 21, y - 16, 42, 14, [7, 7, 2, 2]); ctx.fillStyle = '#c47a34'; ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 16); ctx.lineTo(x - 9, y + 18); ctx.moveTo(x + 9, y - 16); ctx.lineTo(x + 9, y + 18); ctx.stroke();
      ctx.strokeStyle = '#9a6208'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 16); ctx.lineTo(x - 9, y + 18); ctx.moveTo(x + 9, y - 16); ctx.lineTo(x + 9, y + 18); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x - 5.5, y - 5, 11, 11, 2); ctx.fillStyle = '#ffe28a'; ctx.fill(); ctx.strokeStyle = '#6b4304'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#6b4304'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); ctx.fill();
      ctx.restore();
      const sx = x + Math.cos(t * 2 + ch.phase * 2) * 20, sy = y - 18 + Math.sin(t * 5 + ch.phase) * 3;
      starPath(ctx, sx, sy, 4 + pulse * 2, 1.4, 4, t * 2); ctx.fillStyle = 'rgba(255,246,200,0.9)'; ctx.fill();
      ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,6,24,0.85)'; ctx.strokeText('CHEST', x, y + 32);
      ctx.fillStyle = '#ffe28a'; ctx.fillText('CHEST', x, y + 32);
      ctx.restore();
    }
  }

  drawPowerIcon(ctx, ptype, x, y, s = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    if (ptype === 'heal') {
      ctx.beginPath();
      ctx.moveTo(0, 7); ctx.bezierCurveTo(-13, -3, -7, -12, 0, -5); ctx.bezierCurveTo(7, -12, 13, -3, 0, 7); ctx.closePath();
      ctx.fillStyle = '#ff6b81'; ctx.fill(); ctx.strokeStyle = '#5a1230'; ctx.lineWidth = 2; ctx.stroke();
      ellipse(ctx, -3.5, -4, 2, 2.6); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
    } else if (ptype === 'frenzy') {
      ctx.beginPath();
      ctx.moveTo(0, -10); ctx.bezierCurveTo(8, -3, 10, 4, 5, 8); ctx.quadraticCurveTo(0, 11, -5, 8); ctx.bezierCurveTo(-10, 4, -7, -1, -3, -3);
      ctx.quadraticCurveTo(-2, -6, 0, -10); ctx.closePath();
      ctx.fillStyle = '#ffb347'; ctx.fill(); ctx.strokeStyle = '#5a2400'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(4, 3, 1, 6); ctx.quadraticCurveTo(-3, 7, -3, 3); ctx.closePath();
      ctx.fillStyle = '#fff0a8'; ctx.fill();
    } else if (ptype === 'aegis') {
      ctx.beginPath();
      ctx.moveTo(0, -10); ctx.lineTo(9, -6); ctx.lineTo(8, 3); ctx.quadraticCurveTo(5, 8, 0, 10); ctx.quadraticCurveTo(-5, 8, -8, 3); ctx.lineTo(-9, -6); ctx.closePath();
      ctx.fillStyle = '#62e6ff'; ctx.fill(); ctx.strokeStyle = '#0b3a52'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#0b3a52'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.moveTo(-5, -1); ctx.lineTo(5, -1); ctx.stroke();
    } else {
      starPath(ctx, 0, 0, 11, 5, 7, -Math.PI / 2);
      ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2; ctx.stroke();
      ellipse(ctx, 0, 0, 3.2, 3.2); ctx.fillStyle = '#ff7a3d'; ctx.fill();
    }
    ctx.restore();
  }

  drawDashes(ctx) {
    for (const d of this.game.dashes) {
      const a = clamp(d.life / d.maxLife, 0, 1);
      const sp = Math.hypot(d.vx || 0, d.vy || 0);
      ctx.save();
      ctx.translate(d.x, d.y);
      // Ghost silhouette of the hero.
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * a * 0.34;
      ctx.fillStyle = '#62e6ff';
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 14, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = a * 0.48;
      ctx.fillStyle = '#d8fbff';
      ctx.beginPath(); ctx.ellipse(0, -3, 9, 7, 0, 0, TAU); ctx.fill();
      // Tapered speed ribbon behind the ghost.
      if (sp > 1) {
        ctx.rotate(Math.atan2(d.vy, d.vx));
        const len = 24 + Math.min(34, sp * 0.075);
        const lg = ctx.createLinearGradient(-len, 0, 0, 0);
        lg.addColorStop(0, 'rgba(98,230,255,0)');
        lg.addColorStop(0.55, 'rgba(120,238,255,0.42)');
        lg.addColorStop(1, 'rgba(225,252,255,0.82)');
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, -13); ctx.quadraticCurveTo(-len * 0.45, -7, -len, 0); ctx.quadraticCurveTo(-len * 0.45, 7, 0, 13);
        ctx.closePath(); ctx.fill();
        // Bright edge streaks.
        ctx.strokeStyle = 'rgba(226,252,255,0.8)'; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 7;
          ctx.globalAlpha = a * (0.62 - Math.abs(i - 1) * 0.12);
          ctx.lineWidth = 2.2 - Math.abs(i - 1) * 0.4;
          ctx.beginPath(); ctx.moveTo(-4, off * 0.7); ctx.lineTo(-len * (0.78 + i * 0.1), off); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /** Short directional slash and impact flashes, drawn in world space. */
  drawImpacts(ctx) {
    for (const im of this.game.impacts || []) {
      const k = clamp(im.life / im.maxLife, 0, 1);
      const grow = 1 + (1 - k) * 0.38;
      const R = im.size * grow;
      ctx.save();
      ctx.translate(im.x, im.y);
      ctx.rotate(im.angle);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      // Outer crescent.
      ctx.globalAlpha = k * (im.heavy ? 0.92 : 0.78);
      ctx.strokeStyle = im.color;
      ctx.lineWidth = (im.heavy ? 7 : 4.5) * k + 1.4;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.55, -im.arc / 2, im.arc / 2); ctx.stroke();
      // Hot white core.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (im.heavy ? 3 : 2) * k + 0.5;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.45, -im.arc * 0.36, im.arc * 0.36); ctx.stroke();
      // Radial rays on heavy hits.
      if (im.heavy && !lowFx()) {
        ctx.strokeStyle = im.color;
        ctx.lineWidth = 2.2 * k + 0.7;
        ctx.globalAlpha = k * 0.7;
        for (let i = 0; i < 3; i++) {
          const ang = (i - 1) * im.arc * 0.33;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * R * 0.58, Math.sin(ang) * R * 0.58);
          ctx.lineTo(Math.cos(ang) * R, Math.sin(ang) * R);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /* --------------------------- enemies --------------------------- */

  drawEnemies(ctx) {
    const g = this.game;
    const t = g.time;
    // Reused list: no filter() array or sort copy every frame.
    const list = this._alive;
    list.length = 0;
    for (const e of g.enemies) if (!e.dead) list.push(e);
    list.sort(SORT_BY_Y);
    const drawGroundShadow = this.tier > 0;
    for (const e of list) {
      const spawning = e.state === 'spawn';
      const sp = spawning ? clamp(1 - e.spawnT / e.spawnMax, 0, 1) : 1;
      const scale = spawning ? Math.max(0.05, easeOutBack(sp)) : 1;
      const alpha = spawning ? clamp(sp * 2.2, 0, 1) : 1;

      // Ground shadow (skipped on Low quality: the soft sprite edges carry it)
      if (drawGroundShadow) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = 'rgba(4,3,16,0.38)';
        ellipse(ctx, e.x, e.y + e.radius * 0.86, e.radius * 1.06 * scale, e.radius * 0.42 * scale); ctx.fill();
        ctx.restore();
      }

      // Solid warning ring: super armor is up (golem shell = amber, rune ward = cyan).
      if (e.solid && !spawning && !e.armorBroken) {
        ctx.save();
        ctx.translate(e.x, e.y + e.radius * 0.72);
        ctx.rotate(t * 0.6 + e.bob);
        ctx.strokeStyle = rgba(e.def.warded ? '#8ff5ff' : '#ffb347', 0.36 + 0.14 * Math.sin(t * 4 + e.bob));
        ctx.lineWidth = 2.6; ctx.setLineDash([8, 7]);
        ctx.beginPath(); ctx.arc(0, 0, e.radius + 9, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      // Enraged aura
      if (e.enraged && !spawning) {
        ctx.save();
        ctx.save(); glow(ctx, '#ff5d73', 20);
        ctx.strokeStyle = rgba('#ff5d73', 0.5 + 0.2 * Math.sin(t * 7));
        ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 60;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 13, 0, TAU); ctx.stroke();
        ctx.restore();
        const rg = ctx.createRadialGradient(e.x, e.y, e.radius * 0.4, e.x, e.y, e.radius * 1.7);
        rg.addColorStop(0, 'rgba(255,70,90,0.16)'); rg.addColorStop(1, 'rgba(255,70,90,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(e.x, e.y, e.radius * 1.7, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Reinforced glow: a steel-blue pulsing ring. These foes cannot be interrupted.
      if (e.reinforced && !spawning) {
        ctx.save();
        glow(ctx, '#9fe8ff', 16);
        ctx.strokeStyle = rgba('#bfe9ff', 0.6 + 0.22 * Math.sin(t * 6 + e.bob));
        ctx.lineWidth = 3.2; ctx.setLineDash([10, 6]); ctx.lineDashOffset = t * 38;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 11, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      const bob = Math.sin(e.anim * 4.2 + e.bob) * (e.state === 'windup' ? 0 : 1.4);
      const flip = Math.cos(e.aim) < 0 ? -1 : 1;
      let squash = 1;
      if (e.state === 'windup') squash = 1 + 0.06 * Math.sin(clamp(e.t / e.windupTime, 0, 1) * Math.PI);
      if (e.state === 'recover') squash = 0.97;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(e.x, e.y + bob);
      // Hit reaction: rock sideways and briefly squash along the blow.
      if (e.hitTilt > 0.001) {
        const ht = Math.min(0.32, e.hitTilt);
        ctx.rotate(ht * Math.sin(e.hitTiltAng || 0) * 0.9);
        const hs = ht * 0.9;
        ctx.scale(flip * scale * squash * (1 - hs * 0.5), scale / squash * (1 + hs * 0.5));
      } else {
        ctx.scale(flip * scale * squash, scale / squash);
      }
      const sprite = SPRITES[e.type] || SPRITES[e.def && e.def.sprite];
      if (sprite) this.drawEnemySprite(ctx, e, sprite, t);
      ctx.restore();

      // Hit flash overlay
      if (e.flash > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(e.flash * 4, 0, 0.55);
        ctx.fillStyle = '#ffffff';
        ellipse(ctx, e.x, e.y + bob, e.radius * 0.92, e.radius * 1.05); ctx.fill();
        ctx.restore();
      }

      // Reinforced sheen: a steel-blue tint over the sprite so the variant reads at a glance.
      if (e.reinforced && !spawning) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.2 + 0.07 * Math.sin(t * 5 + e.bob);
        ctx.fillStyle = '#6fb8ff';
        ellipse(ctx, e.x, e.y + bob, e.radius * 0.95, e.radius * 1.05); ctx.fill();
        ctx.restore();
      }

      // Shieldbearer guide: the arrow shows the spin the hero NEEDS to hit it.
      if (e.shieldSide && !spawning) drawShieldGuide(ctx, e, t);

      // Frost Halo slow chill
      if (e.slowT > 0 && !spawning) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2.4; ctx.setLineDash([5, 6]);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 7, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      // Golem super armor bar: shows how much shell is left. Damage breaks it.
      if (e.def.armored && !e.armorBroken && e.armorMax > 0 && !spawning) {
        const wbar = 40, hbar = 5, bx = e.x - wbar / 2, by = e.y - e.radius - 24;
        ctx.save();
        ctx.fillStyle = 'rgba(10,14,36,0.72)';
        ctx.beginPath(); ctx.roundRect(bx - 1.5, by - 1.5, wbar + 3, hbar + 3, 3); ctx.fill();
        const frac = clamp((e.armorHp || 0) / e.armorMax, 0, 1);
        ctx.fillStyle = frac > 0.5 ? '#ffd166' : '#ff9f43';
        ctx.beginPath(); ctx.roundRect(bx, by, Math.max(2, wbar * frac), hbar, 2.5); ctx.fill();
        ctx.restore();
      }

      // Super armor hit cue: an expanding ring flashes when the golem shell is hit
      // or broken, or when a rune ward breaks. The words are floating texts from
      // bounceWeapon() so they never draw twice.
      if ((e.def.armored || e.def.warded) && !spawning && e.armorFlash > 0) {
        const opened = !!e.armorBroken;
        const k = clamp(e.armorFlash / (opened ? 0.5 : 0.3), 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.45 + 0.45 * k;
        ctx.strokeStyle = opened ? '#8ff5ff' : '#ffb861'; ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 12 + (1 - k) * 12, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      // Slash arc on melee release
      if (e.slashT > 0 && (e.attackKind === 'melee' || e.attackKind === 'lunge')) {
        const k = 1 - clamp(e.slashT / 0.24, 0, 1);
        const R = e.attackKind === 'lunge' ? e.radius + 24 : (e.def.range || 70) + 6;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = '#fff1d6'; ctx.lineWidth = 7 * (1 - k) + 2; ctx.lineCap = 'round';
        if (!lowFx()) { ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 10; }
        ctx.beginPath(); ctx.arc(0, 0, R, e.aim - 0.95 + k * 0.45, e.aim + 0.95 - k * 0.25); ctx.stroke();
        ctx.restore();
      }

      // Small health bar once damaged (bosses use the HUD bar)
      if (!e.boss && !spawning && e.hp < e.maxHp) {
        const w = Math.max(26, e.radius * 1.75);
        const bx = e.x - w / 2;
        const by = e.y - e.radius * 1.55 - 12;
        const ratio = clamp(e.hp / e.maxHp, 0, 1);
        ctx.save();
        ctx.fillStyle = 'rgba(12,7,28,0.82)';
        ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, w + 4, 8, 4); ctx.fill();
        ctx.fillStyle = ratio > 0.55 ? '#7dff9b' : ratio > 0.28 ? '#ffd166' : '#ff6b81';
        ctx.beginPath(); ctx.roundRect(bx, by, w * ratio, 4, 2); ctx.fill();
        ctx.restore();
      }
      // Status ticks: stunned or burning
      if (!spawning && (e.stun > 0 || e.burnT > 0)) {
        ctx.save();
        ctx.font = `700 13px ${BANGERS}`; ctx.textAlign = 'center';
        const lbl = e.stun > 0 ? '★ STUN' : '🔥';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,6,22,0.85)'; ctx.strokeText(lbl, e.x, e.y - e.radius * 1.55 - 22);
        ctx.fillStyle = e.stun > 0 ? '#ffe066' : '#ff9f43'; ctx.fillText(lbl, e.x, e.y - e.radius * 1.55 - 22);
        ctx.restore();
      }
    }
  }

  /* --------------------------- player --------------------------- */

  drawPlayer(ctx) {
    const g = this.game;
    const p = g.player;
    const t = g.time;
    const blink = g.state === 'playing' && p.inv > 0 && p.buffs.aegis <= 0 && p.dashT <= 0;
    const alpha = blink ? 0.6 + 0.35 * Math.sin(t * 42) : 1;

    ctx.save();
    ctx.fillStyle = 'rgba(4,3,16,0.4)';
    ellipse(ctx, p.x, p.y + p.radius * 0.88, p.radius * 1.05, p.radius * 0.44); ctx.fill();

    // Frenzy flames behind
    if (p.buffs.frenzy > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + i * 2.094;
        ctx.strokeStyle = rgba('#ffb347', 0.45 + 0.25 * Math.sin(t * 12 + i));
        ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 25 + Math.sin(t * 9 + i) * 3, a, a + 1.3); ctx.stroke();
      }
      ctx.restore();
    }

    // Aegis bubble
    if (p.buffs.aegis > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const pulse = 1 + Math.sin(t * 6) * 0.04;
      ctx.save(); glow(ctx, '#62e6ff', 18);
      const rg = ctx.createRadialGradient(0, 0, 10, 0, 0, 32 * pulse);
      rg.addColorStop(0, 'rgba(98,230,255,0.05)'); rg.addColorStop(0.8, 'rgba(98,230,255,0.16)'); rg.addColorStop(1, 'rgba(98,230,255,0.42)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 32 * pulse, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#9ef3ff'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 32 * pulse, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 25 * pulse, -2.4 + Math.sin(t * 2) * 0.2, -1.6 + Math.sin(t * 2) * 0.2); ctx.stroke();
      ctx.restore();
    }

    // Frost Halo and Whirl Aura rings
    const S = (g.run && g.run.spells) || {};
    if (S.frost) {
      const R = 115 + 18 * (S.frost - 1);
      ctx.save();
      ctx.strokeStyle = rgba('#9fe8ff', 0.22 + 0.06 * Math.sin(t * 3));
      ctx.lineWidth = 2.4; ctx.setLineDash([10, 12]); ctx.lineDashOffset = t * 24;
      ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (S.aura) {
      const R = 58 + 8 * (S.aura - 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ffb347', 0.2 + 0.12 * Math.sin(t * 6));
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, R + Math.sin(t * 5) * 3, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // Guard Ward charges orbit the hero
    if (p.wardCharges > 0) {
      ctx.save();
      for (let i = 0; i < p.wardCharges; i++) {
        const a = t * 2.2 + i * (TAU / Math.max(1, p.wardCharges));
        const wx = p.x + Math.cos(a) * 30;
        const wy = p.y + Math.sin(a) * 30;
        ctx.save(); glow(ctx, '#62e6ff', 10);
        ctx.translate(wx, wy); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5.5, -3); ctx.lineTo(5.5, 3); ctx.lineTo(0, 7); ctx.lineTo(-5.5, 3); ctx.lineTo(-5.5, -3); ctx.closePath();
        ctx.fillStyle = '#9ef3ff'; ctx.fill(); ctx.strokeStyle = '#0d4a63'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.globalAlpha = alpha;
    const look = (g.run && g.run.heroLook) || FALLBACK_LOOK;
    const moveK = clamp(p.moveK ?? Math.hypot(p.vx, p.vy) / 225, 0, 1.4);

    // Dash space-warp: cyan aura and speed lines trailing behind the burst.
    if (p.dashT > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalCompositeOperation = 'lighter';
      const rg = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
      rg.addColorStop(0, 'rgba(190,250,255,0.25)'); rg.addColorStop(0.6, 'rgba(98,230,255,0.14)'); rg.addColorStop(1, 'rgba(98,230,255,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.fill();
      ctx.rotate(Math.atan2(p.dashY, p.dashX));
      ctx.strokeStyle = '#c9f8ff'; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const off = i * 9;
        const len = 22 + (2 - Math.abs(i)) * 7;
        ctx.globalAlpha = 0.42 - Math.abs(i) * 0.05;
        ctx.lineWidth = 2.2 - Math.abs(i) * 0.3;
        ctx.beginPath(); ctx.moveTo(-20 - len * 0.35, off); ctx.lineTo(-20 - len, off); ctx.stroke();
      }
      ctx.restore();
    }

    drawHeroCape(ctx, p, look, t, moveK);
    drawHero(ctx, p, look, t, moveK);

    // Low-health sweat/spark
    if (g.state === 'playing' && p.hp / g.stats.maxHp < 0.3 && Math.random() < 0.08) {
      g.addBurst(p.x + (Math.random() - 0.5) * 20, p.y - 12, 1, { color: '#ff6b81', speed: 50, size: 2.5, life: 0.35, glow: true, gravity: 80 });
    }
    ctx.restore();
  }

  /* --------------------------- weapon helpers --------------------------- */

  /** Mini weapons orbiting the hero: short-range blades and long-range orbs. */
  drawMinis(ctx) {
    const list = this.game.minis;
    if (!list || !list.length) return;
    const t = this.game.time;
    const p = this.game.player;
    ctx.save();
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 1.6;
    for (const mn of list) {
      if (mn.idx !== 0) continue;
      ctx.strokeStyle = mn.kind === 'inner' ? 'rgba(160,225,255,0.24)' : 'rgba(255,190,120,0.18)';
      ctx.beginPath(); ctx.arc(p.x, p.y, mn.radius, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
    for (const mn of list) {
      ctx.save();
      ctx.translate(mn.x, mn.y);
      if (mn.kind === 'inner') {
        ctx.save();
        glow(ctx, '#9fe4ff', 11);
        ctx.rotate(mn.ang + Math.PI / 2 + t * 5);
        poly(ctx, [[15, 0], [3, -5.5], [-11, -3.5], [-11, 3.5], [3, 5.5]]);
        ctx.fillStyle = '#dff3ff'; ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.rotate(mn.ang + Math.PI / 2 + t * 5);
        poly(ctx, [[15, 0], [3, -5.5], [-11, -3.5], [-11, 3.5], [3, 5.5]]);
        ctx.strokeStyle = '#173a5a'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-16, -3, 6, 6, 2); ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.strokeStyle = '#5a3300'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();
      } else {
        const tx = -Math.cos(mn.ang + Math.PI / 2), ty = -Math.sin(mn.ang + Math.PI / 2);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createLinearGradient(tx * 28, ty * 28, 0, 0);
        lg.addColorStop(0, 'rgba(255,180,90,0)'); lg.addColorStop(1, 'rgba(255,200,120,0.6)');
        ctx.strokeStyle = lg; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx * 28, ty * 28); ctx.lineTo(0, 0); ctx.stroke();
        ctx.restore();
        ctx.save(); glow(ctx, '#ffb45a', 15);
        const rg = ctx.createRadialGradient(-3, -3, 1, 0, 0, 11);
        rg.addColorStop(0, '#fffbe6'); rg.addColorStop(0.45, '#ffd166'); rg.addColorStop(1, '#ff8a3d');
        ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.fillStyle = rg; ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#7a3a08'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,240,190,0.8)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 12.5, t * 4 + mn.ang, t * 4 + mn.ang + 1.3); ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* --------------------------- projectiles --------------------------- */

  drawProjectiles(ctx) {
    const t = this.game.time;
    for (const pr of this.game.projectiles) {
      if (pr.dead) continue;
      ctx.save();
      if (pr.kind === 'orb') {
        const col = pr.color || '#b388ff';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tx = pr.x - pr.vx * 0.07, ty = pr.y - pr.vy * 0.07;
        const lg = ctx.createLinearGradient(tx, ty, pr.x, pr.y);
        lg.addColorStop(0, rgba(col, 0)); lg.addColorStop(1, rgba(col, 0.5));
        ctx.strokeStyle = lg; ctx.lineWidth = pr.r * 1.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(pr.x, pr.y); ctx.stroke();
        ctx.restore();
        ctx.save(); glow(ctx, col, 20);
        const rg = ctx.createRadialGradient(pr.x - pr.r * 0.25, pr.y - pr.r * 0.25, 1, pr.x, pr.y, pr.r + 2);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, pr.core || '#ffe3fb'); rg.addColorStop(0.75, col); rg.addColorStop(1, rgba(col, 0.55));
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 1, 0, TAU); ctx.fillStyle = rg; ctx.fill();
        ctx.restore();
        if (pr.heavy) {
          ctx.strokeStyle = 'rgba(20,10,34,0.85)'; ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 5, 0, TAU); ctx.stroke();
          ctx.strokeStyle = 'rgba(197,140,255,0.95)'; ctx.lineWidth = 1.8; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 5, -t * 2.4, -t * 2.4 + TAU); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.strokeStyle = rgba(col, 0.8); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 4.5, t * 5 + pr.spin, t * 5 + pr.spin + 1.3); ctx.stroke();
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 4.5, t * 5 + pr.spin + Math.PI, t * 5 + pr.spin + Math.PI + 1.0); ctx.stroke();
        ctx.beginPath(); ctx.arc(pr.x - pr.r * 0.3, pr.y - pr.r * 0.35, pr.r * 0.25, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      } else if (pr.kind === 'arrow') {
        ctx.translate(pr.x, pr.y); ctx.rotate(pr.angle);
        ctx.strokeStyle = 'rgba(255,220,150,0.22)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-14, 0); ctx.stroke();
        ctx.strokeStyle = '#26123f'; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(8, 0); ctx.stroke();
        ctx.strokeStyle = '#e2b574'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(8, 0); ctx.stroke();
        poly(ctx, [[17, 0], [6, -5.5], [6, 5.5]]); ctx.fillStyle = '#f1f6ff'; ctx.fill(); ctx.strokeStyle = '#252b4f'; ctx.lineWidth = 2; ctx.stroke();
        poly(ctx, [[-17, 0], [-26, -6], [-20, 0], [-26, 6]]); ctx.fillStyle = '#ff6b6b'; ctx.fill(); ctx.strokeStyle = '#5a1220'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 2, 0, TAU); ctx.strokeStyle = 'rgba(255,230,170,0.16)'; ctx.lineWidth = 2; ctx.stroke();
      } else if (pr.kind === 'boulder') {
        ctx.translate(pr.x, pr.y); ctx.rotate(pr.spin);
        ctx.save(); glow(ctx, '#ffd166', 10);
        // Reuse the boulder's 8 outline points instead of new arrays every frame.
        let pts = pr._pts;
        if (!pts) {
          pts = pr._pts = [];
          for (let i = 0; i < 8; i++) pts.push([0, 0]);
        }
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8;
          const rr = pr.r * (0.92 + 0.1 * Math.sin(i * 2.1 + pr.bob));
          pts[i][0] = Math.cos(a) * rr; pts[i][1] = Math.sin(a) * rr;
        }
        const g = ctx.createRadialGradient(-pr.r * 0.3, -pr.r * 0.35, 2, 0, 0, pr.r * 1.15);
        g.addColorStop(0, '#e2d0af'); g.addColorStop(0.65, '#9d886e'); g.addColorStop(1, '#665442');
        poly(ctx, pts); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2c2118'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(44,33,24,0.65)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-pr.r * 0.4, -pr.r * 0.3); ctx.lineTo(0, 0); ctx.lineTo(pr.r * 0.2, pr.r * 0.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(-pr.r * 0.3, -pr.r * 0.35, pr.r * 0.22, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
      }
      ctx.restore();
    }
    // Friendly projectiles: glaive crescent waves and homing sparks
    for (const pr of this.game.friendlyProjectiles || []) {
      if (pr.dead) continue;
      if (pr.kind === 'wave') { drawWaveShot(ctx, pr, t); continue; }
      const col = pr.color || '#ffb347';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tx = pr.x - pr.vx * 0.08, ty = pr.y - pr.vy * 0.08;
      const lg = ctx.createLinearGradient(tx, ty, pr.x, pr.y);
      lg.addColorStop(0, rgba(col, 0)); lg.addColorStop(1, rgba(col, 0.65));
      ctx.strokeStyle = lg; ctx.lineWidth = pr.r * 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(pr.x, pr.y); ctx.stroke();
      ctx.restore();
      ctx.save(); glow(ctx, col, 16);
      const rg = ctx.createRadialGradient(pr.x - 2, pr.y - 2, 1, pr.x, pr.y, pr.r + 2);
      rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.4, '#ffe38a'); rg.addColorStop(1, col);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 1, 0, TAU); ctx.fillStyle = rg; ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 4, pr.spin || 0, (pr.spin || 0) + 1.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 4, (pr.spin || 0) + Math.PI, (pr.spin || 0) + Math.PI + 1.0); ctx.stroke();
      ctx.restore();
    }
  }

  /* --------------------------- particles & text --------------------------- */

  drawParticles(ctx) {
    const parts = this.game.particles;
    if (!parts.length) return;
    // Particles are drawn from small cached sprites: one drawImage each, no
    // save/restore, no path building, no shadow blur per particle.
    const glowMap = this._glowSprites, dotMap = this._dotSprites, sparkMap = this._sparkSprites;
    let anyGlow = false;
    for (let i = 0; i < parts.length; i++) {
      const q = parts[i];
      let a = q.life / q.maxLife;
      if (a <= 0) continue;
      a = a > 1 ? 1 : a;
      if (q.glow) { anyGlow = true; continue; }
      ctx.globalAlpha = a;
      if (q.spark) {
        let cv = sparkMap.get(q.color);
        if (!cv) { cv = this.sparkSprite(q.color); sparkMap.set(q.color, cv); }
        const w = Math.max(3, q.size * 3.4), h = Math.max(1.4, q.size * 0.9);
        const ang = Math.atan2(q.vy, q.vx) || q.rot;
        ctx.translate(q.x, q.y); ctx.rotate(ang);
        ctx.drawImage(cv, -w / 2, -h / 2, w, h);
        ctx.rotate(-ang); ctx.translate(-q.x, -q.y);
      } else {
        let cv = dotMap.get(q.color);
        if (!cv) { cv = this.dotSprite(q.color); dotMap.set(q.color, cv); }
        const r = Math.max(0.6, q.size * (0.5 + 0.5 * a)) * 1.15;
        ctx.drawImage(cv, q.x - r, q.y - r, r * 2, r * 2);
      }
    }
    if (anyGlow) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const q = parts[i];
        if (!q.glow) continue;
        let a = q.life / q.maxLife;
        if (a <= 0) continue;
        a = a > 1 ? 1 : a;
        ctx.globalAlpha = a;
        let cv = glowMap.get(q.color);
        if (!cv) { cv = this.glowSprite(q.color); glowMap.set(q.color, cv); }
        const r = Math.max(1, q.size * (0.5 + 0.5 * a)) * 2.2;
        ctx.drawImage(cv, q.x - r, q.y - r, r * 2, r * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx) {
    for (const tx of this.game.texts) {
      const lifeK = tx.life / tx.maxLife;
      const alpha = clamp(lifeK / 0.35, 0, 1);
      let scale = 1;
      if (tx.pop) scale = 1 + 0.35 * (1 - clamp(tx.t / 0.16, 0, 1));
      if (tx.crit) scale *= 1 + 0.12 * Math.sin(clamp(tx.t / 0.2, 0, 1) * Math.PI);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(tx.x, tx.y);
      ctx.scale(scale, scale);
      ctx.font = `${tx.size}px ${BANGERS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tx.outline; ctx.lineWidth = Math.max(3.5, tx.size * 0.24);
      ctx.strokeText(tx.text, 0, 0);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, 0, 0);
      if (tx.crit) {
        ctx.strokeStyle = '#fff6c9'; ctx.lineWidth = 1.4; ctx.strokeText(tx.text, 0, 0);
      }
      ctx.restore();
    }
  }

  /* --------------------------- vignettes --------------------------- */

  drawVignettes(ctx) {
    const g = this.game;
    if (g.state !== 'playing' && g.state !== 'clearing') return;
    const p = g.player;
    let a = g.flash * 0.55;
    const hpK = p.hp / g.stats.maxHp;
    if (hpK < 0.3) a += 0.1 + 0.06 * Math.sin(g.time * 6);
    if (a > 0.005) {
      const rg = ctx.createRadialGradient(FIELD.cx, FIELD.cy, 260, FIELD.cx, FIELD.cy, 760);
      rg.addColorStop(0, 'rgba(255,50,90,0)');
      rg.addColorStop(0.65, `rgba(255,50,90,${a * 0.35})`);
      rg.addColorStop(1, `rgba(255,40,80,${clamp(a, 0, 0.7)})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
}
