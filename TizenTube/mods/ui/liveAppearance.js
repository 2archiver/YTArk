import {
  GLASS_RIM, GLASS_SHEEN, GLASS_TEXT_SHADOW, SELECTED_TAB_FILL, SELECTED_TAB_RIM, SELECTED_TAB_SHEEN,
  TAB_RIM, clarityOf, glassBackdrop, glassTint,
} from './glassTokens.js';

/** Live TV components keep semantic element names even when CSS classes are
 * obfuscated. Inline fallbacks avoid depending on a conditional CSS parser.
 * No media, artwork, fullscreen overlay stage or arbitrary descendants are painted. */
export const LIVE_OLED = [
  '#container', '#app-background', 'ytlr-tv-browse-renderer', 'ytlr-tv-surface-content-renderer',
  'ytlr-guide-response', 'ytlr-classic-search-page', 'ytlr-account-selector',
  'yt-overlay-toast-renderer',
];
export const LIVE_GLASS = [
  'ytlr-guide-response', 'ytlr-search-bar ytlr-text-box',
  'yt-overlay-toast-renderer',
  '[role="tablist"]', '[role="tablist"] > [role="tab"]', '[role="tab"][aria-selected="true"]',
];
const PANEL_HEADER = 'ytlr-overlay-panel-header-renderer';
/** Player progress bar: its top edge places the glass pause dock. */
export const PROGRESS_BAR = 'ytlr-progress-bar, ytlr-redux-connect-ytlr-progress-bar';
const INTEREST = [...LIVE_OLED, ...LIVE_GLASS, PANEL_HEADER, PROGRESS_BAR].join(',');
/** Marks nodes YTArk painted as glass, so the focus lens knows its scope. */
export const GLASS_ATTRIBUTE = 'data-ytark-glass';
const DOCK_VARIABLE = '--ytark-dock-top';
const ORIGINAL_ATTRIBUTE = 'data-ytark-appearance-original';
const SAFE_PROPERTY = /^(?:background-(?:color|image)|box-sizing|backdrop-filter|box-shadow|text-shadow|border-(?:(?:top|right|bottom|left)-(?:color|width|style)|(?:top-left|top-right|bottom-left|bottom-right)-radius))$/;
const MEDIA = 'video, img, canvas, svg, ytlr-thumbnail-details, .caption-window, .captions-text';
export function createLiveAppearance({ documentObject, read, windowObject = null } = {}) {
  const d = documentObject;
  const w = windowObject || (d && d.defaultView);
  const originals = new Map();
  let observer = null;
  let routeObserver = null;
  let lastWatch = false;
  let timer = null;
  let running = false;
  let full = false;
  let applying = false;
  let mediaQuery = null;
  const onTransparencyChange = () => queue(true);
  let counts = { oled:0, glass:0, blur:false, dock:false };
  let dockTop = null;
  const enabled = () => read('oledBlack') === true || read('liquidGlass') === true;
  function remember(node, key) {
    if (!originals.has(node)) {
      // Navigation animations may clone themed components. A bounded snapshot
      // travels with such a clone so disabling the theme still restores it.
      let saved = [];
      try {
        const value = JSON.parse(node.getAttribute?.(ORIGINAL_ATTRIBUTE) || 'null');
        if (Array.isArray(value) && value.length <= 32) saved = value.filter(entry =>
          Array.isArray(entry) && SAFE_PROPERTY.test(entry[0]) && Array.isArray(entry[1])
          && typeof entry[1][0] === 'string' && entry[1][0].length <= 1024
          && ['', 'important'].includes(entry[1][1]));
      } catch (_) { /* malformed metadata never changes unrelated styles */ }
      originals.set(node, new Map(saved));
    }
    const props = originals.get(node);
    if (!props.has(key)) props.set(key, [node.style.getPropertyValue(key), node.style.getPropertyPriority(key)]);
  }
  function paint(node, values) {
    if (!node || !node.style || node.matches?.(MEDIA)) return;
    if (!originals.has(node) && originals.size >= 256) return;
    for (const key of Object.keys(values)) {
      remember(node, key);
      if (node.style.getPropertyValue(key) !== values[key] || node.style.getPropertyPriority(key) !== 'important') {
        node.style.setProperty(key, values[key], 'important');
      }
    }
    node.setAttribute?.(ORIGINAL_ATTRIBUTE, JSON.stringify([...originals.get(node)]));
  }
  function restore(node) {
    const props = originals.get(node);
    if (!props) return;
    for (const [key, [value, priority]] of props) {
      if (value) node.style.setProperty(key, value, priority);
      else node.style.removeProperty(key);
    }
    originals.delete(node);
    node.removeAttribute?.(ORIGINAL_ATTRIBUTE);
    node.removeAttribute?.(GLASS_ATTRIBUTE);
  }
  function nodes(selector) { try { return Array.from(d.querySelectorAll(selector)); } catch (_) { return []; } }
  function blurSupported() { try { return !!w?.CSS?.supports?.('backdrop-filter', 'blur(4px)'); } catch (_) { return false; } }
  const isWatch = () => /WEB_PAGE_TYPE_(WATCH|SHORTS)/.test(d.body.className || '');
  function panelSurfaces() {
    const viewport = w?.innerWidth || d.documentElement?.clientWidth || 0;
    const height = w?.innerHeight || d.documentElement?.clientHeight || 0;
    if (!viewport) return [];
    // Renderer content can itself be a fullscreen host. Only theme a visibly
    // bounded panel; never paint the full-screen overlay that contains it.
    const panels = new Set(nodes('.ytLrOverlayPanelRendererContent, .ytLrOverlayTwoPanelRendererActionPanel').filter(node => {
      const rect = node.getBoundingClientRect?.();
      return !!rect && rect.width >= viewport * 0.15 && rect.width < viewport * 0.85
        && (!height || rect.height <= height * 1.05);
    }));
    for (const header of nodes(PANEL_HEADER)) {
      // The semantic panel renderer may span the entire screen. Find the
      // bounded side panel around its header, never style the fullscreen host.
      let candidate = null;
      for (let node = header.parentElement; node && node !== d.body; node = node.parentElement) {
        const rect = node.getBoundingClientRect?.();
        if (!rect || rect.width <= 0) continue;
        if (rect.width >= viewport * 0.85) break;
        if (rect.width >= viewport * 0.15) candidate = node;
      }
      if (candidate) panels.add(candidate);
    }
    return [...panels];
  }
  /** Top edge of the pause dock: a little above the live progress bar, so the
   * title and channel line sit on the glass too. Stays at the CSS default when
   * no progress bar is measurable. Written on <html> only, never the player. */
  function placeDock(watch) {
    const root = d && d.documentElement;
    let top = null;
    if (watch && read('liquidGlass') === true && read('liquidGlassPlayerDock') !== false) {
      const height = w?.innerHeight || root?.clientHeight || 0;
      const bar = nodes(PROGRESS_BAR).map(node => node.getBoundingClientRect?.()).find(rect => rect && rect.width > 0 && rect.height > 0);
      if (bar && height && bar.top > height * 0.4 && bar.top < height * 0.95) {
        const percent = Math.round(Math.min(0.8, Math.max(0.35, (bar.top - height * 0.15) / height)) * 1000) / 10;
        top = `${percent}%`;
      }
    }
    counts.dock = watch && read('liquidGlass') === true && read('liquidGlassPlayerDock') !== false;
    if (top === dockTop || !root?.style) return;
    dockTop = top;
    if (top) root.style.setProperty(DOCK_VARIABLE, top);
    else root.style.removeProperty(DOCK_VARIABLE);
  }
  function apply() {
    if (!d || !d.body || applying) return;
    applying = true;
    try {
      for (const node of [...originals.keys()]) restore(node);
      counts = { oled:0, glass:0, blur:blurSupported(), dock:false };
      if (!enabled()) {
        placeDock(false);
        if (observer) observer.disconnect();
        observer=null; routeObserver?.disconnect(); routeObserver=null; running=false;
        mediaQuery?.removeEventListener?.('change', onTransparencyChange);
        mediaQuery=null;
        return;
      }
      const watch = isWatch();
      lastWatch = watch;
      const panels = panelSurfaces();
      if (read('oledBlack') === true) {
        for (const node of [...nodes(LIVE_OLED.join(',')), ...panels]) {
          // Browse surfaces can cover the separate player layer in watch mode.
          if (watch && node.matches?.('ytlr-tv-browse-renderer, ytlr-tv-surface-content-renderer')) continue;
          paint(node, {'background-color':'rgb(0, 0, 0)', 'background-image':'none'});
          counts.oled += 1;
        }
      }
      if (enabled()) for (const header of nodes(PANEL_HEADER)) {
        paint(header, {'background-color':'transparent', 'background-image':'none'});
      }
      if (read('liquidGlass') === true) {
        let reduce = false;
        try { reduce = w?.matchMedia?.('(prefers-reduced-transparency: reduce)').matches === true; } catch (_) { /* unavailable */ }
        const oled = read('oledBlack') === true;
        const clarity = clarityOf(read('liquidGlassClarity'));
        const blurAllowed = counts.blur && !reduce && read('liquidGlassBlur') !== false;
        counts.blur = blurAllowed;
        for (const node of [...nodes(LIVE_GLASS.join(',')), ...panels]) {
          const panel = panels.includes(node) || node.matches?.('.ytLrDialogRenderer');
          const tabList = node.matches?.('[role="tablist"]');
          const tab = node.matches?.('[role="tab"]');
          const selectedTab = tab && node.getAttribute?.('aria-selected') === 'true';
          const small = node.matches?.('ytlr-search-bar ytlr-text-box, yt-overlay-toast-renderer');
          // Real see-through glass: a light dark tint over a blurred, more
          // saturated backdrop. On the watch page the quality notice and the
          // player menus stay clear too (4.5.1 made them 92% opaque, which is
          // the reported "no transparency"); a text shadow keeps them legible
          // over bright video. Without blur the tint is stronger instead, so
          // sharp text underneath cannot read as a double image.
          let values;
          if (tab && !selectedTab) {
            values = { 'background-color':'transparent', 'background-image':'none', 'box-shadow':'none' };
          } else if (tab) {
            values = { 'background-color':SELECTED_TAB_FILL, 'background-image':SELECTED_TAB_SHEEN, 'box-shadow':SELECTED_TAB_RIM };
          } else if (reduce) {
            values = { 'background-color':oled ? 'rgb(0, 0, 0)' : 'rgb(20, 24, 32)', 'background-image':'none', 'box-shadow':GLASS_RIM };
          } else {
            const overVideo = watch && (panel || small);
            values = {
              'background-color':glassTint({ clarity, oled, blur:blurAllowed, watch:overVideo, small }),
              'background-image':GLASS_SHEEN,
              'box-shadow':tabList ? TAB_RIM : GLASS_RIM,
            };
            if (overVideo) values['text-shadow'] = GLASS_TEXT_SHADOW;
          }
          values['backdrop-filter'] = blurAllowed && !tab ? glassBackdrop(clarity, { small: small || tabList }) : 'none';
          paint(node, values);
          if (!tab) node.setAttribute?.(GLASS_ATTRIBUTE, 'true');
          counts.glass += 1;
        }
      }
      placeDock(watch);
    } finally { applying = false; }
  }
  function queue(needsFull) {
    full = full || needsFull;
    if (timer !== null) return;
    const later = w?.requestAnimationFrame ? callback => w.requestAnimationFrame(callback) : callback => setTimeout(callback, 16);
    timer = later(() => {
      timer = null;
      if (!running || !enabled()) { full=false; return; }
      for (const node of [...originals.keys()]) if (node.isConnected === false) restore(node);
      if (full) apply();
      full=false;
    });
  }
  function start() {
    if (!d || !d.body || running || !enabled()) return;
    running = true;
    try {
      mediaQuery=w?.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-reduced-motion: reduce)') || null;
      mediaQuery?.addEventListener?.('change', onTransparencyChange);
    } catch (_) { /* unavailable */ }
    const Observer = w?.MutationObserver || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
    if (!Observer) return;
    observer = new Observer(records => {
      if (!enabled() || applying) return;
      for (const record of records) {
        for (const node of [...record.addedNodes || [], ...record.removedNodes || []]) {
          if (node.nodeType === 1 && (node.matches?.(INTEREST) || node.querySelector?.(INTEREST))) { queue(true); break; }
        }
      }
    });
    // Deliberately omit style attributes: our own writes cannot form a loop.
    observer.observe(d.body, { childList:true, subtree:true });
    lastWatch = isWatch();
    routeObserver = new Observer(() => {
      const watch = isWatch();
      if (watch !== lastWatch) { lastWatch = watch; queue(true); }
    });
    routeObserver.observe(d.body, { attributes:true, attributeFilter:['class'] });
  }
  function status() {
    const sample = nodes('#container')[0];
    let background = 'unavailable';
    try { if (sample && w?.getComputedStyle) background = w.getComputedStyle(sample).backgroundColor; } catch (_) { /* unavailable */ }
    return { ...counts, background, managedNodes:originals.size };
  }
  function destroy() {
    running = false;
    mediaQuery?.removeEventListener?.('change', onTransparencyChange);
    mediaQuery=null;
    if (observer) observer.disconnect();
    observer=null;
    routeObserver?.disconnect(); routeObserver=null;
    if (timer !== null) {
      if (w?.cancelAnimationFrame) w.cancelAnimationFrame(timer); else clearTimeout(timer);
      timer=null;
    }
    for (const node of [...originals.keys()]) restore(node);
    placeDock(false);
    full=false;
  }
  return { apply, start, status, destroy };
}
