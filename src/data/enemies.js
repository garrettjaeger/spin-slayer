import { WAVES_PER_LEVEL, WORLD_LEVELS } from '../core.js';
import { rint, rpick, shuffleWith } from '../utils.js';

/* ------------------------------------------------------------------ */
/* Enemies                                                             */
/* ------------------------------------------------------------------ */

// color: death burst color. spinSap: momentum share lost per weapon hit.
// sticky: shows the green STICKY cue. shield: blocks the spin arrow side.
// solid: body + weapon bounce while armorBroken is false. minion: raised unit.
// armored: Rune Golem super armor with a damage pool (superArmor, grows 6% a wave).
// warded: Rune Warden rune ward: always breaks in ONE hit, but that hit also
// stops your weapon momentum (hard clang).
// interruptible: a weapon hit during the wind-up cancels the attack. Heavy foes,
// bosses and Reinforced foes never lose their attack.
export const ENEMIES = {
  grunt: {
    name: 'Orc Grunt', hp: 38, speed: 92, radius: 18, damage: 10, xp: 9, coins: 3, color: '#76d654',
    windup: 0.46, recover: 0.32, cooldown: 1.1, range: 70, arc: 1.15, knockResist: 1, ai: 'melee',
    spinSap: 0.03, interruptible: true, blurb: 'Basic melee foe.',
  },
  goblin: {
    name: 'Goblin Runner', ai: 'lunge', hp: 22, speed: 142, radius: 13, damage: 8, xp: 7, coins: 2, color: '#b8f25a',
    windup: 0.32, recover: 0.72, cooldown: 1.1, lungeRange: 132, lungeSpeed: 460, lungeTime: 0.25, knockResist: 1.15,
    spinSap: 0.02, interruptible: true, blurb: 'Fast and fragile. Lunges at you.',
  },
  cutthroat: {
    name: 'Goblin Cutthroat', sprite: 'goblin', ai: 'lunge', hp: 28, speed: 156, radius: 13, damage: 9, xp: 9, coins: 3, color: '#a6e84f',
    windup: 0.26, recover: 0.58, cooldown: 0.95, lungeRange: 162, lungeSpeed: 510, lungeTime: 0.22, knockResist: 1.2,
    spinSap: 0.02, interruptible: true, blurb: 'Fast and fragile. Lunges from farther away than a Runner.',
  },
  pikeman: {
    name: 'Orc Pikeman', sprite: 'pikeman', ai: 'melee', hp: 44, speed: 96, radius: 18, damage: 13, xp: 14, coins: 4, color: '#8fd65a',
    windup: 0.5, recover: 0.34, cooldown: 1.25, range: 168, arc: 0.95, knockResist: 0.95,
    spinSap: 0.035, interruptible: true, blurb: 'Very long spear. Strikes from outside most weapon reaches.',
    alert: 'Orc Pikeman: Very long spear. Strikes from outside most weapon reaches.',
  },
  archer: {
    name: 'Orc Archer', ai: 'archer', hp: 34, speed: 82, radius: 16, damage: 11, xp: 12, coins: 4, color: '#8a5cff',
    minRange: 215, maxRange: 385, windup: 0.9, recover: 0.25, cooldown: 1.55,
    projectile: { kind: 'arrow', speed: 440, radius: 6, damage: 11, life: 4 },
    spinSap: 0.025, interruptible: true, blurb: 'Shoots arrows from the back line.',
  },
  shaman: {
    name: 'Moss Shaman', ai: 'caster', hp: 48, speed: 70, radius: 17, damage: 13, xp: 15, coins: 5, color: '#40d9cc',
    minRange: 205, maxRange: 365, windup: 1.0, recover: 0.3, cooldown: 1.95,
    projectile: { kind: 'orb', speed: 210, radius: 10, damage: 14, life: 5.5, count: 1, spread: 0, homing: 0.55, homingTime: 2.4, color: '#b388ff', core: '#f1e4ff' },
    spinSap: 0.03, interruptible: true, blurb: 'Hurls slow, seeking shots.',
    alert: 'Moss Shaman: Hurls slow, seeking shots.',
  },
  warg: {
    name: 'Dire Warg', ai: 'lunge', hp: 56, speed: 150, radius: 20, damage: 13, xp: 16, coins: 5, color: '#8d9ec9',
    windup: 0.42, recover: 0.85, cooldown: 1.5, lungeRange: 180, lungeSpeed: 505, lungeTime: 0.3, knockResist: 0.85,
    spinSap: 0.04, interruptible: true, blurb: 'Pounces from mid-range.',
  },
  brute: {
    name: 'Orc Brute', ai: 'slam', hp: 160, speed: 60, radius: 29, damage: 19, xp: 28, coins: 9, color: '#5fbf52',
    windup: 0.8, recover: 0.55, cooldown: 1.7, range: 86, slamRadius: 108, knockResist: 0.4,
    spinSap: 0.08, blurb: 'Heavy slam. Weapon hits on it drain extra momentum.',
    alert: 'Orc Brute: Heavy slam. Weapon hits on it drain extra momentum.',
  },
  bulwark: {
    name: 'Orc Shieldbearer', ai: 'melee', shield: true, hp: 92, speed: 80, radius: 23, damage: 13, xp: 24, coins: 8, color: '#dbe4ff',
    windup: 0.56, recover: 0.4, cooldown: 1.35, range: 82, arc: 1.2, knockResist: 0.55, dropChance: 0.1,
    spinSap: 0.06, blurb: 'Shield blocks the wrong side: only 12% damage gets through. Follow the arrow to the open side for +35% damage; the shield then turns.',
    alert: 'Orc Shieldbearer: Shield blocks the wrong side: only 12% damage gets through. Follow the arrow to the open side for +35% damage; the shield then turns.',
  },
  slime: {
    name: 'Moss Slime', ai: 'lunge', hp: 52, speed: 72, radius: 20, damage: 12, xp: 18, coins: 6, color: '#7be06b',
    windup: 0.5, recover: 0.8, cooldown: 1.4, lungeRange: 112, lungeSpeed: 300, lungeTime: 0.3, knockResist: 0.8,
    spinSap: 0.07, sticky: true, dropChance: 0.1,
    blurb: 'Sticky. Weapon hits on it drain extra momentum.',
    alert: 'Moss Slime: Sticky. Weapon hits on it drain extra momentum.',
  },
  golem: {
    name: 'Rune Golem', ai: 'slam', solid: true, armored: true, superArmor: 36, hp: 140, speed: 48, radius: 34, damage: 21, xp: 32, coins: 11, color: '#a9b0c8',
    windup: 0.95, recover: 0.65, cooldown: 2.0, range: 84, slamRadius: 114, knockResist: 1,
    spinSap: 0.05, blurb: 'Stone shell with super armor. Strong hits crack it open faster. A shell hit cuts 20% of your momentum.',
    alert: 'Rune Golem: Stone shell with super armor. Strong hits crack it open faster. A shell hit cuts 20% of your momentum.',
  },
  warden: {
    name: 'Rune Warden', ai: 'melee', solid: true, warded: true, hp: 105, speed: 58, radius: 27, damage: 17, xp: 30, coins: 10, color: '#8fa8ff',
    windup: 0.74, recover: 0.55, cooldown: 1.65, range: 88, arc: 1.25, knockResist: 0.3, dropChance: 0.1,
    spinSap: 0.06, blurb: 'Rune ward absorbs one hit and wipes your momentum. Hit it again while it is open.',
    alert: 'Rune Warden: Rune ward absorbs one hit and wipes your momentum. Hit it again while it is open.',
  },
  bogtoad: {
    name: 'Bog Toad', sprite: 'slime', ai: 'lunge', hp: 80, speed: 66, radius: 22, damage: 15, xp: 24, coins: 8, color: '#86c05a',
    windup: 0.55, recover: 0.85, cooldown: 1.5, lungeRange: 160, lungeSpeed: 345, lungeTime: 0.32, knockResist: 0.75,
    spinSap: 0.12, sticky: true, dropChance: 0.12,
    blurb: "Sticky. Weapon hits on it drain more momentum than a slime's.",
    alert: "Bog Toad: Sticky. Weapon hits on it drain more momentum than a slime's.",
  },
  sentinel: {
    name: 'Iron Sentinel', sprite: 'bulwark', ai: 'melee', shield: true, hp: 135, speed: 72, radius: 25, damage: 16, xp: 30, coins: 11, color: '#b9c4e2',
    windup: 0.58, recover: 0.42, cooldown: 1.35, range: 84, arc: 1.2, knockResist: 0.5, dropChance: 0.15,
    spinSap: 0.07, blurb: 'Shield blocks the wrong side: only 12% damage gets through. Follow the arrow to the open side for +35% damage.',
    alert: 'Iron Sentinel: Shield blocks the wrong side: only 12% damage gets through. Follow the arrow to the open side for +35% damage.',
  },
  hexer: {
    name: 'Bog Hexer', sprite: 'shaman', ai: 'caster', hp: 74, speed: 66, radius: 17, damage: 15, xp: 28, coins: 10, color: '#5fe6a0',
    minRange: 200, maxRange: 380, windup: 1.0, recover: 0.3, cooldown: 2.05,
    projectile: { kind: 'orb', speed: 185, radius: 9, damage: 13, life: 5.5, count: 5, spread: 0.34, homing: 0.25, homingTime: 1.5, color: '#7dff9b', core: '#f0ffe9', heavy: true },
    spinSap: 0.035, blurb: 'Fires a wide fan of 5 heavy shots. Heavy shots cannot be parried; dodge them.',
    alert: 'Bog Hexer: Fires a wide fan of 5 heavy shots. Heavy shots cannot be parried; dodge them.',
  },
  wisp: {
    name: 'Storm Wisp', sprite: 'warlock', ai: 'caster', hp: 46, speed: 116, radius: 14, damage: 12, xp: 24, coins: 9, color: '#ffe66d',
    minRange: 180, maxRange: 340, windup: 0.62, recover: 0.2, cooldown: 1.1,
    projectile: { kind: 'orb', speed: 375, radius: 7, damage: 11, life: 3.5, count: 2, spread: 0.12, homing: 0.2, homingTime: 1.0, color: '#ffe66d', core: '#fffbe0' },
    spinSap: 0.03, interruptible: true, blurb: 'Fast and fragile. Fires lightning shots in pairs.',
  },
  warlock: {
    name: 'Void Warlock', ai: 'caster', hp: 68, speed: 72, radius: 18, damage: 14, xp: 26, coins: 9, color: '#ff6bf0',
    minRange: 225, maxRange: 400, windup: 1.05, recover: 0.3, cooldown: 2.15,
    projectile: { kind: 'orb', speed: 215, radius: 9, damage: 14, life: 6, count: 3, spread: 0.24, homing: 0.5, homingTime: 2.2, color: '#ff5df2', core: '#ffe3fb', heavy: true },
    spinSap: 0.04, blurb: 'Fires a fan of heavy, seeking shots. Heavy shots cannot be parried without Void Breaker.',
    alert: 'Void Warlock: Fires a fan of heavy, seeking shots. Heavy shots cannot be parried without Void Breaker.',
  },
  bat: {
    name: 'Cave Bat', sprite: 'bat', ai: 'lunge', hp: 18, speed: 172, radius: 11, damage: 6, xp: 6, coins: 2, color: '#9b8cff',
    windup: 0.24, recover: 0.46, cooldown: 0.85, lungeRange: 148, lungeSpeed: 500, lungeTime: 0.2, knockResist: 1.4,
    spinSap: 0.018, interruptible: true, blurb: 'Small, fast and erratic.',
  },
  boar: {
    name: 'Iron-Tusk Boar', sprite: 'boar', ai: 'charger', hp: 96, speed: 82, radius: 25, damage: 15, xp: 26, coins: 8, color: '#ff9a6b',
    windup: 0.5, recover: 0.6, cooldown: 1.5,
    chargeWindup: 0.72, chargeSpeed: 475, chargeTime: 0.42, chargeDamage: 18, chargeCooldown: 3.2, chargeRange: 430,
    knockResist: 0.8, spinSap: 0.055, blurb: 'Charges in a straight line. Sidestep it, or let it hit a pillar.',
    alert: 'Iron-Tusk Boar: Charges in a straight line. Sidestep it, or let it hit a pillar.',
  },
  splitter: {
    name: 'Split Ooze', sprite: 'jelly', ai: 'lunge', hp: 86, speed: 66, radius: 24, damage: 12, xp: 20, coins: 6, color: '#e06cf0',
    windup: 0.56, recover: 0.8, cooldown: 1.45, lungeRange: 116, lungeSpeed: 295, lungeTime: 0.28, knockResist: 0.85,
    spinSap: 0.06, splits: { type: 'oozelet', count: 2, hpFrac: 0.34 }, blurb: 'Splits into 2 Oozelets when slain.',
    alert: 'Split Ooze: Splits into 2 Oozelets when slain.',
  },
  oozelet: {
    name: 'Oozelet', sprite: 'jelly', minion: true, ai: 'lunge', hp: 26, speed: 104, radius: 13, damage: 7, xp: 6, coins: 1, color: '#f0a6ff',
    windup: 0.34, recover: 0.55, cooldown: 1.15, lungeRange: 122, lungeSpeed: 380, lungeTime: 0.2, knockResist: 1.1,
    spinSap: 0.02, interruptible: true, blurb: 'Small and fast.',
  },
  skeleton: {
    name: 'Risen Bones', sprite: 'skeleton', minion: true, ai: 'melee', hp: 30, speed: 104, radius: 15, damage: 8, xp: 6, coins: 2, color: '#e8e2cc',
    windup: 0.4, recover: 0.3, cooldown: 1.0, range: 64, arc: 1.1, knockResist: 1.2,
    spinSap: 0.02, interruptible: true, blurb: 'Fragile. Raised by a Bone Caller.',
  },
  necro: {
    name: 'Bone Caller', sprite: 'necro', ai: 'caster', hp: 78, speed: 64, radius: 18, damage: 14, xp: 30, coins: 11, color: '#8fe06b',
    minRange: 215, maxRange: 380, windup: 0.95, recover: 0.3, cooldown: 2.1,
    summon: { type: 'skeleton', max: 2, cooldown: 6.5, count: 2 },
    projectile: { kind: 'orb', speed: 200, radius: 8, damage: 11, life: 5, homing: 0.4, homingTime: 1.8, color: '#9dff7a', core: '#f4ffe9' },
    spinSap: 0.035, blurb: 'Raises Risen Bones until you kill it.',
    alert: 'Bone Caller: Raises Risen Bones until you kill it.',
  },
  warchief: {
    name: 'Grukk the Warchief', ai: 'warchief', boss: true, hp: 520, speed: 76, radius: 36, damage: 20, xp: 110, coins: 45, color: '#7bdb57',
    windup: 0.62, recover: 0.42, cooldown: 1.7, range: 96, arc: 1.3, knockResist: 0.18,
    chargeWindup: 0.82, chargeSpeed: 575, chargeTime: 0.52, chargeDamage: 24, chargeCooldown: 3.6, chargeRange: 560,
    spinSap: 0.015, moveBlurb: 'Cleaver swings and charging rushes.',
  },
  ogre: {
    name: 'Gravelord Ogre', ai: 'ogre', boss: true, hp: 1150, speed: 49, radius: 46, damage: 24, xp: 190, coins: 80, color: '#d09a63',
    windup: 0.95, recover: 0.7, cooldown: 2.0, range: 104, slamRadius: 130, knockResist: 0.08,
    throwCooldown: 3.0, throwWindup: 0.72, throwCount: 1, throwSpread: 0.28,
    projectile: { kind: 'boulder', speed: 240, radius: 17, damage: 19, life: 5 },
    spinSap: 0.012, moveBlurb: 'Floor slams and boulders you can smash, even up close.',
  },
  lich: {
    name: 'Arch-Lich Vharn', ai: 'lich', boss: true, hp: 1320, speed: 72, radius: 32, damage: 16, xp: 280, coins: 120, color: '#63f3ff',
    windup: 0.9, recover: 0.35, ringCooldown: 2.8, ringCount: 8, teleportCooldown: 7.0, summonCooldown: 9.5, knockResist: 0.25,
    projectile: { kind: 'orb', speed: 150, radius: 9, damage: 12, life: 7, color: '#5ef2ff', core: '#e9ffff', heavy: true },
    spinSap: 0.012, moveBlurb: 'Teleports, raises minions, fires heavy shots and punishes hugging with a pulse.',
    novaRadius: 135, novaWindup: 0.62, novaCooldown: 3.2,
  },
};

