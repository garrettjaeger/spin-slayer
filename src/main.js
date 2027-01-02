import '@fontsource/bangers/index.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './style.css';
import pkg from '../package.json';
import { Game } from './game.js';
import { Renderer, setFxTier } from './render.js';
import { Sfx } from './audio.js';
import { VIEW_W, VIEW_H, FIELD as FIELD_REF, WEAPONS, SPELLS, ARMOR, ITEMS, PERKS, PERK_BY_ID, GEAR_BY_ID, META_UPGRADES, META_BRANCHES, META_BY_ID, RARITY_BY_ID, WAVES_PER_LEVEL, STORY_LEVELS, worldForLevel, levelInWorld, WEAPON_MAX_LEVEL, metaReqOk, fmtNum, scaledDesc, spellEffectText, ARM_LEN, gearDesc, weaponCompareDesc, weaponBaseFor, INTEREST_CAP, setPortraitMode, BASE_ITEM_SLOTS, MAX_ITEM_SLOTS, GEAR_MAX_LEVEL, bossBarLine } from './config.js';
import { clamp, niceTime } from './utils.js';
import { iconHtml } from './icons.js';

const $ = (id) => document.getElementById(id);

const frame = $('frame');
const canvas = $('game');
const audio = new Sfx();

// Touch mode: coarse primary pointer, or a touch-only device. Hybrid laptops
// switch to touch mode on their first real touch (see pointerdown below).
const coarseQuery = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false };
const fineQuery = window.matchMedia ? window.matchMedia('(any-pointer: fine)') : { matches: false };
let touchMode = !!(coarseQuery.matches || ((navigator.maxTouchPoints || 0) > 0 && !fineQuery.matches));
const lowEndDevice = !!((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 2));
document.body.classList.toggle('touch', touchMode);

const game = new Game(audio);
const renderer = new Renderer(canvas, game);
// Debug tools (`?debug`): FPS badge and the practice toggle. Hidden in normal play.
const DEBUG = new URLSearchParams(location.search).has('debug');
const VERSION = `v${pkg.version.replace(/\.0$/, '')}`;
const titleVersion = $('titleVersion');
function syncTitleVersion() {
  if (titleVersion) titleVersion.textContent = `${VERSION} · ${touchMode ? 'TOUCH' : 'KEYBOARD + MOUSE'}`;
}
syncTitleVersion();

/* ------------------------------------------------------------------ */
/* Graphics quality: Auto / High / Low + adaptive resolution            */
/* ------------------------------------------------------------------ */

// Auto steps down this ladder when frame time stays slow: first resolution,
// then effect detail (Medium turns blur shadows off), then the Low tier.
// Steps go one way, so the picture never flickers between steps. A manual
// High or Low choice locks the tier and turns the auto step-down off.
const QUALITY_KEY = 'floppyFoe.quality.v1';
const QUALITY_LADDER = [
  { tier: 2, scale: 1 },    // High, full resolution
  { tier: 2, scale: 0.8 },  // High, 80% internal resolution
  { tier: 1, scale: 0.9 },  // Medium (no blur shadows), 1.5x cap * 0.9
  { tier: 1, scale: 0.72 }, // Medium, lower resolution
  { tier: 0, scale: 0.9 },  // Low (fewer particles, 1 trail ribbon, no shadows)
  { tier: 0, scale: 0.7 },  // Low, lowest resolution
];
const QUALITY_NAMES = { auto: 'AUTO', high: 'HIGH', low: 'LOW' };
let qualityMode = 'auto';
let qualityStep = 0;
let elReady = false;
let perfAcc = 0, perfFrames = 0, perfSpan = 0, perfGrace = 0;

function loadQualityMode() {
  let saved = '';
  try { saved = localStorage.getItem(QUALITY_KEY) || ''; } catch { /* storage can be unavailable */ }
  qualityMode = (saved === 'high' || saved === 'low' || saved === 'auto') ? saved : 'auto';
}

function qualityForMode() {
  if (qualityMode === 'high') return { tier: 2, scale: 1 };
  if (qualityMode === 'low') return { tier: 0, scale: 1 };
  return QUALITY_LADDER[Math.min(qualityStep, QUALITY_LADDER.length - 1)];
}

function applyQuality() {
  const q = qualityForMode();
  renderer.setQuality(q.tier, q.scale);
  game.quality = q.tier;
  game.lowFx = q.tier === 0;
  setFxTier(q.tier);
  syncQualityUi();
}

/** Restart the step-down timer (after a manual change, resize or menu trip). */
function resetPerfWatch(grace = 2.5) {
  perfAcc = 0; perfFrames = 0; perfSpan = 0; perfGrace = grace;
}

function cycleQuality() {
  qualityMode = qualityMode === 'auto' ? 'high' : qualityMode === 'high' ? 'low' : 'auto';
  try { localStorage.setItem(QUALITY_KEY, qualityMode); } catch { /* storage can be unavailable */ }
  qualityStep = 0;
  resetPerfWatch(3);
  applyQuality();
}

function syncQualityUi() {
  if (!elReady) return;
  const label = `🎨 QUALITY: ${QUALITY_NAMES[qualityMode]}`;
  for (const node of [el.btnQualityTitle, el.btnQualityPause]) {
    if (!node) continue;
    if (node._text !== label) { node._text = label; node.textContent = label; }
    node.title = 'Graphics quality. Auto lowers effects and resolution when frames run slow.';
    node.setAttribute('aria-label', `Graphics quality: ${QUALITY_NAMES[qualityMode]}. Click to change.`);
  }
}

loadQualityMode();
// Phones and low-end devices start at Low; other devices start at High. Touch
// devices start at the last Auto step (70% resolution): the canvas is still
// sharper than the screen on most phones, and it costs about 40% fewer pixels.
qualityStep = touchMode ? 5 : lowEndDevice ? 4 : 0;
applyQuality();

/* ------------------------------------------------------------------ */
/* Layout scaling                                                      */
/* ------------------------------------------------------------------ */

// Measure notch / cutout insets so the arena never sits under them.
const safeProbe = document.createElement('div');
safeProbe.setAttribute('aria-hidden', 'true');
safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
document.body.appendChild(safeProbe);

function fit() {
  const cs = getComputedStyle(safeProbe);
  const st = parseFloat(cs.paddingTop) || 0;
  const sr = parseFloat(cs.paddingRight) || 0;
  const sb = parseFloat(cs.paddingBottom) || 0;
  const sl = parseFloat(cs.paddingLeft) || 0;
  const availW = Math.max(1, window.innerWidth - sl - sr);
  const availH = Math.max(1, window.innerHeight - st - sb);
  const s = Math.min(availW / VIEW_W, availH / VIEW_H);
  const tx = (sl - sr) / 2;
  const ty = (st - sb) / 2;
  frame.style.transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${s})`;
}

let viewportRaf = 0;
function scheduleViewport() {
  if (viewportRaf) return;
  viewportRaf = requestAnimationFrame(() => {
    viewportRaf = 0;
    syncOrientation();
  });
}

// The game forces its own layout: the arena is 1280x720 in landscape and
// 720x1280 in portrait (no rotate prompt, no auto-pause). The hero is clamped
// to the new field.
function syncOrientation() {
  const portrait = window.innerHeight > window.innerWidth;
  const wasPortrait = document.body.classList.contains('layout-portrait');
  document.body.classList.toggle('portrait', portrait);
  document.body.classList.toggle('layout-portrait', portrait);
  document.body.classList.toggle('layout-landscape', !portrait);
  // Landscape keeps the shop stats panel open in the sidebar. Portrait folds it away.
  if (portrait !== wasPortrait) {
    const statsBox = document.getElementById('shopStatsBox');
    if (statsBox) statsBox.open = !portrait;
  }
  setPortraitMode(portrait);
  fit();
  renderer.resize();
  resetPerfWatch(1.5);
  if (game && game.player && game.stats) {
    const p = game.player;
    const F = FIELD_REF;
    p.x = clamp(p.x, F.x + p.radius + 2, F.x2 - p.radius - 2);
    p.y = clamp(p.y, F.y + p.radius + 2, F.y2 - p.radius - 2);
  }
}

syncOrientation();
document.body.classList.toggle('is-fullscreen', !!(document.fullscreenElement || document.webkitFullscreenElement));
window.addEventListener('resize', scheduleViewport);
window.addEventListener('orientationchange', scheduleViewport);
if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', scheduleViewport);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', scheduleViewport);

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */

const keys = new Set();
const mouse = { left: false, right: false };
const touch = { joyId: null, joyX: 0, joyY: 0 };
const joyZone = $('joyZone');
const joyBase = $('joyBase');
const joyKnob = $('joyKnob');
const touchButtons = Array.from(document.querySelectorAll('.touch-btn'));
let dashQueued = false;
let pauseFrom = 'playing';

const GAME_STATES = { playing: true, clearing: true };

window.addEventListener('keydown', (e) => {
  const c = e.code;
  // A focused volume slider keeps its own keys: arrows, Page and Home/End change
  // the volume and must not start a run or open a menu. Enter/Esc just leave it.
  const tgt = e.target;
  if (tgt && tgt.tagName === 'INPUT' && tgt.type === 'range') {
    if (c === 'Escape' || c === 'Enter') { tgt.blur(); e.preventDefault(); }
    return;
  }
  if (c === 'Tab' || c === 'Space' || c.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  const st = game.state;

  if (detailOpen) {
    if (c === 'Escape' || c === 'Enter' || c === 'Space') closeDetail();
    return;
  }
  if (replaceChoice && c === 'Escape') { closeReplacePicker(); return; }
  if (st === 'title') {
    if (showTutorialPrompt()) {
      if (c === 'Escape') dismissTutorialPrompt(true);
      else if (c === 'Enter' || c === 'Space') startTutorial();
      return;
    }
    if (resetConfirm) {
      if (c === 'Escape') closeResetConfirm();
      else if (c === 'Enter') confirmResetProgress();
      return;
    }
    if (newGameConfirm) {
      if (c === 'Escape') closeNewGameConfirm();
      else if (c === 'Enter') confirmNewGame();
      return;
    }
    if (campOpen) {
      if (c === 'Escape') closeCamp();
      return;
    }
    if (scoresOpen) {
      if (c === 'Escape') closeScores();
      return;
    }
    if (c === 'Enter' || c === 'Space') primaryAction();
    return;
  }
  if (st === 'levelclear') {
    // The summary waits for the player: only CONTINUE (or Enter / Space) advances it.
    if (c === 'Enter' || c === 'Space') game.continueLevelClear();
    return;
  }
  if (st === 'reward') {
    if (c === 'Digit1' || c === 'Numpad1') chooseReward(0);
    else if (c === 'Digit2' || c === 'Numpad2') chooseReward(1);
    else if (c === 'Digit3' || c === 'Numpad3') chooseReward(2);
    else if (c === 'KeyS' || c === 'Backspace') { game.skipReward(); }
    return;
  }
  if (st === 'shop') {
    if (replaceChoice) {
      // A replacement dialog owns the shop: never let Enter skip the shop.
      if (c === 'Escape') closeReplacePicker();
      return;
    }
    if (c === 'Enter') primaryAction();
    return;
  }
  if (st === 'chest') {
    if (c === 'Enter' || c === 'KeyY') acceptChest();
    else if (c === 'Escape' || c === 'KeyN' || c === 'Backspace') denyChest();
    return;
  }
  if (st === 'gameover' || st === 'victory') {
    if (c === 'Enter') primaryAction();
    return;
  }
  if (st === 'paused') {
    if (c === 'Escape' || c === 'KeyP' || c === 'Enter') togglePause();
    return;
  }
  if (game.tutorial && game.tutorial.step >= 6 && c === 'Enter') { endTutorial(); return; }

  // Playing / clearing.
  keys.add(c);
  if (c === 'Escape' || c === 'KeyP') {
    keys.delete(c);
    togglePause();
  } else if (c === 'Space' || c === 'ShiftLeft' || c === 'ShiftRight') {
    dashQueued = true;
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

function releaseJoy() {
  // Ends only the joystick. Held swing buttons keep their own pointers and state.
  touch.joyId = null;
  touch.joyX = 0;
  touch.joyY = 0;
  if (joyBase) {
    joyBase.style.left = '';
    joyBase.style.top = '';
    joyBase.classList.remove('active');
    joyKnob.style.transform = '';
  }
}

function clearTouchState() {
  releaseJoy();
  touchButtons.forEach((b) => b.classList.remove('pressed'));
}

function clearTransientInput() {
  mouse.left = false;
  mouse.right = false;
  dashQueued = false;
  clearTouchState();
}

window.addEventListener('blur', () => {
  keys.clear();
  clearTransientInput();
});

// Hidden page: stop the frame loop, suspend Web Audio and pause a running
// fight, so the phone does no work in the background. Returning restores the
// loop and audio; the fight stays paused until the player resumes it.
function sleepPage() {
  stopLoop();
  audio.setPageActive(false);
  if (GAME_STATES[game.state]) togglePause();
}
function wakePage() {
  if (document.hidden) return;
  audio.setPageActive(true);
  startLoop();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sleepPage(); else wakePage();
});
// pagehide also fires when the browser puts the page in the back/forward cache
// or the user closes the tab; pageshow restores it when the page comes back.
window.addEventListener('pagehide', sleepPage);
window.addEventListener('pageshow', wakePage);

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (!GAME_STATES[game.state]) return;
  if (e.button === 0) mouse.left = true;
  if (e.button === 2) mouse.right = true;
  e.preventDefault();
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.left = false;
  if (e.button === 2) mouse.right = false;
});
frame.addEventListener('contextmenu', (e) => e.preventDefault());

/* ------------------------------------------------------------------ */
/* Touch controls                                                      */
/* ------------------------------------------------------------------ */

function enableTouchMode() {
  if (touchMode) return;
  touchMode = true;
  document.body.classList.add('touch');
  syncTitleVersion();
  if (qualityMode === 'auto' && qualityStep < 5) qualityStep = 5;
  resetPerfWatch(2.5);
  applyQuality();
}

// Unlock audio on every first touch/click and detect touch screens.
window.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.pointerType === 'touch') enableTouchMode();
}, { capture: true, passive: true });

document.addEventListener('contextmenu', (e) => {
  const t = e.target;
  if (touchMode || (t instanceof Element && (t.closest('#touchControls') || t.closest('#frame')))) e.preventDefault();
});

const JOY_DEAD = 0.14;

function updateJoy(clientX, clientY) {
  const br = joyBase.getBoundingClientRect();
  const cx = br.left + br.width / 2;
  const cy = br.top + br.height / 2;
  const maxR = br.width * 0.42;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joyKnob.style.transform = `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  const nx = dx / maxR;
  const ny = dy / maxR;
  const mag = Math.hypot(nx, ny);
  if (mag < JOY_DEAD) {
    touch.joyX = 0; touch.joyY = 0;
  } else {
    const k = Math.min(1, (mag - JOY_DEAD) / (1 - JOY_DEAD)) / mag;
    touch.joyX = nx * k; touch.joyY = ny * k;
  }
}

if (joyZone) {
  joyZone.addEventListener('pointerdown', (e) => {
    if (!GAME_STATES[game.state] || touch.joyId !== null) return;
    e.preventDefault();
    audio.unlock();
    touch.joyId = e.pointerId;
    try { joyZone.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    // Floating stick: the base appears under the thumb when it lands.
    const half = joyBase.offsetWidth / 2;
    const m = 8;
    const maxX = Math.max(half + m, Math.min(window.innerWidth * 0.52, window.innerWidth - half - m));
    const maxY = Math.max(half + m, window.innerHeight - half - m);
    joyBase.style.left = `${clamp(e.clientX, half + m, maxX)}px`;
    joyBase.style.top = `${clamp(e.clientY, half + m, maxY)}px`;
    joyBase.classList.add('active');
    updateJoy(e.clientX, e.clientY);
  }, { passive: false });
  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch.joyId) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  }, { passive: false });
  const endJoy = (e) => {
    if (e.pointerId !== touch.joyId) return;
    releaseJoy();
  };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);
  joyZone.addEventListener('lostpointercapture', endJoy);
}

