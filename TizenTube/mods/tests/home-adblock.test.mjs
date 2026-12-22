import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasAdDisclosure, isShortsAdEntry, removeAdSlotRenderers, stripAdSlotsFromSections, stripAdSlotsFromResponse,
} from '../features/adRendererPolicy.js';

const tile = id => ({ tileRenderer: { contentId: id } });
const ad = name => ({ adSlotRenderer: { adSlotMetadata: { slotId: name } } });
const shelf = (title, items) => ({
  shelfRenderer: { title: { simpleText: title }, content: { horizontalListRenderer: { items } } },
});
const guestRow = { feedNudgeRenderer: { title: { simpleText: 'Continue as guest' } } };
const surface = contents => ({ tvSurfaceContentRenderer: { content: { sectionListRenderer: { contents } } } });

describe('home screen ad slots', () => {
  test('first page: masthead row, in-shelf ad tiles and ad-only shelves go; guest row stays', () => {
    const contents = [ad('masthead'), guestRow, shelf('Recommended', [tile('a'), ad('tile'), tile('b')]),
      shelf('Sponsored', [ad('x'), ad('y')]), shelf('Empty already', [])];
    const response = { contents: { tvBrowseRenderer: { content: surface(contents) } } };
    const listRef = contents;
    assert.equal(stripAdSlotsFromResponse(response), 4);
    const after = response.contents.tvBrowseRenderer.content.tvSurfaceContentRenderer.content.sectionListRenderer.contents;
    assert.equal(after, listRef, 'section list keeps its identity');
    assert.deepEqual(after.map(row => Object.keys(row)[0]), ['feedNudgeRenderer', 'shelfRenderer', 'shelfRenderer']);
    assert.deepEqual(after[1].shelfRenderer.content.horizontalListRenderer.items.map(item => item.tileRenderer.contentId), ['a', 'b']);
    assert.equal(after[2].shelfRenderer.title.simpleText, 'Empty already', 'a shelf that was empty before is left alone');
  });

  test('rows loaded while scrolling Home lose their ad slots too', () => {
    const sections = { continuationContents: { sectionListContinuation: { contents: [shelf('More', [ad('t'), tile('c')]), ad('row')] } } };
    assert.equal(stripAdSlotsFromResponse(sections), 2);
    assert.equal(sections.continuationContents.sectionListContinuation.contents.length, 1);
    const shelfPage = { continuationContents: { horizontalListContinuation: { items: [tile('d'), ad('t'), tile('e')] } } };
    assert.equal(stripAdSlotsFromResponse(shelfPage), 1);
    assert.deepEqual(shelfPage.continuationContents.horizontalListContinuation.items.map(item => item.tileRenderer.contentId), ['d', 'e']);
    const grid = { continuationContents: { gridContinuation: { items: [ad('g'), tile('f')] } } };
    assert.equal(stripAdSlotsFromResponse(grid), 1);
  });

  test('tabbed, grid, search and watch-next lists are covered', () => {
    const response = {
      contents: {
        tvBrowseRenderer: { content: {
          tvSurfaceContentRenderer: { content: { gridRenderer: { items: [ad('g'), tile('a')] } } },
          tvSecondaryNavRenderer: { sections: [{ tvSecondaryNavSectionRenderer: { tabs: [
            { tabRenderer: { content: surface([ad('tab'), shelf('Tab', [tile('b')])]) } },
            { tabRenderer: { content: { tvSurfaceContentRenderer: { content: { gridRenderer: { items: [ad('tg')] } } } } } },
          ] } }] },
        } },
        sectionListRenderer: { contents: [ad('search')] },
        singleColumnWatchNextResults: { pivot: { sectionListRenderer: { contents: [shelf('Up next', [ad('p'), tile('c')])] } } },
      },
    };
    assert.equal(stripAdSlotsFromResponse(response), 5);
    assert.equal(response.contents.singleColumnWatchNextResults.pivot.sectionListRenderer.contents[0].shelfRenderer.content.horizontalListRenderer.items.length, 1);
    assert.equal(response.contents.sectionListRenderer.contents.length, 0);
  });

  test('responses without lists, arrays and nulls are untouched', () => {
    assert.equal(stripAdSlotsFromResponse(null), 0);
    assert.equal(stripAdSlotsFromResponse([ad('a')]), 0);
    const player = { adPlacements: [], streamingData: {} };
    assert.equal(stripAdSlotsFromResponse(player), 0);
    assert.deepEqual(player, { adPlacements: [], streamingData: {} });
    assert.equal(stripAdSlotsFromSections(undefined), 0);
    assert.deepEqual(removeAdSlotRenderers([ad('a'), tile('b')]), [tile('b')]);
  });
});

