// Tiny procedural sound effects and looping music. No audio files needed.
import { MusicBox, TRACKS } from './music.js';

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.last = {};
    this.noiseBuf = null;
    this.musicBus = null;
    this.music = null;
    this.musicWanted = '';
    this.pageActive = true; // false while the page is hidden: audio sleeps
    this.sfxVol = 1;   // game sound volume, 0..1 (1 = the default mix)
    this.musicVol = 1; // music volume, 0..1 (1 = the default mix)
  }

  static clampVol(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  /** Game sound volume, 0..1. Saves nothing here: the caller stores it. */
  setSfxVolume(v) {
    this.sfxVol = Sfx.clampVol(v);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.32 * this.sfxVol;
    return this.sfxVol;
  }

  /** Music volume, 0..1. */
  setMusicVolume(v) {
    this.musicVol = Sfx.clampVol(v);
    if (this.musicBus) this.musicBus.gain.value = 0.6 * this.musicVol;
    return this.musicVol;
  }

  ensure() {
    if (this.ctx) {
      this.resumeAudio();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32 * this.sfxVol;
      this.master.connect(this.ctx.destination);
      // Music has its own bus under the master gain, so mute silences it too.
      // A gentle high shelf at 4.2 kHz pulls down the harshest top end of all
      // music notes and cymbals so long loops stay easy to listen to.
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.6 * this.musicVol;
      const shelf = this.ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 4200;
      shelf.gain.value = -6;
      this.musicBus.connect(shelf);
      shelf.connect(this.master);
      this.music = new MusicBox(this.ctx, this.musicBus);
      if (this.musicWanted && TRACKS[this.musicWanted]) this.music.play(this.musicWanted);
      // Created while muted or hidden: keep the context asleep until needed.
      if (this.muted || !this.pageActive) this.suspendAudio();
    } catch {
      return false;
    }
    return true;
  }

  /** Ask for the looping theme that should play now (menu, tutorial, shop, world1..6, endless). */
  setMusic(id) {
    if (this.musicWanted === id) return;
    this.musicWanted = id;
    if (this.music && TRACKS[id]) this.music.play(id);
  }

  /** Call every frame to keep the music scheduler fed. */
  updateMusic() {
    if (!this.music) return;
    if (this.muted || !this.pageActive) return;
    this.music.tick();
  }

  unlock() {
    if (!this.ensure()) return;
    this.resumeAudio();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.32 * this.sfxVol;
    // A muted context has nothing to play: suspend it to stop all audio work.
    if (m) this.suspendAudio(); else this.resumeAudio();
  }

  toggle() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Sleep Web Audio while the page is hidden; wake it when the page returns. */
  setPageActive(active) {
    this.pageActive = !!active;
    if (this.pageActive) this.resumeAudio(); else this.suspendAudio();
  }

  suspendAudio() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resumeAudio() {
    if (!this.ctx || this.muted || !this.pageActive) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  throttle(name, ms) {
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < ms) return true;
    this.last[name] = now;
    return false;
  }

  tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
    if (this.muted || !this.ensure()) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise(dur, vol = 0.4, freq = 900, q = 0.8, delay = 0, type = 'lowpass') {
    if (this.muted || !this.ensure()) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    // One shared white-noise buffer is made once and reused: no buffer
    // allocation or fill on every swing and hit (this caused hitches on phones).
    if (!this.noiseBuf) {
      const blen = Math.floor(c.sampleRate * 1.5);
      this.noiseBuf = c.createBuffer(1, blen, c.sampleRate);
      const bdata = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < blen; i++) bdata[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const offset = Math.random() * Math.max(0, 1.5 - dur - 0.02);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0, offset, dur + 0.05);
  }

  hit(power = 0.5, axe = false) {
    if (this.throttle('hit', 45)) return;
    const p = Math.max(0.2, Math.min(1, power));
    // Weighty, layered impact: low thump + body tone + noise crack + bright ping.
    this.tone(axe ? 150 : 190, 0.11, 'triangle', 0.32 + p * 0.24, axe ? 55 : 75);
    this.tone(axe ? 62 : 78, 0.15 + p * 0.05, 'sine', 0.20 + p * 0.16, 38);
    this.noise(0.06 + p * 0.05, 0.18 + p * 0.2, axe ? 680 : 1150, 0.9);
    this.noise(0.03, 0.10 + p * 0.05, 3200, 2.2, 0, 'highpass');
    if (p > 0.72) this.tone(640 + p * 320, 0.1, 'square', 0.07, 280, 0.012);
    if (p > 0.9) this.tone(1480, 0.15, 'sine', 0.08, 2100, 0.02);
  }

  crit() {
    this.tone(760, 0.07, 'square', 0.10, 1220);
    this.tone(1180, 0.12, 'triangle', 0.16, 1880, 0.012);
    this.tone(2320, 0.19, 'sine', 0.10, 2900, 0.035);
    this.noise(0.08, 0.15, 4200, 2.5, 0, 'highpass');
  }

  kill(heavy = 0.4) {
    if (this.throttle('kill', 50)) return;
    const k = Math.max(0.2, Math.min(1, heavy));
    this.tone(235 + k * 45, 0.18, 'sawtooth', 0.15 + k * 0.08, 65);
    this.tone(72, 0.22 + k * 0.08, 'sine', 0.18 + k * 0.14, 40);
    this.noise(0.16 + k * 0.1, 0.2 + k * 0.08, 520 + 400 * k, 0.8);
    if (k > 0.6) {
      this.noise(0.14, 0.13, 1900, 1.1, 0, 'bandpass');
      this.tone(880, 0.18, 'triangle', 0.08, 420, 0.02);
    }
  }

  /** Soft alternating footfall for movement. */
  step(right = true) {
    if (this.throttle('step', 140)) return;
    const f = right ? 1 : 0.86;
    this.noise(0.045, 0.04, 185 * f, 1.1, 0, 'lowpass');
    this.tone(68 * f, 0.055, 'sine', 0.04, 42);
  }

  hurt() {
    this.tone(260, 0.18, 'square', 0.22, 90);
    this.tone(130, 0.22, 'triangle', 0.26, 60);
    this.noise(0.12, 0.22, 500, 0.8);
  }

  hilt() {
    if (this.throttle('hilt', 80)) return;
    this.tone(170, 0.12, 'square', 0.2, 80);
    this.noise(0.08, 0.2, 750, 1);
  }

  clang() {
    this.tone(1240, 0.22, 'square', 0.13, 660);
    this.tone(1880, 0.32, 'triangle', 0.16, 900);
    this.tone(640, 0.2, 'sine', 0.16, 420);
    this.noise(0.12, 0.18, 2800, 2);
  }

  parry() {
    if (this.throttle('parry', 40)) return;
    this.tone(980, 0.1, 'triangle', 0.23, 1560);
    this.tone(1960, 0.16, 'sine', 0.12, 2400, 0.015);
    this.noise(0.05, 0.12, 4000, 2, 0, 'highpass');
  }

  coin() {
    if (this.throttle('coin', 55)) return;
    this.tone(1175, 0.08, 'square', 0.09, 1568);
    this.tone(1760, 0.12, 'sine', 0.1, 2093, 0.045);
  }

  xp() {
    if (this.throttle('xp', 50)) return;
    this.tone(880, 0.07, 'sine', 0.08, 1320);
  }

  powerup() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.19, null, i * 0.065));
  }

  levelup() {
    [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.2, null, i * 0.075));
    this.noise(0.4, 0.06, 6000, 1, 0.2, 'highpass');
  }

  buy() {
    this.tone(660, 0.1, 'triangle', 0.18, 880);
    this.tone(1320, 0.14, 'sine', 0.14, 1760, 0.06);
  }

  deny() {
    this.tone(180, 0.12, 'square', 0.12, 120);
  }

  swing() {
    if (this.throttle('swing', 420)) return;
    this.noise(0.2, 0.1, 520, 1.4, 0, 'bandpass');
  }

  dash() {
    if (this.throttle('dash', 100)) return;
    // Layered whoosh: a rising body sweep, an airy band-pass rush and a sharp top hiss.
    this.tone(190, 0.2, 'sine', 0.18, 640);
    this.tone(440, 0.1, 'triangle', 0.08, 1080, 0.02);
    this.noise(0.24, 0.24, 1250, 1.3, 0, 'bandpass');
    this.noise(0.12, 0.13, 3600, 1.8, 0, 'highpass');
  }

  /** Light landing puff as the dash burst ends. */
  dashEnd() {
    if (this.throttle('dashEnd', 60)) return;
    this.tone(250, 0.1, 'sine', 0.08, 130);
    this.noise(0.1, 0.09, 720, 1.2, 0, 'lowpass');
  }

  /** Bladestep cut through a foe. */
  slice() {
    if (this.throttle('slice', 50)) return;
    this.noise(0.12, 0.22, 2600, 1.6, 0, 'bandpass');
    this.noise(0.08, 0.1, 5200, 2, 0.01, 'highpass');
    this.tone(640, 0.12, 'triangle', 0.1, 220);
  }

  telegraph(boss = false) {
    if (this.throttle(boss ? 'teleBoss' : 'tele', boss ? 250 : 110)) return;
    if (boss) {
      this.tone(96, 0.4, 'sawtooth', 0.24, 58);
      this.noise(0.3, 0.16, 420, 0.8);
    } else {
      this.tone(520, 0.08, 'triangle', 0.07, 720);
    }
  }

  shoot() {
    if (this.throttle('shoot', 80)) return;
    this.noise(0.12, 0.16, 1800, 1.2, 0, 'bandpass');
    this.tone(330, 0.1, 'triangle', 0.1, 640);
  }

  cast() {
    if (this.throttle('cast', 80)) return;
    this.tone(360, 0.22, 'sine', 0.13, 720);
    this.tone(540, 0.2, 'triangle', 0.08, 900, 0.04);
  }

  quake() {
    this.tone(70, 0.6, 'sawtooth', 0.36, 34);
    this.noise(0.55, 0.4, 300, 0.7);
  }

  slam() {
    if (this.throttle('slam', 100)) return;
    this.tone(110, 0.24, 'triangle', 0.25, 48);
    this.noise(0.18, 0.24, 360, 0.8);
  }

  bossDown() {
    [196, 164, 130, 98, 65].forEach((f, i) => this.tone(f, 0.34, 'sawtooth', 0.24, f * 0.6, i * 0.1));
    this.noise(0.7, 0.4, 320, 0.7, 0.2);
  }

  waveClear() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.26, 'triangle', 0.2, null, i * 0.09));
    this.tone(1318, 0.5, 'sine', 0.15, null, 0.36);
  }

  gameover() {
    [392, 349, 294, 220, 165].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.2, f * 0.85, i * 0.16));
  }
}
