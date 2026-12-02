(()=>{
'use strict';

const VERSION='guild-symbol-v1.10-council-tools';
const SRC='/app/assets/guild-symbol.png';
const MAP_SRC='/app/assets/map-symbol-v1.png';
const CHAT_SRC='/app/assets/chat-symbol-v1.png';
const GUILD_FINDER_SCRIPT='/app/host-node-installer-lobby-v1.js?v=unified-guild-access-v1';
const STYLE_ID='cw-guild-symbol-v1-style';
const GUILD_OVERLAY_ID='cw-nearby-guilds-overlay-v1';
const GUILD_CARD_ID='cw-nearby-guilds-card-v1';
const GUILD_MOUNT_ID='cw-nearby-guilds-mount-v1';
let guildFinderPromise=null;
const guildTools=Object.freeze({
  council:['/app/guild-democratic-governance-v1.js?v=1.4.0-scoped-council','CivweaveGuildGovernanceV1'],
  verify:['/app/guild-node-community-check-v1.js?v=1.0.0','CivweaveGuildNodeCommunityCheckV1'],
  manage:['/app/guild-owner-management-v1.js?v=picture-guildkeeper-control-v1','CivweaveGuildOwnerManagementV1']
});
const loadingTools=new Map();
function hasLocalGuild(){try{return Boolean(localStorage.getItem('civweave.mobile-guild.v1'))}catch{return false}}
function loadGuildTool(kind){
  const [source,owner]=guildTools[kind];
  if(globalThis[owner]?.open)return Promise.resolve(globalThis[owner]);
  if(loadingTools.has(kind))return loadingTools.get(kind);
  const loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timeout=setTimeout(()=>finish(false),6500);
    function finish(loaded){
      clearTimeout(timeout);script.onload=script.onerror=null;
      if(loaded&&globalThis[owner]?.open)resolve(globalThis[owner]);
      else{script.remove();reject(new Error('Guild tool did not load. Try again.'));}
    }
    script.src=source;script.onload=()=>finish(true);script.onerror=()=>finish(false);
    document.head.append(script);
  }).finally(()=>loadingTools.delete(kind));
  loadingTools.set(kind,loading);return loading;
}

let discoveryExpanded=true;
let guildPanelBusy=false;
let activeGuildStatus=null;
let lastGuildNotice='';
let councilUnreadCount=0;
const drawerIcon=(path)=>'<svg class="cw-guild-drawer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+path+'"/></svg>';
const DRAWER_ART=Object.freeze({
  crest:drawerIcon('M12 2l8 4v5c0 5-3 9-8 11-5-2-8-6-8-11V6z M9 12l2 2 4-5'),
  map:drawerIcon('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M15 9l-2 4-4 2 2-4z'),
  door:drawerIcon('M4 22h16M7 22V3h10v19m-7-9h.01M14 13h7m-3-3 3 3-3 3'),
  quest:drawerIcon('M12 2v20M2 12h20m-17-7 14 14M5 19 19 5'),
  talk:drawerIcon('M3 4h18v13H8l-5 4z M7 9h10m-10 4h7'),
  people:drawerIcon('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M18 3a4 4 0 0 1 0 8m4 10v-2a4 4 0 0 0-3-4'),
  link:drawerIcon('M9 15l6-6m-8 9-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0'),
  tools:drawerIcon('M14 7l3 3 4-4a6 6 0 0 1-7 8l-7 7a3 3 0 1 1-4-4l7-7a6 6 0 0 1 8-7z')
});


