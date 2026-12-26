import {
  CONTROL_FILL, CONTROL_RIM, CONTROL_SHEEN, GLASS_RIM, GLASS_SHEEN, GLASS_TEXT_SHADOW, NOTICE_BACKDROP,
  PANEL_BACKDROP, PANEL_RIM, SOLID, glassTint, sidebarFade,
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
  noScrim: 'ytark-no-player-scrim',
  hideWatermark: 'ytark-hide-watermark',
});

/**
 * Set by ui/liveAppearance.js on the few surfaces a selector alone cannot
 * identify safely: "panel" (a bounded side pop-up, never its fullscreen host),
 * "sidebar" / "sidebar-wide", "clear" (the sidebar's outer element when an
 * inner one is painted) and "control" (a round button).
 */
export const SURFACE_ATTRIBUTE = 'data-ytark-surface';
const surface = name => `[${SURFACE_ATTRIBUTE}="${name}"]`;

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

/** Any page but the player. Named by what it is not: other page types have no known list. */
const BROWSE_BODY = 'body:not(.WEB_PAGE_TYPE_WATCH):not(.WEB_PAGE_TYPE_SHORTS)';
// Solid TV surfaces only. Never paint watch/player hosts or use universal
// descendant rules: transparent transport controls must leave the video visible.
export const OLED_SURFACES = Object.freeze([
  BROWSE_BODY, '#container', '#app-background', `${BROWSE_BODY} ytlr-tv-browse-renderer`, `${BROWSE_BODY} ytlr-tv-surface-content-renderer`,
  'ytlr-guide-response', 'ytlr-classic-search-page', 'ytlr-account-selector', 'yt-overlay-toast-renderer', 'ytlr-browse', 'ytlr-search', 'ytlr-settings',
  '.ytLrGuide', '.ytLrGuideRenderer', '.ytLrGuideContent',
  '.ytLrBrowse', '.ytLrSearch', '.ytLrSettings',
  '.ytLrTvBrowseRendererHost', '.ytLrGuideResponseContainer',
  '.ytLrClassicSearchPageHost', '.ytLrAccountSelectorHost',
  surface('panel'), '.ytLrDialogRenderer', '.ytLrAccountPicker', '.ytLrOverlayToastRenderer',
]);

/** Headers blend into their panel instead of showing as a second box. */
const PANEL_HEADERS = ['.ytLrOverlayPanelHeaderRenderer', 'ytlr-overlay-panel-header-renderer'];

export function buildOledCss() {
  return `html.${ROOT_CLASSES.oled} {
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
${scoped(ROOT_CLASSES.oled, PANEL_HEADERS)} {
  background-color: transparent !important;
  background-image: none !important;
}
`;
}

/** Glass that a plain selector can identify. Never the fullscreen video layer. */
export const NOTICE_SURFACES = Object.freeze(['yt-overlay-toast-renderer', '.ytLrOverlayToastRenderer', '.ytLrDialogRenderer']);
export const CONTROL_SURFACES = Object.freeze(['ytlr-search-bar ytlr-text-box', '.ytLrSearchVoiceMicButtonHost', surface('control')]);
/** Pages where glass sits over the video surface: tint only, never blur. */
export const PLAYBACK_BODIES = Object.freeze(['body.WEB_PAGE_TYPE_WATCH', 'body.WEB_PAGE_TYPE_SHORTS']);
/** YouTube marks the closed sidebar with this class, on it or above it. */
export const SIDEBAR_CLOSED = 'ytLrGuideResponseCollapsed';
/** Set on <html> once that class has been seen, so "open" can be told apart. */
export const SIDEBAR_STATE_CLASS = 'ytark-sidebar-states';

const FOCUSED_BUTTONS = ['yt-button-container.zylon-focus', 'ytlr-button.zylon-focus', '.ytLrButtonFocused'];
const GLASS = `html.${ROOT_CLASSES.glass}`;
const GLASS_OLED = `${GLASS}.${ROOT_CLASSES.oled}`;

const each = (prefixes, selectors) => prefixes
  .flatMap(prefix => selectors.map(selector => `${prefix} ${selector}`)).join(',\n');
const rule = (selectors, lines) => `${selectors} {\n${lines.map(line => `  ${line}`).join('\n')}\n}`;
const paint = (color, image, shadow) => [`background-color: ${color} !important;`,
  `background-image: ${image} !important;`, `box-shadow: ${shadow} !important;`];

