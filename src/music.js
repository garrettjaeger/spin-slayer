/* ------------------------------------------------------------------ */
/* Music: a tiny step sequencer that plays looping theme songs made     */
/* from Web Audio oscillators and noise. No audio files are needed.     */
/*                                                                      */
/* Track format (step = one 16th note, 16 steps per bar):              */
/*   bpm, root (MIDI note of scale degree 0), scale name,              */
/*   chords: 8 bars, each "<degree><quality>" e.g. '0m' = minor root   */
/*   sections: { NAME: { lead, drums, bass, arp, pad, crash } },        */
/*     lead  = 8 bars of tokens, one per step: '.' rest, '-' hold,     */
/*             '0'-'9' / 'a'-'z' = scale degree (10 + letter)          */
/*     drums = 1 bar: k kick, s snare, h hat, o open hat, c crash,     */
/*             t low tom, m mid tom, r rim                             */
/*     bass  = 1 bar: r root, o octave up, x octave down, g fifth,     */
/*             f third, '7' fifth+octave? plain 7 semitones, '.' rest  */
/*     arp   = 1 bar of chord-tone numbers (0..5) played on a bell      */
/*   form: list of section names. Each entry is 8 bars. A section that */
/*         appears a second time plays the lead an octave higher       */
/*         (when repeatShift is set) and uses leadWave2, so the loop    */
/*         changes color as it goes.                                   */
/* ------------------------------------------------------------------ */

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
  phryg: [0, 1, 3, 5, 7, 8, 10],
};

const QUAL = { m: [0, 3, 7], M: [0, 4, 7], 7: [0, 4, 7, 10], 5: [0, 7, 12], s: [0, 5, 7] };

function degOf(ch) {
  const c = ch.charCodeAt(0);
  if (c >= 48 && c <= 57) return c - 48;
  if (c >= 97 && c <= 122) return 10 + (c - 97);
  if (c >= 65 && c <= 90) return 10 + (c - 65);
  return 0;
}
function clean(str) { return String(str || '').replace(/[\s|]+/g, ''); }
function parseChord(tok) {
  const q = tok.slice(-1);
  return { deg: degOf(tok[0]), q: QUAL[q] ? q : 'm' };
}
/** One lead token: '.', '-', a single letter for degrees 0-9?
 *  No: single digits 0-9, or a whole number like 10, 12, 13 (one step each). */
function tokDeg(tok) {
  if (/^[0-9]+$/.test(tok)) return parseInt(tok, 10);
  return degOf(tok[0]);
}
/** Lead string -> array (one item per step) of { deg, len } at note starts, else null. */
function parseLead(str) {
  const toks = String(str || '').split(/[\s|]+/).filter(Boolean);
  const out = new Array(toks.length).fill(null);
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    if (tk === '.' || tk === '-') continue;
    let len = 1;
    while (i + len < toks.length && toks[i + len] === '-') len++;
    out[i] = { deg: tokDeg(tk), len };
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Tracks: one theme for the menu, the tutorial, the shop, six worlds  */
/* and Endless.                                                        */
/* High notes are kept soft without bending the tune: the lead and the arp   */
/* move by whole octaves (never clamp single notes, which lands them on     */
/* out-of-key pitches), and square/saw waves use low lowpass cutoffs so    */
/* their upper harmonics do not turn harsh.                                */
/* ------------------------------------------------------------------ */

const T = {};

// MAIN MENU: "Spin Slayer". Heroic, catchy, 64 bars (~2 min 20 s) before it loops.
T.menu = {
  bpm: 112, root: 62, scale: 'dorian', leadWave: 'square', leadWave2: 'sawtooth', leadVol: 0.13, leadCutoff: 1700,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.3, arpWave: 'triangle', arpVol: 0.055, arpOct: 1,
  chords: ['0m', '0m', '3M', '6M', '0m', '2M', '3M', '6M'],
  form: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `7 . 7 . 9 . 7 . 5 . 4 . 5 . - . | 4 . 2 . 4 . 5 . 4 . - . - . . . | 5 . 5 . 7 . 5 . 4 . 2 . 0 . 2 . | 4 . - . - . . . 2 . 4 . 5 . - . |
             7 . 7 . 9 . 7 . 5 . 4 . 5 . - . | 7 . 9 . 7 . 5 . 4 . - . 2 . . . | 5 . 4 . 2 . 4 . 5 . 7 . 5 . 4 . | 2 . - . 4 . - . 0 . - . - . . .`,
      drums: `k . h . s . h . k . k . s . h .`,
      bass: `r . - . r . r . r . - . g . r .`,
    },
    B: {
      crash: true,
      lead: `9 . 9 . 7 . 9 . 10 . 9 . 7 . 5 . | 7 . 5 . 4 . 5 . 7 . - . - . . . | 9 . 9 . 7 . 9 . 10 . 9 . 7 . 5 . | 4 . 5 . 7 . 8 . 7 . - . - . . . |
             5 . 7 . 9 . 7 . 5 . 4 . 2 . 4 . | 5 . 7 . 9 . 10 . 9 . - . 7 . . . | 7 . 9 . 7 . 5 . 4 . 2 . 4 . 5 . | 2 . - . 0 . - . - . . . . . . .`,
      drums: `k . h . s . h . k . k . s . o .`,
      bass: `r . r . - . r . r . r . - . g .`,
    },
    C: {
      pad: true,
      lead: `- - - - 7 . - . 5 . - . - . . . | - - - - 4 . - . 2 . - . - . . . | 5 . - . - . 7 . - . 5 . 4 . - . | 2 . - . - . - . 4 . - . - . . . |
             - - - - 7 . - . 9 . - . 7 . - . | 5 . - . - . 5 . - . 4 . 2 . - . | 4 . - . 5 . - . 7 . - . 5 . - . | 4 . - . 2 . - . 0 . - . - . . .`,
      drums: `k . . . h . . . s . . . h . . .`,
      bass: `r . - . - . - . r . - . - . g .`,
      arp: `0 . 1 . 2 . 1 . 3 . 2 . 1 . 2 .`,
    },
  },
};

