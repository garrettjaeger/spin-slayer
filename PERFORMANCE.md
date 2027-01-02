# Performance work — what changed, what it measured, and what a WebGL or Rust/WASM port would give

This document records the performance steps done on Spin Slayer (Canvas 2D renderer, vanilla JS), the numbers measured in the cloud browser, and a short study of two larger ports: **WebGL** and **Rust / WebAssembly**. Neither port was done.

---

## 1. What changed

### Step 1 — Quality tiers, adaptive resolution, lighter effects

- **Three quality tiers** in `src/art/draw.js` and `src/render.js`:
  - **High (tier 2):** all effects. Internal pixel ratio is capped at 2.
  - **Medium (tier 1):** blur shadows (`shadowBlur`) are off (`lowFx()`), two trail layers. Pixel ratio capped at 1.5.
  - **Low (tier 0):** fewer particles (×0.45, cap 180), one trail ribbon, plain chain colour (no per-frame gradient), no enemy ground shadows, 1.25× baked sprite resolution. Pixel ratio 1.25 on screens with a short side over 600 px, otherwise 1.
  - On any screen with a short side of 600 px or less, the internal pixel ratio is limited to 1.
- **Adaptive resolution ladder** in `src/main.js`: `(tier, resScale)` steps from `(2, 1)` down through `(2, 0.8)`, `(1, 0.9)`, `(1, 0.72)`, `(0, 0.9)` to `(0, 0.7)`. The game steps down one level when the average frame time stays over 29 ms for at least 1.3 s (and at least 12 frames). It never steps back up in auto mode. Touch devices and low-end devices start at a lower step.
- **Particle rewrite** (`src/render.js`): particles are drawn with pre-made sprites (`drawImage`) in two passes (normal, then additive glow) with `globalAlpha` per particle, instead of building gradients and drawing paths per particle.
- **HUD throttling** (`src/main.js`): the momentum bar, speed/damage text, alert and dash bar now update at about 10 Hz instead of every frame.

### Step 2 — Cache gradients, merge damage numbers, cap spawn portals, manual quality switch

- **Gradient cache** (`cachedGrad` in `src/art/draw.js`, `src/art/hero.js`, `src/art/weapon.js`): static gradients (hero, armour, weapon blades, portal core, obstacles, pickups) are built once and reused.
- **Damage-number merging** (`mergeDamageText` in `src/game.js`): hits on the same foe within 0.16 s add to the number already on screen instead of creating a second number and a second spark burst. A crit upgrades the colour, size and `!`.
- **Spawn portal cap**: at most 6 foes can be in the spawn (portal) state at the same time. The same foes still arrive, spread over a slightly longer time.
- **Effect list update** (`updateFx`): particle, text, ring and dash lists are compacted in place (no `splice` allocation per frame).
- **Manual quality switch**: a `🎨 QUALITY` button on the title screen and the pause menu cycles Auto → High → Low. The choice is saved in `localStorage` (`floppyFoe.quality.v1`).

### Step 3 — Pre-rendered enemy and weapon-head sprites

- **Enemy sprites** (`src/render.js`): each enemy type is drawn into its own offscreen canvas and placed with one `drawImage` per frame.
  - Bounds are found once per enemy type (and boss flag) by drawing test poses into a small probe canvas.
  - A sprite is re-baked when the pose key changes (state, windup stage, armour state) or, for the 11 sprites whose art moves over time (warg, golem, warchief, lich, bat, boar, necro, warden, slime, jelly, skeleton), every 0.05 s on High / 0.065 s on Medium / 0.085 s on Low. Static sprites bake once per pose.
  - If baking fails, the enemy falls back to live vector drawing.
- **Weapon heads** (`src/art/weapon.js`): each weapon head (and the sword blade) is cached in a small offscreen canvas by weapon, head (for clackers), reversal state, 10 spin buckets and quality tier. Each frame draws it with one rotated, scaled `drawImage`. Ball-head hit flashes stay live. The cache clears when it passes 90 entries, and any failure falls back to the vector path.

### Step 4 — Mobile battery efficiency

