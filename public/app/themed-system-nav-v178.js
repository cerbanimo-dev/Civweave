(()=>{
'use strict';

const VERSION='1.3.0-task-guided-guild';
const NAV_ID='cw-themed-system-nav';
const MENU_ID='cw-themed-system-nav-menu';
const STYLE_ID='cw-themed-system-nav-style';
const HOLD_MS=460;
const MOVE_TOLERANCE=12;
const INITIAL_QUERY=new URLSearchParams(location.search);
const EMBEDDED=window.self!==window.top||(INITIAL_QUERY.get('civweave')==='1'&&INITIAL_QUERY.get('cabinet')==='1');
const PREVIOUS=globalThis.CivweaveFamilyNavigationV178;
if(PREVIOUS?.owner&&typeof PREVIOUS.ensureMounted==='function'){
  PREVIOUS.ensureMounted();
  return;
}
const ROUTES=globalThis.CivweaveSystemRoutesV227;
const STATE_MAPPER='/app/subsystem-avatar-state-v347.js?v=1.0.0';
const SHEETS=Object.freeze({
  civweave:'/Civweave-weaveling-sprites.png',
  'living-school':'/Living-School-moss-sprites.png',
  cerbanimo:'/Cerbanimo-kamiya-sprites.png',
  fellowfare:'/FellowFare-rook-sprites.png',
  anarchadia:'/Anarchadia-merlin-sprites.png'
});
const FALLBACK=Object.freeze({
  civweave:'/app/assets/ai/chat/weaveling-face-v255.webp',
  'living-school':'/app/assets/ai/chat/moss-face-v255.webp',
  cerbanimo:'/app/assets/ai/chat/kamiya-face-v255.webp',
  fellowfare:'/app/assets/ai/chat/rook-face-v255.webp',
  anarchadia:'/app/assets/ai/chat/merlin-face-v255.webp'
});
/* Full-bleed artwork is independent of the expressive 5x4 sprite atlas. */
const ART=Object.freeze({civweave:'/app/assets/ai/weaveling.png','living-school':'/app/assets/ai/moss.png',cerbanimo:'/app/assets/ai/kamiya.png',fellowfare:'/app/assets/ai/rook.png',anarchadia:'/app/assets/ai/merlin.png'});
const EX=Object.freeze({
  civweave:Object.freeze(['neutral','happy','excited','laughing','curious','thinking','confused','surprised','worried','sad','shy','determined','proud','mischievous','sleepy','cheering','waving','pointing','magical','hopeful']),
  'living-school':Object.freeze(['neutral','happy','excited','laughing','curious','thinking','confused','surprised','worried','sad','crying','shy','determined','proud','mischievous','sleepy','cheering','waving','pointing','encouraging']),
  cerbanimo:Object.freeze(['neutral','happy','excited','laughing','curious','thinking','confused','surprised','worried','sad','crying','shy','determined','proud','mischievous','sleepy','cheering','waving','pointing','helpful']),
  fellowfare:Object.freeze(['neutral','happy','excited','laughing','curious','thinking','confused','surprised','worried','sad','crying','shy','determined','proud','mischievous','sleepy','cheering','waving','pointing','approving']),
  anarchadia:Object.freeze(['neutral','happy','excited','laughing','curious','thinking','confused','surprised','worried','sad','crying','shy','determined','proud','mischievous','sleepy','cheering','waving','pointing','magical'])
});
const SYSTEMS=Object.freeze([
  Object.freeze({id:'civweave',label:'Civweave',monogram:'Cw',character:'Weaveling',fallback:'/app/working-campus-v156.html?installed=1',glow:'#f5e7ff',update:'#fff8ff',shade:'#dad7ff',labelColor:'#7b5a15',shell:'#fff6ff',ring:'#f6dea1',panel:'linear-gradient(135deg,#fbf8ff 0%,#eaf4ff 32%,#fff1dc 64%,#f4edff 100%)'}),
  Object.freeze({id:'living-school',label:'Living School',monogram:'LS',character:'Moss',fallback:'/app/cabinets/living-school/index.html?cabinet=1&installed=1',glow:'#9acb70',update:'#9cff73',shade:'#28412f',labelColor:'#f7e39e',shell:'#d6efcb',ring:'#ebc16b',panel:'linear-gradient(135deg,#274430,#365236)'}),
  Object.freeze({id:'cerbanimo',label:'Cerbanimo',monogram:'Co',character:'Kamiya',fallback:'/app/realm-console-v140.html?system=cerbanimo&cabinet=1&installed=1',glow:'#bb79ff',update:'#c77dff',shade:'#4f265f',labelColor:'#ffd676',shell:'#e4d6ff',ring:'#ebbf67',panel:'linear-gradient(135deg,#4e245d,#6a2c72)'}),
  Object.freeze({id:'fellowfare',label:'FellowFare',monogram:'FF',character:'Rook',fallback:'/app/fellowfare-cabinet-v144.html?cabinet=1&installed=1',glow:'#f5b446',update:'#ffc04d',shade:'#5a3618',labelColor:'#fff0bd',shell:'#f6e0a7',ring:'#d89f3d',panel:'linear-gradient(135deg,#6d4017,#8b5621)'}),
  Object.freeze({id:'anarchadia',label:'Anarchadia',monogram:'Ai',character:'Merlin',fallback:'/app/anarchadia-console-v139.html?cabinet=1&installed=1',glow:'#ff3d96',update:'#ff4ba3',shade:'#621f43',labelColor:'#ffe192',shell:'#f6d0df',ring:'#e1a85a',panel:'linear-gradient(135deg,#642042,#8c2455)'})
]);
const QUICK=Object.freeze({
  civweave:Object.freeze([
    Object.freeze({id:'quest',label:'Current Quest',hint:'Resume the active Quest'}),
    Object.freeze({id:'library',label:'Quest Library',hint:'Open saved Quests'}),
    Object.freeze({id:'chat',label:'Talk to Weaveling',hint:'Open the Civweave guide thread'}),
    Object.freeze({id:'settings',label:'Settings',hint:'Open shared Civweave settings'})
  ]),
  'living-school':Object.freeze([
    Object.freeze({id:'continue',label:'Continue Learning',hint:'Resume the current module'}),
    Object.freeze({id:'path',label:'Learning Path',hint:'Choose or define the path'}),
    Object.freeze({id:'modules',label:'Modules',hint:'Jump to the module rail'}),
    Object.freeze({id:'practicum',label:'Practicum',hint:'Apply learning in the world'}),
    Object.freeze({id:'chat',label:'Talk to Moss',hint:'Open the Living School guide thread'})
  ]),
  cerbanimo:Object.freeze([
    Object.freeze({id:'quest',label:'Workboard',hint:'Open active Endeavor work'}),
    Object.freeze({id:'mission-room',label:'New Endeavor',hint:'Start a new Endeavor'}),
    Object.freeze({id:'project-workbench',label:'Project Workbench',hint:'Open project structure and notes'}),
    Object.freeze({id:'observatory',label:'Proof Observatory',hint:'Review proof and validation'}),
    Object.freeze({id:'chat',label:'Talk to Kamiya',hint:'Open the Cerbanimo guide thread'})
  ]),
  fellowfare:Object.freeze([
    Object.freeze({id:'market',label:'Market',hint:'Browse the exchange'}),
    Object.freeze({id:'loom',label:'Sell',hint:'Open the selling desk'}),
    Object.freeze({id:'assemblies',label:'Orders',hint:'Open active arrangements'}),
    Object.freeze({id:'profile',label:'You',hint:'Open your FellowFare profile'}),
    Object.freeze({id:'chat',label:'Talk to Rook',hint:'Open the FellowFare guide thread'})
  ]),
  anarchadia:Object.freeze([
    Object.freeze({id:'passport',label:'Passport',hint:'Return to your Passport'}),
    Object.freeze({id:'proposals',label:'Proposals',hint:'Open civic proposals'}),
    Object.freeze({id:'ledger',label:'Ledger',hint:'Open public receipts'}),
    Object.freeze({id:'observatory',label:'Observatory',hint:'Open readiness and risk'}),
    Object.freeze({id:'governance',label:'Governance',hint:'Open governed updates and ballots'}),
    Object.freeze({id:'chat',label:'Talk to Merlin',hint:'Open the Anarchadia guide thread'})
  ])
});

// Navigation stores only bounded references. The capability owners retain all
// task content, membership, dependency proof and completion authority.
const TASK_CONTEXT_KEY='civweave.navigation-task.v1';
const DEFAULT_SYSTEMS=Object.freeze(['civweave','cerbanimo','living-school','fellowfare','anarchadia']);
const TASK_KINDS=new Set(['launch','manage','tasks','quest','guild-task','make','learn','help','vote','contribute']);
const reference=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,179}$/.test(value)?value:'';
const guildReference=reference;
function normalizeTaskContext(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!TASK_KINDS.has(value.kind)||!Array.isArray(value.systems)||value.systems.length<1||value.systems.length>5)return null;
  const systems=value.systems.slice();
  if(new Set(systems).size!==systems.length||systems.some(system=>!itemFor(system)))return null;
  const out={kind:value.kind,systems};
  for(const key of ['id','weave','path','task']){
    if(value[key]===undefined||value[key]==='')continue;
    const id=reference(value[key]);if(!id)return null;out[key]=id;
  }
  if(value.guild){const guild=guildReference(value.guild);if(!guild)return null;out.guild=guild}
  if(value.paths&&typeof value.paths==='object'&&!Array.isArray(value.paths)){
    const paths={};for(const system of systems){if(!Object.hasOwn(value.paths,system))continue;const path=reference(value.paths[system]);if(!path)return null;paths[system]=path}
    if(Object.keys(paths).length)out.paths=paths;
  }
  return out;
}
function ownedParentNavigation(){
  try{const host=window.parent;if(host!==window&&host.location.origin===location.origin&&host.document.getElementById('cw-persistent-system-stage')?.contentWindow===window)return host.CivweaveFamilyNavigationV178||null}catch{}
  return null;
}
function selectedGuildIdentity(){
  let saved={};try{saved=JSON.parse(localStorage.getItem('civweave.host-node.selection.v1')||'{}')||{}}catch{}
  return {nodeId:reference(saved.nodeId)};
}
function matchesSelectedGuild(context){
  if(!context?.guild)return true;const selected=selectedGuildIdentity();
  return !selected.nodeId||context.guild===selected.nodeId;
}
function readTaskContext(){
  let context=null;try{context=normalizeTaskContext(JSON.parse(sessionStorage.getItem(TASK_CONTEXT_KEY)||'null'))}catch{}
  if(!matchesSelectedGuild(context))context=null;
  if(!context)try{sessionStorage.removeItem(TASK_CONTEXT_KEY)}catch{}
  return context;
}
let taskContext=readTaskContext();
function getTaskContext(){
  const parent=ownedParentNavigation();if(parent?.getTaskContext)return parent.getTaskContext();
  if(taskContext&&!matchesSelectedGuild(taskContext)){taskContext=null;try{sessionStorage.removeItem(TASK_CONTEXT_KEY)}catch{}}
  return taskContext?JSON.parse(JSON.stringify(taskContext)):null;
}
function publishTaskContext(){
  if(!EMBEDDED)mount();
  try{dispatchEvent(new CustomEvent('civweave:navigation-task-changed',{detail:{context:getTaskContext()}}))}catch{}
}
function clearTaskContext(){
  const parent=ownedParentNavigation();if(parent?.clearTaskContext)return parent.clearTaskContext();
  taskContext=null;try{sessionStorage.removeItem(TASK_CONTEXT_KEY)}catch{}publishTaskContext();return true;
}
function setTaskContext(value){
  const parent=ownedParentNavigation();if(parent?.setTaskContext)return parent.setTaskContext(value);
  const next=normalizeTaskContext(value);
  if(!next||!matchesSelectedGuild(next)){clearTaskContext();return false}
  taskContext=next;try{sessionStorage.setItem(TASK_CONTEXT_KEY,JSON.stringify(next))}catch{}
  publishTaskContext();return true;
}
function visibleSystems(){return [...new Set([...(getTaskContext()?.systems||[]),...DEFAULT_SYSTEMS])].map(itemFor)}
function taskOptions(system){
  const context=getTaskContext();if(!context||!context.systems.includes(system))return {};
  const options={};
  if(context.kind==='quest'&&context.weave){
    options.weave=context.weave;
    const onlyTool=context.systems.filter(id=>id!=='civweave');
    const path=context.paths?.[system]||(onlyTool.length===1&&onlyTool[0]===system?context.path:'');
    if(path)options.path=path;
  }
  if(context.kind==='guild-task'&&context.task){options.task=context.task;if(system==='civweave'){options.nativePage='guild-quests';options.feature='guild-tasks'}}
  if(context.guild)options.guild=context.guild;
  return options;
}

