/* Public data barrel: game code imports everything from './config.js'.
 * Implementation is split by concern:
 *   core.js          constants, arena, rarity, shared text helpers
 *   data/weapons.js  weapons + weapon scaling
 *   data/enemies.js  enemy table, wave and boss generation
 *   data/perks.js    stackable perk pool
 *   data/gear.js     armor, items, gear scaling, shop service
 *   data/spells.js   magic abilities
 *   data/camp.js     camp skill tree, power-ups
 */
export * from './core.js';
export * from './balance.js';
export * from './data/weapons.js';
export * from './data/enemies.js';
export * from './data/perks.js';
export * from './data/gear.js';
export * from './data/spells.js';
export * from './data/camp.js';
