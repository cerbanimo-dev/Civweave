import {resolveStoryProject,listManualStories,listScreenplayStories} from './story-projects-v1.mjs';
import {createStoryPath,STORY_STATE,readStorySourceFile} from './story-path-core-v1.mjs';
import {loadScreenplay,screenplayBatch,STORY_BATCH_SIZE,combineStoryFilmPlans} from './story-screenplay-bridge-v1.mjs';
import {createWorldweaver} from '../app/shared/worldweaver-core-v1.mjs';
import {createOpenSim3DPreview} from '../app/shared/worldweaver-3d-preview-v1.mjs';
import {projectWorld2D,renderWorldMap2D} from '../app/shared/worldweaver-map-2d-v1.mjs';
const $=id=>document.getElementById(id);
const icon={
 source:'M5 4h11a3 3 0 0 1 3 3v13H7a2 2 0 0 1-2-2z M5 16a3 3 0 0 1 3-3h11 M9 8h6',
 draft:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
 mud:'M4 5h16v14H4z M7 9l3 3-3 3 M13 15h4',
 world:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
 film:'M4 9h16v11H4z M4 9l-1-5 16-2 1 5-16 2 M8 4l3 4 M14 3l3 4'};
const steps=[['source','Pages'],['draft','Script'],['mud','Play'],['world','World'],['film','Film']];
let key=STORY_STATE,screenplayProject=null,batchIndex=0,batchScenes=[];
const params=new URLSearchParams(location.search);
const requestedSession=params.get('session');
const button=(label,fn,styles='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=styles;b.addEventListener('click',fn);return b;};
const say=message=>$('notice').textContent=message;
let path,raw=null,fileRead=0,step='',room='door',cue=0,viewer,worldOwner,instance;
const id=()=>crypto.randomUUID();
let reviewVersion=0;
const reviewStore=()=>globalThis.CivweaveCreatorStoreV1;
const reviewId=(index=batchIndex)=>'story-review:'+screenplayProject.id+':r'+screenplayProject.revision+':batch'+index;
async function setup(){
 if(screenplayProject){
  const stored=await reviewStore().getArtifact(reviewId());
  reviewVersion=stored?.version||0;
  path=createStoryPath({id,clock:()=>new Date().toISOString(),saved:stored?.state||null,save:async next=>{
   reviewVersion=await reviewStore().saveStoryReview({id:reviewId(),sessionId:screenplayProject.id,version:reviewVersion+1,state:next},reviewVersion);
  }});
  return;
 }
 raw=localStorage.getItem(key);
 path=createStoryPath({id,clock:()=>new Date().toISOString(),saved:raw?JSON.parse(raw):null,save(next){
  if(localStorage.getItem(key)!==raw)throw new Error('Another tab changed this story. Reload before editing.');
  const json=JSON.stringify(next);localStorage.setItem(key,json);raw=json;
 }});
}
function updateForm(){
 const info=path.suggest();
 $('scene-title').value=info.title;$('setting').value=info.setting;$('action').value=info.action;$('lines').value=info.lines;
}
function render(next,{focus=true,edit=false}={}){
 if(viewer){viewer.close();viewer=null;}
 step=next;
 const state=path.snapshot(),scene=path.selected(),has=Boolean(state.project),approved=scene?.status==='approved';
 $('steps').hidden=false;$('active-story').hidden=false;$('active-story').textContent=screenplayProject?.title||state.project?.title||'New manual story';
 renderSceneControls();
 const texts={source:has?'Saved':'Start',draft:approved?'Approved':has?'Draft':'Locked',mud:approved?'Open':'Locked',world:approved?'Open':'Locked',film:approved?'Open':'Locked'};
 $('steps').replaceChildren(...steps.map(([kind,label])=>{
  const b=button(label,()=>render(kind),'step');
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon[kind]+'"/></svg><span>'+label+'</span><span class="stage-status">'+texts[kind]+'</span>';
  b.disabled=kind==='draft'?!has:!['source','draft'].includes(kind)&&!approved;
  if(next===kind)b.setAttribute('aria-current','step');
  b.dataset.done=(kind==='source'&&has)||(kind==='draft'&&approved);return b; }));
 for(const [kind] of steps)$(kind).hidden=kind!==next;
 $('reset').hidden=!has;
 $('screenplay-import').hidden=!screenplayProject||has;
 $('source').hidden=Boolean(screenplayProject)||next!=='source';
 if(has){$('title').value=state.project.title;$('title').readOnly=true;$('source-file').disabled=true;$('rights').value=state.project.rights;$('rights').disabled=true;$('manuscript').value=state.sources[0].text;$('manuscript').readOnly=true;$('source-form').querySelector('button').hidden=true;}
 else {$('title').readOnly=false;$('source-file').disabled=false;$('rights').disabled=false;$('manuscript').readOnly=false;$('source-form').reset();$('source-form').querySelector('button').hidden=false;}
 if(next==='draft'){
  $('source-preview').textContent=screenplayProject?((()=>{const original=batchScenes[path.scenes().findIndex(x=>x.id===scene?.id)];return original?[original.title,original.setting,original.action,original.lines].join('\n\n'):'Saved screenplay reference';})()):state.sources[0].text;
  $('draft-form').hidden=(!edit&&Boolean(scene));$('review').hidden=edit||!scene;
  $('screenplay').textContent=path.screenplay();$('approve').hidden=approved;$('revise').hidden=approved;
  $('script-exports').hidden=!approved;
  $('next-scene').hidden=!screenplayProject||!path.scenes().some(x=>x.status==='review-required');
  if(!$('draft-form').hidden)updateForm();
 }
 if(next==='mud')showMUD();
 if(next==='world')tryAction(showWorld);
 if(next==='film')showFilm();
 if(focus){if(screenplayProject&&next==='source')$('screenplay-import-button').focus();else $(next+'-title').focus();}
}
function renderSceneControls(){
 const all=path.scenes(),selected=path.selected(),picker=$('scene-picker');
 $('scene-controls').hidden=!screenplayProject;
 if(!screenplayProject)return;
 picker.replaceChildren(...all.map((scene,i)=>{
  const o=document.createElement('option');o.value=scene.id;o.textContent=(batchIndex*STORY_BATCH_SIZE+i+1)+'. '+scene.title+' · '+(scene.status==='approved'?'Approved':'Review');return o;
 }));
 picker.disabled=!all.length;if(selected)picker.value=selected.id;
 const total=Math.ceil(screenplayProject.scenes.length/STORY_BATCH_SIZE);
 $('scene-progress').textContent=all.filter(x=>x.status==='approved').length+' of '+batchScenes.length+' scenes approved in batch '+(batchIndex+1)+' of '+total+' · '+screenplayProject.scenes.length+' total scenes';
 const links=[];
 for(const [label,target] of [['← Previous batch',batchIndex-1],['Next batch →',batchIndex+1]]){
  if(target<0||target>=total)continue;
  const a=document.createElement('a');a.className='story-link';a.textContent=label;a.href='?session='+encodeURIComponent(screenplayProject.id)+'&batch='+target;links.push(a);
 }
 $('batch-links').replaceChildren(...links);
}
function selectScene(sceneId){path.selectScene(sceneId);cue=0;room='door';render('draft');say('Review this scene before continuing to rehearsal.');}
async function showLibrary(){
 $('story-library').hidden=false;$('steps').hidden=true;
 const list=$('story-list');list.textContent='Loading saved stories…';
 let stories=[],errors=[];
 try{stories.push(...listManualStories(localStorage));}catch{errors.push('Manual story storage could not be opened.');}
 try{stories.push(...await listScreenplayStories(reviewStore()));}catch{errors.push('Screenplay storage could not be opened.');}
 list.replaceChildren();
 for(const story of stories){
  const row=document.createElement('article');row.className='story-project-row';
  const info=document.createElement('div'),title=document.createElement('strong'),status=document.createElement('p');
  title.textContent=story.title;status.textContent=story.status+(story.legacy?' · First story':'');info.append(title,status);
  const actions=document.createElement('div');actions.className='actions';
  const open=document.createElement('a');open.className='story-link';open.href=story.href;open.textContent='Open';actions.append(open);
  if(story.editHref&&story.editHref!==story.href){const edit=document.createElement('a');edit.className='story-link';edit.href=story.editHref;edit.textContent='Edit screenplay';actions.append(edit);}
  row.append(info,actions);list.append(row);
 }
 if(!stories.length){const empty=document.createElement('p');empty.textContent=errors.length?'No stories could be listed. Existing data has not been removed.':'No saved stories yet. Select New Story to begin.';list.append(empty);}
 say(errors.join(' ')||'Choose a saved story or start a new one.');
}
async function tryAction(fn){
 try{await fn();}catch(e){say(e instanceof Error?e.message:'Could not complete that action.');}
}
function showMUD(){
 const sample=path.rehearsal();
 const stage=room==='stage';
 $('mud-hud').textContent=stage
  ?'+------------------+\n| STAGE   ✦   [@] |\n+--------+---------+'
  :'+------------------+\n| DOOR    [@]  →  |\n+--------+---------+';
 $('room-title').textContent=stage?sample.location:'Backstage door';
 const last=cue>0?sample.cues[cue-1]:null;
 $('room-text').textContent=stage?(last?last.character.toUpperCase()+': '+last.text:sample.action):'The scene is just through the door.';
 const choices=stage?[button('← Backstage',()=>{room='door';showMUD();$('mud-actions').firstElementChild.focus();}),
  button(cue===sample.cues.length?'Replay cues':'Next cue →',()=>{
   cue=cue===sample.cues.length?0:cue+1;showMUD();$('mud-actions').lastElementChild.focus();},'primary')]
  :[button('Enter stage →',()=>{room='stage';showMUD();$('mud-actions').lastElementChild.focus();},'primary')];
 $('mud-actions').replaceChildren(...choices);
 $('mud-status').textContent=stage?'Cue '+cue+' / '+sample.cues.length:'';
}
function readStage(){return JSON.parse(path.output('stage').body);}
function showWorld(){
 const stage=readStage(),actor={kind:'human',principalId:'local:story-path'}; 
 worldOwner ||= createWorldweaver({id,authorize:({actor:who})=>who.kind==='human'&&who.principalId===actor.principalId});
 instance ||= worldOwner.dispatch({type:'create',guide:'moss',title:'Local story rehearsal'},actor).instance;
 const map=projectWorld2D(worldOwner.snapshot(),{worldRef:instance.id,layout:{sceneGeometry:stage.geometry}});
 const mapNode=renderWorldMap2D(map,{documentRef:document,onActivate:hit=>say('Selected '+hit.objectId)});
 $('stage-map').replaceChildren(mapNode);
 $('world-status').textContent=stage.region.objects.length+' stage objects. The map and 3D stage use the same geometry.';
 $('stage-view').hidden=false;
 try{viewer=createOpenSim3DPreview({canvas:$('stage-view'),getGeometry:()=>stage.geometry,onSelect:hit=>say('Selected '+hit.objectId)});viewer.update();}
 catch{$('stage-view').hidden=true;$('world-status').textContent='3D preview is unavailable here. Use the stage map below.';}
}
async function exportFullFilm(){
 if(!screenplayProject)throw Error('Open a generated screenplay first.');
 const latest=await loadScreenplay(reviewStore(),screenplayProject.id);
 if(latest.revision!==screenplayProject.revision)throw Error('The screenplay has changed. Reopen Story Path for its latest revision.');
 const plans=[];
 for(let i=0;i<Math.ceil(screenplayProject.scenes.length/STORY_BATCH_SIZE);i++){
  const record=await reviewStore().getArtifact(reviewId(i));
  if(!record?.state)throw Error('Batch '+(i+1)+' has not been reviewed.');
  const batch=createStoryPath({id,clock:()=>new Date().toISOString(),saved:record.state,save(){throw Error('Export is read-only.')}});
  const scenes=batch.scenes();
  if(scenes.length!==screenplayBatch(screenplayProject,i).length||scenes.some(x=>x.status!=='approved'))throw Error('Approve every scene in batch '+(i+1)+' first.');
  plans.push(JSON.parse(batch.output('film').body));
 }
 const plan=combineStoryFilmPlans(screenplayProject,plans);
 saveDownload('full-film-plan.json','application/json',JSON.stringify(plan,null,2));
}
function showFilm(){
 const plan=JSON.parse(path.output('film').body);
 const info=[plan.sceneCount+' approved scene'+(plan.sceneCount===1?'':'s')+(screenplayProject?' in this batch; other batches exported separately':''),Math.round(plan.seconds)+' seconds of cues','Shot and audio placeholders; no finished media'];
 $('full-film').hidden=!screenplayProject;
 $('film-plan').replaceChildren(...info.map(x=>{const li=document.createElement('li');li.textContent=x;return li;}));
}
function saveDownload(name,type,body){
 const url=URL.createObjectURL(new Blob([body],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 say('Downloaded '+name+'. It was not shared.');
}
function download(kind){
 const {name,type,body}=path.output(kind);
 const fileName=screenplayProject?'batch-'+(batchIndex+1)+'-'+(kind==='film'?'':('scene-'+(batchIndex*STORY_BATCH_SIZE+path.scenes().findIndex(x=>x.id===path.selected()?.id)+1)+'-'))+name:name;
 saveDownload(fileName,type,body);
}

try{
 const projectRoute=resolveStoryProject(params,id);
 if(projectRoute.kind==='hub'){await showLibrary();}else{
 if(projectRoute.kind==='manual'){
  if(projectRoute.fresh){location.replace('./index.html?mode=story&new=1&author=human');throw Error('Opening full screenplay workspace…');}
  key=projectRoute.key;
  if(projectRoute.fresh)history.replaceState(null,'','?manual='+encodeURIComponent(projectRoute.manual));
 }
 if(requestedSession){
  const edit=$('edit-screenplay');edit.hidden=false;edit.href='./index.html?mode=story&resume='+encodeURIComponent(requestedSession);
  screenplayProject=await loadScreenplay(globalThis.CivweaveCreatorStoreV1,requestedSession);
  batchIndex=Number(params.get('batch')||0);batchScenes=screenplayBatch(screenplayProject,batchIndex);
  key=STORY_STATE+':'+screenplayProject.id+':r'+screenplayProject.revision+':batch'+batchIndex;
  if(screenplayProject.rights)$('screenplay-rights').value=screenplayProject.rights;
  $('screenplay-info').textContent=screenplayProject.title+' · '+screenplayProject.scenes.length+' total scenes · review scenes '+(batchIndex*STORY_BATCH_SIZE+1)+'–'+(batchIndex*STORY_BATCH_SIZE+batchScenes.length)+'. Original files and screenplay remain in Creator Suite. Review state is tied to this saved revision.';
 }
 await setup();
 $('scene-picker').addEventListener('change',()=>tryAction(()=>selectScene($('scene-picker').value)));
 $('next-scene').addEventListener('click',()=>tryAction(()=>{const next=path.scenes().find(x=>x.status==='review-required');if(next)selectScene(next.id);}));
 $('screenplay-import-button').addEventListener('click',()=>tryAction(async()=>{
   if(!screenplayProject)throw Error('Open a saved screenplay first.');
   await path.startScreenplay({title:screenplayProject.title,rights:$('screenplay-rights').value,sessionId:screenplayProject.id,revision:screenplayProject.revision,batchIndex,scenes:batchScenes});
   say('Scenes imported as drafts. Review and approve each one.');render('draft');
 }));
 for(const [id,to] of [['play-next','mud'],['world-next','world'],['film-next','film']])$(id).addEventListener('click',()=>render(to));
 $('source-file').addEventListener('change',async()=>{
   const pick=$('source-file'),file=pick.files?.[0],token=++fileRead,prior=$('manuscript').value;
   if(!file)return;
   if(prior&&!confirm('Replace the unsaved text with this file?')){pick.value='';return;}
   try {
    const data=await readStorySourceFile(file);
    if(token!==fileRead||pick.disabled||$('manuscript').value!==prior)return;
    if(!$('title').value.trim())$('title').value=data.title;
    $('manuscript').value=data.text;say('File opened here. Save pages when you are ready.');
   }catch(e){if(token===fileRead)say(e.message);}
   finally{if(token===fileRead)pick.value='';}
 });
 $('source-form').addEventListener('submit',e=>{e.preventDefault();tryAction(async()=>{
   await path.start({title:$('title').value,source:$('manuscript').value,rights:$('rights').value});say('Pages saved here. Your screenplay draft is ready to edit.');render('draft');
 });});
 $('draft-form').addEventListener('submit',e=>{e.preventDefault();tryAction(async()=>{
   await path.draft({title:$('scene-title').value,setting:$('setting').value,action:$('action').value,lines:$('lines').value});say('Draft saved. Review it before you rehearse or export.');render('draft');
 });});
 $('revise').addEventListener('click',()=>render('draft',{edit:true}));
 $('approve').addEventListener('click',()=>tryAction(async()=>{await path.approve();say('Scene approved for local rehearsal and export.');render('draft');$('play-next').focus();}));
 $('full-film').addEventListener('click',()=>tryAction(exportFullFilm));
 document.querySelectorAll('[data-download]').forEach(b=>b.addEventListener('click',()=>tryAction(()=>download(b.dataset.download))));
 $('reset').addEventListener('click',()=>tryAction(async()=>{
   if(!confirm(screenplayProject?'Clear the reviews for this batch? Your saved screenplay, original files and downloads are kept.':'Clear this story from this browser? Existing downloads are kept.'))return;
   if(screenplayProject){await reviewStore().saveStoryReview({id:reviewId(),sessionId:screenplayProject.id,version:reviewVersion+1,state:null},reviewVersion);}else{if(localStorage.getItem(key)!==raw)throw new Error('Another tab changed this story. Reload before clearing.');localStorage.removeItem(key);}
   await setup();cue=0;room='door';say('Saved story cleared.');render('source');
 }));
 const saved=path.snapshot().project;
 render(saved?'draft':'source',{focus:false});
 say(saved?'Your saved story is open.':screenplayProject?'Confirm your source rights and import this batch for human review.':'Enter your pages or outline to begin this new manual story.');
 }
}catch(error){say(error?.message||'This browser could not open the story workspace. Saved data was not changed.');}