/* ------------------------------------------------------------------ */
/* Waves. Waves 1-3 are hand-made; every later world wave is procedural. */
/* ------------------------------------------------------------------ */

export const WAVES = [
  { name: 'Fresh Meat', sub: 'Spin up. Smash down.', enemies: { grunt: 7 }, pillars: 0 },
  { name: 'Goblin Trouble', sub: 'Small, quick, and everywhere.', enemies: { grunt: 6, goblin: 8 }, pillars: 0 },
  { name: 'Arrows in the Dark', sub: 'Parry the arrows. Mind the cutthroats.', enemies: { grunt: 6, goblin: 6, cutthroat: 3, archer: 3 }, pillars: 0 },
];

const WAVE_POOL = [
  { type: 'goblin', min: 2, weight: 1.1 },
  { type: 'grunt', min: 2, weight: 1.1 },
  { type: 'cutthroat', min: 3, weight: 0.9 },
  { type: 'archer', min: 3, weight: 0.9 },
  { type: 'pikeman', min: 4, weight: 0.85 },
  { type: 'shaman', min: 4, weight: 0.75 },
  { type: 'bulwark', min: 4, weight: 0.75 },
  { type: 'bat', min: 4, weight: 0.9 },
  { type: 'warg', min: 5, weight: 0.75 },
  { type: 'brute', min: 5, weight: 0.55 },
  { type: 'slime', min: 6, weight: 0.8 },
  { type: 'boar', min: 6, weight: 0.55 },
  { type: 'golem', min: 7, weight: 0.45 },
  { type: 'warden', min: 9, weight: 0.45 },
  { type: 'splitter', min: 7, weight: 0.6 },
  { type: 'warlock', min: 8, weight: 0.45 },
  { type: 'bogtoad', min: 8, weight: 0.5 },
  { type: 'skeleton', min: 8, weight: 0.45 },
  { type: 'sentinel', min: 9, weight: 0.45 },
  { type: 'necro', min: 9, weight: 0.45 },
  { type: 'hexer', min: 10, weight: 0.5 },
  { type: 'wisp', min: 12, weight: 0.5 },
];
const HEAVY_TYPES = new Set(['brute', 'golem', 'warden', 'warlock', 'bulwark', 'shaman', 'slime', 'bogtoad', 'sentinel', 'hexer', 'wisp', 'boar', 'splitter', 'necro']);
// Ranged foes that need a clear line to the hero, and the summoner role.
const RANGED_TYPES = new Set(['archer', 'shaman', 'hexer', 'wisp', 'warlock', 'necro']);
const SUMMONER_TYPES = new Set(['necro']);

