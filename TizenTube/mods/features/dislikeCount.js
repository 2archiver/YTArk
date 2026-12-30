/**
 * The dislike count YouTube no longer shows (opt-in, off by default).
 *
 * The number is an estimate by Return YouTube Dislike (returnyoutubedislike.com).
 * Asking for it tells that service which video was opened, so nothing is sent
 * while the switch is off. Which fields of the page show it comes from
 * VacuumTube (return-youtube-dislike.js, MIT); the code is YTArk's.
 *
 * The question goes out together with YouTube's own request for the page, and
 * never holds it up: an answer that comes later is written into the same data,
 * which the player's buttons and the description read when they are drawn.
 */
import { configRead } from '../config.js';
import { tx } from '../translations/text.js';

export const VOTES_API = 'https://returnyoutubedislikeapi.com/votes?videoId=';
const WATCH_REQUEST = /\/youtubei\/v1\/next(?=[/?#]|$)/;
const VIDEO_ID = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/;
const DESCRIPTION = 'video-description-ep-identifier';
const MARK = 'ytarkDislikes';

export function formatCount(count, locale) {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(count);
}

/** Write `text` into the like button and the description facts of a watch page. */
export function writeCount(page, text, label) {
  const plain = value => {
    const { runs, ...rest } = value && typeof value === 'object' ? value : {};
    return { ...rest, simpleText: text };
  };
  for (const action of page?.transportControls?.transportControlsRenderer?.engagementActions || []) {
    const like = action?.button?.likeButtonRenderer;
    if (!like) continue;
    like.dislikeCountText = plain(like.dislikeCountText);
    like.dislikeCountWithUndislikeText = plain(like.dislikeCountWithUndislikeText);
  }
  for (const panel of page?.engagementPanels || []) {
    const description = panel?.engagementPanelSectionListRenderer;
    if (description?.panelIdentifier !== DESCRIPTION) continue;
    for (const item of description.content?.structuredDescriptionContentRenderer?.items || []) {
      const facts = item?.videoDescriptionHeaderRenderer?.factoid;
      if (!Array.isArray(facts) || facts.some(fact => fact?.[MARK])) continue;
      facts.push({ [MARK]: true, factoidRenderer: { value: { simpleText: text }, label: { simpleText: label } } });
    }
  }
}

export function createDislikeCount({
  isEnabled, label = () => 'Dislikes', locale = () => undefined,
  fetchImpl = (...args) => fetch(...args), timeoutMs = 6000, maxVideos = 40,
}) {
  const answers = new Map(); // video ID -> number, or the promise of one

  async function ask(videoId) {
    const response = await fetchImpl(VOTES_API + videoId, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(timeoutMs),
    });
    const count = response.ok ? (await response.json())?.dislikes : null;
    return Number.isFinite(count) && count >= 0 ? Math.round(count) : null;
  }

  function lookup(videoId) {
    if (answers.has(videoId)) return answers.get(videoId);
    const pending = ask(videoId).catch(() => null).then((count) => {
      if (count === null) answers.delete(videoId); // asked again when the video is opened again
      else answers.set(videoId, count);
      return count;
    });
    answers.set(videoId, pending);
    if (answers.size > maxVideos) answers.delete(answers.keys().next().value);
    return pending;
  }

  return {
    /** YouTube asks for a watch page: ask for the count at the same moment. */
    onRequest(url, body) {
      if (!isEnabled() || typeof body !== 'string' || !WATCH_REQUEST.test(String(url || ''))) return;
      const videoId = VIDEO_ID.exec(body)?.[1];
      if (videoId) lookup(videoId);
    },
    /** The watch page arrived. */
    onPage(page) {
      const videoId = page?.currentVideoEndpoint?.watchEndpoint?.videoId;
      if (!videoId || !isEnabled()) return;
      const write = (count) => {
        if (count !== null && isEnabled()) writeCount(page, formatCount(count, locale()), label());
      };
      const answer = lookup(videoId);
      if (typeof answer === 'number') write(answer);
      else return answer.then(write).catch(() => {});
    },
  };
}

/** Watch (never change) the page's own requests, whichever way it sends them. */
export function observeRequests(target, onRequest) {
  const seen = (url, body) => { try { onRequest(url, body); } catch (_) { /* never the page's problem */ } };
  if (target.__ytarkRequestsObserved) return;
  target.__ytarkRequestsObserved = true;
  const xhr = target.XMLHttpRequest?.prototype;
  if (xhr) {
    const { open, send } = xhr;
    const urls = new WeakMap();
    xhr.open = function (method, url) { urls.set(this, url); return open.apply(this, arguments); };
    xhr.send = function (body) { seen(urls.get(this), body); return send.apply(this, arguments); };
  }
  const originalFetch = target.fetch;
  if (typeof originalFetch === 'function') {
    target.fetch = function (input, init) {
      seen(typeof input === 'string' ? input : input?.url, init?.body);
      return originalFetch.apply(this, arguments);
    };
  }
}

export const dislikeCount = createDislikeCount({
  isEnabled: () => configRead('enableDislikeCount') === true,
  label: () => tx('ytark.privacy.dislikes', 'Dislikes'),
  locale: () => document.documentElement.lang || undefined,
});

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  observeRequests(window, dislikeCount.onRequest);
}
