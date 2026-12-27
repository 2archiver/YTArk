// A row in a side panel has a fixed height. On the TV a long text row above
// buttons ran over them ("Clear diagnostic data"), so none may do that again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupEnvironment, initEnglish, lastModal, modalItems, messageText, rowTitle, selectedIndex } from './helpers/ytlr-harness.mjs';

const { recorded } = setupEnvironment();
await initEnglish();
const settings = await import('../ui/settings.js');
const editor = await import('../ui/ytSettingsEditor.js');
const reader = await import('../ui/changelogReader.js');
const { buildSettingsTree } = await import('../ui/settingsRegistry.js');

const isText = row => !!row.overlayMessageRenderer;
function check(id) {
  const modal = lastModal(recorded, id);
  assert.ok(modal, id);
  const rows = modalItems(modal);
  for (const text of rows.filter(isText).map(messageText)) {
    assert.ok(text.length <= 60 && !text.includes('\n'), `${id}: "${text}" is longer than one line`);
  }
  return { modal, rows };
}

test('confirmations show their buttons first, with Cancel selected', () => {
  const resettable = [];
  (function walk(nodes) { for (const node of nodes || []) { if (node.resetKeys) resettable.push(node.id); walk(node.children); } }([].concat(buildSettingsTree().children || buildSettingsTree())));
  assert.ok(resettable.length > 1);
  for (const id of resettable) {
    settings.showResetConfirm(id);
    const { modal, rows } = check('ytark-reset-confirm');
    assert.deepEqual(rows.slice(0, 2).map(rowTitle), ['Reset', 'Cancel']);
    assert.equal(selectedIndex(modal), 1);
    assert.ok(rows.length > 3 && rows.slice(2).every(isText), 'then one row for each setting');
  }
  editor.showRestoreLayoutConfirm();
  const restore = check('ytark-yt-settings-restore');
  assert.equal(restore.rows.length, 2); assert.equal(selectedIndex(restore.modal), 1);
  settings.showBrowserDiagnosticsClearConfirm();
  assert.equal(check('ytark-browser-diagnostics-clear-confirm').rows.length, 2);
});

test('the text over a QR code is one line', () => {
  reader.showReleaseQr('5.0.0');
  check('ytark-changelog-qr');
});
