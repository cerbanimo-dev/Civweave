import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const navigation=read('public/app/themed-system-nav-v178.js');
const shell=read('public/app/persistent-system-shell-v1.js');
const actions=read('public/app/persistent-shell-actions-v1.js');
const systems=['civweave','living-school','cerbanimo','fellowfare','anarchadia'];
const defaultOrder=['civweave','cerbanimo','living-school','fellowfare','anarchadia'];
const contextKey='civweave.navigation-task.v1';
const plain=value=>JSON.parse(JSON.stringify(value));

function fixture(t,{persistent=false,context=null,selectedGuild=null}={}){
  const dom=new JSDOM(`<!doctype html><html data-civweave-system="civweave"><head></head><body>${persistent?'<iframe id="cw-persistent-system-stage"></iframe><div id="cw-persistent-system-loading"></div><div id="cw-persistent-system-error"></div>':''}</body></html>`,{url:`https://civweave.test/app/${persistent?'persistent-system-shell-v1.html?system=civweave':'working-campus-v440.html'}`,runScripts:'outside-only'});
  const {window}=dom,opened=[],observers=[];
  const Observer=window.MutationObserver;window.MutationObserver=class extends Observer{constructor(callback){super(callback);observers.push(this)}};
  t.after(()=>{for(const observer of observers)observer.disconnect();window.close()});
  Object.defineProperty(window.document,'readyState',{value:'complete',configurable:true});
  window.setTimeout=()=>0;window.setInterval=()=>0;
  window.requestAnimationFrame=callback=>{callback();return 0};
  window.CivweaveSubsystemAvatarStateV347={all:()=>({})};
  window.CivweaveArcadeV1={open(system){opened.push(system);return true},close(){return true}};
  window.CivweaveSystemRoutesV227={urlFor(system,options={}){const paths={civweave:'working-campus-v440.html','living-school':'cabinets/living-school/index.html',cerbanimo:'realm-console-v140.html',fellowfare:'fellowfare-cabinet-v144.html',anarchadia:'anarchadia-console-v139.html'},url=new URL('/app/'+paths[system],window.location.origin);url.searchParams.set('system',system);for(const[key,value]of Object.entries(options))if(value)url.searchParams.set(key,value);return url}};
  if(context!==null)window.sessionStorage.setItem(contextKey,typeof context==='string'?context:JSON.stringify(context));
  if(selectedGuild)window.localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify(selectedGuild));
  if(persistent)window.eval(shell);
  window.eval(navigation);
  window.eval(actions);
  const lane=system=>window.document.querySelector(`#cw-themed-system-nav [data-system="${system}"]`);
  const order=()=>[...window.document.querySelectorAll('#cw-themed-system-nav > [data-system]')].map(node=>node.dataset.system);
  const pointer=(node,type,x,y)=>node.dispatchEvent(new window.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y}));
  return {window,opened,lane,order,pointer,api:window.CivweaveFamilyNavigationV178};
}

test('guild launch exposes all five guide tiles and four direct management controls',t=>{
  const {window,api,order}=fixture(t);
  assert.deepEqual(order(),defaultOrder);
  assert.equal(api.getTaskContext(),null);
  const utilities=window.document.querySelector('.cw-nav-utilities');
  assert.deepEqual([...utilities.querySelectorAll('button')].map(node=>node.dataset.cwPersistentAction||node.dataset.cwNavDirect),['guilds','guild-tasks','map','settings']);
  for(const control of utilities.querySelectorAll('button')){assert.ok(control.querySelector('img[alt=""]'));assert.ok(control.getAttribute('aria-label'));}
  assert.equal(window.document.querySelector('[data-cw-nav-direct="arcade"]'),null);
  assert.equal(window.document.querySelector('script[src*="arcade-v1"]'),null);
  assert.equal(window.document.querySelector('script[src*="cw-reward-ledger-v2"]'),null);
});