const explicitState=new Map();
const spriteLoaders=new Map();
let statePromise=null;
let menu=null;
let menuSystem='';
let hold=null;
let suppressClickUntil=0;
let onboardingSystem='';
let consumedFeature='';
let arcadePromise=null;
let arcadeRequest=0;
let voicePromise=null;
const PICTURE=Object.freeze({
  arcade:'/app/assets/generated/civweave-navigation-icons/arcade-play.png',
  'guild-tasks':'/app/assets/generated/cerbanimo-icons/state-new-task.png',
  quest:'/app/assets/generated/civweave-navigation-icons/civweave-route.png',
  library:'/app/assets/generated/civweave-navigation-icons/civweave-journal.png',
  reader:'/app/assets/generated/civweave-navigation-icons/civweave-passport.png',
  settings:'/app/assets/generated/cerbanimo-icons-and-nav-tray/settings.png',
  map:'/app/assets/map-symbol-v1.png',
  survival:'/app/assets/ai/moss.png',
  collective:'/app/assets/ai/weaveling.png'
});
const SHORT_SYSTEM=Object.freeze({civweave:'Guild','living-school':'Learn',cerbanimo:'Tasks',fellowfare:'Share',anarchadia:'Agree'});
const PICTOGRAM=Object.freeze({
 chat:'M4 5h16v11H9l-5 4V5zM8 9h8M8 12h5',continue:'M5 4h14v16H5zM8 8h8M8 12h6',path:'M4 19l5-6 4 2 6-9M15 6h4v4',modules:'M4 5h6v6H4zM14 5h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',practicum:'M8 4h8M10 4v6l-5 8q-1 2 1 2h12q2 0 1-2l-5-8V4M8 15h8',
 'mission-room':'M12 3l2 6 7 3-7 2-2 7-2-7-7-2 7-3 2-6z','project-workbench':'M4 15h16M5 16v5M19 16v5M9 14l7-9 3 2-7 7',observatory:'M4 12s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',market:'M4 9h16l-2-5H6zM6 9v11h12V9M10 20v-6h4v6',loom:'M5 5h9l6 6-9 9-6-6zM9 9h.1',assemblies:'M5 7l7-4 7 4v10l-7 4-7-4zM5 7l7 4 7-4M12 11v10',inbox:'M4 6h16v13H4zM4 13h5l2 3h2l2-3h5',profile:'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM5 20v-2a7 7 0 0 1 14 0v2',passport:'M6 4h12v16H6zM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM9 16h6',proposals:'M12 3a6 6 0 0 1 3 11v3H9v-3a6 6 0 0 1 3-11zM10 21h4',ledger:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',governance:'M12 4v14M5 7h14M5 7l-2 5h4L5 7zM19 7l-2 5h4l-2-5zM8 20h8'
});
const featureArt=(id,system)=>PICTURE[id]?'<img src="'+PICTURE[id]+'" alt="" width="64" height="64">':PICTOGRAM[id]?'<svg class="cw-nav-pictogram" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+PICTOGRAM[id]+'"/></svg>':'<img src="'+ART[system]+'" alt="" width="64" height="64">';
const SHORT_LABEL=Object.freeze({arcade:'Play','guild-tasks':'Tasks',quest:'Quest',library:'Saved',reader:'Read',chat:'Talk',settings:'Settings',survival:'Skills',collective:'Create',map:'Map',continue:'Learn',path:'Path',modules:'Lessons',practicum:'Try','mission-room':'Make','project-workbench':'Work',observatory:'Review',market:'Browse',loom:'Sell',assemblies:'Orders',inbox:'Wallet',profile:'You',passport:'You',proposals:'Ideas',ledger:'History',governance:'Agree'});
const soundIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
async function readAloud(text,{guide=currentSystem()}={}){
  const value=String(text||'').trim().slice(0,5000);if(!value)return false;
  try{
    if(EMBEDDED&&parent!==globalThis&&parent.location.origin===location.origin&&parent.CivweaveFamilyNavigationV178?.readAloud)return parent.CivweaveFamilyNavigationV178.readAloud(value,{guide});
    if(!globalThis.CivweaveGuideVoiceV1?.speak){
      if(!voicePromise)voicePromise=import('/app/guide-voice-runtime-v1.js?v=1.1.7-explicit-read-aloud').catch(error=>{voicePromise=null;throw error});
      await voicePromise;
    }
    const spoken=await globalThis.CivweaveGuideVoiceV1?.speak(value,{guide,explicit:true});
    if(!spoken)navFeedback('Voice unavailable.');
    return Boolean(spoken);
  }catch{navFeedback('Voice unavailable.');return false}
}

