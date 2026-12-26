/**
 * YTArk appearance manager.
 *
 * Owns exactly one managed <style data-ytark-managed-theme="true"> element and
 * these root classes on <html>:
 *   - `ytark-liquid-glass`     "Liquid Glass"
 *   - `ytark-oled-black`       "OLED Black"
 *   - `ytark-no-player-scrim`  "Remove player dimming"
 *   - `ytark-hide-watermark`   "Hide channel watermark" (DOM safety net)
 *
 * The stylesheet holds the static, class-scoped feature rules from
 * appearanceStyles.js. Switching a feature flips a class. The Premium
 * wordmark keeps resolving its ink from the live header colour through its
 * own (single) theme observer, which already reacts to class changes on
 * <html>. (The retired navigation/content colour overrides never reached
 * the player or the video and are no longer applied.)
 */

import { createLiveAppearance } from './liveAppearance.js';
import { createInlineAppearance } from './inlineAppearance.js';
import { configRead, configChangeEmitter } from '../config.js';
import { ROOT_CLASSES, buildAppearanceCss } from './appearanceStyles.js';

const STYLE_ATTRIBUTE = 'data-ytark-managed-theme';
const STYLE_SELECTOR = `style[${STYLE_ATTRIBUTE}="true"]`;
const WATCHED_KEYS = ['removePlayerScrim', 'hidePlayerWatermark', 'oledBlack', 'liquidGlass'];
const PROBE = '--ytark-sheet';
const STATIC_CSS = `html { ${PROBE}: 1; }\n${buildAppearanceCss()}`;

let live = null;
let inline = null;
let managedStyle = null;
let rootObserver = null;
let headObserver = null;
let styleRestorations = 0;
let lastWrittenCss = null;
let adoptedSheet = null;
let borrowedStyle = null;
let watchedHead = null;
let checkTimer = null;
/** How the look reaches the page: 'style', 'adopted', 'page-style', or 'inline' when no stylesheet is accepted. */
let delivery = 'style';

/** Cap on re-creating the managed stylesheet if the frontend keeps removing it. */
export const MAX_STYLE_RESTORATIONS = 5;

function doc() {
  return typeof document !== 'undefined' ? document : null;
}

function copyNonce(target, d) {
  if (!target || target.nonce) return;
  try {
    const source = d.querySelector && d.querySelector('style[nonce], script[nonce]');
    if (source && source.nonce) target.nonce = source.nonce;
  } catch (_) {
    /* a page without a nonce source needs none */
  }
}

function getManagedStyle(d) {
  if (managedStyle && managedStyle.parentNode && managedStyle.isConnected !== false) return managedStyle;
  let existing = null;
  try {
    existing = d.querySelector(STYLE_SELECTOR);
  } catch (_) {
    existing = null;
  }
  if (existing) {
    managedStyle = existing;
    return managedStyle;
  }
  const parent = d.head || d.documentElement;
  if (!parent || typeof d.createElement !== 'function') return null;
  managedStyle = d.createElement('style');
  managedStyle.setAttribute(STYLE_ATTRIBUTE, 'true');
  copyNonce(managedStyle, d);
  parent.appendChild(managedStyle);
  lastWrittenCss = null;
  return managedStyle;
}

function hasClass(element, name) {
  if (element.classList && typeof element.classList.contains === 'function') return element.classList.contains(name);
  return String(element.getAttribute && element.getAttribute('class') || '').split(/\s+/).includes(name);
}

function setClass(element, name, enabled) {
  if (!element || !element.classList) return false;
  const present = hasClass(element, name);
  if (enabled && !present) {
    element.classList.add(name);
    return true;
  }
  if (!enabled && present) {
    element.classList.remove(name);
    return true;
  }
  return false;
}

/** Desired root classes for the current configuration. */
export function desiredRootClasses() {
  return {
    [ROOT_CLASSES.glass]: configRead('liquidGlass') === true,
    [ROOT_CLASSES.oled]: configRead('oledBlack') === true,
    [ROOT_CLASSES.noScrim]: configRead('removePlayerScrim') === true,
    [ROOT_CLASSES.hideWatermark]: configRead('hidePlayerWatermark') === true,
  };
}

