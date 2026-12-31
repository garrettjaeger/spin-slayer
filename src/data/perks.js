/* ------------------------------------------------------------------ */
/* PERKS: the one card pool. Bought in the shop, picked as the level    */
/* reward (3 choices) and found in chests. Each perk adds a build-      */
/* defining mechanic and STACKS. Rarity multiplies the effect (m).      */
/* Write scalable numbers in desc as {n}: scaledDesc() fills in the     */
/* real number so the card never shows a "x2.1" tag.                    */
/* ------------------------------------------------------------------ */

export const PERKS = [
  { id: 'p_pendulum', name: 'Pendulum Master', icon: '🔁', cost: 34, desc: '+{25}% reversal damage and reversals keep +{10}% more momentum.', apply: (s, g, m = 1) => { s.reversalBonus += 0.25 * m; s.reversalKeep = Math.min(0.98, s.reversalKeep + 0.10 * m); }, color: '#ffd166' },
  { id: 'p_quarry', name: 'Quake Cracks', icon: '🪨', cost: 38, desc: '+{100}% damage to pillars. Broken pillars explode for {45} damage.', apply: (s, g, m = 1) => { s.pillarMult += 1.0 * m; s.pillarBoom = (s.pillarBoom || 0) + 45 * m; }, color: '#ffb347' },
  { id: 'p_frenzy', name: 'Bloodrage', icon: '🩸', cost: 40, desc: 'Every kill grants {2}s of Frenzy: swing speed +8% and momentum does not fade. Pillars still stop the spin.', apply: (s, g, m = 1) => { s.frenzyOnKill += 2 * m; }, color: '#ff7a59' },
  { id: 'p_lifesteal', name: 'Leech Fang', icon: '🦷', cost: 38, desc: 'Weapon hits heal {0.8} HP. This has a 0.3s cooldown.', apply: (s, g, m = 1) => { s.lifesteal += 0.8 * m; }, color: '#ff8fa3', minRarity: 'rare' },
  { id: 'p_dash', name: 'Windrunner', icon: '💨', cost: 32, desc: 'Dash cooldown -{25}%.', apply: (s, g, m = 1) => { s.dashCdMult = Math.max(0.4, (s.dashCdMult ?? 1) - 0.25 * m); }, color: '#62d9ff' },
  { id: 'p_regen', name: 'Troll Blood', icon: '🧌', cost: 34, desc: 'Regenerate {1.6} HP per second.', apply: (s, g, m = 1) => { s.regen += 1.6 * m; }, color: '#7dffb2' },
  { id: 'p_startspin', name: 'Overwound Spring', icon: '⚙️', cost: 30, desc: 'Start every level with +{25}% momentum. Max 90%.', apply: (s, g, m = 1) => { s.startSpin = Math.min(0.9, s.startSpin + 0.25 * m); }, color: '#ffe66d' },
  { id: 'p_spring', name: 'Spring Loaded', icon: '🪃', cost: 34, desc: 'After a pillar clang or golem bounce, momentum returns to {35}%.', apply: (s, g, m = 1) => { s.springBack = Math.min(1, (s.springBack || 0) + 0.35 * m); }, color: '#ffe66d' },
  { id: 'p_parry', name: "Duelist's Reflex", icon: '🥊', cost: 30, desc: 'Parrying a shot gives +{20}% damage for 3s and +{4}% momentum.', apply: (s, g, m = 1) => { s.parrySpin += 0.04 * m; s.parryBoost = (s.parryBoost || 0) + 0.2 * m; }, color: '#8ff5ff' },
  { id: 'p_waveheal', name: 'Field Rations', icon: '🍞', cost: 32, desc: 'Heal {22} HP after every wave.', apply: (s, g, m = 1) => { s.waveHeal += 22 * m; }, color: '#7dffb2' },
  { id: 'p_berserk', name: 'Berserker', icon: '🔥', cost: 36, desc: '+{30}% weapon damage. -10 max HP.', apply: (s, g, m = 1) => { s.damageMult += 0.3 * m; s.maxHp = Math.max(20, s.maxHp - 10); if (g.player) g.player.hp = Math.min(g.player.hp, s.maxHp); }, color: '#ff5d73', minRarity: 'rare' },
  { id: 'p_thorns', name: 'Bramble Guard', icon: '🌵', cost: 30, desc: 'Foes that touch you take {16} damage.', apply: (s, g, m = 1) => { s.thorns += 16 * m; }, color: '#7dffb2' },
  { id: 'p_siphon', name: 'Soul Siphon', icon: '🔮', cost: 34, desc: 'Spells recharge {22}% faster and deal +{25}% damage.', apply: (s, g, m = 1) => { s.spellCdMult = Math.max(0.1, (s.spellCdMult ?? 1) - 0.22 * m); s.spellMult += 0.25 * m; }, color: '#b388ff' },
  { id: 'p_crit', name: 'Deadly Precision', icon: '🎯', cost: 38, desc: '+{6}% crit chance and +{25}% crit damage.', apply: (s, g, m = 1) => { s.critChance += 0.06 * m; s.critMult += 0.25 * m; }, color: '#ffb347', minRarity: 'rare' },
  { id: 'p_cinder', name: 'Pyromancer', icon: '🔥', cost: 38, desc: 'Weapon hits burn foes for {16} HP/s for 3s.', apply: (s, g, m = 1) => { s.burn += 16 * m; }, color: '#ff8a3d' },
  { id: 'p_frost', name: 'Cryomancer', icon: '❄️', cost: 36, desc: 'Weapon hits slow foes by {15}% for 2.2s.', apply: (s, g, m = 1) => { s.chill += 0.15 * m; }, color: '#8fe8ff' },
  { id: 'p_storm', name: 'Stormcaller', icon: '⚡', cost: 40, desc: 'Weapon hits arc lightning to +1 foe for {14} damage.', apply: (s, g, m = 1) => { s.shock += 1; s.shockDmg += 14 * m; }, color: '#ffe66d' },
  { id: 'p_luck', name: "Fortune's Favor", icon: '🍀', cost: 34, desc: '+{1} luck, +{30} pickup reach and +{10}% power-up drops.', apply: (s, g, m = 1) => { s.luck += 1 * m; s.magnet += 30 * m; s.dropMult += 0.1 * m; }, color: '#7dffb2' },
  { id: 'p_giant', name: "Titan's Grip", icon: '💪', cost: 40, desc: '+{20}% weapon head size and +{25}% knockback.', apply: (s, g, m = 1) => { s.headSizeMult += 0.2 * m; s.knockMult = (s.knockMult || 1) + 0.25 * m; }, color: '#ffd166' },
  { id: 'p_vitality', name: 'Second Wind', icon: '❤️', cost: 34, desc: '+{30} max HP. Heal {30} HP now.', apply: (s, g, m = 1) => { const add = Math.round(30 * m); s.maxHp += add; if (g.player) g.player.hp = Math.min(s.maxHp, g.player.hp + add); }, color: '#ff6b8b' },
  { id: 'p_medic', name: 'Field Medic', icon: '🍎', cost: 32, desc: '+{30}% healing. Heal {25} HP now.', apply: (s, g, m = 1) => { s.healMult += 0.3 * m; if (g.player) { const amt = 25 * m; if (g.healPlayer) g.healPlayer(amt, false); else g.player.hp = Math.min(s.maxHp, g.player.hp + amt); } }, color: '#7dffb2' },
  { id: 'p_armor', name: 'Iron Skin', icon: '🧱', cost: 34, desc: '+{2} armor and +{12} max HP.', apply: (s, g, m = 1) => { const add = Math.round(12 * m); s.armor += 2 * m; s.maxHp += add; if (g.player) g.player.hp = Math.min(s.maxHp, g.player.hp + add); }, color: '#b9c4e2' },
  { id: 'p_swift', name: 'Light Feet', icon: '🥾', cost: 30, desc: '+{10}% move speed and +{15} pickup reach.', apply: (s, g, m = 1) => { s.moveMult += 0.10 * m; s.magnet += 15 * m; }, color: '#7dffb2' },
  { id: 'p_spin', name: 'Quick Wrists', icon: '🌀', cost: 32, desc: 'Momentum builds {18}% faster and +{8}% max swing speed.', apply: (s, g, m = 1) => { s.spinRateMult += 0.18 * m; s.maxOmegaMult += 0.08 * m; }, color: '#5ef2ff' },
  { id: 'p_edge', name: 'Battle Focus', icon: '⚡', cost: 34, desc: '+{12}% max swing speed.', apply: (s, g, m = 1) => { s.maxOmegaMult += 0.12 * m; }, color: '#ffa94d' },
  { id: 'p_reverse', name: 'Pivot Master', icon: '🔄', cost: 34, desc: 'Reversals keep +{12}% more momentum. The reversal bonus lasts {0.4}s longer.', apply: (s, g, m = 1) => { s.reversalKeep = Math.min(0.98, s.reversalKeep + 0.12 * m); s.reversalWindow += 0.4 * m; }, color: '#5ef2ff' },
  { id: 'p_twist', name: 'Wrist Snap', icon: '💫', cost: 34, desc: 'Turning the other way gives +{25}% momentum build for 1.5s.', apply: (s, g, m = 1) => { s.reverseRush = (s.reverseRush || 0) + 0.25 * m; }, color: '#62d9ff' },
  // Hilt cards: the hilt can hit foes, or it can be a weakness for a big payoff.
  { id: 'p_hiltspike', name: 'Hilt Spike', icon: '📍', cost: 36, desc: 'Hilt hits deal {60}% weapon damage and give +{6}% momentum.', apply: (s, g, m = 1) => { s.hiltDamage += 0.6 * m; s.hiltSpin += 0.06 * m; }, color: '#ffd166' },
  { id: 'p_pact', name: 'Cracked Pact', icon: '🩸', cost: 40, desc: 'Hilt hits stagger you and drain 20% momentum. In trade: +{40}% weapon damage and +{15}% max swing speed.', apply: (s, g, m = 1) => { s.hiltFragile = 1; s.damageMult += 0.4 * m; s.maxOmegaMult += 0.15 * m; }, color: '#ff5d73', minRarity: 'epic' },
  // Live-play cards: combo kills, coins, dashes and parries give temporary boosts.
  { id: 'p_rhythm', name: 'Battle Rhythm', icon: '🥁', cost: 40, desc: 'Every 3rd combo kill gives 4s of +{15}% damage, +{8}% swing speed and +{5}% crit.', apply: (s, g, m = 1) => { s.rhythm = (s.rhythm || 0) + m; }, color: '#ffb347' },
  { id: 'p_goldrush', name: 'Gold Rush', icon: '🪙', cost: 36, desc: 'Each coin picked up gives +{3}% damage for 3s, up to +{30}%.', apply: (s, g, m = 1) => { s.goldRush = (s.goldRush || 0) + m; }, color: '#ffd166', minRarity: 'rare' },
  // Slots and heavy-shot answers.
  { id: 'p_pockets', name: 'Deep Pockets', icon: '🎒', cost: 38, desc: '+1 item slot. Rare and Epic give +2, Legendary gives +3. Max 6 slots.', apply: (s, g, m = 1) => { s.itemSlots = Math.min(6, (s.itemSlots || 3) + Math.max(1, Math.round(m))); }, color: '#8ff5b0', minRarity: 'epic' },
  { id: 'p_breaker', name: 'Void Breaker', icon: '🪞', cost: 44, desc: 'Your weapon bats away heavy void shots. +{10}% weapon damage.', apply: (s, g, m = 1) => { s.breakHeavy = 1; s.damageMult += 0.1 * m; }, color: '#c58cff' },
  // Weapon-mastery cards: only appear when you hold that weapon at Lv 2.
  { id: 'p_mace', name: 'Momentum Master', icon: '☄️', cost: 34, desc: '+{15}% max swing speed, +{20}% reversal damage and +{8}% move speed.', color: '#ffd166', req: { weapon: 'mace', level: 2 }, apply: (s, g, m = 1) => { s.maxOmegaMult += 0.15 * m; s.reversalBonus += 0.2 * m; s.moveMult += 0.08 * m; } },
  { id: 'p_axe', name: 'Headsman', icon: '🪓', cost: 42, desc: '+{35}% weapon damage and +{40}% crit damage.', color: '#ff6b6b', req: { weapon: 'axe', level: 2 }, apply: (s, g, m = 1) => { s.damageMult += 0.35 * m; s.critMult += 0.4 * m; } },
  { id: 'p_pick', name: 'Deep Miner', icon: '⛏️', cost: 36, desc: '+{120}% pillar damage, +{50}% golem damage and +1 luck.', color: '#ffb347', req: { weapon: 'pickaxe', level: 2 }, apply: (s, g, m = 1) => { s.pillarMult += 1.2 * m; s.golemMult += 0.5 * m; s.luck += 1 * m; } },
  { id: 'p_clack', name: 'Juggler', icon: '🔵', cost: 36, desc: '+{25}% momentum build and +{20}% weapon damage.', color: '#7dffb2', req: { weapon: 'clackers', level: 2 }, apply: (s, g, m = 1) => { s.spinRateMult += 0.25 * m; s.damageMult += 0.2 * m; } },
  { id: 'p_mallet', name: 'Tectonic', icon: '🔨', cost: 40, desc: 'Shock rings deal +{35}% damage and recharge {20}% faster. +{15}% weapon damage.', color: '#ff9f43', req: { weapon: 'mallet', level: 2 }, apply: (s, g, m = 1) => { s.quakeMult += 0.35 * m; s.quakeCdMult = Math.max(0.35, (s.quakeCdMult ?? 1) - 0.2 * m); s.damageMult += 0.15 * m; } },
  { id: 'p_glaive', name: 'Moonlit Edge', icon: '🌙', cost: 40, desc: 'Crescent waves deal +{35}% damage and pierce +1 foe. +{15}% weapon damage.', color: '#b388ff', req: { weapon: 'glaive', level: 2 }, apply: (s, g, m = 1) => { s.waveMult += 0.35 * m; s.wavePierce += Math.round(m); s.damageMult += 0.15 * m; } },
  { id: 'p_sword', name: "Reaper's Arc", icon: '⚔️', cost: 38, desc: '+{30}% weapon damage and +{10}% max swing speed.', color: '#9fd0ff', req: { weapon: 'sword', level: 2 }, apply: (s, g, m = 1) => { s.damageMult += 0.3 * m; s.maxOmegaMult += 0.1 * m; } },
  // MYTHIC PERKS: the 5 Mythic perks (half of the 10-item Mythic pool). They are
  // unique relics: fixed numbers, one copy only, never in normal perk rolls.
  { id: 'p_twinwield', name: 'Twin Wield', icon: '⚔️', cost: 300, mythic: true, desc: 'Hold two weapons at once. New weapons fill your free off-hand slot, and both weapons spin together. Your off-hand builds its own momentum.', color: '#ff5df0', apply: () => {} },
  { id: 'p_bloodmoon', name: 'Blood Moon', icon: '🌕', cost: 280, mythic: true, desc: '+60% weapon damage. Weapon hits heal 2 HP (0.3s cooldown).', color: '#ff5d73', apply: (s) => { s.damageMult += 0.6; s.lifesteal += 2; } },
  { id: 'p_colossus', name: 'Colossus', icon: '🗿', cost: 280, mythic: true, desc: '+160 max HP, +8 armor and +20% weapon damage. -10% move speed.', color: '#b9c4e2', apply: (s, g) => { s.maxHp += 160; if (g.player) g.player.hp = Math.min(s.maxHp, g.player.hp + 160); s.armor += 8; s.damageMult += 0.2; s.moveMult -= 0.1; } },
  { id: 'p_tempest', name: 'Tempest', icon: '🌩️', cost: 300, mythic: true, desc: '+35% momentum build, +25% max swing speed and +20% move speed. Weapon hits arc lightning to 2 foes for 30 damage.', color: '#ffe66d', apply: (s) => { s.spinRateMult += 0.35; s.maxOmegaMult += 0.25; s.moveMult += 0.2; s.shock += 2; s.shockDmg += 30; } },
  { id: 'p_soulfire', name: 'Soulfire', icon: '🔥', cost: 290, mythic: true, desc: '+80% spell damage and spells recharge 35% faster. Weapon hits burn foes for 40 HP/s for 3s.', color: '#ff8a3d', apply: (s) => { s.spellMult += 0.8; s.spellCdMult = Math.max(0.1, (s.spellCdMult ?? 1) - 0.35); s.burn += 40; } },
];

export const PERK_BY_ID = {};
for (const p of PERKS) PERK_BY_ID[p.id] = p;
