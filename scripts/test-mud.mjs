import test from 'node:test';
import assert from 'node:assert/strict';
import {start,act,view,restore,respond} from '../public/app/shared/mud/engine.mjs';
import {graph} from '../public/app/shared/mud/world.mjs';

const run=(...commands)=>commands.reduce((s,c)=>act(s,c),start(42));
test('manual counters and assisted counters share the same auditable roll',()=>{
  const a=run('east','counter boundary'), b=run('e','counter boundary I want my friends to stay.');
  assert.deepEqual(a.check,b.check);
  assert.equal(b.check.skill,'boundary');
  assert.equal(b.speech,'I want my friends to stay.');
  assert.deepEqual(restore(JSON.parse(JSON.stringify(b))),b);
  assert.deepEqual(run('e','counter boundary I want my friends to stay.'),b);
  assert.deepEqual(run('e','look','help','counter boundary').check,a.check);
});
test('sight is subjective, grounding changes odds and pressure is personal',()=>{
  const s=run('east','north');
  assert.match(view(start()).vision,/petal|flower/i);
  assert.ok(view(s).penalty>view(act(s,'ground')).penalty);
  assert.notEqual(view(s).vision,view(act(s,'ground')).vision);
  const m=act(s,'switch');
  assert.equal(m.hero,'Magnus');
  assert.equal(view(m).penalty,0);
  assert.equal(act(m,'switch').at.Landry,s.at.Landry);
});
test('walking away needs no check, stories remain open',()=>{
  const s=run('e','leave');
  assert.equal(s.check,null);
  assert.equal(s.at.Landry,graph.start);
  assert.ok(graph.rooms.length>=16);
  for(const r of graph.rooms) for(const c of r.choices)
    assert.ok(graph.rooms.find(t=>t.id===c.target).choices.some(e=>e.target===r.id));
});
test('an actor can present complications but cannot rewrite a check or inventory',()=>{
  const s=run('e','counter name');
  const t=respond(s,{reply:'A pause.',bag:['crown'],check:{roll:20},event:{scene:'A new guest.',choices:[{label:'Obey',move:'win'}]}});
  assert.deepEqual(s.check,t.check);
  assert.deepEqual(s.bag,t.bag);
  assert.equal(t.event,null);
  assert.throws(()=>restore({...s,at:{Landry:'unknown',Magnus:'window'}}));
});

import {seal,unseal,freshKey,advance,compare,syncGuilds} from '../public/app/shared/mud/sync.mjs';
import {improvise} from '../public/app/shared/mud/actor.mjs';
test('sealed cross-Guild sync advances descendants and keeps both forks',async()=>{
 const k=freshKey(),a=advance(start(1)),b=advance(act(a.game,'east'),a),c=advance(act(a.game,'west'),a);
 const box=await seal(b,k);
 assert.deepEqual(await unseal(box,k),b);
 await assert.rejects(()=>unseal(box,freshKey()));
 assert.equal(compare(a,b),'pull');assert.equal(compare(b,c),'conflict');
 const records=[null,{box,revision:7}];
 const remote=async(i,body)=>{
   if(body){assert.equal(body.expectedRevision,0);records[i]={box:body.box,revision:1};return {revision:1};}
   return {save:records[i]};
 };
 const result=await syncGuilds([0,1],a,k,remote);
 assert.equal(result.current.id,b.id);
 assert.deepEqual(await unseal(records[0].box,k),b);
 assert.equal((await syncGuilds([0,1],c,k,remote)).conflict.id,b.id);
});
test('AI receives the actual roll and speech, never authorizes itself or runs moves',async()=>{
 const state=run('east','counter boundary I want my friends to stay.');
 const runtime={generate(){},readSharedConfig:()=>({model:'test',provider:'openai-compatible',endpoint:'https://example.org'})};
 let count=0;
 const infer=async(config,msgs)=>{
   count++;const data=JSON.parse(msgs.at(-1).content);
   assert.deepEqual(data.check,state.check);assert.equal(data.words,state.speech);
   return {status:'success',outputJson:{reply:'Wait.',event:{scene:'A knock.',choices:[{label:'Answer',move:'ally'},{label:'Pause',move:'facts'}]}}};
 };
 await assert.rejects(()=>improvise(state,{runtime,infer,allow:()=>false}));
 assert.equal(count,0);
 const reply=await improvise(state,{runtime,infer,allow:()=>true});
 assert.equal(reply.event.choices.length,2);assert.equal(reply.rolls,state.rolls);
 assert.equal(act(reply,'1').check.skill,'ally');
});