export function applyRootClasses(d = doc()) {
  const root = d && d.documentElement;
  if (!root) return false;
  let changed = false;
  const desired = desiredRootClasses();
  for (const name of Object.keys(desired)) {
    if (setClass(root, name, desired[name])) changed = true;
  }
  return changed;
}

function watchRoot(d) {
  if (rootObserver || typeof MutationObserver === 'undefined' || !d || !d.documentElement) return;
  // The frontend may rewrite <html class>; restore only our own classes.
  rootObserver = new MutationObserver(() => {
    applyRootClasses(d);
  });
  rootObserver.observe(d.documentElement, { attributes: true, attributeFilter: ['class'] });
}

/**
 * Keep the one managed <style> element alive.
 *
 * The frontend rebuilds parts of the document as routes change and can drop
 * injected head nodes, which silently disabled the theme (the class stayed on
 * <html> but no rule was left to apply). This observes only <head>'s child
 * list — never the whole document — and only acts when our own element is
 * missing, re-creating it through updateStyle(). Restorations are capped so a
 * frontend that insists on removing it cannot be fought in a loop; after the
 * cap the observer stops and the theme reports honestly instead of scanning.
 */
function watchHead(d) {
  if (typeof MutationObserver === 'undefined' || !d || !d.head) return;
  if (headObserver && watchedHead === d.head) return;
  // A reloaded page can bring a new <head>; the old one says nothing any more.
  if (headObserver) headObserver.disconnect();
  watchedHead = d.head;
  headObserver = new MutationObserver(() => {
    if (styleRestorations >= MAX_STYLE_RESTORATIONS) {
      if (headObserver) headObserver.disconnect();
      headObserver = null;
      deliver(d);
      return;
    }
    let present = false;
    try {
      present = !!d.querySelector(STYLE_SELECTOR);
    } catch (_) {
      present = true; // never re-create on a failed lookup
    }
    if (present) {
      if (managedStyle && managedStyle.parentNode) return;
      managedStyle = null;
      return;
    }
    managedStyle = null;
    lastWrittenCss = null;
    styleRestorations += 1;
    updateStyle();
  });
  headObserver.observe(d.head, { childList: true });
}

/**
 * Do the rules really apply? Asked of the page, not assumed: a <style> element
 * can sit in the document with all its text and still be ignored, because the
 * page's security policy only accepts styles it has signed.
 * null when this engine cannot say.
 */
export function rulesApply(d = doc()) {
  const view = d && (d.defaultView || (typeof window !== 'undefined' ? window : null));
  try {
    if (!view?.CSS?.supports?.(PROBE, '1')) return null;
    return view.getComputedStyle(d.documentElement).getPropertyValue(PROBE).trim() === '1';
  } catch (_) { return null; }
}

/** Attached to the document itself: no element to block or to remove. */
function adoptSheet(d) {
  if (typeof CSSStyleSheet !== 'function' || !d.adoptedStyleSheets) return false;
  try {
    if (!adoptedSheet) {
      adoptedSheet = new CSSStyleSheet();
      adoptedSheet.replaceSync(STATIC_CSS);
    }
    const attached = Array.from(d.adoptedStyleSheets);
    if (!attached.includes(adoptedSheet)) d.adoptedStyleSheets = [...attached, adoptedSheet];
    return true;
  } catch (_) { return false; }
}

/** The way ui/ui.js and upstream TizenTube add their CSS: to a style the page already trusts. */
function borrowPageStyle(d) {
  try {
    const own = Array.from(d.querySelectorAll('style[nonce]')).find(node => node !== managedStyle);
    if (!own || own === borrowedStyle) return false;
    own.textContent += `\n${STATIC_CSS}`;
    borrowedStyle = own;
    return true;
  } catch (_) { return false; }
}

/**
 * Up to 4.7 every themed element was also painted by script, so the themes
 * showed even where the stylesheet did not apply. 5.0 left all painting to the
 * stylesheet and never checked that the page used it. Now each way of adding
 * it is checked, and the next one is tried until the rules apply.
 */
