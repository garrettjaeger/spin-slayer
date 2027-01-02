/* Crisp inline-SVG glyphs for cards, the shop, rewards and chips.
 * Every glyph uses currentColor so the surrounding tile decides the color.
 * Emojis without a glyph fall back to the emoji character. */

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const fill = 'fill="currentColor" stroke="none"';
const tint = 'fill="currentColor" fill-opacity=".24"';

const GLYPHS = {
  sword: svg(`<path d="M21 3L10 14"/><path d="M21 3l-9 1-3 3 7 7 3-3z" ${tint}/><path d="M5 13l6 6"/><path d="M4 20l3-3"/>`),
  axe: svg(`<path d="M5 19L16 8"/><path d="M11 4c3-2 7-2 9 0-1 3.5-3.5 6.5-7.5 8.5L9 9c1.5-1.5 2.5-3 2-5z" ${fill}/>`),
  pick: svg(`<path d="M5 19l10-10"/><path d="M3 8c6-5 13-5 18 0-3-1-5 0-6 2l-3-3c-2-1-5-1-9 1z" ${fill}/>`),
  orb: svg(`<circle cx="12" cy="12" r="6" ${fill}/><circle cx="12" cy="12" r="9" stroke-dasharray="2 3.2"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2"/>`),
  clackers: svg(`<circle cx="7.5" cy="7.5" r="4.2" ${fill}/><circle cx="16.5" cy="16.5" r="4.2" ${fill}/><path d="M10.4 10.4l3.2 3.2"/>`),
  mallet: svg(`<rect x="4.5" y="3" width="15" height="7.5" rx="2.2" ${fill}/><path d="M12 10.5V21"/><path d="M8.5 21h7"/>`),
  crescent: svg(`<path d="M16.5 3.5A9 9 0 1 0 20.5 15 7.2 7.2 0 0 1 16.5 3.5z" ${fill}/>`),
  flame: svg(`<path d="M12 2.5c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2.2-4.2.3 1.5 1 2.2 1.8 2.7C11 8.5 10.5 5.5 12 2.5z" ${fill}/>`),
  frost: svg(`<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2"/>`),
  bolt: svg(`<path d="M13.5 2L5 13.5h5.5L10 22l8.5-12H13z" ${fill}/>`),
  shield: svg(`<path d="M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z" ${tint}/><path d="M9 12l2.2 2.2L15.5 10"/>`),
  gem: svg(`<path d="M7 4h10l4 5-9 11L3 9z" ${tint}/><path d="M3 9h18M9 4l3 16M15 4l-3 16"/>`),
  crystal: svg(`<path d="M12 2.5l6.5 6.5L12 21.5 5.5 9z" ${tint}/><path d="M5.5 9h13M9 9l3 12 3-12"/>`),
  heart: svg(`<path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 7.6 4 4 0 0 1 19 10.4C19 15.6 12 20 12 20z" ${tint}/><path d="M8.5 10.5c.3-1.2 1.2-2 2.4-2"/>`),
  drop: svg(`<path d="M12 3c3 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.5 6-11z" ${tint}/>`),
  ring: svg(`<circle cx="12" cy="14.5" r="6" ${tint}/><path d="M9 4l3 3 3-3"/>`),
  diamond: svg(`<path d="M12 2l8 7-8 13L4 9z" ${tint}/><path d="M4 9h16M12 2v20"/>`),
  magnet: svg(`<path d="M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4z" ${tint}/><path d="M5 8h4M15 8h4"/>`),
  feather: svg(`<path d="M20 4c-8 0-14 5-15 14l-1 2 2-1c9-1 14-7 14-15z" ${tint}/><path d="M5 19L15 9"/>`),
  rock: svg(`<path d="M4 16l3-8 7-4 6 5-1 8-7 3-6-1z" ${tint}/><path d="M7 9l5 3 4-5M12 12l1 7"/>`),
  brick: svg(`<rect x="3" y="5" width="18" height="14" rx="2" ${tint}/><path d="M3 12h18M9 5v7M15 12v7"/>`),
  cactus: svg(`<path d="M10 21V5a2 2 0 0 1 4 0v16M10 14H7a2 2 0 0 1-2-2V9M14 11h3a2 2 0 0 0 2-2V7"/><path d="M5 21h14"/>`),
  boot: svg(`<path d="M8 3v10l-3 4v4h14v-4c-3-1-5-3-5-6V3z" ${tint}/><path d="M8 6h4"/>`),
  fist: svg(`<path d="M5 11a2 2 0 0 1 4 0V9a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v3c0 4-3 7-7 7H8c-2 0-3-1.5-3-3z" ${tint}/><path d="M9 11v3M13 11v3"/>`),
  target: svg(`<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.2" ${fill}/>`),
  wind: svg(`<path d="M3 9h9a3 3 0 1 0-3-3M3 13h14a3 3 0 1 1-3 3M3 17h6a2 2 0 1 1-2 2"/>`),
  drum: svg(`<ellipse cx="12" cy="7" rx="8" ry="3.5" ${tint}/><path d="M4 7v10c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5V7M4 11.5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5"/>`),
  hook: svg(`<path d="M15 3v10a5 5 0 0 1-10 0v-1h3v1a2 2 0 0 0 4 0V3z" ${tint}/><circle cx="15" cy="3" r="1.6" ${fill}/>`),
  daggers: svg(`<path d="M4 20L15 9M20 20L9 9"/><path d="M15 9l3-6 2 1-1 4zM9 9L6 3 4 4l1 4z" ${fill}/><path d="M5 16l3 3M19 16l-3 3"/>`),
  bell: svg(`<path d="M6 17h12l-1.5-2.5V10a4.5 4.5 0 0 0-9 0v4.5z" ${tint}/><path d="M10 20a2 2 0 0 0 4 0M12 4V2"/>`),
  twin: svg(`<path d="M4 4c4 1 7 4 8 8-4-1-7-4-8-8zM20 4c-4 1-7 4-8 8 4-1 7-4 8-8z" ${fill}/><path d="M12 12v8"/>`),
  ghost: svg(`<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.3-1.8L14.3 20 12 18.2 9.7 20 7.3 18.2z" ${tint}/><circle cx="9.5" cy="10.5" r="1.1" ${fill}/><circle cx="14.5" cy="10.5" r="1.1" ${fill}/>`),
  oil: svg(`<path d="M7 8h10l1 12H6z" ${tint}/><path d="M9 8V5h6v3M12 2v3M10 14h4"/>`),
  volcano: svg(`<path d="M4 20l4-9h8l4 9z" ${tint}/><path d="M9 11l1.5-4-2-2 3-3 2 2-1 3 2.5 4"/><path d="M10 16c1 1 3 1 4 0"/>`),
  visor: svg(`<path d="M3 9h18v5a4 4 0 0 1-4 4h-2l-2-2.5h-2L9 18H7a4 4 0 0 1-4-4z" ${tint}/><path d="M7 12.5h2M15 12.5h2"/>`),
  starfall: svg(`<path d="M14 3l1.6 4.4L20 9l-4.4 1.6L14 15l-1.6-4.4L8 9l4.4-1.6z" ${fill}/><path d="M6 14l-2 6M10 16l-1 4"/>`),
  flower: svg(`<circle cx="12" cy="12" r="2.4" ${fill}/><path d="M12 9.5C11 5 14 3 15.5 5.5 16.5 7.5 14 9 12 9.5zM14.5 12c4.5-1 6.5 2 4 3.5-2 1-3.5-1.5-4-3.5zM12 14.5c1 4.5-2 6.5-3.5 4-1-2 1.5-3.5 3.5-4zM9.5 12c-4.5 1-6.5-2-4-3.5 2-1 3.5 1.5 4 3.5z" ${tint}/>`),
  dash: svg(`<path d="M4 7h9M2 12h13M4 17h9"/><path d="M15 6l5 6-5 6v-4H9v-4h6z" ${fill}/>`),
  swirl: svg(`<path d="M12 12c0-2 3-2 3 0s-3 3-5 1-1-6 2-7 8 1 8 6a8 8 0 1 1-14-4"/>`),
  spring: svg(`<path d="M5 4h14M5 20h14"/><path d="M6 4l12 4L6 12l12 4-12 4"/>`),
  gear: svg(`<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>`),
  tooth: svg(`<path d="M7 3c-2 0-3 2-3 5 0 4 2 6 2.5 9 .4 2.5 2 3 2.6 0L10 13h4l.9 4c.6 3 2.2 2.5 2.6 0 .5-3 2.5-5 2.5-9 0-3-1-5-3-5-2 0-2.5 1-5 1S9 3 7 3z" ${tint}/>`),
  stew: svg(`<path d="M4 11h16a8 8 0 0 1-16 0z" ${tint}/><path d="M8 8c0-2 2-2 2-4M13 8c0-2 3-2 3-4M3 20h18"/>`),
  apple: svg(`<circle cx="12" cy="14" r="6.5" ${tint}/><path d="M12 7.5c0-2 1-3 3-4"/><path d="M12 7c2-2 5-1 4 1-1.5 1-3 .5-4-1z" ${fill}/>`),
  bread: svg(`<path d="M4 12a4 4 0 0 1 4-4h9a3 3 0 0 1 0 10H8a4 4 0 0 1-4-4v-2z" ${tint}/><path d="M9 10v6M13 10v6"/>`),
  crown: svg(`<path d="M3 18h18l1-11-5.5 4L12 4 7.5 11 2 7z" ${tint}/><path d="M4 21h16"/>`),
  hood: svg(`<path d="M12 3c-5 0-8 5-8 11v6h16v-6c0-6-3-11-8-11z" ${tint}/><ellipse cx="12" cy="12" rx="4.5" ry="5" fill="rgba(0,0,0,.55)" stroke="none"/><circle cx="10.3" cy="12" r="1" ${fill}/><circle cx="13.7" cy="12" r="1" ${fill}/>`),
  helm: svg(`<path d="M5 13a7 7 0 0 1 14 0v6H5z" ${tint}/><path d="M12 6v13M8 12h8"/>`),
  glove: svg(`<path d="M7 20V10a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3v4l2-1v3c0 3-2 5-5 5H9a2 2 0 0 1-2-1z" ${tint}/><path d="M10 11v4M13 11v4"/>`),
  clover: svg(`<circle cx="8.2" cy="8.2" r="3.4" ${tint}/><circle cx="15.8" cy="8.2" r="3.4" ${tint}/><circle cx="8.2" cy="15.8" r="3.4" ${tint}/><circle cx="15.8" cy="15.8" r="3.4" ${tint}/><path d="M12 12c0 4 1 6 3 8"/>`),
  bag: svg(`<path d="M5 10h14l1.5 10h-17z" ${tint}/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>`),
  coin: svg(`<circle cx="12" cy="12" r="8.5" ${tint}/><circle cx="12" cy="12" r="5.2"/><path d="M12 9v6M10 12h4"/>`),
  scroll: svg(`<path d="M6 4h12v16H6z" ${tint}/><path d="M9 9h6M9 13h6M9 17h4"/><path d="M4 6h2M18 18h2"/>`),
  piggy: svg(`<ellipse cx="12" cy="12" rx="8" ry="6" ${tint}/><path d="M20 11l2-1v4l-2-1M4 11H2v3h2M8 18v2M16 18v2"/><circle cx="15" cy="11" r="1" ${fill}/><path d="M7 13h2"/>`),
  eye: svg(`<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" ${tint}/><circle cx="12" cy="12" r="3" ${fill}/>`),
  pin: svg(`<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" ${tint}/><circle cx="12" cy="9" r="2.3"/>`),
  hourglass: svg(`<path d="M6 3h12M6 21h12M7 3c0 5 5 5 5 9s-5 4-5 9M17 3c0 5-5 5-5 9s5 4 5 9"/>`),
  tag: svg(`<path d="M3 12V4h8l10 10-8 8z" ${tint}/><circle cx="8" cy="8" r="1.4" ${fill}/>`),
  book: svg(`<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" ${tint}/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>`),
  mirror: svg(`<ellipse cx="12" cy="10" rx="6" ry="7.5" ${tint}/><path d="M12 17.5V22M9 22h6M9.5 7.5c1-1.5 2.5-2 4-1.5"/>`),
  sparkle: svg(`<path d="M12 2.5l2.3 7.2 7.2 2.3-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3z" ${fill}/><path d="M19 3.5v3M17.5 5h3"/>`),
  burst: svg(`<path d="M12 2l1.8 4.6L18 4l-1.3 4.8L21.5 10l-4.2 2.8 2.5 4.4-5-1.2L12 21l-2.8-5-5 1.2 2.5-4.4L2.5 10l4.8-1.2L6 4l4.2 2.6z" ${fill}/>`),
  vest: svg(`<path d="M8 3l4 4 4-4 4 3-2 5v10H6V11L4 6z" ${tint}/><path d="M12 7v14"/>`),
};