/* Worlds: six themed worlds of three levels each. Every
 * third level ends with that world's boss. Each world fights with its own enemy
 * pool, so world 1 is simple and later worlds add more complex foes. */
export const WORLDS = [
  {
    id: 1, name: 'The Green Gate', theme: 1, sub: 'Orc scouts and goblin raiders hold the outer gate.',
    enemies: [
      { type: 'grunt', weight: 1.2, min: 1 }, { type: 'goblin', weight: 1.2, min: 1 }, { type: 'cutthroat', weight: 0.9, min: 1 },
      { type: 'archer', weight: 0.8, min: 2 }, { type: 'pikeman', weight: 0.8, min: 2 }, { type: 'bat', weight: 0.8, min: 2 },
      { type: 'bulwark', weight: 0.6, min: 3 },
    ],
    boss: { arch: 'warchief', name: 'Grukk the Warchief', hp: 640, strength: 'frenzied', weak: 'reversal' },
  },
  {
    id: 2, name: 'The Rotting Mire', theme: 5, sub: 'Sticky oozes and bog hexers crawl out of the sunken temple.',
    enemies: [
      { type: 'slime', weight: 1.1, min: 1 }, { type: 'splitter', weight: 0.8, min: 1 }, { type: 'shaman', weight: 0.8, min: 1 },
      { type: 'bogtoad', weight: 0.7, min: 2 }, { type: 'hexer', weight: 0.6, min: 2 }, { type: 'bulwark', weight: 0.6, min: 2 },
      { type: 'cutthroat', weight: 0.6, min: 2 }, { type: 'golem', weight: 0.4, min: 3 },
    ],
    boss: { arch: 'ogre', name: 'Morga the Bog Tyrant', color: '#6fe0a0', hp: 1250, strength: 'thickhide', weak: 'hexed' },
  },
  {
    id: 3, name: 'The Iron Keep', theme: 2, sub: 'Shield walls, sentinels and stone golems guard the frozen keep.',
    enemies: [
      { type: 'bulwark', weight: 1.0, min: 1 }, { type: 'sentinel', weight: 0.8, min: 1 }, { type: 'pikeman', weight: 0.9, min: 1 },
      { type: 'archer', weight: 0.8, min: 1 }, { type: 'wisp', weight: 0.7, min: 2 }, { type: 'boar', weight: 0.6, min: 2 },
      { type: 'golem', weight: 0.6, min: 2 }, { type: 'warden', weight: 0.55, min: 2 }, { type: 'cutthroat', weight: 0.5, min: 3 },
    ],
    boss: { arch: 'warchief', name: 'Brakka the Iron Warden', color: '#9fc4ff', hp: 1250, strength: 'thickhide', weak: 'reversal', novaRadius: 150, novaWindup: 0.6, novaCooldown: 3.6 },
  },
  {
    id: 4, name: 'The Grave Hollow', theme: 4, sub: 'The dead do not rest in the violet dark. Bone Callers raise them again.',
    enemies: [
      { type: 'bat', weight: 1.1, min: 1 }, { type: 'skeleton', weight: 0.7, min: 1 }, { type: 'necro', weight: 0.7, min: 1 },
      { type: 'warg', weight: 0.8, min: 1 }, { type: 'warlock', weight: 0.7, min: 2 }, { type: 'shaman', weight: 0.6, min: 2 },
      { type: 'golem', weight: 0.5, min: 2 }, { type: 'warden', weight: 0.5, min: 2 }, { type: 'slime', weight: 0.5, min: 3 },
    ],
    boss: { arch: 'lich', name: 'Arch-Lich Vharn', hp: 1500, strength: 'volley', weak: 'reversal' },
  },
  {
    id: 5, name: 'The Ember Citadel', theme: 0, sub: 'Brutes, iron tusks and void warlocks hold the burning citadel.',
    enemies: [
      { type: 'brute', weight: 0.9, min: 1 }, { type: 'boar', weight: 0.9, min: 1 }, { type: 'warg', weight: 0.8, min: 1 },
      { type: 'warlock', weight: 0.7, min: 1 }, { type: 'hexer', weight: 0.6, min: 2 }, { type: 'golem', weight: 0.6, min: 2 },
      { type: 'wisp', weight: 0.6, min: 2 }, { type: 'sentinel', weight: 0.6, min: 3 }, { type: 'splitter', weight: 0.5, min: 3 },
      { type: 'warden', weight: 0.5, min: 2 },
    ],
    boss: { arch: 'warchief', name: 'Thrag Emberjaw', color: '#ff8a4d', hp: 1900, speed: 1.12, strength: 'frenzied', weak: 'hexed', novaRadius: 165, novaWindup: 0.55, novaCooldown: 3.3 },
  },
  {
    id: 6, name: 'The Pit Eternal', theme: 3, final: true, sub: 'Every foe you have ever met, led by the thing that waits below the pit.',
    enemies: [
      { type: 'grunt', weight: 0.6, min: 1 }, { type: 'cutthroat', weight: 0.6, min: 1 }, { type: 'archer', weight: 0.6, min: 1 }, { type: 'boar', weight: 0.6, min: 1 },
      { type: 'slime', weight: 0.6, min: 1 }, { type: 'splitter', weight: 0.6, min: 1 }, { type: 'hexer', weight: 0.6, min: 1 }, { type: 'wisp', weight: 0.6, min: 1 },
      { type: 'brute', weight: 0.6, min: 2 }, { type: 'golem', weight: 0.6, min: 2 }, { type: 'warlock', weight: 0.6, min: 2 }, { type: 'necro', weight: 0.6, min: 2 },
      { type: 'sentinel', weight: 0.6, min: 2 }, { type: 'bogtoad', weight: 0.6, min: 2 }, { type: 'warg', weight: 0.6, min: 2 },
      { type: 'warden', weight: 0.5, min: 2 },
      { type: 'bat', weight: 0.5, min: 3 }, { type: 'shaman', weight: 0.5, min: 3 }, { type: 'bulwark', weight: 0.5, min: 3 }, { type: 'pikeman', weight: 0.5, min: 3 },
    ],
    boss: { arch: 'lich', name: 'Xarn, the Pit Tyrant', color: '#ffd166', hp: 2600, strength: 'volley', weak: 'hexed', phaseRingOnNova: true },
  },
];
/** Levels in the story (6 worlds x 3 levels). Level 18 ends with the final boss. */
export const STORY_LEVELS = WORLDS.length * WORLD_LEVELS;

