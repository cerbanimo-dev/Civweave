import assert from 'node:assert/strict';
import test from 'node:test';
import {editLanes,projectLanes,readTaskLaneLayout,orderTaskRows} from '../public/app/shared/task-lane-organizer-v1.mjs';
const rows=[{id:'a',title:'Pack bag',lane:'tasks'},{id:'b',title:'Read five pages',lane:'learning'},{id:'c',title:'Set table',lane:'tasks'}];
const ids=(r,lane)=>r.filter(x=>x.lane===lane).map(x=>x.id);

test('moves a card up and across without editing authoritative task content',()=>{
 const local=editLanes(rows,[],{type:'move',id:'c',lane:'tasks',before:'a'});
 assert.deepEqual(ids(projectLanes(rows,local),'tasks'),['c','a']);
 const next=editLanes(rows,local,{type:'move',id:'a',lane:'learning',before:'b'});
 assert.deepEqual(ids(projectLanes(rows,next),'learning'),['a','b']);
 assert.deepEqual(rows.map(x=>x.lane),['tasks','learning','tasks']);
 assert.ok(next.every(x=>Object.keys(x).sort().join(',')==='id,lane,priority'));
});
test('priority cycles Later, Soon, Now and back without reordering',()=>{
 let raw=[];
 for(const code of ['soon','now','later']){
  raw=editLanes(rows,raw,{type:'priority',id:'a'});
  const snapshot=projectLanes(rows,raw);
  assert.equal(snapshot[0].priority,code);
  assert.deepEqual(snapshot.map(x=>x.id),['a','b','c']);
 }
});
test('preferences do not create tasks, expose unlisted cards or lose paged metadata',()=>{
 const saved=[{id:'off-page',lane:'learning',priority:'now',title:'Do not trust title'},{id:'a',lane:'learning',priority:'very-high'}];
 assert.equal(projectLanes(rows,saved).some(x=>x.id==='off-page'),false);
 assert.equal(editLanes(rows,saved,{id:'off-page',type:'priority'}),null);
 assert.equal(editLanes(rows,saved,{id:'a',type:'move',lane:'tasks',before:'b'}),null);
 const clean=editLanes(rows,saved,{id:'a',type:'priority'});
 assert.deepEqual(clean.at(-1),{id:'off-page',lane:'learning',priority:'now'});
});

test('the actual board uses saved order and priority without changing task content or scope',()=>{
 const scope='fictional-member';
 const store=new Map([['civweave.task-lane-layout.v1:'+encodeURIComponent(scope),JSON.stringify([{id:'c',lane:'learning',priority:'now'},{id:'a',lane:'tasks',priority:'soon'},{id:'private-task',lane:'tasks',priority:'now'}])]]);
 const storage={getItem:key=>store.get(key)||null};
 const original=structuredClone(rows),layout=readTaskLaneLayout(scope,storage);
 const ordered=orderTaskRows(rows,layout);
 assert.deepEqual(ordered.map(x=>x.id),['c','a','b']);
 assert.equal(ordered[0].displayPriority,'now');assert.equal(ordered[0].displayLane,'learning');
 assert.equal(ordered[0].lane,'tasks','display preferences do not rewrite the task');
 assert.deepEqual(rows,original);
 assert.deepEqual(readTaskLaneLayout('other-member',storage),[]);
 assert.deepEqual(readTaskLaneLayout(scope,{getItem:()=>'{broken'}),[]);
 assert.deepEqual(readTaskLaneLayout(scope,{getItem:()=>{throw new Error('no storage')}}),[]);
});