- **Frame pacing (`src/main.js`)**: touch devices run at 30 FPS in play and 20 FPS on menus; other devices run uncapped in play and 30 FPS on menus. Skipped animation frames do no game, HUD or drawing work. A work frame uses the full elapsed time, so game speed is the same on 60, 90, 120 and 144 Hz screens. The FPS badge treats 30 FPS as full rate on touch.
- **Lower phone resolution**: touch devices start Auto at the last step (Low tier, 70% internal resolution) instead of 90%. The canvas stays sharper than the screen on most phones and uses about 40% fewer pixels.
- **Audio sleep (`src/audio.js`)**: muting or hiding the page suspends the Web Audio context and stops the music scheduler until sound returns.
- **Background stop**: a hidden page cancels the animation frame loop and pauses a running fight. `visibilitychange` and `pagehide` both do this; returning (`visibilitychange` or `pageshow`) restarts the loop and audio.
- **Cheaper touch UI (`src/style.css`)**: touch mode turns off backdrop blur on every overlay and turns off the endless level-clear ray spin and clank pulse.
- **Less garbage per frame (`src/game.js`, `src/render.js`)**: particles and floating texts come from reusable pools; the boost temp object, mini-weapon objects, weapon hit-point list and boulder outline points are updated in place; enemy, projectile and pickup update loops no longer copy their lists; a `hasDead` scan replaces per-frame `.some()` closures; the enemy sort comparator is hoisted.
- **Already in place before Step 4**: opaque canvas (`alpha: false`), pre-rendered enemy and weapon sprites, cached gradients and particles, damage-number merging, no canvas filters on Low, procedural audio (no audio downloads), no network polling, and a dark UI for OLED screens.

---

## 2. Measured results

All numbers are from the cloud browser test session (desktop-sized 1280×720 viewport, device pixel ratio 1, fast CPU, no real GPU throttling tools). They are relative checks, not phone benchmarks.

| Check | Result |
|---|---|
| 24 grunts + ~190 particles, spinning weapon, High tier | 60 FPS, frame interval 16.7 ms, `renderer.render` JS time **0.65 ms/frame** |
| Same scene, Low tier | 60 FPS, `renderer.render` JS time **0.50 ms/frame**; particle burst 160 → 86 |
| Before Step 3 (after Steps 1–2) | `renderer.render` ≈ 0.85–0.96 ms with 167 particles; JS ≈ 2 ms before Step 1 |
| Auto step-down under 15× CPU throttle | 4–6 FPS → stepped from step 0 (pixel ratio 1, 1280×720 canvas) to step 1 (pixel ratio 0.8, 1024×576 canvas) after ~10.8 s; 60 FPS again when throttle was released; step stays down |
| Manual quality button (title and pause) | Auto → High → Low → Auto; button labels and saved value follow |
| HUD update rate while spinning | ~11 DOM update batches per second (was 60) |
| Damage merge | 7 + 9 damage within 0.16 s → one `16` number, one spark burst; crit upgrades it to `28!`; a hit after 0.4 s starts a new `5` |
| Spawn portal cap | 20 queued grunts at 0.12 s spawn interval: maximum 6 portals at once, never more; 18 foes spawned in 2.6 s |
| 22 enemy types in one scene | All baked and drawn (19 bounds sets; shared sprites share a cache entry); 0 fallbacks |
| Weapon heads (all 7 weapons) | Checked by screenshot: axe, pickaxe, clackers, mallet, glaive, sword, mace draw correctly from the cache |
| Console errors on fresh load and play | None |

Earlier baseline (before this work): with a software-rendered 2D canvas, the same 24-enemy stress scene took about **70 ms per frame** while JavaScript itself took about 2 ms. That means the cost was mostly in the 2D canvas rasterizer, not the game logic.

### What was not checked

- Real phones, tablets, low-end laptops and real GPU drivers. The cloud browser runs at pixel ratio 1, so the Low/Medium pixel-ratio caps (1.25 / 1.5) on high-DPI screens were not measured for speed.
- Battery use, memory growth over a long run, and audio cost.
- The Low-tier look on a high-DPI phone (the desktop Low screenshot is the only Low visual check).

---

## 3. WebGL port — benefits (not done)

The game stays on Canvas 2D. A WebGL port means replacing `src/render.js` and the draw functions in `src/art/` with a GPU renderer (hand-written WebGL2 or a library such as PixiJS), while the game logic in `src/game.js` stays the same.

### What WebGL would improve

- **Rasterization moves to the GPU.** Today, glow, trails, gradients, circles, rounded shapes and hundreds of particle sprites are all rasterized by the 2D canvas on the CPU. On machines where the 2D canvas falls back to software rendering (many low-end Android phones, some WebViews, remote desktops, headless test browsers), this was the main cost (about 70 ms/frame in the software-rendered stress test). A WebGL renderer draws all of that on the GPU.
- **One batch for all sprites and particles.** Enemies, weapon heads, particles, pickups and coin sprites could live in one texture atlas and draw in a single call (or very few calls). The offscreen sprite caches from Step 3 would become atlas cells built once at load time, with no timed re-baking on the canvas.
- **Shader effects at almost no cost.** Additive glow and bloom, trail ribbons as triangle strips, hit flashes and colour tinting as shader inputs, soft radial shadows, smooth rotation and scaling with proper filtering, and full-screen effects (vignette, flash, colour grading) as shader passes. Some of these are currently simplified or switched off on lower tiers because of CPU cost; on the GPU they could stay on at every tier.
- **Cheap resolution scaling.** Rendering to a smaller framebuffer and upscaling to the window is the natural GPU way to do the adaptive resolution ladder, with a predictable cost drop on weak GPUs.
- **More animation for free.** Animated sprites (warg tail, bat wings, slime wobble, golem pulse) could be drawn live from a shader or vertex animation instead of re-baking an offscreen canvas at 12–20 Hz.
- **Stable frame time on weak devices.** GPU work runs in parallel with the main-thread game logic, so the JS frame budget goes to simulation and input rather than pixel filling.

