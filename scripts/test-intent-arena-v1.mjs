import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('public/app/intent-arena-v1.js'),campus='/app/working-campus-v440';
const door='?version=1.0.172&source=web-root-browser-first-v1';
const installed='?installed=1&version=1.0.172&source=pwa-start-v450-bounded-worker-refresh&navigation=five-system-direct-navigation-v1&settingsRecovery=v339';
function fixture(t,query=door,{seen=false,navType='navigate',available=true}={}){
  const dom=new JSDOM('<body><main><button id="brand-home">Home</button></main>',{url:'https://civweave.test'+campus+query,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,document=w.document,activate=[],contexts=[];
  t.after(()=>w.close());
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.performance.getEntriesByType=()=>[{type:navType}];
  if(seen)w.sessionStorage.setItem('civweave.intent-arena.seen.v1','1');
  if(available)w.CivweaveFamilyNavigationV178={
    setTaskContext:value=>{contexts.push(JSON.parse(JSON.stringify(value)));return true},
    activateFeature:(...args)=>{activate.push(args);return true}
  };
  w.fetch=()=>assert.fail('Choosing a workflow must not create a Guild, call AI or publish a task.');
  w.eval(source);
  return{w,document,activate,contexts,q:selector=>document.querySelector(selector)};
}

test('cold browser and installed entry offer a choice; reload, previous visits and exact deep links stay direct',t=>{
  for(const params of [door,installed])assert.equal(fixture(t,params).q('dialog').open,true);
  for(const [query,opts] of [[door,{seen:true}],[door,{navType:'reload'}],[door,{navType:'back_forward'}],[door+'&feature=quest',{}],[door+'&task=task-1',{}],[door+'#quest',{}],['',{}]])assert.equal(fixture(t,query,opts).q('dialog'),null);
});

test('the entry offers guild launch, management, tasks and maker workflows, without a timer or required game',t=>{
  const {q,activate,contexts}=fixture(t);
  assert.equal(q('#cw-arena-title').textContent,'What are you here to do?');
  assert.deepEqual([...q('.cw-intent-tiles').children].map(node=>node.dataset.cwIntent),['launch','manage','tasks','make','learn','help','vote','contribute']);
  assert.equal(q('[data-arena-clock], [data-arena-guide], [data-cw-intent="play"]'),null);
  assert.deepEqual(activate,[]);assert.deepEqual(contexts,[]);
});

test('each choice immediately selects its own ordered navigation and delegates exactly once',t=>{
  for(const [id,feature,systems] of [
    ['launch','guild-launch',['civweave']],
    ['manage','guild-manage',['civweave']],
    ['tasks','guild-tasks',['civweave','cerbanimo']]
  ]){
    const {q,activate,contexts}=fixture(t);
    q('[data-cw-intent="'+id+'"]').click();
    assert.deepEqual(activate,[['civweave',feature]]);
    assert.equal(contexts[0].kind,id);assert.deepEqual(contexts[0].systems,systems);
    assert.equal(q('dialog'),null);
  }
});

test('unready navigation keeps a visible retryable choice without falsely completing setup',t=>{
  const {w,q,activate}=fixture(t,door,{available:false});
  q('[data-cw-intent="manage"]').click();
  assert.equal(q('dialog').open,true);assert.match(q('[data-arena-status]').textContent,/ready|loading|again/i);
  assert.deepEqual(activate,[]);
  w.CivweaveFamilyNavigationV178={setTaskContext:()=>true,activateFeature:()=>true};
  q('[data-cw-intent="manage"]').click();assert.equal(q('dialog'),null);
});

test('closing is reversible and an unknown choice performs no action',t=>{
  const {w,q,activate,contexts}=fixture(t);
  q('[data-arena-close]').click();assert.equal(q('dialog'),null);
  assert.equal(w.document.activeElement.id,'brand-home');
  assert.equal(w.CivweaveIntentArenaV1.open(),true);
  assert.equal(w.CivweaveIntentArenaV1.act('play'),false);
  assert.equal(w.CivweaveIntentArenaV1.act('unknown'),false);
  assert.deepEqual(activate,[]);assert.deepEqual(contexts,[]);
  q('dialog').dispatchEvent(new w.Event('cancel',{cancelable:true}));assert.equal(q('dialog'),null);
});

test('an asynchronous Guild drawer failure keeps the choice open and blocks duplicate launches',async t=>{
  const {w,q}=fixture(t);let release,calls=0;
  w.CivweaveFamilyNavigationV178.activateFeature=()=>{calls++;return new Promise(resolve=>{release=resolve})};
  q('[data-cw-intent="manage"]').click();
  assert.equal(q('dialog').open,true);assert.equal(q('[data-cw-intent="manage"]').disabled,true);
  q('[data-cw-intent="manage"]').click();assert.equal(calls,1);
  release(false);for(let i=0;i<5;i++)await Promise.resolve();
  assert.equal(q('dialog').open,true);assert.equal(q('[data-cw-intent="manage"]').disabled,false);
  assert.match(q('[data-arena-status]').textContent,/again|retry/i);
  w.CivweaveFamilyNavigationV178.activateFeature=()=>Promise.resolve(true);
  q('[data-cw-intent="manage"]').click();for(let i=0;i<5;i++)await Promise.resolve();
  assert.equal(q('dialog'),null);
});

test('both active campus entries load the guild workflow picker before their home menu',()=>{
  for(const name of ['working-campus-v156.html','working-campus-v440.html']){
    const html=read('public/app/'+name);
    assert.match(html,/intent-arena-v1\.css\?v=1\.1\.0-guild-workflows/);
    assert.match(html,/intent-arena-v1\.js\?v=1\.1\.0-guild-workflows/);
    assert.ok(html.indexOf('intent-arena-v1.js?')<html.indexOf('working-campus-home-declutter-v1.js?'));
  }
  const css=read('public/app/intent-arena-v1.css');
  assert.match(css,/min-height:44px/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css,/cw-arena-(fighter|lari|spark|clock)/);
});

 test('maker choices reuse existing cabinet features',t=>{for(const [id,system,feature] of [['make','cerbanimo','project-workbench'],['learn','living-school','continue'],['help','fellowfare','market'],['vote','anarchadia','governance'],['contribute','cerbanimo','quest']]){const {q,activate,contexts}=fixture(t);q('[data-cw-intent="'+id+'"]').click();assert.deepEqual(activate,[[system,feature]]);assert.equal(contexts[0].systems[0],system);assert.equal(new Set(contexts[0].systems).size,5);}});
