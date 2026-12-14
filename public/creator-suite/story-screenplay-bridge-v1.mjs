// The screenplay is a saved Creator document, not a second AI engine.
export const STORY_BATCH_SIZE=20;
export const STORY_PIPELINE='story';
const trim=value=>String(value??'').trim();
export function parseScreenplay(document){
 if(!Array.isArray(document?.blocks))throw Error('Saved screenplay is unavailable.');
 const raw=document.blocks.filter(b=>b.type!=='divider').map(b=>String(b.text||'')).join('\n').replace(/\r\n?/g,'\n');
 const rows=raw.split('\n').map(trim).filter(Boolean);
 const scenes=[];let scene=null;
 const finish=()=>{
  if(!scene)return;
  if(!scene.title||scene.title.length>140||!scene.setting||scene.setting.length>100||!scene.action||scene.action.length>1100||!scene.lines.length||scene.lines.length>60||scene.lines.join('\n').length>16000)throw Error('Scene '+(scenes.length+1)+' is missing a required field or exceeds the rehearsal field limits. Edit the saved screenplay, then reopen Story Path.');
  scenes.push({...scene,lines:scene.lines.join('\n')});
 };
 for(const row of rows){
  const marker=row.match(/^SCENE:\s*(.+)$/i);
  if(marker){finish();scene={title:marker[1].trim(),setting:'',action:'',lines:[]};continue}
  if(!scene)throw Error('Screenplay must begin with SCENE: title. Edit the saved document before opening rehearsal.');
  const setting=row.match(/^SETTING:\s*(.+)$/i),action=row.match(/^ACTION:\s*(.+)$/i);
  if(setting&&!scene.setting&&!scene.action&&!scene.lines.length){scene.setting=setting[1].trim();continue}
  if(action&&scene.setting&&!scene.action&&!scene.lines.length){scene.action=action[1].trim();continue}
  const dialogue=row.match(/^([^:]{1,40}):\s*(\S.*)$/);
  if(!scene.setting||!scene.action||!dialogue||dialogue[2].length>1300||/^(scene|setting|action)$/i.test(dialogue[1].trim()))throw Error('Invalid screenplay line in scene '+(scenes.length+1)+'. Use SCENE, SETTING, ACTION, then SPEAKER: dialogue. No lines were silently dropped.');
  scene.lines.push(row);
 }
 finish();if(!scenes.length)throw Error('No screenplay scenes found. Return to the saved screenplay and edit its format.');
 return scenes;
}
export async function loadScreenplay(store,sessionId){
 if(typeof sessionId!=='string'||!/^[a-zA-Z0-9_:-]{1,180}$/.test(sessionId))throw Error('Invalid screenplay project reference.');
 const [entry,job,doc,session,human]=await Promise.all([store.getArtifact('simple-input:'+sessionId),store.getArtifact('longform:'+sessionId),store.getArtifact('document:'+sessionId),store.getSession(sessionId),store.getArtifact('story-human-ready:'+sessionId)]);
 const finished=job?.sessionId===sessionId&&job.finished===true&&job.cursor===job.plan?.length;
 const humanReady=entry?.authoring==='human'&&human?.sessionId===sessionId&&human.confirmed===true&&human.revision===doc?.revision;
 if(entry?.sessionId!==sessionId||entry.pipeline!==STORY_PIPELINE||!(finished||humanReady)||doc?.sessionId!==sessionId||session?.id!==sessionId||session.mediaType!=='text')throw Error('Complete your saved Story Path screenplay in Creator Suite first.');
 return {id:sessionId,title:trim(doc.title||session.title||'Story').slice(0,140),revision:doc.revision,rights:entry.rights||'',scenes:parseScreenplay(doc)};
}
export function screenplayBatch(project,index){
 if(!Number.isSafeInteger(index)||index<0||index>=Math.ceil(project.scenes.length/STORY_BATCH_SIZE))throw Error('Unknown scene batch.');
 return project.scenes.slice(index*STORY_BATCH_SIZE,(index+1)*STORY_BATCH_SIZE);
}

 // Combine existing FilmCraft interchange packages only after every scene in
 // the same screenplay revision has been reviewed by a human.
export function combineStoryFilmPlans(project,plans){
 const expected=Math.ceil(project.scenes.length/STORY_BATCH_SIZE);
 if(!Array.isArray(plans)||plans.length!==expected)throw Error('Approve every screenplay batch before exporting the full film plan.');
 const rights=plans[0]?.rights,edit=[],mediaRequests=[],subtitles=[],sceneIds=[],batches=[];
 let seconds=0,count=0;
 for(let i=0;i<plans.length;i++){
  const plan=plans[i],size=screenplayBatch(project,i).length;
  if(plan?.schema!=='civweave.filmcraft-interchange.v1'||plan.sceneCount!==size||plan.rights!==rights||!Number.isFinite(plan.seconds)||plan.seconds<0||!Array.isArray(plan.edit)||!Array.isArray(plan.provenance?.sceneIds)||plan.provenance.sceneIds.length!==size)throw Error('Every scene must be approved and source rights must match across all batches.');
  for(const id of plan.provenance.sceneIds){if(sceneIds.includes(id))throw Error('Duplicate approved scene reference.');sceneIds.push(id);}
  edit.push(...plan.edit.map(e=>({...e,start:e.start+seconds})));
  mediaRequests.push(...plan.mediaRequests);subtitles.push(...plan.subtitles);
  batches.push({index:i,sourceProject:plan.sourceProject,productionRevision:plan.provenance.productionRevision,sceneCount:size});
  seconds+=plan.seconds;count+=size;
 }
 return {...plans[0],sourceProject:'creator:'+project.id,title:project.title,sourceTitle:project.title,seconds,sceneCount:count,edit,mediaRequests,subtitles,provenance:{sceneIds,screenplayRevision:project.revision,batches}};
}
