// A force stop gives no notice: no pagehide, no visibilitychange. The next
// launch has to ask who is watching all the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAfterSkippedLaunch, firstPageOfRun, keepPickerDue, launchSkippedPicker } from '../features/whosWatchingLaunch.js';

const START = 1_800_000_000_000;
const HOUR = 3_600_000;

function page({ hash = '#/', search = '', picker = false, link = '', session = {} } = {}) {
  const listeners = {};
  const w = {
    location: { hash, search }, h5vcc: { runtime: { initialDeepLink: link } },
    sessionStorage: { getItem: key => session[key] ?? null, setItem: (key, value) => { session[key] = String(value); } },
    addEventListener: (name, fn) => { listeners[name] = fn; },
  };
  const d = { body: { className: 'WEB_PAGE_TYPE_BROWSE' }, querySelector: () => (picker ? {} : null) };
  return { w, d, listeners, session };
}
const skipped = (stamps, options) => { const { w, d } = page(options); return launchSkippedPicker({ stamps, pageStart: START, documentObject: d, windowObject: w }); };

test('a launch that opened on Home because the prompt was not due counts as skipped', () => {
  assert.equal(skipped([START - HOUR]), true);
  assert.equal(skipped([START - 20_000]), true, 'also right after a force stop');
  assert.equal(skipped([0, START - HOUR]), true);
});

test('a launch that asked, or had nothing to ask, does not', () => {
  assert.equal(skipped([START + 900]), false, 'asked just now');
  assert.equal(skipped([START - HOUR, START + 900]), false, 'one of the prompts just asked');
  assert.equal(skipped([0, 0]), false, 'due, so YouTube is asking or has nobody to ask');
  assert.equal(skipped([]), false);
  assert.equal(skipped([START - HOUR], { picker: true }), false, 'it is on screen');
});

test('a cast, a link, a recommendation or a video comes first', () => {
  assert.equal(skipped([START - HOUR], { hash: '#/watch?v=abc' }), false);
  assert.equal(skipped([START - HOUR], { search: '?v=abc' }), false);
  assert.equal(skipped([START - HOUR], { search: '?launch=voice' }), false);
  assert.equal(skipped([START - HOUR], { link: 'https://www.youtube.com/tv?v=abc' }), false);
  assert.equal(skipped([START - HOUR], { link: 'https://www.youtube.com/tv' }), true, 'the bare address opens nothing');
});

test('the page starts again once per app run, never in a loop', () => {
  const { w, d, session } = page();
  const steps = [];
  const launch = () => askAfterSkippedLaunch({
    first: firstPageOfRun(w), stamps: [START - HOUR], pageStart: START, documentObject: d, windowObject: w,
    prepare: () => steps.push('due'), restart: () => steps.push('restart'),
  });
  assert.equal(launch(), true);
  assert.equal(launch(), false);
  assert.equal(launch(), false);
  assert.deepEqual(steps, ['due', 'restart']);
  delete session['ytark-app-run']; // the process was killed
  assert.equal(launch(), true);
  w.sessionStorage = { getItem() { throw new Error('blocked'); } };
  assert.equal(launch(), false, 'without a memory of the run it never restarts');
});

test('killed without any notice: the next launch finds the prompt due', () => {
  const { w, listeners } = page();
  let clock = 0; const timers = [];
  let stamp = 0;
  keepPickerDue({ windowObject: w, rearm: () => { stamp = 0; }, later: (fn, ms) => timers.push({ fn, at: clock + ms }) });
  const run = until => { clock = until; for (const timer of [...timers]) if (timer.fn && timer.at <= until) { const { fn } = timer; timer.fn = null; fn(); } };
  stamp = START + 900; // YouTube has just shown the picker
  run(2_000);
  assert.equal(stamp, 0, 'due again two seconds in, with no pagehide and no visibilitychange');
  run(60_000);
  stamp = START + 70_000; // shown again later, then someone picked a profile
  listeners.hashchange(); listeners.hashchange();
  run(61_000);
  assert.equal(stamp, 0);
  assert.equal(timers.length, 4, 'a burst of page changes costs one check');
});
