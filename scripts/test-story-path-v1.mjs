import assert from 'node:assert/strict';
import test from 'node:test';
import {createStoryPath,readStorySourceFile} from '../public/creator-suite/story-path-core-v1.mjs';

let serial=0;
const id=()=> 'story-'+(++serial),clock=()=> '2026-12-02T04:00:00Z';
const input={title:'Lantern relay',source:'On the windy pier, Iona checks a lantern.\n\nIONA: The flame still holds.',rights:'owned'};
const make=(save,saved)=>createStoryPath({id,clock,saved,save});

test('source → draft → review → approved cues and export; no unpublished notes in FilmCraft package',()=>{
 let saved;
 let path=make(next=>{saved=next;});
 assert.throws(()=>path.start({...input,rights:''}),/rights/i);
 assert.equal(path.snapshot().sources.length,0);
 path.start(input);
 assert.equal(saved.studio.sources[0].text,input.source);
 const pitch=path.suggest();assert.match(pitch.lines,/IONA: The flame still holds/);
 path.draft({...pitch,setting:'Wooden pier',action:'Iona lifts the lantern.'});
 assert.equal(path.selected().status,'review-required');
 for(const kind of ['film','stage','captions','screenplay'])assert.throws(()=>path.output(kind),/Approve/);
 assert.throws(()=>path.rehearsal(),/Approve/);
 path=make(next=>{saved=next;},saved);
 path.draft({...pitch,setting:'Lighthouse',action:'Iona lifts the lantern.'});
 assert.equal(path.snapshot().proposals[0].status,'rejected');
 path.approve();
 path=make(next=>{saved=next;},saved);
 assert.equal(path.rehearsal().location,'Lighthouse');
 assert.equal(path.rehearsal().cues[0].text,'The flame still holds.');
 assert.match(path.output('screenplay').body,/LIGHTHOUSE/);
 assert.match(path.output('captions').body,/^WEBVTT/);
 assert.ok(JSON.parse(path.output('stage').body).geometry.faces.length);
 const out=path.output('film').body,film=JSON.parse(out);
 assert.equal(film.sceneCount,1);assert.equal(film.edit[0].status,'awaiting-visual-media');
 assert.doesNotMatch(out,/On the windy pier/);
 assert.throws(()=>path.draft(pitch),/already approved/);
});
test('no draft or approval is credited if storage fails',()=>{
 let fail=false;
 const path=make(()=>{if(fail)throw Error('disk full');});
 path.start(input);
 fail=true;
 assert.throws(()=>path.draft(path.suggest()),/disk full/);
 assert.equal(path.selected(),null);
 fail=false;path.draft(path.suggest());
 fail=true;assert.throws(()=>path.approve(),/disk full/);
 assert.equal(path.selected().status,'review-required');
});
test('no source revision is recorded for malformed edits or damaged storage',()=>{
 assert.throws(()=>make(()=>{},{schema:'corrupt'}),/Saved story format/);
 const path=make(()=>{});
 path.start(input);
 path.draft(path.suggest());const prior=path.selected();
 assert.throws(()=>path.draft({...path.suggest(),lines:'No character name'}),/SPEAKER/);
 assert.equal(path.selected().id,prior.id);
 assert.equal(path.selected().status,'review-required');
});
test('plain-text import preserves author text and rejects binary, wrong extension and oversize',async()=>{
 const fake=(name,input)=>{const bytes=typeof input==='string'?new TextEncoder().encode(input):new Uint8Array(input);return {name,size:bytes.length,arrayBuffer:async()=>bytes.buffer};};
 assert.deepEqual(await readStorySourceFile(fake('Lantern.fountain','  IONA: The flame.\r\n')), {title:'Lantern',text:'  IONA: The flame.\r\n'});
 await assert.rejects(readStorySourceFile(fake('story.pdf','Test')),/Choose a/);
 await assert.rejects(readStorySourceFile(fake('broken.txt',[255,0])),/UTF-8/);
 await assert.rejects(readStorySourceFile(fake('empty.txt','   ')),/readable/);
 await assert.rejects(readStorySourceFile(fake('big.md','a'.repeat(12001))),/12,000/);
});
import {parseScreenplay,loadScreenplay,screenplayBatch,combineStoryFilmPlans} from '../public/creator-suite/story-screenplay-bridge-v1.mjs';
const sceneText=i=>`SCENE: Scene ${i}\nSETTING: Pier ${i}\nACTION: A lantern glows.\nIONA: Cue ${i}.`;
const scriptDoc=n=>({sessionId:'story-source-1',revision:3,title:'Lantern relay',blocks:Array.from({length:n},(_,i)=>({type:'paragraph',text:sceneText(i+1)}))});
test('whole screenplay bridge reads every scene and exposes ordered review batches',async()=>{
 const doc=scriptDoc(43),entry={sessionId:doc.sessionId,pipeline:'story'},job={sessionId:doc.sessionId,finished:true,cursor:3,plan:[1,2,3]};
 const records=new Map([['simple-input:'+doc.sessionId,entry],['longform:'+doc.sessionId,job],['document:'+doc.sessionId,doc]]);
 const store={getArtifact:async id=>records.get(id),getSession:async id=>({id,mediaType:'text',title:'Lantern relay'})};
 const project=await loadScreenplay(store,doc.sessionId);
 assert.equal(project.scenes.length,43);
 assert.deepEqual([0,1,2].flatMap(i=>screenplayBatch(project,i)).map(x=>x.title),project.scenes.map(x=>x.title));
 assert.throws(()=>screenplayBatch(project,3),/Unknown/);
 job.finished=false;await assert.rejects(loadScreenplay(store,doc.sessionId),/Complete/);
 assert.throws(()=>parseScreenplay({...doc,blocks:[{type:'paragraph',text:'Not a scene'}]}),/SCENE/);
 assert.throws(()=>parseScreenplay({...doc,blocks:[{type:'paragraph',text:sceneText(1)+'\nAn invalid line'}]}),/Invalid screenplay/);
});
test('imported scenes are individually reviewed, preserve order after revision, and yield real rehearsal and film exports',async()=>{
 const project=scriptDoc(3),scenes=parseScreenplay(project);let saved;
 let path=make(next=>{saved=next;});
 path.startScreenplay({title:project.title,rights:'owned',sessionId:project.sessionId,revision:3,batchIndex:0,scenes});
 assert.equal(path.scenes().length,3);
 assert.ok(path.scenes().every(x=>x.status==='review-required'));
 assert.throws(()=>path.output('film'),/Approve/);
 path.selectScene(path.scenes()[1].id);
 path.draft({...path.suggest(),setting:'Revised pier'});
 path.approve();assert.equal(path.rehearsal().location,'Revised pier');
 assert.equal(JSON.parse(path.output('film').body).sceneCount,1);
 path=make(next=>{saved=next;},saved);
 path.selectScene(path.scenes()[0].id);path.approve();
 path.selectScene(path.scenes()[2].id);path.approve();
 const film=JSON.parse(path.output('film').body);
 assert.deepEqual(film.edit.filter(e=>e.track==='visual').map(e=>e.title),['Scene 1','Scene 2','Scene 3']);
 assert.match(path.output('captions').body,/Cue 3/);
 assert.ok(JSON.parse(path.output('stage').body).geometry.faces.length);
});
test('asynchronous persistence completes before a scene is credited, and failed saves preserve the prior state',async()=>{
 let fail=false;
 const path=make(async()=>{if(fail)throw Error('storage failed');});
 await path.startScreenplay({title:'Story',rights:'owned',sessionId:'story-source-1',revision:1,batchIndex:0,scenes:parseScreenplay(scriptDoc(2))});
 fail=true;await assert.rejects(path.approve(),/storage failed/);
 assert.equal(path.selected().status,'review-required');
 fail=false;await path.approve();assert.equal(path.selected().status,'approved');
});

