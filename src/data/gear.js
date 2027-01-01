import { RARITY_BY_ID, scaledDesc } from '../core.js';

/* ------------------------------------------------------------------ */
/* Gear: armor (3 slots), items (3+ slots), and the Campfire Stew.      */
/* Numbers in desc are {tokens} that scale with rarity and gear level.  */
/* ------------------------------------------------------------------ */

// ARMOR: three fixed armor slots. Each piece fills its own slot.
export const ARMOR = [
  // CHEST
  { id: 'jerkin', name: 'Scout Jerkin', icon: '🦺', slot: 'chest', cost: 34, desc: '+{45} max HP, +{1} armor.', mods: { maxHp: 45, armor: 1 } },
  { id: 'cuirass', name: 'Iron Cuirass', icon: '🛡️', slot: 'chest', cost: 48, desc: '+{65} max HP, +{4} armor, −6% move speed.', mods: { maxHp: 65, armor: 4, moveMult: -0.06 } },
  { id: 'thornmail', name: 'Thorn Mail', icon: '🌵', slot: 'chest', cost: 44, desc: '+{4} armor. Foes that touch you take {16} base damage.', mods: { armor: 4, thorns: 16 } },
  { id: 'stoneplate', name: 'Stone Plate', icon: '🪨', slot: 'chest', cost: 52, desc: '+{90} max HP, +{3} armor, −10% move speed.', mods: { maxHp: 90, armor: 3, moveMult: -0.1 } },
  { id: 'aegis_plate', name: 'Runic Plate', icon: '💠', slot: 'chest', cost: 50, desc: 'Start each wave with a Ward charge (blocks one hit). +{25} max HP.', mods: { maxHp: 25, startWard: 1 } },
  { id: 'bulwark', name: 'Bulwark Plate', icon: '🗿', slot: 'chest', cost: 46, desc: '+{5} armor. Healing received +{35}%.', mods: { armor: 5, healMult: 0.35 } },
  { id: 'cinder_mail', name: 'Cinder Mail', icon: '🔥', slot: 'chest', cost: 50, desc: '+{35} max HP, +{5} armor. Weapon hits burn foes for {10} base damage/s for 3s.', mods: { maxHp: 35, armor: 5, burn: 10 } },
  { id: 'magma_core', name: 'Magma Core', icon: '🌋', slot: 'chest', cost: 54, desc: '+{30} max HP. When hit, burst for {26} base damage and burn nearby foes for 8 base damage/s for 3s (2s cooldown).', mods: { maxHp: 30, hurtNova: 1 } },
  // HEAD
  { id: 'cloak', name: 'Ghostweave Hood', icon: '🧥', slot: 'head', cost: 46, desc: '+{15}% move speed. 20% chance to dodge a hit.', mods: { moveMult: 0.15, dodge: 0.2 } },
  { id: 'robe', name: 'Rune Circlet', icon: '👑', slot: 'head', cost: 44, desc: '+{30} max HP. Spell damage +{45}%.', mods: { maxHp: 30, spellMult: 0.45 } },
  { id: 'storm_vest', name: 'Storm Crown', icon: '⚡', slot: 'head', cost: 50, desc: '+{25} max HP, +{3} armor. Weapon hits send a lightning arc to 1 foe for {10} base damage.', mods: { maxHp: 25, armor: 3, shock: 1, shockDmg: 10 } },
  { id: 'frost_plate', name: 'Frost Helm', icon: '❄️', slot: 'head', cost: 50, desc: '+{30} max HP, +{4} armor. Weapon hits slow foes by {25?70}% for 2.2s (max 70%).', mods: { maxHp: 30, armor: 4, chill: 0.25 } },
  { id: 'iron_helm', name: 'Iron Helm', icon: '⛑️', slot: 'head', cost: 40, desc: '+{45} max HP, +{3} armor.', mods: { maxHp: 45, armor: 3 } },
  // Strong crit piece: epic or legendary only, and the base roll is lower so
  // crit chance does not run away at high rarity and gear level.
  { id: 'hawkeye_visor', name: 'Hawkeye Visor', icon: '🥽', slot: 'head', cost: 46, desc: 'Crit chance +{7}%. Crit multiplier +{0.3}×.', mods: { critChance: 0.07, critMult: 0.3 }, minRarity: 'epic' },
  // GLOVES
  { id: 'lucky_charm', name: 'Lucky Gloves', icon: '🍀', slot: 'gloves', cost: 42, desc: 'Luck +{2}. Move speed +{12}%. Gold gain +{10}%.', mods: { luck: 2, moveMult: 0.12, coinMult: 0.1 } },
  { id: 'grip_gloves', name: 'Iron Grip', icon: '🧤', slot: 'gloves', cost: 38, desc: 'Weapon damage +{8}%. Knockback +{20}%.', mods: { damageMult: 0.08, knockMult: 0.2 } },
  { id: 'thorn_grips', name: 'Thorn Grips', icon: '🌵', slot: 'gloves', cost: 38, desc: '+{2} armor. Foes that touch you take {10} base damage.', mods: { thorns: 10, armor: 2 } },
  { id: 'swift_gloves', name: 'Swift Mitts', icon: '💨', slot: 'gloves', cost: 38, desc: 'Move speed +{12}%. Pickup reach +{30}.', mods: { moveMult: 0.12, magnet: 30 } },
  // MYTHIC ARMOR: the tier above Legendary. Only the 10 Mythic relics exist in
  // this tier; they never scale by rarity, only by gear level. Never in normal rolls.
  { id: 'myth_aegis', name: 'Eternal Ward', icon: '💠', slot: 'chest', cost: 320, mythic: true, desc: 'Start each wave with a Ward charge (blocks one hit). +{120} max HP, +{8} armor, +{30}% healing received.', mods: { maxHp: 120, armor: 8, startWard: 1, healMult: 0.3 } },
  { id: 'myth_crown', name: 'Crown of the Pit', icon: '👑', slot: 'head', cost: 300, mythic: true, desc: '+{100} max HP, +{6} armor, +{25}% weapon damage, +{2} luck.', mods: { maxHp: 100, armor: 6, damageMult: 0.25, luck: 2 } },
];

