import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { fasterStartupSaving, summarizeStartupSessions, measureStartupSample } from '../features/browserDiagnosticsSummary.js';
import { BROWSER_DIAGNOSTICS_KEY, BrowserDiagnosticRecorder } from '../features/browserDiagnostics.js';

function event(name, outcome, relativeMs, quality = 'observed') {
  return { source: 'browser', clock: 'performance', relativeMs, event: name, outcome, quality, valueMs: null };
}

function sample(id, {
  mode = 'normal-disabled', durationMs = 100, status = 'complete', capture = 'launch',
  clockQuality = 'monotonic', truncated = false, missingEnd = false, fallback = false,
  readiness = 'complete', readinessTimeout = false, navigation = null, fasterStartup = mode !== 'normal-disabled',
} = {}) {
  const events = [
    event('recording-started', capture, 0),
    event('ui-module-evaluated', 'observed', 10, 'proxy'),
    event('startup-readiness-mode', mode, 11),
  ];
  if (fallback) events.push(event('startup-readiness-mode', 'normal-fallback', 12));
  if (navigation) events.push(event(`startup-navigation-${navigation}`, navigation === 'cancelled' ? 'user-input' : 'failed', 15));
  if (readiness === 'complete') events.push(event('startup-readiness-complete', 'complete', 10 + durationMs));
  if (readiness === 'interrupted') events.push(event('startup-readiness-interrupted', 'interrupted', 20));
  if (readinessTimeout) events.push(event('startup-readiness-timeout', 'timeout', 20));
  if (!missingEnd) events.push(event('controls-ready', 'observed', 10 + durationMs));
  if (status !== 'active') {
    const endOutcome = status === 'replaced' ? 'replaced' : status === 'truncated' ? 'event-limit' : 'complete';
    events.push(event('recording-ended', endOutcome, 10 + durationMs));
  }
  return {
    schema: 1, id, capture, status, clockDomain: 'performance', clockQuality,
    context: {
      packageId: 'io.github.twoarchiver.ytark', bundleVersion: '3.7.0',
      scriptTag: 's38', baseTag: 'v2.0.2', reloadHomeOnStartup: true,
      fasterStartup,
      // An old persisted field must be ignored, not emitted or used to form groups.
      startupComparisonKind: 'cold',
    },
    events, truncated,
  };
}

