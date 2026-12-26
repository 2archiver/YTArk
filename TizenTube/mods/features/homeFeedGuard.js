/**
 * Makes sure the Home feed on screen went through YTArk's response hook.
 *
 * The TV runtime loads this userscript when the page's load event fires. By
 * then YouTube TV has usually requested, parsed and drawn Home already, so the
 * JSON.parse hook never saw that first feed: it still has its ad banner, and
 * none of the other feed settings (hidden Shorts, HQ thumbnails, long press,
 * watched videos) apply to it. TizenTube solves this by always soft-reloading
 * on startup. YTArk 4.1 dropped that reload when the app was already on Home,
 * which is why the banner came back on every launch and why better filters in
 * later versions could not remove it.
 *
 * This guard reloads Home once per launch, and only when it is needed:
 *   - never when the hook has already seen a Home feed;
 *   - never while a profile picker, dialog or settings panel is open, or on
 *     any route other than Home;
 *   - not while the viewer is pressing keys: it waits for a short pause.
 *
 * With "Reload Home on Startup" turned off, Home is left alone unless ad
 * blocking is on and a sponsored banner is actually on screen.
 */

const HOME_IDS = new Set(['FEtopics', 'FEwhat_to_watch', 'default']);

function browseIdOf(response) {
  const services = response?.responseContext?.serviceTrackingParams;
  if (!Array.isArray(services)) return null;
  for (const service of services) {
    if (!Array.isArray(service?.params)) continue;
    for (const param of service.params) if (param?.key === 'browse_id' && param.value) return String(param.value);
  }
  return null;
}

/** Is this parsed response a Home feed? Unlabelled ones are judged by route. */
export function isHomeFeedResponse(response, onHomeRoute = false) {
  if (!response || typeof response !== 'object' || !response.contents?.tvBrowseRenderer) return false;
  const id = browseIdOf(response);
  return id ? HOME_IDS.has(id) : onHomeRoute;
}

let hookedHomeFeeds = 0;
export function homeFeedsFiltered() { return hookedHomeFeeds; }
/** Called by the response hook for every parsed response. */
export function noteFilteredResponse(response) {
  if (!response?.contents?.tvBrowseRenderer) return;
  if (isHomeFeedResponse(response, onHomeRoute())) hookedHomeFeeds += 1;
}

export function onHomeRoute(locationObject = typeof window !== 'undefined' ? window.location : null) {
  try {
    const route = String(locationObject.hash || '').replace(/^#/, '').split('?')[0];
    return route === '' || route === '/';
  } catch (_) { return false; }
}

const BROWSE = 'ytlr-tv-browse-renderer';
const HOME_CONTENT = ['ytlr-tile-renderer', 'ytlr-horizontal-list-renderer', 'ytlr-section-list-renderer', 'ytlr-thumbnail-details']
  .map(tag => `${BROWSE} ${tag}`).join(', ');
const PICKER = 'body.WEB_PAGE_TYPE_ACCOUNT_SELECTOR, ytlr-account-selector, .ytLrAccountSelectorHost, .ytLrAccountPicker';
const AD_LABEL = /^\s*Sponsored\s*(?:$|[\u2022\u00b7])/;

export function homeIsDrawn(d) {
  try { return !!d.querySelector(HOME_CONTENT); } catch (_) { return false; }
}
export function pickerIsOpen(d) {
  try { return !!d.querySelector(PICKER); } catch (_) { return false; }
}
/** A visible "Sponsored" label inside the browse page. */
export function sponsoredLabelOnScreen(d) {
  try {
    const page = d.querySelector(BROWSE);
    if (!page) return false;
    const walker = d.createTreeWalker(page, 4 /* text nodes */);
    for (let seen = 0; seen < 4000 && walker.nextNode(); seen += 1) {
      if (AD_LABEL.test(walker.currentNode.data || '')) return true;
    }
  } catch (_) { /* no tree walker: treated as not visible */ }
  return false;
}

const KEY_PAUSE_MS = 1200;
const BLIND_AFTER_MS = 8000;
const POLL = [[20_000, 250], [90_000, 1000]];

export function createHomeFeedGuard({
  documentObject: d, windowObject: w = null, configRead, reload, ready = () => true,
  isBusy = () => false, filteredFeeds = homeFeedsFiltered, isHome = onHomeRoute,
  now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id),
  mark = () => {},
} = {}) {
  let status = 'idle';
  let startedAt = 0;
  let lastKeyAt = -Infinity;
  let timer = null;

  const done = () => status !== 'idle' && status !== 'watching';
  const onKey = () => { lastKeyAt = now(); };
  const onRoute = () => { if (!done()) { check(); schedule(); } };

  function finish(next) {
    status = next;
    if (timer !== null) { cancel(timer); timer = null; }
    try {
      d?.removeEventListener?.('keydown', onKey, true);
      w?.removeEventListener?.('hashchange', onRoute);
    } catch (_) { /* listeners were never attached */ }
    mark(next);
    return next;
  }

  function wanted() {
    if (configRead('reloadHomeOnStartup') !== false) return true;
    return configRead('enableAdBlock') !== false && sponsoredLabelOnScreen(d);
  }

  function check() {
    if (done()) return status;
    if (filteredFeeds() > 0) return finish('filtered');
    if (!isHome() || pickerIsOpen(d) || isBusy() || !ready()) return status;
    // If this frontend renames the elements above, fall back to a fixed wait.
    if (!homeIsDrawn(d) && now() - startedAt < BLIND_AFTER_MS) return status;
    if (now() - lastKeyAt < KEY_PAUSE_MS) return status;
    if (!wanted()) return status;
    finish('reloaded'); // one-shot, even if the command throws
    try {
      if (reload() === false) status = 'failed';
    } catch (_) { status = 'failed'; }
    if (status === 'failed') mark('failed');
    return status;
  }

  function schedule() {
    if (done() || timer !== null) return;
    const age = now() - startedAt;
    const step = POLL.find(([until]) => age < until);
    if (!step) return; // hashchange still wakes the guard
    timer = later(() => { timer = null; check(); schedule(); }, step[1]);
  }

  return {
    start() {
      if (status !== 'idle' || !d) return status;
      status = 'watching';
      startedAt = now();
      try {
        d.addEventListener?.('keydown', onKey, true);
        w?.addEventListener?.('hashchange', onRoute);
      } catch (_) { /* polling alone still works */ }
      check();
      schedule();
      return status;
    },
    check,
    stop() { if (!done()) finish('stopped'); },
    get status() { return status; },
  };
}