// ITEMS: offence and utility. Item slots start at 3 and can grow (Deep Pockets).
// Each item has its own mechanic: no item copies another item or a perk exactly.
export const ITEMS = [
  { id: 'copper_ring', name: 'Copper Ring', icon: '💍', cost: 26, desc: 'Weapon damage +{12}%. Gold gain +{8}%.', mods: { damageMult: 0.12, coinMult: 0.08 } },
  { id: 'glass_cannon', name: 'Glass Cannon', icon: '💎', cost: 42, desc: '+{30}% weapon damage. −25 max HP.', mods: { damageMult: 0.3, maxHp: -25 }, minRarity: 'epic' },
  { id: 'lucky_coin', name: 'Lucky Coin', icon: '🪙', cost: 26, desc: 'Gold gain +{25}%.', mods: { coinMult: 0.25 } },
  { id: 'piggy_bank', name: 'Piggy Bank', icon: '🐷', cost: 30, desc: '+{6} interest cap. Interest pays 20% of held gold after each level, up to the cap.', mods: { interestCap: 6 } },
  { id: 'lodestone', name: 'Lodestone', icon: '🧲', cost: 24, desc: 'Pickup reach +{70}. Power-up drop chance +{10}%.', mods: { magnet: 70, dropMult: 0.1 } },
  { id: 'feather', name: 'Feather Charm', icon: '🪶', cost: 28, desc: 'Momentum build +{25}%.', mods: { spinRateMult: 0.25 } },
  { id: 'whetstone', name: 'Whetstone', icon: '🪨', cost: 34, desc: 'Weapon head size +{12}%. Weapon damage +{10}%.', mods: { headSizeMult: 0.12, damageMult: 0.1 }, minRarity: 'rare' },
  { id: 'blood_vial', name: 'Blood Vial', icon: '🩸', cost: 28, desc: '+{45} max HP.', mods: { maxHp: 45 } },
  { id: 'arcane_focus', name: 'Arcane Focus', icon: '🔮', cost: 32, desc: 'Spell damage +{25}%. Spell cooldowns −10%.', mods: { spellMult: 0.25, spellCdMult: -0.1 } },
  { id: 'merchant_seal', name: "Merchant's Seal", icon: '🧾', cost: 40, desc: '+1 free shop reroll each shop visit. Shop prices −8%.', mods: { freeRerolls: 1, shopMult: -0.08 } },
  { id: 'duelist_glove', name: "Duelist's Glove", icon: '🥊', cost: 32, desc: 'Your first weapon hit after a dash is always a crit.', mods: { dashCrit: 1 }, minRarity: 'rare' },
  { id: 'pommel', name: 'Weighted Links', icon: '📍', cost: 34, desc: 'Chain hits deal {30}% weapon damage.', mods: { hiltDamage: 0.3 }, minRarity: 'rare' },
  { id: 'ember_flask', name: 'Ember Flask', icon: '🔥', cost: 36, desc: 'Weapon hits deal +{25}% damage to burning foes.', mods: { burnBonus: 0.25 } },
  { id: 'frost_prism', name: 'Frost Prism', icon: '❄️', cost: 36, desc: '+{25}% damage to slowed foes.', mods: { chillBonus: 0.25 } },
  { id: 'storm_coil', name: 'Storm Coil', icon: '⚡', cost: 38, desc: 'Lightning arcs reach {40}% farther and deal +{6} base damage.', mods: { shockRange: 0.4, shockDmg: 6 } },
  { id: 'hunter_mark', name: "Hunter's Mark", icon: '🎯', cost: 38, desc: 'Weapon hits deal +{35}% damage to foes below 30% HP.', mods: { execute: 0.35 } },
  { id: 'lucky_clover', name: 'Lucky Clover', icon: '🍀', cost: 34, desc: 'Luck +{2}.', mods: { luck: 2 }, minRarity: 'rare' },
  { id: 'windchaser', name: 'Windchaser', icon: '🌬️', cost: 34, desc: 'After a dash: +{20}% max swing speed for 2.5s.', mods: { dashBoost: 0.2 } },
  { id: 'blood_drum', name: 'Blood Drum', icon: '🥁', cost: 36, desc: 'Kills give +{6}% weapon damage and +{6}% move speed for 2.5s, up to 5 stacks.', mods: { hunt: 1 }, minRarity: 'rare' },
  { id: 'cursed_grip', name: 'Cursed Grip', icon: '🩸', cost: 38, desc: 'Chain hits cut your momentum by 20%. Crit multiplier +{0.45}×. Weapon head size +{15}%.', mods: { hiltFragile: 1, critMult: 0.45, headSizeMult: 0.15 }, minRarity: 'epic' },
  { id: 'swivel_hook', name: 'Swivel Hook', icon: '🪝', cost: 34, desc: 'Reversals keep +{10?18}% more momentum (max 98% kept). Turning the other way gives +{25}% momentum build for 1.5s.', mods: { reversalKeep: 0.1, reverseRush: 0.25 } },
  // MYTHIC ITEMS: part of the 10-item Mythic pool (never in normal rolls).
  { id: 'myth_emberheart', name: 'Ember Heart', icon: '💖', cost: 280, mythic: true, desc: '+{35}% weapon damage. Regenerate {3} HP/s.', mods: { damageMult: 0.35, regen: 3 } },
  { id: 'myth_prism', name: 'Void Prism', icon: '🔮', cost: 290, mythic: true, desc: 'Spell damage +{60}%. Spell cooldowns −25%. Crit chance +{20}%.', mods: { spellMult: 0.6, spellCdMult: -0.25, critChance: 0.2 } },
  { id: 'myth_idol', name: 'Gilded Idol', icon: '🗿', cost: 280, mythic: true, desc: 'Gold gain +{50}%. Luck +{3}. Shop prices −15%.', mods: { coinMult: 0.5, luck: 3, shopMult: -0.15 } },
  // Mini weapons: small companions that orbit the hero and hit on their own.
  { id: 'whirl_blades', name: 'Whirl Blades', icon: '🗡️', cost: 38, desc: 'Blades orbit close to you. Each hit deals {34}% of your weapon base damage.', mods: { miniInner: 1, miniInnerDmg: 34 } },
  { id: 'comet_orbs', name: 'Comet Orbs', icon: '☄️', cost: 36, desc: 'Orbs orbit far from you. Each hit deals {24}% of your weapon base damage.', mods: { miniOuter: 1, miniOuterDmg: 24 } },
  // Trigger items: on-hit, on-reversal, on-kill and on-hurt effects.
  { id: 'thunder_bell', name: 'Thunder Bell', icon: '🔔', cost: 38, desc: 'Every 4th weapon hit stuns that foe for {0.6}s. Bosses are stunned for 35% as long.', mods: { echoStun: 0.6 } },
  { id: 'twin_fang', name: 'Twin Fang', icon: '🐍', cost: 40, desc: 'Weapon hits have a {25?100}% chance to hit a second time for 50% damage (max 100%).', mods: { doubleStrike: 0.25 }, minRarity: 'rare' },
  { id: 'dusk_shard', name: 'Dusk Shard', icon: '🌒', cost: 38, desc: 'Reversals release a burst for {70}% weapon damage to nearby foes (0.7s cooldown).', mods: { revBurst: 0.7 } },
  { id: 'banshee_veil', name: 'Banshee Veil', icon: '👻', cost: 36, desc: 'When a foe dies, nearby foes are slowed by {30?70}% for 2s (max 70%).', mods: { deathChill: 0.3 } },
  { id: 'tinkers_oil', name: "Tinker's Oil", icon: '🛢️', cost: 34, desc: 'Weapon hits on the same foe land {20?60}% sooner (max 60%). Max swing speed +{12}%.', mods: { hitCdCut: 0.2, maxOmegaMult: 0.12 } },
];

