// YTArk userscript configuration.
import { isSafeStartupDestination } from './features/startupDestination.js';
//
// Every YTArk preference lives in one JSON object stored under
// localStorage['ytaf-configuration']. The key name is inherited from TizenTube
// and is kept so that saved preferences survive every update. YTArk never
// reads or writes Google account, cookie or session storage from here.
//
// Schema history
//   (no marker)  YTArk <= 2.2.0: missing keys were merged from defaults.
//   2            YTArk 2.3.0: explicit `configSchemaVersion`. The appearance and
//                player-cleanup keys introduced in 2.3 receive install-type-aware
//                defaults exactly once (see migrateConfig) and explicit stored
//                choices win from then on.
//   3            YTArk 2.5.0: retired preferences are removed from the stored
//                object (see RETIRED_KEYS). Every retained preference keeps its
//                value, including the individual settings a removed preset had
//                already applied; only the removed keys and their bookkeeping
//                disappear. The values a retired key held are reported once
//                through getConfigMeta().retiredValues so a feature can finish
//                its own cleanup (the retired Cobalt user-agent override).
//   4            YTArk 2.8.0: adds opt-in playback recovery; it defaults off and
//                merges without changing stored preferences or YouTube session data.
//   5            Removes the legacy startup-animation keys (the original marker-5
//                release is documented in docs/SETTINGS-3.5-AUDIT.md).
//   6            Adds default-off browser diagnostic recording. Existing settings
//                are merged missing-key-only; explicit user choices are retained.
//   7            Adds a local cold/warm label for comparing future startup samples.
//   8            Retires user-supplied launch labels and advanced browser reports,
//                replaces three profile-selector controls with one automatic
//                prompt preference, and removes the guest sign-in reminder. Old
//                valid diagnostic samples remain readable; accounts are untouched.
//   9            Retires the two custom-colour overrides (navigation bar and
//                main-content colours). They were never applied to the player
//                or the video and only recoloured two chrome surfaces; the
//                stored values are discarded so the standard YouTube/YTArk
//                styling returns. Every other appearance setting is kept.
//                Also retires the negative "Disable enlarged thumbnails"
//                toggle in favour of one positive "Enable shrunken
//                thumbnails" layout control; the old toggle's effective
//                visual choice (thumbnails that do not enlarge on focus)
//                is migrated once into the new setting.
//   10           Retires "Disable channels on sidebar": it hid every guide
//                entry with a thumbnail instead of offering a working channel
//                control, and could not be undone from the TV UI once the
//                guide had reloaded. The stored value is discarded so the
//                normal guide returns; every other preference is kept.

//   11           Clears only ambiguous legacy hidden 'search' once. Reselect
//                Search/Shorts explicitly; other hidden IDs and order survive.
//   13           YTArk 5.0: Liquid Glass is one switch. The four tuning settings
//                (clarity, focus lens, player bar, blur) are discarded; whether
//                Liquid Glass itself is on or off is kept.
//   14           YTArk 5.1: the on-screen clock and its four settings are gone.
//                Faster startup becomes the normal start: it is switched on once
//                (a stored false was the old default, not a choice one can tell
//                apart), and switching it off again holds.

const CONFIG_KEY = 'ytaf-configuration';
export const CONFIG_SCHEMA_VERSION = 14;

