(()=>{
'use strict';
const VERSION='1.1.0-guild-workflows';
const KEY='civweave.intent-arena.seen.v1';
const TILES=Object.freeze([
  Object.freeze({id:'launch',label:'Launch a Guild',description:'Create your Guild and connect its server',feature:'guild-launch',systems:Object.freeze(['civweave']),art:'/app/assets/guild-symbol.png'}),
  Object.freeze({id:'manage',label:'Manage Guild',description:'Invite members and manage your Guild',feature:'guild-manage',systems:Object.freeze(['civweave']),art:'/app/assets/generated/cerbanimo-icons/state-system.png'}),
  Object.freeze({id:'tasks',label:'Task board',description:'Choose a task, follow its steps and check progress',feature:'guild-tasks',systems:Object.freeze(['civweave','cerbanimo']),art:'/app/assets/generated/cerbanimo-icons/state-new-task.png'}),
  Object.freeze({"id":"make","label":"Make","description":"Open the existing project workbench","system":"cerbanimo","feature":"project-workbench","systems":["cerbanimo","civweave","living-school","fellowfare","anarchadia"],"art":"/app/assets/ai/kamiya.png"}),
  Object.freeze({"id":"learn","label":"Learn","description":"Continue learning with Moss","system":"living-school","feature":"continue","systems":["living-school","civweave","cerbanimo","fellowfare","anarchadia"],"art":"/app/assets/ai/moss.png"}),
  Object.freeze({"id":"help","label":"Find help","description":"Browse FellowFare","system":"fellowfare","feature":"market","systems":["fellowfare","civweave","living-school","cerbanimo","anarchadia"],"art":"/app/assets/ai/rook.png"}),
  Object.freeze({"id":"vote","label":"Vote","description":"Review proposals and ballots","system":"anarchadia","feature":"governance","systems":["anarchadia","civweave","living-school","cerbanimo","fellowfare"],"art":"/app/assets/ai/merlin.png"}),
  Object.freeze({"id":"contribute","label":"Contribute","description":"Open contribution workboard","system":"cerbanimo","feature":"quest","systems":["cerbanimo","civweave","living-school","fellowfare","anarchadia"],"art":"/app/assets/ai/kamiya.png"})
]);
const narrate='Launch a Guild. Manage your Guild and members. Open the task board. Make. Learn. Find help. Vote. Contribute. Choose a task to see the tools you need in order.';
function tiles(){
  return '<div class="cw-intent-tiles" role="group" aria-label="Choose guild work">'+TILES.map(row=>
    '<button type="button" data-cw-intent="'+row.id+'" aria-label="'+row.label+': '+row.description+'"><img src="'+row.art+'" alt="" width="96" height="96"><span>'+row.label+'</span></button>'
  ).join('')+'</div>';
}
function navigationOwner(){
  try{
    const parent=window.parent,query=new URLSearchParams(location.search);
    if(parent!==window&&parent.location.origin===location.origin&&query.get('embed')==='1'&&query.get('persistentShell')==='1'&&parent.document.getElementById('cw-persistent-system-stage')?.contentWindow===window)return parent.CivweaveFamilyNavigationV178||null;
  }catch{}
  return globalThis.CivweaveFamilyNavigationV178||null;
}
function act(id){
  const row=TILES.find(item=>item.id===id),nav=navigationOwner();
  if(!row||!nav?.activateFeature||!nav?.setTaskContext)return false;
  // Navigation preferences never create a Guild, assign a task or grant access.
  if(nav.setTaskContext({kind:row.id,id:row.id,systems:[...row.systems]})===false)return false;
  try{
    const result=nav.activateFeature(row.system||'civweave',row.feature);
    return result?.then?Promise.resolve(result).then(Boolean,()=>false):Boolean(result);
  }catch{return false}
}
function coldDoor(){
  try{
    if(window.top!==window||location.hash)return false;
    if(['reload','back_forward'].includes(globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type))return false;
    const q=new URLSearchParams(location.search),source=q.get('source');
    const web=source==='web-root-browser-first-v1';
    const installed=source==='pwa-start-v450-bounded-worker-refresh'&&q.get('installed')==='1';
    if(!web&&!installed)return false;
    const allowed=new Set(web?['source','version']:['source','version','installed','navigation','settingsRecovery']);
    if([...q.keys()].some(key=>!allowed.has(key)))return false;
    return sessionStorage.getItem(KEY)!=='1';
  }catch{return false}
}
let mounted=null;
function open({automatic=false,returnFocus=document.activeElement}={}){
  if(mounted?.open)return false;
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return false;
  dialog.className='cw-intent-arena';dialog.setAttribute('aria-labelledby','cw-arena-title');
  dialog.innerHTML='<article class="cw-arena-panel"><header class="cw-arena-head"><div><span class="cw-arena-kicker">CIVWEAVE · YOUR GUILD</span><h2 id="cw-arena-title">What are you here to do?</h2></div><button type="button" data-arena-close aria-label="Close guild choices">×</button></header>'+tiles()+'<p class="cw-arena-hint">Choose a task. Your tools follow its steps.</p><p role="status" aria-live="polite" data-arena-status></p></article>';
  document.body.append(dialog);
  try{dialog.showModal()}catch{dialog.remove();return false}
  mounted=dialog;
  let pending=false;
  if(automatic)try{sessionStorage.setItem(KEY,'1')}catch{}
  function close(){
    if(mounted!==dialog)return;
    window.removeEventListener('pagehide',close);
    dialog.close();dialog.remove();mounted=null;
    const target=returnFocus?.isConnected&&returnFocus!==document.body?returnFocus:document.querySelector('#brand-home');
    target?.focus?.({preventScroll:true});
  }
  window.addEventListener('pagehide',close,{once:true});
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-arena-close]')){close();return}
    const choice=event.target.closest('[data-cw-intent]');if(!choice||pending)return;
    const settle=opened=>{
      if(mounted!==dialog)return;
      pending=false;dialog.removeAttribute('aria-busy');
      dialog.querySelectorAll('[data-cw-intent]').forEach(control=>{control.disabled=false});
      if(opened){close();return}
      dialog.querySelector('[data-arena-status]').textContent='Your tools are not ready yet. Try that choice again.';
    };
    const result=act(choice.dataset.cwIntent);
    if(result?.then){
      pending=true;dialog.setAttribute('aria-busy','true');
      dialog.querySelectorAll('[data-cw-intent]').forEach(control=>{control.disabled=true});
      dialog.querySelector('[data-arena-status]').textContent='Opening your Guild…';
      void result.then(settle,()=>settle(false));
    }else settle(result);
  });
  dialog.querySelector('[data-cw-intent]')?.focus();
  return true;
}
globalThis.CivweaveIntentArenaV1=Object.freeze({version:VERSION,open,tiles,act,narrate});
if(coldDoor())open({automatic:true});
})();
