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
  dock: 'ytark-glass-player-bar',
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
/** Pages where glass sits over the video surface: tint only, never blur. */
export const PLAYBACK_BODIES = Object.freeze(['body.WEB_PAGE_TYPE_WATCH', 'body.WEB_PAGE_TYPE_SHORTS']);
const BROWSE_BODY = 'body:not(.WEB_PAGE_TYPE_WATCH):not(.WEB_PAGE_TYPE_SHORTS)';

function clarityRules(clarity, panels) {
  const root = `html.${ROOT_CLASSES.glass}.${CLARITY_CLASSES[clarity]}`;
  const list = (prefix, selectors) => selectors.map(selector => `${prefix} ${selector}`).join(',\n');
  const playback = (prefix, selectors) => PLAYBACK_BODIES
    .map(body => selectors.map(selector => `${prefix} ${body} ${selector}`).join(',\n')).join(',\n');
  const browse = (prefix, selectors) => selectors.map(selector => `${prefix} ${BROWSE_BODY} ${selector}`).join(',\n');
  return `${list(root, panels)} {
  background-color: ${glassTint({ clarity })} !important;
}
${list(`${root}.${ROOT_CLASSES.oled}`, panels)} {
  background-color: ${glassTint({ clarity, oled: true })} !important;
}
${list(root, SMALL_GLASS_SURFACES)} {
  background-color: ${glassTint({ clarity, small: true })} !important;
}
${playback(root, panels)} {
  background-color: ${glassTint({ clarity, watch: true })} !important;
}
${playback(`${root}.${ROOT_CLASSES.oled}`, panels)} {
  background-color: ${glassTint({ clarity, watch: true, oled: true })} !important;
}
${playback(root, SMALL_GLASS_SURFACES)} {
  text-shadow: ${GLASS_TEXT_SHADOW};
}
@supports (backdrop-filter: blur(1px)) {
  ${browse(`${root}.${ROOT_CLASSES.blur}`, panels)} {
    backdrop-filter: ${glassBackdrop(clarity)};
  }
  ${browse(`${root}.${ROOT_CLASSES.blur}`, SMALL_GLASS_SURFACES)} {
    backdrop-filter: ${glassBackdrop(clarity, { small: true })};
  }
}`;
}

