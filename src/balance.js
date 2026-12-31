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
export const BOSS_DMG_GROWTH = 1.018; // per wave (about x2.6 by wave 54)

/* Endless aftermath keeps the final story wave's health curve and adds a steady
 * rise on top, so every level past the final boss is harder than the last. */
export const ENDLESS_HP_GROWTH = 1.08; // per endless level
export const ENDLESS_DMG_GROWTH = 1.04; // per endless level
export const STORY_WAVES = 54; // 18 story levels x 3 waves; the curve caps here

/* Health is shaped separately for regular foes and bosses.
 *
 * Regular foes: NORMAL_HP_TARGETS is the designed health multiplier at the last
 * wave of each story level (1..18). It rises smoothly and never falls: each
 * level is a little harder than the one before. The table is turned into
 * LEVEL_HP_MULT by dividing out the base log-quadratic wave curve at the level
 * end, so the in-level wave growth still comes from ENEMY_HP_A/B.
 *
 * Bosses: every boss has a designed total HP (BOSS_HP_TARGETS, one per story
 * world) instead of inheriting an arch's base HP and the regular curve. The
 * final story boss is the largest target. Boss trait modifiers (Colossal,
 * Thick-Hide, Brittle Shell) still multiply this target through def.hpMul.
 * Endless bosses start above the final story target and grow per level. */
export const NORMAL_HP_TARGETS = [
  1.0, 1.6, 2.4, 3.5, 5.0, 7.0,
  10.0, 14.0, 19.0, 28.0, 38.0, 50.0,
  55.0, 74.0, 100.0, 140.0, 190.0, 260.0,
];
export const BOSS_HP_TARGETS = [1600, 4400, 17500, 36000, 58000, 76000];
export const ENDLESS_BOSS_BASE_HP = 84000; // level 19 boss, above the final story boss
export const ENDLESS_BOSS_GROWTH = 1.12; // per endless level after level 19

export const LEVEL_HP_MULT = NORMAL_HP_TARGETS.map((target, i) => {
  const wEnd = (i + 1) * WAVES_PER_LEVEL - 1;
  const base = Math.exp(ENEMY_HP_A * wEnd + ENEMY_HP_B * wEnd * wEnd);
  return Math.round((target / base) * 10000) / 10000;
});

/** Designed total health for a boss at a story level (3, 6 ... 18) or an
 *  endless level (19+), before trait modifiers (def.hpMul). */
export function bossHpTargetForLevel(level) {
  const lvl = Math.max(1, Math.floor(level || 1));
  const storyLevels = STORY_WAVES / WAVES_PER_LEVEL;
  if (lvl > storyLevels) {
    const over = lvl - storyLevels; // 1 at level 19
    return Math.round(ENDLESS_BOSS_BASE_HP * Math.pow(ENDLESS_BOSS_GROWTH, over - 1));
  }
  // Story bosses sit at the last level of each 3-level world.
  const world = Math.min(BOSS_HP_TARGETS.length - 1, Math.floor((lvl - 1) / WAVES_PER_LEVEL));
  return BOSS_HP_TARGETS[world];
}

/** Health, damage, speed and armor multipliers for one enemy spawn.
 *  over = endless levels past the final story level (0 in the story).
 *  For bosses hpScale is 1: their total HP comes from bossHpTargetForLevel(). */
export function enemyScale(wave, isBoss, over = 0) {
  const wRaw = Math.max(0, (wave || 1) - 1);
  const w = Math.min(wRaw, STORY_WAVES - 1); // story curve; Endless grows past it with ENDLESS_*
  const o = Math.max(0, over || 0);
  const lvl = Math.min(STORY_WAVES / WAVES_PER_LEVEL - 1, Math.floor(w / WAVES_PER_LEVEL));
  const lvlHp = LEVEL_HP_MULT[lvl] ?? 1;
  const hpBase = Math.exp(ENEMY_HP_A * w + ENEMY_HP_B * w * w);
  const dmgBase = Math.pow(isBoss ? BOSS_DMG_GROWTH : ENEMY_DMG_GROWTH, w);
  return {
    hpScale: isBoss ? 1 : hpBase * lvlHp * Math.pow(ENDLESS_HP_GROWTH, o),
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
 * up. The quartic smooths the per-level medians into a gently rising par. With
 * PAR_FIT_RATIO below 1 the bot's median lands under par (leaving room for a
 * slower, defensive human clear), and only its fastest clears earn a full
 * bonus. Refit after changing enemy or upgrade curves or boss targets:
 *
 *   node scripts/sim-speed.mjs --fit
 *
 * and paste the printed coefficients into PAR_COEF. */
export const PAR_FIT_RATIO = 0.85;
export const PAR_LEVEL_MID = 9.5; // story levels 1..18 are centred on this level
export const PAR_LEVEL_SPAN = 9; // and scaled by this span
export const PAR_COEF = [143.88925, 36.85056, -36.17595, 65.90336, 43.30591]; // c0..c4 (refit after shop size and late HP retune)

/* Endless aftermath (level 19+): par starts near the level 18 pace and eases
 * down to a floor over a few levels, then holds. The bot's endless medians
 * sit near 120-225 s over levels 19-24 (it keeps upgrading while the health
 * curve keeps rising), so par starts at 265 s and eases to a 150 s floor over
 * three levels. Endless medians land near 0.67-0.88 of par over levels 19-24,
 * and the flat floor while endless health keeps growing makes the bonus harder
 * deeper in. */
export const PAR_ENDLESS_BASE = 265; // par for level 19
export const PAR_ENDLESS_FLOOR = 150; // par eases down to this value and holds
export const PAR_ENDLESS_EASE = 3; // levels: time constant of the ease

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
