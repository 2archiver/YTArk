import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= {};
const { markAutomaticProfilePickerDue, applyAutomaticProfilePickerPolicy } = await import('../ui/disableWhosWatching.js');

const SUPPRESSED = 253402300799999;
const sample = (lastFired) => ({ data: { data: {
  'startup-screen-account-selector-with-guest': { lastFired },
  'startup-screen-signed-out-welcome-back': { lastFired },
  whos_watching_fullscreen_zero_accounts: { lastFired },
  'unrelated-action': { lastFired },
} } });

describe("Who's watching On shows the picker every launch", () => {
  test('On marks the three automatic account prompts due and leaves other actions alone', () => {
    const actions = sample(1765400000000);
    assert.equal(markAutomaticProfilePickerDue(actions), true);
    for (const name of ['startup-screen-account-selector-with-guest', 'startup-screen-signed-out-welcome-back', 'whos_watching_fullscreen_zero_accounts']) {
      assert.equal(actions.data.data[name].lastFired, 0);
    }
    assert.equal(actions.data.data['unrelated-action'].lastFired, 1765400000000);
    assert.equal(markAutomaticProfilePickerDue(actions), false, 'idempotent: no rewrite when already due');
  });

  test('Off suppression is never undone by the due marker', () => {
    const actions = sample(SUPPRESSED);
    assert.equal(markAutomaticProfilePickerDue(actions), false);
    assert.equal(actions.data.data.whos_watching_fullscreen_zero_accounts.lastFired, SUPPRESSED);
  });

  test('Off then On restores, then marks due', () => {
    const actions = sample(1765400000000);
    const off = applyAutomaticProfilePickerPolicy(actions, false, null);
    assert.equal(actions.data.data.whos_watching_fullscreen_zero_accounts.lastFired, SUPPRESSED);
    applyAutomaticProfilePickerPolicy(actions, true, off.marker);
    markAutomaticProfilePickerDue(actions);
    assert.equal(actions.data.data.whos_watching_fullscreen_zero_accounts.lastFired, 0);
  });

  test('missing or malformed data is ignored', () => {
    assert.equal(markAutomaticProfilePickerDue(null), false);
    assert.equal(markAutomaticProfilePickerDue({ data: { data: { whos_watching_fullscreen_zero_accounts: {} } } }), false);
    assert.equal(markAutomaticProfilePickerDue({ data: { data: { whos_watching_fullscreen_zero_accounts: { lastFired: 'x' } } } }), false);
  });
});
