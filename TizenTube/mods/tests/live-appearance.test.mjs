import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveAppearance } from '../ui/liveAppearance.js';
import { createDocument, FakeElement, FakeMutationObserver } from './helpers/fake-dom.mjs';

const SURFACE = 'data-ytark-surface';

function page({ settings = { liquidGlass: true }, styles = new Map() } = {}) {
  const d = createDocument();
  d.body.className = 'WEB_PAGE_TYPE_BROWSE';
  const frames = []; const timers = []; let clock = 0; let rects = 0;
  const w = {
    MutationObserver: FakeMutationObserver, innerWidth: 1920, innerHeight: 1080,
    requestAnimationFrame: fn => frames.push(fn), cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => timers.push({ fn, at: clock + ms }), clearTimeout: id => { if (timers[id - 1]) timers[id - 1].fn = null; },
    performance: { now: () => clock }, CSS: { supports: () => true },
    getComputedStyle: node => styles.get(node) || { backgroundColor: 'rgba(0, 0, 0, 0)', borderTopLeftRadius: '0px', getPropertyValue: () => '1' },
  };
  const add = (tag, { parent = d.body, width = 0, height = 0, className = '' } = {}) => {
    const node = new FakeElement(tag, d);
    if (className) node.setAttribute('class', className);
    node.__rectWidth = width; node.__rectHeight = height;
    const measure = node.getBoundingClientRect.bind(node);
    node.getBoundingClientRect = () => { rects += 1; return measure(); };
    parent.appendChild(node);
    return node;
  };
  const live = createLiveAppearance({ documentObject: d, windowObject: w, read: key => settings[key] });
  const observer = () => FakeMutationObserver.instances.filter(item => item.active && item.root === d.body).at(-1);
  return {
    d, w, add, live, settings, frames, observer,
    label: node => node.getAttribute(SURFACE),
    flushFrames() { for (const fn of frames.splice(0)) fn(); },
    advance(ms) {
      clock += ms;
      for (const timer of [...timers]) if (timer.fn && timer.at <= clock) { const { fn } = timer; timer.fn = null; fn(); }
    },
    get measured() { return rects; },
  };
}

test('a bounded side pop-up is labelled, its fullscreen host and media never are', () => {
  const p = page();
  const host = p.add('ytlr-overlay-panel-renderer', { width: 1920, height: 1080 });
  const side = p.add('div', { parent: host, width: 640, height: 900 });
  const header = p.add('ytlr-overlay-panel-header-renderer', { parent: side, width: 580, height: 80 });
  const fullscreen = p.add('div', { className: 'ytLrOverlayPanelRendererContent', width: 1920, height: 1080 });
  const bounded = p.add('div', { className: 'ytLrOverlayTwoPanelRendererActionPanel', width: 700, height: 800 });
  const video = p.add('video', { width: 1920, height: 1080 });
  p.live.sync();
  assert.equal(p.label(side), 'panel');
  assert.equal(p.label(bounded), 'panel');
  for (const node of [host, header, fullscreen, video]) assert.equal(p.label(node), null);
  // Painting is the stylesheet's job: no inline style is ever written.
  for (const node of [side, bounded, host]) assert.equal(node.style.values.size, 0);
  p.settings.liquidGlass = false; p.live.sync();
  assert.equal(p.label(side), null);
  assert.equal(p.observer(), undefined, 'nothing observes the page with both themes off');
});

test('a pop-up that is still sliding in is labelled once it has a size', () => {
  const p = page();
  const side = p.add('div', { className: 'ytLrOverlayPanelRendererContent' });
  p.live.sync();
  assert.equal(p.label(side), null);
  side.__rectWidth = 640; side.__rectHeight = 900;
  p.advance(200);
  assert.equal(p.label(side), 'panel');
});