/**
 * Preferences that no longer exist, with the schema that retired them.
 *
 *   userAgentProfile      the user-selectable Cobalt user-agent override
 *                         (removed with its settings rows; the platform's own
 *                         user agent is the only one YTArk uses)
 *   enableFixedUI         the vague "Fix UI" toggle (it only flipped YouTube's
 *                         own animation/quality switches and defaulted to off
 *                         on the Cobalt build)
 *   tvActivePreset        preset bookkeeping (Presets and Undo Preset removed)
 *   tvLastPresetSnapshot  the orphaned undo snapshot
 *   tvQuickQuality        duplicate of `preferredVideoQuality`, which is the
 *                         one authoritative quality preference
 *   videoPreferredCodec   legacy duplicate of `preferredVideoCodec`; its value
 *                         is copied to the key the player reads before it is
 *                         dropped (see migrateConfig)
 *   uiTheme               the OLED/youtube theme choice (the OLED theme was
 *                         removed in 3.0; the stored value is discarded, the
 *                         app keeps the normal YouTube/YTArk theming)
 *   enableWhoIsWatchingMenu / permanentlyEnableWhoIsWatchingMenu /
 *   enableWhosWatchingMenuOnAppExit
 *                         legacy selector controls, merged into the single
 *                         `showAutomaticProfilePicker` preference
 *   enableSigninReminder  removed sign-in reminder preference; explicit sign-in
 *                         flows remain owned by YouTube
 *   startupDiagnosticRunKind
 *                         removed user-supplied cold/warm launch label
 *   focusContainerColor / routeColor
 *                         the custom navigation-bar and main-content
 *                         colour overrides (the retired "Navigation
 *                         colours" and "Content colours" controls).
 *                         The stored values are discarded and the
 *                         standard YouTube/YTArk chrome styling returns.
 *   disableEnlargingThumbnails
 *                         the negative "Disable enlarged thumbnails"
 *                         toggle, replaced by the positive
 *                         "Enable shrunken thumbnails" layout control
 *                         (`enableShrinkingThumbnails`); its effective
 *                         visual choice is migrated once first
 *                         (see migrateConfig)
 *   liquidGlassClarity / liquidGlassMotion / liquidGlassPlayerDock /
 *   liquidGlassBlur       the 4.6 Liquid Glass tuning settings; `liquidGlass`
 *                         is the one switch left and keeps its value
 *   enableClock, isClock12HourFormat, clockShowSeconds,
 *   clockHideWhenVideoPlaying
 *                         the on-screen clock, removed in 5.1
 */
export const RETIRED_KEYS = Object.freeze([
  'userAgentProfile',
  'enableFixedUI',
  'tvActivePreset',
  'tvLastPresetSnapshot',
  'tvQuickQuality',
  'videoPreferredCodec',
  'uiTheme',
  'skipStartupAnimation',
  'enableSkipStartupAnimation',
  'enableWhoIsWatchingMenu',
  'permanentlyEnableWhoIsWatchingMenu',
  'enableWhosWatchingMenuOnAppExit',
  'enableSigninReminder',
  'startupDiagnosticRunKind',
  'focusContainerColor',
  'routeColor',
  'disableEnlargingThumbnails',
  'disableChannelsOnSidebar',
  'liquidGlassClarity',
  'liquidGlassMotion',
  'liquidGlassPlayerDock',
  'liquidGlassBlur',
  'enableClock',
  'isClock12HourFormat',
  'clockShowSeconds',
  'clockHideWhenVideoPlaying',
]);
/** Presence of YouTube TV's own storage means the app has run before. Only the
 * existence of the key is checked; its contents are never read. */
const LEANBACK_HISTORY_KEY = 'yt.leanback.default::recurring_actions';
/** `lastSeenVersion` value for an installation migrated from <= 2.2. */
export const LEGACY_VERSION_MARKER = 'legacy';

/** Defaults of a fresh installation; these are also the product defaults. */
export const FRESH_INSTALL_DEFAULTS = Object.freeze({
  hidePlayerWatermark: true,
  removePlayerScrim: true,
});

/** Values an installation upgraded from <= 2.2 keeps until the user opts in. */
export const UPGRADE_DEFAULTS = Object.freeze({
  hidePlayerWatermark: false,
  removePlayerScrim: false,
});

