import { fmtNum } from '../core.js';

/** Magic abilities. Unlimited slots, always one in every shop. One of the big-impact
 *  buys, so the costs are high (about 22-27 coins at the shop's 1/4 gold scale).
 *  Duplicates level them up. Every level makes the spell stronger: the numbers
 *  below mirror Game.updateSpells and the kill effects, so cards show the real
 *  effect of the level being offered. */
export const SPELLS = [
  { id: 'ember', name: 'Ember Spark', icon: '🔥', cost: 92, desc: 'Fires a homing spark at the nearest foe every few seconds.' },
  { id: 'frost', name: 'Frost Halo', icon: '❄️', cost: 88, desc: 'Slows foes that come close to you.' },
  { id: 'bolt', name: 'Chain Lightning', icon: '⚡', cost: 100, desc: 'Zaps the nearest foe, then arcs to foes near it.' },
  { id: 'ward', name: 'Guard Ward', icon: '🧿', cost: 100, desc: 'Builds a Ward charge that blocks one hit, then recharges.' },
  { id: 'pulse', name: 'Rift Pulse', icon: '💠', cost: 104, desc: 'A shockwave that damages nearby foes and pillars. It turns nearby shots into parries.' },
  { id: 'aura', name: 'Whirl Aura', icon: '🌪️', cost: 96, desc: 'Damages foes that stay close to you.' },
  { id: 'leech', name: 'Leech Rune', icon: '🩸', cost: 86, desc: 'Kills restore a little HP. Higher levels restore more.' },
  { id: 'thorns', name: 'Thorn Sigil', icon: '🌵', cost: 86, desc: 'Foes that hurt you take damage back.' },
  { id: 'meteor', name: 'Starfall', icon: '🌠', cost: 108, desc: 'Calls a falling star onto the thickest group of foes. It hits foes and pillars in a wide circle.' },
  { id: 'bloom', name: 'Grave Bloom', icon: '🌺', cost: 92, desc: 'Slain foes burst into a toxic bloom that hurts foes near them.' },
  { id: 'bladestep', name: 'Razor Dash', icon: '💫', cost: 96, desc: 'Your dash cuts every foe it passes through.' },
];

export const SPELL_BY_ID = {};
for (const s of SPELLS) SPELL_BY_ID[s.id] = s;

const r1 = (n) => Math.round(n * 10) / 10;
const secs = (n) => `${fmtNum(r1(n))}s`;
const pct = (x) => `${Math.round(x * 100)}%`;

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
  range: ['Range', (v) => `${Math.round(v)} px`],
  slow: ['Slow', (v) => pct(1 - v)],
  arcs: ['Extra targets', (v) => `${Math.round(v)}`],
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
    case 'ember': return `Fires a homing spark at the nearest foe every ${secs(f.cd)}. Damage ${fmtNum(r1(f.dmg))}.`;
    case 'frost': return `Slows foes within ${Math.round(f.range)} px by ${pct(1 - f.slow)}.`;
    case 'bolt': return `Zaps the nearest foe for ${fmtNum(r1(f.dmg))}, then arcs to ${f.arcs} more ${f.arcs === 1 ? 'foe' : 'foes'}. Cooldown ${secs(f.cd)}.`;
    case 'ward': return `Builds ${f.charges} Ward ${f.charges === 1 ? 'charge' : 'charges'} that block one hit each. Recharge ${secs(f.cd)}.`;
    case 'pulse': return `Shockwave: ${fmtNum(r1(f.dmg))} damage in ${Math.round(f.range)} px, breaks pillars and turns shots into parries. Cooldown ${secs(f.cd)}.`;
    case 'aura': return `Deals ${fmtNum(r1(f.dmg))} damage every 0.55s to foes within ${Math.round(f.range)} px.`;
    case 'leech': return `Kills restore ${fmtNum(r1(f.heal))} HP.`;
    case 'thorns': return `Foes that hurt you take ${fmtNum(r1(f.dmg))} damage back.`;
    case 'meteor': return `Starfall: ${fmtNum(r1(f.dmg))} damage in a ${Math.round(f.range)} px circle around the thickest group. Cooldown ${secs(f.cd)}.`;
    case 'bloom': return `Slain foes burst: ${fmtNum(r1(f.dmg))} damage within ${Math.round(f.range)} px.`;
    case 'bladestep': return `Your dash cuts every foe it passes for ${fmtNum(r1(f.dmg))} damage.`;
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
    parts.push(`${def[0]} ${def[1](a[k])} → ${def[1](b[k])}`);
  }
  return parts.length ? parts.join(' · ') : '';
}

/** Card text for a spell offered at curLvl (0 = you do not own it yet).
 *  Shows the real effect of the level this copy gives you. */
export function spellCardDesc(id, curLvl, addLvls = 1) {
  const cur = Math.max(0, Math.floor(curLvl || 0));
  const add = Math.max(1, Math.floor(addLvls || 1));
  const lvl = cur + add;
  return `Lv ${lvl}: ${spellEffectText(id, lvl)}`;
}
