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

function actualReadinessMode(session) {
  const modes = session.events.filter(event => event.event === 'startup-readiness-mode');
  if (!modes.length) return 'not recorded';
  const initial = modes[0].outcome;
  const fallback = modes.slice(1).some(event => event.outcome === 'normal-fallback');
  if (initial === 'faster') return fallback ? 'Faster cadence, then normal fallback' : 'Faster cadence';
  if (initial === 'normal-disabled') return 'Normal cadence (Faster startup off)';
  if (initial === 'normal-interrupted') return 'Normal cadence (previous Faster launch interrupted)';
  if (initial === 'normal-storage-unavailable') return 'Normal cadence (startup storage unavailable)';
  if (initial === 'normal-fallback') return 'Normal cadence after Faster startup fallback';
  return 'unavailable';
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
    mode: actualReadinessMode(session),
    preference: session.context.fasterStartup,
  };
}

function completionResult(session) {
  if (!session) return 'No sample is saved.';
  if (session.truncated === true || session.status === 'truncated') return 'Stopped at the event limit.';
  const readiness = [...session.events].reverse().find(event => [
    'startup-readiness-complete', 'startup-readiness-timeout', 'startup-readiness-interrupted',
  ].includes(event.event));
  if (readiness?.event === 'startup-readiness-complete') return 'Startup readiness completed.';
  if (readiness?.event === 'startup-readiness-timeout') return 'Startup readiness timed out.';
  if (readiness?.event === 'startup-readiness-interrupted') return 'Startup readiness was interrupted.';
  const navigation = [...session.events].reverse().find(event => [
    'startup-navigation-cancelled', 'startup-navigation-failed', 'startup-navigation-dispatched',
    'startup-navigation-skipped',
  ].includes(event.event));
  if (navigation?.event === 'startup-navigation-skipped') return 'Startup navigation was skipped because Home was already open.';
  if (navigation?.event === 'startup-navigation-cancelled') return 'Startup navigation was cancelled by input.';
  if (navigation?.event === 'startup-navigation-failed') return 'Startup navigation failed.';
  if (navigation?.event === 'startup-navigation-dispatched') return 'Startup navigation was dispatched.';
  if (session.status === 'active') return 'Sample is still recording.';
  if (session.status === 'complete') return 'Sample completed; readiness result was not recorded.';
  if (session.status === 'interrupted') return 'Sample was interrupted.';
  if (session.status === 'replaced') return 'Sample was replaced by a later capture.';
  return `Sample result: ${String(session.status)}.`;
}

function sampleLabel(session) {
  if (!session) return 'No sample';
  return `${session.capture === 'launch' ? 'Launch' : 'Partial'} · ${String(session.status)}`;
}

function preferenceText(value) {
  return value === true ? 'On' : value === false ? 'Off' : 'Unavailable';
}

function storageMessage(status) {
  if (status === 'unavailable') return 'Local browser diagnostic storage is unavailable.';
  if (status === 'corrupt' || status === 'oversized' || status === 'future-schema') {
    return 'Saved samples are unreadable, oversized, or use an unsupported schema; no timing is shown.';
  }
  return 'No browser startup sample is available yet.';
}

/** Readiness includes resolver and startup navigation; controls mounting alone
 * can finish earlier. Neither interval is Android launch or first video frame. */
