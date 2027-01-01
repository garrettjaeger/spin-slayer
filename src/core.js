/* Core constants and shared helpers. Data tables live under src/data/. */

export let VIEW_W = 1280;
export let VIEW_H = 720;

/** Playable floor. The rim is drawn around this rectangle. */
export const FIELD = { x: 54, y: 108, w: 1172, h: 546 };
/** Reach from the hero's center to the hand grip. The arm and the hand hold the weapon here. */
export const ARM_LEN = 20;
/** Arm and hand hits take this share of a body hit. */
export const LIMB_DMG_MULT = 0.2;
/** Radius of the arm and hand hurtbox around the grip. */
export const LIMB_RADIUS = 11;
FIELD.x2 = FIELD.x + FIELD.w;
FIELD.y2 = FIELD.y + FIELD.h;
FIELD.cx = FIELD.x + FIELD.w / 2;
FIELD.cy = FIELD.y + FIELD.h / 2;

/** Switch between the wide landscape arena (1280x720) and the tall portrait arena (720x1280). */
export function setPortraitMode(on) {
  if (on) { VIEW_W = 720; VIEW_H = 1280; FIELD.x = 44; FIELD.y = 96; FIELD.w = 632; FIELD.h = 1036; }
  else { VIEW_W = 1280; VIEW_H = 720; FIELD.x = 54; FIELD.y = 108; FIELD.w = 1172; FIELD.h = 546; }
  FIELD.x2 = FIELD.x + FIELD.w;
  FIELD.y2 = FIELD.y + FIELD.h;
  FIELD.cx = FIELD.x + FIELD.w / 2;
  FIELD.cy = FIELD.y + FIELD.h / 2;
}

/** Chest spawns are off for now while upgrade balance is being tuned. */
export const CHESTS_ENABLED = false;

/** A level is a group of waves. The shop opens only after the whole level. */
export const WAVES_PER_LEVEL = 3;
/** Time at the start of a wave before any foe can spawn. Matches the 2s wave banner. */
export const WAVE_INTRO_TIME = 2.0;
/** A world is a group of WORLD_LEVELS levels. Every world ends with a boss level. */
export const WORLD_LEVELS = 3;
/** Every BOSS_EVERY_LEVELS-th level ends with a boss wave (same as a world length). */
export const BOSS_EVERY_LEVELS = 3;

/* ------------------------------------------------------------------ */
/* Rarity: better rolls give stronger effects and cost more.            */
/* ------------------------------------------------------------------ */

// Rarity is a lucky roll: rare things are strong, so they are rare. Price grows
// faster than power, so the best finds cost a lot.
export const RARITIES = [
  { id: 'common', name: 'Common', color: '#cfd6ef', eff: 1, price: 1 },
  { id: 'rare', name: 'Rare', color: '#6fd0ff', eff: 1.5, price: 1.75 },
  { id: 'epic', name: 'Epic', color: '#c58cff', eff: 2.1, price: 2.9 },
  { id: 'legendary', name: 'Legendary', color: '#ffb347', eff: 2.8, price: 4.6 },
  // Mythic: the tier above Legendary. Only the 10 fixed Mythic relics roll at
  // this tier, and they never scale by rarity (eff 1): their numbers are fixed.
  { id: 'mythic', name: 'Mythic', color: '#ff5df0', eff: 1, price: 1 },
];
export const RARITY_BY_ID = {};
for (const r of RARITIES) RARITY_BY_ID[r.id] = r;
/** Rarities that normal rarity rolls can give (Mythic has its own rare gate). */
const ROLL_TIERS = RARITIES.filter((r) => r.id !== 'mythic');

/** Rolls a rarity with rng. Higher luck gives better odds for rare and up. */
export function rollRarity(rng, luck = 0) {
  const L = Math.max(0, luck);
  // Common ~82%, Rare ~14%, Epic ~3%, Legendary ~0.6% at 0 luck. Luck helps
  // rarer cards, with gentle legendary growth so legends stay a chase: around
  // 38% common / 33% rare / 19% epic / 10% legendary at late-game luck (~9).
  const w = [Math.max(40, 82 - 10 * L), 14 + 2.5 * L, 3 + 2.0 * L, 0.6 + 1.2 * L];
  const total = w[0] + w[1] + w[2] + w[3];
  let r = rng() * total;
  for (let i = 0; i < ROLL_TIERS.length; i++) { r -= w[i]; if (r <= 0) return ROLL_TIERS[i].id; }
  return 'common';
}

