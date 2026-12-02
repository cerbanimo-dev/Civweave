(()=>{
'use strict';
const VERSION='1.2.1-personal-community-v1';
if(globalThis.CivweaveRadioPlaylistGovernanceV1?.version===VERSION)return;

const PANEL_ID='cw-playlist-governance-panel-v1';
const CHANGE='civweave:community-music:changed';
const FEATURE='community-music';
const PASSPORT_KEY='civweave.anarchadia.citizen-console.v139';
const clean=(value,max=1000)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function api(){return globalThis.CivweaveCanonicalPlaylistsV1}
function systemId(){return globalThis.CivweavePersistentSystemShellV1?.current?.()||globalThis.CivweaveSystemRoutesV227?.identify?.(location.pathname)||document.documentElement?.dataset?.civweaveSystemRoute||document.documentElement?.dataset?.civweaveSystem||''}
function actorId(){try{const row=JSON.parse(localStorage.getItem(PASSPORT_KEY)||'{}');return clean(row.passportId||row.profile?.passportId,220)}catch{return''}}
function activeElectorate(){
  const sources=[
    ()=>globalThis.CivweaveActiveMeshElectorate?.members?.(),
    ()=>globalThis.CivweaveRegionGossipV1?.activeEligibleMemberIds?.(),
    ()=>{try{return JSON.parse(localStorage.getItem('civweave.anarchadia.active-electorate.v1')||'[]')}catch{return[]}}
  ];
  for(const read of sources){try{const rows=read();if(Array.isArray(rows)&&rows.length)return rows}catch{}}
  return [];
}

let renderCounter=0,returnFocus=null,pendingDecision=false;
function installStyle(){
  if(document.querySelector('#cwPlaylistGovernanceStyleV1'))return;
  const style=document.createElement('style');style.id='cwPlaylistGovernanceStyleV1';
  style.textContent=`
.cw-playlist-panel-v1{color-scheme:dark;width:min(500px,calc(100vw - 20px));max-height:min(88dvh,700px);overflow:auto;padding:14px;box-sizing:border-box;border:1px solid #f5cf8b;border-radius:20px;background:radial-gradient(ellipse at 0 0,#383052,#19172a 55%);color:#fff7e9;box-shadow:0 18px 60px #000a;font:16px/1.4 system-ui}
.cw-playlist-panel-v1::backdrop{background:#0b0b18e0}
.cw-playlist-panel-v1 header{display:flex;align-items:center;gap:9px}
.cw-playlist-panel-v1 header button{margin-inline-start:auto}
.cw-playlist-panel-v1 h3{margin:0;font-size:clamp(1.15rem,5.2vw,1.45rem)}
.cw-playlist-glyph-v1{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:13px;background:#ffe0a2;color:#271b30;font-size:25px}
.cw-playlist-local-v1{margin:.55rem 0 .9rem;color:#e1d7ef;font-size:.9rem}
.cw-playlist-panel-v1 button{min-height:48px;min-width:48px;padding:6px 9px;border:1px solid #bbaaca;border-radius:12px;background:#322944;color:#fff7ed;cursor:pointer;font:700 .95rem system-ui}
.cw-playlist-panel-v1 :focus-visible{outline:3px solid #9af3ef;outline-offset:3px}
.cw-playlist-proposal-v1{display:grid;gap:10px;margin:8px 0;padding:12px;border:1px solid #9583b5;border-radius:15px;background:#222039}
.cw-playlist-proposal-v1 strong{display:block;overflow-wrap:anywhere}
.cw-playlist-proposal-v1 small{display:block;color:#ddd0e9;overflow-wrap:anywhere}
.cw-playlist-state-v1{justify-self:start;display:inline-flex;gap:7px;align-items:center;margin:0;padding:4px 9px;border-radius:100px;background:#392e46;color:#ffe4ac;font-size:.8rem;font-weight:750}
[data-vote-state="add"] .cw-playlist-state-v1{background:#163f3c;color:#c6ffde}
[data-vote-state="veto"] .cw-playlist-state-v1{background:#512a42;color:#ffd4e2}
.cw-playlist-votes-v1{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.cw-playlist-votes-v1 span{font-size:1.3em}
.cw-playlist-panel-v1 [data-music-decision="add"]{color:#bfffdc}
.cw-playlist-panel-v1 [data-music-decision="veto"]{color:#ffd4e2}
.cw-playlist-panel-v1 button[aria-pressed="true"]{background:#20514c;border:2px solid #aaf5cc;box-shadow:inset 0 0 0 1px #18272d}
.cw-playlist-panel-v1 button[aria-pressed="true"][data-music-decision="veto"]{background:#552d47;border-color:#ffbfd8}
.cw-playlist-empty-v1{text-align:center;padding:17px 9px;margin:0;color:#f6e6fa;border:1px dashed #b7a4ce;border-radius:14px}
.cw-playlist-empty-v1 span{display:block;color:#ffe0a2;font-size:2rem}
.cw-playlist-feedback-v1:empty{display:none}
.cw-playlist-submit-v1{margin-top:10px;border-top:1px solid #9583b5}
.cw-playlist-submit-v1 summary{padding:.65rem 0;min-height:48px;box-sizing:border-box;cursor:pointer;color:#ffe0a2;font-weight:700}
.cw-playlist-submit-v1 form,.cw-playlist-submit-v1 label{display:grid;gap:8px}
.cw-playlist-submit-v1 input{min-width:0;max-width:100%;font:inherit}
.cw-playlist-submit-v1 input:not([type="checkbox"]){padding:7px;min-height:48px;box-sizing:border-box}
.cw-playlist-submit-v1 label:has(input[type="checkbox"]){min-height:48px;display:flex;align-items:center;gap:10px}
.cw-playlist-submit-v1 input[type="checkbox"]{width:22px;height:22px;flex:none;accent-color:#ffe0a2}
`;
  document.head.append(style);
}
function markup(row){
  const state=row.decision==='add'?['add','✓','In your playlist']:row.decision==='veto'?['veto','⊘','Kept off your playlist']:['pending','○','Ready to vote'];
  return `<article class="cw-playlist-proposal-v1" data-community-song="${esc(row.id)}" data-vote-state="${state[0]}"><div><strong>${esc(row.title)}</strong><small>${esc(row.artist)}</small></div><p class="cw-playlist-state-v1"><b aria-hidden="true">${state[1]}</b><span>${state[2]}</span></p><div class="cw-playlist-votes-v1"><button type="button" data-music-decision="add" aria-pressed="${row.decision==='add'}" aria-label="Add ${esc(row.title)} to my playlist"><span aria-hidden="true">＋</span> Add</button><button type="button" data-music-decision="veto" aria-pressed="${row.decision==='veto'}" aria-label="Veto ${esc(row.title)} for my playlist"><span aria-hidden="true">⊘</span> Veto</button></div></article>`;
}
function ensurePanel(){
  let panel=document.getElementById(PANEL_ID);
  if(panel)return panel;
  panel=document.createElement('dialog');panel.id=PANEL_ID;panel.className='cw-playlist-panel-v1';
  panel.setAttribute('aria-labelledby','cw-playlist-personal-title');
  panel.innerHTML='<header><span class="cw-playlist-glyph-v1" aria-hidden="true">♫</span><h3 id="cw-playlist-personal-title">Community songs</h3><button type="button" data-playlist-panel-close aria-label="Close personal song queue">×</button></header><p class="cw-playlist-local-v1">Your playlist · this device</p><p class="cw-playlist-feedback-v1" data-community-feedback role="status"></p><div data-community-rows></div><details class="cw-playlist-submit-v1"><summary>＋ Submit original</summary><form data-original-music-form><label>Song title<input name="title" maxlength="140" required></label><label>Artist<input name="artist" maxlength="140" required></label><label>Audio file<input type="file" name="audio" accept="audio/*" required></label><label><input type="checkbox" name="consent" required> I made this recording, have rights to share it, and want it queued on this device.</label><button type="submit">Queue song</button></form></details>';
  document.body.append(panel);
  panel.addEventListener('close',()=>{returnFocus?.focus?.({preventScroll:true});returnFocus=null;});
  panel.querySelector('[data-original-music-form]').addEventListener('submit',async event=>{
    event.preventDefault();
    if(pendingDecision)return;
    const form=event.currentTarget,button=form.querySelector('button[type="submit"]'),feedback=panel.querySelector('[data-community-feedback]');
    if(!form.reportValidity())return;
    pendingDecision=true;button.disabled=true;
    try{
      const core=api();if(!core?.submitOriginalCommunitySong)throw new Error('Community music is still loading.');
      await core.submitOriginalCommunitySong({title:form.elements.title.value,artist:form.elements.artist.value,audio:form.elements.audio.files?.[0],creatorAttested:form.elements.consent.checked});
      form.reset();form.closest('details').open=false;feedback.textContent='Song queued on this device. Add it if you want it in your playlist.';
      await draw(panel);
    }catch(error){feedback.textContent=clean(error?.message||'Could not queue the recording.',300)}
    finally{button.disabled=false;pendingDecision=false}
  });
  panel.addEventListener('click',async event=>{
    if(event.target.closest?.('[data-playlist-panel-close]')){panel.close();return}
    const button=event.target.closest?.('[data-music-decision]'),id=button?.closest('[data-community-song]')?.dataset.communitySong;
    if(!id||pendingDecision)return;
    pendingDecision=true;
    const feedback=panel.querySelector('[data-community-feedback]'),decision=button.dataset.musicDecision;
    try{
      const core=api();if(!core?.decidePersonalMusic)throw new Error('Community music is still loading.');
      await core.decidePersonalMusic(id,decision,{expectedAccount:panel.dataset.musicAccount});
      feedback.textContent=decision==='add'?'Added to your playlist.':'Vetoed for you.';
      await draw(panel,{id,decision});
    }catch(error){feedback.textContent=clean(error?.message||'Could not save your choice.',300);await draw(panel)}
    finally{pendingDecision=false}
  });
  return panel;
}
async function draw(panel,focus){
  const count=++renderCounter,core=api(),rowsNode=panel.querySelector('[data-community-rows]');
  const account=core?.communityMusicAccount?.();
  if(!core?.personalMusicQueue){rowsNode.textContent='Loading community songs…';return false}
  try{
    const rows=await core.personalMusicQueue();
    if(count!==renderCounter||!panel.open)return false;
    panel.dataset.musicAccount=account===core.communityMusicAccount()?account:'';
    if(!panel.dataset.musicAccount){void draw(panel);return false}
    const arranged=[...rows.filter(row=>row.decision==='pending'),...rows.filter(row=>row.decision!=='pending')];
    rowsNode.innerHTML=arranged.length?arranged.map(markup).join(''):'<p class="cw-playlist-empty-v1"><span aria-hidden="true">♫</span>No community songs yet.</p>';
    if(focus)rowsNode.querySelector(`[data-community-song="${focus.id}"] [data-music-decision="${focus.decision}"]`)?.focus({preventScroll:true});
    return true;
  }catch(error){if(count===renderCounter&&panel.open)rowsNode.textContent=clean(error?.message||'Community music is not available on this device.',300);return false}
}
function renderGovernancePanel({force=false}={}){
  if(systemId()!=='anarchadia')return false;
  const prior=document.getElementById(PANEL_ID);
  if(!force&&!prior?.open)return false;
  installStyle();
  const panel=ensurePanel();
  if(!panel.open){returnFocus=document.activeElement;panel.showModal();panel.querySelector('[data-playlist-panel-close]')?.focus({preventScroll:true});}
  void draw(panel);
  return true;
}
function openGovernance(){
  if(systemId()==='anarchadia')return renderGovernancePanel({force:true});
  const options={feature:FEATURE,source:'personal-community-music'};
  const shell=globalThis.CivweavePersistentSystemShellV1;
  if(typeof shell?.navigate==='function')return shell.navigate('anarchadia',options)!==false;
  const routes=globalThis.CivweaveSystemRoutesV227;
  if(routes?.navigate)return routes.navigate('anarchadia',options)!==false;
  const url=new URL('/app/anarchadia-console-v139.html',location.origin);url.searchParams.set('feature',FEATURE);location.assign(url.href);return true;
}
function openNomination(){return openGovernance()}
async function nominateCerbanimoTrack(input={}){
  const core=api();if(!core?.queueCerbanimoCommunitySong)throw new Error('Community music is still loading.');
  return core.queueCerbanimoCommunitySong(input);
}
function refresh(){const dialog=document.getElementById(PANEL_ID);if(dialog?.open)void draw(dialog)}
function start(){
  installStyle();
  addEventListener('civweave:playlist-nomination-open',openGovernance);
  addEventListener('civweave:playlist-governance-open',openGovernance);
  addEventListener(CHANGE,refresh);
  addEventListener('civweave:canonical-playlists:ready',refresh);
  addEventListener('focus',refresh);
  for(const event of ['civweave:passport-account','civweave:passport-account-linked','civweave:host-node-signed-out','civweave:host-node-selected'])addEventListener(event,refresh);
  addEventListener('storage',event=>{if(event.key==='civweave.passport-account.client.v1')refresh()});
  addEventListener('pageshow',refresh);
  addEventListener('civweave:cerbanimo-track-nominate',event=>{void nominateCerbanimoTrack(event.detail||{}).catch(()=>{})});
  const grid=document.querySelector('#ac-app .ac-grid');
  if(grid&&!grid.querySelector('[data-community-music-open]')){
    const button=document.createElement('button');button.type='button';button.className='ac-module is-gold';button.dataset.communityMusicOpen='true';
    button.innerHTML='<span class="ac-icon" aria-hidden="true">♫</span><span><b>Music votes</b><small>Your playlist</small></span><i aria-hidden="true">›</i>';
    button.addEventListener('click',openGovernance);grid.append(button);
  }
  if(systemId()==='anarchadia'&&new URLSearchParams(location.search).get('feature')===FEATURE)openGovernance();
}
const apiObject=Object.freeze({version:VERSION,openNomination,openGovernance,nominateCerbanimoTrack,activeElectorate,actorId,renderGovernancePanel,idleEventDriven:true,mutationObserver:false});
globalThis.CivweaveRadioPlaylistGovernanceV1=apiObject;
document.readyState==='loading'?addEventListener('DOMContentLoaded',start,{once:true}):start();
})();
