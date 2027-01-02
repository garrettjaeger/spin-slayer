/* Level speed bot simulation for the speed coin bonus and enemy scaling.
 *
 * Runs the REAL game loop (src/game.js Game.update) headless in Node, driven by
 * an invincible spin-and-approach bot with explicit shopping policies. It prints
 * the simulated mean and median clear time per level next to the par time the
 * game uses, so par times and the speed bonus can be re-run after any balance
 * change:
 *
 *   node scripts/sim-speed.mjs                        full 13-run mix (about 35 s)
 *   node scripts/sim-speed.mjs --fit                  also refit the story par curve
 *   node scripts/sim-speed.mjs --policy forge --runs 1  quick single run
 *   node scripts/sim-speed.mjs --endless 6            also play levels 19-24
 *   node scripts/sim-speed.mjs --model                only print the par curve
 *   node scripts/sim-speed.mjs --mortal               real health: test difficulty and deaths
 *
 *   npm run sim                                       same as the first form
 *
 * By default the bot is invincible (full HP and permanent invulnerability
 * frames) so clear times measure speed only and the par fit stays stable. It
 * stands at swing reach and never dodges.
 * With --mortal the bot plays with its real health: enemy hits hurt and a
 * death ends the run. It eats Campfire Stew in shops when hurt (to 85% HP, up
 * to 4 bowls a visit), values health/armor/healing gear and perks, and reacts
 * to telegraphed attacks: it steps out of melee arcs, slams, lunges and
 * charges, sidesteps shots and heavy orbs, and dashes when a hit is about to
 * land. Mortal runs print a difficulty table with damage taken, hits taken,
 * share of runs hurt, HP left at the level clear and deaths per level. `--fit`
 * is skipped in mortal mode because a level's time must not depend on who died.
 *
 * Story health is shaped per level by LEVEL_HP_MULT in src/balance.js, fitted
 * so the median clear time rises inside every world (L1 < L2 < L3) and each
 * new world's L1 lands a little under the previous world's L3 while staying
 * above the previous world's L1. After editing LEVEL_HP_MULT, run --fit and
 * paste the new PAR_COEF (and check PAR_ENDLESS_BASE/FLOOR with --endless 6).
 *
 * The mix matches the calibration runs: forge 5, weapon 3, perks 3, light 2.
 * Every run is seeded from the policy name and run index, so results repeat.
 * The story par curve (PAR_COEF in src/balance.js) is a quartic fit to the mix
 * MEDIAN divided by PAR_FIT_RATIO (0.85); the median is used because a weak
 * build (a low weapon with few forges) can take several times as long as the
 * others and would pull a mean up. `--fit` prints new coefficients to paste
 * into src/balance.js after enemy or upgrade changes. Endless par eases from
 * PAR_ENDLESS_BASE down to PAR_ENDLESS_FLOOR (PAR_ENDLESS_EASE) and holds;
 * there is no separate story cutoff for it. The bot's purse ignores
 * speed-bonus gold, so a par change never changes the simulated runs.
 *
 * Table notes: `hit` is the bot's mean weapon hit, `hits` is avgHP / hit (how
 * many hits a foe needs), `eDmg` is the mean scaled hit of a spawned foe, and
 * `dmg/time` is the bot's damage per second. A run that stops making progress
 * hits the MAX_LEVEL_TIME guard and is listed as a timeout; slow runs below
 * the guard are measured normally and count in the medians.
 */
import { Game } from '../src/game.js';
import {
  FIELD, ARM_LEN, STORY_LEVELS, WAVES_PER_LEVEL, WEAPONS, PERKS, SPELLS, ARMOR, ITEMS,
  GEAR_BY_ID, PERK_BY_ID, RARITY_BY_ID, ENEMIES, weaponBaseFor, gearModsFor,
  PAR_FIT_RATIO, PAR_LEVEL_MID, PAR_LEVEL_SPAN,
} from '../src/config.js';
import { mulberry32 } from '../src/utils.js';

const DT = 1 / 60;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Safety guard in game seconds: stops a run that stops making progress. It is
// not a balance limit, so it sits well above the slowest weak-build clear at
// the final level; slow runs must still be measured instead of dropped.
const MAX_LEVEL_TIME = 600;
const DEFAULT_MIX = [
  { policy: 'forge', runs: 5 },
  { policy: 'weapon', runs: 3 },
  { policy: 'perks', runs: 3 },
  { policy: 'light', runs: 2 },
];

/* ------------------------------------------------------------------ */
/* Bot shopping policies                                               */
/* ------------------------------------------------------------------ */

/** Order in which a policy spends its gold on the shop shelves. */
export const POLICIES = {
  // Weapon forges first, then perks and gear.
  forge: { order: ['forge', 'perk', 'gearUpgrade', 'spell', 'weapon', 'gear'], maxBuys: 99 },
  // New weapons (only when stronger) and forges first, then perks and gear.
  weapon: { order: ['weapon', 'forge', 'perk', 'gearUpgrade', 'spell', 'gear'], maxBuys: 99 },
  // Perks first, then gear upgrades, spells and the rest.
  perks: { order: ['perk', 'gearUpgrade', 'spell', 'gear', 'forge', 'weapon'], maxBuys: 99 },
  // Light spender: at most five cards per shop, perks first. A slower build
  // than the others (it leaves the shop with cards unsold), but it finishes
  // the story.
  light: { order: ['perk', 'forge', 'gearUpgrade', 'spell', 'weapon', 'gear'], maxBuys: 5 },
};

function offerClass(o) {
  if (o.kind === 'weapon') return o.upgrade ? 'forge' : 'weapon';
  if (o.kind === 'perk') return 'perk';
  if (o.kind === 'spell') return 'spell';
  if (o.kind === 'armor' || o.kind === 'item') return o.upgrade ? 'gearUpgrade' : 'gear';
  return 'other';
}

/** Rough power value of a list of gear mods, used to compare gear pieces.
 *  The mortal bot values health, armor and healing much more: a glass cannon
 *  that never dodges dies early. */
