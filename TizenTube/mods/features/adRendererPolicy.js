/**
 * Ad rows, banners and tiles in YouTube TV browse, search and up-next data.
 *
 * What counts as an ad here is what YouTube itself labels as one:
 *
 *   adSlotRenderer                          the Home banner ("masthead") and
 *                                           sponsored tiles
 *   tvMastheadRenderer                      the older full-width Home ad card
 *                                           (webosbrew/youtube-webos drops it)
 *   tileRenderer TILE_CONTENT_TYPE_VIDEO_AD a video ad dressed as a normal tile
 *   promoShelfRenderer, and shelves with    YouTube's own Premium upsell rows
 *   tvhtml5Metadata.hideLogo
 *   an ad badge or a "Sponsored" disclosure for a renderer not listed above
 *
 * The tile, promo and upsell markers and the "search the whole response"
 * approach follow shy1132/VacuumTube's ad blocker (MIT, rewritten 2026-12-14),
 * which runs against the same TV frontend.
 *
 * YTArk up to 4.7 looked for `adSlotRenderer` as a direct child of a few known
 * lists. An ad one level deeper (inside an item section, a rich item or the
 * page header) was never seen. The whole response is now searched, but only
 * when its text contains one of the markers, so an ad-free page costs a few
 * string searches and nothing else.
 *
 * Sign-in rows, feed nudges, "Continue as guest" and heroes that carry no ad
 * marker are not touched.
 */

const AD_RENDERERS = Object.freeze(['adSlotRenderer', 'tvMastheadRenderer', 'promoShelfRenderer']);
const AD_TILE_TYPE = 'TILE_CONTENT_TYPE_VIDEO_AD';
const AD_BADGE = /^(?:METADATA_)?BADGE_STYLE(?:_TYPE)?_AD(?:_|$)/;
const AD_LABEL = /^\s*Sponsored\s*(?:$|[\u2022\u00b7])/;

/** Any of these in the raw text means the parsed response is worth searching. */
const STRUCTURE_HINTS = [...AD_RENDERERS.map(name => `"${name}"`), AD_TILE_TYPE, '"hideLogo"'];
const DISCLOSURE_HINTS = ['BADGE_STYLE_TYPE_AD', 'BADGE_STYLE_AD', '"Sponsored'];

/** Lists whose entries are rows or tiles the viewer can land on. */
const FEED_LIST_OWNER = /(?:List|Grid|Section|Shelf|Carousel|ContinuationItems)\w*(?:Renderer|Continuation|Action|Command|ViewModel)$/;
const FEED_LIST_KEYS = new Set(['contents', 'items', 'continuationItems']);
/** Never hold a row or a banner; skipping them keeps the search short. */
const SKIPPED_KEYS = new Set(['responseContext', 'trackingParams', 'clickTrackingParams', 'streamingData', 'menu']);
/** A video may be *called* "Sponsored"; only labels outside these count. */
const TITLE_KEYS = new Set(['title', 'headline', 'description', 'accessibility', 'accessibilityData', 'menu',
  'onSelectCommand', 'onFocusCommand', 'onLongPressCommand', 'navigationEndpoint', 'command', 'trackingParams']);
/** Pages and tabs may legitimately end up empty; the rows inside them may not. */
const PAGE_LEVEL = /^(?:sectionListRenderer|tvSurfaceContentRenderer|tvBrowseRenderer|tabRenderer|tvSecondaryNav\w*|\w*ColumnWatchNextResults|\w+Continuation)$/;
const MAX_DEPTH = 40;

function isObject(value) {
  return !!value && typeof value === 'object';
}

/** One list entry or renderer holder that YouTube marks as an ad. */
export function isAdEntry(item) {
  if (!isObject(item) || Array.isArray(item)) return false;
  return AD_RENDERERS.some(name => !!item[name])
    || item.tileRenderer?.contentType === AD_TILE_TYPE
    || !!item.shelfRenderer?.tvhtml5Metadata?.hideLogo;
}

/** True when a badge or a visible label inside `node` discloses an ad. */
export function hasAdDisclosure(node, depth = 0) {
  if (typeof node === 'string') return AD_LABEL.test(node);
  if (!isObject(node) || depth > MAX_DEPTH) return false;
  if (Array.isArray(node)) return node.some(value => isObject(value) && hasAdDisclosure(value, depth + 1));
  for (const key of Object.keys(node)) {
    if (TITLE_KEYS.has(key)) continue;
    const value = node[key];
    if (typeof value === 'string') {
      if (key === 'style' ? AD_BADGE.test(value)
        : (key === 'simpleText' || key === 'text' || key === 'content' || key === 'label') && AD_LABEL.test(value)) return true;
    } else if (isObject(value) && hasAdDisclosure(value, depth + 1)) return true;
  }
  return false;
}

/** Remove only explicit ad entries, preserving sign-in and guest action rows. */
export function removeAdSlotRenderers(items) {
  return Array.isArray(items) ? items.filter(item => !isAdEntry(item)) : items;
}

const itemsOf = shelf => shelf?.content?.horizontalListRenderer?.items
  || shelf?.content?.gridRenderer?.items || shelf?.content?.verticalListRenderer?.items || null;

