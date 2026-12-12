/**
 * Liquid Glass focus lens.
 *
 * One element YTArk owns, attached to <body>: position fixed, pointer-events
 * none, aria-hidden and never focusable, so spatial navigation and the
 * frontend's own focus handling cannot see it. When remote focus moves inside
 * a glass surface (any node the live painter marked) or across the player
 * controls, the lens glides to the focused item with a spring, squashes and
 * stretches along the direction of travel and sweeps a sheen across. The
 * native focus highlight underneath is left exactly as it is.
 *
 * Work happens only after a remote key or a focus event, plus a light
 * visibility check once a second while the lens is showing; nothing runs
 * while it is hidden.
 *
 * 4.6.1: moves animate transform only. When the focused item has a new size,
 * the lens takes that size at once and starts from a scale of the old box
 * (FLIP), so a move never relayouts or repaints the lens on a TV GPU.
 */

import { LENS_CLASS } from './appearanceStyles.js';
import { GLASS_ATTRIBUTE } from './liveAppearance.js';

const KEYS = new Set([37, 38, 39, 40, 13, 8, 27, 461, 10009]);
const FOCUS_MARKERS = '.zylon-focus, .ytLrButtonFocused';
const PLAYER_SCOPE = 'ytlr-watch-default';
const MAX_DEPTH = 24;
const HIDDEN_DEPTH = 12;
const POLL_MS = 1000;

function isElement(node) {
  return !!node && node.nodeType === 1;
}