function bindTouchHold(id, onDown, onUp) {
  const btn = $(id);
  if (!btn) return;
  let pid = null;
  btn.addEventListener('pointerdown', (e) => {
    if (!GAME_STATES[game.state] || pid !== null) return;
    e.preventDefault();
    audio.unlock();
    pid = e.pointerId;
    try { btn.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    btn.classList.add('pressed');
    onDown();
  }, { passive: false });
  const end = () => {
    if (pid === null) return;
    pid = null;
    btn.classList.remove('pressed');
    onUp();
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('lostpointercapture', end);
}

bindTouchHold('tbDash', () => { dashQueued = true; }, () => {});

// One spin button: the weapon always auto-spins, so the button only switches
// the spin direction (clockwise <-> counter-clockwise).
function flipSpinDirection() {
  if (!GAME_STATES[game.state]) return;
  game.spinDir = -((game.spinDir || 1) > 0 ? 1 : -1);
}

(function bindSpinSwitch() {
  const btn = $('tbSpin');
  if (!btn) return;
  btn.addEventListener('pointerdown', (e) => {
    if (!GAME_STATES[game.state]) return;
    e.preventDefault();
    audio.unlock();
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 110);
    flipSpinDirection();
  }, { passive: false });
})();

/* ------------------------------------------------------------------ */
/* Fullscreen (Brave for Android supports it; button hides if not)     */
/* ------------------------------------------------------------------ */

function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

// Fullscreen must follow the phone's real orientation: sideways gives the
// landscape arena, upright gives the portrait arena. So we never lock the
// screen orientation; we release any old lock instead.
function unlockOrientation() {
  try {
    if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
  } catch { /* orientation unlock is optional */ }
}

function onFullscreenChange() {
  const on = !!fullscreenElement();
  document.body.classList.toggle('is-fullscreen', on);
  if (on) unlockOrientation();
  scheduleViewport();
  // Some phone browsers report the new window size a moment after entering
  // fullscreen: check again shortly so the layout follows the real rotation.
  setTimeout(scheduleViewport, 250);
  setTimeout(scheduleViewport, 700);
}

function toggleFullscreen() {
  audio.unlock();
  if (fullscreenElement()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) {
      try {
        const p = exit.call(document);
        if (p && p.catch) p.catch(() => {});
      } catch { /* ignore */ }
    }
    return;
  }
  const root = document.documentElement;
  const req = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!req) return;
  try {
    let p;
    try { p = req.call(root, { navigationUI: 'hide' }); } catch { p = req.call(root); }
    if (p && p.then) p.then(() => { onFullscreenChange(); unlockOrientation(); }).catch(() => {});
    else onFullscreenChange();
  } catch { /* ignore */ }
}

if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) {
  document.body.classList.add('no-fullscreen');
}
document.addEventListener('fullscreenchange', onFullscreenChange);
document.addEventListener('webkitfullscreenchange', onFullscreenChange);
document.querySelectorAll('.js-fullscreen').forEach((b) => {
  b.addEventListener('click', (e) => {
    e.preventDefault();
    toggleFullscreen();
    b.blur();
  });
});

/* ------------------------------------------------------------------ */
/* UI helpers                                                          */
/* ------------------------------------------------------------------ */

const ui = {
  lastState: null,
  lastInPlay: null,
  lastWave: -1,
  lastLevel: -1,
  lastCoins: -1,
  lastKills: -1,
  lastBossKey: '',
  lastWeapon: '',
  lastDashReady: null,
  lastSpinDir: null,
  lastAlertKey: '',
  lastBuffs: '',
  bannerTimeout: null,
  tipIndex: 0,
  noticeStrip: null,
  lastNoticeObj: null,
  lastTitleSave: null,
  guideKey: '',
  saveT: 0,
  music: '',
  hudSlowAt: 0,
  lastOverlayKey: '',
};

const el = {
  hud: $('hud'), bottomHud: $('bottomHud'), bossBar: $('bossBar'), bossName: $('bossName'), bossWeak: $('bossWeak'), bossHpText: $('bossHpText'), bossFill: $('bossFill'),
  heroEmblem: $('heroEmblem'), hpFill: $('hpFill'), hpText: $('hpText'), hpBar: $('hpFill').parentElement,
  waveLabel: $('waveLabel'), waveName: $('waveName'), foesLeft: $('foesLeft'),
  coinCount: $('coinCount'), killCount: $('killCount'), btnSound: $('btnSound'), btnPause: $('btnPause'),
  volMusic: $('volMusic'), volSfx: $('volSfx'), volMusicVal: $('volMusicVal'), volSfxVal: $('volSfxVal'),
  volMusicTitle: $('volMusicTitle'), volSfxTitle: $('volSfxTitle'), volMusicTitleVal: $('volMusicTitleVal'), volSfxTitleVal: $('volSfxTitleVal'),
  momFill: $('momFill'), momTrack: $('momFill').parentElement, momPct: $('momPct'), momTier: $('momTier'), momMult: $('momMult'), momSpeed: $('momSpeed'), momHint: $('momHint'), spinAlert: $('spinAlert'), fps: $('fps'),
  buffRow: $('buffRow'), dashChip: $('dashChip'), dashFill: $('dashFill'),
  banner: $('waveBanner'), wbSmall: $('wbSmall'), wbTitle: $('wbTitle'), wbSub: $('wbSub'),
  shopOverlay: $('shopOverlay'), shopCoins: $('shopCoins'), shopHp: $('shopHp'), shopInterest: $('shopInterest'), shopGrid: $('shopGrid'), shopNote: $('shopNote'), shopLoadout: $('shopLoadout'), shopWorldSub: $('shopWorldSub'), btnNextWave: $('btnNextWave'), btnNextLabel: $('btnNextLabel'), btnReroll: $('btnReroll'), rerollLabel: $('rerollLabel'), shopEyebrow: $('shopEyebrow'),
  chestOverlay: $('chestOverlay'), chestIcon: $('chestIcon'), chestName: $('chestName'), chestRarity: $('chestRarity'), chestDesc: $('chestDesc'), chestTag: $('chestTag'), chestEyebrow: $('chestEyebrow'), chestCompare: $('chestCompare'), btnChestYes: $('btnChestYes'), btnChestAlt: $('btnChestAlt'), chestAltLabel: $('chestAltLabel'),
  levelClearOverlay: $('levelClearOverlay'), lcLevel: $('lcLevel'), lcInterest: $('lcInterest'), lcSpeedLabel: $('lcSpeedLabel'), lcSpeedBonus: $('lcSpeedBonus'),
  detailOverlay: $('detailOverlay'), detailBody: $('detailBody'),
  rewardOverlay: $('rewardOverlay'), rewardEyebrow: $('rewardEyebrow'), rewardTitle: $('rewardTitle'), rewardCards: $('rewardCards'), rewardFoot: $('rewardFoot'),
  shopStats: $('shopStats'), shopStatsBox: $('shopStatsBox'),
  tbSpin: $('tbSpin'), tbSpinGlyph: $('tbSpinGlyph'),
  btnMoney: $('btnMoney'), btnPauseMoney: $('btnPauseMoney'),
  pauseOverlay: $('pauseOverlay'), pauseSummary: $('pauseSummary'), gameoverOverlay: $('gameoverOverlay'),
  replaceOverlay: $('replaceOverlay'), replaceCards: $('replaceCards'), replaceSub: $('replaceSub'), replaceEyebrow: $('replaceEyebrow'), replaceTitle: $('replaceTitle'), btnReplaceConfirm: $('btnReplaceConfirm'), replaceConfirmLabel: $('replaceConfirmLabel'), btnReplaceAlt: $('btnReplaceAlt'), replaceAltLabel: $('replaceAltLabel'),
  rewardSkipLabel: $('rewardSkipLabel'), chestNoLabel: $('chestNoLabel'),
  btnStew: $('btnStew'), stewLabel: $('stewLabel'),
  gameoverTip: $('gameoverTip'), gameoverStats: $('gameoverStats'),
  titleOverlay: $('titleOverlay'), resetConfirm: $('resetConfirm'),
  campOverlay: $('campOverlay'), campGrid: $('campGrid'), campEmbers: $('campEmbers'),
  scoresOverlay: $('scoresOverlay'), scoresList: $('scoresList'), scoresBest: $('scoresBest'),
  titleEmbers: $('titleEmbers'), titleBest: $('titleBest'), titleSaveInfo: $('titleSaveInfo'), btnContinue: $('btnContinue'), btnStart: $('btnStart'), btnStartLabel: $('btnStartLabel'), newGameConfirm: $('newGameConfirm'),
  gameoverBest: $('gameoverBest'), gameoverScores: $('gameoverScores'),
  victoryEyebrow: $('victoryEyebrow'), victorySub: $('victorySub'), victoryStats: $('victoryStats'), victoryUnlocks: $('victoryUnlocks'),
  guideBox: $('guideBox'), guideStep: $('guideStep'), guideText: $('guideText'), btnGuideSkip: $('btnGuideSkip'), btnGuideDone: $('btnGuideDone'),
  btnTutorial: $('btnTutorial'), tutorialPrompt: $('tutorialPrompt'),
  weaponCard: $('weaponCard'), weaponIcon: $('weaponIcon'), weaponName: $('weaponName'), weaponPerk: $('weaponPerk'),
  btnQualityTitle: $('btnQualityTitle'), btnQualityPause: $('btnQualityPause'),
};
elReady = true;
syncQualityUi();
if (DEBUG) {
  for (const id of ['fps', 'btnMoney', 'btnPauseMoney']) {
    const node = $(id);
    if (node) node.classList.remove('hidden');
  }
}

const OVERLAY_IDS = {
  title: 'titleOverlay', shop: 'shopOverlay', reward: 'rewardOverlay', levelclear: 'levelClearOverlay', paused: 'pauseOverlay', chest: 'chestOverlay', gameover: 'gameoverOverlay', victory: 'victoryOverlay',
};

// Tutorial guide text, one entry per step (index 6 = finished card).
const TUTORIAL_STEPS = [
  { text: 'Move with WASD or the arrow keys. Move a little to continue.', touch: 'Drag the left thumb pad to move. Move a little to continue.' },
  { text: 'Your weapon spins by itself. Momentum builds as it spins, and higher momentum means stronger hits. Pickups: Frenzy fills momentum, Aegis blocks one hit, Quake blasts nearby foes.', touch: 'Your weapon spins by itself. Momentum builds as it spins, and higher momentum means stronger hits. Pickups: Frenzy fills momentum, Aegis blocks one hit, Quake blasts nearby foes.' },
  { text: 'Press the L key or RIGHT-CLICK to spin the other way. Switch after spinning one way for 0.3s to make a REVERSAL: +25% weapon damage for 0.5s, and you keep 80% of your momentum. Switching right after a clang or a broken ward gives most of your momentum back. Try it now.', touch: 'Tap SWITCH SPIN to spin the other way. Switch after spinning one way for 0.3s to make a REVERSAL: +25% weapon damage for 0.5s, and you keep 80% of your momentum. Switching right after a clang or a broken ward gives most of your momentum back. Try it now.' },
  { text: 'The spinning weapon head is your weapon. Smash the Orc Grunt! Foes show a tell first: an Orc Pikeman pulls back a long spear and stabs from far away. Heavy shots cannot be parried: dash through them.', touch: 'Spin into the Orc Grunt to smash it! Foes show a tell first: an Orc Pikeman pulls back a long spear and stabs from far away. Heavy shots cannot be parried: dash through them.' },
  { text: 'Press SPACE to dash. You cannot be hit while dashing. Dash once now.', touch: 'Tap DASH to dash. You cannot be hit while dashing. Dash once now.' },
  { text: 'Last test: smash both grunts. Shieldbearers block one side: spin from the open side. Rune Golems crack when hit hard, and a shell hit cuts your momentum.', touch: 'Last test: smash both grunts. Shieldbearers block one side: spin from the open side. Rune Golems crack when hit hard, and a shell hit cuts your momentum.' },
  { text: 'Tutorial complete! Nicely spun. Press BACK TO TITLE, then enter the pit.', touch: 'Tutorial complete! Nicely spun. Press BACK TO TITLE, then enter the pit.' },
];
const ALL_OVERLAYS = [...Object.values(OVERLAY_IDS), 'campOverlay', 'scoresOverlay', 'replaceOverlay'];
// Cache overlay nodes once: updateHud runs every frame.
const OVERLAY_NODES = ALL_OVERLAYS.map((id) => [id, $(id)]);
// Which armor or item to drop when the player buys a piece with all 3 slots full.
let replaceChoice = null;

// Camp and Scores pages live on the title screen as separate pages.
let campOpen = false;
let scoresOpen = false;
let newGameConfirm = false;
let resetConfirm = false;
let tutPromptDismissed = false;

function setText(node, value) {
  if (node._text !== value) {
    node._text = value;
    node.textContent = value;
  }
}

// Only touch the DOM when a displayed value really changes: on phones every
// style write forces a fresh layout and paint of the HUD.
function setWidth(node, pct) {
  if (!node) return;
  const v = Math.round(clamp(pct, 0, 100) * 10) / 10;
  if (node._wPct === v) return;
  node._wPct = v;
  node.style.width = `${v}%`;
}
function setFlag(node, cls, on) {
  if (!node) return;
  const key = `_f_${cls}`;
  if (node[key] === on) return;
  node[key] = on;
  node.classList.toggle(cls, on);
}

// Notices always use the compact strip style: there are no full-size text popups.
function setSpinAlert(text, tone = '') {
  const key = text ? `${tone}|${text}` : '';
  if (ui.lastAlertKey === key) return;
  ui.lastAlertKey = key;
  const node = el.spinAlert;
  if (!node) return;
  if (!text) {
    node.textContent = '';
    node.className = 'spin-alert hidden';
  } else {
    node.textContent = text;
    node.className = `spin-alert ${tone || 'info'} small`;
  }
}

const TIPS = [
  'Pillars block shots and bounce your weapon. Smash them for gold. They return each level, except on boss waves.',
  'Golems have super armor: the shell breaks after enough damage. Strong hits break it in fewer swings.',
  'Rune Wardens carry a rune ward: one hit breaks it and wipes your momentum. Hit them again while they are open.',
  'Hits that only touch your arm or hand deal 1/5 damage.',
  'Shielded foes show the spin you need: gold ↻ clockwise, cyan ↺ counter-clockwise.',
  'A clang wipes your momentum. Switch spin within 0.4s to get back 80% of it.',
  'Arrows and other normal shots can be parried. Heavy shots cannot: dodge them, or take Void Breaker.',
  'Hold one spin direction for 0.3s, then switch: a REVERSAL deals +25% damage for 0.5s and keeps 80% of your momentum.',
  'Kills within 3s build a combo: +2.5% weapon damage per kill after the first, up to +20%. A body hit breaks it.',
  'Gold left in your purse earns 20% interest after every level, up to the cap.',
  'Weapon upgrade cards appear in the shop: +16% base damage per level, up to Lv 5.',
  'New weapons come from the shop.',
  'You keep your Embers when a run ends. Spend them at Camp for permanent upgrades.',
  'Your run saves at the start of each wave and in the shop. SAVE & QUIT mid-wave resumes from the start of that wave.',
  'Every world has its own foes and ends with its own boss. After the final boss you can continue the same run into Endless.',
  'Endless keeps your whole run going: same weapons, perks and gold, and the foes scale up from the end of the story.',
  'Mythic relics are the rarest tier: 10 unique relics, shown with a pink tag. Twin Wield lets you spin two weapons at once.',
  'Spell cards show the effect of the level you get. Higher levels make that spell stronger.',
  'Skip a perk pick for gold and you get about a third of the item value.',
  'A weapon hit stops the wind-up of light foes. Heavy foes and bosses finish their attacks.',
  'Reinforced foes glow steel-blue. Their attacks cannot be interrupted. They appear from World 2 on.',
  'Click or tap a chip in the pause screen, or the weapon card in play, to see its stats.',
  'Clearing a level restores 20% of your max HP; healing bonuses apply.',
  'Perks are offered once per world: beat a world for three high-rarity picks. Other levels go straight to the shop.',
  'Luck rises as you go. It improves shop rarity, power-up drops, and crit chance.',
  "Parrying a shot restores 5% momentum. Duelist's Reflex adds damage and 4% more momentum.",
  'Crit chance is capped at 85%. Crit multiplier has no cap.',
];

function renderTitleMeta() {
  const m = game.meta;
  if (el.titleEmbers) setText(el.titleEmbers, `🔥 ${m.embers} Embers`);
  if (el.titleBest) setText(el.titleBest, `Best score ${m.runs ? (m.bestScore || 0).toLocaleString() : '—'} · Furthest level ${m.runs ? furthestLevel(m) : '—'} · Runs ${m.runs || 0}`);
  // Title buttons follow the save: Continue + New Game when a run is saved.
  const save = game.saveData;
  const key = save ? `${save.wave}|${save.state}|${Math.ceil(save.hp)}|${save.savedAt}` : '';
  if (ui.lastTitleSave === key) return;
  ui.lastTitleSave = key;
  const has = !!save;
  if (el.btnContinue) el.btnContinue.classList.toggle('hidden', !has);
  if (el.btnStart) {
    el.btnStart.classList.toggle('btn-primary', !has);
    el.btnStart.classList.toggle('btn-big', !has);
    el.btnStart.classList.toggle('btn-ghost', has);
  }
  if (el.btnStartLabel) el.btnStartLabel.textContent = has ? 'NEW GAME' : 'ENTER THE PIT';
  if (el.titleSaveInfo) {
    el.titleSaveInfo.classList.toggle('hidden', !has);
    if (save) {
      const endless = !!(save.run && save.run.endless);
      const where = save.state === 'shop' ? 'In the shop'
        : save.state === 'reward' ? 'Perk reward'
        : save.state === 'chest' ? 'Chest reward'
        : save.state === 'levelclear' ? 'Level clear'
        : save.state === 'victory' ? 'Final boss beaten'
        : `Wave ${save.stage || 1}/${WAVES_PER_LEVEL}`;
      const head = endless ? `Saved run: Endless · Level ${save.level || 1}` : `Saved run: World ${worldForLevel(save.level || 1).id} · Level ${save.level || 1}`;
      const practice = DEBUG && save.run && save.run.practice ? ' · practice' : '';
      el.titleSaveInfo.textContent = `${head} · ${where} · HP ${Math.ceil(save.hp)}${practice}`;
    }
  }
}