// TUTORIAL: "First Spin". Simple and friendly, 32 bars.
T.tutorial = {
  bpm: 96, root: 60, scale: 'major', leadWave: 'triangle', leadWave2: 'sine', leadVol: 0.14, leadCutoff: 2600,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.24, arpWave: 'sine', arpVol: 0.045, arpOct: 1,
  chords: ['0M', '0M', '3M', '3M', '0M', '0M', '4M', '4M'],
  form: ['A', 'A', 'B', 'A'],
  sections: {
    A: {
      lead: `2 . 2 . 4 . 2 . 1 . 0 . 1 . - . | 0 . 1 . 2 . 1 . 0 . - . - . . . | 2 . 2 . 4 . 2 . 1 . 0 . 1 . - . | 4 . 3 . 2 . 1 . 2 . - . - . . . |
             3 . 3 . 4 . 3 . 2 . 1 . 2 . - . | 2 . 1 . 0 . 1 . 2 . - . 4 . . . | 2 . 2 . 4 . 2 . 1 . 0 . 1 . - . | 0 . - . 1 . 2 . 0 . - . - . . .`,
      drums: `k . . . h . . . s . . . h . . .`,
      bass: `r . - . - . r . - . - . g . - .`,
    },
    B: {
      pad: true,
      lead: `4 . - . 4 . 3 . 2 . 3 . 4 . - . | 3 . - . 3 . 2 . 1 . 2 . 3 . - . | 2 . 2 . 4 . 2 . 1 . 0 . 1 . - . | 0 . 1 . 2 . 0 . - . - . - . . . |
             4 . - . 4 . 3 . 2 . 3 . 4 . - . | 3 . - . 3 . 2 . 1 . 2 . 3 . - . | 2 . 1 . 0 . 1 . 2 . 4 . 2 . 1 . | 0 . - . - . 1 . 2 . - . 0 . - .`,
      drums: `k . h . . . h . s . h . . . h .`,
      bass: `r . - . r . - . - . g . - . r .`,
      arp: `0 . 1 . 2 . 3 . 2 . 1 . 2 . 3 .`,
    },
  },
};