export const GEAR_MAX_LEVEL = 5;
export const GEAR_LEVEL_STEP = 0.2; // +20% bonus per gear level
export const BASE_ITEM_SLOTS = 3;
export const MAX_ITEM_SLOTS = 6;
// Mods that are switches or counts: rarity and gear level never scale them.
// (dodge stays at 20%: a dodge chance must not grow with rarity or level)
// Mini weapon counts stay at 1: only their damage scales with rarity and level.
const GEAR_FIXED_KEYS = new Set(['freeRerolls', 'dashCrit', 'hiltFragile', 'startWard', 'shock', 'dodge', 'miniInner', 'miniOuter']);

/** Combined rarity + gear-level multiplier for armor and items. */
export function gearScale(rarityId = 'common', lvl = 1) {
  const r = RARITY_BY_ID[rarityId] || RARITY_BY_ID.common;
  return r.eff * (1 + GEAR_LEVEL_STEP * ((lvl || 1) - 1));
}

/** Real mods of a piece of gear, with rarity and level worked in. Bonuses scale, penalties stay. */
export function gearModsFor(def, rarityId = 'common', lvl = 1) {
  const k = gearScale(rarityId, lvl);
  const out = {};
  for (const [key, v] of Object.entries((def && def.mods) || {})) {
    let val = (v > 0 && !GEAR_FIXED_KEYS.has(key)) ? Math.round(v * k * 100) / 100 : v;
    // Max HP is always a whole number (the card text rounds it the same way).
    if (key === 'maxHp') val = Math.round(val);
    out[key] = val;
  }
  return out;
}

