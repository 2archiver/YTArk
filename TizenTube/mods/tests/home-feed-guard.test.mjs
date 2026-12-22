// The first Home feed of a launch is usually drawn before the userscript (and
// its response hook) exists. These tests pin when Home is loaded again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createHomeFeedGuard, isHomeFeedResponse, onHomeRoute, sponsoredLabelOnScreen,
} from '../features/homeFeedGuard.js';

function app({ config = {}, drawn = true, home = true, picker = false, busy = false, label = null, filtered = 0, ready = true } = {}) {
  const state = { drawn, home, picker, busy, label, filtered, ready };
  let clock = 0; const timers = []; const listeners = {}; const reloads = []; const marks = [];
  const d = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: type => { delete listeners[type]; },
    querySelector(selector) {
      if (selector === 'ytlr-tv-browse-renderer') return state.drawn ? {} : null;
      if (selector.includes('account-selector')) return state.picker ? {} : null;
      return state.drawn ? {} : null;
    },
    createTreeWalker() {
      const texts = ['Recommended', ...(state.label ? [state.label] : [])]; let index = -1;
      return { nextNode: () => (index += 1) < texts.length, get currentNode() { return { data: texts[index] }; } };
    },
  };
  const w = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: type => { delete listeners[type]; } };
  const guard = createHomeFeedGuard({
    documentObject: d, windowObject: w,
    configRead: key => ({ reloadHomeOnStartup: true, enableAdBlock: true, ...config })[key],
    reload: () => { reloads.push(clock); }, ready: () => state.ready, isBusy: () => state.busy,
    filteredFeeds: () => state.filtered, isHome: () => state.home,
    now: () => clock, later: (fn, ms) => timers.push({ fn, at: clock + ms }), cancel: id => { timers[id - 1].fn = null; },
    mark: value => marks.push(value),
  });
  const run = ms => {
    const end = clock + ms;
    while (clock < end) {
      clock = Math.min(end, clock + 50);
      for (const timer of [...timers]) if (timer.fn && timer.at <= clock) { const { fn } = timer; timer.fn = null; fn(); }
    }
  };
  return { guard, state, reloads, marks, listeners, run };
}

test('a Home feed drawn before the hook existed is loaded again, once', () => {
  const a = app();
  a.guard.start();
  assert.equal(a.reloads.length, 1);
  assert.equal(a.guard.status, 'reloaded');
  a.run(120_000); a.guard.start(); a.guard.check();
  assert.equal(a.reloads.length, 1, 'never a second reload, whatever happens next');
  assert.deepEqual(a.marks, ['reloaded']);
  assert.deepEqual(Object.keys(a.listeners), [], 'its listeners are gone');
});

test('Home that already came through the hook is not loaded twice', () => {
  const a = app({ filtered: 1 });
  a.guard.start(); a.run(30_000);
  assert.deepEqual(a.reloads, []);
  assert.equal(a.guard.status, 'filtered');
});

test('a feed still on its way is given the chance to pass through the hook', () => {
  const a = app({ drawn: false });
  a.guard.start(); a.run(1000);
  assert.deepEqual(a.reloads, []);
  a.state.filtered = 1; a.state.drawn = true; a.run(500);
  assert.equal(a.guard.status, 'filtered');
  assert.deepEqual(a.reloads, []);
});

test("Who's watching stays up: nothing reloads under the profile picker, and the chosen profile's Home is enough", () => {
  const a = app({ picker: true });
  a.guard.start(); a.run(60_000);
  assert.deepEqual(a.reloads, []);
  a.state.picker = false; a.state.filtered = 1; a.run(2000);
  assert.equal(a.guard.status, 'filtered');
  assert.deepEqual(a.reloads, []);
});

test('a pressed key delays the reload until the remote rests; leaving Home holds it until the viewer is back', () => {
  const a = app({ drawn: false });
  a.guard.start();
  a.state.drawn = true;
  a.listeners.keydown(); a.run(500); a.listeners.keydown(); a.run(1000);
  assert.deepEqual(a.reloads, []);
  a.state.home = false; a.run(5000);
  assert.deepEqual(a.reloads, [], 'a video or another page is never interrupted');
  a.run(200_000);
  a.state.home = true; a.listeners.hashchange();
  assert.equal(a.reloads.length, 1);
});

test('an open YTArk panel or an absent resolver waits', () => {
  const a = app({ busy: true, ready: false });
  a.guard.start(); a.run(3000);
  a.state.ready = true; a.run(1000);
  assert.deepEqual(a.reloads, []);
  a.state.busy = false; a.run(300);
  assert.equal(a.reloads.length, 1);
});

test('"Reload Home on Startup" off is respected, unless a sponsored banner is on screen with ad blocking on', () => {
  const off = app({ config: { reloadHomeOnStartup: false } });
  off.guard.start(); off.run(30_000);
  assert.deepEqual(off.reloads, []);
  const banner = app({ config: { reloadHomeOnStartup: false }, label: 'Sponsored' });
  banner.guard.start();
  assert.equal(banner.reloads.length, 1);
  const adsAllowed = app({ config: { reloadHomeOnStartup: false, enableAdBlock: false }, label: 'Sponsored' });
  adsAllowed.guard.start(); adsAllowed.run(30_000);
  assert.deepEqual(adsAllowed.reloads, []);
});

test('unknown page markup falls back to a fixed wait instead of leaving the banner', () => {
  const a = app({ drawn: false });
  a.guard.start(); a.run(7000);
  assert.deepEqual(a.reloads, []);
  a.run(1500);
  assert.equal(a.reloads.length, 1);
});

test('Home feeds are recognised by browse id, then by route', () => {
  const feed = id => ({ contents: { tvBrowseRenderer: {} },
    responseContext: { serviceTrackingParams: [{ params: [{ key: 'browse_id', value: id }] }] } });
  assert.equal(isHomeFeedResponse(feed('FEtopics')), true);
  assert.equal(isHomeFeedResponse(feed('FEsubscriptions'), true), false);
  assert.equal(isHomeFeedResponse({ contents: { tvBrowseRenderer: {} } }, true), true);
  assert.equal(isHomeFeedResponse({ contents: { tvBrowseRenderer: {} } }, false), false);
  assert.equal(isHomeFeedResponse({ continuationContents: {} }, true), false);
  assert.equal(onHomeRoute({ hash: '#/' }), true);
  assert.equal(onHomeRoute({ hash: '' }), true);
  assert.equal(onHomeRoute({ hash: '#/watch?v=x' }), false);
  assert.equal(sponsoredLabelOnScreen(null), false);
});