// WORLD 1, The Green Gate: bouncy goblin folk march. Soft triangle lead; the
// old square lead + square arp were too shrill in their upper octave.
T.world1 = {
  bpm: 128, root: 62, scale: 'mixo', leadWave: 'triangle', leadWave2: 'square', leadVol: 0.12, leadCutoff: 1400, leadMax: 81,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.3, arpWave: 'sine', arpVol: 0.032, arpOct: 1, arpCutoff: 2200,
  chords: ['0M', '4m', '5m', '0M', '0M', '4m', '6M', '5m'],
  form: ['A', 'A', 'B', 'A', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `7 . 9 . 7 . 4 . 5 . 4 . 2 . 0 . | 2 . 4 . 5 . 4 . 2 . - . 4 . - . | 7 . 9 . 7 . 4 . 5 . 7 . 9 . 7 . | 5 . 4 . 2 . 4 . 5 . - . - . . . |
             7 . 9 . 7 . 4 . 5 . 4 . 2 . 0 . | 2 . 4 . 5 . 7 . 9 . - . 7 . 5 . | 9 . 7 . 5 . 4 . 5 . 4 . 2 . 4 . | 0 . - . 2 . - . 0 . - . - . . .`,
      drums: `k . h . s . h k k . h . s . h .`,
      bass: `r . - r r . - . g . - r r . o .`,
      arp: `0 2 1 2 0 2 1 2 0 2 1 2 0 2 1 2`,
    },
    B: {
      crash: true,
      lead: `9 . - . 9 . 7 . 9 . 10 . 9 . 7 . | 5 . - . 5 . 7 . 5 . 4 . 5 . - . | 9 . - . 9 . 7 . 9 . 10 . 9 . 7 . | 4 . 5 . 7 . 9 . 7 . - . - . . . |
             7 . 9 . 10 . 9 . 7 . 5 . 4 . 5 . | 7 . 9 . 7 . 5 . 4 . 2 . 4 . - . | 9 . 7 . 5 . 4 . 5 . 7 . 9 . 10 . | 9 . - . 7 . - . 0 . - . - . . .`,
      drums: `k . h k s . h . k . h k s . o .`,
      bass: `r . r . - r r . g . r . - r o .`,
    },
  },
};

// WORLD 2, The Rotting Mire: slow, muddy swamp blues.
T.world2 = {
  bpm: 96, root: 64, scale: 'minor', leadWave: 'triangle', leadWave2: 'sawtooth', leadVol: 0.135, leadCutoff: 1300,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.32, arpWave: 'sine', arpVol: 0.06, arpOct: 1,
  chords: ['0m', '0m', '5M', '5M', '0m', '0m', '6M', '3m'],
  form: ['A', 'A', 'B', 'A', 'A', 'B'],
  sections: {
    A: {
      pad: true,
      lead: `4 . - . 4 . 5 . 4 . 2 . 0 . - . | - . - . 2 . 4 . 2 . - . - . . . | 7 . - . 7 . 5 . 4 . 5 . 4 . - . | 2 . - . 4 . 2 . 0 . - . - . . . |
             4 . - . 4 . 5 . 4 . 2 . 0 . - . | - . - . 2 . 4 . 5 . 4 . - . - . | 6 . - . 5 . 4 . 3 . 4 . 5 . - . | 4 . - . 2 . - . 0 . - . - . . .`,
      drums: `k . . h s . . h k . k . s . . h`,
      bass: `r . - . - . r . - . r . - . g .`,
      arp: `0 - 2 - 1 - 2 - 0 - 2 - 1 - 2 -`,
    },
    B: {
      pad: true,
      lead: `9 . - . 7 . 5 . 4 . - . 5 . - . | 7 . - . 5 . 4 . 2 . - . 4 . - . | 9 . - . 7 . 5 . 4 . 5 . 7 . - . | 5 . - . 4 . - . 2 . - . - . . . |
             4 . - . 4 . 5 . 4 . 2 . 0 . - . | 2 . - . 4 . 5 . 4 . - . 2 . - . | 6 . - . 5 . 4 . 3 . 4 . 5 . 7 . | 4 . - . 2 . - . 0 . - . - . . .`,
      drums: `k . h . s . h . k . h . s . o .`,
      bass: `r . - r - . r . - . g . - r o .`,
    },
  },
};

// WORLD 3, The Iron Keep: stomping iron march.
T.world3 = {
  bpm: 132, root: 57, scale: 'phryg', leadWave: 'sawtooth', leadWave2: 'square', leadVol: 0.12, leadCutoff: 1300,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.32, arpWave: 'triangle', arpVol: 0.03, arpOct: 1, arpCutoff: 2200,
  chords: ['0m', '0m', '6m', '6m', '0m', '0m', '5M', '6m'],
  form: ['A', 'A', 'B', 'A', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `0 . 0 . 7 . 0 . 4 . 3 . 4 . - . | 3 . 2 . 1 . 0 . 1 . - . 0 . - . | 0 . 0 . 7 . 0 . 4 . 3 . 4 . - . | 5 . 4 . 3 . 2 . 3 . - . 0 . - . |
             7 . 7 . 8 . 7 . 4 . 3 . 4 . - . | 3 . 2 . 1 . 0 . 1 . 2 . 3 . - . | 5 . 4 . 3 . 4 . 5 . 6 . 5 . 4 . | 3 . - . 2 . 1 . 0 . - . - . . .`,
      drums: `k . h . s . h . k k h . s . h .`,
      bass: `r r . - r r . - r r . - g . r .`,
    },
    B: {
      crash: true,
      lead: `7 . - . 7 . 6 . 5 . - . 4 . - . | 5 . - . 4 . 3 . 2 . - . 0 . - . | 7 . - . 7 . 6 . 5 . 4 . 3 . - . | 4 . - . 3 . 2 . 1 . - . 0 . - . |
             7 . 8 . 7 . 5 . 6 . 7 . 6 . 5 . | 4 . 5 . 4 . 3 . 2 . 3 . 4 . - . | 5 . 6 . 7 . 8 . 7 . 6 . 5 . 6 . | 7 . - . 4 . - . 0 . - . - . . .`,
      drums: `k . h k s . h . k . h k s . o .`,
      bass: `r r . r r . r r . - g r r . o .`,
    },
  },
};

