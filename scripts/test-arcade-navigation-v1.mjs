import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const navigation=read('public/app/themed-system-nav-v178.js');
const shell=read('public/app/persistent-system-shell-v1.js');
const systems=['civweave','living-school','cerbanimo','fellowfare','anarchadia'];

function fixture(t,{persistent=false,arcade=true}={}){
  const dom=new JSDOM(`<!doctype html><html data-civweave-system="civweave"><head></head><body>${persistent?'<iframe id="cw-persistent-system-stage"></iframe><div id="cw-persistent-system-loading"></div><div id="cw-persistent-system-error"></div>':''}</body></html>`,{url:`https://civweave.test/app/${persistent?'persistent-system-shell-v1.html?system=civweave':'working-campus-v440.html'}`,runScripts:'outside-only'});
  const {window}=dom,opened=[];
  t.after(()=>window.close());
  Object.defineProperty(window.document,'readyState',{value:'complete',configurable:true});
  window.setTimeout=()=>0;window.setInterval=()=>0;
  window.requestAnimationFrame=callback=>{callback();return 0};
  window.CivweaveSubsystemAvatarStateV347={all:()=>({})};
  if(arcade)window.CivweaveArcadeV1={open(system,options){opened.push({system,returnFocus:options.returnFocus});window.dispatchEvent(new window.CustomEvent('civweave:arcade-opened',{detail:{system}}));return true},close(){window.dispatchEvent(new window.CustomEvent('civweave:arcade-closed'));return true}};
  if(persistent)window.eval(shell);
  window.eval(navigation);
  const lane=system=>window.document.querySelector(`#cw-themed-system-nav [data-system="${system}"]`);
  const pointer=(node,type,x,y)=>node.dispatchEvent(new window.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y}));
  return {window,opened,lane,pointer,api:window.CivweaveFamilyNavigationV178};
}

test('all five mascot shortcuts expose the same arcade without loading it at boot',t=>{
  const {window,api,lane}=fixture(t,{arcade:false});
  for(const system of systems){
    assert.ok(api.quickActions(system).some(action=>action.id==='arcade'));
    assert.match(lane(system).getAttribute('aria-label'),/slide up.*arcade/i);
    assert.match(lane(system).getAttribute('aria-keyshortcuts'),/ArrowUp/);
  }
  assert.equal(window.document.querySelector('script[src*="arcade-v1"]'),null);
  assert.equal(window.document.querySelector('script[src*="cw-reward-ledger-v2"]'),null);
});

test('upward drag opens the selected mascot arcade and suppresses the following shell click',async t=>{
  const {window,opened,lane,pointer}=fixture(t,{persistent:true});
  const target=lane('living-school'),frame=window.document.getElementById('cw-persistent-system-stage'),initial=frame.src;
  pointer(target,'pointerdown',100,600);pointer(target,'pointermove',103,530);pointer(target,'pointerup',103,530);
  await Promise.resolve();await Promise.resolve();
  target.click();
  assert.equal(opened.length,1);assert.equal(opened[0].system,'living-school');
  assert.equal(opened[0].returnFocus,target);
  assert.equal(frame.src,initial,'a gesture-generated click must not navigate the embedded system');
  assert.ok(target.classList.contains('is-arcade-open'));
  window.CivweaveArcadeV1.close();
  assert.equal(target.classList.contains('is-arcade-open'),false);
});

test('horizontal, short, and cancelled drags do not open an arcade',async t=>{
  const {opened,lane,pointer}=fixture(t),target=lane('civweave');
  pointer(target,'pointerdown',100,600);pointer(target,'pointermove',170,596);pointer(target,'pointerup',170,596);
  pointer(target,'pointerdown',100,600);pointer(target,'pointermove',101,580);pointer(target,'pointerup',101,580);
  pointer(target,'pointerdown',100,600);pointer(target,'pointermove',100,520);pointer(target,'pointercancel',100,520);
  await Promise.resolve();assert.equal(opened.length,0);
  assert.equal(target.classList.contains('is-arcade-dragging'),false);
  assert.equal(target.style.getPropertyValue('--cw-mascot-lift'),'');
});

test('keyboard and explicit menu controls open the arcade without changing lanes',async t=>{
  const {window,opened,lane,api}=fixture(t,{persistent:true}),target=lane('cerbanimo');
  target.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
  await Promise.resolve();await Promise.resolve();
  assert.equal(opened.at(-1)?.system,'cerbanimo');
  window.CivweaveArcadeV1.close();
  api.openQuickMenu('fellowfare');
  window.document.querySelector('[data-cw-nav-feature="arcade"]').click();
  await Promise.resolve();await Promise.resolve();
  assert.equal(opened.at(-1)?.system,'fellowfare');
  assert.equal(window.CivweavePersistentSystemShellV1.current(),'civweave');
});

test('Guild tasks opens the canonical tracker and secondary tools stay in the shortcut menu',t=>{
  const {window,api}=fixture(t,{persistent:true});
  for(const feature of ['guild-tasks','survival','collective'])assert.ok(api.quickActions('civweave').some(action=>action.id===feature));
  api.openQuickMenu('civweave');window.document.querySelector('[data-cw-nav-feature="guild-tasks"]').click();
  const target=new URL(window.document.getElementById('cw-persistent-system-stage').src);
  assert.equal(target.pathname,'/app/civweave-guild-quest-v1.html');
  assert.equal(target.searchParams.get('embed'),'1');
});

