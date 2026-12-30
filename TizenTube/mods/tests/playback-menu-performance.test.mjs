import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { extractAssignedFunctions } from '../utils/assignedFunctions.js';
import { patchPlaybackMenu } from '../ui/playbackMenu.js';
const buttonItem = (title, icon, commands) => ({ compactLinkRenderer:{ title, icon,
  serviceEndpoint:{ commandExecutorCommand:{commands} } } });
test('reopening a cached playback menu does not grow rows or duplicate actions', () => {
  const items = [{compactLinkRenderer:{icon:{iconType:'VIDEO_QUALITY'}}},
    {compactLinkRenderer:{icon:{iconType:'SLOW_MOTION_VIDEO'},subtitle:{simpleText:'Speed'}}}];
  for(let i=0;i<100;i++) {
    assert.equal(patchPlaybackMenu(items,{buttonItem,t:x=>x,pip:true}),true);
    assert.equal(items.length,6);
    const ids=items.map(x=>x.compactLinkRenderer?.itemId).filter(Boolean);
    assert.equal(new Set(ids).size,4);
  }
  patchPlaybackMenu(items,{buttonItem,t:x=>x,pip:false});
  assert.equal(items.length,5);
  assert.equal(items.some(x=>x.compactLinkRenderer?.itemId==='ytark-playback-enter_pip'),false);
  assert.equal(patchPlaybackMenu(undefined,{buttonItem,t:x=>x}),false);
});
test('the Speed row is patched under both the old and the current YouTube TV icon', () => {
  for (const iconType of ['SLOW_MOTION_VIDEO', 'SPEEDOMETER']) {
    const items = [{compactLinkRenderer:{icon:{iconType},subtitle:{simpleText:'Speed'}}}];
    patchPlaybackMenu(items,{buttonItem,t:x=>x});
    const speed = items.find(x=>x.compactLinkRenderer?.icon?.iconType===iconType);
    assert.equal(speed.compactLinkRenderer.subtitle.simpleText,'player.withTizenTube');
    assert.equal(speed.compactLinkRenderer.serviceEndpoint.signalAction.customAction.action,'TT_SPEED_SETTINGS_SHOW');
  }
});
test('player constructor AST is parsed once across repeated control construction', () => {
  function Original() {
    this.settings=function(){return [{type:'TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS'},
      {type:'TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION'}];};
    this.previous=function(){return 'skipNextButton skipPreviousButton';};
    this.next=function(){return 'skipPreviousButton skipNextButton';};
    this.engagement=function(){return ['props.data.engagementActions'];};
  }
  let parses=0;
  const source=readFileSync(new URL('../ui/customUI.js',import.meta.url),'utf8').replace(/^import .*;\s*$/gm,'');
  const window={_yttv:{Original}};
  vm.runInNewContext(source,{window,document:{readyState:'complete',querySelector:()=>({})},console,
    setTimeout:()=>{throw new Error('unexpected poll');},
    extractAssignedFunctions:code=>{parses++;return extractAssignedFunctions(code);},
    configRead:key=>['enablePatchingVideoPlayer','enableMPButton','enableSpeedControlsButton','enablePreviousNextButtons'].includes(key),
    ButtonRenderer:()=>({}),t:x=>x});
  assert.notEqual(window._yttv.Original,Original);
  for(let i=0;i<100;i++)new window._yttv.Original();
  assert.equal(parses,1);
});

test('waiting for the player controls to load searches each app function once', () => {
  let reads=0; const polls=[];
  const plain=index=>{const fn=function(){};fn.toString=()=>{reads++;return `function(){return ${index}}`;};return fn;};
  const _yttv={}; for(let i=0;i<500;i++)_yttv[`f${i}`]=plain(i);
  const source=readFileSync(new URL('../ui/customUI.js',import.meta.url),'utf8').replace(/^import .*;\s*$/gm,'');
  const run=patching=>{polls.length=0;vm.runInNewContext(source,{window:{_yttv},document:{readyState:'complete',querySelector:()=>({})},console,
    setTimeout:fn=>polls.push(fn),extractAssignedFunctions,configRead:key=>key==='enablePatchingVideoPlayer'&&patching,ButtonRenderer:()=>({}),t:x=>x});};
  run(true);
  for(let i=0;i<20;i++)polls.shift()();
  assert.equal(reads,500,'not 500 again on every poll');
  assert.equal(polls.length,1,'still waiting');
  function Controls(){this.settings=function(){return [{type:'TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS'},{type:'TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION'}];};}
  _yttv.late=Controls; polls.shift()();
  assert.notEqual(_yttv.late,Controls,'a class that loads later is still found');
  assert.equal(polls.length,0);
  run(false);
  assert.equal(polls.length,0,'with player patching off nothing is searched at all');
});