// WORLD 4, The Grave Hollow: slow, eerie bell music.
T.world4 = {
  bpm: 102, root: 62, scale: 'minor', leadWave: 'triangle', leadWave2: 'sine', leadVol: 0.13, leadCutoff: 1800,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.28, arpWave: 'triangle', arpVol: 0.06, arpOct: 1,
  chords: ['0m', '0m', '5M', '5M', '3m', '3m', '6M', '6M'],
  form: ['A', 'A', 'B', 'A', 'A', 'B'],
  sections: {
    A: {
      pad: true,
      lead: `7 . - . . . 6 . - . 5 . - . 4 . | 5 . - . - . . . 4 . - . 2 . - . | 7 . - . . . 8 . - . 7 . - . 6 . | 5 . - . - . 4 . - . 5 . - . - . |
             7 . - . . . 6 . - . 5 . - . 4 . | 3 . - . 4 . - . 5 . - . 4 . - . | 6 . - . 7 . - . 8 . - . 7 . - . | 5 . - . 4 . - . 2 . - . 0 . - .`,
      drums: `k . . . h . . . s . . . h . . .`,
      bass: `r . - - - . r . - - - . g . - .`,
      arp: `0 . 2 . 1 . 2 . 3 . 2 . 1 . 2 .`,
    },
    B: {
      pad: true,
      lead: `9 . - . - . 7 . - . 5 . - . 7 . | 8 . - . 7 . - . 5 . - . 4 . - . | 9 . - . - . 7 . - . 5 . - . 8 . | 6 . - . 5 . - . 4 . - . 2 . - . |
             7 . - . 9 . - . 8 . - . 7 . - . | 5 . - . 6 . - . 7 . - . 5 . - . | 4 . - . 5 . - . 6 . - . 7 . - . | 5 . - . 4 . - . 0 . - . - . . .`,
      drums: `k . . h s . . . k . h . s . . o`,
      bass: `r . - - - . r . - - r . g . - .`,
      arp: `0 . 1 . 2 . 1 . 3 . 2 . 3 . 2 .`,
    },
  },
};

// WORLD 5, The Ember Citadel: fast and fiery.
T.world5 = {
  bpm: 140, root: 55, scale: 'minor', leadWave: 'sawtooth', leadWave2: 'square', leadVol: 0.115, leadCutoff: 1500,
  repeatShift: 12, bassOct: -1, bassWave: 'triangle', bassVol: 0.3, arpWave: 'triangle', arpVol: 0.035, arpOct: 1, arpCutoff: 2200,
  chords: ['0m', '0m', '5M', '6M', '0m', '0m', '3m', '4m'],
  form: ['A', 'A', 'B', 'A', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `7 . 7 . 9 . 7 . 5 . 4 . 5 . 7 . | 6 . 5 . 4 . 5 . 4 . 2 . 0 . - . | 7 . 7 . 9 . 7 . 5 . 4 . 5 . 7 . | 9 . 8 . 7 . 5 . 4 . - . 5 . - . |
             7 . 7 . 9 . 7 . 5 . 4 . 5 . 7 . | 6 . 5 . 4 . 5 . 7 . 9 . 8 . - . | 9 . 7 . 8 . 7 . 5 . 7 . 9 . 10 . | 9 . - . 7 . 5 . 0 . - . - . . .`,
      drums: `k . h k s . h . k k h . s . h k`,
      bass: `r . r . - r . r . r . - g . r .`,
      arp: `0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 3`,
    },
    B: {
      crash: true,
      lead: `5 . 7 . 9 . 10 . 9 . 7 . 9 . - . | 7 . 5 . 4 . 5 . 7 . - . 5 . 4 . | 5 . 7 . 9 . 10 . 9 . 7 . 9 . - . | 10 . 9 . 7 . 5 . 4 . - . 0 . - . |
             7 . 9 . 7 . 5 . 4 . 5 . 7 . 9 . | 10 . 9 . 7 . 9 . 10 . - . 9 . 7 . | 9 . 7 . 5 . 7 . 9 . 10 . 9 . 7 . | 9 . - . 5 . - . 0 . - . - . . .`,
      drums: `k . h k s . h . k . h k s . o .`,
      bass: `r . r r - r . r . r . - g . r o`,
    },
  },
};

