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