test('both heroes can finish, revisit the ending and keep exploring',()=>{
  const path=['examine','n','n','ground','examine','switch','examine','w','examine','switch','e','signal','e','e','ground','counter name'];
  const s=run(...path,'open');
  assert.equal(s.ending,'The open door');
  assert.ok(view(s).quests.slice(0,4).every(g=>g.done));
  const next=act(act(s,'revisit'),'hide');
  assert.equal(next.ending,'The quiet frequency');
  assert.equal(view(act(next,'w')).id,'shelter');
  assert.deepEqual(view(s).scene.position,[3,2,0]);
});
test('the same roll can produce different outcomes under pressure',()=>{
  for(let n=1;n<100;n++){
    const s=act(start(n),'east'),t=act(s,'ground');
    const a=act(s,'counter facts'),b=act(t,'counter facts');
    assert.equal(a.check.roll,b.check.roll);
    if(a.check.result!==b.check.result)return;
  }
  assert.fail('strain never changed a result');
});

import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
test('dedicated install precaches its complete static graph and bypasses private requests',async()=>{
  const read=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
  const manifest=JSON.parse(read('MUD/manifest.webmanifest'));
  assert.equal(manifest.start_url,'/MUD/');assert.equal(manifest.scope,'/MUD/');
  assert.match(read('_redirects'),/^\/MUD \/MUD\/ 301$/m);
  const hooks={};let list;
  const origin='https://civweave.cc';
  const caches={open:async()=>({addAll:items=>{list=items;},match:async path=>path})};
  vm.runInNewContext(read('MUD/sw.js'),{self:{addEventListener:(k,fn)=>hooks[k]=fn},caches,URL,location:{origin}});
  await hooks.install({waitUntil:p=>p});
  for(const url of list){
    const path=new URL(url,origin).pathname;
    assert.ok(existsSync(new URL('../public'+path,import.meta.url)),url);
    if(path.endsWith('.mjs'))for(const [,dep] of read(path).matchAll(/from ['"]([^'"]+)['"]/g)){
      assert.ok(list.includes(new URL(dep,origin+path).pathname),dep);
    }
  }
  const handle=async path=>{
    let answer;
    hooks.fetch({request:{method:'GET',url:origin+path},respondWith:p=>answer=p});
    return answer;
  };
  assert.equal(await handle('/MUD/?source=installed'),'/MUD/');
  assert.equal(await handle('/api/node/quests/mud/save'),undefined);
  assert.match(read('service-worker-core-v208.js'),/\\\/mud\(\?:/i);
});

test('Landry can revisit an impression with evidence and use her field notes',()=>{
  const s=run('examine');
  assert.match(view(s).reading,/margin/);
  assert.equal(view(act(s,'switch')).reading,'');
  assert.match(view(act(act(s,'switch'),'switch')).reading,/margin/);
});
test('detours offer a second decision and preserve the chosen outcome after travel',()=>{
  const a=run('wander','1');
  assert.equal(a.event.stage,2);
  const b=act(a,'2');
  assert.equal(b.event,null);
  assert.equal(b.memories.length,1);
  assert.deepEqual(act(b,'e').memories,b.memories);
  assert.deepEqual(restore(b),b);
});

test('a separate agentic profile cannot override the interactive model after consent',async()=>{
 const runtime={
  readSharedConfig:profile=>({provider:'ollama',model:profile==='interactive'?'chosen':'other',endpoint:'http://localhost:11434/api/chat'}),
  generate:async request=>{
   assert.equal(request.executionProfile,'interactive');
   assert.equal(request.config.model,'chosen');
   return {status:'success',outputJson:{reply:'Of course.'}};
  }
 };
 const result=await improvise(run('east','counter ally'),{runtime});
 assert.match(result.log.at(-1).line,/Of course/);
});

test('MUD opens the same AI settings as campus and offers standalone play',()=>{
 const read=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
 const page=read('MUD/page.mjs'),html=read('MUD/index.html');
 assert.match(read('MUD/sw.js'),/settings-gateway-v317\.js/);
 assert.match(page,/CivweaveSettingsV320/);
 assert.match(page,/openAISetup/);
 assert.match(page,/civweave:model-config-changed/);
 assert.match(page,/beforeinstallprompt/);
 assert.match(page,/requestFullscreen/);
 assert.match(html,/id="boot"/);
 assert.match(html,/id="chooseAI"/);
});