export function createGlassLens({ documentObject, windowObject = null, read } = {}) {
  const d = documentObject;
  const w = windowObject || (d && d.defaultView);
  let lens = null;
  let running = false;
  let visible = false;
  let last = null;
  let phase = 'a';
  let frame = null;
  let timers = [];
  let poll = null;
  let target = null;
  let moves = 0;

  const enabled = () => read('liquidGlass') === true && read('liquidGlassMotion') !== false;
  const later = (fn, ms) => (w?.setTimeout || setTimeout)(fn, ms);
  const cancelLater = id => (w?.clearTimeout || clearTimeout)(id);

  function viewport() {
    return {
      width: w?.innerWidth || d?.documentElement?.clientWidth || 0,
      height: w?.innerHeight || d?.documentElement?.clientHeight || 0,
    };
  }

  function ensureLens() {
    if (lens && lens.isConnected !== false && lens.parentNode) return lens;
    if (!d || !d.body || typeof d.createElement !== 'function') return null;
    lens = d.createElement('div');
    lens.setAttribute('class', LENS_CLASS);
    lens.setAttribute('aria-hidden', 'true');
    lens.setAttribute('data-visible', 'false');
    const body = d.createElement('div');
    body.setAttribute('class', `${LENS_CLASS}-body`);
    const sheen = d.createElement('div');
    sheen.setAttribute('class', `${LENS_CLASS}-sheen`);
    body.appendChild(sheen);
    lens.appendChild(body);
    d.body.appendChild(lens);
    visible = false;
    last = null;
    return lens;
  }

  function closestWithin(node, test) {
    for (let current = node, depth = 0; isElement(current) && depth < MAX_DEPTH; current = current.parentNode, depth += 1) {
      if (test(current)) return current;
    }
    return null;
  }

  function inScope(node) {
    if (!isElement(node)) return false;
    if (closestWithin(node, element => element.getAttribute?.(GLASS_ATTRIBUTE) === 'true')) return true;
    // The paused player: transport buttons and the progress bar row.
    return /WEB_PAGE_TYPE_(WATCH|SHORTS)/.test(d.body?.className || '')
      && !!closestWithin(node, element => element.matches?.(PLAYER_SCOPE));
  }

  /** The smallest focused element inside a glass scope. */
  function focusedTarget() {
    const candidates = [];
    const active = d.activeElement;
    if (isElement(active) && active !== d.body && active !== d.documentElement) candidates.push(active);
    try {
      for (const marker of d.querySelectorAll(FOCUS_MARKERS)) candidates.push(marker);
    } catch (_) { /* older DOMs */ }
    let best = null;
    let bestArea = Infinity;
    const view = viewport();
    for (const node of candidates) {
      if (node === lens || !inScope(node)) continue;
      const rect = node.getBoundingClientRect?.();
      if (!rect || rect.width < 8 || rect.height < 8) continue;
      if (view.width && (rect.width > view.width * 0.9 || rect.height > view.height * 0.6)) continue;
      if (view.width && (rect.left + rect.width < 0 || rect.top + rect.height < 0 || rect.left > view.width || rect.top > view.height)) continue;
      const area = rect.width * rect.height;
      if (area < bestArea) { best = { node, rect }; bestArea = area; }
    }
    return best;
  }

  /** Hidden by the frontend (controls faded out, panel closing)? */
  function hiddenByAncestors(node) {
    if (!node || node.isConnected === false) return true;
    if (!w?.getComputedStyle) return false;
    for (let current = node, depth = 0; isElement(current) && current !== d.body && depth < HIDDEN_DEPTH; current = current.parentNode, depth += 1) {
      let style = null;
      try { style = w.getComputedStyle(current); } catch (_) { return false; }
      if (!style) continue;
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.05) return true;
    }
    return false;
  }

  function radiusOf(node, rect) {
    let radius = 0;
    try { radius = parseFloat(w?.getComputedStyle?.(node)?.borderTopLeftRadius) || 0; } catch (_) { radius = 0; }
    if (radius <= 0) radius = Math.min(rect.height / 2, 24);
    return Math.min(radius + 4, rect.height / 2 + 4);
  }

  function hide() {
    if (!lens || !visible) return;
    visible = false;
    target = null;
    last = null;
    lens.setAttribute('data-visible', 'false');
    if (poll !== null) { (w?.clearInterval || clearInterval)(poll); poll = null; }
  }

  function measure() {
    if (!running || !enabled()) { hide(); return; }
    const found = focusedTarget();
    if (!found || hiddenByAncestors(found.node)) { hide(); return; }
    const element = ensureLens();
    if (!element) return;
    const { rect, node } = found;
    const inflate = Math.max(4, Math.round(rect.height * 0.08));
    const box = {
      x: Math.round(rect.left - inflate), y: Math.round(rect.top - inflate),
      width: Math.round(rect.width + inflate * 2), height: Math.round(rect.height + inflate * 2),
    };
    const same = last && last.x === box.x && last.y === box.y && last.width === box.width && last.height === box.height;
    if (same && visible) return;
    const firstShow = !visible;
    element.setAttribute('data-instant', firstShow ? 'true' : 'false');
    if (!firstShow && last) {
      const dx = (box.x + box.width / 2) - (last.x + last.width / 2);
      const dy = (box.y + box.height / 2) - (last.y + last.height / 2);
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        const vertical = Math.abs(dy) >= Math.abs(dx);
        element.setAttribute('data-move', vertical ? 'v' : 'h');
        element.setAttribute('data-dir', vertical ? (dy > 0 ? 'down' : 'up') : (dx > 0 ? 'right' : 'left'));
        // Alternating identical keyframes restart the animation without a
        // forced layout read.
        phase = phase === 'a' ? 'b' : 'a';
        element.setAttribute('data-phase', phase);
        moves += 1;
      }
    }
    const radius = `${Math.round(radiusOf(node, rect))}px`;
    const placed = `translate3d(${box.x}px, ${box.y}px, 0)`;
    if (!firstShow && last && (last.width !== box.width || last.height !== box.height)) {
      // FLIP: jump to the new size drawn as the old box, then glide to rest.
      element.setAttribute('data-instant', 'true');
      element.style.setProperty('width', `${box.width}px`);
      element.style.setProperty('height', `${box.height}px`);
      element.style.setProperty('border-radius', radius);
      const sx = Math.round((last.width / box.width) * 1000) / 1000;
      const sy = Math.round((last.height / box.height) * 1000) / 1000;
      element.style.setProperty('transform', `translate3d(${last.x}px, ${last.y}px, 0) scale(${sx}, ${sy})`);
      void element.offsetWidth; // commit the start state before the transition
      element.setAttribute('data-instant', 'false');
    } else {
      element.style.setProperty('width', `${box.width}px`);
      element.style.setProperty('height', `${box.height}px`);
      element.style.setProperty('border-radius', radius);
    }
    element.style.setProperty('transform', placed);
    last = box;
    target = node;
    if (firstShow) {
      // Appear in place, then let later moves glide.
      element.setAttribute('data-visible', 'true');
      visible = true;
      later(() => { if (lens) lens.setAttribute('data-instant', 'false'); }, 200);
    }
    if (poll === null && w?.setInterval) {
      poll = w.setInterval(() => {
        if (!target || hiddenByAncestors(target) || !inScope(target)) { measure(); return; }
        const rectNow = target.getBoundingClientRect?.();
        if (rectNow && last && (Math.abs(rectNow.top - inflate - last.y) > 1 || Math.abs(rectNow.left - inflate - last.x) > 1)) measure();
      }, POLL_MS);
    }
  }

  /** Focus settles a frame or two after the key; lists may scroll after it. */
  function schedule() {
    if (!running) return;
    for (const id of timers) cancelLater(id);
    timers = [later(measure, 120), later(measure, 320)];
    if (frame !== null) return;
    const raf = w?.requestAnimationFrame ? fn => w.requestAnimationFrame(fn) : fn => later(fn, 16);
    frame = raf(() => {
      frame = null;
      const raf2 = w?.requestAnimationFrame ? fn => w.requestAnimationFrame(fn) : fn => later(fn, 16);
      raf2(measure);
    });
  }

  function onKey(event) {
    if (KEYS.has(event?.keyCode)) schedule();
  }

  function start() {
    if (running || !d || !enabled()) return;
    running = true;
    try {
      (w || d).addEventListener?.('keydown', onKey, true);
      d.addEventListener?.('focusin', schedule, true);
    } catch (_) { /* listeners unavailable: the lens simply stays hidden */ }
    schedule();
  }

  function stop() {
    if (!running) { hide(); return; }
    running = false;
    try {
      (w || d).removeEventListener?.('keydown', onKey, true);
      d.removeEventListener?.('focusin', schedule, true);
    } catch (_) { /* nothing to undo */ }
    for (const id of timers) cancelLater(id);
    timers = [];
    hide();
  }

  function sync() {
    if (enabled()) { start(); schedule(); } else stop();
  }

  function destroy() {
    stop();
    if (lens && lens.parentNode) lens.parentNode.removeChild(lens);
    lens = null;
  }

  function status() {
    return { lens: visible, lensMoves: moves };
  }

  return { start, stop, sync, measure, schedule, status, destroy };
}