export function buildGlassCss() {
  const overVideo = root => PLAYBACK_BODIES.map(body => `${root} ${body}`);
  const panel = [surface('panel')];
  const openSidebar = `${surface('sidebar')}:not(.${SIDEBAR_CLOSED}):not(.${SIDEBAR_CLOSED} *)`;
  const states = `.${SIDEBAR_STATE_CLASS}`;
  const sidebar = [surface('sidebar'), surface('sidebar-wide')];
  const notFocused = ':not(.zylon-focus):not(.ytLrButtonFocused)';
  const everything = [...NOTICE_SURFACES, ...CONTROL_SURFACES, ...panel, ...sidebar, '[role="tablist"]'];
  return [
    rule(each([GLASS], PANEL_HEADERS), ['background-color: transparent !important;', 'background-image: none !important;']),
    // Notices and dialogs.
    rule(each([GLASS], NOTICE_SURFACES), [...paint(glassTint('page'), GLASS_SHEEN, GLASS_RIM), 'border-radius: 1.25rem !important;']),
    rule(each([GLASS_OLED], NOTICE_SURFACES), [`background-color: ${glassTint('page', true)} !important;`]),
    // Search, microphone and other round buttons. The native white focus pill wins.
    rule(CONTROL_SURFACES.map(selector => `${GLASS} ${selector}${notFocused}`).join(',\n'), paint(CONTROL_FILL, CONTROL_SHEEN, CONTROL_RIM)),
    rule(each([GLASS], ['ytlr-search-bar ytlr-text-box']), ['border-radius: 9999px !important;']),
    // Tabs: one glass strip. The selected and the focused tab keep YouTube's own
    // colours: their text colour is chosen for that fill.
    rule(each([GLASS], ['[role="tablist"]']), [...paint(CONTROL_FILL, CONTROL_SHEEN, CONTROL_RIM), 'border-radius: 9999px !important;']),
    rule(`${GLASS} [role="tablist"] > [role="tab"]:not([aria-selected="true"])${notFocused}`, paint('transparent', 'none', 'none')),
    // Sidebar: a fade while closed (or when its state is unknown), a pane when open.
    rule(each([GLASS], sidebar), paint('transparent', sidebarFade(), 'none')),
    rule(each([GLASS_OLED], sidebar), [`background-image: ${sidebarFade(true)} !important;`]),
    rule(each([GLASS], [surface('clear')]), ['background-color: transparent !important;', 'background-image: none !important;']),
    rule(`${GLASS}${states} ${openSidebar}`, [...paint(glassTint('sidebar'), GLASS_SHEEN, GLASS_RIM), 'border-radius: 0 2rem 2rem 0 !important;']),
    rule(`${GLASS_OLED}${states} ${openSidebar}`, [`background-color: ${glassTint('sidebar', true)} !important;`]),
    // Side pop-ups, YTArk Settings included.
    rule(each([GLASS], panel), paint(glassTint('panelFlat'), GLASS_SHEEN, PANEL_RIM)),
    rule(each([GLASS_OLED], panel), [`background-color: ${glassTint('panelFlat', true)} !important;`]),
    `@supports (backdrop-filter: blur(1px)) {
${rule(each([GLASS], panel), [`background-color: ${glassTint('panel')} !important;`, `backdrop-filter: ${PANEL_BACKDROP};`])}
${rule(each([GLASS_OLED], panel), [`background-color: ${glassTint('panel', true)} !important;`])}
${rule(each([GLASS], NOTICE_SURFACES), [`backdrop-filter: ${NOTICE_BACKDROP};`])}
${rule(`${GLASS}${states} ${openSidebar}`, [`backdrop-filter: ${PANEL_BACKDROP};`])}
}`,
    // Over video: a clear tint, no blur, and a text shadow for legibility.
    rule(each(overVideo(GLASS), [...NOTICE_SURFACES, ...panel]), [`background-color: ${glassTint('video')} !important;`,
      `text-shadow: ${GLASS_TEXT_SHADOW};`]),
    rule(each(overVideo(GLASS_OLED), NOTICE_SURFACES), [`background-color: ${glassTint('video', true)} !important;`]),
    rule(each(overVideo(GLASS), panel), [`background-color: ${glassTint('videoMenu')} !important;`]),
    rule(each(overVideo(GLASS_OLED), panel), [`background-color: ${glassTint('videoMenu', true)} !important;`]),
    // Dark text on the white focus pill needs no shadow.
    rule(each(overVideo(GLASS), [...NOTICE_SURFACES, ...panel].flatMap(host => FOCUSED_BUTTONS.map(button => `${host} ${button}`))),
      ['text-shadow: none;']),
    rule(each(overVideo(GLASS), everything), ['backdrop-filter: none !important;']),
    buildFocusCss(),
    `@media (prefers-reduced-transparency: reduce) {
${rule([each([GLASS, GLASS_OLED, ...overVideo(GLASS), ...overVideo(GLASS_OLED)], [...NOTICE_SURFACES, ...panel, ...sidebar]),
    `${GLASS}${states} ${openSidebar}`, `${GLASS_OLED}${states} ${openSidebar}`].join(',\n'),
    [`background-color: ${SOLID} !important;`, 'background-image: none !important;', 'backdrop-filter: none !important;'])}
}`,
  ].join('\n');
}