test('task selection changes the actual DOM and focus order without touching Quest authority',t=>{
  const {window,api,order}=fixture(t);
  window.localStorage.setItem('civweave.intentions.v127','preserve-canonical-quest');
  assert.equal(api.setTaskContext({kind:'quest',id:'quest-a:work-b',systems:['fellowfare','living-school','cerbanimo','civweave'],weave:'quest-a',path:'work-b',paths:{fellowfare:'materials', 'living-school':'learn-b',cerbanimo:'work-b'}}),true);
  assert.deepEqual(order(),['fellowfare','living-school','cerbanimo','civweave','anarchadia']);
  assert.deepEqual(plain(api.taskOptions('anarchadia')),{});
  const links=[...window.document.querySelectorAll('#cw-themed-system-nav > a')];
  assert.deepEqual(links.map(link=>link.querySelector('.cw-task-sequence')?.textContent),['1','2','3','4','5']);
  assert.equal(links.some(link=>link.getAttribute('tabindex')==='-1'),false);
  assert.equal(window.localStorage.getItem('civweave.intentions.v127'),'preserve-canonical-quest');
  assert.deepEqual(plain(api.taskOptions('living-school')),{weave:'quest-a',path:'learn-b'});
  assert.deepEqual(plain(api.taskOptions('cerbanimo')),{weave:'quest-a',path:'work-b'});
  assert.equal(new URL(links[0].href).searchParams.get('path'),'materials');
  assert.equal(new URL(links[1].href).searchParams.get('weave'),'quest-a');
});

test('reload restores bounded IDs and lane order, never user content or permission fields',t=>{
  const first=fixture(t);
  first.api.setTaskContext({kind:'quest',id:'q1:p1',systems:['living-school','civweave'],weave:'q1',path:'p1',title:'Private manuscript',token:'never-store',complete:true,paths:{'living-school':'p1',unknown:'ignore'}});
  const saved=first.window.sessionStorage.getItem(contextKey);
  assert.doesNotMatch(saved,/Private|never-store|complete|unknown/);
  const second=fixture(t,{context:saved});
  assert.deepEqual(second.order(),['living-school','civweave','cerbanimo','fellowfare','anarchadia']);
  assert.deepEqual(plain(second.api.taskOptions('fellowfare')),{});
  assert.deepEqual(plain(second.api.taskOptions('living-school')),{weave:'q1',path:'p1'});
  assert.equal(second.window.localStorage.getItem(contextKey),null);
});

test('invalid and stale selected task metadata resets to the full default rail',t=>{
  for(const context of ['not-json',{kind:'unknown',systems:['civweave']},{kind:'quest',systems:['living-school','not-a-tool']},{kind:'quest',systems:['living-school','living-school']},{kind:'quest',systems:[]},{kind:'quest',id:'<script>',systems:['civweave']},{kind:'guild-task',task:'t1',guild:'https://first-guild.test',systems:['civweave']}]){
    const {window,api,order}=fixture(t,{context});
    assert.equal(api.getTaskContext(),null);assert.deepEqual(order(),defaultOrder);assert.equal(window.sessionStorage.getItem(contextKey),null);
  }
  const {api,order}=fixture(t);api.setTaskContext({kind:'tasks',id:'valid',systems:['living-school']});
  assert.equal(api.setTaskContext({kind:'quest',id:'x'.repeat(500),systems:['civweave']}),false);
  assert.deepEqual(order(),defaultOrder);
});