/**
 * World-completion reward roll: every rarer tier is about 10× as likely as in a
 * normal roll, so world rewards are almost always Rare or better. Legendary
 * gets more likely in each later world: the weight climbs from 1× in world 1
 * to 4.25× in world 6. Around 1 in 20 world-1 rewards is Legendary or better
 * (including the Mythic gate); about 15% are Legendary by world 6 at 0 luck.
 * Luck adds to all rarer tiers.
 */
export function rollHighRarity(rng, luck = 0, world = 1) {
  const L = Math.max(0, luck);
  const wi = Math.max(1, Math.floor(world || 1));
  const legendWorld = 1 + 0.65 * (wi - 1);
  const w = [Math.max(4, (82 - 10 * L) * 0.2), (14 + 2.5 * L) * 10, (3 + 2.0 * L) * 10, (0.6 + 1.2 * L) * 10 * legendWorld];
  const total = w[0] + w[1] + w[2] + w[3];
  let r = rng() * total;
  for (let i = 0; i < ROLL_TIERS.length; i++) { r -= w[i]; if (r <= 0) return ROLL_TIERS[i].id; }
  return 'rare';
}

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];

/** Raise a rolled rarity to a card's minimum rarity floor (def.minRarity), if it has one. */
export function floorRarity(id, min) {
  const a = Math.max(0, RARITY_ORDER.indexOf(id));
  const b = min ? Math.max(0, RARITY_ORDER.indexOf(min)) : 0;
  return RARITY_ORDER[Math.max(a, b)] || 'common';
}

/** Round a number to at most 2 decimals for display. */
export function fmtNum(n) {
  return String(Math.round((Number(n) || 0) * 100) / 100);
}

/**
 * Description text with rarity already worked in. Write scalable numbers as {25}:
 * scaledDesc('+{25}% damage', 1.5) -> '+37.5% damage'. Plain numbers never scale.
 */
export function scaledDesc(tpl, eff = 1) {
  // Max HP and instant HP heals are always whole numbers, so round those tokens
  // to match the real effect ("+{45} max HP", "Heal {25} HP now").
  // A token may carry a cap after '?': {25?70} shows min(25 * eff, 70).
  // A token may carry '!' to round to a whole number: {1!} shows Math.round(1 * eff).
  return String(tpl || '').replace(/\{(-?[\d.]+)(!)?(?:\?(-?[\d.]+))?\}(\s*(?:max HP\b|HP now\b))?/g, (_, n, wholeNum, cap, whole) => {
    let v = Number(n) * eff;
    if (wholeNum) v = Math.round(v);
    if (cap !== undefined) v = Math.min(v, Number(cap));
    return (whole || wholeNum ? String(Math.round(v)) : fmtNum(v)) + (whole || '');
  });
}

/** Gold from enemies is scaled by this (more foes per wave, less gold each). */
export const ENEMY_COIN_SCALE = 0.8;

/** Every gold price and every gold gain is 1/4 of the old value (rounded down). */
export const GOLD_SCALE = 0.25;
/** Default interest cap: 20% of held gold after a level, up to 20 coins. */
export const INTEREST_CAP = 20;
/** Floor a gold price or gain to a whole number; never below 1. */
export function goldFloor(v) {
  return Math.max(1, Math.floor((Number(v) || 0) + 1e-9));
}

/** True when the hero meets a requirement like { weapon: 'axe', level: 2 }. */
export function reqOk(req, weaponId, weaponLevel) {
  if (!req) return true;
  if (req.weapon && req.weapon !== weaponId) return false;
  if (req.level && (weaponLevel || 1) < req.level) return false;
  return true;
}
