/**
 * Shared Liquid Glass recipe for the static stylesheet and the live painter.
 *
 * Runtime: TizenTubeCobalt v2.0.x runs Cobalt 27 LTS, which is Blink based,
 * so `backdrop-filter` (blur + saturate) is available where the browser says
 * so. What the runtime cannot give us is real refraction of the backdrop
 * (bending the pixels behind the glass like a lens): that needs an SVG
 * displacement filter on the backdrop, which is far too costly on ARMv7 TV
 * GPUs. The lens look is approximated instead with layered specular light:
 * a bright top rim, a softer bottom rim, an inner glow and a diagonal sheen.
 *
 * Video on Android Cobalt is normally drawn on its own surface underneath the
 * page, so a blur over video may only tint, never smear the picture. The
 * tint levels below are chosen so text stays readable either way.
 */

export const CLARITY_LEVELS = Object.freeze(['clear', 'balanced', 'frosted']);

/** Tint alpha (0..1) of the dark glass body for each clarity level. */
const TINT = Object.freeze({
  //            blur ok   watch page   no blur available
  clear:    { blur: 0.26, watch: 0.34, flat: 0.74 },
  balanced: { blur: 0.42, watch: 0.46, flat: 0.84 },
  frosted:  { blur: 0.58, watch: 0.6, flat: 0.9 },
});

const BLUR = Object.freeze({ clear: 18, balanced: 24, frosted: 30 });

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
 * @param {boolean} options.blur   backdrop blur is supported and allowed here
 * @param {boolean} options.watch  surface sits on the watch page (over video)
 * @param {boolean} options.small  small surface (toast, search box)
 */
export function glassTint({ clarity = 'balanced', oled = false, blur = false, watch = false, small = false } = {}) {
  const level = TINT[clarityOf(clarity)];
  let alpha = !blur ? level.flat : watch ? level.watch : level.blur;
  if (small && blur) alpha -= 0.04;
  if (oled) alpha += 0.08;
  alpha = Math.min(0.96, Math.max(0.18, round(alpha)));
  return oled ? `rgba(0, 0, 0, ${alpha})` : `rgba(16, 20, 28, ${alpha})`;
}

export function glassBackdrop(clarity = 'balanced', { small = false } = {}) {
  const radius = BLUR[clarityOf(clarity)] - (small ? 8 : 0);
  return `blur(${radius}px) saturate(175%) brightness(0.94)`;
}

/** Specular light: a soft highlight from the top-left plus refraction bands. */
export const GLASS_SHEEN = 'radial-gradient(140% 90% at 12% -10%, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0) 52%), '
  + 'linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.015) 32%, rgba(255, 255, 255, 0) 68%, rgba(255, 255, 255, 0.07))';

/** Rim light drawn with inset shadows only: never changes the box size. */
export const GLASS_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.16), '
  + 'inset 1px 0 0 rgba(255, 255, 255, 0.2), inset -1px 0 0 rgba(255, 255, 255, 0.1), '
  + 'inset 0 0 1.75rem rgba(255, 255, 255, 0.06), 0 1rem 2.5rem rgba(0, 0, 0, 0.32)';

export const TAB_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.4), inset 0 0 0 1px rgba(255, 255, 255, 0.14)';
export const SELECTED_TAB_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.26)';
export const SELECTED_TAB_FILL = 'rgba(255, 255, 255, 0.18)';
export const SELECTED_TAB_SHEEN = 'linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.06))';

/** Keeps white text readable on a see-through surface over bright video. */
export const GLASS_TEXT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.55)';
