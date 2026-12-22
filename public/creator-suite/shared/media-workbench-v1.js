(()=>{
'use strict';
const MAX_FILE=64*1024*1024,MAX_PROJECT=128*1024*1024,MAX_SECONDS=180;
const human={kind:'human',id:'local-creator'},clean=(v,n=120)=>String(v??'').trim().slice(0,n);
const bounded=(v,min,max)=>{const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error('Value outside allowed range.');return n};
const digest=async blob=>'sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
const wait=(el,event,error='Media could not be decoded.')=>new Promise((resolve,reject)=>{
  let timer;const done=()=>{clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener('error',fail)};
  const ok=()=>{done();resolve()};const fail=()=>{done();reject(Error(error))};el.addEventListener(event,ok,{once:true});el.addEventListener('error',fail,{once:true});timer=setTimeout(fail,15000);
});
function fresh(session){return{id:'media:'+session.id,schema:'civweave.creator-media-project.v1',sessionId:session.id,kind:session.mediaType,revision:0,clips:[],outputs:[]}}
function clipMeta(c){const {blob,...meta}=c;return meta}
function apply(project,action,args){
  const next=structuredClone(project),c=next.clips.find(x=>x.id===args.clipId);
  if(!c)throw Error('Select an existing media clip.');
  if(action==='trim'||action==='adjust'){
    if(next.kind==='image')throw Error('Image does not support time trim.');
    c.start=bounded(args.start??c.start,0,c.duration);c.end=bounded(args.end??c.end,0,c.duration);
    if(c.end<=c.start)throw Error('End must be after start.');
    if(action==='adjust'&&next.kind==='audio')c.gain=bounded(args.gain??c.gain,0,2);
  }else if(action==='gain'){
    if(next.kind!=='audio')throw Error('Gain is an audio operation.');
    c.gain=bounded(args.gain,0,2);
  }else if(action==='move'){
    const index=bounded(args.index,0,next.clips.length-1);
    if(!Number.isInteger(index))throw Error('Invalid clip order.');
    next.clips.splice(next.clips.indexOf(c),1);next.clips.splice(index,0,c);
  }else if(action==='remove')next.clips.splice(next.clips.indexOf(c),1);
  else if(action==='transform'){
    if(next.kind!=='image')throw Error('Image transform only.');
    c.rotation=bounded(args.rotation??c.rotation,-360,360);
    c.brightness=bounded(args.brightness??c.brightness,0.1,2);
    c.cropX=bounded(args.cropX??c.cropX,0,.99);c.cropY=bounded(args.cropY??c.cropY,0,.99);
    c.cropW=bounded(args.cropW??c.cropW,.01,1);c.cropH=bounded(args.cropH??c.cropH,.01,1);
    if(c.cropX+c.cropW>1.000001||c.cropY+c.cropH>1.000001)throw Error('Crop exceeds source image.');
  }else throw Error('Unsupported media operation: '+action);
  next.revision++;return next;
}
function wav(channels,rate){
  const n=channels[0].length,count=channels.length,buffer=new ArrayBuffer(44+n*count*2),v=new DataView(buffer);
  const str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,count,true);v.setUint32(24,rate,true);v.setUint32(28,rate*count*2,true);v.setUint16(32,count*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*count*2,true);
  for(let i=0;i<n;i++)for(let c=0;c<count;c++){const x=Math.max(-1,Math.min(1,channels[c][i]));v.setInt16(44+(i*count+c)*2,Math.round(x*(x<0?32768:32767)),true)}
  return new Blob([buffer],{type:'audio/wav'});
}
async function audioExport(clips){
  const length=clips.reduce((n,c)=>n+c.end-c.start,0);
  if(!length||length>MAX_SECONDS)throw Error('Audio export supports up to three minutes per project.');
  const rate=44100,context=new OfflineAudioContext(2,Math.ceil(length*rate),rate);let offset=0;
  for(const c of clips){const buffer=await context.decodeAudioData(await c.blob.arrayBuffer()),source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=c.gain;source.connect(gain).connect(context.destination);source.start(offset,c.start,c.end-c.start);offset+=c.end-c.start;}
  const rendered=await context.startRendering();return wav([rendered.getChannelData(0),rendered.getChannelData(1)],rate);
}
async function drawImage(clip,canvas){
  const bitmap=await createImageBitmap(clip.blob);
  try{const sw=Math.max(1,Math.round(bitmap.width*clip.cropW)),sh=Math.max(1,Math.round(bitmap.height*clip.cropH));
    const angle=clip.rotation*Math.PI/180,w=Math.ceil(Math.abs(sw*Math.cos(angle))+Math.abs(sh*Math.sin(angle))),h=Math.ceil(Math.abs(sw*Math.sin(angle))+Math.abs(sh*Math.cos(angle))),scale=Math.min(1,4096/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d');ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle);ctx.scale(scale,scale);ctx.filter='brightness('+clip.brightness+')';ctx.drawImage(bitmap,bitmap.width*clip.cropX,bitmap.height*clip.cropY,sw,sh,-sw/2,-sh/2,sw,sh);
  }finally{bitmap.close()}
}
const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG render failed.')),'image/png'));
async function videoExport(clips){
  const length=clips.reduce((n,c)=>n+c.end-c.start,0);
  if(!length||length>MAX_SECONDS)throw Error('Video export supports up to three minutes per sequence.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=1280;canvas.height=720;
  if(!canvas.captureStream||typeof MediaRecorder==='undefined'||typeof AudioContext==='undefined')throw Error('This browser cannot render video sequences. Use a supported desktop browser; original files remain available.');
  const format=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));if(!format)throw Error('No supported video encoding format.');
  const video=document.createElement('video');video.playsInline=true;video.preload='auto';
  let audio,stream,recorder,url='',frame=0,recordingError=null;
  try{
    audio=new AudioContext();await audio.resume();
    const source=audio.createMediaElementSource(video),dest=audio.createMediaStreamDestination();source.connect(dest);
    stream=canvas.captureStream(30);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
    const chunks=[];recorder=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:2500000});
    const done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));recorder.onerror=()=>{recordingError=Error('Video render failed.');reject(recordingError)}});
    done.catch(()=>{});
    for(const clip of clips){
      if(recordingError)throw recordingError;
      if(recorder.state==='recording')recorder.pause();
      if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(clip.blob);
      const ready=wait(video,'loadeddata');video.src=url;video.load();await ready;
      if(clip.start>0){const seek=wait(video,'seeked');video.currentTime=clip.start;await seek}
      const draw=()=>{ctx.fillStyle='#000';ctx.fillRect(0,0,1280,720);if(video.videoWidth&&video.videoHeight){const scale=Math.min(1280/video.videoWidth,720/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;ctx.drawImage(video,(1280-w)/2,(720-h)/2,w,h)}};
      draw();
      if(recorder.state==='inactive')recorder.start(250);else recorder.resume();
      const loop=()=>{draw();frame=requestAnimationFrame(loop)};frame=requestAnimationFrame(loop);
      await video.play();
      await new Promise((resolve,reject)=>{const tick=()=>{if(recordingError||video.currentTime>=clip.end||video.ended){clearInterval(timer);clearTimeout(limit);recordingError?reject(recordingError):resolve()}};const timer=setInterval(tick,25);const limit=setTimeout(()=>{clearInterval(timer);reject(Error('Video render timed out. Keep this page visible during rendering.'))},(clip.end-clip.start+15)*1000)});
      video.pause();cancelAnimationFrame(frame);frame=0;
    }
    if(recorder.state!=='inactive')recorder.stop();const result=await done;if(!result.size)throw Error('Video renderer produced no output.');return result;
  }finally{video.pause();cancelAnimationFrame(frame);if(recorder?.state!=='inactive')recorder?.stop();stream?.getTracks().forEach(t=>t.stop());if(url)URL.revokeObjectURL(url);video.removeAttribute('src');video.load();await audio?.close().catch(()=>{})}
}
function create(kind){
  let session=null,project=null,selected='',url='',tail=Promise.resolve(),busy=false,recorder=null,recording=false,stream=null,autoTimer=null,pendingAuto=null,proposal=null,aiBusy=false;
  const el=s=>document.getElementById('cs-'+kind+'-'+s),store=()=>globalThis.CivweaveCreatorStoreV1,prov=()=>globalThis.CivweaveContentProvenanceV1;
  const current=()=>project?.clips.find(c=>c.id===selected),status=(s,bad=false)=>{if(el('status')){el('status').textContent=s;el('status').className='cs-status'+(bad?' cs-bad':'')}};
  const notify=()=>{render();dispatchEvent(new CustomEvent('creator-suite:session-updated',{detail:{kind,session}}))};
  const queue=work=>{const result=tail.then(work);tail=result.catch(()=>{});return result};
  async function commit(next,nextProject){await store().commitMediaChange({session:next,project:nextProject,expectedHeadHash:session?.id===next.id?session.headHash:null,expectedRevision:session?.id===next.id?project.revision:null});session=next;project=nextProject;notify();}
  async function start(){if(recording)throw Error('Stop recording first.');const next=prov().createSession({mediaType:kind,artifactType:kind,sourceSystem:'creator-suite'});selected='';await commit(next,fresh(next));await preview();return session}
  async function newSession({ifMissing=false}={}){await flushAuto();return queue(()=>ifMissing&&session?session:start())}
  async function openSession(next){await flushAuto();return queue(async()=>{if(recording)throw Error('Stop recording before changing projects.');const saved=await store().getArtifact('media:'+next.id);if(!saved||saved.sessionId!==next.id||saved.kind!==kind)throw Error('This older receipt has no saved media bytes. Reimport the originals into a new project.');session=structuredClone(next);project=saved;selected=project.clips[0]?.id||'';notify();await preview();return true})}
  async function sealSession(next){return queue(async()=>{if(recording||!session||next.id!==session.id||next.headHash!==session.headHash)throw Error('Media project changed before finalization.');await commit(next,project);return session})}
  async function addBlob(blob,name,actor=human,type='media.import'){
    return queue(async()=>{
      if(!session)await start();if(session.finalizedAt)throw Error('Finalized project is read-only.');
      if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_FILE||!blob.type.startsWith(kind+'/'))throw Error('Choose a supported '+kind+' file under 64 MiB.');
      if([...project.clips,...(project.outputs||[])].reduce((n,c)=>n+c.blob.size,0)+blob.size>MAX_PROJECT)throw Error('Project storage limit is 128 MiB.');
      let duration=0;
      if(kind==='image'){const b=await createImageBitmap(blob);try{if(b.width*b.height>24000000)throw Error('Image exceeds 24 megapixels.')}finally{b.close()}}
      else{const media=document.createElement(kind),source=URL.createObjectURL(blob);try{const ready=wait(media,'loadedmetadata');media.src=source;await ready;duration=media.duration;if(!Number.isFinite(duration)||duration<=0||duration>600)throw Error('Only finite clips up to ten minutes are supported.')}finally{URL.revokeObjectURL(source);media.removeAttribute('src');media.load()}}
      const clip={id:crypto.randomUUID(),name:clean(name)||kind,blob,digest:await digest(blob),duration,start:0,end:duration,gain:1,rotation:0,brightness:1,cropX:0,cropY:0,cropW:1,cropH:1,origin:actor.kind};
      const nextProject={...project,revision:project.revision+1,clips:[...project.clips,clip]},next=await prov().recordEvent(session,{type,actor,payload:{clipId:clip.id,contentDigest:clip.digest,mimeType:blob.type,size:blob.size}});
      selected=clip.id;await commit(next,nextProject);await preview();return clipMeta(clip);
    });
  }
  async function execute(action,args={},actor=human){return queue(async()=>{
    if(!session||session.finalizedAt||recording)throw Error('Open an editable media project and stop recording first.');
    if((actor.kind!=='human'||args.expectedRevision!==undefined)&&(!args.clipId||args.sessionId!==session.id||args.expectedRevision!==project.revision))throw Error('AI media edit requires matching project ID, clip ID and revision.');
    const target={...args,clipId:args.clipId||selected};const nextProject=apply(project,action==='cut'?'trim':action,target),next=await prov().recordEvent(session,{type:kind+'.'+action,actor,payload:{clipId:target.clipId,revision:nextProject.revision,edit:clipMeta(nextProject.clips.find(c=>c.id===target.clipId)||{})}});
    if(!nextProject.clips.some(c=>c.id===selected))selected=nextProject.clips[0]?.id||'';
    await commit(next,nextProject);await preview();return{sessionId:session.id,revision:project.revision,clips:project.clips.map(clipMeta)};
  })}
  async function rename(){return queue(async()=>{if(!session||session.finalizedAt)throw Error('Open an editable project.');const title=clean(el('name').value);if(!title)throw Error('Enter a project name.');const next=await prov().recordEvent(session,{type:'document.rename',actor:human,payload:{name:title}});await commit({...next,title},project)})}
  async function preview(){
    const c=current(),p=el('player');if(kind==='image'){if(c)await drawImage(c,p);else if(p){p.width=1;p.height=1}return}
    if(!p)return;p.pause();p.removeAttribute('src');if(url){URL.revokeObjectURL(url);url=''}if(!c){p.load();return}
    url=URL.createObjectURL(c.blob);p.src=url;p.volume=Math.min(1,c.gain);p.onloadedmetadata=()=>{if(current()?.id===c.id)p.currentTime=c.start};p.load();
  }
  function render(){
    const active=current();if(el('ai-generate'))el('ai-generate').disabled=!active||!!session?.finalizedAt||busy||recording||aiBusy||!el('ai-prompt')?.value.trim();
    if(el('ai-approve'))el('ai-approve').disabled=!proposal||proposal.sessionId!==session?.id||proposal.expectedRevision!==project?.revision||proposal.clipId!==selected||busy||recording||aiBusy||!!session?.finalizedAt;

    if(el('name')&&document.activeElement!==el('name'))el('name').value=session?.title||'';
    const root=el('clips'),c=current();if(!root)return;root.replaceChildren();
    for(const clip of project?.clips||[]){const b=document.createElement('button');b.type='button';b.className='cs-project-card';b.setAttribute('aria-pressed',String(clip.id===selected));b.textContent=clip.name+(kind==='image'?'':' · '+(clip.end-clip.start).toFixed(1)+'s');b.onclick=()=>{flushAuto().then(()=>{selected=clip.id;proposal=null;if(el('ai-preview'))el('ai-preview').hidden=true;render();return preview()}).catch(e=>status(e.message,true))};root.append(b)}
    for(const key of kind==='image'?['rotation','brightness','cropX','cropY','cropW','cropH']:['start','end',...(kind==='audio'?['gain']:[])])if(el(key))el(key).value=c?.[key]??'';
    for(const id of ['apply','up','down','remove','export','original'])if(el(id))el(id).disabled=!c||busy||recording||(session?.finalizedAt&& !['original'].includes(id));
    if(el('save-name'))el('save-name').disabled=!session||!!session.finalizedAt||busy||recording;
    const outputs=el('outputs');if(outputs){outputs.replaceChildren();for(const output of project?.outputs||[]){const button=document.createElement('button');button.type='button';button.className='cs-project-card';button.textContent=output.name+' · revision '+output.sourceRevision;button.onclick=()=>download(output.blob,output.name);outputs.append(button)}}

  }
  function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000)}
  async function exportMedia(){await flushAuto();return queue(async()=>{
    const c=current();if(!c||session.finalizedAt||recording)throw Error('Open an editable project first.');
    busy=true;render();status(kind==='video'?'Rendering video sequence in real time. Keep this page visible.':'Rendering edited media locally…');
    try{const blob=kind==='audio'?await audioExport(project.clips):kind==='image'?await (async()=>{const canvas=document.createElement('canvas');await drawImage(c,canvas);return png(canvas)})():await videoExport(project.clips);
      if([...project.clips,...(project.outputs||[])].reduce((n,x)=>n+x.blob.size,0)+blob.size>MAX_PROJECT)throw Error('Saving this render would exceed the 128 MiB project storage limit.');
      const output={id:crypto.randomUUID(),blob,name:(clean(session.title)||kind)+'-'+(kind==='audio'?'mix.wav':kind==='image'?'edit.png':blob.type.includes('mp4')?'sequence.mp4':'sequence.webm'),digest:await digest(blob),sourceRevision:project.revision,createdAt:new Date().toISOString()};
      const next=await prov().recordEvent(session,{type:'artifact.export',actor:human,payload:{outputId:output.id,contentDigest:output.digest,mimeType:blob.type,size:blob.size,revision:project.revision,clipIds:kind!=='image'?project.clips.map(x=>x.id):[c.id]}});
      await commit(next,{...project,outputs:[...(project.outputs||[]),output]});download(blob,output.name);status('Edited media exported and saved to this project. Originals remain intact.');
    }finally{busy=false;render()}
  })}
  async function toggleRecord(){
    if(kind==='image')throw Error('Use image import or a blank canvas.');
    if(recording&&recorder?.state==='recording'){recorder.stop();return}
    if(recording||busy)return;
    if(!session)await newSession();if(session.finalizedAt)throw Error('Start a new project.');
    recording=true;render();const recordingId=session.id;let chunks=[];
    try{stream=await navigator.mediaDevices.getUserMedia(kind==='audio'?{audio:true}:{audio:true,video:true});
      recorder=new MediaRecorder(stream);recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);if(chunks.reduce((n,b)=>n+b.size,0)>MAX_FILE-1024*1024&&recorder.state==='recording')recorder.stop()};
      recorder.onstop=async()=>{stream?.getTracks().forEach(t=>t.stop());stream=null;try{if(session?.id!==recordingId)throw Error('Recording project changed.');const blob=new Blob(chunks,{type:recorder.mimeType||kind+'/webm'});await addBlob(blob,'Recording',human,kind+'.record');status('Recording saved.')}catch(e){status(e.message,true)}finally{recording=false;el('record').textContent='Record';render()}};
      recorder.onerror=()=>{stream?.getTracks().forEach(t=>t.stop());recording=false;status('Recording failed.',true);render()};recorder.start(250);el('record').textContent='Stop';
    }catch(e){stream?.getTracks().forEach(t=>t.stop());recording=false;render();throw e}
  }
  function editValues(){
    const c=current();if(!c||!session||session.finalizedAt)throw Error('Select an editable clip.');
    const keys=kind==='image'?['rotation','brightness','cropX','cropY','cropW','cropH']:['start','end',...(kind==='audio'?['gain']:[])];
    const args={clipId:c.id,sessionId:session.id,expectedRevision:project.revision};
    for(const key of keys){const value=el(key).value;if(!value.trim())throw Error('Complete the edit fields before saving.');args[key]=Number(value)}
    return {action:kind==='image'?'transform':'adjust',args};
  }
  async function applyValues(){clearTimeout(autoTimer);pendingAuto=null;const edit=editValues();await execute(edit.action,edit.args);status('Edits saved.')}
  async function flushAuto(){clearTimeout(autoTimer);const edit=pendingAuto;pendingAuto=null;if(edit){await execute(edit.action,edit.args);status('Autosaved edits.')}await tail}
  function autoSave(){
    clearTimeout(autoTimer);pendingAuto=null;if(!el('autosave')?.checked||!current()||session?.finalizedAt||busy||recording)return;
    let edit;try{edit=editValues();apply(project,edit.action,edit.args)}catch(e){status(e.message,true);return}
    pendingAuto=edit;autoTimer=setTimeout(()=>flushAuto().catch(e=>status(e.message,true)),450);
  }
  async function generateEdit(){
    await flushAuto();
    if(aiBusy||busy||recording||!current()||session?.finalizedAt)throw Error('Select an editable clip.');
    const prompt=el('ai-prompt').value.trim();if(!prompt)throw Error('Enter an editing prompt.');
    const runtime=globalThis.CivweaveModelRuntime,value=runtime?.readSharedConfig?.('agentic')||runtime?.readSharedConfig?.('interactive');
    if(!runtime?.generate||!value?.provider||['manual','deterministic'].includes(value.provider))throw Error('Configure an inference provider in Civweave.');
    const c=current(),sessionId=session.id,expectedRevision=project.revision,clipId=c.id;
    aiBusy=true;proposal=null;render();
    try{
      const [{runCodeInference},loaders]=await Promise.all([import('/creator-suite/shared/code-inference-route-v1.mjs'),import('/creator-suite/shared/creator-inference-loaders-v1.mjs')]);
      const shape=kind==='image'?'{"action":"transform","args":{"rotation":90,"brightness":1.1,"cropX":0,"cropY":0,"cropW":1,"cropH":1}}':kind==='audio'?'{"action":"adjust","args":{"start":0,"end":5,"gain":0.8}}':'{"action":"adjust","args":{"start":0,"end":5}}';
      const meta={duration:c.duration,start:c.start,end:c.end,gain:c.gain,rotation:c.rotation,brightness:c.brightness,cropX:c.cropX,cropY:c.cropY,cropW:c.cropW,cropH:c.cropH};
      const result=await runCodeInference(value,[{role:'system',content:'Propose exactly one edit as JSON matching '+shape+'. Use finite numbers only, respect clip duration and crop bounds. No media bytes are available. Do not claim to see or hear the source. Current edit values: '+JSON.stringify(meta)},{role:'user',content:prompt}],{selection:loaders.currentCreatorLocalSelection(),loadLocal:loaders.loadCreatorLocalRuntime,loadServer:loaders.loadCreatorServerRuntime,sharedRuntime:runtime,purpose:'creator-media-edit-proposal-v1',mediaType:'text',taskTier:'complex',requiresTools:true,maxTokens:600});
      if(result?.status!=='success'||result?.fallback?.used)throw Error('Inference failed; existing media unchanged.');
      const output=result.outputJson||JSON.parse(String(result.outputText||result.text||'').trim());
      const action=kind==='image'?'transform':'adjust',allowed=kind==='image'?['rotation','brightness','cropX','cropY','cropW','cropH']:['start','end',...(kind==='audio'?['gain']:[])];
      if(output?.action!==action||!output.args||Array.isArray(output.args)||!Object.keys(output.args).length||Object.entries(output.args).some(([k,v])=>!allowed.includes(k)||typeof v!=='number'||!Number.isFinite(v)))throw Error('Model returned an unsupported edit.');
      if(session?.id!==sessionId||project?.revision!==expectedRevision||selected!==clipId)throw Error('Project changed; proposal discarded.');
      const args={...output.args,sessionId,expectedRevision,clipId};apply(project,action,args);
      proposal={action,args,sessionId,expectedRevision,clipId,actor:{kind:'civweave-ai',id:'creator-media-agent',provider:String(result.actual?.provider||value.provider).slice(0,120),model:String(result.actual?.model||value.model||'').slice(0,240),requestId:crypto.randomUUID()}};
      el('ai-preview').textContent=JSON.stringify(output,null,2);el('ai-preview').hidden=false;status('Review and approve the proposed edit.');
    }finally{aiBusy=false;render()}
  }
  async function approveEdit(){if(!proposal)throw Error('Generate an edit first.');const edit=proposal;if(!window.confirm('Apply this AI edit to the selected clip?'))return;proposal=null;el('ai-preview').hidden=true;await execute(edit.action,edit.args,edit.actor);status('AI edit saved with model attribution.')}
  function init({create:initial=true}={}){
    const on=(id,fn)=>el(id)?.addEventListener('click',()=>Promise.resolve().then(fn).catch(e=>status(e.message,true)));
    document.querySelector('[data-new-session="'+kind+'"]')?.addEventListener('click',()=>newSession().catch(e=>status(e.message,true)));
    el('import')?.addEventListener('change',e=>{const files=[...e.target.files];e.target.value='';for(const file of files)addBlob(file,file.name,{kind:'external',id:'file-import'},'media.import').catch(e=>status(e.message,true))});
    on('record',toggleRecord);on('save-name',rename);on('export',exportMedia);
    on('original',()=>{const c=current();if(c)download(c.blob,c.name)});
    on('apply',applyValues);el('autosave')?.addEventListener('change',()=>{if(el('autosave').checked)autoSave();else{clearTimeout(autoTimer);pendingAuto=null}});on('ai-generate',generateEdit);on('ai-approve',approveEdit);on('ai-cancel',()=>{proposal=null;el('ai-preview').hidden=true;render()});
    el('ai-prompt')?.addEventListener('input',()=>{if(el('ai-generate'))el('ai-generate').disabled=!current()||!!session?.finalizedAt||busy||recording||aiBusy||!el('ai-prompt').value.trim()});
    for(const id of kind==='image'?['rotation','brightness','cropX','cropY','cropW','cropH']:['start','end',...(kind==='audio'?['gain']:[])])el(id)?.addEventListener('change',autoSave);
    on('up',()=>execute('move',{index:Math.max(0,project.clips.findIndex(c=>c.id===selected)-1)}));
    on('down',()=>execute('move',{index:Math.min(project.clips.length-1,project.clips.findIndex(c=>c.id===selected)+1)}));
    on('remove',()=>{if(window.confirm('Remove this clip from the project?'))return execute('remove')});
    on('blank',async()=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1280,720);await addBlob(await png(canvas),'Blank canvas.png',human,'image.create')});
    if(kind==='image'){
      const canvas=el('player');let drawing=false,dirty=false;
      function point(event){const r=canvas.getBoundingClientRect();return[(event.clientX-r.left)*canvas.width/r.width,(event.clientY-r.top)*canvas.height/r.height]}
      canvas?.addEventListener('pointerdown',event=>{if(!current()||session?.finalizedAt||busy||!el('paint')?.checked)return;event.preventDefault();canvas.setPointerCapture(event.pointerId);drawing=true;const ctx=canvas.getContext('2d');ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.filter='none';ctx.strokeStyle=el('color').value;ctx.lineWidth=Math.max(1,Math.min(100,Number(el('brush').value)||8));ctx.lineCap='round';ctx.beginPath();const [x,y]=point(event);ctx.moveTo(x,y);ctx.lineTo(x+.1,y+.1);ctx.stroke();dirty=true});
      canvas?.addEventListener('pointermove',event=>{if(!drawing)return;const ctx=canvas.getContext('2d');ctx.lineTo(...point(event));ctx.stroke()});
      for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas?.addEventListener(event,()=>{if(drawing){drawing=false;canvas.getContext('2d').restore()}});
      on('save-paint',async()=>{if(!dirty||!current()||session?.finalizedAt)throw Error('Draw on an editable image first.');await addBlob(await png(canvas),'Painted revision.png',human,'image.paint');dirty=false;status('Painted revision saved as a new asset; source preserved.')});
      on('discard-paint',async()=>{dirty=false;await preview();status('Unsaved paint discarded.')});
    }
    if(kind!=='image')el('player')?.addEventListener('timeupdate',()=>{const c=current();if(c&&el('player').currentTime>=c.end)el('player').pause()});
    addEventListener('creator-suite:open-session',e=>{if(e.detail?.session?.mediaType===kind)openSession(e.detail.session).catch(e=>status(e.message,true))});
    globalThis.CivweaveCreatorToolsV1?.registerEditor(kind,{actions:kind==='image'?['transform','move','remove']:kind==='audio'?['trim','cut','gain','adjust','move','remove']:['trim','adjust','move','remove'],execute});
    render();if(initial)newSession().catch(e=>status(e.message,true));
  }
  return Object.freeze({init,newSession,openSession,sealSession,flush:flushAuto,getSession:()=>session,getClips:()=>project?.clips.map(clipMeta)||[],getProject:()=>project?{...project,clips:project.clips.map(clipMeta),outputs:(project.outputs||[]).map(clipMeta)}:null,importFile:file=>addBlob(file,file.name,{kind:'external',id:'file-import'},'media.import'),toggleRecord,execute,exportMedia});
}
globalThis.CivweaveMediaWorkbenchV1=Object.freeze({create,fresh,apply,wav});
})();