// WORLD 6, The Pit Eternal: final boss theme. Long, heavy and fast.
T.world6 = {
  bpm: 150, root: 60, scale: 'minor', leadWave: 'sawtooth', leadWave2: 'square', leadVol: 0.115, leadCutoff: 1400,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.33, arpWave: 'triangle', arpVol: 0.035, arpOct: 1, arpCutoff: 2200,
  chords: ['0m', '0m', '5M', '6M', '3m', '4m', '5M', '6M'],
  form: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `7 . 9 . 7 . 9 . 10 . 9 . 7 . 5 . | 7 . 5 . 4 . 5 . 7 . - . 9 . 7 . | 7 . 9 . 7 . 9 . 10 . 11 . 10 . 9 . | 8 . 7 . 5 . 4 . 5 . 7 . 5 . 4 . |
             7 . 9 . 7 . 9 . 10 . 9 . 7 . 5 . | 7 . 5 . 4 . 5 . 7 . 9 . 10 . 9 . | 11 . 10 . 9 . 10 . 11 . 12 . 11 . 10 . | 9 . - . 7 . - . 0 . - . - . . .`,
      drums: `k . h k s . h k k . h k s . h .`,
      bass: `r r . r r . r r r . r g . r . r`,
      arp: `0 1 2 3 2 1 0 1 2 3 2 1 0 1 2 1`,
    },
    B: {
      crash: true,
      lead: `12 . 11 . 10 . 9 . 10 . 11 . 10 . 9 . | 7 . 9 . 10 . 9 . 7 . 5 . 7 . - . | 12 . 11 . 10 . 9 . 10 . 11 . 12 . 13 . | 12 . - . 9 . - . 7 . - . 0 . - . |
             9 . 10 . 9 . 7 . 5 . 4 . 5 . 7 . | 9 . 10 . 11 . 10 . 9 . 7 . 9 . - . | 10 . 9 . 8 . 9 . 10 . 12 . 10 . 9 . | 7 . 9 . 7 . 5 . 0 . - . - . . .`,
      drums: `k k h k s . h k k . h k s . o k`,
      bass: `r r . r r . r r . r g . r . r .`,
    },
    C: {
      crash: true,
      pad: true,
      lead: `7 . - . 5 . - . 4 . - . 5 . - . | 7 . - . 9 . - . 10 . - . 9 . - . | 7 . - . 5 . - . 4 . - . 5 . - . | 7 . - . 4 . - . 0 . - . - . . . |
             7 . - . 5 . - . 4 . - . 5 . - . | 7 . - . 9 . - . 10 . - . 9 . - . | 12 . - . 10 . - . 9 . - . 7 . - . | 4 . - . 2 . - . 0 . - . - . . .`,
      drums: `k . . . k . . . s . . . s . s .`,
      bass: `r . - - r . - - r . - - g . - r`,
      arp: `0 . 2 . 1 . 2 . 3 . 2 . 1 . 2 .`,
    },
  },
};