function installStyle(doc=document){
  if(!doc?.documentElement||doc.getElementById(STYLE_ID))return;
  const style=doc.createElement('style');
  style.id=STYLE_ID;
  style.textContent=`
#${GUILD_OVERLAY_ID}[hidden]{display:none!important}
#${GUILD_OVERLAY_ID}{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:start center;padding:max(18px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:#020611b8;backdrop-filter:blur(8px);overflow:auto}
#${GUILD_OVERLAY_ID} .cw-nearby-guilds-shell{position:relative;width:min(920px,100%);margin:auto 0;max-height:calc(100dvh - 36px);overflow:auto}
#${GUILD_CARD_ID}{position:relative;isolation:isolate;width:100%;border:1px solid #8af5d25c;border-radius:24px;background:linear-gradient(160deg,#071827f8,#10142af8);box-shadow:0 28px 80px #000d;overflow:hidden}
#${GUILD_CARD_ID} .cw-nearby-guilds-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 18px 12px;border-bottom:1px solid #8af5d22f;background:#081b27e8;color:#effffb}
#${GUILD_CARD_ID} .cw-nearby-guilds-card-head strong{display:block;font:850 16px/1.15 system-ui,sans-serif}
#${GUILD_CARD_ID} .cw-nearby-guilds-card-head small{display:block;margin-top:4px;color:#b7d8d1;font:500 12px/1.3 system-ui,sans-serif}
#${GUILD_OVERLAY_ID} .cw-guild-manage{min-height:44px;padding:7px 12px;border-radius:11px;border:1px solid #87e4c3;background:#16473e;color:#f1fff9;font-weight:800;cursor:pointer}\n#${GUILD_OVERLAY_ID} .cw-nearby-guilds-close{flex:0 0 42px;width:42px;height:42px;border:1px solid #ffffff38;border-radius:999px;background:#07131fee;color:#fff;font:800 24px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 22px #0008}

#${GUILD_OVERLAY_ID} .cw-nearby-guilds-card-head>div{flex:1;min-width:0}
#${GUILD_OVERLAY_ID} [hidden]{display:none!important}
#${GUILD_OVERLAY_ID} .cw-guild-selected{padding:16px 18px;background:linear-gradient(145deg,#0d2a2b,#0c1b30);border-bottom:1px solid #6de0ba35}
#${GUILD_OVERLAY_ID} .cw-guild-selected-head{display:flex;align-items:start;gap:12px;justify-content:space-between;flex-wrap:wrap}
#${GUILD_OVERLAY_ID} .cw-guild-selected h2{margin:3px 0 5px;font:800 clamp(1.05rem,3vw,1.45rem)/1.2 system-ui;color:#f1fffa;overflow-wrap:anywhere}
#${GUILD_OVERLAY_ID} .cw-guild-subtitle{margin:0;color:#b8d6d3;font:.8rem/1.5 system-ui;overflow-wrap:anywhere}
#${GUILD_OVERLAY_ID} .cw-guild-kicker{font:900 .65rem system-ui;letter-spacing:.15em;color:#93e8be;text-transform:uppercase}
#${GUILD_OVERLAY_ID} .cw-guild-statline{display:flex;gap:12px;flex-wrap:wrap;color:#d0e9e1;font:.77rem system-ui;margin-top:11px}
#${GUILD_OVERLAY_ID} .cw-guild-statline b{color:#f0fffb;font-variant-numeric:tabular-nums}
#${GUILD_OVERLAY_ID} .cw-guild-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}
#${GUILD_OVERLAY_ID} .cw-guild-actions button,#${GUILD_OVERLAY_ID} .cw-guild-actions a,#${GUILD_OVERLAY_ID} .cw-guild-discovery button,#${GUILD_OVERLAY_ID} .cw-guild-discovery a{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:8px 13px;border-radius:10px;border:1px solid #80cbb45e;background:#173c43;color:#f1fff9;text-decoration:none;font:700 .82rem system-ui;cursor:pointer}
#${GUILD_OVERLAY_ID} .cw-guild-actions .cw-guild-primary{background:#b3ecd4;color:#09232a}
#${GUILD_OVERLAY_ID} .cw-guild-actions button:disabled{opacity:.5;cursor:wait}
#${GUILD_OVERLAY_ID} .cw-guild-access{margin-top:11px;border:1px solid #79d2b644;border-radius:12px;background:#071a23}
#${GUILD_OVERLAY_ID} .cw-guild-access summary{padding:11px 13px;cursor:pointer;font:750 .83rem system-ui}
#${GUILD_OVERLAY_ID} .cw-guild-access-body{padding:0 13px 13px}
#${GUILD_OVERLAY_ID} .cw-guild-help{color:#a6c8c4;font:.75rem/1.5 system-ui;margin:8px 0}
#${GUILD_OVERLAY_ID} .cw-guild-discovery{border-bottom:1px solid #8de5ef2c;padding:16px}
#${GUILD_OVERLAY_ID} .cw-guild-discovery h2{margin:0 0 6px;font:800 1.1rem system-ui;color:#f3fff9}
#${GUILD_OVERLAY_ID} .cw-guild-discovery p{margin:7px 0;color:#b6d3d6;font:.8rem/1.5 system-ui}
#${GUILD_OVERLAY_ID} .cw-guild-manual{display:grid;gap:7px;margin-top:13px}
#${GUILD_OVERLAY_ID} .cw-guild-manual label{color:#e6fff8;font:750 .8rem system-ui}
#${GUILD_OVERLAY_ID} .cw-guild-manual-row{display:flex;gap:8px;flex-wrap:wrap}
#${GUILD_OVERLAY_ID} .cw-guild-manual input{flex:1 1 190px;min-width:0;min-height:42px;border:1px solid #7ac9b655;border-radius:10px;background:#071b26;color:#fff;padding:8px;font:.82rem system-ui}
#${GUILD_OVERLAY_ID} .cw-guild-saved{display:grid;gap:6px;margin-top:12px}
#${GUILD_OVERLAY_ID} .cw-guild-saved button{justify-content:space-between;text-align:left;width:100%}
#${GUILD_OVERLAY_ID} .cw-guild-discovery-error{color:#ffd9ae!important;min-height:1.5em}
#${GUILD_OVERLAY_ID} .cw-guild-manage{flex:0 0 auto}
#${GUILD_MOUNT_ID}{position:relative;z-index:2;padding:12px}
#${GUILD_MOUNT_ID} .cw-host-node-lobby{margin:0!important;max-width:none!important;position:relative!important;inset:auto!important;transform:none!important;z-index:auto!important}
#${GUILD_MOUNT_ID} #cw-host-node-search{position:relative!important;inset:auto!important;transform:none!important;z-index:auto!important}
#${GUILD_CARD_ID}{background:radial-gradient(ellipse at top,#38294f 0%,#191b31 44%,#0b2027 100%)}
#${GUILD_CARD_ID} .cw-nearby-guilds-card-head,#${GUILD_OVERLAY_ID} .cw-guild-selected{background:transparent}
#${GUILD_CARD_ID} .cw-guild-drawer-heading{display:flex;align-items:center;gap:9px;color:#f2cf88}
#${GUILD_CARD_ID} .cw-guild-drawer-icon{width:21px;height:21px;vertical-align:-.25em;flex:none}
#${GUILD_CARD_ID} .cw-guild-actions :is(button,a),#${GUILD_CARD_ID} .cw-guild-discovery :is(button,a),#${GUILD_CARD_ID} summary,#${GUILD_CARD_ID} .cw-nearby-guilds-close{min-height:44px;gap:6px}
#${GUILD_CARD_ID} .cw-guild-actions .cw-guild-primary{background:#f2cf88;color:#271c2f;border-color:#ffdeb2}
#${GUILD_CARD_ID} .cw-guild-state{display:inline-flex;align-items:center;gap:6px;margin:3px 0 0;color:#ffd487;font:750 .83rem system-ui}
#${GUILD_CARD_ID} [data-guild-view-state="verified"]{color:#a5ffdc}
#${GUILD_CARD_ID} .cw-guild-access summary{display:flex;align-items:center}
#${GUILD_CARD_ID} .cw-guild-invite-details{margin:12px 0}
#${GUILD_CARD_ID} .cw-guild-manual input{font-size:16px}
#${GUILD_CARD_ID} .cw-guild-help:empty,#${GUILD_CARD_ID} .cw-guild-discovery-error:empty{display:none}
#${GUILD_CARD_ID} :is(button,a,input,summary):focus-visible{outline:3px solid #a9f5ec;outline-offset:3px}
@media(prefers-reduced-motion:reduce){#${GUILD_CARD_ID} *{animation:none!important;transition:none!important}}

@media(max-width:640px){#${GUILD_OVERLAY_ID}{place-items:end center;padding:max(10px,env(safe-area-inset-top)) 0 0}#${GUILD_OVERLAY_ID} .cw-nearby-guilds-shell{width:100%;max-height:calc(100dvh - max(10px,env(safe-area-inset-top)));margin:0}#${GUILD_CARD_ID}{border-radius:24px 24px 0 0}#${GUILD_MOUNT_ID}{padding:8px}}
`;
  (doc.head||doc.documentElement).append(style);
}