/** True when rarity and gear level cannot improve this piece: every positive
 *  mod is a fixed switch or count and the rest are penalties. */
export function gearIsFixed(def) {
  if (!def || !def.mods) return false;
  const keys = Object.keys(def.mods);
  return keys.length > 0 && keys.every((k) => GEAR_FIXED_KEYS.has(k) || !(def.mods[k] > 0));
}

/** Description of a piece of gear with rarity and gear level already worked into the numbers. */
export function gearDesc(def, rarityId = 'common', lvl = 1) {
  return scaledDesc(def && def.desc, gearScale(rarityId, lvl));
}

export const GEAR_BY_ID = {};
for (const g of ARMOR) GEAR_BY_ID[g.id] = { ...g, kind: 'armor', slot: g.slot || 'chest' };
for (const g of ITEMS) GEAR_BY_ID[g.id] = { ...g, kind: 'item', slot: 'item' };

/* ------------------------------------------------------------------ */
/* Shop service: Campfire Stew (repeatable heal, price rises per bowl) */
/* ------------------------------------------------------------------ */

const UPGRADE_BASE = [
  { id: 'stew', name: 'Campfire Stew', icon: '🍲', desc: 'Restore 40 HP. The price rises each time you eat.', baseCost: 16, costMult: 1.16, maxLevel: 99, repeatable: true },
];
export const UPGRADES = UPGRADE_BASE.map((u) => ({ ...u }));
export function upgradeCost(up, level) {
  return Math.round(up.oneOff ? up.baseCost : up.baseCost * Math.pow(up.costMult, level));
}
export const UPGRADE_BY_ID = {};
for (const u of UPGRADES) UPGRADE_BY_ID[u.id] = u;
