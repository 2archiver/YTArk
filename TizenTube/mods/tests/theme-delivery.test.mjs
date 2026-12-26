// 5.0 lost Liquid Glass and OLED Black on a real TV: the stylesheet was in the
// page, with all its text, and the page ignored it. These tests stand in for a
// page that refuses YTArk's <style> and follow what the theme does next.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setupEnvironment } from './helpers/ytlr-harness.mjs';
import { FakeElement } from './helpers/fake-dom.mjs';

const { doc } = setupEnvironment();
const { configWrite } = await import('../config.js');
const theme = await import('../ui/theme.js');
const { createInlineAppearance } = await import('../ui/inlineAppearance.js');
const { themeStatus, updateStyle, rulesApply } = theme;

const view = doc.defaultView || window;
let accepts; // which ways of adding styles this page honours
let adopted;

const managed = () => doc.querySelector('style[data-ytark-managed-theme="true"]');
function applied() {
  if (accepts.style && managed()?.textContent.includes('--ytark-sheet')) return true;
  if (accepts.adopted && adopted.some(sheet => sheet.text?.includes('--ytark-sheet'))) return true;
  return accepts.page && doc.querySelectorAll('style').some(node => node !== managed() && node.textContent.includes('--ytark-sheet'));
}

beforeEach(() => {
  adopted = [];
  accepts = { style: false, adopted: false, page: false };
  view.CSS = { supports: () => true };
  view.getComputedStyle = () => ({ backgroundColor: 'rgb(15, 15, 15)', getPropertyValue: name => (name === '--ytark-sheet' && applied() ? '1' : '') });
  globalThis.CSSStyleSheet = class { replaceSync(text) { this.text = text; } };
  Object.defineProperty(doc, 'adoptedStyleSheets', { configurable: true, get: () => adopted, set: value => { adopted = value; } });
  theme.resetThemeForTests();
});

describe('getting the themes past a page that refuses added styles', () => {
  it('leaves a page alone that uses the stylesheet', () => {
    accepts.style = true;
    updateStyle();
    assert.equal(themeStatus().delivery, 'style');
    assert.equal(adopted.length, 0);
  });

  it('notices an ignored stylesheet and attaches the rules to the document, once', () => {
    accepts.adopted = true;
    updateStyle(); updateStyle(); updateStyle();
    assert.ok(managed(), 'the element is there, as on the TV');
    assert.equal(themeStatus().applied, true);
    assert.equal(themeStatus().delivery, 'adopted');
    assert.equal(adopted.length, 1);
    assert.match(adopted[0].text, /html\.ytark-oled-black #container/);
    assert.match(adopted[0].text, /html\.ytark-liquid-glass/);
  });

  it('keeps the sheets the page itself attached', () => {
    const own = { text: 'own' }; adopted = [own]; accepts.adopted = true;
    updateStyle();
    assert.equal(adopted[0], own);
    assert.equal(adopted.length, 2);
  });

  it('paints the surfaces directly when no stylesheet is accepted, and cleans up', () => {
    const container = new FakeElement('div', doc); container.id = 'container'; container.setAttribute('id', 'container');
    doc.body.appendChild(container);
    const find = doc.querySelectorAll.bind(doc);
    doc.querySelectorAll = selector => (selector.includes('#container') ? [container] : find(selector));
    try {
      configWrite('oledBlack', true); updateStyle();
      assert.equal(themeStatus().delivery, 'inline');
      assert.equal(container.style.getPropertyValue('background-color'), 'rgb(0, 0, 0)');
      assert.equal(container.style.getPropertyPriority('background-color'), 'important');
      configWrite('oledBlack', false);
      assert.equal(container.style.getPropertyValue('background-color'), '');
    } finally { doc.querySelectorAll = find; container.remove(); }
  });

  it('claims nothing where the engine cannot say', () => {
    view.CSS = undefined;
    assert.equal(rulesApply(doc), null);
    updateStyle();
    assert.equal(themeStatus().delivery, 'style');
  });
});

describe('painting directly', () => {
  it('restores what the page had, and only writes changes', () => {
    const node = new FakeElement('div', doc);
    node.style.setProperty('background-color', 'red');
    let writes = 0; const set = node.style.setProperty.bind(node.style);
    node.style.setProperty = (...args) => { writes += 1; set(...args); };
    const settings = { oledBlack: true };
    const page = { body: { className: 'WEB_PAGE_TYPE_BROWSE' }, querySelectorAll: selector => (selector.includes('#container') ? [node] : []) };
    const inline = createInlineAppearance({ documentObject: page, read: key => settings[key] });
    inline.paint(); inline.paint(); inline.paint();
    assert.equal(writes, 2);
    settings.oledBlack = false; inline.paint();
    assert.equal(node.style.getPropertyValue('background-color'), 'red');
    assert.equal(node.style.getPropertyValue('background-image'), '');
  });
});