function closeNearbyGuilds(reason='close'){
  const overlay=document.getElementById(GUILD_OVERLAY_ID);
  if(!overlay||overlay.hidden)return false;
  overlay.hidden=true;
  try{dispatchEvent(new CustomEvent('civweave:nearby-guilds-closed',{detail:{reason}}))}catch{}
  return true;
}

function ensureNearbyGuildsOverlay(){
  let overlay=document.getElementById(GUILD_OVERLAY_ID);
  if(overlay)return overlay;
  installStyle(document);
  overlay=document.createElement('section');
  overlay.id=GUILD_OVERLAY_ID;
  overlay.hidden=true;
  overlay.dataset.surface='guild-search-card';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','Find nearby Civweave Guilds');
  overlay.innerHTML=`<div class="cw-nearby-guilds-shell"><section id="${GUILD_CARD_ID}" aria-label="Guild discovery and access"><header class="cw-nearby-guilds-card-head"><div class="cw-guild-drawer-heading">${DRAWER_ART.crest}<strong>Guilds</strong></div><button class="cw-guild-manage" type="button" data-cw-guild-manage hidden aria-label="Open Guildkeeper console">${DRAWER_ART.tools} Manage</button><button class="cw-nearby-guilds-close" type="button" aria-label="Close Guilds">×</button></header>
  <section data-cw-guild-ui="selected" class="cw-guild-selected" aria-label="Selected Guild" hidden></section>
  <section data-cw-guild-ui="discovery" class="cw-guild-discovery" aria-label="Discover and choose a Guild">
    <h2>${DRAWER_ART.map} Find a Guild</h2>
    <details class="cw-guild-access cw-guild-invite-details"><summary>${DRAWER_ART.link} Use an invitation</summary><div class="cw-guild-access-body"><form class="cw-guild-manual" data-cw-guild-manual>
      <label for="cw-guild-origin-input">Guild HTTPS address or Civweave invitation link</label>
      <div class="cw-guild-manual-row"><input id="cw-guild-origin-input" name="guildOrigin" type="url" inputmode="url" autocomplete="url" placeholder="https://your-guild.workers.dev" required><button type="submit">${DRAWER_ART.map} Check link</button></div>
    </form></div></details>
    <p class="cw-guild-discovery-error" role="status" aria-live="polite" data-cw-guild-feedback></p>
    <div class="cw-guild-saved" data-cw-guild-saved></div>
    <p><a href="/app/index.html#mobile-guild-create">${DRAWER_ART.quest} Create a Guild</a></p>
  </section>
  <div id="${GUILD_MOUNT_ID}"></div></section></div>`;
  overlay.addEventListener('click',event=>{const control=event.target.closest?.('[data-guild-ui-action]');if(control){event.preventDefault();void guildAction(control.dataset.guildUiAction,control)}});
  overlay.addEventListener('submit',event=>{const form=event.target.closest?.('[data-cw-guild-manual]');if(form){event.preventDefault();void inspectGuildInvite(form)}});
  overlay.querySelector('.cw-nearby-guilds-close')?.addEventListener('click',()=>closeNearbyGuilds('button'));
  overlay.addEventListener('click',event=>{if(event.target===overlay)closeNearbyGuilds('backdrop')});
  overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeNearbyGuilds('escape')}});
  document.body.append(overlay);
  return overlay;
}