function fmtScoreDate(ts) {
  try { return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch { return ''; }
}

/** Furthest global level reached, from the score list and best wave. */
function furthestLevel(m) {
  let f = Math.ceil((m.bestWave || 0) / WAVES_PER_LEVEL);
  for (const s of (Array.isArray(m.scores) ? m.scores : [])) if (s && (s.level || 0) > f) f = s.level;
  return f || 0;
}

/** One row of a top score list. */
function scoreRowHtml(s, rank, opts = {}) {
  const w = (WEAPONS[s.weapon] || {}).name || s.weapon || '?';
  const level = s.level || 1;
  const stage = ((Math.max(1, s.wave || 1) - 1) % WAVES_PER_LEVEL) + 1;
  const endless = s.mode === 'endless' || level > STORY_LEVELS;
  const where = endless
    ? `Level ${level} · Wave ${stage}/${WAVES_PER_LEVEL} · Endless`
    : `Level ${level} · Wave ${stage}/${WAVES_PER_LEVEL}`;
  const sub = [where, w, s.victory ? 'Victory' : '', s.date ? fmtScoreDate(s.date) : ''].filter(Boolean).join(' · ');
  const right = opts.tagYou && s.you ? '<span class="score-tag">YOU</span>' : `${s.kills || 0} kills`;
  return `<div class="score-row${rank === 1 ? ' top' : ''}${s.you ? ' you' : ''}"><span class="score-rank">#${rank}</span><span class="score-main"><b>${Number(s.score || 0).toLocaleString()}</b><i>${sub}</i></span><span class="score-kills">${right}</span></div>`;
}

function renderScores() {
  const m = game.meta;
  if (el.scoresBest) el.scoresBest.textContent = `Best score ${m.runs ? (m.bestScore || 0).toLocaleString() : '—'} · Furthest level ${m.runs ? furthestLevel(m) : '—'} · Wins ${m.wins || 0}`;
  if (!el.scoresList) return;
  const worlds = Array.isArray(m.scores) ? m.scores : [];
  // One list for every run: a run that goes on into Endless keeps its one entry.
  let html = '<div class="scores-sec-title">TOP RUNS</div>';
  html += worlds.length
    ? worlds.map((s, i) => scoreRowHtml(s, i + 1)).join('')
    : '<div class="scores-empty">No runs yet. Enter the pit to set a score.</div>';
  el.scoresList.innerHTML = html;
}

function renderCamp() {
  const m = game.meta;
  if (el.campEmbers) el.campEmbers.textContent = m.embers;
  if (!el.campGrid) return;
  syncMoneyButtons();
  const ml = (id) => game.metaLevel(id);
  let html = '';
  // Skill tree: one column per branch, nodes top to bottom. A node unlocks
  // when the node before it in the same branch is owned.
  for (const br of META_BRANCHES) {
    const nodes = META_UPGRADES.filter((u) => u.branch === br.id).sort((a, b) => a.tier - b.tier);
    html += `<div class="camp-branch" style="--branch:${br.color}"><div class="camp-branch-head"><span>${iconHtml(br.icon)}</span>${br.name}</div>`;
    for (const up of nodes) {
      const lvl = ml(up.id);
      const maxed = lvl >= up.maxLevel;
      const reqMet = metaReqOk(up.id, ml);
      const missing = !reqMet && up.req ? up.req.filter((id) => ml(id) < 1).map((id) => (META_BY_ID[id] || {}).name || id) : [];
      const cost = game.metaCostFor(up.id);
      const afford = reqMet && !maxed && m.embers >= cost;
      const pips = `<span class="pips">${Array.from({ length: up.maxLevel }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span>`;
      const label = maxed ? 'MAXED' : !reqMet ? '🔒 LOCKED' : `<span class="coin-dot">${iconHtml('🔥')}</span>${cost}`;
      const lockNote = !reqMet ? `<span class="sc-req">Needs ${missing.join(' + ')}</span>` : '';
      const effNow = up.effect ? up.effect(lvl) : up.desc;
      const effNext = up.effect ? up.effect(lvl + 1) : up.desc;
      const effectNote = lvl > 0
        ? `<p class="camp-effect">${effNow}</p><span class="camp-next">${maxed ? 'Maxed' : `Next: ${effNext}`}</span>`
        : `<p class="camp-effect">Next: ${effNext}</p>`;
      html += `<div class="shop-card camp-card${maxed ? ' maxed' : ''}${reqMet ? '' : ' locked'}">
        <div class="sc-icon">${iconHtml(up.icon)}</div>
        <div class="sc-body">
          <div class="sc-top"><h3>${up.name}</h3>${pips}</div>
          ${effectNote}${lockNote}
        </div>
        <button class="sc-buy" data-meta="${up.id}" ${afford ? '' : 'disabled'}>${label}</button>
      </div>`;
    }
    html += '</div>';
  }
  el.campGrid.innerHTML = html;
}

/** Keep the debug Infinite Money button labels in sync. */
function syncMoneyButtons() {
  const on = !!(game.settings && game.settings.infiniteMoney);
  for (const b of [el.btnMoney, el.btnPauseMoney]) {
    if (!b) continue;
    b.textContent = `Practice: free shop ${on ? 'ON' : 'OFF'} (unranked)`;
    b.classList.toggle('on', on);
  }
}

function toggleInfiniteMoney() {
  game.toggleInfiniteMoney();
  syncMoneyButtons();
  if (game.state === 'paused') renderPause();
  if (game.state === 'shop') renderShop();
}

function openCamp() {
  scoresOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  campOpen = true;
  renderCamp();
}

function closeCamp() {
  campOpen = false;
  renderTitleMeta();
}

function openScores() {
  campOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  scoresOpen = true;
  renderScores();
}

function closeScores() {
  scoresOpen = false;
  renderTitleMeta();
}

function showTutorialPrompt() {
  return !game.meta.tutorialDone && !(game.meta.runs > 0) && !tutPromptDismissed;
}

/** Hide the first-run tutorial question. markDone also stops it coming back on refresh. */
function dismissTutorialPrompt(markDone) {
  tutPromptDismissed = true;
  if (markDone && !game.meta.tutorialDone) { game.meta.tutorialDone = true; game.saveMeta(); }
}

function startTutorial() {
  audio.unlock();
  tutPromptDismissed = true;
  campOpen = false;
  scoresOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  clearTransientInput();
  ui.lastWave = -1;
  ui.guideKey = '';
  ui.lastState = null;
  game.startTutorial();
}

function endTutorial() {
  game.endTutorial();
  clearTransientInput();
  ui.lastWave = -1;
  ui.guideKey = '';
  // Hide both the guide box and its BACK TO TITLE button now, so the
  // "Tutorial complete" card never lingers on the title screen.
  if (el.guideBox) el.guideBox.classList.add('hidden');
  if (el.btnGuideDone) el.btnGuideDone.classList.add('hidden');
  renderTitleMeta();
}

function openNewGameConfirm() {
  if (!game.hasSave()) { beginRun(); return; }
  resetConfirm = false;
  newGameConfirm = true;
}

function closeNewGameConfirm() {
  newGameConfirm = false;
}

function confirmNewGame() {
  newGameConfirm = false;
  beginRun();
}

function openResetConfirm() {
  newGameConfirm = false;
  resetConfirm = true;
}

function closeResetConfirm() {
  resetConfirm = false;
}

/** Erase all progress on this device and return to a fresh title screen. */
function confirmResetProgress() {
  resetConfirm = false;
  newGameConfirm = false;
  campOpen = false;
  scoresOpen = false;
  closeDetail(true);
  clearTransientInput();
  ui.lastWave = -1;
  ui.lastTitleSave = null;
  ui.noticeStrip = null;
  ui.lastNoticeObj = null;
  tutPromptDismissed = false;
  game.resetProgress();
  renderTitleMeta();
}

/** Continue the saved run. Falls back to a new run if the save cannot load. */
function continueRun() {
  campOpen = false;
  scoresOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  clearTransientInput();
  ui.lastWave = -1;
  ui.tipIndex = Math.floor(Math.random() * TIPS.length);
  if (!game.continueRun()) { beginRun(); return; }
  ui.lastState = null; // draw the overlay that belongs to the restored state
}

function primaryAction() {
  audio.unlock();
  if (game.state === 'title') {
    if (game.hasSave()) continueRun();
    else beginRun();
  } else if (game.state === 'gameover') {
    beginRun();
  } else if (game.state === 'victory') {
    if (game.continueEndless()) { ui.lastState = null; }
  } else if (game.state === 'shop') {
    game.nextWave();
  } else if (game.state === 'paused') {
    togglePause();
  }
}

function beginRun() {
  campOpen = false;
  scoresOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  tutPromptDismissed = true;
  closeDetail(true);
  clearTransientInput();
  ui.lastWave = -1;
  ui.tipIndex = Math.floor(Math.random() * TIPS.length);
  game.startRun({});
}

function togglePause() {
  if (GAME_STATES[game.state]) {
    pauseFrom = game.state;
    game.state = 'paused';
    clearTransientInput();
    game.saveRun(); // checkpoint at the pause point
  } else if (game.state === 'paused') {
    game.state = pauseFrom || 'playing';
    clearTransientInput();
  }
}

function goTitle() {
  campOpen = false;
  scoresOpen = false;
  newGameConfirm = false;
  resetConfirm = false;
  closeDetail(true);
  clearTransientInput();
  if (ui.bannerTimeout) {
    clearTimeout(ui.bannerTimeout);
    ui.bannerTimeout = null;
  }
  el.banner.classList.add('hidden');
  ui.lastWave = -1;
  if (game.state === 'victory') game.finishVictory();
  else game.enterTitle();
  renderTitleMeta();
}

/* ------------------------------------------------------------------ */
/* Wave banner                                                         */
/* ------------------------------------------------------------------ */

function showBanner(wave) {
  const w = game.getWaveDef ? game.getWaveDef(wave) : null;
  if (!w) return;
  const lvl = game.level || w.level || 1, stg = game.stage || w.stage || 1;
  const incoming = wave > 1 && stg > 1;
  let tag;
  if (game.isEndless()) tag = `ENDLESS · LEVEL ${lvl} · WAVE ${stg}/${game.wavesPerLevel()}${w.bossWave ? ' · BOSS' : ''}`;
  else {
    const wd = worldForLevel(lvl);
    const wl = `WORLD ${wd.id} · ${wd.name.toUpperCase()} · LEVEL ${lvl}`;
    tag = w.bossWave ? `${wl} · ${wd.final ? 'FINAL BOSS' : 'WORLD BOSS'}` : `${wl} · WAVE ${stg}/${game.wavesPerLevel()}`;
  }
  el.wbSmall.textContent = (incoming ? 'NEXT WAVE INCOMING · ' : '') + tag;
  el.wbTitle.textContent = w.name || 'THE PIT';
  el.wbSub.textContent = w.sub || '';
  el.banner.classList.remove('hidden');
  el.banner.classList.remove('show');
  void el.banner.offsetWidth;
  el.banner.classList.add('show');
  if (ui.bannerTimeout) clearTimeout(ui.bannerTimeout);
  ui.bannerTimeout = setTimeout(() => {
    el.banner.classList.add('hidden');
    ui.bannerTimeout = null;
  }, 2000);
}

function hideBanner() {
  if (ui.bannerTimeout) {
    clearTimeout(ui.bannerTimeout);
    ui.bannerTimeout = null;
  }
  el.banner.classList.add('hidden');
}

/* ------------------------------------------------------------------ */
/* Overlays: shop, boons, end screens                                  */
/* ------------------------------------------------------------------ */

// Shop shelves: every visit has these three sections, in this order.
const SHOP_SECTIONS = [
  { id: 'perks', icon: '🌟', title: 'PERKS' },
  { id: 'gear', icon: '🛡️', title: 'ARMOR & ITEMS' },
  { id: 'special', icon: '⚔️', title: 'WEAPONS & SPELLS' },
];
// One icon for every card type, so the kind of offer is clear at a glance.
const SHOP_KIND_ICON = { PERK: '🌟', ARMOR: '🛡️', ITEM: '🎒', SPELL: '🔮', WEAPON: '⚔️', 'ARMOR UPGRADE': '🛡️', 'ITEM UPGRADE': '🎒', 'WEAPON UPGRADE': '⚒️', MYTHIC: '💠' };
const SLOT_LABEL = { chest: 'Chest', head: 'Head', gloves: 'Gloves' };

/** The armor piece in one slot (or null). One owner for the slot lookup. */
function armorInSlot(g, slot) {
  return (g.run.armor || []).find((x) => (GEAR_BY_ID[x] || {}).slot === slot) || null;
}

/** Loadout strip (5 compact rows): shared by shop and pause. */
function buildLoadoutHtml(g, opts = {}) {
  const r = g.run;
  const gearChip = (kind, id, slotLetter = '') => {
    const def = GEAR_BY_ID[id] || (kind === 'armor' ? ARMOR : ITEMS).find((a) => a.id === id);
    if (!def) return '';
    const gi = g.gearInfo ? g.gearInfo(id) : { r: 'common', lvl: 1 };
    const rr = RARITY_BY_ID[gi.r] || RARITY_BY_ID.common;
    const tip = `${rr.name} · Lv ${gi.lvl} — ${gearDesc(def, gi.r, gi.lvl)}`;
    const slot = slotLetter ? `<i class="lo-slot">${slotLetter}</i>` : '';
    return `<button type="button" class="lo-chip g-${rr.id}" data-detail="gear:${id}" title="${tip}">${slot}${iconHtml(def.icon)}${def.name}${gi.lvl > 1 ? ` <b>Lv${gi.lvl}</b>` : ''}${rr.id !== 'common' ? ' ✦' : ''}</button>`;
  };
  const empty = (letter = '') => `<span class="lo-chip empty">${letter ? `<i class="lo-slot">${letter}</i>` : ''}empty</span>`;
  const armorChips = [['chest', 'C'], ['head', 'H'], ['gloves', 'G']].map(([slot, letter]) => {
    const id = armorInSlot(g, slot);
    return id ? gearChip('armor', id, letter) : empty(letter);
  }).join('');
  const itemSlots = g.itemSlots ? g.itemSlots() : BASE_ITEM_SLOTS;
  const itemChips = Array.from({ length: itemSlots }, (_, i) => (r.items[i] ? gearChip('item', r.items[i], String(i + 1)) : empty(String(i + 1)))).join('');
  const perkChips = Object.entries(r.perks || {}).map(([id, n]) => {
    const per = PERK_BY_ID[id];
    return per ? `<button type="button" class="lo-chip perk" data-detail="perk:${id}" title="${scaledDesc(per.desc, 1)}">${iconHtml(per.icon)}${per.name} <b>×${n}</b></button>` : '';
  }).join('') || empty();
  const spells = Object.entries(r.spells || {}).map(([id, lv]) => {
    const sp = SPELLS.find((x) => x.id === id);
    return sp ? `<button type="button" class="lo-chip spell" data-detail="spell:${id}" title="Lv ${lv}: ${spellEffectText(id, lv)}">${iconHtml(sp.icon)}${sp.name} <b>Lv${lv}</b></button>` : '';
  }).join('') || empty();
  const w = WEAPONS[g.weapon.type];
  const wlvl = r.weaponLevel || 1;
  const wr = RARITY_BY_ID[r.weaponRarity || 'common'] || RARITY_BY_ID.common;
  const w2 = r.weapon2 ? WEAPONS[r.weapon2] : null;
  const w2r = RARITY_BY_ID[r.weapon2Rarity || 'common'] || RARITY_BY_ID.common;
  const offChip = w2
    ? `<span class="lo-plus">+</span><button type="button" class="lo-chip weapon g-${w2r.id}" data-detail="weapon2:${w2.id}" title="Off-hand weapon (Twin Wield). Tap for stats."><i class="lo-slot">L</i>${iconHtml(w2.icon)}${w2.name} Lv${r.weapon2Level || 1}${w2r.id !== 'common' ? ' ✦' : ''}</button>`
    : '';
  const weaponChip = w
    ? `<button type="button" class="lo-chip weapon g-${wr.id}" data-detail="weapon:${w.id}" title="Click or tap for weapon stats">${iconHtml(w.icon)}${w.name} Lv${wlvl}${wr.id !== 'common' ? ' ✦' : ''}</button>${offChip}`
    : empty();
  const label = (text) => `<span class="lo-label">${text}</span>`;
  return `<div class="${opts.wrapClass || ''}">
      <div class="lo-row">${label('WEAPON')}${weaponChip}</div>
      <div class="lo-row">${label('ARMOR')}${armorChips}</div>
      <div class="lo-row">${label(`ITEMS ${r.items.length}/${itemSlots}`)}${itemChips}</div>
      <div class="lo-row">${label('SPELLS')}${spells}</div>
      <div class="lo-row">${label('PERKS')}${perkChips}</div>
      <div class="lo-hint">Click or tap a chip to see its stats</div>
    </div>`;
}

function renderShop() {
  const g = game;
  const inf = !!(g.settings && g.settings.infiniteMoney);
  el.shopCoins.textContent = inf ? '∞' : Math.floor(g.run.coins);
  el.shopHp.textContent = `HP ${Math.max(0, Math.round(g.player.hp))} / ${Math.round(g.stats.maxHp)}`;
  el.shopOverlay.classList.toggle('infinite-money', inf);
  const shopLvl = g.level || 1;
  if (el.shopEyebrow) el.shopEyebrow.textContent = g.isEndless()
    ? `ENDLESS · LEVEL ${shopLvl} · SHOP`
    : `WORLD ${worldForLevel(shopLvl).id} · ${worldForLevel(shopLvl).name.toUpperCase()} · LEVEL ${shopLvl} · SHOP`;
  // A new world starts at the next level: show its short lines under the heading.
  const nextLvl = shopLvl + 1;
  const newWorld = !g.isEndless() && nextLvl <= STORY_LEVELS && levelInWorld(nextLvl) === 1;
  if (el.shopWorldSub) {
    el.shopWorldSub.textContent = newWorld ? worldForLevel(nextLvl).sub : '';
    el.shopWorldSub.classList.toggle('hidden', !newWorld);
  }

  const offers = g.shopOffers || [];
  const perksOwned = g.run.perks || {};
  const itemSlotsNow = g.itemSlots ? g.itemSlots() : BASE_ITEM_SLOTS;
  const cardHtml = (o) => {
    const sold = !!o.sold;
    const afford = !sold && (inf || g.run.coins >= o.cost);
    const btnLabel = sold ? 'SOLD' : `<span class="coin-dot">${iconHtml('🪙')}</span>${o.cost}`;
    const owned = o.kind === 'perk' ? (perksOwned[o.id] || 0) : 0;
    const ownedNote = o.kind === 'perk'
      ? (o.mythic
        ? `<span class="sc-owned">${owned > 0 ? 'OWNED' : 'MYTHIC · ONLY ONE'}</span>`
        : `<span class="sc-owned">${owned > 0 ? `OWNED ×${owned} → ×${owned + 1}` : 'NEW'}</span>`)
      : '';
    // Rarity shows the name only. All numbers are already worked into the description.
    const rar = o.rarity ? RARITY_BY_ID[o.rarity] : null;
    const showRar = !!rar && o.kind !== 'spell';
    const rarPill = showRar ? `<span class="sc-rarity r-${rar.id}">✦ ${rar.name}</span>` : '';
    const wlvlNow = o.weaponLevel || 1;
    const spellLvl = (o.kind === 'spell' && o.id) ? ((g.run.spells && g.run.spells[o.id]) || 0) : 0;
    const lvlNote = o.kind === 'spell'
      ? `<span class="sc-owned lvl-note">${spellLvl > 0 ? `OWNED · Lv ${spellLvl} → Lv ${spellLvl + 1}` : 'NEW SPELL · Lv 1'}</span>`
      : o.upgrade && (o.kind === 'armor' || o.kind === 'item')
      ? `<span class="sc-owned lvl-note">OWNED · Lv ${o.level || 1} → Lv ${Math.min(GEAR_MAX_LEVEL, (o.level || 1) + 1)}</span>`
      : o.upgrade && o.kind === 'weapon'
        ? `<span class="sc-owned lvl-note">${o.hand === 'off' ? 'OFF-HAND' : 'MAIN HAND'} · Lv ${wlvlNow} → Lv ${Math.min(WEAPON_MAX_LEVEL, wlvlNow + 1)}</span>`
        : !o.upgrade && o.kind === 'weapon' && (o.startLevel || 1) > 1
          ? `<span class="sc-owned lvl-note">STARTS AT Lv ${o.startLevel}</span>` : '';
    let replaceNote = '';
    if (o.kind === 'armor' && !o.upgrade) {
      const slotName = SLOT_LABEL[o.slot || 'chest'] || 'Chest';
      const curId = armorInSlot(g, o.slot || 'chest');
      const curDef = curId ? GEAR_BY_ID[curId] : null;
      replaceNote = `<span class="sc-replace">${curDef ? `Replaces ${curDef.name}` : `${slotName} slot free`}</span>`;
    } else if (o.kind === 'item' && !o.upgrade) {
      const list = g.run.items;
      const full = list.length >= itemSlotsNow;
      replaceNote = `<span class="sc-replace">${full ? `Item slots full (${itemSlotsNow}/${itemSlotsNow}): you pick one to drop` : `Item slot free (${list.length + 1}/${itemSlotsNow})`}</span>`;
    } else if (o.kind === 'weapon' && !o.upgrade) {
      const twin = g.hasTwinWield && g.hasTwinWield();
      if (twin && !g.run.weapon2) replaceNote = '<span class="sc-replace">Twin Wield: goes to your free off-hand slot</span>';
      else if (twin) replaceNote = '<span class="sc-replace">Twin Wield: tap to choose main or off-hand</span>';
    }
    const tag = o.tag || o.kind.toUpperCase();
    const tagIcon = o.mythic ? SHOP_KIND_ICON.MYTHIC : (SHOP_KIND_ICON[tag.toUpperCase()] || SHOP_KIND_ICON[o.kind.toUpperCase()] || '•');
    const tagCls = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const cls = `shop-card kind-${o.kind}${sold ? ' maxed' : ''}${showRar ? ` has-rar r-${rar.id}` : ''}${o.upgrade ? ' is-upgrade' : ''}`;
    return `<div class="${cls}">
      <div class="sc-tag t-${tagCls}"><span class="tag-ico">${iconHtml(tagIcon)}</span>${tag}${rarPill}</div>
      <div class="sc-icon">${iconHtml(o.icon)}</div>
      <div class="sc-body">
        <div class="sc-top"><h3>${o.name}</h3></div>
        <p>${o.desc}</p>${ownedNote}${lvlNote}${replaceNote}
      </div>
      <button class="sc-buy" data-uid="${o.uid}" ${afford ? '' : 'disabled'}>${btnLabel}</button>
    </div>`;
  };
  const sectionOf = (o) => o.section || ((o.kind === 'armor' || o.kind === 'item') ? 'gear' : (o.kind === 'weapon' || o.kind === 'spell') ? 'special' : 'perks');
  const sectionsHtml = SHOP_SECTIONS.map((sec) => {
    const list = offers.filter((o) => sectionOf(o) === sec.id);
    if (!list.length) return '';
    return `<div class="shop-section sec-${sec.id}">
      <div class="shop-sec-head"><span class="sec-ico">${iconHtml(sec.icon)}</span><span class="sec-title">${sec.title}</span></div>
      <div class="shop-grid">${list.map(cardHtml).join('')}</div>
    </div>`;
  }).join('');
  el.shopGrid.innerHTML = sectionsHtml || '<div class="shop-empty">The shop is sold out. Move on!</div>';

  // Loadout strip: weapon, armor slots (chest, head, gloves), item slots, perks, magic.
  if (el.shopLoadout) el.shopLoadout.innerHTML = buildLoadoutHtml(g);

  // Your stats are visible in the shop too. The sidebar columns are narrow,
  // so longer rows take the full sidebar width.
  if (el.shopStats) el.shopStats.innerHTML = buildStatsHtml(g, { wideAt: 24 });

  const nextDef = g.getWaveDef ? g.getWaveDef(g.wave + 1) : null;
  if (g.isEndless()) el.btnNextLabel.textContent = `NEXT LEVEL ${(g.level || 1) + 1}`;
  else if (nextDef && nextDef.finalBoss) el.btnNextLabel.textContent = 'FACE THE FINAL BOSS';
  else if (nextDef && nextDef.bossWave) el.btnNextLabel.textContent = 'FACE THE BOSS';
  else el.btnNextLabel.textContent = nextDef ? `NEXT LEVEL ${nextDef.level || ''}`.replace('  ', ' ') : 'NEXT LEVEL';

  // Interest and reroll controls (Balatro-style shop).
  if (el.shopInterest) {
    const cap = Math.max(0, Math.round(g.stats.interestCap ?? INTEREST_CAP));
    el.shopInterest.textContent = `Interest +${g.lastInterest || 0} · cap ${cap}`;
    el.shopInterest.title = 'After every level: 20% of your gold (1 gold per 5 held), up to the cap. Unspent gold earns more.';
  }
  const freeRerolls = g.shopFreeRerolls || 0;
  const rcost = g.rerollCost ? g.rerollCost() : 0;
  if (el.rerollLabel) el.rerollLabel.innerHTML = freeRerolls > 0 ? `REROLL FREE ×${freeRerolls}` : `REROLL ${iconHtml('🪙')}${rcost}`;
  if (el.btnReroll) el.btnReroll.disabled = !(freeRerolls > 0 || inf || g.run.coins >= rcost);
  if (el.btnStew) {
    const cost = g.stewCost ? g.stewCost() : 0;
    const fullHp = g.player.hp >= g.stats.maxHp - 0.5;
    if (el.stewLabel) el.stewLabel.innerHTML = fullHp ? 'STEW · HP FULL' : `STEW ${iconHtml('🪙')}${cost} · +${Math.round(40 * g.stats.healMult)} HP`;
    el.btnStew.disabled = fullHp || !(inf || g.run.coins >= cost);
  }

  const noteParts = [`Level ${g.level || 1} cleared`];
  if ((g.lastSpeedBonus || 0) > 0) noteParts.push(`Speed bonus +${g.lastSpeedBonus} gold`);
  if (g.shopMsg) noteParts.push(g.shopMsg);
  el.shopNote.textContent = `${noteParts.join(' · ')}.`;
}

// Ask which item to drop when every item slot is full (shop item or chest item).
function openDropPicker(kind, uid, fromChest = false) {
  const g = game;
  const list = kind === 'armor' ? g.run.armor : g.run.items;
  const slots = g.itemSlots ? g.itemSlots() : BASE_ITEM_SLOTS;
  const offer = fromChest ? g.chestOffer : (g.shopOffers || []).find((o) => o.uid === uid);
  if (!offer || list.length < slots) return;
  replaceChoice = { mode: 'pick', uid, kind, fromChest };
  // The new item is shown first (with its stats), then every item you own
  // (with stats): pick the one to drop.
  const offerDef = GEAR_BY_ID[offer.id];
  const newCard = offerDef ? gearRepCard(offerDef, { r: offer.rarity || 'common', lvl: 1 }, 'NEW ITEM', 'rep-new') : '';
  const cards = list.map((id, i) => {
    const def = GEAR_BY_ID[id];
    if (!def) return '';
    const gi = g.gearInfo ? g.gearInfo(id) : { r: 'common', lvl: 1 };
    return gearRepCard(def, gi, 'DROP THIS', 'rep-pick', i);
  }).join('');
  if (el.replaceSub) el.replaceSub.textContent = `Item slots full (${list.length}/${slots}). Choose one to drop for ${offer.name}${fromChest ? '' : ` · ${offer.cost} gold`}.`;
  if (el.replaceEyebrow) el.replaceEyebrow.textContent = fromChest ? 'CHEST · ITEM SLOTS FULL' : 'SLOTS FULL';
  if (el.replaceTitle) el.replaceTitle.textContent = 'DROP WHICH ITEM?';
  if (el.btnReplaceConfirm) el.btnReplaceConfirm.classList.add('hidden');
  if (el.btnReplaceAlt) el.btnReplaceAlt.classList.add('hidden');
  if (el.replaceCards) el.replaceCards.innerHTML = newCard + cards;
  if (el.replaceOverlay) el.replaceOverlay.classList.remove('hidden');
}

/** One gear piece shown as a card in the replace dialogs. */
function gearRepCard(def, gi, note, cls, index = -1) {
  const rr = RARITY_BY_ID[gi.r] || RARITY_BY_ID.common;
  const button = index >= 0;
  const tag = button ? 'button' : 'div';
  return `<${tag} class="rep-card ${cls} g-${rr.id}"${button ? ` data-index="${index}" type="button"` : ''}>
      <span class="rep-ico">${iconHtml(def.icon)}</span>
      <span class="rep-name">${def.name}${gi.lvl > 1 ? ` <b>Lv${gi.lvl}</b>` : ''}</span>
      <span class="rep-rar r-${rr.id}">✦ ${rr.name}</span>
      <span class="rep-desc">${gearDesc(def, gi.r, gi.lvl)}</span>
      <span class="rep-drop">${note}</span>
    </${tag}>`;
}

/** Ask before a new armor piece replaces the piece in its slot. Shows both. */
function openArmorReplace(uid) {
  const g = game;
  const offer = (g.shopOffers || []).find((o) => o.uid === uid);
  if (!offer || offer.kind !== 'armor' || offer.upgrade) return;
  const slot = offer.slot || 'chest';
  const curId = armorInSlot(g, slot);
  const curDef = curId ? GEAR_BY_ID[curId] : null;
  const offerDef = GEAR_BY_ID[offer.id];
  if (!curDef || !offerDef) return;
  replaceChoice = { mode: 'armor', uid, kind: 'armor' };
  const slotName = SLOT_LABEL[slot] || 'Chest';
  const curGi = g.gearInfo ? { ...g.gearInfo(curId) } : { r: 'common', lvl: 1 };
  const offerGi = { r: offer.rarity || 'common', lvl: 1 };
  if (el.replaceEyebrow) el.replaceEyebrow.textContent = `${slotName.toUpperCase()} ARMOR SLOT`;
  if (el.replaceTitle) el.replaceTitle.textContent = 'REPLACE ARMOR?';
  if (el.replaceSub) el.replaceSub.textContent = `Equip this armor? Your current ${slotName.toLowerCase()} piece is replaced.`;
  if (el.replaceConfirmLabel) el.replaceConfirmLabel.textContent = `REPLACE · 🪙${offer.cost}`;
  if (el.btnReplaceConfirm) el.btnReplaceConfirm.classList.remove('hidden');
  if (el.btnReplaceAlt) el.btnReplaceAlt.classList.add('hidden');
  if (el.replaceCards) el.replaceCards.innerHTML = gearRepCard(curDef, curGi, 'REPLACED', 'rep-old') + gearRepCard(offerDef, offerGi, 'NEW ARMOR', 'rep-new');
  if (el.replaceOverlay) el.replaceOverlay.classList.remove('hidden');
}

/** One weapon shown as a card in the replace dialogs. */
function weaponRepCard(W, rarityId, lvl, note, cls) {
  const rr = RARITY_BY_ID[rarityId] || RARITY_BY_ID.common;
  return `<div class="rep-card ${cls} g-${rr.id}">
      <span class="rep-ico">${iconHtml(W.icon)}</span>
      <span class="rep-name">${W.name}${lvl > 1 ? ` <b>Lv${lvl}</b>` : ''}</span>
      <span class="rep-rar r-${rr.id}">✦ ${rr.name}</span>
      <span class="rep-desc">${weaponCompareDesc(W, rarityId, lvl)}</span>
      <span class="rep-drop">${note}</span>
    </div>`;
}

/** Ask before a new weapon replaces the one you carry. Shows both.
 *  With Twin Wield, the player also picks the hand here. */
function openWeaponReplace(uid) {
  const g = game;
  const offer = (g.shopOffers || []).find((o) => o.uid === uid);
  if (!offer || offer.kind !== 'weapon' || offer.upgrade) return;
  const curDef = WEAPONS[g.run.weapon];
  const newDef = WEAPONS[offer.id];
  if (!curDef || !newDef) return;
  replaceChoice = { mode: 'weapon', uid, kind: 'weapon' };
  const curRar = g.run.weaponRarity || 'common';
  const curLvl = g.run.weaponLevel || 1;
  const newRar = offer.rarity || 'common';
  const startLvl = offer.startLevel || 1;
  const twin = g.hasTwinWield && g.hasTwinWield();
  const offDef = twin && g.run.weapon2 ? WEAPONS[g.run.weapon2] : null;
  if (el.btnReplaceConfirm) el.btnReplaceConfirm.classList.remove('hidden');
  if (el.btnReplaceAlt) el.btnReplaceAlt.classList.add('hidden');
  if (twin && offDef) {
    const offRar = g.run.weapon2Rarity || 'common';
    const offLvl = g.run.weapon2Level || 1;
    if (el.replaceEyebrow) el.replaceEyebrow.textContent = 'WEAPON · TWIN WIELD';
    if (el.replaceTitle) el.replaceTitle.textContent = 'WHICH HAND?';
    if (el.replaceSub) el.replaceSub.textContent = `Equip Main replaces ${curDef.name}. Equip Off-Hand replaces ${offDef.name}.`;
    if (el.replaceConfirmLabel) el.replaceConfirmLabel.textContent = `MAIN HAND · 🪙${offer.cost}`;
    if (el.replaceAltLabel) el.replaceAltLabel.textContent = `OFF-HAND · 🪙${offer.cost}`;
    if (el.btnReplaceAlt) el.btnReplaceAlt.classList.remove('hidden');
    if (el.replaceCards) el.replaceCards.innerHTML = weaponRepCard(curDef, curRar, curLvl, 'CURRENT MAIN HAND', 'rep-old') + weaponRepCard(offDef, offRar, offLvl, 'CURRENT OFF-HAND', 'rep-old') + weaponRepCard(newDef, newRar, startLvl, 'NEW WEAPON', 'rep-new');
  } else if (twin) {
    if (el.replaceEyebrow) el.replaceEyebrow.textContent = 'WEAPON · TWIN WIELD';
    if (el.replaceTitle) el.replaceTitle.textContent = 'EQUIP OFF-HAND?';
    if (el.replaceSub) el.replaceSub.textContent = 'Twin Wield: this weapon goes into your free off-hand slot.';
    if (el.replaceConfirmLabel) el.replaceConfirmLabel.textContent = `EQUIP OFF-HAND · 🪙${offer.cost}`;
    if (el.replaceCards) el.replaceCards.innerHTML = weaponRepCard(curDef, curRar, curLvl, 'MAIN HAND', 'rep-old') + weaponRepCard(newDef, newRar, startLvl, 'OFF-HAND · NEW WEAPON', 'rep-new');
  } else {
    if (el.replaceEyebrow) el.replaceEyebrow.textContent = 'WEAPON';
    if (el.replaceTitle) el.replaceTitle.textContent = 'REPLACE WEAPON?';
    if (el.replaceSub) el.replaceSub.textContent = 'Equipping this weapon replaces your current one. Its level and rarity do not carry over.';
    if (el.replaceConfirmLabel) el.replaceConfirmLabel.textContent = `EQUIP · 🪙${offer.cost}`;
    if (el.replaceCards) el.replaceCards.innerHTML = weaponRepCard(curDef, curRar, curLvl, 'REPLACED', 'rep-old') + weaponRepCard(newDef, newRar, startLvl, 'NEW WEAPON', 'rep-new');
  }
  if (el.replaceOverlay) el.replaceOverlay.classList.remove('hidden');
}

function closeReplacePicker() {
  replaceChoice = null;
  if (el.replaceOverlay) el.replaceOverlay.classList.add('hidden');
  if (el.btnReplaceAlt) el.btnReplaceAlt.classList.add('hidden');
}

function renderChest() {
  const g = game;
  const o = g.chestOffer;
  if (!o || !el.chestOverlay) return;
  const rar = RARITY_BY_ID[o.rarity] || RARITY_BY_ID.common;
  const ctx = g.chestContext || 'wave';
  const stg = g.stage || 1;
  if (el.chestEyebrow) el.chestEyebrow.textContent = ctx === 'field'
    ? 'CHEST PICKED UP · MID-WAVE'
    : ctx === 'level' ? `${g.isEndless() ? 'ENDLESS · ' : ''}LEVEL ${g.level || 1} CLEAR · CHEST COLLECTED`
      : g.isEndless() ? `ENDLESS · LEVEL ${g.level || 1} · WAVE ${stg}/${g.wavesPerLevel()} CLEAR · CHEST COLLECTED` : `WAVE ${stg}/${g.wavesPerLevel()} CLEAR · CHEST COLLECTED`;
  if (el.chestNoLabel) el.chestNoLabel.textContent = `TAKE ${g.chestSkipGold ? g.chestSkipGold() : 0} GOLD`;
  if (el.chestIcon) el.chestIcon.innerHTML = iconHtml(o.icon || '🎁');
  if (el.chestName) el.chestName.textContent = o.name;
  if (el.chestRarity) {
    el.chestRarity.textContent = rar.name;
    el.chestRarity.className = `chest-rarity r-${rar.id}`;
  }
  // What this chest changes: when something is replaced, show the old piece and
  // the new piece side by side, each with its full stats, before accepting.
  let desc = o.desc;
  let compare = '';
  let yes = 'ACCEPT';
  if (el.btnChestAlt) el.btnChestAlt.classList.add('hidden');
  if (o.kind === 'armor' && !o.upgrade) {
    const slotName = SLOT_LABEL[o.slot || 'chest'] || 'Chest';
    const curId = armorInSlot(g, o.slot || 'chest');
    const curDef = curId ? GEAR_BY_ID[curId] : null;
    const offerDef = GEAR_BY_ID[o.id];
    if (curDef && offerDef) {
      const curGi = g.gearInfo ? { ...g.gearInfo(curId) } : { r: 'common', lvl: 1 };
      desc = `Replaces your ${curDef.name}.`;
      compare = gearRepCard(curDef, curGi, 'REPLACED', 'rep-old') + gearRepCard(offerDef, { r: o.rarity || 'common', lvl: 1 }, 'NEW ARMOR', 'rep-new');
      yes = 'REPLACE';
    } else {
      // Free slot: keep the new armor's full stats in the text.
      desc = `The ${slotName.toLowerCase()} slot is free. ${o.desc}`;
    }
  } else if (o.kind === 'item' && !o.upgrade) {
    const list = g.run.items;
    const slots = g.itemSlots ? g.itemSlots() : BASE_ITEM_SLOTS;
    if (list.length >= slots) { desc = `Item slots full: choose one item to drop for ${o.name}. ${o.desc}`; yes = 'CHOOSE DROP'; }
  } else if (o.kind === 'weapon') {
    const curW = WEAPONS[g.run.weapon];
    const newLvl = o.startLevel || 1;
    if (o.upgrade) {
      desc = o.desc;
    } else {
      const newDef = WEAPONS[o.id];
      if (curW && newDef) {
        const curRar = g.run.weaponRarity || 'common';
        const curLvl = g.run.weaponLevel || 1;
        const twin = g.hasTwinWield && g.hasTwinWield();
        if (twin && !g.run.weapon2) {
          desc = `Twin Wield: ${newDef.name} goes into your free off-hand.`;
          compare = weaponRepCard(curW, curRar, curLvl, 'MAIN HAND', 'rep-old') + weaponRepCard(newDef, o.rarity || 'common', newLvl, 'OFF-HAND · NEW WEAPON', 'rep-new');
          yes = 'EQUIP OFF-HAND';
        } else if (twin && g.run.weapon2 && WEAPONS[g.run.weapon2]) {
          const offDef = WEAPONS[g.run.weapon2];
          const offRar = g.run.weapon2Rarity || 'common';
          const offLvl = g.run.weapon2Level || 1;
          desc = `Twin Wield: choose a hand for ${newDef.name}. Equip Main replaces ${curW.name}; Equip Off-Hand replaces ${offDef.name}.`;
          compare = weaponRepCard(curW, curRar, curLvl, 'CURRENT MAIN HAND', 'rep-old') + weaponRepCard(offDef, offRar, offLvl, 'CURRENT OFF-HAND', 'rep-old') + weaponRepCard(newDef, o.rarity || 'common', newLvl, 'NEW WEAPON', 'rep-new');
          yes = 'EQUIP MAIN';
          if (el.chestAltLabel) el.chestAltLabel.textContent = 'EQUIP OFF-HAND';
          if (el.btnChestAlt) el.btnChestAlt.classList.remove('hidden');
        } else {
          desc = `Replaces your ${curW.name}.`;
          compare = weaponRepCard(curW, curRar, curLvl, 'REPLACED', 'rep-old') + weaponRepCard(newDef, o.rarity || 'common', newLvl, 'NEW WEAPON', 'rep-new');
          yes = 'EQUIP';
        }
      }
    }
  } else if (o.kind === 'spell') {
    desc = o.desc;
  } else if (o.kind === 'perk') {
    const owned = (g.run.perks && g.run.perks[o.id]) || 0;
    desc = `${o.desc}${!o.mythic && owned > 0 ? ` Owned ×${owned} → ×${owned + 1}.` : ''}`;
  }
  if (el.chestDesc) el.chestDesc.textContent = desc;
  if (el.chestCompare) {
    el.chestCompare.innerHTML = compare;
    el.chestCompare.classList.toggle('hidden', !compare);
  }
  const yesLbl = el.btnChestYes && el.btnChestYes.querySelector('span');
  if (yesLbl) yesLbl.textContent = yes;
  if (el.chestTag) {
    let tag;
    if (o.upgrade) tag = o.kind === 'weapon' ? 'WEAPON UPGRADE' : o.kind === 'armor' ? 'ARMOR UPGRADE' : o.kind === 'item' ? 'ITEM UPGRADE' : o.kind.toUpperCase();
    else if (o.kind === 'spell') tag = ((g.run.spells && g.run.spells[o.id]) || 0) > 0 ? 'SPELL UPGRADE' : 'SPELL';
    else tag = o.kind === 'perk' ? 'PERK' : o.kind === 'armor' ? 'ARMOR' : o.kind === 'item' ? 'ITEM' : 'WEAPON';
    el.chestTag.textContent = o.mythic ? (o.kind === 'perk' ? 'MYTHIC · PERK' : `MYTHIC · ${tag}`) : tag;
  }
  el.chestOverlay.style.setProperty('--rc', rar.color);
}

function acceptChest(hand = 'main') {
  audio.unlock();
  if (game.state !== 'chest' || !game.chestOffer) return;
  const o = game.chestOffer;
  // Full item slots: the player picks which item to drop first.
  if (o.kind === 'item' && !o.upgrade) {
    const list = game.run.items;
    const slots = game.itemSlots ? game.itemSlots() : BASE_ITEM_SLOTS;
    if (list.length >= slots) { openDropPicker('item', null, true); return; }
  }
  game.acceptChest(-1, hand);
}

function denyChest() {
  audio.unlock();
  if (game.state === 'chest') game.denyChest();
}

// Pause screen: everything the hero carries plus every stat.
function renderPause() {
  if (!el.pauseSummary) return;
  el.pauseSummary.innerHTML = buildLoadoutHtml(game, { wrapClass: 'pause-kit' }) + buildStatsHtml(game, { wideAt: 40 });
  syncMoneyButtons();
}

/** Shared stats blocks for the Pause screen and the Shop.
 *  wideAt: rows whose label + value reach this many characters span the full
 *  stats width, so they never get cut off in a two-column grid. */
function buildStatsHtml(g, opts = {}) {
  const wideAt = opts.wideAt ?? 26;
  const s = g.stats, r = g.run;
  const w = WEAPONS[g.weapon.type];
  const itemSlots = g.itemSlots ? g.itemSlots() : BASE_ITEM_SLOTS;
  const wlvl = r.weaponLevel || 1;
  const wr = RARITY_BY_ID[r.weaponRarity || 'common'] || RARITY_BY_ID.common;
  const wdmgBase = w && g.weaponBaseDamage ? g.weaponBaseDamage() : 0;
  const hitMax = wdmgBase * (s.damageMult ?? 1) * (g.weapon && g.weapon.fullSpinMult ? g.weapon.fullSpinMult(s) : 2); // full spin and max speed, before crit and reversal
  const critC = w ? (g.critChanceFor ? g.critChanceFor(w) : Math.min(0.85, (w.critChance || 0.05) + (s.critChance || 0))) : 0;
  const critM = w ? (w.critMult || 1.75) + (s.critMult || 0) : 1;
  const vsGolem = hitMax * (s.golemMult ?? 1) * ((w && w.bonusVs && w.bonusVs.golem) || 1);
  const vsPillar = hitMax * (s.pillarMult ?? 1) * ((w && w.bonusVs && w.bonusVs.pillar) || 1);
  // Weapon block: the numbers that change each swing, in reading order.
  const weaponRows = w ? [
    ['Full-spin hit', `${fmtNum(hitMax)}`],
    ['Weapon damage', `×${fmtNum(s.damageMult ?? 1)}`],
    ['Crit chance / multiplier', `${fmtNum(critC * 100)}% / ×${fmtNum(critM)}`],
    ['vs Golems / Pillars', `${fmtNum(vsGolem)} / ${fmtNum(vsPillar)}`],
    ['Reversal', `+${Math.round((s.reversalBonus ?? 0) * 100)}% · keep ${Math.round((s.reversalKeep ?? 0.8) * 100)}%`],
    ['Reach', `${fmtNum(ARM_LEN + w.baseLength + (w.headRadius || 0) * (s.headSizeMult ?? 1))} · weapon head ×${fmtNum(s.headSizeMult ?? 1)}`],
    ['Max swing speed', `${fmtNum(w.maxOmega * (s.maxOmegaMult ?? 1))}`],
    ['Spin-up to full', `${fmtNum((w.spinUp || 3) / (s.spinRateMult ?? 1))}s`],
  ] : [];
  if (w && ((s.hiltDamage || 0) > 0 || s.hiltFragile)) {
    const chainParts = [];
    if ((s.hiltDamage || 0) > 0) chainParts.push(`${Math.round(s.hiltDamage * 100)}% weapon damage`);
    if (s.hiltFragile) chainParts.push('cuts momentum by 20%');
    weaponRows.push(['Chain hits', chainParts.join(' · ')]);
  }
  // Twin Wield off-hand: its own weapon, rarity and level, same damage bonuses.
  const w2def = r.weapon2 ? WEAPONS[r.weapon2] : null;
  if (w2def) {
    const w2lvl = r.weapon2Level || 1;
    const w2rar = RARITY_BY_ID[r.weapon2Rarity || 'common'] || RARITY_BY_ID.common;
    const w2base = weaponBaseFor(w2def, w2rar.id, w2lvl);
    const w2hit = w2base * (s.damageMult ?? 1) * (g.weapon && g.weapon.fullSpinMult ? g.weapon.fullSpinMult(s) : 2);
    weaponRows.push(['Off-hand', `${w2def.name} · ${w2rar.name} Lv ${w2lvl} · base ${fmtNum(w2base)} · full-spin ${fmtNum(w2hit)}`]);
  }
  // Character block: core rows always show (no ×1 / none noise).
  // Optional rows appear only when a perk, armor or item gives them.
  const armorVal = (s.armor || 0) > 0
    ? `${fmtNum(s.armor)} · ${Math.round(Math.min(0.6, s.armor / (s.armor + 14)) * 100)}% less damage`
    : '0';
  const rows = [
    ['Level', `${g.level || 1}`],
    ['Max HP', `${Math.round(s.maxHp)}`],
    ['Armor', armorVal],
    ['Move Speed', `×${fmtNum(s.moveMult ?? 1)}`],
    ['Momentum Build', `×${fmtNum(s.spinRateMult ?? 1)}`],
    ['Spell damage', `×${fmtNum(s.spellMult ?? 1)}`],
    ['Luck', `${fmtNum(g.luckValue())}`],
    ['Gold gain', `×${fmtNum(s.coinMult ?? 1)}`],
    ['Interest Cap', `${Math.round(s.interestCap ?? 0)}`],
    ['Pickup reach', `${fmtNum(s.magnet ?? 0)}`],
  ];
  if ((s.knockMult ?? 1) !== 1) rows.push(['Knockback', `×${fmtNum(s.knockMult)}`]);
  if ((s.healMult ?? 1) !== 1) rows.push(['Healing received', `×${fmtNum(s.healMult)}`]);
  if ((s.shopMult ?? 1) !== 1) rows.push(['Shop Prices', `${(s.shopMult ?? 1) < 1 ? '−' : '+'}${Math.abs(Math.round(((s.shopMult ?? 1) - 1) * 100))}%`]);
  if (itemSlots !== BASE_ITEM_SLOTS) rows.push(['Item Slots', `${itemSlots} / ${MAX_ITEM_SLOTS}`]);
  if ((s.dropMult ?? 1) !== 1) rows.push(['Power-up drop rate', `×${fmtNum(s.dropMult)}`]);
  if ((s.pillarMult ?? 1) !== 1) rows.push(['Pillar Damage', `×${fmtNum(s.pillarMult)}`]);
  if ((s.golemMult ?? 1) !== 1) rows.push(['Golem Damage', `×${fmtNum(s.golemMult)}`]);
  if (s.thorns > 0) rows.push(['Thorns', `${fmtNum(s.thorns)}`]);
  if (s.burn > 0) rows.push(['Burn', `${fmtNum(s.burn)} damage/s for 3s`]);
  if (s.chill > 0) rows.push(['Slow', `${Math.round(Math.min(0.7, s.chill) * 100)}% for 2.2s`]);
  if (s.shock > 0) rows.push(['Lightning arcs', `${Math.floor(s.shock)} × ${Math.round(s.shockDmg || 0)} dmg`]);
  if ((s.reverseRush || 0) > 0) rows.push(['Turn boost', `+${fmtNum(s.reverseRush * 100)}% momentum build for 1.5s on any turn`]);
  if ((s.springBack || 0) > 0) rows.push(['Spring Loaded', `${fmtNum(Math.min(1, s.springBack) * 100)}% momentum after a clang or Golem shell hit`]);
  if ((s.breakHeavy || 0) > 0) rows.push(['Heavy shots', 'can be parried']);
  if ((s.miniInner || 0) >= 0.5) rows.push(['Whirl Blades', `${Math.round(s.miniInner)} × ${fmtNum((s.miniInnerDmg || 0) * 100)}% dmg, close orbit`]);
  if ((s.miniOuter || 0) >= 0.5) rows.push(['Comet Orbs', `${Math.round(s.miniOuter)} × ${fmtNum((s.miniOuterDmg || 0) * 100)}% dmg, far orbit`]);
  if (s.dodge > 0) rows.push(['Dodge Chance', `${Math.round(s.dodge * 100)}%`]);
  if (s.lifesteal > 0) rows.push(['Lifesteal', `${fmtNum(s.lifesteal)} HP per weapon hit`]);
  if (s.regen > 0) rows.push(['Regeneration', `${fmtNum(s.regen)} HP/s`]);
  if (s.frenzyOnKill > 0) rows.push(['Frenzy on kill', `${fmtNum(s.frenzyOnKill)}s`]);
  if (s.startWard > 0) rows.push(['Ward each wave', `${s.startWard} ${s.startWard === 1 ? 'charge' : 'charges'} (blocks one hit)`]);
  if (s.startSpin > 0) rows.push(['Starting momentum', `${Math.round(s.startSpin * 100)}% (max 90%)`]);
  if (s.parryBoost > 0) rows.push(['Parry bonus', `+${Math.round(s.parryBoost * 100)}% weapon damage for 3s`]);
  if (s.waveHeal > 0) rows.push(['Heal after each wave', `${s.waveHeal} HP`]);
  if (s.freeRerolls > 0) rows.push(['Free shop rerolls', `${s.freeRerolls} per shop`]);
  if ((s.spellCdMult ?? 1) !== 1) rows.push(['Spell cooldowns', `−${Math.round((1 - Math.max(0.35, s.spellCdMult ?? 1)) * 100)}% (max −65%)`]);
  if ((s.dashCdMult ?? 1) !== 1) rows.push(['Dash cooldown', `−${Math.round((1 - (s.dashCdMult ?? 1)) * 100)}%`]);
  if (s.revives > 0) rows.push(['Phoenix Revives', `${Math.max(0, s.revives - (r.revivesUsed || 0))} left`]);
  if (s.pillarBoom > 0) rows.push(['Pillar burst', `${Math.round(s.pillarBoom)} damage`]);
  if (s.burnBonus > 0) rows.push(['vs Burning Foes', `+${Math.round(s.burnBonus * 100)}%`]);
  if (s.chillBonus > 0) rows.push(['vs Slowed Foes', `+${Math.round(s.chillBonus * 100)}%`]);
  if (s.shockRange > 0) rows.push(['Lightning arc range', `+${Math.round(s.shockRange * 100)}%`]);
  if (s.execute > 0) rows.push(['vs Low HP Foes', `+${Math.round(s.execute * 100)}%`]);
  if (s.dashCrit > 0) rows.push(['Dash Crit', 'next hit after dash']);
  if (s.dashBoost > 0) rows.push(['Windchaser', `+${Math.round(s.dashBoost * 100)}% max swing speed for 2.5s after a dash`]);
  if (s.hunt > 0) rows.push(['Blood Drum', `+${Math.round(6 * s.hunt)}% weapon damage and move speed per kill for 2.5s, up to 5 stacks`]);
  if (s.rhythm > 0) rows.push(['Battle Rhythm', `every 3rd combo kill: +${Math.round(15 * s.rhythm)}% weapon damage, +${Math.round(8 * s.rhythm)}% max swing speed, +${Math.round(5 * s.rhythm)}% crit chance for 4s`]);
  if (s.goldRush > 0) rows.push(['Gold Rush', `+${fmtNum(3 * s.goldRush)}% weapon damage per gold pickup for 3s, up to +${fmtNum(30 * s.goldRush)}%`]);
  if (s.echoStun > 0) rows.push(['Thunder Bell', `${fmtNum(s.echoStun)}s stun every 4th hit (bosses 35%)`]);
  if (s.doubleStrike > 0) rows.push(['Twin Fang', `${Math.round(Math.min(1, s.doubleStrike) * 100)}% chance to hit again for 50% damage`]);
  if (s.revBurst > 0) rows.push(['Dusk Shard burst', `on Reversal: ${Math.round(s.revBurst * 100)}% weapon damage to nearby foes`]);
  if (s.deathChill > 0) rows.push(['Banshee Veil', `${Math.round(Math.min(0.7, s.deathChill) * 100)}% slow on kill for 2s (max 70%)`]);
  if (s.hitCdCut > 0) rows.push(["Tinker's Oil", `weapon hits on the same foe land ${Math.round(Math.min(0.6, s.hitCdCut) * 100)}% sooner`]);
  if (s.hurtNova > 0) rows.push(['Magma Core', `burst ${fmtNum(26 * s.hurtNova * (s.damageMult ?? 1))} damage and 8 burn/s for 3s on hit`]);
  if ((s.quakeMult ?? 1) !== 1 || (s.quakeCdMult ?? 1) !== 1) rows.push(['Tectonic', `shock ring ×${fmtNum(s.quakeMult ?? 1)} dmg · cooldown −${Math.round((1 - (s.quakeCdMult ?? 1)) * 100)}%`]);
  if ((s.waveMult ?? 1) !== 1 || (s.wavePierce || 0) > 0) rows.push(['Moonlit Edge', `crescent wave ×${fmtNum(s.waveMult ?? 1)} dmg · pierces +${s.wavePierce || 0}`]);
  const block = (title, list) => `<div class="ps-block"><div class="ps-head">${title}</div><div class="pause-stats">${list.map(([k, v]) => `<div class="ps-stat${(k.length + v.length) >= wideAt ? ' ps-wide' : ''}"><span>${k}</span><b>${v}</b></div>`).join('')}</div></div>`;
  const wTitle = w ? `WEAPON · ${w.name.toUpperCase()} · LV ${wlvl} ${wr.name.toUpperCase()}` : 'WEAPON STATS';
  return `<div class="pause-right">${block(wTitle, weaponRows)}${block('CHARACTER STATS', rows)}</div>`;
}

// End-of-level reward: pick one of three perks.
function renderReward() {
  const g = game;
  if (!el.rewardOverlay) return;
  const rwd = worldForLevel(g.level || 1);
  el.rewardEyebrow.textContent = `WORLD ${rwd.id} COMPLETE · ${rwd.name.toUpperCase()}`;
  el.rewardTitle.textContent = 'CHOOSE A PERK';
  if (el.rewardSkipLabel) el.rewardSkipLabel.textContent = `SKIP PERK · TAKE 🪙${g.rewardSkipGold ? g.rewardSkipGold() : 0}`;
  const ownedPerks = g.run.perks || {};
  el.rewardCards.innerHTML = (g.rewardChoices || []).map((b, i) => {
    const rar = RARITY_BY_ID[b.rarity || 'common'] || RARITY_BY_ID.common;
    const owned = ownedPerks[b.id] || 0;
    // Perks stack, so nothing is replaced: show the stack state only.
    const stackNote = b.mythic
      ? 'MYTHIC · ONLY ONE'
      : owned > 0 ? `OWNED ×${owned} → ×${owned + 1}` : 'NEW';
    return `<button class="boon-card" data-index="${i}" style="--bc:${b.color}">
    <span class="boon-num">${i + 1}</span>
    <span class="boon-icon">${iconHtml(b.icon || '✨')}</span>
    <h3>${b.name}</h3>
    <p>${b.desc}</p>
    <span class="boon-rarity r-${rar.id}">✦ ${rar.name}</span>
    <span class="boon-owned">${stackNote}</span>
    <span class="boon-pick">CHOOSE</span>
  </button>`;
  }).join('');
  if (touchMode) {
    el.rewardFoot.textContent = 'Tap a card to choose it, or skip for gold.';
  } else {
    el.rewardFoot.innerHTML = `Choose with the mouse or <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> · skip <kbd>S</kbd>.`;
  }
}

function chooseReward(index) {
  audio.unlock();
  game.chooseReward(index);
}

/** Fill the level-complete animation panel with this level's bonus. */
function fillLevelClear() {
  const b = game.levelClearBonus || { level: game.level || 1, gold: 0, interest: 0 };
  if (el.lcLevel) el.lcLevel.textContent = `LEVEL ${b.level}`;
  if (el.lcInterest) el.lcInterest.textContent = `+${b.interest} 🪙`;
  if (el.lcSpeedLabel) el.lcSpeedLabel.textContent = b.parTime ? `Speed bonus · time ${niceTime(b.levelTime)} (par ${niceTime(b.parTime)})` : 'Speed bonus';
  if (el.lcSpeedBonus) el.lcSpeedBonus.textContent = b.speedBonus > 0 ? `+${b.speedBonus} 🪙` : '—';
}

function fillStats(node, items) {
  node.innerHTML = items.map(([label, value]) => `<div class="stat-box"><b>${value}</b><span>${label}</span></div>`).join('');
}

function fillGameover() {
  el.gameoverTip.textContent = TIPS[ui.tipIndex % TIPS.length];
  const endless = game.isEndless();
  const best = game.meta.bestScore || 0;
  // One score list for every run. A run played on into Endless shows its Endless level.
  const waveInLevel = ((Math.max(1, game.wave) - 1) % WAVES_PER_LEVEL) + 1;
  fillStats(el.gameoverStats, [
    ['Level Reached', `${Math.max(1, game.level || 1)}${endless ? ' · Endless' : ''}`],
    ['Wave Reached', `${waveInLevel}/${game.wavesPerLevel ? game.wavesPerLevel() : WAVES_PER_LEVEL}`],
    ['Furthest Level', `${furthestLevel(game.meta)}`],
    ['Bosses Slain', game.run.bosses || 0],
    ['Foes Felled', game.run.kills],
    ['Time In The Pit', niceTime(game.run.time)],
    ['Score', `${game.run.score.toLocaleString()}${game.run.newBestScore ? ' ★' : ''}`],
    ['Best Score', best.toLocaleString()],
    ['Embers Earned', `+${game.run.embersEarned || 0}`],
  ]);
  if (el.gameoverBest) el.gameoverBest.classList.toggle('hidden', !game.run.newBestScore);
  if (el.gameoverScores) {
    const list = game.meta.scores;
    const scores = Array.isArray(list) ? list.filter((s) => s && typeof s.score === 'number') : [];
    const rows = scores.slice(0, 5);
    const youIdx = scores.findIndex((s) => s.you);
    if (youIdx > rows.length - 1) rows.push(scores[youIdx]); // current run sits below the top 5
    const note = game.run.practice ? '<div class="scores-empty">Practice run: not ranked.</div>' : '';
    const html = note + rows.map((s) => scoreRowHtml(s, scores.indexOf(s) + 1, { tagYou: true })).join('');
    el.gameoverScores.innerHTML = html;
    el.gameoverScores.classList.toggle('hidden', !html);
  }
  renderTitleMeta();
}

/** Victory screen: shown after the final boss of the story falls. */
function fillVictory() {
  const r = game.run;
  if (el.victoryEyebrow) el.victoryEyebrow.textContent = r.firstVictory ? 'THE PIT IS SILENT · FIRST CLEAR' : 'THE PIT IS SILENT';
  if (el.victorySub) el.victorySub.textContent = 'The final boss falls. The pit goes quiet — for now.';
  if (el.victoryUnlocks) el.victoryUnlocks.classList.toggle('hidden', !r.firstVictory);
  if (el.victoryStats) fillStats(el.victoryStats, [
    ['Foes Felled', r.kills || 0],
    ['Bosses Slain', r.bosses || 0],
    ['Time In The Pit', niceTime(r.time || 0)],
    ['Score', (r.score || 0).toLocaleString()],
    ['Embers Bonus', `+${r.embersBonus || 0}`],
    ['Total Embers', game.meta.embers || 0],
  ]);
  renderTitleMeta();
}

/* ------------------------------------------------------------------ */
/* HUD update                                                          */
/* ------------------------------------------------------------------ */

function updateHud() {
  const g = game;
  const st = g.state;
  const inPlay = touchMode && !!GAME_STATES[st];
  if (ui.lastInPlay !== inPlay) {
    ui.lastInPlay = inPlay;
    document.body.classList.toggle('in-play', inPlay);
  }
  el.hud.classList.toggle('is-hidden', st === 'title');
  el.bottomHud.classList.toggle('is-hidden', st === 'title');
  if (st === 'title') {
    setSpinAlert('');
    // Swap the overlays here too. Without this, the pause/game-over panel
    // that sent us back stays on top of the title screen.
    for (const [id, node] of OVERLAY_NODES) {
      if (!node) continue;
      const show = id === 'campOverlay' ? campOpen : id === 'scoresOverlay' ? scoresOpen : id === 'replaceOverlay' ? false : (id === OVERLAY_IDS.title ? (!campOpen && !scoresOpen) : false);
      if (show) node.classList.remove('hidden');
      else if (!node.classList.contains('hidden')) node.classList.add('hidden');
    }
    // Always clear the tutorial guide and its button when the title shows.
    ui.guideKey = '';
    if (el.guideBox && !el.guideBox.classList.contains('hidden')) el.guideBox.classList.add('hidden');
    if (el.btnGuideDone && !el.btnGuideDone.classList.contains('hidden')) el.btnGuideDone.classList.add('hidden');
    const showPrompt = showTutorialPrompt();
    if (el.tutorialPrompt) el.tutorialPrompt.classList.toggle('hidden', !showPrompt);
    if (el.newGameConfirm) el.newGameConfirm.classList.toggle('hidden', !newGameConfirm || showPrompt);
    if (el.resetConfirm) el.resetConfirm.classList.toggle('hidden', !resetConfirm || showPrompt);
    if (replaceChoice) closeReplacePicker();
    hideBanner();
    renderTitleMeta();
    ui.lastState = 'title';
    ui.lastWave = -1;
    // The title branch swaps overlays itself, so invalidate the overlay cache.
    // Without this, starting a run after a tutorial (state was 'playing' before
    // the title) matches the old key and leaves the title overlay on screen.
    ui.lastOverlayKey = '';
    return;
  }

  const p = g.player;
  const stats = g.stats;
  const r = g.run;

  // The HUD values that change every frame while spinning (momentum numbers,
  // hint, buff row, dash fill) are refreshed about 10 times a second instead
  // of every frame. Values that change rarely keep their own write checks.
  const hudNow = performance.now();
  const slowHud = hudNow - (ui.hudSlowAt || 0) >= 95;
  if (slowHud) ui.hudSlowAt = hudNow;

  // Level emblem
  const lvl = g.level || 1;
  if (ui.lastLevel !== lvl) {
    ui.lastLevel = lvl;
    el.heroEmblem.innerHTML = `LV<span>${lvl}</span>`;
  }

  // HP
  const hpRatio = clamp(p.hp / stats.maxHp, 0, 1);
  setWidth(el.hpFill, hpRatio * 100);
  setFlag(el.hpBar, 'low', hpRatio < 0.3);
  setText(el.hpText, `${Math.max(0, Math.round(p.hp))} / ${Math.round(stats.maxHp)}`);

  // Wave info: world + level + wave in the story; Endless keeps 3 waves per level with the boss on the last wave.
  const wdef = g.waveDef || (g.wave > 0 && g.getWaveDef ? g.getWaveDef(g.wave) : null);
  const lvlNow = g.level || 1, stgNow = g.stage || 1;
  if (g.tutorial) {
    setText(el.waveLabel, 'TUTORIAL');
    setText(el.waveName, 'Training Ground');
  } else if (g.isEndless()) {
    const eBoss = wdef && wdef.bossWave ? ' · BOSS' : '';
    setText(el.waveLabel, `ENDLESS · LEVEL ${lvlNow} · WAVE ${stgNow}/${g.wavesPerLevel()}${eBoss}`);
    setText(el.waveName, wdef ? wdef.name : '');
  } else {
    const wd = worldForLevel(lvlNow);
    const bossTag = wdef && wdef.bossWave ? (wd.final ? ' · FINAL BOSS' : ' · BOSS') : '';
    setText(el.waveLabel, `WORLD ${wd.id} · LEVEL ${lvlNow} · WAVE ${stgNow}/${g.wavesPerLevel()}${bossTag}`);
    setText(el.waveName, wdef ? wdef.name : '');
  }
  const foes = g.queue.length + g.enemies.length + (g.pendingBoss ? 1 : 0);
  setText(el.foesLeft, st === 'clearing' ? (g.levelDone ? 'LEVEL CLEAR!' : 'WAVE CLEAR!') : `FOES LEFT · ${foes}`);

  // Coins / kills
  const coinsShown = g.settings && g.settings.infiniteMoney ? '∞' : Math.floor(r.coins);
  if (ui.lastCoins !== coinsShown) {
    ui.lastCoins = coinsShown;
    el.coinCount.textContent = coinsShown;
  }
  if (ui.lastKills !== r.kills) {
    ui.lastKills = r.kills;
    el.killCount.textContent = r.kills;
  }

  // Boss bar
  const boss = g.boss;
  const showBoss = !!(boss && !boss.dead && (st === 'playing' || st === 'clearing' || st === 'paused'));
  setFlag(el.bossBar, 'hidden', !showBoss);
  if (showBoss) {
    const key = `${boss.id}:${boss.enraged ? 1 : 0}:${boss.def.name}`;
    if (ui.lastBossKey !== key) {
      ui.lastBossKey = key;
      el.bossName.textContent = boss.def.name;
      if (el.bossWeak) el.bossWeak.textContent = bossBarLine(boss.def);
      el.bossBar.classList.toggle('enraged', boss.enraged);
    }
    setText(el.bossHpText, `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`);
    setWidth(el.bossFill, clamp(boss.hp / boss.maxHp, 0, 1) * 100);
  } else if (ui.lastBossKey !== '') {
    ui.lastBossKey = '';
  }

  // Weapon card (one weapon per run, bought from the shop)
  if (ui.lastWeapon !== g.weapon.type) {
    ui.lastWeapon = g.weapon.type;
    const wDef = g.weapon.def;
    if (el.weaponIcon) el.weaponIcon.innerHTML = iconHtml(wDef.icon || '🔨');
    if (el.weaponName) el.weaponName.textContent = wDef.name;
    if (el.weaponPerk) el.weaponPerk.textContent = wDef.tag || 'Spinning chain weapon';
    if (el.weaponCard) el.weaponCard.dataset.detail = `weapon:${g.weapon.type}`;
  }

  // Momentum / alert strip / buffs (throttled block)
  if (slowHud) {
  const w = g.weapon;
  const spinPct = Math.round(w.spin * 100);
  const tier = w.tier();
  setWidth(el.momFill, spinPct);
  if (el.momFill.dataset.tier !== tier.id) el.momFill.dataset.tier = tier.id;
  setText(el.momPct, `${spinPct}%`);
  setText(el.momTier, tier.name);
  if (el.momTier.style.color !== tier.color) el.momTier.style.color = tier.color;
  // Total hit damage multiplier: gear × active boosts (reversal, combo, cards) ×
  // momentum × swing speed. Every boost that changes it has a chip below.
  setText(el.momMult, `DMG ×${(w.damageMult(stats) * (stats.damageMult ?? 1) * g.tempDmg()).toFixed(2)}`);
  if (el.momMult) el.momMult.title = 'Total hit damage: gear, active boosts, momentum and swing speed. Crits roll on top.';
  setText(el.momSpeed, `SPD ${Math.abs(w.omega).toFixed(1)}`);

  const clankFlip = w.clankDir > 0 ? '↻' : '↺';
  const clankLive = w.clankT > 0 && w.stun > 0;
  const dirArrow = g.spinDir > 0 ? '↻' : '↺';
  const hint = w.stun > 0 ? 'Recovering…' : `Spin builds momentum · ${dirArrow}`;
  setText(el.momHint, hint);

  // Compact notice strip: one short line per event. There are no full-size text popups.
  let alertText = '';
  let alertTone = '';
  const inArena = st === 'playing' || st === 'clearing';
  if (!inArena) {
    ui.noticeStrip = null;
    ui.lastNoticeObj = null;
  } else {
    const nowMs = performance.now();
    const n = g.notice;
    if (n && n.t > 0 && n !== ui.lastNoticeObj) {
      ui.lastNoticeObj = n;
      const ms = Math.max(600, (n.maxT || n.t || 1.6) * 1000);
      ui.noticeStrip = { text: n.text, tone: n.tone || 'info', until: nowMs + Math.min(ms, 1800) };
    }
    if (ui.noticeStrip && nowMs < ui.noticeStrip.until) {
      alertText = ui.noticeStrip.text;
      alertTone = ui.noticeStrip.tone;
    } else {
      ui.noticeStrip = null;
    }
  }
  setSpinAlert(alertText, alertTone);

  // Buffs
  let buffs = '';
  if (p.buffs.frenzy > 0) buffs += `<span class="buff-chip frenzy">🔥 FRENZY ${Math.ceil(p.buffs.frenzy)}s</span>`;
  if (p.buffs.aegis > 0) buffs += `<span class="buff-chip aegis">🛡 AEGIS ${Math.ceil(p.buffs.aegis)}s</span>`;
  if (w.reversalT > 0) buffs += `<span class="buff-chip reversal">↺ REVERSAL +${Math.round((stats.reversalBonus ?? 0.25) * 100)}% ${Math.ceil(w.reversalT)}s</span>`;
  if (clankLive) buffs += `<span class="buff-chip clank">${clankFlip} SWITCH ${w.clankT.toFixed(1)}s</span>`;
  if (p.wardCharges > 0) buffs += `<span class="buff-chip ward">🛡 WARD ×${p.wardCharges}</span>`;
  // Live-play boosts: combo and timed boosts from kills, coins, dashes and parries.
  if (p.combo > 1) buffs += `<span class="buff-chip combo">⚔ COMBO ×${p.combo} +${Math.round(Math.min(0.2, (p.combo - 1) * 0.025) * 100)}%</span>`;
  if (p.goldRushN > 0 && (stats.goldRush || 0) > 0) buffs += `<span class="buff-chip gold">🪙 GOLD RUSH ×${p.goldRushN} +${Math.round(Math.min(0.3, p.goldRushN * 0.03 * stats.goldRush) * 100)}%</span>`;
  for (const id of ['hunt', 'rhythm', 'dash', 'parry', 'turn']) {
    const b = p.boosts && p.boosts[id];
    if (!b || b.t <= 0) continue;
    const label = id === 'hunt' ? 'BLOOD DRUM' : id === 'rhythm' ? 'BATTLE RHYTHM' : id === 'dash' ? 'WINDCHASER' : id === 'parry' ? 'PARRY' : 'TURN';
    const cls = id === 'hunt' ? 'hunt' : id === 'rhythm' ? 'rhythm' : id === 'dash' ? 'dashb' : id === 'parry' ? 'parryb' : 'turn';
    buffs += `<span class="buff-chip ${cls}">${label}${b.stacks > 1 ? ` ×${b.stacks}` : ''} ${Math.ceil(b.t)}s</span>`;
  }
  if (p.dashCritReady && (stats.dashCrit || 0) > 0) buffs += `<span class="buff-chip dashb">🎯 DASH CRIT READY</span>`;
  if (ui.lastBuffs !== buffs) {
    ui.lastBuffs = buffs;
    el.buffRow.innerHTML = buffs;
  }
  } // end throttled momentum / alert / buffs block

  // Dash
  const dashReady = p.dashCd <= 0;
  setFlag(el.dashChip, 'ready', dashReady);
  if (slowHud) setWidth(el.dashFill, clamp(1 - p.dashCd / (1.15 * (stats.dashCdMult ?? 1)), 0, 1) * 100);
  if (ui.lastDashReady !== dashReady) {
    ui.lastDashReady = dashReady;
    const tbDash = $('tbDash');
    if (tbDash) tbDash.classList.toggle('cooling', !dashReady);
  }

  // Overlays / banners
  // One touch spin button: it shows the current spin direction and switches it.
  if (el.tbSpin) {
    const dir = ((g.spinDir || 1) > 0) ? 1 : -1;
    if (ui.lastSpinDir !== dir) {
      ui.lastSpinDir = dir;
      el.tbSpin.classList.toggle('cw', dir > 0);
      el.tbSpin.classList.toggle('ccw', dir < 0);
      el.tbSpin.classList.add('auto-on');
      if (el.tbSpinGlyph) el.tbSpinGlyph.textContent = dir > 0 ? '↻' : '↺';
    }
  }

  // Tutorial guide box
  const tut = g.tutorial;
  if (el.guideBox) {
    if (tut) {
      const stp = TUTORIAL_STEPS[Math.min(tut.step, TUTORIAL_STEPS.length - 1)];
      const gk = `${tut.step}|${touchMode ? 1 : 0}`;
      if (ui.guideKey !== gk) {
        ui.guideKey = gk;
        if (el.guideStep) el.guideStep.textContent = tut.step >= 6 ? 'TUTORIAL COMPLETE' : `STEP ${tut.step + 1} OF 6`;
        if (el.guideText) el.guideText.textContent = touchMode ? stp.touch : stp.text;
        // Step 6 (complete): the skip button is hidden and a separate, bigger
        // BACK TO TITLE button appears below the guide box.
        if (el.btnGuideSkip) el.btnGuideSkip.classList.toggle('hidden', tut.step >= 6);
        if (el.btnGuideDone) el.btnGuideDone.classList.toggle('hidden', tut.step < 6);
        el.guideBox.classList.remove('hidden');
      }
    } else if (ui.guideKey !== '') {
      ui.guideKey = '';
      el.guideBox.classList.add('hidden');
      if (el.btnGuideDone) el.btnGuideDone.classList.add('hidden');
    }
  }

  const prev = ui.lastState;
  // Overlay classes only change when the state or a popup flag changes.
  const overlayKey = `${st}|${campOpen ? 1 : 0}|${scoresOpen ? 1 : 0}|${replaceChoice ? 1 : 0}`;
  if (ui.lastOverlayKey !== overlayKey) {
    ui.lastOverlayKey = overlayKey;
    for (const [id, node] of OVERLAY_NODES) {
      if (!node) continue;
      const show = id === 'campOverlay' ? (st === 'title' && campOpen)
        : id === 'scoresOverlay' ? (st === 'title' && scoresOpen)
        : id === 'replaceOverlay' ? (!!replaceChoice && (st === 'shop' || st === 'chest'))
        : id === 'titleOverlay' ? (st === 'title' && !campOpen && !scoresOpen)
        : (OVERLAY_IDS[st] === id);
      if (show) node.classList.remove('hidden');
      else if (!node.classList.contains('hidden')) node.classList.add('hidden');
    }
  }
  if (st !== prev) {
    if (st === 'shop' || st === 'levelclear' || st === 'reward' || st === 'chest' || st === 'gameover' || st === 'victory') clearTransientInput();
    if (st !== 'playing' && st !== 'clearing') {
      // Banner should not hang around under pause/shop/etc. overlays.
      if (st === 'shop' || st === 'levelclear' || st === 'reward' || st === 'chest' || st === 'paused' || st === 'gameover' || st === 'victory') hideBanner();
    }
    if (st !== 'shop' && st !== 'chest' && replaceChoice) closeReplacePicker();
    if (st === 'levelclear') fillLevelClear();
    if (st === 'reward') renderReward();
    if (st === 'chest') renderChest();
    if (st === 'shop') {
      if (prev !== 'shop') {
        closeReplacePicker();
        // Landscape keeps the stats panel open in the shop sidebar. Portrait starts folded.
        if (el.shopStatsBox) el.shopStatsBox.open = document.body.classList.contains('layout-landscape');
      }
      renderShop();
    }
    if (st === 'paused') renderPause();
    if (st === 'gameover') fillGameover();
    if (st === 'victory') fillVictory();
  }
  if (st === 'playing') {
    if (!g.tutorial && g.wave !== ui.lastWave) {
      ui.lastWave = g.wave;
      showBanner(g.wave);
    }
  } else {
    ui.lastWave = -1;
  }
  ui.lastState = st;
}

/* ------------------------------------------------------------------ */
/* Tap-to-view item details                                            */
/* ------------------------------------------------------------------ */

let detailOpen = false;
let detailResume = false;

function detailRow(label, value) {
  return `<div class="dt-row"><span>${label}</span><b>${value}</b></div>`;
}

/**
 * Build the detail panel for one owned item. kind: 'weapon' | 'gear' | 'perk' | 'spell'.
 * Returns null when the item is unknown.
 */
function buildDetailHtml(kind, id) {
  const g = game, s = g.stats, r = g.run;
  if (!g || !s || !r) return null;
  const head = (icon, eyebrow, name, sub = '') => `<div class="dt-head">
      <span class="dt-icon">${iconHtml(icon)}</span>
      <div class="dt-titles"><div class="dt-eyebrow">${eyebrow}</div><div class="dt-name">${name}</div>${sub ? `<div class="dt-sub">${sub}</div>` : ''}</div>
    </div>`;
  if (kind === 'weapon' || kind === 'weapon2') {
    const off = kind === 'weapon2';
    const w = WEAPONS[off ? r.weapon2 : id];
    if (!w) return null;
    const wlvl = off ? (r.weapon2Level || 1) : (r.weaponLevel || 1);
    const wRarId = off ? (r.weapon2Rarity || 'common') : (r.weaponRarity || 'common');
    const wr = RARITY_BY_ID[wRarId] || RARITY_BY_ID.common;
    const base = weaponBaseFor(w, wRarId, wlvl);
    const hitMax = base * (s.damageMult ?? 1) * g.weapon.fullSpinMult(s);
    const critC = g.critChanceFor ? g.critChanceFor(w) : Math.min(0.85, (w.critChance || 0.05) + (s.critChance || 0));
    const critM = (w.critMult || 1.75) + (s.critMult || 0);
    const rows = [
      ['Base damage', fmtNum(base)],
      ['Hit damage (full spin, max speed)', fmtNum(hitMax)],
      ['Crit chance', `${fmtNum(critC * 100)}%`], ['Crit multiplier', `×${fmtNum(critM)}`],
      ['Max hit reach', `${fmtNum(ARM_LEN + w.baseLength + (w.headRadius || 0) * (s.headSizeMult ?? 1))}`],
      ['Max swing speed', `${fmtNum(w.maxOmega * (s.maxOmegaMult ?? 1))}`],
      ['Spin-up to full', `${fmtNum((w.spinUp || 3) / (s.spinRateMult ?? 1))}s`],
    ];
    if (w.bonusVs) {
      if (w.bonusVs.golem) rows.push(['Damage to golems', `×${fmtNum(w.bonusVs.golem)} (${fmtNum(hitMax * (s.golemMult ?? 1) * w.bonusVs.golem)} per hit)`]);
      if (w.bonusVs.pillar) rows.push(['Damage to pillars', `×${fmtNum(w.bonusVs.pillar)} (${fmtNum(hitMax * (s.pillarMult ?? 1) * w.bonusVs.pillar)} per hit)`]);
    }
    if (w.blade) rows.push(['Blade edge', 'Whole edge hits']);
    if (w.dualHead) rows.push(['Second head damage', `${Math.round((w.headDamageMult || 0.62) * 100)}% (main 100%)`]);
    if (w.quakeRing) rows.push(['Shock ring at INFERNO', `${Math.round(w.quakeRing.mult * 100)}% damage, radius ${w.quakeRing.radius}, every ${fmtNum(w.quakeRing.cd)}s`]);
    if (w.wave) rows.push(['Crescent wave at 50%+ momentum', `${Math.round(w.wave.mult * 100)}% damage, pierces ${w.wave.pierce} foes`]);
    return head(w.icon, off ? 'OFF-HAND WEAPON · TWIN WIELD' : 'WEAPON', w.name, `${wr.name} · Lv ${wlvl} / ${WEAPON_MAX_LEVEL} · ${w.tag || 'Chain weapon'}`)
      + `<p class="dt-desc">${w.desc}</p>`
      + `<div class="dt-stats">${rows.map(([a, b]) => detailRow(a, b)).join('')}</div>`;
  }
  if (kind === 'gear') {
    const def = GEAR_BY_ID[id];
    if (!def) return null;
    const gi = g.gearInfo ? g.gearInfo(id) : { r: 'common', lvl: 1 };
    const rr = RARITY_BY_ID[gi.r] || RARITY_BY_ID.common;
    const slotName = def.kind === 'armor' ? `${SLOT_LABEL[def.slot] || 'Chest'} armor` : 'Item';
    const luckNote = id === 'lucky_clover' ? '<p class="dt-desc">Luck raises card rarity, power-up drops, and crit chance.</p>' : '';
    return head(def.icon, slotName.toUpperCase(), def.name, `${rr.name} · Lv ${gi.lvl} / ${GEAR_MAX_LEVEL}`)
      + `<p class="dt-desc">${gearDesc(def, gi.r, gi.lvl)}</p>${luckNote}`;
  }
  if (kind === 'perk') {
    const per = PERK_BY_ID[id];
    if (!per) return null;
    const n = (r.perks || {})[id] || 1;
    const baseEff = per.minRarity ? (RARITY_BY_ID[per.minRarity] || {}).eff : 1;
    return head(per.icon, 'PERK', per.name, `Owned ×${n}`)
      + `<p class="dt-desc">Per copy: ${scaledDesc(per.desc, baseEff || 1)}</p>`;
  }
  if (kind === 'spell') {
    const sp = SPELLS.find((x) => x.id === id);
    if (!sp) return null;
    const lv = (r.spells || {})[id] || 1;
    return head(sp.icon, 'SPELL', sp.name, `Lv ${lv}`)
      + `<p class="dt-desc">${spellEffectText(id, lv)}</p>`;
  }
  return null;
}

/** Open the detail panel for one item. Tapping the weapon card in play pauses the game. */
function openDetail(kind, id) {
  if (!el.detailOverlay || !el.detailBody) return;
  const html = buildDetailHtml(kind, id);
  if (!html) return;
  el.detailBody.innerHTML = html;
  el.detailOverlay.classList.remove('hidden');
  detailResume = false;
  if (!detailOpen && GAME_STATES[game.state]) { detailResume = true; togglePause(); }
  detailOpen = true;
}

/** Close the detail panel. After a mid-fight tap it resumes the run. */
function closeDetail(silent = false) {
  if (!detailOpen) return;
  detailOpen = false;
  if (el.detailOverlay) el.detailOverlay.classList.add('hidden');
  if (!silent && detailResume && game.state === 'paused') togglePause();
  detailResume = false;
}

function onDetailTap(e) {
  const node = e.target.closest('[data-detail]');
  if (!node) return;
  e.preventDefault();
  e.stopPropagation();
  const raw = node.dataset.detail || '';
  const sep = raw.indexOf(':');
  if (sep < 0) return;
  openDetail(raw.slice(0, sep), raw.slice(sep + 1));
}
for (const node of [el.shopLoadout, el.pauseSummary, el.weaponCard]) {
  if (node) node.addEventListener('click', onDetailTap);
}
if (el.detailOverlay) {
  el.detailOverlay.addEventListener('click', (e) => { if (e.target === el.detailOverlay) closeDetail(); });
}

/* ------------------------------------------------------------------ */
/* Button wiring                                                       */
/* ------------------------------------------------------------------ */

function wireButton(id, handler) {
  const b = $(id);
  if (!b) return;
  b.addEventListener('click', (e) => {
    e.preventDefault();
    audio.unlock();
    handler(e);
    b.blur();
  });
}

wireButton('btnContinue', continueRun);
wireButton('btnStart', () => { if (game.hasSave()) openNewGameConfirm(); else beginRun(); });
wireButton('btnNewConfirm', confirmNewGame);
wireButton('btnNewCancel', closeNewGameConfirm);
wireButton('btnResetTitle', openResetConfirm);
wireButton('btnResetConfirm', confirmResetProgress);
wireButton('btnResetCancel', closeResetConfirm);
wireButton('btnScores', () => { audio.unlock(); openScores(); });
wireButton('btnScoresBack', () => { audio.unlock(); closeScores(); });
wireButton('btnTutorial', () => startTutorial());
wireButton('btnQualityTitle', cycleQuality);
wireButton('btnQualityPause', cycleQuality);
wireButton('btnTutYes', () => startTutorial());
wireButton('btnTutNo', () => dismissTutorialPrompt(true));
wireButton('btnVictoryTitle', () => goTitle());
wireButton('btnVictoryEndless', () => { if (game.state === 'victory' && game.continueEndless()) ui.lastState = null; else if (game.state !== 'victory') audio.deny(); });
wireButton('btnGuideSkip', () => endTutorial());
wireButton('btnGuideDone', () => endTutorial());
wireButton('btnDetailClose', () => closeDetail());
wireButton('btnNextWave', () => game.nextWave());
wireButton('btnLevelContinue', () => {
  if (game.state === 'levelclear') game.continueLevelClear();
});
wireButton('btnResume', togglePause);
wireButton('btnQuit', goTitle);
wireButton('btnRetry', () => beginRun());
wireButton('btnGameoverTitle', goTitle);

wireButton('btnPause', () => {
  if (GAME_STATES[game.state]) togglePause();
});

wireButton('btnSound', () => {
  const muted = audio.toggle();
  el.btnSound.textContent = muted ? '🔇' : '🔊';
  el.btnSound.title = muted ? 'Unmute sound' : 'Mute sound';
});

/* Volume sliders (title screen and pause menu): music and game sounds, saved on this device.
   Both screens share one setting: moving either pair moves the other pair too. */
const AUDIO_KEY = 'floppyFoe.audio.v1';

function syncVolumeUi() {
  const m = Math.round(audio.musicVol * 100), s = Math.round(audio.sfxVol * 100);
  for (const node of [el.volMusic, el.volMusicTitle]) if (node) node.value = String(m);
  for (const node of [el.volMusicVal, el.volMusicTitleVal]) if (node) node.textContent = `${m}%`;
  for (const node of [el.volSfx, el.volSfxTitle]) if (node) node.value = String(s);
  for (const node of [el.volSfxVal, el.volSfxTitleVal]) if (node) node.textContent = `${s}%`;
}

function saveAudioSettings() {
  try { localStorage.setItem(AUDIO_KEY, JSON.stringify({ music: audio.musicVol, sfx: audio.sfxVol })); } catch { /* storage can be unavailable */ }
}

function loadAudioSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(AUDIO_KEY) || '{}') || {}; } catch { saved = {}; }
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  audio.setMusicVolume(ok(saved.music) ? saved.music : 1);
  audio.setSfxVolume(ok(saved.sfx) ? saved.sfx : 1);
  syncVolumeUi();
}

