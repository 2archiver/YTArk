import {
  CLARITY_LEVELS, GLASS_RIM, GLASS_SHEEN, GLASS_TEXT_SHADOW, SELECTED_TAB_FILL, SELECTED_TAB_RIM,
  SELECTED_TAB_SHEEN, TAB_RIM, glassBackdrop, glassTint,
} from './glassTokens.js';

/**
 * CSS for YTArk appearance features, scoped to root classes on <html>.
 *
 * All feature rules are static and scoped to a root class, so turning a
 * feature on or off flips one class instead of rewriting inline styles.
 * Nothing here targets <video>, images, thumbnails, channel art, SVG,
 * subtitles/captions or the player container: the scrim rule only clears the
 * control-overlay shadow elements, and the watermark rule only hides the
 * channel-logo overlay element YTArk marks.
 *
 * Selector provenance
 *   - `.ytLrWatchDefaultShadow`, `.ytLrWatchDefault2025Shadow` and the
 *     `[idomkey="shadow"]` element: the control-overlay scrim that ui/ui.css
 *     (and the TizenTube / webOS projects it follows) already target.
 *   - `ytlr-watch-default` and the caption/focus selectors below: the player
 *     readability-shadow hosts and the frontend's own focus pills
 *     (`.zylon-focus`, `.ytLrButtonFocused`), proven by classes ui/ui.css
 *     already styles on device.
 *
 * A selector this build does not render matches nothing, so broadening the
 * candidate list is safe.
 */

export const ROOT_CLASSES = Object.freeze({
  oled: 'ytark-oled-black',
  glass: 'ytark-liquid-glass',
  motion: 'ytark-glass-motion',
  dock: 'ytark-glass-dock',
  blur: 'ytark-glass-blur',
  noScrim: 'ytark-no-player-scrim',
  hideWatermark: 'ytark-hide-watermark',
});

export const CLARITY_CLASSES = Object.freeze({
  clear: 'ytark-glass-clear',
  balanced: 'ytark-glass-balanced',
  frosted: 'ytark-glass-frosted',
});

export const WATERMARK_ATTRIBUTE = 'data-ytark-watermark';

export const SCRIM_SELECTORS = Object.freeze([
  '.ytLrWatchDefaultShadow',
  '.ytLrWatchDefault2025Shadow',
  'ytlr-watch-default [idomkey="shadow"]',
]);

/**
 * Player content that must not inherit the readability shadow: captions keep
 * their own styling, and focused controls (YouTube's white focus pill with dark
 * text: `.zylon-focus`, `.ytLrButtonFocused`) stay crisp.
 */
export const CAPTION_SELECTORS = Object.freeze([
  '.ytp-caption-window-container',
  '.caption-window',
  '.captions-text',
]);
export const FOCUSED_SELECTORS = Object.freeze([
  'yt-button-container.zylon-focus',
  'ytlr-button.zylon-focus',
  '.ytLrButtonFocused',
]);

function scoped(rootClass, selectors) {
  return selectors.map(selector => `html.${rootClass} ${selector}`).join(',\n');
}

// Solid TV surfaces only. Never paint watch/player hosts or use universal
// descendant rules: transparent transport controls must leave the video visible.
export const OLED_SURFACES = Object.freeze([
  'body', '#container', '#app-background', 'body.WEB_PAGE_TYPE_BROWSE ytlr-tv-browse-renderer', 'body.WEB_PAGE_TYPE_BROWSE ytlr-tv-surface-content-renderer',
  'ytlr-guide-response', 'ytlr-classic-search-page', 'ytlr-account-selector', 'yt-overlay-toast-renderer', 'ytlr-browse', 'ytlr-search', 'ytlr-settings',
  '.ytLrGuide', '.ytLrGuideRenderer', '.ytLrGuideContent',
  '.ytLrBrowse', '.ytLrSearch', '.ytLrSettings',
  '.ytLrTvBrowseRendererHost', '.ytLrGuideResponseContainer',
  '.ytLrClassicSearchPageHost', '.ytLrAccountSelectorHost',
  '.ytLrOverlayPanelRendererContent', '.ytLrOverlayTwoPanelRendererActionPanel',
  '.ytLrDialogRenderer', '.ytLrAccountPicker', '.ytLrOverlayToastRenderer',
]);