function modsValue(g, mods) {
  const mortal = !!(g && g._simMortal);
  let v = 0;
  for (const [k, val] of Object.entries(mods || {})) {
    if (k === 'damageMult') v += val * 160;
    else if (k === 'maxOmegaMult') v += val * 180;
    else if (k === 'critChance') v += val * 260;
    else if (k === 'critMult') v += val * 60;
    else if (k === 'spellMult') v += val * 60;
    else if (k === 'headSizeMult') v += val * 40;
    else if (k === 'spinRateMult') v += val * 60;
    else if (k === 'maxHp') v += val * (mortal ? 2.4 : 0.45);
    else if (k === 'armor') v += val * (mortal ? 16 : 3.5);
    else if (k === 'dodge') v += val * (mortal ? 220 : 0);
    else if (k === 'lifesteal') v += val * (mortal ? 40 : 0);
    else if (k === 'regen') v += val * (mortal ? 30 : 0);
    else if (k === 'waveHeal') v += val * (mortal ? 1.0 : 0);
    else if (k === 'healMult') v += val * (mortal ? 50 : 0);
    else if (k === 'luck') v += val * 12;
    else if (k === 'coinMult') v += val * 10;
    else if (typeof val === 'number') v += val * 2;
  }
  return v;
}

function gearValue(g, kind, id, rarity, lvl) {
  const def = GEAR_BY_ID[id];
  if (!def) return -Infinity;
  return modsValue(g, gearModsFor(def, rarity || 'common', lvl || 1));
}

function itemValue(g, id) {
  const gi = g.gearInfo(id);
  return gearValue(g, 'item', id, gi.r, gi.lvl);
}

/** Index of the weakest equipped item (used when an item must replace one). */
function worstItemIndex(g) {
  let worst = 0, low = Infinity;
  (g.run.items || []).forEach((id, i) => {
    const v = itemValue(g, id);
    if (v < low) { low = v; worst = i; }
  });
  return worst;
}

/** Would the bot want this shop card? */
function worthBuying(g, o) {
  if (o.kind === 'weapon' && !o.upgrade) {
    const W = WEAPONS[o.id];
    if (!W) return false;
    const base = weaponBaseFor(W, o.rarity, o.startLevel || 1);
    if (g.hasTwinWield && g.hasTwinWield() && !g.run.weapon2) return true;
    return base >= g.weaponBaseDamage(g.weapon) * 1.12;
  }
  if (o.kind === 'armor' && !o.upgrade) {
    const def = GEAR_BY_ID[o.id];
    const curId = (g.run.armor || []).find((id) => (GEAR_BY_ID[id] || {}).slot === def.slot);
    if (!curId) return true;
    const gi = g.gearInfo(curId);
    return gearValue(g, 'armor', o.id, o.rarity, 1) > gearValue(g, 'armor', curId, gi.r, gi.lvl);
  }
  if (o.kind === 'item' && !o.upgrade) {
    if (g.run.items.includes(o.id)) return false;
    if ((g.run.items || []).length < g.itemSlots()) return true;
    const wv = itemValue(g, g.run.items[worstItemIndex(g)]);
    return gearValue(g, 'item', o.id, o.rarity, 1) > wv;
  }
  return true;
}

/** Spend gold in the shop according to the policy. Returns the number of buys. */
function shopPhase(g, policy) {
  let bought = 0;
  // Mortal bot buys armor and items before spells and weapons (the saving rule
  // below still holds gold for a wanted forge or weapon card).
  const order = g._simMortal
    ? policy.order.filter((c) => c !== 'gear').flatMap((c) => (c === 'spell' ? ['gear', 'spell'] : [c]))
    : policy.order;
  for (const cls of order) {
    if (bought >= policy.maxBuys) break;
    const picks = g.shopOffers
      .filter((o) => !o.sold && offerClass(o) === cls && worthBuying(g, o) && o.cost <= g.run.coins)
      .sort((a, b) => a.cost - b.cost);
    for (const o of picks) {
      if (bought >= policy.maxBuys) break;
      if (o.sold || o.cost > g.run.coins) continue;
      // Weapon damage is the core of the build. Skip small cards and carry the
      // gold to the next shop while a wanted forge or weapon card is on the
      // shelf but still out of reach (or would drop out of reach after this
      // buy), instead of sinking the gold into cheap cards.
      const clsNow = offerClass(o);
      if (clsNow !== 'forge' && clsNow !== 'weapon' && g.shopOffers.some((s) => !s.sold && (offerClass(s) === 'forge' || offerClass(s) === 'weapon') && worthBuying(g, s) && s.cost > g.run.coins - o.cost)) break;
      let res;
      if (o.kind === 'item' && !o.upgrade && !g.run.items.includes(o.id) && g.run.items.length >= g.itemSlots()) {
        res = g.buyOffer(o.uid, worstItemIndex(g));
      } else {
        res = g.buyOffer(o.uid);
      }
      if (res === 'choose') res = g.buyOffer(o.uid, 0);
      if (res === true) bought++;
    }
  }
  return bought;
}

/** Mortal bot: eat Campfire Stew in the shop when hurt. Heals toward 85% of
 *  max HP, at most 4 bowls a visit while the bot can pay. Returns bowls eaten. */
function healPhase(g) {
  let bowls = 0;
  while (bowls < 4 && g.player.hp < g.stats.maxHp * 0.85 - 0.5) {
    if (g.stewCost() > g.run.coins) break;
    if (!g.buyStew()) break;
    bowls++;
  }
  return bowls;
}

