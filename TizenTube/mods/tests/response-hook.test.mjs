// The JSON.parse response hook as a whole (features/adblock.js), driven the way
// YouTube TV drives it: raw text in, parsed response out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupEnvironment } from './helpers/ytlr-harness.mjs';

const { windowStub } = setupEnvironment();
const nativeStringify = JSON.stringify;
windowStub.JSON = { parse: JSON.parse, stringify: JSON.stringify };
windowStub.location = { hash: '#/' };
globalThis.location = windowStub.location;
const { configWrite } = await import('../config.js');
await import('../features/adblock.js');
const { homeFeedsFiltered } = await import('../features/homeFeedGuard.js');

const tile = (id, extra = {}) => ({ tileRenderer: {
  style: 'TILE_STYLE_YTLR_DEFAULT', contentId: id, onSelectCommand: { watchEndpoint: { videoId: id } },
  header: { tileHeaderRenderer: { thumbnail: { thumbnails: [{ url: `https://i.ytimg.com/vi/${id}/hq.jpg` }] } } },
  metadata: { tileMetadataRenderer: { title: { simpleText: id }, lines: [{ lineRenderer: { items: [{ lineItemRenderer: { text: { simpleText: 'Channel' } } }] } }] } },
  ...extra,
} });
const watched = (id, percent) => tile(id, { header: { tileHeaderRenderer: { thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/x.jpg' }] },
  thumbnailOverlays: [{ thumbnailOverlayResumePlaybackRenderer: { percentDurationWatched: percent } }] } } });
const row = (items, extra = {}) => ({ shelfRenderer: { content: { horizontalListRenderer: { items } }, ...extra } });
const home = rows => ({ contents: { tvBrowseRenderer: { content: { tvSurfaceContentRenderer: { content: { sectionListRenderer: { contents: rows } } } } } } });
const receive = response => JSON.parse(nativeStringify(response)).contents.tvBrowseRenderer.content.tvSurfaceContentRenderer.content.sectionListRenderer.contents;
const ids = shelf => shelf.shelfRenderer.content.horizontalListRenderer.items.map(item => item.tileRenderer.contentId);

test('Home comes out without its banner, is recorded as filtered, and keeps its other features', () => {
  const before = homeFeedsFiltered();
  const rows = receive(home([
    { itemSectionRenderer: { contents: [{ adSlotRenderer: { slot: 1 } }] } },
    row([tile('a'), tile('b')]),
  ]));
  assert.equal(rows.length, 1);
  assert.deepEqual(ids(rows[0]), ['a', 'b']);
  const first = rows[0].shelfRenderer.content.horizontalListRenderer.items[0].tileRenderer;
  assert.ok(first.onLongPressCommand.showMenuCommand, 'long press still added');
  assert.ok(first.onFocusCommand.startInlinePlaybackCommand, 'preview still added');
  assert.equal(homeFeedsFiltered(), before + 1);
});

test('with ad blocking off the banner stays, and Home still counts as seen', () => {
  configWrite('enableAdBlock', false);
  const before = homeFeedsFiltered();
  assert.equal(receive(home([{ adSlotRenderer: {} }, row([tile('a')])])).length, 2);
  assert.equal(homeFeedsFiltered(), before + 1);
  configWrite('enableAdBlock', true);
});

