import {initialProduction,validateProduction,generateProduction} from './story-production-tools-v1.mjs';
const clone=x=>structuredClone(x);
export function createProductionEditor({host,onSave,onStatus}){
 let kind,scene,draft,actual=null,controller=null,busy=false,dirty=false,disposed=false;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b};
 const fields=el('div');fields.className='production-fields';
 const title=el('h3'),description=el('p'),instructions=el('textarea'),status=el('p'),stream=el('pre'),route=el('label'),local=el('input');
 instructions.rows=3;instructions.placeholder='Optional direction for the selected AI';
 status.setAttribute('role','status');stream.hidden=true;stream.className='production-stream';local.type='checkbox';route.className='production-check';route.append(local,document.createTextNode(' On-device AI only'));
 const generate=button('Generate draft with selected AI',()=>void run()),stop=button('Stop generation',()=>controller?.abort()),save=button('Save reviewed draft',()=>void commit()),cancel=button('Discard unsaved changes',()=>close(true));
 const controls=el('div');controls.className='actions';controls.append(generate,stop,save,cancel);
 host.append(title,description,fields,route,instructions,controls,status,stream);host.hidden=true;
 function sync(){generate.disabled=save.disabled=cancel.disabled=busy;stop.hidden=!controller;instructions.disabled=local.disabled=busy;for(const n of fields.querySelectorAll('input,textarea,select,button'))n.disabled=busy;}
 function field(parent,label,obj,key,{type='text',rows=0,values=null,convert=null}={}){
  const wrap=el('label',label);let input;
  if(values){input=el('select');for(const value of values){const o=el('option',value);o.value=value;input.append(o);}}
  else if(rows){input=el('textarea');input.rows=rows;}
  else{input=el('input');input.type=type;if(type==='number')input.step='any';}
  input.value=obj[key]??'';
  input.addEventListener('input',()=>{obj[key]=convert?convert(input.value):type==='number'?(input.value===''?NaN:Number(input.value)):input.value;dirty=true;});
  wrap.append(input);parent.append(wrap);return input;
 }
 function card(label,parent){const box=el('fieldset'),legend=el('legend',label);box.className='production-item';box.append(legend);parent.append(box);return box;}
 function change(fn){fn();dirty=true;renderFields();}
 function renderFields(){
  fields.replaceChildren();
  if(kind==='script'){
   field(fields,'Scene title',draft,'title');field(fields,'Setting',draft,'setting');field(fields,'Action',draft,'action',{rows:3});field(fields,'Dialogue · one SPEAKER: line per cue',draft,'lines',{rows:7});
  }else if(kind==='play'){
   field(fields,'Starting room ID',draft,'start');
   draft.rooms.forEach((room,i)=>{
    const box=card('Room '+(i+1),fields);field(box,'Room ID',room,'id');field(box,'Title',room,'title');field(box,'Description',room,'description',{rows:3});
    const cues={value:room.cues.join(', ')};field(box,'Cue numbers (comma separated)',cues,'value',{convert:v=>{room.cues=v.trim()?v.split(',').map(x=>Number(x.trim())):[];return v}});
    room.choices.forEach((choice,j)=>{const line=card('Choice '+(j+1),box);field(line,'Button text',choice,'label');field(line,'Destination room ID',choice,'target');line.append(button('Remove choice',()=>change(()=>room.choices.splice(j,1))));});
    box.append(button('Add choice',()=>change(()=>room.choices.push({label:'',target:''}))),button('Remove room',()=>change(()=>draft.rooms.splice(i,1))));
   });
   fields.append(button('Add room',()=>change(()=>draft.rooms.push({id:'room-'+crypto.randomUUID().slice(0,8),title:'',description:'',cues:[],choices:[]}))));
  }else if(kind==='world'){
   field(fields,'Location',draft,'location');field(fields,'Mood',draft,'mood');field(fields,'Floor colour',draft,'color',{type:'color'});field(fields,'Lighting direction',draft,'light');field(fields,'Ambience',draft,'ambience');
   draft.props.forEach((prop,i)=>{
    const box=card('Prop '+(i+1),fields);field(box,'Name',prop,'name');field(box,'Shape',prop,'shape',{values:['box','cylinder']});const grid=el('div');grid.className='production-grid';
    for(const [label,key] of [['X position','x'],['Y position','y'],['Height','height'],['Width','width'],['Depth','depth']])field(grid,label,prop,key,{type:'number'});
    box.append(grid);field(box,'Colour',prop,'color',{type:'color'});box.append(button('Remove prop',()=>change(()=>draft.props.splice(i,1))));
   });
   fields.append(button('Add prop',()=>change(()=>draft.props.push({id:'prop-'+crypto.randomUUID().slice(0,8),name:'New prop',shape:'box',x:0,y:0,height:1,width:1,depth:1,color:'#bcddff'}))));
  }else if(kind==='film'){
   draft.shots.forEach((shot,i)=>{
    const box=card('Shot '+(i+1),fields);field(box,'Shot title',shot,'title');const grid=el('div');grid.className='production-grid';field(grid,'First cue',shot,'firstCue',{type:'number'});field(grid,'Last cue',shot,'lastCue',{type:'number'});box.append(grid);field(box,'Framing',shot,'framing');field(box,'Visual direction',shot,'visual',{rows:3});field(box,'Audio direction',shot,'audio',{rows:2});box.append(button('Remove shot',()=>change(()=>draft.shots.splice(i,1))));
   });
   fields.append(button('Add shot',()=>change(()=>draft.shots.push({title:'',firstCue:Math.min(scene.dialogue.length,(draft.shots.at(-1)?.lastCue||0)+1),lastCue:scene.dialogue.length,framing:'Wide',visual:'',audio:''}))));
  }
  sync();
 }
 function open(next,current,value){
  if(busy)return;
  kind=next;scene=clone(current);draft=clone(value||initialProduction(kind,scene));actual=null;dirty=false;disposed=false;
  title.textContent=({script:'Screenplay authoring',play:'Interactive scene designer',world:'Build the stage',film:'Shot and sound planner'})[kind];
  description.textContent=({script:'Revise the scene by hand or with the selected model. The revised scene requires fresh approval.',play:'Build a reachable graph of rooms and choices. Assign the numbered screenplay cues to rooms.',world:'Place scene-specific props and set colours. Saving updates the actual map, stage preview and exported geometry.',film:'Design a complete sequence of shots across all screenplay cues. Edit the actual film-plan timeline before importing footage.'})[kind];
  const cues=scene.dialogue.map((c,i)=>(i+1)+'. '+c.character+': '+c.text).join('\n');
  status.textContent=value&&kind!=='world'?'Saved design opened. Edit and save a new revision.':'Editable fields derived from the scene. Write or generate a design, then save it.';
  if(kind==='play'||kind==='film'){const details=el('details'),summary=el('summary','Read numbered screenplay cues'),pre=el('pre',cues);details.append(summary,pre);fields.before(details);host.querySelectorAll('details[data-cues]').forEach(n=>n.remove());details.dataset.cues='1';}
  else host.querySelectorAll('details[data-cues]').forEach(n=>n.remove());
  instructions.value='';stream.textContent='';stream.hidden=true;host.hidden=false;renderFields();
 }
 async function run(){
  if(busy||!scene)return;busy=true;controller=new AbortController();const active=controller;status.textContent='Connecting to your selected AI…';stream.textContent='';stream.hidden=false;sync();
  let chars=0;
  try{
   const result=await generateProduction(kind,scene,{instructions:instructions.value,current:draft,localOnly:local.checked,authorizeExternal:({provider,model})=>confirm('Allow '+provider+' '+model+' to receive this scene for this generation only?'),signal:active.signal,onProgress:e=>{status.textContent='AI · '+String(e?.phase||e?.stage||'working');},onToken:t=>{const fragment=typeof t==='string'?t:t?.text||'';chars+=fragment.length;stream.textContent=(stream.textContent+fragment).slice(-12000);stream.scrollTop=stream.scrollHeight;status.textContent=chars.toLocaleString()+' characters received · provisional output';}});
   if(active.signal.aborted||disposed)return;
   draft=result.draft;actual=result.actual;dirty=true;status.textContent='Draft generated by '+(actual.provider||'selected AI')+' '+(actual.model||'')+'. Review and save it.';renderFields();
  }catch(e){status.textContent=active.signal.aborted?'Stopped. Saved work is unchanged.':e.message;}
  finally{busy=false;controller=null;sync();}
 }
 async function commit(){
  if(busy||!scene)return;busy=true;sync();
  try{const valid=validateProduction(kind,draft,scene);await onSave(kind,valid,{sceneId:scene.id,actual});dirty=false;status.textContent='Saved to this story scene.';onStatus?.('Production design saved.');}
  catch(e){status.textContent=e.message;}
  finally{busy=false;sync();}
 }
 function close(force=false){if(busy&&!force)return false;if(dirty&&!force&&!confirm('Discard unsaved production changes?'))return false;disposed=true;controller?.abort();host.hidden=true;dirty=false;return true;}
 return {open,close,isBusy:()=>busy,isDirty:()=>dirty,kind:()=>kind,abort:()=>controller?.abort()};
}