/** Rough DPS power score of a stat block, used only to rank reward perks. */
function powerScore(g, s) {
  const W = (g.weapon && g.weapon.def) || WEAPONS.mace;
  const spin = 1.3 + 0.7 * (s.maxOmegaMult || 1);
  const cc = Math.min(0.85, (W.critChance || 0.05) + (s.critChance || 0) + 0.05);
  const cm = (W.critMult || 1.8) + (s.critMult || 0);
  const crit = 1 + cc * Math.max(0, cm - 1);
  const weapon = (s.damageMult || 0.8) * spin * crit * (0.75 + 0.25 * (s.headSizeMult || 1));
  const spell = 0.22 * (s.spellMult || 1) / Math.max(0.1, s.spellCdMult || 1);
  const extras = 0.02 * (s.luck || 0) + 0.3 * ((s.burn || 0) / 40 + (s.shockDmg || 0) / 30);
  // Mortal bot also values staying alive when it picks a reward perk.
  const survive = g && g._simMortal ? 0.07 * (s.maxHp || 0) + 0.9 * (s.armor || 0) + 10 * (s.lifesteal || 0) + 8 * (s.regen || 0) + 0.45 * (s.waveHeal || 0) : 0;
  return weapon + spell + extras + survive;
}

/** Pick the reward perk that adds the most power for this bot. */
function pickRewardIndex(g) {
  const list = g.rewardChoices || [];
  let best = 0, bestGain = -Infinity;
  const before = powerScore(g, g.stats);
  list.forEach((o, i) => {
    if (o.kind !== 'perk') { if (bestGain === -Infinity) bestGain = 0; return; }
    const p = PERK_BY_ID[o.id];
    if (!p || !p.apply) return;
    const tmp = { ...g.stats };
    try { p.apply(tmp, { player: null }, o.eff || 1); } catch { return; }
    const gain = powerScore(g, tmp) - before;
    if (gain > bestGain) { bestGain = gain; best = i; }
  });
  return best;
}

