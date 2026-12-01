import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {mountCommonsBetween} from '../public/app/commons-between-entry-v1.mjs';

const html=await readFile(new URL('../public/app/commons-between.html',import.meta.url),'utf8');
const mapSource=await readFile(new URL('../public/app/shared/quest-pathway-map-v1.js',import.meta.url),'utf8');
const publicationId='guild-quest:'+'a'.repeat(64);
const session={nodeId:'fixture-guild',userId:'fixture-author',origin:'https://fixture-guild.test',token:'fixture-token'};
const portable={schema:'civweave.portable-universe.v1',id:'fixture-garden',title:'A shared garden afternoon',premise:'Neighbours practise growing together.',rooms:[{id:'welcome',title:'Welcome garden',description:'Meet by the raised beds.',guide:'weaveling',stations:[{title:'Plan together',kind:'discussion',instructions:'Choose a small planting project together.'}]},{id:'workshop',title:'Seed workshop',description:'A place to try one planting skill.',guide:'moss',stations:[{title:'Plant a seed',kind:'practice',instructions:'Follow the saved Quest and practise planting a seed.'}]}],prompts:['What could your neighbours grow together?']};
function record(id='weave-fixture'){return{id,kind:'weave-plan',text:portable.title,state:'review',plan:{schema:'civweave.intention-weave.v1',id,title:portable.title,outcome:'Plant a shared container.',state:'review',paths:[{id:'learn',realm:'living-school',title:'Learn together',purpose:'Practise planting.',steps:[{id:'plant',title:'Plant one seed',description:'Use the agreed container.'}]}],portableExperience:structuredClone(portable)}}}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
async function settle(){for(let i=0;i<5;i++)await flush()}
async function fixture({search='',saved=[],readError=null,publication=null,route={route:'ollama',endpoint:'http://127.0.0.1:11434/api/chat'},authenticated=true,generate=null,loadPublication=null,waitReady=true}={}){
  const dom=new JSDOM(html,{url:'https://civweave.cc/app/commons-between.html'+search,runScripts:'outside-only'}),win=dom.window;
  win.structuredClone=structuredClone;
  win.eval(mapSource);
  const calls={ensure:0,localRuntime:0,orchestrator:0,generation:[],read:[],publicationRead:[],publish:0,settings:0,guildAI:[],downloads:[],revoked:[]};
  let currentRoute={...route};
  win.CivweaveSettingsV320={readState:()=>currentRoute,openAISetup:()=>calls.settings++,selectGuildAI:async({nodeId})=>{calls.guildAI.push(nodeId);currentRoute={route:'cloudflare-workers-ai',consent:true,guildNodeId:nodeId,guildOrigin:session.origin}}};
  win.CivweaveIntentionPlanner={read:id=>{calls.read.push(id);if(readError)throw readError;const item=saved.find(row=>row.id===id);if(!item)throw new Error('That Quest is not saved on this device.');return structuredClone(item)}};
  win.CivweaveGuildQuestsV1={restoreSelected:async()=>authenticated?session:null,sessionForGuild:id=>authenticated&&id===session.nodeId?session:null,read:async(guild,id)=>{calls.publicationRead.push([guild,id]);if(loadPublication)return loadPublication();if(!authenticated)throw new Error('Log in to this Guild to view its Quests.');if(!publication)throw new Error('The requested publication was not found.');return{publication}},publish:async()=>{calls.publish++;throw new Error('The Commons must use the existing Guild review owner.')}};
  win.CivweaveFamilyAILoaderV105={ensure:async()=>{calls.ensure++},ensureLocalChatRuntime:async()=>{calls.localRuntime++;return true}};
  win.CivweaveUnifiedChatSystemV1={ensureWeavelingOrchestrator:async()=>{calls.orchestrator++;return true}};
  win.CivweaveAssistantV141={respond:()=>{}};
  win.CivweaveWeavelingPlanJsonV190={createModelPlan:async(args,assistant)=>{calls.generation.push({args,assistant});if(generate)return generate(args,{saved,win,calls});const item=record('weave-generated');saved.push(item);return{planItemId:item.id,plan:{...item.plan,title:'Do not render this unsaved model response'}}}};
  win.URL.createObjectURL=blob=>{calls.downloads.push(blob);return'blob:fixture-download'};
  win.URL.revokeObjectURL=url=>calls.revoked.push(url);
  win.HTMLAnchorElement.prototype.click=function(){this.dataset.testClicked='true'};
  const ui=mountCommonsBetween(win);if(waitReady)await ui.ready;
  return{win,document:win.document,calls,saved,ui,close:()=>{ui.dispose();win.close()}};
}
function start(f,text='Create a shared gardening afternoon for neighbours.'){
  f.document.getElementById('create-experience').click();
  f.document.getElementById('experience-brief').value=text;
  f.document.getElementById('experience-form').dispatchEvent(new f.win.Event('submit',{bubbles:true,cancelable:true}));
}

