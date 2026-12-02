import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('public/app/intent-arena-v1.js'),campus='/app/working-campus-v440';
const door='?version=1.0.167&source=web-root-browser-first-v1';
const installed='?installed=1&version=1.0.167&source=pwa-start-v450-bounded-worker-refresh&navigation=five-system-direct-navigation-v1&settingsRecovery=v339';
function fixture(t,query=door,{seen=false,navType='navigate'}={}){
  const dom=new JSDOM('<body><main><button id="brand-home">Home</button></main>',{url:'https://civweave.test'+campus+query,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,document=w.document, activate=[];
  t.after(()=>w.close());
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.performance.getEntriesByType=()=>[{type:navType}];
  if(seen)w.sessionStorage.setItem('civweave.intent-arena.seen.v1','1');
  w.CivweaveFamilyNavigationV178={activateFeature:(...args)=>{activate.push(args);return true}};
  w.fetch=()=>assert.fail('The intro must not fetch a service or spend a credit.');
  let i=0,now=0;const raf=new Map(),timers=new Map();
  w.requestAnimationFrame=fn=>{raf.set(++i,fn);return i};
  w.cancelAnimationFrame=id=>raf.delete(id);
  w.setTimeout=fn=>{timers.set(++i,fn);return i};
  w.clearTimeout=id=>timers.delete(id);
  const frame=ms=>{now+=ms;const jobs=[...raf.values()];raf.clear();jobs.forEach(fn=>fn(now))};
  const advanceCue=()=>{const jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn())};
  w.eval(source);
  return{w,document,activate,frame,advanceCue,q:selector=>document.querySelector(selector)};
}

test('normal browser and installed cold doors open once; root deep links and reload stay direct',t=>{
  for(const params of [door,installed])assert.equal(fixture(t,params).q('dialog').open,true);
  for(const [query,opts] of [[door,{seen:true}],[door,{navType:'reload'}],[door,{navType:'back_forward'}],[door+'&feature=quest',{}],[door+'#quest',{}],['',{}]])assert.equal(fixture(t,query,opts).q('dialog'),null);
});

test('the selected guide faces Lari; 10 through 1 then Round 1, Go! dispatches selected Play once',t=>{
  const {q,frame,advanceCue,activate}=fixture(t);
  q('[data-arena-guide="living-school"]').click();
  assert.equal(q('.cw-arena-player').textContent,'Moss'); assert.equal(q('.cw-arena-opponent').textContent,'Lari');
  assert.equal(q('.cw-arena-round').hidden,false);
  assert.equal(q('.cw-intent-tiles').children.length,6);
  const play=q('[data-cw-intent="play"]');play.click();assert.equal(play.getAttribute('aria-pressed'),'true');
  frame(16);
  for(let i=10;i>=1;i--){assert.equal(q('[data-arena-clock]').textContent,String(i));frame(1000)}
  assert.equal(q('[data-arena-clock]').textContent,'Round 1, Go!');
  assert.deepEqual(activate,[]);
  advanceCue();
  assert.deepEqual(activate,[['living-school','arcade']]);
  assert.equal(q('dialog'),null);
});

test('pause freezes countdown, intent can be cleared, and no intent leaves Weaveling home',t=>{
  const {q,frame,advanceCue,activate}=fixture(t);
  q('[data-arena-guide="anarchadia"]').click();
  frame(16);frame(2000);assert.equal(q('[data-arena-clock]').textContent,'8');
  q('[data-arena-pause]').click();frame(6000);assert.equal(q('[data-arena-clock]').textContent,'8');
  q('[data-arena-pause]').click();frame(16);frame(1000);assert.equal(q('[data-arena-clock]').textContent,'7');
  const track=q('[data-cw-intent="track"]');track.click();track.click();
  q('[data-arena-go]').click();advanceCue();assert.deepEqual(activate,[]);assert.equal(q('dialog'),null);
});

test('skip clears the native dialog and permits explicit replay; intent deck routes to existing owners',t=>{
  const {w,q,activate}=fixture(t);
  q('[data-arena-skip]').click();assert.equal(q('dialog'),null);assert.equal(w.document.activeElement.id,'brand-home');
  assert.equal(w.CivweaveIntentArenaV1.open(),true);q('[data-arena-skip]').click();
  for(const id of ['track','learn','do','give','participate','play'])assert.equal(w.CivweaveIntentArenaV1.act(id),true);
  assert.deepEqual(activate,[['civweave','quest'],['living-school','continue'],['cerbanimo','mission-room'],['fellowfare','market'],['anarchadia','proposals'],['civweave','arcade']]);
});

test('both working campuses load the shared intent owner and brand menu at a matching revision',()=>{
  for(const name of ['working-campus-v156.html','working-campus-v440.html']){
    const html=read('public/app/'+name);
    assert.match(html,/intent-arena-v1\.css\?v=1\.0\.0/);
    assert.match(html,/intent-arena-v1\.js\?v=1\.0\.0/);
    assert.match(html,/working-campus-home-declutter-v1\.js\?v=1\.4\.0-intent-first/);
    assert.ok(html.indexOf('intent-arena-v1.js?')<html.indexOf('working-campus-home-declutter-v1.js?'));
  }
  const css=read('public/app/intent-arena-v1.css');
  assert.match(css,/prefers-reduced-motion:reduce/);
});