test('full film timeline combines all approved batches with continuous offsets and rejects partial batches',()=>{
 const project={...scriptDoc(21),id:'session:story',scenes:parseScreenplay(scriptDoc(21))};
 const plans=[0,1].map(i=>{
  const path=make(()=>{});
  path.startScreenplay({title:project.title,rights:'owned',sessionId:project.id,revision:project.revision,batchIndex:i,scenes:screenplayBatch(project,i)});
  for(const scene of path.scenes()){path.selectScene(scene.id);path.approve();}
  return JSON.parse(path.output('film').body);
 });
 const merged=combineStoryFilmPlans(project,plans);
 assert.equal(merged.sceneCount,21);assert.equal(merged.seconds,plans[0].seconds+plans[1].seconds);
 assert.equal(merged.edit.find(e=>e.title==='Scene 21').start,plans[0].seconds);
 assert.throws(()=>combineStoryFilmPlans(project,[plans[0]]),/every screenplay batch/);
 assert.throws(()=>combineStoryFilmPlans(project,[plans[0],{...plans[1],rights:'licensed'}]),/rights/);
});

import {resolveStoryProject,listManualStories,listScreenplayStories} from '../public/creator-suite/story-projects-v1.mjs';
test('new manual paths never reopen or overwrite the legacy first story',()=>{
 const data=new Map(),storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 const route=query=>resolveStoryProject(new URLSearchParams(query),id);
 const legacy=route('legacy=1'),newA=route('new=manual'),newB=route('new=manual');
 assert.equal(route('').kind,'hub');assert.notEqual(newA.key,legacy.key);assert.notEqual(newA.key,newB.key);
 const open=key=>make(next=>storage.setItem(key,JSON.stringify(next)),JSON.parse(storage.getItem(key)||'null'));
 const old=open(legacy.key);old.start(input);old.draft(old.suggest());old.approve();
 const original=storage.getItem(legacy.key);
 const fresh=open(newA.key);assert.equal(fresh.snapshot().project,null);
 fresh.start({...input,title:'Second story'});fresh.draft(fresh.suggest());
 const third=open(newB.key);assert.equal(third.snapshot().project,null);third.start({...input,title:'Third story'});
 assert.equal(storage.getItem(legacy.key),original);
 assert.equal(open(route('manual='+newA.manual).key).snapshot().project.title,'Second story');
 assert.equal(open(legacy.key).selected().status,'approved');
 assert.deepEqual(listManualStories(storage).map(x=>x.title),['Lantern relay','Second story','Third story']);
 assert.ok(listManualStories(storage)[0].legacy);
 assert.equal(route('session=session%3A123').kind,'screenplay');
 assert.throws(()=>route('manual=../bad'),/Invalid story ID/);
});
test('saved story library distinguishes completed screenplays from resumable drafts and excludes unrelated documents',async()=>{
 const sessions=[{id:'session:ready',title:'Finished',mediaType:'text'},{id:'session:paused',title:'In progress',mediaType:'text'},{id:'session:other',title:'Other',mediaType:'text'}];
 const artifacts=new Map([
  ['simple-input:session:ready',{sessionId:'session:ready',pipeline:'story'}],
  ['longform:session:ready',{sessionId:'session:ready',finished:true,cursor:1,plan:[{}]}],
  ['simple-input:session:paused',{sessionId:'session:paused',pipeline:'story'}],
  ['simple-input:session:other',{sessionId:'session:other',pipeline:'write'}]
 ]);
 const rows=await listScreenplayStories({listSessions:async()=>sessions,getArtifact:async id=>artifacts.get(id)});
 assert.equal(rows.length,2);assert.equal(rows[0].href,'?session=session%3Aready');
 assert.match(rows[1].href,/mode=story&resume=session%3Apaused/);
 assert.match(rows[0].editHref,/mode=story&resume=session%3Aready/);
});