/**
 * The focused button settles into place. It is the button itself that moves, on
 * the frame focus arrives, so it cannot trail behind the remote the way the
 * separate 4.6 focus lens did. `scale` leaves any native `transform` alone and
 * runs on the compositor.
 */
export function buildFocusCss() {
  const places = [surface('panel'), PLAYER_BAR];
  return `@keyframes ytark-glass-settle {
  0% { scale: 0.94; }
  60% { scale: 1.02; }
  100% { scale: 1; }
}
${places.flatMap(place => FOCUSED_BUTTONS.map(button => `${GLASS} ${place} ${button}`)).join(',\n')} {
  animation: ytark-glass-settle 180ms ease-out;
}
@media (prefers-reduced-motion: reduce) {
  ${places.flatMap(place => FOCUSED_BUTTONS.map(button => `${GLASS} ${place} ${button}`)).join(',\n  ')} {
    animation: none;
  }
}`;
}

/**
 * Glass player bar. The paused player's button row (channel icon, Description,
 * Subscribe, transport, like/dislike group, captions, Settings) lives in
 * `ytlr-player-actions-container`. The row gets one glass surface and the grey
 * pills inside it become transparent, so the buttons read as one bar.
 *
 * The bar is padded with an outer spread shadow in the same tint, so the
 * native box size (and therefore spatial navigation) is unchanged.
 *
 * Which pills to keep: the frontend puts `.zylon-focus` on every element from
 * the page root down to the focused button. 4.6.1 excluded "anything inside a
 * focused element", which on that path is everything, so the pills stayed grey
 * for as long as the bar had focus. The exclusion now starts at the innermost
 * focused element.
 */
export const PLAYER_BAR = 'ytlr-player-actions-container';
const KEEP_IN_BAR = ['ytlr-progress-bar', 'ytlr-multi-markers-player-bar-renderer', 'img', 'yt-img-shadow'];
const BAR_PAD = '0.75rem';
export function buildPlayerBarCss() {
  const innermost = '.zylon-focus:not(:has(.zylon-focus))';
  const plain = [':not(.zylon-focus)', ':not(.ytLrButtonFocused)', `:not(${innermost} *)`, ':not(.ytLrButtonFocused *)',
    // If the row ever holds the seek bar or artwork, leave their colours alone.
    ...KEEP_IN_BAR.flatMap(selector => [`:not(${selector})`, `:not(${selector} *)`])].join('');
  const bar = (root, tint) => rule(`${root} ${PLAYER_BAR}`, [`background-color: ${tint} !important;`,
    `box-shadow: 0 0 0 ${BAR_PAD} ${tint} !important;`]);
  return `${rule(`${GLASS} ${PLAYER_BAR}`, ['border-radius: 9999px !important;', 'background-image: none !important;',
    'outline: 1px solid rgba(255, 255, 255, 0.22) !important;', `outline-offset: ${BAR_PAD} !important;`])}
${bar(GLASS, glassTint('video'))}
${bar(GLASS_OLED, glassTint('video', true))}
${GLASS} ${PLAYER_BAR} *${plain} {
  background-color: transparent !important;
  box-shadow: none !important;
}
@media (prefers-reduced-transparency: reduce) {
  ${GLASS} ${PLAYER_BAR} {
    background-color: ${SOLID} !important;
    box-shadow: 0 0 0 ${BAR_PAD} ${SOLID} !important;
    outline: none !important;
  }
}`;
}

/** Static feature CSS; activates only through the root classes. */
export function buildAppearanceCss() {
  return `/* ytark-appearance v9 */
html.${ROOT_CLASSES.oled}, html.${ROOT_CLASSES.glass} { --ytark-theme: 1; }
${buildOledCss()}
${buildGlassCss()}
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
