import { RARITY_BY_ID, fmtNum } from '../core.js';

/* ------------------------------------------------------------------ */
/* Weapons: ALL of them are spinning chain weapons, but each has its own */
/* baseLength is the chain from the hand grip to the head. The arm (ARM_LEN) */
/* adds to it, so reach from the hero center = ARM_LEN + baseLength.        */
/* perk and crit stats. Buying the same weapon again levels it up.      */
/* desc = detail-panel flavor line; perk = compact card effect.         */
/* ------------------------------------------------------------------ */

export const WEAPON_LEVEL_STEP = 0.16; // +16% base damage per weapon level
export const WEAPON_MAX_LEVEL = 5;

export const WEAPONS = {
  mace: {
    id: 'mace', name: 'Whirl Mace', short: 'MACE', tag: 'Chain · fast spin-up', icon: '☄️',
    baseDamage: 17, baseLength: 76, headRadius: 19, maxOmega: 12.5, baseOmega: 4.8, spinUp: 5.4,
    hitCooldown: 0.27, knockback: 250, bendK: 58, bendC: 3.4, bendMax: 0.5,
    critChance: 0.05, critMult: 1.8,
    chainA: '#ffcf7a', chainB: '#ff7a59', color: '#ffd166', cost: 44,
    desc: 'A spiked ball on a chain. Wide sweeps.',
    perk: 'Fast spin-up. Crit chance +5%; crit multiplier ×1.8.',
    compare: 'Fast spin-up, wide sweeps.',
  },
  axe: {
    id: 'axe', name: 'Stiff Axe', short: 'AXE', tag: 'Chain · heavy hits', icon: '🪓',
    baseDamage: 23, baseLength: 81, headRadius: 25, maxOmega: 9.6, baseOmega: 3.8, spinUp: 6.4,
    hitCooldown: 0.34, knockback: 440, bendK: 96, bendC: 6.2, bendMax: 0.26,
    critChance: 0.1, critMult: 2.1,
    chainA: '#e3a05c', chainB: '#a56636', color: '#ff6b6b', cost: 56,
    desc: 'A heavy axe head on a sturdy chain. Hits like an anvil.',
    perk: 'Slow spin-up, heavy hits and high knockback. Crit chance +10%; crit multiplier ×2.1.',
    compare: 'Heavy hits, high knockback.',
  },
  pickaxe: {
    id: 'pickaxe', name: 'Quarry Pick', short: 'PICKAXE', tag: 'Chain · breaks stone', icon: '⛏️',
    baseDamage: 20, baseLength: 73, headRadius: 22, maxOmega: 10.6, baseOmega: 4.2, spinUp: 5.8,
    hitCooldown: 0.31, knockback: 320, bendK: 74, bendC: 3.9, bendMax: 0.42,
    bonusVs: { golem: 2.2, pillar: 2.6 }, critChance: 0.22, critMult: 2.4,
    chainA: '#c8d4f0', chainB: '#7c8bb5', color: '#ffb347', cost: 60,
    desc: 'A heavy pick on a chain, made for stone and critical hits.',
    perk: '×2.2 damage to Golems; ×2.6 to pillars. Crit chance +22%; crit multiplier ×2.4.',
    compare: '×2.2 Golems, ×2.6 pillars.',
  },
  clackers: {
    id: 'clackers', name: 'Clacker Balls', short: 'CLACKERS', tag: 'Chain · twin heads', icon: '🔵',
    baseDamage: 10, baseLength: 60, headRadius: 14, maxOmega: 13.6, baseOmega: 5.2, spinUp: 4.6,
    hitCooldown: 0.25, knockback: 170, bendK: 64, bendC: 3.0, bendMax: 0.55,
    dualHead: true, headDamageMult: 0.62, critChance: 0.08, critMult: 1.7,
    chainA: '#9ef3ff', chainB: '#5aa6ff', color: '#7dffb2', cost: 56,
    desc: 'Two heavy balls on one grip, spinning in opposite directions.',
    perk: 'Two heads hit separately from opposite sides; the second head deals 62% damage. Crit chance +8%; crit multiplier ×1.7.',
    compare: 'Two heads; second head 62% damage.',
  },
  mallet: {
    id: 'mallet', name: 'Rumble Mallet', short: 'MALLET', tag: 'Chain · shock rings', icon: '🔨',
    baseDamage: 24, baseLength: 78, headRadius: 27, maxOmega: 9.0, baseOmega: 3.8, spinUp: 6.2,
    hitCooldown: 0.36, knockback: 480, bendK: 86, bendC: 4.4, bendMax: 0.3,
    critChance: 0.08, critMult: 1.9,
    chainA: '#ffc078', chainB: '#ff5a3c', color: '#ff9f43', cost: 64,
    // At INFERNO each hit releases a shock ring (cooldown in seconds, radius, damage as a share of the hit).
    quakeRing: { cd: 1.5, radius: 118, mult: 0.65, knock: 260 },
    desc: 'A stone mallet on a chain. Slow spin-up; hits like a falling wall.',
    perk: 'At INFERNO (68%+ momentum), hits release a shock ring for 65% damage to nearby foes (1.5s cooldown).',
    compare: 'INFERNO hits: 65% shock ring.',
  },
  glaive: {
    id: 'glaive', name: 'Duskfang Glaive', short: 'GLAIVE', tag: 'Chain · crescent waves', icon: '🌙',
    baseDamage: 18, baseLength: 95, headRadius: 17, maxOmega: 11.4, baseOmega: 4.4, spinUp: 5.2,
    hitCooldown: 0.28, knockback: 230, bendK: 66, bendC: 3.6, bendMax: 0.46,
    critChance: 0.12, critMult: 2.0,
    chainA: '#a5b4ff', chainB: '#6a4dff', color: '#b388ff', cost: 62,
    // From 50% momentum, hits launch a crescent wave that cuts through several foes.
    wave: { minSpin: 0.5, cd: 0.75, mult: 0.5, speed: 560, life: 0.85, pierce: 4, knock: 170 },
    desc: 'A long crescent blade on a chain with huge reach.',
    perk: 'At 50%+ momentum, hits launch a crescent wave for 50% damage that pierces 4 foes (0.75s cooldown).',
    compare: '50%+ momentum: crescent wave, pierces 4.',
  },
  sword: {
    id: 'sword', name: 'Widecleave', short: 'SWORD', tag: 'Chain · wide blade', icon: '🗡️',
    baseDamage: 9, baseLength: 175, headRadius: 17, maxOmega: 8.6, baseOmega: 3.6, spinUp: 4.8,
    // A long blade with 7 edge hit points can land several hits in one frame,
    // so the chain is much stiffer than on short weapons: one hit adds only a
    // small flex and the blade never kinks or whips off its swing arc.
    hitCooldown: 0.3, knockback: 140, bendK: 320, bendC: 14, bendMax: 0.05,
    critChance: 0.1, critMult: 1.7,
    // A blade weapon hits with the whole edge, not just the tip: `from` is the share
    // of the length where the edge starts, `nodes` is how many hit points cover it.
    blade: { from: 0.28, nodes: 7 },
    chainA: '#dfe7ff', chainB: '#7f95d6', color: '#9fd0ff', cost: 60,
    desc: 'A huge blade on a chain.',
    perk: 'The whole edge hits, not just the tip. Very long reach.',
    compare: 'Whole edge hits; very long reach.',
  },
};

/** Base damage of a weapon with its rarity and weapon level worked in. */
export function weaponBaseFor(W, rarityId = 'common', lvl = 1) {
  const r = RARITY_BY_ID[rarityId] || RARITY_BY_ID.common;
  return Math.round(W.baseDamage * (1 + WEAPON_LEVEL_STEP * ((lvl || 1) - 1)) * r.eff * 100) / 100;
}

/** Compact effect text for shop, chest and replace cards, with real base damage. */
export function weaponDesc(W, rarityId = 'common', lvl = 1) {
  return `${W.perk} Base damage: ${fmtNum(weaponBaseFor(W, rarityId, lvl))}.`;
}

/** Compact stat line for compare cards in replace dialogs. */
export function weaponCompareDesc(W, rarityId = 'common', lvl = 1) {
  return `Base damage ${fmtNum(weaponBaseFor(W, rarityId, lvl))}. Crit ${fmtNum((W.critChance || 0) * 100)}% ×${fmtNum(W.critMult || 1.75)}. ${W.compare || ''}`.trim();
}
