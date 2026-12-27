const START_EVENT = 'ui-module-evaluated';
const END_EVENT = 'controls-ready';
const MAX_RETAINED_SESSIONS = 20;
const MAX_EVENTS_PER_SESSION = 200;
const MAX_INTERVAL_MS = 5 * 60 * 1000;

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function safeSession(session) {
  if (!isRecord(session) || !Array.isArray(session.events)
      || session.events.length > MAX_EVENTS_PER_SESSION || !isRecord(session.context)
      || session.events.some(event => !isRecord(event))) return null;
  const statuses = new Set(['active', 'complete', 'interrupted', 'replaced', 'truncated']);
  const events = session.events.map(event => ({
    // Event names/outcomes are used only for fixed comparisons below; never
    // carry arbitrary stored text into the overlay summary.
    event: typeof event.event === 'string' && event.event.length <= 64 ? event.event : '',
    outcome: typeof event.outcome === 'string' && event.outcome.length <= 40 ? event.outcome : '',
    quality: ['observed', 'proxy', 'degraded', 'unsupported'].includes(event.quality) ? event.quality : 'unavailable',
    relativeMs: Number.isFinite(event.relativeMs) && event.relativeMs >= 0
      && event.relativeMs <= MAX_INTERVAL_MS ? event.relativeMs : null,
    valueMs: Number.isFinite(event.valueMs) && event.valueMs >= 0
      && event.valueMs <= MAX_INTERVAL_MS ? event.valueMs : null,
  }));
  return {
    capture: session.capture === 'launch' ? 'launch' : 'partial',
    status: statuses.has(session.status) ? session.status : 'invalid',
    clockDomain: session.clockDomain === 'performance' ? 'performance' : 'unavailable',
    clockQuality: session.clockQuality === 'monotonic' ? 'monotonic' : 'unavailable',
    context: {
      fasterStartup: typeof session.context.fasterStartup === 'boolean' ? session.context.fasterStartup : null,
      bundleVersion: /^[0-9]+\.[0-9]+\.[0-9]+$/.test(session.context.bundleVersion || '') ? session.context.bundleVersion : null,
      baseTag: /^v[0-9]+\.[0-9]+\.[0-9]+$/.test(session.context.baseTag || '') ? session.context.baseTag : null,
      scriptTag: /^s[0-9]+$/.test(session.context.scriptTag || '') ? session.context.scriptTag : null,
      startupDestination: ['none', 'home', 'search', 'sports', 'news', 'music', 'podcasts', 'movies', 'gaming', 'live', 'subscriptions', 'library', 'more'].includes(session.context.startupDestination) ? session.context.startupDestination : null,
      reloadHomeOnStartup: typeof session.context.reloadHomeOnStartup === 'boolean' ? session.context.reloadHomeOnStartup : null,
    },
    events,
    truncated: session.truncated === true,
  };
}

function startupMeasurement(input) {
  const session = safeSession(input);
  if (!session) return { session: null, measured: false, reason: 'Sample is invalid or unsupported.' };
  if (session.capture !== 'launch') return { session, measured: false, reason: 'Partial sample; not a launch capture.' };
  // A completed startup is final. The recording itself continues for up to
  // five minutes and may end as complete, interrupted or still active; that
  // later lifetime must not invalidate the startup interval.
  if (session.status === 'replaced') return { session, measured: false, reason: 'Launch sample was replaced by a later capture.' };
  if (session.truncated === true || session.status === 'truncated') {
    return { session, measured: false, reason: 'Event limit reached; sample is incomplete.' };
  }
  const completed = session.events.filter(event => event.event === 'startup-readiness-complete');
  if (completed.length !== 1) {
    return { session, measured: false, reason: 'Startup readiness did not complete in this sample.' };
  }
  if (session.clockDomain !== 'performance' || session.clockQuality !== 'monotonic') {
    return { session, measured: false, reason: 'Reliable monotonic browser clock is unavailable.' };
  }
  if (session.events.some(event => event.event === 'startup-readiness-timeout'
      || event.event === 'startup-readiness-interrupted')) {
    return { session, measured: false, reason: 'Startup readiness timed out or was interrupted.' };
  }
  const starts = session.events.filter(event => event.event === START_EVENT);
  const ends = session.events.filter(event => event.event === END_EVENT);
  if (starts.length !== 1 || ends.length !== 1) {
    return { session, measured: false, reason: 'Required start/end mark is missing or ambiguous.' };
  }
  const start = starts[0];
  const end = ends[0];
  if (!Number.isFinite(start.relativeMs) || !Number.isFinite(end.relativeMs)
      || start.relativeMs < 0 || end.relativeMs <= start.relativeMs
      || end.relativeMs - start.relativeMs > MAX_INTERVAL_MS
      || !['observed', 'proxy'].includes(start.quality) || end.quality !== 'observed') {
    return { session, measured: false, reason: 'Start/end timing is unavailable or invalid.' };
  }
  return {
    session,
    measured: true,
    durationMs: end.relativeMs - start.relativeMs,
  };
}