const defaultConfig = {
  // Client-side ad filtering defaults on for fresh installs; explicit stored
  // user choices are preserved by the missing-key-only merge below.
  enableAdBlock: true,
  enableSponsorBlock: true,
  // A local header-only visual; it never changes account or server entitlements.
  enablePremiumLogo: true,
  enableSponsorBlockToasts: true,
  sponsorBlockManualSkips: ['intro', 'outro', 'filler'],
  enableSponsorBlockSponsor: true,
  enableSponsorBlockIntro: true,
  enableSponsorBlockOutro: true,
  enableSponsorBlockInteraction: true,
  enableSponsorBlockSelfPromo: true,
  enableSponsorBlockPreview: true,
  enableSponsorBlockMusicOfftopic: true,
  enableSponsorBlockFiller: false,
  enableSponsorBlockHighlight: true,
  videoSpeed: 1,
  preferredVideoQuality: 'auto',
  enableDeArrow: true,
  enableDeArrowThumbnails: false,
  // Asks returnyoutubedislike.com about each opened video, so only on request.
  enableDislikeCount: false,
  enableHqThumbnails: false,
  enableChapters: true,
  enableLongPress: true,
  enableShorts: true,
  dontCheckUpdateUntil: 0,
  // Show only automatic account/profile selectors; YouTube manual account flows remain available.
  showAutomaticProfilePicker: false,
  enableShowUserLanguage: true,
  enableShowOtherLanguages: false,
  enablePreviousNextButtons: true,
  enableSuperThanksButton: false,
  enableAIAskButton: false,
  enableSpeedControlsButton: true,
  enablePatchingVideoPlayer: true,
  enableMPButton: true,
  enableSwapMPWithPIP: false,
  enablePreviews: true,
  enableHideWatchedVideos: false,
  hideWatchedVideosThreshold: 80,
  hideWatchedVideosPages: [],
  enableHideEndScreenCards: false,
  enableYouThereRenderer: true,
  lastAnnouncementCheck: 0,
  enableScreenDimming: false,
  dimmingTimeout: 60,
  dimmingOpacity: 0.5,
  enablePaidPromotionOverlay: true,
  speedSettingsIncrement: 0.25,
  // `preferredVideoCodec` is the one codec preference; the legacy
  // `videoPreferredCodec` key is copied into it and then retired (schema 3).
  preferredVideoCodec: 'any',
  // 4.4 uses new keys: the broken pre-3.0 uiTheme is never resurrected.
  oledBlack: false,
  liquidGlass: false,
  showQualityNotice: true,
  enableCaptionFallback: false,
  preferredAudioLanguage: 'en',
  fallbackCaptionLanguage: 'en',
  launchToOnStartup: null,
  reloadHomeOnStartup: true,
  disabledSidebarContents: [],
  sidebarContentsOrder: [],
  // The guide entry keeps YTArk Settings reachable when the sidebar is minimal.
  enableYtarkGuideEntry: true,
  enableUpdater: true,
  // Optional mod-readiness polling acceleration. Essential readiness, session
  // restoration and the engine/system splash are unchanged. Off by default.
  fasterStartup: true,
  // Browser-side startup/playback measurements. Default-off on fresh installs
  // and missing-key-only on upgrades; native updater diagnostics are separate.
  recordBrowserDiagnostics: false,
  // Automatic retries are an explicit opt-in because PlayerService.loadVideo is not a general recovery API.
  enablePlaybackRecovery: false,
  autoFrameRate: false,
  autoFrameRatePauseVideoFor: 0,
  sortSubscriptionsByAlphabet: false,
  enableShrinkingThumbnails: false,
  hideRelatedVideosPlayer: false,

  // YTArk 2.3: appearance and player cleanup (product defaults; installations
  // upgraded from <= 2.2 receive UPGRADE_DEFAULTS once instead).
  ...FRESH_INSTALL_DEFAULTS,
  // Native YouTube Settings page layout. Stable category/row identities only.
  ytSettingsLayout: { order: [], hidden: [], pinned: [], hiddenRows: [] },
  // Sections detected on the native YouTube Settings page (no account data).
  ytSettingsCatalog: null,
  // The caption style chosen in YouTube's own menu, or null (features/captionStyle.js).
  captionStyle: null,
  // "What's new" bookkeeping, stored by version only.
  lastSeenVersion: '',
  whatsNewVersion: '',
  whatsNewDismissedVersion: '',
  configSchemaVersion: CONFIG_SCHEMA_VERSION,
};

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cloneValue(value) {
  if (value === null || typeof value !== 'object') return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_) {
    return Array.isArray(value) ? value.slice() : { ...value };
  }
}

function uniqueStrings(list, limit = 100, maxLength = 200) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    if (typeof item !== 'string' || !item || item.length > maxLength || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}

