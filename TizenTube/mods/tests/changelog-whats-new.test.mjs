// Bundled changelog data, the in-app reader and post-update What's new
// (assets/changelog.generated.js, ui/changelogReader.js, features/whatsNew.js).
import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  setupEnvironment, initEnglish, lastModal, modalItems, rowTitle, rowSubtitle, findRow, press, selectedIndex,
  messageText, header, tick,
} from './helpers/ytlr-harness.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const { recorded, windowStub } = setupEnvironment({
  storage: { 'ytaf-configuration': JSON.stringify({ enableAdBlock: true }) },
  version: '2.3.0',
});
await initEnglish();
const { configRead, configWrite, LEGACY_VERSION_MARKER } = await import('../config.js');
const { YTARK_CHANGELOG } = await import('../assets/changelog.generated.js');
const reader = await import('../ui/changelogReader.js');
const ytUI = await import('../ui/ytUI.js');
const whatsNew = await import('../features/whatsNew.js');
const { numericVersionKey } = await import('../features/updateState.js');
const resolve = await import('../resolveCommand.js');
resolve.patchResolveCommand();
const resolveCommand = resolve.default;

const PUBLISHED_TAGS = [
  'v5.2.0', 'v5.1.0', 'v5.0.0', 'v4.7.0', 'v4.6.1', 'v4.6.0', 'v4.5.1', 'v4.4.3', 'v4.4.2', 'v4.4.1', 'v4.4.0', 'v4.3.0', 'v4.2.0', 'v4.1.0', 'v4.0.0', 'v3.9.0', 'v3.8.0', 'v3.7.0', 'v3.6.0', 'v3.5.2', 'v3.5.1', 'v3.5.0', 'v3.4.0', 'v3.3.0', 'v3.2.0', 'v3.1.0', 'v3.0.0','v2.9.0', 'v2.8.0', 'v2.7.0', 'v2.6.0', 'v2.5.0', 'v2.4.0', 'v2.3.0', 'v2.2.0', 'v2.1.2', 'v2.1.1', 'v2.1.0', 'v2.0.4-ytark.17',
  'v2.0.4-ytark.16', 'v2.0.3-ytark.15', 'v2.0.2-personal.14'];

beforeEach(() => {
  recorded.length = 0;
  ytUI.resetYtarkModalStateForTests();
});

describe('bundled changelog data', () => {
  it('is exactly what tools/build_changelog.py derives from CHANGELOG.md', () => {
    const output = execFileSync(process.env.PYTHON || 'python3', ['tools/build_changelog.py', 'json'], { cwd: REPO_ROOT, encoding: 'utf-8' });
    assert.deepEqual(JSON.parse(output), JSON.parse(JSON.stringify(YTARK_CHANGELOG)));
  });

  it('lists every release newest first, in a few short lines each', () => {
    const entries = YTARK_CHANGELOG.entries;
    const keys = entries.map(entry => numericVersionKey(entry.version));
    const sorted = [...keys].sort((a, b) => {
      for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return b[index] - a[index];
      return 0;
    });
    assert.deepEqual(keys, sorted, 'newest first');
    assert.equal(entries[0].version, '5.3.0');
    assert.equal(entries[0].date, null, 'no invented date for the version being built');
    const tagOf = entry => entry.releaseUrl.replace('https://github.com/2archiver/YTArk/releases/tag/', '');
    assert.deepEqual(entries.map(tagOf), ['v5.3.0', ...PUBLISHED_TAGS]);
    for (const entry of entries.slice(1)) assert.match(entry.date, /^2026-(?:10-(09|10|11|13|14|15|16|17|19|20|21|22)|11-03|12-11|12-12|12-18|12-22|12-27|12-30)$/);
    for (const entry of entries) {
      assert.deepEqual(Object.keys(entry).sort(), ['changes', 'date', 'display', 'releaseUrl', 'summary', 'version'], 'nothing technical is shipped');
      assert.ok(entry.changes.length >= 1 && entry.changes.length <= 5, entry.version);
      assert.ok(entry.summary.length <= 36, entry.version);
      for (const text of [entry.summary, ...entry.changes]) assert.ok(text && text.length <= 46 && !text.includes('\n'), `${entry.version}: ${text}`);
    }
    assert.equal(entries.some(entry => /probe/.test(entry.version)), false, 'drafts are not versions');
    assert.doesNotMatch(JSON.stringify(YTARK_CHANGELOG), /[<>]|personal\s+tube\s+tv/i);
  });
});