test('the sample is explicit and opening the composer performs no model or publication work',async()=>{
  const f=await fixture();try{
    assert.match(f.document.getElementById('content-kind').textContent,/sample/i);
    assert.ok(f.document.querySelectorAll('#rooms .room').length>0);
    assert.equal(f.document.getElementById('rooms').dataset.worldKind,'sample');
    assert.equal(f.document.getElementById('experience-premise').hidden,true);
    const story=f.document.getElementById('story-section');
    assert.equal(story.open,false,'sample story should be optional on first paint');
    assert.ok(story.querySelector('#sample-premise').textContent.length>20);
    story.querySelector('summary').click();
    assert.equal(story.open,true,'the native Story control reveals the premise');
    f.document.getElementById('create-experience').click();
    assert.equal(f.document.getElementById('experience-form').hidden,false);
    assert.equal(f.document.activeElement.id,'experience-brief');
    assert.equal(f.calls.ensure,0);assert.equal(f.calls.generation.length,0);assert.equal(f.calls.publish,0);
  }finally{f.close()}
});

test('an exact local Quest reopens rooms, station instructions, story prompts and the canonical pathway map',async()=>{
  const f=await fixture({search:'?quest=weave-fixture&guild=fixture-guild',saved:[record()]});try{
    assert.deepEqual(f.calls.read,['weave-fixture']);
    assert.match(f.document.getElementById('experience-title').textContent,/shared garden/);
    assert.equal(f.document.getElementById('experience-premise').hidden,false);
    assert.equal(f.document.getElementById('experience-premise').textContent,portable.premise);
    assert.equal(f.document.getElementById('sample-premise').hidden,true);
    assert.equal(f.document.getElementById('rooms').dataset.worldKind,'saved');
    assert.match(f.document.getElementById('room-detail').textContent,/Choose a small planting project/);
    assert.match(f.document.getElementById('story-prompts').textContent,/neighbours grow/);
    assert.ok(f.document.querySelector('#quest-map [data-quest-pathway-map]'));
    assert.equal(f.document.querySelectorAll('#room-detail input[type=checkbox]').length,0);
    const href=new URL(f.document.getElementById('review-quest').href);
    assert.equal(href.searchParams.get('nativePage'),'guild-quests');
    assert.equal(href.searchParams.get('submitQuest'),'weave-fixture');assert.equal(href.searchParams.get('guild'),'fixture-guild');
    f.document.querySelector('#rooms [data-room-id="workshop"]').click();
    assert.match(f.document.getElementById('room-detail').textContent,/Plant a seed/);
    assert.equal(f.calls.publish,0);assert.equal(f.calls.ensure,0);
  }finally{f.close()}
});

