import { WEAPONS, ARM_LEN } from './config.js';
import { TAU, clamp, lerp, damp } from './utils.js';

const SEGMENTS = 8;
const BEND_COUPLING = 0.3; // how strongly the base acceleration bends the chain
const BEND_DRAG = 0.06; // tiny trailing flex at speed: a steady spin stays a clean circle

/**
 * The player's weapon. Every weapon is a floppy chain weapon, including the
 * axe head and the pickaxe. One weapon can have a second head spinning the
 * opposite way (Clacker Balls).
 */
export class Weapon {
  constructor() {
    this.type = 'mace';
    this.angle = -Math.PI / 2;
    this.angle2 = Math.PI / 2; // second head (Clacker Balls): swings the opposite way
    this.omega = 0;
    this.dir = 1; // +1 = clockwise on screen, -1 = counter-clockwise
    this.lastDir = 1;
    this.spin = 0;
    this.stun = 0;
    this.hitFlash = 0;
    this.handleFlash = 0;
    this.wipeT = 0; // time left on the "momentum wiped" explanation
    this.wipeWhat = '';
    this.holding = false;
    this.reversalT = 0; // short backswing damage bonus after turning the other way
    this.justReversed = false;
    this.dirHoldT = 0; // how long the current swing direction has been held
    this.clankT = 0; // time left to flip spin and recover after a hard clank
    this.clankWindow = 0.4;
    this.clankSpin = 0;
    this.clankDir = 1;
    this.justRecovered = false;
    this.justTurned = false; // true on the frame the swing direction changes (Wrist Snap / Swivel Hook)
    this.trail = [];
    this.trail2 = [];
    this.root = { x: 0, y: 0 };
    this.head = { x: 0, y: 0 };
    this.prevHead = { x: 0, y: 0 };
    this.prevRoot = { x: 0, y: 0 };
    this.headVel = { x: 0, y: 0 };
    this.headSpeed = 0;
    this.headR = 19;
    this.head2 = null; // second head for dual-head weapons
    this.prevHead2 = null;
    this.head2Vel = { x: 0, y: 0 };
    this.head2Speed = 0;
    this.head2R = 15;
    this.handlePoints = [];
    this.handlePoints2 = [];
    this.points = [];
    this.points2 = [];
    this.pointAngles = [];
    this.pointAngles2 = [];
    this.bend = [];
    this.bendVel = [];
    this.alphaSm = 0;
    this.prevOmega = 0;
    this._setupShape();
  }

  get def() {
    return WEAPONS[this.type];
  }

  _setupShape() {
    this.bend = new Array(SEGMENTS - 1).fill(0);
    this.bendVel = new Array(SEGMENTS - 1).fill(0);
    this.prevOmega = this.omega;
    this.alphaSm = 0;
    this.head2 = null;
    this.prevHead2 = null;
    this.points2 = [];
    this.pointAngles2 = [];
    this.handlePoints2 = [];
    this.trail2 = [];
  }

  lengthFor() {
    // The haft length never grows with upgrades. Only the head gets bigger.
    return this.def.baseLength;
  }

  headRadius(stats) {
    return this.def.headRadius * (stats.headSizeMult || 1);
  }

  maxTipSpeed(stats) {
    const W = this.def;
    return W.maxOmega * (stats.maxOmegaMult || 1) * (ARM_LEN + this.lengthFor(stats) + this.headRadius(stats));
  }

  /** Snap the swing speed to the current momentum level at once, so spin
   *  changes show up right away and never feel like a stall. */
  snapOmega(stats) {
    const W = this.def;
    const max = W.maxOmega * (stats.maxOmegaMult || 1);
    const mag = lerp(W.baseOmega, max, clamp(this.spin, 0, 1));
    const sign = Math.sign(this.omega) || this.dir || 1;
    this.omega = sign * mag;
    this.prevOmega = this.omega;
    this.alphaSm = 0;
  }

