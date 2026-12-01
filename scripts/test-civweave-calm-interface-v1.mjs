import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const settings=read('public/app/settings-gateway-v317.js');
const declutter=read('public/app/working-campus-home-declutter-v1.js');
const relocation=read('public/app/working-campus-home-relocation-v441.js');
const onboarding=read('public/app/new-user-onboarding-v1.js');

function fixture(t){
  const dom=new JSDOM('<!doctype html><html data-civweave-system="civweave"><head></head><body><main class="app"><header class="top"><button id="brand-home">Civweave</button></header><aside class="guide"><div class="guide-foot"><button data-cw-onboarding-replay>Tour</button></div></aside></main><nav id="cw-themed-system-nav"><div class="cw-nav-utilities"></div></nav></body></html>',{url:'https://civweave.test/app/working-campus-v440.html',runScripts:'outside-only'});
  const {window}=dom,queued=[];
  t.after(()=>window.close());
  Object.defineProperty(window.document,'readyState',{value:'complete',configurable:true});
  window.setTimeout=fn=>{queued.push(fn);return queued.length};
  window.requestAnimationFrame=fn=>{queued.push(fn);return queued.length};
  window.matchMedia=()=>({matches:false,addEventListener(){}});
  let theme='system',themeChanges=0,downloads=0;
  window.CivweavePlatformExperienceV160={theme:()=>theme,cycleTheme(){themeChanges++;theme='dark';return theme}};
  window.CivweaveDownloadsLaunchV243={open(){downloads++;return true}};
  window.CivweaveBrowserPackPwaImportV1={version:'1.3.2-test',ensureBridge(){}};
  window.CivweavePersistentShellActionsV1={ensureMounted(){return true}};
  return {window,queued,get themeChanges(){return themeChanges},get downloads(){return downloads}};
}

test('Settings starts with everyday preferences and keeps technical setup behind an explicit disclosure',t=>{
  const app=fixture(t);app.window.eval(settings);
  const layer=app.window.CivweaveSettingsV320.open(),form=layer.querySelector('form');
  assert.equal(form.dataset.activeSettingsTab,'app-device');
  assert.equal(form.querySelector('[data-settings-tab-panel="app-device"]').hidden,false);
  assert.equal(form.querySelector('[data-settings-tab-panel="general"]').hidden,true);
  const advanced=form.querySelector('[data-settings-advanced]');
  assert.ok(advanced,'Provider and model setup must have a deliberate disclosure');
  assert.equal(advanced.open,false);
  for(const selector of ['[name="worldMode"]','[name="route"]','[name="apiKey"]','[data-mobile-gguf-panel]'])assert.ok(advanced.querySelector(selector));
  assert.ok(form.querySelector('[data-settings-tab-panel="app-device"] [data-cw-language-settings]'));
  for(let i=0;i<app.queued.length&&i<20;i++)app.queued[i]();
  assert.equal(app.window.document.scripts.length,0,'Opening everyday preferences must not load AI or membership modules');
});

test('App preferences delegate theme and downloads to their existing owners',t=>{
  const app=fixture(t);app.window.eval(settings);
  const layer=app.window.CivweaveSettingsV320.open();
  layer.querySelector('[data-settings-theme]').click();
  assert.equal(app.themeChanges,1);
  assert.match(layer.querySelector('[data-settings-theme]').textContent,/Dark/);
  layer.querySelector('[data-settings-downloads]').click();
  assert.equal(app.downloads,1);
  assert.equal(layer.hidden,true);
});

test('reopening Settings announces everyday preferences before optional model subscribers run',t=>{
  const app=fixture(t);app.window.eval(settings);
  const api=app.window.CivweaveSettingsV320,layer=api.open();
  layer.querySelector('[data-settings-tab="local-models"]').click();
  api.close();
  let announcedTab='';
  app.window.addEventListener('civweave:model-settings-opened',()=>{announcedTab=layer.querySelector('form').dataset.activeSettingsTab});
  api.open();
  assert.equal(announcedTab,'app-device','Subscribers must not receive a stale model-tab request when opening everyday preferences');
});

test('Settings keeps keyboard focus inside the active view and returns to its original launcher after provider setup',t=>{
  const app=fixture(t),doc=app.window.document;app.window.eval(settings);
  const api=app.window.CivweaveSettingsV320,launcher=doc.getElementById('brand-home');
  launcher.focus();const layer=api.open(launcher),close=layer.querySelector('[data-close]');
  assert.equal(doc.activeElement,close,'Opening Settings must move focus into its dialog');
  close.dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));
  assert.equal(doc.activeElement,layer.querySelector('[data-cw-language-option="ja"]'),'Reverse Tab skips the hidden technical panels');
  doc.activeElement.dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
  assert.equal(doc.activeElement,close,'The last visible control wraps to the close button');
  layer.querySelector('[data-settings-tab="general"]').click();
  const summary=layer.querySelector('[data-settings-advanced]>summary');summary.focus();
  summary.dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
  assert.equal(doc.activeElement,close,'A closed Advanced disclosure must not put its inputs into the focus cycle');
  layer.querySelector('[data-cw-setup-openai]').focus();api.openForProvider('openai');
  assert.equal(doc.activeElement,layer.querySelector('[name="apiKey"]'));
  api.close();assert.equal(doc.activeElement,launcher,'Provider setup within Settings must preserve the external return target');
});