export function sanitizeLayout(value) {
  const source = isPlainObject(value) ? value : {};
  return {
    order: uniqueStrings(source.order),
    hidden: uniqueStrings(source.hidden),
    pinned: uniqueStrings(source.pinned, 30),
    hiddenRows: uniqueStrings(source.hiddenRows),
  };
}

const SANITIZERS = {
  preferredAudioLanguage(value, fallback) {
    return typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(value) ? value : fallback;
  },
  fallbackCaptionLanguage(value, fallback) {
    return typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(value) ? value : fallback;
  },
  launchToOnStartup(value) {
    return value === null || isSafeStartupDestination(value) ? value : null;
  },
  ytSettingsLayout(value) {
    return sanitizeLayout(value);
  },
  ytSettingsCatalog(value) {
    return isPlainObject(value) && Array.isArray(value.categories) ? value : null;
  },
  captionStyle(value) {
    return isPlainObject(value) ? value : null;
  },
  sponsorBlockManualSkips(value, fallback) {
    return Array.isArray(value) ? uniqueStrings(value, 20, 40) : cloneValue(fallback);
  },
  hideWatchedVideosPages(value, fallback) {
    return Array.isArray(value) ? uniqueStrings(value, 20, 40) : cloneValue(fallback);
  },
  disabledSidebarContents(value, fallback) {
    return Array.isArray(value) ? uniqueStrings(value, 100, 200) : cloneValue(fallback);
  },
  sidebarContentsOrder(value, fallback) {
    if (!Array.isArray(value)) return cloneValue(fallback);
    return value.filter(item => (typeof item === 'string' && item.length > 0 && item.length <= 200)
      || (isPlainObject(item) && typeof item.browseId === 'string' && item.browseId.length > 0));
  },
};

/**
 * Normalize one stored value against its default. Wrong but unambiguous types
 * are coerced (for example "true" or "80"), anything else falls back to the
 * default so a malformed value cannot crash a feature.
 */
export function normalizeValue(key, value) {
  if (!Object.prototype.hasOwnProperty.call(defaultConfig, key)) return value;
  const fallback = defaultConfig[key];
  if (Object.prototype.hasOwnProperty.call(SANITIZERS, key)) return SANITIZERS[key](value, fallback);
  if (fallback === null) return value === undefined ? null : value;
  switch (typeof fallback) {
    case 'boolean':
      if (typeof value === 'boolean') return value;
      if (value === 'true') return true;
      if (value === 'false') return false;
      return fallback;
    case 'number': {
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
      return fallback;
    }
    case 'string':
      return typeof value === 'string' ? value : fallback;
    default:
      if (Array.isArray(fallback)) return Array.isArray(value) ? value : cloneValue(fallback);
      if (isPlainObject(fallback)) return isPlainObject(value) ? value : cloneValue(fallback);
      return value;
  }
}

/** Normalize every known key in place; returns the keys that were repaired. */
export function normalizeConfig(config) {
  const repaired = [];
  for (const key of Object.keys(defaultConfig)) {
    if (config[key] === undefined) continue;
    const normalized = normalizeValue(key, config[key]);
    if (JSON.stringify(normalized) !== JSON.stringify(config[key])) {
      config[key] = normalized;
      repaired.push(key);
    }
  }
  return repaired;
}

/**
 * Migrate a stored configuration object to the current schema. Pure: callers
 * decide whether and when to persist the result.
 *
 * @param {object|null} stored     Parsed stored object, or null when absent.
 * @param {{hasLeanbackHistory?: boolean}} env
 * @returns {{config: object, freshInstall: boolean, migratedFrom: number|null,
 *            repaired: string[], changed: boolean}}
 */