test('missing, invalid or ambiguous requested sources show an error instead of the authored sample',async()=>{
  for(const search of['?quest=missing','?publication='+publicationId,'?quest=weave-fixture&publication='+publicationId+'&guild=fixture-guild','?quest=%3Cbad%3E']){
    const f=await fixture({search});try{
      assert.equal(f.document.querySelectorAll('#rooms .room').length,0,search);
      assert.equal(f.document.getElementById('content-error').hidden,false,search);
      assert.equal(f.document.getElementById('export-experience').hidden,true,search);
      assert.doesNotMatch(f.document.getElementById('content-kind').textContent,/sample/i,search);
      assert.equal(f.calls.generation.length,0);
    }finally{f.close()}
  }
});

test('exact Guild publication is read by the existing authenticated client and remains read-only',async()=>{
  const row={id:publicationId,nodeId:session.nodeId,guildId:'actual-guild',status:'published',revision:2,quest:record()};
  const f=await fixture({search:'?guild=fixture-guild&publication='+publicationId,publication:row});try{
    assert.deepEqual(f.calls.publicationRead,[[session.nodeId,publicationId]]);
    assert.equal(f.calls.read.length,0);
    assert.match(f.document.getElementById('content-kind').textContent,/Guild/);
    assert.match(f.document.getElementById('experience-title').textContent,/shared garden/);
    assert.equal(new URL(f.document.getElementById('review-quest').href).searchParams.has('submitQuest'),false);
    assert.equal(f.calls.publish,0);
  }finally{f.close()}
});

test('unavailable, withdrawn or mismatched Guild publications never become a local sample',async()=>{
  for(const options of[{authenticated:false},{publication:{id:publicationId,status:'withdrawn',quest:record()}},{publication:{id:'guild-quest:'+'b'.repeat(64),status:'published',quest:record()}}]){
    const f=await fixture({search:'?guild=fixture-guild&publication='+publicationId,...options});try{
      assert.equal(f.document.querySelectorAll('#rooms .room').length,0);
      assert.equal(f.document.getElementById('content-error').hidden,false);
      assert.equal(f.calls.read.length,0);assert.equal(f.calls.generation.length,0);
    }finally{f.close()}
  }
});

test('Generate calls the canonical pipeline once and renders the exact saved record, with an exact reopen link',async()=>{
  const f=await fixture({search:'?guild=fixture-guild'});try{
    start(f);await settle();
    assert.equal(f.calls.ensure,1);assert.equal(f.calls.orchestrator,1);assert.equal(f.calls.generation.length,1);
    const {args,assistant}=f.calls.generation[0];
    assert.equal(args.portableExperience,true);assert.equal(args.systemId,'civweave');assert.deepEqual(args.history,[]);
    assert.equal(args.text,'Create a shared gardening afternoon for neighbours.');assert.ok(args.signal);assert.equal(typeof args.onPipeline,'function');assert.equal(assistant,f.win.CivweaveAssistantV141);
    assert.deepEqual(f.calls.read,['weave-generated']);
    assert.equal(f.document.getElementById('experience-title').textContent,portable.title);
    assert.equal(new URL(f.win.location.href).searchParams.get('quest'),'weave-generated');
    assert.equal(new URL(f.document.getElementById('reopen-experience').href).searchParams.get('quest'),'weave-generated');
    assert.equal(f.document.getElementById('export-experience').hidden,false);assert.equal(f.calls.publish,0);
  }finally{f.close()}
});

test('downloaded-local generation requests the existing local chat dependency only after Generate',async()=>{
  const f=await fixture({route:{route:'downloaded-local'}});try{
    assert.equal(f.calls.localRuntime,0);f.document.getElementById('create-experience').click();assert.equal(f.calls.localRuntime,0);
    start(f);await settle();assert.equal(f.calls.localRuntime,1);assert.equal(f.calls.generation.length,1);
  }finally{f.close()}
  const hosted=await fixture({route:{route:'gemini',consent:true,hasKey:true}});try{
    start(hosted);await settle();assert.equal(hosted.calls.localRuntime,0);assert.equal(hosted.calls.generation.length,1);
  }finally{hosted.close()}
});