const WAVE_SUBS = [
  'Keep your head on a swivel.', 'The horde brought friends.', 'More of them. Less room.', 'Show them your spin.',
  'Spin first. Ask later.', 'They are faster than they look.',
];
const WAVE_SUBS_LATE = [
  'Dodge heavy shots. Parry the rest.',
  'Heavy foes drain more momentum with every hit.',
  'Every hit costs momentum. Make them count.',
];

// Story boss names are kept out of the Endless pools so no boss name repeats.
const BOSS_FIRST = ['Zul', 'Ossira', 'Krell', 'Vex', 'Drog', 'Sable', 'Urgan', 'Ghor', 'Nim'];
const BOSS_EPITHET = ['the Spinner', 'Skullmash', 'the Rot King', 'the Unsteady', 'Gloomfang', 'Ashgrin', 'the Crooked', 'Bonecrusher', 'the Pale', 'Stormbelly'];
const BOSS_ARCHS = ['warchief', 'ogre', 'lich'];
const WORLD_FLOORS = {
  1: ['Outer Gate', 'Inner Halls'], 2: ["Mire's Edge", 'Sunken Temple'], 3: ['Frozen Ramparts', "Keep's Heart"],
  4: ['Bone Fields', 'Burial Vault'], 5: ['Ashen Steps', 'Burning Hall'], 6: ["Pit's Edge", 'Abyss'],
};