test('scrolling costs one check per frame and measures nothing already labelled', () => {
  const p = page();
  const side = p.add('div', { width: 640, height: 900 });
  p.add('ytlr-overlay-panel-header-renderer', { parent: side, width: 580, height: 80 });
  p.add('ytlr-guide-response', { width: 156, height: 1080 });
  p.live.sync();
  const before = p.measured;
  let writes = 0;
  const setAttribute = side.setAttribute.bind(side);
  side.setAttribute = (...args) => { writes += 1; setAttribute(...args); };
  for (let step = 0; step < 50; step += 1) {
    for (let burst = 0; burst < 6; burst += 1) p.observer().callback([{ type: 'childList', target: p.d.body, addedNodes: [], removedNodes: [] }]);
    assert.equal(p.frames.length, 1, 'a burst of changes is one frame of work');
    p.flushFrames();
  }
  assert.equal(p.measured, before, 'no layout is forced for known surfaces');
  assert.equal(writes, 0);
});

test('the sidebar: inner body painted, outer element cleared, wide hosts kept as a fade', () => {
  const p = page();
  const guide = p.add('ytlr-guide-response', { width: 1920, height: 1080 });
  const body = p.add('div', { parent: guide, className: 'ytLrGuideResponseContainer', width: 420, height: 1080 });
  p.live.sync();
  assert.equal(p.label(body), 'sidebar');
  assert.equal(p.label(guide), 'clear');
  assert.equal(p.d.documentElement.classList.contains('ytark-sidebar-states'), false, 'open or closed is not known yet');
  guide.addClass('ytLrGuideResponseCollapsed');
  p.live.scan();
  assert.equal(p.d.documentElement.classList.contains('ytark-sidebar-states'), true);
  // The frontend rebuilds the inner element.
  body.detach();
  const rebuilt = p.add('div', { parent: guide, className: 'ytLrGuideResponseContainer', width: 420, height: 1080 });
  p.live.scan();
  assert.equal(p.label(rebuilt), 'sidebar');

  const wide = page();
  const host = wide.add('ytlr-guide-response', { width: 1200, height: 1080 });
  wide.live.sync();
  assert.equal(wide.label(host), 'sidebar-wide', 'never a pane over the content');
});

test('round grey buttons get glass once the page is still; other buttons do not', () => {
  const styles = new Map();
  const p = page({ styles });
  const look = (backgroundColor, borderTopLeftRadius) => ({ backgroundColor, borderTopLeftRadius, getPropertyValue: () => '1' });
  const pill = p.add('ytlr-button', { width: 72, height: 72 }); styles.set(pill, look('rgba(255, 255, 255, 0.1)', '36px'));
  const outer = p.add('ytlr-button', { width: 140, height: 72 });
  const inner = p.add('yt-button-container', { parent: outer, width: 140, height: 72 }); styles.set(inner, look('rgba(255, 255, 255, 0.1)', '36px'));
  const focused = p.add('ytlr-button', { width: 140, height: 72 }); styles.set(focused, look('rgb(241, 241, 241)', '36px'));
  const square = p.add('ytlr-button', { width: 140, height: 72 }); styles.set(square, look('rgba(255, 255, 255, 0.1)', '4px'));
  const bar = p.add('ytlr-player-actions-container', { width: 1600, height: 72 });
  const transport = p.add('ytlr-button', { parent: bar, width: 72, height: 72 }); styles.set(transport, look('rgba(255, 255, 255, 0.1)', '36px'));
  p.live.sync();
  assert.equal(p.label(pill), null, 'not while the page may still be moving');
  p.advance(400); p.advance(400);
  assert.equal(p.label(pill), 'control');
  assert.equal(p.label(inner), 'control');
  for (const node of [outer, focused, square, transport]) assert.equal(p.label(node), null);
});

test('OLED Black alone labels pop-ups and leaves sidebar and buttons to its own rules', () => {
  const p = page({ settings: { oledBlack: true, liquidGlass: false } });
  const side = p.add('div', { className: 'ytLrOverlayPanelRendererContent', width: 640, height: 900 });
  const guide = p.add('ytlr-guide-response', { width: 156, height: 1080 });
  p.live.sync();
  assert.equal(p.label(side), 'panel');
  assert.equal(p.label(guide), null);
  p.settings.liquidGlass = true; p.live.sync();
  assert.equal(p.label(guide), 'sidebar');
  p.settings.liquidGlass = false; p.live.sync();
  assert.equal(p.label(guide), null);
  assert.equal(p.label(side), 'panel');
  p.live.stop();
});
