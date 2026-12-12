import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGlassLens } from '../ui/glassLens.js';
import { buildLensCss, buildDockCss, LENS_CLASS, DOCK_HOSTS, ROOT_CLASSES } from '../ui/appearanceStyles.js';
import { createDocument, FakeElement } from './helpers/fake-dom.mjs';

function setRect(node, left, top, width, height) {
  node.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height });
}

function harness(settings = { liquidGlass: true, liquidGlassMotion: true }) {
  const d = createDocument();
  d.body.className = 'WEB_PAGE_TYPE_BROWSE';
  const panel = new FakeElement('div', d);
  panel.setAttribute('data-ytark-glass', 'true');
  d.body.appendChild(panel);
  const rows = [0, 1, 2].map(index => {
    const row = new FakeElement('ytlr-compact-link-renderer', d);
    setRect(row, 1300, 200 + index * 90, 500, 80);
    panel.appendChild(row);
    return row;
  });
  const outside = new FakeElement('ytlr-tile-renderer', d);
  setRect(outside, 100, 100, 400, 240);
  d.body.appendChild(outside);
  const styles = new Map();
  const w = {
    innerWidth: 1920, innerHeight: 1080,
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    removeEventListener(type) { delete this.listeners[type]; },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: () => 0,
    getComputedStyle: node => styles.get(node) || { display: 'block', visibility: 'visible', opacity: '1', borderTopLeftRadius: '12px' },
  };
  const lens = createGlassLens({ documentObject: d, windowObject: w, read: key => settings[key] });
  const focus = node => {
    for (const element of [...rows, outside]) element.removeClass('zylon-focus');
    node.addClass('zylon-focus');
  };
  const element = () => d.body.querySelector(`.${LENS_CLASS}`);
  return { d, w, lens, rows, outside, panel, focus, element, styles, settings };
}

test('the lens appears on the focused glass row without touching the row itself', () => {
  const { lens, rows, focus, element } = harness();
  lens.start();
  focus(rows[0]);
  lens.measure();
  const el = element();
  assert.ok(el, 'lens element created');
  assert.equal(el.getAttribute('aria-hidden'), 'true');
  assert.equal(el.getAttribute('tabindex'), null, 'never focusable');
  assert.equal(el.getAttribute('data-visible'), 'true');
  assert.equal(el.getAttribute('data-instant'), 'true', 'first show appears in place');
  assert.equal(el.style.getPropertyValue('transform'), 'translate3d(1294px, 194px, 0)');
  assert.equal(el.style.getPropertyValue('width'), '512px');
  assert.equal(el.style.getPropertyValue('height'), '92px');
  assert.equal(rows[0].style.values.size, 0, 'native row styles untouched');
  lens.destroy();
});

test('moving down then up records the direction and restarts the jelly animation', () => {
  const { lens, rows, focus, element } = harness();
  lens.start();
  focus(rows[0]); lens.measure();
  focus(rows[1]); lens.measure();
  const el = element();
  assert.equal(el.getAttribute('data-instant'), 'false');
  assert.equal(el.getAttribute('data-move'), 'v');
  assert.equal(el.getAttribute('data-dir'), 'down');
  const firstPhase = el.getAttribute('data-phase');
  focus(rows[0]); lens.measure();
  assert.equal(el.getAttribute('data-dir'), 'up');
  assert.notEqual(el.getAttribute('data-phase'), firstPhase, 'alternating phase restarts the keyframes');
  assert.equal(lens.status().lensMoves, 2);
  lens.destroy();
});

test('focus outside glass, hidden ancestors and the off switch all hide the lens', () => {
  const { lens, rows, outside, focus, element, styles, panel, settings } = harness();
  lens.start();
  focus(rows[2]); lens.measure();
  assert.equal(element().getAttribute('data-visible'), 'true');
  focus(outside); lens.measure();
  assert.equal(element().getAttribute('data-visible'), 'false', 'browse tiles are not glass');
  focus(rows[2]); lens.measure();
  styles.set(panel, { display: 'block', visibility: 'visible', opacity: '0' });
  lens.measure();
  assert.equal(element().getAttribute('data-visible'), 'false', 'a fading panel takes the lens with it');
  styles.delete(panel);
  settings.liquidGlassMotion = false;
  lens.sync();
  assert.equal(element().getAttribute('data-visible'), 'false');
  lens.destroy();
  assert.equal(element(), null, 'destroy removes the element');
});

test('the paused player is in scope only on the watch page', () => {
  const { d, lens, focus, element } = harness();
  const player = new FakeElement('ytlr-watch-default', d);
  d.body.appendChild(player);
  const button = new FakeElement('ytlr-button', d);
  setRect(button, 900, 960, 96, 96);
  player.appendChild(button);
  lens.start();
  focus(button); lens.measure();
  assert.equal(element(), null, 'not on browse');
  d.body.className = 'WEB_PAGE_TYPE_WATCH';
  lens.measure();
  assert.equal(element().getAttribute('data-visible'), 'true');
  lens.destroy();
});

test('lens and dock CSS animate only paint-safe properties and respect reduced motion', () => {
  const css = buildLensCss();
  assert.match(css, /pointer-events: none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@keyframes ytark-lens-jelly-v-a/);
  assert.match(css, /@keyframes ytark-lens-jelly-v-b/);
  for (const block of css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g)) {
    assert.doesNotMatch(block, /(?:width|height|top|left|margin|padding)\s*:/, 'keyframes animate transform/opacity only');
  }
  const dock = buildDockCss();
  for (const host of DOCK_HOSTS) assert.ok(dock.includes(`${host}::after`), `${host} carries the dock as a pseudo-element`);
  assert.match(dock, new RegExp(`html\\.${ROOT_CLASSES.glass}\\.${ROOT_CLASSES.dock}`));
  assert.match(dock, /var\(--ytark-dock-top, 60%\)/);
  assert.doesNotMatch(dock, /video|caption/i);
});
