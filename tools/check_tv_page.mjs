/**
 * Runs the built userscript in a real Chromium against a stand-in for the
 * YouTube TV page (TizenTube/mods/tests/browser/tv-page.html).
 *
 *   node tools/check_tv_page.mjs --bundle TizenTube/dist/userScript.js \
 *     --out work/tv-page [--baseline old/userScript.js] [--chrome /usr/bin/google-chrome]
 *
 * It checks what unit tests cannot: that the sponsored banner of a Home feed
 * drawn *before* the userscript arrived is gone afterwards, that the profile
 * picker is left alone, that it comes back after a minute away but never over a
 * video, and what Liquid Glass really computes to. It also saves
 * pictures and times a scroll. The page is a model, not YouTube, and the
 * numbers come from this machine: compare them with each other, not with a TV.
 *
 * No dependencies: it talks to Chromium over its own debugging protocol.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(part => {
  const [name, ...value] = part.trim().split(' '); return [name, value.join(' ')];
}));
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.resolve(args.out || path.join(root, 'work/tv-page'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
/** The script tag the TV runtime adds on load still has to be downloaded. */
const SCRIPT_DELAY_MS = 150;

await mkdir(out, { recursive: true });
const bundle = await readFile(path.resolve(args.bundle || path.join(root, 'TizenTube/dist/userScript.js')), 'utf8');
const html = await readFile(path.join(root, 'TizenTube/mods/tests/browser/tv-page.html'));
const pageStyle = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
/** The page under a policy like the TV's: only its own styles count, by nonce or by address. A <style> YTArk adds does not. */
const POLICIES = {
  nonce: { policy: "style-src 'nonce-page'", page: String(html).replace('<style>', '<style nonce="page">') },
  linked: { policy: "style-src 'self'", page: String(html).replace(/<style>[\s\S]*?<\/style>/, '<link rel="stylesheet" href="/tv.css">') },
};
let scriptRequests = 0;
let refuse = false;
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://tv');
  const strict = POLICIES[url.searchParams.get('policy')];
  if (url.pathname === '/userScript.js') {
    scriptRequests += 1;
    if (refuse) { request.socket.destroy(); return; } // no network yet
    response.setHeader('content-type', 'text/javascript');
    response.setHeader('cache-control', 'public, max-age=604800');
    response.end(bundle); return;
  }
  response.setHeader('content-type', url.pathname === '/tv.css' ? 'text/css' : 'text/html');
  if (strict) response.setHeader('content-security-policy', strict.policy);
  response.end(url.pathname === '/tv.css' ? pageStyle : strict ? strict.page : html);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

const profile = await mkdtemp(path.join(tmpdir(), 'ytark-tv-page-'));
const chrome = spawn(args.chrome || '/usr/bin/google-chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb',
  '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--window-size=1920,1080', 'about:blank'],
{ stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolve, reject) => {
  let log = '';
  const timer = setTimeout(() => reject(new Error(`Chromium did not start:\n${log}`)), 30_000);
  chrome.stderr.on('data', chunk => {
    log += chunk; const match = /DevTools listening on (ws:\S+)/.exec(log);
    if (match) { clearTimeout(timer); resolve(match[1]); }
  });
  chrome.once('error', reject);
});
const socket = new WebSocket(endpoint);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let sequence = 0; const waiting = new Map(); const events = new Set();
socket.onmessage = message => {
  const data = JSON.parse(message.data);
  if (data.id) { const { resolve, reject } = waiting.get(data.id); waiting.delete(data.id); if (data.error) reject(new Error(data.error.message)); else resolve(data.result); }
  else for (const listener of [...events]) listener(data);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++sequence; waiting.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId }));
});

/** YouTube's own schedule for Who's watching, asked `ago` ms ago. Written once per tab, so a reload finds what YTArk left there. */
const schedule = ago => `if(!sessionStorage.scheduled){sessionStorage.scheduled='1';localStorage['yt.leanback.default::recurring_actions']=JSON.stringify({data:{data:{whos_watching_fullscreen_zero_accounts:{lastFired:Date.now()-(${ago})}}}});localStorage.removeItem('ytark-automatic-profile-picker-state-v1');}`;

