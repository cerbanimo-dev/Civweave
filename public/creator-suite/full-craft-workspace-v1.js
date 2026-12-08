(()=>{
'use strict';
const catalog=globalThis.CivweaveCraftCatalogV1,store=globalThis.CivweaveCreatorStoreV1,prov=globalThis.CivweaveContentProvenanceV1;
const el=id=>document.getElementById(id),apps=catalog.applications,MAX=128*1024*1024;
let app=null,session=null,project=null,tail=Promise.resolve();
const status=(msg,bad=false)=>{el('craft-status').textContent=msg;el('craft-status').className='cs-status'+(bad?' cs-bad':'')};
const run=fn=>{const next=tail.then(fn);tail=next.catch(e=>status(e.message,true));return next};
const clean=(s,n=120)=>String(s??'').trim().slice(0,n);
function launchLink(item){const a=document.createElement('a');a.className='cs-button';a.href='http://127.0.0.1:8765/open/'+item.id+'/';a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open full editor';return a}
function download(file){const u=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function render(){
  el('craft-title').textContent=app?app.name:'Choose an editor';
  el('craft-new').disabled=!app;el('craft-import').disabled=!session||Boolean(session.finalizedAt);
  const list=el('craft-files');list.replaceChildren();
  for(const file of project?.files||[]){const button=document.createElement('button');button.type='button';button.className='cs-project-card';button.textContent=file.name+' · revision '+file.revision;button.onclick=()=>download(file);list.append(button)}
}
function choose(item){app=item;session=null;project=null;el('craft-name').value='';render();status('Create a project or open a saved one.')}
async function create(){
  if(!app)throw Error('Choose a Craft editor.');
  const title=clean(el('craft-name').value);if(!title)throw Error('Enter a project name.');
  let next=prov.createSession({mediaType:'craft',artifactType:app.id,sourceSystem:'creator-suite'});
  next=await prov.recordEvent(next,{type:'document.rename',actor:{kind:'human',id:'local-creator'},payload:{name:title,editor:app.id}});
  next={...next,title};const draft={id:'media:'+next.id,schema:'civweave.craft-project.v1',sessionId:next.id,kind:'craft',editor:app.id,revision:0,files:[]};
  await store.commitMediaChange({session:next,project:draft});session=next;project=draft;render();status('Project created. Import a file or launch the full editor.');
}
async function importFile(file){
  if(!session||session.finalizedAt||!file?.size)throw Error('Open an editable Craft project.');
  if(file.size>64*1024*1024||project.files.reduce((n,f)=>n+f.blob.size,0)+file.size>MAX)throw Error('File or project exceeds local storage limit.');
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  const digest='sha256:'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const item={id:crypto.randomUUID(),name:clean(file.name,240)||'Craft file',blob:file,digest,revision:project.revision+1};
  const next=await prov.recordEvent(session,{type:'media.import',actor:{kind:'external',id:'craft-file-handoff'},payload:{fileId:item.id,editor:app.id,contentDigest:digest,size:file.size,revision:item.revision}});
  const draft={...project,revision:item.revision,files:[...project.files,item]};
  await store.commitMediaChange({session:next,project:draft});session=next;project=draft;render();status('Saved revision '+draft.revision+'. Original files preserved.');
}
async function open(next){
  if(next.mediaType!=='craft')return;
  const saved=await store.getArtifact('media:'+next.id),item=apps.find(a=>a.id===saved?.editor);
  if(!item||saved.sessionId!==next.id||saved.kind!=='craft')throw Error('Saved Craft project is unavailable.');
  app=item;session=next;project=saved;el('craft-name').value=next.title||'';render();status('Saved project opened.');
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
el('craft-import').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)run(()=>importFile(file))};
el('craft-projects').onclick=()=>globalThis.CivweaveCreatorProjectBrowserV1.open('craft').catch(e=>status(e.message,true));
addEventListener('creator-suite:open-session',e=>run(()=>open(e.detail.session)));
const params=new URLSearchParams(location.search),chosen=apps.find(a=>a.id===params.get('app'));if(chosen)choose(chosen);else render();
})();
