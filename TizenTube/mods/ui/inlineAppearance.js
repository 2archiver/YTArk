import { NOTICE_SURFACES, OLED_SURFACES, PLAYER_BAR, SURFACE_ATTRIBUTE } from './appearanceStyles.js';
import { GLASS_RIM, GLASS_SHEEN, PANEL_RIM, glassTint, sidebarFade } from './glassTokens.js';

/**
 * The last resort of ui/theme.js: when the page refuses the stylesheet however
 * it is offered, the main surfaces are painted on the elements themselves, the
 * way every theme was painted up to 4.7. It follows the labels of
 * ui/liveAppearance.js, writes only what changed, and puts back what it found.
 */
const PANEL_HEADERS = '.ytLrOverlayPanelHeaderRenderer, ytlr-overlay-panel-header-renderer';
const labelled = name => `[${SURFACE_ATTRIBUTE}="${name}"]`;
const CLEAR = { 'background-color': 'transparent', 'background-image': 'none' };

export function createInlineAppearance({ documentObject: d, read }) {
  const painted = new Map();

  function wanted() {
    const oled = read('oledBlack') === true;
    const plan = new Map();
    const add = (selector, values) => {
      for (const node of d.querySelectorAll(selector)) plan.set(node, { ...plan.get(node), ...values });
    };
    if (oled) add(OLED_SURFACES.join(','), { 'background-color': 'rgb(0, 0, 0)', 'background-image': 'none' });
    if (oled || read('liquidGlass') === true) add(PANEL_HEADERS, CLEAR);
    if (read('liquidGlass') !== true) return plan;
    const watch = /WEB_PAGE_TYPE_(WATCH|SHORTS)/.test(d.body.className || '');
    const glass = (place, rim) => ({ 'background-color': glassTint(place, oled), 'background-image': GLASS_SHEEN, 'box-shadow': rim });
    add(NOTICE_SURFACES.join(','), glass(watch ? 'video' : 'page', GLASS_RIM));
    add(labelled('panel'), glass(watch ? 'videoMenu' : 'panelFlat', PANEL_RIM));
    add(labelled('clear'), CLEAR);
    add(`${labelled('sidebar')}, ${labelled('sidebar-wide')}`, { 'background-color': 'transparent', 'background-image': sidebarFade(oled) });
    add(PLAYER_BAR, { 'background-color': glassTint('video', oled) });
    return plan;
  }

  function restore(node, keep = {}) {
    const before = painted.get(node);
    for (const key of Object.keys(before)) {
      if (key in keep) continue;
      const [value, priority] = before[key];
      if (value) node.style.setProperty(key, value, priority); else node.style.removeProperty(key);
      delete before[key];
    }
    if (!Object.keys(before).length) painted.delete(node);
  }

  function clear() { for (const node of [...painted.keys()]) restore(node); }

  function paint() {
    const plan = wanted();
    for (const node of [...painted.keys()]) restore(node, plan.get(node));
    for (const [node, values] of plan) {
      const before = painted.get(node) || {};
      for (const key of Object.keys(values)) {
        if (!before[key]) before[key] = [node.style.getPropertyValue(key), node.style.getPropertyPriority(key)];
        if (node.style.getPropertyValue(key) !== values[key]) node.style.setProperty(key, values[key], 'important');
      }
      painted.set(node, before);
    }
  }

  return { paint, clear };
}
