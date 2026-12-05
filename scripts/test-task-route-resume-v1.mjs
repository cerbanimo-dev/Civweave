import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const source=readFileSync(new URL('../public/app/persistent-system-shell-v1.js',import.meta.url),'utf8');
function browser(t,query='?system=civweave&nativePage=guild-quests&feature=guild-tasks'){
  const dom=new JSDOM('<div id="cw-persistent-system-loading"></div><div id="cw-persistent-system-error"></div><iframe id="cw-persistent-system-stage"></iframe>',{url:'https://civweave.test/app/persistent-system-shell-v1.html'+query,runScripts:'outside-only'}),w=dom.window;
  t.after(()=>w.close());Object.defineProperty(w.document,'readyState',{value:'complete'});
  w.setTimeout=()=>0;w.setInterval=()=>0;w.clearTimeout=()=>{};w.clearInterval=()=>{};
  let selected=null;w.CivweaveFamilyNavigationV178={syncCurrentSelection(){},getTaskContext:()=>selected};
  w.eval(source);
  return {w,frame:w.document.getElementById('cw-persistent-system-stage'),select(context){selected=context;w.dispatchEvent(new w.CustomEvent('civweave:navigation-task-changed',{detail:{context}}));}};
}
test('choosing a task updates the owning shell URL for refresh without reloading the working frame',t=>{
  const {w,frame,select}=browser(t),before=frame.src;
  select({kind:'guild-task',systems:['civweave','cerbanimo'],task:'guild-task:chosen',guild:'guild:chosen'});
  const url=new URL(w.location.href);
  assert.equal(url.searchParams.get('task'),'guild-task:chosen');assert.equal(url.searchParams.get('guild'),'guild:chosen');
  assert.equal(w.history.state.task,'guild-task:chosen');assert.equal(frame.src,before,'A preference must not interrupt the active task or trigger another read.');
  assert.equal(new URL(frame.dataset.cwExpectedHref).searchParams.get('task'),'guild-task:chosen','Frame health must follow the current task, not its previous selection.');
  const restarted=w.CivweavePersistentSystemShellV1.contentUrl('civweave',Object.fromEntries(url.searchParams));
  assert.equal(restarted.searchParams.get('task'),'guild-task:chosen');
  select(null);assert.equal(new URL(w.location.href).searchParams.has('task'),false);assert.equal(w.history.state.task,undefined);
  assert.equal(frame.src,before);
});
test('task preferences never replace an unrelated native page or accept arbitrary routes',t=>{
  const b=browser(t,'?system=anarchadia&nativePage=governance'),before=b.w.location.href;
  b.select({kind:'guild-task',task:'guild-task:chosen',guild:'guild:chosen'});assert.equal(b.w.location.href,before);
  const a=browser(t),initial=a.w.location.href;
  a.select({kind:'guild-task',task:'https://foreign.test/',guild:'guild:chosen'});assert.equal(a.w.location.href,initial);
});
test('tapping an open guide menu still navigates inside the shell with its exact task path',t=>{
  const {w,frame}=browser(t);let closed=0;
  w.CivweaveFamilyNavigationV178.taskOptions=()=>({weave:'quest:one',path:'learn:two'});
  w.CivweaveFamilyNavigationV178.closeQuickMenu=()=>{closed++};
  const nav=w.document.createElement('nav');nav.id='cw-themed-system-nav';
  nav.innerHTML='<a data-system="living-school" class="is-menu-open" href="/app/cabinets/living-school/index.html">Learn</a>';
  w.document.body.append(nav);
  const event=new w.MouseEvent('click',{bubbles:true,cancelable:true,button:0});nav.querySelector('a').dispatchEvent(event);
  assert.equal(event.defaultPrevented,true);
  assert.equal(new URL(w.location.href).searchParams.get('system'),'living-school');
  assert.equal(new URL(frame.src).searchParams.get('path'),'learn:two');assert.equal(closed,1);
});
