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