export function migrateConfig(stored, env = {}) {
  const config = isPlainObject(stored) ? { ...stored } : {};
  const hadStoredConfig = isPlainObject(stored) && Object.keys(stored).length > 0;
  const storedSchema = Number(config.configSchemaVersion);
  const schema = Number.isFinite(storedSchema) && storedSchema > 0 ? storedSchema : 0;
  let freshInstall = false;
  let migratedFrom = null;
  let changed = false;
  const retiredValues = {};

  if (schema < CONFIG_SCHEMA_VERSION) {
    const existingInstall = hadStoredConfig || env.hasLeanbackHistory === true;
    if (existingInstall) {
      // Keep the current appearance: new options start off until chosen.
      for (const key of Object.keys(UPGRADE_DEFAULTS)) {
        if (config[key] === undefined) config[key] = UPGRADE_DEFAULTS[key];
      }
      if (!config.lastSeenVersion) config.lastSeenVersion = LEGACY_VERSION_MARKER;
      migratedFrom = schema || 1;
    } else {
      freshInstall = true;
    }
    if (schema < 8 && !Object.prototype.hasOwnProperty.call(config, 'showAutomaticProfilePicker')) {
      // Preserve any affirmative legacy choice. This OR reduction is stable for
      // every old-boolean combination; false is the default only when all three
      // old controls were off or absent.
      config.showAutomaticProfilePicker = [
        config.enableWhoIsWatchingMenu,
        config.permanentlyEnableWhoIsWatchingMenu,
        config.enableWhosWatchingMenuOnAppExit,
      ].some(value => value === true || value === 'true');
    }
    if (config.preferredVideoCodec === undefined && typeof config.videoPreferredCodec === 'string'
        && config.videoPreferredCodec !== 'any') {
      config.preferredVideoCodec = config.videoPreferredCodec;
    }
    if (schema < 9
        && !Object.prototype.hasOwnProperty.call(config, 'enableShrinkingThumbnails')
        && Object.prototype.hasOwnProperty.call(config, 'disableEnlargingThumbnails')) {
      // Migrate the retired negative toggle's effective visual choice
      // once. "Disable enlarged thumbnails" on meant the user did not
      // want focus enlargement; the positive "Enable shrunken
      // thumbnails" now provides that same non-enlarging behaviour as
      // part of the smaller, consistently sized layout. An explicit
      // new-setting choice is never overridden, and an explicit old
      // false still maps to the standard layout.
      config.enableShrinkingThumbnails = config.disableEnlargingThumbnails === true;
    }
    if (schema < 14) config.fasterStartup = true;
    if (schema < 11 && Array.isArray(config.disabledSidebarContents)) {
      // Old non-browse entries all wrote 'search'; intent cannot be recovered.
      config.disabledSidebarContents = config.disabledSidebarContents.filter(id => id !== 'search');
    }
    // Retire removed preferences. Only these keys go; every retained
    // preference keeps the value the user (or an applied preset) left behind,
    // and account/session storage is never read or written here. The previous
    // values are reported once so a feature can complete its own cleanup.
    for (const key of RETIRED_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(config, key)) continue;
      retiredValues[key] = cloneValue(config[key]);
      delete config[key];
      changed = true;
    }
    config.configSchemaVersion = CONFIG_SCHEMA_VERSION;
    changed = true;
  }

  for (const key of Object.keys(defaultConfig)) {
    if (config[key] === undefined) config[key] = cloneValue(defaultConfig[key]);
  }
  const repaired = normalizeConfig(config);
  if (repaired.length) changed = true;
  return { config, freshInstall, migratedFrom, repaired, retiredValues, changed };
}

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------

function storage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch (_) {
    return null;
  }
}

function readStored() {
  const store = storage();
  if (!store) return { value: null, hasLeanbackHistory: false };
  let hasLeanbackHistory = false;
  try {
    const marker = store[LEANBACK_HISTORY_KEY];
    hasLeanbackHistory = marker !== undefined && marker !== null;
  } catch (_) {
    hasLeanbackHistory = false;
  }
  try {
    const stored = store[CONFIG_KEY];
    if (stored === undefined || stored === null || stored === 'undefined' || stored === 'null' || stored === '') {
      return { value: null, hasLeanbackHistory };
    }
    const parsed = JSON.parse(stored);
    if (!isPlainObject(parsed)) {
      console.warn('[YTArk] Saved settings were not an object; defaults are used for this session.');
      // A corrupt object still proves the app has run before.
      return { value: {}, hasLeanbackHistory: true };
    }
    return { value: parsed, hasLeanbackHistory };
  } catch (err) {
    console.warn('[YTArk] Saved settings could not be read; defaults are used for this session:', err);
    return { value: {}, hasLeanbackHistory: true };
  }
}

