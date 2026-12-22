import {STORY_STATE} from './story-path-core-v1.mjs';
const MANUAL_PREFIX=STORY_STATE+':manual:';
export function resolveStoryProject(params,makeId){
 const session=params.get('session'),manual=params.get('manual');
 if(session)return {kind:'screenplay',session};
 if(params.get('legacy')==='1')return {kind:'manual',key:STORY_STATE,legacy:true};
 if(params.get('new')==='manual'){
  const id=makeId();
  if(!/^[a-zA-Z0-9_-]{1,180}$/.test(id))throw Error('Invalid story ID.');
  return {kind:'manual',key:MANUAL_PREFIX+id,manual:id,fresh:true};
 }
 if(manual){
  if(!/^[a-zA-Z0-9_-]{1,180}$/.test(manual))throw Error('Invalid story ID.');
  return {kind:'manual',key:MANUAL_PREFIX+manual,manual};
 }
 return {kind:'hub'};
}
export function listManualStories(storage){
 const keys=new Set([STORY_STATE]);
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(MANUAL_PREFIX))keys.add(key);}
 const stories=[];
 for(const key of keys){
  try{
   const state=JSON.parse(storage.getItem(key)||'null'),project=state?.studio?.project;
   if(state?.schema!==STORY_STATE||!project)continue;
   const legacy=key===STORY_STATE,manual=key.slice(MANUAL_PREFIX.length);
   if(!legacy&&!/^[a-zA-Z0-9_-]{1,180}$/.test(manual))continue;
   stories.push({title:String(project.title||'Untitled story'),kind:'manual',href:legacy?'?legacy=1':'?manual='+encodeURIComponent(manual),status:state.studio.proposals?.some(x=>x.status==='approved')?'Approved scene':'Draft',legacy});
  }catch{/* Leave unrecognized legacy data untouched. */}
 }
 return stories;
}
export async function listScreenplayStories(store){
 const sessions=await store.listSessions();
 const stories=await Promise.all(sessions.filter(s=>s.mediaType==='text').map(async s=>{
  const entry=await store.getArtifact('simple-input:'+s.id);
  if(entry?.sessionId!==s.id||!['story','story-pages'].includes(entry.pipeline))return null;
  const job=await store.getArtifact('longform:'+s.id);
  const manual=entry.authoring==='human'?await store.getArtifact('story-human-ready:'+s.id):null;
  const doc=manual?await store.getArtifact('document:'+s.id):null;
  const ready=job?.sessionId===s.id&&job.finished===true&&job.cursor===job.plan?.length||manual?.confirmed===true&&manual.sessionId===s.id&&manual.revision===doc?.revision;
  const review=ready&&entry.pipeline==='story';
  const ref=encodeURIComponent(s.id);
  return {title:String(s.title||'Untitled screenplay'),kind:'screenplay',status:entry.pipeline==='story-pages'?(ready?'Manuscript ready to adapt':'Manuscript draft'):review?'Screenplay ready for review':'Draft · resume writing',href:review?'?session='+ref:'./index.html?mode=story&resume='+ref,editHref:'./index.html?mode=story&resume='+ref};
 }));
 return stories.filter(Boolean);
}