/**
 * The banner from the owner's TV, 2026-12-22 (YTArk 4.7): advertiser avatar,
 * "Tis the season for low prices", "Sponsored • Dan Murphy's • Nobody beats Dan
 * Murphy's", Watch and More buttons, above the Recommended row.
 *
 * The text, buttons and order are what the screenshot shows. The renderer that
 * carried them is not visible in a picture, so every wrapping seen in other
 * YouTube TV mods is tested, plus one nobody has a name for.
 */
const label = [{ text: 'Sponsored', bold: true }, { text: ' \u2022 ' }, { text: "Dan Murphy's" }, { text: ' \u2022 ' }, { text: "Nobody beats Dan Murphy's" }];
const banner = {
  avatar: { thumbnails: [{ url: 'https://yt3.ggpht.com/advertiser' }] },
  title: { simpleText: 'Tis the season for low prices' },
  subtitle: { runs: label },
  buttons: [
    { buttonRenderer: { text: { simpleText: 'Watch' }, command: { watchEndpoint: { videoId: 'advert00000' } } } },
    { buttonRenderer: { icon: { iconType: 'MORE_VERT' }, command: { openPopupAction: {} } } },
  ],
};
const editorial = { ...banner, title: { simpleText: 'Festival live now' }, subtitle: { runs: [{ text: 'Live' }, { text: ' \u2022 ' }, { text: 'Some Channel' }] } };
const homeWith = (rows, header) => ({ contents: { tvBrowseRenderer: { content: { tvSurfaceContentRenderer: {
  ...(header ? { header } : {}), content: { sectionListRenderer: { contents: rows } } } } } } });
const rowsOf = response => response.contents.tvBrowseRenderer.content.tvSurfaceContentRenderer.content.sectionListRenderer.contents;
const recommended = () => shelf('Recommended', [tile('gta'), tile('vision'), tile('remarks')]);
const parseLikeTheApp = response => { const text = JSON.stringify(response); const parsed = JSON.parse(text); return [parsed, stripAdSlotsFromResponse(parsed, text)]; };