test('Stop aborts in-flight generation and ignores a late result and pipeline update',async()=>{
  let resolve;
  const f=await fixture({generate:()=>new Promise(done=>resolve=done)});try{
    start(f);await settle();const first=f.calls.generation[0].args;
    assert.equal(f.document.getElementById('stop-generation').hidden,false);
    f.document.getElementById('stop-generation').click();assert.equal(first.signal.aborted,true);
    first.onPipeline({stage:'done',message:'Late success'});resolve({planItemId:'late-record'});await settle();
    assert.equal(f.calls.read.length,0);assert.match(f.document.getElementById('generation-status').textContent,/stopped/i);
    assert.equal(new URL(f.win.location.href).searchParams.has('quest'),false);
    assert.equal(f.document.getElementById('generate-experience').disabled,false);
  }finally{f.close()}
});

test('generation or saved-content validation failure stays visible and never reports a new ready experience',async()=>{
  for(const generate of[async()=>{throw new Error('Configured AI is unavailable. Choose AI in Settings.');},async(_args,{saved})=>{const item=record('bad-result');delete item.plan.portableExperience;saved.push(item);return{planItemId:item.id}}]){
    const f=await fixture({generate});try{
      start(f);await settle();
      assert.match(f.document.getElementById('generation-status').textContent,/unavailable|portable|experience|blueprint/i);
      assert.equal(f.document.getElementById('generation-status').dataset.state,'error');
      assert.equal(f.document.getElementById('review-quest').hidden,true);assert.equal(f.calls.publish,0);
      f.document.getElementById('choose-ai').click();assert.equal(f.calls.settings,1);
    }finally{f.close()}
  }
});