// Boss strengths and weaknesses. Story bosses use a fixed pair; Endless bosses roll one of each.
const BOSS_STRENGTHS = [
  { id: 'colossal', name: 'Colossal', desc: '+20% size, +15% health, longer reach', apply: (d) => { d.radius = Math.round(d.radius * 1.2); d.hp = Math.round(d.hp * 1.15); d.hpMul = (d.hpMul || 1) * 1.15; if (d.slamRadius) d.slamRadius = Math.round(d.slamRadius * 1.12); if (d.range) d.range = Math.round(d.range * 1.08); } },
  { id: 'frenzied', name: 'Frenzied', desc: '+15% speed, faster attacks', apply: (d) => { d.speed = Math.round(d.speed * 1.15);     for (const k of ['windup', 'chargeWindup', 'throwWindup', 'chargeCooldown', 'throwCooldown', 'ringCooldown', 'teleportCooldown', 'summonCooldown', 'novaCooldown']) if (d[k]) d[k] *= 0.85; } },
  { id: 'thickhide', name: 'Thick-Hide', desc: '+25% health, hard to knock back', apply: (d) => { d.hp = Math.round(d.hp * 1.25); d.hpMul = (d.hpMul || 1) * 1.25; d.knockResist = Math.min(0.55, Math.max(d.knockResist, 0.45)); } },
  { id: 'volley', name: 'Storm-Caller', desc: 'Extra shots in every volley', archOK: ['ogre', 'lich'], apply: (d) => { if (d.throwBase) d.throwBase += 1; if (d.ringCount) d.ringCount += 2; } },
];
const BOSS_WEAKNESSES = [
  { id: 'reversal', name: 'Reversal-Bane', desc: '+50% damage from Reversals', banner: '+50% Reversal damage', short: '+50% Reversal dmg', apply: (d) => { d.weakness = 'reversal'; } },
  { id: 'brittle', name: 'Brittle', desc: '−20% health', banner: '−20% health', short: '−20% health', apply: (d) => { d.hp = Math.round(d.hp * 0.8); d.hpMul = (d.hpMul || 1) * 0.8; } },
  { id: 'sluggish', name: 'Sluggish', desc: '−15% speed, slower attacks', banner: '−15% speed, slower attacks', short: '−15% speed', apply: (d) => { d.speed = Math.round(d.speed * 0.85); for (const k of ['windup', 'chargeWindup', 'throwWindup', 'chargeCooldown', 'throwCooldown', 'ringCooldown', 'teleportCooldown', 'summonCooldown', 'novaCooldown']) if (d[k]) d[k] *= 1.15; } },
  { id: 'hexed', name: 'Hexed', desc: 'spells deal +50% damage', banner: '+50% spell damage', short: '+50% spell dmg', apply: (d) => { d.weakness = 'hexed'; } },
];

