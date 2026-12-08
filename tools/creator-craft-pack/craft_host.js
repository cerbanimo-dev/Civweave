(()=>{
'use strict';
const HOSTS=new Set(['wordcraft','gridcraft','deckcraft','cadcraft','filmcraft','pdfcraft']);
const query=new URLSearchParams(location.search),app=query.get('app'),folder=query.get('folder'),fragment=new URLSearchParams(location.hash.slice(1));
const token=fragment.get('token')||'',peerOrigin=fragment.get('origin')||'',projectId=fragment.get('project')||'';
const el=id=>document.getElementById(id),frame=el('editor'),status=s=>el('status').textContent=s;
let peer=null,ready=false,dirty=false,persisting=0,blocked=false,named=false,documentName='',savePending=false,commandBusy=false,changeSeq=0,lastSavedSeq=0,lastSavedAt=0,timer=null;
const allowedOrigin=origin=>{try{const u=new URL(origin);return u.origin===origin&&(u.protocol==='https:'&&(u.hostname==='civweave.cc'||u.hostname.endsWith('.civweave.cc')||u.hostname==='commonweave.pages.dev'||u.hostname.endsWith('.commonweave.pages.dev')||u.hostname==='civweave.pages.dev'||u.hostname.endsWith('.civweave.pages.dev'))||u.protocol==='http:'&&u.hostname==='127.0.0.1')}catch{return false}};
const safeFile=n=>typeof n==='string'&&n.length>0&&n.length<=240&&!/[\\/\u0000-\u001f]/.test(n);
const post=(type,data={},transfer=[])=>{if(peer)peer.postMessage({type:'cw-craft:'+type,token,projectId,app,...data},peerOrigin,transfer)};
const api=()=>{try{return frame.contentWindow?.[app]}catch{return null}};
const active=()=>ready&&typeof api()?.execute==='function';
let saveSupported=false;
const saveCommand=()=>active()&&saveSupported?'file.save':null;
async function discoverSave(){if(!active()||typeof api().commands!=='function')return;try{const commands=await api().commands();const list=Array.isArray(commands)?commands:Array.isArray(commands?.commands)?commands.commands:[];saveSupported=list.some(x=>(typeof x==='string'?x:x?.id||x?.name||x?.command)==='file.save');refresh();schedule()}catch{saveSupported=false;refresh()}}
const refresh=()=>{el('save').disabled=!saveCommand()||!named||savePending||commandBusy||blocked;el('auto').disabled=!saveCommand()||!named||blocked};
let dbp;
function db(){return dbp??=new Promise((resolve,reject)=>{const r=indexedDB.open('civweave.craft-local-checkpoints.v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function rows(){const database=await db();return new Promise((resolve,reject)=>{const r=database.transaction('files','readonly').objectStore('files').getAll();r.onsuccess=()=>resolve(r.result.filter(x=>x.projectId===projectId&&x.app===app));r.onerror=()=>reject(r.error)})}
async function checkpoint(name,bytes){
  const database=await db(),blob=new Blob([bytes]),id=crypto.randomUUID();
  const row={id,projectId,app,name,blob,at:Date.now()};
  return new Promise((resolve,reject)=>{const tx=database.transaction('files','readwrite'),os=tx.objectStore('files'),r=os.getAll();r.onsuccess=()=>{const total=r.result.reduce((n,x)=>n+x.blob.size,0);if(total+blob.size>256*1024*1024){tx.abort();return}os.put(row)};tx.oncomplete=()=>resolve(row);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(Error('Checkpoint storage full or unavailable. Download existing checkpoints before continuing.'))})
}
async function showRecovery(){
  const list=el('recovery');list.replaceChildren();
  for(const item of (await rows()).sort((a,b)=>b.at-a.at).slice(0,5)){const b=document.createElement('button');b.textContent='Download '+item.name;b.onclick=()=>{const u=URL.createObjectURL(item.blob),a=document.createElement('a');a.href=u;a.download=item.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};list.append(b)}
}
function schedule(){clearTimeout(timer);if(el('auto').checked&&dirty&&named&&saveCommand()&&!blocked&&!savePending&&!commandBusy)timer=setTimeout(()=>save().catch(fail),4000)}
function fail(e){blocked=true;savePending=false;el('auto').checked=false;status(e.message||String(e));refresh();post('error',{message:String(e.message||e).slice(0,300)})}
async function save(){
  if(!saveCommand()||!named||savePending||commandBusy||blocked)return;
  savePending=true;refresh();status('Saving checkpoint…');
  const sequence=changeSeq,startedAt=Date.now();
  try{await api().execute(saveCommand(),{});if(lastSavedSeq<sequence||!lastSavedAt||lastSavedAt<startedAt){await new Promise((resolve,reject)=>{const started=Date.now(),t=setInterval(()=>{if(lastSavedSeq>=sequence&&lastSavedAt>=startedAt){clearInterval(t);resolve()}else if(Date.now()-started>15000){clearInterval(t);reject(Error('No saved bytes received. Autosave paused; use the editor Save command.'))}},100)})}}finally{savePending=false;refresh();schedule()}
}
function commandValid(command,params){
  if(!params||typeof params!=='object'||Array.isArray(params))return false;
  const keys=Object.keys(params).sort().join(',');
  if(app==='wordcraft'&&command==='text.insert')return keys==='text'&&typeof params.text==='string'&&params.text.length>0&&params.text.length<=4000;
  if(app==='gridcraft'&&command==='cell.set')return keys==='cell,input'&&typeof params.cell==='string'&&/^[A-Z]{1,3}[1-9][0-9]{0,5}$/.test(params.cell)&&typeof params.input==='string'&&params.input.length<=2000&&!/^[=+\-@]/.test(params.input.trim());
  if(app==='deckcraft'&&command==='shape.insert')return keys==='preset,rect,text'&&params.preset==='roundRect'&&Array.isArray(params.rect)&&params.rect.length===4&&params.rect.every(n=>Number.isFinite(n)&&n>=0&&n<=2000)&&params.rect[2]>0&&params.rect[3]>0&&typeof params.text==='string'&&params.text.length<=2000;
  return false;
}
if(!HOSTS.has(app)||!new RegExp('^'+app+'-[a-f0-9]{16}$').test(folder||'')){status('Unsupported host bridge or invalid installation. Use the normal full editor.');return}
el('title').textContent=app;el('pair').disabled=!window.opener||!allowedOrigin(peerOrigin)||!/^[a-f0-9-]{36}$/.test(token)||!projectId||projectId.length>240;
el('pair').onclick=()=>{if(!window.confirm('Connect this local editor to '+peerOrigin+' for this project only?'))return;peer=window.opener;el('pair').disabled=true;post('connected',{ready,commands:active()?['wordcraft','gridcraft','deckcraft'].includes(app):false});status('Connected. Save events become local checkpoints and Civweave revisions.')};
addEventListener('message',e=>{
  const d=e.data;
  if(e.origin===location.origin&&e.source===frame.contentWindow&&d&&typeof d.type==='string'&&d.type.startsWith(app+':')){
    if(d.type===app+':ready'){ready=true;status('Editor ready. Open a file and save once to enable checkpoints.');refresh();post('ready');setTimeout(()=>{discoverSave();refresh();post('capability',{commands:active()&&['wordcraft','gridcraft','deckcraft'].includes(app)})},1000)}
    if(d.type===app+':dirty'){if(d.dirty===true){dirty=true;changeSeq++}else if(!persisting&&!savePending){dirty=false;}refresh();schedule();post('dirty',{dirty})}
    if(d.type===app+':failed')fail(Error(String(d.error||'Editor failed.')));
    if(d.type===app+':save'){
      if(!safeFile(d.name)||!(d.bytes instanceof ArrayBuffer)||!d.bytes.byteLength||d.bytes.byteLength>64*1024*1024){fail(Error('Invalid or oversized editor save.'));return}
      const seq=changeSeq,documentSave=d.saveAs===true||d.name===documentName;persisting++;status('Persisting editor bytes…');
      checkpoint(d.name,d.bytes).then(row=>{if(documentSave){lastSavedSeq=Math.max(lastSavedSeq,seq);lastSavedAt=Date.now();if(seq===changeSeq)dirty=false;named=true;documentName=d.name;}blocked=false;status('Checkpoint saved on this device.');post('save',{id:row.id,name:d.name,bytes:d.bytes,saveAs:d.saveAs===true,dirty},[d.bytes]);showRecovery().catch(()=>{});refresh();post('dirty',{dirty});schedule()}).catch(fail).finally(()=>persisting--);
    }
    return;
  }
  if(!peer||e.source!==peer||e.origin!==peerOrigin||!d||d.token!==token||d.projectId!==projectId||d.app!==app)return;
  if(d.type==='cw-craft:open'&&ready&&safeFile(d.name)&&d.bytes instanceof ArrayBuffer&&d.bytes.byteLength<=64*1024*1024){
    if(dirty||persisting||commandBusy){post('error',{message:'Save the current changes before opening another file.'});return}
    named=true;documentName=d.name;frame.contentWindow.postMessage({type:app+':open',name:d.name,bytes:d.bytes},location.origin,[d.bytes]);refresh();
  }
  if(d.type==='cw-craft:command'){
    if(!active()||commandBusy||savePending||dirty||persisting||!commandValid(d.command,d.params)){post('command-result',{id:d.id,ok:false,message:'Command unsupported or editor has unsaved changes.'});return}
    if(!window.confirm('Apply this AI-proposed command to the active document?\n'+d.command+'\n'+JSON.stringify(d.params))){post('command-result',{id:d.id,ok:false,message:'Cancelled locally.'});return}
    commandBusy=true;refresh();
    api().execute(d.command,d.params).then(()=>{dirty=true;changeSeq++;post('command-result',{id:d.id,ok:true});status('AI command applied. Save a checkpoint to preserve the change.');schedule()}).catch(e=>{fail(e);post('command-result',{id:d.id,ok:false,message:String(e.message||e).slice(0,300)})}).finally(()=>{commandBusy=false;refresh();schedule()});
  }
  if(d.type==='cw-craft:stored')status('Saved in Civweave project history.');
});
el('save').onclick=()=>save().catch(fail);el('auto').onchange=schedule;
addEventListener('beforeunload',e=>{if(dirty||persisting||savePending||commandBusy){e.preventDefault();e.returnValue=''}});
frame.src='/'+folder+'/?host=parent'+(app==='pdfcraft'?'&control':'');
showRecovery().catch(e=>status(e.message));
})();
