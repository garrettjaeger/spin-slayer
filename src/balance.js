/* ------------------------------------------------------------------ */
/* Balance curves shared by the game and scripts/sim-speed.mjs.        */
/* ------------------------------------------------------------------ */
import { WAVES_PER_LEVEL } from './core.js';

/* Enemy scaling. w = waves completed in the run (wave - 1), 0..53 in the
 * story. Upgrades stack: weapon levels, rarity, perks, gear and spells
 * multiply together, so enemy health grows slowly at first and then much
 * faster with every wave (log-quadratic in w). The early worlds barely scale
 * (about +2% a level at level 1), so a young build is not swamped; growth
 * rises to about +90% a level in the final world (about x378 by the last
 * wave), so the last story levels are clearly the slowest and hardest.
 * Damage grows slower than health but is steep too: about x3.5 by the final
 * wave, so late hits hurt without one-shotting a built hero. */
export const ENEMY_HP_A = 0.006; // linear term of log(hp scale) per wave
export const ENEMY_HP_B = 0.00200; // quadratic term: growth rises from +2% to +90% a level
export const ENEMY_DMG_GROWTH = 1.024; // per wave (about +7% per level)
export const BOSS_HP_A = 0.0450; // bosses use a gentler curve: their base HP is already big
export const BOSS_HP_B = 0.00035;
export const BOSS_DMG_GROWTH = 1.018; // per wave (about x2.6 by wave 54)

/* Endless aftermath keeps the final story wave's health curve and adds a steady
 * rise on top, so every level past the final boss is harder than the last. */
export const ENDLESS_HP_GROWTH = 1.08; // per endless level
export const ENDLESS_DMG_GROWTH = 1.04; // per endless level
export const STORY_WAVES = 54; // 18 story levels x 3 waves; the curve caps here

/* Per-level health shaping for the 18 story levels (level 1..18). The wave
 * curve above sets the overall growth; this table bends it per level so the
 * time to beat a level rises inside every world (L1 < L2 < L3, with each boss
 * level the slowest in its world). A new world's L1 is a little easier than the
 * previous world's L3 (about 5-10% faster) and clearly harder than the previous
 * world's L1. The bot's power jumps after each boss shop, so the first level of
 * worlds 4-6 carries the largest multipliers; the table was fitted to the bot's
 * median clear times in scripts/sim-speed.mjs. Endless starts from the level 18
 * value. Refit together with PAR_COEF (node scripts/sim-speed.mjs --fit). */
export const LEVEL_HP_MULT = [1.00, 3.22, 1.70, 1.19, 1.63, 1.19, 4.24, 3.76, 2.91, 8.66, 5.25, 3.80, 1.93, 2.69, 2.68, 2.50, 1.18, 0.92];

/** Health, damage, speed and armor multipliers for one enemy spawn.
 *  over = endless levels past the final story level (0 in the story). */
export function enemyScale(wave, isBoss, over = 0) {
  const wRaw = Math.max(0, (wave || 1) - 1);
  const w = Math.min(wRaw, STORY_WAVES - 1); // story curve; Endless grows past it with ENDLESS_*
  const o = Math.max(0, over || 0);
  const lvl = Math.min(STORY_WAVES / WAVES_PER_LEVEL - 1, Math.floor(w / WAVES_PER_LEVEL));
  const lvlHp = LEVEL_HP_MULT[lvl] ?? 1;
  const hpBase = isBoss
    ? Math.exp(BOSS_HP_A * w + BOSS_HP_B * w * w)
    : Math.exp(ENEMY_HP_A * w + ENEMY_HP_B * w * w);
  const dmgBase = Math.pow(isBoss ? BOSS_DMG_GROWTH : ENEMY_DMG_GROWTH, w);
  return {
    hpScale: hpBase * lvlHp * Math.pow(ENDLESS_HP_GROWTH, o),
    dmgScale: dmgBase * Math.pow(ENDLESS_DMG_GROWTH, o),
    speedMul: o > 0 ? Math.min(1.35, 1 + 0.015 * o) : 1,
    armor: o > 0 ? Math.min(0.55, 0.03 * o) : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Par clear times. Par is the time for a zero speed bonus; the speed   */
/* bonus is full at 65% of par or faster (Game.speedBonusFor).          */
/* ------------------------------------------------------------------ */

/* Story levels 1..18: a smooth quartic in x = (level - 9.5) / 9, fitted by
 * least squares to the MEDIAN clear time of the 13-run bot mix in
 * scripts/sim-speed.mjs divided by PAR_FIT_RATIO. The median is used because
 * one weak build can take twice as long as the others and would pull a mean
 * up. The quartic smooths the per-world clear-time pattern (LEVEL_HP_MULT)
 * into a gently rising par; with PAR_FIT_RATIO the bot's median lands near
 * 85% of par, and only its fastest clears earn a full bonus. Refit after
 * changing enemy or upgrade curves or LEVEL_HP_MULT:
 *
 *   node scripts/sim-speed.mjs --fit
 *
 * and paste the printed coefficients into PAR_COEF (keep PAR_FIT_RATIO). */
export const PAR_FIT_RATIO = 0.85;
export const PAR_LEVEL_MID = 9.5; // story levels 1..18 are centred on this level
export const PAR_LEVEL_SPAN = 9; // and scaled by this span
export const PAR_COEF = [115.59469, 66.69029, -8.64457, 30.69810, 52.39601]; // c0..c4

/* Endless aftermath (level 19+): par continues from the level 18 value (just
 * below it) and eases down to a floor over a few levels, then holds. The bot's
 * endless medians sit near 100-175 s over levels 19-24 (it keeps upgrading
 * while the health curve keeps rising), so par starts at 205 s and eases to a
 * 120 s floor. Endless medians land near 0.77-0.93 of par over levels 19-24,
 * and the flat floor while endless health keeps growing makes the bonus harder
 * deeper in. */
export const PAR_ENDLESS_BASE = 205; // par for level 19
export const PAR_ENDLESS_FLOOR = 120; // par eases down to this value and holds
export const PAR_ENDLESS_EASE = 2; // levels: time constant of the ease

/** Par clear time in seconds for a level (story 1..18, then endless 19+). */
export function parTimeForLevel(level) {
  const lvl = Math.max(1, Math.floor(level || 1));
  const storyLevels = STORY_WAVES / WAVES_PER_LEVEL;
  if (lvl > storyLevels) {
    const over = lvl - storyLevels; // 1 at level 19
    const par = PAR_ENDLESS_FLOOR + (PAR_ENDLESS_BASE - PAR_ENDLESS_FLOOR) * Math.exp(-(over - 1) / PAR_ENDLESS_EASE);
    return Math.max(10, Math.round(par));
  }
  const x = (lvl - PAR_LEVEL_MID) / PAR_LEVEL_SPAN;
  let par = PAR_COEF[PAR_COEF.length - 1];
  for (let i = PAR_COEF.length - 2; i >= 0; i--) par = par * x + PAR_COEF[i];
  return Math.max(10, Math.round(par));
}
