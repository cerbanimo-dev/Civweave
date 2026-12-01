import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../public/app/intention-planner-v141.js',import.meta.url),'utf8');
const storageKey='civweave.intentions.v127';
const quest={id:'weave:fixture',kind:'weave-plan',text:'Repair together',state:'review',customSourceMetadata:{source:'fictional-fixture'},plan:{id:'weave:fixture',schema:'civweave.intention-weave.v1',title:'Repair together',state:'review',paths:[{id:'path-1',steps:['Inspect the bike']}],portableExperience:{schema:'fixture-portable-experience',sections:[{id:'welcome',title:'Welcome',prompts:['What would you repair?']}]}}};
function fixture(items){
  let raw=JSON.stringify(items),writes=0;const events=[];
  const localStorage={getItem:key=>key===storageKey?raw:null,setItem(){writes++},removeItem(){writes++}};
  const context={localStorage,structuredClone,CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},dispatchEvent:event=>events.push(event)};
  vm.createContext(context);vm.runInContext(source,context);events.length=0;
  return{api:context.CivweaveIntentionPlanner,events,get writes(){return writes},get raw(){return raw}};
}
test('read returns the complete exact Weaveling record as an isolated deep clone without writes or events',()=>{
  const h=fixture([quest]),before=h.raw;
  const value=h.api.read(quest.id);
  assert.deepEqual(value,quest);
  value.plan.paths[0].steps.push('Changed in caller');
  value.plan.portableExperience.sections[0].prompts[0]='Changed in caller';
  value.customSourceMetadata.source='Changed in caller';
  assert.deepEqual(h.api.read(quest.id),quest);
  assert.equal(h.raw,before);assert.equal(h.writes,0);assert.equal(h.events.length,0);
});
test('read rejects invalid, missing, and ambiguous IDs without guessing or modifying storage',()=>{
  const examples=[
    {items:[quest],id:'',code:'QUEST_ID_INVALID'},
    {items:[quest],id:'missing',code:'QUEST_NOT_FOUND'},
    {items:[quest,{...quest,text:'A competing record'}],id:quest.id,code:'QUEST_ID_AMBIGUOUS'},
    {items:[quest,{...quest,id:'other-record'}],id:quest.id,code:'QUEST_ID_AMBIGUOUS'},
  ];
  for(const {items,id,code} of examples){const h=fixture(items),before=h.raw;assert.throws(()=>h.api.read(id),error=>error.code===code);assert.equal(h.raw,before);assert.equal(h.writes,0);assert.equal(h.events.length,0)}
});
test('read rejects records outside the canonical Weaveling kind/schema and inconsistent wrapper/plan IDs',()=>{
  const examples=[{...quest,kind:'quest'},{...quest,plan:{...quest.plan,schema:'cerbanimo.quest.v1'}},{...quest,plan:{...quest.plan,id:'another-plan'}},{...quest,id:'another-record'}];
  for(const record of examples){const h=fixture([record]);assert.throws(()=>h.api.read(quest.id),error=>error.code==='QUEST_WEAVE_REQUIRED'||error.code==='QUEST_RECORD_ID_MISMATCH');assert.equal(h.writes,0);assert.equal(h.events.length,0)}
});
