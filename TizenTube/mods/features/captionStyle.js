/**
 * Keeps the caption style (size, colours, background, font) the viewer chose.
 *
 * YouTube TV stores it for 30 days and on some launches not at all, so captions
 * fall back to the default look. YTArk keeps its own copy on the TV and hands it
 * back to the player once. The idea and the player calls come from TizenTube's
 * caption style persistence (reisxd/TizenTube #608, GPL-3.0); the code is
 * YTArk's. Whether captions are on or off stays YouTube's decision.
 */
import { configRead, configWrite } from '../config.js';
import { watchMediaTree } from '../utils/mediaWatch.js';

const KEY = 'captionStyle';
const PLAYER = '.html5-video-player';

const isStyle = value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0;
const copy = value => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createCaptionStyle({ read = () => configRead(KEY), write = value => configWrite(KEY, value) } = {}) {
  let player = null;
  let settled = false; // the saved style was handed over, or there was none

  function current() {
    try {
      const style = player?.getSubtitlesUserSettings?.();
      return isStyle(style) ? style : null;
    } catch (_) { return null; } // the captions module is not loaded yet
  }

  /** The player answers only once a video with captions has loaded. */
  function restore() {
    if (settled || !player) return;
    const saved = read();
    if (!isStyle(saved)) { settled = true; return; }
    const style = current();
    if (!style) return;
    settled = true;
    if (same(style, saved)) return;
    try { player.updateSubtitlesUserSettings(copy(saved), true); }
    catch (error) { console.warn('[YTArk] The saved caption style could not be applied:', error); }
  }

  function changed() {
    // Before the saved style is back, a change is the player loading its own defaults.
    if (!settled) { restore(); return; }
    const style = current();
    if (style && !same(style, read())) write(copy(style));
  }

  const events = [['captionssettingschanged', changed], ['onCaptionsTrackListChanged', restore],
    ['onApiChange', restore], ['onStateChange', restore]];

  function attach(next) {
    if (!next || next === player) return;
    if (player) for (const [name, listener] of events) { try { player.removeEventListener(name, listener); } catch (_) { /* gone */ } }
    player = next;
    settled = false;
    for (const [name, listener] of events) { try { player.addEventListener(name, listener); } catch (_) { /* not offered */ } }
    restore();
  }

  return { attach };
}

if (typeof document !== 'undefined') {
  const captionStyle = createCaptionStyle();
  const look = () => captionStyle.attach(document.querySelector(PLAYER));
  look();
  if (document.body) watchMediaTree(document, look);
  else document.addEventListener('DOMContentLoaded', () => { look(); watchMediaTree(document, look); }, { once: true });
}