test('a missing AI route never starts inference and Guild AI requires a separate explicit choice',async()=>{
  const f=await fixture({search:'?guild=fixture-guild',route:{route:'deterministic'}});try{
    start(f);await settle();assert.equal(f.calls.ensure,0);assert.equal(f.calls.generation.length,0);assert.equal(f.calls.guildAI.length,0);
    assert.equal(f.document.getElementById('use-guild-ai').hidden,false);
    assert.match(f.document.getElementById('guild-ai-consent').textContent,/send|requests/i);
    f.document.getElementById('use-guild-ai').click();await settle();assert.deepEqual(f.calls.guildAI,['fixture-guild']);assert.equal(f.calls.generation.length,0);
    f.document.getElementById('experience-form').dispatchEvent(new f.win.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(f.calls.generation.length,1);
  }finally{f.close()}
});

test('a signed-out Guild and a route scoped to a different Guild cannot silently activate hosted generation',async()=>{
  for(const options of[{authenticated:false,route:{route:'deterministic'}},{route:{route:'cloudflare-workers-ai',consent:true,guildNodeId:'other-guild',guildOrigin:session.origin}}]){
    const f=await fixture({search:'?guild=fixture-guild',...options});try{
      start(f);await settle();assert.equal(f.calls.generation.length,0);assert.equal(f.calls.guildAI.length,0);
      if(options.authenticated===false)assert.equal(f.document.getElementById('use-guild-ai').hidden,true);
    }finally{f.close()}
  }
});

test('portable export is explicit and generated room content renders as text',async()=>{
  const item=record();item.plan.portableExperience.rooms[0].description='<img src=x onerror="alert(1)">';
  const f=await fixture({search:'?quest=weave-fixture',saved:[item]});try{
    const trustedGallery=[...f.document.querySelectorAll('#rooms img')].map(node=>node.getAttribute('src'));
    assert.deepEqual(trustedGallery,['/app/assets/ai/chat/weaveling-face-v255.webp','/app/assets/ai/chat/moss-face-v255.webp']);
    assert.equal(f.document.querySelector('#rooms [onerror], #room-detail [onerror]'),null);
    assert.equal(f.document.querySelectorAll('#room-detail img').length,1,'only the trusted guide portrait is an element');
    assert.equal(f.document.querySelector('#room-detail img').getAttribute('src'),trustedGallery[0]);
    assert.match(f.document.getElementById('room-detail').textContent,/<img/,'user text remains a literal in the selected room detail');
    assert.equal(f.calls.downloads.length,0);f.document.getElementById('export-experience').click();await settle();
    assert.equal(f.calls.downloads.length,1);assert.equal(f.calls.downloads[0].type,'text/html;charset=utf-8');
    assert.equal(f.calls.publish,0);
  }finally{f.close()}
});

test('disposing the page aborts generation and removes its action listeners',async()=>{
  const f=await fixture({generate:args=>new Promise((_resolve,reject)=>args.signal.addEventListener('abort',()=>reject(new Error('Aborted')),{once:true}))});
  start(f);await settle();const signal=f.calls.generation[0].args.signal;f.ui.dispose();assert.equal(signal.aborted,true);
  f.document.getElementById('choose-ai').click();assert.equal(f.calls.settings,0);await settle();f.win.close();
});

test('changing AI settings or losing the Guild session aborts pending generation before a late result is rendered',async()=>{
  for(const change of['settings','session','focus']){
    let resolve;
    const f=await fixture({search:'?guild=fixture-guild',generate:()=>new Promise(done=>resolve=done)});try{
      start(f);await settle();const signal=f.calls.generation[0].args.signal;
      if(change==='settings')f.win.dispatchEvent(new f.win.CustomEvent('civweave:model-config-changed'));
      else if(change==='session'){f.win.CivweaveGuildQuestsV1.sessionForGuild=()=>null;f.win.dispatchEvent(new f.win.CustomEvent('civweave:capacity-session-cleared'));}
      else{f.win.CivweaveSettingsV320.readState=()=>({route:'deterministic'});f.win.dispatchEvent(new f.win.Event('focus'));}
      assert.equal(signal.aborted,true,change);
      resolve({planItemId:'late-record'});await settle();assert.equal(f.calls.read.length,0);
      assert.match(f.document.getElementById('generation-status').textContent,/changed|session|stopped/i);
    }finally{f.close()}
  }
});

test('signing out removes an open Guild publication instead of retaining private content under another session',async()=>{
  const row={id:publicationId,nodeId:session.nodeId,guildId:'actual-guild',status:'published',revision:2,quest:record()};
  const f=await fixture({search:'?guild=fixture-guild&publication='+publicationId,publication:row});try{
    f.win.CivweaveGuildQuestsV1.sessionForGuild=()=>null;
    f.win.dispatchEvent(new f.win.CustomEvent('civweave:capacity-session-cleared'));
    assert.equal(f.document.querySelectorAll('#rooms .room').length,0);
    assert.equal(f.document.getElementById('content-error').hidden,false);
    assert.equal(f.document.getElementById('export-experience').hidden,true);
  }finally{f.close()}
});

test('stopping during prerequisite loading does not continue to the orchestrator or model request',async()=>{
  let finishLoad;
  const f=await fixture();try{
    f.win.CivweaveFamilyAILoaderV105.ensure=()=>new Promise(resolve=>finishLoad=resolve);
    start(f);await settle();f.document.getElementById('stop-generation').click();finishLoad(true);await settle();
    assert.equal(f.calls.orchestrator,0);assert.equal(f.calls.generation.length,0);
  }finally{f.close()}
});

test('a late initial Guild read cannot overwrite an experience the user just generated',async()=>{
  let finishRead;
  const f=await fixture({search:'?guild=fixture-guild&publication='+publicationId,waitReady:false,loadPublication:()=>new Promise(resolve=>finishRead=resolve)});try{
    await settle();start(f);await settle();
    assert.equal(new URL(f.win.location.href).searchParams.get('quest'),'weave-generated');
    finishRead({publication:{id:publicationId,status:'published',revision:1,quest:record('old-quest')}});await f.ui.ready;await settle();
    assert.equal(f.document.getElementById('content-error').hidden,true);
    assert.equal(new URL(f.document.getElementById('reopen-experience').href).searchParams.get('quest'),'weave-generated');
    assert.match(f.document.getElementById('content-kind').textContent,/device/);
  }finally{f.close()}
});