### What WebGL would not change

- Game logic, wave spawning, collision and HUD DOM updates stay on the JS main thread. With the current measurements, `renderer.render` takes about 0.5–0.65 ms per frame on the test machine, so on a fast desktop with a GPU the visible gain would be small.
- Shadow blur (`shadowBlur`) has no direct WebGL equivalent; glows would need blur passes or pre-blurred sprites.
- Canvas text outlines and gradients would need either a texture-atlas pipeline or separate handling.

### Cost of a WebGL port

- Rewrite of `src/render.js` and the drawing code in `src/art/draw.js`, `hero.js`, `weapon.js`, `enemies.js` (paths, gradients, clips, compositing modes, `shadowBlur`, text).
- New build pieces: shaders, atlas packing, batching, texture management, context-loss handling and a WebGL fallback path for blocked or missing contexts.
- Testing on several GPUs/browsers. Bundle size grows if a library is used (a small hand-written WebGL2 layer adds less than PixiJS).

**When it is worth it:** when the target is low-end mobile or software-rendered environments, or when the effects should be richer than the current tiers allow. With the current numbers (0.5–0.65 ms render on the test machine), a WebGL port is not needed for desktop browsers today.

---

## 4. Rust or WebAssembly port — effort and benefits (not done)

### Effort

- **Full port (game + renderer) — large.** This is a rewrite, not a port: all of `src/game.js`, `src/art/`, `src/render.js` and the input/HUD glue would be written in Rust, compiled with `wasm-bindgen` / `web-sys`, wired to Canvas 2D or WebGL, Web Audio, `localStorage` and DOM events. That is weeks to months of work for a game of this size, plus a new build chain (`wasm-pack`), new debugging tools, and a second code path for every future feature. Bundle size grows: the current JS is about 115 kB gzipped; a WASM build adds a binary plus JS glue.
- **Partial port (hot logic in Rust, JS keeps rendering) — medium.** A small Rust crate could own particle math, collision checks, steering or wave AI. The JS↔WASM border means copying data in and out of linear memory every frame (typed arrays, shared buffers), or keeping entity state in Rust and exposing only the results. This takes days to weeks and adds build and debugging complexity.
- **Tooling and skills.** A Rust toolchain in the build, Rust tests, `wasm-opt` for size, and care with WASM memory limits on mobile. Debugging spans Rust, WASM and JS.
- **What does not need rewriting.** HTML, CSS, HUD DOM, audio files, save format and the game design data could stay as they are in a partial port. A full port would replace most of them or keep the same DOM shell.

### Benefits

- **Predictable performance and no garbage-collection pauses.** Rust/WASM has no JS GC; with arenas or typed buffers, frame time stays flat with thousands of entities, dense particle bursts or long Endless waves where JS object churn would cause hitches. SIMD (WASM SIMD) helps particle and collision math.
- **Strong typing and memory safety** for the simulation, with the compiler catching whole classes of bugs. The code can be unit-tested with `cargo test` on the host.
- **One core for many targets.** The same Rust simulation can run in the browser (WASM), on desktop (native window with `wgpu`/`winit`) and on consoles or Steam, sharing game rules. Combined with a `wgpu` renderer (which compiles to WebGPU in the browser), this is the path to near-native performance and native builds.
- **WebGPU path.** WASM + WebGPU (`wgpu`) is a modern route to a GPU renderer without rewriting shaders for two APIs, and it maps well to native builds later.

### Limits

- The current bottleneck is 2D canvas rasterization on weak GPUs, not JS game logic: JS render time is about 0.5–0.65 ms/frame now. A WASM port of logic alone would not fix a software-rasterizer bottleneck; WebGL or WebGPU would.
- Bundle size, startup compile time and toolchain overhead grow. For a small arcade game, the return on a full Rust port is low today.
- **When it is worth it:** if Spin Slayer grows into a much larger simulation (many more enemies, Endless with hundreds of active foes, online simulation, deterministic replays) or if native desktop/console builds are wanted. A partial Rust/WASM module for simulation math is the cheaper first step; a full port only makes sense together with a GPU renderer.
