import {
  SIDEBAR_CLOSED, SIDEBAR_STATE_CLASS, SURFACE_ATTRIBUTE,
} from './appearanceStyles.js';

/**
 * Finds the few surfaces OLED Black and Liquid Glass cannot name with a plain
 * selector, and labels them once. The stylesheet does all the painting.
 *
 * Up to 4.7 this module painted instead: it searched the page for some twenty
 * selectors for every node YouTube TV added or removed, and on a match it
 * stripped and rewrote the inline styles of every themed element, forcing the
 * whole surface (blur included) to be redrawn. Scrolling a row did that over
 * and over. Now a burst of changes costs one check per frame that compares a
 * few live collections, and nothing already labelled is touched again.
 */

const PANEL_HEADER = 'ytlr-overlay-panel-header-renderer';
const PANEL_CLASSES = ['ytLrOverlayPanelRendererContent', 'ytLrOverlayTwoPanelRendererActionPanel', 'ytLrAnimatedOverlayContainer'];
const SIDEBAR = 'ytlr-guide-response';
const SIDEBAR_BODY = 'ytLrGuideResponseContainer';
const BUTTON = 'ytlr-button';
/** Buttons in these already have their own treatment, or belong to artwork. */
const NOT_A_CONTROL = ['ytlr-player-actions-container', SIDEBAR, `[${SURFACE_ATTRIBUTE}="panel"]`, 'ytlr-tile-renderer'].join(',');

const SETTLE_MS = 400;
const RECHECK_MS = 180;
const MAX_CONTROLS_PER_PASS = 40;