  /** Damage multiplier from momentum and swing speed only.
   *  Swing speed is measured against the weapon's BASE max speed, so max
   *  swing-speed upgrades raise the damage multiplier too. At full spin and
   *  base max speed it is ×2.00, and higher with swing-speed upgrades.
   *  Timed boosts (reversal, combo, cards) are added in Game.updateBoosts, so
   *  this number stays smooth. The HUD shows the total of all of them. */
  damageMult(stats) {
    const speedNorm = Math.max(0, Math.abs(this.omega) / this.def.maxOmega);
    return 0.4 + 0.9 * this.spin + 0.7 * speedNorm;
  }

  /** Loose-handle wobble: a sudden change in swing speed bends the chain.
   *  dOmega = new angular speed - old angular speed. A stop, a hit or a
   *  reversal makes the free end swing ahead, then the chain springs back and
   *  settles into a clean circle again. Hero movement never calls this. */
  _flopKick(dOmega, scale = 1) {
    if (!(Math.abs(dOmega) > 0.15)) return;
    const n = this.bendVel.length;
    for (let j = 0; j < n; j++) {
      const taper = 0.45 + 0.55 * (j / Math.max(1, n - 1));
      this.bendVel[j] = clamp(this.bendVel[j] - dOmega * 0.22 * scale * taper, -8, 8);
    }
  }

  /** A weapon hit lands: nudge the chain so it wobbles a little, no speed change. */
  flop(strength = 2.2) {
    const sign = Math.sign(this.omega) || this.dir || 1;
    this._flopKick(-sign * strength, 1);
  }

  /** Damage multiplier at full spin and full (upgraded) swing speed. */
  fullSpinMult(stats) {
    return 0.4 + 0.9 + 0.7 * Math.max(0, stats.maxOmegaMult || 1);
  }

  tier() {
    if (this.spin >= 0.68) return { id: 'inferno', name: 'INFERNO', color: '#ff5d73' };
    if (this.spin >= 0.34) return { id: 'hot', name: 'HOT', color: '#ffa94d' };
    if (this.spin >= 0.08) return { id: 'warm', name: 'WARMING UP', color: '#ffe66d' };
    return { id: 'cold', name: 'COLD', color: '#8b93b8' };
  }

  setType(type, stats, player) {
    if (WEAPONS[type]) this.type = type;
    this.spin = 0;
    this.omega = 0;
    this.dir = 1;
    this.lastDir = 1;
    this.stun = 0.16;
    this.hitFlash = 0;
    this.handleFlash = 0;
    this.wipeT = 0;
    this.wipeWhat = '';
    this.holding = false;
    this.reversalT = 0;
    this.justReversed = false;
    this.dirHoldT = 0;
    this.clankT = 0;
    this.clankSpin = 0;
    this.justRecovered = false;
    this.trail.length = 0;
    this._setupShape();
    this.update(0.001, 0, stats, { player, snap: true });
  }

  /**
   * Recoil off a solid object. Pillars wipe momentum unless the player flips
   * their spin inside the clank window; a good flip keeps 80% of the spin
   * (reversalKeep). A soft bounce (cracking a golem's shell) keeps 80% of the
   * spin at once and never freezes the weapon.
   */
  bounce(stats, player, what = 'A solid object', soft = false) {
    const sign = Math.sign(this.omega) || this.dir;
    const wasSpin = this.spin;
    const beforeOmega = this.omega;
    this.hitFlash = 0.25;
    if (soft) {
      // A golem shell hit slows the spin a little (keeps 80%): no freeze, no stun.
      this.spin *= clamp(stats.reversalKeep ?? 0.8, 0.4, 0.98);
      this.wipeT = 0;
      this.wipeWhat = '';
      this.clankT = 0;
      this.stun = 0;
    } else {
      this.spin = 0;
      this.wipeT = 1.8;
      this.wipeWhat = what;
      this.clankSpin = wasSpin;
      this.clankDir = -sign;
      this.clankWindow = Math.max(0.1, stats.clankWindow ?? 0.4);
      this.clankT = this.clankWindow;
      // The stun always outlasts the flip window, so the cue and the stun end together.
      this.stun = this.clankWindow + 0.12;
    }
    // Spring Loaded: after a clang or golem bounce, momentum restarts at a floor.
    const spring = clamp(stats.springBack || 0, 0, 1);
    if (spring > 0) this.spin = Math.max(this.spin, spring);
    this.holding = false;
    this.reversalT = 0;
    this.justReversed = false;
    // A bounce slows the weapon but NEVER flips its direction on its own: the
    // weapon keeps circling the same way, so the spin stays a smooth circle.
    // A soft shell hit snaps straight to the new (much lower) speed.
    if (soft) {
      this.snapOmega(stats);
    } else {
      this.omega = sign * Math.max(1.4, Math.abs(this.omega) * 0.45);
      this.prevOmega = this.omega;
    }
    this.alphaSm = 0;
    // Loose handle: the sudden loss of speed whips the chain, then it settles.
    this._flopKick(this.omega - beforeOmega, soft ? 1.0 : 1.35);
    this.update(0.001, 0, stats, { player, snap: false });
  }

