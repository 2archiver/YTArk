import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveAppearance } from '../ui/liveAppearance.js';
import { createDocument, FakeElement, FakeMutationObserver } from './helpers/fake-dom.mjs';

test('semantic TV components are themed without knowing any obfuscated classes and restore on opt-out', () => {
  const d=createDocument();d.body.className='WEB_PAGE_TYPE_BROWSE';
  const guide=new FakeElement('ytlr-guide-response',d);guide.setAttribute('class','obfuscated-a');d.body.appendChild(guide);
  const browse=new FakeElement('ytlr-tv-browse-renderer',d);browse.setAttribute('class','obfuscated-b');d.body.appendChild(browse);
  const video=new FakeElement('video',d);video.style.setProperty('background-color','rgb(17, 34, 51)');d.body.appendChild(video);
  const image=new FakeElement('img',d);d.body.appendChild(image);
  const stage=new FakeElement('yt-unified-overlay-stage',d);d.body.appendChild(stage);
  const boundedPanel=new FakeElement('div',d);boundedPanel.setAttribute('class','ytLrOverlayPanelRendererContent');boundedPanel.__rectWidth=700;boundedPanel.__rectHeight=800;d.body.appendChild(boundedPanel);
  const fullscreenPanel=new FakeElement('div',d);fullscreenPanel.setAttribute('class','ytLrOverlayPanelRendererContent');fullscreenPanel.__rectWidth=1920;fullscreenPanel.__rectHeight=1080;d.body.appendChild(fullscreenPanel);
  const tabList=new FakeElement('div',d);tabList.setAttribute('role','tablist');d.body.appendChild(tabList);
  const tab=new FakeElement('button',d);tab.setAttribute('role','tab');tab.setAttribute('aria-selected','true');tabList.appendChild(tab);
  guide.style.setProperty('background-color','rgb(15, 15, 15)');
  guide.style.setProperty('background-image','linear-gradient(to right, #333, transparent)');
  const settings={oledBlack:true,liquidGlass:false};
  const tasks=[];const w={MutationObserver:FakeMutationObserver,requestAnimationFrame:fn=>{tasks.push(fn);return tasks.length;},cancelAnimationFrame:()=>{},innerWidth:1920,innerHeight:1080,CSS:{supports:()=>true}};
  const theme=createLiveAppearance({documentObject:d,windowObject:w,read:key=>settings[key]});
  theme.start();theme.apply();
  assert.equal(guide.style.getPropertyValue('background-color'),'rgb(0, 0, 0)');
  assert.equal(browse.style.getPropertyValue('background-color'),'rgb(0, 0, 0)');
  assert.equal(guide.style.getPropertyValue('background-image'),'none');
  assert.equal(video.style.getPropertyValue('background-color'),'rgb(17, 34, 51)');
  assert.equal(stage.style.getPropertyValue('background-color'),'');
  assert.equal(boundedPanel.style.getPropertyValue('background-color'),'rgb(0, 0, 0)');
  assert.equal(fullscreenPanel.style.getPropertyValue('background-color'),'');
  settings.liquidGlass=true;theme.apply();
  // OLED + glass, Balanced clarity, blur supported: see-through near-black glass.
  assert.equal(guide.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.5)');
  assert.equal(guide.style.getPropertyValue('backdrop-filter'),'blur(24px) saturate(175%) brightness(0.94)');
  assert.match(guide.style.getPropertyValue('box-shadow'),/inset 0 1px 0 rgba\(255, 255, 255, 0.55\)/);
  assert.equal(guide.getAttribute('data-ytark-glass'),'true');
  assert.equal(guide.style.getPropertyValue('box-sizing'),'');
  assert.equal(guide.style.getPropertyValue('border-top-width'),'');
  assert.equal(tabList.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.5)');
  assert.equal(tab.style.getPropertyValue('background-color'),'rgba(255, 255, 255, 0.18)');
  assert.equal(tab.style.getPropertyValue('backdrop-filter'),'none');
  assert.equal(tab.style.getPropertyValue('box-sizing'),'');
  assert.equal(boundedPanel.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.5)');
  assert.equal(boundedPanel.style.getPropertyValue('border-top-width'),'');
  assert.equal(boundedPanel.style.getPropertyValue('box-sizing'),'');
  assert.equal(boundedPanel.style.getPropertyValue('padding'),'');
  assert.equal(fullscreenPanel.style.getPropertyValue('background-color'),'');
  const previous=theme.status().managedNodes;
  for(let i=0;i<25;i++)theme.apply();
  assert.equal(theme.status().managedNodes,previous);
  settings.oledBlack=false;settings.liquidGlass=false;theme.apply();
  assert.equal(guide.style.getPropertyValue('background-color'),'rgb(15, 15, 15)');
  assert.equal(boundedPanel.style.getPropertyValue('background-color'),'');
  assert.equal(tabList.style.getPropertyValue('background-color'),'');
  assert.equal(guide.style.getPropertyValue('border-top-color'),'');
  assert.equal(guide.style.getPropertyValue('background-image'),'linear-gradient(to right, #333, transparent)');
  assert.equal(theme.status().managedNodes,0);
  assert.equal(guide.getAttribute('data-ytark-glass'),null);
  theme.destroy();
});