test('a regular tap still navigates once through the persistent shell',t=>{
  const {window,opened,lane}=fixture(t,{persistent:true});lane('anarchadia').click();
  assert.equal(window.CivweavePersistentSystemShellV1.current(),'anarchadia');
  assert.match(window.document.getElementById('cw-persistent-system-stage').src,/anarchadia-console-v139/);
  assert.equal(opened.length,0);
});

test('persistent shell capture delegates every More Map picture to the shared map owner',t=>{
  const {window,api}=fixture(t,{persistent:true}),frame=window.document.getElementById('cw-persistent-system-stage');
  const initialFrame=frame.src,initialUrl=window.location.href;
  let mapCalls=0;
  window.CivweavePersistentShellActionsV1={openMap(){mapCalls++;return true}};
  for(const system of systems){
    api.openQuickMenu(system);
    const menu=window.document.getElementById('cw-themed-system-nav-menu');
    menu.querySelector('details').open=true;
    menu.querySelector('[data-cw-nav-feature="map"]').click();
    assert.equal(menu.hidden,true,'the shared menu closes after activation');
  }
  assert.equal(mapCalls,systems.length,'capture must reach the existing map action exactly once per click');
  const directMap=window.document.querySelector('[data-cw-nav-direct="map"]');
  assert.ok(directMap?.querySelector('img[src*="map-symbol"]'),'Guild Map needs an explicit global compass control');
  assert.match(directMap.getAttribute('aria-label'),/map/i);
  directMap.click();
  assert.equal(mapCalls,systems.length+1,'the direct tile delegates to the same map owner exactly once');
  assert.equal(frame.src,initialFrame,'Map must not navigate a realm to an unsupported map feature');
  assert.equal(window.location.href,initialUrl,'Map delegation must not create a bogus realm history entry');
  assert.ok(window.CivweavePersistentSystemShellV1.sharedQuickFeatures.includes('map'));
});

test('persistent shell capture keeps Read on its native reader page',t=>{
  const {window,api}=fixture(t,{persistent:true});
  api.openQuickMenu('civweave');
  const menu=window.document.getElementById('cw-themed-system-nav-menu');
  menu.querySelector('details').open=true;
  menu.querySelector('[data-cw-nav-feature="reader"]').click();
  const target=new URL(window.document.getElementById('cw-persistent-system-stage').src);
  assert.equal(target.pathname,'/app/maggieverse-reader.html');
  assert.equal(target.searchParams.get('embed'),'1');
  assert.equal(target.searchParams.get('persistentShell'),'1');
  assert.equal(target.searchParams.get('feature'),null,'Reader is a native page, not a campus feature');
  assert.equal(new URL(window.location.href).searchParams.get('nativePage'),'reader');
});

test('arcade assets are packaged for optional offline play',()=>{
  const manifest=JSON.parse(read('public/app/offline-package-v208.json'));
  for(const path of ['/app/arcade-v1.js','/app/arcade-v1.css'])assert.ok([...manifest.seeds,...manifest.assets].includes(path),path);
});

test('picture controls expose Play and Tasks without a reading-dependent gesture',async t=>{
  const {window,opened}=fixture(t,{persistent:true});
  const play=window.document.querySelector('[data-cw-nav-direct="arcade"]');
  const tasks=window.document.querySelector('[data-cw-nav-direct="guild-tasks"]');
  for(const control of [play,tasks]){
    assert.ok(control,'an everyday action must have a direct control');
    assert.ok(control.querySelector('img'),'the action needs recognizable artwork');
    assert.ok(control.getAttribute('aria-label'));
  }
  play.click();await Promise.resolve();await Promise.resolve();
  assert.equal(opened.at(-1)?.system,'civweave');
  window.CivweaveArcadeV1.close();tasks.click();
  assert.match(window.document.getElementById('cw-persistent-system-stage').src,/civweave-guild-quest-v1/);
});

test('shortcut pictures keep clear accessible names and read only after an explicit request',async t=>{
  const {window,api}=fixture(t),spoken=[];
  window.CivweaveGuideVoiceV1={speak:async(text,options)=>{spoken.push({text,options});return true}};
  api.openQuickMenu('civweave');
  assert.deepEqual(spoken,[],'opening navigation must stay quiet');
  const menu=window.document.getElementById('cw-themed-system-nav-menu');
  for(const system of systems){
    api.openQuickMenu(system);
    const signs=new Set();
    for(const control of menu.querySelectorAll('[data-cw-nav-feature]')){
      const image=control.querySelector('img'),glyph=control.querySelector('svg.cw-nav-pictogram');
      assert.ok(image||glyph,control.textContent);
      if(image)assert.equal(image.getAttribute('alt'),'');
      if(glyph)assert.equal(glyph.getAttribute('aria-hidden'),'true');
      const sign=image?.getAttribute('src')||glyph?.querySelector('path')?.getAttribute('d');
      assert.ok(sign,control.textContent);
      assert.ok(!signs.has(sign),`${system}: ${control.textContent} must not repeat the previous action's artwork`);
      signs.add(sign);
      assert.ok(control.getAttribute('aria-label'),control.textContent);
    }
  }
  assert.deepEqual(spoken,[],'moving between shortcut menus stays quiet');
  menu.querySelector('[data-cw-nav-listen]').click();await Promise.resolve();
  assert.equal(spoken.length,1);assert.equal(spoken[0].options.explicit,true);
  assert.equal(menu.hidden,false,'listening should leave the pictures available');
});