/** Open the page the way the TV does: Home first, userscript on load. */
async function open({ script, config = {}, hero = 'none', picker = false, scheduled = false, policy = '', before = '', wait = 2500 }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const run = async expression => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  await Promise.all([call('Page.enable'), call('Runtime.enable'), call('Performance.enable')]);
  await call('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  const stored = { configSchemaVersion: 12, lastSeenVersion: '99.0.0', enableDeArrow: false, enableSponsorBlock: false, enablePremiumLogo: false, ...config };
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `window.__hero=${JSON.stringify(hero)};window.__picker=${picker};window.__scheduled=${scheduled !== false};${before}${scheduled === false ? '' : schedule(scheduled === true ? -1 : scheduled)}localStorage['ytaf-configuration']=${JSON.stringify(JSON.stringify(stored))};` });
  const loaded = new Promise(resolve => {
    const listener = data => { if (data.sessionId === sessionId && data.method === 'Page.loadEventFired') { events.delete(listener); resolve(); } };
    events.add(listener);
  });
  await call('Page.navigate', { url: policy ? `${address}?policy=${policy}` : address });
  await loaded;
  await sleep(SCRIPT_DELAY_MS);
  if (script) await run(`${script}\n;0`);
  await sleep(wait);
  return {
    run,
    /** The TV adds the userscript to every document, also after a reload. */
    inject: () => run(`${script}\n;0`),
    /** Home button, `seconds` somewhere else, and back into the app that never closed. */
    async away(seconds) {
      await run(`(() => { window.__sameDocument = true; let state = 'hidden'; const real = Date.now.bind(Date);
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
        document.dispatchEvent(new Event('visibilitychange'));
        Date.now = () => real() + ${seconds} * 1000; state = 'visible';
        document.dispatchEvent(new Event('visibilitychange')); })()`);
      await sleep(2500);
    },
    async picture(name) {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await writeFile(path.join(out, `${name}.png`), Buffer.from(data, 'base64'));
    },
    async metrics() {
      const { metrics } = await call('Performance.getMetrics'); return Object.fromEntries(metrics.map(item => [item.name, item.value]));
    },
    collect: () => call('HeapProfiler.collectGarbage'),
    throttle: rate => call('Emulation.setCPUThrottlingRate', { rate }),
    close: () => send('Target.closeTarget', { targetId }),
  };
}

/** Launch after launch, with the script added by a tag as the host does: it puts the time behind `mark`. */
async function scriptLaunches(mark, launches = 5) {
  const before = scriptRequests; const arrival = [];
  for (let launch = 0; launch < launches; launch += 1) {
    const page = await open({ script: null, wait: 300 });
    await page.throttle(4);
    arrival.push(await page.run(`new Promise((resolve, reject) => { const start = performance.now(); const tag = document.createElement('script');
      tag.src = '/userScript.js${mark}000' + (Date.now() + Math.random()); tag.onload = () => resolve(Math.round(performance.now() - start)); tag.onerror = reject; document.head.appendChild(tag); })`));
    await sleep(1200); await page.close();
  }
  return { requests: scriptRequests - before, arrival };
}

/** The app's own launch check, next to a script tag whose first request finds no network. */
async function lateNetwork() {
  const check = (await readFile(path.join(root, 'tools/launch_check.js'), 'utf8')).replace(/^\s*\/\/.*$/gm, '');
  const page = await open({ script: null, wait: 300 });
  refuse = true;
  await page.run(`(() => { const tag = document.createElement('script'); tag.src = '/userScript.js?late#v=0001'; document.head.appendChild(tag);
    const inline = document.createElement('script'); inline.textContent = ${JSON.stringify(check)}; document.head.appendChild(inline); })()`);
  await sleep(1200);
  const before = await page.run('!!window.__ytarkStartupInstalled');
  refuse = false;
  await sleep(2500);
  const after = await page.run('!!window.__ytarkStartupInstalled');
  await page.close();
  return { before, after };
}