function itemFor(system){return SYSTEMS.find(item=>item.id===system)||null}
function quickFor(system){const actions=QUICK[system]||[];return [
  {id:'guild-tasks',label:'Guild tasks',hint:'Open the task board and check progress'},
  ...actions.filter(action=>action.id!=='settings'),
  {id:'map',label:'Guild map',hint:'Find Guilds on the map'},
  {id:'settings',label:'Settings',hint:'Connection, appearance and preferences'}
]}
function href(item){return ROUTES?.urlFor?.(item.id,{version:'1.0.172',source:currentSystem()||'navigation',...taskOptions(item.id)}).href||item.fallback}
function clearEmbedded(){
  document.getElementById(NAV_ID)?.remove();
  document.getElementById(MENU_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();
  document.documentElement.classList.remove('cw-themed-system-nav-active');
  delete document.documentElement.dataset.cwThemedCurrent;
  document.body?.style.removeProperty('padding-bottom');
}
// Destination activation belongs to shared navigation even when its chrome is
// hosted by the persistent parent. Async capabilities announce their own readiness.
installRequestedFeatureLifecycle();
globalThis.CivweaveFamilyNavigationV178=Object.freeze({version:VERSION,owner:true,domOwner:NAV_ID,menuOwner:MENU_ID,geometryOwner:'responsive-dock-v2',systems:SYSTEMS.map(item=>item.id),routeContract:'system-routes-v227',interaction:'tap-task-hold-shortcuts',holdMilliseconds:HOLD_MS,currentSystem,mount,ensureMounted,syncCurrentSelection,setExpression,quickActions:system=>quickFor(system).map(action=>({...action})),openQuickMenu,closeQuickMenu,openArcade,readAloud,setTaskContext,getTaskContext,clearTaskContext,taskOptions,shouldSuppressClick:()=>Date.now()<suppressClickUntil,activateFeature:launchFeature,applyRequestedFeature});
addEventListener('civweave:capacity-session-cleared',clearTaskContext);
if(EMBEDDED){document.readyState==='loading'?document.addEventListener('DOMContentLoaded',clearEmbedded,{once:true}):clearEmbedded();return}
function currentSystem(){
  const path=location.pathname,query=new URLSearchParams(location.search),found=ROUTES?.identify?.(path);
  if(found)return found;
  const explicit=query.get('system');if(SYSTEMS.some(x=>x.id===explicit))return explicit;
  const declared=String(document.documentElement?.dataset?.civweaveSystemRoute||document.documentElement?.dataset?.civweaveSystem||'').toLowerCase();if(SYSTEMS.some(x=>x.id===declared))return declared;
  if(document.documentElement.hasAttribute('data-living-school-cabinet')||path.includes('/cabinets/living-school/'))return'living-school';
  if(path.includes('fellowfare'))return'fellowfare';if(path.includes('anarchadia'))return'anarchadia';
  if(path.includes('realm-console-v140.html'))return explicit==='civweave'?'civweave':'cerbanimo';
  if(path.includes('working-campus-v156.html'))return'civweave';
  if(path.includes('fullscreen-family-v104.html'))return SYSTEMS.some(x=>x.id===explicit)?explicit:'civweave';
  return'';
}
function installStyle(){
  if(document.getElementById(STYLE_ID))return;
  const style=document.createElement('style');style.id=STYLE_ID;style.textContent=`
/* Both navigation and its utility row fit inside this one reserved dock. */
:root{--cw-themed-nav-height:154px;--cw-themed-nav-bottom-gap:0px}
html{scroll-padding-bottom:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom) + 16px)}
html.cw-themed-system-nav-active:not([data-persistent-system]) body{padding-bottom:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom) + 12px)!important}
html.cw-themed-system-nav-active nav.bottom,
html.cw-themed-system-nav-active .rc-bottom,
html.cw-themed-system-nav-active .ls-tray,
html.cw-themed-system-nav-active .bottom-nav{display:none!important}
html.cw-themed-system-nav-active body [data-open-unified-ai-settings]{display:none!important}
html.cw-themed-system-nav-active[data-cw-themed-current="civweave"] main.app>.campus,
html.cw-themed-system-nav-active[data-cw-themed-current="civweave"] details[data-cw-pd-id="civweave-campus"]{display:none!important}
html.cw-themed-system-nav-active[data-cw-themed-current="living-school"] .ls-app{grid-template-rows:54px minmax(0,1fr)!important}
html.cw-themed-system-nav-active[data-cw-themed-current="living-school"] .ls-moss,
html.cw-themed-system-nav-active[data-cw-themed-current="living-school"] .ls-compass{bottom:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom) + 10px)!important}
#${NAV_ID}{all:unset;box-sizing:border-box;position:fixed!important;z-index:2147483600!important;left:50%!important;right:auto!important;top:auto!important;bottom:0!important;transform:translateX(-50%)!important;width:min(900px,calc(100vw - 12px))!important;min-width:0!important;height:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom))!important;min-height:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom))!important;max-height:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom))!important;display:grid!important;grid-template-columns:repeat(var(--cw-task-columns,2),minmax(0,1fr))!important;grid-template-rows:minmax(0,1fr) 56px!important;gap:4px!important;align-items:stretch!important;padding:6px 6px calc(6px + env(safe-area-inset-bottom))!important;margin:0!important;border:1px solid #d6ab4f88!important;border-radius:14px 14px 0 0!important;background:linear-gradient(180deg,#17121df7,#0e0b13fa)!important;box-shadow:0 -4px 18px #0008!important;overflow:visible!important;contain:layout style!important;isolation:isolate!important;font:inherit!important;color:inherit!important;pointer-events:auto!important}
#${NAV_ID} .cw-nav-utilities{grid-column:1/-1;grid-row:2;min-width:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;align-items:stretch}
#${NAV_ID} .cw-nav-tools{grid-column:4;min-width:0;min-height:36px;padding:4px 6px;box-sizing:border-box;border:1px solid #d6ab4f66;border-radius:8px;background:#ffffff0a;color:#fff4d6;font:700 12px/1.1 system-ui;cursor:pointer;touch-action:manipulation;white-space:normal}
#${NAV_ID} .cw-themed-system-link{all:unset;box-sizing:border-box;position:relative!important;min-width:0!important;width:100%!important;height:100%!important;display:grid!important;place-items:center!important;border-right:1px solid #d6ab4f38!important;background:var(--system-panel)!important;box-shadow:inset 0 1px 0 #f6dda044,inset 0 -1px 0 #765018!important;text-decoration:none!important;cursor:pointer!important;touch-action:manipulation!important;-webkit-tap-highlight-color:transparent!important;overflow:hidden!important;opacity:1!important;filter:none!important;transition:opacity .16s ease,filter .16s ease,transform .16s ease,box-shadow .16s ease!important}
#${NAV_ID} .cw-themed-system-link{grid-row:1;border:1px solid #d6ab4f38!important;border-radius:9px!important}
#${NAV_ID} .cw-themed-system-link{touch-action:pan-x pinch-zoom!important;user-select:none;-webkit-user-drag:none}
#${NAV_ID} .cw-task-sequence{position:absolute;top:4px;left:6px;z-index:2;display:grid;place-items:center;min-width:19px;height:19px;padding:0 3px;border-radius:50%;background:#17122ae8;color:#fff4ce;font:800 11px/1 system-ui;pointer-events:none}
#${NAV_ID} .cw-nav-feedback{position:absolute;left:8px;right:8px;bottom:calc(100% + 8px);padding:10px 12px;border:1px solid #f1cf7a88;border-radius:12px;background:#17121ff5;color:#fff4ce;font:13px/1.4 system-ui;box-shadow:0 6px 22px #0008}
#${NAV_ID} .cw-nav-feedback[hidden]{display:none}
#${NAV_ID} .cw-themed-system-link::before{content:"";position:absolute;z-index:0;inset:0;border-radius:inherit;opacity:.72;pointer-events:none;background-image:linear-gradient(180deg,color-mix(in srgb,var(--system-shade) 26%,transparent),color-mix(in srgb,#08070d 46%,transparent)),var(--system-art);background-size:cover;background-position:center;background-repeat:no-repeat;filter:saturate(1.16);transition:opacity .18s ease}
#${NAV_ID} .cw-themed-system-link::after{content:"";position:absolute;z-index:0;inset:6px 5px;border-radius:11px;opacity:0;pointer-events:none;background:radial-gradient(ellipse at 28% 68%,color-mix(in srgb,var(--system-glow) 42%,transparent) 0 8%,transparent 48%),radial-gradient(ellipse at 72% 35%,color-mix(in srgb,var(--system-glow) 30%,transparent) 0 7%,transparent 45%),linear-gradient(180deg,color-mix(in srgb,var(--system-shade) 34%,transparent),transparent 76%);filter:blur(10px) saturate(1.16);transform:scale(.94);transition:opacity .28s ease,transform .34s ease}
#${NAV_ID} .cw-themed-system-link[data-sprite-ready="true"]::after{opacity:.74;transform:scale(1.03)}
#${NAV_ID} .cw-themed-system-link[data-sprite-ready="true"].is-current::after{opacity:.92}
#${NAV_ID} .cw-themed-system-link[data-sprite-ready="false"] .cw-themed-system-avatar{display:none!important}
#${NAV_ID} .cw-themed-system-link.is-current{z-index:2;opacity:1!important;filter:none!important;box-shadow:inset 0 0 0 2px var(--system-ring),0 0 9px color-mix(in srgb,var(--system-glow) 36%,transparent)!important}
#${NAV_ID} .cw-themed-system-link.is-current::before{opacity:.92}
#${NAV_ID} .cw-themed-system-link.is-menu-open{z-index:3;opacity:1!important;filter:none!important;box-shadow:inset 0 0 0 2px #fff2b5,0 -4px 15px color-mix(in srgb,var(--system-glow) 72%,transparent)!important}
#${NAV_ID} .cw-themed-system-link.is-onboarding-highlight{z-index:4;opacity:1!important;filter:none!important;animation:cw-nav-guide-pulse 1.05s ease-in-out infinite alternate}
#${NAV_ID} .cw-themed-system-link:focus-visible{outline:3px solid #fff8c7!important;outline-offset:-4px!important}
#${NAV_ID} .cw-themed-system-button{box-sizing:border-box;position:relative;z-index:1;width:100%;height:100%;display:flex;align-items:center;justify-content:center;gap:7px;padding:3px 7px;pointer-events:none}
#${NAV_ID} .cw-themed-system-avatar-wrap{position:relative;flex:0 0 auto;width:60px;height:60px;border-radius:12px;padding:2px;background:linear-gradient(180deg,var(--system-shell),#ffffff99);border:1px solid var(--system-ring);box-shadow:0 2px 8px #0006;overflow:hidden;transition:background .18s ease,box-shadow .18s ease,border-color .18s ease}
#${NAV_ID} .cw-themed-system-avatar-wrap::after{content:"";position:absolute;inset:2px;border-radius:18px;z-index:1;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 58%,color-mix(in srgb,var(--system-update) 94%,white 6%) 0 20%,color-mix(in srgb,var(--system-update) 78%,transparent) 45%,color-mix(in srgb,var(--system-update) 42%,transparent) 68%,transparent 86%);mix-blend-mode:screen;filter:saturate(1.35) brightness(1.15);transition:opacity .18s ease,filter .18s ease}
#${NAV_ID} .cw-themed-system-link[data-has-update="true"] .cw-themed-system-avatar-wrap{background:linear-gradient(180deg,color-mix(in srgb,var(--system-update) 58%,white 42%),color-mix(in srgb,var(--system-update) 36%,var(--system-shell) 64%));border-color:color-mix(in srgb,var(--system-update) 78%,white 22%);box-shadow:inset 0 0 18px color-mix(in srgb,var(--system-update) 58%,transparent),0 0 18px color-mix(in srgb,var(--system-update) 82%,transparent),0 2px 8px #0006}
#${NAV_ID} .cw-themed-system-link[data-has-update="true"] .cw-themed-system-avatar-wrap::after{opacity:.92}
#${NAV_ID} .cw-themed-system-link[data-has-update="true"].is-current .cw-themed-system-avatar-wrap::after{opacity:1}
#${NAV_ID} .cw-themed-system-fallback,#${NAV_ID} .cw-themed-system-avatar{position:absolute;inset:2px;display:block;width:calc(100% - 4px);height:calc(100% - 4px);border-radius:7px}
#${NAV_ID} .cw-themed-system-fallback{object-fit:cover;object-position:center;z-index:0}
#${NAV_ID} .cw-themed-system-avatar{z-index:2;background-image:var(--system-sheet);background-size:500% 400%;background-position:calc(var(--sprite-col)*25%) calc(var(--sprite-row)*33.333333%);background-repeat:no-repeat;filter:saturate(.98) brightness(1.02);transition:transform .18s ease,filter .18s ease}
#${NAV_ID} .cw-themed-system-link:hover .cw-themed-system-avatar,#${NAV_ID} .cw-themed-system-link.is-current .cw-themed-system-avatar{filter:saturate(1.06) brightness(1.05);transform:scale(1.04)}
#${NAV_ID} .cw-themed-system-monogram{display:none!important}
#${NAV_ID} .cw-themed-system-copy{display:none!important;gap:2px;min-width:0;text-align:left;color:#fff8e5;text-shadow:0 2px 5px #06040a,0 1px 2px #06040a;font:800 13px/1.1 system-ui,sans-serif}
#${NAV_ID} .cw-themed-system-copy b{font-size:10px;font-weight:600;opacity:.72}
#${NAV_ID} .cw-themed-system-copy small{font:inherit;white-space:normal;overflow-wrap:normal}
#${MENU_ID}{all:unset;box-sizing:border-box;position:fixed!important;z-index:2147483640!important;top:auto!important;right:auto!important;min-width:220px!important;width:min(282px,calc(100vw - 20px))!important;height:auto!important;min-height:0!important;max-height:min(60dvh,480px)!important;overflow:auto!important;padding:8px!important;border:1px solid #f1cf7a88!important;border-radius:14px!important;background:linear-gradient(160deg,#17121ff7,#090b12fa)!important;box-shadow:0 18px 55px #000c,0 0 24px color-mix(in srgb,var(--menu-glow,#fff) 22%,transparent)!important;color:#fff!important;font:13px/1.35 system-ui,sans-serif!important;overscroll-behavior:contain!important;pointer-events:auto!important;contain:layout style paint!important}
#${MENU_ID}[hidden]{display:none!important}#${MENU_ID} .cw-nav-menu-head{display:grid;grid-template-columns:38px minmax(0,1fr);align-items:center;gap:9px;padding:6px 7px 9px;border-bottom:1px solid #ffffff17}#${MENU_ID} .cw-nav-menu-head img{width:38px;height:38px;border:1px solid #f1cf7a88;border-radius:11px;object-fit:cover}#${MENU_ID} .cw-nav-menu-head b,#${MENU_ID} .cw-nav-menu-head small{display:block}#${MENU_ID} .cw-nav-menu-head small{margin-top:2px;color:#aebac9;font-size:10px}
#${MENU_ID} .cw-nav-menu-list{display:grid;gap:4px;padding-top:7px}#${MENU_ID} [role="menuitem"]{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:10px 11px;border:1px solid transparent;border-radius:10px;background:#ffffff08;color:#fff;text-align:left;cursor:pointer}#${MENU_ID} [role="menuitem"]:hover,#${MENU_ID} [role="menuitem"]:focus-visible{border-color:#f1cf7a77;background:#ffffff13;outline:0}#${MENU_ID} [role="menuitem"] span{min-width:0}#${MENU_ID} [role="menuitem"] b,#${MENU_ID} [role="menuitem"] small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${MENU_ID} [role="menuitem"] small{margin-top:2px;color:#9eacbe;font-size:10px}#${MENU_ID} [role="menuitem"] i{font-style:normal;color:#f2d57f;font-weight:900}
#${NAV_ID} .cw-nav-tools,#${NAV_ID} .cw-nav-direct{box-sizing:border-box;min-width:0;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:2px;border:1px solid #d6ab4f66;border-radius:10px;background:#ffffff0a;color:#fff4d6;font:700 10px/1.1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
#${NAV_ID} .cw-nav-tools img,#${NAV_ID} .cw-nav-direct img{display:block;object-fit:contain;width:38px;height:34px}#${NAV_ID} [data-cw-nav-direct="settings"]{grid-column:4;grid-row:1}#${NAV_ID} [data-cw-nav-direct="guild-tasks"]{grid-column:2;grid-row:1}#${NAV_ID} .cw-nav-tools{grid-column:4;grid-row:1}#${NAV_ID} .cw-nav-tools:focus-visible,#${NAV_ID} .cw-nav-direct:focus-visible{outline:3px solid #fff;outline-offset:1px}
#${MENU_ID} .cw-nav-menu-head{grid-template-columns:48px 1fr 44px}#${MENU_ID} .cw-nav-menu-head img{width:48px;height:48px;object-fit:contain;border:0}#${MENU_ID} .cw-nav-listen{width:44px;height:44px;display:grid;place-items:center;border:1px solid #ffffff40;border-radius:50%;background:#ffffff0b;color:#c9fff1;cursor:pointer}#${MENU_ID} .cw-nav-listen svg{width:25px;height:25px;fill:currentColor}
#${MENU_ID} .cw-nav-menu-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#${MENU_ID} [role="menuitem"]{display:flex;flex-direction:column;justify-content:center;gap:4px;min-height:96px;padding:8px;border:1px solid #ffffff20;text-align:center;font-weight:750}#${MENU_ID} [role="menuitem"] img{width:64px;height:64px;object-fit:contain}#${MENU_ID} .cw-nav-more{margin-top:9px}#${MENU_ID} .cw-nav-more summary{min-height:44px;display:list-item;padding:12px;box-sizing:border-box;cursor:pointer;color:#d1dbed}#${MENU_ID} .cw-nav-more:not([open])>.cw-nav-menu-list{display:none}
#cwp215-launcher,#cw-radio-suggestion-v233{bottom:calc(var(--cw-themed-nav-height) + env(safe-area-inset-bottom) + 10px)!important}
@keyframes cw-nav-guide-pulse{from{transform:translateY(-2px) scale(1)}to{transform:translateY(-5px) scale(1.03)}}
@media(max-width:680px){:root{--cw-themed-nav-height:162px}#${NAV_ID}{grid-template-rows:minmax(0,1fr) 60px!important;width:100vw!important;border-left:0!important;border-right:0!important;gap:4px!important;padding-left:max(4px,env(safe-area-inset-left))!important;padding-right:max(4px,env(safe-area-inset-right))!important}#${NAV_ID} .cw-themed-system-button{flex-direction:column;gap:3px;padding:3px 2px}#${NAV_ID} .cw-themed-system-avatar-wrap{width:52px;height:52px;border-radius:11px}#${NAV_ID} .cw-themed-system-copy{text-align:center;font-size:11px;line-height:1.05}#${NAV_ID} .cw-themed-system-copy b{display:none}#${NAV_ID} .cw-nav-tools{font-size:11px;min-height:44px}}
@media(max-width:430px){#${NAV_ID} .cw-themed-system-copy{font-size:10px}#${MENU_ID}{width:calc(100vw - 16px)!important;max-height:56dvh!important}}
@media(prefers-reduced-motion:reduce){#${NAV_ID} .cw-themed-system-link,#${NAV_ID} .cw-themed-system-link::after,#${NAV_ID} .cw-themed-system-avatar,#${NAV_ID} .cw-themed-system-avatar-wrap,#${NAV_ID} .cw-themed-system-avatar-wrap::after{transition:none!important}#${NAV_ID} .cw-themed-system-link.is-onboarding-highlight{animation:none}}
/* The atlas remains visually dominant, but the rail no longer takes a third of a phone viewport. */
:root{--cw-themed-nav-height:132px}
#${NAV_ID}{grid-template-rows:minmax(0,1fr) 44px!important;background:linear-gradient(180deg,#281a3cf7,#100d22fa)!important;border-color:#dca9f189!important;box-shadow:0 -4px 22px #090615ad,0 -1px 16px #ac73ec37!important}
#${NAV_ID} .cw-nav-utilities{grid-template-columns:repeat(4,minmax(0,1fr))}
#${NAV_ID} .cw-nav-tools,#${NAV_ID} .cw-nav-direct{flex-direction:row;gap:6px;min-height:44px;padding:2px 6px;font-size:11px;background:#18334a;border-color:#64cce673}
#${NAV_ID} [data-cw-nav-direct="map"]{grid-column:3;grid-row:1}
@media(max-width:680px){#${NAV_ID} .cw-nav-utilities .cw-nav-direct{flex-direction:column;gap:1px;padding:2px;font-size:10px}#${NAV_ID} .cw-nav-utilities .cw-nav-direct img{width:22px;height:22px}}

#${NAV_ID} .cw-nav-tools{grid-column:4}
#${NAV_ID} .cw-nav-tools img,#${NAV_ID} .cw-nav-direct img{width:28px;height:28px}
#${NAV_ID} .cw-themed-system-button{flex-direction:column;gap:1px;padding:2px}
#${NAV_ID} .cw-themed-system-avatar-wrap{width:42px;height:42px;border-radius:12px}
#${NAV_ID} .cw-themed-system-copy{display:block!important;padding:2px 7px;border-radius:999px;background:#08091eed;color:#fff5e2;text-align:center;font-size:11px;font-weight:870;text-shadow:none;white-space:nowrap}
#${NAV_ID} .cw-themed-system-copy b{display:none}
#${NAV_ID} .cw-themed-system-link.is-current .cw-themed-system-copy{background:#ffdc93;color:#23132c;box-shadow:0 0 10px #ffcb656e}
#${NAV_ID} .cw-themed-system-link.is-current::before{opacity:1}
#${MENU_ID} .cw-nav-pictogram{width:54px;height:54px;padding:7px;fill:none;stroke:#dcfaff;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 7px #73defc65)}
#${MENU_ID} [role="menuitem"]:focus-visible{outline:3px solid #fff6dd!important;outline-offset:-3px}
@media(max-width:680px){:root{--cw-themed-nav-height:114px}#${NAV_ID}{grid-template-rows:minmax(0,1fr) 44px!important}#${NAV_ID} .cw-themed-system-avatar-wrap{width:34px;height:34px;border-radius:9px}#${NAV_ID} .cw-themed-system-copy{padding:2px 5px;font-size:10px}}
@media(max-width:350px){#${NAV_ID} .cw-themed-system-avatar-wrap{width:30px;height:30px}#${NAV_ID} .cw-themed-system-copy{font-size:9px}}
@media(forced-colors:active){#${NAV_ID} .cw-themed-system-link.is-current{outline:2px solid Highlight!important;outline-offset:-3px}#${MENU_ID} .cw-nav-pictogram{stroke:ButtonText;filter:none}}
`;
  document.head.append(style);
}
function ensureStateMapper(){
  const api=globalThis.CivweaveSubsystemAvatarStateV347;if(api)return Promise.resolve(api);if(statePromise)return statePromise;
  statePromise=new Promise(resolve=>{const existing=Array.from(document.scripts||[]).find(node=>String(node.src||'').includes('/app/subsystem-avatar-state-v347.js'));if(existing){existing.addEventListener('load',()=>resolve(globalThis.CivweaveSubsystemAvatarStateV347||null),{once:true});existing.addEventListener('error',()=>resolve(null),{once:true});return}const script=document.createElement('script');script.src=STATE_MAPPER;script.async=false;script.dataset.cwSubsystemAvatarState='v347';script.onload=()=>resolve(globalThis.CivweaveSubsystemAvatarStateV347||null);script.onerror=()=>resolve(null);document.head?.append(script)});return statePromise;
}
function linkFor(system){return document.querySelector(`#${NAV_ID} .cw-themed-system-link[data-system="${system}"]`)}
function armSpriteFog(system){
  const link=linkFor(system),src=SHEETS[system];if(!link||!src)return false;
  const resolved=new URL(src,location.href).href,existing=spriteLoaders.get(system);
  if(existing?.src===resolved&&existing.complete&&existing.naturalWidth>0){link.dataset.spriteReady='true';return true}
  link.dataset.spriteReady='loading';
  const image=new Image();image.decoding='async';
  const ready=()=>{const live=linkFor(system);if(live)live.dataset.spriteReady='true'};
  const failed=()=>{const live=linkFor(system);if(live)live.dataset.spriteReady='false'};
  image.onload=ready;image.onerror=failed;image.src=src;spriteLoaders.set(system,image);
  if(image.complete)setTimeout(()=>image.naturalWidth>0?ready():failed(),0);
  return true;
}
function listFor(system){return globalThis.CivweaveAvatarExpressionDirectorV343?.expressions?.[system]||EX[system]||EX.civweave}
function setExpression(system,expression='neutral',source='default',reason=''){
  const link=linkFor(system);if(!link)return false;const list=listFor(system),name=list.includes(String(expression))?String(expression):'neutral',index=Math.max(0,list.indexOf(name));
  link.dataset.expression=name;link.dataset.expressionSource=source;link.style.setProperty('--sprite-col',String(index%5));link.style.setProperty('--sprite-row',String(Math.floor(index/5)));
  const item=itemFor(system),status=reason?`${name}: ${reason}`:name;link.title=`${item?.character||system} · ${item?.label||system} — ${status}. Tap to open; hold for task tools.`;link.setAttribute('aria-description',`${item?.label||system} status: ${status}. Tap to open. Press and hold for task tools.`);return true;
}
function subsystemActive(system){const row=explicitState.get(system);if(!row)return false;if(row.expiresAt&&Number(row.expiresAt)<=Date.now()){explicitState.delete(system);return false}return row.state!=='neutral'&&!row.cleared}
function applySubsystem(detail={}){const system=String(detail.system||'');if(!SYSTEMS.some(x=>x.id===system))return false;if(detail.cleared||detail.state==='neutral'){explicitState.delete(system);return setExpression(system,'neutral',String(detail.source||'subsystem-clear'),String(detail.reason||''))}explicitState.set(system,{...detail});return setExpression(system,String(detail.expression||'neutral'),String(detail.source||'subsystem'),String(detail.reason||''))}
function applyChat(detail={}){const system=String(detail.system||'');if(!system||subsystemActive(system))return false;return setExpression(system,String(detail.expression||'neutral'),String(detail.source||'chat'))}
function hydrate(){const rows=globalThis.CivweaveSubsystemAvatarStateV347?.all?.()||{};for(const row of Object.values(rows))applySubsystem(row)}
function syncCurrentSelection(current=currentSystem()){if(!SYSTEMS.some(item=>item.id===current))return false;document.documentElement.dataset.cwThemedCurrent=current;for(const item of SYSTEMS){const link=linkFor(item.id);if(!link)continue;const selected=item.id===current;link.classList.toggle('is-current',selected);if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}return true}
function syncUnread(){const chat=globalThis.CivweaveGuideChatSurfaceV350||globalThis.CivweavePersistentGuideChatV215;for(const item of SYSTEMS){const link=linkFor(item.id);if(!link)continue;let unread=false;try{unread=Boolean(chat?.hasUnread?.(item.id))}catch{}if(unread)link.dataset.hasUpdate='true';else delete link.dataset.hasUpdate;link.setAttribute('aria-label',`${item.character} · ${item.label}.${unread?' Updates available.':''} Step ${link.dataset.taskStep}. Tap to open ${SHORT_SYSTEM[item.id]}. Press and hold for task tools.`)}}
function syncOnboarding(){for(const item of SYSTEMS)linkFor(item.id)?.classList.toggle('is-onboarding-highlight',item.id===onboardingSystem)}
function ensureMenu(){
  if(menu?.isConnected)return menu;menu=document.getElementById(MENU_ID)||document.createElement('div');menu.id=MENU_ID;menu.hidden=true;menu.setAttribute('role','menu');menu.setAttribute('aria-label','Guide shortcuts');
  menu.addEventListener('click',event=>{if(event.target.closest('[data-cw-nav-listen]')){event.preventDefault();void readAloud('Choose a task tool. The task card opens your task board. The compass opens the Guild map. The guide opens a conversation. Settings opens your preferences.',{guide:menuSystem});return}const button=event.target.closest('[data-cw-nav-feature]');if(!button)return;event.preventDefault();const system=button.dataset.cwNavSystem,feature=button.dataset.cwNavFeature;closeQuickMenu({restoreFocus:false});launchFeature(system,feature)});
  menu.addEventListener('keydown',event=>{const items=[...menu.querySelectorAll('[role="menuitem"]')].filter(node=>!node.closest('details:not([open])'));if(!items.length)return;const index=Math.max(0,items.indexOf(document.activeElement));if(event.key==='Escape'){event.preventDefault();closeQuickMenu({restoreFocus:true});return}if(event.key==='ArrowDown'){event.preventDefault();items[(index+1)%items.length].focus();return}if(event.key==='ArrowUp'){event.preventDefault();items[(index-1+items.length)%items.length].focus();return}if(event.key==='Home'){event.preventDefault();items[0].focus();return}if(event.key==='End'){event.preventDefault();items.at(-1).focus()}});
  if(!menu.isConnected)document.body.append(menu);return menu;
}
function positionMenu(link){
  if(!menu||!link)return;const rect=link.getBoundingClientRect(),width=menu.getBoundingClientRect().width,left=Math.max(8,Math.min(innerWidth-width-8,rect.left+rect.width/2-width/2)),bottom=Math.max(8,Math.min(innerHeight-8,innerHeight-rect.top+8));menu.style.left=`${Math.round(left)}px`;menu.style.bottom=`${Math.round(bottom)}px`;
}
function openQuickMenu(system,{focus=true}={}){
  const item=itemFor(system),link=linkFor(system);if(!item||!link)return false;ensureMenu();closeQuickMenu({restoreFocus:false});menuSystem=system;menu.style.setProperty('--menu-glow',item.glow);menu.setAttribute('aria-label',`${item.character} shortcuts`);
  const actions=quickFor(system),primary=new Set(['guild-tasks','chat',actions.find(action=>!['guild-tasks','chat'].includes(action.id))?.id]);
  const picture=action=>`<button type="button" role="menuitem" data-cw-nav-system="${system}" data-cw-nav-feature="${action.id}" aria-label="${action.label}. ${action.hint}">${featureArt(action.id,system)}<span>${SHORT_LABEL[action.id]||action.label}</span></button>`;
  menu.innerHTML=`<div class="cw-nav-menu-head"><img src="${ART[system]}" alt=""><b>${item.character}</b><button type="button" class="cw-nav-listen" data-cw-nav-listen aria-label="Listen to what these pictures do">${soundIcon}</button></div><div class="cw-nav-menu-list">${actions.filter(action=>primary.has(action.id)).map(picture).join('')}</div><details class="cw-nav-more"><summary>More</summary><div class="cw-nav-menu-list">${actions.filter(action=>!primary.has(action.id)).map(picture).join('')}</div></details>`;
  menu.hidden=false;positionMenu(link);link.classList.add('is-menu-open');link.setAttribute('aria-expanded','true');if(focus)requestAnimationFrame(()=>menu.querySelector('[role="menuitem"]')?.focus({preventScroll:true}));try{dispatchEvent(new CustomEvent('civweave:navigation-quick-menu-opened',{detail:{system,version:VERSION}}))}catch{}return true;
}
function closeQuickMenu({restoreFocus=false}={}){if(!menu||menu.hidden)return false;const system=menuSystem,link=linkFor(system);menu.hidden=true;menuSystem='';link?.classList.remove('is-menu-open');link?.setAttribute('aria-expanded','false');if(restoreFocus)link?.focus({preventScroll:true});return true}
function cancelHold(){if(!hold)return;const previous=hold;hold=null;clearTimeout(previous.timer);try{previous.link.releasePointerCapture?.(previous.pointerId)}catch{}}
function startHold(event,link){
  if(event.button!=null&&event.button!==0||event.isPrimary===false)return;
  cancelHold();const system=String(link.dataset.system||''),startX=Number(event.clientX)||0,startY=Number(event.clientY)||0,pointerId=event.pointerId;
  hold={system,link,startX,startY,pointerId,opened:false,moved:false,dx:0,dy:0,timer:setTimeout(()=>{if(!hold||hold.system!==system||hold.moved)return;hold.opened=true;suppressClickUntil=Date.now()+700;openQuickMenu(system,{focus:false});try{navigator.vibrate?.(10)}catch{}},HOLD_MS)};
  try{link.setPointerCapture?.(pointerId)}catch{}
}
function moveHold(event){
  if(!hold||event.pointerId!==hold.pointerId)return;
  hold.dx=(Number(event.clientX)||0)-hold.startX;hold.dy=(Number(event.clientY)||0)-hold.startY;
  if(Math.hypot(hold.dx,hold.dy)<=MOVE_TOLERANCE)return;
  hold.moved=true;clearTimeout(hold.timer);suppressClickUntil=Date.now()+700;
}
function finishHold(event){
  if(!hold||event.pointerId!==hold.pointerId)return;
  const {opened,moved}=hold;
  cancelHold();if(opened||moved){suppressClickUntil=Date.now()+700;event.preventDefault();event.stopPropagation()}
}
function navFeedback(message=''){
  const nav=document.getElementById(NAV_ID);if(!nav)return;
  let status=nav.querySelector('.cw-nav-feedback');
  if(!status){status=document.createElement('div');status.className='cw-nav-feedback';status.setAttribute('role','status');status.setAttribute('aria-live','polite');nav.append(status)}
  status.textContent=message;status.hidden=!message;
}
function loadArcadeScript(path,ready){
  if(ready())return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const existing=[...document.scripts].find(node=>{try{return new URL(node.src,location.href).pathname===path.split('?')[0]}catch{return false}}),script=existing||document.createElement('script');
    let settled=false;
    const finish=error=>{if(settled)return;settled=true;clearTimeout(timer);script.removeEventListener('load',loaded);script.removeEventListener('error',failed);if(error){if(!existing)script.remove();reject(error)}else resolve()};
    const loaded=()=>finish(ready()?null:new Error('Arcade is unavailable. Try opening it again.'));
    const failed=()=>finish(new Error('Arcade could not load. Connect once to download it, then try again.'));
    const timer=setTimeout(failed,10000);
    script.addEventListener('load',loaded,{once:true});script.addEventListener('error',failed,{once:true});
    if(!existing){script.src=path;script.async=false;document.head.append(script)}
    else if(ready())finish();
  });
}
function ensureArcade(){
  if(globalThis.CivweaveArcadeV1?.open)return Promise.resolve(globalThis.CivweaveArcadeV1);
  if(arcadePromise)return arcadePromise;
  if(!document.querySelector('link[data-cw-arcade-style]')){const style=document.createElement('link');style.rel='stylesheet';style.href='/app/arcade-v1.css?v=1.0.2';style.dataset.cwArcadeStyle='true';document.head.append(style)}
  arcadePromise=loadArcadeScript('/app/civweave-ledger-contract-v1.js?v=1.0.1',()=>Boolean(globalThis.CivweaveLedgerContractV1))
    .then(()=>loadArcadeScript('/app/cw-reward-ledger-v2.js?v=2.2.0-atomic-burns',()=>Boolean(globalThis.CivweaveCanonicalRewardsV2?.burnBundle)))
    .then(()=>loadArcadeScript('/app/arcade-v1.js?v=1.0.2',()=>Boolean(globalThis.CivweaveArcadeV1?.open)))
    .then(()=>globalThis.CivweaveArcadeV1).finally(()=>{arcadePromise=null});
  return arcadePromise;
}
async function openArcade(system=currentSystem()){
  if(!itemFor(system))return false;
  closeQuickMenu({restoreFocus:false});const request=++arcadeRequest,link=linkFor(system);link?.setAttribute('aria-busy','true');navFeedback('Opening arcade…');
  try{const arcade=await ensureArcade();if(request!==arcadeRequest)return false;const opened=arcade.open(system,{returnFocus:link});navFeedback(opened?'':'Arcade could not open. Try again.');return Boolean(opened)}
  catch(error){if(request===arcadeRequest)navFeedback(String(error?.message||'Arcade could not open. Try again.'));return false}
  finally{link?.removeAttribute('aria-busy')}
}
function routeSystem(system,feature=''){const item=itemFor(system);if(!item)return false;ROUTES?.authorize?.();let url;try{url=ROUTES?.urlFor?.(system,{version:'1.0.172',source:currentSystem()||'navigation',...taskOptions(system)})||new URL(item.fallback,location.origin)}catch{url=new URL(item.fallback,location.origin)}if(feature)url.searchParams.set('feature',feature);location.assign(url.href);return true}
function reveal(target){if(!target)return false;let node=target;if(node.matches?.('details'))node.open=true;for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.matches?.('details'))parent.open=true;requestAnimationFrame(()=>{target.scrollIntoView?.({behavior:'smooth',block:'start'});const focusable=target.matches?.('button,a,input,select,textarea,summary,[tabindex]')?target:target.querySelector?.('button,a,input,select,textarea,summary,[tabindex]');focusable?.focus?.({preventScroll:true})});return true}
function openChat(system){const chat=globalThis.CivweaveGuideChatSurfaceV350||globalThis.CivweavePersistentGuideChatV215;try{return Boolean(chat?.open?.({guide:system,focus:true}))}catch{return false}}
function openSettings(){const settings=globalThis.CivweaveSettingsV320||globalThis.CivweaveSettingsGatewayV317;try{if(settings?.open){settings.open(linkFor('civweave')||document.activeElement);return true}}catch{}return false}
function livingTarget(feature){if(feature==='continue')return document.querySelector('.lsc218-lesson')||document.querySelector('.lsc218-module-rail')||document.querySelector('.lsc218-hero');if(feature==='path')return document.querySelector('details[data-cw-pd-id="living-path-setup"]')||[...document.querySelectorAll('.lsc218-panel')].find(panel=>/choose or define the path/i.test(panel.textContent||''));if(feature==='modules')return document.querySelector('.lsc218-module-rail')||document.querySelector('.lsc218-lesson');if(feature==='practicum')return document.querySelector('details[data-cw-pd-id="living-practicum"]')||[...document.querySelectorAll('.lsc218-panel')].find(panel=>/apply learning in the world/i.test(panel.textContent||''));return null}
function activateLocalFeature(system,feature){
  if(system!==currentSystem())return false;if(feature==='chat')return openChat(system);
  if(system==='civweave'){if(feature==='settings')return openSettings();const target=feature==='weave'||feature==='progress'?'quest':feature,campus=globalThis.CivweaveWorkingCampusV156;try{if(campus?.openView?.(target))return true}catch{}return false}
  if(system==='living-school')return reveal(livingTarget(feature));
  if(system==='cerbanimo'){const selector=`[data-dashboard-room="${feature}"],[data-room="${feature}"]`,control=document.querySelector(selector);if(control){control.click();return true}return false}
  if(system==='fellowfare'){const control=document.querySelector(`[data-ffc-command="${feature}"]`);if(control){control.click();return true}return false}
  if(system==='anarchadia'){if(feature==='passport'){document.querySelector('[data-screen-target="home"]')?.click();return reveal(document.querySelector('.ac-passport'))}if(feature==='governance'){const control=document.querySelector('[data-ag145-open]');if(control){control.click();return true}return false}const control=document.querySelector(`[data-screen-target="${feature}"]`);if(control){control.click();return true}return false}
  return false;
}
function launchFeature(system,feature){
  closeQuickMenu({restoreFocus:false});
  if(feature==='arcade'){void openArcade(system);return true}
  if(feature==='map'){const actions=globalThis.CivweavePersistentShellActionsV1;if(actions?.openMap)return actions.openMap();location.assign('/finder?view=map&source=picture-navigation');return true}
  if(['guild-launch','guild-manage','guild-tasks'].includes(feature)){const parent=ownedParentNavigation();if(parent?.activateFeature)return parent.activateFeature('civweave',feature)}
  if(feature==='guild-launch'){location.assign('/app/index.html?intent=launch#mobile-guild-create');return true}
  if(feature==='guild-manage'){
    const actions=globalThis.CivweavePersistentShellActionsV1,open=actions?.openGuilds||globalThis.CivweaveGuildSymbolV1?.openNearbyGuilds;
    if(!open){navFeedback('Guild controls are still loading. Try Guilds again.');return Promise.resolve(false)}
    return Promise.resolve().then(()=>open()).then(opened=>{if(!opened)navFeedback('Guild controls could not open. Try Guilds again.');else navFeedback();return Boolean(opened)}).catch(()=>{navFeedback('Guild controls could not open. Try Guilds again.');return false});
  }
  if(feature==='guild-tasks'){const options={...taskOptions('civweave'),nativePage:'guild-quests',feature:'guild-tasks',source:'guild-tasks-shortcut'},shell=globalThis.CivweavePersistentSystemShellV1;if(shell?.navigate)return shell.navigate('civweave',options);const url=new URL('/app/persistent-system-shell-v1.html?system=civweave&installed=1',location.origin);for(const [key,value]of Object.entries(options))url.searchParams.set(key,value);location.assign(url.href);return true}
  if(feature==='survival'){const actions=globalThis.CivweavePersistentShellActionsV1;if(actions?.openSurvival)return actions.openSurvival();location.assign('/app/survival/index.html');return true}
  if(feature==='collective'){const actions=globalThis.CivweavePersistentShellActionsV1;if(actions?.openStarling){void actions.openStarling().then(opened=>{if(!opened)navFeedback('Collective could not open. Try again from Tools.');else navFeedback()});return true}navFeedback('Collective is available from the shared app. Open a lane and try again.');return false}
  if(system==='civweave'&&feature==='reader'){location.assign('/app/persistent-system-shell-v1.html?system=civweave&nativePage=reader&installed=1');return true;}
  if(feature==='settings'&&openSettings())return true;if(system===currentSystem()&&activateLocalFeature(system,feature))return true;return routeSystem(system,feature)
}
function clearRequestedFeature(){const url=new URL(location.href);if(!url.searchParams.has('feature'))return;url.searchParams.delete('feature');history.replaceState(history.state,'',`${url.pathname}${url.search}${url.hash}`)}
function applyRequestedFeature(){const feature=String(new URLSearchParams(location.search).get('feature')||'').trim();if(!feature)return true;const system=currentSystem();if(!system)return false;const request=`${system}:${feature}`;if(EMBEDDED&&consumedFeature===request)return true;if(activateLocalFeature(system,feature)){if(EMBEDDED)consumedFeature=request;else clearRequestedFeature();return true}return false}
function installRequestedFeatureLifecycle(){
  for(const name of ['pageshow','popstate','civweave:working-campus-runtime-ready','civweave:living-school-workbench-ready','civweave:realm-console-ready','civweave:guide-chat-ready'])addEventListener(name,applyRequestedFeature);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',applyRequestedFeature,{once:true});else applyRequestedFeature();
}
function syncChrome(){syncCurrentSelection();syncUnread();syncOnboarding()}
function renderTaskLinks(nav,current){
  const context=getTaskContext(),items=visibleSystems(),signature=JSON.stringify(context||{systems:DEFAULT_SYSTEMS});
  nav.style.setProperty('--cw-task-columns',String(items.length));
  nav.dataset.taskKind=context?.kind||'tasks';nav.dataset.taskId=context?.id||'';
  if(nav.dataset.taskContextSignature===signature){for(const item of items){const link=linkFor(item.id);if(link)link.href=href(item)}return}
  const focused=menu?.contains(document.activeElement)?menuSystem:document.activeElement?.closest?.('#'+NAV_ID+' [data-system]')?.dataset.system;
  closeQuickMenu({restoreFocus:false});cancelHold();
  for(const link of nav.querySelectorAll(':scope > .cw-themed-system-link'))link.remove();
  const utilities=nav.querySelector('.cw-nav-utilities');
  items.forEach((item,index)=>{
    const selected=item.id===current,link=document.createElement('a');
    link.className='cw-themed-system-link'+(selected?' is-current':'');link.dataset.system=item.id;link.dataset.taskStep=String(index+1);link.href=href(item);link.target='_top';
    link.setAttribute('aria-label',`${item.character} · ${item.label}. Step ${index+1}. Tap to open ${SHORT_SYSTEM[item.id]}. Press and hold for task tools.`);
    link.setAttribute('aria-haspopup','menu');link.setAttribute('aria-keyshortcuts','ArrowUp ContextMenu Shift+Enter');link.setAttribute('aria-expanded','false');if(selected)link.setAttribute('aria-current','page');
    for(const [key,value]of Object.entries({glow:item.glow,update:item.update,shade:item.shade,label:item.labelColor,shell:item.shell,ring:item.ring,panel:item.panel,art:`url('${ART[item.id]}')`,sheet:`url('${SHEETS[item.id]}')`}))link.style.setProperty('--system-'+key,value);
    link.style.setProperty('--sprite-col','0');link.style.setProperty('--sprite-row','0');
    link.innerHTML=`<span class="cw-task-sequence" aria-hidden="true">${index+1}</span><span class="cw-themed-system-button"><span class="cw-themed-system-avatar-wrap"><img class="cw-themed-system-fallback" src="${FALLBACK[item.id]}" alt=""><span class="cw-themed-system-avatar" role="img" aria-label="${item.character}"></span></span><span class="cw-themed-system-monogram" aria-hidden="true">${item.monogram}</span><span class="cw-themed-system-copy" aria-hidden="true"><b>${item.character}</b><small>${SHORT_SYSTEM[item.id]}</small></span></span>`;
    nav.insertBefore(link,utilities);
  });
  nav.dataset.taskContextSignature=signature;
  if(focused)(linkFor(focused)||linkFor(items[0]?.id))?.focus({preventScroll:true});
}
function mount(){
  if(EMBEDDED){clearEmbedded();return false}
  const current=currentSystem();if(!current)return false;if(!document.body){document.addEventListener('DOMContentLoaded',mount,{once:true});return false}
  installStyle();document.documentElement.classList.add('cw-themed-system-nav-active');document.documentElement.dataset.cwThemedCurrent=current;document.documentElement.dataset.familyNavigationOwner='themed-system-nav-v178';
  let nav=document.getElementById(NAV_ID);
  if(!nav){
    ROUTES?.authorize?.();nav=document.createElement('nav');nav.id=NAV_ID;nav.dataset.shellRevision='v306-current-quest';nav.setAttribute('aria-label','Selected task tools in order');
    nav.addEventListener('pointerdown',event=>{const link=event.target.closest?.('a[data-system]');if(link)startHold(event,link)});nav.addEventListener('pointermove',moveHold);nav.addEventListener('pointerup',finishHold);nav.addEventListener('pointercancel',cancelHold);nav.addEventListener('lostpointercapture',cancelHold);nav.addEventListener('dragstart',event=>event.preventDefault());
    nav.addEventListener('contextmenu',event=>{const link=event.target.closest?.('a[data-system]');if(!link)return;event.preventDefault();cancelHold();suppressClickUntil=Date.now()+500;openQuickMenu(link.dataset.system,{focus:true})});
    nav.addEventListener('keydown',event=>{const link=event.target.closest?.('a[data-system]');if(!link)return;if(event.key==='ArrowUp'||event.key==='ContextMenu'||(event.key==='Enter'&&event.shiftKey)){event.preventDefault();openQuickMenu(link.dataset.system,{focus:true})}});
    nav.addEventListener('click',event=>{const link=event.target.closest?.('a[data-system]');if(!link)return;event.preventDefault();if(Date.now()<suppressClickUntil)return;closeQuickMenu({restoreFocus:false});const target=String(link.dataset.system||'');syncCurrentSelection(target);routeSystem(target)});document.body.append(nav);
  }
  nav.dataset.navigationRevision=VERSION;nav.dataset.geometryRevision='responsive-dock-v2';nav.dataset.spriteFogRevision='load-aware-v1';nav.dataset.artRevision='full-tile-portraits-all-breakpoints-v1';nav.dataset.updateSignalRevision='sprite-backlight-v1';
  let utilities=nav.querySelector('.cw-nav-utilities');
  if(!utilities){utilities=document.createElement('div');utilities.className='cw-nav-utilities';utilities.setAttribute('role','group');utilities.setAttribute('aria-label','Guild management');nav.append(utilities)}
  renderTaskLinks(nav,current);
  for(const [feature,label] of [['guild-tasks','Tasks'],['map','Map'],['settings','Settings']])if(!utilities.querySelector(`[data-cw-nav-direct="${feature}"]`)){
    const button=document.createElement('button');button.type='button';button.className='cw-nav-direct';button.dataset.cwNavDirect=feature;button.setAttribute('aria-label',feature==='settings'?'Settings: app and connection preferences':feature==='map'?'Map: find Guilds':'Tasks: open my Guild task board');button.innerHTML=`<img src="${PICTURE[feature]}" alt="" width="40" height="34"><span>${label}</span>`;button.addEventListener('click',()=>launchFeature(currentSystem(),feature));utilities.append(button);
  }
  ensureMenu();for(const item of visibleSystems())armSpriteFog(item.id);syncChrome();for(const item of visibleSystems())if(!linkFor(item.id)?.dataset.expression)setExpression(item.id,'neutral','boot');hydrate();void ensureStateMapper().then(hydrate);return true;
}
function ensureMounted(){if(EMBEDDED){clearEmbedded();return false}return mount()}