export function buildOledCss() {
  return `html.${ROOT_CLASSES.oled} {
  background-color: rgb(0, 0, 0) !important;
  --yt-spec-base-background: #000;
  --yt-spec-raised-background: #000;
  --yt-spec-menu-background: #000;
  --yt-spec-brand-background-primary: #000;
  --yt-spec-brand-background-secondary: #000;
}
${scoped(ROOT_CLASSES.oled, OLED_SURFACES)} {
  background-color: rgb(0, 0, 0) !important;
  background-image: none !important;
}
`;
}

// Limit glass to bounded menu/toast surfaces, never the fullscreen video layer.
export const GLASS_SURFACES = Object.freeze([
  '.ytLrDialogRenderer', '.ytLrOverlayToastRenderer',
  'ytlr-guide-response', 'ytlr-search-bar ytlr-text-box', 'yt-overlay-toast-renderer',
  '[role="tablist"]',
]);
const SMALL_GLASS_SURFACES = Object.freeze(['ytlr-search-bar ytlr-text-box', 'yt-overlay-toast-renderer', '.ytLrOverlayToastRenderer']);
const WATCH_BODY = 'body.WEB_PAGE_TYPE_WATCH';

function clarityRules(clarity, panels) {
  const root = `html.${ROOT_CLASSES.glass}.${CLARITY_CLASSES[clarity]}`;
  const blurRoot = `${root}.${ROOT_CLASSES.blur}`;
  const list = (prefix, selectors) => selectors.map(selector => `${prefix} ${selector}`).join(',\n');
  const watchList = (prefix) => SMALL_GLASS_SURFACES.map(selector => `${prefix} ${WATCH_BODY} ${selector}`).join(',\n');
  return `${list(root, panels)} {
  background-color: ${glassTint({ clarity })} !important;
}
${list(`${root}.${ROOT_CLASSES.oled}`, panels)} {
  background-color: ${glassTint({ clarity, oled: true })} !important;
}
@supports (backdrop-filter: blur(1px)) {
  ${list(blurRoot, panels)} {
    background-color: ${glassTint({ clarity, blur: true })} !important;
    backdrop-filter: ${glassBackdrop(clarity)};
  }
  ${list(`${blurRoot}.${ROOT_CLASSES.oled}`, panels)} {
    background-color: ${glassTint({ clarity, blur: true, oled: true })} !important;
  }
  ${list(blurRoot, SMALL_GLASS_SURFACES)} {
    background-color: ${glassTint({ clarity, blur: true, small: true })} !important;
    backdrop-filter: ${glassBackdrop(clarity, { small: true })};
  }
  ${watchList(blurRoot)} {
    background-color: ${glassTint({ clarity, watch: true, blur: true, small: true })} !important;
  }
}
${watchList(root)} {
  text-shadow: ${GLASS_TEXT_SHADOW};
}`;
}

export function buildGlassCss() {
  const panels = scoped(ROOT_CLASSES.glass, GLASS_SURFACES);
  return `${panels} {
  background-color: ${glassTint({})} !important;
  background-image: ${GLASS_SHEEN} !important;
  /* Rim light is inset shadow only: it never changes the native box size. */
  box-shadow: ${GLASS_RIM};
}
@supports (backdrop-filter: blur(1px)) {
  ${GLASS_SURFACES.map(selector => `html.${ROOT_CLASSES.glass}.${ROOT_CLASSES.blur} ${selector}`).join(',\n')} {
    background-color: ${glassTint({ blur: true })} !important;
    backdrop-filter: blur(10px) saturate(175%);
  }
}
${scoped(ROOT_CLASSES.glass, ['.ytLrOverlayPanelHeaderRenderer', 'ytlr-overlay-panel-header-renderer'])} {
  background-color: transparent !important;
  background-image: none !important;
}
html.${ROOT_CLASSES.glass} [role="tablist"] {
  background-image: ${GLASS_SHEEN} !important;
  box-shadow: ${TAB_RIM};
}
html.${ROOT_CLASSES.glass} [role="tablist"] > [role="tab"] {
  background-color: transparent !important;
  background-image: none !important;
  box-shadow: none;
}
html.${ROOT_CLASSES.glass} [role="tablist"] > [role="tab"][aria-selected="true"],
html.${ROOT_CLASSES.glass} [role="tab"][aria-selected="true"] {
  background-color: ${SELECTED_TAB_FILL} !important;
  background-image: ${SELECTED_TAB_SHEEN} !important;
  box-shadow: ${SELECTED_TAB_RIM};
}
${CLARITY_LEVELS.map(clarity => clarityRules(clarity, GLASS_SURFACES)).join('\n')}
@media (prefers-reduced-transparency: reduce) {
  ${panels} {
    background-color: rgb(20, 24, 32) !important;
    background-image: none !important;
    backdrop-filter: none;
  }
}`;
}

