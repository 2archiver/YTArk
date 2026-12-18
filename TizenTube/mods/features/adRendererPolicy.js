/**
 * Ad rows and tiles in YouTube TV browse responses.
 *
 * YouTube TV delivers home screen ads (the banner at the top of Home and the
 * sponsored tiles inside shelves) as `adSlotRenderer` entries. The same
 * renderer is pruned by uBlock Origin's YouTube TV /browse filter
 * (uBlockOrigin/uAssets experimental.txt, PR #34640). That filter, and YTArk up
 * to 4.6.1, only covered the first page of Home: the section list and the items
 * of its shelves. The rows that load as you scroll (section list and shelf
 * continuations), tabbed and grid surfaces kept their ad slots, so Home could
 * show an ad on one visit and not the next.
 *
 * Only explicit `adSlotRenderer` entries are removed. Sign-in, feed nudge and
 * "Continue as guest" rows use other renderers and are preserved.
 */

const isAdSlot = item => !!(item && typeof item === 'object' && item.adSlotRenderer);

/** Remove only explicit ad-slot rows, preserving sign-in and guest action rows. */
export function removeAdSlotRenderers(items) {
  return Array.isArray(items) ? items.filter(item => !isAdSlot(item)) : items;
}

/**
 * Remove ad slots from a list of tiles in place, keeping the array identity
 * the caller (and the frontend) already holds. Returns how many were removed.
 */
function stripItemsInPlace(items) {
  if (!Array.isArray(items)) return 0;
  let removed = 0;
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (isAdSlot(items[index])) {
      items.splice(index, 1);
      removed += 1;
    }
  }
  return removed;
}

/**
 * Remove ad slots from a section list (rows of shelves) in place: ad rows
 * themselves, ad tiles inside each shelf, and shelves that held nothing but
 * ads (an empty shelf would leave a blank row the D-pad can land on).
 * Returns how many ad entries were removed.
 */
export function stripAdSlotsFromSections(sections) {
  if (!Array.isArray(sections)) return 0;
  let removed = 0;
  for (let index = sections.length - 1; index >= 0; index -= 1) {
    const section = sections[index];
    if (isAdSlot(section)) {
      sections.splice(index, 1);
      removed += 1;
      continue;
    }
    const list = section?.shelfRenderer?.content?.horizontalListRenderer?.items
      || section?.shelfRenderer?.content?.gridRenderer?.items;
    if (!Array.isArray(list) || list.length === 0) continue;
    const count = stripItemsInPlace(list);
    removed += count;
    if (count > 0 && list.length === 0) sections.splice(index, 1);
  }
  return removed;
}

function stripSurface(surface) {
  if (!surface || typeof surface !== 'object') return 0;
  return stripAdSlotsFromSections(surface.sectionListRenderer?.contents)
    + stripItemsInPlace(surface.gridRenderer?.items);
}

/**
 * Remove ad slots from every list a YouTube TV browse, continuation or
 * watch-next response can carry. Mutates `response` and returns the number of
 * ad entries removed.
 */
export function stripAdSlotsFromResponse(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return 0;
  let removed = 0;
  const browse = response.contents?.tvBrowseRenderer?.content;
  if (browse) {
    removed += stripSurface(browse.tvSurfaceContentRenderer?.content);
    const navSections = browse.tvSecondaryNavRenderer?.sections;
    if (Array.isArray(navSections)) {
      for (const navSection of navSections) {
        const tabs = navSection?.tvSecondaryNavSectionRenderer?.tabs;
        if (!Array.isArray(tabs)) continue;
        for (const tab of tabs) {
          removed += stripSurface(tab?.tabRenderer?.content?.tvSurfaceContentRenderer?.content);
        }
      }
    }
  }
  removed += stripAdSlotsFromSections(response.contents?.sectionListRenderer?.contents);
  removed += stripAdSlotsFromSections(
    response.contents?.singleColumnWatchNextResults?.pivot?.sectionListRenderer?.contents);
  const continuation = response.continuationContents;
  if (continuation && typeof continuation === 'object') {
    removed += stripAdSlotsFromSections(continuation.sectionListContinuation?.contents);
    removed += stripItemsInPlace(continuation.horizontalListContinuation?.items);
    removed += stripItemsInPlace(continuation.gridContinuation?.items);
  }
  return removed;
}
