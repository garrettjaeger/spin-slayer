# Spin Slayer — Agent Guide

High-level map for agents working in this repository. Read this first, then open only the files you need.

## What this is

Spin Slayer is a browser arena brawler. You control a hero with a spinning chain weapon, build
momentum, reverse the spin, dash, and clear waves of foes across six themed worlds. A run has 18
story levels (6 worlds × 3 levels × 3 waves = 54 story waves) with a boss at the end of each world,
then Endless from level 19. Between levels you get a level-clear bonus, a perk reward and a shop;
Camp upgrades and Embers persist between runs.

- Stack: vanilla ES modules + Vite 6, Canvas 2D rendering, Web Audio (all sound and music is
  synthesized; there are no audio assets). No framework, backend, or test suite.
- Entry point: `index.html` loads `src/main.js`.
- Version: `package.json` (`1.28.0`; the title screen shows `v1.28`).

## Commands

| Task | Command |
| --- | --- |
| Install from lockfile | `npm ci` |
| Dev server | `npm run dev` |
| Production build | `npm run build` (output: `dist/`) |
| Preview build | `npm run preview` |
| Balance bot | `node scripts/sim-speed.mjs` (or `npm run sim`) |
| Refit par curve | `node scripts/sim-speed.mjs --fit` |
| Endless par check | `node scripts/sim-speed.mjs --endless 6` |
| Difficulty check | `node scripts/sim-speed.mjs --mortal` |

## File map

| File | Role | Start here when changing... |
| --- | --- | --- |
| `src/main.js` | DOM glue, input (keyboard/mouse/touch), HUD, overlay visibility, shop/reward/game-over screens, graphics quality, frame pacing, main loop | menus, overlays, HUD, controls, UI flow |
| `src/game.js` | `Game` class: state machine, runs and waves, combat, enemy AI, projectiles/obstacles, shop/reward/chest logic, economy, spells, saves, camp progression | rules, combat, enemies, shop, rewards, saves |
| `src/weapon.js` | `Weapon` class: chain length and bend, spin momentum, collisions/bounces, hit geometry, reversal | weapon feel, hit detection, chain physics |
| `src/render.js` | `Renderer`: canvas sizing, quality tiers, backdrop, draw passes, enemy/weapon sprite caches, particles/text | visuals, effects, performance |
| `src/art/draw.js`, `hero.js`, `enemies.js`, `weapon.js`, `backdrop.js` | Vector drawing helpers/gradients/fx tier, hero, enemies, weapon heads, backgrounds | sprites and effects |
| `src/config.js` | Data barrel: game code imports from here | finding a tunable or definition |
| `src/core.js` | Constants (`FIELD`, waves per level, worlds, rarities, gold scale), rarity rolls, `scaledDesc`, `fmtNum` | global constants and shared helpers |
| `src/balance.js` | Enemy/boss HP curves, damage growth, Endless scaling, par times (`PAR_COEF`) | balance curves and speed-bonus par |
| `src/data/weapons.js` | 7 chain-weapon definitions, rarity/level scaling, card text | weapon stats |
| `src/data/enemies.js` | Enemy table, hand-made waves 1–3, procedural wave/boss generation, 6 worlds (`WORLDS`) | enemies, waves, bosses |
| `src/data/perks.js` | Stackable perk pool (`PERKS`) with `apply` effects | perk effects |
| `src/data/gear.js` | Armor (chest/head/gloves), items, mythic relics, Campfire Stew, gear scaling | armor/item effects |
| `src/data/spells.js` | 11 spells and `SPELL_FX` per-level numbers/card text | spells |
| `src/data/camp.js` | Camp meta-upgrade tree (`META_UPGRADES`, 6 branches) and power-ups | permanent upgrades |
| `src/audio.js`, `src/music.js` | Procedural SFX (`Sfx`) and music sequencer (`MusicBox`, `TRACKS`) | sound and music |
| `src/style.css`, `src/mobile.css` | UI styling, overlays, responsive and touch layout | layout or CSS |
| `src/utils.js`, `src/icons.js`, `src/touchLabels.js` | Math/RNG helpers, inline SVG icons, touch label swaps | small utilities |
| `scripts/sim-speed.mjs` | Headless bot playing the real `Game.update`; prints clear times, fits par times | verifying balance changes |
| `PERFORMANCE.md` | Performance work log: quality tiers, measured results, WebGL/WASM study | performance history |

## Game flow and state

- `Game.state`: `title` → `playing` ↔ `clearing` → `levelclear` → `reward` / `shop` → next
  level → `gameover` or `victory`. Chests use state `chest`, but `CHESTS_ENABLED` in
  `src/core.js` is `false`.