// ENDLESS: "No End". A fast arcade chase that keeps moving.
T.endless = {
  bpm: 146, root: 64, scale: 'minor', leadWave: 'square', leadWave2: 'square', leadVol: 0.11, leadCutoff: 1600,
  repeatShift: 12, bassOct: -2, bassWave: 'triangle', bassVol: 0.31, arpWave: 'triangle', arpVol: 0.05, arpOct: 1,
  chords: ['0m', '0m', '6M', '6M', '5M', '5M', '6M', '6M'],
  form: ['A', 'A', 'B', 'A', 'A', 'B', 'A', 'B'],
  sections: {
    A: {
      crash: true,
      lead: `7 . 9 . 10 . 9 . 7 . 5 . 4 . 5 . | 7 . 9 . 7 . 5 . 4 . 2 . 0 . 2 . | 7 . 9 . 10 . 9 . 12 . 10 . 9 . 7 . | 10 . 9 . 7 . 5 . 4 . - . 0 . - . |
             7 . 9 . 10 . 9 . 7 . 5 . 4 . 5 . | 7 . 9 . 10 . 12 . 10 . 9 . 7 . 5 . | 9 . 10 . 9 . 7 . 5 . 4 . 5 . 7 . | 9 . - . 7 . - . 0 . - . - . . .`,
      drums: `k . h k s . h k k k h . s . h k`,
      bass: `r . r r . r . r r . r r . g . r`,
      arp: `0 2 1 2 3 2 1 2 0 2 1 2 3 2 1 2`,
    },
    B: {
      crash: true,
      lead: `12 . - . 10 . - . 9 . - . 7 . - . | 9 . - . 10 . - . 9 . 7 . 5 . - . | 12 . - . 10 . - . 9 . 10 . 12 . 13 . | 12 . - . 9 . - . 7 . - . 0 . - . |
             7 . 9 . 12 . 9 . 10 . 12 . 10 . 9 . | 7 . 9 . 10 . 9 . 7 . 5 . 4 . 5 . | 9 . 10 . 12 . 10 . 9 . 10 . 12 . 13 . | 12 . - . 10 . - . 9 . 7 . 0 . - .`,
      drums: `k . h k s . h k k . h k s . o k`,
      bass: `r . r r . r . r r . r r . g . r`,
      arp: `0 2 1 2 3 2 1 2 0 2 1 2 3 2 1 2`,
    },
  },
};

// SHOP: "Calm Market". A slow, warm, easy loop for browsing and buying:
// soft triangle melody, sine arpeggio, gentle pad, no crash and no square waves.
T.shop = {
  bpm: 84, root: 60, scale: 'major', leadWave: 'triangle', leadWave2: 'sine', leadVol: 0.12, leadCutoff: 1800, leadMax: 76,
  repeatShift: 0, bassOct: -2, bassWave: 'sine', bassVol: 0.27, arpWave: 'sine', arpVol: 0.034, arpOct: 1, arpCutoff: 2200, padVol: 0.055,
  chords: ['0M', '5m', '3M', '4M', '0M', '5m', '3M', '4M'],
  form: ['A', 'A', 'B', 'A'],
  sections: {
    A: {
      pad: true,
      lead: `4 . - . 2 . 4 . 5 . - . - . . . | 3 . - . 5 . 4 . 2 . - . - . . . | 0 . 2 . 4 . 2 . 1 . 0 . - . - . | 2 . - . - . 4 . 5 . - . 3 . - . |
             4 . - . 2 . 4 . 5 . 7 . - . . . | 7 . - . 5 . 4 . 5 . 4 . 2 . - . | 3 . 4 . 5 . 3 . 2 . 1 . 2 . - . | 0 . - . - . 2 . 0 . - . - . . .`,
      drums: `k . . . r . . . k . . h r . . .`,
      bass: `r . - . - . r . - . - . g . - .`,
      arp: `0 . 2 . 3 . 2 . 0 . 2 . 3 . 2 .`,
    },
    B: {
      pad: true,
      lead: `7 . - . 5 . - . 4 . 5 . 7 . - . | 8 . - . 7 . 5 . 4 . - . - . . . | 5 . - . 4 . 2 . 4 . 5 . 7 . - . | 3 . - . 2 . - . 1 . 2 . - . . . |
             7 . - . 5 . - . 4 . 5 . 7 . - . | 8 . - . 9 . 8 . 7 . 5 . - . . . | 4 . 5 . 7 . 5 . 4 . 2 . 4 . - . | 0 . - . - . - . 2 . 0 . - . . .`,
      drums: `k . . h r . . . k . . h r . . h`,
      bass: `r . - . r . - . g . - . r . - .`,
      arp: `0 . 2 . 3 . 2 . 1 . 2 . 3 . 2 .`,
    },
  },
};

export const TRACKS = T;
export const TRACK_NAMES = {
  menu: 'Spin Slayer (Main Theme)',
  tutorial: 'First Spin',
  shop: 'Calm Market',
  world1: 'The Green Gate',
  world2: 'The Rotting Mire',
  world3: 'The Iron Keep',
  world4: 'The Grave Hollow',
  world5: 'The Ember Citadel',
  world6: 'The Pit Eternal',
  endless: 'No End',
};

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */

