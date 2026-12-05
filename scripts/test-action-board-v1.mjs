import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import * as actionCore from '../public/app/shared/action-board-core-v1.mjs';
import * as laneModel from '../public/app/shared/task-lane-organizer-v1.mjs';
import {mergeSavedPlans,normalizeAction,normalizeStore,projectPlanActions,projectBoard,selectActions,questActionSelection} from '../public/app/shared/action-board-core-v1.mjs';

const NOW='2026-10-29T12:00:00.000Z';
const makePlan=()=>({id:'quest-garden',title:'Create a garden',state:'active',paths:[{
  id:'cerbanimo-path',realm:'cerbanimo',status:'active',progress:[0],
  steps:[
    {id:'find-site',title:'Find available site'},
    {id:'write-charter',title:'Draft the charter',dependsOn:['find-site'],minutes:30,energy:'low'},
    {id:'build-beds',title:'Build beds',dependsOn:['missing-evidence'],minutes:120}
  ]
}]});
test('saved Quest beats appear exactly once; completed beats never appear as actionable',()=>{
  const p=makePlan(),rows=projectPlanActions([p],NOW);
  assert.equal(rows.length,2);
  assert.equal(rows.find(x=>x.title==='Draft the charter').status,'next');
  assert.equal(rows.find(x=>x.title==='Build beds').status,'waiting');
  assert.match(rows.find(x=>x.title==='Build beds').reason,/Unknown dependency/);
  assert.equal(p.paths[0].progress[0],0,'projection never mutates canonical Quest progress');
});
test('review plans cannot be represented as ready-to-execute actions',()=>{
  const p=makePlan();p.state='review';
  assert.ok(projectPlanActions([p],NOW).every(x=>x.status==='waiting'));
});
test('ambiguous identifiers stay locked rather than guessing a dependency',()=>{
  const p=makePlan();
  p.paths[0].steps.push({id:'find-site',title:'Duplicate ref'});
  const rows=projectPlanActions([p],NOW);
  assert.match(rows.find(x=>x.title==='Draft the charter').reason,/Ambiguous dependency/);
});
test('canonical saved ledger is preferred over a stale campus copy',()=>{
  const canonical=makePlan(),stale={...canonical,state:'review'};
  const merged=mergeSavedPlans([{id:canonical.id,kind:'weave-plan',plan:canonical}],{plan:stale});
  assert.equal(merged.length,1);
  assert.equal(merged[0],canonical);
});
test('personal actions are separate from the Quest ledger and respect deferred start dates',()=>{
  const store={actions:[{id:'a',title:'Collect seeds',status:'next',startAt:'2026-11-01',minutes:10,energy:'low'},
    {id:'b',title:'Read seed guide',status:'next',minutes:20,energy:'medium'}]};
  const original=structuredClone(store);
  const result=projectBoard(store,[],NOW);
  assert.equal(result.find(x=>x.id==='a').status,'scheduled');
  assert.equal(result.find(x=>x.id==='b').status,'next');
  assert.deepEqual(store,original,'projection is read only');
  assert.deepEqual(selectActions(result,{view:'next',minutes:'15',energy:'low'}),[]);
  assert.equal(selectActions(result,{view:'scheduled'}).length,1);
});
test('focus is a view, not a second copy of an action',()=>{
  const p=makePlan();
  const key=projectPlanActions([p],NOW)[0].key;
  const store={actions:[{id:'x',title:'Water plants',status:'next',focus:true}],focusedQuestKeys:[key]};
  const board=projectBoard(store,[p],NOW);
  assert.equal(selectActions(board,{view:'focus'}).length,2);
  assert.equal(board.filter(x=>x.key===key).length,1);
});
test('normalization rejects corrupt and duplicate personal action ids',()=>{
  const items=normalizeStore({actions:[{id:'1',title:'One'},{id:'1',title:'Duplicate'},{id:'2',title:''},{id:'3',title:'Three',status:'imaginary'}]}).actions;
  assert.deepEqual(items.map(x=>x.id),['1','3']);
  assert.equal(items[1].status,'inbox');
  assert.equal(normalizeAction({status:'done',title:'Ok'},NOW).completedAt,NOW);
});


test('explicit Quest IDs keep Focus identity stable when beats are reordered',()=>{
  const p={id:'focus-quest',state:'active',paths:[{id:'path-one',status:'active',steps:[
    {id:'step-a',title:'First',status:'ready'},{id:'step-b',title:'Second',status:'ready'}]}]};
  const first=projectPlanActions([p],NOW).find(x=>x.title==='Second').key;
  p.paths[0].steps.reverse();
  assert.equal(projectPlanActions([p],NOW).find(x=>x.title==='Second').key,first);
});

test('selecting a board action resolves its exact current Quest path and step rather than the current campus',()=>{
 const p=makePlan(),other={id:'unrelated-quest',state:'active',paths:[{id:'other-path',steps:['Other task']}]};
 const key=projectPlanActions([p],NOW).find(x=>x.title==='Draft the charter').key;
 const target=questActionSelection([other,p],key,NOW);
 assert.equal(target.questId,p.id);assert.equal(target.pathId,'cerbanimo-path');assert.equal(target.stepIndex,1);assert.equal(target.stepId,'write-charter');
 p.paths[0].steps.reverse();
 const moved=questActionSelection([other,p],key,NOW);assert.equal(moved.stepIndex,1);assert.equal(moved.stepId,'write-charter');
 p.paths[0].steps.splice(1,1);
 assert.equal(questActionSelection([other,p],key,NOW),null,'deleted selected work cannot fall back to another task');
 assert.equal(questActionSelection([p],'personal:manual',NOW),null);
});

test('Action Board opening preserves exact selection and focus after its dialog closes',async()=>{
 const dom=new JSDOM('<!doctype html><html><body><button id="launcher">Actions</button></body></html>',{url:'https://civweave.test/app/working-campus-v440.html',runScripts:'outside-only'}),win=dom.window;
 try{
  Object.assign(win,actionCore,laneModel);
  win.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  win.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'))};
  const plan=makePlan();win.localStorage.setItem(actionCore.INTENTIONS_KEY,JSON.stringify([{kind:'weave-plan',id:plan.id,plan}]));
  const calls=[];win.CivweaveWorkingCampusV156={openQuest:()=>{throw new Error('Generic current Quest must never be selected')}};
  win.CivweaveSharedReviewSurfaceV234={handleMapAction:detail=>{calls.push(detail);const focus=win.document.createElement('li');focus.tabIndex=-1;focus.dataset.exactTask=detail.stepId;win.document.body.append(focus);focus.focus();return true}};
  const source=(await readFile(new URL('../public/app/action-board-v1.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
  win.eval(source);win.CivweaveActionBoardV1.open(win.document.querySelector('#launcher'));
  win.document.querySelector('[data-cw-ab-action="open-quest"]').click();
  assert.equal(calls.length,1);assert.equal(calls[0].questId,'quest-garden');assert.equal(calls[0].pathId,'cerbanimo-path');assert.equal(calls[0].stepId,'write-charter');assert.equal(calls[0].stepIndex,1);
  assert.equal(win.document.activeElement.dataset.exactTask,'write-charter');
  win.CivweaveActionBoardV1.open();const control=win.document.querySelector('[data-cw-ab-action="open-quest"]');
  win.localStorage.setItem(actionCore.INTENTIONS_KEY,'[]');control.click();
  assert.equal(calls.length,1);assert.match(win.document.querySelector('.cw-ab-status').textContent,/no longer available/);
 }finally{win.close()}
});
