import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  removeAdSlotRenderers, stripAdSlotsFromSections, stripAdSlotsFromResponse,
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