test('changing or signing out of the active Guild clears its scoped navigation context',t=>{
  const {window,api,order}=fixture(t,{selectedGuild:{origin:'https://first-guild.test',nodeId:'first'}});
  assert.equal(api.setTaskContext({kind:'guild-task',id:'task-one',task:'task-one',guild:'first',systems:['living-school','civweave']}),true);
  assert.deepEqual(plain(api.taskOptions('living-school')),{task:'task-one',guild:'first'});
  window.localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify({origin:'https://second-guild.test',nodeId:'second'}));
  window.dispatchEvent(new window.CustomEvent('civweave:host-node-selected'));
  assert.equal(api.getTaskContext(),null);assert.deepEqual(order(),defaultOrder);
  api.setTaskContext({kind:'tasks',systems:['living-school']});
  window.dispatchEvent(new window.CustomEvent('civweave:capacity-session-cleared'));
  assert.equal(api.getTaskContext(),null);assert.equal(window.sessionStorage.getItem(contextKey),null);
});

test('clearing task context preserves guide focus and closes its shortcut menu',t=>{
  const {window,api,lane}=fixture(t);
  api.setTaskContext({kind:'quest',systems:['living-school','civweave']});
  lane('living-school').focus();api.clearTaskContext();
  assert.equal(window.document.activeElement,lane('living-school'));
  api.setTaskContext({kind:'quest',systems:['living-school','civweave']});
  api.openQuickMenu('living-school');
  assert.equal(window.document.activeElement.getAttribute('role'),'menuitem');
  api.clearTaskContext();
  assert.equal(window.document.activeElement,lane('living-school'),'A hidden old shortcut menu must not retain keyboard focus');
  assert.equal(window.document.getElementById('cw-themed-system-nav-menu').hidden,true);
});

test('Guild selection changes from another document update visible tools and anchor targets immediately',t=>{
  const {window,api,order}=fixture(t,{selectedGuild:{origin:'https://first-guild.test',nodeId:'first'}});
  api.setTaskContext({kind:'guild-task',id:'task-one',task:'task-one',guild:'first',systems:['living-school','civweave']});
  const selected=JSON.stringify({origin:'https://second-guild.test',nodeId:'second'});
  window.localStorage.setItem('civweave.host-node.selection.v1',selected);
  window.dispatchEvent(new window.StorageEvent('storage',{key:'civweave.host-node.selection.v1',newValue:selected,storageArea:window.localStorage}));
  assert.deepEqual(order(),defaultOrder);
  assert.equal(api.getTaskContext(),null);
  for(const link of window.document.querySelectorAll('#cw-themed-system-nav > a'))assert.equal(new URL(link.href).searchParams.get('task'),null);
  api.setTaskContext({kind:'guild-task',id:'task-two',task:'task-two',guild:'second',systems:['living-school','civweave']});
  window.localStorage.removeItem('civweave.host-node.selection.v1');
  window.dispatchEvent(new window.StorageEvent('storage',{key:'civweave.host-node.selection.v1',newValue:null,storageArea:window.localStorage}));
  assert.equal(api.getTaskContext(),null);assert.deepEqual(order(),defaultOrder);
});

test('a selected path never leaks into another prerequisite tool',t=>{
  const {api}=fixture(t);
  api.setTaskContext({kind:'quest',weave:'q1',path:'selected-step',systems:['living-school','cerbanimo','civweave']});
  assert.deepEqual(plain(api.taskOptions('living-school')),{weave:'q1'});
  assert.deepEqual(plain(api.taskOptions('cerbanimo')),{weave:'q1'});
  assert.deepEqual(plain(api.taskOptions('anarchadia')),{});
});

test('guide shortcuts and gestures keep unrelated optional features out of the Guild workflow',async t=>{
  const {window,opened,api,lane,pointer}=fixture(t);
  for(const system of systems){
    assert.equal(api.quickActions(system).some(action=>['arcade','survival','collective','reader','inbox'].includes(action.id)),false);
  }
  const target=lane('cerbanimo');
  pointer(target,'pointerdown',100,600);pointer(target,'pointermove',100,520);pointer(target,'pointerup',100,520);
  target.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
  await Promise.resolve();assert.deepEqual(opened,[]);
  assert.doesNotMatch(target.getAttribute('aria-label'),/arcade/i);
  api.openQuickMenu('cerbanimo');
  assert.equal(window.document.querySelector('[data-cw-nav-feature="arcade"]'),null);
  assert.ok(window.document.querySelector('[data-cw-nav-feature="guild-tasks"]'));
});