export function createLiveAppearance({ documentObject: d, read, windowObject = null, onLabelled = () => {} } = {}) {
  const w = windowObject || (d && d.defaultView);
  const labelled = new Map();
  let judged = new WeakSet(); // buttons already looked at
  let observer = null;
  let frame = null;
  let controlTimer = null;
  let recheckTimer = null;
  let lastChangeAt = 0;
  let rechecks = 0;
  let live = null;
  let sidebarBody = null;

  const glassOn = () => read('liquidGlass') === true;
  const enabled = () => glassOn() || read('oledBlack') === true;
  const later = (fn, ms) => (w?.setTimeout || setTimeout)(fn, ms);
  const cancelLater = id => (w?.clearTimeout || clearTimeout)(id);
  const time = () => (w?.performance?.now ? w.performance.now() : Date.now());
  const list = nodes => Array.from(nodes || []);

  /** Live collections: reading `.length` costs nothing while the page is still. */
  function collections() {
    if (!live) {
      const byTag = name => (d.getElementsByTagName ? d.getElementsByTagName(name) : d.querySelectorAll(name));
      const byClass = name => (d.getElementsByClassName ? d.getElementsByClassName(name) : d.querySelectorAll(`.${name}`));
      const fresh = {
        get headers() { return byTag(PANEL_HEADER); },
        get panels() { return PANEL_CLASSES.map(byClass); },
        get sidebars() { return byTag(SIDEBAR); },
        get closed() { return byClass(SIDEBAR_CLOSED); },
        get buttons() { return byTag(BUTTON); },
      };
      // A document without live collections is queried again each time.
      live = d.getElementsByTagName && d.getElementsByClassName
        ? { headers: fresh.headers, panels: fresh.panels, sidebars: fresh.sidebars, closed: fresh.closed, buttons: fresh.buttons }
        : fresh;
    }
    return live;
  }

  function label(node, name) {
    if (!node || labelled.get(node) === name) return;
    labelled.set(node, name);
    node.setAttribute(SURFACE_ATTRIBUTE, name);
  }
  function unlabel(node) {
    labelled.delete(node);
    node.removeAttribute?.(SURFACE_ATTRIBUTE);
  }

  const viewport = () => ({
    width: w?.innerWidth || d.documentElement?.clientWidth || 0,
    height: w?.innerHeight || d.documentElement?.clientHeight || 0,
  });
  function isBounded(rect, view) {
    return !!rect && rect.width >= view.width * 0.15 && rect.width < view.width * 0.85
      && (!view.height || rect.height <= view.height * 1.05);
  }

  /** The bounded side panel around a header; its renderer can fill the screen. */
  function panelAround(header, view) {
    let found = null;
    for (let node = header.parentElement; node && node !== d.body; node = node.parentElement) {
      if (labelled.get(node) === 'panel') return node;
      const rect = node.getBoundingClientRect?.();
      if (!rect || rect.width <= 0) continue;
      if (rect.width >= view.width * 0.85) break;
      if (rect.width >= view.width * 0.15) found = node;
    }
    return found;
  }

  function findPanels() {
    const { headers, panels } = collections();
    const candidates = panels.flatMap(list).filter(node => labelled.get(node) !== 'panel');
    const loose = list(headers).filter(header => !insidePanel(header));
    if (!candidates.length && !loose.length) return true;
    const view = viewport();
    if (!view.width) return false;
    let settled = true;
    for (const node of candidates) {
      const rect = node.getBoundingClientRect?.();
      if (isBounded(rect, view)) label(node, 'panel');
      else if (!rect || rect.width <= 0) settled = false; // still opening
    }
    for (const header of loose) {
      if (insidePanel(header)) continue;
      const panel = panelAround(header, view);
      if (panel) label(panel, 'panel');
      else settled = false;
    }
    return settled;
  }
  function insidePanel(node) {
    for (let current = node.parentElement; current && current !== d.body; current = current.parentElement) {
      if (labelled.get(current) === 'panel') return true;
    }
    return false;
  }

  function findSidebar() {
    const { sidebars, closed } = collections();
    if (closed.length && !d.documentElement.classList.contains(SIDEBAR_STATE_CLASS)) {
      d.documentElement.classList.add(SIDEBAR_STATE_CLASS);
    }
    for (const host of list(sidebars)) {
      const state = labelled.get(host);
      if (state && (state !== 'clear' || (sidebarBody && sidebarBody.isConnected !== false))) continue;
      const body = host.querySelector?.(`.${SIDEBAR_BODY}`) || null;
      const target = body || host;
      const view = viewport();
      const rect = target.getBoundingClientRect?.();
      if (!rect || rect.width <= 0) continue;
      label(target, view.width && rect.width <= view.width * 0.45 ? 'sidebar' : 'sidebar-wide');
      if (body) { label(host, 'clear'); sidebarBody = body; }
    }
  }

  /**
   * Round grey buttons ("More", channel page actions). Which element paints the
   * pill is not visible from its name, so its computed style decides. Runs only
   * once the page has been still for a moment, and once per button.
   */
  function findControls() {
    if (!glassOn() || !w?.getComputedStyle) return;
    let budget = MAX_CONTROLS_PER_PASS;
    for (const button of list(collections().buttons)) {
      if (judged.has(button)) continue;
      if (budget-- <= 0) { waitForStillness(); return; }
      judged.add(button);
      if (button.closest?.(NOT_A_CONTROL)) continue;
      for (const node of [button, ...list(button.children).slice(0, 3)]) {
        let style;
        try { style = w.getComputedStyle(node); } catch (_) { break; }
        const alpha = /^rgba\([^)]*,\s*(0?\.\d+)\)$/.exec(style?.backgroundColor || '');
        const height = node.getBoundingClientRect?.().height || 0;
        if (!alpha || Number(alpha[1]) > 0.5 || height <= 0) continue;
        const radius = style.borderTopLeftRadius || '';
        if (radius.endsWith('%') ? parseFloat(radius) >= 40 : parseFloat(radius) >= height * 0.4) {
          label(node, 'control');
          break;
        }
      }
    }
  }
  function waitForStillness() {
    if (controlTimer !== null || !glassOn()) return;
    controlTimer = later(() => {
      controlTimer = null;
      if (time() - lastChangeAt < SETTLE_MS) waitForStillness();
      else findControls();
    }, SETTLE_MS);
  }

  /** One pass. Cheap when nothing new appeared. */
  function scan() {
    if (!d?.body || !enabled()) return;
    for (const node of [...labelled.keys()]) if (node.isConnected === false) unlabel(node);
    const settled = findPanels();
    if (glassOn()) findSidebar();
    if (settled) rechecks = 0;
    else if (recheckTimer === null && rechecks < 5) {
      // A panel that is still sliding in has no size yet.
      rechecks += 1;
      recheckTimer = later(() => { recheckTimer = null; scan(); }, RECHECK_MS);
    }
    waitForStillness();
    onLabelled(true);
  }

  function onChange() {
    lastChangeAt = time();
    if (frame !== null) return;
    const next = w?.requestAnimationFrame ? fn => w.requestAnimationFrame(fn) : fn => later(fn, 16);
    frame = next(() => { frame = null; scan(); });
  }

  function start() {
    if (observer || !d?.body || !enabled()) return;
    const Observer = w?.MutationObserver || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
    if (!Observer) return;
    observer = new Observer(onChange);
    observer.observe(d.body, { childList: true, subtree: true });
  }

  function stop() {
    if (observer) observer.disconnect();
    observer = null;
    for (const id of [controlTimer, recheckTimer]) if (id !== null) cancelLater(id);
    if (frame !== null) (w?.cancelAnimationFrame || cancelLater)(frame);
    controlTimer = null;
    recheckTimer = null;
    frame = null;
    rechecks = 0;
    for (const node of [...labelled.keys()]) unlabel(node);
    judged = new WeakSet();
    sidebarBody = null;
    d?.documentElement?.classList?.remove(SIDEBAR_STATE_CLASS);
    onLabelled(false);
  }

  /** Follow the settings: label the page when a theme is on, clean up when not. */
  function sync() {
    if (!enabled()) { stop(); return; }
    if (!glassOn()) for (const [node, name] of [...labelled]) if (name !== 'panel') unlabel(node);
    start();
    scan();
  }

  function status() {
    let background = 'unavailable';
    let sheet = false;
    try {
      const sample = d.querySelector('#container');
      if (sample && w?.getComputedStyle) background = w.getComputedStyle(sample).backgroundColor;
      sheet = !enabled() || w.getComputedStyle(d.documentElement).getPropertyValue('--ytark-theme').trim() === '1';
    } catch (_) { /* unavailable */ }
    const count = name => [...labelled.values()].filter(value => value === name).length;
    let blur = false;
    try { blur = !!w?.CSS?.supports?.('backdrop-filter', 'blur(4px)'); } catch (_) { /* unavailable */ }
    return { background, blur, sheet, panels: count('panel'), sidebar: count('sidebar') + count('sidebar-wide'), controls: count('control') };
  }

  return { start, scan, sync, stop, status, findControls };
}