/** Full trait line for the wave banner (fits one line). */
export function bossBannerSub(def) {
  if (!def || !def.strName || !def.weakName) return '';
  return `${def.strName} (${def.strDesc}) · Weakness: ${def.weakName} (${def.weakBannerDesc || def.weakDesc})`;
}

/** Short persistent line for the boss bar. */
export function bossBarLine(def) {
  if (!def || !def.strName || !def.weakName) return '';
  return `${def.strName} · Weak: ${def.weakName} (${def.weakShortDesc || def.weakDesc})`;
}

function applyBossMods(def, arch, strengthId, weaknessId) {
  const fits = (s) => !s.archOK || s.archOK.includes(arch);
  const str = BOSS_STRENGTHS.find((s) => s.id === strengthId && fits(s)) || BOSS_STRENGTHS.find(fits);
  const wk = BOSS_WEAKNESSES.find((w) => w.id === weaknessId) || BOSS_WEAKNESSES[0];
  str.apply(def);
  wk.apply(def);
  def.strength = str.id; def.strName = str.name; def.strDesc = str.desc;
  def.weakId = wk.id; def.weakName = wk.name; def.weakDesc = wk.desc;
  def.weakBannerDesc = wk.banner; def.weakShortDesc = wk.short;
}

/** The fixed boss of a story world: same name, look, strength and weakness every run. */
function buildWorldBoss(world) {
  const b = world.boss;
  const def = JSON.parse(JSON.stringify(ENEMIES[b.arch]));
  def.id = 'boss_' + b.arch + '_w' + world.id;
  def.sprite = b.arch;
  def.boss = true;
  def.name = b.name;
  if (b.color) def.color = b.color;
  if (b.hp) def.hp = b.hp;
  if (b.speed) def.speed = Math.round(def.speed * b.speed);
  for (const k of ['novaRadius', 'novaWindup', 'novaCooldown', 'phaseRingOnNova']) if (b[k] !== undefined) def[k] = b[k];
  applyBossMods(def, b.arch, b.strength, b.weak);
  def.worldBoss = world.id;
  def.finalBoss = !!world.final;
  return def;
}