for (const slider of [
  { input: el.volMusic, music: true }, { input: el.volMusicTitle, music: true },
  { input: el.volSfx, music: false }, { input: el.volSfxTitle, music: false },
]) {
  if (!slider.input) continue;
  slider.input.addEventListener('input', () => {
    audio.unlock();
    const v = Number(slider.input.value) / 100;
    if (slider.music) audio.setMusicVolume(v);
    else audio.setSfxVolume(v);
    syncVolumeUi();
    saveAudioSettings();
  });
  if (!slider.music) {
    // Play a short sample when the slider is let go, so the new level can be heard.
    slider.input.addEventListener('change', () => { audio.unlock(); audio.buy(); });
  }
}
loadAudioSettings();

wireButton('btnReroll', () => {
  if (game.state !== 'shop') return;
  if (game.rerollShop()) renderShop();
});

wireButton('btnStew', () => {
  if (game.state !== 'shop') return;
  if (game.buyStew()) renderShop();
});

wireButton('btnReplaceCancel', () => closeReplacePicker());
wireButton('btnReplaceConfirm', () => {
  if (!replaceChoice || (replaceChoice.mode !== 'armor' && replaceChoice.mode !== 'weapon')) return;
  const uid = replaceChoice.uid;
  const ok = game.buyOffer(uid, -1, 'main');
  closeReplacePicker();
  if (ok === true) renderShop();
});
wireButton('btnReplaceAlt', () => {
  if (!replaceChoice || replaceChoice.mode !== 'weapon') return;
  const uid = replaceChoice.uid;
  const ok = game.buyOffer(uid, -1, 'off');
  closeReplacePicker();
  if (ok === true) renderShop();
});
wireButton('btnRewardSkip', () => {
  if (game.state === 'reward') game.skipReward();
});
wireButton('btnChestYes', () => acceptChest('main'));
wireButton('btnChestAlt', () => acceptChest('off'));
wireButton('btnChestNo', denyChest);
wireButton('btnMoney', toggleInfiniteMoney);
wireButton('btnPauseMoney', toggleInfiniteMoney);