class MemoryStorage {
  constructor(values = {}) { this.values = new Map(Object.entries(values)); this.reads = 0; }
  getItem(key) { this.reads += 1; return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

/** Words from the inside of YTArk that say nothing to a viewer. */
const JARGON = /monotonic|resolver|probe|p95|median|readiness|cadence|sample|userscript/i;
const summarize = (sessions, options = {}) => {
  const text = summarizeStartupSessions({ sessions, ...options });
  const lines = text.split('\n');
  assert.ok(lines.length <= 3, text);
  assert.ok(lines.every(line => line.length <= 150), text);
  assert.doesNotMatch(text, JARGON);
  return text;
};
const matched = (id, faster, durationMs, extra = {}) => {
  const launch = sample(id, { mode: faster ? 'faster' : 'normal-disabled', durationMs, ...extra });
  Object.assign(launch.context, { bundleVersion: '5.1.0', baseTag: 'v2.0.3', scriptTag: 's55', startupDestination: 'none', reloadHomeOnStartup: true });
  return launch;
};

describe('bounded local startup summary', () => {
  test('says what to do when there is nothing to show, and never invents a time', () => {
    assert.equal(summarize([]), 'No start timed yet. Turn on Recording, restart YTArk and look here again.');
    assert.equal(summarize([], { recordingEnabled: true }), 'No start timed yet. Please restart YTArk and look here again.');
    assert.match(summarize([], { status: 'unavailable' }), /doesn't let YTArk save/);
    assert.match(summarize([], { status: 'corrupt' }), /can't be read/);
    assert.match(summarize([sample('p', { capture: 'partial', status: 'active', readiness: null, missingEnd: true })]), /^Recording was turned on after YTArk had started/);
    assert.match(summarize([sample('t', { readinessTimeout: true })]), /^The last start didn't finish/);
    assert.match(summarize([sample('i', { readiness: 'interrupted', status: 'interrupted' })]), /^The last start was cut short/);
    assert.match(summarize([sample('n', { navigation: 'failed', readiness: null })]), /Launch to couldn't be opened/);
    for (const launch of [sample('x', { truncated: true }), sample('y', { clockQuality: 'degraded' }), sample('z', { durationMs: 0 })]) {
      assert.doesNotMatch(summarize([launch]), /\d+ ms/);
    }
  });

  test('leads with the time, in the measure earlier versions used, and whether Faster startup was on', () => {
    const lines = summarize([sample('fast', { mode: 'faster', durationMs: 91.9 })]).split('\n');
    assert.equal(lines[0], 'YTArk started in 92 ms.');
    assert.equal(lines[1], 'Faster startup was on. To see what it saves, turn it off for one start and look here again.');
    assert.equal(lines[2], "This is YTArk's own part, not the whole app launch.");
    assert.match(summarize([sample('slow', { durationMs: 337.1 })]), /^YTArk started in 337 ms\.\nFaster startup was off\. To see what it saves, turn it on/);
    assert.match(summarize([sample('fb', { mode: 'faster', fallback: true })]), /this start was slow, so YTArk took the careful way/);
    assert.match(summarize([sample('ni', { mode: 'normal-interrupted', fasterStartup: true })]), /skipped this start, because the one before was cut short/);
  });

  test('compares only launches of the same version with the same settings', () => {
    const on = matched('on', true, 92); const off = matched('off', false, 337);
    assert.match(summarize([on, off]), /Faster startup was on\. It saves about 245 ms \(1 start with it, 1 without\)\./);
    assert.match(summarize([off, on]), /Faster startup was off\. It would save about 245 ms/);
    assert.match(summarize([on, matched('o1', false, 90)]), /It made no difference so far/);
    const several = [on, matched('a', true, 100), matched('b', true, 900), off, matched('c', false, 340)];
    assert.match(summarize(several), /It saves about 237 ms \(3 starts with it, 2 without\)/, 'one slow launch does not decide it');
    const other = matched('v', false, 337); other.context.scriptTag = 's54';
    const partial = matched('p', false, 337, { capture: 'partial' });
    const fell = matched('f', false, 337, { mode: 'faster', fallback: true });
    assert.equal(fasterStartupSaving([on, other, partial, fell], on), null);
    assert.match(summarize([on, other, partial, fell]), /To see what it saves/);
  });

  test('rejects incomplete, partial, truncated, timed-out, invalid-clock and ambiguous intervals', () => {
    const invalids = [
      sample('missing-end', { missingEnd: true }),
      sample('partial', { capture: 'partial' }),
      sample('active', { status: 'active', readiness: null, missingEnd: true }),
      sample('timeout', { readinessTimeout: true }),
      sample('truncated', { truncated: true }),
      sample('date-clock', { clockQuality: 'degraded' }),
      sample('zero-duration', { durationMs: 0 }),
    ];
    for (const invalid of invalids) {
      const measured = measureStartupSample(invalid);
      assert.equal(measured.measured, false, invalid.id);
      assert.notEqual(measured.durationMs, 0, 'invalid timing is not rewritten as zero');
    }
    const reason = (id) => measureStartupSample(invalids.find((item) => item.id === id)).reason;
    assert.match(reason('missing-end'), /start\/end mark is missing or ambiguous/);
    assert.match(reason('partial'), /Partial sample/);
    assert.match(reason('timeout'), /timed out or was interrupted/);
    assert.match(reason('truncated'), /Event limit reached/);
    assert.match(reason('date-clock'), /monotonic browser clock/);
    assert.doesNotMatch(summarize(invalids), /\d+ ms/);
  });

  test('a completed startup survives the five-minute session and a later interruption', () => {
    // The recording runs for up to five minutes and may end as interrupted
    // when the viewer closes the app. Once readiness completed, the startup
    // interval is final and must still be shown.
    const stillActive = sample('active-after-startup', { status: 'active', readiness: 'complete' });
    const interruptedLater = sample('interrupted-after-startup', { status: 'interrupted' });
    for (const completed of [stillActive, interruptedLater]) {
      const measured = measureStartupSample(completed);
      assert.equal(measured.measured, true, completed.id);
      assert.equal(measured.durationMs, 100, completed.id);
    }
    const replaced = measureStartupSample(sample('replaced', { status: 'replaced' }));
    assert.equal(replaced.measured, false, 'a replaced capture is not a launch measurement');
    assert.match(summarize([interruptedLater]), /^YTArk started in 100 ms\./);
  });

  test('reports the latest sample rather than borrowing a valid interval from an older sample', () => {
    const latestPartial = sample('latest-partial', {
      capture: 'partial', status: 'active', mode: 'normal-disabled', fasterStartup: false,
      readiness: null, missingEnd: true,
    });
    const previousLaunch = sample('older-valid-launch', {
      mode: 'faster', durationMs: 87.5, fasterStartup: true,
    });
    assert.doesNotMatch(summarize([latestPartial, previousLaunch]), /\d+ ms|Faster startup was/);
  });

  test('reads existing schema-1 samples and ignores their retired user labels', () => {
    const oldValidSample = sample('old-saved-launch', { mode: 'normal-disabled', durationMs: 145.2 });
    const storage = new MemoryStorage({
      [BROWSER_DIAGNOSTICS_KEY]: JSON.stringify({ schema: 1, evicted: 0, sessions: [oldValidSample] }),
    });
    const recorder = new BrowserDiagnosticRecorder({ storage, enabled: false });
    const summary = recorder.startupSummary();
    assert.equal(storage.reads, 2, 'history and active draft are read only for the explicit summary request');
    assert.match(summary, /^YTArk started in 145 ms\.\nFaster startup was off\./);
    assert.doesNotMatch(summary, /startupComparisonKind|cold|warm/i);
    assert.equal(recorder.status, 'off', 'reading a saved sample never enables recording');
  });

  test('bounds direct summary fields and never reflects hostile stored text', () => {
    const hostile = sample('safe-id');
    hostile.status = '<script>alert(1)</script>'.repeat(1000);
    hostile.context.fasterStartup = '<img onerror=alert(1)>';
    hostile.events[2].outcome = 'https://secret.example/token=abc';
    const summary = summarizeStartupSessions({ sessions: [hostile] });
    assert.match(summary, /Whether Faster startup was used is not known/);
    assert.doesNotMatch(summary, /<script|<img|secret\.example|token=abc|alert\(1\)/);
    assert.ok(summary.length < 400, 'summary output is bounded');
  });

  test('bounds session and event work and rejects malformed direct inputs', () => {
    const oversized = sample('too-many-events');
    oversized.events = Array.from({ length: 201 }, () => event('controls-ready', 'observed', 20));
    assert.equal(measureStartupSample(oversized).measured, false);
    const malformed = sample('malformed');
    malformed.events.push(null);
    assert.equal(measureStartupSample(malformed).measured, false);

    const sessions = Array.from({ length: 22 }, (_, index) => sample(`session-${index}`, { durationMs: 100 + index }));
    assert.match(summarize(sessions), /^YTArk started in 100 ms\./);
  });
});

test('tells what passed before YTArk could run, and whether the script was downloaded', async () => {
  const { recordScriptArrival } = await import('../features/browserDiagnostics.js');
  const events = [];
  const recorder = { active: true, record: (event, outcome, quality, valueMs) => events.push({ event, outcome, quality, valueMs, relativeMs: 0 }) };
  const perf = entry => ({ now: () => 4321, getEntriesByType: () => [{ name: 'https://example.invalid/other.js', duration: 1 }, entry] });
  const summary = entry => {
    events.length = 0;
    recordScriptArrival(recorder, perf({ name: 'https://example.invalid/r@s55/userScript.js#v=0001', ...entry }));
    const launch = sample('launch', { mode: 'faster', durationMs: 50, fasterStartup: true });
    launch.events.push(...events);
    return summarize([launch], { recordingEnabled: true });
  };
  const before = "Before that, YouTube's page loaded for 4.3 s. Android's own launch time isn't included.";
  assert.ok(summary({ duration: 812.3, transferSize: 90_000, decodedBodySize: 400_000 }).endsWith(`${before} YTArk's script was downloaded this time.`));
  assert.ok(summary({ duration: 12, transferSize: 0, decodedBodySize: 400_000 }).endsWith(`${before} YTArk's script was already on the TV.`));
  assert.ok(summary({ duration: 12, transferSize: 0, decodedBodySize: 0 }).endsWith(before));
  recorder.active = null; events.length = 0;
  recordScriptArrival(recorder, perf({ name: 'x/userScript.js', duration: 1 }));
  assert.equal(events.length, 0, 'nothing is read while recording is off');
});