/** Emoji -> glyph name. Unlisted emojis render as plain emoji. */
const EMOJI_TO_GLYPH = {
  '⚔️': 'sword', '🪓': 'axe', '⛏️': 'pick', '☄️': 'orb', '🔵': 'clackers', '🔨': 'mallet', '⚒️': 'mallet', '🌙': 'crescent', '🌒': 'crescent',
  '🌟': 'sparkle', '✨': 'sparkle', '⭐': 'sparkle', '💥': 'burst',
  '🔥': 'flame', '❄️': 'frost', '⚡': 'bolt', '🛡️': 'shield', '🦺': 'vest', '💠': 'gem', '💎': 'diamond', '🔮': 'crystal',
  '❤️': 'heart', '🩸': 'drop', '💍': 'ring', '🧲': 'magnet', '🪶': 'feather', '🪨': 'rock', '🌵': 'cactus', '🧱': 'brick',
  '🗿': 'brick', '🥾': 'boot', '🥊': 'fist', '💪': 'fist', '🧌': 'fist', '🎯': 'target', '🌬️': 'wind', '💨': 'wind',
  '🥁': 'drum', '🪝': 'hook', '🗡️': 'daggers', '🔔': 'bell', '🐍': 'twin', '👻': 'ghost', '🛢️': 'oil', '🌋': 'volcano',
  '🥽': 'visor', '🌠': 'starfall', '🌺': 'flower', '💫': 'dash', '🌀': 'swirl', '🌪️': 'swirl', '🍲': 'stew',
  '🍎': 'apple', '🍞': 'bread', '👑': 'crown', '🧥': 'hood', '⛑️': 'helm', '🧤': 'glove', '🍀': 'clover', '🎒': 'bag',
  '🪙': 'coin', '🧾': 'scroll', '🐷': 'piggy', '🧿': 'eye', '📍': 'pin', '⏳': 'hourglass', '🏷️': 'tag', '📒': 'book',
  '🪞': 'mirror', '🔁': 'spring', '🪃': 'spring', '🔄': 'spring', '⚙️': 'gear', '🦷': 'tooth',
};

/** Inline SVG for a known icon, or the emoji itself as a fallback. */
export function iconHtml(icon, cls = '') {
  const name = EMOJI_TO_GLYPH[icon];
  const glyph = name && GLYPHS[name];
  if (!glyph) return `<span class="ico-emoji${cls ? ' ' + cls : ''}">${icon || ''}</span>`;
  return `<span class="ico-svg${cls ? ' ' + cls : ''}">${glyph}</span>`;
}

/** Glyph names that exist (used by tests). */
export const GLYPH_NAMES = Object.keys(GLYPHS);
