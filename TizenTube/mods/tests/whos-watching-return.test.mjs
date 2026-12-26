// Coming back to an app that never closed: when Who's watching asks again, and
// when the page must stay exactly as the viewer left it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AWAY_MS, createWhosWatchingReturn, homeAddress, linkOpensSomething, noteOwnScreen, videoIsOpen,
} from '../features/whosWatchingReturn.js';

const MINUTE = 60_000;

function app({ enabled = true, hash = '#/', bodyClass = 'WEB_PAGE_TYPE_BROWSE', video = null, runtime = true } = {}) {
  let clock = 1_000_000; let timers = []; const steps = []; const marks = []; const visibility = []; const links = [];
  const state = { enabled, picker: false, video };
  const d = {
    visibilityState: 'visible',
    body: { className: bodyClass },
    addEventListener: (type, fn) => { assert.equal(type, 'visibilitychange'); visibility.push(fn); },
    removeEventListener: (type, fn) => { visibility.splice(visibility.indexOf(fn), 1); },
    querySelector: selector => (selector === 'video' ? state.video : state.picker ? {} : null),
  };
  const w = {
    location: { hash, href: `https://www.youtube.com/tv${hash}`, reload: () => steps.push(`reload ${w.location.href}`) },
    history: { replaceState: (_, __, href) => { w.location.href = href; steps.push('address'); } },
    isPipPlaying: false,
  };
  if (runtime) w.h5vcc = { runtime: { addEventListener: (type, fn) => links.push([type, fn]), removeEventListener() {} } };
  const guard = createWhosWatchingReturn({
    documentObject: d, windowObject: w, enabled: () => state.enabled, prepare: () => steps.push('due'),
    now: () => clock, later: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; },
    cancel: id => { timers[id - 1].fn = null; }, mark: value => marks.push(value),
  });
  guard.start();
  const show = value => { d.visibilityState = value; for (const fn of [...visibility]) fn(); };
  const run = ms => { clock += ms; for (const timer of [...timers]) if (timer.fn && timer.at <= clock) { const { fn } = timer; timer.fn = null; fn(); } };
  return {
    guard, state, d, w, steps, marks, links, run, now: () => clock,
    leave: () => show('hidden'), back: () => show('visible'),
    away(ms) { show('hidden'); clock += ms; show('visible'); run(1000); },
    go(route) { w.location.hash = route; w.location.href = `https://www.youtube.com/tv${route}`; },
  };
}

test("a minute away from Home asks who's watching, once, on a fresh Home", () => {
  assert.equal(AWAY_MS, MINUTE);
  const a = app();
  a.away(MINUTE);
  assert.deepEqual(a.steps, ['due', 'address', 'reload https://www.youtube.com/tv#/']);
  assert.deepEqual(a.marks, ['asked']);
});

test('a short trip away changes nothing, and short trips do not add up', () => {
  const a = app();
  for (let i = 0; i < 5; i += 1) a.away(MINUTE - 1000);
  assert.deepEqual(a.steps, []);
  assert.deepEqual([...new Set(a.marks)], ['short']);
});

test("Who's watching off is respected, also when it is turned off during the return", () => {
  const off = app({ enabled: false });
  off.away(60 * MINUTE);
  assert.deepEqual(off.steps, []);
  const late = app();
  late.leave(); late.run(2 * MINUTE); late.back(); late.state.enabled = false; late.run(1000);
  assert.deepEqual(late.steps, []);
  assert.deepEqual(late.marks, ['off']);
});

test('a video that was open stays open however long the viewer was away', () => {
  for (const options of [
    { hash: '#/watch?v=abc' }, { hash: '#/watch?v=abc&list=xyz' }, { hash: '#/shorts/abc' },
    { hash: '#/', bodyClass: 'WEB_PAGE_TYPE_WATCH' }, { hash: '#/', bodyClass: 'x WEB_PAGE_TYPE_SHORTS y' },
  ]) {
    const a = app(options);
    a.away(8 * 60 * MINUTE);
    assert.deepEqual(a.steps, [], JSON.stringify(options));
    assert.deepEqual(a.marks, ['video']);
  }
});

test('the mini player counts as a video; a preview or a finished one does not', () => {
  const mini = app({ video: { ended: false, paused: true } });
  mini.w.isPipPlaying = true;
  assert.equal(videoIsOpen(mini.d, mini.w), true);
  mini.w.isPipPlaying = false;
  assert.equal(videoIsOpen(mini.d, mini.w), false, 'a preview playing on Home is not watching');
  mini.w.isPipPlaying = true; mini.state.video = { ended: true };
  assert.equal(videoIsOpen(mini.d, mini.w), false);
});