export function buildGlassCss() {
  const panels = scoped(ROOT_CLASSES.glass, GLASS_SURFACES);
  const playbackPanels = PLAYBACK_BODIES
    .map(body => GLASS_SURFACES.map(selector => `html.${ROOT_CLASSES.glass} ${body} ${selector}`).join(',\n')).join(',\n');
  return `${panels} {
  background-color: ${glassTint({})} !important;
  background-image: ${GLASS_SHEEN} !important;
  /* Rim light is inset shadow only: it never changes the native box size. */
  box-shadow: ${GLASS_RIM};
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
/* Over video, blur costs the most and (with a separate video surface) can
   render as a solid box, so playback glass is tint only. */
${playbackPanels} {
  backdrop-filter: none !important;
}
@media (prefers-reduced-transparency: reduce) {
  ${panels} {
    background-color: rgb(20, 24, 32) !important;
    background-image: none !important;
    backdrop-filter: none !important;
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
  contain: layout style paint;
  transform-origin: 0 0;
  will-change: transform;
  /* Only transform and opacity animate: size changes are played as a scale
     from the old box (FLIP), so a move never relayouts or repaints the lens. */
  transition: transform 300ms cubic-bezier(0.3, 1.3, 0.5, 1), opacity 160ms ease-out;
}
${lens}[data-visible="true"] { opacity: 1; }
${lens}[data-instant="true"] { transition: none; }
${lens} .${LENS_CLASS}-body {
  position: absolute;
  left: 0; top: 0; right: 0; bottom: 0;
  border-radius: inherit;
  overflow: hidden;
  background-color: rgba(255, 255, 255, 0.06);
  background-image: radial-gradient(120% 140% at 20% 0%, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0) 46%), linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 40%, rgba(255, 255, 255, 0) 72%, rgba(255, 255, 255, 0.14));
  /* No backdrop blur and no large blurred shadows: the lens moves on every
     key press, and either would be re-rendered for every frame of the move. */
  box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, 0.85), inset 0 -1px 0 rgba(255, 255, 255, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.3);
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
${lens}[data-move="v"][data-phase="a"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-v-a 420ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="v"][data-phase="b"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-v-b 420ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="h"][data-phase="a"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-h-a 420ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-move="h"][data-phase="b"] .${LENS_CLASS}-body { animation: ytark-lens-jelly-h-b 420ms cubic-bezier(0.25, 0.8, 0.35, 1); }
${lens}[data-dir="down"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-down-a 480ms ease-out; }
${lens}[data-dir="down"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-down-b 480ms ease-out; }
${lens}[data-dir="up"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-up-a 480ms ease-out; }
${lens}[data-dir="up"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-up-b 480ms ease-out; }
${lens}[data-dir="right"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-right-a 480ms ease-out; }
${lens}[data-dir="right"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-right-b 480ms ease-out; }
${lens}[data-dir="left"][data-phase="a"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-left-a 480ms ease-out; }
${lens}[data-dir="left"][data-phase="b"] .${LENS_CLASS}-sheen { animation: ytark-lens-sheen-left-b 480ms ease-out; }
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
 * Glass player bar (4.6.1). The paused player's button row (channel icon,
 * Description, Subscribe, transport, like/dislike group, captions, Settings)
 * lives in `ytlr-player-actions-container`. The row itself gets one glass
 * surface, and the separate grey pills inside it are made transparent, so the
 * buttons read as one joined bar with no gaps. Everything is static CSS: no
 * node is added to the player tree and nothing is measured at runtime.
 *
 * The bar is padded with an outer spread shadow in the same tint, so the
 * native box size (and therefore spatial navigation) is unchanged. The
 * focused button keeps the frontend's own white highlight: anything that is
 * focused, or inside the focused button, is left alone.
 */
export const PLAYER_BAR = 'ytlr-player-actions-container';
const FOCUSED = ['.zylon-focus', '.ytLrButtonFocused'];
const KEEP_IN_BAR = ['ytlr-progress-bar', 'ytlr-multi-markers-player-bar-renderer', 'img', 'yt-img-shadow'];
const BAR_PAD = '0.75rem';
/* Spread shadows fill their whole area, so a translucent bar can only use
   one: the tint itself. The rim is an outline drawn at the padded edge. */
function barShadow(tint) {
  return `0 0 0 ${BAR_PAD} ${tint}`;
}
export function buildPlayerBarCss() {
  const root = `html.${ROOT_CLASSES.glass}.${ROOT_CLASSES.dock}`;
  const notFocused = FOCUSED.map(marker => `:not(${marker}):not(${marker} *)`).join('')
    // If the row ever holds the seek bar or artwork, leave their colours alone.
    + KEEP_IN_BAR.map(selector => `:not(${selector}):not(${selector} *)`).join('');
  const tinted = (clarity, oled) => `${root}.${CLARITY_CLASSES[clarity]}${oled ? `.${ROOT_CLASSES.oled}` : ''} ${PLAYER_BAR}`;
  const rule = (selector, tint) => `${selector} {
  background-color: ${tint} !important;
  box-shadow: ${barShadow(tint)} !important;
}`;
  return `${root} ${PLAYER_BAR} {
  border-radius: 9999px !important;
  background-image: none !important;
  outline: 1px solid rgba(255, 255, 255, 0.24) !important;
  outline-offset: ${BAR_PAD} !important;
}
${rule(`${root} ${PLAYER_BAR}`, glassTint({ watch: true }))}
${CLARITY_LEVELS.map(clarity => [
    rule(tinted(clarity, false), glassTint({ clarity, watch: true })),
    rule(tinted(clarity, true), glassTint({ clarity, watch: true, oled: true })),
  ].join('\n')).join('\n')}
${root} ${PLAYER_BAR} *${notFocused} {
  background-color: transparent !important;
  box-shadow: none !important;
}
@media (prefers-reduced-transparency: reduce) {
  ${root} ${PLAYER_BAR} {
    background-color: rgb(20, 24, 32) !important;
    background-image: none !important;
    box-shadow: 0 0 0 ${BAR_PAD} rgb(20, 24, 32) !important;
    outline: none !important;
  }
}`;
}

/** Static feature CSS; activates only through the root classes. */
export function buildAppearanceCss() {
  return `/* ytark-appearance v7 */
${buildOledCss()}
${buildGlassCss()}
${buildLensCss()}
${buildPlayerBarCss()}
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
