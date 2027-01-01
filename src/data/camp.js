/* ------------------------------------------------------------------ */
/* Camp skill tree: branches of nodes. A node unlocks only after the    */
/* node before it in the same branch is owned (level 1 or more).         */
/* Each node has apply(stats, level, run) and effect(level), a short     */
/* total-value line for the camp card.                                   */
/* ------------------------------------------------------------------ */

export const META_BRANCHES = [
  { id: 'heart', name: 'HEART', icon: '❤️', color: '#ff6b8b' },
  { id: 'might', name: 'MIGHT', icon: '⚔️', color: '#ff9b54' },
  { id: 'momentum', name: 'MOMENTUM', icon: '🌀', color: '#5ef2ff' },
  { id: 'fortune', name: 'FORTUNE', icon: '🪙', color: '#ffd166' },
  { id: 'arcana', name: 'ARCANA', icon: '🔮', color: '#b388ff' },
  { id: 'elements', name: 'ELEMENTS', icon: '🌋', color: '#ff8a3d' },
];

const n1 = (v) => String(Math.round(v * 10) / 10);
const pctCut = (mult, l) => Math.round((1 - Math.pow(mult, l)) * 100);

// Permanent upgrades get expensive fast: every tier raises the cost multiplier
// (tier 1 1.8, tier 2 1.9, tier 3 2.05, tier 4 2.25) and the top nodes cost
// more to start, so late camp levels are long-term goals.
export const META_UPGRADES = [
  // HEART
  { id: 'meta_hp', branch: 'heart', tier: 1, name: 'Deep Breath', icon: '❤️', desc: '+25 max HP per level.', baseCost: 5, costMult: 1.8, maxLevel: 5, effect: (l) => `+${25 * l} max HP`, apply: (s, l) => { s.maxHp += 25 * l; } },
  { id: 'meta_armor', branch: 'heart', tier: 2, req: ['meta_hp'], name: 'Tough Hide', icon: '🛡️', desc: '+1 armor, +6 max HP per level.', baseCost: 8, costMult: 1.9, maxLevel: 4, effect: (l) => `+${l} armor, +${6 * l} max HP`, apply: (s, l) => { s.armor += l; s.maxHp += 6 * l; } },
  { id: 'meta_ward', branch: 'heart', tier: 3, req: ['meta_armor'], name: 'Runic Ward', icon: '💠', desc: 'Start each wave with +1 Ward charge and +15 max HP per level.', tip: 'Ward blocks one hit.', baseCost: 14, costMult: 2.05, maxLevel: 2, effect: (l) => `+${l} Ward charge${l === 1 ? '' : 's'} each wave (blocks one hit), +${15 * l} max HP`, apply: (s, l) => { s.startWard += l; s.maxHp += 15 * l; } },
  { id: 'meta_phoenix', branch: 'heart', tier: 4, req: ['meta_ward'], name: 'Phoenix Heart', icon: '🔥', desc: 'Revive once per run with 50% HP. +25 max HP.', baseCost: 36, costMult: 2.25, maxLevel: 1, effect: (l) => l > 0 ? 'Revive once per run with 50% HP. +25 max HP' : 'Revive once per run with 50% HP. +25 max HP', apply: (s) => { s.revives = (s.revives || 0) + 1; s.maxHp += 25; } },
  // MIGHT
  { id: 'meta_dmg', branch: 'might', tier: 1, name: 'Whetted Edge', icon: '⚔️', desc: '+12% weapon damage per level.', baseCost: 6, costMult: 1.9, maxLevel: 5, effect: (l) => `+${12 * l}% weapon damage`, apply: (s, l) => { s.damageMult += 0.12 * l; } },
  { id: 'meta_crit', branch: 'might', tier: 2, req: ['meta_dmg'], name: 'Cruel Strikes', icon: '🎯', desc: '+6% crit chance and +0.2× crit multiplier per level.', baseCost: 10, costMult: 1.9, maxLevel: 3, effect: (l) => `+${6 * l}% crit chance, +${n1(0.2 * l)}× crit multiplier`, apply: (s, l) => { s.critChance += 0.06 * l; s.critMult += 0.2 * l; } },
  { id: 'meta_head', branch: 'might', tier: 3, req: ['meta_crit'], name: 'Weighted Head', icon: '🔵', desc: '+10% weapon head size and +5% weapon damage per level.', baseCost: 10, costMult: 2.05, maxLevel: 3, effect: (l) => `+${10 * l}% weapon head size, +${5 * l}% weapon damage`, apply: (s, l) => { s.headSizeMult += 0.1 * l; s.damageMult += 0.05 * l; } },
  { id: 'meta_stone', branch: 'might', tier: 4, req: ['meta_head'], name: 'Stonebreaker', icon: '⛏️', desc: '+40% pillar and golem damage and +0.1× crit multiplier per level.', baseCost: 12, costMult: 2.25, maxLevel: 3, effect: (l) => `+${40 * l}% pillar and golem damage, +${n1(0.1 * l)}× crit multiplier`, apply: (s, l) => { s.pillarMult += 0.4 * l; s.golemMult += 0.4 * l; s.critMult += 0.1 * l; } },
  // MOMENTUM
  { id: 'meta_spin', branch: 'momentum', tier: 1, name: 'Loose Wrists', icon: '🌀', desc: '+10% momentum build per level.', baseCost: 6, costMult: 1.8, maxLevel: 4, effect: (l) => `+${10 * l}% momentum build`, apply: (s, l) => { s.spinRateMult += 0.1 * l; } },
  { id: 'meta_omega', branch: 'momentum', tier: 2, req: ['meta_spin'], name: 'Whip Cord', icon: '⚡', desc: '+6% max swing speed per level.', baseCost: 9, costMult: 1.9, maxLevel: 3, effect: (l) => `+${6 * l}% max swing speed`, apply: (s, l) => { s.maxOmegaMult += 0.06 * l; } },
  { id: 'meta_revbonus', branch: 'momentum', tier: 3, req: ['meta_omega'], name: 'Echoing Swing', icon: '💫', desc: '+12% reversal damage per level.', baseCost: 10, costMult: 2.05, maxLevel: 3, effect: (l) => `+${12 * l}% reversal damage`, apply: (s, l) => { s.reversalBonus += 0.12 * l; } },
  { id: 'meta_revkeep', branch: 'momentum', tier: 4, req: ['meta_revbonus'], name: 'Pendulum Blood', icon: '🔁', desc: 'Reversals keep +6% more momentum per level. Weapon damage +6% per level.', baseCost: 12, costMult: 2.25, maxLevel: 3, effect: (l) => `Reversals keep +${6 * l}% more momentum, +${6 * l}% weapon damage`, apply: (s, l) => { s.reversalKeep += 0.06 * l; s.damageMult += 0.06 * l; } },
  // FORTUNE
  { id: 'meta_coins', branch: 'fortune', tier: 1, name: 'Padded Purse', icon: '🪙', desc: '+12 starting gold per level.', baseCost: 5, costMult: 1.8, maxLevel: 4, effect: (l) => `+${12 * l} starting gold`, apply: (s, l, r) => { r.coins += 12 * l; } },
  { id: 'meta_ledger', branch: 'fortune', tier: 2, req: ['meta_coins'], name: 'Old Ledger', icon: '📒', desc: '+6 interest cap and +2 starting gold per level.', baseCost: 8, costMult: 1.9, maxLevel: 3, effect: (l) => `+${6 * l} interest cap, +${2 * l} starting gold`, apply: (s, l, r) => { s.interestCap += 6 * l; r.coins += 2 * l; } },
  { id: 'meta_shop', branch: 'fortune', tier: 3, req: ['meta_ledger'], name: 'Haggler', icon: '🏷️', desc: 'All shop prices −6% per level.', baseCost: 8, costMult: 2.05, maxLevel: 4, effect: (l) => `All shop prices −${6 * l}%`, apply: (s, l) => { s.shopMult -= 0.06 * l; } },
  { id: 'meta_luck', branch: 'fortune', tier: 4, req: ['meta_shop'], name: 'Lucky Compass', icon: '🍀', desc: 'Luck +1 and +5 starting gold per level. Luck raises card rarity, chest and power-up drops, and crit chance.', tip: 'Luck raises card rarity, chest and power-up drops, and crit chance.', baseCost: 14, costMult: 2.25, maxLevel: 3, effect: (l) => `Luck +${l} (rarer cards, drops, crits), +${5 * l} starting gold`, apply: (s, l, r) => { s.luck += l; r.coins += 5 * l; } },
  // ARCANA
  { id: 'meta_spell', branch: 'arcana', tier: 1, name: 'Arcane Spark', icon: '🔮', desc: '+20% spell damage per level.', baseCost: 7, costMult: 1.8, maxLevel: 3, effect: (l) => `+${20 * l}% spell damage`, apply: (s, l) => { s.spellMult += 0.2 * l; } },
  { id: 'meta_cd', branch: 'arcana', tier: 2, req: ['meta_spell'], name: 'Quick Cast', icon: '⏳', desc: 'Spell cooldowns −10% per level.', baseCost: 10, costMult: 1.9, maxLevel: 3, effect: (l) => `Spell cooldowns −${pctCut(0.9, l)}%`, apply: (s, l) => { s.spellCdMult *= Math.pow(0.9, l); } },
  { id: 'meta_movespd', branch: 'arcana', tier: 3, req: ['meta_cd'], name: 'Light Boots', icon: '🥾', desc: '+6% move speed and −6% dash cooldown per level.', baseCost: 8, costMult: 2.05, maxLevel: 3, effect: (l) => `+${6 * l}% move speed, −${pctCut(0.94, l)}% dash cooldown`, apply: (s, l) => { s.moveMult += 0.06 * l; s.dashCdMult *= Math.pow(0.94, l); } },
  // ELEMENTS
  { id: 'meta_ember', branch: 'elements', tier: 1, name: 'Ember Blood', icon: '🔥', desc: 'Weapon hits burn foes for 3s: +5 damage/s per level.', baseCost: 9, costMult: 1.8, maxLevel: 3, effect: (l) => `Weapon hits burn for ${5 * l} damage/s for 3s`, apply: (s, l) => { s.burn += 5 * l; } },
  { id: 'meta_frost', branch: 'elements', tier: 2, req: ['meta_ember'], name: 'Winter Touch', icon: '❄️', desc: 'Weapon hits slow foes by +8% per level for 2.2s (max 70%).', baseCost: 9, costMult: 1.9, maxLevel: 3, effect: (l) => `Weapon hits slow by ${8 * l}% for 2.2s`, apply: (s, l) => { s.chill += 0.08 * l; } },
  { id: 'meta_storm', branch: 'elements', tier: 3, req: ['meta_frost'], name: 'Storm Mark', icon: '⚡', desc: 'Weapon hits send a lightning arc to +1 foe for +8 damage per level.', baseCost: 10, costMult: 2.05, maxLevel: 3, effect: (l) => `Lightning arcs hit +${l} ${l === 1 ? 'foe' : 'foes'} for ${8 * l} damage`, apply: (s, l) => { s.shock += l; s.shockDmg += 8 * l; } },
];
export const META_BY_ID = {};
for (const m of META_UPGRADES) META_BY_ID[m.id] = m;
export function metaCost(up, level) {
  return Math.round(up.baseCost * Math.pow(up.costMult, level));
}
export function metaReqOk(id, ml) {
  const def = META_BY_ID[id];
  if (!def) return false;
  return !def.req || def.req.every((r) => ml(r) >= 1);
}

export const POWERUPS = {
  heal: { name: 'Healing Heart', color: '#7dff9b', icon: '🍎', blurb: 'Restores 25 HP.' },
  frenzy: { name: 'Battle Frenzy', color: '#ffb347', icon: '🔥', blurb: 'Fills momentum. For 8s, max swing speed +8%.' },
  aegis: { name: 'Aegis', color: '#62e6ff', icon: '🛡️', blurb: 'No damage for 6s.' },
  quake: { name: 'Quake Burst', color: '#ffd166', icon: '💥', blurb: 'Blasts nearby foes and destroys nearby shots.' },
};