describe('in-app reader', () => {
  it('shows the history newest first with the installed version marked and focused', () => {
    resolveCommand({ customAction: { action: 'YTARK_CHANGELOG_SHOW', parameters: {} } });
    assert.equal(ytUI.hasVisibleYtarkSettingsPanel(), false, 'a changelog opened outside Settings does not claim its input scope');
    const modal = lastModal(recorded, reader.CHANGELOG_MODAL_ID);
    const titles = modalItems(modal).map(rowTitle);
    const versionRows = titles.filter(title => /^\d+\.\d/.test(title));
    const find = version => YTARK_CHANGELOG.entries.find(entry => entry.version === version);
    assert.equal(versionRows.length, YTARK_CHANGELOG.entries.length);
    for (let i=0; i<versionRows.length; i++) {
      const entry = YTARK_CHANGELOG.entries[i];
      assert.equal(versionRows[i], reader.headlineFor(entry));
    }
    assert.equal(versionRows[0], "5.3 — Optional dislike count");
    const installedRow = modalItems(modal)[selectedIndex(modal)];
    assert.match(rowTitle(installedRow), /^2\.3 — /);
    assert.match(rowSubtitle(installedRow), /^Installed · .*2026$/);
    assert.equal(modalItems(modal).filter(item => /Installed/.test(`${rowTitle(item)}${rowSubtitle(item)}`)).length, 1, 'marked once');
    assert.match(rowSubtitle(findRow(modal, item => rowTitle(item).startsWith('2.2 — '))), /^[^·]*2026$/, 'only the date');
    assert.match(header(modal).subtitle, /You have 2\.3\.0/);
  });

  it('leads every version with one short, user-facing summary line', () => {
    const entries = YTARK_CHANGELOG.entries;
    const byVersion = Object.fromEntries(entries.map(entry => [entry.version, entry]));
    assert.equal(reader.headlineFor(byVersion['2.6.0']), '2.6 — Added Full Auto Updating',
      'the 2.6 changelog reads exactly "2.6 — Added Full Auto Updating"');
    for (const entry of entries) {
      assert.ok(entry.summary && entry.summary.length <= 90,
        `${entry.version} carries one short summary line (${String(entry.summary).length} chars)`);
      const headline = reader.headlineFor(entry);
      assert.ok(headline.startsWith(`${entry.display} — `), `${entry.version} headline is "<version> — <summary>"`);
      assert.doesNotMatch(headline, /[\n<>*`]/, `${entry.version} headline stays plain, single-line text`);
    }
  });

  it('shows a version as its changes, one short line each', async () => {
    resolveCommand({ customAction: { action: 'YTARK_CHANGELOG_SHOW', parameters: {} } });
    await press(resolveCommand, findRow(lastModal(recorded, reader.CHANGELOG_MODAL_ID), item => rowTitle(item).startsWith('5.1 — ')));
    const detail = lastModal(recorded, reader.CHANGELOG_VERSION_MODAL_ID);
    assert.ok(detail.openPopupAction.popup.overlaySectionRenderer.overlay.overlayTwoPanelRenderer
      .actionPanel.overlayPanelRenderer.content.scrollPaneRenderer, 'D-pad scrollable pane');
    assert.equal(header(detail).title, 'YTArk 5.1');
    assert.match(header(detail).subtitle, /^[^·]*2026$/);
    assert.deepEqual(modalItems(detail).map(messageText), [
      '• Liquid Glass and OLED Black work again',
      "• Who's watching asks after a minute away",
      "• Who's watching also asks after a force stop",
      '• Faster startup, now on by default',
      '• Bigger app icon and TV banner, no more clock',
    ]);
  });

  it('never says that a version is not out, whichever one is installed', () => {
    const wrong = /not (?:yet )?(?:published|released)|unreleased|unpublished|candidate|this build|draft|unverified|not run|versionCode|undefined|null/i;
    const texts = [];
    const read = id => {
      const modal = lastModal(recorded, id);
      const { title, subtitle } = header(modal);
      texts.push([title, subtitle, ...modalItems(modal).flatMap(item => (messageText(item) ? [messageText(item)] : [rowTitle(item), rowSubtitle(item)]))].filter(Boolean));
    };
    const bridge = windowStub.h5vcc.tizentube.GetVersion;
    try {
      for (const { version } of YTARK_CHANGELOG.entries) {
        for (const installed of new Set([version, '5.3.0', '2.3.0'])) {
          windowStub.h5vcc.tizentube.GetVersion = () => installed;
          reader.showChangelogVersion(version);
          read(reader.CHANGELOG_VERSION_MODAL_ID);
          assert.equal(/Installed/.test(texts.at(-1)[1]), installed === version, `${version} with ${installed} installed`);
        }
      }
      windowStub.h5vcc.tizentube.GetVersion = () => YTARK_CHANGELOG.entries[0].version;
      reader.showChangelog();
      read(reader.CHANGELOG_MODAL_ID);
      const newest = lastModal(recorded, reader.CHANGELOG_MODAL_ID);
      assert.equal(rowSubtitle(modalItems(newest)[selectedIndex(newest)]), 'Installed', 'the version being built, once it is on a TV');
    } finally { windowStub.h5vcc.tizentube.GetVersion = bridge; }
    for (const text of texts.flat()) assert.doesNotMatch(text, wrong);
    assert.ok(texts.length > YTARK_CHANGELOG.entries.length);
  });

  it('never passes markup or control characters through', () => {
    assert.equal(reader.sanitizeText('<script>alert(1)</script>Safe\u0007 text'), 'alert(1)Safe text');
    const hostile = {
      version: '9.9.9', display: '9.9', date: '2026-01-01', summary: 'ok', releaseUrl: 'javascript:alert(1)',
      changes: ['<b>bold</b> item', 'x'.repeat(5000)],
    };
    const lines = reader.versionLines(hostile);
    assert.equal(lines[0], '• bold item');
    assert.ok(lines.every(line => line.length <= 92), 'long text is bounded');
    assert.equal(reader.releasePageFor(hostile), 'https://github.com/2archiver/YTArk/releases/latest',
      'only official release URLs are offered');
  });

  it('offers the official release page with the TV QR pattern', async () => {
    resolveCommand({ customAction: { action: 'YTARK_CHANGELOG_QR', parameters: { version: '2.2.0' } } });
    const modal = lastModal(recorded, 'ytark-changelog-qr');
    assert.equal(header(modal).subtitle, 'https://github.com/2archiver/YTArk/releases/tag/v2.2.0');
    assert.ok(modalItems(modal).some(item => item.qrCodeRenderer
      && /^data:image\//.test(item.qrCodeRenderer.qrCodeImage.thumbnails[0].url)));
  });
});

describe('post-update What\'s new', () => {
  it('decides once per installed version and never for fresh installs or downgrades', () => {
    const decide = state => whatsNew.evaluateWhatsNew({ pending: '', dismissed: '', ...state });
    assert.deepEqual(decide({ installed: '2.3.0', lastSeen: '' }).updates, { lastSeenVersion: '2.3.0' });
    assert.equal(decide({ installed: '2.3.0', lastSeen: '' }).show, false, 'fresh install: no card');
    const upgrade = decide({ installed: '2.3.0', lastSeen: LEGACY_VERSION_MARKER });
    assert.equal(upgrade.show, true);
    assert.equal(upgrade.announce, true);
    assert.equal(decide({ installed: '2.3.0', lastSeen: '2.2.0' }).announce, true);
    const relaunch = decide({ installed: '2.3.0', lastSeen: '2.3.0', pending: '2.3.0' });
    assert.equal(relaunch.announce, false, 'no repeat announcement on relaunch');
    assert.equal(relaunch.show, true, 'the card stays until dismissed');
    assert.equal(decide({ installed: '2.3.0', lastSeen: '2.3.0', pending: '2.3.0', dismissed: '2.3.0' }).show, false);
    assert.equal(decide({ installed: '2.2.0', lastSeen: '2.3.0' }).show, false, 'downgrade');
    assert.equal(decide({ installed: 'unknown', lastSeen: LEGACY_VERSION_MARKER }).show, false);
    assert.equal(decide({ installed: '9.0.0', lastSeen: LEGACY_VERSION_MARKER }).show, false, 'no entry, no card');
  });

  it('shows a dismissible card after an upgrade and announces it once, outside playback', async () => {
    assert.equal(configRead('lastSeenVersion'), LEGACY_VERSION_MARKER, 'migrated from 2.2');
    mock.timers.enable({ apis: ['setTimeout'] });
    const announced = [];
    try {
      const picker = document.createElement('ytlr-account-selector');
      document.body.appendChild(picker);
      const result = whatsNew.initWhatsNew({ announce: version => announced.push(version) });
      assert.equal(result.show, true);
      mock.timers.tick(60_000);
      assert.deepEqual(announced, [], "never over Who's watching");
      picker.remove();
      windowStub.location.hash = '#/watch?v=abc';
      assert.equal(whatsNew.initWhatsNew({ announce: version => announced.push(version) }), null, 'once per session');
      mock.timers.tick(9000);
      assert.deepEqual(announced, [], 'never during playback');
      windowStub.location.hash = '#/';
      windowStub.dispatch('hashchange');
      assert.deepEqual(announced, ['2.3.0']);
    } finally {
      mock.timers.reset();
    }
    assert.equal(configRead('whatsNewVersion'), '2.3.0');
    assert.equal(configRead('lastSeenVersion'), '2.3.0');

    resolveCommand({ customAction: { action: 'TT_SETTINGS_SHOW', parameters: [] } });
    const root = lastModal(recorded, 'tt-settings');
    const rootTitles = modalItems(root).map(rowTitle);
    assert.equal(rootTitles[0], 'Playback', 'the removed search row is gone from the root');
    assert.equal(rootTitles.some(title => /What's new in YTArk/.test(title)), false,
      'no duplicate What\'s new row at the top of YTArk Settings');
    // The card (and its dismiss action) is inside YTArk Updates → changelog.
    resolveCommand({ customAction: { action: 'YTARK_CHANGELOG_SHOW', parameters: {} } });
    let changelog = lastModal(recorded, reader.CHANGELOG_MODAL_ID);
    const dismiss = findRow(changelog, item => /^Dismiss What's new/.test(rowTitle(item)));
    assert.ok(dismiss, 'the post-update card is offered inside the changelog');
    await press(resolveCommand, dismiss);
    assert.equal(configRead('whatsNewDismissedVersion'), '2.3.0');
    resolveCommand({ customAction: { action: 'YTARK_CHANGELOG_SHOW', parameters: { update: true } } });
    changelog = lastModal(recorded, reader.CHANGELOG_MODAL_ID);
    assert.equal(findRow(changelog, item => /^Dismiss What's new/.test(rowTitle(item))), null,
      'and disappears once dismissed');

    // A later launch of the same version neither announces nor shows the card.
    whatsNew.resetWhatsNewForTests();
    const again = whatsNew.initWhatsNew({ announce: version => announced.push(version) });
    assert.equal(again.show, false);
    assert.deepEqual(announced, ['2.3.0']);
    configWrite('whatsNewDismissedVersion', '');
  });

  it('is reachable from the Updates card without changing its update actions', async () => {
    const { createUpdateController } = await import('../features/updater.js');
    const modals = [];
    const ui = {
      showModal: (head, content, id, update) => modals.push({ head, content, id, update }),
      showToast: () => {},
      buttonItem: (title, icon, commands) => ({ title, icon, commands }),
      overlayPanelItemListRenderer: (items, selected) => ({ items, selected }),
      overlayMessageRenderer: text => ({ text }),
    };
    const controller = createUpdateController({
      ui, bridge: null, installedVersion: () => '2.3.0', architecture: () => 'armeabi-v7a',
      fetchRelease: async () => ({ tag_name: 'v2.2.0', draft: false, prerelease: false, body: 'versionCode 2020000', assets: [] }),
    });
    await controller.open();
    const items = modals.at(-1).content.items;
    assert.ok(items.some(item => item.commands && item.commands[0].customAction
      && item.commands[0].customAction.action === 'YTARK_CHANGELOG_SHOW'));
    controller.dispose();
    await tick();
  });
});
