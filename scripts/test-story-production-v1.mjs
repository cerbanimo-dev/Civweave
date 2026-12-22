import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {createStoryPath} from '../public/creator-suite/story-path-core-v1.mjs';
import {loadScreenplay} from '../public/creator-suite/story-screenplay-bridge-v1.mjs';
import {initialProduction,validateProduction,generateProduction,playRoom,applyShotPlans} from '../public/creator-suite/story-production-tools-v1.mjs';
import {createProductionEditor} from '../public/creator-suite/story-production-editor-v1.mjs';
let serial=0;
const id=()=> 'story-'+(++serial),clock=()=> '2026-12-14T20:00:00Z';
const draft={title:'Lantern relay',setting:'Pier',action:'Iona and Ren check the lamp.',lines:'IONA: Ready?\nREN: Ready.\nIONA: Take the lantern.'};
function fixture(){
 let state;const path=createStoryPath({id,clock,save:next=>{state=next}});
 path.startScreenplay({title:'Lantern relay',rights:'owned',sessionId:'session:source',revision:1,batchIndex:0,scenes:[draft]});path.approve();
 return{path,scene:path.selected(),saved:()=>state};
}
const play={start:'pier',rooms:[{id:'pier',title:'Pier',description:'The tide is coming in.',cues:[1],choices:[{label:'Light the lamp',target:'lamp'},{label:'Check the boat',target:'boat'}]},{id:'lamp',title:'Lamp',description:'The light is steady.',cues:[2,3],choices:[]},{id:'boat',title:'Boat',description:'Ren is waiting.',cues:[2,3],choices:[{label:'Return',target:'pier'}]}]};
const world={location:'Harbour',mood:'Stormy',color:'#334455',props:[{id:'lamp',name:'Lantern',shape:'cylinder',x:5,y:6,height:2,width:1,depth:1,color:'#ffcc00'}],light:'',ambience:''};
const film={shots:[{title:'Establish',firstCue:1,lastCue:1,framing:'Wide',visual:'Show the pier',audio:'Waves'},{title:'Conversation',firstCue:2,lastCue:3,framing:'Medium',visual:'Frame Iona and Ren',audio:'Dialogue'}]};
test('human and AI stage tools validate actual content, update approved geometry and preserve revisions',()=>{
 const {path,scene,saved}=fixture();
 assert.equal(playRoom(validateProduction('play',play,scene),'boat').choices[0].target,'pier');
 assert.throws(()=>validateProduction('play',{...play,rooms:[...play.rooms,{id:'lost',title:'Lost',description:'Unreachable',cues:[],choices:[]}]},scene),/reachable/);
 assert.throws(()=>validateProduction('play',{...play,rooms:play.rooms.map(r=>({...r,cues:[1]}))},scene),/every screenplay cue/);
 const design=validateProduction('world',world,scene);
 path.saveStage(design,'Author reviewed AI draft',{provider:'ollama',model:'qwen3.5:4b'});
 const stage=JSON.parse(path.output('stage').body);
 assert.equal(stage.region.objects.find(o=>o.name==='Lantern').position.x,133);
 assert.equal(stage.region.objects.find(o=>o.name==='Lantern').position.y,134);
 assert.equal(path.stageSet().location,'Harbour');
 assert.equal(saved().studio.stagePlans.at(-1).actorKind,'model');
 const base=JSON.parse(path.output('film').body);
 assert.equal(base.edit.find(e=>e.track==='visual').setLocation,'Harbour');
 const decorated=applyShotPlans(base,{[scene.id]:film});
 const shots=decorated.edit.filter(e=>e.track==='visual');assert.equal(shots.length,2);assert.equal(shots[1].start,shots[0].duration);assert.equal(shots.reduce((n,s)=>n+s.duration,0),base.seconds);
 assert.throws(()=>applyShotPlans(base,{}),/Save a shot plan/);
 assert.throws(()=>validateProduction('film',{shots:[{...film.shots[1],firstCue:2}]},scene),/gaps/);
 path.draft({...draft,action:'Iona raises the lantern.'},{reviseApproved:true,actual:{provider:'ollama',model:'qwen3.5:4b'}});
 assert.equal(path.selected().status,'review-required');assert.equal(path.selected().actorKind,'model');
 assert.throws(()=>path.output('film'),/Approve/);
 path.approve();assert.equal(saved().studio.proposals.length,2);
});
test('all scene authoring tools call the selected inference route, stream actual response and reject fallback',async()=>{
 const {scene}=fixture(),config={provider:'ollama',model:'qwen3.5:4b',endpoint:'http://127.0.0.1:11434'};
 const runtime={generate(){throw Error('Use the injected adapter');},readSharedConfig:()=>config,endpointLeavesDevice:()=>false};
 const drafts={script:{...draft,action:'Revised action'},play,world,film};
 for(const kind of Object.keys(drafts)){
  const tokens=[],calls=[];
  const result=await generateProduction(kind,scene,{runtime,selection:null,localOnly:true,onToken:t=>tokens.push(t),infer:async(value,messages,options)=>{
   calls.push({value,messages,options});options.onToken('actual fragment');return{status:'success',actual:{provider:'ollama',model:config.model},outputJson:drafts[kind]};
  }});
  assert.equal(calls.length,1);assert.equal(calls[0].value.model,config.model);assert.equal(calls[0].options.purpose,'story-production-'+kind);assert.equal(calls[0].options.maxTokens,3072);assert.equal(tokens.join(''),'actual fragment');assert.deepEqual(result.draft,validateProduction(kind,drafts[kind],scene));
 }
 await assert.rejects(generateProduction('play',scene,{runtime,selection:null,infer:async()=>({status:'success',fallback:{used:true},outputJson:play})}),/Inference stopped/);
 config.endpoint='https://example.invalid';let calls=0;
 await assert.rejects(generateProduction('world',scene,{runtime,selection:null,authorizeExternal:()=>false,infer:async()=>{calls++}}),/not authorized/);assert.equal(calls,0);
 await assert.rejects(generateProduction('world',scene,{runtime,selection:null,localOnly:true,infer:async()=>{calls++}}),/on-device/);assert.equal(calls,0);
});
test('human screenplay readiness is tied to the actual saved document revision, not a fabricated AI completion',async()=>{
 const sessionId='session:human',doc={sessionId,revision:4,title:'Human screenplay',blocks:[{type:'paragraph',text:'SCENE: Lantern\nSETTING: Pier\nACTION: Iona raises the light.\nIONA: Ready.'}]};
 const data=new Map([['simple-input:'+sessionId,{sessionId,pipeline:'story',authoring:'human',rights:'owned'}],['document:'+sessionId,doc],['story-human-ready:'+sessionId,{sessionId,revision:4,confirmed:true}]]);
 const store={getArtifact:async key=>data.get(key),getSession:async()=>({id:sessionId,mediaType:'text'})};
 assert.equal((await loadScreenplay(store,sessionId)).scenes.length,1);
 doc.revision=5;await assert.rejects(loadScreenplay(store,sessionId),/Complete/);
});
test('real human production controls save typed rooms, geometry and shot directions',async()=>{
 const dom=new JSDOM('<section id="host"></section>',{url:'https://creator.example.test/creator-suite/story.html'});
 const previous=globalThis.document;globalThis.document=dom.window.document;
 try{
  const {scene}=fixture(),host=document.getElementById('host'),saved=[];
  const editor=createProductionEditor({host,onSave:async(kind,value)=>saved.push({kind,value})});
  const click=label=>{const b=[...host.querySelectorAll('button')].find(x=>x.textContent===label);assert.ok(b,label);b.click()};
  const set=(label,value)=>{const n=[...host.querySelectorAll('label')].find(x=>x.firstChild?.textContent===label)?.querySelector('input,textarea,select');assert.ok(n,label);n.value=value;n.dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
  for(const kind of ['play','world','film']){
   editor.open(kind,scene,kind==='play'?play:kind==='world'?world:film);
   if(kind==='play')set('Description','Human changed the room.');
   if(kind==='world')set('X position','12');
   if(kind==='film')set('Visual direction','Human camera direction.');
   click('Save reviewed draft');await new Promise(resolve=>setImmediate(resolve));assert.equal(saved.at(-1).kind,kind);
  }
  assert.equal(saved[0].value.rooms[0].description,'Human changed the room.');
  assert.equal(saved[1].value.props[0].x,12);
  assert.equal(saved[2].value.shots[0].visual,'Human camera direction.');
 }finally{globalThis.document=previous;dom.window.close()}
});
test('new story links use full Creator intake; production and linked media assets are included in the offline package',async()=>{
 const html=await readFile('public/creator-suite/story.html','utf8'),simple=await readFile('public/creator-suite/simple-workspace-v1.js','utf8'),entry=await readFile('public/creator-suite/creator-suite-v1.js','utf8'),sw=await readFile('public/creator-suite/service-worker.js','utf8');
 assert.doesNotMatch(html,/maxlength="12000"/);assert.match(html,/mode=story&amp;new=1&amp;author=human/);
 assert.match(simple,/id="cs-story-pages" rows="7"/);assert.match(simple,/id="cs-story-manual"/);assert.match(simple,/id="cs-story-manuscript-ready"/);assert.match(simple,/sourceProjectId:carriedSource/);
 assert.match(entry,/await api.openSession\(mediaSession\)/);assert.match(entry,/await api.newSession\(\)/);
 assert.ok(sw.includes('/creator-suite/story-production-tools-v1.mjs'));assert.ok(sw.includes('/creator-suite/story-production-editor-v1.mjs'));
});

test('actual Story intake UI saves a full pasted book for human creation and invokes the shared agent for AI creation',async()=>{
 const dom=new JSDOM('<header class="cs-header"><div class="cs-header-actions"></div></header><div id="cs-agent-status"></div>',{url:'https://creator.example.test/creator-suite/index.html?mode=story&new=1',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,records=new Map(),sessions=[],calls=[];
 Object.assign(w,{File,Blob,TextEncoder,TextDecoder,structuredClone,DecompressionStream,confirm:()=>true});
 let session=null;
 w.CivweaveCreatorStoreV1={getArtifact:async key=>records.get(key),putArtifact:async v=>{records.set(v.id,v)},putArtifacts:async items=>{for(const v of items)records.set(v.id,v)}};
 w.CivweaveCreatorTextV1={newSession:async()=>{session={id:'session:ui-'+(sessions.length+1),mediaType:'text'};sessions.push(session);return session},getSession:()=>session,flush:async()=>{},renameDocument:async title=>{session.title=title},getText:()=>'',getDocumentStatus:()=>({wordCount:0,revision:1}),getDocument:()=>({sessionId:session?.id,revision:1,blocks:[]})};
 w.CivweaveCreatorSuiteV1={select(){}};
 w.CivweaveCreatorDocumentAgentV1={isRunning:()=>false,run:async options=>{calls.push(options);w.dispatchEvent(new w.CustomEvent('creator-suite:document-stream',{detail:{sessionId:session.id,phase:'start'}}));w.dispatchEvent(new w.CustomEvent('creator-suite:document-stream',{detail:{sessionId:session.id,phase:'delta',fragment:'Generated scene fragment'}}));return{completed:false,stopped:false}}};
 try{
  for(const path of ['public/creator-suite/shared/source-file-reader-v1.js','public/creator-suite/shared/longform-source-tools-v1.js','public/creator-suite/simple-workspace-v1.js'])w.eval(await readFile(path,'utf8'));
  const $=id=>w.document.getElementById(id);
  const original='Whole book text. '.repeat(10000)+'END OF BOOK';
  $('cs-story-title').value='Entire book';$('cs-story-rights').value='owned';$('cs-story-pages').value=original;
  const settle=async()=>{for(let i=0;i<200&&w.CivweaveCreatorSimpleWorkspaceV1.isBusy();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.equal(w.CivweaveCreatorSimpleWorkspaceV1.isBusy(),false);};
  $('cs-story-manual').click();await settle();
  assert.equal(sessions.length,1);const input=records.get('simple-input:'+session.id);
  assert.equal(input.authoring,'human');assert.equal(await input.files[0].blob.text(),original);assert.ok(!($('cs-story-author-tools').hidden));assert.equal(calls.length,0);
  const job=records.get('longform:'+session.id);assert.ok(job.sources[0].windows>100);
  const savedId=session.id;
  $('cs-simple-start').click();await settle();
  assert.equal(sessions.length,2);assert.notEqual(session.id,savedId);assert.equal(calls.length,1);
  assert.equal(calls[0].longform,true);assert.equal(calls[0].projectPermission.sessionId,session.id);assert.match(calls[0].objective,/entire supplied story/);
  assert.match($('cs-simple-stream').textContent,/Generated scene fragment/);
  assert.equal(records.get('simple-input:'+savedId).authoring,'human');
 }finally{dom.window.close()}
});