wireButton('btnCamp', () => {
  audio.unlock();
  openCamp();
});
wireButton('btnCampBack', () => {
  audio.unlock();
  closeCamp();
});

if (el.campGrid) {
  el.campGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.sc-buy');
    if (!btn || btn.disabled) return;
    audio.unlock();
    const ok = game.buyMetaUpgrade(btn.dataset.meta);
    if (ok) renderCamp();
  });
}

el.shopGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.sc-buy');
  if (!btn || btn.disabled) return;
  audio.unlock();
  const uid = btn.dataset.uid;
  const offer = (game.shopOffers || []).find((x) => x.uid === uid);
  const afford = (game.settings && game.settings.infiniteMoney) || game.run.coins >= offer.cost;
  // A new item with every item slot full: ask which piece to drop first.
  if (offer && offer.kind === 'item' && !offer.upgrade) {
    const list = game.run.items;
    if (list.length >= (game.itemSlots ? game.itemSlots() : 3)) {
      if (!afford) { game.audio.deny(); return; }
      openDropPicker('item', uid);
      return;
    }
  }
  // A new weapon: ask first and show the weapon it replaces.
  if (offer && offer.kind === 'weapon' && !offer.upgrade) {
    if (!afford) { game.audio.deny(); return; }
    openWeaponReplace(uid);
    return;
  }
  // A new armor piece for a slot that already holds armor: ask first and
  // show the piece it replaces.
  if (offer && offer.kind === 'armor' && !offer.upgrade) {
    const cur = armorInSlot(game, offer.slot || 'chest');
    if (cur) {
      if (!afford) { game.audio.deny(); return; }
      openArmorReplace(uid);
      return;
    }
  }
  const ok = game.buyOffer(uid);
  if (ok === true) renderShop();
});

