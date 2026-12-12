import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGlassLens } from '../ui/glassLens.js';
import { buildLensCss, buildPlayerBarCss, LENS_CLASS, PLAYER_BAR, ROOT_CLASSES } from '../ui/appearanceStyles.js';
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

test('a move to a different size snaps the size and glides from a scale of the old box (transform only)', () => {
  const { lens, rows, focus, element } = harness();
  setRect(rows[1], 1300, 290, 250, 80);
  lens.start();
  focus(rows[0]); lens.measure();
  const el = element();
  const transforms = [];
  const original = el.style.setProperty.bind(el.style);
  el.style.setProperty = (name, value) => { if (name === 'transform') transforms.push(value); return original(name, value); };
  focus(rows[1]); lens.measure();
  assert.equal(el.style.getPropertyValue('width'), '262px', 'new size applied at once');
  assert.equal(transforms[0], 'translate3d(1294px, 194px, 0) scale(1.954, 1)', 'starts drawn as the old box');
  assert.equal(transforms.at(-1), 'translate3d(1294px, 284px, 0)', 'then glides to rest');
  assert.equal(el.getAttribute('data-instant'), 'false', 'the glide itself is animated');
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

test('lens CSS animates only transform and opacity, with no backdrop blur, and respects reduced motion', () => {
  const css = buildLensCss();
  assert.match(css, /pointer-events: none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@keyframes ytark-lens-jelly-v-a/);
  assert.match(css, /@keyframes ytark-lens-jelly-v-b/);
  for (const block of css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g)) {
    assert.doesNotMatch(block, /(?:width|height|top|left|margin|padding)\s*:/, 'keyframes animate transform/opacity only');
  }
  const transitions = css.match(/transition:[^;]*;/g) || [];
  for (const rule of transitions) assert.doesNotMatch(rule, /width|height/, '4.6.1 never transitions the lens size');
  assert.doesNotMatch(css, /backdrop-filter/, 'a moving backdrop blur is re-rendered every frame');
});

test('the player bar joins the button row into one glass surface without touching the focused button', () => {
  const bar = buildPlayerBarCss();
  assert.equal(PLAYER_BAR, 'ytlr-player-actions-container');
  assert.match(bar, new RegExp(`html\\.${ROOT_CLASSES.glass}\\.${ROOT_CLASSES.dock} ${PLAYER_BAR} \\{`));
  assert.match(bar, /box-shadow: 0 0 0 0\.75rem rgba\(16, 20, 28, 0\.34\) !important/, 'padded by a same-tint spread, no layout change');
  assert.match(bar, /:not\(\.zylon-focus\):not\(\.zylon-focus \*\)/, 'the focused button keeps its own highlight');
  assert.match(bar, /background-color: transparent !important/, 'the separate pills are flattened into the bar');
  assert.doesNotMatch(bar, /backdrop-filter/, 'no blur over video');
  assert.doesNotMatch(bar, /::after|::before|padding|margin|width|height/, 'no pseudo-elements and no geometry changes');
  assert.doesNotMatch(bar, /video|caption/i);
});