test('direct Guild tasks and Map call the existing owners exactly once',t=>{
  const {window,api}=fixture(t,{persistent:true});let maps=0;
  window.CivweavePersistentShellActionsV1={openMap(){maps++;return true}};
  api.setTaskContext({kind:'guild-task',id:'task-9',task:'task-9',guild:'guild-one',systems:['cerbanimo','civweave']});
  window.document.querySelector('[data-cw-nav-direct="map"]').click();assert.equal(maps,1);
  window.document.querySelector('[data-cw-nav-direct="guild-tasks"]').click();
  const target=new URL(window.document.getElementById('cw-persistent-system-stage').src);
  assert.equal(target.pathname,'/app/civweave-guild-quest-v1.html');
  assert.equal(target.searchParams.get('embed'),'1');
  assert.equal(target.searchParams.get('task'),'task-9');
  assert.equal(target.searchParams.get('guild'),'guild-one');
  window.document.querySelector('#cw-themed-system-nav > [data-system="civweave"]').click();
  const returned=new URL(window.document.getElementById('cw-persistent-system-stage').src);
  assert.equal(returned.pathname,'/app/civweave-guild-quest-v1.html');assert.equal(returned.searchParams.get('task'),'task-9');
});

test('Guild management waits for its existing drawer and reports a failed open without claiming success',async t=>{
  const {window,api}=fixture(t);let finish,opens=0;
  window.CivweavePersistentShellActionsV1={openGuilds(){opens++;return new Promise(resolve=>{finish=resolve})}};
  const pending=api.activateFeature('civweave','guild-manage');
  assert.equal(typeof pending?.then,'function','The task picker must be able to wait for the existing drawer');
  await Promise.resolve();assert.equal(opens,1);
  finish(false);assert.equal(await pending,false);
  assert.match(window.document.querySelector('.cw-nav-feedback').textContent,/could not open/i);
  window.CivweavePersistentShellActionsV1={openGuilds:async()=>{throw Error('offline')}};
  assert.equal(await api.activateFeature('civweave','guild-manage'),false);
  window.CivweavePersistentShellActionsV1={openGuilds:async()=>true};
  assert.equal(await api.activateFeature('civweave','guild-manage'),true);
  assert.equal(window.document.querySelector('.cw-nav-feedback').hidden,true);
});

test('Settings is an explicit direct action owned by the existing shared gateway',t=>{
  const {window}=fixture(t);let opens=0;
  window.CivweaveSettingsV320={open(){opens++;return true}};
  window.document.querySelector('[data-cw-nav-direct="settings"]').click();
  assert.equal(opens,1);
});

test('picture menus preserve accessible names and speak only on explicit request',async t=>{
  const {window,api}=fixture(t),spoken=[];
  window.CivweaveGuideVoiceV1={speak:async(text,options)=>{spoken.push({text,options});return true}};
  api.setTaskContext({kind:'quest',systems});
  for(const system of systems){
    api.openQuickMenu(system);
    const menu=window.document.getElementById('cw-themed-system-nav-menu');
    for(const control of menu.querySelectorAll('[data-cw-nav-feature]')){
      assert.ok(control.querySelector('img[alt=""],svg[aria-hidden="true"]'),control.textContent);
      assert.ok(control.getAttribute('aria-label'),control.textContent);
    }
  }
  assert.deepEqual(spoken,[]);
  window.document.querySelector('[data-cw-nav-listen]').click();await Promise.resolve();
  assert.equal(spoken.length,1);assert.equal(spoken[0].options.explicit,true);
  assert.doesNotMatch(spoken[0].text,/game|arcade|survival|collective/i);
});