if (el.replaceCards) {
  el.replaceCards.addEventListener('click', (e) => {
    const btn = e.target.closest('.rep-pick');
    if (!btn || !replaceChoice || replaceChoice.mode !== 'pick') return;
    audio.unlock();
    const choice = replaceChoice;
    const index = Number(btn.dataset.index);
    closeReplacePicker();
    if (choice.fromChest) game.acceptChest(index);
    else { game.buyOffer(choice.uid, index); renderShop(); }
  });
}

if (el.rewardCards) {
  el.rewardCards.addEventListener('click', (e) => {
    const card = e.target.closest('.boon-card');
    if (!card) return;
    chooseReward(Number(card.dataset.index));
  });
}
// The level summary never advances on a stray click: only its CONTINUE button does.

/* ------------------------------------------------------------------ */
/* Main loop                                                           */
/* ------------------------------------------------------------------ */

let last = performance.now();
let rafId = 0;

// Looping theme for the current screen: menu, tutorial, the shop, the world you are in, or Endless.
function musicFor() {
  const st = game.state;
  if (st === 'title' || st === 'gameover' || st === 'victory') return 'menu';
  if (game.tutorial) return 'tutorial';
  if (st === 'shop') return 'shop';
  if (game.isEndless && game.isEndless()) return 'endless';
  return `world${worldForLevel(game.level || 1).id}`;
}

