import {createPerformanceStudio} from '../app/shared/worldweaver-performance-studio-v1.mjs';
import {compileStageScene,compilePerformanceScore} from '../app/shared/worldweaver-stagecraft-v1.mjs';
import {exportFilmCraftInterchange,screenplayToVTT} from '../app/shared/worldweaver-filmcraft-interchange-v1.mjs';

const TYPES=new Set(['create-project','add-source','propose-scenes','review-scene']);
const trim=x=>String(x??'').trim();
export const STORY_STATE='civweave.story-path.v1';
export function createStoryPath({id,clock,saved,save}){
 const actor={kind:'human',principalId:'local:story-path'};
 if(saved&&(saved.schema!==STORY_STATE||!saved.studio?.project||!Array.isArray(saved.studio?.sources)||saved.studio.sources.length!==1))
  throw new Error('Saved story format unavailable. Its data was not changed.');
 let state=saved?.studio;
 const studio=()=>createPerformanceStudio({id,clock,initialState:state,
  authorize:({actor:who,command})=>who===actor&&TYPES.has(command.type)});
 const commit=fn=>{const candidate=studio(),result=fn(candidate),next=candidate.snapshot();
   save({schema:STORY_STATE,studio:next});state=next;return result;};
 const snapshot=()=>studio().snapshot();
 const selected=()=>snapshot().proposals.at(-1)||null;
 function start({title,source,rights}){
   return commit(s=>{s.dispatch({type:'create-project',title,sourceTitle:title,rights,visualBrief:'Local draft. Design the scene from the setting and action the author reviews.'},actor);
    s.dispatch({type:'add-source',chapter:'Opening scene',text:source},actor);});
 }
 function suggest(){
   const t=snapshot(),last=selected();
   if(last)return {title:last.title,setting:last.set.location,action:last.synopsis,
    lines:last.dialogue.map(l=>l.character.toUpperCase()+': '+l.text).join('\n')};
   const source=t.sources[0]?.text??'';
   const action=source.split(/\n\s*\n/)[0].trim().slice(0,1100);
   const lines=source.split('\n').map(x=>x.trim()).filter(x=>/^[a-z0-9][a-z0-9 ._-]{0,39}:\s*\S/i.test(x)).slice(0,60);
   return {title:t.project.title,setting:'Opening location',action,lines:lines.length?lines.join('\n'):'NARRATOR: '+action.replace(/\s+/g,' ')};
 }
 function draft({title,setting,action,lines}){
   const rows=trim(lines).split('\n').map(trim).filter(Boolean);
   if(!rows.length||rows.length>60)throw new Error('Use 1–60 script lines.');
   const dialogue=rows.map(row=>{const i=row.indexOf(':'),name=trim(row.slice(0,i));
    if(i<1||!name||name.length>40)throw new Error('Start each line with SPEAKER: words.');
    const text=trim(row.slice(i+1));return {character:name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'narrator',text,seconds:Math.max(3,Math.min(90,Math.ceil(text.length/15)))};});
   return commit(s=>{const t=s.snapshot(),previous=t.proposals.at(-1);
    if(!t.sources.length)throw new Error('Save your pages first.');
    if(previous?.status==='approved')throw new Error('This scene was already approved. Export it before starting another story.');
    if(previous?.status==='review-required')s.dispatch({type:'review-scene',sceneId:previous.id,decision:'rejected',notes:'Replaced by an edited draft.'},actor);
    s.dispatch({type:'propose-scenes',scenes:[{title,slug:'scene-'+(t.proposals.length+1),synopsis:action,sourceIds:[t.sources[0].id],dialogue,set:{location:setting,mood:'Author rehearsal',color:'#755687',props:[{id:'lantern',name:'Stage marker',shape:'cylinder',x:1,y:1,height:1,width:.7,depth:.7,color:'#ffcc79'}]},moments:[]}]},actor);
   });
 }
 function approve(){return commit(s=>s.dispatch({type:'review-scene',sceneId:selected()?.id,decision:'approved',notes:'Author reviewed and approved this preview for local rehearsal and export.'},actor));}
 function screenplay(scene=selected()){
   if(!scene)return '';
   return scene.title+'\n\nINT./EXT. '+scene.set.location.toUpperCase()+'\n\n'+scene.synopsis+'\n\n'+scene.dialogue.map(x=>'    '+x.character.toUpperCase()+'\n'+x.text).join('\n\n')+'\n';
 }
 function output(kind){
   const t=snapshot(),scene=selected();
   if(scene?.status!=='approved')throw new Error('Approve the scene first.');
   if(kind==='screenplay')return {name:'scene.txt',type:'text/plain',body:screenplay(scene)};
   if(kind==='captions')return {name:'scene.vtt',type:'text/vtt',body:screenplayToVTT(t,scene.id)};
   if(kind==='stage')return {name:'stage.json',type:'application/json',body:JSON.stringify(compileStageScene(t,scene.id),null,2)};
   if(kind==='film')return {name:'film-plan.json',type:'application/json',body:JSON.stringify(exportFilmCraftInterchange(t),null,2)};
   throw new Error('Unknown export.');
 }
 function rehearsal(){
   const t=snapshot(),scene=selected();
   if(scene?.status!=='approved')throw new Error('Approve the scene first.');
   return {location:scene.set.location,action:scene.synopsis,cues:compilePerformanceScore(t,scene.id).events.filter(e=>e.type==='dialogue')};
 }
 return Object.freeze({start,draft,approve,selected,snapshot,suggest,screenplay,output,rehearsal});
}

export async function readStorySourceFile(file){
 const name=trim(file?.name),match=name.match(/\.(txt|md|fountain)$/i);
 if(!match||typeof file.arrayBuffer!=='function')throw new Error('Choose a .txt, .md, or .fountain file.');
 if(!Number.isFinite(file.size)||file.size<1||file.size>48004)throw new Error('Choose a text excerpt up to 12,000 characters.');
 let text;
 try {text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
 catch{throw new Error('Could not read this file as UTF-8 text. Choose a plain-text copy.');}
 if(!text.trim()||text.length>12000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))throw new Error('Choose a readable text excerpt up to 12,000 characters.');
 return {title:name.slice(0,-match[0].length).trim().slice(0,140),text};
}