/**
 * Glass focus lens: one page-level element YTArk owns (pointer-events: none,
 * aria-hidden, never focusable). It glides to the focused item with a spring,
 * squashes and stretches along the direction of travel and sweeps a sheen
 * across. Only transform and opacity are animated on the moving parts.
 */
export const LENS_CLASS = 'ytark-glass-lens';
export function buildLensCss() {
  const lens = `html.${ROOT_CLASSES.glass}.${ROOT_CLASSES.motion} .${LENS_CLASS}`;
  const jelly = (name, from, mid, back) => `@keyframes ${name} {
  0% { transform: scale(1, 1); }
  28% { transform: ${from}; }
  58% { transform: ${mid}; }
  80% { transform: ${back}; }
  100% { transform: scale(1, 1); }
}`;
  const sheen = (name, from, to) => `@keyframes ${name} {
  0% { transform: ${from}; opacity: 0; }
  20% { opacity: 1; }
  100% { transform: ${to}; opacity: 0; }
}`;
  return `.${LENS_CLASS} { display: none; }
${lens} {
  display: block;
  position: fixed;
  left: 0;
  top: 0;
  z-index: 2147482000;
  pointer-events: none;
  opacity: 0;
  contain: layout style;
  transition: transform 420ms cubic-bezier(0.32, 1.42, 0.52, 1), width 340ms cubic-bezier(0.32, 1.3, 0.52, 1), height 340ms cubic-bezier(0.32, 1.3, 0.52, 1), opacity 180ms ease-out;
}
${lens}[data-visible="true"] { opacity: 1; }
${lens}[data-instant="true"] { transition: opacity 180ms ease-out; }
${lens} .${LENS_CLASS}-body {
  position: absolute;
  left: 0; top: 0; right: 0; bottom: 0;
  border-radius: inherit;
  overflow: hidden;
  background-color: rgba(255, 255, 255, 0.06);
  background-image: radial-gradient(120% 140% at 20% 0%, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0) 46%), linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 40%, rgba(255, 255, 255, 0) 72%, rgba(255, 255, 255, 0.14));
  box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, 0.85), inset 0 -1px 0 rgba(255, 255, 255, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.28), inset 0 0 1.25rem rgba(255, 255, 255, 0.16), 0 0.5rem 1.5rem rgba(0, 0, 0, 0.28);
}
@supports (backdrop-filter: blur(1px)) {
  ${lens} .${LENS_CLASS}-body { backdrop-filter: blur(1.5px) saturate(190%) brightness(1.1); }
}
${lens} .${LENS_CLASS}-sheen {
  position: absolute;
  left: -60%; top: -60%; width: 220%; height: 220%;
  opacity: 0;
  background-image: linear-gradient(115deg, rgba(255, 255, 255, 0) 38%, rgba(255, 255, 255, 0.42) 50%, rgba(255, 255, 255, 0) 62%);
}
${lens}[data-move="v"][data-dir="down"] .${LENS_CLASS}-body { transform-origin: 50% 0%; }
${lens}[data-move="v"][data-dir="up"] .${LENS_CLASS}-body { transform-origin: 50% 100%; }
${lens}[data-move="h"][data-dir="right"] .${LENS_CLASS}-body { transform-origin: 0% 50%; }
${lens}[data-move="h"][data-dir="left"] .${LENS_CLASS}-body { transform-origin: 100% 50%; }
${lens}[data-move="v"][data-phase="a"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-v-a 560ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="v"][data-phase="b"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-v-b 560ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="h"][data-phase="a"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-h-a 560ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="h"][data-phase="b"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-h-b 560ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-dir="down"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-down-a 620ms ease-out; }
${lens}[data-dir="down"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-down-b 620ms ease-out; }
${lens}[data-dir="up"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-up-a 620ms ease-out; }
${lens}[data-dir="up"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-up-b 620ms ease-out; }
${lens}[data-dir="right"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-right-a 620ms ease-out; }
${lens}[data-dir="right"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-right-b 620ms ease-out; }
${lens}[data-dir="left"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-left-a 620ms ease-out; }
${lens}[data-dir="left"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-left-b 620ms ease-out; }
${['a', 'b'].map(phase => [
    jelly(`ytark-lens-jelly-v-${phase}`, 'scale(0.95, 1.16)', 'scale(1.03, 0.94)', 'scale(0.995, 1.02)'),
    jelly(`ytark-lens-jelly-h-${phase}`, 'scale(1.12, 0.93)', 'scale(0.96, 1.03)', 'scale(1.01, 0.995)'),
    sheen(`ytark-lens-sheen-down-${phase}`, 'translate3d(0, -45%, 0)', 'translate3d(0, 30%, 0)'),
    sheen(`ytark-lens-sheen-up-${phase}`, 'translate3d(0, 30%, 0)', 'translate3d(0, -45%, 0)'),
    sheen(`ytark-lens-sheen-right-${phase}`, 'translate3d(-45%, 0, 0)', 'translate3d(30%, 0, 0)'),
    sheen(`ytark-lens-sheen-left-${phase}`, 'translate3d(30%, 0, 0)', 'translate3d(-45%, 0, 0)'),
  ].join('\n')).join('\n')}
@media (prefers-reduced-motion: reduce) {
  ${lens} { transition: opacity 120ms linear; }
  ${lens} .${LENS_CLASS}-body, ${lens} .${LENS_CLASS}-sheen { animation: none !important; }
}
@media (prefers-reduced-transparency: reduce) {
  ${lens} { display: none; }
}`;
}

