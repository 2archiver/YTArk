/**
 * The Liquid Glass recipe. One look, no options: every value the stylesheet
 * uses for glass lives here.
 *
 * What it is built around, on a TV:
 *   - `backdrop-filter` is recomputed on every frame in which anything behind
 *     or on top of the surface changes. The sidebar, search box and tabs are on
 *     screen while rows scroll past them, so they never blur. Only pop-ups,
 *     which open over a page that has stopped moving, do.
 *   - Video is drawn on its own surface under the page. A blur there costs the
 *     most and read as a solid box on the owner's Google TV, so nothing over
 *     the player blurs. The clear tint is what looks see-through.
 *   - Real refraction needs a displacement filter on the backdrop, which is out
 *     of reach here. Light does the work instead: a bright top edge, a hairline
 *     rim and a soft sheen that are the same on every surface.
 */

/** Light falling on the surface: brighter at the top edge, a glow top-left. */
export const GLASS_SHEEN = 'radial-gradient(140% 90% at 12% -10%, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0) 52%), '
  + 'linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.015) 32%, rgba(255, 255, 255, 0) 68%, rgba(255, 255, 255, 0.07))';

/** Rims are inset shadows, so they never change the native box size. */
export const GLASS_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.13), '
  + '0 0.5rem 1.25rem rgba(0, 0, 0, 0.24)';

/** Small round controls: a lighter body, since they sit straight on the page. */
export const CONTROL_FILL = 'rgba(255, 255, 255, 0.1)';
export const CONTROL_SHEEN = 'linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0))';
export const CONTROL_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.34), inset 0 -1px 0 rgba(255, 255, 255, 0.12), '
  + 'inset 0 0 0 1px rgba(255, 255, 255, 0.1)';

/** Keeps white text readable on a see-through surface over bright video. */
export const GLASS_TEXT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.55)';

/** Body tint by where the surface sits. OLED Black swaps the hue for black. */
const TINT = Object.freeze({
  page: 0.38,       // notices, tabs, dialogs on browse pages
  video: 0.34,      // notices and the player bar over video
  videoMenu: 0.44,  // menus over video: small grey text needs a little more
  panel: 0.42,      // side pop-ups off the player (YTArk Settings), blurred
  panelFlat: 0.84,  // the same pop-up on a TV without backdrop blur
  sidebar: 0.5,     // the open sidebar, blurred
});
const OLED_EXTRA = 0.08;

export function glassTint(place = 'page', oled = false) {
  const alpha = Math.round((TINT[place] + (oled ? OLED_EXTRA : 0)) * 100) / 100;
  return oled ? `rgba(0, 0, 0, ${alpha})` : `rgba(16, 20, 28, ${alpha})`;
}

/**
 * The collapsed sidebar is a strip over moving rows, and its element can be
 * wider than what it shows. A tint that fades out to the right has no edge that
 * could be in the wrong place, and needs no blur to keep the icons readable.
 * It uses the page's own grey, so it only shows where a tile passes under it.
 */
export function sidebarFade(oled = false) {
  const body = oled ? '0, 0, 0' : '15, 15, 15';
  return `linear-gradient(90deg, rgba(${body}, 0.86) 0%, rgba(${body}, 0.7) 45%, rgba(${body}, 0.34) 80%, rgba(${body}, 0) 100%)`;
}

export const NOTICE_BACKDROP = 'blur(12px)';
/**
 * Side pop-ups off the player keep the 4.6.0 look unchanged: the owner tried it
 * on the TV and asked for the YTArk Settings pop-up to stay as it is.
 */
export const PANEL_BACKDROP = 'blur(24px) saturate(175%) brightness(0.94)';
export const PANEL_RIM = 'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.16), '
  + 'inset 1px 0 0 rgba(255, 255, 255, 0.2), inset -1px 0 0 rgba(255, 255, 255, 0.1), '
  + 'inset 0 0 1.75rem rgba(255, 255, 255, 0.06), 0 1rem 2.5rem rgba(0, 0, 0, 0.32)';
export const SOLID = 'rgb(20, 24, 32)';
