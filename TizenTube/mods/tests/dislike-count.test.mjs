// The optional dislike count (features/dislikeCount.js).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setupEnvironment, initEnglish } from './helpers/ytlr-harness.mjs';

setupEnvironment({ storage: { 'ytaf-configuration': JSON.stringify({ enableAdBlock: true }) }, version: '2.3.0' });
await initEnglish();
const { configRead } = await import('../config.js');
const { VOTES_API, createDislikeCount, formatCount, observeRequests } = await import('../features/dislikeCount.js');

const ID = 'dQw4w9WgXcQ';
const NEXT = 'https://www.youtube.com/youtubei/v1/next?key=1';
const watchPage = (id = ID) => ({
  currentVideoEndpoint: { watchEndpoint: { videoId: id } },
  transportControls: { transportControlsRenderer: { engagementActions: [
    { type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_LIKE_BUTTON', button: { likeButtonRenderer: {
      likeCountText: { simpleText: '19M' }, dislikeCountText: { runs: [{ text: 'Dislike' }], accessibility: { label: 'Dislike' } } } } },
    { type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SUBSCRIBE_BUTTON', button: {} },
  ] } },
  engagementPanels: [
    { engagementPanelSectionListRenderer: { panelIdentifier: 'comments' } },
    { engagementPanelSectionListRenderer: { panelIdentifier: 'video-description-ep-identifier', content: { structuredDescriptionContentRenderer: { items: [
      { videoDescriptionHeaderRenderer: { factoid: [{ factoidRenderer: { value: { simpleText: '19M' }, label: { simpleText: 'Likes' } } }] } }, {}] } } } },
  ],
});
const like = page => page.transportControls.transportControlsRenderer.engagementActions[0].button.likeButtonRenderer;
const facts = page => page.engagementPanels[1].engagementPanelSectionListRenderer.content.structuredDescriptionContentRenderer.items[0].videoDescriptionHeaderRenderer.factoid;

function setup({ enabled = true, reply = async () => ({ ok: true, json: async () => ({ id: ID, likes: 1, dislikes: 612345 }) }) } = {}) {
  const calls = []; const state = { enabled };
  const count = createDislikeCount({ isEnabled: () => state.enabled, locale: () => 'en', fetchImpl: (url, init) => { calls.push([url, init]); return reply(url); } });
  return { calls, state, count };
}

describe('dislike count', () => {
  it('is off unless the viewer turns it on, and asks nobody while it is off', async () => {
    assert.equal(configRead('enableDislikeCount'), false);
    const { calls, count } = setup({ enabled: false });
    const page = watchPage(); const before = JSON.stringify(page);
    count.onRequest(NEXT, JSON.stringify({ videoId: ID }));
    await count.onPage(page);
    assert.deepEqual(calls, []);
    assert.equal(JSON.stringify(page), before);
  });

  it('asks once per opened video, with its ID and nothing else', async () => {
    const { calls, count } = setup();
    count.onRequest(NEXT, JSON.stringify({ context: {}, videoId: ID }));
    const page = watchPage();
    await count.onPage(page);
    await count.onPage(watchPage());
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], VOTES_API + ID);
    assert.equal(calls[0][1].credentials, 'omit');
    assert.equal(calls[0][1].referrerPolicy, 'no-referrer');
    assert.equal(like(page).dislikeCountText.simpleText, '612.3K');
    assert.equal(like(page).dislikeCountText.runs, undefined, 'the old text would win over the number');
    assert.deepEqual(like(page).dislikeCountText.accessibility, { label: 'Dislike' });
    assert.equal(like(page).dislikeCountWithUndislikeText.simpleText, '612.3K');
    assert.equal(like(page).likeCountText.simpleText, '19M');
    assert.deepEqual(facts(page)[1].factoidRenderer, { value: { simpleText: '612.3K' }, label: { simpleText: 'Dislikes' } });
  });

  it('a known count is in the page before YouTube reads it, and a late one never holds the page up', async () => {
    let answer; const { count } = setup({ reply: () => new Promise((resolve) => { answer = resolve; }) });
    const page = watchPage();
    const late = count.onPage(page);
    assert.equal(facts(page).length, 1);
    answer({ ok: true, json: async () => ({ dislikes: 12 }) });
    await late;
    assert.equal(facts(page).length, 2);
    const again = watchPage();
    assert.equal(count.onPage(again), undefined, 'no waiting');
    assert.equal(like(again).dislikeCountText.simpleText, '12');
    count.onPage(again);
    assert.equal(facts(again).length, 2, 'one line, however often the page is read');
  });

  it('leaves the page alone without a usable answer, and asks again next time', async () => {
    for (const reply of [async () => { throw new TypeError('blocked'); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => ({ dislikes: '9' }) }), async () => ({ ok: true, json: async () => null })]) {
      const { calls, count } = setup({ reply });
      const page = watchPage(); const before = JSON.stringify(page);
      await count.onPage(page); await count.onPage(page);
      assert.equal(JSON.stringify(page), before);
      assert.equal(calls.length, 2);
    }
  });

  it('drops an answer that arrives after it was turned off', async () => {
    const { state, count } = setup();
    const page = watchPage(); const pending = count.onPage(page);
    state.enabled = false; await pending;
    assert.equal(facts(page).length, 1);
  });

  it('ignores other requests, pages without a video and unknown shapes', async () => {
    const { calls, count } = setup();
    for (const [url, body] of [['https://www.youtube.com/youtubei/v1/browse', `{"videoId":"${ID}"}`], [NEXT, '{"continuation":"abc"}'], [NEXT, new Uint8Array(3)], [undefined, undefined]]) count.onRequest(url, body);
    count.onPage({}); count.onPage({ contents: {} });
    assert.deepEqual(calls, []);
    for (const page of [{ currentVideoEndpoint: watchPage().currentVideoEndpoint, transportControls: { transportControlsRenderer: { engagementActions: [null, {}] } }, engagementPanels: [null, { engagementPanelSectionListRenderer: { panelIdentifier: 'video-description-ep-identifier' } }] }]) await count.onPage(page);
  });

  it('writes numbers in the TV language', () => {
    assert.equal(formatCount(999, 'en'), '999');
    assert.equal(formatCount(1234567, 'en'), '1.2M');
    assert.match(formatCount(1234567, 'de'), /1,2/);
  });

  it('sees requests sent either way and passes them on untouched', async () => {
    const sent = []; const seen = [];
    class XHR { open(...args) { sent.push(['open', ...args]); } send(...args) { sent.push(['send', ...args]); return 'x'; } }
    const target = { XMLHttpRequest: XHR, fetch: async (...args) => { sent.push(['fetch', ...args]); return 'response'; } };
    observeRequests(target, (url, body) => { seen.push([url, body]); throw new Error('must not reach the page'); });
    observeRequests(target, () => assert.fail('installed twice'));
    const request = new target.XMLHttpRequest();
    request.open('POST', NEXT, true); assert.equal(request.send('{}'), 'x');
    const init = { method: 'POST', body: '{"a":1}' };
    assert.equal(await target.fetch(NEXT, init), 'response');
    assert.deepEqual(sent, [['open', 'POST', NEXT, true], ['send', '{}'], ['fetch', NEXT, init]]);
    assert.deepEqual(seen, [[NEXT, '{}'], [NEXT, '{"a":1}']]);
  });
});