test('explicit provider setup opens the existing advanced form without saving a key or changing a route',t=>{
  const app=fixture(t);app.window.eval(settings);
  const before=app.window.localStorage.length;
  const layer=app.window.CivweaveSettingsV320.openForProvider('openai'),form=layer.querySelector('form');
  assert.equal(form.dataset.activeSettingsTab,'general');
  assert.equal(form.querySelector('[data-settings-advanced]').open,true);
  assert.equal(form.elements.namedItem('route').value,'openai-compatible');
  assert.equal(form.elements.namedItem('apiKey').value,'');
  assert.equal(form.elements.namedItem('consent').checked,false);
  assert.equal(app.window.localStorage.length,before,'Opening a provider form must not activate it');
});

test('campus composition keeps one App settings tab and no floating duplicate Guild or Map row',t=>{
  const app=fixture(t);app.window.eval(settings);app.window.eval(declutter);app.window.eval(relocation);
  const layer=app.window.CivweaveSettingsV320.open();
  assert.equal(layer.querySelectorAll('[data-settings-tab="app-device"]').length,1);
  assert.equal(layer.querySelectorAll('[data-settings-tab="app"]').length,0);
  assert.equal(app.window.document.querySelectorAll('#cw-civweave-primary-actions-v1,#cw-civweave-primary-actions-v441').length,0);
  app.window.CivweaveHomeDeclutterV1.openSettingsApp();
  assert.equal(layer.querySelector('form').dataset.activeSettingsTab,'app-device');
});

test('the home menu holds existing discovery controls once and preserves their original behavior',t=>{
  const app=fixture(t),doc=app.window.document;
  const tour=doc.querySelector('[data-cw-onboarding-replay]');let visits=0;
  tour.addEventListener('click',()=>{visits++;assert.equal(doc.getElementById('cw-working-campus-home-menu-v1').hidden,true,'Close the menu before its existing Tour handler runs')});
  doc.querySelector('.guide-foot').insertAdjacentHTML('beforeend','<a href="/app/clear-signal-v1.html">Clear Signal</a>');
  doc.querySelector('main.app>header.top').insertAdjacentHTML('beforeend','<a class="cw-family-safety-link" href="/app/family-guardian-v1.html">Family safety</a>');
  doc.querySelector('main.app').insertAdjacentHTML('beforeend','<div class="work-head"><a href="/app/persistent-system-shell-v1.html?system=civweave&amp;nativePage=reader&amp;installed=1" target="_top">Read Maggieverse</a></div>');
  app.window.eval(declutter);
  const menu=doc.getElementById('cw-working-campus-home-menu-v1');
  assert.equal(menu.querySelector('[data-cw-onboarding-replay]'),tour,'Move the existing control instead of creating a competing launcher');
  assert.equal(menu.querySelectorAll('[data-cw-home-menu-item]').length,4);
  assert.equal(doc.querySelector('main.app [data-cw-onboarding-replay]'),null);
  app.window.CivweaveHomeDeclutterV1.openMenu();tour.click();
  assert.equal(visits,1);
  assert.equal(menu.querySelector('[data-cw-home-menu-item="reader"]').target,'_top');
});

test('the optional illustrated tour advances without an API choice and leaves AI settings untouched',t=>{
  const app=fixture(t);let choices=0;
  app.window.CivweaveSettingsV320={needsAISetup:()=>true,chooseLocalOnly(){choices++}};
  app.window.eval(onboarding);
  assert.equal(app.window.CivweaveNewUserOnboardingV1.status().open,false);
  app.window.document.querySelector('[data-cw-onboarding-replay]').click();
  app.window.document.querySelector('[data-cw-onboarding-next]').click();
  assert.equal(app.window.CivweaveNewUserOnboardingV1.status().step,1);
  assert.equal(choices,0,'Continuing the tour must not silently choose or persist an AI mode');
  assert.equal(app.window.document.querySelectorAll('.cw-onboarding-avatar').length,1,'Keep the illustrated guide tour');
});

test('the installer keeps deliberate downloads management open while ordinary visits enter Civweave',()=>{
  const script=read('public/app/index.html').match(/<script>\s*([\s\S]*?)\s*<\/script>/)?.[1];
  function enter(query){let redirected=null;const context={URL,URLSearchParams,location:{origin:'https://guild.example',search:query,replace:value=>{redirected=value}}};vm.runInNewContext(script,context);return redirected}
  for(const query of ['?manage=downloads','?manage=1','?install=1','?offline=1'])assert.equal(enter(query),null,query+' must remain an explicit maintenance choice');
  assert.equal(new URL(enter('')).pathname,'/app/working-campus-v440.html');
});