test('pages other than a video ask too, like a fresh launch would', () => {
  for (const hash of ['#/browse?c=FEsubscriptions', '#/search?q=reef', '#/channel?c=UC1', '#/settings']) {
    const a = app({ hash }); a.away(5 * MINUTE);
    assert.equal(a.steps.at(-1), 'reload https://www.youtube.com/tv#/', hash);
  }
});

test('a cast, link or recommendation opened on the way back wins', () => {
  const link = app();
  assert.equal(link.links.length, 0, 'not listening before the first departure: the launch link belongs to YouTube');
  link.leave(); link.run(5 * MINUTE);
  assert.deepEqual(link.links.map(([type]) => type), ['deeplink']);
  link.links[0][1]({ url: 'https://www.youtube.com/tv?pairingCode=1234&theme=cl' });
  link.back(); link.run(1000);
  assert.deepEqual(link.steps, []);
  assert.deepEqual(link.marks, ['opened']);

  const route = app({ runtime: false });
  route.leave(); route.run(5 * MINUTE); route.back(); route.run(100); route.go('#/watch?v=new'); route.run(1000);
  assert.deepEqual(route.steps, []);
  assert.deepEqual(route.marks, ['opened']);

  // The link belongs to that one return, not to the next.
  link.away(5 * MINUTE);
  assert.equal(link.links.length, 1, 'one listener, however often the viewer leaves');
  assert.equal(link.marks.at(-1), 'asked');
});

test('opening the app plainly is not a link', () => {
  for (const url of ['', null, undefined, 'https://www.youtube.com/tv', 'https://www.youtube.com/tv/', 'https://youtube.com/', 'https://www.youtube.com/tv#/']) {
    assert.equal(linkOpensSomething(url), false, String(url));
  }
  for (const url of ['https://www.youtube.com/watch?v=a', 'https://www.youtube.com/tv?v=a', 'vnd.youtube:a', 'https://www.youtube.com/tv#/browse?c=x']) {
    assert.equal(linkOpensSomething(url), true, url);
  }
});

test("time in YTArk's own Updates screen is not time away", () => {
  const a = app();
  noteOwnScreen(a.now());
  a.run(300); a.away(10 * MINUTE);
  assert.deepEqual(a.steps, []);
  assert.deepEqual(a.marks, ['own-screen']);
  a.away(10 * MINUTE);
  assert.equal(a.marks.at(-1), 'asked', 'only the visit to that screen is excused');
  const stale = app();
  noteOwnScreen(stale.now()); stale.run(5 * MINUTE); stale.away(5 * MINUTE);
  assert.equal(stale.marks.at(-1), 'asked', 'a screen that never opened excuses nothing later');
});

test("Who's watching already on screen is left alone", () => {
  const a = app(); a.state.picker = true; a.away(5 * MINUTE);
  assert.deepEqual(a.steps, []);
  assert.deepEqual(a.marks, ['already-asking']);
});

test('leaving again before the return has settled continues the same absence', () => {
  const a = app();
  a.leave(); a.run(2 * MINUTE); a.back(); a.run(100); a.leave(); a.run(2000);
  assert.deepEqual(a.steps, [], 'nothing restarts in the background');
  a.back(); a.run(1000);
  assert.deepEqual(a.marks, ['asked']);
});

test('a clock set back during sleep, or a repeated event, never asks', () => {
  const a = app();
  a.leave(); a.run(-5 * MINUTE); a.back(); a.back(); a.run(1000);
  assert.deepEqual(a.marks, ['short']);
  const b = app(); b.back(); b.run(5 * MINUTE);
  assert.deepEqual(b.marks, [], 'visible without having left');
});

test('a failing restart is reported and leaves the page usable', () => {
  const a = app(); a.w.location.reload = () => { throw new Error('refused'); };
  a.away(5 * MINUTE);
  assert.deepEqual(a.marks, ['failed']);
});

test('the address loses its video and keeps everything else', () => {
  assert.equal(homeAddress('https://www.youtube.com/tv?env_forceFullAnimation=1&v=abc&t=30&list=x&index=2#/watch?v=abc'),
    'https://www.youtube.com/tv?env_forceFullAnimation=1#/');
});

test('stop removes the listener', () => {
  const a = app(); a.leave(); a.guard.stop(); a.run(5 * MINUTE); a.back(); a.run(1000);
  assert.deepEqual(a.steps, []);
});
