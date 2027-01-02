import {
  FIELD, ARM_LEN, LIMB_DMG_MULT, LIMB_RADIUS, WEAPONS, ENEMIES, WAVES_PER_LEVEL, WAVE_INTRO_TIME, WORLD_LEVELS, STORY_LEVELS, CHESTS_ENABLED, worldForLevel, levelInWorld, RARITY_BY_ID, RARITIES, rollRarity, rollHighRarity, floorRarity, reqOk, ENEMY_COIN_SCALE, GOLD_SCALE, INTEREST_CAP, goldFloor,
  UPGRADE_BY_ID, PERKS, PERK_BY_ID, POWERUPS,
  ARMOR, ITEMS, SPELLS, SPELL_BY_ID, GEAR_BY_ID, META_UPGRADES, META_BY_ID, metaCost, metaReqOk, makeWaveDef,
  WEAPON_MAX_LEVEL, GEAR_MAX_LEVEL, BASE_ITEM_SLOTS, MAX_ITEM_SLOTS,
  scaledDesc, gearDesc, gearModsFor, gearIsFixed, weaponDesc, weaponBaseFor, fmtNum, spellCardDesc,
} from './config.js';
import { TAU, clamp, damp, rand, randInt, pick, shuffle, distXY, angDiff, segDistSq, easeOutQuad, mulberry32, rpick, shuffleWith } from './utils.js';
import { enemyScale, bossHpTargetForLevel, parTimeForLevel } from './balance.js';
import { Weapon } from './weapon.js';
import { makeHeroLook } from './art/hero.js';

const HURT_IFRAMES = 0.55;
const PERK_MAX_STACKS = 3;
const META_KEY = 'floppyFoe.meta.v1';
const SETTINGS_KEY = 'floppyFoe.settings.v1';
const SAVE_KEY = 'floppyFoe.save.v1';
const INFINITE_COINS = 99999;
const MAX_SCORES = 10;
const MAX_SPAWN_PORTALS = 6; // peak limit: more foes arrive one portal at a time
const spinArrow = (dir) => (dir > 0 ? '↻' : '↺');
const RARITY_ORDER = RARITIES.map((r) => r.id);
/** Keep the better of two rarity ids (normal gear never rolls Mythic). */
const betterRarity = (a, b) => (RARITY_ORDER.indexOf(b) > RARITY_ORDER.indexOf(a) ? b : (RARITY_BY_ID[a] ? a : 'common'));
/** True when any item in the list is marked dead (no closure or copied list). */
function hasDead(list) {
  for (let i = 0; i < list.length; i++) if (list[i].dead) return true;
  return false;
}

export class Game {
  constructor(audio) {
    this.audio = audio;
    this.seq = 0;
    this.time = 0;
    this.lowFx = false;
    this.quality = 2; // 2 High, 1 Medium, 0 Low (set by the renderer)
    this.state = 'title';
    this.meta = this.loadMeta();
    this.settings = this.loadSettings();
    this.saveData = this.readSave();
    this.lastShopBonus = 0;
    this.shopOffers = [];
    this.shopMsg = '';
    // Reusable effect objects: dead particles and texts return here instead of
    // becoming garbage every second of play.
    this._particlePool = [];
    this._textPool = [];
    this.enterTitle();
  }

  /* ------------------------------------------------------------------ */
  /* Permanent camp progress                                            */
  /* ------------------------------------------------------------------ */

  loadMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const m = JSON.parse(raw);
        const scores = Array.isArray(m.scores)
          ? m.scores.filter((s) => s && typeof s.score === 'number' && isFinite(s.score)).slice(0, MAX_SCORES)
          : [];
        const scoresEndless = Array.isArray(m.scoresEndless)
          ? m.scoresEndless.filter((s) => s && typeof s.score === 'number' && isFinite(s.score)).slice(0, MAX_SCORES)
          : [];
        return {
          embers: Math.max(0, Math.floor(m.embers || 0)),
          upgrades: m.upgrades || {},
          bestWave: Math.max(0, Math.floor(m.bestWave || 0)),
          runs: Math.max(0, Math.floor(m.runs || 0)),
          bestScore: Math.max(0, Math.floor(m.bestScore || 0)),
          scores,
          bestEndless: Math.max(0, Math.floor(m.bestEndless || 0)),
          scoresEndless,
          tutorialDone: !!m.tutorialDone,
          wins: Math.max(0, Math.floor(m.wins || 0)),
          endlessUnlocked: !!m.endlessUnlocked,
          champion: !!m.champion,
          victory: !!m.victory,
        };
      }
    } catch { /* storage can be unavailable */ }
    return { embers: 0, upgrades: {}, bestWave: 0, runs: 0, bestScore: 0, scores: [], bestEndless: 0, scoresEndless: [], tutorialDone: false, wins: 0, endlessUnlocked: false, champion: false, victory: false };
  }

  saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(this.meta)); } catch { /* ignore */ }
  }

  /** Erase all progress on this device: saved run, Embers, Camp upgrades, scores and unlocks. */
  resetProgress() {
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(META_KEY);
    } catch { /* storage can be unavailable */ }
    this.saveData = null;
    this.meta = { embers: 0, upgrades: {}, bestWave: 0, runs: 0, bestScore: 0, scores: [], bestEndless: 0, scoresEndless: [], tutorialDone: false, wins: 0, endlessUnlocked: false, champion: false, victory: false };
    this.enterTitle();
  }

  /* ------------------------------------------------------------------ */
  /* Debug settings (this page only)                                     */
  /* ------------------------------------------------------------------ */

  /** Infinite Money is a debug switch for the current page only. It is never
   *  saved, so every refresh starts with it OFF. An old saved value is removed. */
  loadSettings() {
    try { localStorage.removeItem(SETTINGS_KEY); } catch { /* storage can be unavailable */ }
    return { infiniteMoney: false };
  }

  /** Debug switch: infinite money. When ON, gold is never spent and the run is
   *  marked as practice (it does not enter the high score list). */
  toggleInfiniteMoney() {
    this.settings.infiniteMoney = !this.settings.infiniteMoney;
    if (this.run && this.settings.infiniteMoney) {
      this.run.coins = Math.max(this.run.coins, INFINITE_COINS);
      this.run.practice = true;
    } else if (this.run && this.run.coins >= INFINITE_COINS) {
      this.run.coins = 0;
    }
    return this.settings.infiniteMoney;
  }

  /** Pay gold. With infinite money ON this always succeeds and costs nothing. */
  payCoins(n) {
    if (this.settings && this.settings.infiniteMoney) return true;
    if (!this.run || this.run.coins < n) return false;
    this.run.coins -= n;
    return true;
  }

  metaLevel(id) {
    return (this.meta && this.meta.upgrades && this.meta.upgrades[id]) || 0;
  }

  metaCostFor(id) {
    const def = META_BY_ID[id];
    if (!def) return 0;
    return metaCost(def, this.metaLevel(id));
  }

  buyMetaUpgrade(id) {
    const def = META_BY_ID[id];
    if (!def) return false;
    // Skill tree: a node needs the node before it in its branch.
    if (!metaReqOk(id, (rid) => this.metaLevel(rid))) { if (this.audio && this.audio.deny) this.audio.deny(); return false; }
    const lvl = this.metaLevel(id);
    if (lvl >= def.maxLevel) return false;
    const cost = metaCost(def, lvl);
    if (this.meta.embers < cost) { if (this.audio && this.audio.deny) this.audio.deny(); return false; }
    this.meta.embers -= cost;
    this.meta.upgrades[id] = lvl + 1;
    this.saveMeta();
    if (this.audio && this.audio.buy) this.audio.buy();
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Run setup                                                           */
  /* ------------------------------------------------------------------ */

  enterTitle() {
    this.newRun();
    this.state = 'title';
    this.player.x = 902;
    this.player.y = 384;
    this.player.faceX = 1;
    this.player.faceY = 0;
    this.weapon.angle = -Math.PI * 0.62;
    this.weapon.update(0.001, 1, this.stats, { player: this.player, snap: true, demo: true });
  }

  newRun(endless = false) {
    const meta = this.meta || { embers: 0, upgrades: {}, bestWave: 0, runs: 0 };
    const ml = (id) => (meta.upgrades && meta.upgrades[id]) || 0;
    this.stats = {
      // Baseline damage is 0.8: the hero starts about 20% weaker; upgrades raise it back.
      maxHp: 100, damageMult: 0.8, headSizeMult: 1, moveMult: 1, spinRateMult: 1, maxOmegaMult: 1, knockMult: 1,
      coinMult: 1, dropMult: 1, magnet: 112, healMult: 1,
      reversalBonus: 0.25, reversalKeep: 0.8, reversalWindow: 0.5, clankWindow: 0.4,
      pillarMult: 1, golemMult: 1, spellMult: 1, spellCdMult: 1, armor: 0, thorns: 0,
      interestCap: INTEREST_CAP, shopMult: 1,
      dodge: 0, startWard: 0, startSpin: 0, frenzyOnKill: 0, lifesteal: 0, regen: 0, parrySpin: 0, parryGold: 0, parryBoost: 0, waveHeal: 0,
      freeRerolls: 0, dashCdMult: 1,
      // Elements, crits and luck.
      burn: 0, chill: 0, shock: 0, shockDmg: 0, critChance: 0, critMult: 0, luck: 0, revives: 0,
      // Hilt cards, pillar booms, element payoffs, finishers and live-play boosters.
      hiltDamage: 0, hiltSpin: 0, hiltFragile: 0, pillarBoom: 0, burnBonus: 0, chillBonus: 0, shockRange: 0,
      execute: 0, dashCrit: 0, dashBoost: 0, hunt: 0, rhythm: 0, goldRush: 0,
      // Rework: item slots, bounce recovery, direction-change rush, heavy-shot breaker.
      itemSlots: BASE_ITEM_SLOTS, springBack: 0, reverseRush: 0, breakHeavy: 0,
      // Mini weapons: orbiting short-range blades and long-range orbs.
      miniInner: 0, miniInnerDmg: 0, miniOuter: 0, miniOuterDmg: 0,
      // Weapon procs and the new item triggers.
      quakeMult: 1, quakeCdMult: 1, waveMult: 1, wavePierce: 0,
      echoStun: 0, doubleStrike: 0, revBurst: 0, deathChill: 0, hitCdCut: 0, hurtNova: 0,
    };
    const seed = (Math.random() * 0x7fffffff) | 0;
    this.run = {
      coins: 0, kills: 0, parries: 0, score: 0,
      time: 0, levelTime: 0, damageDealt: 0, wave: 0, bosses: 0, embersEarned: 0,
      practice: !!(this.settings && this.settings.infiniteMoney),
      endless: !!endless, mode: endless ? 'endless' : 'worlds', finalBossDown: false,
      seenAlerts: {},
      seed, runId: (seed >>> 0).toString(36) + '-' + Date.now().toString(36),
      heroLook: makeHeroLook(mulberry32(seed ^ 0x5f3759df)), chestsOpened: 0, waveDefs: {},
      victoryCounted: false, countedRun: false,
      armor: [], items: [], spells: {}, weapon: 'mace',
      weaponLevel: 1, weaponRarity: 'common', weapon2: null, weapon2Level: 1, weapon2Rarity: 'common', gearInfo: {},
      perks: {}, stewBought: 0, revivesUsed: 0, chestWaves: [], rewardRolls: 0,
    };
    // Camp skill tree: each owned node applies its effect to the new run.
    for (const up of META_UPGRADES) {
      const lvl = ml(up.id);
      if (lvl > 0 && up.apply) up.apply(this.stats, lvl, this.run);
    }
    // Champion's Mark: the permanent bonus for beating the final world.
    if (this.meta && this.meta.champion) {
      this.stats.maxHp = Math.round(this.stats.maxHp * 1.15);
      this.stats.damageMult *= 1.1;
    }
    // Health is always a whole number.
    this.stats.maxHp = Math.max(10, Math.round(this.stats.maxHp));
    if (this.settings && this.settings.infiniteMoney) this.run.coins = INFINITE_COINS;
    this.player = {
      x: FIELD.cx, y: FIELD.cy + 22, vx: 0, vy: 0, kx: 0, ky: 0, radius: 17, hp: this.stats.maxHp,
      faceX: 1, faceY: 0, lastMoveX: 1, lastMoveY: 0, inv: 0, dashCd: 0, dashT: 0, dashDur: 0.19, dashX: 1, dashY: 0,
      stepT: 0, stepSide: 1, moveK: 0, dashFxT: 0,
      hurtFlash: 0, walkT: 0, buffs: { frenzy: 0, aegis: 0 }, wardCharges: 0, regenAcc: 0, healAcc: 0,
      combo: 0, comboT: 0, boosts: {}, goldRushN: 0, goldRushT: 0, dashCritReady: false, lifestealCd: 0,
      temp: { dmg: 1, omega: 1, spinRate: 1, move: 1, crit: 0 },
    };
    this.autoSpin = true; // spin continues in this.spinDir even when no button is held
    this.spinDir = 1;
    this.lastSpeedBonus = 0; this.lastLevelPar = 0; this.lastLevelTime = 0;

    this.enemies = [];
    this.projectiles = [];
    this.friendlyProjectiles = [];
    this.spellCd = { ember: 0.8, ward: 1.2, pulse: 1.4, aura: 0.3, bolt: 0.9, meteor: 2.2 };
    this.strikes = []; // Starfall impacts
    this.bloomQueue = []; // Grave Bloom bursts waiting to pop
    this.weaponBooms = { quake: 0, wave: 0 };
    this.revBurstCd = 0; this.novaCd = 0; this.echoHits = 0;
    this.dashHit = new Set();
    this.pickups = [];
    this.chests = []; // physical chests on the map: walk over them to open them
    this.chestQueue = []; // chests auto-collected at wave clear, opened one by one
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.dashes = [];
    this.impacts = []; // short directional slash and impact flashes
    this.obstacles = [];
    this.terrainInit = true; // legacy save flag (pillars are now rolled per wave in startWave)
    this.minis = []; // orbiting mini weapons (blades near, orbs far)
    this.miniAngleIn = 0;
    this.miniAngleOut = 0;
    this.queue = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.8;
    this.maxAlive = 4;
    this.wave = 0;
    this.level = 1;
    this.stage = 1;
    this.levelDone = false;
    this.chestOffer = null;
    this.chestMsg = '';
    this.waveDef = null;
    this.waveSnapshot = null; // run/stats/HP at the start of the current wave (Continue restores this)
    this.waveTimer = 0;
    this.waveStartT = 0;
    this.clearT = 0;
    this.boss = null;
    this.pendingBoss = null;
    this.lastShopBonus = 0;
    this.lastInterest = 0;
    this.lastSpeedBonus = 0;
    this.lastLevelPar = 0;
    this.lastLevelTime = 0;
    this.shopRerolls = 0;
    this.notice = null;
    this.noticeOnce = new Set();
    this.chestContext = 'level'; // 'wave' = chest after a mid-level wave, 'level' = after the reward pick
    this.levelClearBonus = null;
    this.rewardChoices = null;
    this.rewardMsg = '';
    this.hitStop = 0;
    this.shake = 0;
    this.flash = 0;
    this.demoT = 0;
    this.demoSparkT = 0;
    this._mx = 0;
    this._my = 0;
    this.tutorial = null;
    this.weapon = new Weapon();
    this.weapon.setType('mace', this.stats, this.player);
    this.weapon.update(0.001, 0, this.stats, { player: this.player, snap: true });
    this.offhand = null; // Twin Wield: the second weapon (a second Weapon instance)
  }

  /* ------------------------------------------------------------------ */
  /* Tutorial                                                            */
  /* ------------------------------------------------------------------ */

  /** Guided first run. No waves and no saves: six steps teach move, spin,
   *  reverse, hit and dash. Step 6 is the finish card (see TUTORIAL_STEPS in main.js). */
  startTutorial() {
    this.newRun(false);
    this.run.mode = 'tutorial';
    this.tutorial = { step: 0, moveD: 0, lx: this.player.x, ly: this.player.y, reversalSeen: false, dashSeen: false, spawnedStep: -1, t: 0 };
    this.wave = 1; this.level = 1; this.stage = 1;
    this.waveDef = { name: 'Training Ground', sub: '', level: 1, stage: 1, wavesInLevel: 1, enemies: {}, pillars: 0 };
    this.state = 'playing';
    this.queue = []; this.enemies = []; this.pendingBoss = null; this.chests = []; this.chestQueue = [];
    this.obstacles = []; this.terrainInit = true; this.levelDone = false;
    this.spinDir = 1;
    this.player.inv = 1.2;
  }

  /** A soft tutorial foe: same look and moves, but low damage and no loot. */
  spawnTutorialGrunt(hp, dmg, side = 1) {
    const p = this.player;
    const def = { ...ENEMIES.grunt, hp, damage: dmg, speed: 74, windup: 0.55, cooldown: 1.9, coins: 0, xp: 0 };
    const x = clamp(p.x + side * 150, FIELD.x + 50, FIELD.x2 - 50);
    const y = clamp(p.y + 30, FIELD.y + 50, FIELD.y2 - 50);
    this.spawnEnemyAt('grunt', x, y, { def });
  }

  onTutorialStep(step) {
    const t = this.tutorial; if (!t) return;
    t.spawnedStep = -1;
    if (step === 2) {
      t.reversalSeen = false;
      this.spawnTutorialGrunt(999, 0, 1); // reversal practice dummy: it cannot die and does no damage
    } else if (step === 3) {
      this.enemies = [];
      this.spawnTutorialGrunt(26, 4, 1);
      t.spawnedStep = 3;
    } else if (step === 5) {
      this.enemies = [];
      this.spawnTutorialGrunt(26, 4, 1);
      this.spawnTutorialGrunt(26, 4, -1);
      t.spawnedStep = 5;
    } else if (step === 6) {
      this.finishTutorial();
    }
  }

  updateTutorial(dt) {
    const t = this.tutorial; if (!t) return;
    const p = this.player, w = this.weapon;
    t.t += dt;
    const step = t.step;
    const advance = () => { t.step++; this.onTutorialStep(t.step); };
    const alive = this.enemies.filter((e) => !e.dead).length;
    if (step === 0) {
      t.moveD += Math.hypot(p.x - t.lx, p.y - t.ly); t.lx = p.x; t.ly = p.y;
      if (t.moveD >= 150) advance();
    } else if (step === 1) {
      if (w.spin >= 0.6) advance();
    } else if (step === 2) {
      if (t.reversalSeen) advance(); // only a real reversal arms the bonus and passes this step
    } else if (step === 3) {
      if (t.spawnedStep === 3 && alive === 0) advance();
    } else if (step === 4) {
      if (t.dashSeen || p.dashT > 0) advance();
    } else if (step === 5) {
      if (t.spawnedStep === 5 && alive === 0) advance();
    }
    t.dashSeen = p.dashT > 0;
  }

  finishTutorial() {
    this.meta.tutorialDone = true;
    this.saveMeta();
    if (this.tutorial) this.tutorial.step = 6;
  }

  /** Leave the tutorial (done or skipped) and go back to the title screen. */
  endTutorial() {
    if (!this.tutorial) return;
    this.meta.tutorialDone = true;
    this.saveMeta();
    this.tutorial = null;
    this.enterTitle();
  }

  /** Deterministic per-run, per-wave definition (cached so shops keep it). */
  getWaveDef(n) {
    const cache = this.run.waveDefs;
    if (cache[n]) return cache[n];
    const rng = mulberry32((this.run.seed ^ Math.imul(n, 2654435761)) >>> 0);
    const def = makeWaveDef(n, rng, { endless: this.isEndless() });
    cache[n] = def;
    return def;
  }

  startRun(opts = {}) {
    this.noticeOnce = new Set();
    this.newRun(!!(opts && opts.endless));
    this.startWave(1, { newLevel: true });
  }

  /* ------------------------------------------------------------------ */
  /* Mode and world helpers                                              */
  /* ------------------------------------------------------------------ */

  /** Endless aftermath: the run continues past the final story boss (level 19+). */
  isEndless() { return !!(this.run && this.run.endless); }
  /** Every level, in the story AND the endless aftermath, is WAVES_PER_LEVEL waves. */
  wavesPerLevel() { return WAVES_PER_LEVEL; }
  waveToLevel(n) { return Math.max(1, Math.ceil(n / WAVES_PER_LEVEL)); }
  waveToStage(n) { return ((n - 1) % WAVES_PER_LEVEL) + 1; }

  /** Par (average) clear time in seconds for a level. Clear a level faster than
   *  par to earn a speed coin bonus; the faster the clear, the bigger the bonus.
   *  The smooth par curve lives in src/balance.js (parTimeForLevel) and is
   *  calibrated with the bot simulation in scripts/sim-speed.mjs. */
  levelParTime(level = this.level) {
    return parTimeForLevel(level);
  }

  /** Speed coin bonus: no coins at par time or slower, at least 1 coin for any
   *  time under par, full value at 65% of par or faster. */
  speedBonusFor(time, par = this.levelParTime(), level = this.level) {
    const fast = 0.65;
    const ratio = Math.max(0, time) / Math.max(1, par);
    if (ratio >= 1) return 0;
    const k = clamp((1 - ratio) / (1 - fast), 0, 1);
    const maxBase = 20 + Math.max(1, Math.floor(level || 1)) * 8;
    const max = maxBase * (this.stats.coinMult || 1) * GOLD_SCALE * this.coinTaper();
    return Math.max(1, Math.floor(max * k + 1e-9));
  }

  /* ------------------------------------------------------------------ */
  /* Mythic relics, stacking info and skip-for-gold values               */
  /* ------------------------------------------------------------------ */

  /** Chance that a card roll is replaced by a Mythic offer. Very small: 0.8%
   *  at 0 luck, +0.3% per luck point, capped at 6%. */
  mythicChance(luck = this.luckValue()) {
    return Math.min(0.06, 0.008 + 0.003 * Math.max(0, luck));
  }

  /** The Mythic relics (10 in total) that this run does not own yet. Unique: one copy each. */
  mythicPool(kinds = null) {
    const perks = this.run.perks || {};
    const gear = [...(this.run.armor || []), ...(this.run.items || [])];
    const list = [];
    for (const p of PERKS) if (p.mythic && !(perks[p.id] > 0)) list.push({ kind: 'perk', def: p });
    for (const g of ARMOR) if (g.mythic && !gear.includes(g.id)) list.push({ kind: 'armor', def: g });
    for (const g of ITEMS) if (g.mythic && !gear.includes(g.id)) list.push({ kind: 'item', def: g });
    return kinds ? list.filter((m) => kinds.includes(m.kind)) : list;
  }

  /** Shop price of a Mythic relic: it is a big buy, worth saving gold for. */
  mythicPrice(def) {
    const infl = 1 + 0.04 * (Math.max(1, this.level || 1) - 1);
    return goldFloor((def.cost || 280) * (this.stats.shopMult ?? 1) * GOLD_SCALE * infl);
  }

  /** Build one Mythic offer from the pool (or null when all are owned / kind not allowed). */
  rollMythicOffer(rng, opts = {}) {
    const pool = this.mythicPool(opts.kinds || null);
    if (!pool.length) return null;
    const m = pool[Math.floor(rng() * pool.length)];
    const def = m.def;
    const base = {
      section: opts.section || 'special', kind: m.kind, id: def.id, name: def.name, icon: def.icon,
      rarity: 'mythic', eff: 1, mythic: true, cost: opts.cost ? this.mythicPrice(def) : 0,
      tag: m.kind === 'perk' ? 'MYTHIC PERK' : m.kind === 'armor' ? 'MYTHIC ARMOR' : 'MYTHIC ITEM',
    };
    if (m.kind === 'perk') return { ...base, desc: scaledDesc(def.desc, 1), color: def.color, owned: (this.run.perks[def.id] || 0) };
    return { ...base, slot: def.slot, desc: gearDesc(def, 'mythic', 1) };
  }

  /** Text for one stat change in the "next copy" line of a perk. */
  perkDeltaLabel(key, delta) {
    const pctKeys = {
      reversalBonus: 'reversal damage', reversalKeep: 'momentum kept on reversal', pillarMult: 'pillar damage',
      parryBoost: 'damage after a parry', damageMult: 'weapon damage', spellMult: 'spell damage',
      critChance: 'crit chance', critMult: 'crit multiplier', chill: 'slow', luck: 'luck', dropMult: 'power-up drops',
      headSizeMult: 'weapon head size', knockMult: 'knockback', healMult: 'healing', moveMult: 'move speed',
      spinRateMult: 'momentum build', maxOmegaMult: 'max swing speed', reverseRush: 'turn boost',
      hiltDamage: 'chain hit damage', hiltSpin: 'momentum on chain hits', rhythm: 'Battle Rhythm power',
      goldRush: 'Gold Rush power', golemMult: 'golem damage', quakeMult: 'shock ring damage',
      waveMult: 'crescent wave damage', startSpin: 'starting momentum', springBack: 'momentum after a bounce',
      arcChance: 'arc chance',
    };
    if (key === 'dashCdMult' || key === 'spellCdMult' || key === 'quakeCdMult') {
      const label = key === 'dashCdMult' ? 'dash cooldown' : key === 'spellCdMult' ? 'spell cooldown' : 'shock ring recharge';
      return `${Math.round(delta * 100)}% ${label}`;
    }
    if (pctKeys[key]) return `${delta > 0 ? '+' : ''}${Math.round(delta * 100)}% ${pctKeys[key]}`;
    const flat = {
      maxHp: 'max HP', armor: 'armor', lifesteal: 'HP healed per weapon hit', regen: 'HP regen per second',
      waveHeal: 'HP healed after each wave', thorns: 'thorns damage', burn: 'burn damage per second',
      shock: 'extra lightning target', shockDmg: 'lightning damage', magnet: 'pickup reach', parryGold: 'gold per parry',
      pillarBoom: 'pillar burst damage', frenzyOnKill: 'seconds of Frenzy per kill', itemSlots: 'item slot',
      reversalWindow: 's reversal bonus time', wavePierce: 'crescent wave pierce',
    };
    if (flat[key]) {
      const v = Math.round(delta * 100) / 100;
      const plural = key === 'itemSlots' && Math.abs(v) !== 1 ? 's' : '';
      return `${v > 0 ? '+' : ''}${fmtNum(v)} ${flat[key]}${plural}`;
    }
    return null;
  }

  /** What the NEXT copy of a perk adds, with its real numbers. Empty when the
   *  perk is at its cap (another copy would do nothing). */
  perkNextText(id, eff = 1) {
    const p = PERK_BY_ID[id];
    if (!p || !p.apply || p.mythic || !this.stats) return '';
    const before = { ...this.stats };
    const tmp = { ...this.stats };
    try { p.apply(tmp, { player: null }, eff || 1); } catch { return ''; }
    const parts = [];
    const skip = new Set(['hiltFragile', 'breakHeavy', 'dodge', 'startWard']);
    for (const k of Object.keys(tmp)) {
      if (skip.has(k)) continue;
      const a = before[k], b = tmp[k];
      if (typeof a !== 'number' || typeof b !== 'number') continue;
      const d = b - a;
      if (Math.abs(d) < 1e-9) continue;
      const text = this.perkDeltaLabel(k, d);
      if (text) parts.push(text);
    }
    return parts.join(', ');
  }

  /** True when another copy of this perk would still do something at any rarity. */
  perkCanStack(id) {
    if (((this.run && this.run.perks && this.run.perks[id]) || 0) >= PERK_MAX_STACKS) return false;
    return this.perkNextText(id, 1) !== '' || this.perkNextText(id, RARITY_BY_ID.legendary.eff) !== '';
  }

  /** Base value of an offer in shop-price units (before GOLD_SCALE). Used for
   *  the "take gold instead" payout: about one third of the skipped item's value. */
  offerValue(o) {
    if (!o) return 36;
    const rar = RARITY_BY_ID[o.rarity] || RARITY_BY_ID.common;
    const mul = o.mythic ? 1 : rar.price;
    if (o.kind === 'perk') { const p = PERK_BY_ID[o.id]; return (p ? p.cost : 32) * mul; }
    if (o.kind === 'armor' || o.kind === 'item') { const def = GEAR_BY_ID[o.id]; return (def ? def.cost : 36) * mul; }
    if (o.kind === 'spell') { const sp = SPELL_BY_ID[o.id]; return (sp ? sp.cost : 92) + ((this.run && this.run.spells && this.run.spells[o.id]) || 0) * 20; }
    if (o.kind === 'weapon') {
      const W = WEAPONS[o.id]; const base = W ? W.cost : 50;
      if (o.upgrade) return Math.round(base * 0.9 * (o.weaponLevel || 1));
      return Math.round(base * mul * ((o.startLevel || 1) > 1 ? 1.25 : 1));
    }
    return 36;
  }

  /** Backdrop theme index: the world's theme in story mode, cycling in Endless mode. */
  themeForLevel(level) {
    if (!this.run || !this.run.endless || this.state === 'title') return worldForLevel(level).theme;
    return (Math.max(1, level) - 1) % 8;
  }

  /* ------------------------------------------------------------------ */
  /* Save and continue                                                   */
  /* ------------------------------------------------------------------ */

  /** Read the saved run from this device. Returns null when there is none. */
  readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1 || !s.run || !s.stats || !(s.wave >= 1)) return null;
      return s;
    } catch { return null; }
  }

  hasSave() {
    return !!this.saveData;
  }

  /** Keep the run, stats and health from the start of this wave. A saved
   *  'playing' state restores this snapshot, so reloading mid-wave never keeps
   *  rewards earned from that wave. */
  snapshotWaveStart() {
    try {
      this.waveSnapshot = {
        run: JSON.parse(JSON.stringify(this.run)),
        stats: JSON.parse(JSON.stringify(this.stats)),
        hp: Math.max(1, Math.round(this.player.hp)),
        ward: Math.max(0, Math.floor(this.player.wardCharges || 0)),
      };
    } catch { this.waveSnapshot = null; }
  }

  /** Write a checkpoint of the current run. Called at every wave start, in the
   *  shop, on pause and every few seconds in play. A saved 'playing' run replays
   *  the current wave from its start, using the wave-start snapshot. Shop,
   *  reward, level-clear and chest-result states keep their live values. */
  saveRun() {
    const st = this.state;
    if (this.tutorial) return false; // the tutorial is never saved
    if (!this.run || !this.player || !this.stats) return false;
    if (st !== 'playing' && st !== 'clearing' && st !== 'paused' && st !== 'shop' && st !== 'reward' && st !== 'levelclear' && st !== 'chest' && st !== 'victory') return false;
    if (this.player.hp <= 0) return false;
    // A chest taken on the field mid-wave is saved as plain play: continue replays the wave.
    const inFieldChest = st === 'chest' && this.chestContext === 'field';
    const state = (st === 'paused' || st === 'clearing' || inFieldChest) ? 'playing' : st;
    const snap = state === 'playing' && this.waveSnapshot ? this.waveSnapshot : null;
    const save = {
      v: 1, savedAt: Date.now(), state,
      wave: this.wave, level: this.level, stage: this.stage,
      hp: snap ? snap.hp : Math.max(1, Math.round(this.player.hp)),
      ward: snap ? snap.ward : (this.player.wardCharges || 0),
      bonus: {
        gold: this.lastShopBonus || 0, interest: this.lastInterest || 0,
        speed: this.lastSpeedBonus || 0, par: this.lastLevelPar || 0, levelTime: this.lastLevelTime || 0,
      },
      obstacles: this.obstacles,
      run: snap ? snap.run : this.run,
      stats: snap ? snap.stats : this.stats,
    };
    if (state === 'shop') save.shop = { offers: this.shopOffers, rerolls: this.shopRerolls || 0, rolls: this.shopRolls || 0, free: this.shopFreeRerolls || 0, msg: this.shopMsg || '' };
    if (state === 'reward') save.reward = { choices: this.rewardChoices, msg: this.rewardMsg || '' };
    if (state === 'chest') save.chest = { offer: this.chestOffer, context: this.chestContext, queue: this.chestQueue || [], msg: this.chestMsg || '' };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      this.saveData = save;
      return true;
    } catch { return false; }
  }

  clearSave() {
    this.saveData = null;
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  }

  /** Continue the saved run where it stopped. Returns false when there is no valid save. */
  continueRun() {
    const s = this.readSave();
    if (!s) { this.saveData = null; return false; }
    try {
      this.newRun();
      this.run = Object.assign({}, this.run, s.run);
      this.stats = Object.assign({}, this.stats, s.stats);
      this.stats.maxHp = Math.max(10, Math.round(this.stats.maxHp || 10));
      if (!Number.isFinite(this.run.levelTime)) this.run.levelTime = 0;
      this.wave = s.wave;
      this.level = this.waveToLevel(s.wave);
      this.stage = this.waveToStage(s.wave);
      this.run.wave = this.wave;
      this.run.floorLevel = this.level;
      this.run.chestWaves = Array.isArray(this.run.chestWaves) ? this.run.chestWaves : [];
      this.weapon.setType(this.run.weapon || 'mace', this.stats, this.player);
      this.offhand = null;
      if (this.hasTwinWield() && this.run.weapon2) this.syncOffhand(true);
      this.lastShopBonus = s.bonus ? s.bonus.gold || 0 : 0;
      this.lastInterest = s.bonus ? s.bonus.interest || 0 : 0;
      this.lastSpeedBonus = s.bonus ? s.bonus.speed || 0 : 0;
      this.lastLevelPar = s.bonus ? s.bonus.par || 0 : 0;
      this.lastLevelTime = s.bonus ? s.bonus.levelTime || 0 : 0;
      this.waveDef = this.getWaveDef(this.wave);
      this.levelDone = true;
      this.player.hp = clamp(Math.round(s.hp), 1, this.stats.maxHp);
      this.player.wardCharges = Math.max(0, Math.floor(s.ward || 0));
      if (s.state === 'shop') {
        const sh = s.shop || {};
        this.state = 'shop';
        this.shopOffers = Array.isArray(sh.offers) ? sh.offers : this.rollShopOffers();
        this.shopRerolls = sh.rerolls || 0;
        this.shopRolls = sh.rolls || 0;
        this.shopFreeRerolls = sh.free || 0;
        this.shopMsg = sh.msg || '';
      } else if (s.state === 'levelclear') {
        this.startLevelClear();
      } else if (s.state === 'reward') {
        this.state = 'reward';
        this.rewardChoices = (s.reward && s.reward.choices) || null;
        this.rewardMsg = (s.reward && s.reward.msg) || '';
      } else if (s.state === 'victory') {
        this.victory();
      } else if (s.state === 'chest' && s.chest && s.chest.offer) {
        this.state = 'chest';
        this.chestOffer = s.chest.offer;
        this.chestContext = s.chest.context || 'wave';
        this.chestQueue = Array.isArray(s.chest.queue) ? s.chest.queue : [];
        this.chestMsg = s.chest.msg || '';
      } else {
        // Playing: replay the saved wave from its start with the wave-start snapshot.
        this.state = 'playing';
        this.startWave(this.wave, { newLevel: false });
        if (Array.isArray(s.obstacles)) {
          this.obstacles = s.obstacles.filter((o) => o && !o.dead);
          this.resolvePlayerSolids();
        }
        this.player.wardCharges = Math.max(0, Math.floor(s.ward || 0));
        this.player.hp = clamp(Math.round(s.hp), 1, this.stats.maxHp);
        this.saveRun();
      }
      return true;
    } catch { this.enterTitle(); return false; }
  }

  /** Choose which waves of this level hold a chest. At most one per wave.
   *  About half as often as before: at 0 luck 40% no chest, 55% one, 5% two
   *  (0.65 a level, was 1.30). Luck raises the odds: each luck point lowers
   *  the empty chance and raises the two-chest chance. */
  rollLevelChests() {
    // Chest spawns are disabled for now: no wave gets a chest, and old saves
    // with saved chest waves cannot spawn one either (startWave also checks).
    if (!CHESTS_ENABLED) { this.run.chestWaves = []; return; }
    const L = this.luckValue();
    const r = Math.random();
    const p0 = clamp(0.40 - 0.03 * L, 0.12, 0.40);
    const p2 = clamp(0.05 + 0.035 * L, 0.05, 0.35);
    const count = r < p0 ? 0 : r < 1 - p2 ? 1 : 2;
    const wpl = this.wavesPerLevel();
    const stages = [];
    for (let i = 1; i <= wpl; i++) stages.push(i);
    for (let i = stages.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [stages[i], stages[j]] = [stages[j], stages[i]];
    }
    this.run.chestWaves = stages.slice(0, Math.min(count, wpl)).sort((a, b) => a - b);
  }

  startWave(n, opts = {}) {
    const prevDir = this.weapon.lastDir || this.weapon.dir || this.spinDir || 1;
    this.wave = n;
    this.level = this.waveToLevel(n);
    this.stage = this.waveToStage(n);
    if (opts.newLevel) { this.rollLevelChests(); this.run.levelTime = 0; }
    const wdef = this.getWaveDef(n);
    this.waveDef = wdef;
    this.state = 'playing';
    this.run.wave = n;
    this.run.floorLevel = this.level;
    this.chestOffer = null;
    this.chests = [];
    this.chestQueue = [];
    this.enemies = [];
    this.projectiles = [];
    this.friendlyProjectiles = [];
    this.spellCd = { ember: 0.7, ward: 1.1, pulse: 1.3, aura: 0.25, bolt: 0.9, meteor: 1.6 };
    this.strikes = [];
    this.bloomQueue = [];
    this.weaponBooms.quake = 0; this.weaponBooms.wave = 0;
    this.revBurstCd = 0; this.novaCd = 0;
    this.dashHit.clear();
    this.pickups = [];
    this.rings = [];
    this.dashes = [];
    this.impacts = [];
    this.boss = null;
    this.pendingBoss = wdef.bossDef || null;
    this.clearT = 0;
    this.hitStop = 0;
    this.shake = 0;
    this.flash = 0;

    // The hero stays where they are between waves: only motion and short
    // invulnerability reset. The wave banner announces the next wave instead.
    const p = this.player;
    p.vx = 0; p.vy = 0; p.kx = 0; p.ky = 0;
    p.inv = Math.max(p.inv, 1.0); p.dashT = 0; p.dashCd = 0; p.hurtFlash = 0;
    p.x = clamp(p.x, FIELD.x + p.radius + 2, FIELD.x2 - p.radius - 2);
    p.y = clamp(p.y, FIELD.y + p.radius + 2, FIELD.y2 - p.radius - 2);

    // Inside a level, spin, angle and direction carry over EXACTLY between waves:
    // the weapon never stops, restarts or jumps on a new wave. Every new LEVEL
    // starts from a standstill, so start-of-level momentum boosts do real work.
    const w = this.weapon;
    w.dir = prevDir;
    w.lastDir = prevDir;
    w.justReversed = false;
    w.justTurned = false;
    w.hitFlash = 0;
    w.handleFlash = 0;
    this.spinDir = prevDir;
    if (this.offhand) {
      const o = this.offhand;
      o.dir = prevDir; o.lastDir = prevDir;
      o.justReversed = false; o.justTurned = false; o.hitFlash = 0; o.handleFlash = 0;
    }
    if (this.stage === 1) {
      w.spin = 0;
      w.omega = 0;
      w.stun = Math.max(w.stun || 0, 0.12);
      w.snapOmega(this.stats);
      if (this.offhand) {
        const o = this.offhand;
        o.spin = 0; o.omega = 0; o.stun = Math.max(o.stun || 0, 0.12); o.snapOmega(this.stats);
        o.angle = (w.angle || 0) + Math.PI;
      }
    }
    // Overwound Spring perk: start the level already spinning (capped at 60%).
    if ((this.stats.startSpin || 0) > 0) {
      for (const ww of [this.weapon, this.offhand]) {
        if (!ww) continue;
        ww.spin = clamp(Math.max(ww.spin, this.stats.startSpin), 0, 1);
        ww.snapOmega(this.stats);
      }
    }
    // Aegis Plate armor: start each wave with a Ward charge.
    p.wardCharges = Math.max(0, Math.floor(this.stats.startWard || 0));
    p.regenAcc = 0;
    p.healAcc = 0;
    // Pillars: every NEW LEVEL rebuilds the map from scratch. On every wave
    // (including the first wave of a level) 0-8 new pillars rise from a random
    // draw around pillarMean(). Pillars already standing stay until destroyed;
    // a destroyed pillar stays gone for the rest of the level.
    if (this.stage === 1) this.obstacles = [];
    const newPillars = this.pillarSpawnCount();
    if (newPillars > 0) this.spawnPillars(newPillars);
    this.resolvePlayerSolids();

    // Physical chests: one chest at most per wave, on the waves chosen when
    // the level started (see rollLevelChests). Disabled for now.
    if (CHESTS_ENABLED && (this.run.chestWaves || []).includes(this.stage)) this.spawnChest();

    const list = [];
    for (const [type, count] of Object.entries(wdef.enemies || {})) {
      for (let i = 0; i < count; i++) list.push(type);
    }
    this.queue = shuffle(list);
    // Larger late hordes arrive faster: up to 28 foes alive at once, with a
    // 0.24s floor on the spawn gap.
    const baseMax = Math.min(6 + Math.floor(n * 0.9), 28);
    this.maxAlive = wdef.bossDef ? baseMax + 1 : baseMax;
    this.spawnTimer = 0.6;
    this.spawnInterval = Math.max(0.24, 0.84 - n * 0.03);
    this.waveTimer = 0;
    this.waveStartT = WAVE_INTRO_TIME;
    // Bosses enter after the wave banner, so they are never hidden by it.
    this.snapshotWaveStart();
    this.saveRun(); // checkpoint at every wave start
  }

  /** Put a physical chest on the field, away from the hero and the pillars. */
  spawnChest() {
    const p = this.player;
    let x = FIELD.cx, y = FIELD.cy;
    for (let k = 0; k < 80; k++) {
      x = rand(FIELD.x + 70, FIELD.x2 - 70);
      y = rand(FIELD.y + 80, FIELD.y2 - 80);
      if (distXY(x, y, p.x, p.y) < 170) continue;
      if (this.obstacles.some((o) => distXY(x, y, o.x, o.y) < o.r + 46)) continue;
      break;
    }
    this.chests.push({ x, y, r: 22, age: 0, phase: rand(0, TAU), opened: false });
  }

  /**
   * Expected number of NEW pillars that rise on a wave at the current level.
   * Story: about 0.5 a wave per world number (World 1: 0.5, World 2: 1.0, ...
   * World 6: 3.0), rising a little with each level inside a world and dipping
   * slightly at the start of every new world. World 1, Level 1 never has pillars.
   * Endless: starts near 0.4 and grows +0.26 per Endless level, up to 7.6 (hit
   * around level 29), so 8 pillars in one wave only becomes a real possibility
   * late in Endless.
   */
  pillarMean() {
    const L = Math.max(1, this.level || 1);
    if (this.isEndless()) return Math.min(7.6, Math.max(0.1, 3.0 + 0.26 * ((L - STORY_LEVELS) - 1)));
    const w = worldForLevel(L).id;
    const li = Math.max(1, levelInWorld(L));
    if (w === 1 && li === 1) return 0;
    return Math.max(0.1, 0.5 * w + 0.35 * (li - 2));
  }

  /** Roll how many new pillars rise this wave: Poisson draw around pillarMean, 0..3. */
  pillarSpawnCount() {
    const mu = this.pillarMean();
    if (mu <= 0) return 0;
    const limit = Math.exp(-mu);
    let k = 0;
    let p = 1;
    do { k++; p *= Math.random(); } while (p > limit && k < 60);
    return clamp(k - 1, 0, 3);
  }

  /** Add up to `count` NEW pillars to the field. Pillars already standing stay. */
  spawnPillars(count) {
    const p = this.player;
    const lvl = this.waveToLevel(this.wave);
    // Boss waves keep the battlefield open: no new pillars rise on a boss wave.
    if (this.waveDef && this.waveDef.bossWave) return 0;
    count = Math.min(count || 0, 3); // at most 3 new pillars rise in one wave
    // Pillar HP grows gently: a few solid swings late, not a huge HP tax.
    // 153 HP at wave 1, about 900 HP at wave 52.
    const maxHp = Math.round((140 + 10 * this.wave) * (1 + 0.02 * lvl));
    const MAX_FIELD = 12; // safety cap on pillars standing at once
    let added = 0;
    let tries = 0;
    while (added < count && this.obstacles.length < MAX_FIELD && tries < 600) {
      tries++;
      const r = 28;
      const x = rand(FIELD.x + 78 + r, FIELD.x2 - 78 - r);
      const y = rand(FIELD.y + 64 + r, FIELD.y2 - 64 - r);
      if (distXY(x, y, p.x, p.y) < 150) continue;
      if (this.obstacles.some((o) => distXY(x, y, o.x, o.y) < 150)) continue;
      if (this.chests && this.chests.some((ch) => distXY(x, y, ch.x, ch.y) < 95)) continue;
      if (this.enemies && this.enemies.some((e) => !e.dead && distXY(x, y, e.x, e.y) < e.radius + r + 84)) continue;
      if (this.boss && !this.boss.dead && distXY(x, y, this.boss.x, this.boss.y) < this.boss.radius + r + 140) continue;
      const o = { x, y, r, seed: rand(0, 100), phase: this.obstacles.length * 1.7, hp: maxHp, maxHp, flash: 0, hurtT: 0, dead: false };
      this.obstacles.push(o);
      this.addRing(x, y, 64, '#aeb9dd', 0.35);
      added++;
    }
    return added;
  }

  nextWave() {
    if (this.state !== 'shop') return;
    this.startWave(this.wave + 1, { newLevel: true });
  }

  /* ------------------------------------------------------------------ */
  /* Spawning                                                            */
  /* ------------------------------------------------------------------ */

  findSpawnPoint(minFromPlayer, radius) {
    const p = this.player;
    for (let tries = 0; tries < 150; tries++) {
      const inset = radius + 26;
      const side = randInt(0, 3);
      let x, y;
      if (side === 0) { x = rand(FIELD.x + inset, FIELD.x2 - inset); y = FIELD.y + inset + rand(0, 30); }
      else if (side === 1) { x = rand(FIELD.x + inset, FIELD.x2 - inset); y = FIELD.y2 - inset - rand(0, 30); }
      else if (side === 2) { x = FIELD.x + inset + rand(0, 30); y = rand(FIELD.y + inset, FIELD.y2 - inset); }
      else { x = FIELD.x2 - inset - rand(0, 30); y = rand(FIELD.y + inset, FIELD.y2 - inset); }
      if (distXY(x, y, p.x, p.y) < minFromPlayer) continue;
      if (this.obstacles.some((o) => distXY(x, y, o.x, o.y) < o.r + radius + 16)) continue;
      if (this.enemies.some((e) => !e.dead && distXY(x, y, e.x, e.y) < e.radius + radius + 18)) continue;
      return { x, y };
    }
    // Fallback: far corner from the player.
    return {
      x: p.x < FIELD.cx ? FIELD.x2 - 70 : FIELD.x + 70,
      y: p.y < FIELD.cy ? FIELD.y2 - 70 : FIELD.y + 70,
    };
  }

  spawnEnemy(type, opts = {}) {
    const def = opts.def || ENEMIES[type];
    if (opts.boss || def.boss) {
      let x = FIELD.cx + rand(-120, 120);
      let y = FIELD.y + 96 + rand(0, 20);
      for (let k = 0; k < 20; k++) {
        if (!this.obstacles.some((o) => distXY(x, y, o.x, o.y) < o.r + def.radius + 28)) break;
        x = FIELD.cx + rand(-260, 260);
        y = FIELD.y + 96 + rand(0, 110);
      }
      return this.spawnEnemyAt(type, x, y, { ...opts, boss: true });
    }
    const pos = this.findSpawnPoint(205, def.radius);
    return this.spawnEnemyAt(type, pos.x, pos.y, opts);
  }

  spawnEnemyAt(type, x, y, opts = {}) {
    const def = opts.def || ENEMIES[type];
    const isBoss = !!(opts.boss || def.boss);
    const w = Math.max(0, this.wave - 1);
    // Enemies scale near-exponentially (see src/balance.js): regular health is
    // about x1.45 per story level (about x554 by level 18), damage about x6.2 by
    // the final wave. Endless keeps rising hard: +16% HP, +9.5% damage and +22%
    // boss HP per level, with speed up to +55% and armor up to 68%. Hordes also
    // grow each level in both story and Endless (see makeWaveDef).
    const over = this.isEndless() ? Math.max(0, (this.level || 1) - STORY_LEVELS) : 0;
    const sc = enemyScale(this.wave, isBoss, over);
    const hpScale = sc.hpScale, dmgScale = sc.dmgScale, speedMul = sc.speedMul, armor = sc.armor;
    // Regular foes use the wave curve; bosses use their designed total HP at this level.
    const hp = isBoss
      ? Math.max(1, Math.round(bossHpTargetForLevel(this.level) * (def.hpMul || 1)))
      : Math.max(1, Math.round(def.hp * hpScale));
    const spawnMax = isBoss ? 1.0 : (opts.summoned ? 0.55 : 0.72);
    const etype = def.sprite || type;
    const e = {
      id: ++this.seq, type: etype, def, x, y, radius: def.radius, hp, maxHp: hp, damage: def.damage * dmgScale, dmgScale,
      spawnT: spawnMax, spawnMax, state: 'spawn', stateT: 0, t: 0, cd: rand(0.35, 0.9), handleCd: 0,
      hitMainT: 0, hitMain2T: 0, hitOffT: 0, hitOff2T: 0, shellCd: 0,
      flash: 0, aim: 0, attackKind: null, windupTime: 0, recoverTime: 0,
      anim: rand(0, 10), bob: rand(0, TAU), strafe: Math.random() < 0.5 ? -1 : 1,
      kx: 0, ky: 0, vx: 0, vy: 0, slashT: 0, enraged: false, solid: !!def.solid, boss: isBoss, dead: false,
      lungeX: 0, lungeY: 0, lungeHit: false, lungeSpeed: def.lungeSpeed || 0,
      chargeCd: def.chargeCooldown ? rand(1.6, 2.8) : 0, chargeX: 0, chargeY: 0, chargeHit: false,
      chargeSpeed: def.chargeSpeed || 0, chargeTime: def.chargeTime || 0, chargeDamage: (def.chargeDamage || 0) * dmgScale,
      hitTilt: 0, hitTiltAng: 0,
      throwCd: def.throwCooldown ? rand(1.8, 2.8) : 0, throwCount: (def.throwBase || 1), throwSpread: def.throwSpread || 0.26,
      novaCd: def.novaCooldown ? rand(1.2, 2.2) : 0,
      ringCd: def.ringCooldown ? 1.8 : 0, tpCd: def.teleportCooldown ? 4.5 : 0, summonCd: def.summon ? rand(2.2, 3.2) : (def.summonCooldown ? 5.5 : 0), spawnGreen: false,
      ringOffset: rand(0, TAU), summoned: !!opts.summoned, castGlow: 0, stun: 0, speed: def.speed, speedMul, armor,
      shieldSide: 0, shieldTurn: 0, shieldPulse: 0,
      armorBroken: false, armorStage: 0, armorFlash: 0, armorHp: 0, armorMax: 0, slowT: 0, slowMult: 1,
      burnT: 0, burnDps: 0, burnTick: 0, hiltCd: 0, reinforced: false,
    };
    // First meeting with a foe type (or a boss): explain its one special move
    // once per run, before the player has to react to it.
    if (!isBoss && !opts.summoned && def.alert) {
      this.setNotice(def.alert, 2.2, 'info', `enemy:${type}`, true);
    }
    if (isBoss && def.moveBlurb) {
      this.setNotice(`${def.name}: ${def.moveBlurb}`, 2.2, 'info', `boss:${def.id || def.name}`, true);
    }
    // Reinforced variant: only light foes that can normally be interrupted, and
    // never bosses, raised minions or summons. A Reinforced foe glows steel-blue
    // and finishes its attacks no matter how often it is hit.
    if (!isBoss && !opts.summoned && def.interruptible) {
      const chance = this.reinforceChance();
      if (chance > 0 && Math.random() < chance) e.reinforced = true;
    }
    if (def.shield) {
      // Alternate the starting shield side so every pair needs both spins.
      const existing = this.enemies.filter((x) => !x.dead && x.def.shield).length;
      e.shieldSide = opts.shieldSide || (existing % 2 === 0 ? 1 : -1);
      e.shieldTurn = 0.25;
    }
    // Rune Golem super armor: a damage pool, not a hit count. It follows the
    // enemy health curve, so strong hits still break it open in fewer swings.
    if (def.armored) {
      const base = def.superArmor || 42;
      e.armorMax = Math.round(base * hpScale);
      e.armorHp = e.armorMax;
    }
    this.enemies.push(e);
    if (isBoss) {
      this.boss = e;
      this.shake = Math.max(this.shake, 7);
    }
    return e;
  }

  /* ------------------------------------------------------------------ */
  /* Attract mode (title screen)                                         */
  /* ------------------------------------------------------------------ */

  updateAttract(dt) {
    this.time += dt;
    this.demoT += dt;
    this.player.x = 902 + Math.sin(this.demoT * 0.7) * 7;
    this.player.y = 386 + Math.cos(this.demoT * 0.9) * 5;
    this.player.walkT += dt * 4;
    this.weapon.update(dt, 1, this.stats, { player: this.player, demo: true });
    this.demoSparkT -= dt;
    if (this.demoSparkT <= 0 && this.weapon.headSpeed > 420) {
      this.demoSparkT = 0.05;
      this.addBurst(this.weapon.head.x, this.weapon.head.y, 1, {
        color: '#ffd166', speed: 70, size: 3, life: 0.45, glow: true, drag: 2,
      });
    }
    this.updateFx(dt);
  }

  /* ------------------------------------------------------------------ */
  /* Main per-frame logic                                                */
  /* ------------------------------------------------------------------ */

  frame(dt, input = {}) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - 58 * dt);
    this.flash = Math.max(0, this.flash - 2.2 * dt);
    if (this.state === 'title') {
      this.updateAttract(dt);
      return;
    }
    if (this.state === 'levelclear') {
      // Level-complete summary: it waits for the player to press CONTINUE.
      // There is no auto-advance, so the bonus can be read in peace.
      this.updateFx(dt);
      return;
    }
    if (this.state === 'playing' || this.state === 'clearing') {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        this.updateFx(dt * 0.3);
        return;
      }
      this.update(dt, input);
    }
  }

  update(dt, input) {
    const p = this.player;
    const stats = this.stats;
    this.updateBoosts(dt);

    p.inv = Math.max(0, p.inv - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.lifestealCd = Math.max(0, (p.lifestealCd || 0) - dt);
    this.revBurstCd = Math.max(0, this.revBurstCd - dt);
    this.novaCd = Math.max(0, this.novaCd - dt);
    this.weaponBooms.quake = Math.max(0, this.weaponBooms.quake - dt);
    this.weaponBooms.wave = Math.max(0, this.weaponBooms.wave - dt);
    // Troll Blood perk: slow regeneration while fighting.
    if (this.state === 'playing' && (stats.regen || 0) > 0 && p.hp > 0 && p.hp < stats.maxHp) {
      p.regenAcc = (p.regenAcc || 0) + stats.regen * dt;
      if (p.regenAcc >= 1) {
        const amt = Math.floor(p.regenAcc);
        p.regenAcc -= amt;
        this.healPlayer(amt * stats.healMult, false);
      }
    }
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    if (p.buffs.frenzy > 0) p.buffs.frenzy = Math.max(0, p.buffs.frenzy - dt);
    if (p.buffs.aegis > 0) p.buffs.aegis = Math.max(0, p.buffs.aegis - dt);
    this.run.time += dt;
    // Per-level clock for the speed coin bonus (runs in play and the clear pause).
    if (this.state === 'playing' || this.state === 'clearing') this.run.levelTime = (this.run.levelTime || 0) + dt;

    let mx = input.moveX || 0;
    let my = input.moveY || 0;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    this._mx = mx;
    this._my = my;
    if (mx || my) {
      p.faceX = mx; p.faceY = my; p.lastMoveX = mx; p.lastMoveY = my;
    }

    if (input.dash) this.requestDash();

    if (p.dashT > 0) {
      p.dashT = Math.max(0, p.dashT - dt);
      // Dash physics: a sharp burst that eases toward the end, leaving a short
      // momentum slide when the dash finishes.
      const dk = clamp(1 - p.dashT / Math.max(0.01, p.dashDur || 0.19), 0, 1);
      const dsp = 900 - 420 * dk * dk;
      p.x += p.dashX * dsp * dt;
      p.y += p.dashY * dsp * dt;
      p.vx = p.dashX * dsp;
      p.vy = p.dashY * dsp;
      p.walkT += dt * 2;
      p.moveK = damp(p.moveK || 0, 1.7, 18, dt);
      p.dashFxT = (p.dashFxT || 0) - dt;
      if (p.dashFxT <= 0) {
        p.dashFxT = 0.022;
        this.dashes.push({ x: p.x, y: p.y, faceX: p.dashX, faceY: p.dashY, vx: p.dashX * dsp, vy: p.dashY * dsp, life: 0.26, maxLife: 0.26 });
        if (this.dashes.length > 24) this.dashes.shift();
        // Wind streaks fly off the back of the dash.
        this.addBurst(p.x - p.dashX * 10, p.y - p.dashY * 10, 2, {
          color: '#9ff3ff', speed: 190, size: 3.2, life: 0.22, drag: 4, glow: true, spark: true,
          dirX: -p.dashX, dirY: -p.dashY, spread: 0.55,
        });
      }
      if ((this.run.spells.bladestep || 0) > 0) this.dashCut();
      if (p.dashT <= 0) this.finishDash();
    } else {
      const sp = 225 * stats.moveMult * (p.temp ? p.temp.move : 1);
      const moving = Math.abs(mx) + Math.abs(my) > 0.001;
      // Quick acceleration, a little more grip when stopping: snappy but weighty.
      p.vx = damp(p.vx, mx * sp, moving ? 14 : 22, dt);
      p.vy = damp(p.vy, my * sp, moving ? 14 : 22, dt);
      p.x += (p.vx + p.kx) * dt;
      p.y += (p.vy + p.ky) * dt;
      if (moving) {
        p.walkT += dt * (8.5 + 2.0 * Math.min(1.4, stats.moveMult || 1));
        p.stepT = (p.stepT || 0) + dt * (0.9 + 0.15 * ((p.temp && p.temp.move) || 1));
        if (p.stepT >= 0.27) {
          p.stepT -= 0.27;
          p.stepSide = -(p.stepSide || 1);
          const px = -my, py = mx; // perpendicular to movement
          this.addBurst(p.x - mx * 8 + px * p.stepSide * 7, p.y + 14 - my * 4 + py * p.stepSide * 4, 2, {
            color: '#b8c4e6', speed: 42, size: 3.0, life: 0.34, drag: 4.5, gravity: -18,
          });
          this.audio.step(p.stepSide > 0);
        }
      } else {
        p.stepT = Math.min(p.stepT || 0, 0.12);
      }
      p.moveK = damp(p.moveK || 0, clamp(Math.hypot(p.vx, p.vy) / 225, 0, 1.25), 10, dt);
    }
    p.kx = damp(p.kx, 0, 8, dt);
    p.ky = damp(p.ky, 0, 8, dt);
    p.x = clamp(p.x, FIELD.x + p.radius + 2, FIELD.x2 - p.radius - 2);
    p.y = clamp(p.y, FIELD.y + p.radius + 2, FIELD.y2 - p.radius - 2);
    this.resolvePlayerSolids();

    // Auto-spin: when no spin input is held, the weapon keeps spinning in the
    // last direction. Pressing the other spin flips spinDir and reverses.
    const heldDir = input.swingDir || 0;
    if (heldDir) this.spinDir = heldDir > 0 ? 1 : -1;
    const swingDir = heldDir || (this.autoSpin ? this.spinDir : 0);
    this.weapon.update(dt, swingDir, stats, {
      player: p, frenzy: p.buffs.frenzy > 0,
      omegaMult: p.temp ? p.temp.omega : 1, spinRateMult: p.temp ? p.temp.spinRate : 1,
    });
    if (this.weapon.justReversed) {
      this.weapon.justReversed = false;
      if (this.tutorial) this.tutorial.reversalSeen = true;
      this.addText(p.x, p.y - 50, 'REVERSAL!', '#ffd166', { size: 19, life: 0.65, outline: '#3a2600', pop: true });
      this.setNotice(`REVERSAL! +${Math.round((stats.reversalBonus ?? 0.25) * 100)}% damage for ${fmtNum(stats.reversalWindow ?? 0.5)}s, and you keep ${Math.round((stats.reversalKeep ?? 0.8) * 100)}% of your momentum.`, 1.8, 'reversal', 'reversal', true);
      this.addBurst(p.x, p.y, 7, { color: '#ffd166', speed: 170, size: 3.2, life: 0.28, glow: true });
      this.audio.swing();
      if ((stats.revBurst || 0) > 0 && this.revBurstCd <= 0) this.reversalBurst();
    }
    if (this.weapon.justRecovered) {
      this.addText(p.x, p.y - 52, 'REVERSAL!', '#8ff5ff', { size: 21, life: 0.75, outline: '#08283a', pop: true });
      this.addBurst(p.x, p.y, 12, { color: '#8ff5ff', speed: 210, size: 3.6, life: 0.35, glow: true });
      this.audio.parry();
    }
    // Wrist Snap / Swivel Hook: a direction change gives a short burst of momentum build.
    if (this.weapon.justTurned && (stats.reverseRush || 0) > 0) {
      this.addBoost('turn', { spinRate: stats.reverseRush }, 1.5);
    }
    // Twin Wield: the off-hand weapon spins on its own and follows the same input.
    if (this.offhand) {
      this.offhand.update(dt, swingDir, stats, {
        player: p, frenzy: p.buffs.frenzy > 0,
        omegaMult: p.temp ? p.temp.omega : 1, spinRateMult: p.temp ? p.temp.spinRate : 1,
      });
    }

    if (this.state === 'playing') {
      this.updateMinis(dt);
      this.updateChests(dt);
      if (this.state === 'playing') this.updateWave(dt);
      if (this.state === 'playing') {
        this.updateEnemies(dt);
        if (this.state === 'playing') {
          this.weaponSolidChecks();
          if (this.offhand && this.state === 'playing') this.weaponSolidChecks(this.offhand);
          if (this.state === 'playing') this.weaponEnemyHits();
          if (this.offhand && this.state === 'playing') this.weaponEnemyHits(this.offhand);
          if (this.state === 'playing') {
            this.weaponHiltHits();
            if (this.offhand && this.state === 'playing') this.weaponHiltHits(this.offhand);
            this.weaponHandleHits();
            this.updateSpells(dt);
            this.updateStrikes(dt);
            if (this.state === 'playing') {
              this.updateFriendlyProjectiles(dt);
              if (this.state === 'playing') this.updateProjectiles(dt);
            }
            if (this.state === 'playing') this.updatePickups(dt);
          }
        }
      }
    } else if (this.state === 'clearing') {
      // The weapon is already updated above for both playing and clearing, so
      // it keeps circling at normal speed through the clear pause. Do NOT
      // update it again here: a second update doubles its speed.
      this.updatePickups(dt);
      this.clearT -= dt;
      if (this.clearT <= 0) this.afterClear();
    }
    this.updateFx(dt);
  }

  /** Mini weapons: small companions that orbit the hero and hit on their own.
   *  Whirl Blades cover the short range (inner ring), Comet Orbs the long range
   *  (outer ring). Both hit softer than the real weapon. */
  updateMinis(dt) {
    const s = this.stats || {};
    const innerN = Math.max(0, Math.round(s.miniInner || 0));
    const outerN = Math.max(0, Math.round(s.miniOuter || 0));
    const p = this.player;
    this.miniAngleIn = (this.miniAngleIn + dt * 3.1) % TAU;
    this.miniAngleOut = (this.miniAngleOut + dt * 1.75) % TAU;
    const minis = this.minis || (this.minis = []);
    const total = innerN + outerN;
    if (!total) {
      if (minis.length) minis.length = 0;
      return;
    }
    // Update the mini objects in place: no new arrays, spreads or finds per frame.
    let k = 0;
    for (let i = 0; i < innerN; i++, k++) {
      let m = minis[k];
      if (!m || m.kind !== 'inner' || m.idx !== i) {
        m = { kind: 'inner', idx: i, n: innerN, radius: 64, r: 13, ang: 0, dmgPct: 0, cdMax: 0.42, x: 0, y: 0, cd: 0 };
        minis[k] = m;
      }
      m.n = innerN; m.radius = 64; m.r = 13; m.cdMax = 0.42;
      m.ang = this.miniAngleIn + (i * TAU) / innerN;
      m.dmgPct = s.miniInnerDmg || 0;
      m.x = p.x + Math.cos(m.ang) * m.radius;
      m.y = p.y + Math.sin(m.ang) * m.radius;
      if (m.cd > 0) m.cd = Math.max(0, m.cd - dt);
    }
    for (let i = 0; i < outerN; i++, k++) {
      let m = minis[k];
      if (!m || m.kind !== 'outer' || m.idx !== i) {
        m = { kind: 'outer', idx: i, n: outerN, radius: 170, r: 14, ang: 0, dmgPct: 0, cdMax: 0.6, x: 0, y: 0, cd: 0 };
        minis[k] = m;
      }
      m.n = outerN; m.radius = 170; m.r = 14; m.cdMax = 0.6;
      m.ang = this.miniAngleOut + (i * TAU) / outerN + 0.6;
      m.dmgPct = s.miniOuterDmg || 0;
      m.x = p.x + Math.cos(m.ang) * m.radius;
      m.y = p.y + Math.sin(m.ang) * m.radius;
      if (m.cd > 0) m.cd = Math.max(0, m.cd - dt);
    }
    if (minis.length > k) minis.length = k;
    // Each mini has its own short cooldown, so it cannot shred one foe instantly.
    for (let mi = 0; mi < minis.length; mi++) {
      const mn = minis[mi];
      if (mn.cd > 0) continue;
      for (let ei = 0; ei < this.enemies.length; ei++) {
        const e = this.enemies[ei];
        if (e.dead || e.state === 'spawn') continue;
        if (e.solid && !e.armorBroken) continue;
        if (distXY(mn.x, mn.y, e.x, e.y) > mn.r + e.radius * 0.9) continue;
        if (Math.max(e.hitMainT || 0, e.hitMain2T || 0, e.hitOffT || 0, e.hitOff2T || 0) > 0.2) continue; // the big weapon just hit it: no double hit
        const dmg = this.weaponDamage(mn.dmgPct / 100);
        const nx = e.x - p.x, ny = e.y - p.y, nl = Math.hypot(nx, ny) || 1;
        this.damageEnemy(e, dmg, mn.x, mn.y, nx / nl, ny / nl, 90, { quietAudio: true });
        mn.cd = mn.cdMax;
        this.addBurst(mn.x, mn.y, 4, { color: mn.kind === 'inner' ? '#bfe9ff' : '#ffcf8a', speed: 150, size: 2.6, life: 0.22, glow: true });
        break;
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /** Physical chests: they pull toward the hero a little, and open when touched. */
  updateChests(dt) {
    if (!this.chests || !this.chests.length) return;
    const p = this.player, magnet = this.stats.magnet || 0;
    for (const ch of this.chests.slice()) {
      ch.age += dt;
      const dx = p.x - ch.x, dy = p.y - ch.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 70 + magnet * 0.45) {
        ch.x += (dx / d) * 150 * dt;
        ch.y += (dy / d) * 150 * dt;
      }
      if (d < p.radius + ch.r + 12) {
        this.chests = this.chests.filter((c) => c !== ch);
        this.openChest('field');
        return;
      }
    }
  }

  resolvePlayerSolids() {
    const p = this.player;
    for (const o of this.obstacles) {
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const min = o.r + p.radius;
      if (d < min) {
        p.x = o.x + (dx / d) * min;
        p.y = o.y + (dy / d) * min;
      }
    }
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn' || !e.solid) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const min = e.radius + p.radius;
      if (d < min) {
        p.x = e.x + (dx / d) * min;
        p.y = e.y + (dy / d) * min;
      }
    }
    p.x = clamp(p.x, FIELD.x + p.radius + 2, FIELD.x2 - p.radius - 2);
    p.y = clamp(p.y, FIELD.y + p.radius + 2, FIELD.y2 - p.radius - 2);
  }

  requestDash() {
    if (this.state !== 'playing' && this.state !== 'clearing') return;
    const p = this.player;
    if (p.dashCd > 0 || p.dashT > 0) return;
    let dx = this._mx;
    let dy = this._my;
    if (!dx && !dy) { dx = p.faceX; dy = p.faceY; }
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    this.dashHit.clear();
    p.dashDur = 0.19;
    p.dashT = p.dashDur;
    p.dashFxT = 0;
    p.dashX = dx; p.dashY = dy;
    // Cooldown never drops below 0.46s, which always stays longer than the dash
    // dodge window (about 0.38s): no perma-invulnerability by mashing dash.
    p.dashCd = Math.max(0.46, 1.15 * (this.stats.dashCdMult ?? 1));
    p.inv = Math.max(p.inv, 0.38);
    p.faceX = dx; p.faceY = dy; p.lastMoveX = dx; p.lastMoveY = dy;
    p.moveK = Math.max(p.moveK || 0, 1.5);
    // Duelist's Glove: the next hit after a dash always crits. Windchaser: rush of swing speed.
    if ((this.stats.dashCrit || 0) > 0) p.dashCritReady = true;
    if ((this.stats.dashBoost || 0) > 0) this.addBoost('dash', { omega: this.stats.dashBoost }, 2.5);
    this.dashes.push({ x: p.x, y: p.y, faceX: dx, faceY: dy, vx: dx * 760, vy: dy * 760, life: 0.28, maxLife: 0.28 });
    this.addRing(p.x, p.y, 52, '#8ff5ff', 0.22);
    this.addBurst(p.x, p.y, 12, { color: '#8ff5ff', speed: 270, size: 4, life: 0.32, drag: 3.5, glow: true, dirX: -dx, dirY: -dy, spread: 1.0 });
    this.addBurst(p.x, p.y, 5, { color: '#d6ecff', speed: 70, size: 4, life: 0.38, drag: 4 });
    this.shake = Math.max(this.shake, 1.5);
    this.audio.dash();
  }

  /** Dash landing: a small burst of dust and a wind ring as the burst ends. */
  finishDash() {
    const p = this.player;
    if (!p) return;
    p.dashT = 0;
    p.dashFxT = 0;
    this.addRing(p.x, p.y, 44, '#8ff5ff', 0.2);
    this.addBurst(p.x, p.y, 7, { color: '#9ff3ff', speed: 150, size: 3.4, life: 0.28, drag: 3.5, glow: true, dirX: -p.dashX, dirY: -p.dashY, spread: 1.15 });
    this.addBurst(p.x - p.dashX * 8, p.y + 12, 3, { color: '#b8c4e6', speed: 55, size: 3.2, life: 0.34, drag: 4.5, gravity: -15 });
    this.audio.dashEnd();
  }

  setNotice(text, time = 1.6, tone = 'info', id = '', onceOnly = false) {
    if (onceOnly) {
      if (this.noticeOnce.has(id)) return;
      this.noticeOnce.add(id);
    }
    this.notice = { text, t: time, maxT: time, tone, id, onceOnly };
  }

  /* ------------------------------------------------------------------ */
  /* Live-play boosts (combo, coins, dashes, parries)                    */
  /* ------------------------------------------------------------------ */

  /** One timed boost, with optional stacking. Same id refreshes and adds a stack. */
  addBoost(id, vals, t, maxStacks = 0) {
    const p = this.player;
    if (!p) return;
    const b = p.boosts[id] || (p.boosts[id] = { id, t: 0, stacks: 0, dmg: 0, omega: 0, spinRate: 0, move: 0, crit: 0, maxStacks: 0 });
    b.dmg = vals.dmg || 0; b.omega = vals.omega || 0; b.spinRate = vals.spinRate || 0; b.move = vals.move || 0; b.crit = vals.crit || 0;
    b.maxStacks = maxStacks;
    b.stacks = maxStacks > 0 && b.t > 0 ? Math.min(maxStacks, (b.stacks || 1) + 1) : 1;
    b.t = Math.max(b.t, t);
  }

  /** Recompute temporary multipliers from combo and active boosts. */
  updateBoosts(dt) {
    const p = this.player, s = this.stats;
    if (!p) return;
    if (p.comboT > 0) {
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.combo = 0;
    }
    if (p.goldRushT > 0) {
      p.goldRushT = Math.max(0, p.goldRushT - dt);
      if (p.goldRushT <= 0) p.goldRushN = 0;
    }
    let dmg = 1, omega = 1, spinRate = 1, move = 1, crit = 0;
    // A kill combo gives +2.5% weapon damage per kill after the first (up to +20%).
    dmg += Math.min(0.2, Math.max(0, (p.combo || 0) - 1) * 0.025);
    // Reversal backswing bonus: a timed boost while reversalT runs (see Weapon.damageMult).
    if (this.weapon && this.weapon.reversalT > 0) dmg += (s.reversalBonus ?? 0.25);
    const boosts = p.boosts;
    if (boosts) {
      for (const id in boosts) {
        const b = boosts[id];
        b.t -= dt;
        if (b.t <= 0) { delete boosts[id]; continue; }
        const st = b.stacks || 1;
        dmg += (b.dmg || 0) * st;
        omega += (b.omega || 0) * st;
        spinRate += (b.spinRate || 0) * st;
        move += (b.move || 0) * st;
        crit += (b.crit || 0) * st;
      }
    }
    // Gold Rush: +3% damage per coin for 3s, up to +30% (both scale with the perk's stack/rarity value).
    if ((s.goldRush || 0) > 0 && (p.goldRushN || 0) > 0) dmg += Math.min(0.3 * s.goldRush, p.goldRushN * 0.03 * s.goldRush);
    // Reuse the temp object: a new one every frame was pure garbage.
    const temp = p.temp || (p.temp = { dmg: 1, omega: 1, spinRate: 1, move: 1, crit: 0 });
    temp.dmg = dmg; temp.omega = omega; temp.spinRate = spinRate; temp.move = move; temp.crit = crit;
  }

  /** Temporary weapon-damage multiplier (combo, Gold Rush, Battle Rhythm, etc.). */
  tempDmg() {
    return (this.player && this.player.temp && this.player.temp.dmg) || 1;
  }

  /* ------------------------------------------------------------------ */
  /* Wave flow                                                           */
  /* ------------------------------------------------------------------ */

  updateWave(dt) {
    if (this.tutorial) { this.updateTutorial(dt); return; }
    this.waveTimer += dt;
    if (this.waveStartT > 0) {
      // No foe or boss can enter while the wave banner is up.
      this.waveStartT = Math.max(0, this.waveStartT - dt);
      return;
    }
    if (this.pendingBoss) {
      const bossDef = this.pendingBoss;
      this.pendingBoss = null;
      const boss = this.spawnEnemy('boss', { boss: true, def: bossDef });
      this.audio.telegraph(true);
      this.addRing(boss.x, boss.y, 190, '#ff5d73', 0.9);
    }
    if (this.queue.length > 0 && this.enemies.length < this.maxAlive) {
      // Late waves and Endless can have 22 foes alive. Cap the portals themselves
      // at 6: the same foes still arrive, spread over a slightly longer time, so
      // the busiest moment costs less to draw and update.
      let portals = 0;
      for (const e of this.enemies) if (e.state === 'spawn') portals++;
      if (portals < MAX_SPAWN_PORTALS) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const type = this.queue.shift();
          this.spawnEnemy(type);
          this.spawnTimer = this.spawnInterval * rand(0.8, 1.25);
        }
      }
    } else if (this.spawnTimer > 0.25) {
      this.spawnTimer = 0.25;
    }
    if (this.queue.length === 0 && this.enemies.length === 0 && !this.pendingBoss) this.beginClear();
  }

  beginClear() {
    this.state = 'clearing';
    this.clearT = 1.05;
    // Field Rations perk: heal after every cleared wave.
    if ((this.stats.waveHeal || 0) > 0 && this.player.hp < this.stats.maxHp) {
      const healed = this.healPlayer(this.stats.waveHeal * this.stats.healMult, false);
      if (healed > 0) this.addText(this.player.x, this.player.y - 46, `+${healed} HP`, '#8dff9b', { size: 18, life: 1.0, outline: '#0c2a10' });
    }
    // The shop and the big rewards wait for the LAST wave of the level.
    this.levelDone = this.stage >= this.wavesPerLevel();
    if (this.levelDone) {
      // No gold bonus for clearing a level or a wave: gold comes from kills and pillars only.
      this.lastShopBonus = 0;
      // Interest: 20% of the gold you hold (1 gold per 5 gold), up to the cap (25 coins by default).
      const cap = Math.max(0, Math.round(this.stats.interestCap ?? INTEREST_CAP));
      this.lastInterest = Math.min(cap, Math.floor(this.run.coins * 0.2));
      // Speed bonus: coins for a fast level clear. Clear under par for coins;
      // very fast clears get the full bonus, average or slower clears get none.
      this.lastLevelPar = this.levelParTime(this.level);
      this.lastLevelTime = Math.max(0, this.run.levelTime || 0);
      this.lastSpeedBonus = this.speedBonusFor(this.lastLevelTime, this.lastLevelPar, this.level);
      this.run.coins += this.lastInterest + this.lastSpeedBonus;
      this.run.score += 100 + this.wave * 25 + this.lastInterest * 5 + this.lastSpeedBonus * 4;
      // A short rest after every level restores 20% of max HP (healing bonuses apply).
      if (this.player.hp < this.stats.maxHp) {
        const healed = this.healPlayer(this.stats.maxHp * 0.2 * (this.stats.healMult || 1), false);
        if (healed > 0) this.addText(this.player.x, this.player.y - 46, `+${healed} HP`, '#8dff9b', { size: 20, life: 1.2, outline: '#0c2a10' });
      }
      this.addText(this.player.x, this.player.y - 50, `LEVEL ${this.level} CLEAR!`, '#ffd166', { size: 25, life: 1.6, vy: -26 });
      if (this.lastInterest > 0) {
        this.addText(this.player.x, this.player.y - 82, `+${this.lastInterest} INTEREST`, '#9dffb0', { size: 18, life: 1.5, vy: -22 });
      }
      if (this.lastSpeedBonus > 0) {
        this.addText(this.player.x, this.player.y - 112, `+${this.lastSpeedBonus} SPEED BONUS`, '#8ff5ff', { size: 18, life: 1.5, vy: -22 });
      }
      this.addRing(this.player.x, this.player.y, 340, '#ffd166', 0.85);
    } else {
      this.lastShopBonus = 0;
      this.lastInterest = 0;
      this.lastSpeedBonus = 0;
      this.run.score += 40 + this.wave * 8;
      this.addText(this.player.x, this.player.y - 50, `WAVE ${this.stage}/${this.wavesPerLevel()} CLEAR!`, '#ffd166', { size: 24, life: 1.3, vy: -26 });
      this.addRing(this.player.x, this.player.y, 220, '#8ff5ff', 0.6);
    }
    this.addBurst(this.player.x, this.player.y, 24, { color: '#ffd166', speed: 280, size: 4.2, life: 0.8, glow: true, drag: 2.4 });
    this.destroyAllProjectiles(false);
    for (const pk of this.pickups.slice()) this.collectPickup(pk, true);
    this.pickups = [];
    // Unopened chests are auto-collected at wave clear and open after the pause.
    if (this.chests && this.chests.length) {
      const ctx = this.stage >= this.wavesPerLevel() ? 'level' : 'wave';
      for (const ch of this.chests) {
        this.chestQueue.push(ctx);
        this.addText(ch.x, ch.y - 14, 'CHEST COLLECTED!', '#ffd166', { size: 15, life: 0.9, vy: -26 });
      }
      this.chests = [];
    }
    this.audio.waveClear();
    this.shake = Math.max(this.shake, 5);
  }

  /** After the short clear pause: open any auto-collected chests, then next wave
   *  (hero stays in place, spin keeps going) or the level-complete animation. */
  afterClear() {
    if (this.chestQueue && this.chestQueue.length) {
      this.openChest(this.chestQueue.shift());
      return;
    }
    if (this.stage < this.wavesPerLevel()) {
      this.startWave(this.wave + 1);
      return;
    }
    // Beating the final boss of the story wins the game: no shop, straight to the victory screen.
    if (this.run.finalBossDown) { this.victory(); return; }
    this.startLevelClear();
  }

  /** Level-complete animation: shows the completion bonus, then opens the reward pick. */
  startLevelClear() {
    this.state = 'levelclear';
    this.levelDone = true;
    // Only the coin bonus is shown on the level-end panel; score still counts for ranking.
    this.levelClearBonus = {
      level: this.level, gold: this.lastShopBonus || 0, interest: this.lastInterest || 0, kills: this.run.kills,
      speedBonus: this.lastSpeedBonus || 0, levelTime: this.lastLevelTime || 0, parTime: this.lastLevelPar || 0,
    };
    this.destroyAllProjectiles(false);
    this.addRing(this.player.x, this.player.y, 420, '#ffd166', 1.0);
    this.addRing(this.player.x, this.player.y, 260, '#8ff5ff', 0.7);
    this.addBurst(this.player.x, this.player.y, 30, { color: '#ffd166', speed: 320, size: 4.6, life: 0.9, glow: true, drag: 2.2 });
    this.audio.levelup();
    this.saveRun();
  }

  /**
   * True when the level just cleared was the last level of a story world.
   * World rewards (high-rarity perk picks) are only offered then; other levels
   * go straight to the shop. Endless has no worlds, and the final world ends
   * in the victory screen instead of a shop.
   */
  worldCleared() {
    if (!this.run || this.run.endless) return false;
    const lvl = this.level || 1;
    return levelInWorld(lvl) >= WORLD_LEVELS && worldForLevel(lvl).final !== true;
  }

  /** Leave the level-complete summary: a cleared world opens the perk reward,
   *  any other level opens the shop. Only CONTINUE (or its key) calls this. */
  continueLevelClear() {
    if (this.state !== 'levelclear') return false;
    if (this.worldCleared()) this.openReward();
    else this.openShop();
    return true;
  }

  /** World-complete reward: three high-rarity perk choices, pick one. */
  openReward() {
    if (this.state !== 'levelclear' && this.state !== 'reward') return;
    this.state = 'reward';
    this.rewardChoices = this.rollRewardChoices();
    this.audio.unlock();
    this.saveRun();
  }

  /** World reward roll: rarer tiers are about 10× as likely, and Legendary rises with the world (see rollHighRarity). */
  rollRewardChoices() {
    const wlvl = this.run.weaponLevel || 1;
    const luck = this.luckValue() + 0.15;
    this.run.rewardRolls = (this.run.rewardRolls || 0) + 1;
    const rng = mulberry32((this.run.seed ^ Math.imul(this.level * 7919 + 13, 2654435761) ^ Math.imul(this.run.rewardRolls, 40503)) >>> 0);
    const pool = PERKS.filter((p) => !p.mythic && reqOk(p.req, this.run.weapon, wlvl) && this.perkCanStack(p.id));
    const picks = shuffleWith(rng, pool).slice(0, Math.min(3, pool.length));
    const out = picks.map((p) => {
      const rarity = floorRarity(rollHighRarity(rng, luck, worldForLevel(this.level || 1).id), p.minRarity);
      const eff = RARITY_BY_ID[rarity].eff;
      return { kind: 'perk', id: p.id, name: p.name, icon: p.icon, desc: scaledDesc(p.desc, eff), color: p.color, rarity, eff, cost: p.cost };
    });
    // Rare Mythic reward: one of the three picks becomes a Mythic perk.
    if (out.length && rng() < this.mythicChance(luck) * 1.5) {
      const mo = this.rollMythicOffer(rng, { kinds: ['perk'], section: 'reward' });
      if (mo) out[out.length - 1] = { ...mo, cost: 0 };
    }
    return out;
  }

  /** Add one perk stack and apply its effect scaled by rarity. */
  applyPerk(id, eff = 1) {
    const p = PERK_BY_ID[id];
    const perks = (this.run.perks = this.run.perks || {});
    perks[id] = (perks[id] || 0) + 1;
    if (p && p.apply) p.apply(this.stats, this, eff);
    this.normalizeHealth();
    if (this.syncOffhand) this.syncOffhand();
    return p;
  }

  /** Pick one of the three level rewards. Then the end-of-level chest opens. */
  chooseReward(index) {
    if (this.state !== 'reward' || !this.rewardChoices) return false;
    const o = this.rewardChoices[index];
    if (!o) return false;
    this.applyPerk(o.id, o.eff || 1);
    this.rewardMsg = `Chose ${o.name} (owned ×${this.run.perks[o.id]}).`;
    this.rewardChoices = null;
    this.openShop();
    return true;
  }

  /** Coin income taper: kills and skip payouts pay full value through level 6,
   *  then fall about 5% a level (floor 55%) while shop prices keep rising. This
   *  keeps levels 7+ from buying the whole shelf every visit. */
  coinTaper() {
    const lvl = Math.max(1, this.level || 1);
    return lvl <= 6 ? 1 : Math.max(0.55, Math.pow(0.95, lvl - 6));
  }

  /** Gold when skipping the perk pick: about one third of the offered perks' value. */
  rewardSkipGold(choices = this.rewardChoices) {
    const list = Array.isArray(choices) && choices.length ? choices : null;
    const v = list ? list.reduce((sum, o) => sum + this.offerValue(o), 0) / list.length : 40;
    return goldFloor((v / 3) * (this.stats.coinMult || 1) * GOLD_SCALE);
  }

  /** Gold when skipping a chest: about one third of the offered item's value. */
  chestSkipGold(offer = this.chestOffer) {
    return goldFloor((this.offerValue(offer) / 3) * (this.stats.coinMult || 1) * GOLD_SCALE);
  }

  /** Skip the perk pick and take gold instead. */
  skipReward() {
    if (this.state !== 'reward' || !this.rewardChoices) return false;
    const gold = this.rewardSkipGold();
    this.run.coins += gold;
    this.run.score += gold * 2;
    this.rewardMsg = `Skipped the perk for ${gold} gold.`;
    this.rewardChoices = null;
    this.audio.coin();
    this.openShop();
    return true;
  }

  /**
   * Luck total: from gear/perks, progress and kills. Luck grows gently on its
   * own with progress: +0.3 per level and +0.5 for each world already passed,
   * so rarer cards show up more often later without legendary cards becoming
   * routine. Luck gear and perks add on top.
   */
  luckValue() {
    const s = this.stats || {};
    const r = this.run || {};
    const lvl = Math.max(1, this.level || 1);
    const worldsPassed = Math.max(0, worldForLevel(lvl).id - 1);
    return Math.max(0, (s.luck || 0) + (lvl - 1) * 0.30 + worldsPassed * 0.5 + Math.min(1.0, (r.kills || 0) * 0.002));
  }

  /** Luck boost to loot rolls (power-up drops): +8% per luck point. */
  luckLoot() { return 1 + 0.08 * this.luckValue(); }

  /** Luck adds +1% crit chance per luck point, capped at +15%. */
  luckCrit() { return Math.min(0.15, this.luckValue() * 0.01); }

  /** Crit chance of a weapon hit from the weapon, gear and luck (without timed boosts). */
  critChanceFor(W) {
    const s = this.stats || {};
    return clamp((W.critChance || 0.05) + (s.critChance || 0) + this.luckCrit(), 0, 0.85);
  }

  /** True when this piece is owned and cannot improve any more (max level or fixed mods). */
  gearIsMaxed(id) {
    const owned = (this.run.armor || []).includes(id) || (this.run.items || []).includes(id);
    if (!owned) return false;
    return gearIsFixed(GEAR_BY_ID[id]) || (this.gearInfo(id).lvl || 1) >= GEAR_MAX_LEVEL;
  }

  /** Chest card for a piece of gear. An owned piece below max level becomes an
   *  upgrade card at the better of its old and new rarity, and the text shows
   *  the real result. */
  chestGearOffer(kind, def, rolledRarity) {
    const list = kind === 'armor' ? (this.run.armor || []) : (this.run.items || []);
    if (list.includes(def.id)) {
      if (gearIsFixed(def)) return null;
      const gi = this.gearInfo(def.id);
      const nextLvl = Math.min(GEAR_MAX_LEVEL, (gi.lvl || 1) + 1);
      const nextR = betterRarity(gi.r || 'common', rolledRarity);
      const rr = RARITY_BY_ID[nextR] || RARITY_BY_ID.common;
      return {
        kind, id: def.id, ...(kind === 'armor' ? { slot: def.slot } : {}), upgrade: true, rarity: nextR, eff: rr.eff,
        name: def.name, icon: def.icon, level: nextLvl, cost: 0,
        desc: gearDesc(def, nextR, nextLvl),
      };
    }
    // Fixed-mod gear never improves with rarity, so it always comes at Common.
    const rarity = gearIsFixed(def) ? 'common' : rolledRarity;
    return {
      kind, id: def.id, ...(kind === 'armor' ? { slot: def.slot } : {}), rarity, eff: RARITY_BY_ID[rarity].eff,
      name: def.name, icon: def.icon, desc: gearDesc(def, rarity, 1), cost: 0,
    };
  }

  /** Roll the reward inside a chest. All numbers in the description are already
   *  worked out for the rolled rarity (no "x2.1" tags). */
  rollChest() {
    // Each chest in a run gets its own roll: chestsOpened is counted once (in openChest).
    const rng = mulberry32((this.run.seed ^ Math.imul(this.level * 104729 + this.stage, 92821) ^ 0x9e3779b9 ^ Math.imul((this.run.chestsOpened || 0) + 1, 7919)) >>> 0);
    const luck = this.luckValue() + 0.15;
    // Rare Mythic chest: the whole chest becomes one Mythic relic.
    if (rng() < this.mythicChance(luck)) {
      const mo = this.rollMythicOffer(rng);
      if (mo) return mo;
    }
    const baseRarity = rollRarity(rng, luck);
    // A def with a minimum rarity (strong perks and gear) never rolls below it.
    const rarityFor = (def) => floorRarity(baseRarity, def && def.minRarity);
    const wPool = Object.keys(WEAPONS);
    const roll = rng();
    const wlvl = this.run.weaponLevel || 1;
    if (roll < 0.30) {
      const pool = PERKS.filter((p) => !p.mythic && reqOk(p.req, this.run.weapon, wlvl) && this.perkCanStack(p.id));
      const p = pool[Math.floor(rng() * pool.length)];
      const rarity = rarityFor(p);
      const eff = RARITY_BY_ID[rarity].eff;
      return { kind: 'perk', id: p.id, rarity, eff, name: p.name, icon: p.icon, desc: scaledDesc(p.desc, eff), cost: 0 };
    }
    // Never offer gear that is already at max level. If a shelf is empty, the
    // roll falls through to the next kind so a chest is never wasted.
    if (roll < 0.52) {
      const armorRoll = ARMOR.filter((x) => !x.mythic && !this.gearIsMaxed(x.id));
      if (armorRoll.length) {
        const a = armorRoll[Math.floor(rng() * armorRoll.length)];
        return this.chestGearOffer('armor', a, rarityFor(a));
      }
    }
    if (roll < 0.74) {
      const itemRoll = ITEMS.filter((x) => !x.mythic && !this.gearIsMaxed(x.id));
      if (itemRoll.length) {
        const a = itemRoll[Math.floor(rng() * itemRoll.length)];
        return this.chestGearOffer('item', a, rarityFor(a));
      }
    }
    if (roll < 0.88) {
      const sp = SPELLS[Math.floor(rng() * SPELLS.length)];
      const lvl = this.run.spells[sp.id] || 0;
      return { kind: 'spell', id: sp.id, rarity: 'common', eff: 1, name: sp.name, icon: sp.icon, desc: spellCardDesc(sp.id, lvl), cost: 0 };
    }
    const forgeHand = this.forgeTarget();
    if (forgeHand && rng() < 0.5) {
      const off = forgeHand === 'off';
      const W = WEAPONS[off ? this.run.weapon2 : this.run.weapon];
      const curLvl = off ? (this.run.weapon2Level || 1) : wlvl;
      const curR = off ? (this.run.weapon2Rarity || 'common') : (this.run.weaponRarity || 'common');
      const curBase = weaponBaseFor(W, curR, curLvl);
      const nextBase = weaponBaseFor(W, curR, curLvl + 1);
      return { kind: 'weapon', id: W.id, upgrade: true, hand: forgeHand, weaponLevel: curLvl, rarity: 'common', eff: 1, name: W.name, icon: W.icon, desc: `${off ? 'Off-hand' : 'Main hand'}: Lv ${curLvl} → ${curLvl + 1}. Base damage ${fmtNum(curBase)} → ${fmtNum(nextBase)}.`, cost: 0 };
    }
    const chestOff = this.hasTwinWield() ? this.run.weapon2 : null;
    const others = wPool.filter((id) => id !== this.run.weapon && id !== chestOff);
    const id = others[Math.floor(rng() * others.length)] || this.run.weapon;
    const W = WEAPONS[id];
    const rarity = baseRarity;
    return { kind: 'weapon', id, upgrade: false, rarity, eff: RARITY_BY_ID[rarity].eff, name: W.name, icon: W.icon, desc: weaponDesc(W, rarity, 1), cost: 0 };
  }

  /** Show a chest. context: 'field' (picked up mid-wave), 'wave' (auto-collected
   *  after an early wave) or 'level' (auto-collected after the last wave). */
  openChest(context = 'wave') {
    this.state = 'chest';
    this.chestContext = context || 'wave';
    this.run.chestsOpened = (this.run.chestsOpened || 0) + 1;
    this.chestOffer = this.rollChest();
    this.audio.unlock();
    this.saveRun();
  }

  /** After a chest: more queued chests, back into the wave (field), the next wave
   *  (early wave), or the level-complete animation (last wave). */
  afterChest() {
    this.chestOffer = null;
    const ctx = this.chestContext;
    if (this.chestQueue && this.chestQueue.length) { this.openChest(this.chestQueue.shift()); return; }
    if (ctx === 'field') {
      this.chestMsg = '';
      this.state = 'playing';
      this.player.inv = Math.max(this.player.inv, 0.6);
      this.saveRun();
      return;
    }
    if (ctx === 'wave') {
      this.chestMsg = ''; // mid-level chest messages do not carry over to the shop
      this.startWave(this.wave + 1);
      return;
    }
    this.startLevelClear();
  }

  /** Take the chest reward. For an item while item slots are full, pass
   *  replaceIndex (0..slots-1) to pick the item to drop. */
  acceptChest(replaceIndex = -1, hand = 'main') {
    if (this.state !== 'chest' || !this.chestOffer) return false;
    const o = this.chestOffer;
    const eff = o.eff || 1;
    let msg = `Chest: ${o.name}.`;
    if (o.kind === 'perk') {
      this.applyPerk(o.id, eff);
      msg = `Chest: ${o.name} (owned ×${this.run.perks[o.id]}).`;
    } else if (o.kind === 'armor' || o.kind === 'item') {
      const r = this.equipGear(o.kind, o.id, o.kind === 'item' ? replaceIndex : -1, o.rarity);
      if (r && r.maxed) {
        // Defensive fallback: a stale offer for a maxed piece turns into gold.
        const gold = this.chestSkipGold(o);
        this.run.coins += gold;
        this.run.score += gold * 2;
        msg = `Chest: ${o.name} is already Lv ${r.lvl} (max). Converted to ${gold} gold.`;
      } else if (r && r.upgraded) {
        msg = `Chest: ${o.name} upgraded to Lv ${r.lvl}.`;
      } else if (r && r.replaced) msg = `Chest: ${o.name} equipped.`;
      else msg = `Chest: ${o.name} equipped.`;
    } else if (o.kind === 'spell') {
      const add = eff >= 2 ? 2 : 1;
      this.run.spells[o.id] = (this.run.spells[o.id] || 0) + add;
      msg = `Chest: ${o.name} (Lv ${this.run.spells[o.id]}).`;
    } else if (o.kind === 'weapon') {
      if (o.upgrade) {
        const h = o.hand || 'main';
        this.upgradeWeapon(h);
        msg = `Chest: ${o.name} (Lv ${h === 'off' ? this.run.weapon2Level : this.run.weaponLevel}).`;
      } else if (hand === 'off' && this.hasTwinWield() && this.run.weapon2) { this.equipOffhand(o.id, o.rarity, 1); msg = `Chest: ${o.name} equipped.`; }
      else if (this.hasTwinWield() && !this.run.weapon2) { this.equipOffhand(o.id, o.rarity, 1); msg = `Chest: ${o.name} equipped.`; }
      else { this.equipWeapon(o.id, o.rarity); msg = `Chest: ${o.name} equipped.`; }
    }
    this.audio.buy();
    const ctx = this.chestContext;
    if (ctx === 'field') {
      const p = this.player;
      this.setNotice(msg, 1.6, 'info', 'field-chest');
      this.addText(p.x, p.y - 50, 'CHEST OPENED!', '#ffd166', { size: 19, life: 0.9, vy: -24 });
      this.chestMsg = '';
    } else {
      this.chestMsg = msg;
    }
    this.afterChest();
    return true;
  }

  /** Skip the chest reward and take gold instead, then continue. */
  denyChest() {
    if (this.state !== 'chest') return false;
    const gold = this.chestSkipGold();
    this.run.coins += gold;
    this.run.score += gold * 2;
    this.chestMsg = `Chest skipped for ${gold} gold.`;
    if (this.chestContext === 'field') {
      this.chestMsg = '';
      const p = this.player;
      this.setNotice(`Chest skipped for +${gold} gold.`, 1.5, 'info', 'chest-skip');
      this.addText(p.x, p.y - 46, `+${gold} GOLD`, '#ffd166', { size: 18, life: 0.9, vy: -24 });
    }
    this.audio.coin();
    this.afterChest();
    return true;
  }

  openShop() {
    this.state = 'shop';
    this.shopRerolls = 0; // paid rerolls this visit (each one raises the next price)
    this.shopRolls = 0; // every reroll changes the stock roll
    this.shopFreeRerolls = Math.max(0, Math.floor(this.stats.freeRerolls || 0));
    this.shopOffers = this.rollShopOffers();
    this.shopMsg = this.rewardMsg || this.chestMsg || '';
    this.rewardMsg = '';
    this.chestMsg = '';
    this.audio.unlock();
    this.saveRun();
  }

  /** Cost of the next paid reroll in this shop visit: 2 coins, then +1 each reroll.
   *  Rerolls rise a little with level like card prices, and shop discounts apply. */
  rerollCost() {
    const infl = 1 + 0.04 * (Math.max(1, this.level || 1) - 1);
    const raw = (9 + 4 * (this.shopRerolls || 0)) * infl;
    return goldFloor(raw * (this.stats.shopMult ?? 1) * GOLD_SCALE);
  }

  /** Balatro-style reroll: pay gold (or use a free reroll) for a fresh stock. */
  rerollShop() {
    if (this.state !== 'shop') return false;
    const free = (this.shopFreeRerolls || 0) > 0;
    const cost = free ? 0 : this.rerollCost();
    if (!free && !this.payCoins(cost)) { this.audio.deny(); return false; }
    this.shopRolls = (this.shopRolls || 0) + 1;
    if (free) this.shopFreeRerolls--;
    else this.shopRerolls = (this.shopRerolls || 0) + 1;
    this.shopOffers = this.rollShopOffers();
    this.shopMsg = free ? `Free reroll used (${this.shopRolls} this visit).` : `Rerolled the stock for ${cost} gold (reroll ${this.shopRolls}).`;
    this.saveRun();
    this.audio.buy();
    return true;
  }

  /** Price of the next bowl of Campfire Stew (rises by 16% per bowl). */
  stewCost() {
    const stew = UPGRADE_BY_ID.stew;
    const lvl = (this.run && this.run.stewBought) || 0;
    return goldFloor(stew.baseCost * Math.pow(stew.costMult, lvl) * (this.stats.shopMult ?? 1) * GOLD_SCALE);
  }

  /** Eat a bowl of Campfire Stew from the shop footer. Repeatable all run long. */
  buyStew() {
    if (this.state !== 'shop') return false;
    if (this.player.hp >= this.stats.maxHp - 0.5) { this.audio.deny(); return false; }
    const cost = this.stewCost();
    if (!this.payCoins(cost)) { this.audio.deny(); return false; }
    this.run.stewBought = (this.run.stewBought || 0) + 1;
    const healed = Math.round(40 * this.stats.healMult);
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp + healed);
    this.shopMsg = `Campfire Stew eaten (+${healed} HP).`;
    this.saveRun();
    this.audio.buy();
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Enemy AI                                                            */
  /* ------------------------------------------------------------------ */

  updateEnemies(dt) {
    // Use the count from the start: new summons join the list but update next
    // frame. No array copy every frame.
    const list = this.enemies;
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e) this.updateEnemy(e, dt);
    }
    this.separateEnemies();
    this.enforceEnemyBoundsAndSolids();
    if (hasDead(this.enemies)) this.pruneDead();
  }

  updateEnemy(e, dt) {
    if (e.dead) return;
    e.anim += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.hitTilt = damp(e.hitTilt || 0, 0, 11, dt);
    e.hitMainT = Math.max(0, (e.hitMainT || 0) - dt);
    e.hitMain2T = Math.max(0, (e.hitMain2T || 0) - dt);
    e.hitOffT = Math.max(0, (e.hitOffT || 0) - dt);
    e.hitOff2T = Math.max(0, (e.hitOff2T || 0) - dt);
    e.shellCd = Math.max(0, (e.shellCd || 0) - dt);
    e.hiltCd = Math.max(0, (e.hiltCd || 0) - dt);
    e.handleCd = Math.max(0, e.handleCd - dt);
    e.shieldTurn = Math.max(0, e.shieldTurn - dt);
    e.shieldPulse = Math.max(0, e.shieldPulse - dt);
    e.armorFlash = Math.max(0, e.armorFlash - dt);
    e.slashT = Math.max(0, e.slashT - dt);
    if (e.slowT > 0) {
      e.slowT = Math.max(0, e.slowT - dt);
      if (e.slowT <= 0) e.slowMult = 1; // chill ends: restore full speed
    }
    // Burn (fire element): damage over time, two ticks per second.
    if (e.burnT > 0 && !e.dead) {
      e.burnT = Math.max(0, e.burnT - dt);
      e.burnTick = (e.burnTick || 0) + dt;
      if (e.burnTick >= 0.5) {
        e.burnTick -= 0.5;
        if (e.state !== 'spawn') {
          this.damageEnemy(e, (e.burnDps || 0) * 0.5, e.x, e.y, 0, 0, 0, { dot: true, quietAudio: true, silentHitStop: true });
          if (e.dead) return;
        }
      }
    }
    // Speed is recomputed so slows (Frost Halo, chill), enrage and scaling all apply.
    e.speed = e.def.speed * (e.speedMul || 1) * (e.enraged ? 1.16 : 1) * (e.slowT > 0 ? (e.slowMult ?? 1) : 1);

    if (e.state === 'spawn') {
      e.spawnT -= dt;
      if (e.spawnT <= 0) {
        e.state = 'chase';
        e.t = 0;
        e.cd = Math.max(e.cd, 0.3);
      }
      return;
    }

    e.x += e.kx * dt;
    e.y += e.ky * dt;
    e.kx = damp(e.kx, 0, 6, dt);
    e.ky = damp(e.ky, 0, 6, dt);

    if (e.stun > 0) {
      e.stun -= dt;
      return;
    }

    const p = this.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const ang = Math.atan2(dy, dx);
    if (e.state === 'chase') e.aim = ang;

    // Enrage for bosses below 45% health.
    if (e.boss && !e.enraged && e.hp <= e.maxHp * 0.45) {
      e.enraged = true;
      e.speed = e.def.speed * (e.speedMul || 1) * 1.16;
      this.addRing(e.x, e.y, 150, '#ff5d73', 0.5);
      this.addText(e.x, e.y - e.radius - 26, 'ENRAGED!', '#ff5d73', { size: 27, life: 1.2 });
      this.audio.telegraph(true);
      this.shake = Math.max(this.shake, 9);
    }

    e.cd = Math.max(0, e.cd - dt);

    // Shared windup / recover states.
    if (e.state === 'windup') {
      e.t += dt;
      if (e.t >= e.windupTime) this.releaseEnemyAttack(e);
      return;
    }
    if (e.state === 'recover') {
      e.t += dt;
      if (e.t >= e.recoverTime) {
        e.state = 'chase';
        e.t = 0;
      }
      return;
    }
    if (e.state === 'lunge') {
      this.updateLunge(e, dt);
      return;
    }
    if (e.state === 'charge') {
      this.updateCharge(e, dt);
      return;
    }

    const def = e.def;
    switch (def.ai) {
      case 'melee': {
        if (e.cd <= 0 && d <= def.range + 6) {
          this.startWindup(e, 'melee', def.windup, ang);
          return;
        }
        if (d > def.range * 0.84) this.steer(e, p.x, p.y, e.speed, dt, def.range * 0.82);
        else if (e.cd > 0.25) {
          // Shuffle a little to stay at arm's length while waiting.
          const s = e.strafe;
          this.moveEnemy(e, -dy / d * s * e.speed * 0.45 - dx / d * 18, dx / d * s * e.speed * 0.45 - dy / d * 18, dt);
        }
        break;
      }
      case 'lunge': {
        if (e.cd <= 0 && d <= def.lungeRange && d > 34) {
          e.lungeSpeed = def.lungeSpeed;
          this.startWindup(e, 'lunge', def.windup, ang);
          return;
        }
        if (d < 96 && e.cd > 0.2) {
          // Circle the hero while waiting to pounce.
          const s = e.strafe;
          this.moveEnemy(e, -dy / d * s * e.speed * 0.72, dx / d * s * e.speed * 0.72, dt);
        } else {
          this.steer(e, p.x, p.y, e.speed, dt, 30);
        }
        break;
      }
      case 'archer': {
        this.updateRangedKeep(e, dx, dy, d, dt, def.minRange, def.maxRange, 1);
        if (!this.hasLineOfSight(e.x, e.y, p.x, p.y, 6)) { this.strafeForLos(e, dx, dy, d, dt); break; }
        if (e.cd <= 0 && d <= def.maxRange * 1.18 && d > 64) {
          this.startWindup(e, 'shoot', def.windup, ang);
        }
        break;
      }
      case 'caster': {
        this.updateRangedKeep(e, dx, dy, d, dt, def.minRange, def.maxRange, 1);
        // Bone Caller: raises a small pack of skeletons when none are left standing.
        if (def.summon) {
          e.summonCd -= dt;
          if (e.summonCd <= 0) {
            const adds = this.enemies.filter((x) => !x.dead && x.type === def.summon.type).length;
            if (adds < (def.summon.max ?? 2)) { this.startWindup(e, 'summon', def.windup, ang); return; }
            e.summonCd = 1.2;
          }
        }
        // Projectiles cannot pass through pillars: step sideways to find a clear shot.
        if (!this.hasLineOfSight(e.x, e.y, p.x, p.y, 6)) { this.strafeForLos(e, dx, dy, d, dt); break; }
        if (e.cd <= 0 && d <= def.maxRange * 1.2 && d > 56) {
          this.startWindup(e, 'cast', def.windup, ang);
        }
        break;
      }
      case 'charger': {
        // Iron Tusk: gores up close, otherwise lowers its head and charges in a line.
        const mr = def.range || 58;
        e.chargeCd -= dt;
        if (e.cd <= 0 && d <= mr + 6) { this.startWindup(e, 'melee', def.windup, ang); return; }
        if (e.chargeCd <= 0 && d > 112 && d < (def.chargeRange || 430)) {
          e.chargeX = Math.cos(ang); e.chargeY = Math.sin(ang);
          e.chargeCd = def.chargeCooldown || 3.2;
          this.startWindup(e, 'charge', def.chargeWindup || 0.7, ang);
          return;
        }
        this.steer(e, p.x, p.y, e.speed, dt, mr * 0.8);
        break;
      }
      case 'slam': {
        if (e.cd <= 0 && d <= def.range + 8) {
          this.startWindup(e, 'slam', def.windup, ang);
          return;
        }
        if (d > def.range * 0.8) this.steer(e, p.x, p.y, e.speed, dt, def.range * 0.78);
        break;
      }
      case 'warchief': {
        e.chargeCd -= dt;
        // Enraged phase move for Brakka (World 3) and Thrag (World 5):
        // a close-range shock nova punishes hugging after the enrage.
        e.novaCd -= dt;
        if (e.enraged && def.novaRadius && e.novaCd <= 0 && d <= def.novaRadius - 10) {
          e.novaCd = (def.novaCooldown || 3.5) / 1.25;
          this.startWindup(e, 'nova', (def.novaWindup || 0.6) / 1.12, ang);
          return;
        }
        if (e.cd <= 0 && d <= def.range + 8) {
          this.startWindup(e, 'melee', def.windup / (e.enraged ? 1.18 : 1), ang);
          return;
        }
        // Close the old safe band between the cleaver (104 px) and charge (155 px):
        // beyond melee reach, charge as soon as the lane is open.
        if (e.chargeCd <= 0 && d > def.range * 0.82 && d < def.chargeRange) {
          e.chargeX = Math.cos(ang);
          e.chargeY = Math.sin(ang);
          e.chargeCd = def.chargeCooldown / (e.enraged ? 1.25 : 1);
          this.startWindup(e, 'charge', def.chargeWindup / (e.enraged ? 1.2 : 1), ang);
          return;
        }
        this.steer(e, p.x, p.y, e.speed, dt, def.range * 0.72);
        break;
      }
      case 'ogre': {
        e.throwCd -= dt;
        // Close the old safe band between slam (114 px) and throw (172 px):
        // slam when it is ready inside reach, otherwise throw from any range beyond point-blank.
        if (e.cd <= 0 && d <= def.range + 10) {
          this.startWindup(e, 'slam', def.windup / (e.enraged ? 1.15 : 1), ang);
          return;
        }
        if (e.throwCd <= 0 && d > def.range * 0.6) {
          e.throwCount = (def.throwBase || 1) + (e.enraged ? 2 : 0);
          e.throwCd = def.throwCooldown / (e.enraged ? 1.25 : 1);
          this.startWindup(e, 'throw', def.throwWindup / (e.enraged ? 1.15 : 1), ang);
          return;
        }
        if (d > def.range * 0.74) this.steer(e, p.x, p.y, e.speed, dt, def.range * 0.78);
        break;
      }
      case 'lich': {
        e.ringCd -= dt;
        e.tpCd -= dt;
        e.summonCd -= dt;
        e.novaCd -= dt;
        if (e.tpCd <= 0) {
          this.lichTeleport(e);
          e.tpCd = def.teleportCooldown / (e.enraged ? 1.3 : 1);
          return;
        }
        if (e.summonCd <= 0) {
          const adds = this.enemies.filter((x) => !x.boss && !x.dead).length;
          if (adds < 3) {
            this.lichSummon(e);
            e.summonCd = def.summonCooldown / (e.enraged ? 1.3 : 1);
          } else {
            e.summonCd = 1.3;
          }
        }
        this.updateRangedKeep(e, dx, dy, d, dt, 235, 325, 1);
        // Point-blank pulse: hero hugging the Lich gets punished instead of a safe spot.
        if (e.novaCd <= 0 && d <= (def.novaRadius || 135) - 15) {
          e.novaCd = def.novaCooldown / (e.enraged ? 1.3 : 1);
          this.startWindup(e, 'nova', def.novaWindup / (e.enraged ? 1.15 : 1), ang);
          return;
        }
        if (e.ringCd <= 0 && d > 95) {
          e.ringCd = def.ringCooldown / (e.enraged ? 1.3 : 1);
          this.startWindup(e, 'ring', def.windup / (e.enraged ? 1.25 : 1), ang);
        }
        break;
      }
      default:
        break;
    }
  }

  steer(e, tx, ty, speed, dt, stopDist = 0) {
    let dx = tx - e.x;
    let dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopDist || d < 0.001) return false;
    let nx = dx / d;
    let ny = dy / d;
    // Simple pillar avoidance: curve around anything directly ahead.
    for (const o of this.obstacles) {
      const rx = o.x - e.x;
      const ry = o.y - e.y;
      const ahead = rx * nx + ry * ny;
      if (ahead < 0 || ahead > 95) continue;
      const perp = rx * -ny + ry * nx;
      const clear = o.r + e.radius + 12;
      if (Math.abs(perp) < clear) {
        const side = perp >= 0 ? -1 : 1;
        const a = Math.atan2(ny, nx) + side * 0.8;
        nx = Math.cos(a);
        ny = Math.sin(a);
        break;
      }
    }
    this.moveEnemy(e, nx * speed, ny * speed, dt);
    return true;
  }

  moveEnemy(e, vx, vy, dt) {
    e.x += vx * dt;
    e.y += vy * dt;
    e.vx = vx;
    e.vy = vy;
  }

  /** True when the straight line from (x1,y1) to (x2,y2) clears every standing pillar. */
  hasLineOfSight(x1, y1, x2, y2, pad = 0) {
    for (const o of this.obstacles || []) {
      if (o.dead) continue;
      const rr = o.r + pad;
      if (segDistSq(x1, y1, x2, y2, o.x, o.y) < rr * rr) return false;
    }
    return true;
  }

  /** Ranged foe with a pillar in the way: slide sideways until a shot opens up. */
  strafeForLos(e, dx, dy, d, dt) {
    if (Math.random() < 0.01) e.strafe *= -1;
    const nx = dx / d, ny = dy / d;
    const s = e.strafe;
    this.moveEnemy(e, -ny * s * e.speed * 0.85 + nx * e.speed * 0.28, nx * s * e.speed * 0.85 + ny * e.speed * 0.28, dt);
    if (e.x < FIELD.x + 72 || e.x > FIELD.x2 - 72 || e.y < FIELD.y + 66 || e.y > FIELD.y2 - 66) e.strafe *= -1;
  }

  updateRangedKeep(e, dx, dy, d, dt, minR, maxR, scale) {
    const nx = dx / d;
    const ny = dy / d;
    const sp = e.speed * scale;
    if (d < minR) {
      // Back away, curving toward open space if we are close to a wall.
      let bx = -nx;
      let by = -ny;
      if (e.x < FIELD.x + 90 || e.x > FIELD.x2 - 90 || e.y < FIELD.y + 80 || e.y > FIELD.y2 - 80) {
        const cx = FIELD.cx - e.x;
        const cy = FIELD.cy - e.y;
        const cl = Math.hypot(cx, cy) || 1;
        bx = bx * 0.55 + (cx / cl) * 0.65;
        by = by * 0.55 + (cy / cl) * 0.65;
        const l = Math.hypot(bx, by) || 1;
        bx /= l; by /= l;
      }
      this.moveEnemy(e, bx * sp, by * sp, dt);
    } else if (d > maxR) {
      this.steer(e, this.player.x, this.player.y, sp, dt, maxR);
    } else {
      const s = e.strafe;
      this.moveEnemy(e, -ny * s * sp * 0.45, nx * s * sp * 0.45, dt);
      if (e.x < FIELD.x + 62 || e.x > FIELD.x2 - 62 || e.y < FIELD.y + 58 || e.y > FIELD.y2 - 58) e.strafe *= -1;
    }
  }

  startWindup(e, kind, time, aim) {
    e.state = 'windup';
    e.attackKind = kind;
    e.windupTime = Math.max(0.2, time);
    e.t = 0;
    e.aim = aim;
    const angry = e.boss || kind === 'charge' || kind === 'ring' || kind === 'throw' || kind === 'nova';
    this.audio.telegraph(angry && e.boss);
  }

  releaseEnemyAttack(e) {
    const def = e.def;
    const p = this.player;
    const kind = e.attackKind;
    if (kind === 'melee') {
      const reach = def.range;
      const d = distXY(p.x, p.y, e.x, e.y);
      const ang = Math.atan2(p.y - e.y, p.x - e.x);
      const half = (def.arc || 1.3) / 2 + 0.12;
      e.slashT = 0.24;
      if (d <= reach + p.radius * 0.65 && Math.abs(angDiff(ang, e.aim)) <= half) {
        this.damagePlayer(e.damage, e.x, e.y, 'melee');
      } else {
        // Only the outstretched arm or hand is in the swing: small scratch.
        const h = this.handPoint();
        const dh = distXY(h.x, h.y, e.x, e.y);
        const ah = Math.atan2(h.y - e.y, h.x - e.x);
        if (dh <= reach + LIMB_RADIUS * 0.6 && Math.abs(angDiff(ah, e.aim)) <= half && this.limbHit(h.x, h.y, 0)) {
          this.damagePlayer(e.damage, e.x, e.y, 'melee', true);
        }
      }
      this.audio.swing();
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = def.cooldown;
    } else if (kind === 'slam') {
      const reach = def.slamRadius;
      const d = distXY(p.x, p.y, e.x, e.y);
      e.slashT = 0.28;
      this.addRing(e.x, e.y, reach, e.solid ? '#ffb347' : '#ff9b6b', 0.35, true);
      this.addBurst(e.x, e.y, e.solid ? 20 : 14, { color: '#e3c9a2', speed: 300, size: 5, life: 0.5, drag: 2.6 });
      this.shake = Math.max(this.shake, e.boss ? 12 : 6);
      this.audio.slam();
      if (d <= reach + p.radius * 0.4) {
        this.damagePlayer(e.damage, e.x, e.y, 'melee');
      } else {
        const h = this.handPoint();
        if (distXY(h.x, h.y, e.x, e.y) <= reach + LIMB_RADIUS * 0.4 && this.limbHit(h.x, h.y, 0)) {
          this.damagePlayer(e.damage, e.x, e.y, 'melee', true);
        }
      }
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = def.cooldown;
    } else if (kind === 'lunge') {
      e.state = 'lunge';
      e.t = 0;
      e.lungeHit = false;
      e.lungeX = Math.cos(e.aim);
      e.lungeY = Math.sin(e.aim);
    } else if (kind === 'charge') {
      e.state = 'charge';
      e.t = 0;
      e.chargeHit = false;
      this.audio.telegraph(true);
    } else if (kind === 'shoot' || kind === 'cast') {
      const pd = def.projectile;
      const count = pd.count || 1;
      const spread = pd.spread || 0;
      for (let i = 0; i < count; i++) {
        const a = e.aim + (i - (count - 1) / 2) * spread;
        this.spawnEnemyProjectile(e, pd, a, 1);
      }
      e.castGlow = 0.3;
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = def.cooldown;
      if (kind === 'shoot') this.audio.shoot(); else this.audio.cast();
    } else if (kind === 'throw') {
      const pd = def.projectile;
      const count = e.throwCount || 1;
      for (let i = 0; i < count; i++) {
        const a = e.aim + (i - (count - 1) / 2) * e.throwSpread;
        this.spawnEnemyProjectile(e, pd, a, 1);
      }
      e.castGlow = 0.3;
      this.audio.shoot();
      e.state = 'recover'; e.t = 0; e.recoverTime = 0.42; e.cd = Math.max(e.cd, 0.6);
    } else if (kind === 'ring') {
      this.fireRing(e);
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = Math.max(e.cd, 0.5);
    } else if (kind === 'nova') {
      // Close-range spell pulse: a radial burst centred on the caster.
      const reach = def.novaRadius || 135;
      const finalBoss = !!(e.boss && def.finalBoss);
      const novaCol = finalBoss ? '#ffd166' : '#5ef2ff';
      const d = distXY(p.x, p.y, e.x, e.y);
      e.slashT = 0.24;
      e.castGlow = 0.36;
      this.addRing(e.x, e.y, reach, novaCol, 0.4, true);
      this.addRing(e.x, e.y, reach * 0.62, finalBoss ? '#ff8a4d' : '#b388ff', 0.34);
      this.addBurst(e.x, e.y, 22, { color: novaCol, speed: 330, size: 4, life: 0.45, glow: true });
      this.shake = Math.max(this.shake, e.boss ? 9 : 5);
      this.audio.cast();
      if (d <= reach + p.radius * 0.4) {
        this.damagePlayer(e.damage * 1.15, e.x, e.y, 'melee');
      }
      // Final boss phase move: Xarn's enraged nova also releases a fire ring.
      if (e.enraged && def.phaseRingOnNova && def.ringCount && def.projectile) this.fireRing(e);
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = Math.max(e.cd, 0.5);
    } else if (kind === 'summon') {
      this.necroSummon(e);
      e.state = 'recover'; e.t = 0; e.recoverTime = def.recover; e.cd = def.cooldown;
    } else {
      e.state = 'recover'; e.t = 0; e.recoverTime = 0.4; e.cd = 1;
    }
  }

  spawnEnemyProjectile(e, pd, angle, speedScale = 1) {
    const speed = pd.speed * speedScale;
    const startR = e.radius + 8;
    this.projectiles.push({
      x: e.x + Math.cos(angle) * startR,
      y: e.y + Math.sin(angle) * startR,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: pd.radius || 8,
      damage: pd.damage * (e.dmgScale || 1),
      kind: pd.kind,
      life: pd.life || 5,
      age: 0,
      homing: pd.homing || 0,
      homingTime: pd.homingTime || 2,
      color: pd.color || '#ffb347',
      core: pd.core || '#fff4d6',
      angle,
      spin: rand(0, TAU),
      boss: e.boss,
      heavy: !!pd.heavy, // heavy void shots cannot be parried without Void Breaker
      warnCd: 0,
      dead: false,
    });
  }

  fireRing(e) {
    const def = e.def;
    const pd = def.projectile;
    const count = e.enraged ? def.ringCount + 2 : def.ringCount;
    const speedScale = e.enraged ? 1.18 : 1;
    for (let i = 0; i < count; i++) {
      const a = e.ringOffset + (i * TAU) / count;
      this.spawnEnemyProjectile(e, pd, a, speedScale);
    }
    e.ringOffset += 0.41;
    e.castGlow = 0.35;
    this.addRing(e.x, e.y, 78, '#5ef2ff', 0.35);
    this.addBurst(e.x, e.y, 16, { color: '#5ef2ff', speed: 240, size: 4, life: 0.4, glow: true });
    this.audio.cast();
  }

  lichTeleport(e) {
    this.addRing(e.x, e.y, 74, '#5ef2ff', 0.32);
    this.addBurst(e.x, e.y, 18, { color: '#5ef2ff', speed: 230, size: 4, life: 0.45, glow: true });
    let pos = { x: FIELD.cx, y: FIELD.y + 130 };
    for (let k = 0; k < 50; k++) {
      const x = rand(FIELD.x + 85, FIELD.x2 - 85);
      const y = rand(FIELD.y + 80, FIELD.y2 - 80);
      if (distXY(x, y, this.player.x, this.player.y) < 270) continue;
      if (this.obstacles.some((o) => distXY(x, y, o.x, o.y) < o.r + e.radius + 26)) continue;
      if (this.enemies.some((o) => o !== e && !o.dead && distXY(x, y, o.x, o.y) < o.radius + e.radius + 26)) continue;
      pos = { x, y };
      break;
    }
    e.x = pos.x; e.y = pos.y;
    e.kx = 0; e.ky = 0;
    e.flash = 0.22;
    e.aim = Math.atan2(this.player.y - e.y, this.player.x - e.x);
    this.addRing(e.x, e.y, 86, '#e9ffff', 0.4);
    this.addBurst(e.x, e.y, 18, { color: '#e9ffff', speed: 210, size: 4, life: 0.5, glow: true });
    this.addText(e.x, e.y - e.radius - 26, 'BLINK!', '#5ef2ff', { size: 19, life: 0.8 });
    this.audio.cast();
  }

  lichSummon(e) {
    const types = e.enraged ? ['warg', 'archer', 'warlock'] : ['goblin', 'archer', 'goblin'];
    this.addRing(e.x, e.y, 125, '#b388ff', 0.5);
    this.addText(e.x, e.y - e.radius - 26, 'RISE!', '#ff8df2', { size: 23, life: 1.0 });
    this.audio.telegraph(true);
    for (let i = 0; i < 2; i++) {
      const type = pick(types);
      const pos = this.findSpawnPoint(220, ENEMIES[type].radius);
      const add = this.spawnEnemyAt(type, pos.x, pos.y, { summoned: true });
      add.cd = 0.6;
    }
  }

  updateLunge(e, dt) {
    const p = this.player;
    e.t += dt;
    const sp = e.lungeSpeed;
    e.x += e.lungeX * sp * dt;
    e.y += e.lungeY * sp * dt;
    e.vx = e.lungeX * sp;
    e.vy = e.lungeY * sp;
    if (!e.lungeHit && distXY(e.x, e.y, p.x, p.y) < e.radius + p.radius + 6) {
      e.lungeHit = true;
      const applied = this.damagePlayer(e.damage, e.x - e.lungeX * 24, e.y - e.lungeY * 24, 'melee');
      if (applied) e.slashT = 0.18;
    } else if (!e.lungeHit && this.limbHit(e.x, e.y, e.radius)) {
      e.lungeHit = true;
      const applied = this.damagePlayer(e.damage, e.x - e.lungeX * 24, e.y - e.lungeY * 24, 'melee', true);
      if (applied) e.slashT = 0.12;
    }
    const blocked = e.x < FIELD.x + e.radius || e.x > FIELD.x2 - e.radius || e.y < FIELD.y + e.radius || e.y > FIELD.y2 - e.radius || this.enemyHitsObstacle(e);
    if (e.t >= e.def.lungeTime || blocked) {
      if (blocked) {
        e.x = clamp(e.x, FIELD.x + e.radius, FIELD.x2 - e.radius);
        e.y = clamp(e.y, FIELD.y + e.radius, FIELD.y2 - e.radius);
        this.addBurst(e.x, e.y, 6, { color: '#d9c7a3', speed: 150, size: 3.5, life: 0.3, drag: 3 });
      }
      e.state = 'recover';
      e.t = 0;
      e.recoverTime = e.def.recover;
      e.cd = e.def.cooldown;
    }
  }

  updateCharge(e, dt) {
    const p = this.player;
    e.t += dt;
    const sp = e.chargeSpeed * (e.enraged ? 1.12 : 1);
    e.x += e.chargeX * sp * dt;
    e.y += e.chargeY * sp * dt;
    e.vx = e.chargeX * sp;
    e.vy = e.chargeY * sp;
    if (!e.chargeHit && distXY(e.x, e.y, p.x, p.y) < e.radius + p.radius + 8) {
      e.chargeHit = true;
      const applied = this.damagePlayer(e.chargeDamage, e.x - e.chargeX * 34, e.y - e.chargeY * 34, 'melee');
      if (applied) {
        e.slashT = 0.22;
        p.kx += e.chargeX * 320;
        p.ky += e.chargeY * 320;
      }
    } else if (!e.chargeHit && this.limbHit(e.x, e.y, e.radius)) {
      e.chargeHit = true;
      const applied = this.damagePlayer(e.chargeDamage, e.x - e.chargeX * 34, e.y - e.chargeY * 34, 'melee', true);
      if (applied) {
        e.slashT = 0.12;
        p.kx += e.chargeX * 90;
        p.ky += e.chargeY * 90;
      }
    }
    const blocked = e.x < FIELD.x + e.radius || e.x > FIELD.x2 - e.radius || e.y < FIELD.y + e.radius || e.y > FIELD.y2 - e.radius || this.enemyHitsObstacle(e);
    if (blocked) {
      e.x = clamp(e.x, FIELD.x + e.radius, FIELD.x2 - e.radius);
      e.y = clamp(e.y, FIELD.y + e.radius, FIELD.y2 - e.radius);
      e.state = 'recover'; e.t = 0; e.recoverTime = 1.1; e.cd = e.def.cooldown;
      e.kx = -e.chargeX * 200; e.ky = -e.chargeY * 200;
      this.addRing(e.x, e.y, 74, '#ffd166', 0.32);
      this.addBurst(e.x, e.y, 16, { color: '#d9c7a3', speed: 280, size: 5, life: 0.5, drag: 2.5 });
      this.shake = Math.max(this.shake, 9);
      this.audio.slam();
    } else if (e.t >= e.chargeTime) {
      e.state = 'recover'; e.t = 0; e.recoverTime = 0.9; e.cd = e.def.cooldown;
    }
  }

  enemyHitsObstacle(e, x = e.x, y = e.y) {
    for (const o of this.obstacles) {
      if (distXY(x, y, o.x, o.y) < o.r + e.radius) return o;
    }
    return null;
  }

  separateEnemies() {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.state === 'spawn') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.state === 'spawn') continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = (a.radius + b.radius) * 0.94;
        if (d >= min) continue;
        if (d < 0.001) { dx = rand(-1, 1); dy = rand(-1, 1); d = Math.hypot(dx, dy) || 1; }
        const nx = dx / d;
        const ny = dy / d;
        const overlap = min - d;
        const ma = a.solid ? 30 : a.boss ? 4 : 1;
        const mb = b.solid ? 30 : b.boss ? 4 : 1;
        const pushA = overlap * (mb / (ma + mb));
        const pushB = overlap * (ma / (ma + mb));
        a.x -= nx * pushA; a.y -= ny * pushA;
        b.x += nx * pushB; b.y += ny * pushB;
      }
    }
  }

  enforceEnemyBoundsAndSolids() {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      // Keep enemies inside the arena.
      e.x = clamp(e.x, FIELD.x + e.radius, FIELD.x2 - e.radius);
      e.y = clamp(e.y, FIELD.y + e.radius, FIELD.y2 - e.radius);
      // Push out of pillars.
      for (const o of this.obstacles) {
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const min = o.r + e.radius;
        if (d < min) {
          e.x = o.x + (dx / d) * min;
          e.y = o.y + (dy / d) * min;
        }
      }
      // Body block against the hero. Solid enemies push the hero instead
      // (handled in resolvePlayerSolids); regular enemies give way.
      if (!e.solid && e.state !== 'lunge' && e.state !== 'charge') {
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const min = e.radius * 0.8 + p.radius * 0.86;
        if (d < min) {
          e.x = p.x + (dx / d) * min;
          e.y = p.y + (dy / d) * min;
        }
      }
      if (p.buffs.aegis > 0) {
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const min = e.radius + p.radius + 10;
        if (d < min) {
          e.x = p.x + (dx / d) * min;
          e.y = p.y + (dy / d) * min;
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Weapon collisions                                                   */
  /* ------------------------------------------------------------------ */

  /** Hit circles for the weapon: the main head, the second head (Clacker Balls),
   *  or the points along the edge for a blade weapon (Widecleave). */
  weaponHeads(w = this.weapon) {
    const dirSign = Math.sign(w.omega) || w.dir;
    // Scratch list owned by the weapon, rewritten in place each call. This runs
    // several times a frame for both hands, so it must not allocate.
    const list = w._heads || (w._heads = []);
    let n = 0;
    let h = list[n];
    if (!h) h = list[n] = {};
    h.x = w.head.x; h.y = w.head.y; h.px = w.prevHead.x; h.py = w.prevHead.y;
    h.dirSign = dirSign; h.factor = 1; h.second = false; h.blade = false;
    n++;
    if (w.head2) {
      h = list[n]; if (!h) h = list[n] = {};
      h.x = w.head2.x; h.y = w.head2.y; h.px = w.prevHead2.x; h.py = w.prevHead2.y;
      h.dirSign = -dirSign; h.factor = w.def.headDamageMult || 0.62; h.second = true; h.blade = false;
      n++;
    }
    // A blade weapon hits with its whole edge: one hit circle per edge point.
    const blade = w.def.blade;
    if (blade) {
      const N = Math.max(2, blade.nodes || 6);
      const from = blade.from ?? 0.3;
      const rx = w.root.x, ry = w.root.y, prx = w.prevRoot.x, pry = w.prevRoot.y;
      for (let i = 0; i < N; i++) {
        const f = from + (1 - from) * (i / (N - 1));
        h = list[n]; if (!h) h = list[n] = {};
        h.x = rx + (w.head.x - rx) * f; h.y = ry + (w.head.y - ry) * f;
        h.px = prx + (w.prevHead.x - prx) * f; h.py = pry + (w.prevHead.y - pry) * f;
        h.dirSign = dirSign; h.factor = 1; h.second = false; h.blade = true;
        n++;
      }
    }
    if (list.length > n) list.length = n;
    return list;
  }

  weaponSolidChecks(w = this.weapon) {
    if (w.stun > 0) return;
    const hr = w.headR * 0.82;
    const heads = this.weaponHeads(w);
    for (const o of this.obstacles) {
      if (o.dead) continue;
      const rr = hr + o.r;
      for (const h of heads) {
        if (segDistSq(h.px, h.py, h.x, h.y, o.x, o.y) < rr * rr) {
          this.bounceWeapon(o.x, o.y, null, o, h, w);
          return;
        }
      }
    }
    for (const e of this.enemies) {
      if (e.dead || !e.solid || e.state === 'spawn' || (e.shellCd || 0) > 0) continue;
      // A broken shell or ward is open: normal weapon hits handle it now.
      if (e.armorBroken) continue;
      const rr = hr + e.radius;
      for (const h of heads) {
        if (segDistSq(h.px, h.py, h.x, h.y, e.x, e.y) < rr * rr) {
          this.bounceWeapon(e.x, e.y, e, null, h, w);
          return;
        }
      }
    }
  }

  bounceWeapon(sx, sy, enemy, pillar = null, head = null, w = this.weapon) {
    const stats = this.stats;
    const hx = head ? head.x : w.head.x;
    const hy = head ? head.y : w.head.y;
    const wasSpin = w.spin;
    const mult = w.damageMult(stats);
    let ix = hx - sx;
    let iy = hy - sy;
    const il = Math.hypot(ix, iy) || 1;
    ix /= il; iy /= il;
    const factor = head ? head.factor || 1 : 1;
    // Two kinds of super armor stop the weapon head:
    // - Rune Golem: a stone shell with a damage pool (armorHp). Every shell hit is
    //   a soft bounce; a big enough hit breaks it open at once.
    // - Aegis Warden: the rune ward always breaks in ONE hit, but that hit is a
    //   hard clang that stops the spin.
    const armoredShell = !!(enemy && enemy.def.armored && !enemy.armorBroken);
    const wardShell = !!(enemy && enemy.def.warded && !enemy.armorBroken);
    const shellHit = armoredShell || wardShell;
    const target = enemy; // kept after damage: a lethal shell hit must still report the right foe
    if (pillar) {
      const pillarMult = (stats.pillarMult || 1) * (w.def.bonusVs && w.def.bonusVs.pillar ? w.def.bonusVs.pillar : 1);
      const dmg = this.weaponDamage(mult, factor, w) * pillarMult;
      this.damagePillar(pillar, dmg, hx, hy);
      if (pillar.dead) return; // Shattered: no recoil, momentum is kept.
    } else if (target) {
      let dmg = this.weaponDamage(mult, factor, w) * 0.85;
      if (target.def.armored) dmg *= (stats.golemMult || 1) * (w.def.bonusVs && w.def.bonusVs.golem ? w.def.bonusVs.golem : 1);
      let crit = false;
      if (!target.dead) {
        const p = this.player;
        if (p && p.dashCritReady && (stats.dashCrit || 0) > 0) { p.dashCritReady = false; crit = true; }
        else crit = Math.random() < clamp(this.critChanceFor(w.def) + ((p && p.temp && p.temp.crit) || 0), 0, 0.85);
        if (crit) dmg *= (w.def.critMult || 1.75) + (stats.critMult || 0);
      }
      target.shellCd = shellHit ? 0.45 : 0.6;
      if (shellHit) {
        // Super armor takes the whole hit: the foe behind it loses no HP yet.
        if (armoredShell) {
          // Stone shell: the hit's damage drains the armor pool. Crits and weapon
          // bonuses count, so a strong hero breaks the shell in fewer swings.
          target.armorHp = Math.max(0, (target.armorHp ?? 0) - dmg);
          if (target.armorHp <= 0) { target.armorBroken = true; target.armorFlash = 0.5; target.solid = false; }
          else { target.armorStage = 1; target.armorFlash = 0.3; }
          const mergedShell = this.mergeDamageText(`e${target.id}`, dmg, crit);
          if (!mergedShell) {
            this.addText(hx, hy - 22, `${Math.round(dmg)}${crit ? '!' : ''}`, crit ? '#ffe066' : '#ffd166', { size: crit ? 24 : 20, outline: '#2a1a00', life: 0.7, pop: true, mergeKey: `e${target.id}`, value: dmg });
            this.addBurst(hx, hy, crit ? 9 : 5, { color: crit ? '#ffd166' : '#fff1c9', speed: 200 + wasSpin * 220, size: 3.4, life: 0.32, spark: true, glow: true });
          }
        } else {
          // Rune ward: one hit always breaks it. It becomes a normal foe, but the
          // weapon takes a hard clang below.
          target.armorBroken = true; target.armorFlash = 0.5; target.solid = false;
        }
      } else {
        this.damageEnemy(target, dmg, hx, hy, ix, iy, 0, { mult, crit, spin: wasSpin, tier: w.tier().id, silentHitStop: true, weaponHit: true, headFactor: factor });
        if (!target.dead) this.applyWeaponElements(target, dmg);
        this.weaponLifesteal();
      }
    }
    const what = pillar ? 'A pillar' : (target ? target.def.name : 'A solid object');
    const opened = !!(shellHit && target && target.armorBroken);
    const killedShell = !!(shellHit && target && target.dead);
    const cracking = !!(armoredShell && target && !target.armorBroken && !target.dead);
    // A golem shell hit is a soft bounce (keeps most of the spin). A breaking
    // ward or any real clang is a hard bounce that stops the spin.
    w.bounce(stats, this.player, what, shellHit && !wardShell);
    if (killedShell) {
      // Lethal blow: no rebound hint needed.
    } else if (wardShell && opened) {
      this.setNotice(`WARD BROKEN! Switch spin ${spinArrow(w.clankDir)} now to get 80% back.`, 2.1, 'wipe', 'ward-break');
    } else if (cracking) {
      this.setNotice(`CRACK! ${what}'s shell is cracking. Keep hitting it!`, 1.9, 'crack', 'shell-crack');
    } else if (opened) {
      this.setNotice(`SHELL BROKEN! ${what} is open. Smash it!`, 1.9, 'crack', 'shell-break');
    } else {
      this.setNotice(`CLANG! ${what} wiped your momentum. Switch spin ${spinArrow(w.clankDir)} now to get 80% back.`, 2.0, 'wipe', 'clang');
    }
    this.shake = Math.max(this.shake, pillar ? 9 : (shellHit ? 9 : 13));
    this.addBurst(hx, hy, shellHit ? 20 : 15, { color: pillar ? '#c9d4f5' : (enemy ? '#ffb347' : '#ffd166'), speed: 330, size: 4.6, life: 0.42, spark: true, glow: true });
    this.addBurst(hx, hy, shellHit ? 10 : 8, { color: '#fff6d6', speed: 180, size: 2.6, life: 0.3, spark: true });
    this.addRing(hx, hy, shellHit ? 56 : 44, '#ffd166', shellHit ? 0.34 : 0.28);
    if (wardShell && opened && !killedShell) {
      this.addText(hx, hy - 58, 'WARD BROKEN!', '#8ff5ff', { size: 25, life: 1.0, pop: true });
      this.addText(hx, hy - 82, `${spinArrow(w.clankDir)} SWITCH SPIN!`, '#8ff5ff', { size: 17, life: 1.05, outline: '#06283a', pop: true });
    } else if (opened && !killedShell) {
      this.addText(hx, hy - 58, 'SHELL BROKEN!', '#ffd166', { size: 26, life: 1.0, pop: true });
    } else if (cracking) {
      this.addText(hx, hy - 56, 'CRACK!', '#ffd166', { size: 24, life: 1.0, pop: true });
      this.addText(hx, hy - 82, 'KEEP HITTING', '#8ff5ff', { size: 15, life: 1.05, outline: '#06283a' });
    } else if (!killedShell) {
      this.addText(hx, hy - 58, 'CLANG!', '#ffe066', { size: 25, life: 0.85 });
      this.addText(hx, hy - 82, `${spinArrow(w.clankDir)} SWITCH SPIN!`, '#8ff5ff', { size: 17, life: 1.05, outline: '#06283a', pop: true });
    }
    this.audio.clang();
    if (hasDead(this.enemies)) this.pruneDead();
  }

  damagePillar(o, rawDmg, hx, hy) {
    if (o.dead) return;
    const dmg = Math.max(1, Math.round(rawDmg));
    o.hp -= dmg;
    o.flash = 0.16;
    o.hurtT = 2.4;
    this.addText(o.x + rand(-10, 10), o.y - o.r - 14, String(dmg), '#ffd166', { size: 19, outline: '#2a1a00', life: 0.7 });
    this.addBurst(hx, hy, 7, { color: '#c9d4f5', speed: 190, size: 3.6, life: 0.34, drag: 2.6, spark: true });
    if (o.hp <= 0) this.shatterPillar(o);
  }

  shatterPillar(o) {
    if (o.dead) return;
    o.dead = true;
    o.hp = 0;
    this.obstacles = this.obstacles.filter((p) => p !== o && !p.dead);
    this.shake = Math.max(this.shake, 10);
    this.addRing(o.x, o.y, 110, '#ffd166', 0.4);
    this.addBurst(o.x, o.y, 28, { color: '#aeb9dd', speed: 360, size: 5.2, life: 0.6, drag: 2.4 });
    this.addBurst(o.x, o.y, 12, { color: '#8ff5ff', speed: 240, size: 3.4, life: 0.45, glow: true });
    this.addText(o.x, o.y - o.r - 22, 'SHATTERED!', '#ffd166', { size: 24, life: 1.2, outline: '#3a1a00', pop: true });
    this.run.score += 60;
    // A shattered pillar pays a small pile of gold, not a second income stream
    // that dwarfs kills: about 2 coins early and 3-4 later (the level taper applies).
    const gold = goldFloor((8 + Math.min(15, this.wave || 1) * 0.4 + (this.level || 1) * 0.7) * (this.stats.coinMult || 1) * GOLD_SCALE * this.coinTaper());
    this.addPickup('coin', o.x, o.y, gold, true);
    this.addText(o.x, o.y - o.r - 46, `+${gold} GOLD!`, '#ffe066', { size: 20, life: 1.3, outline: '#3a2600', pop: true });
    this.audio.quake();
    // Quake Cracks perk: a shattered pillar explodes and damages nearby foes.
    if ((this.stats.pillarBoom || 0) > 0) {
      const R = 130;
      this.addRing(o.x, o.y, R, '#ffb347', 0.42, true);
      this.addBurst(o.x, o.y, 16, { color: '#ffb347', speed: 320, size: 4.4, life: 0.45, drag: 2.4, glow: true });
      for (const e of this.enemies.slice()) {
        if (e.dead || e.state === 'spawn') continue;
        const d = distXY(o.x, o.y, e.x, e.y) || 1;
        if (d <= R + e.radius) {
          this.damageEnemy(e, this.stats.pillarBoom * this.elementPower() * this.tempDmg(), o.x, o.y, (e.x - o.x) / d, (e.y - o.y) / d, 200, { quietAudio: true });
        }
      }
      if (hasDead(this.enemies)) this.pruneDead();
    }
  }

  blockShieldHit(e, hx, hy, w = this.weapon) {
    e.shieldPulse = 0.28;
    e.flash = Math.max(e.flash, 0.05);
    w.hitFlash = Math.max(w.hitFlash, 0.06);
    this.addText(hx, hy - 26, 'BLOCKED!', '#dfe7ff', { size: 18, life: 0.6, outline: '#1b2040', pop: true });
    this.addBurst(hx, hy, 7, { color: '#dfe7ff', speed: 190, size: 3.2, life: 0.28, spark: true, glow: true });
    this.addRing(hx, hy, 26, '#dfe7ff', 0.2);
    this.setNotice(`BLOCKED! Wrong side: 12% damage. Spin ${spinArrow(-e.shieldSide)} to hit the open side.`, 1.6, 'block', 'shield-block');
    this.shake = Math.max(this.shake, 3);
    this.audio.deny();
  }

  /** Base damage of one weapon hit: base damage × weapon level × weapon rarity. */
  /** Raw weapon hit before bonuses: base × damage mult × temp boosts × spin mult × head factor. */
  weaponDamage(mult = 1, factor = 1, w = this.weapon) {
    const s = this.stats || {};
    return this.weaponBaseDamage(w) * (s.damageMult ?? 1) * this.tempDmg() * mult * factor;
  }

  /** Shared scaling for burn, lightning, thorns and pillar bursts. "Base damage"
   *  numbers on cards are multiplied by this so they stay useful later without
   *  outgrowing the weapon: it grows gently with hero level and weapon base
   *  damage only (damage% bonuses are not applied a second time). */
  elementPower() {
    const lvl = Math.max(1, this.level || 1);
    const base = this.weaponBaseDamage(this.weapon) / 17;
    return Math.pow(1.06, lvl - 1) * (0.75 + 0.25 * base);
  }

  /** Spell damage multiplier: spell gear × gentle hero level and weapon base growth. */
  spellPowerMult() {
    const s = this.stats || {};
    const lvl = Math.max(1, this.level || 1);
    const base = this.weaponBaseDamage(this.weapon) / 17;
    return (s.spellMult ?? 1) * Math.pow(1.09, lvl - 1) * (0.75 + 0.25 * base);
  }

  /** Drop dead enemies from the list (call after hits and kills). */
  pruneDead() {
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  weaponBaseDamage(w = this.weapon) {
    // Each hand uses its own weapon, rarity and level (Twin Wield off-hand).
    const off = !!w && w === this.offhand;
    const W = w.def;
    const lvl = off ? (this.run.weapon2Level || 1) : ((this.run && this.run.weaponLevel) || 1);
    const rar = off ? (this.run.weapon2Rarity || 'common') : ((this.run && this.run.weaponRarity) || 'common');
    return weaponBaseFor(W, rar, lvl);
  }

  /** Elemental weapon effects: burn (fire), chill (ice), chain shock (lightning). */
  applyWeaponElements(e, dmg) {
    if (!e || e.dead) return;
    const st = this.stats;
    if ((st.burn || 0) > 0) {
      e.burnT = Math.max(e.burnT || 0, 3);
      e.burnDps = Math.max(e.burnDps || 0, st.burn * this.elementPower());
      this.addBurst(e.x, e.y, 4, { color: '#ff9c54', speed: 130, size: 3, life: 0.3, glow: true });
    }
    if ((st.chill || 0) > 0) {
      e.slowT = Math.max(e.slowT || 0, 2.2);
      e.slowMult = Math.min(e.slowMult ?? 1, clamp(1 - st.chill, 0.3, 1));
      this.addBurst(e.x, e.y, 4, { color: '#8fe8ff', speed: 120, size: 3, life: 0.3, glow: true });
    }
    if ((st.shock || 0) > 0) this.chainShock(e, Math.floor(st.shock), (st.shockDmg || 8));
  }

  /** Lightning: arc to the nearest other enemies for flat damage. */
  chainShock(src, targets, dmg) {
    if (targets <= 0 || dmg <= 0) return;
    const reach = 230 * (1 + (this.stats.shockRange || 0));
    const edmg = dmg * this.elementPower();
    const others = this.enemies
      .filter((o) => o !== src && !o.dead && o.state !== 'spawn' && distXY(o.x, o.y, src.x, src.y) < reach)
      .sort((a, b) => distXY(a.x, a.y, src.x, src.y) - distXY(b.x, b.y, src.x, src.y))
      .slice(0, targets);
    if (!others.length) return;
    this.addRing(src.x, src.y, 60, '#ffe66d', 0.22);
    for (const o of others) {
      this.addRing(o.x, o.y, 34, '#ffe66d', 0.24);
      this.addBurst(o.x, o.y, 5, { color: '#ffe66d', speed: 160, size: 3, life: 0.28, glow: true });
      this.damageEnemy(o, edmg, o.x, o.y, 0, 0, 0, { shock: true, quietAudio: true, silentHitStop: true });
    }
  }

  dealWeaponHit(e, h, mult, force, kx, ky, open = false, blocked = false, w = this.weapon) {
    const stats = this.stats;
    const W = w.def;
    let dmg = this.weaponDamage(mult, h.factor || 1, w) * (open ? 1.35 : 1);
    if (e.def.armored) dmg *= (stats.golemMult || 1) * (W.bonusVs && W.bonusVs.golem ? W.bonusVs.golem : 1);
    const weak = e.def.weakness === 'reversal' && w.reversalT > 0;
    if (weak) dmg *= 1.5;
    let crit = false;
    if (!blocked) {
      const p = this.player;
      if (p && p.dashCritReady && (stats.dashCrit || 0) > 0) { p.dashCritReady = false; crit = true; }
      else {
        const cc = clamp(this.critChanceFor(W) + ((p && p.temp && p.temp.crit) || 0), 0, 0.85);
        crit = Math.random() < cc;
      }
      if (crit) dmg *= (W.critMult || 1.75) + (stats.critMult || 0);
    }
    this.damageEnemy(e, dmg, h.x, h.y, kx, ky, force, {
      mult: mult * (h.factor || 1) * (open ? 1.35 : 1), crit, spin: w.spin, tier: open ? 'open' : w.tier().id, weaponHit: !blocked, headFactor: h.factor || 1,
    });
    if (!e.dead && !blocked) this.applyWeaponElements(e, dmg);
    if (weak && !e.dead) {
      this.addText(e.x, e.y - e.radius - 32, 'WEAK! REVERSAL', '#ffe066', { size: 18, life: 0.8, outline: '#3a2200', pop: true });
    }
    if (!blocked) {
      // Loose handle: a hit wobbles the chain a little. At most one flop kick per
      // frame, so the sword's edge hit points (or one swing through a crowd)
      // cannot stack wobble and kink the blade sideways off its arc.
      if (w._flopAt !== this.time) { w._flopAt = this.time; w.flop(2.4 + Math.min(2.4, force / 420)); }
      w.hitFlash = Math.max(w.hitFlash, crit ? 0.2 : 0.13);
      this.weaponLifesteal();
      this.weaponHitProcs(e, h, mult, dmg, force * (open ? 1.1 : 1), w);
    }
  }

  /** Leech Fang: a weapon hit heals a small amount. Short cooldown, so fast
   *  multi-hit weapons cannot turn it into a huge heal per second. */
  weaponLifesteal() {
    const s = this.stats, p = this.player;
    if (!p || (s.lifesteal || 0) <= 0) return;
    if ((p.lifestealCd || 0) > 0) return;
    p.lifestealCd = 0.3;
    const before = p.hp;
    this.healPlayer(s.lifesteal * (s.healMult || 1), false);
    if (p.hp > before) {
      this.addBurst(p.x, p.y - 6, 2, { color: '#8dff9b', speed: 70, size: 2.4, life: 0.3, glow: true });
    }
  }

  weaponEnemyHits(w = this.weapon) {
    if (w.stun > 0) return;
    const W = w.def;
    const stats = this.stats;
    const p = this.player;
    const hr = w.headR * 0.9;
    const mult = w.damageMult(stats);
    const maxTip = w.maxTipSpeed(stats);
    const heads = this.weaponHeads(w);
    let dirX = w.headVel.x;
    let dirY = w.headVel.y;
    const sp = Math.hypot(dirX, dirY);
    if (sp > 25) { dirX /= sp; dirY /= sp; } else { dirX = 0; dirY = 0; }
    const off = !!this.offhand && w === this.offhand;
    let hitAny = false;
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn') continue;
      // Solid enemies stay off-limits until their super armor breaks.
      if (e.solid && !e.armorBroken) continue;
      const rr = hr + e.radius * 0.88;
      for (const h of heads) {
        // Every head has its own repeat-hit cooldown. Blade edge points share
        // one cooldown (h.blade), but the two Clacker heads and the two Twin
        // Wield hands can each land a hit on the same foe.
        const timer = h.second ? (off ? 'hitOff2T' : 'hitMain2T') : (off ? 'hitOffT' : 'hitMainT');
        if ((e[timer] || 0) > 0) continue;
        if (segDistSq(h.px, h.py, h.x, h.y, e.x, e.y) > rr * rr) continue;
        e[timer] = W.hitCooldown * (1 - clamp(stats.hitCdCut || 0, 0, 0.6));
        const rx = e.x - p.x;
        const ry = e.y - p.y;
        const rl = Math.hypot(rx, ry) || 1;
        // Knockback follows the head that connected (each head has its own speed).
        const hs = h.second ? w.head2Speed : w.headSpeed;
        const hvx = h.second ? w.head2Vel.x : w.headVel.x;
        const hvy = h.second ? w.head2Vel.y : w.headVel.y;
        let kx, ky;
        if (hs > 25) {
          kx = (hvx / hs) * 0.64 + (rx / rl) * 0.36;
          ky = (hvy / hs) * 0.64 + (ry / rl) * 0.36;
          const kl = Math.hypot(kx, ky) || 1;
          kx /= kl; ky /= kl;
        } else {
          kx = rx / rl; ky = ry / rl;
        }
        const force = W.knockback * (0.55 + 0.75 * w.spin + 0.25 * clamp(hs / maxTip, 0, 1)) * (stats.knockMult || 1);
        if (e.shieldSide) {
          if (h.dirSign === e.shieldSide) {
            // The shield soaks most of a wrong-spin hit: only 12% gets through.
            this.blockShieldHit(e, h.x, h.y, w);
            this.dealWeaponHit(e, h, mult * 0.12, force * 0.2, kx, ky, false, true, w);
            hitAny = true;
            continue;
          }
          // Open flank: bonus damage, a little momentum back, then the shield turns.
          e.shieldSide = -e.shieldSide;
          e.shieldTurn = 0.35;
          w.spin = Math.min(1, w.spin + 0.05);
          this.addText(e.x, e.y - e.radius - 36, 'OPEN FLANK!', '#8ff5ff', { size: 19, life: 0.85, outline: '#08283a', pop: true });
          this.setNotice(`OPEN FLANK! +35% damage. Shield turns — spin ${spinArrow(-e.shieldSide)} next.`, 1.7, 'open', 'shield-open');
          this.dealWeaponHit(e, h, mult, force * 1.15, kx, ky, true, false, w);
          hitAny = true;
          continue;
        }
        this.dealWeaponHit(e, h, mult, force, kx, ky, false, false, w);
        hitAny = true;
        if (e.dead) break;
        if (h.blade) break; // the whole blade shares one repeat-hit cooldown
      }
    }
    if (hitAny && hasDead(this.enemies)) this.pruneDead();
  }

  /** Hilt (handle) hits: with a hilt card the handle damages foes it sweeps
   *  through; with a brittle hilt (Cracked Pact / Cursed Grip) touching a foe
   *  with the handle costs momentum and staggers the swing. */
  weaponHiltHits(w = this.weapon) {
    if (this.state !== 'playing' || w.stun > 0) return;
    const stats = this.stats, p = this.player;
    const hasDmg = (stats.hiltDamage || 0) > 0;
    const fragile = (stats.hiltFragile || 0) > 0;
    if (!hasDmg && !fragile) return;
    const chains = [w.handlePoints];
    if (w.handlePoints2 && w.handlePoints2.length) chains.push(w.handlePoints2);
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn' || e.hiltCd > 0) continue;
      if (distXY(e.x, e.y, p.x, p.y) > ARM_LEN + w.lengthFor(stats) + e.radius + 34) continue;
      let hit = null;
      for (const chain of chains) {
        for (let i = 1; i < chain.length; i++) {
          const a = chain[i - 1], b = chain[i];
          const rr = e.radius + 10;
          if (segDistSq(a.x, a.y, b.x, b.y, e.x, e.y) <= rr * rr) { hit = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; break; }
        }
        if (hit) break;
      }
      if (!hit) continue;
      e.hiltCd = 0.55;
      w.handleFlash = 0.28;
      if (fragile) {
        // Momentum loss only: the swing slows at once but never freezes.
        const lose = Math.min(0.6, 0.2 * (stats.hiltFragile || 1));
        w.spin = Math.max(0, w.spin * (1 - lose));
        w.snapOmega(stats);
        e.hiltCd = 0.9;
        this.addText(e.x, e.y - e.radius - 30, 'CHAIN HIT!', '#ff7a8a', { size: 16, life: 0.7, outline: '#3a0a16' });
        this.addBurst(hit.x, hit.y, 7, { color: '#ff7a8a', speed: 170, size: 3.2, life: 0.3, drag: 2.5 });
        this.setNotice('CHAIN HIT! Your momentum dropped 20%.', 1.4, 'wipe', 'chain-hit');
        this.audio.hit(0.25, false);
      }
      if (hasDmg && !e.dead) {
        // "60% weapon damage" means 60% of a normal hit at this momentum.
        const hitMult = w.damageMult(stats);
        const hiltMult = hitMult * stats.hiltDamage;
        const dmg = this.weaponDamage(hiltMult, 1, w);
        const dx = e.x - p.x, dy = e.y - p.y, dl = Math.hypot(dx, dy) || 1;
        this.damageEnemy(e, dmg, hit.x, hit.y, dx / dl, dy / dl, (w.def.knockback || 250) * 0.45 * (stats.knockMult || 1), {
          weaponHit: true, mult: hiltMult, tier: w.tier().id, silentHitStop: true,
        });
        if (!e.dead) this.applyWeaponElements(e, dmg);
        if (!fragile) {
          if ((stats.hiltSpin || 0) > 0) w.spin = Math.min(1, w.spin + stats.hiltSpin);
          this.addText(hit.x, hit.y - 22, 'CHAIN!', '#ffd166', { size: 14, life: 0.5, outline: '#3a2600' });
        }
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  weaponHandleHits() {
    // Only the hero's BODY can hurt the hero. The hilt is inert unless you take a
    // hilt card (Hilt Spike / Weighted Pommel deal damage, Cracked Pact / Cursed
    // Grip make it brittle). Enemy body contact hurts the hero and takes thorns.
    if (this.state !== 'playing') return;
    const p = this.player;
    const stats = this.stats;
    const list = this.enemies;
    const hn = list.length;
    for (let hi = 0; hi < hn; hi++) {
      const e = list[hi];
      if (e.dead || e.state === 'spawn' || e.handleCd > 0) continue;
      const bodyTouch = distXY(e.x, e.y, p.x, p.y) < e.radius + p.radius + 1;
      // A foe that only brushes the arm or hand scratches it for 1/5 damage.
      const armTouch = !bodyTouch && this.limbHit(e.x, e.y, e.radius * 0.9);
      if (!bodyTouch && !armTouch) continue;
      e.handleCd = 0.95;
      if (p.inv > 0 || p.buffs.aegis > 0) continue;
      this.damagePlayer(e.damage, e.x, e.y, 'body', armTouch);
      // Thorns (boon / perk / armor / Rune of Thorns) hits anything that touches the hero.
      const thornSpell = (this.run.spells && this.run.spells.thorns) ? (10 + 5 * this.run.spells.thorns) * this.spellPowerMult() : 0;
      const thorns = (stats.thorns || 0) * this.elementPower() + thornSpell;
      if (thorns > 0 && !e.dead && this.state === 'playing') {
        const dx = e.x - p.x, dy = e.y - p.y, dl = Math.hypot(dx, dy) || 1;
        this.damageEnemy(e, thorns, e.x, e.y, dx / dl, dy / dl, 70, { fromThorns: true, quietAudio: true });
      }
      if (!e.solid && !e.dead) {
        const nx = e.x - p.x;
        const ny = e.y - p.y;
        const l = Math.hypot(nx, ny) || 1;
        e.kx += (nx / l) * 170;
        e.ky += (ny / l) * 170;
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /* ------------------------------------------------------------------ */
  /* Projectiles                                                         */
  /* ------------------------------------------------------------------ */

  updateProjectiles(dt) {
    const p = this.player;
    const w = this.weapon;
    const hr = w.headR * 0.82;
    // Parry circles: heads, plus the edge points of a blade weapon.
    const heads = this.weaponHeads();
    const list = this.projectiles;
    const pn = list.length;
    for (let pi = 0; pi < pn; pi++) {
      const pr = list[pi];
      if (pr.dead) continue;
      pr.age += dt;
      if (pr.warnCd > 0) pr.warnCd -= dt;
      if (pr.age >= pr.life) { pr.dead = true; continue; }
      if (pr.homing > 0 && pr.age < pr.homingTime) {
        const want = Math.atan2(p.y - pr.y, p.x - pr.x);
        const cur = Math.atan2(pr.vy, pr.vx);
        const diff = angDiff(want, cur);
        const turn = clamp(diff, -pr.homing * dt, pr.homing * dt);
        const na = cur + turn;
        const sp = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(na) * sp;
        pr.vy = Math.sin(na) * sp;
      }
      const ox = pr.x, oy = pr.y;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.angle = Math.atan2(pr.vy, pr.vx);
      pr.spin += dt * 7;

      if (pr.x < FIELD.x + pr.r || pr.x > FIELD.x2 - pr.r || pr.y < FIELD.y + pr.r || pr.y > FIELD.y2 - pr.r) {
        this.impactProjectile(pr, ox, oy, 'wall');
        continue;
      }
      let hitPillar = false;
      for (const o of this.obstacles) {
        if (distXY(pr.x, pr.y, o.x, o.y) < o.r + pr.r) {
          this.impactProjectile(pr, ox, oy, 'pillar');
          hitPillar = true;
          break;
        }
      }
      if (hitPillar) continue;

      // 1) Invincible weapon head parries the projectile (swept test).
      //    Heavy void shots pass straight through the weapon unless Void Breaker is owned.
      const rr = hr + pr.r;
      let parried = false;
      for (const h of heads) {
        if (segDistSq(h.px, h.py, h.x, h.y, pr.x, pr.y) < rr * rr) { parried = true; break; }
      }
      if (parried) {
        if (!pr.heavy || (this.stats.breakHeavy || 0) > 0) {
          this.parryProjectile(pr, ox, oy, false);
          continue;
        }
        if ((pr.warnCd || 0) <= 0) {
          pr.warnCd = 0.8;
          this.addText(pr.x, pr.y - 18, 'HEAVY SHOT!', '#c58cff', { size: 15, life: 0.6, vy: -30, outline: '#1a0b2e' });
          this.setNotice('HEAVY SHOT! Weapons cannot parry it. Dodge, or take Void Breaker.', 1.9, 'wipe', 'heavy-shot', true);
        }
      }

      // 2) Hero body and fragile handle can be hit while the hero is vulnerable.
      const vulnerable = p.inv <= 0 && p.buffs.aegis <= 0;
      if (vulnerable) {
        const pd = distXY(p.x, p.y, pr.x, pr.y);
        if (pd < p.radius + pr.r) {
          this.damagePlayer(pr.damage, pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04, 'projectile');
          this.impactProjectile(pr, ox, oy, 'player');
          continue;
        }
        // A shot that only clips the outstretched arm or hand does 1/5 damage.
        if (this.limbHit(pr.x, pr.y, pr.r)) {
          this.damagePlayer(pr.damage, pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04, 'projectile', true);
          this.impactProjectile(pr, ox, oy, 'limb');
          continue;
        }
      }
    }
    if (hasDead(this.projectiles)) this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  parryProjectile(pr, ox, oy, quiet = false) {
    if (pr.dead) return;
    pr.dead = true;
    const w = this.weapon;
    this.run.parries++;
    this.run.score += 15;
    w.spin = Math.min(1, w.spin + 0.05 + (this.stats.parrySpin || 0));
    w.hitFlash = Math.max(w.hitFlash, 0.14);
    // Duelist's Reflex perk: a parry grants a short damage boost (and a little swing speed).
    // Parries never pay raw gold: all coin income uses the normal gold rules.
    if ((this.stats.parryBoost || 0) > 0) this.addBoost('parry', { dmg: this.stats.parryBoost, omega: 0.1 }, 3);
    const col = pr.kind === 'orb' ? (pr.color || '#b388ff') : pr.kind === 'boulder' ? '#ffd166' : '#e9f2ff';
    const n = pr.kind === 'boulder' ? 13 : 9;
    this.addBurst(pr.x, pr.y, n, { color: col, speed: 270, size: pr.kind === 'boulder' ? 5 : 3.6, life: 0.4, spark: pr.kind !== 'orb', glow: true });
    this.addBurst(pr.x, pr.y, 4, { color: '#ffffff', speed: 130, size: 3, life: 0.22, glow: true });
    if (pr.kind === 'boulder') this.addRing(pr.x, pr.y, 44, '#ffd166', 0.24);
    this.addRing(pr.x, pr.y, 34, '#8ff5ff', 0.18);
    this.addImpact(pr.x, pr.y, Math.atan2(-pr.vy || 0, -pr.vx || 1), { color: '#9ff3ff', size: 42, life: 0.2, arc: 2.2, heavy: true });
    if (!quiet) {
      this.hitStop = Math.max(this.hitStop, 0.012);
      this.shake = Math.max(this.shake, 3);
      this.addText(pr.x, pr.y - 16, pr.kind === 'boulder' ? 'SMASH +1' : 'PARRY +1', '#8ff5ff', { size: 17, life: 0.65, outline: '#0e2a3a', pop: true });
      this.audio.parry();
    }
  }

  impactProjectile(pr, ox, oy, kind) {
    if (pr.dead) return;
    pr.dead = true;
    const col = pr.kind === 'orb' ? (pr.color || '#b388ff') : pr.kind === 'boulder' ? '#c9b28b' : '#e9dcb9';
    const x = clamp(pr.x - pr.vx * 0.03, FIELD.x + 2, FIELD.x2 - 2);
    const y = clamp(pr.y - pr.vy * 0.03, FIELD.y + 2, FIELD.y2 - 2);
    this.addBurst(x, y, kind === 'pillar' || kind === 'wall' ? 6 : 7, {
      color: kind === 'player' ? '#ffb454' : col,
      speed: 170, size: 3.4, life: 0.32, drag: 3, spark: pr.kind === 'arrow', glow: pr.kind === 'orb',
    });
    if (pr.kind === 'boulder' && (kind === 'pillar' || kind === 'wall')) {
      this.addBurst(x, y, 10, { color: '#b8a88a', speed: 230, size: 5, life: 0.45, drag: 2.6 });
      this.addRing(x, y, 36, '#c9b28b', 0.22);
    }
  }

  destroyAllProjectiles(withFx = true) {
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      pr.dead = true;
      if (withFx) {
        const col = pr.kind === 'orb' ? (pr.color || '#b388ff') : pr.kind === 'boulder' ? '#c9b28b' : '#e9dcb9';
        this.addBurst(pr.x, pr.y, 6, { color: col, speed: 170, size: 3.4, life: 0.35, glow: pr.kind === 'orb' });
      }
    }
    this.projectiles = [];
  }

  /* ------------------------------------------------------------------ */
  /* Magic abilities and friendly projectiles                            */
  /* ------------------------------------------------------------------ */

  updateFriendlyProjectiles(dt) {
    if (!this.friendlyProjectiles || !this.friendlyProjectiles.length) return;
    const fps = this.friendlyProjectiles;
    for (const pr of fps) {
      if (pr.dead) continue;
      pr.age += dt;
      if (pr.age >= pr.life) { pr.dead = true; continue; }
      if (pr.kind === 'ember') {
        // Home in on the nearest enemy.
        let tgt = null, bd = 1e9;
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          const d = distXY(pr.x, pr.y, e.x, e.y);
          if (d < bd) { bd = d; tgt = e; }
        }
        if (tgt) {
          const want = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          const na = cur + clamp(angDiff(want, cur), -5.5 * dt, 5.5 * dt);
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          pr.vx = Math.cos(na) * sp;
          pr.vy = Math.sin(na) * sp;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.spin = (pr.spin || 0) + dt * 9;
      if (pr.x < FIELD.x + pr.r || pr.x > FIELD.x2 - pr.r || pr.y < FIELD.y + pr.r || pr.y > FIELD.y2 - pr.r) {
        pr.dead = true;
        this.addBurst(pr.x, pr.y, 5, { color: pr.color, speed: 130, size: 3, life: 0.3, glow: true });
        continue;
      }
      let hit = false;
      if (pr.kind === 'wave') {
        // Duskfang crescent: cuts every foe it passes, up to its pierce count.
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn' || pr.hit.has(e.id)) continue;
          if (e.solid && !e.armorBroken) continue;
          if (distXY(pr.x, pr.y, e.x, e.y) < e.radius + pr.r + 4) {
            pr.hit.add(e.id);
            const l = Math.hypot(pr.vx, pr.vy) || 1;
            this.damageEnemy(e, pr.dmg, pr.x, pr.y, pr.vx / l, pr.vy / l, (pr.knock || 170) * (this.stats.knockMult || 1), { weaponHit: true, mult: 1.2, quietAudio: true, silentHitStop: true });
            this.addBurst(pr.x, pr.y, 5, { color: '#c9a8ff', speed: 190, size: 3.2, life: 0.28, glow: true });
            pr.pierce -= 1;
            if (pr.pierce <= 0) { pr.dead = true; break; }
          }
        }
        if (pr.dead) continue;
      } else {
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          if (distXY(pr.x, pr.y, e.x, e.y) < e.radius + pr.r + 2) {
            const l = Math.hypot(pr.vx, pr.vy) || 1;
            this.damageEnemy(e, pr.dmg, pr.x, pr.y, pr.vx / l, pr.vy / l, 140, { spell: true });
            this.addBurst(pr.x, pr.y, 8, { color: pr.color, speed: 190, size: 3.4, life: 0.32, glow: true });
            hit = true;
            break;
          }
        }
      }
      if (hit) { pr.dead = true; continue; }
      for (const o of this.obstacles) {
        if (o.dead) continue;
        if (distXY(pr.x, pr.y, o.x, o.y) < o.r + pr.r) {
          const W = this.weapon.def;
          const bonus = (this.stats.pillarMult || 1) * (W.bonusVs && W.bonusVs.pillar ? W.bonusVs.pillar : 1);
          this.damagePillar(o, pr.dmg * 0.5 * bonus, pr.x, pr.y);
          pr.dead = true;
          break;
        }
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
    if (hasDead(fps)) this.friendlyProjectiles = fps.filter((p) => !p.dead);
  }

  updateSpells(dt) {
    if (this.state !== 'playing') return;
    const p = this.player, stats = this.stats, S = this.run.spells || {};
    const lvl = (id) => S[id] || 0;
    // Cooldowns can never fall below 35% of their base time (about −65%).
    const sdt = dt * Math.max(0.35, stats.spellCdMult ?? 1);
    const spow = this.spellPowerMult(); // spell gear × hero level × weapon base growth

    // Ember Spark: automatic homing shots at the nearest enemy.
    const emberL = lvl('ember');
    if (emberL > 0) {
      this.spellCd.ember -= sdt;
      if (this.spellCd.ember <= 0) {
        let tgt = null, bd = 1e9;
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          const d = distXY(p.x, p.y, e.x, e.y);
          if (d < bd) { bd = d; tgt = e; }
        }
        if (tgt) {
          const a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
          const spd = 430;
          this.friendlyProjectiles.push({
            kind: 'ember', x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 8,
            dmg: (26 + 11 * (emberL - 1)) * spow, life: 3.2, age: 0, color: '#ffb347', dead: false, spin: 0,
          });
          this.addBurst(p.x, p.y, 5, { color: '#ffb347', speed: 140, size: 3, life: 0.25, glow: true });
          this.audio.shoot();
          this.spellCd.ember = Math.max(0.9, 2.2 - 0.16 * (emberL - 1));
        } else {
          this.spellCd.ember = 0.25;
        }
      }
    }

    // Chain Lightning: zaps the nearest foe, then arcs to nearby foes.
    const boltL = lvl('bolt');
    if (boltL > 0) {
      this.spellCd.bolt -= sdt;
      if (this.spellCd.bolt <= 0) {
        let tgt = null, bd = 1e9;
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          const d = distXY(p.x, p.y, e.x, e.y);
          if (d < bd) { bd = d; tgt = e; }
        }
        if (tgt && bd < 560) {
          const dmg = (26 + 11 * (boltL - 1)) * spow;
          const arcs = 1 + Math.floor((boltL - 1) / 2);
          this.addRing(tgt.x, tgt.y, 44, '#ffe66d', 0.28);
          this.addBurst(tgt.x, tgt.y, 8, { color: '#ffe66d', speed: 190, size: 3.2, life: 0.3, glow: true });
          const nx = (tgt.x - p.x) / (bd || 1), ny = (tgt.y - p.y) / (bd || 1);
          this.damageEnemy(tgt, dmg, tgt.x, tgt.y, nx, ny, 60, { spell: true, quietAudio: true });
          const near = this.enemies
            .filter((o) => o !== tgt && !o.dead && o.state !== 'spawn' && distXY(o.x, o.y, tgt.x, tgt.y) < 200)
            .sort((a, b) => distXY(a.x, a.y, tgt.x, tgt.y) - distXY(b.x, b.y, tgt.x, tgt.y))
            .slice(0, arcs);
          for (const o of near) {
            this.addRing(o.x, o.y, 36, '#ffe66d', 0.26);
            this.addBurst(o.x, o.y, 6, { color: '#ffe66d', speed: 170, size: 3, life: 0.28, glow: true });
            this.damageEnemy(o, dmg * 0.7, o.x, o.y, 0, 0, 0, { spell: true, quietAudio: true, silentHitStop: true });
          }
          this.audio.cast();
          if (hasDead(this.enemies)) this.pruneDead();
          this.spellCd.bolt = Math.max(1.3, 2.9 - 0.22 * (boltL - 1));
        } else {
          this.spellCd.bolt = 0.25;
        }
      }
    }

    // Frost Halo: enemies close to the hero are slowed. A stronger chill from
    // gear or Banshee Veil is never overwritten by the weaker aura.
    const frostL = lvl('frost');
    if (frostL > 0) {
      const R = 130 + 20 * (frostL - 1);
      const slowMult = clamp(0.62 - 0.06 * (frostL - 1), 0.4, 0.8);
      for (const e of this.enemies) {
        if (e.dead || e.state === 'spawn') continue;
        if (distXY(p.x, p.y, e.x, e.y) < R + e.radius * 0.5) {
          e.slowMult = Math.min(e.slowMult ?? 1, slowMult);
          e.slowT = Math.max(e.slowT || 0, 0.25);
        }
      }
    }

    // Starfall: calls a falling star onto the thickest group of foes.
    const meteorL = lvl('meteor');
    if (meteorL > 0) {
      this.spellCd.meteor = (this.spellCd.meteor ?? 1.5) - sdt;
      if (this.spellCd.meteor <= 0) {
        const R = 100 + 14 * (meteorL - 1);
        const target = this.findStarfallTarget(R);
        if (target) {
          this.strikes.push({
            x: target.x, y: target.y, r: R, delay: 0.62, t: 0,
            dmg: (60 + 20 * (meteorL - 1)) * spow, color: '#ffd166',
          });
          this.spellCd.meteor = Math.max(2.6, 5.4 - 0.45 * (meteorL - 1));
          this.audio.telegraph(false);
        } else {
          this.spellCd.meteor = 0.3;
        }
      }
    }

    // Guard Ward: stores charges that fully block the next hits.
    const wardL = lvl('ward');
    if (wardL > 0) {
      const maxC = 1 + Math.floor((wardL - 1) / 2);
      this.spellCd.ward -= sdt;
      if (this.spellCd.ward <= 0 && (p.wardCharges || 0) < maxC) {
        p.wardCharges = (p.wardCharges || 0) + 1;
        this.spellCd.ward = Math.max(4.5, 8 - 1.2 * (wardL - 1));
        this.addRing(p.x, p.y, 52, '#62e6ff', 0.35);
        this.addBurst(p.x, p.y, 8, { color: '#62e6ff', speed: 130, size: 3, life: 0.35, glow: true });
      }
    }

    // Rift Pulse: periodic shockwave that hurts enemies, pillars and clears shots.
    const pulseL = lvl('pulse');
    if (pulseL > 0) {
      this.spellCd.pulse -= sdt;
      if (this.spellCd.pulse <= 0) {
        const R = 150 + 20 * (pulseL - 1);
        const dmg = (30 + 12 * (pulseL - 1)) * spow;
        let any = false;
        this.addRing(p.x, p.y, R, '#8ff5ff', 0.4);
        this.addBurst(p.x, p.y, 14, { color: '#8ff5ff', speed: 300, size: 3.6, life: 0.4, glow: true });
        for (const e of this.enemies.slice()) {
          if (e.dead || e.state === 'spawn') continue;
          const d = distXY(p.x, p.y, e.x, e.y) || 1;
          if (d <= R + e.radius) {
            const nx = (e.x - p.x) / d, ny = (e.y - p.y) / d;
            this.damageEnemy(e, dmg, e.x, e.y, nx, ny, e.solid ? 0 : 220, { spell: true, quietAudio: true });
            any = true;
          }
        }
        this.updateShockwavePillars(p, R, dmg * 0.6);
        for (const pr of this.projectiles.slice()) {
          if (pr.dead || distXY(p.x, p.y, pr.x, pr.y) > R) continue;
          // Heavy void shots still need Void Breaker; the pulse cannot parry them for free.
          if (pr.heavy && !(this.stats.breakHeavy > 0)) continue;
          this.parryProjectile(pr, pr.x, pr.y, true);
        }
        if (any) this.audio.cast();
        this.spellCd.pulse = Math.max(4, 7 - 0.6 * (pulseL - 1));
      }
    }

    // Whirl Aura: steady damage to anything that hugs the hero.
    const auraL = lvl('aura');
    if (auraL > 0) {
      this.spellCd.aura -= sdt;
      if (this.spellCd.aura <= 0) {
        this.spellCd.aura = 0.55;
        const R = 66 + 9 * (auraL - 1);
        const dmg = (11 + 6 * (auraL - 1)) * spow;
        for (const e of this.enemies.slice()) {
          if (e.dead || e.state === 'spawn') continue;
          if (distXY(p.x, p.y, e.x, e.y) < R + e.radius * 0.6) {
            const dx = e.x - p.x, dy = e.y - p.y, dl = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, dmg, e.x, e.y, dx / dl, dy / dl, 0, { spell: true, quietAudio: true, noKnock: true });
          }
        }
      }
    }

    // Grave Bloom: bursts queued by kills pop here, at most 12 per frame.
    if (this.bloomQueue.length) {
      const bursts = this.bloomQueue.splice(0, 12);
      for (const b of bursts) {
        const R = 84 + 11 * (b.lvl - 1);
        const dmg = (17 + 7 * (b.lvl - 1)) * spow;
        this.addRing(b.x, b.y, R, '#ff7fd0', 0.34, true);
        this.addBurst(b.x, b.y, 8, { color: '#ff7fd0', speed: 170, size: 3.4, life: 0.36, drag: 2.4, glow: true });
        for (const o of this.enemies.slice()) {
          if (o.dead || o.state === 'spawn') continue;
          const d = distXY(b.x, b.y, o.x, o.y) || 1;
          if (d <= R + o.radius * 0.7) {
            this.damageEnemy(o, dmg, o.x, o.y, (o.x - b.x) / d, (o.y - b.y) / d, 40, { spell: true, quietAudio: true, silentHitStop: true });
          }
        }
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /* ------------------------- new spell & item helpers ------------------------- */

  /** Densest group of foes for Starfall: the foe with the most neighbours in reach. */
  findStarfallTarget(R) {
    let best = null, bestScore = 0;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      let score = 0;
      for (const o of this.enemies) {
        if (o.dead || o.state === 'spawn') continue;
        if (distXY(e.x, e.y, o.x, o.y) <= R + o.radius * 0.6) score += o.boss ? 2 : 1;
      }
      if (score > bestScore || (score === bestScore && best && e.hp > best.hp)) { bestScore = score; best = e; }
    }
    return best;
  }

  /** Advance Starfall markers; impact fires once when the delay runs out. */
  updateStrikes(dt) {
    if (!this.strikes || !this.strikes.length) return;
    for (const s of this.strikes) {
      const before = s.t;
      s.t += dt;
      if (before < s.delay && s.t >= s.delay) this.starfallImpact(s);
    }
    this.strikes = this.strikes.filter((s) => s.t < s.delay + 0.34);
  }

  starfallImpact(s) {
    this.shake = Math.max(this.shake, 10);
    this.addRing(s.x, s.y, s.r, '#ffd166', 0.45, true);
    this.addRing(s.x, s.y, s.r * 0.6, '#fff1c4', 0.35);
    this.addBurst(s.x, s.y, 26, { color: '#ffd166', speed: 360, size: 4.8, life: 0.55, drag: 2.4, glow: true });
    this.addBurst(s.x, s.y, 10, { color: '#fff3c4', speed: 240, size: 3.2, life: 0.4, spark: true, glow: true });
    this.audio.quake();
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn') continue;
      const d = distXY(s.x, s.y, e.x, e.y) || 1;
      if (d <= s.r + e.radius * 0.6) {
        const nx = (e.x - s.x) / d, ny = (e.y - s.y) / d;
        this.damageEnemy(e, s.dmg, e.x, e.y, nx, ny, e.boss ? 120 : 260, { spell: true, quietAudio: true });
      }
    }
    for (const o of this.obstacles.slice()) {
      if (!o.dead && distXY(s.x, s.y, o.x, o.y) <= s.r + o.r * 0.5) {
        this.damagePillar(o, s.dmg * 0.8 * (this.stats.pillarMult || 1), s.x, s.y);
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /** Razor Dash: the hero's dash cuts every foe it passes through (once each). */
  dashCut() {
    const p = this.player;
    const lvl = this.run.spells.bladestep || 1;
    const dmg = (16 + 8 * (lvl - 1)) * this.spellPowerMult();
    let cut = false;
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn' || this.dashHit.has(e.id)) continue;
      if (e.solid && !e.armorBroken) continue;
      if (distXY(p.x, p.y, e.x, e.y) > p.radius + e.radius + 16) continue;
      this.dashHit.add(e.id);
      this.damageEnemy(e, dmg, p.x, p.y, p.dashX, p.dashY, 120, { spell: true, quietAudio: true, silentHitStop: true });
      this.addBurst(e.x, e.y, 7, { color: '#c9ecff', speed: 230, size: 3.2, life: 0.28, spark: true, glow: true, dirX: p.dashX, dirY: p.dashY, spread: 0.6 });
      this.addImpact(e.x, e.y, Math.atan2(p.dashY, p.dashX), { color: '#c9ecff', size: 46, life: 0.19, arc: 2.0, heavy: true });
      cut = true;
    }
    if (cut) this.audio.slice();
    if (cut && hasDead(this.enemies)) this.pruneDead();
  }

  /** Dusk Shard: a clean direction change throws a cutting burst around the hero. */
  reversalBurst() {
    const p = this.player;
    const R = 118;
    const dmg = this.weaponDamage(this.weapon.damageMult(this.stats) * (this.stats.revBurst || 0));
    this.revBurstCd = 0.7;
    this.addRing(p.x, p.y, R, '#ffd166', 0.34, true);
    this.addBurst(p.x, p.y, 12, { color: '#ffe08a', speed: 300, size: 4, life: 0.36, spark: true, glow: true });
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn') continue;
      const d = distXY(p.x, p.y, e.x, e.y) || 1;
      if (d <= R + e.radius * 0.6) {
        this.damageEnemy(e, dmg, e.x, e.y, (e.x - p.x) / d, (e.y - p.y) / d, 150 * (this.stats.knockMult || 1), { mult: 1.2, quietAudio: true });
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /** Magma Core: erupts in fire when the hero is hurt (2s cooldown). */
  hurtNova() {
    const p = this.player;
    const R = 128;
    const dmg = 26 * (this.stats.hurtNova || 1) * this.elementPower() * this.tempDmg();
    this.novaCd = 2;
    this.addRing(p.x, p.y, R, '#ff8a3d', 0.4, true);
    this.addBurst(p.x, p.y, 18, { color: '#ff9f43', speed: 320, size: 4.4, life: 0.45, drag: 2.4, glow: true });
    this.shake = Math.max(this.shake, 8);
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn') continue;
      const d = distXY(p.x, p.y, e.x, e.y) || 1;
      if (d <= R + e.radius * 0.6) {
        this.damageEnemy(e, dmg, e.x, e.y, (e.x - p.x) / d, (e.y - p.y) / d, 220 * (this.stats.knockMult || 1), { mult: 1.2, quietAudio: true });
        if (!e.dead) { e.burnT = Math.max(e.burnT || 0, 3); e.burnDps = Math.max(e.burnDps || 0, 8 * this.elementPower()); }
      }
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /** Bone Caller summon: raises up to sm.count Risen Bones near the caster. */
  necroSummon(e) {
    const sm = e.def.summon;
    this.addRing(e.x, e.y, 110, '#7dffb2', 0.5);
    this.addText(e.x, e.y - e.radius - 26, 'RISE!', '#9dffb2', { size: 21, life: 0.9, outline: '#0c3520' });
    this.audio.telegraph(false);
    const max = sm.max ?? 2;
    const have = this.enemies.filter((x) => !x.dead && x.type === sm.type).length;
    const n = Math.min(sm.count ?? 2, Math.max(0, max - have));
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), rr = e.radius + 30 + i * 22;
      const x = clamp(e.x + Math.cos(a) * rr, FIELD.x + 30, FIELD.x2 - 30);
      const y = clamp(e.y + Math.sin(a) * rr, FIELD.y + 30, FIELD.y2 - 30);
      const add = this.spawnEnemyAt(sm.type, x, y, { summoned: true });
      add.spawnGreen = true;
      add.cd = 0.7;
      this.addBurst(x, y, 10, { color: '#7dffb2', speed: 170, size: 3.4, life: 0.4, glow: true });
    }
    e.summonCd = sm.cooldown;
  }

  /** Item and weapon procs that ride on real weapon hits (never on shield-blocked ones). */
  weaponHitProcs(e, h, mult, dmg, force, w = this.weapon) {
    const stats = this.stats, W = w.def;
    if (!e || !h) return;
    // Thunder Bell: every 4th weapon hit stuns the foe it lands on.
    if ((stats.echoStun || 0) > 0) {
      this.echoHits = (this.echoHits || 0) + 1;
      if (this.echoHits % 4 === 0 && !e.dead) {
        const stun = (stats.echoStun || 0) * (e.boss ? 0.35 : 1);
        e.stun = Math.max(e.stun || 0, stun);
        this.addRing(e.x, e.y, 58, '#ffe066', 0.3);
        this.addBurst(e.x, e.y, 8, { color: '#ffe066', speed: 200, size: 3.4, life: 0.3, glow: true });
        this.addText(e.x, e.y - e.radius - 34, 'STUNNED!', '#ffe066', { size: 17, life: 0.75, outline: '#3a2600', pop: true });
        this.audio.parry();
      }
    }
    // Twin Fang: a chance to strike a second time for half damage.
    if ((stats.doubleStrike || 0) > 0 && !e.dead && Math.random() < stats.doubleStrike) {
      const second = dmg * 0.5;
      this.damageEnemy(e, second, h.x, h.y, 0, 0, 60, { weaponHit: true, mult: mult * 0.5, spin: w.spin, tier: w.tier().id, quietAudio: true, silentHitStop: true });
      this.addBurst(h.x, h.y, 6, { color: '#b9ffb0', speed: 220, size: 3.2, life: 0.28, spark: true, glow: true });
      if (!e.dead) this.applyWeaponElements(e, second);
    }
    // Rumble Mallet: INFERNO hits release a shock ring around the impact.
    if (W.quakeRing && w.spin >= 0.68 && this.weaponBooms.quake <= 0) {
      const q = W.quakeRing;
      const R = q.radius;
      const qdmg = this.weaponDamage(w.damageMult(stats) * q.mult * (stats.quakeMult || 1), 1, w);
      this.weaponBooms.quake = q.cd * (stats.quakeCdMult ?? 1);
      this.addRing(h.x, h.y, R, '#ff9f43', 0.42, true);
      this.addRing(h.x, h.y, R * 0.62, '#ffd166', 0.34);
      this.addBurst(h.x, h.y, 14, { color: '#ffb347', speed: 340, size: 4.4, life: 0.4, drag: 2.6, glow: true });
      this.addText(h.x, h.y - 34, 'QUAKE!', '#ffb347', { size: 19, life: 0.7, outline: '#3a1a00', pop: true });
      this.shake = Math.max(this.shake, 9);
      this.audio.quake();
      for (const o of this.enemies.slice()) {
        if (o === e || o.dead || o.state === 'spawn') continue;
        const d = distXY(h.x, h.y, o.x, o.y) || 1;
        if (d <= R + o.radius * 0.6) {
          this.damageEnemy(o, qdmg, o.x, o.y, (o.x - h.x) / d, (o.y - h.y) / d, o.boss ? q.knock * 0.2 : q.knock * (stats.knockMult || 1), { mult: 1.2, quietAudio: true, silentHitStop: true });
        }
      }
    }
    // Duskfang Glaive: 50%+ momentum hits launch a piercing crescent wave.
    if (W.wave && w.spin >= W.wave.minSpin && this.weaponBooms.wave <= 0) {
      const wv = W.wave;
      const vx = w.headVel.x, vy = w.headVel.y;
      const a = Math.hypot(vx, vy) > 25 ? Math.atan2(vy, vx) : Math.atan2(e.y - this.player.y, e.x - this.player.x);
      const wdmg = this.weaponDamage(w.damageMult(stats) * wv.mult * (stats.waveMult || 1), 1, w);
      this.weaponBooms.wave = wv.cd;
      this.friendlyProjectiles.push({
        kind: 'wave', x: h.x, y: h.y, vx: Math.cos(a) * wv.speed, vy: Math.sin(a) * wv.speed,
        r: 22, angle: a, dmg: wdmg, pierce: wv.pierce + (stats.wavePierce || 0), knock: wv.knock,
        life: wv.life, maxLife: wv.life, age: 0, color: '#b388ff', dead: false, spin: 0, hit: new Set(),
      });
      this.addBurst(h.x, h.y, 8, { color: '#c9a8ff', speed: 240, size: 3.6, life: 0.32, glow: true });
      this.audio.swing();
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  updateShockwavePillars(p, R, dmg) {
    for (const o of this.obstacles.slice()) {
      if (o.dead) continue;
      if (distXY(p.x, p.y, o.x, o.y) <= R + o.r * 0.5) {
        const W = this.weapon.def;
        const bonus = (this.stats.pillarMult || 1) * (W.bonusVs && W.bonusVs.pillar ? W.bonusVs.pillar : 1);
        this.damagePillar(o, dmg * bonus, p.x, p.y);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pickups, XP and power-ups                                           */
  /* ------------------------------------------------------------------ */

  addPickup(kind, x, y, value = 0, scatter = true, ptype = null) {
    const a = rand(0, TAU);
    const sp = scatter ? rand(70, 190) : rand(25, 80);
    const pk = {
      kind, x: clamp(x, FIELD.x + 18, FIELD.x2 - 18), y: clamp(y, FIELD.y + 18, FIELD.y2 - 18),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, value, ptype,
      r: kind === 'power' ? 17 : kind === 'coin' ? 9 : 7,
      age: 0, life: kind === 'power' ? 16 : 0, phase: rand(0, TAU), dead: false,
    };
    this.pickups.push(pk);
    return pk;
  }

  /**
   * Roll a power-up type from a weighted table (percent).
   * - Healing is about 1/5 as likely as before (6% normally, 11% when HP is low).
   * - Strong effects are rarer, weaker ones more common: Aegis 8% (was 21-25%),
   *   Quake 9% (was 24%), Frenzy 12% (was 22%).
   * - The rest of the roll (about 61-65%) drops no power-up, so other powerful
   *   pickups appear about half as often as before.
   * - Bosses always drop from their own table (heal 8-16%), plus one normal roll.
   * Returns null when nothing drops.
   */
  pickPowerType(opts = {}) {
    const ratio = this.player.hp / this.stats.maxHp;
    const low = ratio < 0.4;
    const r = Math.random() * 100;
    const table = opts.boss
      ? (low
        ? [['heal', 16], ['frenzy', 36], ['quake', 26], ['aegis', 22]]
        : [['heal', 8], ['frenzy', 38], ['quake', 30], ['aegis', 24]])
      : (low
        ? [['heal', 11], ['frenzy', 12], ['quake', 9], ['aegis', 7]]
        : [['heal', 6], ['frenzy', 12], ['quake', 9], ['aegis', 8]]);
    let acc = 0;
    for (const [type, w] of table) {
      acc += w;
      if (r < acc) return type;
    }
    return null;
  }

  /**
   * Chance that a light (interruptible) foe spawns as a Reinforced variant, which
   * glows steel-blue and cannot have its attacks interrupted. World 1 has none;
   * the odds rise with each later world (+8% a world) and each level in a world (+4%).
   * Endless mode: +4% per Endless level, up to 55%.
   */
  reinforceChance() {
    if (this.isEndless()) return Math.min(0.75, 0.48 + 0.035 * Math.max(1, (this.level || 1) - STORY_LEVELS));
    const lvl = Math.max(1, this.level || 1);
    const wi = Math.max(0, worldForLevel(lvl).id - 1);
    const li = Math.max(1, levelInWorld(lvl));
    if (wi === 0) return 0;
    return Math.min(0.6, 0.04 + 0.08 * (wi - 1) + 0.04 * (li - 1));
  }

  updatePickups(dt) {
    const p = this.player;
    const stats = this.stats;
    const pkList = this.pickups;
    const pkn = pkList.length;
    for (let pki = 0; pki < pkn; pki++) {
      const pk = pkList[pki];
      if (pk.dead) continue;
      pk.age += dt;
      pk.vx = damp(pk.vx, 0, 4.5, dt);
      pk.vy = damp(pk.vy, 0, 4.5, dt);
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = Math.hypot(dx, dy) || 1;
      const clearing = this.state === 'clearing';
      if (pk.kind === 'power') {
        if (pk.age >= pk.life) { pk.dead = true; continue; }
        if (clearing || d < 38 + stats.magnet * 0.45) {
          const sp = clearing ? 520 : 280;
          pk.vx = damp(pk.vx, (dx / d) * sp, 10, dt);
          pk.vy = damp(pk.vy, (dy / d) * sp, 10, dt);
        }
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        pk.x = clamp(pk.x, FIELD.x + 16, FIELD.x2 - 16);
        pk.y = clamp(pk.y, FIELD.y + 16, FIELD.y2 - 16);
        if (d < p.radius + pk.r + 2) this.collectPickup(pk, clearing);
      } else {
        if (clearing || d < stats.magnet) {
          const near = 1 - clamp(d / stats.magnet, 0, 1);
          const sp = clearing ? 720 : 480 + near * 140;
          pk.vx = damp(pk.vx, (dx / d) * sp, 10 + near * 8, dt);
          pk.vy = damp(pk.vy, (dy / d) * sp, 10 + near * 8, dt);
        }
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        pk.x = clamp(pk.x, FIELD.x + 12, FIELD.x2 - 12);
        pk.y = clamp(pk.y, FIELD.y + 12, FIELD.y2 - 12);
        if (d < 25) this.collectPickup(pk, clearing);
      }
    }
    if (hasDead(this.pickups)) this.pickups = this.pickups.filter((pk) => !pk.dead);
  }

  collectPickup(pk, silent = false) {
    if (pk.dead) return;
    pk.dead = true;
    if (pk.kind === 'coin') {
      this.run.coins += pk.value;
      if (!silent) this.audio.coin();
      if (!silent) this.addText(pk.x, pk.y - 14, `+${pk.value}`, '#ffd166', { size: 15, outline: '#3a2500', life: 0.58, vy: -40 });
      this.addBurst(pk.x, pk.y, silent ? 2 : 3, { color: '#ffd166', speed: 85, size: 2.5, life: 0.26, glow: true });
      // Gold Rush perk: each coin picked up gives a short damage boost (max 10 stacks).
      const p = this.player;
      if ((this.stats.goldRush || 0) > 0) { p.goldRushN = Math.min(10, (p.goldRushN || 0) + 1); p.goldRushT = 3; }
    } else if (pk.kind === 'power') {
      this.applyPowerup(pk.ptype, pk.x, pk.y);
    }
  }

  applyPowerup(ptype, x, y) {
    const p = this.player;
    const stats = this.stats;
    const def = POWERUPS[ptype];
    if (!def) return;
    if (ptype === 'heal') {
      // Healing pickups restore a flat 25 HP (stronger with healing bonuses).
      const amt = Math.round(25 * stats.healMult);
      p.hp = Math.min(stats.maxHp, p.hp + amt);
      this.addText(p.x, p.y - 54, `+${amt} HP`, '#7dff9b', { size: 25, life: 1.05, outline: '#0c3018' });
      this.addBurst(p.x, p.y, 18, { color: '#7dff9b', speed: 180, size: 4, life: 0.6, glow: true });
    } else if (ptype === 'frenzy') {
      this.weapon.spin = 1;
      p.buffs.frenzy = 8;
      this.addText(p.x, p.y - 54, 'FRENZY!', '#ffb347', { size: 27, life: 1.15, outline: '#3a1800' });
      this.setNotice('FRENZY! Fills momentum. +8% max swing speed for 8s.', 2.0, 'info', 'pickup:frenzy', true);
      this.addRing(p.x, p.y, 86, '#ffb347', 0.42);
      this.addBurst(p.x, p.y, 18, { color: '#ffb347', speed: 220, size: 4, life: 0.5, glow: true });
      this.audio.crit();
    } else if (ptype === 'aegis') {
      p.buffs.aegis = 6;
      this.addText(p.x, p.y - 54, 'AEGIS!', '#62e6ff', { size: 27, life: 1.15, outline: '#05283a' });
      this.setNotice('AEGIS! No damage for 6s.', 2.0, 'info', 'pickup:aegis', true);
      this.addRing(p.x, p.y, 92, '#62e6ff', 0.45);
      this.addBurst(p.x, p.y, 18, { color: '#62e6ff', speed: 200, size: 4, life: 0.5, glow: true });
    } else if (ptype === 'quake') {
      this.addText(p.x, p.y - 54, 'QUAKE!', '#ffd166', { size: 27, life: 1.15, outline: '#3a2600' });
      this.setNotice('QUAKE! Blasts nearby foes and destroys nearby shots.', 2.0, 'info', 'pickup:quake', true);
      this.triggerQuake(p.x, p.y);
    }
    this.audio.powerup();
  }

  triggerQuake(x, y) {
    const R = 245;
    this.shake = Math.max(this.shake, 16);
    this.hitStop = Math.max(this.hitStop, 0.05);
    this.addRing(x, y, R, '#ffd166', 0.55, true);
    this.addRing(x, y, R * 0.65, '#ffb347', 0.42);
    this.addBurst(x, y, 30, { color: '#ffd166', speed: 520, size: 5, life: 0.6, drag: 2.2, glow: true });
    this.audio.quake();
    for (const e of this.enemies.slice()) {
      if (e.dead || e.state === 'spawn') continue;
      const d = distXY(x, y, e.x, e.y) || 1;
      if (d <= R + e.radius) {
        const nx = (e.x - x) / d;
        const ny = (e.y - y) / d;
        const dmg = (34 + this.wave * 4) * (e.boss ? 1.25 : 1);
        e.hitMainT = Math.max(e.hitMainT || 0, 0.35);
        e.hitMain2T = Math.max(e.hitMain2T || 0, 0.35);
        e.hitOffT = Math.max(e.hitOffT || 0, 0.35);
        e.hitOff2T = Math.max(e.hitOff2T || 0, 0.35);
        this.damageEnemy(e, dmg, e.x, e.y, nx, ny, e.solid ? 0 : 480, { fromQuake: true, quietAudio: true });
      }
    }
    for (const pr of this.projectiles.slice()) {
      if (pr.dead) continue;
      if (distXY(x, y, pr.x, pr.y) <= R) this.parryProjectile(pr, pr.x, pr.y, true);
    }
    if (hasDead(this.enemies)) this.pruneDead();
  }

  /* ------------------------------------------------------------------ */
  /* Shop                                                                */
  /* ------------------------------------------------------------------ */

  /** Apply gear mods (+1) or remove them (-1). */
  applyMods(mods, sign) {
    if (!mods) return;
    const s = this.stats, p = this.player;
    for (const [k, v] of Object.entries(mods)) {
      if (k === 'maxHp') {
        // Passive max-HP gear changes only the cap. It never heals on equip and
        // never deals damage on remove (v may be negative, e.g. Glass Cannon).
        if (sign > 0) s.maxHp += v; else s.maxHp = Math.max(10, s.maxHp - v);
        if (p) p.hp = Math.min(p.hp, s.maxHp);
      } else if (k === 'reversalKeep') {
        s.reversalKeep = clamp((s.reversalKeep ?? 0.8) + sign * v, 0, 0.98);
      } else {
        s[k] = (s[k] || 0) + sign * v;
      }
    }
    s.reversalWindow = Math.max(0.2, s.reversalWindow ?? 0.5);
    s.clankWindow = Math.max(0.1, s.clankWindow ?? 0.4);
    s.reversalBonus = Math.max(0.05, s.reversalBonus ?? 0.25);
    this.normalizeHealth();
  }

  /** Max HP and current health are always whole numbers (health never sits above max HP). */
  normalizeHealth() {
    const s = this.stats, p = this.player;
    if (!s) return;
    s.maxHp = Math.max(10, Math.round(s.maxHp || 10));
    if (p) {
      // Shop and upgrade changes never leave a living hero at 0 HP.
      const cur = Number.isFinite(p.hp) ? p.hp : s.maxHp;
      p.hp = clamp(Math.round(cur), 1, s.maxHp);
      if (!Number.isFinite(p.healAcc)) p.healAcc = 0;
    }
  }

  /** Rarity + level info of a piece of gear: { r: rarityId, lvl: 1..5 }. */
  gearInfo(id) {
    const gi = this.run.gearInfo && this.run.gearInfo[id];
    if (!gi) return { r: 'common', lvl: 1 };
    if (typeof gi === 'string') return { r: gi, lvl: 1 };
    return { r: RARITY_BY_ID[gi.r] ? gi.r : 'common', lvl: Math.max(1, gi.lvl || 1) };
  }

  /** Real mods of one equipped piece: rarity and gear level already worked in. */
  gearMods(id) {
    const def = GEAR_BY_ID[id];
    if (!def) return {};
    const gi = this.gearInfo(id);
    return gearModsFor(def, gi.r, gi.lvl);
  }

  /** How many item slots the hero has (starts at 3, Deep Pockets adds more). */
  itemSlots() {
    return Math.max(BASE_ITEM_SLOTS, Math.min(MAX_ITEM_SLOTS, Math.round(this.stats.itemSlots || BASE_ITEM_SLOTS)));
  }

  /** Equip armor or an item. Armor always fills its own slot (chest, head, gloves).
   *  A piece you already own is upgraded (+20% bonus per level, max level 5).
   *  Items need a free slot; when full, replaceIndex picks the piece to drop. */
  equipGear(kind, id, replaceIndex = -1, rarity = 'common') {
    const def = GEAR_BY_ID[id];
    if (!def) return null;
    const list = kind === 'armor' ? this.run.armor : this.run.items;
    const info = (this.run.gearInfo = this.run.gearInfo || {});
    if (list.includes(id)) {
      const gi = this.gearInfo(id);
      const curLvl = gi.lvl || 1;
      const curR = gi.r || 'common';
      if (gearIsFixed(def) || curLvl >= GEAR_MAX_LEVEL) return { def, replaced: null, upgraded: false, maxed: true, lvl: curLvl, rarity: curR };
      const nextR = betterRarity(curR, RARITY_BY_ID[rarity] ? rarity : curR);
      this.applyMods(gearModsFor(def, curR, curLvl), -1);
      info[id] = { r: nextR, lvl: curLvl + 1 };
      this.applyMods(this.gearMods(id), 1);
      return { def, replaced: null, upgraded: true, lvl: info[id].lvl, rarity: nextR, rarityUp: nextR !== curR };
    }
    let replaced = null;
    let idx = -1;
    if (kind === 'armor') {
      idx = list.findIndex((x) => (GEAR_BY_ID[x] || {}).slot === (def.slot || 'chest'));
    } else if (list.length >= this.itemSlots()) {
      idx = (replaceIndex >= 0 && replaceIndex < list.length) ? replaceIndex : 0;
    }
    if (idx >= 0) {
      const oldId = list[idx];
      const oldDef = GEAR_BY_ID[oldId];
      if (oldDef) this.applyMods(this.gearMods(oldId), -1);
      replaced = oldDef ? oldDef.name : oldId;
      delete info[oldId];
      list.splice(idx, 1);
    }
    list.push(id);
    info[id] = { r: RARITY_BY_ID[rarity] ? rarity : 'common', lvl: 1 };
    this.applyMods(this.gearMods(id), 1);
    return { def, replaced };
  }

  equipWeapon(id, rarity = 'common', startLevel = 1) {
    const W = WEAPONS[id];
    if (!W) return false;
    this.run.weapon = id;
    this.run.weaponLevel = Math.max(1, Math.min(WEAPON_MAX_LEVEL, Math.floor(startLevel || 1)));
    this.run.weaponRarity = RARITY_BY_ID[rarity] ? rarity : 'common';
    this.weapon.setType(id, this.stats, this.player);
    const p = this.player;
    this.addRing(p.x, p.y, 70, W.color, 0.4);
    this.addBurst(p.x, p.y, 14, { color: W.color, speed: 220, size: 4, life: 0.5, glow: true });
    this.addText(p.x, p.y - 50, `${W.name.toUpperCase()}!`, W.color, { size: 23, life: 1.2, outline: '#2a123a' });
    return true;
  }

  /** Twin Wield: do you own the Mythic Twin Wield perk? */
  hasTwinWield() { return !!(this.run && this.run.perks && this.run.perks.p_twinwield > 0); }

  /** Twin Wield: put a weapon in the free off-hand slot. */
  equipOffhand(id, rarity = 'common', startLevel = 1) {
    const W = WEAPONS[id];
    if (!W) return false;
    this.run.weapon2 = id;
    this.run.weapon2Level = Math.max(1, Math.min(WEAPON_MAX_LEVEL, Math.floor(startLevel || 1)));
    this.run.weapon2Rarity = RARITY_BY_ID[rarity] ? rarity : 'common';
    this.syncOffhand(true);
    const p = this.player;
    if (this.offhand) {
      this.offhand.angle = (this.weapon.angle || 0) + Math.PI;
      this.addRing(p.x, p.y, 70, W.color, 0.4);
      this.addBurst(p.x, p.y, 14, { color: W.color, speed: 220, size: 4, life: 0.5, glow: true });
    }
    this.addText(p.x, p.y - 50, `${W.name.toUpperCase()} · OFF-HAND!`, W.color, { size: 21, life: 1.2, outline: '#2a123a' });
    return true;
  }

  /** Keep the off-hand Weapon instance in step with the run's second weapon. */
  syncOffhand(reset = false) {
    const id = this.run && this.run.weapon2;
    const ok = this.hasTwinWield() && id && WEAPONS[id] && this.player && this.stats && this.weapon;
    if (!ok) { this.offhand = null; return; }
    if (!this.offhand) {
      this.offhand = new Weapon();
      reset = true;
    }
    if (this.offhand.type !== id || reset) {
      this.offhand.angle = (this.weapon.angle || -Math.PI / 2) + Math.PI;
      this.offhand.setType(id, this.stats, this.player);
      this.offhand.angle = (this.weapon.angle || -Math.PI / 2) + Math.PI;
      this.offhand.update(0.001, 0, this.stats, { player: this.player, snap: true });
    }
  }

  /** Which hand should get the next forge? Lower level first, main on a tie;
   *  a maxed main sends the forge to the off-hand. Null when both are maxed. */
  forgeTarget() {
    const wlvl = this.run.weaponLevel || 1;
    const hasOff = this.hasTwinWield() && !!this.run.weapon2;
    const l2 = hasOff ? (this.run.weapon2Level || 1) : WEAPON_MAX_LEVEL;
    if (hasOff && l2 < wlvl && l2 < WEAPON_MAX_LEVEL) return 'off';
    if (wlvl < WEAPON_MAX_LEVEL) return 'main';
    if (hasOff && l2 < WEAPON_MAX_LEVEL) return 'off';
    return null;
  }

  /** Forge one carried weapon to the next level (+16% base damage, max 5). hand: 'main' | 'off'. */
  upgradeWeapon(hand = 'main') {
    const off = hand === 'off' && this.hasTwinWield() && !!this.run.weapon2;
    const key = off ? 'weapon2Level' : 'weaponLevel';
    const lvl = this.run[key] || 1;
    if (lvl >= WEAPON_MAX_LEVEL) return false;
    this.run[key] = lvl + 1;
    const p = this.player;
    const W = WEAPONS[off ? this.run.weapon2 : this.run.weapon];
    this.addRing(p.x, p.y, 80, W.color, 0.45);
    this.addBurst(p.x, p.y, 16, { color: W.color, speed: 240, size: 4, life: 0.5, glow: true });
    this.addText(p.x, p.y - 50, `${W.name.toUpperCase()} LV ${this.run[key]}${off ? ' · OFF-HAND' : ''}!`, W.color, { size: 23, life: 1.2, outline: '#2a123a' });
    if (off) this.syncOffhand();
    return true;
  }

  /** Build the random stock for this shop visit. Every visit has the same shelves:
   *  2 perks, 2 armor/item cards (1 armor + 1 item), 1 weapon/forge card and 1 magic card.
   *  Rarity is a lucky roll and rarer cards cost more. A piece of gear you already
   *  own comes back as an upgrade card (+1 level). */
  rollShopOffers() {
    const rng = mulberry32((this.run.seed ^ Math.imul(this.wave, 40503) ^ Math.imul((this.shopRolls || 0) + 1, 2246822519) ^ 0x5bd1e995) >>> 0);
    const offers = [];
    const add = (o) => offers.push({ uid: 'o' + offers.length + '_' + Math.floor(rng() * 1e6), sold: false, ...o });
    const wlvl = this.run.weaponLevel || 1;
    const luck = this.luckValue();
    // Prices are 1/4 of the old values, rounded down (a 40-coin card now costs 10),
    // and rise 4% per level (+68% by level 18) so later shops stay a real choice
    // instead of the player buying the whole shelf every time.
    const priceInfl = 1 + 0.04 * (Math.max(1, this.level || 1) - 1);
    const price = (base) => goldFloor(Math.round(base * (this.stats.shopMult ?? 1)) * GOLD_SCALE * priceInfl);
    // Roll a rarity for one card; a def with minRarity never rolls below it.
    const rollR = (def) => {
      const id = floorRarity(rollRarity(rng, luck), def && def.minRarity);
      const r = RARITY_BY_ID[id];
      return { rarity: id, eff: r.eff, priceMul: r.price };
    };

    // 1) PERKS (always 2): stackable passives, up to 3 copies of each. The card text shows the real numbers.
    const perks = (this.run.perks = this.run.perks || {});
    const perkPool = PERKS.filter((p) => !p.mythic && reqOk(p.req, this.run.weapon, wlvl) && this.perkCanStack(p.id));
    const perkPicks = shuffleWith(rng, perkPool).slice(0, Math.min(2, perkPool.length));
    for (const p of perkPicks) {
      const rr = rollR(p);
      add({ section: 'perks', kind: 'perk', id: p.id, name: p.name, icon: p.icon, desc: scaledDesc(p.desc, rr.eff), cost: price(Math.round(p.cost * rr.priceMul * (0.95 + rng() * 0.15))), tag: 'PERK', rarity: rr.rarity, eff: rr.eff, owned: perks[p.id] || 0 });
    }

    // 2) ARMOR & ITEMS (always 2): 1 armor card + 1 item card. Owned gear comes back as an upgrade
    //    unless it is already maxed or has fixed mods (those never improve).
    const gearCard = (kind, def) => {
      const list = kind === 'armor' ? this.run.armor : this.run.items;
      const fixed = gearIsFixed(def);
      if (list.includes(def.id)) {
        if (fixed) return false;
        const gi = this.gearInfo(def.id);
        const lvl = gi.lvl || 1;
        if (lvl >= GEAR_MAX_LEVEL) return false;
        const r = RARITY_BY_ID[gi.r] || RARITY_BY_ID.common;
        // Upgrades get cheaper than a full new piece, then rise gently per level.
        const cost = price(Math.round(def.cost * r.price * (0.55 + 0.22 * (lvl - 1)) * (0.95 + rng() * 0.1)));
        add({ section: 'gear', kind, id: def.id, upgrade: true, rarity: gi.r, eff: r.eff, level: lvl, name: def.name, icon: def.icon, desc: gearDesc(def, gi.r, lvl + 1), cost, tag: kind === 'armor' ? 'ARMOR UPGRADE' : 'ITEM UPGRADE' });
        return true;
      }
      const rr = fixed ? { rarity: 'common', eff: 1, priceMul: 1 } : rollR(def);
      add({ section: 'gear', kind, id: def.id, slot: def.slot, rarity: rr.rarity, eff: rr.eff, level: 1, name: def.name, icon: def.icon, desc: gearDesc(def, rr.rarity, 1), cost: price(Math.round(def.cost * rr.priceMul * (0.9 + rng() * 0.2))), tag: kind === 'armor' ? 'ARMOR' : 'ITEM' });
      return true;
    };
    const armorPool = shuffleWith(rng, ARMOR.filter((a) => !a.mythic && !this.gearIsMaxed(a.id)));
    const itemPool = shuffleWith(rng, ITEMS.filter((a) => !a.mythic && !this.gearIsMaxed(a.id)));
    const armorPicks = [];
    let itemPicked = 0;
    for (const a of armorPool) { if (armorPicks.length >= 1) break; if (gearCard('armor', a)) armorPicks.push(a); }
    for (const a of itemPool) { if (itemPicked >= 1) break; if (gearCard('item', a)) itemPicked++; }
    // Keep the shelf at 2 cards if a slot is maxed or a pool runs dry.
    let guard = 0;
    while (armorPicks.length + itemPicked < 2 && guard++ < 10) {
      const wantArmor = armorPicks.length < 1;
      const extraArmor = armorPool.filter((a) => !armorPicks.includes(a));
      const extraItems = itemPool.filter((a) => !offers.some((o) => o.id === a.id));
      const extra = shuffleWith(rng, [...(wantArmor ? extraArmor.map((a) => ['armor', a]) : []), ...extraItems.map((a) => ['item', a])])[0];
      if (!extra) break;
      const [kind, def] = extra;
      if (kind === 'armor') { if (gearCard('armor', def)) armorPicks.push(def); }
      else { if (gearCard('item', def)) itemPicked++; }
    }

    // 3) WEAPONS & SPELLS (always BOTH): one weapon card (sometimes an upgrade
    // for one of the weapons you carry) AND one spell, in every
    // shop including boss and Endless shops. New weapons cost 1.2x.
    const cur = WEAPONS[this.run.weapon];
    const forgeHand = this.forgeTarget();
    if (forgeHand && rng() < 0.4) {
      const off = forgeHand === 'off';
      const forgeW = WEAPONS[off ? this.run.weapon2 : this.run.weapon];
      const curLvl = off ? (this.run.weapon2Level || 1) : wlvl;
      const curR = off ? (this.run.weapon2Rarity || 'common') : (this.run.weaponRarity || 'common');
      const curBase = weaponBaseFor(forgeW, curR, curLvl);
      const nextBase = weaponBaseFor(forgeW, curR, curLvl + 1);
      add({ section: 'special', kind: 'weapon', id: forgeW.id, upgrade: true, hand: forgeHand, weaponLevel: curLvl, rarity: 'common', eff: 1, name: forgeW.name, icon: forgeW.icon, desc: `Base damage ${fmtNum(curBase)} → ${fmtNum(nextBase)}.`, cost: price(Math.round(forgeW.cost * 0.9 * curLvl)), tag: 'WEAPON UPGRADE' });
    } else {
      const offId = this.hasTwinWield() ? this.run.weapon2 : null;
      const others = Object.values(WEAPONS).filter((w) => w.id !== cur.id && w.id !== offId);
      const w = rpick(rng, others.length ? others : [cur]);
      const rr = rollR(w);
      // With the carried weapon already at max level, a new weapon comes pre-forged
      // to Lv 2 so switching is a real choice, not just a reset trap.
      const startLevel = wlvl >= WEAPON_MAX_LEVEL ? 2 : 1;
      const forged = startLevel > 1;
      add({ section: 'special', kind: 'weapon', id: w.id, upgrade: false, startLevel, rarity: rr.rarity, eff: rr.eff, name: w.name, icon: w.icon, desc: weaponDesc(w, rr.rarity, startLevel), cost: price(Math.round(w.cost * rr.priceMul * 1.2 * (forged ? 1.25 : 1) * (0.9 + rng() * 0.2))), tag: 'WEAPON' });
    }
    // Rare Mythic card: one of the 10 Mythic relics takes the magic card's place.
    const mythicCard = rng() < this.mythicChance(luck) ? this.rollMythicOffer(rng, { cost: true }) : null;
    if (mythicCard) {
      add({ ...mythicCard, owned: mythicCard.kind === 'perk' ? (perks[mythicCard.id] || 0) : 0 });
    } else {
      const sp = rpick(rng, SPELLS);
      const lvl = this.run.spells[sp.id] || 0;
      add({ section: 'special', kind: 'spell', id: sp.id, name: sp.name, icon: sp.icon, desc: spellCardDesc(sp.id, lvl), cost: price(Math.round(sp.cost * (0.9 + rng() * 0.2) + lvl * 20)), tag: 'SPELL', rarity: 'common', eff: 1, owned: lvl });
    }

    return offers;
  }

  /** Buy one shop card. Perks stack. For a new item with every item slot full, pass
   *  replaceIndex (0..slots-1) to pick the piece to drop; without it, returns 'choose'. */
  buyOffer(uid, replaceIndex = -1, hand = 'main') {
    if (this.state !== 'shop') return false;
    const o = this.shopOffers.find((x) => x.uid === uid);
    if (!o || o.sold) return false;
    if ((o.kind === 'armor' || o.kind === 'item') && o.upgrade) {
      const gi = this.gearInfo(o.id);
      if (gearIsFixed(GEAR_BY_ID[o.id]) || (gi.lvl || 1) >= GEAR_MAX_LEVEL) return false;
    } else if (o.kind === 'armor' || o.kind === 'item') {
      const list = o.kind === 'armor' ? this.run.armor : this.run.items;
      if (o.kind === 'item' && list.length >= this.itemSlots() && !(replaceIndex >= 0 && replaceIndex < list.length)) return 'choose';
    }
    let forgeHand = 'main';
    if (o.kind === 'weapon' && o.upgrade) {
      forgeHand = o.hand || 'main';
      const off = forgeHand === 'off';
      if (off && !(this.hasTwinWield() && this.run.weapon2)) return false;
      const lvl = off ? (this.run.weapon2Level || 1) : (this.run.weaponLevel || 1);
      if (lvl >= WEAPON_MAX_LEVEL) return false;
    }
    if (!this.payCoins(o.cost)) { this.audio.deny(); return false; }
    o.sold = true;
    let msg = `Bought ${o.name}.`;
    if (o.kind === 'perk') {
      this.applyPerk(o.id, o.eff || 1);
      msg = `Bought ${o.name} (owned ×${this.run.perks[o.id]}).`;
    } else if (o.kind === 'armor' || o.kind === 'item') {
      const r = this.equipGear(o.kind, o.id, replaceIndex, o.rarity || 'common');
      if (r && r.maxed) { o.sold = false; this.run.coins += o.cost; return false; }
      if (r && r.upgraded) msg = `Upgraded ${o.name} to Lv ${r.lvl}.`;
      else if (r && r.replaced) msg = `Bought ${o.name} (dropped ${r.replaced}).`;
      else msg = `Bought ${o.name}.`;
    } else if (o.kind === 'spell') {
      this.run.spells[o.id] = (this.run.spells[o.id] || 0) + 1;
      msg = `Bought ${o.name} (Lv ${this.run.spells[o.id]}).`;
    } else if (o.kind === 'weapon') {
      if (o.upgrade) {
        this.upgradeWeapon(forgeHand);
        const lvl = forgeHand === 'off' ? this.run.weapon2Level : this.run.weaponLevel;
        msg = `Upgraded ${o.name} to Lv ${lvl}.`;
      } else if (hand === 'off' && this.hasTwinWield() && this.run.weapon2) {
        this.equipOffhand(o.id, o.rarity || 'common', o.startLevel || 1);
        msg = `Bought ${o.name}.`;
      } else if (this.hasTwinWield() && !this.run.weapon2) {
        this.equipOffhand(o.id, o.rarity || 'common', o.startLevel || 1);
        msg = `Bought ${o.name}.`;
      } else {
        this.equipWeapon(o.id, o.rarity || 'common', o.startLevel || 1);
        msg = `Bought ${o.name}.`;
      }
    }
    this.shopMsg = msg;
    this.saveRun();
    this.audio.buy();
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Damage, death and effects                                           */
  /* ------------------------------------------------------------------ */

  damageEnemy(e, rawDmg, hx, hy, dirX = 0, dirY = 0, force = 0, opts = {}) {
    if (e.dead) return;
    // Super armor absorbs every other damage source (spells, novas, thorns, quake)
    // until it breaks. Weapon hits drain or break it in bounceWeapon().
    if (e.solid && !e.armorBroken) {
      if (!opts.quietAudio && !opts.dot) this.addText(e.x, e.y - e.radius - 30, e.def.warded ? 'RUNE WARD' : 'STONE SHELL', '#8ff5ff', { size: 15, life: 0.55, outline: '#06283a' });
      return;
    }
    const st = this.stats || {};
    // Damage payoffs: Hexed bosses, burning foes (Ember Flask), chilled foes
    // (Frost Prism) and low-health foes (Hunter's Mark).
    const hexedHit = !!(opts.spell && e.def.weakness === 'hexed');
    let mul = 1;
    if (hexedHit) mul *= 1.5;
    if (opts.weaponHit && e.burnT > 0 && (st.burnBonus || 0) > 0) mul *= 1 + st.burnBonus;
    if (!opts.dot && e.slowT > 0 && (e.slowMult ?? 1) < 1 && (st.chillBonus || 0) > 0) mul *= 1 + st.chillBonus;
    if (opts.weaponHit && (st.execute || 0) > 0 && e.hp <= e.maxHp * 0.3) mul *= 1 + st.execute;
    let dmg = Math.max(1, Math.round(rawDmg * mul));
    // Enemy armor (Endless mode): a share of every hit is blocked.
    if (e.armor > 0) dmg = Math.max(1, Math.round(dmg * (1 - e.armor)));
    if (hexedHit) this.addText(e.x, e.y - e.radius - 32, 'WEAK! SPELL', '#ffe066', { size: 16, life: 0.7, outline: '#3a2200', pop: true });
    if (opts.weaponHit && e.hp <= e.maxHp * 0.3 && (st.execute || 0) > 0) { /* Hunter's Mark: damage bonus applied in mul above */ }
    e.hp -= dmg;
    e.flash = 0.13;
    // Every weapon hit shakes a little momentum loose. The amount depends on
    // the foe: small foes sap a little, heavy and sticky foes sap more, and
    // bosses sap only a little per hit. Sticky foes also show a green cue.
    if (opts.weaponHit && e.def.spinSap) {
      const w = this.weapon;
      const before = w.spin;
      w.spin = Math.max(0, before - e.def.spinSap);
      if (w.spin < before) {
        w.snapOmega(this.stats);
        if (e.def.sticky) {
          this.addText(e.x + rand(-8, 8), e.y - e.radius - 28, 'STICKY!', '#9dff7a', { size: 14, life: 0.6, outline: '#123a10' });
          this.addBurst(e.x, e.y, 5, { color: '#9dff7a', speed: 120, size: 3.2, life: 0.35, drag: 2.5 });
        }
      }
    }
    const hasMult = opts.mult !== undefined;
    // Only a real critical roll gets critical feedback. High momentum alone
    // makes hits bigger, but must not fake the yellow "!" and critical sound.
    const crit = !!opts.crit && !opts.dot;
    const size = opts.dot ? 13 : Math.round(18 + Math.min(12, dmg / 4)) + (crit ? 6 : 0);
    // Multi-hit builds: a hit on the same foe within 0.16 s adds to the number
    // that is already on screen instead of spawning another number and spark burst.
    const mergeKey = opts.dot ? null : `e${e.id}`;
    const merged = this.mergeDamageText(mergeKey, dmg, crit);
    if (opts.crit && !merged) this.addText(e.x + rand(-14, 14), e.y - e.radius - 36, 'CRIT!', '#ffe066', { size: 18, life: 0.75, outline: '#3a2200', pop: true });
    if (!merged) this.addText(e.x + rand(-10, 10), e.y - e.radius - 12, `${dmg}${crit ? '!' : ''}`, opts.dot ? '#ff9c54' : crit ? '#ffe066' : '#ffffff', {
      size, outline: '#28123a', life: opts.dot ? 0.5 : 0.75, crit, mergeKey, value: dmg,
    });
    const hitDir = (dirX || dirY) ? Math.atan2(dirY, dirX) : rand(0, TAU);
    const heavy = !!(opts.weaponHit && (crit || (hasMult && opts.mult >= 1.45)));
    if (!opts.dot && !merged) {
      const cone = (dirX || dirY) ? { dirX, dirY, spread: crit ? 1.15 : 0.8 } : {};
      this.addBurst(hx, hy, crit ? 11 : 6, {
        color: crit ? '#ffd166' : '#fff1c9', speed: 190 + (opts.spin || 0) * 260, size: 3.4, life: 0.34, spark: true, glow: true, ...cone,
      });
      if (crit) this.addBurst(hx, hy, 4, { color: '#ffffff', speed: 130, size: 3.2, life: 0.24, glow: true });
      this.addImpact(hx, hy, hitDir, {
        color: crit ? '#ffe066' : '#fff1c9', size: 28 + (heavy ? 14 : 0) + (opts.spin || 0) * 8,
        life: heavy ? 0.2 : 0.15, arc: heavy ? 2.2 : 1.7, heavy,
      });
      if (heavy) this.addRing(hx, hy, crit ? 46 : 36, crit ? '#ffe066' : '#ffd166', 0.2);
    }
    if (!opts.noKnock && force > 0 && !e.solid) {
      const resist = e.def.knockResist ?? 1;
      if (resist > 0) {
        e.kx += dirX * force * resist;
        e.ky += dirY * force * resist;
        e.hitTilt = clamp(force * resist / 900, 0, 0.32);
        e.hitTiltAng = hitDir;
      }
    }
    this.run.damageDealt += dmg;
    if (!opts.quietAudio) {
      const power = hasMult ? clamp((opts.mult - 0.4) / 1.2, 0, 1) : 0.5;
      this.audio.hit(power, this.weapon.type === 'axe');
      if (crit) this.audio.crit();
    }
    if (hasMult && !opts.fromQuake && !opts.silentHitStop) {
      // A tiny freeze-frame on real weapon hits gives them weight; crits and
      // heavy swings hold a little longer. Low quality uses a shorter stop.
      const weight = clamp((opts.mult - 0.55) / 1.4, 0, 1);
      const stop = 0.012 + weight * 0.018 + (crit ? 0.012 : 0);
      this.hitStop = Math.max(this.hitStop, (this.quality ?? 2) === 0 ? stop * 0.6 : stop);
      this.shake = Math.max(this.shake, 3 + (opts.spin || 0) * 6 + (this.weapon.type === 'axe' ? 3 : 0) + (crit ? 2 : 0));
    }
    // Interrupt: a weapon hit during the wind-up cancels the attack of light foes
    // (def.interruptible). Heavy foes, bosses and Reinforced foes finish their attack.
    if (opts.weaponHit && !opts.dot && e.state === 'windup' && e.hp > 0 && !e.boss && e.def.interruptible && !e.reinforced) {
      e.state = 'recover'; e.t = 0; e.recoverTime = 0.34;
      e.cd = Math.max(e.cd || 0, (e.def.cooldown || 1) * 0.6);
      e.attackKind = null;
      this.addText(e.x + rand(-6, 6), e.y - e.radius - 30, 'INTERRUPTED!', '#9fe8ff', { size: 14, life: 0.65, outline: '#0b2230' });
      this.addRing(e.x, e.y, e.radius + 16, '#9fe8ff', 0.22);
    }
    if (e.hp <= 0) this.killEnemy(e, dirX, dirY);
  }

  killEnemy(e, dirX = 0, dirY = 1) {
    if (e.dead) return;
    e.dead = true;
    e.hp = 0;
    const def = e.def;
    const col = def.color || '#b6ff8a';
    this.run.kills++;
    this.run.score += Math.round(def.xp * 10 + def.coins * 5);
    // Kill combo (3s window): +2% damage per kill, up to +20%. Some cards feed on it.
    const pl = this.player;
    pl.combo = (pl.combo || 0) + 1;
    pl.comboT = 3;
    if ((this.stats.hunt || 0) > 0) this.addBoost('hunt', { dmg: 0.06 * this.stats.hunt, move: 0.06 * this.stats.hunt }, 2.5, 5);
    if ((this.stats.rhythm || 0) > 0 && pl.combo % 3 === 0) this.addBoost('rhythm', { dmg: 0.15 * this.stats.rhythm, omega: 0.08 * this.stats.rhythm, crit: 0.05 * this.stats.rhythm }, 4, 3);
    // Leech Rune spell: kills restore a little HP (more at higher levels).
    const leech = (this.run.spells && this.run.spells.leech) || 0;
    if (leech > 0) this.healPlayer((3 + 1.5 * leech) * this.stats.healMult, false);
    // Bloodrage perk: every kill grants a short Frenzy (momentum cannot fade).
    if ((this.stats.frenzyOnKill || 0) > 0) {
      const pl = this.player;
      const was = pl.buffs.frenzy;
      pl.buffs.frenzy = Math.max(0, was) + this.stats.frenzyOnKill;
      if (was <= 0.05) {
        this.addText(pl.x, pl.y - 46, 'FRENZY!', '#ffb347', { size: 16, life: 0.65, outline: '#3a1800' });
        this.addRing(pl.x, pl.y, 62, '#ffb347', 0.28);
      }
    }

    // Death burst: colored shards, bright sparks, a shock ring and a slash flash.
    const n = e.boss ? 46 : 16;
    this.addBurst(e.x, e.y, n, { color: col, speed: e.boss ? 430 : 250, size: e.boss ? 6 : 4.2, life: e.boss ? 0.85 : 0.5, drag: 2.6 });
    this.addBurst(e.x, e.y, e.boss ? 22 : 8, { color: '#fff3c4', speed: e.boss ? 360 : 200, size: 3, life: 0.42, spark: true, glow: true });
    this.addRing(e.x, e.y, e.boss ? 160 : e.radius * 2.2, e.boss ? '#ffd166' : col, e.boss ? 0.48 : 0.26);
    this.addImpact(e.x, e.y, rand(0, TAU), { color: e.boss ? '#ffd166' : col, size: e.boss ? 120 : 58, life: e.boss ? 0.36 : 0.24, arc: e.boss ? 3.0 : 2.4, heavy: true });
    if (!e.boss) {
      this.hitStop = Math.max(this.hitStop, 0.022);
      this.shake = Math.max(this.shake, 5 + Math.min(5, e.radius * 0.12));
    }

    // Split Ooze: bursts into smaller Oozelets that inherit part of its health.
    if (def.splits && e.type !== def.splits.type) {
      const sp = def.splits;
      for (let i = 0; i < sp.count; i++) {
        const a = rand(0, TAU), rr = e.radius + 12;
        const x = clamp(e.x + Math.cos(a) * rr, FIELD.x + 24, FIELD.x2 - 24);
        const y = clamp(e.y + Math.sin(a) * rr, FIELD.y + 24, FIELD.y2 - 24);
        const add = this.spawnEnemyAt(sp.type, x, y, { summoned: true });
        add.maxHp = Math.max(1, Math.round(e.maxHp * (sp.hpFrac || 0.34)));
        add.hp = add.maxHp;
        add.spawnMax = 0.34; add.spawnT = 0.34;
        add.kx += Math.cos(a) * 210; add.ky += Math.sin(a) * 210;
        this.addBurst(x, y, 7, { color: def.color || '#e06cf0', speed: 170, size: 3.4, life: 0.35, glow: true });
      }
      this.addRing(e.x, e.y, 62, def.color || '#e06cf0', 0.3);
    }
    // Banshee Veil: a dying foe chills the foes around it.
    if ((this.stats.deathChill || 0) > 0) {
      const chill = clamp(1 - this.stats.deathChill, 0.3, 1);
      let any = false;
      for (const o of this.enemies) {
        if (o === e || o.dead || o.state === 'spawn') continue;
        if (distXY(e.x, e.y, o.x, o.y) > 135 + o.radius) continue;
        o.slowT = Math.max(o.slowT || 0, 2);
        o.slowMult = Math.min(o.slowMult ?? 1, chill);
        any = true;
      }
      if (any) this.addRing(e.x, e.y, 135, '#bfe9ff', 0.32);
    }
    // Grave Bloom: the corpse leaves a toxic bloom that pops on the next spell tick.
    if ((this.run.spells.bloom || 0) > 0 && this.bloomQueue.length < 24) {
      this.bloomQueue.push({ x: e.x, y: e.y, lvl: this.run.spells.bloom });
    }

    // Gold is whole coins only. Each foe pays whole coin pieces worth about 0.92
    // of the old fractional drop (slightly less gold). Kill gold grows only a
    // little with the wave (capped at +18% from wave 16), and from level 7 on it
    // shrinks with the level taper (coinTaper) while shop prices keep rising, so
    // late runs cannot buy the whole shelf. A small foe often drops nothing;
    // when it does drop, it is at least one full coin.
    const GOLD_DROP_TUNE = 0.92;
    const waveCoinScale = (1 + 0.012 * Math.min(15, Math.max(0, (this.wave || 1) - 1))) * this.coinTaper();
    let coinTotal = 0;
    if (e.boss) {
      coinTotal = Math.max(1, Math.round(def.coins * this.stats.coinMult * GOLD_DROP_TUNE * GOLD_SCALE * waveCoinScale));
    } else {
      const raw = def.coins * ENEMY_COIN_SCALE * this.stats.coinMult * (0.9 + Math.random() * 0.2) * GOLD_SCALE * GOLD_DROP_TUNE * waveCoinScale;
      const whole = Math.floor(raw);
      coinTotal = whole + (Math.random() < raw - whole ? 1 : 0);
    }
    // Drop the coins as small piles of 1-3 whole coins.
    let coinLeft = coinTotal;
    let coinGuard = 0;
    while (coinLeft > 0 && coinGuard++ < 60) {
      const chunk = coinLeft <= 3 ? coinLeft : randInt(1, 3);
      this.addPickup('coin', e.x, e.y, chunk, true);
      coinLeft -= chunk;
    }

    // Power-ups: healing is rare again, and every other strong pickup is rarer too.
    // pickPowerType() returns null when nothing drops.
    if (e.boss) {
      const first = this.pickPowerType({ boss: true });
      if (first) this.addPickup('power', e.x - 26, e.y, 0, true, first);
      const second = this.pickPowerType();
      if (second) this.addPickup('power', e.x + 26, e.y, 0, true, second);
    } else {
      // Luck raises the power-up drop chance (+8% per luck point).
      const luckLoot = this.luckLoot();
      let drop = Math.random() < (def.dropChance ?? 0.085) * this.stats.dropMult * luckLoot;
      if (this.player.hp < this.stats.maxHp * 0.35) drop = drop || Math.random() < 0.16 * luckLoot;
      if (drop) {
        const pt = this.pickPowerType();
        if (pt) this.addPickup('power', e.x, e.y, 0, true, pt);
      }
    }

    if (e.boss) {
      this.boss = null;
      this.run.bosses = (this.run.bosses || 0) + 1;
      if (this.waveDef && this.waveDef.finalBoss) this.run.finalBossDown = true;
      this.shake = Math.max(this.shake, 18);
      this.hitStop = Math.max(this.hitStop, 0.06);
      this.addRing(e.x, e.y, 280, '#ffd166', 0.8);
      this.addText(e.x, e.y - e.radius - 34, `${def.name.toUpperCase()} FALLS!`, '#ffd166', { size: 30, life: 1.7, outline: '#3a1a00' });
      this.destroyAllProjectiles(true);
      this.audio.bossDown();
    } else {
      this.audio.kill(e.radius > 24 ? 0.7 : 0.4);
    }
  }

  healPlayer(amount, withFx = true) {
    const p = this.player;
    // Health is stored as whole numbers. Small heals (lifesteal, regen) bank their
    // fraction in healAcc and pay out 1 HP when the bank adds up to a whole.
    if (!(amount > 0) || p.hp >= this.stats.maxHp) return 0;
    p.healAcc = (p.healAcc || 0) + amount;
    const whole = Math.floor(p.healAcc + 1e-9);
    if (whole <= 0) return 0;
    p.healAcc -= whole;
    const before = Math.round(p.hp);
    p.hp = Math.min(this.stats.maxHp, before + whole);
    const healed = p.hp - before;
    if (withFx && healed > 0) this.addText(p.x, p.y - 40, `+${healed}`, '#8dff9b', { size: 20, life: 0.8, outline: '#0c2a10' });
    return healed;
  }

  /** Hand grip point of the weapon (the end of the arm). */
  handPoint() { return (this.weapon && this.weapon.root) || this.player; }

  /** Distance from a point to the arm segment (hero center to hand grip). */
  armDist(x, y) {
    const p = this.player, w = this.weapon;
    if (!w || !w.root) return distXY(x, y, p.x, p.y);
    return Math.sqrt(segDistSq(p.x, p.y, w.root.x, w.root.y, x, y));
  }

  /** True when a circle at (x, y) with radius r touches the arm or hand, but not the body. */
  limbHit(x, y, r = 0) {
    const p = this.player;
    if (distXY(x, y, p.x, p.y) < p.radius + r) return false;
    return this.armDist(x, y) < LIMB_RADIUS + r;
  }

  damagePlayer(amount, srcX, srcY, kind = 'melee', limb = false) {
    if (this.state !== 'playing') return false;
    const p = this.player;
    const stats = this.stats;
    if (p.inv > 0 || p.buffs.aegis > 0) return false;
    // Ghostweave Cloak and other dodge gear: a chance to take no damage at all.
    // Capped at 50%: no build can become untouchable by stacking dodge.
    const dodge = Math.min(0.5, stats.dodge || 0);
    if (dodge > 0 && Math.random() < dodge) {
      p.inv = Math.max(p.inv, 0.35);
      this.addText(p.x, p.y - 38, 'DODGED!', '#c8fbff', { size: 20, life: 0.7, outline: '#062a3a', pop: true });
      this.addBurst(p.x, p.y, 8, { color: '#c8fbff', speed: 180, size: 3, life: 0.3, glow: true });
      this.audio.dash();
      return false;
    }
    // Taking a body hit breaks the kill combo. An arm hit is only a scratch.
    if (!limb) { p.combo = 0; p.comboT = 0; }
    // Guard Ward charges soak a whole hit (not a small arm hit).
    if (!limb && p.wardCharges > 0) {
      p.wardCharges--;
      p.inv = Math.max(p.inv, 0.5);
      this.addText(p.x, p.y - 38, 'WARD!', '#8ff5ff', { size: 22, life: 0.8, outline: '#062a3a', pop: true });
      this.addRing(p.x, p.y, 60, '#8ff5ff', 0.32);
      this.addBurst(p.x, p.y, 12, { color: '#8ff5ff', speed: 220, size: 3.6, life: 0.35, glow: true });
      this.audio.parry();
      return false;
    }
    // Armor gives steady damage reduction with diminishing returns:
    // armor / (armor + 14), capped at 60%. Strong armor stacks help a lot but
    // never turn enemy hits into 1 damage.
    const armorVal = Math.max(0, stats.armor || 0);
    const armorMit = Math.min(0.6, armorVal / (armorVal + 14));
    const bodyDmg = Math.max(1, Math.round(amount * (1 - armorMit)));
    // Arm and hand hits take 1/5 of what a body hit would take.
    const dmg = limb ? Math.max(1, Math.round(bodyDmg * LIMB_DMG_MULT)) : bodyDmg;
    p.hp -= dmg;
    p.inv = limb ? 0.3 : HURT_IFRAMES;
    p.hurtFlash = limb ? 0.45 : 1;
    this.flash = limb ? 0.15 : 0.55;
    this.shake = Math.max(this.shake, limb ? 4 : 11);
    const nx = p.x - srcX;
    const ny = p.y - srcY;
    const l = Math.hypot(nx, ny) || 1;
    const kb = limb ? 80 : 240;
    p.kx += (nx / l) * kb;
    p.ky += (ny / l) * kb;
    this.addText(p.x, p.y - 34, `-${dmg}`, limb ? '#ffb3c0' : '#ff6b81', {
      size: limb ? 19 : 26, outline: '#2a0b24', life: limb ? 0.6 : 0.85, pop: true,
    });
    this.addBurst(p.x, p.y, limb ? 5 : 10, {
      color: limb ? '#ffb3c0' : '#ff6b81', speed: limb ? 150 : 220, size: limb ? 3 : 4, life: 0.4, spark: true, glow: true,
    });
    this.audio.hurt();
    // Magma Core: only a real body hit erupts in a fire burst around the hero.
    if (!limb && (stats.hurtNova || 0) > 0 && this.novaCd <= 0) this.hurtNova();
    if (p.hp <= 0) {
      // The tutorial never ends in defeat: the guide patches you up and you keep going.
      if (this.tutorial) {
        p.hp = stats.maxHp;
        p.inv = Math.max(p.inv, 1.0);
        return true;
      }
      // Phoenix Heart (Camp): come back once per run with half health.
      if ((stats.revives || 0) > (this.run.revivesUsed || 0)) {
        this.run.revivesUsed = (this.run.revivesUsed || 0) + 1;
        p.hp = Math.round(stats.maxHp * 0.5);
        p.inv = Math.max(p.inv, 1.6);
        this.addText(p.x, p.y - 50, 'PHOENIX REBIRTH!', '#ffb347', { size: 26, life: 1.6, outline: '#3a1a00', pop: true });
        this.addRing(p.x, p.y, 160, '#ffb347', 0.7);
        this.addBurst(p.x, p.y, 26, { color: '#ffb347', speed: 300, size: 4.4, life: 0.6, glow: true });
        return true;
      }
      p.hp = 0;
      this.gameOver();
    }
    return true;
  }

  gameOver() {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    // Embers: permanent currency for camp upgrades. Only a fraction of the old
    // payout: a run pays tens rather than hundreds, so camp upgrades are a
    // long-term goal.
    const earned = Math.max(1, Math.floor(this.wave * 0.6 + (this.run.bosses || 0) * 1.5 + this.run.score / 9000));
    this.run.embersEarned = earned;
    this.meta.embers = (this.meta.embers || 0) + earned;
    this.recordRun();
    this.clearSave(); // the run is over: no continue
    const p = this.player;
    this.shake = Math.max(this.shake, 16);
    this.addBurst(p.x, p.y, 34, { color: '#ff6b81', speed: 380, size: 5, life: 0.8, drag: 2.4, glow: true });
    this.addBurst(p.x, p.y, 14, { color: '#ffe066', speed: 280, size: 4, life: 0.7, spark: true, glow: true });
    this.addRing(p.x, p.y, 170, '#ff7a8a', 0.65);
    this.audio.gameover();
  }

  /** Record a finished run: run count, best wave and the top score list. A run
   *  recorded at the victory screen and later played on in Endless updates its
   *  own score entry instead of adding a second one. Practice runs are not ranked. */
  recordRun(extra = {}) {
    if (!this.run.countedRun) { this.meta.runs = (this.meta.runs || 0) + 1; this.run.countedRun = true; }
    if (this.wave > (this.meta.bestWave || 0)) this.meta.bestWave = this.wave;
    const prevBest = this.meta.bestScore || 0;
    this.run.newBestScore = false;
    if (this.run.score > 0 && !this.run.practice) {
      let scores = Array.isArray(this.meta.scores) ? this.meta.scores.slice() : [];
      for (const old of scores) delete old.you;
      scores = scores.filter((old) => !(old.runId && old.runId === this.run.runId));
      scores.push({ score: this.run.score, wave: this.wave, level: Math.max(1, this.level || 1), kills: this.run.kills, weapon: this.run.weapon, date: Date.now(), you: true, runId: this.run.runId, mode: this.isEndless() ? 'endless' : 'worlds', ...extra });
      scores.sort((a, b) => b.score - a.score || (a.date || 0) - (b.date || 0));
      this.meta.scores = scores.slice(0, MAX_SCORES);
      if (this.run.score > prevBest) {
        this.meta.bestScore = this.run.score;
        this.run.newBestScore = true;
      }
    }
    this.saveMeta();
  }

  /** Beat the final boss of the story: permanent unlocks, the Champion's Mark and
   *  the victory screen. The run is NOT ended here: the player can go on into
   *  Endless with everything they have, or leave to the title. */
  victory() {
    if (this.state === 'victory') return;
    this.state = 'victory';
    this.levelDone = true;
    this.destroyAllProjectiles(false);
    const first = !this.meta.victory;
    this.run.victory = true;
    this.run.firstVictory = first;
    if (!this.run.victoryCounted) {
      this.run.victoryCounted = true;
      this.meta.wins = (this.meta.wins || 0) + 1;
      const bonus = first ? 30 : 12;
      this.run.embersBonus = (this.run.embersBonus || 0) + bonus;
      this.run.embersEarned = (this.run.embersEarned || 0) + bonus;
      this.meta.embers = (this.meta.embers || 0) + bonus;
    }
    this.meta.endlessUnlocked = true;
    this.meta.champion = true; // permanent bonus: Champion's Mark (+15% max HP, +10% damage)
    this.meta.victory = true;
    this.saveMeta();
    this.saveRun();
    const p = this.player;
    this.shake = Math.max(this.shake, 14);
    this.addRing(p.x, p.y, 460, '#ffd166', 1.1);
    this.addRing(p.x, p.y, 300, '#8ff5ff', 0.8);
    this.addBurst(p.x, p.y, 40, { color: '#ffd166', speed: 340, size: 4.8, life: 0.95, glow: true, drag: 2.2 });
    this.audio.levelup();
  }

  /** From the victory screen: keep the SAME run (weapons, stats, gear, perks,
   *  gold and score) and go on into the endless aftermath at level 19. */
  continueEndless() {
    if (this.state !== 'victory') return false;
    this.run.endless = true;
    this.run.finalBossDown = false;
    this.openShop(); // spend gold before the first endless level
    return true;
  }

  /** Leave the victory screen: record the story run and clear the save. */
  finishVictory() {
    if (this.run && !this.run.victoryRecorded) {
      this.recordRun({ victory: true });
      this.run.victoryRecorded = true;
    }
    this.clearSave();
    this.enterTitle();
  }

  /* ------------------------------------------------------------------ */
  /* Visual effects                                                      */
  /* ------------------------------------------------------------------ */

  addBurst(x, y, count, opts = {}) {
    const {
      color = '#ffd166', speed = 200, size = 4, life = 0.45, drag = 3, gravity = 0,
      spark = false, glow = false, dirX = 0, dirY = 0, spread = 0.9,
    } = opts;
    const hasDir = dirX !== 0 || dirY !== 0;
    const baseAng = hasDir ? Math.atan2(dirY, dirX) : 0;
    // Lower quality: fewer sparks per burst. Peak particle count is capped too.
    const tier = this.quality ?? 2;
    if (tier === 0) count = Math.max(1, Math.ceil(count * 0.45));
    else if (tier === 1) count = Math.max(1, Math.ceil(count * 0.72));
    const pool = this._particlePool || (this._particlePool = []);
    for (let i = 0; i < count; i++) {
      const a = hasDir ? baseAng + rand(-spread, spread) : rand(0, TAU);
      const sp = speed * rand(0.25, 1);
      const l = life * rand(0.65, 1.15);
      // Reuse a dead particle object when one is pooled; reset every field.
      const q = pool.length ? pool.pop() : {};
      q.x = x; q.y = y; q.vx = Math.cos(a) * sp; q.vy = Math.sin(a) * sp;
      q.life = l; q.maxLife = l; q.size = size * rand(0.65, 1.25); q.color = color;
      q.drag = drag; q.gravity = gravity; q.spark = spark; q.glow = glow;
      q.rot = rand(0, TAU); q.vr = rand(-9, 9);
      this.particles.push(q);
    }
    const cap = tier === 0 ? 180 : tier === 1 ? 360 : 560;
    if (this.particles.length > cap) {
      const dropped = this.particles.splice(0, this.particles.length - cap);
      for (let i = 0; i < dropped.length; i++) if (pool.length < 640) pool.push(dropped[i]);
    }
  }

  addRing(x, y, maxR, color, life, fill = false) {
    this.rings.push({ x, y, maxR, color, life, maxLife: life, fill, r: 8 });
    if (this.rings.length > 40) this.rings.shift();
  }

  /** Short directional slash/impact flash at a hit point. */
  addImpact(x, y, angle, opts = {}) {
    const life = opts.life || 0.17;
    this.impacts.push({
      x, y, angle, color: opts.color || '#fff1c9', size: opts.size || 34,
      arc: opts.arc || 1.8, heavy: !!opts.heavy, life, maxLife: life,
    });
    if (this.impacts.length > 30) this.impacts.shift();
  }

  addText(x, y, text, color, opts = {}) {
    const life = opts.life || 0.8;
    const pool = this._textPool || (this._textPool = []);
    const tx = pool.length ? pool.pop() : {};
    tx.x = x; tx.y = y; tx.text = text; tx.color = color; tx.size = opts.size || 20;
    tx.life = life; tx.maxLife = life; tx.vy = opts.vy ?? -46;
    tx.outline = opts.outline || '#160e2e'; tx.pop = !!opts.pop; tx.crit = !!opts.crit; tx.t = 0;
    tx.mergeKey = opts.mergeKey || null; tx.value = opts.value ?? 0;
    this.texts.push(tx);
    if (this.texts.length > 46) {
      const old = this.texts.shift();
      if (pool.length < 64) pool.push(old);
    }
  }

  /** Add new damage to a fresh number for the same foe instead of making a second one. */
  mergeDamageText(key, amount, crit) {
    if (!key) return null;
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i];
      if (tx.mergeKey !== key) continue;
      if (tx.t > 0.16) continue;
      tx.value += amount;
      if (crit && !tx.crit) { tx.crit = true; tx.color = '#ffe066'; tx.size = Math.max(tx.size, 24); }
      tx.text = `${Math.round(tx.value)}${tx.crit ? '!' : ''}`;
      tx.t = 0;
      tx.life = Math.max(tx.life, 0.4);
      tx.maxLife = Math.max(tx.maxLife, tx.life);
      tx.pop = true;
      return tx;
    }
    return null;
  }

  updateFx(dt) {
    if (this.notice) {
      this.notice.t -= dt;
      if (this.notice.t <= 0) this.notice = null;
    }
    // Compact each list in place (keep the live items, drop the rest) so the
    // frame loop does not create garbage with splice().
    let keep = 0;
    const ppool = this._particlePool || (this._particlePool = []);
    for (let i = 0; i < this.particles.length; i++) {
      const q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) {
        if (ppool.length < 640) ppool.push(q);
        continue;
      }
      const dr = Math.exp(-q.drag * dt);
      q.vx *= dr; q.vy *= dr;
      q.vy += q.gravity * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vr * dt;
      this.particles[keep++] = q;
    }
    this.particles.length = keep;
    keep = 0;
    const tpool = this._textPool || (this._textPool = []);
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        if (tpool.length < 64) tpool.push(t);
        continue;
      }
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2.2 * dt);
      this.texts[keep++] = t;
    }
    this.texts.length = keep;
    keep = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      const k = 1 - r.life / r.maxLife;
      r.r = 8 + (r.maxR - 8) * easeOutQuad(k);
      this.rings[keep++] = r;
    }
    this.rings.length = keep;
    keep = 0;
    for (let i = 0; i < this.dashes.length; i++) {
      const d = this.dashes[i];
      d.life -= dt;
      if (d.life > 0) this.dashes[keep++] = d;
    }
    this.dashes.length = keep;
    keep = 0;
    for (let i = 0; i < this.impacts.length; i++) {
      const im = this.impacts[i];
      im.life -= dt;
      if (im.life > 0) this.impacts[keep++] = im;
    }
    this.impacts.length = keep;
  }
}