/** Procedural boss for Endless mode. Everything is rolled: arch, name, moves and modifiers. */
export function makeBossDef(level, rng) {
  const arch = rpick(rng, BOSS_ARCHS);
  const def = JSON.parse(JSON.stringify(ENEMIES[arch]));
  def.id = 'boss_' + arch;
  def.sprite = arch;
  def.boss = true;
  def.name = `${rpick(rng, BOSS_FIRST)} ${rpick(rng, BOSS_EPITHET)}`;
  if (arch === 'warchief') {
    def.chargeSpeed = Math.round(def.chargeSpeed * (0.9 + rng() * 0.25));
    def.chargeCooldown *= 0.85 + rng() * 0.4;
    def.chargeRange = 480 + rng() * 160;
    def.windup *= 0.9 + rng() * 0.2;
  } else if (arch === 'ogre') {
    def.throwBase = rng() < 0.45 ? 2 : 1;
    def.throwSpread = 0.22 + rng() * 0.16;
    def.slamRadius = Math.round(def.slamRadius * (0.92 + rng() * 0.2));
    def.throwCooldown *= 0.85 + rng() * 0.35;
  } else {
    def.ringCount = 6 + Math.floor(rng() * 5);
    def.teleportCooldown *= 0.8 + rng() * 0.5;
    def.summonCooldown *= 0.8 + rng() * 0.4;
    def.ringCooldown *= 0.85 + rng() * 0.3;
  }
  // Total HP comes from Game.spawnEnemyAt() -> bossHpTargetForLevel(level), then def.hpMul.
  def.coins = Math.round(def.coins * (1 + 0.15 * (level - 1)));
  def.xp = Math.round(def.xp * (1 + 0.15 * (level - 1)));
  const fits = (s) => !s.archOK || s.archOK.includes(arch);
  const str = rpick(rng, BOSS_STRENGTHS.filter(fits));
  const wk = rpick(rng, BOSS_WEAKNESSES);
  applyBossMods(def, arch, str.id, wk.id);
  return def;
}

/** World helpers for a story level number (1..STORY_LEVELS). */
export function worldIndexForLevel(level) {
  return Math.max(0, Math.min(WORLDS.length - 1, Math.floor((Math.max(1, Math.floor(level || 1)) - 1) / WORLD_LEVELS)));
}
export function worldForLevel(level) { return WORLDS[worldIndexForLevel(level)]; }
export function levelInWorld(level) { return ((Math.max(1, Math.floor(level || 1)) - 1) % WORLD_LEVELS) + 1; }

/** Level name shared by the HUD, banners and the arena backdrop. */
export function levelName(level) {
  return worldForLevel(level).name;
}

/** Fill `count` slots with random foes from weighted pool entries. With kindsWanted
 *  set, exactly that many distinct kinds open the wave. */
function pickAdds(rng, pool, count, kindsWanted = 0) {
  const enemies = {};
  if (!pool.length || count <= 0) return enemies;
  const bag = [];
  for (const c of pool) { const n = Math.max(1, Math.round(c.weight * 8)); for (let i = 0; i < n; i++) bag.push(c.type); }
  const kinds = Math.max(1, Math.min(pool.length, count, kindsWanted || Math.max(2, Math.round(count * 0.6))));
  const rangedCap = Math.max(2, Math.min(6, Math.ceil(count * 0.28)));
  const rest = pool.slice();
  let seedRanged = 0;
  for (let i = 0; i < kinds; i++) {
    let candidates = rest.filter((c) => !(RANGED_TYPES.has(c.type) && seedRanged >= rangedCap));
    if (!candidates.length) candidates = rest;
    const total = candidates.reduce((s, c) => s + c.weight, 0);
    let roll = rng() * total;
    let c = candidates[candidates.length - 1];
    for (const cand of candidates) { roll -= cand.weight; if (roll <= 0) { c = cand; break; } }
    rest.splice(rest.indexOf(c), 1);
    enemies[c.type] = 1;
    if (RANGED_TYPES.has(c.type)) seedRanged++;
  }
  let left = count - kinds;
  const cap = Math.max(2, Math.round(count * 0.3));
  let guard = 0;
  while (left > 0 && guard++ < 600) {
    const t = rpick(rng, bag);
    if (HEAVY_TYPES.has(t) && (enemies[t] || 0) >= cap) continue;
    let ranged = 0;
    for (const k of Object.keys(enemies)) if (RANGED_TYPES.has(k)) ranged += enemies[k];
    if (RANGED_TYPES.has(t) && ranged >= rangedCap) continue;
    if (SUMMONER_TYPES.has(t) && (enemies[t] || 0) >= 1) continue;
    enemies[t] = (enemies[t] || 0) + 1;
    left--;
  }
  return enemies;
}

