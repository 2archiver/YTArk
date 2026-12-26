import { configChangeEmitter, configRead } from '../config.js';
import { createWhosWatchingReturn } from '../features/whosWatchingReturn.js';
import { askAfterSkippedLaunch, firstPageOfRun, keepPickerDue } from '../features/whosWatchingLaunch.js';
import { browserDiagnostics } from '../features/browserDiagnostics.js';

const GUEST_ACTION = 'startup-screen-account-selector-with-guest';
const SIGNED_OUT_ACTION = 'startup-screen-signed-out-welcome-back';
const ZERO_ACCOUNT_WHO_ACTION = 'whos_watching_fullscreen_zero_accounts';
const ACCOUNT_FLOW_MIGRATION_KEY = 'ytark-account-selector-unthrottled-v2';
const SUPPRESSION_STATE_KEY = 'ytark-automatic-profile-picker-state-v1';
const SUPPRESSED_LAST_FIRED = 253402300799999; // 9999-12-31 UTC; no timer or recurring rewrite.
const LEGACY_SCHEDULED_ACTIONS = [GUEST_ACTION, SIGNED_OUT_ACTION, ZERO_ACCOUNT_WHO_ACTION];
const RECURRING_ACTIONS_KEY = 'yt.leanback.default::recurring_actions';

function isRecord(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isSafeTimestamp(value) {
    return (typeof value === 'number' && Number.isFinite(value))
        || (typeof value === 'string' && value.length <= 32 && value.trim() !== '' && Number.isFinite(Number(value)));
}

function validSavedEntry(value) {
    return isRecord(value) && typeof value.hadLastFired === 'boolean'
        && (!value.hadLastFired || isSafeTimestamp(value.lastFired));
}

function validSuppressionState(value) {
    return isRecord(value) && value.schema === 1 && isRecord(value.actions);
}

/**
 * Restore only scheduler timestamps that older YTArk builds pushed into the
 * future. These are automatic account/profile prompts; account data and manual
 * sign-in/account-selector commands are never inspected or changed.
 */
export function restoreLegacyAccountActions(recurringActions, now = Date.now()) {
    const actions = recurringActions?.data?.data;
    if (!actions) return [];
    const restored = [];
    for (const name of LEGACY_SCHEDULED_ACTIONS) {
        const action = actions[name];
        if (action && Number.isFinite(Number(action.lastFired)) && Number(action.lastFired) > now) {
            action.lastFired = 0;
            restored.push(name);
        }
    }
    return restored;
}

/**
 * Pure, reversible policy for YouTube's three known automatic account screens.
 * `previous` records only their original lastFired values, never account data.
 */
export function applyAutomaticProfilePickerPolicy(recurringActions, enabled, previous = null) {
    const actions = recurringActions?.data?.data;
    if (!isRecord(actions)) return { changed: false, markerChanged: false, marker: previous };
    const hasPrevious = validSuppressionState(previous);
    const saved = {};
    let changed = false;
    let markerChanged = false;
    if (hasPrevious) {
        for (const name of LEGACY_SCHEDULED_ACTIONS) {
            if (validSavedEntry(previous.actions[name])) saved[name] = previous.actions[name];
            else if (Object.prototype.hasOwnProperty.call(previous.actions, name)) markerChanged = true;
        }
        if (Object.keys(previous.actions).some(name => !LEGACY_SCHEDULED_ACTIONS.includes(name))) markerChanged = true;
    }

    if (!enabled) {
        for (const name of LEGACY_SCHEDULED_ACTIONS) {
            const action = actions[name];
            if (!isRecord(action)) continue;
            const prior = saved[name];
            if (!validSavedEntry(prior)) {
                const hadLastFired = Object.prototype.hasOwnProperty.call(action, 'lastFired');
                if (hadLastFired && !isSafeTimestamp(action.lastFired)) continue;
                saved[name] = hadLastFired
                    ? { hadLastFired: true, lastFired: action.lastFired }
                    : { hadLastFired: false };
                markerChanged = true;
            }
            if (Number(action.lastFired) !== SUPPRESSED_LAST_FIRED) {
                action.lastFired = SUPPRESSED_LAST_FIRED;
                changed = true;
            }
        }
        const marker = Object.keys(saved).length ? { schema: 1, actions: saved } : null;
        return { changed, markerChanged, marker };
    }

    if (!hasPrevious) return { changed: false, markerChanged: false, marker: null };
    for (const name of LEGACY_SCHEDULED_ACTIONS) {
        const action = actions[name];
        const prior = saved[name];
        if (!isRecord(action) || !validSavedEntry(prior)
            || Number(action.lastFired) !== SUPPRESSED_LAST_FIRED) continue;
        if (prior.hadLastFired) action.lastFired = prior.lastFired;
        else delete action.lastFired;
        changed = true;
    }
    return { changed, markerChanged: true, marker: null };
}

/**
 * On means "show the automatic profile picker on every launch", as the old
 * permanentlyEnableWhoIsWatchingMenu control did before 3.9.0. YouTube TV
 * throttles these recurring actions by `lastFired`; marking them due (0)
 * lets the next start show the picker. Suppressed (Off) entries and actions
 * YouTube has not created are never touched, and no account data is read.
 */
export function markAutomaticProfilePickerDue(recurringActions) {
    const actions = recurringActions?.data?.data;
    if (!isRecord(actions)) return false;
    let changed = false;
    for (const name of LEGACY_SCHEDULED_ACTIONS) {
        const action = actions[name];
        if (!isRecord(action)) continue;
        if (!Object.prototype.hasOwnProperty.call(action, 'lastFired')) continue;
        if (Number(action.lastFired) === SUPPRESSED_LAST_FIRED) continue;
        if (!isSafeTimestamp(action.lastFired) || Number(action.lastFired) === 0) continue;
        action.lastFired = 0;
        changed = true;
    }
    return changed;
}

function browserStorage() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; }
    catch (_) { return null; }
}

