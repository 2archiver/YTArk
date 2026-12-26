/**
 * "Who's watching" when the viewer comes back to an app that never closed.
 *
 * Leaving YTArk with the Home button does not end it: Android stops the
 * activity, the page turns `hidden`, and it turns `visible` again on return.
 * YouTube TV only offers its profile picker while the page starts, so after an
 * hour away YTArk still opened on the last person's Home. With the Who's
 * watching setting on, a return after AWAY_MS now starts the page again on
 * Home with the picker due, exactly like a fresh launch.
 *
 * The page stays as it was when:
 *   - the setting is off;
 *   - the viewer was away for less than AWAY_MS;
 *   - a video (also in the mini player) or Shorts was open when they left;
 *   - they came back through something specific: a cast, a link, a Google TV
 *     recommendation or a voice request;
 *   - they were in YTArk's own Android screen (Updates), not away;
 *   - Who's watching is already on screen.
 *
 * Starting the page again on return is also how foxi69/youtube-webos
 * (GPL-3.0) asks after the background on the same YouTube TV page; no code
 * is taken from it.
 */

import { pickerIsOpen } from './homeFeedGuard.js';

export const AWAY_MS = 60_000;
/** A link or cast is delivered right after the app becomes visible. */
const SETTLE_MS = 500;
/** YTArk's own Android screen hides the page within moments of being opened. */
const OWN_SCREEN_MS = 10_000;
/** Would open a video again instead of Home and the picker. */
const VIDEO_PARAMS = ['v', 't', 'list', 'index'];

export function routeOf(w) {
  try { return String(w.location.hash || '').replace(/^#\/?/, ''); } catch (_) { return ''; }
}

/** A video, Shorts or the mini player is what the viewer has open. */
export function videoIsOpen(d, w) {
  if (/^(?:watch|shorts|reel)\b/i.test(routeOf(w))) return true;
  try {
    if (/\bWEB_PAGE_TYPE_(?:WATCH|SHORTS|REEL)/.test(String(d.body.className || ''))) return true;
    const video = w.isPipPlaying === true ? d.querySelector('video') : null;
    return !!video && video.ended !== true;
  } catch (_) { return false; }
}

/** The bare app address says nothing about what to open. */
export function linkOpensSomething(url) {
  const text = String(url || '').trim();
  return text !== '' && !/^https?:\/\/(?:www\.)?youtube\.com\/?(?:tv\/?)?(?:#\/?)?$/i.test(text);
}

/** The current address, on Home and without a video to start. */
export function homeAddress(href) {
  const url = new URL(href);
  for (const name of VIDEO_PARAMS) url.searchParams.delete(name);
  url.hash = '#/';
  return url.href;
}

/** Start the page again on Home. The address goes first: a hash alone would not reload. */
export function restartOnHome(w) {
  w.history.replaceState(null, '', homeAddress(w.location.href));
  w.location.reload();
}

let ownScreenAt = -Infinity;
/** Called when YTArk opens its own Android screen over the page. */
export function noteOwnScreen(at = Date.now()) { ownScreenAt = at; }

export function createWhosWatchingReturn({
  documentObject: d, windowObject: w, enabled, prepare = () => {}, restart = () => restartOnHome(w),
  now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id),
  mark = () => {},
} = {}) {
  let away = null;
  let pending = null;
  let linkOpened = false;
  let listeningForLinks = false;

  const onLink = event => { if (linkOpensSomething(event?.url)) linkOpened = true; };

  /**
   * Attached on the first departure, not at startup: the host hands a waiting
   * launch link to whoever listens first, and that has to be YouTube.
   */
  function listenForLinks() {
    if (listeningForLinks) return;
    listeningForLinks = true;
    try { w.h5vcc?.runtime?.addEventListener?.('deeplink', onLink); }
    catch (_) { /* the route check below still sees most links */ }
  }

  function left() {
    if (pending !== null) { cancel(pending); pending = null; }
    // Left again before the return was settled: still the same absence.
    if (away) return;
    linkOpened = false;
    const at = now();
    away = {
      at,
      route: routeOf(w),
      video: videoIsOpen(d, w),
      ownScreen: at - ownScreenAt >= 0 && at - ownScreenAt < OWN_SCREEN_MS,
    };
    ownScreenAt = -Infinity;
    listenForLinks();
  }

  function finish(result) {
    away = null;
    mark(result);
    return result;
  }

  function returned() {
    if (!away || pending !== null) return null;
    if (!enabled()) return finish('off');
    // A clock that was set back while the TV slept is not a minute away.
    if (!(now() - away.at >= AWAY_MS)) return finish('short');
    if (away.video) return finish('video');
    if (away.ownScreen) return finish('own-screen');
    pending = later(settle, SETTLE_MS);
    return 'pending';
  }

  function settle() {
    pending = null;
    if (!away) return null;
    if (!enabled()) return finish('off');
    if (linkOpened || routeOf(w) !== away.route || videoIsOpen(d, w)) return finish('opened');
    if (pickerIsOpen(d)) return finish('already-asking');
    try {
      prepare();
      restart();
    } catch (_) { return finish('failed'); }
    return finish('asked');
  }

  const onVisibility = () => { if (d.visibilityState === 'hidden') left(); else returned(); };

  return {
    start() { d.addEventListener('visibilitychange', onVisibility); },
    stop() {
      d.removeEventListener('visibilitychange', onVisibility);
      try { w.h5vcc?.runtime?.removeEventListener?.('deeplink', onLink); } catch (_) { /* never attached */ }
      if (pending !== null) cancel(pending);
      pending = null; away = null; listeningForLinks = false;
    },
  };
}