describe('the sponsored Home banner in the 4.7 screenshot', () => {
  const slot = { adSlotRenderer: { fulfillmentContent: { fulfilledLayout: { inFeedAdLayoutRenderer: { renderingContent: { tvHeroRenderer: banner } } } } } };
  const wrappings = {
    'ad slot as its own row': [slot],
    'full-width masthead card': [{ tvMastheadRenderer: banner }],
    'ad slot inside an item section': [{ itemSectionRenderer: { contents: [slot] } }],
    'ad slot inside a rich item': [{ richSectionRenderer: { content: slot } }],
    'ad slot as a one-item shelf': [shelf('', [slot])],
    'ad tile dressed as a video': [shelf('', [{ tileRenderer: { ...banner, contentType: 'TILE_CONTENT_TYPE_VIDEO_AD' } }])],
    'a renderer nobody has named, disclosed only by its label': [{ somethingNewRenderer: banner }],
    'the same with a one-piece label': [{ somethingNewRenderer: { ...banner, subtitle: { simpleText: "Sponsored \u2022 Dan Murphy's" } } }],
    'the same with an ad badge': [{ somethingNewRenderer: { ...banner, subtitle: null, badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_AD' } }] } }],
  };
  for (const [name, rows] of Object.entries(wrappings)) {
    test(`goes: ${name}`, () => {
      const [response, removed] = parseLikeTheApp(homeWith([...rows, recommended(), shelf('Music', [tile('m')])]));
      assert.ok(removed >= 1);
      // Recommended is now the first row, so the D-pad starts on a real video.
      assert.deepEqual(rowsOf(response), [recommended(), shelf('Music', [tile('m')])]);
      assert.doesNotMatch(JSON.stringify(response), /Sponsored|Dan Murphy|advert00000/);
    });
  }

  test('goes when it is the page header instead of a row', () => {
    for (const header of [slot, { tvHeroHeaderRenderer: banner }]) {
      const [response] = parseLikeTheApp(homeWith([recommended()], header));
      assert.deepEqual(rowsOf(response), [recommended()]);
      assert.doesNotMatch(JSON.stringify(response), /Sponsored/);
    }
  });

  test('goes from a shelf that also holds real videos, without losing them', () => {
    const row = recommended();
    row.shelfRenderer.headerRenderer = { tvHeroRenderer: banner };
    const [response] = parseLikeTheApp(homeWith([row]));
    assert.deepEqual(rowsOf(response), [recommended()]);
  });

  test('stays: a hero without an ad label, guest and sign-in rows, channel headers', () => {
    const rows = [{ somethingNewRenderer: editorial }, guestRow, recommended()];
    const header = { channelHeaderRenderer: { title: { simpleText: 'Sponsored' } } };
    const before = JSON.stringify(homeWith(rows, header));
    const [response, removed] = parseLikeTheApp(homeWith(rows, header));
    assert.equal(removed, 0);
    assert.equal(JSON.stringify(response), before);
  });

  test('stays: videos and rows that merely have the word in their title', () => {
    const video = { tileRenderer: { contentId: 'v', metadata: { tileMetadataRenderer: { title: { simpleText: 'Sponsored' },
      lines: [{ lineRenderer: { items: [{ lineItemRenderer: { text: { simpleText: 'Includes paid promotion' } } }] } }] } } } };
    const [response, removed] = parseLikeTheApp(homeWith([shelf('Sponsored', [video, tile('b')])]));
    assert.equal(removed, 0);
    assert.equal(rowsOf(response)[0].shelfRenderer.content.horizontalListRenderer.items.length, 2);
    assert.equal(hasAdDisclosure(video), false);
  });
});

describe('ads beyond the banner', () => {
  test("YouTube's Premium offer rows go, tiles keep their place", () => {
    const upsell = shelf('Get Premium', [tile('p')]); upsell.shelfRenderer.tvhtml5Metadata = { hideLogo: true };
    const list = shelf('Mixed', [ad('x'), tile('a'), tile('b')]);
    list.shelfRenderer.content.horizontalListRenderer.selectedIndex = 1;
    const [response, removed] = parseLikeTheApp(homeWith([{ promoShelfRenderer: {} }, upsell, list]));
    assert.equal(removed, 3);
    const left = rowsOf(response);
    assert.equal(left.length, 1);
    assert.equal(left[0].shelfRenderer.content.horizontalListRenderer.selectedIndex, 0, 'focus still points at the same video');
  });

  test('a tab whose only content was an ad stays a tab', () => {
    const response = { contents: { tvBrowseRenderer: { content: { tvSecondaryNavRenderer: { sections: [{ tvSecondaryNavSectionRenderer: { tabs: [
      { tabRenderer: { title: 'All', content: { tvSurfaceContentRenderer: { content: { gridRenderer: { items: [ad('g')] } } } } } },
      { tabRenderer: { title: 'New', content: surface([shelf('Row', [tile('a')])]) } },
    ] } }] } } } } };
    assert.equal(parseLikeTheApp(response)[1], 1);
    assert.equal(parseLikeTheApp(response)[0].contents.tvBrowseRenderer.content.tvSecondaryNavRenderer.sections[0].tvSecondaryNavSectionRenderer.tabs.length, 2);
  });

  test('ads in the Shorts player queue are recognised by either marker', () => {
    const entry = reelWatchEndpoint => ({ command: { reelWatchEndpoint } });
    assert.equal(isShortsAdEntry(entry({ adClientParams: { isAd: true } })), true);
    assert.equal(isShortsAdEntry(entry({ videoType: 'REEL_VIDEO_TYPE_AD' })), true);
    assert.equal(isShortsAdEntry(entry({ videoId: 'a' })), false);
    assert.equal(isShortsAdEntry({}), false);
  });

  test('a page without any marker is not searched', () => {
    const response = homeWith([recommended()]);
    const text = JSON.stringify(response);
    let reads = 0;
    const watched = new Proxy(response.contents, { ownKeys(target) { reads += 1; return Reflect.ownKeys(target); } });
    assert.equal(stripAdSlotsFromResponse({ contents: watched }, text), 0);
    assert.equal(reads, 0);
  });
});
