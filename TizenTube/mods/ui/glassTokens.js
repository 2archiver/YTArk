/**
 * Shared Liquid Glass recipe for the static stylesheet and the live painter.
 *
 * Runtime: TizenTubeCobalt v2.0.x runs Cobalt 27 LTS (Blink based), so
 * `backdrop-filter` may be available, but on ARMv7 TV GPUs every blurred
 * surface is re-rendered whenever anything behind it changes. 4.6.0 blurred
 * large panels at 18-30px and over the player, and it was laggy on a real
 * Google TV. Since 4.6.1 glass is a clear tint first: blur is optional, small
 * (6-12px) and never used on the watch or Shorts page.
 *
 * Video on Android Cobalt is normally drawn on its own surface underneath the
 * page. 4.4.3 painted the watch-page toast with a 38% tint and no blur and it
 * read as see-through on the owner's TV; 4.5.x/4.6.0 added blur there and it
 * read as a solid box. So the watch page never gets backdrop-filter.
 *
 * Real refraction (bending the pixels behind the glass) needs an SVG
 * displacement filter on the backdrop, which is far too costly here; the
 * glass look is approximated with rim light and a specular sheen.
 */

export const CLARITY_LEVELS = Object.freeze(['clear', 'balanced', 'frosted']);

/**
 * Tint alpha (0..1) of the dark glass body for each clarity level. The tint
 * no longer rises when blur is missing: a clear tint is the whole point.
 * Balanced matches the 38% that read as see-through in 4.4.3.
 */
const TINT = Object.freeze({
  //            browse   watch page (over video)
  clear:    { browse: 0.26, watch: 0.24 },
  balanced: { browse: 0.38, watch: 0.34 },
  frosted:  { browse: 0.54, watch: 0.48 },
});

const BLUR = Object.freeze({ clear: 6, balanced: 8, frosted: 12 });

export function clarityOf(value) {
  return CLARITY_LEVELS.includes(value) ? value : 'balanced';
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * @param {object} options
 * @param {string} options.clarity clear | balanced | frosted
 * @param {boolean} options.oled   OLED Black composes: tint toward pure black
 * @param {boolean} options.blur   accepted for compatibility; the tint no longer depends on it
 * @param {boolean} options.watch  surface sits on the watch page (over video)
 * @param {boolean} options.small  small surface (toast, search box)
 */
export function glassTint({ clarity = 'balanced', oled = false, watch = false, small = false } = {}) {
  const level = TINT[clarityOf(clarity)];
  let alpha = watch ? level.watch : level.browse;
  if (small) alpha -= 0.02;
  if (oled) alpha += 0.06;
  alpha = Math.min(0.9, Math.max(0.18, round(alpha)));
  return oled ? `rgba(0, 0, 0, ${alpha})` : `rgba(16, 20, 28, ${alpha})`;
}

export function glassBackdrop(clarity = 'balanced', { small = false } = {}) {
  const radius = Math.max(4, BLUR[clarityOf(clarity)] - (small ? 2 : 0));
  return `blur(${radius}px)`;
}

/** Specular light: a soft highlight from the top-left plus refraction bands. */
export const GLASS_SHEEN = 'radial-gradient(140% 90% at 12% -10%, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0) 52%), '
  + 'linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.015) 32%, rgba(255, 255, 255, 0) 68%, rgba(255, 255, 255, 0.07))';

/** Rim light drawn with inset shadows only: never changes the box size. */
export const GLASS_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.16), '
  + 'inset 1px 0 0 rgba(255, 255, 255, 0.2), inset -1px 0 0 rgba(255, 255, 255, 0.1), '
  + 'inset 0 0 0.75rem rgba(255, 255, 255, 0.05), 0 0.5rem 1rem rgba(0, 0, 0, 0.22)';

export const TAB_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.4), inset 0 0 0 1px rgba(255, 255, 255, 0.14)';
export const SELECTED_TAB_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.26)';
export const SELECTED_TAB_FILL = 'rgba(255, 255, 255, 0.18)';
export const SELECTED_TAB_SHEEN = 'linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.06))';

/** Keeps white text readable on a see-through surface over bright video. */
export const GLASS_TEXT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.55)';

/**
 * Side-panel pop-ups off the player (the YTArk Settings pop-up and other
 * overlay panels on browse pages) keep the 4.6.0 recipe: the owner tested it
 * on the TV and wants that look kept. The watch and Shorts pages still use the
 * clear, unblurred glass above, so nothing here runs over video.
 */
const PANEL_TINT = Object.freeze({
  //            blur ok   no blur available
  clear:    { blur: 0.26, flat: 0.74 },
  balanced: { blur: 0.42, flat: 0.84 },
  frosted:  { blur: 0.58, flat: 0.9 },
});
const PANEL_BLUR = Object.freeze({ clear: 18, balanced: 24, frosted: 30 });

export function panelTint({ clarity = 'balanced', oled = false, blur = false } = {}) {
  const level = PANEL_TINT[clarityOf(clarity)];
  let alpha = blur ? level.blur : level.flat;
  if (oled) alpha += 0.08;
  alpha = Math.min(0.96, Math.max(0.18, round(alpha)));
  return oled ? `rgba(0, 0, 0, ${alpha})` : `rgba(16, 20, 28, ${alpha})`;
}

export function panelBackdrop(clarity = 'balanced') {
  return `blur(${PANEL_BLUR[clarityOf(clarity)]}px) saturate(175%) brightness(0.94)`;
}

export const PANEL_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.16), '
  + 'inset 1px 0 0 rgba(255, 255, 255, 0.2), inset -1px 0 0 rgba(255, 255, 255, 0.1), '
  + 'inset 0 0 1.75rem rgba(255, 255, 255, 0.06), 0 1rem 2.5rem rgba(0, 0, 0, 0.32)';