const loaded = readStored();
const migration = migrateConfig(loaded.value, { hasLeanbackHistory: loaded.hasLeanbackHistory });
const localConfig = migration.config;
const configMeta = Object.freeze({
  freshInstall: migration.freshInstall,
  migratedFrom: migration.migratedFrom,
  repaired: migration.repaired.slice(),
  /** Values of preferences this schema retired, reported exactly once. */
  retired: Object.keys(migration.retiredValues || {}),
  retiredValues: Object.freeze({ ...(migration.retiredValues || {}) }),
  schemaVersion: CONFIG_SCHEMA_VERSION,
});
if (migration.repaired.length) {
  console.warn('[YTArk] Repaired malformed saved settings:', migration.repaired.join(', '));
}

export const configChangeEmitter = {
  listeners: {},
  addEventListener(type, callback) {
    if (!this.listeners[type]) this.listeners[type] = [];
    if (this.listeners[type].includes(callback)) return;
    this.listeners[type].push(callback);
  },
  removeEventListener(type, callback) {
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter(cb => cb !== callback);
  },
  listenerCount(type) {
    return this.listeners[type] ? this.listeners[type].length : 0;
  },
  dispatchEvent(event) {
    const type = event.type;
    if (!this.listeners[type]) return;
    this.listeners[type].slice().forEach(cb => {
      try {
        cb.call(this, event);
      } catch (error) {
        console.warn('[YTArk] A settings listener failed:', error);
      }
    });
  }
};

function makeEvent(type, detail) {
  if (typeof CustomEvent === 'function') {
    try {
      return new CustomEvent(type, { detail });
    } catch (_) {
      /* fall through to a plain event object */
    }
  }
  return { type, detail };
}

let persistFailureReported = false;
let lastPersistOk = true;

function persist(reasonKey) {
  const store = storage();
  try {
    if (!store) throw new Error('localStorage is unavailable');
    store[CONFIG_KEY] = JSON.stringify(localConfig);
    lastPersistOk = true;
    return true;
  } catch (err) {
    lastPersistOk = false;
    console.warn('[YTArk] Settings could not be saved:', err);
    if (!persistFailureReported) {
      // One notification per session: the UI shows a single toast.
      persistFailureReported = true;
      configChangeEmitter.dispatchEvent(makeEvent('configPersistError', { key: reasonKey, error: String(err) }));
    }
    return false;
  }
}

// Persist the schema marker once so the migration never runs twice. A fresh
// installation must persist too: on the next launch YouTube's own storage
// exists, and without the marker it would be mistaken for an upgrade.
if (migration.changed) {
  persist('configSchemaVersion');
}

export function configRead(key) {
  if (localConfig[key] === undefined) {
    if (!Object.prototype.hasOwnProperty.call(defaultConfig, key)) {
      console.warn('[YTArk] Unknown setting requested:', key);
      return undefined;
    }
    localConfig[key] = cloneValue(defaultConfig[key]);
  }
  return localConfig[key];
}

export function configDefault(key) {
  return cloneValue(defaultConfig[key]);
}

export function configKeys() {
  return Object.keys(defaultConfig);
}

export function configWrite(key, value) {
  value = normalizeValue(key, value);
  localConfig[key] = value;
  persist(key);
  configChangeEmitter.dispatchEvent(makeEvent('configChange', { key, value }));
}

/** Write several keys with one storage write, then notify for each key. */
export function configWriteMany(values) {
  if (!isPlainObject(values)) return;
  const keys = Object.keys(values);
  if (!keys.length) return;
  for (const key of keys) localConfig[key] = values[key];
  persist(keys[0]);
  for (const key of keys) {
    configChangeEmitter.dispatchEvent(makeEvent('configChange', { key, value: values[key] }));
  }
}

/** Restore the given keys to their defaults (never touches other data). */
export function resetConfigKeys(keys) {
  const values = {};
  for (const key of keys || []) {
    if (Object.prototype.hasOwnProperty.call(defaultConfig, key)) values[key] = cloneValue(defaultConfig[key]);
  }
  configWriteMany(values);
  return Object.keys(values);
}

export function getConfigMeta() {
  return configMeta;
}

export function lastPersistSucceeded() {
  return lastPersistOk;
}
