import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('public/app/persistent-system-context-v1.js','utf8');
const start=source.indexOf('function switchContext('),end=source.indexOf('function bindNav(',start);
assert.ok(start>=0&&end>start);
const systems=['civweave','living-school','cerbanimo','fellowfare','anarchadia'];
let selected='civweave',open=false,stored='civweave',host='civweave',requested='',calls=[],synced=[],events=[];
const api={state:()=>({activeSystem:selected,open}),switchGuide(system,options){calls.push({system,options});selected=system;open=options.open;}};
const {applyPending,switchContext}=new Function('clean','valid','remember','chat','syncSelection','hostSystem','emit','pending','requestedContext',source.slice(start,end)+'\nreturn {applyPending,switchContext};')(
  value=>String(value||'').trim().toLowerCase(),value=>systems.includes(value),
  system=>{stored=system;return true},()=>api,system=>{synced.push(system);return true},()=>host,
  (system,source)=>events.push({system,source}),()=>stored,()=>requested
);
assert.equal(applyPending('startup'),true);assert.equal(calls.length,0);assert.equal(open,false);
for(let i=0;i<5;i++)assert.equal(applyPending('repair'),true);
assert.equal(calls.length,0,'Repeated launch/ready reconciliation must not materialize or render chat');
stored='living-school';assert.equal(applyPending('guide-ready'),true);
assert.deepEqual(calls.at(-1),{system:'living-school',options:{open:false,focus:false}});assert.equal(open,false);
open=true;stored='cerbanimo';assert.equal(applyPending('pageshow'),true);
assert.deepEqual(calls.at(-1),{system:'cerbanimo',options:{open:true,focus:false}});
const count=calls.length;assert.equal(applyPending('duplicate-ready'),true);assert.equal(calls.length,count);assert.equal(open,true);
assert.equal(switchContext('fellowfare',{source:'user',open:true,focus:true}),true);
assert.deepEqual(calls.at(-1),{system:'fellowfare',options:{open:true,focus:true}});
stored='invalid';assert.equal(applyPending(),false);
assert.ok(synced.length>=8);assert.ok(events.length>=3);
console.log('PASS: idle guide startup, repeated readiness, closed/open context switches, focus and invalid-context guards.');
