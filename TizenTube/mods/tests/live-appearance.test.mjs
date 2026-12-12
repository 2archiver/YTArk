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
  // OLED + glass, Balanced clarity, blur supported: clear near-black glass
  // with only a light blur (4.6.0's 24px blur was laggy on a real TV).
  assert.equal(guide.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.44)');
  assert.equal(guide.style.getPropertyValue('backdrop-filter'),'blur(8px)');
  assert.match(guide.style.getPropertyValue('box-shadow'),/inset 0 1px 0 rgba\(255, 255, 255, 0.55\)/);
  assert.equal(guide.getAttribute('data-ytark-glass'),'true');
  assert.equal(guide.style.getPropertyValue('box-sizing'),'');
  assert.equal(guide.style.getPropertyValue('border-top-width'),'');
  assert.equal(tabList.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.44)');
  assert.equal(tab.style.getPropertyValue('background-color'),'rgba(255, 255, 255, 0.18)');
  assert.equal(tab.style.getPropertyValue('backdrop-filter'),'none');
  assert.equal(tab.style.getPropertyValue('box-sizing'),'');
  // Side-panel pop-ups off the player (YTArk Settings) keep the 4.6.0 look
  // the owner asked to keep: 24px blur, 0.42 tint (+0.08 OLED), big rim.
  assert.equal(boundedPanel.style.getPropertyValue('background-color'),'rgba(0, 0, 0, 0.5)');
  assert.equal(boundedPanel.style.getPropertyValue('backdrop-filter'),'blur(24px) saturate(175%) brightness(0.94)');
  assert.match(boundedPanel.style.getPropertyValue('box-shadow'),/0 1rem 2\.5rem rgba\(0, 0, 0, 0\.32\)/);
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

test('the quality notice and player menus are clear tint with no blur on the watch page, as in 4.4.3', () => {
  const settings={liquidGlass:true,liquidGlassClarity:'clear'};
  const { toast, menu, video, theme }=watchPage({ settings });
  theme.apply();
  for (const node of [toast, menu]) {
    const color=node.style.getPropertyValue('background-color');
    const alpha=Number(color.match(/rgba\([^)]*,\s*([0-9.]+)\)/)[1]);
    assert.ok(alpha <= 0.3, `${node.tagName} should be clear glass, got ${color}`);
    // Blur over the separate video surface read as a solid box on the TV.
    assert.equal(node.style.getPropertyValue('backdrop-filter'),'none');
    assert.equal(node.style.getPropertyValue('text-shadow'),'0 1px 2px rgba(0, 0, 0, 0.55)');
  }
  assert.equal(video.style.getPropertyValue('background-color'),'');
  assert.equal(video.style.getPropertyValue('backdrop-filter'),'');
  settings.liquidGlass=false;theme.apply();
  assert.equal(toast.style.getPropertyValue('text-shadow'),'');
  assert.equal(toast.style.getPropertyValue('background-color'),'');
  theme.destroy();
});

test('clarity levels order from clear to frosted and a missing blur keeps the glass clear', () => {
  const alphaOf=(clarity, blur=true, liquidGlassBlur=true)=>{
    const settings={liquidGlass:true,liquidGlassClarity:clarity,liquidGlassBlur};
    // The toast: side panels off the player keep the 4.6.0 recipe (below).
    const { toast, theme }=watchPage({ settings, blur });
    const d=toast.ownerDocument; d.body.className='WEB_PAGE_TYPE_BROWSE';
    theme.apply();
    const color=toast.style.getPropertyValue('background-color');
    const filter=toast.style.getPropertyValue('backdrop-filter');
    theme.destroy();
    return { alpha:Number(color.match(/([0-9.]+)\)$/)[1]), filter };
  };
  const clear=alphaOf('clear'), balanced=alphaOf('balanced'), frosted=alphaOf('frosted');
  assert.ok(clear.alpha < balanced.alpha && balanced.alpha < frosted.alpha);
  const unsupported=alphaOf('balanced', false);
  assert.equal(unsupported.filter,'none');
  assert.equal(unsupported.alpha, balanced.alpha, 'no blur must not turn glass into a solid box (4.6.0 went to 84%)');
  assert.equal(balanced.filter,'blur(6px)');
  const switchedOff=alphaOf('balanced', true, false);
  assert.equal(switchedOff.filter,'none');
  assert.equal(switchedOff.alpha, unsupported.alpha);
  assert.equal(alphaOf('nonsense').alpha, balanced.alpha);
});

test('the YTArk Settings pop-up off the player keeps the 4.6.0 glass the owner liked', () => {
  const look=(clarity, blur=true)=>{
    const settings={liquidGlass:true,liquidGlassClarity:clarity};
    const { d, menu, theme }=watchPage({ settings, blur });
    d.body.className='WEB_PAGE_TYPE_BROWSE';theme.apply();
    const result={ color:menu.style.getPropertyValue('background-color'), filter:menu.style.getPropertyValue('backdrop-filter') };
    d.body.className='WEB_PAGE_TYPE_WATCH';theme.apply();
    result.watchFilter=menu.style.getPropertyValue('backdrop-filter');
    theme.destroy();
    return result;
  };
  assert.deepEqual(look('balanced'),{ color:'rgba(16, 20, 28, 0.42)', filter:'blur(24px) saturate(175%) brightness(0.94)', watchFilter:'none' });
  assert.equal(look('clear').filter,'blur(18px) saturate(175%) brightness(0.94)');
  assert.equal(look('frosted').color,'rgba(16, 20, 28, 0.58)');
  assert.deepEqual(look('balanced', false),{ color:'rgba(16, 20, 28, 0.84)', filter:'none', watchFilter:'none' });
});

test('the player bar needs no runtime measuring and the balanced watch tint stays clear', () => {
  const settings={liquidGlass:true,liquidGlassPlayerDock:true};
  const { d, menu, theme }=watchPage({ settings });
  theme.apply();
  assert.equal(theme.status().dock,true);
  assert.equal(d.documentElement.style.getPropertyValue('--ytark-dock-top'),'');
  assert.equal(menu.style.getPropertyValue('background-color'),'rgba(16, 20, 28, 0.34)');
  settings.liquidGlassPlayerDock=false;theme.apply();
  assert.equal(theme.status().dock,false);
  theme.destroy();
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