/** Should the bot accept this chest card, or take the gold instead? */
function worthChest(g, o) {
  if (!o) return false;
  if (o.kind === 'weapon' && !o.upgrade) {
    const W = WEAPONS[o.id];
    if (!W) return false;
    if (g.hasTwinWield && g.hasTwinWield() && !g.run.weapon2) return true;
    return weaponBaseFor(W, o.rarity, 1) >= g.weaponBaseDamage(g.weapon) * 1.05;
  }
  if (o.kind === 'armor') {
    const def = GEAR_BY_ID[o.id];
    const curId = (g.run.armor || []).find((id) => (GEAR_BY_ID[id] || {}).slot === def.slot);
    if (!curId) return true;
    const gi = g.gearInfo(curId);
    return gearValue(g, 'armor', o.id, o.rarity, 1) > gearValue(g, 'armor', curId, gi.r, gi.lvl);
  }
  if (o.kind === 'item') {
    if (g.run.items.includes(o.id)) return true; // upgrade
    if ((g.run.items || []).length < g.itemSlots()) return true;
    const wv = itemValue(g, g.run.items[worstItemIndex(g)]);
    return gearValue(g, 'item', o.id, o.rarity, 1) > wv;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Bot movement                                                        */
/* ------------------------------------------------------------------ */

/** Mortal bot self-preservation: move out of telegraphed attacks (melee arcs,
 *  slams, lunges, charges), strafe shooters and incoming shots, and ask for a
 *  dash when a hit is about to land while the bot is still inside the danger
 *  area. Returns a movement wish plus the dash request. */
function dangerMove(g) {
  const p = g.player;
  let dx = 0, dy = 0, sx = 0, sy = 0, dash = false;
  const push = (vx, vy, w) => {
    const l = Math.hypot(vx, vy);
    if (l > 1e-6) { dx += (vx / l) * w; dy += (vy / l) * w; }
  };
  // Soft pushes only lean the attack plan aside; they never replace it.
  const lean = (vx, vy, w) => {
    const l = Math.hypot(vx, vy);
    if (l > 1e-6) { sx += (vx / l) * w; sy += (vy / l) * w; }
  };
  // Of two opposite sideways directions, pick the one that heads toward the arena centre.
  const awayFromWall = (tx, ty) => (((tx * (FIELD.cx - p.x) + ty * (FIELD.cy - p.y)) >= 0) ? 1 : -1);
  for (const e of g.enemies) {
    if (e.dead || e.state === 'spawn') continue;
    const def = e.def || {};
    const ex = p.x - e.x, ey = p.y - e.y;
    const d = Math.hypot(ex, ey) || 0.001;
    const state = e.state;
    if (state === 'windup') {
      const rem = Math.max(0, e.windupTime - e.t);
      const kind = e.attackKind;
      if (kind === 'melee') {
        const reach = (def.range || 80) + p.radius + 12;
        let diff = Math.atan2(ey, ex) - (e.aim || 0);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (d < reach && Math.abs(diff) <= (def.arc || 1.3) / 2 + 0.22) {
          push(ex, ey, 2.4); // back out of reach
          const side = diff >= 0 ? 1 : -1; // and slip out of the arc
          push((-ey / d) * side, (ex / d) * side, 1.4);
          if (rem < 0.2 && d < reach - 8) dash = true;
        }
      } else if (kind === 'slam' || kind === 'nova') {
        const r = (kind === 'nova' ? (def.novaRadius || 135) : (def.slamRadius || 100)) + p.radius + 14;
        if (d < r + 26) {
          push(ex, ey, 3.0);
          if (rem < 0.24 && d < r - 10) dash = true;
        }
      } else if (kind === 'lunge' || kind === 'charge') {
        const charging = kind === 'charge';
        const cx = charging ? (e.chargeX || 0) : Math.cos(e.aim || 0);
        const cy = charging ? (e.chargeY || 0) : Math.sin(e.aim || 0);
        const range = charging
          ? (e.chargeSpeed || def.chargeSpeed || 450) * (e.chargeTime || def.chargeTime || 0.4)
          : (def.lungeSpeed || 360) * (def.lungeTime || 0.26);
        const halfW = e.radius + p.radius + 22;
        const along = (p.x - e.x) * cx + (p.y - e.y) * cy;
        const perp = -(p.x - e.x) * cy + (p.y - e.y) * cx;
        if (along > -e.radius && along < range + halfW && Math.abs(perp) < halfW) {
          const side = perp >= 0 ? 1 : -1;
          push(-cy * side - cx * 0.35, cx * side - cy * 0.35, 2.8);
          if (rem < 0.2 && Math.abs(perp) < halfW - 12) dash = true;
        }
      } else if ((kind === 'shoot' || kind === 'cast' || kind === 'throw' || kind === 'ring') && rem < 0.38 && d < 300) {
        // Step aside only just before the shot leaves, and only lean: strafing
        // a whole wind-up (or a dozen casters at once) would keep the bot
        // circling at range instead of closing in.
        const ux = ex / d, uy = ey / d;
        const side = awayFromWall(-uy, ux);
        lean(-uy * side, ux * side, 1.0);
      }
    } else if (state === 'lunge' || state === 'charge') {
      const charging = state === 'charge';
      const cx = charging ? (e.chargeX || 0) : (e.lungeX || 0);
      const cy = charging ? (e.chargeY || 0) : (e.lungeY || 0);
      const range = charging
        ? (e.chargeSpeed || def.chargeSpeed || 450) * (e.chargeTime || def.chargeTime || 0.4)
        : (def.lungeSpeed || 360) * (def.lungeTime || 0.26);
      const halfW = e.radius + p.radius + 20;
      const along = (p.x - e.x) * cx + (p.y - e.y) * cy;
      const perp = -(p.x - e.x) * cy + (p.y - e.y) * cx;
      if (along > -e.radius - 20 && along < range + 60 && Math.abs(perp) < halfW) {
        const side = perp >= 0 ? 1 : -1;
        push(-cy * side, cx * side, 2.8);
      }
    }
  }
  // Only heavy shots (the ones the weapon cannot parry) and only when they are
  // close: running from every orb in flight turns the bot into a permanent
  // circle and stalls the level.
  for (const pr of g.projectiles || []) {
    if (pr.dead || !pr.heavy) continue;
    const rx = p.x - pr.x, ry = p.y - pr.y;
    const d = Math.hypot(rx, ry) || 1;
    const vr = Math.hypot(pr.vx, pr.vy) || 1;
    const toward = (pr.vx * rx + pr.vy * ry) / (vr * d);
    if (toward > 0.35 && d < 115) {
      const tx = -pr.vy / vr, ty = pr.vx / vr;
      const side = awayFromWall(tx, ty);
      push(tx * side, ty * side, 1.6);
      if (d < 48 && d / vr < 0.2) dash = true;
    }
  }
  return { x: dx, y: dy, sx, sy, dash };
}

function botInput(g, mem) {
  const p = g.player;
  const w = g.weapon;
  const reachMain = ARM_LEN + w.lengthFor(g.stats) + w.headRadius(g.stats);
  const reachOff = g.offhand ? ARM_LEN + g.offhand.lengthFor(g.stats) + g.offhand.headRadius(g.stats) : 0;
  const reach = Math.max(reachMain, reachOff);
  // Nearest living foe, with target lock: keep the current foe unless another
  // is much closer. Without it the bot flip-flops between two foes on opposite
  // sides (or a pack around it) and never closes on either.
  const score = (e) => Math.hypot(e.x - p.x, e.y - p.y) - (e.boss ? 30 : 0) + (e.state === 'spawn' ? 80 : 0);
  let foe = null, best = Infinity;
  for (const e of g.enemies) {
    if (e.dead) continue;
    const d = score(e);
    if (d < best) { best = d; foe = e; }
  }
  if (mem.targetId) {
    const prev = g.enemies.find((e) => !e.dead && e.id === mem.targetId);
    if (prev && score(prev) <= best * 1.3 + 25) foe = prev;
  }
  mem.targetId = foe ? foe.id : 0;
  let mx = 0, my = 0;
  if (foe) {
    // Stand point: a spot on a ring around the target, at swing reach. Try 12
    // angles and take the one outside every pillar's clank band (the ring the
    // weapon head sweeps), clear of walls, and closest to the hero. Walking
    // straight to that point both closes on the target and backs out of a pack
    // that is hugging the hero inside the swing's dead zone. A plain "stand at
    // 0.82 reach" rule parks in the clank band or jitters inside a pack.
    const hr = w.headRadius(g.stats);
    const stand = reach * 0.82;
    let sx = foe.x, sy = foe.y, bestScore = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const cx = clamp(foe.x + Math.cos(a) * stand, FIELD.x + 30, FIELD.x2 - 30);
      const cy = clamp(foe.y + Math.sin(a) * stand, FIELD.y + 30, FIELD.y2 - 30);
      let pen = 0;
      // A rim clamp pulls the point inward, back toward the dead zone under the
      // swing. Leaving the dead zone matters more than dodging a pillar clank
      // (pillars break; a hug does not).
      const ring = Math.hypot(cx - foe.x, cy - foe.y);
      if (ring < stand) pen += (stand - ring) * 2;
      for (const o of g.obstacles) {
        const d = Math.hypot(cx - o.x, cy - o.y);
        const band = 0.82 * hr + o.r + 12;
        const inner = Math.max(o.r + p.radius + 2, reach - band);
        const outer = reach + band;
        if (d < o.r + p.radius + 12) pen += 400; // too close to the pillar body
        else if (d > inner - 6 && d < outer + 6) pen += 120; // the weapon would clank
      }
      // Keep off the rim and out of corners.
      const rim = 46;
      if (cx - FIELD.x < rim) pen += rim - (cx - FIELD.x);
      if (FIELD.x2 - cx < rim) pen += rim - (FIELD.x2 - cx);
      if (cy - FIELD.y < rim) pen += rim - (cy - FIELD.y);
      if (FIELD.y2 - cy < rim) pen += rim - (FIELD.y2 - cy);
      const score = pen + 0.05 * Math.hypot(cx - p.x, cy - p.y);
      if (score < bestScore) { bestScore = score; sx = cx; sy = cy; }
    }
    const tx = sx - p.x, ty = sy - p.y;
    const td = Math.hypot(tx, ty) || 1;
    if (td > 7) { mx = tx / td; my = ty / td; }
    // Slide around a pillar body that sits right in the path.
    for (const o of g.obstacles) {
      const ox = p.x - o.x, oy = p.y - o.y; // pillar -> hero
      const od = Math.hypot(ox, oy) || 1;
      const clear = o.r + p.radius + 26;
      if (od < clear) {
        const k = (clear - od) / 26;
        const side = (ox * ty - oy * tx) >= 0 ? 1 : -1;
        mx += (ox / od) * k * 0.9 + (-oy / od) * side * k * 1.3;
        my += (oy / od) * k * 0.9 + (ox / od) * side * k * 1.3;
      }
    }
  }
  // Wall bias: stay off the rim.
  const wallBias = () => {
    const m = 64;
    const left = p.x - FIELD.x, right = FIELD.x2 - p.x, top = p.y - FIELD.y, bot = FIELD.y2 - p.y;
    if (left < m) mx += ((m - left) / m) * 1.6;
    if (right < m) mx -= ((m - right) / m) * 1.6;
    if (top < m) my += ((m - top) / m) * 1.6;
    if (bot < m) my -= ((m - bot) / m) * 1.6;
  };
  wallBias();
  let dash = false;
  if (mem.mortal) {
    // Survival overrides the attack plan: leave the danger area first.
    const dg = dangerMove(g);
    if (dg.x || dg.y) {
      mx = mx * 0.2 + dg.x * 1.3;
      my = my * 0.2 + dg.y * 1.3;
    }
    if (dg.sx || dg.sy) {
      mx += dg.sx * 0.55;
      my += dg.sy * 0.55;
    }
    if (dg.x || dg.y || dg.sx || dg.sy) wallBias();
    dash = dg.dash && p.dashCd <= 0 && p.dashT <= 0;
  }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  // Spin toward the open flank of a shield foe. 0 keeps auto-spin going.
  let swingDir = 0;
  if (foe && foe.shieldSide) {
    const want = -foe.shieldSide;
    if ((g.spinDir || 1) !== want) swingDir = want;
  }
  return { moveX: mx, moveY: my, swingDir, dash };
}

/* ------------------------------------------------------------------ */
/* One simulated run                                                   */
/* ------------------------------------------------------------------ */

/**
 * Play one full run with the real game loop.
 * Returns { levels: [{ level, time, par, bonus, timeout, damage, dps, weaponBase, damageMult, gear }], ... }
 */
export function simulateRun(policyName, runIndex = 0, opts = {}) {
  const policy = POLICIES[policyName] || POLICIES.forge;
  const maxLevel = opts.maxLevel || STORY_LEVELS;
  const endlessExtra = opts.endlessExtra || 0;
  const mortal = !!opts.mortal;
  let nameHash = 7;
  for (let i = 0; i < policyName.length; i++) nameHash = (Math.imul(nameHash, 31) + policyName.charCodeAt(i)) >>> 0;
  const seed = (0x9e3779b9 ^ Math.imul(runIndex + 1, 2654435761) ^ Math.imul(nameHash, 40503)) >>> 0;
  const rng = mulberry32(seed);
  const origRandom = Math.random;
  Math.random = rng;
  const audio = new Proxy({}, { get: () => () => {} });
  const g = new Game(audio);
  g._simMortal = mortal;
  const levels = [];
  let failed = null;
  let death = null;
  const stats = { shops: 0, buys: 0, spent: 0, coins: 0, stews: 0 };
  const botMem = { targetId: 0, mortal };
  let finalStats = null;
  try {
    g.startRun();
    let stepsInLevel = 0;
    let lastLevel = 0;
    let lastDamage = 0;
    let lastSpawnHp = 0;
    let lastSpawnN = 0;
    let lastSpawnDmg = 0;
    let spawnHp = 0;
    let spawnN = 0;
    let spawnDmg = 0;
    const origSpawnEnemyAt = g.spawnEnemyAt.bind(g);
    g.spawnEnemyAt = (...args) => { const e = origSpawnEnemyAt(...args); spawnHp += e.maxHp; spawnDmg += e.damage || 0; spawnN++; return e; };
    const dmgBy = {};
    const origDamageEnemy = g.damageEnemy.bind(g);
    g.damageEnemy = (e, rawDmg, hx, hy, dx, dy, force, opts = {}) => {
      const key = opts.weaponHit ? 'weapon' : opts.spell ? 'spell' : opts.dot ? 'burn' : opts.shock ? 'shock'
        : opts.fromQuake ? 'quake' : opts.fromThorns ? 'thorns' : opts.mult !== undefined ? 'proc' : 'other';
      const before = g.run.damageDealt || 0;
      const res = origDamageEnemy(e, rawDmg, hx, hy, dx, dy, force, opts);
      const d = (g.run.damageDealt || 0) - before;
      if (d > 0) dmgBy[key] = (dmgBy[key] || 0) + d;
      return res;
    };
    // Real damage taken (after armor, dodge, wards): track HP actually lost.
    let takenTotal = 0, hitsTotal = 0, lastTaken = 0, lastHits = 0;
    const origDamagePlayer = g.damagePlayer.bind(g);
    g.damagePlayer = (amount, srcX, srcY, kind, limb) => {
      const before = g.player.hp;
      const res = origDamagePlayer(amount, srcX, srcY, kind, limb);
      const lost = before - g.player.hp;
      if (lost > 0) { takenTotal += lost; hitsTotal++; }
      return res;
    };
    let guard = 0;
    const record = (lvl, extra = {}) => {
      if (levels.some((r) => r.level === lvl)) return;
      const dmg = Math.max(0, (g.run.damageDealt || 0) - lastDamage);
      const ehp = Math.max(0, spawnHp - lastSpawnHp);
      const count = Math.max(0, spawnN - lastSpawnN);
      const time = g.lastLevelTime || 0;
      const edmg = count > 0 ? Math.max(0, spawnDmg - lastSpawnDmg) / count : 0; // mean scaled hit of a spawned foe
      const dmgTaken = Math.max(0, takenTotal - lastTaken);
      const hitsTaken = Math.max(0, hitsTotal - lastHits);
      const hpEnd = Math.max(0, g.player.hp), maxHpEnd = g.stats.maxHp || 1;
      levels.push({
        level: lvl, time, par: g.lastLevelPar || 0, bonus: g.lastSpeedBonus || 0,
        damage: dmg, ehp, count, avgHp: count > 0 ? ehp / count : 0, edmg, dps: time > 0 ? dmg / time : 0,
        weaponBase: g.weaponBaseDamage(g.weapon), damageMult: g.stats.damageMult || 0,
        omega: g.stats.maxOmegaMult || 1, critC: (g.stats.critChance || 0) + g.luckCrit(), critM: (g.stats.critMult || 0) + (g.weapon.def.critMult || 1.8),
        burn: g.stats.burn || 0, shockDmg: g.stats.shockDmg || 0, spellMult: g.stats.spellMult || 1,
        hit: g.weaponBaseDamage(g.weapon) * (g.stats.damageMult || 0) * (1.3 + 0.7 * (g.stats.maxOmegaMult || 1)) * (1 + Math.min(0.85, (g.stats.critChance || 0) + g.luckCrit()) * Math.max(0, ((g.stats.critMult || 0) + (g.weapon.def.critMult || 1.8)) - 1)),
        wlvl: g.run.weaponLevel || 1, perks: Object.values(g.run.perks || {}).reduce((a, b) => a + b, 0),
        gear: (g.run.armor || []).length + (g.run.items || []).length, spells: Object.values(g.run.spells || {}).reduce((a, b) => a + b, 0),
        coins: g.run.coins || 0, timeout: false, dmgTaken, hitsTaken, hpEnd, maxHpEnd, ...extra,
      });
      lastDamage = g.run.damageDealt || 0;
      lastSpawnHp = spawnHp;
      lastSpawnN = spawnN;
      lastSpawnDmg = spawnDmg;
      lastTaken = takenTotal;
      lastHits = hitsTotal;
      lastLevel = lvl;
    };
    const targetLevel = maxLevel + endlessExtra;
    while (guard++ < 4000000) {
      const st = g.state;
      if (st === 'playing' || st === 'clearing') {
        // Speed calibration keeps the bot alive and untouchable (pure clear
        // time). Mortal mode leaves health alone: hits hurt, and a death ends
        // the run. The invincible bot never dodges; the mortal bot uses
        // dangerMove() in botInput to step or dash out of attacks.
        if (!mortal) {
          g.player.hp = g.stats.maxHp;
          g.player.inv = 1;
        }
        g.update(DT, botInput(g, botMem));
        stepsInLevel += DT;
        if (stepsInLevel > MAX_LEVEL_TIME) {
          const lvl = g.level;
          record(lvl, { time: stepsInLevel, timeout: true });
          failed = `timeout at level ${lvl}`;
          break;
        }
      } else if (st === 'chest') {
        const o = g.chestOffer;
        let done = false;
        if (o && worthChest(g, o)) {
          if (o.kind === 'item' && !g.run.items.includes(o.id) && g.run.items.length >= g.itemSlots()) {
            done = g.acceptChest(worstItemIndex(g));
          } else {
            done = g.acceptChest();
          }
        }
        if (!done) g.denyChest();
        if (g.state === 'chest') g.denyChest();
      } else if (st === 'levelclear') {
        record(g.level);
        if (g.level >= targetLevel) break;
        // Calibration ignores the speed-bonus gold: the bot still reports the
        // bonus, but its purse does not depend on the par curve. Otherwise a
        // par change shifts its shopping, which shifts every later random roll
        // and makes the par fit move every time it is re-run.
        g.run.coins = Math.max(0, g.run.coins - (g.lastSpeedBonus || 0));
        stepsInLevel = 0;
        g.continueLevelClear();
      } else if (st === 'reward') {
        g.chooseReward(pickRewardIndex(g));
        if (g.state === 'reward') g.chooseReward(0);
      } else if (st === 'shop') {
        stats.shops++;
        stats.coins += g.run.coins;
        const beforeCoins = g.run.coins;
        if (mortal) stats.stews += healPhase(g);
        const n = shopPhase(g, policy);
        stats.buys += n;
        stats.spent += Math.max(0, beforeCoins - g.run.coins);
        if (g.state === 'shop') g.nextWave();
        stepsInLevel = 0;
      } else if (st === 'victory') {
        record(g.level);
        if (g.run.endless || endlessExtra <= 0 || g.level >= targetLevel) break;
        g.continueEndless();
      } else if (st === 'gameover') {
        const lvlNow = g.level || 1;
        death = {
          level: lvlNow, wave: g.wave || 1, time: g.run.levelTime || 0,
          dmgTaken: Math.max(0, takenTotal - lastTaken), hitsTaken: Math.max(0, hitsTotal - lastHits),
        };
        failed = `died at level ${lvlNow} wave ${death.wave} (${death.time.toFixed(0)}s)`;
        break;
      } else {
        failed = `unexpected state ${st} at level ${g.level}`;
        break;
      }
    }
    const s = g.stats || {};
    finalStats = {
      weapon: g.run.weapon, wlvl: g.run.weaponLevel, wrare: g.run.weaponRarity, base: g.weaponBaseDamage(g.weapon),
      damageMult: s.damageMult, maxOmegaMult: s.maxOmegaMult, spinRateMult: s.spinRateMult, headSizeMult: s.headSizeMult,
      critChance: s.critChance, critMult: s.critMult, burn: s.burn, shock: s.shock, shockDmg: s.shockDmg,
      spellMult: s.spellMult, spellCdMult: s.spellCdMult, miniInner: s.miniInner, miniOuter: s.miniOuter,
      perks: (g.run.perks || {}), spells: g.run.spells, armor: g.run.armor, items: g.run.items, kills: g.run.kills, coins: g.run.coins,
    };
    return { policy: policyName, runIndex, levels, failed, death, state: g.state, seed: g.run.seed, stats, finalStats, dmgBy };
  } finally {
    Math.random = origRandom;
  }
}

/* ------------------------------------------------------------------ */
/* Reporting                                                           */
/* ------------------------------------------------------------------ */

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function median(arr) {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
}

function fmt(n, w = 5, d = 1) {
  return (Number.isFinite(n) ? n.toFixed(d) : '-').padStart(w);
}

/** Par curve for levels 1..maxLevel, read through the game. */
function parModel(maxLevel = STORY_LEVELS + 9) {
  const g = new Game(new Proxy({}, { get: () => () => {} }));
  const rows = [];
  for (let l = 1; l <= maxLevel; l++) rows.push({ level: l, par: g.levelParTime(l) });
  return rows;
}

function printModel(maxLevel = STORY_LEVELS + 9) {
  const rows = parModel(maxLevel);
  console.log('PAR CURVE (Game.levelParTime -> parTimeForLevel)');
  console.log('lvl    par');
  for (const r of rows) console.log(`${String(r.level).padStart(3)}  ${String(r.par).padStart(6)}s`);
}

/** Least-squares quartic fit to the simulated story medians / PAR_FIT_RATIO. */
function fitStoryPar(results) {
  const n = 5; // quartic: c0..c4
  const A = Array.from({ length: n }, () => new Array(n).fill(0));
  const b = new Array(n).fill(0);
  let levels = 0;
  for (let l = 1; l <= STORY_LEVELS; l++) {
    const ts = results.flatMap((r) => r.levels).filter((x) => x.level === l && !x.timeout).map((x) => x.time);
    if (!ts.length) continue;
    levels++;
    const y = median(ts) / PAR_FIT_RATIO;
    const x = (l - PAR_LEVEL_MID) / PAR_LEVEL_SPAN;
    const pw = [1];
    for (let k = 1; k < 2 * n; k++) pw.push(pw[k - 1] * x);
    for (let i = 0; i < n; i++) {
      b[i] += y * pw[i];
      for (let j = 0; j < n; j++) A[i][j] += pw[i + j];
    }
  }
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]];
    [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const coef = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * coef[c];
    coef[i] = s / A[i][i];
  }
  return { coef, levels };
}