  /**
   * @param {number} dt seconds
   * @param {number} inputDir -1, 0, or 1
   * @param {object} stats player stats
   * @param {object} opts { player, frenzy, demo, snap }
   */
  update(dt, inputDir, stats, opts = {}) {
    const W = this.def;
    const player = opts.player || { x: 0, y: 0 };
    dt = Math.max(0.0005, Math.min(dt, 0.05));

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.handleFlash > 0) this.handleFlash = Math.max(0, this.handleFlash - dt);
    if (this.reversalT > 0) this.reversalT = Math.max(0, this.reversalT - dt);
    if (this.wipeT > 0) this.wipeT = Math.max(0, this.wipeT - dt);
    if (this.clankT > 0) this.clankT = Math.max(0, this.clankT - dt);
    this.justReversed = false;
    this.justRecovered = false;
    this.justTurned = false;
    this.holding = false;

    if (opts.demo) {
      this.spin = 1;
      this.stun = 0;
      this.dir = 1;
      this.holding = true;
      const target = W.maxOmega * (stats.maxOmegaMult || 1);
      this.omega = damp(this.omega, target, 3, dt);
    } else {
      // Clank recovery: flip spin inside the window to keep part of the momentum.
      if (this.clankT > 0 && inputDir && this.stun > 0) {
        const nd = inputDir > 0 ? 1 : -1;
        if (nd === this.clankDir) {
          this.spin = Math.max(this.spin, this.clankSpin * clamp(stats.reversalKeep ?? 0.8, 0.4, 0.98));
          this.stun = Math.min(this.stun, 0.08);
          this.dir = this.clankDir;
          this.dirHoldT = 0.32;
          this.wipeT = 0;
          this.wipeWhat = '';
          this.clankT = 0;
          this.justRecovered = true;
          this.reversalT = Math.max(this.reversalT, stats.reversalWindow ?? 0.5);
          const beforeFlip = this.omega;
          this.omega = this.clankDir * Math.max(4.2, Math.abs(this.omega));
          this.prevOmega = this.omega;
          this._flopKick(this.omega - beforeFlip, 0.9);
        }
      }
      if (this.stun > 0) {
        this.stun = Math.max(0, this.stun - dt);
        this.omega = damp(this.omega, 0, 7.5, dt);
      } else if (inputDir) {
        const nd = inputDir > 0 ? 1 : -1;
        if (nd !== this.dir) {
          this.justTurned = true;
          // A real reversal (after a full swing) costs a little momentum
          // (reversalKeep, 80% by default) and arms the backswing bonus.
          // Quick back-and-forth flips cost more and get no bonus. The swing
          // speed flips at once so the weapon never stalls in the middle.
          const keep = clamp(stats.reversalKeep ?? 0.8, 0.4, 0.98);
          const beforeOmega = this.omega;
          const realRev = this.dirHoldT >= 0.3 && this.spin > 0.02;
          if (realRev) {
            this.spin *= keep;
            this.reversalT = Math.max(this.reversalT, stats.reversalWindow ?? 0.5);
            this.justReversed = true;
          } else if (this.spin > 0.02) {
            this.spin *= Math.min(0.65, keep * 0.8);
          }
          this.dir = nd;
          this.dirHoldT = 0;
          const maxNow = W.maxOmega * (stats.maxOmegaMult || 1) * (opts.omegaMult || 1) * (opts.frenzy ? 1.08 : 1);
          this.omega = nd * lerp(W.baseOmega, maxNow, this.spin);
          this.prevOmega = this.omega;
          this.alphaSm = 0;
          // Loose handle: flipping the swing whips the chain the other way.
          this._flopKick(this.omega - beforeOmega, realRev ? 1.0 : 0.6);
        }
        this.dirHoldT += dt;
        this.lastDir = nd;
        this.holding = true;
        const maxOmega = W.maxOmega * (stats.maxOmegaMult || 1) * (opts.omegaMult || 1) * (opts.frenzy ? 1.08 : 1);
        const target = this.dir * lerp(W.baseOmega, maxOmega, this.spin);
        this.omega = damp(this.omega, target, 7.8, dt);
        const spinTime = W.spinUp / ((stats.spinRateMult || 1) * (opts.spinRateMult || 1));
        this.spin = clamp(this.spin + dt / spinTime, 0, 1);
      } else {
        // Not spinning (stunned, or auto-spin off): momentum fades slowly. The
        // game auto-spins in the last direction, so this only matters after a hit.
        this.omega = damp(this.omega, 0, 6.5, dt);
        if (!opts.frenzy) {
          this.spin = Math.max(0, this.spin - dt * 0.12);
        }
      }
    }

