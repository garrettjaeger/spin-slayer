import { fmtNum } from '../core.js';

/** Spells. Unlimited slots, always one in every shop. One of the big-impact
 *  buys, so the costs are high (about 22-27 gold at the shop's 1/4 gold scale).
 *  Duplicates level them up. Every level makes the spell stronger: the numbers
 *  below mirror Game.updateSpells and the kill effects, so cards show the real
 *  effect of the level being offered. Damage spells also scale gently with
 *  spell power, hero level and weapon upgrades so they do not fall away late. */
export const SPELLS = [
  { id: 'ember', name: 'Ember Spark', icon: '🔥', cost: 92 },
  { id: 'frost', name: 'Frost Halo', icon: '❄️', cost: 88 },
  { id: 'bolt', name: 'Chain Lightning', icon: '⚡', cost: 100 },
  { id: 'ward', name: 'Guard Ward', icon: '🧿', cost: 100 },
  { id: 'pulse', name: 'Rift Pulse', icon: '💠', cost: 104 },
  { id: 'aura', name: 'Whirl Aura', icon: '🌪️', cost: 96 },
  { id: 'leech', name: 'Leech Rune', icon: '🩸', cost: 86 },
  { id: 'thorns', name: 'Thorn Sigil', icon: '🌵', cost: 86 },
  { id: 'meteor', name: 'Starfall', icon: '🌠', cost: 108 },
  { id: 'bloom', name: 'Grave Bloom', icon: '🌺', cost: 92 },
  { id: 'bladestep', name: 'Razor Dash', icon: '💫', cost: 96 },
];

export const SPELL_BY_ID = {};
for (const s of SPELLS) SPELL_BY_ID[s.id] = s;

const r1 = (n) => Math.round(n * 10) / 10;
const secs = (n) => `${fmtNum(r1(n))}s`;
const pct = (x) => `${Math.round(x * 100)}%`;
const SCALE_NOTE = ' Damage also grows with spell power, hero level and weapon upgrades.';

/** Real numbers of each spell at level L. Mirrors Game.updateSpells / kill effects. */
export const SPELL_FX = {
  ember: (L) => ({ dmg: 26 + 11 * (L - 1), cd: Math.max(0.9, 2.2 - 0.16 * (L - 1)) }),
  frost: (L) => {
    const slow = Math.min(0.8, Math.max(0.4, 0.62 - 0.06 * (L - 1)));
    return { range: 130 + 20 * (L - 1), slow };
  },
  bolt: (L) => ({ dmg: 26 + 11 * (L - 1), arcs: 1 + Math.floor((L - 1) / 2), cd: Math.max(1.3, 2.9 - 0.22 * (L - 1)) }),
  ward: (L) => ({ charges: 1 + Math.floor((L - 1) / 2), cd: Math.max(4.5, 8 - 1.2 * (L - 1)) }),
  pulse: (L) => ({ dmg: 30 + 12 * (L - 1), range: 150 + 20 * (L - 1), cd: Math.max(4, 7 - 0.6 * (L - 1)) }),
  aura: (L) => ({ dmg: 11 + 6 * (L - 1), range: 66 + 9 * (L - 1) }),
  leech: (L) => ({ heal: 3 + 1.5 * L }),
  thorns: (L) => ({ dmg: 10 + 5 * L }),
  meteor: (L) => ({ dmg: 60 + 20 * (L - 1), range: 100 + 14 * (L - 1), cd: Math.max(2.6, 5.4 - 0.45 * (L - 1)) }),
  bloom: (L) => ({ dmg: 17 + 7 * (L - 1), range: 84 + 11 * (L - 1) }),
  bladestep: (L) => ({ dmg: 16 + 8 * (L - 1) }),
};

// How each number is named and shown in a level-up line.
const FIELD_DEF = {
  dmg: ['Damage', (v) => fmtNum(r1(v))],
  cd: ['Cooldown', (v) => secs(v)],
  range: ['Range', (v) => `${Math.round(v)}`],
  slow: ['Slow', (v) => pct(1 - v)],
  arcs: ['Extra foes', (v) => `${Math.round(v)}`],
  charges: ['Ward charges', (v) => `${Math.round(v)}`],
  heal: ['Heal per kill', (v) => `${fmtNum(r1(v))} HP`],
};