// Every state except the title, play and wave-clear pauses shows a full-frame
// overlay. Drawing the arena behind it is wasted work (and costs real battery
// on phones), so the renderer rests until play resumes.
function isFrameCovered() {
  const st = game.state;
  if (st === 'title') return campOpen || scoresOpen;
  return st !== 'playing' && st !== 'clearing';
}

let fpsFrames = 0;
let fpsSince = performance.now();

function tickFps(now) {
  fpsFrames++;
  const span = now - fpsSince;
  if (span < 400) return;
  const fps = Math.round((fpsFrames * 1000) / span);
  fpsFrames = 0;
  fpsSince = now;
  if (!el.fps || !DEBUG) return;
  // Touch devices run at 30 FPS on purpose, so 30 is their full-green rate.
  const full = touchMode ? 30 : 60;
  el.fps.textContent = `${fps} FPS`;
  el.fps.className = `fps-badge${fps < full * 0.75 ? ' bad' : fps < full * 0.92 ? ' warn' : ''}`;
}

/** Auto quality: step down when the average frame time stays slow while playing. */
function watchFrameTime(rawMs, dt, targetMs) {
  if (qualityMode !== 'auto' || qualityStep >= QUALITY_LADDER.length - 1) return;
  if (isFrameCovered() || !GAME_STATES[game.state]) return;
  if (document.visibilityState === 'hidden') return;
  if (perfGrace > 0) { perfGrace -= dt; return; }
  // Ignore a single long hitch (tab switch, garbage collection, alt-tab).
  if (rawMs > 250) return;
  perfAcc += rawMs; perfFrames++; perfSpan += dt;
  if (perfSpan < 1.3 || perfFrames < 12) return;
  const avg = perfAcc / perfFrames;
  perfAcc = 0; perfFrames = 0; perfSpan = 0;
  // A paced frame loop has a planned wait between frames: compare against the
  // target interval, not a fixed 60 FPS budget.
  const slowMs = targetMs > 0 ? Math.max(29, targetMs * 1.45) : 29;
  if (avg > slowMs) {
    qualityStep++;
    resetPerfWatch(2.8);
    applyQuality();
  }
}