/** Builds a wave definition for any wave number.
 *  Story: 54 waves (6 worlds of 3 levels, 3 waves each); every 3rd level ends
 *  with that world's boss. Endless aftermath: the same 3-wave levels keep going
 *  past the story, with a fresh boss as the LAST wave of every level. */
export function makeWaveDef(n, rng, opts = {}) {
  // Endless aftermath: past the final story wave, the SAME story structure keeps
  // going: 3 waves per level (2 horde waves, then the boss as the last wave) with
  // the Pit Eternal's full enemy pool, ever-growing numbers and a fresh boss at
  // the end of every endless level (waves 57, 60, 63 ...).
  const contLevel = Math.max(1, Math.ceil(n / WAVES_PER_LEVEL));
  if (contLevel > STORY_LEVELS) {
    const level = contLevel;
    const stage = ((n - 1) % WAVES_PER_LEVEL) + 1;
    const world = WORLDS[WORLDS.length - 1];
    const over = level - STORY_LEVELS; // 1, 2, 3 ... after the final story level
    const base = { level, stage, wavesInLevel: WAVES_PER_LEVEL, world: world.id, endless: true };
    const pool = world.enemies.filter((e) => e.min <= 3);
    if (stage === WAVES_PER_LEVEL) {
      const bossDef = makeBossDef(level, rng);
      // Endless bosses use bossHpTargetForLevel(level): above the final story boss and growing each level.
      // Boss escorts grow near-exponentially with the endless level, capped for readability.
      const enemies = pickAdds(rng, pool, Math.min(20, Math.round(4 * Math.pow(1.11, over))));
      return {
        ...base, name: bossDef.name, sub: bossBannerSub(bossDef),
        bossWave: true, bossDef, enemies, pillars: 0,
      };
    }
    // Endless hordes grow near-exponentially from 28 foes, capped at 52.
    const hordeSize = Math.min(52, Math.round(28 * Math.pow(1.10, over - 1)));
    const enemies = pickAdds(rng, pool, hordeSize, stage === 1 ? 3 : 4);
    return {
      ...base, name: stage === 1 ? 'Endless Halls' : 'Endless Horde',
      sub: rpick(rng, WAVE_SUBS_LATE), enemies, pillars: 0,
    };
  }
  const level = Math.max(1, Math.min(STORY_LEVELS, contLevel));
  const stage = ((n - 1) % WAVES_PER_LEVEL) + 1;
  const world = worldForLevel(level);
  const lw = levelInWorld(level);
  const base = { level, stage, wavesInLevel: WAVES_PER_LEVEL, world: world.id };
  if (n <= WAVES.length) {
    const w = WAVES[n - 1];
    return { ...base, ...w, enemies: { ...w.enemies }, pillars: w.pillars || 0 };
  }
  const pool = world.enemies.filter((e) => e.min <= lw);
  // Boss wave: the last wave of the last level of every world.
  if (stage === WAVES_PER_LEVEL && lw === WORLD_LEVELS) {
    const bossDef = buildWorldBoss(world);
    const enemies = pickAdds(rng, pool, Math.min(10, 3 + world.id + (world.final ? 1 : 0)));
    return {
      ...base, name: bossDef.name, sub: bossBannerSub(bossDef),
      bossWave: true, bossDef, finalBoss: !!world.final, worldBoss: world.id,
      enemies, pillars: 0,
    };
  }
  // Normal wave from this world's own pool. Waves get longer as the story goes on.
  const typeCount = Math.min(pool.length, stage === 1 ? 3 : 4);
  // Wave size grows near-exponentially with the story level (x1.115 a level),
  // from 6 foes at level 1 to the cap of 34 near the final world.
  const waveBase = 6 * Math.pow(1.115, level - 1);
  const totalEnemies = Math.min(34, Math.max(6, Math.round(waveBase * (0.94 + rng() * 0.12))));
  const enemies = pickAdds(rng, pool, totalEnemies, typeCount);
  const pillars = 0; // see Game.pillarSpawnCount()
  const floorNames = WORLD_FLOORS[world.id] || [world.name, 'Inner Halls'];
  const floor = lw === 1 ? floorNames[0] : lw === 2 ? floorNames[1] : 'Boss Gate';
  return {
    ...base,
    name: stage === 1 ? floor : `${floor} · ${stage === 2 ? 'Scouts' : 'Main Horde'}`,
    sub: rpick(rng, n >= 9 ? WAVE_SUBS_LATE : WAVE_SUBS), enemies, pillars,
  };
}