/** The red and the green key both open YTArk Settings, and only that. */
async function colourKeys(script) {
  const opened = {};
  for (const [name, keyCode] of [['red', 403], ['green', 404]]) {
    const page = await open({ script });
    await page.run(`document.body.dispatchEvent(new KeyboardEvent('keydown', { keyCode: ${keyCode}, which: ${keyCode}, bubbles: true }))`);
    await sleep(400);
    opened[name] = await page.run(`({ title: document.querySelector('.side ytlr-overlay-panel-header-renderer')?.innerText || null,
      oldPanel: Array.from(document.querySelectorAll('.ytaf-ui-container')).some(node => getComputedStyle(node).display !== 'none') })`);
    await page.close();
  }
  return opened;
}

/** What one launch costs: running the script, and the memory it keeps. */
async function launchCost(script, rounds = 5) {
  const runs = [];
  for (let round = 0; round < rounds; round += 1) {
    const page = await open({ script: null, wait: 300 });
    await page.throttle(4);
    const heap = async () => { await page.collect(); return (await page.metrics()).JSHeapUsedSize; };
    const before = await heap();
    const ms = await page.run(`(() => { const start = performance.now(); (0, eval)(${JSON.stringify(script)}); return performance.now() - start; })()`);
    await sleep(700);
    runs.push({ ms, kb: (await heap() - before) / 1024 });
    await page.close();
  }
  const middle = key => Math.round(runs.map(run => run[key]).sort((a, b) => a - b)[Math.floor(runs.length / 2)]);
  return { bytes: Buffer.byteLength(script), ms: middle('ms'), heapKb: middle('kb') };
}

const homeState = `({ loads: app.loads, hero: app.hero, sponsored: document.body.innerText.includes('Sponsored'),
  focus: app.focus.tagName.toLowerCase(), firstRow: document.querySelector('.row h2').textContent, connected: app.focus.isConnected })`;

async function bannerResults(script) {
  const results = {};
  for (const hero of ['slot', 'nested', 'unnamed', 'editorial']) {
    const page = await open({ script, hero });
    results[hero] = await page.run(homeState);
    if (hero === 'nested') await page.picture(`${script === bundle ? 'after' : 'before'}-home-banner`);
    await page.close();
  }
  return results;
}

const css = (selector, property) => `getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue(${JSON.stringify(property)})`;

/** Pictures of every glass surface. Returns computed values worth checking. */
async function glass(script, name, config) {
  const values = {};
  const home = await open({ script, config, hero: 'editorial' });
  await home.picture(`${name}-home`);
  values.searchBlur = await home.run(css('ytlr-text-box', 'backdrop-filter'));
  await home.run('scenes.sidebar()'); await sleep(700); await home.picture(`${name}-sidebar`);
  await home.run('scenes.home();scenes.settings()'); await sleep(700); await home.picture(`${name}-settings`);
  values.panel = [await home.run(css('.side', 'background-color')), await home.run(css('.side', 'backdrop-filter'))];
  values.host = await home.run(css('ytlr-overlay-panel-renderer', 'background-color'));
  await home.close();
  const plain = await open({ script, config });
  await plain.run('scenes.tabs()'); await sleep(700); await plain.picture(`${name}-tabs`);
  values.selectedTab = [await plain.run(css('[role=tab][aria-selected=true]', 'background-color')), await plain.run(css('[role=tab][aria-selected=true]', 'color'))];
  await plain.close();
  const player = await open({ script, config });
  await player.run('scenes.paused();scenes.toast()'); await sleep(700); await player.picture(`${name}-paused`);
  values.pills = await player.run(`Array.from(document.querySelectorAll('ytlr-player-actions-container ytlr-button:not(.zylon-focus), .segment'), node => getComputedStyle(node).backgroundColor)`);
  values.focused = await player.run(css('ytlr-player-actions-container ytlr-button.zylon-focus', 'background-color'));
  values.toast = [await player.run(css('yt-overlay-toast-renderer', 'background-color')), await player.run(css('yt-overlay-toast-renderer', 'backdrop-filter'))];
  await player.run('document.querySelector("yt-overlay-toast-renderer").remove();scenes.settings()'); await sleep(700); await player.picture(`${name}-menu-over-video`);
  values.videoPanelBlur = await player.run(css('.side', 'backdrop-filter'));
  values.videoFocusShadow = await player.run(css('.side .zylon-focus', 'text-shadow'));
  await player.close();
  return values;
}