async function ensureGuildFinderRuntime(){
  if(globalThis.CivweaveHostNodeInstallerLobbyV1)return globalThis.CivweaveHostNodeInstallerLobbyV1;
  if(guildFinderPromise)return guildFinderPromise;
  guildFinderPromise=new Promise((resolve,reject)=>{
    const existing=[...document.scripts].find(node=>{try{return new URL(node.src,location.href).pathname==='/app/host-node-installer-lobby-v1.js'}catch{return false}});
    const script=existing||document.createElement('script');let settled=false;
    const finish=error=>{
      if(settled)return;settled=true;clearTimeout(timeout);
      script.removeEventListener('load',ready);script.removeEventListener('error',failed);
      if(error){script.remove();reject(error)}else resolve(globalThis.CivweaveHostNodeInstallerLobbyV1);
    };
    const ready=()=>finish(globalThis.CivweaveHostNodeInstallerLobbyV1?null:new Error('Nearby Guild finder did not become ready.'));
    const failed=()=>finish(new Error('Nearby Guild finder could not load.'));
    const timeout=setTimeout(()=>finish(new Error('Nearby Guild finder did not become ready.')),6000);
    script.addEventListener('load',ready,{once:true});script.addEventListener('error',failed,{once:true});
    if(!existing){script.src=GUILD_FINDER_SCRIPT;script.async=true;document.head.append(script)}
  }).catch(error=>{guildFinderPromise=null;throw error});
  return guildFinderPromise;
}

function showGuildFinderState(mount,error=false){
  mount.querySelector('[data-cw-guild-search-state]')?.remove();
  const state=document.createElement('div');state.dataset.cwGuildSearchState=error?'error':'loading';state.setAttribute('role',error?'alert':'status');
  const message=document.createElement('p');message.textContent=error?'Nearby Guild search is unavailable. Try again.':'Loading nearby Guild search…';state.append(message);
  if(error){const retry=document.createElement('button');retry.type='button';retry.dataset.cwGuildSearchRetry='true';retry.textContent='Retry Guild search';retry.addEventListener('click',()=>void openNearbyGuilds());state.append(retry)}
  mount.prepend(state);
}


