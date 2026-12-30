// The caption style survives a restart (features/captionStyle.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCaptionStyle } from '../features/captionStyle.js';

const defaults = { fontSizeIncrement: 0, background: '#080808' };
const chosen = { fontSizeIncrement: 2, background: '#000' };

function fakePlayer(style, { ready = true } = {}) {
  const listeners = {};
  return {
    style, ready, updates: 0,
    addEventListener(name, listener) { (listeners[name] ||= []).push(listener); },
    removeEventListener(name, listener) { listeners[name] = (listeners[name] || []).filter(item => item !== listener); },
    fire(name) { for (const listener of listeners[name] || []) listener(); },
    getSubtitlesUserSettings() { if (!this.ready) throw new Error('module not loaded'); return this.style; },
    updateSubtitlesUserSettings(next) { this.updates += 1; this.style = next; this.fire('captionssettingschanged'); },
  };
}
function setup(saved) {
  const store = { value: saved, writes: 0 };
  return { store, style: createCaptionStyle({ read: () => store.value, write: value => { store.value = value; store.writes += 1; } }) };
}

test('a chosen style is remembered, and nothing is touched before one is chosen', () => {
  const { store, style } = setup(null);
  const player = fakePlayer({ ...defaults });
  style.attach(player);
  assert.equal(player.updates, 0);
  assert.equal(store.writes, 0);
  player.style = { ...chosen };
  player.fire('captionssettingschanged');
  assert.deepEqual(store.value, chosen);
  player.fire('captionssettingschanged');
  assert.equal(store.writes, 1, 'the same style is not written again');
});

test('after a restart the style comes back once the captions have loaded', () => {
  const { store, style } = setup({ ...chosen });
  const player = fakePlayer({ ...defaults }, { ready: false });
  style.attach(player);
  assert.equal(player.updates, 0, 'the player cannot take it yet');
  player.ready = true;
  // YouTube announces its own defaults first. That must not replace the saved style.
  player.fire('captionssettingschanged');
  assert.deepEqual(player.style, chosen);
  assert.deepEqual(store.value, chosen);
  player.fire('onStateChange'); player.fire('onCaptionsTrackListChanged');
  assert.equal(player.updates, 1, 'handed over once, not on every event');
  player.style = { ...defaults };
  player.fire('captionssettingschanged');
  assert.deepEqual(store.value, defaults, 'going back to the default look is a choice too');
});

test('a new player gets the style again; one without these calls is left alone', () => {
  const { style } = setup({ ...chosen });
  const first = fakePlayer({ ...defaults }); style.attach(first); style.attach(first);
  assert.equal(first.updates, 1);
  const second = fakePlayer({ ...defaults }); style.attach(second);
  assert.equal(second.updates, 1);
  assert.doesNotThrow(() => style.attach({ addEventListener() { throw new Error('no such event'); } }));
  assert.doesNotThrow(() => style.attach(null));
});