/**
 * Glass pause dock: drawn as a pseudo-element of the player's own control
 * scrim, so no node is inserted into the frontend's player tree and it sits
 * under the title, progress bar and buttons. The scrim only shows with the
 * controls, so the dock appears when paused or seeking and leaves with them.
 * Its top edge follows --ytark-dock-top, measured from the live progress bar.
 */
export const DOCK_HOSTS = Object.freeze([
  'ytlr-watch-default .ytLrWatchDefaultShadow',
  'ytlr-watch-default .ytLrWatchDefault2025Shadow',
  'ytlr-watch-default [idomkey="shadow"]',
]);
export function buildDockCss() {
  const root = `html.${ROOT_CLASSES.glass}.${ROOT_CLASSES.dock}`;
  const hosts = DOCK_HOSTS.map(selector => `${root} ${selector}::after`).join(',\n');
  const blurHosts = DOCK_HOSTS.map(selector => `${root}.${ROOT_CLASSES.blur} ${selector}::after`).join(',\n');
  const tinted = (clarity, oled) => DOCK_HOSTS.map(selector => `${root}.${CLARITY_CLASSES[clarity]}${oled ? `.${ROOT_CLASSES.oled}` : ''} ${selector}::after`).join(',\n');
  return `${hosts} {
  content: "";
  display: block;
  position: absolute;
  left: 2.5%;
  right: 2.5%;
  top: var(--ytark-dock-top, 60%);
  bottom: 3.5%;
  border-radius: 2.25rem;
  pointer-events: none;
  background-color: ${glassTint({ watch: true, blur: true })};
  background-image: ${GLASS_SHEEN};
  box-shadow: ${GLASS_RIM};
}
${CLARITY_LEVELS.map(clarity => `${tinted(clarity, false)} {
  background-color: ${glassTint({ clarity, watch: true, blur: true })};
}
${tinted(clarity, true)} {
  background-color: ${glassTint({ clarity, watch: true, blur: true, oled: true })};
}`).join('\n')}
@supports (backdrop-filter: blur(1px)) {
  ${blurHosts} { backdrop-filter: ${glassBackdrop('balanced')}; }
}
@media (prefers-reduced-transparency: reduce) {
  ${hosts} {
    background-color: rgb(20, 24, 32);
    background-image: none;
    backdrop-filter: none;
  }
}`;
}

/** Static feature CSS; activates only through the root classes. */
export function buildAppearanceCss() {
  return `/* ytark-appearance v6 */
${buildOledCss()}
${buildGlassCss()}
${buildLensCss()}
${buildDockCss()}
${scoped(ROOT_CLASSES.noScrim, SCRIM_SELECTORS)} {
  background-image: none !important;
  background-color: transparent !important;
}
html.${ROOT_CLASSES.noScrim} ytlr-watch-default {
  text-shadow: 0 0 0.25rem rgba(0, 0, 0, 0.85), 0 0.0625rem 0.125rem rgba(0, 0, 0, 0.9);
}
${scoped(ROOT_CLASSES.noScrim, CAPTION_SELECTORS.concat(FOCUSED_SELECTORS).map(selector => `ytlr-watch-default ${selector}`))} {
  text-shadow: none;
}
html.${ROOT_CLASSES.hideWatermark} [${WATERMARK_ATTRIBUTE}="hidden"] {
  display: none !important;
}`;
}