const guildEsc=value=>String(value??'').slice(0,2000).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const guildNumber=value=>Number.isFinite(Number(value))&&Number(value)>=0?Math.floor(Number(value)).toLocaleString():'—';
function currentGuild(){
  const api=globalThis.CivweaveHostNodeSessionV1;
  let selected={};try{selected=JSON.parse(localStorage.getItem('civweave.host-node.selection.v1')||'{}')||{}}catch{}
  const raw=selected.origin||api?.selectedOrigin?.();
  try{const url=new URL(raw);const sameOriginLocal=url.protocol==='http:'&&url.origin===location.origin&&/^(localhost|127\\.0\\.0\\.1|\\[::1\\]|10\\.\\d+\\.\\d+\\.\\d+|192\\.168\\.\\d+\\.\\d+|172\\.(1[6-9]|2\\d|3[01])\\.\\d+\\.\\d+)$/i.test(url.hostname);if((url.protocol!=='https:'&&!sameOriginLocal)||url.username||url.password)return null;
    return {origin:url.origin,nodeId:String(selected.nodeId||'').slice(0,180),displayName:String(selected.displayName||'').slice(0,160),localFederated:sameOriginLocal}}catch{return null}
}
function currentGuildSession(guild){
  const api=globalThis.CivweaveHostNodeSessionV1;
  if(!guild||!api?.sessionFor)return null;
  const item=api.sessionFor(guild.nodeId||guild.origin);
  return item?.origin===guild.origin&&(!guild.nodeId||item.nodeId===guild.nodeId)?item:null;
}
function guildFeedback(message){
  lastGuildNotice=String(message||'').slice(0,800);
  document.querySelectorAll('#'+GUILD_OVERLAY_ID+' [data-cw-guild-feedback],#'+GUILD_OVERLAY_ID+' [data-cw-guild-notice]').forEach(node=>{node.textContent=lastGuildNotice});
}
function renderGuildTab(){
  const overlay=document.getElementById(GUILD_OVERLAY_ID);
  if(!overlay)return;
  const guild=currentGuild(),session=currentGuildSession(guild),api=globalThis.CivweaveHostNodeSessionV1;
  const selected=overlay.querySelector('[data-cw-guild-ui="selected"]');
  const discovery=overlay.querySelector('[data-cw-guild-ui="discovery"]');
  const mount=overlay.querySelector('#'+GUILD_MOUNT_ID);
  const available=Boolean(guild),ownerAllowed=Boolean(guild&&globalThis.CivweaveGuildOwnerManagementV1?.ownerAvailableFor?.(guild.origin));
  const manage=overlay.querySelector('[data-cw-guild-manage]');
  if(manage)manage.hidden=!ownerAllowed;
  discoveryExpanded=!available||discoveryExpanded;
  if(discovery)discovery.hidden=available&&!discoveryExpanded;
  if(mount)mount.hidden=available&&!discoveryExpanded;
  if(selected){
    selected.hidden=!available;
    if(available){
      const status=session&&activeGuildStatus?.origin===guild.origin?activeGuildStatus?.packet:null;
      const quota=status?.quota||null,capacity=status?.capacity||null;
      const label=guild.displayName||guild.origin.replace(/^https:\/\//,'');
      const seat=session?(session.seatClass==='guildkeeper'?'Guildkeeper':session.seatClass||'Resident'):guild.localFederated?'Local Guild selected':'Not signed in';
      const accessError=activeGuildStatus?.origin===guild.origin?activeGuildStatus?.error:null;
      const health=status?.ok===true?'Connected · verified Guild session':accessError?'Session status unavailable: '+accessError:session?'Signed in · status not refreshed':guild.localFederated?'Local Guild selected · check the host for admission details':'Choose Join to request access';
      const allowance=quota?.includedDailyNeurons!=null?guildNumber(quota.includedDailyNeurons):'—';
      const remaining=quota?.includedRemainingNeurons!=null?guildNumber(quota.includedRemainingNeurons):'—';
      const nodeId=guild.nodeId||session?.nodeId||'Unspecified';
      const viewState=status?.ok===true?'verified':accessError?'unavailable':session?'saved':'guest';
      const viewLabel=viewState==='verified'?'✓ Connected':viewState==='unavailable'?'! Check connection':viewState==='saved'?'◷ Signed in':guild.localFederated?'⌂ Local Guild':'○ Not signed in';
      selected.innerHTML=`<div class="cw-guild-selected-head"><div><span class="cw-guild-kicker">${DRAWER_ART.crest} ${guildEsc(seat)}</span><h2>${guildEsc(label)}</h2><p class="cw-guild-state" data-guild-view-state="${viewState}" role="status">${viewLabel}</p></div><button type="button" class="cw-guild-manage" data-guild-ui-action="discover" aria-expanded="${discoveryExpanded}">${DRAWER_ART.map} ${discoveryExpanded?'Hide finder':'Switch Guild'}</button></div>
        <p class="cw-guild-help" role="status" aria-live="polite" data-cw-guild-notice>${guildEsc(lastGuildNotice)}</p>

        <div class="cw-guild-actions">
          ${session?'<a class="cw-guild-primary" href="/app/civweave-guild-quest-v1.html">'+DRAWER_ART.quest+' Quests</a><button type="button" data-guild-ui-action="chat" aria-label="Guild chat">'+DRAWER_ART.talk+' Talk</button>':''}
          ${session?'<button type="button" data-guild-ui-action="council" aria-label="Guild Council and votes">'+DRAWER_ART.people+' Council'+(councilUnreadCount>0?' · '+guildNumber(councilUnreadCount)+' unread':'')+'</button>':''}
          <button type="button" data-guild-ui-action="invite" data-cw-guild-invite aria-label="Copy Guild invitation">${DRAWER_ART.link} Invite</button>
          ${session?'<button type="button" data-guild-ui-action="verify">Verify local server</button>':''}
          ${!session?'<button type="button" class="cw-guild-primary" data-guild-ui-action="'+(api?.hasCredential?.(guild.origin,guild.nodeId)?'relogin':'join')+'">'+DRAWER_ART.door+' '+(api?.hasCredential?.(guild.origin,guild.nodeId)?'Log back in':'Join as a Hero')+'</button>':''}
          <button type="button" data-guild-ui-action="refresh">Refresh access</button>
        </div>
        <details class="cw-guild-access"><summary>${DRAWER_ART.tools} Access &amp; tools</summary><div class="cw-guild-access-body"><p class="cw-guild-subtitle">${guildEsc(health)}</p>
        <div class="cw-guild-statline"><span>Node: <b>${guildEsc(nodeId)}</b></span><span>Remaining included neurons: <b>${remaining}</b></span><span>Daily member allowance: <b>${allowance}</b></span>${capacity?.communitySeatsRemaining!=null?'<span>Open Citizen seats: <b>'+guildNumber(capacity.communitySeatsRemaining)+'</b></span>':''}</div>
          <p class="cw-guild-help">The Guild selected here is the device's active Guild. Joining or leaving requires the Guild's own server; selecting another Guild does not cancel your membership.</p>
          <div class="cw-guild-actions">
            <button type="button" data-guild-ui-action="membership">Citizen / Patron membership</button>
            ${ownerAllowed?'<button type="button" data-cw-guild-manage>Open Guildkeeper management</button>':''}
            ${session?'<button type="button" data-guild-ui-action="signout">Sign out on this device</button>':''}
            ${session&&session.authMode!=='legacy-guildkeeper'&&session.seatClass!=='guildkeeper'?'<button type="button" data-guild-ui-action="leave">Leave Guild &amp; release seat</button>':''}
            <button type="button" data-guild-ui-action="deselect">Remove active selection</button>
          </div>
          <p class="cw-guild-help">Sign out keeps your Guild seat and saved login. Leave asks the Guild server to remove your residency. Removing the selection does neither.</p>
        </div></details>`;
    }else selected.innerHTML='';
  }
  const saved=overlay.querySelector('[data-cw-guild-saved]');
  if(saved){
    const sessions=api?.publicStatus?.()?.sessions||[];
    const rows=sessions.filter(item=>item?.active&&item.origin&&item.nodeId).slice(0,16);
    const own=globalThis.CivweaveGuildOwnerManagementV1?.ownedGuild?.();
    const founded=own?'<strong class="cw-guild-kicker">Guildkeeper</strong><button type="button" data-guild-ui-action="founder-manage">Manage my founded Guild · '+guildEsc(own.displayName||own.origin)+'</button>':'';
    saved.innerHTML=founded+(rows.length?'<strong class="cw-guild-kicker">Your logged-in Guilds</strong>'+rows.map(row=>
      `<button type="button" data-guild-ui-action="switch" data-guild-node="${guildEsc(row.nodeId)}" data-guild-origin="${guildEsc(row.origin)}"><span>${guildEsc(row.origin.replace(/^https:\/\//,''))} · ${guildEsc(row.seatClass||'Hero')}</span><span>${guild&&guild.origin===row.origin?'✓ Selected':'→ Switch'}</span></button>`).join(''):'<p>Joined Guilds from this browser session appear here. Your device-bound login can be restored after a restart by choosing the Guild again.</p>');
  }
}
async function refreshGuildAccess(){
  const guild=currentGuild(),session=currentGuildSession(guild),api=globalThis.CivweaveHostNodeSessionV1;
  if(!guild||!session||!api?.status){activeGuildStatus=null;renderGuildTab();return}
  const origin=guild.origin,nodeId=session.nodeId;
  try{
    const packet=await api.status(nodeId);
    const selected=currentGuild();
    if(selected?.origin===origin&&currentGuildSession(selected)?.nodeId===nodeId)
      activeGuildStatus={origin,packet};
  }catch(error){
    if(currentGuild()?.origin===origin)activeGuildStatus={origin,error:String(error?.message||error)};
  }
  renderGuildTab();
  void globalThis.CivweaveGuildGovernanceV1?.refreshNoticeCount?.();
}
async function inspectGuildInvite(form){
  if(guildPanelBusy)return;
  guildPanelBusy=true;
  const input=form.querySelector('[name="guildOrigin"]'),value=String(input?.value||'').trim();
  guildFeedback('Checking this Guild without joining…');
  try{
    const parsed=new URL(value);
    let origin=value,nodeId='';
    const invited=parsed.searchParams.get('host');
    if(invited){
      if(parsed.origin!==location.origin&&parsed.origin!=='https://civweave.cc')
        throw new Error('Invitation links must come from Civweave. Alternatively enter the Guild HTTPS address directly.');
      origin=invited;nodeId=parsed.searchParams.get('node')||'';
    }
    const finder=await ensureGuildFinderRuntime();
    const result=await finder.inspectOrigin(origin,{nodeId});
    if(!result?.ok)throw new Error(result?.error||'Guild capacity could not be verified.');
    guildFeedback('Guild verified. Review its open seats below, then choose Join & log in. No membership was purchased.');
  }catch(error){guildFeedback('Could not inspect Guild: '+String(error?.message||error))}
  finally{guildPanelBusy=false}
}
async function guildAction(action,control){
  if(guildPanelBusy)return;
  const guild=currentGuild(),session=currentGuildSession(guild),api=globalThis.CivweaveHostNodeSessionV1;
  if(action==='discover'){discoveryExpanded=!discoveryExpanded;renderGuildTab();if(discoveryExpanded)globalThis.CivweaveHostNodeInstallerLobbyV1?.showSearch?.(true);return}
  if(action==='switch'){
    try{api.selectSession({origin:control.dataset.guildOrigin,nodeId:control.dataset.guildNode});discoveryExpanded=false;activeGuildStatus=null;renderGuildTab();await refreshGuildAccess();}
    catch(error){guildFeedback('Cannot select Guild: '+String(error?.message||error))}return;
  }
  if(action==='founder-manage'){
    if(!globalThis.CivweaveGuildOwnerManagementV1?.ownedGuild?.())return;
    closeNearbyGuilds('founder-management');
    await globalThis.CivweaveGuildOwnerManagementV1.open({founded:true});
    return;
  }
  if(!guild)return;
  guildPanelBusy=true;
  try{
    if(action==='invite'){
      const invite=new URL('/app/working-campus-v440.html',location.origin);
      invite.searchParams.set('host',guild.origin);
      if(guild.nodeId)invite.searchParams.set('node',guild.nodeId);
      await navigator.clipboard.writeText(invite.href);
      guildFeedback('Invitation copied. It contains no passwords or membership tokens.');
    }else if(action==='refresh'){activeGuildStatus=null;await refreshGuildAccess()}
    else if(action==='signout'){
      if(!session)throw new Error('No active Guild session.');
      api.signOut(session.nodeId);activeGuildStatus=null;renderGuildTab();
      guildFeedback('Signed out on this device. Your Guild seat is still reserved; log back in when ready.');
    }else if(action==='deselect'){
      api.deselectGuild();activeGuildStatus=null;discoveryExpanded=true;renderGuildTab();
      guildFeedback('Guild deselected. Membership and saved logins were not changed.');
    }else if(action==='leave'){
      if(!session)throw new Error('No active Guild session.');
      if(!confirm('Leave this Guild and release your Citizen/Patron seat? You may need to rejoin, and available seats can fill.'))return;
      await api.leaveGuild(session.nodeId);activeGuildStatus=null;discoveryExpanded=true;renderGuildTab();
      guildFeedback('The Guild confirmed your departure. Your local login and active selection were cleared.');
    }else if(action==='relogin'){
      const legacy=api.legacyGuildkeeperCredential?.(guild.origin,guild.nodeId);
      const joined=legacy?api.reconnectLegacyGuildkeeper(guild.origin,guild.nodeId):await api.join(guild.origin,{nodeId:guild.nodeId,createCredential:false});
      api.selectSession({origin:guild.origin,nodeId:joined.session.nodeId,displayName:guild.displayName});
      discoveryExpanded=false;activeGuildStatus=null;await refreshGuildAccess();
    }else if(action==='join'||action==='membership'){
      discoveryExpanded=true;renderGuildTab();
      const finder=await ensureGuildFinderRuntime();
      const status=guild.localFederated?await finder.loadStatus(true):await finder.inspectOrigin(guild.origin,{nodeId:guild.nodeId});
      if(!status?.ok)throw new Error('Selected Guild could not be reached. Try again before joining.');
      guildFeedback(guild.localFederated?'Local Guild selected. Admission and Guildkeeper tools remain with this local host; no remote HTTPS login is attempted.':action==='join'?'Review live seats and choose Join & log in below.':'Citizen and Patron choices are managed by the Guild admission and membership services below.');
    }else if(action==='council'){
      if(!session)throw new Error('Sign in to your selected Guild to participate in Council.');
      const council=await loadGuildTool('council');
      const active=currentGuildSession(currentGuild());
      if(!active||active.token!==session.token||active.origin!==session.origin||active.nodeId!==session.nodeId)throw new Error('The selected Guild changed. Open Council again.');
      closeNearbyGuilds('open-guild-council');
      await council.open();
    }else if(action==='chat'){
      globalThis.CivweaveHumanChatGuildContextV1?.sync?.();
      if(!globalThis.CivweaveHumanChatStandaloneV2?.open)
        await globalThis.CivweaveHumanChatGuildContextV1?.bootStandalone?.();
      const chat=globalThis.CivweaveHumanChatStandaloneV2;
      if(!chat?.open||!session)throw new Error('Guild chat is unavailable without a signed-in Guild.');
      closeNearbyGuilds('open-guild-chat');
      await chat.open('guild:'+session.nodeId);
    }else if(action==='verify'){
      const proof=await loadGuildTool('verify');
      const active=currentGuildSession(currentGuild());
      if(!session||!active||active.token!==session.token||active.origin!==session.origin||active.nodeId!==session.nodeId)throw new Error('The selected Guild changed. Open verification again.');
      closeNearbyGuilds('verify-physical-node');
      await proof.open();
    }
  }catch(error){guildFeedback('Guild action unavailable: '+String(error?.message||error))}
  finally{guildPanelBusy=false}
}
async function openNearbyGuilds(){
  const overlay=ensureNearbyGuildsOverlay(),mount=overlay.querySelector(`#${GUILD_MOUNT_ID}`);
  overlay.hidden=false;
  if(!mount)return false;
  discoveryExpanded=!Boolean(currentGuild());
  lastGuildNotice='';
  renderGuildTab();
  showGuildFinderState(mount);
  try{
    const api=await ensureGuildFinderRuntime();
    await api.boot?.({mount});
    api.showSearch?.(!Boolean(currentGuild()));
    const lobby=document.getElementById('cw-host-node-lobby');
    if(!lobby)throw new Error('Nearby Guild finder card was not created.');
    if(lobby.parentElement!==mount)mount.append(lobby);
    mount.querySelector('[data-cw-guild-search-state]')?.remove();
    lobby.dataset.openedFrom='working-campus-guilds-nav';
    lobby.dataset.surface='standalone-guild-search-card';
    overlay.hidden=false;
    renderGuildTab();
    requestAnimationFrame(()=>{const guild=currentGuild(),focus=guild?overlay.querySelector('[data-guild-ui-action="discover"]'):document.getElementById('cw-host-node-search-run');focus?.focus?.({preventScroll:true})});
    void refreshGuildAccess();
    // Load the existing owner check so only a verified keeper sees management.
    if(currentGuildSession(currentGuild())?.seatClass==='guildkeeper'||hasLocalGuild()){
      void loadGuildTool('manage').then(()=>{if(!overlay.hidden)renderGuildTab()}).catch(()=>{});
    }
    try{dispatchEvent(new CustomEvent('civweave:nearby-guilds-opened',{detail:{source:'working-campus-nav',surface:'standalone-guild-search-card'}}))}catch{}
    return true;
  }catch(error){
    console.warn('[Civweave] Nearby Guild finder could not open in place.',error);
    showGuildFinderState(mount,true);
    return false;
  }
}

function syncGuildAccess(event){
  const overlay=document.getElementById(GUILD_OVERLAY_ID);
  if(!overlay||overlay.hidden)return;
  if(event?.type==='civweave:host-node-selected'){
    discoveryExpanded=!Boolean(event.detail?.origin);
    activeGuildStatus=null;
    lastGuildNotice='';
  }
  renderGuildTab();
  if(event?.type==='civweave:host-node-selected'||event?.type==='civweave:host-node-logged-in'){
    void refreshGuildAccess();
    if(currentGuildSession(currentGuild())?.seatClass==='guildkeeper'&&!globalThis.CivweaveGuildOwnerManagementV1)
      void loadGuildTool('manage').then(()=>{if(!overlay.hidden)renderGuildTab()}).catch(()=>{});
  }
}
addEventListener('civweave:guild-council-notices',event=>{
  councilUnreadCount=Math.max(0,Math.floor(Number(event.detail?.unreadCount)||0));
  renderGuildTab();
});
for(const name of ['civweave:host-node-selected','civweave:host-node-logged-in','civweave:capacity-session-ready','civweave:capacity-session-cleared','civweave:host-node-left'])
  addEventListener(name,syncGuildAccess);

globalThis.CivweaveGuildSymbolV1=Object.freeze({version:VERSION,src:SRC,mapSrc:MAP_SRC,chatSrc:CHAT_SRC,refresh:renderGuildTab,openNearbyGuilds,closeNearbyGuilds,runtimeIconRepair:false,navigationInputOwnership:false});
})();