test('Shorts off hides the grid shelf as well as the row shelf', () => {
  const rows = () => receive(home([
    row([tile('s')], { tvhtml5ShelfRendererType: 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS' }),
    { shelfRenderer: { tvhtml5ShelfRendererType: 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS_GRID', content: { gridRenderer: { items: [tile('g')] } } } },
    row([tile('a')]),
  ]));
  assert.equal(rows().length, 3);
  configWrite('enableShorts', false);
  assert.deepEqual(rows().map(ids), [['a']]);
  configWrite('enableShorts', true);
});

test('watched videos are hidden only while the feature is switched on', () => {
  const rows = () => ids(receive(home([row([watched('seen', 95), watched('started', 10), tile('new')])]))[0]);
  configWrite('hideWatchedVideosPages', ['home']);
  configWrite('hideWatchedVideosThreshold', 80);
  assert.deepEqual(rows(), ['seen', 'started', 'new'], 'pages left over from before must not hide anything');
  configWrite('enableHideWatchedVideos', true);
  assert.deepEqual(rows(), ['started', 'new']);
  configWrite('enableHideWatchedVideos', false);
});

test('a tile without a select command or a tab without content does not stop the rest of the page', () => {
  const bare = tile('bare'); delete bare.tileRenderer.onSelectCommand;
  const [shelf] = receive(home([row([bare, tile('after')])]));
  assert.ok(shelf.shelfRenderer.content.horizontalListRenderer.items[1].tileRenderer.onFocusCommand, 'the next tile is still set up');
  configWrite('sortSubscriptionsByAlphabet', true);
  const parsed = JSON.parse(nativeStringify({ contents: { tvBrowseRenderer: { content: { tvSecondaryNavRenderer: { sections: [
    { tvSecondaryNavSectionRenderer: { tabs: [{ expandableTabRenderer: {} }, { tabRenderer: { title: 'B', content: { tvSurfaceContentRenderer: { content: { sectionListRenderer: { contents: [row([tile('t')])] } } } } } }] } }] } } } } }));
  const tab = parsed.contents.tvBrowseRenderer.content.tvSecondaryNavRenderer.sections[0].tvSecondaryNavSectionRenderer.tabs.find(item => item.tabRenderer);
  assert.ok(tab.tabRenderer.content.tvSurfaceContentRenderer.content.sectionListRenderer.contents[0].shelfRenderer.content.horizontalListRenderer.items[0].tileRenderer.onLongPressCommand);
  configWrite('sortSubscriptionsByAlphabet', false);
});

const watchedLockup = (id, percent) => ({ lockupViewModel: { contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', contentId: id,
  contentImage: { thumbnailViewModel: { image: { sources: [{ url: 'https://i.ytimg.com/x.jpg' }] },
    overlays: [{ thumbnailBottomOverlayViewModel: { progressBar: { thumbnailOverlayProgressBarViewModel: { startPercent: percent } } } }] } } } });
const nameOf = item => item.tileRenderer?.contentId || item.lockupViewModel?.contentId;
const gridPage = items => ({ contents: { tvBrowseRenderer: { content: { tvSurfaceContentRenderer: { content: { gridRenderer: { items } } } } } } });
const gridNames = items => JSON.parse(nativeStringify(gridPage(items)))
  .contents.tvBrowseRenderer.content.tvSurfaceContentRenderer.content.gridRenderer.items.map(nameOf);

test('watched videos are hidden in both kinds of tile, in grids and in rows that load later', () => {
  configWrite('hideWatchedVideosPages', ['home']);
  configWrite('hideWatchedVideosThreshold', 80);
  configWrite('enableHideWatchedVideos', true);
  const mixed = () => [watched('seen', 95), watchedLockup('seen too', 90), watchedLockup('started', 20), tile('new')];
  assert.deepEqual(receive(home([row(mixed())]))[0].shelfRenderer.content.horizontalListRenderer.items.map(nameOf), ['started', 'new']);
  assert.deepEqual(gridNames(mixed()), ['started', 'new']);
  assert.deepEqual(JSON.parse(nativeStringify({ continuationContents: { gridContinuation: { items: mixed() } } }))
    .continuationContents.gridContinuation.items.map(nameOf), ['started', 'new']);
  assert.deepEqual(gridNames([watched('a', 95), watched('b', 99)]), ['a', 'b'], 'a page is never emptied: it could not load any further');
  configWrite('enableHideWatchedVideos', false);
  assert.equal(gridNames(mixed()).length, 4);
});

test('a row with everything hidden goes away, unless more can load into it', () => {
  configWrite('enableHideWatchedVideos', true);
  const seen = (id, extra) => ({ shelfRenderer: { content: { horizontalListRenderer: { items: [watched(id, 95)], ...extra } } } });
  const rows = receive(home([seen('a'), row([tile('b')]), seen('c', { continuations: [{ nextContinuationData: {} }] }), row([])]));
  assert.deepEqual(rows.map(ids), [['b'], [], []], 'the row that can load more and the one that came empty stay');
  configWrite('enableHideWatchedVideos', false);
});

test('Shorts off covers grids too', () => {
  const short = tile('short'); short.tileRenderer.onSelectCommand = { reelWatchEndpoint: { videoId: 'short' } };
  assert.deepEqual(gridNames([short, tile('a')]), ['short', 'a']);
  configWrite('enableShorts', false);
  assert.deepEqual(gridNames([short, tile('a')]), ['a']);
  configWrite('enableShorts', true);
});

test('one step that fails does not take the others with it, and is reported once', () => {
  const warnings = []; const { warn } = console; console.warn = (...args) => warnings.push(args[0]);
  try {
    // The up-next list is not a list: that step throws. The channel button comes after it.
    const response = () => JSON.parse(nativeStringify({
      adPlacements: [1],
      contents: {
        singleColumnWatchNextResults: { pivot: { sectionListRenderer: {} } },
        tvBrowseRenderer: { content: { tvSurfaceContentRenderer: { header: { channelHeaderRenderer: { title: {}, buttons: [] } } } } },
      },
      playerOverlays: { playerOverlayRenderer: {} },
    }));
    const parsed = response(); response();
    assert.deepEqual(parsed.adPlacements, []);
    assert.deepEqual(parsed.playerOverlays.playerOverlayRenderer.timelyActionRenderers, []);
    assert.equal(parsed.contents.tvBrowseRenderer.content.tvSurfaceContentRenderer.header.channelHeaderRenderer.buttons.length, 1);
    assert.deepEqual(warnings, ['[YTArk] "up next" could not be applied to a response:']);
  } finally { console.warn = warn; }
});