/** The list of versions and one version, as an installed `version` shows them. */
async function changelog(script, name, version, open_) {
  const page = await open({ script, before: `window.h5vcc={tizentube:{GetVersion:()=>${JSON.stringify(version)}}};` });
  const read = `({ title: document.querySelector('.side ytlr-overlay-panel-header-renderer').innerText,
    rows: Array.from(document.querySelectorAll('.side .rows > *'), row => ({ text: row.innerText, lines: Math.round((row.clientHeight - 20) / 33.75) })) })`;
  const command = (action, parameters) => page.run(`void window._yttv.app.instance.resolveCommand(${JSON.stringify({ customAction: { action, parameters } })})`);
  await command('YTARK_CHANGELOG_SHOW', {}); await sleep(300);
  const list = await page.run(read); await page.picture(`${name}-changelog-list`);
  await command('YTARK_CHANGELOG_VERSION', { version: open_ }); await sleep(300);
  const entry = await page.run(read); await page.picture(`${name}-changelog-version`);
  await page.close();
  return { list, entry };
}

/** Do the themes show at all when the page only accepts its own styles? */
async function strictThemes(script, policy, before = '') {
  const values = {};
  const oled = await open({ script, policy, before, config: { oledBlack: true } });
  await oled.run('scenes.sidebar()'); await sleep(700);
  values.black = [await oled.run(css('#container', 'background-color')), await oled.run(css('ytlr-tv-browse-renderer', 'background-color')),
    await oled.run(css('.ytLrGuideResponseContainer', 'background-color'))];
  await oled.close();
  const page = await open({ script, policy, before, config: { liquidGlass: true } });
  await page.run('scenes.settings()'); await sleep(700);
  values.panel = await page.run(css('.side', 'background-image'));
  values.header = await page.run(css('ytlr-overlay-panel-header-renderer', 'background-color'));
  if (script === bundle && !before) await page.picture(`after-strict-${policy}-settings`);
  await page.close();
  return values;
}
const themesShow = values => values.black.every(color => color === 'rgb(0, 0, 0)') && values.panel.includes('gradient') && values.header === 'rgba(0, 0, 0, 0)';

/** Main-thread milliseconds and frames for the same scripted key presses. */
async function timing(script, config) {
  const measure = async (page, action) => {
    await page.throttle(4);
    const before = await page.metrics();
    const frames = await page.run(`(async () => { const gaps = []; let last = performance.now(), on = true;
      const tick = now => { gaps.push(now - last); last = now; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      const start = performance.now(); await ${action}; on = false; const took = performance.now() - start; gaps.sort((a, b) => a - b);
      return { fps: Math.round(gaps.length / took * 1000), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]) }; })()`);
    const after = await page.metrics();
    const ms = name => Math.round((after[name] - before[name]) * 1000);
    return { ...frames, script: ms('ScriptDuration'), style: ms('RecalcStyleDuration'), layout: ms('LayoutDuration'), main: ms('TaskDuration') };
  };
  const home = await open({ script, config, hero: 'editorial', wait: 3000 });
  const scroll = await measure(home, 'scrollRow(30, 130)');
  await home.close();
  const menu = await open({ script, config, wait: 2500 });
  await menu.run('scenes.settings()'); await sleep(600);
  const settings = await measure(menu, "moveFocus('.side yt-button-container', 25, 130)");
  await menu.close();
  return { scroll, settings };
}

