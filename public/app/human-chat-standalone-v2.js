(()=>{
'use strict';

const VERSION='1.0.4-human-chat-standalone-v2-honest-delivery';
const BUBBLE_ID='cw-human-message-launcher-v1';
const SHELL_ID='cw-human-chat-standalone-v1';
const SURFACE_ID='cw-human-chat-standalone-surface-v2';
const STYLE_ID='cw-human-chat-standalone-v2-style';
const PARTY_KEY='civweave.shared-intention-parties.v1';
const GROUPS_KEY='civweave.human-groups.v1';
const UI_KEY='civweave.human-chat-standalone.v2';
const MAX_MESSAGE_CHARS=6000;

if(globalThis.CivweaveHumanChatStandaloneV2?.version===VERSION)return;

const clean=(value,max=4000)=>String(value??'').trim().slice(0,max);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const parse=(value,fallback)=>{try{return JSON.parse(value)??fallback}catch{return fallback}};
const now=()=>new Date().toISOString();
const time=value=>{const parsed=Date.parse(value||0);return Number.isFinite(parsed)?parsed:0};
let openState=false;
let selectedId='';
let contactsOpen=false;
let memberEditor=false;
let notice='';
let ask=null;
let renderedMarkup='';
let viewportBound=false;
let selectionEpoch=0;
let openEpoch=0;
const drafts=new Map();
const sending=new Set();
let renderToken=0;
let refreshTimer=0;

const icons={
  users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-4 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  person:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  shield:'M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z M9 12l2 2 4-4',
  bubble:'M21 11a8 8 0 0 1-8 8H8l-5 3 1-6a8 8 0 1 1 17-5Z M8 11h.01 M12 11h.01 M16 11h.01',
  close:'M6 6l12 12 M18 6 6 18', plus:'M12 5v14 M5 12h14',
  check:'m5 12 4 4L19 6', send:'m22 2-7 20-4-9-9-4 20-7Z M22 2 11 13',
  sparkle:'M12 2c0 7 3 10 10 10-7 0-10 3-10 10 0-7-3-10-10-10 7 0 10-3 10-10Z',
};
const icon=name=>`<svg class="cwh2-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]||icons.bubble}"/></svg>`;
const DEFAULT_GUIDE='cerbanimo';
const GUIDE_CAST=Object.freeze([
  ['civweave','Weaveling','weaveling'],['living-school','Moss','moss'],['cerbanimo','Kamiya','kamiya'],
  ['fellowfare','Rook','rook'],['anarchadia','Merlin','merlin']
].map(row=>Object.freeze(row)));
function guideDetails(system=DEFAULT_GUIDE){
  const [id,name,asset]=GUIDE_CAST.find(row=>row[0]===system)||GUIDE_CAST[2];
  const canonical=globalThis.CivweaveGuideChatSurfaceV350?.guideFor?.(id);
  const avatar=canonical?.avatar===`/app/assets/ai/chat/${asset}-face-v255.webp`?canonical.avatar:`/app/assets/ai/chat/${asset}-face-v255.webp`;
  return {id,name:canonical?.name===name?canonical.name:name,avatar};
}
const face=(system=DEFAULT_GUIDE)=>`<img class="cwh2-buddy" src="${esc(guideDetails(system).avatar)}" alt="" width="36" height="36">`;
// Only the Ask composer uses this address. Historical messages and the human composer are never inspected.
function addressedQuestion(question,selected=DEFAULT_GUIDE){
  const value=clean(question,2000);
  if(!value.startsWith('@'))return {system:selected,text:value,addressed:false};
  const hit=/^@([a-z]+)(?=$|[\s,:;!?]|\.(?![a-z0-9]))/i.exec(value);
  const guide=hit&&GUIDE_CAST.find(([,name])=>name.toLowerCase()===hit[1].toLowerCase());
  if(!guide)return {system:selected,text:value,addressed:false,error:'Choose one of the five guides, or remove the @ address.'};
  return {system:guide[0],text:value.slice(hit[0].length).replace(/^[\s,:;.!?]+/,''),addressed:true};
}
function syncCast(field){
  const a=resolveAsk(),tray=field.closest('.cwh2-ask');if(!a||!tray)return;
  const recipient=guideDetails(addressedQuestion(field.value,a.guide).system);
  if(a.reply&&a.reply.system!==recipient.id){a.reply=null;tray.querySelector('.cwh2-ai-reply')?.remove()}
  tray.querySelectorAll('[data-cwh2-pick-guide]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cwh2PickGuide===recipient.id)));
  const label=tray.querySelector('[data-cwh2-to-guide]');if(label)label.textContent=`To @${recipient.name}`;
}
function castMarkup(system){
  return `<div class="cwh2-cast" role="group" aria-label="Choose a Guild AI guide">${GUIDE_CAST.map(([id],i)=>{
    const {name}=guideDetails(id);
    return `<button type="button" data-cwh2-pick-guide="${id}" aria-pressed="${id===system}" aria-label="@${esc(name)}" aria-keyshortcuts="${i+1}">${face(id)}<span>${esc(name)}</span></button>`;
  }).join('')}</div>`;
}
async function chooseGuide(system){
  const a=resolveAsk();if(!a||!GUIDE_CAST.some(([id])=>id===system))return;
  const address=addressedQuestion(a.question,a.guide);
  a.controller?.abort();a.controller=null;a.guide=system;a.reply=null;a.error='';
  if(address.addressed)a.question=address.text;
  await render(a.id,true);
  if(resolveAsk()===a)document.querySelector(`#${SURFACE_ID} [data-cwh2-pick-guide="${system}"]`)?.focus({preventScroll:true});
}
function castKeys(event){
  const button=event.target?.closest?.('[data-cwh2-pick-guide]');if(!button||event.ctrlKey||event.metaKey||event.altKey)return;
  const index=GUIDE_CAST.findIndex(([id])=>id===button.dataset.cwh2PickGuide);
  if(index<0)return;
  const count=GUIDE_CAST.length, key=event.key;
  const next=/^[1-5]$/.test(key)?Number(key)-1:key==='Home'?0:key==='End'?count-1:
    ['ArrowLeft','ArrowUp'].includes(key)?(index+count-1)%count:['ArrowRight','ArrowDown'].includes(key)?(index+1)%count:-1;
  if(next<0)return;
  event.preventDefault();void chooseGuide(GUIDE_CAST[next][0]);
}
const account=()=>clean(document.documentElement.dataset.passportAccountId||document.body?.dataset.passportAccountId||'passport:local',180);
function activeGuild(){
  try{
    const host=globalThis.CivweaveHostNodeSessionV1, origin=host?.selectedOrigin?.(), status=host?.publicStatus?.();
    const selected=host?.selectionKey?parse(localStorage.getItem(host.selectionKey),{}):{}, nodeId=clean(selected.nodeId,180);
    const rows=(status?.sessions||[]).filter(item=>item?.active&&item.origin===origin&&item.nodeId&&item.userId&&(!nodeId||item.nodeId===nodeId));
    const row=rows.length===1?rows[0]:null;
    return origin&&row&&row.authMode!=='legacy-guildkeeper'?{origin,nodeId:String(row.nodeId),userId:String(row.userId)}:null;
  }catch{return null}
}
const scope=(id,guild=activeGuild())=>JSON.stringify([account(),id,String(id||'').startsWith('guild:')&&guild&&id===`guild:${guild.nodeId}`?[guild.origin,guild.userId]:null]);
const allowedGuild=(id,guild=activeGuild())=>Boolean(guild&&id===`guild:${guild.nodeId}`);
function resolveAsk(){return ask&&openState&&selectedId===ask.id&&allowedGuild(ask.id)&&scope(ask.id)===ask.key?ask:null}
function stopAsk(){ask?.controller?.abort();ask=null}
function rememberField(event){
  const field=event.target;if(!(field instanceof HTMLTextAreaElement))return;
  const key=field.form?.dataset.cwh2DraftKey;
  if(key&&key===scope(selectedId)&&!sending.has(key)){
    if(field.value)drafts.set(key,field.value.slice(0,MAX_MESSAGE_CHARS));else drafts.delete(key);
  }
  if(field.matches('[data-cwh2-question]')&&resolveAsk()&&!ask.controller){ask.question=field.value.slice(0,2000);syncCast(field)}
}
function network(){return globalThis.CivweaveHumanChatNetworkV1||null}
function uiState(){try{return parse(localStorage.getItem(UI_KEY),{})}catch{return{}}}
function saveUi(){try{localStorage.setItem(UI_KEY,JSON.stringify({selectedId,contactsOpen,memberEditor,updatedAt:now()}))}catch{}}
function restoreUi(){const state=uiState();selectedId=clean(state.selectedId,180);contactsOpen=Boolean(state.contactsOpen);memberEditor=Boolean(state.memberEditor)}
function partyStore(){try{const value=parse(localStorage.getItem(PARTY_KEY),{});return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}}
function groupsStore(){try{const value=parse(localStorage.getItem(GROUPS_KEY),{});return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}}
function writeGroups(value){try{localStorage.setItem(GROUPS_KEY,JSON.stringify(value))}catch{}return value}
function ensureGuildThread(){
  const guild=activeGuild(),nodeId=clean(guild?.nodeId||document.documentElement.dataset.civweaveNodeId,140);if(!nodeId)return null;
  const id=`guild:${nodeId}`,store=groupsStore();if(!store.groups||typeof store.groups!=='object')store.groups={};const existing=store.groups[id]||{};
  store.schema=store.schema||'civweave.human-groups.store.v1';store.groups[id]={schema:'civweave.human-chat.group.v1',id,kind:'guild',title:clean(existing.title,120)||'Guild chat',members:Array.isArray(existing.members)?existing.members:[],managed:true,source:'current-guild',guild:{nodeId,host:clean(guild?.origin||document.documentElement.dataset.civweaveGuildOrigin,260)},createdAt:existing.createdAt||now(),updatedAt:now()};store.updatedAt=now();writeGroups(store);return store.groups[id]
}

function installStyle(){if(document.getElementById(STYLE_ID))return;const style=document.createElement('style');style.id=STYLE_ID;style.textContent=`
#${SHELL_ID}{position:fixed!important;z-index:2147483646!important;right:max(12px,env(safe-area-inset-right))!important;bottom:calc(var(--cw-themed-nav-height,64px) + env(safe-area-inset-bottom) + 12px)!important;width:min(580px,calc(100vw - 24px))!important;height:min(78dvh,780px)!important;min-width:0!important;min-height:0!important;display:grid!important;grid-template-rows:minmax(0,1fr)!important;overflow:hidden!important;border:1px solid #7bd9c777!important;border-radius:20px!important;background:#0a1018!important;color:#f5fbff!important;box-shadow:0 24px 80px #000c,0 0 24px #5dd7bf22!important;isolation:isolate!important;contain:layout paint style!important;color-scheme:dark!important}
#${SHELL_ID}[hidden]{display:none!important}
#${SHELL_ID}>:not(#${SURFACE_ID}){display:none!important}
#${SURFACE_ID}{display:grid;grid-template-rows:max-content max-content minmax(0,1fr) max-content;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:linear-gradient(180deg,#101a25 0%,#080c12 100%);font:14px/1.4 Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#${SURFACE_ID} *{box-sizing:border-box}
#${SURFACE_ID} button,#${SURFACE_ID} input,#${SURFACE_ID} textarea{font:inherit}
#${SURFACE_ID} button{min-height:44px;min-width:44px;border:1px solid #ffffff36;border-radius:13px;background:#172439;color:#edf7f6;padding:7px 10px;touch-action:manipulation}
#${SURFACE_ID} button:focus-visible,#${SURFACE_ID} button:hover{border-color:#7bd9c7;outline:2px solid #a6fff0;outline-offset:-2px}
#${SURFACE_ID} .cwh2-toolbar{display:grid;grid-template-columns:44px minmax(0,1fr) 44px 44px;gap:7px;align-items:center;padding:10px;border-bottom:1px solid #ffffff24;background:linear-gradient(125deg,#19263c,#281d39);grid-template-areas:'avatar title contacts close'}
#${SURFACE_ID} .cwh2-title{min-width:0;grid-area:title}.cwh2-title strong{display:block;font-size:16px;line-height:1.2;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cwh2-title small{display:block;margin-top:4px;color:#bacadb;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${SURFACE_ID} .cwh2-tabs{display:flex;gap:6px;align-items:center;min-width:0;overflow-x:auto;overflow-y:hidden;padding:7px 9px;border-bottom:1px solid #ffffff14;background:#0004;scrollbar-width:thin}
#${SURFACE_ID} .cwh2-tabs button{flex:0 0 auto;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:999px;min-height:44px;padding:5px 11px;display:inline-flex;align-items:center;gap:6px}
#${SURFACE_ID} .cwh2-tabs button[aria-pressed="true"]{border-color:#7bd9c7;background:#7bd9c71c;color:#fff;box-shadow:0 0 12px #5dd7bf22}
#${SURFACE_ID} .cwh2-main{position:relative;min-height:0;overflow:hidden}
#${SURFACE_ID} .cwh2-transcript{height:100%;overflow:auto;overscroll-behavior:contain;padding:11px;display:flex;flex-direction:column;gap:8px;-webkit-overflow-scrolling:touch}
#${SURFACE_ID} .cwh2-empty{margin:auto;max-width:32rem;padding:24px;text-align:center;color:#c1d0de;font-size:13px}
#${SURFACE_ID} .cwh2-message{max-width:min(84%,42rem);padding:9px 11px;border:1px solid #ffffff18;border-radius:14px;background:#ffffff09;color:#f0f5f7;white-space:pre-wrap;overflow-wrap:anywhere}
#${SURFACE_ID} .cwh2-message[data-direction="out"]{align-self:flex-end;border-color:#7bd9c744;background:#7bd9c714}
#${SURFACE_ID} .cwh2-message header{margin-bottom:4px;color:#baeff0;font-size:11px;font-weight:800}
#${SURFACE_ID} .cwh2-compose{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:9px;border-top:1px solid #ffffff24;background:#101b2a}
#${SURFACE_ID} .cwh2-compose textarea{min-height:46px;max-height:92px;resize:none;font-size:16px;border:1px solid #ffffff24;border-radius:12px;background:#05090e;color:#f5fbff;padding:10px 11px;outline:none}
#${SURFACE_ID} .cwh2-compose textarea:focus{border-color:#7bd9c7}
#${SURFACE_ID} .cwh2-drawer{position:absolute;inset:0;z-index:4;display:grid;grid-template-rows:max-content minmax(0,1fr);background:#081018f8;backdrop-filter:blur(8px)}
#${SURFACE_ID} .cwh2-drawer[hidden]{display:none!important}
#${SURFACE_ID} .cwh2-drawer-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:9px;border-bottom:1px solid #ffffff18}
#${SURFACE_ID} .cwh2-contact-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:6px;padding:8px;border-bottom:1px solid #ffffff12}
#${SURFACE_ID} .cwh2-contact-tools input,#${SURFACE_ID} .cwh2-group-tools input{min-height:44px;border:1px solid #ffffff36;border-radius:9px;background:#ffffff08;color:#eef7f7;padding:7px 8px}
#${SURFACE_ID} .cwh2-group-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:8px;border-bottom:1px solid #ffffff12}
#${SURFACE_ID} .cwh2-contact-list{overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
#${SURFACE_ID} .cwh2-contact{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;align-items:center;padding:8px;border:1px solid #ffffff14;border-radius:11px;background:#ffffff06}
#${SURFACE_ID} .cwh2-contact small{display:block;color:#8da2aa;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${SURFACE_ID} .cwh2-icon{width:21px;height:21px;flex:none;vertical-align:middle}
#${SURFACE_ID} .cwh2-glyph{display:inline-grid;place-items:center;width:44px;height:44px;padding:0}
#${SURFACE_ID} .cwh2-avatar{grid-area:avatar;display:grid;place-items:center;width:44px;height:44px;border-radius:16px;background:#9057c448;color:#f0d4ff;border:1px solid #c49bf180}
#${SURFACE_ID} [data-cwh2-contacts]{grid-area:contacts}
#${SURFACE_ID} [data-cwh2-close]{grid-area:close}
#${SURFACE_ID} .cwh2-empty-art{display:grid;place-items:center;width:66px;height:66px;margin:0 auto 12px;border-radius:23px;background:#875cbd38;color:#ecd8ff;border:1px solid #c49bf180}
#${SURFACE_ID} .cwh2-empty-art svg{width:32px;height:32px}
#${SURFACE_ID} .cwh2-empty strong{display:block;color:#fff;font-size:18px;margin-bottom:3px}
#${SURFACE_ID} .cwh2-ask-launch{position:sticky;top:0;z-index:1;align-self:flex-start;align-items:center;gap:7px;display:inline-flex;background:#2d2147;color:#f6e6ff;border-color:#aa87e9;margin-bottom:4px;white-space:nowrap}
#${SURFACE_ID} .cwh2-buddy{flex:none;width:30px;height:30px;object-fit:cover;border-radius:10px;background:#52416b}
#${SURFACE_ID} .cwh2-status{grid-column:1/-1;margin:0;color:#cfdbeb;font-size:12px}
#${SURFACE_ID} .cwh2-delivery{display:block;margin-top:4px;color:#d4c5e8;font-size:.74rem}
#${SURFACE_ID} .cwh2-status:empty{display:none}
#${SURFACE_ID} [data-cwh2-send]{background:#c3f6df;color:#122d2b;border-color:#d0fff0}
#${SURFACE_ID} button:disabled{opacity:.55}
#${SURFACE_ID} .cwh2-ask{position:absolute;inset:0;z-index:5;overflow:auto;overscroll-behavior:contain;padding:10px;background:#11192b;color:#f7f3ff}
#${SURFACE_ID} .cwh2-ask>header{display:grid;grid-template-columns:36px minmax(0,1fr) 44px;align-items:center;gap:8px}
#${SURFACE_ID} .cwh2-ask-form{display:grid;gap:7px;margin:8px 0}
#${SURFACE_ID} .cwh2-cast{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:7px}
#${SURFACE_ID} .cwh2-cast button{position:relative;display:grid;justify-items:center;align-content:center;gap:3px;min-width:0;min-height:58px;padding:4px 1px;border-radius:11px;overflow:hidden;background:#20263d;font-size:clamp(9px,2.7vw,12px);line-height:1.2}
#${SURFACE_ID} .cwh2-cast button span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${SURFACE_ID} .cwh2-cast button[aria-pressed="true"]{border-color:#f1cdff;background:#382854;box-shadow:inset 0 0 0 1px #f1cdff}
#${SURFACE_ID} .cwh2-cast button[aria-pressed="true"]::after{content:"✓";position:absolute;top:2px;right:2px;display:grid;place-items:center;width:14px;height:14px;border-radius:50%;background:#f1cdff;color:#301a43;font:900 10px/1 system-ui}
#${SURFACE_ID} [data-cwh2-to-guide]{color:#f1cdff}
#${SURFACE_ID} .cwh2-ask-form p{margin:0;color:#e1cdec}
#${SURFACE_ID} .cwh2-ask-form textarea{min-height:56px;max-height:90px;resize:none;padding:8px;border:1px solid #b39ad7;border-radius:11px;color:#fff;background:#211c35;font-size:16px}
#${SURFACE_ID} .cwh2-ask-form button{justify-self:start;background:#e9ccff;color:#301a43}
#${SURFACE_ID} .cwh2-ai-reply{border:1px solid #b39ad7;border-radius:14px;padding:9px;background:#291e41}
#${SURFACE_ID} .cwh2-ai-reply p{overflow-wrap:anywhere;white-space:pre-wrap}
#${SURFACE_ID} .cwh2-chat-copy summary{display:flex;align-items:center;gap:7px;min-height:44px;cursor:pointer}
#${SURFACE_ID} .cwh2-chat-copy summary small{color:#bdd2e8}
#${SURFACE_ID} .cwh2-chat-copy summary::after{content:"▸";margin-inline-start:auto}
#${SURFACE_ID} .cwh2-chat-copy[open] summary::after{content:"▾"}
#${SURFACE_ID} .cwh2-chat-copy[open] summary{border-bottom:1px solid #ffffff35}
#${SURFACE_ID} .cwh2-chat-copy ol{display:grid;gap:6px;padding-inline-start:20px}
#${SURFACE_ID} .cwh2-chat-copy li span{display:block;overflow-wrap:anywhere;white-space:pre-wrap}
@media(max-width:720px){
#${SHELL_ID}{left:var(--cwh2-v-left,0px)!important;right:auto!important;top:var(--cwh2-v-top,0px)!important;bottom:auto!important;width:var(--cwh2-v-width,100vw)!important;height:var(--cwh2-v-height,100dvh)!important;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)!important;box-sizing:border-box!important;border-radius:0!important;border:0!important}
#${SURFACE_ID} .cwh2-toolbar{gap:6px;padding:7px}
#${SURFACE_ID} .cwh2-contact-tools{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
#${SURFACE_ID} .cwh2-contact-tools button{grid-column:1/-1}
#${SURFACE_ID} .cwh2-message{max-width:92%}
}

`;document.head?.append(style)}
function ensureShell(){installStyle();let shell=document.getElementById(SHELL_ID);if(!shell){shell=document.createElement('section');shell.id=SHELL_ID;document.body?.append(shell)}shell.setAttribute('aria-label','Human chats');shell.dataset.chatKind='human';shell.dataset.presentation='standalone-v2';let surface=document.getElementById(SURFACE_ID);if(!surface){surface=document.createElement('section');surface.id=SURFACE_ID;surface.addEventListener('click',onSurfaceClick);surface.addEventListener('submit',onSurfaceSubmit);surface.addEventListener('input',rememberField);surface.addEventListener('keydown',castKeys);shell.append(surface)}else if(surface.parentElement!==shell)shell.append(surface);return{shell,surface}}
function hideLegacyNetwork(){try{network()?.hide?.()}catch{}const legacy=document.getElementById('cw-human-chat-network-v1');if(legacy)legacy.hidden=true;document.getElementById('cw-persistent-guide-chat-v215')?.classList.remove('cwhuman-mode')}
function close(){openEpoch++;selectionEpoch++;stopAsk();openState=false;contactsOpen=false;memberEditor=false;renderedMarkup='';saveUi();const shell=document.getElementById(SHELL_ID);if(shell)shell.hidden=true;return true}

function partyMessages(descriptor){const party=partyStore()[descriptor?.planId||descriptor?.id?.replace(/^party:/,'')],localId=party?.localParticipantId||'';return(Array.isArray(party?.messages)?party.messages:[]).filter(row=>row?.kind==='human').map(row=>({id:row.id,threadId:descriptor.id,sender:row.role?`@${row.role}`:'Party member',text:clean(row.text,MAX_MESSAGE_CHARS),at:row.at,direction:row.participantId===localId?'out':'in'}))}
function messagesFor(descriptor,messages){if(!descriptor)return[];if(descriptor.kind==='party')return partyMessages(descriptor);return messages.filter(row=>row.threadId===descriptor.id)}
function label(row){if(!row)return'Chat';if(row.kind==='guild')return row.title||'Guild chat';if(row.kind==='party')return row.title||'Party chat';return row.title||row.alias||(row.username?`@${row.username}`:'Chat')}
function resolvePreferredThread(rows,preferred=''){
  if(preferred){const exact=rows.find(row=>row.id===preferred||row.id===`party:${preferred}`);if(exact)return exact.id;const direct=rows.find(row=>row.username===preferred||row.title===`@${preferred}`);if(direct)return direct.id}
  if(selectedId&&rows.some(row=>row.id===selectedId))return selectedId;
  return rows[0]?.id||''
}
async function latestBubblePreference(){const button=document.getElementById(BUBBLE_ID),networkThread=clean(button?.dataset?.humanChatThread,180);if(networkThread)return networkThread;try{const snap=await globalThis.CivweaveHumanMessageBubbleV1?.snapshot?.(),item=snap?.latest;if(item?.source==='party')return`party:${item.threadId}`;if(item?.source==='pm')return clean(item.threadId,80)}catch{}return''}
async function data(){const api=network();if(!api)return{api:null,threads:[],messages:[],contacts:[]};ensureGuildThread();const [threads,messages]=await Promise.all([api.threads?.()||[],api.messages?.()||[]]);const contacts=api.contacts?.()||[];return{api,threads:Array.isArray(threads)?threads:[],messages:Array.isArray(messages)?messages:[],contacts:Array.isArray(contacts)?contacts:[]}}
const mark=row=>row?.kind==='guild'?'shield':row?.kind==='direct'?'person':row?'users':'bubble';
const audience=row=>row?.kind==='direct'&&row.username?`@${row.username}`:row?.kind==='guild'?'People in this Guild chat':row?.kind==='party'?'People in this Party chat':row?'People in this group chat':'Choose a chat';
const tool=(attribute,name,glyph)=>`<button class="cwh2-glyph" type="button" ${attribute} aria-label="${esc(name)}" title="${esc(name)}">${icon(glyph)}</button>`;
function empty(title,hint,glyph='bubble'){return `<div class="cwh2-empty"><span class="cwh2-empty-art">${icon(glyph)}</span><strong>${esc(title)}</strong>${esc(hint)}</div>`}
function sharedChatMarkup(descriptor,row){
  if(typeof row.text!=='string'||!row.text.startsWith('CW_GUIDE_CHAT_COPY_V1:'))return esc(row.text);
  const senderMatches=row.direction==='out'||row.raw?.from===descriptor.username;
  const copy=descriptor.kind==='direct'&&senderMatches?globalThis.CivweaveGuideChatSurfaceV350?.readChatCopy?.(row.text):null;
  if(!copy)return 'Chat copy unavailable in this conversation.';
  const name=guideDetails(copy.guide).name;
  return `<details class="cwh2-chat-copy"><summary>${face(copy.guide)} <strong>${esc(name)} chat copy</strong><small>${copy.turns.length} messages</small></summary><p>Selected messages only. Future turns are private.</p><ol>${copy.turns.map(turn=>`<li><strong>${turn.role==='user'?'Original participant':'Original helper'}</strong><span>${esc(turn.text)}</span></li>`).join('')}</ol>${row.direction==='in'?`<button type="button" data-cwh2-continue-copy="${esc(row.id)}">${icon('sparkle')} Start my own chat</button>`:''}</details>`;
}
function transcriptMarkup(descriptor,messages){
  const rows=messagesFor(descriptor,messages);
  if(!descriptor)return empty('Say hello','Open Contacts to find someone.');
  const launcher=descriptor.kind==='guild'&&allowedGuild(descriptor.id)?`<button class="cwh2-ask-launch" type="button" data-cwh2-ask aria-label="Ask Guild AI">${face()} <span>Ask Guild AI</span></button>`:'';
  if(!rows.length)return launcher+empty(label(descriptor),descriptor.kind==='guild'?'Say hello to the people in this chat.':'Start with a hello.',mark(descriptor));
  return launcher+rows.map(row=>`<article class="cwh2-message" data-direction="${row.direction==='out'?'out':'in'}"><header>${icon(row.direction==='out'?'person':mark(descriptor))} ${esc(row.direction==='out'?'You':row.sender||'Member')} · ${esc(new Date(row.at||Date.now()).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</header>${sharedChatMarkup(descriptor,row)}${row.direction==='out'&&row.raw?.pendingOnline===true?'<small class="cwh2-delivery">◷ Relay pending</small>':''}</article>`).join('');
}
function drawerMarkup(descriptor,contacts){
  const group=memberEditor&&descriptor&&['group','guild'].includes(descriptor.kind),members=new Set(descriptor?.members||groupsStore().groups?.[descriptor?.id]?.members||[]);
  return `<section class="cwh2-drawer" data-cwh2-drawer ${contactsOpen?'':'hidden'}><div><div class="cwh2-drawer-head"><strong>${icon('users')} ${group?'Choose chat recipients':'Contacts & groups'}</strong>${tool('data-cwh2-done','Close contacts','close')}</div>${group?'':`${descriptor&&['group','guild'].includes(descriptor.kind)?`<button type="button" data-cwh2-manage>${icon('users')} Chat recipients</button>`:''}<form class="cwh2-contact-tools" data-cwh2-add-contact><input name="username" aria-label="Civweave username" placeholder="Username" maxlength="32" required><input name="alias" aria-label="Display name (optional)" placeholder="Display name" maxlength="80"><button>${icon('plus')} Add contact</button></form><form class="cwh2-group-tools" data-cwh2-create-group><input name="title" aria-label="New group name" placeholder="Group name" maxlength="120" required><button>${icon('plus')} New group</button></form>`}</div><div class="cwh2-contact-list">${contacts.length?contacts.map(contact=>`<div class="cwh2-contact"><div><strong>${icon('person')} ${esc(contact.alias||`@${contact.username}`)}</strong><small>@${esc(contact.username)}</small></div>${group?`<button type="button" data-cwh2-toggle-member="${esc(contact.username)}">${icon(members.has(contact.username)?'check':'plus')} ${members.has(contact.username)?'Remove':'Add'}</button>`:`<button type="button" data-cwh2-message="${esc(contact.username)}">${icon('bubble')} Chat</button>`}${tool(`data-cwh2-remove="${esc(contact.username)}"`,`Remove @${contact.username}`,'close')}</div>`).join(''):empty('No contacts','Add a Civweave username.','users')}</div></section>`;
}
function askMarkup(){
  const a=resolveAsk();if(!a)return'';
  const recipient=guideDetails(addressedQuestion(a.question,a.guide).system);
  return `<section class="cwh2-ask" aria-label="Ask Guild AI"><header>${icon('sparkle')}<strong>Guild AI · private reply</strong>${tool('data-cwh2-close-ask','Close Guild AI','close')}</header>${castMarkup(recipient.id)}<form class="cwh2-ask-form" data-cwh2-ask-form><strong data-cwh2-to-guide>To @${esc(recipient.name)}</strong><p id="cwh2-ai-consent">Only this question goes to this Guild’s AI. It may use compute credits.</p><textarea data-cwh2-question rows="2" maxlength="2000" aria-label="Question for Guild AI" aria-describedby="cwh2-ai-consent" placeholder="Ask a question or type @Guide" required ${a.controller?'disabled':''}>${esc(a.question)}</textarea><button type="submit" ${a.controller?'disabled':''}>${icon('sparkle')} ${a.controller?'Thinking…':'Ask this Guild AI'}</button></form>${a.error?`<p role="status">${esc(a.error)}</p>`:''}${a.reply?`<div class="cwh2-ai-reply"><strong>${face(a.reply.system)} ${esc(a.reply.guide)} · AI reply · not posted</strong><p>${esc(a.reply.text)}</p><button type="button" data-cwh2-use-reply>${icon('bubble')} Use AI reply as draft</button></div>`:''}</section>`;
}
function renderViewport(){
  const shell=document.getElementById(SHELL_ID),vp=globalThis.visualViewport;if(!shell||!vp)return;
  for(const [key,value] of Object.entries({left:vp.offsetLeft,top:vp.offsetTop,width:vp.width,height:vp.height}))
    shell.style.setProperty(`--cwh2-v-${key}`,`${Math.max(0,Math.round(value||0))}px`);
}
async function render(preferred='',exact=false,prepared=null){
  const token=++renderToken;
  let state;try{state=prepared||await data()}catch{return false}
  const {api,threads,messages,contacts}=state;
  if(token!==renderToken||!openState)return false;
  const {shell,surface}=ensureShell(),chosen=exact?(threads.some(row=>row.id===preferred)?preferred:''):resolvePreferredThread(threads,preferred);
  if(chosen!==selectedId){selectionEpoch++;stopAsk()}
  selectedId=chosen;saveUi();
  if(ask&&!resolveAsk())stopAsk();
  const descriptor=threads.find(row=>row.id===selectedId)||null,key=scope(selectedId),busy=sending.has(key);
  const markup=`<header class="cwh2-toolbar"><span class="cwh2-avatar">${icon(mark(descriptor))}</span><div class="cwh2-title"><strong>${esc(descriptor?label(descriptor):'People')}</strong><small>${esc(audience(descriptor))}</small></div>${tool('data-cwh2-contacts','Contacts and groups','users')}${tool('data-cwh2-close','Close human chats','close')}</header><nav class="cwh2-tabs" aria-label="Human conversations">${threads.map(row=>`<button type="button" data-cwh2-tab="${esc(row.id)}" aria-pressed="${row.id===selectedId}">${icon(mark(row))}<span>${esc(label(row))}</span></button>`).join('')}</nav><div class="cwh2-main"><div class="cwh2-transcript" data-cwh2-transcript aria-label="Messages">${transcriptMarkup(descriptor,messages)}</div>${drawerMarkup(descriptor,contacts)}${askMarkup()}</div><form class="cwh2-compose" data-cwh2-compose data-cwh2-thread="${esc(selectedId)}" data-cwh2-draft-key="${esc(key)}"><p class="cwh2-status" role="status" aria-atomic="true">${esc(notice)}</p><textarea name="message" rows="1" maxlength="${MAX_MESSAGE_CHARS}" aria-label="Message to ${esc(audience(descriptor))}" placeholder="${descriptor?'Write a message':'Choose a chat'}" ${descriptor&&!busy?'':'disabled'}></textarea><button class="cwh2-glyph" type="submit" data-cwh2-send aria-label="Send to ${esc(audience(descriptor))}" title="Send" ${descriptor&&!busy?'':'disabled'}>${icon('send')}</button></form>`;
  if(renderedMarkup!==markup||!surface.querySelector('[data-cwh2-compose]')){
    const focus=document.activeElement,previous=surface.querySelector('[data-cwh2-transcript]'),oldKey=surface.querySelector('[data-cwh2-compose]')?.dataset.cwh2DraftKey;
    const oldTop=previous?.scrollTop||0,atBottom=!previous||previous.scrollHeight-previous.clientHeight-oldTop<32;
    const requested=oldKey===key&&focus instanceof HTMLTextAreaElement&&surface.contains(focus)?{ask:focus.matches('[data-cwh2-question]'),start:focus.selectionStart,end:focus.selectionEnd}:null;
    surface.innerHTML=markup;renderedMarkup=markup;
    const input=surface.querySelector('[data-cwh2-compose] textarea');input.value=drafts.get(key)||'';
    if(requested){const next=requested.ask?surface.querySelector('[data-cwh2-question]'):input;if(next&&!next.disabled){next.focus({preventScroll:true});next.setSelectionRange(requested.start,requested.end)}}
    const transcript=surface.querySelector('[data-cwh2-transcript]');if(transcript)transcript.scrollTop=atBottom||oldKey!==key?transcript.scrollHeight:oldTop;
  }else{
    const input=surface.querySelector('[data-cwh2-compose] textarea'),value=drafts.get(key)||'';
    if(input.value!==value)input.value=value;
  }
  shell.hidden=false;renderViewport();return{api,threads,messages,contacts,descriptor};
}
function openingMarkup(label='Opening chats…'){return `<header class="cwh2-toolbar"><span class="cwh2-avatar">${icon('users')}</span><strong class="cwh2-title">${esc(label)}</strong>${tool('data-cwh2-close','Close human chats','close')}</header>`}
async function open(preferred=''){
  const epoch=++openEpoch;selectionEpoch++;stopAsk();hideLegacyNetwork();restoreUi();openState=true;notice='';
  const {shell,surface}=ensureShell();shell.hidden=false;surface.innerHTML=openingMarkup();renderViewport();
  const target=preferred||await latestBubblePreference();if(epoch!==openEpoch||!openState)return false;
  return render(target);
}
async function waitForNetwork(timeout=3000){if(network())return network();return new Promise(resolve=>{const started=Date.now(),tick=()=>{if(network()){resolve(network());return}if(Date.now()-started>=timeout){resolve(null);return}setTimeout(tick,30)};tick()})}
async function openWhenReady(preferred=''){
  const epoch=++openEpoch,api=await waitForNetwork();if(epoch!==openEpoch)return false;
  if(!api){openState=true;const {shell,surface}=ensureShell();shell.hidden=false;surface.innerHTML=openingMarkup('Chats are still loading');renderViewport();return false}
  return open(preferred);
}
async function openDraft(threadId,text,stillCurrent=()=>true){
  const id=clean(threadId,180),value=clean(text,MAX_MESSAGE_CHARS);if(!id||typeof stillCurrent!=='function')return false;
  const key=scope(id),epoch=++openEpoch,revision=selectionEpoch;
  if(!await waitForNetwork()||epoch!==openEpoch||revision!==selectionEpoch||key!==scope(id))return false;
  let state;try{state=await data()}catch{return false}
  if(epoch!==openEpoch||revision!==selectionEpoch||key!==scope(id)||!stillCurrent())return false;
  const destination=state.threads.find(row=>row.id===id);
  if(!destination||!(destination.kind==='guild'&&allowedGuild(id)||destination.kind==='direct'&&state.contacts.some(contact=>contact.username&&contact.username===destination.username)))return false;
  if(sending.has(key)||value&&clean(drafts.get(key),MAX_MESSAGE_CHARS))return false;
  hideLegacyNetwork();stopAsk();selectionEpoch++;openState=true;selectedId=id;contactsOpen=false;memberEditor=false;
  if(value)drafts.set(key,value);notice=value?`Draft for ${destination.kind==='direct'?audience(destination):label(destination)}. Nothing sent.`:'';
  // Open only the resolved, current destination. A refresh must not retarget its draft.
  const result=await render(id,true,state);
  return Boolean(result?.descriptor?.id===id&&key===scope(id)&&epoch===openEpoch);
}
async function askGuild(form){
  const a=resolveAsk(),service=globalThis.CivweaveGuideChatSurfaceV350;
  if(!a||a.controller)return;
  const address=addressedQuestion(form.querySelector('textarea')?.value,a.guide);
  if(address.error||!address.text){a.error=address.error||'Add a question after your guide’s name.';await render(a.id,true);return}
  const {system,text:question}=address;
  a.guide=system;
  if(typeof service?.answerGuild!=='function'){a.error='Guild AI is not ready. Try again in a moment.';await render(selectedId);return}
  const guild=activeGuild();
  if(!guild||scope(a.id,guild)!==a.key)return;
  const controller=new AbortController();a.controller=controller;a.error='';a.reply=null;void render(a.id);
  try{
    const result=await service.answerGuild(question,{nodeId:guild.nodeId,signal:controller.signal,guide:system});
    if(resolveAsk()!==a||a.controller!==controller||controller.signal.aborted)return;
    const response=clean(result?.text,MAX_MESSAGE_CHARS-30);
    if(!response)throw new Error('Guild AI returned no reply.');
    a.reply={text:response,system,guide:guideDetails(system).name};
  }catch(error){if(resolveAsk()===a&&!controller.signal.aborted)a.error=clean(error?.message||'Guild AI could not answer.',200)}
  finally{if(resolveAsk()===a&&a.controller===controller&&!controller.signal.aborted){a.controller=null;await render(a.id)}}
}
async function onSurfaceSubmit(event){
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  if(form.matches('[data-cwh2-ask-form]')){event.preventDefault();await askGuild(form);return}
  if(form.matches('[data-cwh2-add-contact]')){
    event.preventDefault();const dataForm=new FormData(form);notice='Checking contact…';await render();
    try{await network()?.addContact?.(dataForm.get('username'),dataForm.get('alias'));notice='Contact saved.'}catch(error){notice=clean(error?.message||'Contact could not be added.',180)}
    await render();return
  }
  if(form.matches('[data-cwh2-create-group]')){
    event.preventDefault();const formData=new FormData(form);
    try{const group=network()?.createGroup?.(formData.get('title'),[]);selectedId=group?.id||selectedId;selectionEpoch++;contactsOpen=false;memberEditor=false;notice='Group created.'}catch(error){notice=clean(error?.message||'Group could not be created.',180)}
    await render(selectedId);return
  }
  if(!form.matches('[data-cwh2-compose]'))return;
  event.preventDefault();
  const id=form.dataset.cwh2Thread,key=form.dataset.cwh2DraftKey,text=clean(form.querySelector('textarea')?.value,MAX_MESSAGE_CHARS),revision=selectionEpoch;
  if(!text||id!==selectedId||key!==scope(id)||sending.has(key))return;
  sending.add(key);notice='Sending…';void render(id,true);
  try{
    const state=await data(),descriptor=state.threads.find(row=>row.id===id);
    if(!openState||id!==selectedId||key!==scope(id)||revision!==selectionEpoch||!descriptor)throw new Error('Chat changed. Your draft was kept.');
    if(typeof state.api?.send!=='function')throw new Error('Messaging is not available yet.');
    const result=await state.api.send?.(descriptor,text);
    if(!result?.sent)throw new Error('Could not send. Your draft was kept.');
    drafts.delete(key);
    if(id===selectedId&&key===scope(id)){
      const routed=(result.meshed||0)+(result.relayed||0)>0;
      notice=result.failed?`${result.sent} accepted. ${result.failed} not reached.`:
        descriptor.kind==='party'?'Posted to Party chat.':routed?'Sent · delivery not confirmed.':'Queued on this device.';
    }
  }catch(error){if(id===selectedId&&key===scope(id))notice=clean(error?.message||'Could not send. Your draft was kept.',180)}
  finally{sending.delete(key);if(openState)await render(selectedId)}
}
async function onSurfaceClick(event){
  const target=event.target instanceof Element?event.target:null;if(!target)return;
  if(target.closest('[data-cwh2-close]')){close();return}
  const copyButton=target.closest('[data-cwh2-continue-copy]');
  if(copyButton){
    const id=selectedId,revision=selectionEpoch,key=scope(id);
    const sameRoom=()=>openState&&selectedId===id&&selectionEpoch===revision&&scope(id)===key;
    copyButton.disabled=true;
    try{
      const state=await data(),descriptor=state.threads.find(row=>row.id===id&&row.kind==='direct');
      const row=descriptor&&state.messages.find(message=>message.id===copyButton.dataset.cwh2ContinueCopy&&message.threadId===id&&message.direction==='in'&&message.raw?.from===descriptor.username);
      if(!sameRoom()||!row)return;
      const ready=await globalThis.CivweaveGuideChatSurfaceV350?.continueChatCopy?.(row.text,sameRoom);
      if(ready&&sameRoom())close();
      else if(sameRoom()){notice='Could not open a new AI chat. Finish your current AI draft or free a saved chat slot.';await render(id,true)}
    }catch{if(sameRoom()){notice='The chat copy could not be opened. Try again.';await render(id,true)}}
    finally{copyButton.disabled=false}
    return;
  }
  const tab=target.closest('[data-cwh2-tab]');
  if(tab){selectionEpoch++;notice='';stopAsk();selectedId=clean(tab.getAttribute('data-cwh2-tab'),180);contactsOpen=false;memberEditor=false;saveUi();await render(selectedId,true);return}
  if(target.closest('[data-cwh2-ask]')){
    if(!allowedGuild(selectedId))return;
    contactsOpen=false;memberEditor=false;stopAsk();ask={id:selectedId,key:scope(selectedId),guide:DEFAULT_GUIDE,question:'',reply:null,error:'',controller:null};await render(selectedId,true);return
  }
  const guideButton=target.closest('[data-cwh2-pick-guide]');if(guideButton){await chooseGuide(guideButton.dataset.cwh2PickGuide);return}
  if(target.closest('[data-cwh2-close-ask]')){stopAsk();await render(selectedId,true);document.querySelector(`#${SURFACE_ID} [data-cwh2-ask]`)?.focus();return}
  if(target.closest('[data-cwh2-use-reply]')){
    const a=resolveAsk();if(!a?.reply)return;
    if(drafts.get(a.key)?.trim()){a.error='Keep or clear your current draft before using this reply.';await render(a.id,true);return}
    drafts.set(a.key,`[${a.reply.guide} · Guild AI] ${a.reply.text}`);notice='AI reply in your draft. Nothing sent.';stopAsk();await render(selectedId,true);return
  }
  if(target.closest('[data-cwh2-contacts]')){stopAsk();contactsOpen=!contactsOpen;memberEditor=false;saveUi();await render(selectedId);return}
  if(target.closest('[data-cwh2-manage]')){contactsOpen=true;memberEditor=true;saveUi();await render(selectedId);return}
  if(target.closest('[data-cwh2-done]')){contactsOpen=false;memberEditor=false;saveUi();await render(selectedId);return}
  const message=target.closest('[data-cwh2-message]');
  if(message){
    const username=clean(message.getAttribute('data-cwh2-message'),32),revision=selectionEpoch,state=await data();
    if(revision!==selectionEpoch||!openState)return;
    const descriptor=state.threads.find(row=>row.kind==='direct'&&row.username===username);
    if(descriptor){selectionEpoch++;selectedId=descriptor.id;contactsOpen=false;notice='';saveUi();await render(selectedId,true)}
    else{notice='A direct chat needs a messaging username.';await render(selectedId)}
    return
  }
  const remove=target.closest('[data-cwh2-remove]');
  if(remove){try{network()?.removeContact?.(remove.getAttribute('data-cwh2-remove'))}catch{}await render(selectedId);return}
  const toggle=target.closest('[data-cwh2-toggle-member]');
  if(toggle){
    const username=toggle.getAttribute('data-cwh2-toggle-member'),id=selectedId,revision=selectionEpoch,state=await data(),descriptor=state.threads.find(row=>row.id===id);
    if(!openState||revision!==selectionEpoch||!descriptor||!['group','guild'].includes(descriptor.kind))return;
    const members=new Set(descriptor.members||groupsStore().groups?.[id]?.members||[]);
    try{if(members.has(username))network()?.removeMember?.(id,username);else network()?.addMember?.(id,username)}catch{}
    await render(selectedId)
  }
}

function bind(){if(document.documentElement.dataset.civweaveHumanStandaloneV2Bound==='true')return;document.documentElement.dataset.civweaveHumanStandaloneV2Bound='true';window.addEventListener('click',event=>{const target=event.target instanceof Element?event.target.closest(`#${BUBBLE_ID}`):null;if(!target)return;event.preventDefault();event.stopImmediatePropagation();void openWhenReady(clean(target.dataset.humanChatThread,180))},true);addEventListener('keydown',event=>{if(openState&&event.key==='Escape'){event.preventDefault();if(resolveAsk()){stopAsk();void render(selectedId,true)}else close()}});['civweave:private-message','civweave:party-thread-changed','civweave:intentions-changed','civweave:host-node-selected','civweave:host-node-logged-in','civweave:host-node-left','civweave:capacity-session-ready','civweave:capacity-session-cleared','civweave:human-chat-guild-context','online'].forEach(name=>addEventListener(name,()=>{if(ask&&!resolveAsk())stopAsk();if(openState)queueMicrotask(()=>void render(selectedId))}));if(!viewportBound){viewportBound=true;globalThis.visualViewport?.addEventListener('resize',renderViewport,{passive:true});globalThis.visualViewport?.addEventListener('scroll',renderViewport,{passive:true})}refreshTimer=setInterval(()=>{if(openState)void render(selectedId)},9000);addEventListener('pagehide',()=>clearInterval(refreshTimer),{once:true})}
function start(){restoreUi();bind();document.documentElement.dataset.civweaveHumanChatPresentation='standalone-v2';globalThis.CivweaveHumanChatStandaloneV2=Object.freeze({version:VERSION,open:openWhenReady,openDraft,close,render,state:()=>Object.freeze({open:openState,selectedId,presentation:'standalone-v2',sharesGuideSurface:false}),presentation:'standalone-v2',sharesGuideSurface:false,usesNetworkShow:false});try{dispatchEvent(new CustomEvent('civweave:human-chat-standalone-ready',{detail:{version:VERSION,presentation:'standalone-v2',sharesGuideSurface:false}}))}catch{}}

if(document.readyState==='loading')addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