function createSweep(checkDisclosure) {
  let removed = 0;

  /** Keep the frontend's saved focus on the same tile when one before it goes. */
  function shiftSelection(owner, index) {
    for (const key of ['selectedIndex', 'initialSelectedIndex']) {
      if (owner && Number.isInteger(owner[key]) && owner[key] > index) owner[key] -= 1;
    }
  }

  function sweepArray(list, owner, feedList, depth) {
    // Backwards and in place: the caller and the frontend hold this array.
    for (let index = list.length - 1; index >= 0; index -= 1) {
      const entry = list[index];
      if (!isObject(entry)) continue;
      let drop = isAdEntry(entry);
      if (drop) removed += 1;
      else drop = sweep(entry, depth + 1);
      if (!drop && feedList && checkDisclosure) {
        const shelf = entry.shelfRenderer;
        const kept = itemsOf(shelf);
        if (kept && kept.length) {
          // Real videos remain: drop only a sponsored header, never the row.
          for (const key of ['headerRenderer', 'header']) {
            if (shelf[key] && hasAdDisclosure(shelf[key])) { delete shelf[key]; removed += 1; }
          }
        } else if (hasAdDisclosure(entry)) {
          drop = true;
          removed += 1;
        }
      }
      if (drop) {
        list.splice(index, 1);
        shiftSelection(owner, index);
      }
    }
  }

  /**
   * Returns true when `node` held nothing but ads and its own list entry should
   * go too (an empty shelf would leave a blank row the D-pad can land on).
   */
  function sweep(node, depth) {
    if (!isObject(node) || depth > MAX_DEPTH) return false;
    if (Array.isArray(node)) { sweepArray(node, null, false, depth); return false; }
    let hollow = false;
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (!isObject(value) || SKIPPED_KEYS.has(key)) continue;
      const isRenderer = !Array.isArray(value);
      if (isRenderer && isAdEntry(value)) {
        // A holder such as `header` or `content` whose whole value is an ad.
        delete node[key];
        removed += 1;
        if (key === 'content') hollow = true;
        continue;
      }
      if (isRenderer) {
        if (key === 'tvSurfaceContentRenderer' && checkDisclosure && value.header
            && !value.header.channelHeaderRenderer && hasAdDisclosure(value.header)) {
          delete value.header;
          removed += 1;
        }
        let emptied = false;
        for (const listKey of Object.keys(value)) {
          if (!FEED_LIST_KEYS.has(listKey) || !Array.isArray(value[listKey])) continue;
          const before = value[listKey].length;
          sweepArray(value[listKey], value, FEED_LIST_OWNER.test(key), depth + 1);
          if (before > 0 && value[listKey].length === 0) emptied = true;
        }
        const childHollow = sweepRest(value, depth + 1);
        if ((emptied || childHollow) && !PAGE_LEVEL.test(key)) hollow = true;
      } else {
        sweepArray(value, node, FEED_LIST_KEYS.has(key), depth + 1);
      }
    }
    return hollow;
  }

  /** Everything in a renderer except the lists handled above. */
  function sweepRest(renderer, depth) {
    const rest = {};
    let any = false;
    for (const key of Object.keys(renderer)) {
      if (FEED_LIST_KEYS.has(key) && Array.isArray(renderer[key])) continue;
      if (isObject(renderer[key])) { rest[key] = renderer[key]; any = true; }
    }
    if (!any) return false;
    const hollow = sweep(rest, depth);
    for (const key of Object.keys(renderer)) {
      if (isObject(renderer[key]) && !(FEED_LIST_KEYS.has(key) && Array.isArray(renderer[key])) && !(key in rest)) delete renderer[key];
    }
    return hollow;
  }

  return { sweep, sweepArray, get removed() { return removed; } };
}

const mentions = (text, hints) => hints.some(hint => text.indexOf(hint) !== -1);

/** Remove ads from a list of rows in place. Returns how many were removed. */
export function stripAdSlotsFromSections(sections) {
  if (!Array.isArray(sections)) return 0;
  const run = createSweep(true);
  run.sweepArray(sections, null, true, 0);
  return run.removed;
}

/**
 * Remove ads from a YouTube TV browse, search, continuation or up-next
 * response. Mutates `response`; returns the number of ad entries removed.
 *
 * @param {object} response parsed response
 * @param {string} [text]   its raw text; when given, a response that mentions
 *                          no ad marker is returned without being searched
 */
export function stripAdSlotsFromResponse(response, text) {
  if (!isObject(response) || Array.isArray(response)) return 0;
  if (!response.contents && !response.continuationContents
      && !response.onResponseReceivedActions && !response.onResponseReceivedEndpoints) return 0;
  let checkDisclosure = true;
  if (typeof text === 'string') {
    checkDisclosure = mentions(text, DISCLOSURE_HINTS);
    if (!checkDisclosure && !mentions(text, STRUCTURE_HINTS)) return 0;
  }
  const run = createSweep(checkDisclosure);
  for (const key of ['contents', 'continuationContents', 'onResponseReceivedActions', 'onResponseReceivedEndpoints']) {
    if (isObject(response[key])) run.sweep({ [key]: response[key] }, 0);
  }
  return run.removed;
}

/** Shorts player queue entries that are ads. */
export function isShortsAdEntry(entry) {
  const reel = entry?.command?.reelWatchEndpoint;
  return !!reel && (!!reel.adClientParams?.isAd || reel.videoType === 'REEL_VIDEO_TYPE_AD');
}