- A level is 3 waves (`WAVES_PER_LEVEL`); a world is 3 levels (`WORLD_LEVELS`); there are six
  worlds in `WORLDS` (`STORY_LEVELS = 18`). Each world ends with a boss level. Endless continues at
  level 19+.
- After each level: level-clear bonus (interest on carried gold + speed bonus vs
  `parTimeForLevel`), one perk pick from three, then the shop. The shop sells weapons and forges,
  armor, items, perks, spells, stew (heal) and rerolls.
- Core combat: spinning chain weapons build momentum as they swing; reversing spin keeps part of
  the momentum and adds reversal damage; dash dodges hits; weapon hits can parry shots, trigger
  on-hit effects (burn/chill/shock/thorns/lifesteal etc.) and interact with enemy gimmicks
  (shields, super armor, rune wards, sticky foes, heavy projectiles).
- Meta progression: Embers from runs buy Camp nodes across 6 branches (`heart`, `might`,
  `momentum`, `fortune`, `arcana`, `elements`). Embers, Camp upgrades, best scores, tutorial flag,
  wins, and endless/champion unlocks persist in `localStorage`.

## Save and storage keys

- `floppyFoe.meta.v1` — permanent progress (Embers, Camp upgrades, best scores, wins, tutorial flag).
- `floppyFoe.save.v1` — saved run; written at wave start and autosaved about every 6 s in play.
  Continue resumes from the start of the wave.
- `floppyFoe.quality.v1` — graphics quality mode (`auto`/`high`/`low`).
- `floppyFoe.audio.v1` — music and SFX volume.
- The `floppyFoe.*` prefix is legacy naming; keep the keys stable so existing saves keep working.

## Conventions and pitfalls

- Import game data through `src/config.js` (the barrel), not directly from `src/data/*` in most code.
- Data tables carry both numbers and card text. Rarity/level-scaled text uses `{n}` tokens in
  `desc`, expanded by `scaledDesc`; caps use `{n?cap}`. Keep `desc`, `apply`/`mods`, and the
  matching `Game` logic in sync when you change values.
- Card and item text comes from helpers (`weaponDesc`, `gearDesc`, `spellCardDesc`,
  `spellEffectText`, `perkNextText`, ...); update those helpers instead of hard-coding duplicate
  values in `main.js`.
- Overlays are static DOM blocks in `index.html`. `updateHud()` in `src/main.js` controls which
  one is visible with the `ui.lastOverlayKey` cache. If you add or change an overlay state, update
  that cache logic. A stale cache key once kept the title overlay over gameplay after returning
  from the tutorial.
- Performance matters: desktop targets 60 FPS and touch targets 30 FPS in play. Per-frame
  allocations use the reusable pools in `game.js`/`render.js`; expensive effects are gated by
  `src/art/draw.js` (`fxTier`, `lowFx`). See `PERFORMANCE.md`.
- Touch devices use a portrait arena (`setPortraitMode`, 720×1280) and a separate input path
  (`touchControls` in `index.html`, touch code in `main.js`). Test portrait/touch changes.
- Balance changes: tune values in `src/balance.js` or `src/data/*`, then run
  `node scripts/sim-speed.mjs --fit` and paste the new `PAR_COEF` into `src/balance.js`. Check
  Endless (`--endless 6`) and difficulty (`--mortal`) when relevant. Do not hand-edit `PAR_COEF`
  without the bot refit.
- No test framework. Use `npm run build` as a fast correctness check, the sim script for balance,
  and browser checks for UI changes.

## Git, GitHub, and deployment

- GitHub repository: `garrettjaeger/spin-slayer` (remote `origin`, default branch `main`).
- Work on a chat/topic branch (for example `freebuff/<chat-id>`). Do not push to `main` unless the
  user asks. Fetch `origin/main` and branch from it.
- Pushes use HTTPS with the `GITHUB_TOKEN` secret. The repo-local credential helper reads
  `GITHUB_TOKEN` from the environment. Do not print the token, commit it, or write it into files.
- Deploy helper files are local-only and untracked: `worker.js`, `freebuff-site.json`,
  `SITE_ID.txt`. `dist/` and `node_modules/` are ignored. Do not commit helper files or build output.
- Live preview (Freebuff site "Spin Slayer", id `cd1ba06a-fae0-43b4-82d7-3461574fc31e`): run
  `npm run build`, then redeploy the site. Preview URL:
  `https://spin-slayer-elzw8u-preview.freebuff.site`.