export function measureInteractiveStartup(input) {
  const measurement = startupMeasurement(input);
  if (!measurement.measured) return measurement;
  const events = measurement.session.events;
  const start = events.find(event => event.event === START_EVENT);
  const end = events.find(event => event.event === 'startup-readiness-complete');
  if (!end || end.quality !== 'observed' || !Number.isFinite(end.relativeMs)
      || end.relativeMs < start.relativeMs || end.relativeMs - start.relativeMs > MAX_INTERVAL_MS) {
    return { measured: false, reason: 'Interactive readiness timing is unavailable.' };
  }
  return { ...measurement, durationMs: end.relativeMs - start.relativeMs };
}
function percentile(values, fraction) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}
export function startupComparison(inputs, reference) {
  const context = safeSession(reference)?.context;
  const keys = ['bundleVersion', 'baseTag', 'scriptTag', 'startupDestination', 'reloadHomeOnStartup'];
  if (!context || keys.some(key => context[key] === null)) return 'Local comparison: waiting for matched launch samples.';
  const groups = { normal: [], faster: [] };
  for (const input of inputs.slice(0, MAX_RETAINED_SESSIONS)) {
    const measured = measureInteractiveStartup(input);
    if (!measured.measured || keys.some(key => measured.session.context[key] !== context[key])) continue;
    const modes = measured.session.events.filter(event => event.event === 'startup-readiness-mode');
    // Fallback, interrupted and partial runs must never count as successful Faster launches.
    if (modes.length !== 1) continue;
    const group = modes[0].outcome === 'faster' && measured.preference === true ? 'faster'
      : modes[0].outcome === 'normal-disabled' && measured.preference === false ? 'normal' : null;
    if (group && groups[group].length < 5) groups[group].push(measured.durationMs);
  }
  if (groups.normal.length < 3 || groups.faster.length < 3) {
    return `Local comparison: ${groups.normal.length} normal / ${groups.faster.length} Faster matched launches; record at least 3 of each.`;
  }
  return ['Local comparison (same build and startup destination; recent launches):',
    ...['normal', 'faster'].map(group => `${group === 'normal' ? 'Normal' : 'Faster'}: n=${groups[group].length}, median ${percentile(groups[group], 0.5).toFixed(1)} ms, p95 ${percentile(groups[group], 0.95).toFixed(1)} ms.`),
    'Browser readiness only; app caching and network conditions can affect these observations.',
  ].join('\n');
}

/** Compact, bounded native-overlay summary; no user labels or cross-sample arithmetic. */
export function summarizeStartupSessions({
  sessions = [], status = 'empty', recordingEnabled = false, activeRecording = false,
} = {}) {
  const cleanSessions = Array.isArray(sessions)
    ? sessions.slice(0, MAX_RETAINED_SESSIONS).map(safeSession).filter(Boolean) : [];
  const latest = cleanSessions[0] || null;
  const latestMeasurement = latest ? startupMeasurement(latest) : null;
  const mode = latest ? actualReadinessMode(latest) : 'not recorded';
  const preference = latest ? latest.context.fasterStartup : null;
  const lines = [
    'Startup summary · local browser scope',
    `Recording: ${recordingEnabled ? 'On' : 'Off'}${recordingEnabled ? (activeRecording ? ' · sample active' : ' · no active sample') : ''}.`,
    `Latest sample: ${sampleLabel(latest)}.`,
    `Latest result: ${completionResult(latest)}`,
    latestMeasurement?.measured
      ? `Valid startup duration for latest sample: ${latestMeasurement.durationMs.toFixed(1)} ms (monotonic browser clock).`
      : `Valid startup duration for latest sample: unavailable${latestMeasurement ? ` (${latestMeasurement.reason})` : ''}.`,
    `Faster startup preference: ${preferenceText(preference)}. Actual readiness mode: ${mode}.`,
    'Scope: userscript evaluation → YTArk controls ready (not Android app start); local only, nothing is sent automatically.',
  ];
  if (!latest) lines.splice(2, 0, storageMessage(status));
  const interactive = latest ? measureInteractiveStartup(latest) : null;
  lines.push(interactive?.measured
    ? `Interactive readiness: ${interactive.durationMs.toFixed(1)} ms (includes resolver and startup navigation).`
    : 'Interactive readiness: unavailable.');
  if (latest) {
    const before = latest.events.find(event => event.event === 'startup-page-to-script' && event.valueMs !== null);
    const script = latest.events.find(event => event.event === 'startup-script-load' && event.valueMs !== null);
    if (before) {
      const source = { downloaded: ', downloaded', 'saved-copy': ", from the TV's saved copy" }[script?.outcome] || '';
      lines.push(`Before YTArk could run: ${before.valueMs.toFixed(1)} ms of YouTube's page loading${script
        ? `, including ${script.valueMs.toFixed(1)} ms for YTArk's script${source}` : ''}.`);
    }
    const count = name => {
      const event = latest.events.find(item => item.event === name);
      return event && /^\d{1,3}$/.test(event.outcome) ? event.outcome : 'unavailable';
    };
    lines.push(`Startup checks: ${count('startup-poll-count')} wake-ups; ${count('startup-probe-count')} resolver probes.`);
  }
  lines.push(startupComparison(cleanSessions, latest));
  return lines.slice(0, 15).join('\n');
}

export function measureStartupSample(session) {
  return startupMeasurement(session);
}