function printFit(results) {
  const { coef, levels } = fitStoryPar(results);
  console.log(`\nSTORY PAR FIT (target = bot median / ${PAR_FIT_RATIO}, ${levels} levels)`);
  if (levels < 5) { console.log('  Not enough finished story levels to fit.'); return; }
  console.log('  PAR_COEF = [' + coef.map((v) => v.toFixed(5)).join(', ') + '];');
  const pars = [];
  for (let l = 1; l <= STORY_LEVELS; l++) {
    let p = 0;
    for (let i = coef.length - 1; i >= 0; i--) p = p * ((l - PAR_LEVEL_MID) / PAR_LEVEL_SPAN) + coef[i];
    pars.push(Math.round(p));
  }
  console.log('  par: ' + pars.join(', '));
  console.log('  Paste the coefficients into PAR_COEF in src/balance.js.');
}

/** Difficulty report for mortal runs: who reached each level, who died there,
 *  how much damage and how many hits it took, and the HP left at the clear. */
function printMortal(results) {
  console.log('\nMORTAL DIFFICULTY  (real health; stew in shops; a death ends the run)');
  const cols = [3, 7, 6, 8, 5, 7, 7, 8];
  const hdr = ['lvl', 'reached', 'deaths', 'dmg/run', 'hits', 'hurt%', 'hpEnd%', 'diedAt'];
  console.log(hdr.map((h, i) => h.padStart(cols[i])).join('  '));
  const top = Math.max(0, ...results.map((r) => Math.max(r.death ? r.death.level : 0, ...r.levels.filter((x) => !x.timeout).map((x) => x.level))));
  for (let l = 1; l <= top; l++) {
    const reached = [], dead = [], cleared = [];
    for (const r of results) {
      const row = r.levels.find((x) => x.level === l && !x.timeout);
      const maxCleared = r.levels.reduce((m, x) => (x.timeout ? m : Math.max(m, x.level)), 0);
      if (row) { cleared.push(row); reached.push({ dmg: row.dmgTaken || 0, hits: row.hitsTaken || 0 }); }
      else if (r.death && r.death.level === l) { dead.push(r.death); reached.push({ dmg: r.death.dmgTaken || 0, hits: r.death.hitsTaken || 0 }); }
      else if (maxCleared >= l || (r.death && r.death.level > l)) reached.push(null);
    }
    if (!reached.length) continue;
    const known = reached.filter(Boolean);
    const hpEnd = cleared.length ? mean(cleared.map((x) => ((x.hpEnd || 0) / (x.maxHpEnd || 1)) * 100)) : 0;
    const cells = [
      String(l), String(reached.length), String(dead.length),
      known.length ? fmt(mean(known.map((x) => x.dmg)), 8, 1) : '-',
      known.length ? fmt(mean(known.map((x) => x.hits)), 5, 1) : '-',
      `${fmt(mean(known.map((x) => (x.dmg > 0 ? 1 : 0))) * 100, 5, 0)}%`,
      cleared.length ? fmt(hpEnd, 7, 0) : '-',
      dead.length ? fmt(mean(dead.map((d) => d.time)), 8, 0) : '-',
    ].map((c, i) => String(c).padStart(cols[i]));
    console.log(cells.join('  '));
  }
  const deadRuns = results.filter((r) => r.death);
  console.log(`\nRuns still alive at the end: ${results.length - deadRuns.length} of ${results.length}`);
  for (const r of deadRuns.slice(0, 16)) {
    const d = r.death;
    console.log(`  ${r.policy}#${r.runIndex + 1}: died at level ${d.level}, wave ${d.wave}, ${d.time.toFixed(0)}s into the level (${d.hitsTaken} hit${d.hitsTaken === 1 ? '' : 's'}, ${Math.round(d.dmgTaken)} damage)`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name, def) => {
    const i = args.indexOf('--' + name);
    if (i < 0) return def;
    const v = args[i + 1];
    return v && !v.startsWith('--') ? v : true;
  };
  if (flag('model', false)) { printModel(); return; }
  const onlyPolicy = flag('policy', null);
  const runsArg = Number(flag('runs', 0)) || 0;
  const endlessExtra = Math.max(0, Number(flag('endless', 0)) || 0);
  const mortal = !!flag('mortal', false);
  const maxLevel = Math.max(1, Math.min(STORY_LEVELS, Number(flag('levels', STORY_LEVELS)) || STORY_LEVELS));
  const mix = onlyPolicy
    ? [{ policy: String(onlyPolicy), runs: Math.max(1, runsArg || 1) }]
    : DEFAULT_MIX.map((m) => ({ ...m, runs: runsArg || m.runs }));
  const started = Date.now();
  const results = [];
  for (const m of mix) {
    for (let i = 0; i < m.runs; i++) {
      const t0 = Date.now();
      const r = simulateRun(m.policy, i, { maxLevel, endlessExtra, mortal });
      r.ms = Date.now() - t0;
      results.push(r);
      if (onlyPolicy || flag('verbose', false)) {
        const fs = r.finalStats || {};
        console.log('  final stats:', JSON.stringify({ weapon: fs.weapon, wlvl: fs.wlvl, wrare: fs.wrare, base: fs.base, dmgMult: fs.damageMult, omega: fs.maxOmegaMult, spinRate: fs.spinRateMult, critChance: fs.critChance, critMult: fs.critMult, burn: fs.burn, shock: fs.shock, shockDmg: fs.shockDmg, spellMult: fs.spellMult, spellCdMult: fs.spellCdMult, armor: fs.armor, items: fs.items, spells: fs.spells, kills: fs.kills, coins: fs.coins }));
        const dTotal = Object.values(r.dmgBy).reduce((a, b) => a + b, 0) || 1;
        console.log('  damage share:', Object.entries(r.dmgBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / dTotal * 100)}%`).join(', '));
        const done = r.levels.filter((x) => !x.timeout);
        console.log(`  run ${m.policy}#${i + 1}: ${r.levels.length} levels, mean ${fmt(mean(done.map((x) => x.time)), 1)}s, ${r.ms} ms; shops ${r.stats.shops}, buys ${r.stats.buys} (${(r.stats.buys / Math.max(1, r.stats.shops)).toFixed(1)}/visit), avg gold at shop ${fmt(r.stats.coins / Math.max(1, r.stats.shops), 1, 1)}, spent ${r.stats.spent}${r.failed ? ` [${r.failed}]` : ''}`);
      }
    }
  }
  const total = Date.now() - started;
  const maxLvl = Math.max(...results.map((r) => Math.max(0, ...r.levels.map((x) => x.level))), 1);
  console.log(`\nBOT SIMULATION  (${results.length} runs, ${mix.map((m) => `${m.policy}×${m.runs}`).join(', ')}, ${(total / 1000).toFixed(1)}s${mortal ? ', MORTAL' : ''})`);
  const cols = [3, 4, 6, 6, 6, 7, 7, 5, 9, 5, 5, 4, 6, 8, 10, 5, 5];
  const hdr = ['lvl', 'runs', 'avg(s)', 'med(s)', 'par(s)', 'med/par', 'bonus%', 'full', 'spawnedHP', 'avgHP', 'hit', 'hits', 'eDmg', 'dmg/time', 'power', 'wlvl', 'perks'];
  console.log(hdr.map((h, i) => h.padStart(cols[i])).join('  '));
  let fullCount = 0, bonusSum = 0, bonusN = 0;
  for (let l = 1; l <= maxLvl; l++) {
    const rows = [];
    for (const r of results) {
      const x = r.levels.find((y) => y.level === l);
      if (x && !x.timeout) rows.push(x);
    }
    if (!rows.length) {
      const timeouts = results.filter((r) => r.levels.some((y) => y.level === l && y.timeout)).length;
      if (timeouts) console.log(`${String(l).padStart(3)}  ${String(timeouts).padStart(4)}  timeout (${timeouts} run${timeouts > 1 ? 's' : ''} over ${MAX_LEVEL_TIME}s)`);
      continue;
    }
    const sim = mean(rows.map((x) => x.time));
    const med = median(rows.map((x) => x.time));
    const par = median(rows.map((x) => x.par));
    const ratio = par > 0 ? med / par : 0;
    // Speed bonus formula: 0 at par, full at 65% of par or faster (shown at the median time).
    const pct = ratio >= 1 ? 0 : Math.max(0, Math.min(1, (1 - ratio) / 0.35)) * 100;
    const full = rows.filter((x) => x.time <= x.par * 0.6500001).length;
    fullCount += full;
    const isEndless = l > STORY_LEVELS;
    const power = rows[0] ? `${rows[0].weaponBase}×${(rows[0].damageMult).toFixed(2)}` : '-';
    const cells = [
      String(l), String(rows.length), fmt(sim, 6), fmt(med, 6), fmt(par, 6), fmt(ratio, 7, 2), `${fmt(pct, 6, 0)}%`, String(full),
      fmt(mean(rows.map((x) => x.ehp)), 9, 0),       fmt(mean(rows.map((x) => x.avgHp)), 5, 0), fmt(mean(rows.map((x) => x.hit)), 5, 0),
      fmt(mean(rows.map((x) => x.avgHp / Math.max(1, x.hit))), 4, 1), fmt(mean(rows.map((x) => x.edmg)), 6, 1), fmt(mean(rows.map((x) => x.dps)), 8, 0),
      power, fmt(mean(rows.map((x) => x.wlvl)), 5, 1), fmt(mean(rows.map((x) => x.perks)), 5, 1),
    ].map((c, i) => String(c).padStart(cols[i]));
    console.log(cells.join('  ') + (isEndless ? '  (endless)' : ''));
  }
  console.log(`\nFull-bonus level clears: ${fullCount} of ${results.reduce((n, r) => n + r.levels.filter((x) => !x.timeout && x.bonus >= 0).length, 0)} (a lower number means par is not too easy).`);
  const errs = results.filter((r) => r.failed);
  if (errs.length) {
    console.log(`Incomplete runs: ${errs.length}`);
    for (const r of errs.slice(0, 12)) console.log(`  ${r.policy}#${r.runIndex + 1}: ${r.failed}`);
  }
  if (mortal) printMortal(results);
  if (flag('fit', false)) {
    if (mortal) console.log('\nMortal mode: the par fit needs invincible speed runs. Run without --mortal to refit.');
    else printFit(results);
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('sim-speed.mjs')) main();