function readJson(storage, key) {
    try {
        const raw = storage[key];
        return typeof raw === 'string' && raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
}

function migrateLegacyAccountActions(storage) {
    if (!storage || storage[ACCOUNT_FLOW_MIGRATION_KEY] === '1') return;
    try {
        const recurringActions = readJson(storage, RECURRING_ACTIONS_KEY);
        if (!recurringActions?.data?.data) return;
        restoreLegacyAccountActions(recurringActions);
        storage[RECURRING_ACTIONS_KEY] = JSON.stringify(recurringActions);
        storage[ACCOUNT_FLOW_MIGRATION_KEY] = '1';
    } catch (error) {
        console.warn('[YTArk] Could not restore YouTube TV account-action scheduling:', error);
    }
}

function syncAutomaticProfilePicker(enabled, storage = browserStorage()) {
    if (!storage) return;
    try {
        const recurringActions = readJson(storage, RECURRING_ACTIONS_KEY);
        if (!recurringActions?.data?.data) return;
        const prior = readJson(storage, SUPPRESSION_STATE_KEY);
        const result = applyAutomaticProfilePickerPolicy(recurringActions, enabled === true, prior);
        if (enabled === true && markAutomaticProfilePickerDue(recurringActions)) result.changed = true;
        if (!result.changed && !result.markerChanged) return;
        if (!enabled && result.markerChanged && result.marker) {
            // Save restoration metadata first. If the following scheduler write
            // fails, the next Off/On transition still has the original values.
            storage[SUPPRESSION_STATE_KEY] = JSON.stringify(result.marker);
        }
        if (result.changed) storage[RECURRING_ACTIONS_KEY] = JSON.stringify(recurringActions);
        if (enabled && result.markerChanged) {
            if (typeof storage.removeItem === 'function') storage.removeItem(SUPPRESSION_STATE_KEY);
            else delete storage[SUPPRESSION_STATE_KEY];
        }
    } catch (error) {
        console.warn('[YTArk] Could not update automatic profile-picker scheduling:', error);
    }
}

/** When YouTube last showed each prompt, as far as it says so. */
function promptStamps(storage) {
    const actions = storage ? readJson(storage, RECURRING_ACTIONS_KEY)?.data?.data : null;
    if (!isRecord(actions)) return [];
    return LEGACY_SCHEDULED_ACTIONS.map(name => actions[name]?.lastFired)
        .filter(value => isSafeTimestamp(value) && Number(value) !== SUPPRESSED_LAST_FIRED);
}

const storage = browserStorage();
// Read before anything below changes them.
const stampsAtLaunch = promptStamps(storage);
migrateLegacyAccountActions(storage);
configChangeEmitter.addEventListener('configChange', (event) => {
    if (event.detail?.key === 'showAutomaticProfilePicker') {
        syncAutomaticProfilePicker(event.detail.value === true, storage);
    }
});
syncAutomaticProfilePicker(configRead('showAutomaticProfilePicker') === true, storage);

// YouTube records lastFired = now when the picker shows (or is skipped) and may
// persist that after YTArk's startup write. Re-mark it due shortly after, and
// when the app is hidden or closed, so the next cold start still shows
// "Who's watching", however this run ends (features/whosWatchingLaunch.js).
function rearmForNextLaunch() {
    if (configRead('showAutomaticProfilePicker') === true) syncAutomaticProfilePicker(true, storage);
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', rearmForNextLaunch);
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') rearmForNextLaunch();
    });
}

// A return to an app that stayed open: ask again after a minute away, but never
// over a video. One instance per page, even if the script is evaluated twice.
if (typeof window !== 'undefined' && typeof document !== 'undefined'
    && typeof document.addEventListener === 'function' && !window.__ytarkWhosWatchingReturn) {
    window.__ytarkWhosWatchingReturn = createWhosWatchingReturn({
        documentObject: document,
        windowObject: window,
        enabled: () => configRead('showAutomaticProfilePicker') === true,
        prepare: rearmForNextLaunch,
        mark: outcome => browserDiagnostics.record('whos-watching-return', outcome, 'observed'),
    });
    window.__ytarkWhosWatchingReturn.start();
    keepPickerDue({ windowObject: window, rearm: rearmForNextLaunch });
    const first = firstPageOfRun(window);
    if (configRead('showAutomaticProfilePicker') === true) {
        askAfterSkippedLaunch({
            first,
            stamps: stampsAtLaunch,
            pageStart: typeof performance !== 'undefined' ? performance.timeOrigin : NaN,
            documentObject: document,
            windowObject: window,
            prepare: rearmForNextLaunch,
            mark: outcome => browserDiagnostics.record('whos-watching-launch', outcome, 'observed'),
        });
    }
}