addEventListener('civweave:subsystem-avatar-state',event=>applySubsystem(event.detail||{}));
addEventListener('civweave:subsystem-avatar-state-ready',hydrate);
addEventListener('civweave:avatar-expression',event=>applyChat(event.detail||{}));
addEventListener('civweave:system-route-changed',()=>{arcadeRequest++;cancelHold();closeQuickMenu({restoreFocus:false});navFeedback();globalThis.CivweaveArcadeV1?.close?.();syncCurrentSelection()});
addEventListener('pagehide',()=>{arcadeRequest++;cancelHold();globalThis.CivweaveArcadeV1?.close?.()});
addEventListener('civweave:guide-chat-state',syncUnread);
addEventListener('civweave:realm-guide-thread-changed',syncUnread);
addEventListener('civweave:guide-chat-ready',syncUnread);
addEventListener('civweave:onboarding-step',event=>{onboardingSystem=String(event.detail?.system||'');syncOnboarding()});
for(const name of ['civweave:onboarding-completed','civweave:onboarding-skipped'])addEventListener(name,()=>{onboardingSystem='';syncOnboarding()});
addEventListener('storage',event=>{
  if(event.key==='civweave.host-node.selection.v1'){
    if(event.newValue===null&&getTaskContext()?.guild){clearTaskContext();return}
    getTaskContext();ensureMounted();return;
  }
  if(String(event.key||'').startsWith('civweave.guide-thread.'))syncUnread();
});
addEventListener('civweave:host-node-selected',event=>{if(event.detail?.deselected&&getTaskContext()?.guild){clearTaskContext();return}getTaskContext();ensureMounted()});
addEventListener('popstate',()=>syncCurrentSelection());addEventListener('hashchange',()=>syncCurrentSelection());
addEventListener('pageshow',()=>{ensureMounted();syncUnread()});addEventListener('focus',()=>{ensureMounted();syncUnread()});
addEventListener('resize',()=>{if(menu&&!menu.hidden&&menuSystem)positionMenu(linkFor(menuSystem))},{passive:true});
document.addEventListener('pointerdown',event=>{if(menu?.hidden)return;if(menu?.contains(event.target)||document.getElementById(NAV_ID)?.contains(event.target))return;closeQuickMenu({restoreFocus:false})},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensureMounted,{once:true});else ensureMounted();setTimeout(ensureMounted,120);setTimeout(ensureMounted,900);

})();