export function spellFx(id, lvl) {
  const f = SPELL_FX[id];
  return f ? f(Math.max(1, Math.floor(lvl || 1))) : {};
}

/** Plain description of what one spell does at level L, with its real numbers. */
export function spellEffectText(id, lvl) {
  const L = Math.max(1, Math.floor(lvl || 1));
  const f = spellFx(id, L);
  switch (id) {
    case 'ember': return `Fires a homing spark at the nearest foe for ${fmtNum(r1(f.dmg))} base damage every ${secs(f.cd)}.${SCALE_NOTE}`;
    case 'frost': return `Slows foes within ${Math.round(f.range)} by ${pct(1 - f.slow)}.`;
    case 'bolt': return `Zaps the nearest foe for ${fmtNum(r1(f.dmg))} base damage, then arcs to ${f.arcs} more ${f.arcs === 1 ? 'foe' : 'foes'}. Cooldown ${secs(f.cd)}.${SCALE_NOTE}`;
    case 'ward': return `Builds ${f.charges} Ward ${f.charges === 1 ? 'charge that blocks' : 'charges that each block'} one hit. Recharges in ${secs(f.cd)}.`;
    case 'pulse': return `Shockwave: ${fmtNum(r1(f.dmg))} base damage within ${Math.round(f.range)} (60% to pillars). Parries nearby shots; heavy shots need Void Breaker. Cooldown ${secs(f.cd)}.${SCALE_NOTE}`;
    case 'aura': return `Deals ${fmtNum(r1(f.dmg))} base damage every 0.55s to foes within ${Math.round(f.range)}.${SCALE_NOTE}`;
    case 'leech': return `Kills restore ${fmtNum(r1(f.heal))} HP.`;
    case 'thorns': return `Foes that touch you take ${fmtNum(r1(f.dmg))} base damage.${SCALE_NOTE}`;
    case 'meteor': return `Calls a star onto the thickest group: ${fmtNum(r1(f.dmg))} base damage in a ${Math.round(f.range)} circle. Hits foes and pillars. Cooldown ${secs(f.cd)}.${SCALE_NOTE}`;
    case 'bloom': return `Slain foes burst for ${fmtNum(r1(f.dmg))} base damage to foes within ${Math.round(f.range)}.${SCALE_NOTE}`;
    case 'bladestep': return `Your dash cuts every foe it passes through for ${fmtNum(r1(f.dmg))} base damage.${SCALE_NOTE}`;
    default: return '';
  }
}

/** What changes from level fromLvl to toLvl, for example "Damage 37 → 48 · Cooldown 2s → 1.84s". */
export function spellUpgradeText(id, fromLvl, toLvl = fromLvl + 1) {
  const a = spellFx(id, fromLvl), b = spellFx(id, toLvl);
  const parts = [];
  for (const k of Object.keys(a)) {
    if (Math.abs(a[k] - b[k]) < 1e-9) continue;
    const def = FIELD_DEF[k] || [k, (v) => fmtNum(v)];
    const label = id === 'ward' && k === 'cd' ? 'Recharge' : def[0];
    parts.push(`${label} ${def[1](a[k])} → ${def[1](b[k])}`);
  }
  return parts.length ? parts.join(' · ') : '';
}

/** Card text for a spell offered at curLvl (0 = you do not own it yet).
 *  Shows the real effect of the level this copy gives you. */
export function spellCardDesc(id, curLvl, addLvls = 1) {
  const cur = Math.max(0, Math.floor(curLvl || 0));
  const add = Math.max(1, Math.floor(addLvls || 1));
  const lvl = cur + add;
  const effect = spellEffectText(id, lvl);
  return cur > 0 ? `At Lv ${lvl}: ${effect}` : effect;
}
