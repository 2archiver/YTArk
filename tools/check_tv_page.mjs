/**
 * Runs the built userscript in a real Chromium against a stand-in for the
 * YouTube TV page (TizenTube/mods/tests/browser/tv-page.html).
 *
 *   node tools/check_tv_page.mjs --bundle TizenTube/dist/userScript.js \
 *     --out work/tv-page [--baseline old/userScript.js] [--chrome /usr/bin/google-chrome]
 *
 * It checks what unit tests cannot: that the sponsored banner of a Home feed
 * drawn *before* the userscript arrived is gone afterwards, that the profile
 * picker is left alone, and what Liquid Glass really computes to. It also saves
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
const html = await readFile(path.join(root, 'TizenTube/mods/tests/browser/tv-page.html'));
const server = createServer((request, response) => { response.setHeader('content-type', 'text/html'); response.end(html); });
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

/** Open the page the way the TV does: Home first, userscript on load. */
async function open({ script, config = {}, hero = 'none', picker = false, wait = 2500 }) {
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
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `window.__hero=${JSON.stringify(hero)};window.__picker=${picker};localStorage['ytaf-configuration']=${JSON.stringify(JSON.stringify(stored))};` });
  const loaded = new Promise(resolve => {
    const listener = data => { if (data.sessionId === sessionId && data.method === 'Page.loadEventFired') { events.delete(listener); resolve(); } };
    events.add(listener);
  });
  await call('Page.navigate', { url: address });
  await loaded;
  await sleep(SCRIPT_DELAY_MS);
  if (script) await run(`${script}\n;0`);
  await sleep(wait);
  return {
    run,
    async picture(name) {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await writeFile(path.join(out, `${name}.png`), Buffer.from(data, 'base64'));
    },
    async metrics() {
      const { metrics } = await call('Performance.getMetrics'); return Object.fromEntries(metrics.map(item => [item.name, item.value]));
    },
    throttle: rate => call('Emulation.setCPUThrottlingRate', { rate }),
    close: () => send('Target.closeTarget', { targetId }),
  };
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

const bundle = await readFile(path.resolve(args.bundle || path.join(root, 'TizenTube/dist/userScript.js')), 'utf8');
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
