/**
 * "Who's watching" on a fresh launch, also after the app was killed.
 *
 * YouTube TV decides while the page starts, long before YTArk's script runs,
 * from the time each prompt was last shown. YTArk marks the prompts due for the
 * next launch. Up to 5.0 the mark that counted was written when the page was
 * hidden. The host saves storage to disk when the activity pauses, which is
 * just before that, and otherwise about five seconds after a write. An app that
 * is frozen or force-stopped in between loses the mark, and the next launch
 * opens straight on the last person's Home.
 *
 * So the mark is now written soon after YouTube stamps a prompt, while the app
 * is in use, and leaving cleanly no longer matters. And if a launch still finds
 * that the question was skipped, the page starts once more with it due.
 */
import { onHomeRoute, pickerIsOpen } from './homeFeedGuard.js';
import { linkOpensSomething, restartOnHome, videoIsOpen } from './whosWatchingReturn.js';

/** YouTube stamps a prompt moments after showing it. */
const CHECKS_MS = [2_000, 10_000, 30_000];
const AFTER_ROUTE_MS = 1_000;
const RUN_KEY = 'ytark-app-run';

/** Mark the prompts due again soon after a launch and after each page change. */
export function keepPickerDue({ windowObject: w, rearm, later = (fn, ms) => setTimeout(fn, ms) }) {
  let queued = false;
  for (const ms of CHECKS_MS) later(rearm, ms);
  w.addEventListener('hashchange', () => {
    if (queued) return;
    queued = true;
    later(() => { queued = false; rearm(); }, AFTER_ROUTE_MS);
  });
}

/** True on the first page of an app run only: session storage ends with the process. */
export function firstPageOfRun(w) {
  try {
    if (w.sessionStorage.getItem(RUN_KEY) === '1') return false;
    w.sessionStorage.setItem(RUN_KEY, '1');
    return w.sessionStorage.getItem(RUN_KEY) === '1';
  } catch (_) { return false; } // cannot tell: never restart
}

/**
 * Did this launch skip the question? `stamps` are the prompts' last-shown times
 * as the page found them. 0 means due, so YouTube is asking or has nobody to
 * ask. A time after the page started means it has just asked.
 */
export function launchSkippedPicker({ stamps, pageStart, documentObject: d, windowObject: w }) {
  const newest = Math.max(0, ...stamps.map(Number).filter(Number.isFinite));
  if (!(newest > 0 && Number.isFinite(pageStart) && newest < pageStart)) return false;
  if (pickerIsOpen(d) || videoIsOpen(d, w) || !onHomeRoute(w.location)) return false;
  // Opened from a cast, a link or a recommendation: that comes first.
  if (/[?&](?:v|list|launch)=/.test(String(w.location.search || ''))) return false;
  let link = '';
  try { link = w.h5vcc?.runtime?.initialDeepLink; } catch (_) { /* not this host */ }
  return !linkOpensSomething(link);
}

export function askAfterSkippedLaunch({ first, restart, prepare, mark = () => {}, ...launch }) {
  if (!first || !launchSkippedPicker(launch)) return false;
  try { prepare(); (restart || (() => restartOnHome(launch.windowObject)))(); }
  catch (_) { return false; }
  mark('asked');
  return true;
}