const COMPARED = ['bundleVersion', 'baseTag', 'scriptTag', 'startupDestination', 'reloadHomeOnStartup'];
const readinessModes = session => session.events.filter(event => event.event === 'startup-readiness-mode').map(event => event.outcome);
const middle = values => values.slice().sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];

/**
 * What Faster startup saves: the middle of up to five recent launches with it on
 * and with it off, of the same version and with the same settings. Launches that
 * fell back to the careful way count for neither. Null without both kinds.
 */
export function fasterStartupSaving(inputs, reference) {
  const context = safeSession(reference)?.context;
  if (!context || COMPARED.some(key => context[key] === null)) return null;
  const on = []; const off = [];
  for (const input of inputs.slice(0, MAX_RETAINED_SESSIONS)) {
    const { measured, session, durationMs } = startupMeasurement(input);
    if (!measured || COMPARED.some(key => session.context[key] !== context[key])) continue;
    const modes = readinessModes(session);
    if (modes.length !== 1) continue;
    const group = modes[0] === 'faster' ? on : modes[0] === 'normal-disabled' ? off : null;
    if (group && group.length < 5) group.push(durationMs);
  }
  return on.length && off.length ? { on: on.length, off: off.length, savedMs: middle(off) - middle(on) } : null;
}

const HOW_TO_TIME = 'restart YTArk and look here again.';

/** Why there is no time to show, in words that say what to do. */
function withoutTime(session, status, recordingEnabled) {
  if (!session) {
    if (status === 'unavailable') return "This TV doesn't let YTArk save start times.";
    if (['corrupt', 'oversized', 'future-schema'].includes(status)) return "The saved start times can't be read. Clear diagnostic data, then try again.";
    return `No start timed yet. ${recordingEnabled ? 'Please' : 'Turn on Recording,'} ${HOW_TO_TIME}`;
  }
  if (session.capture !== 'launch') return `Recording was turned on after YTArk had started. To time a start, ${HOW_TO_TIME}`;
  const happened = name => session.events.some(event => event.event === name);
  if (happened('startup-readiness-timeout')) return "The last start didn't finish: part of YouTube's app never became ready.";
  if (happened('startup-readiness-interrupted') || session.status === 'interrupted') return `The last start was cut short. To time one, ${HOW_TO_TIME}`;
  if (happened('startup-navigation-failed')) return "The page set under Launch to couldn't be opened on the last start.";
  if (session.status === 'active' && !happened('startup-readiness-complete')) return 'YTArk is still starting. Look again in a moment.';
  return `The last start couldn't be timed. To try again, ${HOW_TO_TIME}`;
}

function fasterStartupLine(sessions, session) {
  const modes = readinessModes(session);
  if (modes[0] === 'normal-interrupted') return 'Faster startup skipped this start, because the one before was cut short.';
  if (modes.includes('normal-fallback')) return 'Faster startup was on, but this start was slow, so YTArk took the careful way.';
  const on = modes[0] === 'faster';
  if (!on && modes[0] !== 'normal-disabled') return 'Whether Faster startup was used is not known.';
  const saving = fasterStartupSaving(sessions, session);
  const state = `Faster startup was ${on ? 'on' : 'off'}.`;
  if (!saving) return `${state} To see what it saves, turn it ${on ? 'off' : 'on'} for one start and look here again.`;
  const saved = Math.round(saving.savedMs);
  const from = `(${saving.on} ${saving.on === 1 ? 'start' : 'starts'} with it, ${saving.off} without)`;
  if (saved < 1) return `${state} It made no difference so far ${from}.`;
  return `${state} It ${on ? 'saves' : 'would save'} about ${saved} ms ${from}.`;
}

/** What came before: the wait YTArk can't shorten, and whether its script had to be downloaded. */
function beforeLine(session) {
  const find = name => session.events.find(event => event.event === name && event.valueMs !== null);
  const before = find('startup-page-to-script');
  if (!before) return "This is YTArk's own part, not the whole app launch.";
  const script = { downloaded: " YTArk's script was downloaded this time.", 'saved-copy': " YTArk's script was already on the TV." }[find('startup-script-load')?.outcome] || '';
  return `Before that, YouTube's page loaded for ${(before.valueMs / 1000).toFixed(1)} s. Android's own launch time isn't included.${script}`;
}

/**
 * The startup summary: at most three short lines. The first is the answer, and
 * is also shown under the row in Diagnostics. The time is the one earlier
 * versions called "valid startup duration", so it can be compared with theirs.
 */
export function summarizeStartupSessions({ sessions = [], status = 'empty', recordingEnabled = false } = {}) {
  const clean = Array.isArray(sessions) ? sessions.slice(0, MAX_RETAINED_SESSIONS).map(safeSession).filter(Boolean) : [];
  const latest = clean[0] || null;
  const measurement = latest ? startupMeasurement(latest) : null;
  if (!measurement?.measured) return withoutTime(latest, status, recordingEnabled);
  return [`YTArk started in ${Math.round(measurement.durationMs)} ms.`,
    fasterStartupLine(clean, latest), beforeLine(latest)].join('\n');
}

export function measureStartupSample(session) {
  return startupMeasurement(session);
}
