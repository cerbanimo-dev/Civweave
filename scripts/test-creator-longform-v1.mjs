import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';
import * as storyBridge from '../public/creator-suite/story-screenplay-bridge-v1.mjs';
const dir='public/creator-suite/';
const scripts=await Promise.all(['public/app/content-provenance-v1.js',dir+'shared/structured-document-v1.js',dir+'shared/session-store-v1.js',dir+'shared/crash-journal-v1.js',dir+'shared/ai-tools-v1.js',dir+'text-editor-v1.js',dir+'shared/source-file-reader-v1.js',dir+'shared/longform-source-tools-v1.js'].map(p=>readFile(p,'utf8')));
const agentSource=await readFile(dir+'document-agent-v1.js','utf8');
function harness(){
 const dom=new JSDOM('<div id="cs-text-editor" contenteditable="true"></div><input id="cs-document-name"><button id="cs-save-document-name"></button><p id="cs-document-status"></p>',{url:'https://creator.example.test/creator-suite/',runScripts:'outside-only'});
 const w=dom.window;
 Object.defineProperty(w,'crypto',{value:webcrypto});Object.defineProperty(w,'indexedDB',{value:new IDBFactory()});
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder,Blob,DecompressionStream});
 Object.defineProperty(w.HTMLElement.prototype,'innerText',{configurable:true,get(){return this.textContent},set(v){this.textContent=v}});
 for(const script of scripts)w.eval(script);
 const editor=w.CivweaveCreatorTextV1;editor.init();
 const store=w.CivweaveCreatorStoreV1,lib=w.CivweaveLongformSourceToolsV1,reader=w.CivweaveSourceFileReaderV1;
 const begin=agentSource.indexOf('async function runLongform('),end=agentSource.indexOf('async function run({objective',begin);assert.ok(begin>=0&&end>begin);
 const streamStart=agentSource.indexOf('function streamEvent('),streamEnd=agentSource.indexOf('function parse(',streamStart);assert.ok(streamStart>=0&&streamEnd>streamStart);
 const events=[];w.addEventListener('creator-suite:document-stream',e=>events.push(e.detail));
 const run=w.eval('(()=>{let stopRequested=false;const status=()=>{},text=(v,n)=>String(v??"").slice(0,n),parse=r=>r.outputJson;'+agentSource.slice(streamStart,streamEnd)+agentSource.slice(begin,end)+';return runLongform;})()');
 const sessionId=editor.getSession().id;
 const runJob=(infer,controller=new AbortController())=>run({agent:editor,tools:w.CivweaveCreatorToolsV1,runtime:{},value:{provider:'local',model:'fixture'},route:{kind:'downloaded-local'},selectedModel:{},loaders:{},runCodeInference:infer,requestRuntime:{},projectPermission:{sessionId},sessionId,chosen:'Create a complete adaptation',profile:'large',limit:3,native:false,controller,loadStoryBridge:async()=>storyBridge});
 return{dom,w,editor,store,lib,reader,sessionId,runJob,events};
}
const file=(name,text,role='source')=>({name,role,blob:new Blob([text],{type:'text/plain'})});
const entry=(id,files,prompt='')=>({id:'simple-input:'+id,sessionId:id,files,prompt,pipeline:'script',longform:true});
const reply=outputJson=>({status:'success',actual:{provider:'local',model:'fixture'},outputJson});
function zip(entries,reader,deflate=true){
 const locals=[],central=[];let offset=0;
 for(const [name,text] of entries){const n=Buffer.from(name),data=Buffer.from(text),packed=deflate?deflateRawSync(data):data,crc=reader.crc32(data),h=Buffer.alloc(30),c=Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(deflate?8:0,8);h.writeUInt32LE(crc,14);h.writeUInt32LE(packed.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(deflate?8:0,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  locals.push(h,n,packed);central.push(c,n);offset+=h.length+n.length+packed.length;
 }
 const directory=Buffer.concat(central),tail=Buffer.alloc(22);tail.writeUInt32LE(0x06054b50);tail.writeUInt16LE(entries.length,8);tail.writeUInt16LE(entries.length,10);tail.writeUInt32LE(directory.length,12);tail.writeUInt32LE(offset,16);return new Blob([...locals,directory,tail]);
}
test('DOCX, EPUB spine order, FDX and archive rejection use the actual reader',async()=>{
 const h=harness();try{
  const docx=zip([['word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Chapter one</w:t></w:r></w:p><w:p><w:r><w:t>Last paragraph</w:t></w:r></w:p></w:body></w:document>']],h.reader);
  assert.equal(await h.reader.read(docx,'book.docx'),'Chapter one\n\nLast paragraph');
  const epub=zip([['META-INF/container.xml','<container><rootfiles><rootfile full-path="OPS/content.opf"/></rootfiles></container>'],['OPS/content.opf','<package><manifest><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>'],['OPS/b.xhtml','<html><body><p>Second chapter</p></body></html>'],['OPS/a.xhtml','<html><body><p>First chapter</p></body></html>']],h.reader);
  assert.equal(await h.reader.read(epub,'book.epub'),'First chapter\n\nSecond chapter');
  assert.equal(await h.reader.read(new Blob(['<FinalDraft><Content><Paragraph><Text>INT. ROOM</Text></Paragraph><Paragraph><Text>Hello</Text></Paragraph></Content></FinalDraft>']),'scene.fdx'),'INT. ROOM\n\nHello');
  await assert.rejects(h.reader.archive(zip([['../evil','bad']],h.reader,false)),/Unsafe/);
  await assert.rejects(h.reader.read(new Blob(['<html>not an archive</html>']),'bad.docx'),/Invalid ZIP/);
  assert.throws(()=>h.reader.relative('OPS/content.opf','../../outside'),/escapes/);
 }finally{h.dom.window.close()}
});
test('source library preserves every character and supports paginated pulls, notes and searches',async()=>{
 const h=harness();try{
  const source=Array.from({length:150},(_,i)=>'SECTION-'+i+' '+('a'.repeat(1210))+'\n').join('')+'💚 FINAL';
  const input=entry(h.sessionId,[file('book.txt',source),file('notes.md','Use names consistently.','notes')],'Keep the ending.');
  const job=await h.lib.prepare(h.sessionId,input);
  assert.equal(job.plan[0].sourceId,'source-1');
  assert.equal(job.sources.length,3);
  const sourceInfo=job.sources[0];let joined='';
  for(let i=0;i<sourceInfo.windows;i++)joined+=(await h.lib.sourceRead(job,{sourceId:'source-0',index:i})).text;
  assert.equal(joined,source);
  let next={sourceStart:0,index:0},hits=[];while(next){const page=await h.lib.sourceSearch(job,{query:'FINAL',...next});hits.push(...page.hits);next=page.next}
  assert.equal(hits.length,1);assert.match(hits[0].excerpt,/FINAL/);
  await assert.rejects(h.lib.sourceRead(job,{sourceId:'other-project',index:0}),/not found/);
  assert.equal((await h.lib.prepare(h.sessionId,input)).plan.length,job.plan.length);
  assert.throws(()=>h.lib.completeSection({...job,sectionEdits:0},{role:'source',index:0}),/Save an output edit/);
  assert.throws(()=>h.lib.checkEdits([{op:'replaceAll'}],3),/targeted/);
  assert.equal(h.lib.documentView({sessionId:h.sessionId,revision:1,blocks:[{id:'x',text:'x'.repeat(3500)}]},{blockId:'x',offset:1200}).blocks[0].nextOffset,2400);
 }finally{h.dom.window.close()}
});
test('actual longform loop reads and edits beyond 40 calls; persisted cursor resumes without replay',async()=>{
 const h=harness();try{
  const original=Array.from({length:23},(_,i)=>('Scene '+i+' ').padEnd(1200,'x')).join('');
  await h.editor.renameDocument('Adaptation');await h.store.putArtifact(entry(h.sessionId,[file('script.txt',original),file('notes.txt','Preserve the ending.','notes')]));
  const controller=new AbortController();let calls=0;const completed=new Set();const phases=new Map();
  const infer=async(_config,messages)=>{
   calls++;
   const prompt=messages.at(-1).content,current=JSON.parse(prompt.split('\nCurrent source: ')[1].split('\nRecent notes')[0]);
   const cursor=Number(prompt.match(/Section (\d+)\/\d+/)[1]);
   const phase=phases.get(cursor)||0;phases.set(cursor,phase+1);
   if(current.role==='notes')return reply({type:'section.done',summary:'Preserve ending.'});
   if(phase===0)return reply({type:'source.read',sourceId:current.sourceId,index:current.index});
   if(phase===1)return reply({type:'document.inspect',start:0,limit:1});
   if(phase===2)return reply({type:'edit',edits:[{op:'append',block:{type:'paragraph',text:'Output for source window '+current.index}}]});
   completed.add(current.index);return reply({type:'section.done',note:'Adapted passage'});
  };
  const stopOnProgress=e=>{if(e.detail.completed===7)controller.abort()};
  h.w.addEventListener('creator-suite:longform-progress',stopOnProgress);
  const first=await h.runJob(infer,controller);assert.equal(first.completed,false);
  const checkpoint=await h.store.getArtifact(h.lib.key(h.sessionId));assert.equal(checkpoint.cursor,7);
  const revision=h.editor.getDocument().revision;
  h.w.removeEventListener('creator-suite:longform-progress',stopOnProgress);
  await h.editor.openSession(await h.store.getSession(h.sessionId));
  assert.equal(h.editor.getDocument().revision,revision);
  const second=await h.runJob(infer);assert.equal(second.completed,true);assert.ok(calls>40);
  const final=await h.store.getArtifact(h.lib.key(h.sessionId));assert.equal(final.cursor,final.plan.length);assert.equal(final.finished,true);
  const doc=h.editor.getDocument();assert.equal(doc.blocks.length,23);assert.equal(completed.size,23);assert.match(doc.blocks.at(-1).text,/window 22$/);
  const saved=await h.store.getSession(h.sessionId);assert.equal((await h.w.CivweaveContentProvenanceV1.verifySession(saved)).valid,true);
  assert.equal((await h.lib.sourceRead(final,{sourceId:'source-0',index:0})).text,original.slice(0,1200));
 }finally{h.dom.window.close()}
});

test('Story Path uses the same resumable source loop and stream events, rejects malformed scenes before saving, and exposes the saved screenplay',async()=>{
 const h=harness();try{
  await h.editor.renameDocument('Lantern relay');
  await h.store.putArtifact({...entry(h.sessionId,[file('manuscript.txt','Iona checks the lantern.'),file('notes.txt','Keep Iona.','notes')]),pipeline:'story'});
  let malformed=false,valid=false,done=false;
  const infer=async(_config,messages,options)=>{
   const current=JSON.parse(messages.at(-1).content.split('\nCurrent source: ')[1].split('\nRecent notes')[0]);
   if(current.role==='notes')return reply({type:'section.done',summary:'Keep Iona.'});
   if(!malformed){malformed=true;options.onToken('Invalid preview');return reply({type:'edit',edits:[{op:'append',block:{type:'paragraph',text:'Not a scene'}}]});}
   if(!valid){valid=true;assert.equal(h.editor.getDocument().blocks.length,0);options.onToken('SCENE: Lantern relay');return reply({type:'edit',edits:[{op:'append',block:{type:'paragraph',text:'SCENE: Lantern relay\nSETTING: Pier\nACTION: Iona checks the lantern.\nIONA: The flame holds.'}}]});}
   done=true;return reply({type:'section.done',note:'Adapted'}); 
  };
  const result=await h.runJob(infer);
  assert.equal(result.completed,true);assert.ok(done);
  const project=await storyBridge.loadScreenplay(h.store,h.sessionId);
  assert.equal(project.scenes.length,1);assert.equal(project.scenes[0].setting,'Pier');
  assert.equal(h.editor.getDocument().blocks.length,1);
  assert.ok(h.events.some(e=>e.phase==='delta'&&e.fragment==='SCENE: Lantern relay'));
  const record={id:'story-review:'+h.sessionId,sessionId:h.sessionId,version:1,state:{fixture:true}};
  await h.store.saveStoryReview(record,0);
  await assert.rejects(h.store.saveStoryReview({...record,state:{stale:true}},0),/Another editor/);
  assert.deepEqual((await h.store.getArtifact(record.id)).state,{fixture:true});
 }finally{h.dom.window.close()}
});

test('book-length Story source is preserved in full and concepts create multiple saved scenes instead of one sample',async()=>{
 const h=harness();try{
  const concept=('Iona and Ren plan the long lantern relay.\n'.repeat(900))+' FINAL STORY DETAIL';
  await h.editor.renameDocument('Lantern relay');
  const input={...entry(h.sessionId,[file('concept.txt',concept),file('notes.txt','Preserve names.','notes')]),pipeline:'story',storyInputKind:'concept',targetSections:4};
  await h.store.putArtifact(input);
  const job=await h.lib.prepare(h.sessionId,input);
  assert.ok(job.sources[0].characters>12000);let recovered='';
  for(let i=0;i<job.sources[0].windows;i++)recovered+=(await h.lib.sourceRead(job,{sourceId:'source-0',index:i})).text;
  assert.equal(recovered,concept);assert.equal(job.plan.filter(x=>!x.sourceId).length,4);
  let calls=0;const seen=new Set();
  const infer=async(_config,messages,options)=>{
   calls++;const current=JSON.parse(messages.at(-1).content.split('\nCurrent source: ')[1].split('\n')[0]);
   if(current.role==='notes')return reply({type:'section.done',summary:'Keep the original continuity.'});
   if(seen.has(current.index))return reply({type:'section.done',note:'Scene written'});
   seen.add(current.index);options.onToken('Scene '+(current.index+1));
   return reply({type:'edit',edits:[{op:'append',block:{type:'paragraph',text:'SCENE: Scene '+(current.index+1)+'\nSETTING: Harbour\nACTION: Iona and Ren continue the relay.\nIONA: Keep going.'}}]});
  };
  const result=await h.runJob(infer);assert.equal(result.completed,true);assert.ok(calls>12);
  const project=await storyBridge.loadScreenplay(h.store,h.sessionId);
  assert.equal(project.scenes.length,4);assert.equal(project.scenes.at(-1).title,'Scene 4');assert.ok(h.events.some(e=>e.fragment==='Scene 4'));
 }finally{h.dom.window.close()}
});