export class MusicBox {
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
    this.id = '';
    this.track = null;
    this.comp = null;
    this.step = 0;
    this.nextT = 0;
    this.noiseBuf = null;
  }

  /** Start a track (loops forever). Same id: no-op. */
  play(id) {
    if (!TRACKS[id]) return;
    if (this.id === id && this.track) return;
    this.id = id;
    this.track = TRACKS[id];
    this.comp = this.compile(this.track);
    this.step = 0;
    this.nextT = this.ctx.currentTime + 0.08;
  }

  stop() {
    this.id = '';
    this.track = null;
    this.comp = null;
  }

  semi(tr, deg) {
    const sc = SCALES[tr.scale] || SCALES.minor;
    return sc[deg % sc.length] + 12 * Math.floor(deg / sc.length);
  }

  compile(tr) {
    const comp = { sections: {}, chords: tr.chords.map(parseChord), len: tr.form.length * 128, occurrence: [] };
    for (const [name, sec] of Object.entries(tr.sections)) {
      const lead = parseLead(sec.lead);
      // Highest written lead note of this section (before any octave raise).
      let top = -Infinity;
      for (const ln of lead) if (ln) top = Math.max(top, tr.root + this.semi(tr, ln.deg) + (tr.leadOct || 0));
      comp.sections[name] = {
        lead,
        leadTop: Number.isFinite(top) ? top : 0,
        drums: clean(sec.drums || tr.drums),
        bass: clean(sec.bass || tr.bass),
        arp: sec.arp ? clean(sec.arp) : null,
        pad: !!sec.pad,
        crash: !!sec.crash,
        shift: sec.shift || 0,
      };
    }
    const seen = {};
    tr.form.forEach((name, i) => {
      comp.occurrence[i] = seen[name] || 0;
      seen[name] = (seen[name] || 0) + 1;
    });
    return comp;
  }

  /** Call every frame: schedules the next notes a little before they are due. */
  tick() {
    const c = this.ctx, tr = this.track, comp = this.comp;
    if (!tr || !comp || !c || c.state !== 'running') return;
    const now = c.currentTime;
    if (this.nextT < now - 0.06) this.nextT = now + 0.06;
    const sd = 15 / tr.bpm; // one 16th note in seconds (60 / bpm / 4)
    let guard = 0;
    while (this.nextT < now + 0.24 && guard++ < 80) {
      this.scheduleStep(tr, comp, this.step, this.nextT, sd);
      this.step = (this.step + 1) % comp.len;
      this.nextT += sd;
    }
  }

  scheduleStep(tr, comp, step, t, sd) {
    const bar = Math.floor(step / 16), st = step % 16;
    const si = Math.floor(bar / 8), b = bar % 8;
    const sec = comp.sections[tr.form[si]];
    if (!sec) return;
    const occ = comp.occurrence[si];
    const ch = comp.chords[b % comp.chords.length];
    const rootSemi = this.semi(tr, ch.deg);
    const tones = QUAL[ch.q] || QUAL.m;
    const odd = (occ % 2) === 1;
    // Octave raise for repeated sections: only when the WHOLE melody still fits
    // under leadMax (default A5, 880 Hz). If it does not fit, the section plays
    // as written (or a whole octave lower when written above the cap). The shift
    // is always a multiple of 12, so every note stays in key and the melody
    // keeps its shape. Never clamp one note at a time: that puts it out of tune.
    let shift = (odd ? (tr.repeatShift || 0) : 0) + (sec.shift || 0);
    const leadMax = tr.leadMax ?? 81;
    while (sec.leadTop + shift > leadMax) shift -= 12;

    // Lead melody
    const ln = sec.lead[step % sec.lead.length];
    if (ln) {
      const midi = tr.root + this.semi(tr, ln.deg) + (tr.leadOct || 0) + shift;
      this.note(t, midi, ln.len * sd, {
        wave: odd && tr.leadWave2 ? tr.leadWave2 : tr.leadWave, vol: tr.leadVol ?? 0.14,
        cutoff: tr.leadCutoff ?? 1800, decay: 0.09, release: 0.07,
      });
    }

    // Bell arpeggio (chord tones)
    if (sec.arp) {
      const ac = sec.arp[st];
      if (ac && ac !== '.' && ac !== '-') {
        const ti = degOf(ac) % tones.length;
        // Drop the WHOLE chord an octave if it would pass arpMax (D6), so the
        // arp always plays true chord tones.
        let oct = (tr.arpOct ?? 1) * 12;
        while (tr.root + rootSemi + Math.max(...tones) + oct > (tr.arpMax ?? 86) && oct > -24) oct -= 12;
        const midi = tr.root + rootSemi + tones[ti] + oct;
        this.note(t, midi, 1.4 * sd, { wave: tr.arpWave || 'triangle', vol: tr.arpVol ?? 0.05, cutoff: tr.arpCutoff ?? 2400, decay: 0.06, release: 0.08 });
      }
    }

    // Bass line
    const bc = sec.bass[st];
    if (bc && bc !== '.' && bc !== '-') {
      let len = 1;
      while (len < 16 && sec.bass[(st + len) % 16] === '-') len++;
      const low = tr.root + rootSemi + (tr.bassOct ?? -2) * 12;
      let midi = low;
      if (bc === 'o') midi = low + 12;
      else if (bc === 'x') midi = low - 12;
      else if (bc === 'g') midi = low + (tones[2] ?? 7);
      else if (bc === 'f') midi = low + (tones[1] ?? 4);
      else if (bc === '7') midi = low + 7;
      this.note(t, midi, len * sd * 0.94, {
        wave: tr.bassWave || 'triangle', vol: tr.bassVol ?? 0.3, cutoff: 520,
        decay: 0.08, release: 0.05, attack: 0.006,
      });
    }

    // Soft chord pad on the first step of each bar
    if (sec.pad && st === 0) {
      const dur = 16 * sd;
      // Move the WHOLE pad chord by whole octaves so it sits at or below padMax
      // (E5): long sustained tones up high are the most tiring to hear. Moving
      // all tones together keeps the chord's shape and its true chord tones.
      let oct = (tr.padOct ?? 0) * 12;
      while (tr.root + rootSemi + Math.max(...tones) + oct > (tr.padMax ?? 76) && oct > -36) oct -= 12;
      for (const tone of tones.slice(0, 3)) {
        const midi = tr.root + rootSemi + tone + oct;
        for (const detune of [-5, 5]) {
          this.note(t, midi, dur, {
            wave: 'triangle', vol: tr.padVol ?? 0.04, attack: 0.32, decay: 0.2,
            release: 0.5, cutoff: 900, detune,
          });
        }
      }
    }

    // Drums
    const dc = sec.drums[st];
    if (dc && dc !== '.') this.drum(t, dc);
    if (sec.crash && b === 0 && st === 0) this.noise(t, 0.6, 0.085, 4200, 0.6, 'highpass');
  }

  /* ----------------------------- voices ----------------------------- */

  note(t, midi, dur, o = {}) {
    const c = this.ctx;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const osc = c.createOscillator();
    osc.type = o.wave || 'square';
    if (osc.detune && o.detune) osc.detune.value = o.detune;
    osc.frequency.value = f;
    const g = c.createGain();
    const vol = Math.max(0.0004, o.vol ?? 0.14);
    const a = o.attack ?? 0.008;
    const dec = o.decay ?? 0.1;
    const rel = o.release ?? 0.07;
    const end = Math.max(t + a + dec + 0.01, t + dur - 0.02);
    const sus = vol * 0.62;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(sus, t + a + dec);
    g.gain.setValueAtTime(sus, end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + rel);
    let node = osc;
    if (o.cutoff) {
      const fl = c.createBiquadFilter();
      fl.type = 'lowpass';
      fl.frequency.value = o.cutoff;
      fl.Q.value = o.q ?? 0.7;
      osc.connect(fl);
      node = fl;
    }
    node.connect(g);
    g.connect(this.bus);
    osc.start(t);
    osc.stop(end + rel + 0.04);
  }

  kick(t, vol) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 0.26);
  }

  tom(t, f1, f2, vol) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + 0.14);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 0.24);
  }

  noise(t, dur, vol, freq, q, type) {
    const c = this.ctx;
    if (!this.noiseBuf) {
      const len = Math.floor(c.sampleRate * 0.8);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type || 'highpass';
    f.frequency.value = freq;
    f.Q.value = q ?? 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus);
    src.start(t, 0, dur + 0.02);
  }

  hat(t, vol, open) {
    // Lower and quieter than before: the old 8 kHz hiss was tiring over a long loop.
    this.noise(t, open ? 0.15 : 0.035, vol, open ? 5800 : 6200, 0.8, 'highpass');
  }

  snare(t, vol) {
    this.noise(t, 0.13, vol, 1900, 0.9, 'bandpass');
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(195, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.07);
    const g = c.createGain();
    g.gain.setValueAtTime(vol * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 0.1);
  }

  drum(t, ch) {
    if (ch === 'k') this.kick(t, 0.5);
    else if (ch === 's') this.snare(t, 0.22);
    else if (ch === 'h') this.hat(t, 0.055, false);
    else if (ch === 'o') this.hat(t, 0.062, true);
    else if (ch === 'c') this.noise(t, 0.55, 0.085, 4200, 0.6, 'highpass');
    else if (ch === 't') this.tom(t, 120, 58, 0.28);
    else if (ch === 'm') this.tom(t, 185, 92, 0.24);
    else if (ch === 'r') this.noise(t, 0.03, 0.1, 2400, 2.2, 'bandpass');
  }
}
