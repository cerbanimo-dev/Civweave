(()=>{
'use strict';
const catalog=globalThis.CivweaveCraftCatalogV1,store=globalThis.CivweaveCreatorStoreV1,prov=globalThis.CivweaveContentProvenanceV1;
const el=id=>document.getElementById(id),apps=catalog.applications,MAX=128*1024*1024;
let app=null,session=null,project=null,tail=Promise.resolve();
const HOSTS=new Set(['wordcraft','gridcraft','deckcraft','cadcraft','filmcraft','pdfcraft']),AI=new Set(['wordcraft','gridcraft','deckcraft']);
const LOCAL='http://127.0.0.1:8765';
let link=null,proposal=null,inferenceBusy=false,commandPending=null;
function send(type,data={},transfer=[]){if(!link||link.win.closed)throw Error('Connect the full editor first.');link.win.postMessage({type:'cw-craft:'+type,token:link.token,projectId:link.projectId,app:link.app,...data},LOCAL,transfer)}
function syncControls(){
  const connected=Boolean(link?.connected&&!link.win.closed),canAI=connected&&link.commands&&!link.dirty&&!commandPending&&!inferenceBusy;
  el('craft-connect').disabled=!session||session.finalizedAt||!HOSTS.has(app?.id)||Boolean(commandPending);
  el('craft-ai-propose').disabled=!canAI||!el('craft-ai-prompt').value.trim();
  el('craft-ai-apply').disabled=!canAI||!proposal||proposal.projectId!==session?.id||proposal.revision!==project?.revision;
  el('craft-ai-cancel').disabled=!proposal||Boolean(commandPending);
  el('craft-connection').textContent=connected?(link.dirty?'Connected · unsaved changes in editor':'Connected · '+(link.commands?'AI controls available':'save capture only')):link?'Awaiting local confirmation…':HOSTS.has(app?.id)?'Not connected':'Full editor uses manual file handoff';
}
function disconnect(){if(commandPending)throw Error('Wait for the editor command result before changing projects.');link=null;proposal=null;el('craft-ai-preview').hidden=true;syncControls()}
function connect(){
  if(!session||!HOSTS.has(app?.id))throw Error('This editor has no documented browser host bridge.');
  if(link?.connected&&!link.win.closed&&link.dirty)throw Error('Save the current editor before reconnecting.');
  const token=crypto.randomUUID(),projectId=session.id,kind=app.id;
  const url=LOCAL+'/craft-host?app='+kind+'#'+new URLSearchParams({token,origin:location.origin,project:projectId});
  const win=window.open(url,'_blank');if(!win)throw Error('Allow popups to connect the local editor.');
  link={win,token,projectId,app:kind,connected:false,commands:false,dirty:false};proposal=null;syncControls();
}
function validateProposal(value,kind){
  const command=value?.command,params=value?.params;
  if(!params||typeof params!=='object'||Array.isArray(params))throw Error('Model returned no valid command.');
  const keys=Object.keys(params).sort().join(',');
  const valid=kind==='wordcraft'&&command==='text.insert'&&keys==='text'&&typeof params.text==='string'&&params.text.length>0&&params.text.length<=4000
    ||kind==='gridcraft'&&command==='cell.set'&&keys==='cell,input'&&typeof params.cell==='string'&&/^[A-Z]{1,3}[1-9][0-9]{0,5}$/.test(params.cell)&&typeof params.input==='string'&&params.input.length<=2000&&!/^[=+\-@]/.test(params.input.trim())
    ||kind==='deckcraft'&&command==='shape.insert'&&keys==='preset,rect,text'&&params.preset==='roundRect'&&Array.isArray(params.rect)&&params.rect.length===4&&params.rect.every(n=>Number.isFinite(n)&&n>=0&&n<=2000)&&params.rect[2]>0&&params.rect[3]>0&&typeof params.text==='string'&&params.text.length<=2000;
  if(!valid)throw Error('The suggested command is not in this editor’s approved command set.');
  return {command,params};
}
async function propose(){
  if(!link?.connected||!link.commands||link.dirty||inferenceBusy||commandPending||!AI.has(app?.id))throw Error('Connect a supported editor and save its current changes first.');
  const prompt=el('craft-ai-prompt').value.trim();if(!prompt)throw Error('Enter an edit prompt.');
  const runtime=globalThis.CivweaveModelRuntime,value=runtime?.readSharedConfig?.('agentic')||runtime?.readSharedConfig?.('interactive');
  if(!runtime?.generate||!value?.provider||['manual','deterministic'].includes(value.provider))throw Error('Configure an inference provider in Civweave first.');
  const id=session.id,revision=project.revision,kind=app.id,connection=link;
  inferenceBusy=true;proposal=null;syncControls();status('Generating a bounded edit proposal…');
  try{
    const [{runCodeInference},loaders]=await Promise.all([import('/creator-suite/shared/code-inference-route-v1.mjs'),import('/creator-suite/shared/creator-inference-loaders-v1.mjs')]);
    const shape=kind==='wordcraft'?'{"command":"text.insert","params":{"text":"finished text"}}':kind==='gridcraft'?'{"command":"cell.set","params":{"cell":"A1","input":"literal value"}}':'{"command":"shape.insert","params":{"preset":"roundRect","rect":[100,100,240,120],"text":"label"}}';
    const result=await runCodeInference(value,[{role:'system',content:'Return exactly one JSON object matching '+shape+'. Only the displayed command is supported. No file, network, formula, script, or other commands. The human will review the proposal.'},{role:'user',content:prompt}],{selection:loaders.currentCreatorLocalSelection(),loadLocal:loaders.loadCreatorLocalRuntime,loadServer:loaders.loadCreatorServerRuntime,sharedRuntime:runtime,purpose:'creator-craft-edit-proposal-v1',mediaType:'text',taskTier:'complex',requiresTools:true,maxTokens:1200});
    if(result?.status!=='success'||result?.fallback?.used)throw Error('Model did not return a verified inference result.');
    const raw=result.outputJson||JSON.parse(String(result.outputText||result.text||'').trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));
    if(link!==connection||session?.id!==id||project.revision!==revision||link.dirty)throw Error('Project changed during generation; proposal discarded.');
    proposal={...validateProposal(raw,kind),projectId:id,revision,provider:String(result.actual?.provider||value.provider).slice(0,120),model:String(result.actual?.model||value.model||'').slice(0,240)};
    el('craft-ai-preview').textContent=JSON.stringify({command:proposal.command,params:proposal.params},null,2);el('craft-ai-preview').hidden=false;status('Review the proposed edit and approve it explicitly.');
  }finally{inferenceBusy=false;syncControls()}
}
function applyProposal(){
  if(!proposal||!link?.connected||!link.commands||link.dirty||commandPending||proposal.projectId!==session.id||proposal.revision!==project.revision)throw Error('Proposal is stale or editor is unavailable.');
  const id=crypto.randomUUID();commandPending={...proposal,id};send('command',{id,command:proposal.command,params:proposal.params});proposal=null;el('craft-ai-preview').hidden=true;syncControls();status('Confirm the edit in the local editor window.');
}
addEventListener('message',e=>{
  const d=e.data,current=link;
  if(!current||e.origin!==LOCAL||e.source!==current.win||!d||d.token!==current.token||d.projectId!==current.projectId||d.app!==current.app||session?.id!==current.projectId)return;
  if(d.type==='cw-craft:connected'){current.connected=true;current.commands=d.commands===true;current.ready=d.ready===true;syncControls();status('Local editor connected. Select a saved file to open or create content in the editor.')}
  if(d.type==='cw-craft:ready'){current.ready=true;syncControls()}
  if(d.type==='cw-craft:capability'){current.commands=d.commands===true;syncControls()}
  if(d.type==='cw-craft:dirty'){current.dirty=d.dirty===true;if(current.dirty){proposal=null;el('craft-ai-preview').hidden=true}syncControls()}
  if(d.type==='cw-craft:error')status(String(d.message||'Editor error').slice(0,300),true);
  if(d.type==='cw-craft:save'&&current.connected&&typeof d.name==='string'&&d.name.length<=240&&d.bytes instanceof ArrayBuffer&&d.bytes.byteLength>0&&d.bytes.byteLength<=64*1024*1024){
    run(async()=>{if(link!==current||session.id!==current.projectId)return;await importFile(new File([d.bytes],d.name),{checkpointId:String(d.id||'').slice(0,80)});send('stored',{id:d.id});proposal=null;el('craft-ai-preview').hidden=true;syncControls()});
  }
  if(d.type==='cw-craft:command-result'&&commandPending?.id===d.id){
    const command=commandPending;
    run(async()=>{try{
      if(link!==current||session.id!==command.projectId)return;
      if(d.ok!==true){status(String(d.message||'Command failed'),true);return}
      const next=await prov.recordEvent(session,{type:'craft.command',actor:{kind:'civweave-ai',id:'creator-craft-agent',provider:command.provider,model:command.model,requestId:command.id},payload:{editor:app.id,command:command.command,projectRevision:command.revision}});
      await store.commitMediaChange({session:next,project,expectedHeadHash:session.headHash,expectedRevision:project.revision});session=next;current.dirty=true;status('AI command applied. Save or enable autosave in the editor to capture the resulting bytes.');
    }finally{commandPending=null;syncControls()}});
  }
});

const status=(msg,bad=false)=>{el('craft-status').textContent=msg;el('craft-status').className='cs-status'+(bad?' cs-bad':'')};
const run=fn=>{const next=tail.then(fn);tail=next.catch(e=>status(e.message,true));return next};
const clean=(s,n=120)=>String(s??'').trim().slice(0,n);
function launchLink(item){const a=document.createElement('a');a.className='cs-button';a.href='http://127.0.0.1:8765/open/'+item.id+'/';a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open full editor';return a}
function download(file){const u=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function render(){
  el('craft-title').textContent=app?app.name:'Choose an editor';
  el('craft-new').disabled=!app;el('craft-import').disabled=!session||Boolean(session.finalizedAt);
  const list=el('craft-files');list.replaceChildren();
  for(const file of project?.files||[]){const button=document.createElement('button');button.type='button';button.className='cs-project-card';button.textContent='Download '+file.name+' · revision '+file.revision;button.onclick=()=>download(file);list.append(button);if(HOSTS.has(app?.id)){const open=document.createElement('button');open.className='cs-button cs-secondary';open.textContent='Open revision '+file.revision+' in connected editor';open.onclick=()=>run(async()=>{if(!link?.connected||!link.ready||link.dirty||commandPending)throw Error('Connect the editor and save current changes first.');const bytes=await file.blob.arrayBuffer();send('open',{name:file.name,bytes},[bytes])});list.append(open)}}
  syncControls();
}
function choose(item){disconnect();app=item;session=null;project=null;el('craft-name').value='';render();status('Create a project or open a saved one.')}
async function create(){
  if(!app)throw Error('Choose a Craft editor.');
  disconnect();
  const title=clean(el('craft-name').value);if(!title)throw Error('Enter a project name.');
  let next=prov.createSession({mediaType:'craft',artifactType:app.id,sourceSystem:'creator-suite'});
  next=await prov.recordEvent(next,{type:'document.rename',actor:{kind:'human',id:'local-creator'},payload:{name:title,editor:app.id}});
  next={...next,title};const draft={id:'media:'+next.id,schema:'civweave.craft-project.v1',sessionId:next.id,kind:'craft',editor:app.id,revision:0,files:[]};
  await store.commitMediaChange({session:next,project:draft});session=next;project=draft;render();status('Project created. Import a file or launch the full editor.');
}
async function importFile(file,{checkpointId=''}={}){
  if(!session||session.finalizedAt||!file?.size)throw Error('Open an editable Craft project.');
  if(file.size>64*1024*1024||project.files.reduce((n,f)=>n+f.blob.size,0)+file.size>MAX)throw Error('File or project exceeds local storage limit.');
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  const digest='sha256:'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  if(project.files.some(x=>x.digest===digest&&x.name===file.name)){status('Identical revision already stored.');return}
  const item={id:crypto.randomUUID(),name:clean(file.name,240)||'Craft file',blob:file,digest,revision:project.revision+1,checkpointId};
  const next=await prov.recordEvent(session,{type:checkpointId?'craft.checkpoint':'media.import',actor:{kind:'external',id:checkpointId?'craft-host-save':'craft-file-handoff'},payload:{fileId:item.id,editor:app.id,contentDigest:digest,size:file.size,revision:item.revision}});
  const draft={...project,revision:item.revision,files:[...project.files,item]};
  await store.commitMediaChange({session:next,project:draft,expectedHeadHash:session.headHash,expectedRevision:project.revision});session=next;project=draft;render();status('Saved revision '+draft.revision+'. Original files preserved.');
}
async function open(next){
  if(next.mediaType!=='craft')return;
  const saved=await store.getArtifact('media:'+next.id),item=apps.find(a=>a.id===saved?.editor);
  if(!item||saved.sessionId!==next.id||saved.kind!=='craft')throw Error('Saved Craft project is unavailable.');
  disconnect();app=item;session=next;project=saved;el('craft-name').value=next.title||'';render();status('Saved project opened.');
}
for(const item of apps){
  const card=document.createElement('article');card.className='cs-learning-field';
  const h=document.createElement('h3');h.textContent=item.name;
  const p=document.createElement('p');p.textContent=item.summary+' · '+item.formats;
  const row=document.createElement('div');row.className='cs-toolbar';
  const chooseButton=document.createElement('button');chooseButton.className='cs-button cs-secondary';chooseButton.textContent='Choose project type';chooseButton.onclick=()=>run(()=>choose(item));
  row.append(chooseButton,launchLink(item));card.append(h,p,row);el('craft-tools').append(card);
}
el('craft-new').onclick=()=>run(create);
el('craft-connect').onclick=()=>{try{connect()}catch(e){status(e.message,true)}};
el('craft-ai-prompt').oninput=syncControls;el('craft-ai-propose').onclick=()=>propose().catch(e=>status(e.message,true));el('craft-ai-apply').onclick=()=>{try{applyProposal()}catch(e){status(e.message,true)}};el('craft-ai-cancel').onclick=()=>{proposal=null;el('craft-ai-preview').hidden=true;syncControls()};
el('craft-import').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)run(()=>importFile(file))};
el('craft-projects').onclick=()=>globalThis.CivweaveCreatorProjectBrowserV1.open('craft').catch(e=>status(e.message,true));
addEventListener('creator-suite:open-session',e=>run(()=>open(e.detail.session)));
const params=new URLSearchParams(location.search),chosen=apps.find(a=>a.id===params.get('app'));if(chosen)choose(chosen);else render();
})();
