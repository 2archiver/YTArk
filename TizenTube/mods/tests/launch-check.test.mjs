// The inline script the app itself adds next to YTArk's (tools/launch_check.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../../tools/launch_check.js', import.meta.url), 'utf8');

function launch({ trusted = false } = {}) {
  const tags = []; const timers = []; const alerts = [];
  const tag = () => {
    const node = { after(next) { tags.push(next); } };
    let address;
    Object.defineProperty(node, 'src', { get: () => address, set(value) {
      if (trusted && node !== first && typeof value === 'string') throw new TypeError('This document requires TrustedScriptURL');
      address = String(value.url || value);
    } });
    return node;
  };
  const first = tag(); first.src = 'https://cdn/script.js#v=0001';
  vm.runInNewContext(source, {
    document: { currentScript: { previousElementSibling: first }, createElement: tag },
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    h5vcc: { tizentube: { ShowAlertDialog: (...args) => alerts.push(args) } },
    trustedTypes: { createPolicy: (_, rules) => ({ createScriptURL: url => ({ url: rules.createScriptURL(url) }) }) },
  });
  return { first, tags, timers, alerts };
}

for (const trusted of [false, true]) {
  test(`the script is asked for again when it did not arrive${trusted ? ', also where the page only takes trusted addresses' : ''}`, () => {
    const { first, tags, timers, alerts } = launch({ trusted });
    assert.equal(timers.length, 0, 'a normal launch does nothing at all');
    let failed = first; const waits = [];
    for (let round = 0; round < 5; round += 1) {
      failed.onerror();
      const { fn, ms } = timers.pop(); waits.push(ms); fn();
      failed = tags.pop();
      assert.equal(failed.src, first.src, 'the same address, so the TV can keep its copy');
      assert.equal(alerts.length, 0);
    }
    assert.deepEqual(waits, [2000, 5000, 10000, 20000, 40000]);
    failed.onerror();
    assert.equal(timers.length, 0, 'it does not go on for ever');
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0][0], 'YTArk');
    assert.doesNotMatch(alerts[0][1], /tizentube/i);
  });
}