function deliver(d) {
  if (rulesApply(d) !== false) return delivery;
  if (adoptSheet(d) && rulesApply(d) !== false) delivery = 'adopted';
  else if (borrowPageStyle(d) && rulesApply(d) !== false) delivery = 'page-style';
  else delivery = 'inline';
  return delivery;
}

/** Only when no stylesheet is accepted: paint the surfaces themselves, as 4.7 did. */
function paintInline(on) {
  if (on && delivery === 'inline') {
    if (!inline) inline = createInlineAppearance({ documentObject:doc(), read:configRead });
    inline.paint();
  } else if (inline) inline.clear();
}

/** YouTube TV can rebuild the document when a page loads: look again shortly after. */
function checkSoon() {
  if (checkTimer !== null) return;
  checkTimer = setTimeout(() => {
    checkTimer = null;
    const d = doc();
    if (!d || !d.documentElement) return;
    if (rulesApply(d) === false || watchedHead !== d.head) updateStyle();
  }, 600);
}

/** Rebuild the managed stylesheet (only when its text changes) and root classes. */
export function updateStyle() {
  const d = doc();
  if (!d || !d.documentElement) return;
  const style = getManagedStyle(d);
  if (style) {
    copyNonce(style, d);
    if (STATIC_CSS !== lastWrittenCss || style.textContent !== STATIC_CSS) {
      style.textContent = STATIC_CSS;
      lastWrittenCss = STATIC_CSS;
    }
  }
  applyRootClasses(d);
  deliver(d);
  if (!live) live = createLiveAppearance({ documentObject:d, windowObject:typeof window !== 'undefined' ? window : null, read:configRead, onLabelled:paintInline });
  live.sync();
  watchRoot(d);
  watchHead(d);
}

function onConfigChange(event) {
  const key = event && event.detail && event.detail.key;
  if (WATCHED_KEYS.includes(key)) updateStyle();
}

/** Test/diagnostic hook: tear down the observer and forget the style element. */
export function resetThemeForTests() {
  if (live) live.stop();
  live = null;
  inline = null;
  if (rootObserver) rootObserver.disconnect();
  rootObserver = null;
  if (headObserver) headObserver.disconnect();
  headObserver = null;
  styleRestorations = 0;
  managedStyle = null;
  lastWrittenCss = null;
  watchedHead = null;
  borrowedStyle = null;
  if (checkTimer !== null) clearTimeout(checkTimer);
  checkTimer = null;
  delivery = 'style';
}

/**
 * Honest status of the managed theme, for tests and diagnostics: whether the
 * stylesheet exists, what it currently holds and how often it had to be
 * restored after the frontend removed it.
 */
export function themeStatus(d = doc()) {
  let present = false;
  let cssLength = 0;
  try {
    const style = d && d.querySelector ? d.querySelector(STYLE_SELECTOR) : null;
    present = !!style;
    cssLength = style && typeof style.textContent === 'string' ? style.textContent.length : 0;
  } catch (_) {
    present = false;
  }
  const root = d && d.documentElement;
  return {
    live: live ? live.status() : null,
    stylePresent: present,
    applied: rulesApply(d),
    delivery,
    cssLength,
    restorations: styleRestorations,
    rootClasses: root ? Object.keys(desiredRootClasses()).filter(name => hasClass(root, name)) : [],
  };
}

const installedFlag = '__ytarkAppearanceInstalled';
if (typeof window !== 'undefined' && !window[installedFlag]) {
  try {
    window[installedFlag] = true;
  } catch (_) {
    /* frozen window objects are not expected; continue without the guard */
  }
  configChangeEmitter.addEventListener('configChange', onConfigChange);
  if (typeof window.addEventListener === 'function') window.addEventListener('hashchange', checkSoon);
  // Early application: <html> exists before the frontend renders, so the
  // theme is in place before the first YouTube TV surface paints.
  if (typeof document !== 'undefined') updateStyle();
}

export default updateStyle;