/** Frame interval for this screen. Touch devices run at 30 FPS in play and
 *  20 FPS on menus; other devices run at the display rate in play and 30 FPS
 *  on menus. Lower rates cut CPU and GPU work, which saves phone battery. */
function frameIntervalMs() {
  const inPlay = game.state === 'playing' || game.state === 'clearing';
  if (touchMode) return inPlay ? 1000 / 30 : 1000 / 20;
  return inPlay ? 0 : 1000 / 30;
}

function stopLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

function startLoop() {
  if (rafId || document.hidden) return;
  last = performance.now();
  fpsFrames = 0;
  fpsSince = last;
  rafId = requestAnimationFrame(loop);
}

function loop(now) {
  rafId = 0;
  if (document.hidden) return;
  const targetMs = frameIntervalMs();
  // Pace before any game, HUD or drawing work. A skipped frame only asks for
  // the next animation frame; a work frame gets the full elapsed dt so game
  // speed stays the same on 60, 90, 120 and 144 Hz screens.
  if (targetMs > 0 && now - last < targetMs - 1) {
    rafId = requestAnimationFrame(loop);
    return;
  }
  // Keep the game running at true speed down to 20 FPS. The old 0.034 cap made
  // phones that dip below 30 FPS run in slow motion after a busy frame.
  const rawMs = Math.max(0.001, now - last);
  const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));
  last = now;
  tickFps(now);
  watchFrameTime(rawMs, dt, targetMs);

  const k = keys;
  let moveX = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  let moveY = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  if (touch.joyId !== null) {
    moveX = touch.joyX;
    moveY = touch.joyY;
  } else {
    const kbLen = Math.hypot(moveX, moveY);
    if (kbLen > 1) { moveX /= kbLen; moveY /= kbLen; }
  }
  const cw = mouse.left || k.has('KeyJ');
  const ccw = mouse.right || k.has('KeyL');
  let swingDir = 0;
  if (GAME_STATES[game.state]) {
    if (cw && !ccw) swingDir = 1;
    else if (ccw && !cw) swingDir = -1;
  }
  const dash = dashQueued;
  dashQueued = false;

  game.frame(dt, { moveX, moveY, swingDir, dash });
  if (!isFrameCovered()) renderer.render();
  updateHud();

  // Music: pick the theme for this screen and keep the scheduler fed.
  const wantMusic = musicFor();
  if (ui.music !== wantMusic) { ui.music = wantMusic; audio.setMusic(wantMusic); }
  audio.updateMusic();

  // Autosave during play: a refresh loses at most a few seconds of the wave.
  if (GAME_STATES[game.state]) {
    ui.saveT = (ui.saveT || 0) + dt;
    if (ui.saveT >= 6) { ui.saveT = 0; game.saveRun(); }
  } else if (ui.saveT) {
    ui.saveT = 0;
  }

  rafId = requestAnimationFrame(loop);
}

// Handy for debugging in the browser console.
window.__floppyFoe = {
  game, renderer, audio, toggleFullscreen, cycleQuality,
  get touchMode() { return touchMode; },
  get quality() { return { mode: qualityMode, step: qualityStep, tier: renderer.tier, scale: renderer.resScale, dpr: renderer.dpr }; },
};
syncOrientation();

startLoop();