function watchPage({ settings, blur = true, height = 1080 } = {}) {
  const d=createDocument();d.body.className='WEB_PAGE_TYPE_WATCH';
  const toast=new FakeElement('yt-overlay-toast-renderer',d);d.body.appendChild(toast);
  const menu=new FakeElement('div',d);menu.setAttribute('class','ytLrOverlayPanelRendererContent');menu.__rectWidth=640;menu.__rectHeight=700;d.body.appendChild(menu);
  const video=new FakeElement('video',d);d.body.appendChild(video);
  const w={MutationObserver:FakeMutationObserver,requestAnimationFrame:fn=>1,cancelAnimationFrame:()=>{},innerWidth:1920,innerHeight:height,CSS:{supports:()=>blur}};
  const theme=createLiveAppearance({documentObject:d,windowObject:w,read:key=>settings[key]});
  return { d, toast, menu, video, theme };
}

test('the quality notice and player menus stay see-through on the watch page (4.5.1 painted them 92% opaque)', () => {
  const settings={liquidGlass:true,liquidGlassClarity:'clear'};
  const { toast, menu, video, theme }=watchPage({ settings });
  theme.apply();
  for (const node of [toast, menu]) {
    const color=node.style.getPropertyValue('background-color');
    const alpha=Number(color.match(/rgba\([^)]*,\s*([0-9.]+)\)/)[1]);
    assert.ok(alpha <= 0.4, `${node.tagName} should be clear glass, got ${color}`);
    assert.match(node.style.getPropertyValue('backdrop-filter'),/^blur\(\d+px\) saturate/);
    assert.equal(node.style.getPropertyValue('text-shadow'),'0 1px 2px rgba(0, 0, 0, 0.55)');
  }
  assert.equal(video.style.getPropertyValue('background-color'),'');
  assert.equal(video.style.getPropertyValue('backdrop-filter'),'');
  settings.liquidGlass=false;theme.apply();
  assert.equal(toast.style.getPropertyValue('text-shadow'),'');
  assert.equal(toast.style.getPropertyValue('background-color'),'');
  theme.destroy();
});

test('clarity levels order from clear to frosted and turning blur off strengthens the tint', () => {
  const alphaOf=(clarity, blur=true, liquidGlassBlur=true)=>{
    const settings={liquidGlass:true,liquidGlassClarity:clarity,liquidGlassBlur};
    const { menu, theme }=watchPage({ settings, blur });
    const d=menu.ownerDocument; d.body.className='WEB_PAGE_TYPE_BROWSE';
    theme.apply();
    const color=menu.style.getPropertyValue('background-color');
    const filter=menu.style.getPropertyValue('backdrop-filter');
    theme.destroy();
    return { alpha:Number(color.match(/([0-9.]+)\)$/)[1]), filter };
  };
  const clear=alphaOf('clear'), balanced=alphaOf('balanced'), frosted=alphaOf('frosted');
  assert.ok(clear.alpha < balanced.alpha && balanced.alpha < frosted.alpha);
  const unsupported=alphaOf('balanced', false);
  assert.equal(unsupported.filter,'none');
  assert.ok(unsupported.alpha >= 0.8, 'no blur means a stronger tint so text underneath cannot double');
  const switchedOff=alphaOf('balanced', true, false);
  assert.equal(switchedOff.filter,'none');
  assert.equal(switchedOff.alpha, unsupported.alpha);
  assert.equal(alphaOf('nonsense').alpha, balanced.alpha);
});

test('the pause dock follows the live progress bar and is cleared on opt-out', () => {
  const settings={liquidGlass:true,liquidGlassPlayerDock:true};
  const { d, theme }=watchPage({ settings });
  const bar=new FakeElement('ytlr-progress-bar',d);bar.__rectWidth=1700;bar.__rectHeight=8;
  bar.getBoundingClientRect=()=>({ width:1700, height:8, top:864, left:110 });
  d.body.appendChild(bar);
  theme.apply();
  // 864 - 15% of 1080 = 702 -> 65% of the height.
  assert.equal(d.documentElement.style.getPropertyValue('--ytark-dock-top'),'65%');
  assert.equal(theme.status().dock,true);
  settings.liquidGlassPlayerDock=false;theme.apply();
  assert.equal(d.documentElement.style.getPropertyValue('--ytark-dock-top'),'');
  settings.liquidGlassPlayerDock=true;theme.apply();
  assert.equal(d.documentElement.style.getPropertyValue('--ytark-dock-top'),'65%');
  theme.destroy();
  assert.equal(d.documentElement.style.getPropertyValue('--ytark-dock-top'),'');
});

test('reduced transparency gets a solid surface and no blur', () => {
  const settings={liquidGlass:true};
  const { menu, theme }=watchPage({ settings });
  const w2={MutationObserver:FakeMutationObserver,innerWidth:1920,innerHeight:1080,CSS:{supports:()=>true},matchMedia:()=>({matches:true})};
  theme.destroy();
  const reduced=createLiveAppearance({documentObject:menu.ownerDocument,windowObject:w2,read:key=>settings[key]});
  reduced.apply();
  assert.equal(menu.style.getPropertyValue('background-color'),'rgb(20, 24, 32)');
  assert.equal(menu.style.getPropertyValue('backdrop-filter'),'none');
  reduced.destroy();
});