    this.angle += this.omega * dt;
    if (this.angle > TAU) this.angle -= TAU;
    if (this.angle < -TAU) this.angle += TAU;

    // The second head (Clacker Balls) swings the opposite way to the first.
    this.angle2 -= this.omega * dt;
    if (this.angle2 > TAU) this.angle2 -= TAU;
    if (this.angle2 < -TAU) this.angle2 += TAU;

    this._computeGeometry(dt, stats, player, opts.snap);

    // Trail points fade and new ones are added while the head is moving.
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
    if (!opts.snap && this.stun <= 0 && this.headSpeed > 230) {
      const life = 0.18 + this.spin * 0.1;
      this.trail.push({ x: this.head.x, y: this.head.y, life, maxLife: life, charge: this.spin });
      if (this.trail.length > 28) this.trail.shift();
    }
    if (this.head2) {
      for (let i = this.trail2.length - 1; i >= 0; i--) {
        this.trail2[i].life -= dt;
        if (this.trail2[i].life <= 0) this.trail2.splice(i, 1);
      }
      if (!opts.snap && this.stun <= 0 && this.head2Speed > 230) {
        const life = 0.18 + this.spin * 0.1;
        this.trail2.push({ x: this.head2.x, y: this.head2.y, life, maxLife: life, charge: this.spin });
        if (this.trail2.length > 28) this.trail2.shift();
      }
    } else if (this.trail2.length) {
      this.trail2.length = 0;
    }
  }

  _buildChain(startAngle, bendSign, len, hr) {
    const segLen = len / SEGMENTS;
    const pts = [{ x: this.root.x, y: this.root.y }];
    const angles = [startAngle];
    let a = startAngle;
    for (let k = 1; k <= SEGMENTS; k++) {
      if (k > 1) a += bendSign * this.bend[k - 2];
      angles.push(a);
      const prev = pts[k - 1];
      pts.push({ x: prev.x + Math.cos(a) * segLen, y: prev.y + Math.sin(a) * segLen });
    }
    const last = pts[SEGMENTS];
    const lastAngle = angles[SEGMENTS];
    const trim = hr * 0.86;
    const end = { x: last.x - Math.cos(lastAngle) * trim, y: last.y - Math.sin(lastAngle) * trim };
    return {
      pts, angles, head: last,
      // Handle = every chain link except the head, trimmed so the invincible
      // head hitbox and the fragile handle hitbox do not overlap.
      handle: pts.slice(0, SEGMENTS).concat([end]),
    };
  }

  _computeGeometry(dt, stats, player, snap = false) {
    const W = this.def;
    const len = this.lengthFor(stats);
    const hr = this.headRadius(stats);
    this.headR = hr;
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);
    // The hand (weapon grip) sits ARM_LEN in front of the hero's centre, at the
    // end of the outstretched arm. The chain runs from the hand to the head.
    this.root.x = player.x + dx * ARM_LEN;
    this.root.y = player.y + dy * ARM_LEN;

    this.prevHead.x = snap ? this.root.x : this.head.x || this.root.x;
    this.prevHead.y = snap ? this.root.y : this.head.y || this.root.y;

    // Angular acceleration of the base drives the chain's bend (inertia lag).
    const rawAlpha = clamp((this.omega - this.prevOmega) / dt, -70, 70);
    this.alphaSm = damp(this.alphaSm, rawAlpha, 16, dt);
    this.prevOmega = this.omega;

    const steps = 2;
    const h = dt / steps;
    const K = W.bendK ?? 58, C = W.bendC ?? 3.4, MAXB = W.bendMax ?? 0.3;
    // Every weapon has a loose handle: a steady spin stays a clean circle, and
    // reversals and impacts (see _flopKick) bend the chain and let it spring back.
    for (let s = 0; s < steps; s++) {
      for (let j = 0; j < this.bend.length; j++) {
        const acc = -K * this.bend[j] - C * this.bendVel[j] - BEND_COUPLING * this.alphaSm - BEND_DRAG * this.omega;
        this.bendVel[j] += acc * h;
        this.bend[j] = clamp(this.bend[j] + this.bendVel[j] * h, -MAXB, MAXB);
      }
    }

    const c1 = this._buildChain(this.angle, 1, len, hr);
    this.points = c1.pts;
    this.pointAngles = c1.angles;
    this.head.x = c1.head.x;
    this.head.y = c1.head.y;
    this.handlePoints = c1.handle;

    if (W.dualHead) {
      const c2 = this._buildChain(this.angle2, -1, len, hr);
      this.points2 = c2.pts;
      this.pointAngles2 = c2.angles;
      if (!this.head2 || snap) this.head2 = { x: c2.head.x, y: c2.head.y };
      if (!this.prevHead2 || snap) this.prevHead2 = { x: c2.head.x, y: c2.head.y };
      this.prevHead2.x = snap ? c2.head.x : this.head2.x;
      this.prevHead2.y = snap ? c2.head.y : this.head2.y;
      this.head2.x = c2.head.x;
      this.head2.y = c2.head.y;
      this.head2R = hr;
      this.handlePoints2 = c2.handle;
      if (snap) {
        this.head2Vel.x = 0; this.head2Vel.y = 0; this.head2Speed = 0;
        this.prevHead2.x = this.head2.x; this.prevHead2.y = this.head2.y;
      } else {
        const vx2 = clamp((this.head2.x - this.prevHead2.x) / dt, -2600, 2600);
        const vy2 = clamp((this.head2.y - this.prevHead2.y) / dt, -2600, 2600);
        this.head2Vel.x = lerp(this.head2Vel.x, vx2, 0.5);
        this.head2Vel.y = lerp(this.head2Vel.y, vy2, 0.5);
        this.head2Speed = Math.hypot(this.head2Vel.x, this.head2Vel.y);
      }
    } else if (this.head2) {
      this.head2 = null; this.prevHead2 = null; this.points2 = []; this.pointAngles2 = []; this.handlePoints2 = [];
      this.head2Speed = 0;
    }

    if (snap) {
      this.headVel.x = 0;
      this.headVel.y = 0;
      this.headSpeed = 0;
      this.prevHead.x = this.head.x;
      this.prevHead.y = this.head.y;
    } else {
      const vx = clamp((this.head.x - this.prevHead.x) / dt, -2600, 2600);
      const vy = clamp((this.head.y - this.prevHead.y) / dt, -2600, 2600);
      this.headVel.x = lerp(this.headVel.x, vx, 0.5);
      this.headVel.y = lerp(this.headVel.y, vy, 0.5);
      this.headSpeed = Math.hypot(this.headVel.x, this.headVel.y);
    }
    this.prevRoot.x = this.root.x;
    this.prevRoot.y = this.root.y;
  }
}