const baseline = args.baseline ? await readFile(path.resolve(args.baseline), 'utf8') : null;
const report = {};
try {
  report.banner = await bannerResults(bundle);
  for (const hero of ['slot', 'nested', 'unnamed']) {
    const state = report.banner[hero];
    assert.equal(state.hero, null, `${hero}: the sponsored banner is still on Home`);
    assert.equal(state.sponsored, false);
    assert.equal(state.loads, 2, `${hero}: Home is loaded once more, not repeatedly`);
    assert.equal(state.focus, 'ytlr-tile-renderer', 'focus lands on the first real video');
    assert.ok(state.connected); assert.equal(state.firstRow, 'Recommended');
  }
  assert.equal(report.banner.editorial.hero, 'Reef at night, live now', 'a banner that is not an ad stays');

  const picker = await open({ script: bundle, hero: 'nested', picker: true, wait: 4000 });
  assert.equal(await picker.run('app.loads'), 0, "nothing loads while Who's watching is open");
  await picker.run("document.querySelector('ytlr-account-selector').remove();loadHome()"); await sleep(2500);
  report.picker = await picker.run(homeState);
  assert.equal(report.picker.loads, 1, 'the Home of the chosen profile is already clean');
  assert.equal(report.picker.hero, null);
  await picker.close();

  // 5.0 lost both themes on a real TV: its <style> was in the page and ignored.
  report.strict = {};
  for (const policy of Object.keys(POLICIES)) {
    report.strict[policy] = await strictThemes(bundle, policy);
    assert.ok(themesShow(report.strict[policy]), `${policy}: themes do not show when the page only accepts its own styles: ${JSON.stringify(report.strict[policy])}`);
    if (baseline) report.strict[`${policy}Before`] = await strictThemes(baseline, policy);
  }
  report.strict.noSheets = await strictThemes(bundle, 'linked', 'delete Document.prototype.adoptedStyleSheets;delete window.CSSStyleSheet;');
  assert.ok(themesShow(report.strict.noSheets), `without any stylesheet the themes are painted directly: ${JSON.stringify(report.strict.noSheets)}`);

  const { versionName } = Object.fromEntries((await readFile(path.join(root, 'release/version.properties'), 'utf8')).split('\n').map(line => line.split('=')));
  report.changelog = {};
  for (const version of ['5.1.0', versionName]) {
    const shown = report.changelog[version] = await changelog(bundle, `after-${version}`, versionName, version);
    assert.ok(shown.entry.rows.length >= 1 && shown.entry.rows.length <= 5, `${version}: a few changes`);
    for (const row of shown.entry.rows) assert.equal(row.lines, 1, `${version}: "${row.text}" fits on one line`);
    assert.ok(shown.list.rows.length > 40);
    for (const row of shown.list.rows.filter(({ text }) => /^\d+\.\d+(?:\.\d+)? —/.test(text))) assert.ok(row.lines <= 2, `"${row.text}" is one line and its date`);
    assert.doesNotMatch(JSON.stringify(shown), /not (?:yet )?(?:published|released)|unreleased|unpublished|candidate|this build/i);
  }
  if (baseline) report.changelog.before = await changelog(baseline, 'before', '5.1.0', '5.1.0');

  report.scriptDelivery = { bytes: bundle.length, query: await scriptLaunches('?v='), fragment: await scriptLaunches('#v=') };
  assert.equal(report.scriptDelivery.query.requests, 5, 'up to 5.0 every launch downloaded the script again');
  assert.equal(report.scriptDelivery.fragment.requests, 1, 'the kept copy is used until the address changes');

  report.lateNetwork = await lateNetwork();
  assert.deepEqual(report.lateNetwork, { before: false, after: true }, 'a launch without network still gets YTArk');
  report.colourKeys = await colourKeys(bundle);
  for (const key of ['red', 'green']) assert.deepEqual(report.colourKeys[key], { title: report.colourKeys.green.title, oldPanel: false }, `${key} opens YTArk Settings`);
  assert.match(String(report.colourKeys.green.title), /YTArk/);
  report.launchCost = { now: await launchCost(bundle) };
  if (baseline) { report.launchCost.before = await launchCost(baseline); report.colourKeys.before = await colourKeys(baseline); }

  const whosWatching = `({ asking: !!document.querySelector('ytlr-account-selector'), restarted: window.__sameDocument !== true, loads: app.loads, hash: location.hash })`;
  const returning = async (config, seconds, before) => {
    const page = await open({ script: bundle, config, scheduled: true });
    if (before) await page.run(before);
    await page.away(seconds);
    return { page, state: await page.run(whosWatching) };
  };
  const asked = await returning({ showAutomaticProfilePicker: true }, 61);
  assert.deepEqual(asked.state, { asking: true, restarted: true, loads: 0, hash: '#/' }, "a minute away from Home brings Who's watching back");
  await asked.page.inject(); await sleep(4000);
  assert.deepEqual(await asked.page.run(whosWatching), { asking: true, restarted: true, loads: 0, hash: '#/' }, 'YTArk leaves it open until someone answers');
  await asked.page.picture('after-whos-watching-return');
  await asked.page.close();
  report.whosWatching = { asked: asked.state };
  // Force-stopped before anything was saved: the prompt looks recently shown, and YouTube opens Home without asking.
  const dueAgain = "Object.values(JSON.parse(localStorage['yt.leanback.default::recurring_actions']).data.data).every(item => item.lastFired === 0)";
  const killed = async (script, on) => open({ script, config: { showAutomaticProfilePicker: on }, scheduled: 3_600_000, wait: 3000 });
  const skipped = await killed(bundle, true);
  assert.equal((await skipped.run(whosWatching)).asking, true, 'a launch that skipped the question asks after all');
  await skipped.inject(); await sleep(3500);
  report.whosWatching.afterKill = await skipped.run(whosWatching);
  assert.equal(report.whosWatching.afterKill.asking, true, 'and does not start over again');
  assert.equal(report.whosWatching.afterKill.loads, 0);
  assert.equal(await skipped.run(dueAgain), true, 'already due for the next launch, with no sign that this one ends');
  await skipped.close();
  const off = await killed(bundle, false);
  assert.equal((await off.run(whosWatching)).asking, false, 'off stays off');
  await off.close();
  if (baseline) { const old = await killed(baseline, true); report.whosWatching.afterKillBefore = await old.run(whosWatching); await old.close(); }

  for (const [name, config, seconds, before] of [
    ['short', { showAutomaticProfilePicker: true }, 45, ''],
    ['video', { showAutomaticProfilePicker: true }, 3600, "location.hash='#/watch?v=abc';scenes.paused()"],
    ['off', { showAutomaticProfilePicker: false }, 3600, ''],
  ]) {
    const { page, state } = await returning(config, seconds, before);
    report.whosWatching[name] = state;
    assert.equal(state.asking, false, `${name}: nobody is asked`);
    assert.equal(state.restarted, false, `${name}: the page is exactly the one that was left`);
    await page.close();
  }

  report.glass = await glass(bundle, 'after', { liquidGlass: true, liquidGlassClarity: 'frosted', liquidGlassBlur: false });
  assert.equal(report.glass.searchBlur, 'none');
  assert.deepEqual(report.glass.panel, ['rgba(16, 20, 28, 0.42)', 'blur(24px) saturate(1.75) brightness(0.94)'], 'the YTArk Settings pop-up keeps its look');
  assert.equal(report.glass.host, 'rgba(0, 0, 0, 0)');
  assert.ok(report.glass.pills.every(color => color === 'rgba(0, 0, 0, 0)'), `every resting button joins the bar: ${report.glass.pills}`);
  assert.equal(report.glass.focused, 'rgb(241, 241, 241)', 'the focused button keeps its white highlight');
  assert.deepEqual(report.glass.toast, ['rgba(16, 20, 28, 0.34)', 'none']);
  assert.equal(report.glass.videoPanelBlur, 'none');
  assert.equal(report.glass.videoFocusShadow, 'none', 'no shadow behind dark text on the white highlight');
  assert.deepEqual(report.glass.selectedTab, ['rgb(241, 241, 241)', 'rgb(15, 15, 15)'], 'the selected tab stays readable');
  await glass(bundle, 'after-oled', { liquidGlass: true, oledBlack: true });

  report.timing = { glassOff: await timing(bundle, {}), glassOn: await timing(bundle, { liquidGlass: true }) };
  if (baseline) {
    report.baseline = { banner: await bannerResults(baseline), glass: await glass(baseline, 'before', { liquidGlass: true }),
      timing: { glassOff: await timing(baseline, {}), glassOn: await timing(baseline, { liquidGlass: true }) } };
  }
  console.log('TV page checks passed.');
} finally {
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  socket.close(); server.close(); chrome.kill();
  await sleep(500);
  await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
process.exit(process.exitCode || 0);
