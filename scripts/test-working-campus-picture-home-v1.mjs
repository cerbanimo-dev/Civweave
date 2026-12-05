import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');
const source=[1,2,3,4,5].map(index=>read(`app/working-campus-v156.part${index}.txt`)).join('');
const campusKey='civweave.working-campus.v1',ledgerKey='civweave.intentions.v127';
function fixture(t,pathname='/app/working-campus-v440.html'){
  const dom=new JSDOM(read('app/working-campus-v440.html'),{url:`https://civweave.test${pathname}?version=hosted-fixture`,runScripts:'outside-only'}),w=dom.window;
  t.after(()=>w.close());
  Object.defineProperty(w.document,'readyState',{value:'complete',configurable:true});
  w.structuredClone=structuredClone;w.requestAnimationFrame=fn=>{fn();return 1};w.setTimeout=()=>0;w.setInterval=()=>0;w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.CivweaveProgressiveDisclosureV1={};w.CivweaveGuideWorkspaceV242={openWindow(){}};
  w.fetch=()=>assert.fail('Opening picture navigation must not request generation or a server.');
  w.CivweaveModelRuntime={generate:()=>assert.fail('Opening picture navigation must not infer.')};
  w.eval(source);
  return{w,workspace:w.document.getElementById('workspace')};
}

test('the quiet home offers three named pictures and opens the existing intention input on demand',t=>{
  const {w,workspace}=fixture(t),choices=[...workspace.querySelectorAll('[data-campus-home-choice]')];
  assert.equal(choices.length,3);
  for(const control of choices){assert.ok(control.querySelector('img[alt=""]'));assert.ok(control.getAttribute('aria-label'));}
  const panel=workspace.querySelector('#cw-home-wish-panel'),make=workspace.querySelector('[data-campus-wish-open]');
  assert.equal(panel.hidden,true);assert.equal(make.getAttribute('aria-expanded'),'false');
  assert.equal(w.localStorage.getItem(ledgerKey),null);
  make.click();assert.equal(panel.hidden,false);assert.equal(make.getAttribute('aria-expanded'),'true');
  assert.equal(w.document.activeElement.id,'wish-input');
  w.document.getElementById('wish-input').value='Make a tiny garden';w.document.getElementById('submit-wish').click();
  const state=JSON.parse(w.localStorage.getItem(campusKey));assert.equal(state.wish,'Make a tiny garden');assert.equal(state.stage,'profile');assert.equal(state.plan,null);
  assert.equal(w.localStorage.getItem(ledgerKey),null);
});

test('the Task board picture delegates to the selected task flow without generating work',t=>{
  const {w,workspace}=fixture(t),choices=[];
  w.CivweaveIntentArenaV1={act:id=>{choices.push(id);return true}};
  const task=workspace.querySelector('[data-campus-task-board]');
  assert.ok(task?.querySelector('img[alt=""]'));assert.match(task.getAttribute('aria-label'),/task/i);
  task.click();assert.deepEqual(choices,['tasks']);
  assert.equal(w.localStorage.getItem(ledgerKey),null);
});

test('the Saved picture opens the existing library and keeps the exact saved Quest',t=>{
  const {w,workspace}=fixture(t),plan={id:'picture-existing-quest',title:'Our small garden',wish:'Grow herbs',outcome:'Herbs in a pot',state:'review',createdAt:'2026-11-30T12:00:00Z',updatedAt:'2026-11-30T12:00:00Z',paths:[],governance:null};
  w.localStorage.setItem(ledgerKey,JSON.stringify([{id:plan.id,kind:'weave-plan',plan,state:'review'}]));
  workspace.querySelector('[data-campus-home-view="library"]').click();assert.equal(w.CivweaveWorkingCampusV156.currentView(),'library');
  const open=workspace.querySelector('[data-load="picture-existing-quest"]');assert.ok(open);open.click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem(campusKey)).plan,plan);assert.deepEqual(JSON.parse(w.localStorage.getItem(ledgerKey))[0].plan,plan);
});

for(const pathname of ['/app/working-campus-v440.html','/app/working-campus-v440','/app/working-campus-v156.html','/app/working-campus-v156'])test(`the picture menu keeps Guild work and visible focus on ${pathname}`,t=>{
  const {w}=fixture(t,pathname);const selected=[];w.CivweaveIntentArenaV1={tiles:()=>'<div class="cw-intent-tiles"><button data-cw-intent="launch">Launch a Guild</button><button data-cw-intent="manage">Manage Guild</button><button data-cw-intent="tasks">Task board</button></div>',act:id=>{selected.push(id);return true}};w.eval(read('app/working-campus-home-declutter-v1.js'));
  const brand=w.document.getElementById('brand-home');brand.focus();brand.click();
  const menu=w.document.getElementById('cw-working-campus-home-menu-v1'),tools=menu.querySelector('[data-cw-home-tools]');
  assert.equal(menu.hidden,false,'The same picture menu must open after the host removes the .html suffix.');
  assert.equal(brand.getAttribute('aria-label'),'Open Civweave menu');
  assert.ok(tools);assert.equal(tools.open,false);assert.equal(menu.querySelector('[data-cw-onboarding-replay]'),null);
  for(const control of menu.querySelectorAll('.cw-home-menu-action'))assert.ok(control.querySelector('img[alt=""]'));
  assert.ok(tools.contains(menu.querySelector('[data-cw-home-action="settings"]')));assert.equal(menu.querySelector('[data-cw-home-support]'),null);assert.equal(menu.querySelector('[data-cw-home-action="intro"]'),null);assert.equal(menu.querySelector('a[href*="story.html"]'),null);
  const summary=tools.querySelector('summary');summary.focus();summary.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
  assert.equal(w.document.activeElement,menu.querySelector('button'));
  menu.querySelector('[data-cw-intent="manage"]').click();assert.deepEqual(selected,['manage']);assert.equal(menu.hidden,true);assert.equal(w.document.activeElement,brand);
  brand.click();menu.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));assert.equal(menu.hidden,true);assert.equal(w.document.activeElement,brand);
});

test('the Journal disclosure keeps reports available and Talk delegates to the existing guide',t=>{
  const {w}=fixture(t),calls=[];w.CivweaveGuideChatSurfaceV350={canonicalOwner:true,openWindow:(...args)=>{calls.push(args);return true}};
  w.eval(read('app/weaveling-hub-v233.js'));
  const hub=w.document.getElementById('weaveling-hub-v233'),journal=()=>hub.querySelector('[data-campus-journal]');
  assert.ok(journal());assert.equal(journal().open,false);assert.ok(journal().contains(hub.querySelector('.wh233-thread')));
  assert.ok(journal().contains(w.document.getElementById('export-button')));
  w.document.querySelector('[data-campus-guide-open]').click();assert.equal(calls.length,1);assert.equal(calls[0][0],'civweave');assert.equal(calls[0][1].focus,true);
  journal().open=true;w.CivweaveWeavelingHubV233.reportAgent({id:'kept-report',title:'A real local report',body:'The existing report owner keeps this record.'});
  assert.equal(journal().open,true);assert.match(journal().textContent,/A real local report/);
  assert.equal(JSON.parse(w.localStorage.getItem('civweave.agent-reports.v1'))[0].id,'kept-report');assert.equal(w.localStorage.getItem(ledgerKey),null);
});
