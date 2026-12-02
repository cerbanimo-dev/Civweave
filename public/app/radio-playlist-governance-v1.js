(()=>{
'use strict';
const VERSION='1.2.0-personal-community-v1';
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
.cw-playlist-panel-v1{width:min(500px,calc(100vw - 24px));max-height:min(82dvh,680px);overflow:auto;padding:16px;box-sizing:border-box;border:1px solid #eac88490;border-radius:18px;background:#19172a;color:#fff2cd;box-shadow:0 18px 60px #000a}
.cw-playlist-panel-v1::backdrop{background:#0b0b18d9}.cw-playlist-panel-v1 header,.cw-playlist-proposal-v1{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.cw-playlist-panel-v1 h3{margin:0;font-size:21px}.cw-playlist-panel-v1 button{min-height:44px;min-width:44px;padding:6px 10px;border:1px solid #d8bc7d70;border-radius:9px;background:#292339;color:#fff4d5}.cw-playlist-panel-v1 button:focus-visible{outline:2px solid #8dede5;outline-offset:2px}.cw-playlist-proposal-v1{padding:10px 0;border-top:1px solid #ffffff25}.cw-playlist-proposal-v1 strong{overflow-wrap:anywhere}.cw-playlist-proposal-v1 small{display:block;color:#cbc2d3}.cw-playlist-votes-v1{display:flex;gap:6px}.cw-playlist-panel-v1 button[aria-pressed="true"]{background:#334546;border-color:#99dccc}.cw-playlist-panel-v1 button[aria-pressed="true"][data-music-decision="veto"]{background:#492d40;border-color:#eb9baa}.cw-playlist-local-v1{margin:.35rem 0 .8rem;color:#c5b9d3;font-size:.78rem}.cw-playlist-feedback-v1:empty{display:none}.cw-playlist-submit-v1{margin-top:10px;padding:8px 0;border-top:1px solid #ffffff25}.cw-playlist-submit-v1 summary{padding:.65rem 0;min-height:44px;box-sizing:border-box;cursor:pointer}.cw-playlist-submit-v1 form{display:grid;gap:8px}.cw-playlist-submit-v1 label{display:grid;gap:4px}.cw-playlist-submit-v1 input{min-width:0;max-width:100%;font:inherit}.cw-playlist-submit-v1 input:not([type="checkbox"]){padding:7px;min-height:36px;box-sizing:border-box}.cw-playlist-submit-v1 label:has(input[type="checkbox"]){display:flex;align-items:start;gap:8px}
`;
  document.head.append(style);
}
function markup(row){
  return `<article class="cw-playlist-proposal-v1" data-community-song="${esc(row.id)}"><div><strong>${esc(row.title)}</strong><small>${esc(row.artist)}</small></div><div class="cw-playlist-votes-v1"><button type="button" data-music-decision="add" aria-pressed="${row.decision==='add'}" aria-label="Add ${esc(row.title)} to my playlist"><span aria-hidden="true">＋</span> Add</button><button type="button" data-music-decision="veto" aria-pressed="${row.decision==='veto'}" aria-label="Veto ${esc(row.title)} for my playlist"><span aria-hidden="true">⊘</span> Veto</button></div></article>`;
}
function ensurePanel(){
  let panel=document.getElementById(PANEL_ID);
  if(panel)return panel;
  panel=document.createElement('dialog');panel.id=PANEL_ID;panel.className='cw-playlist-panel-v1';
  panel.setAttribute('aria-labelledby','cw-playlist-personal-title');
  panel.innerHTML='<header><h3 id="cw-playlist-personal-title">♫ Community songs</h3><button type="button" data-playlist-panel-close aria-label="Close personal song queue">×</button></header><p class="cw-playlist-local-v1">Your playlist · this device</p><p class="cw-playlist-feedback-v1" data-community-feedback role="status"></p><div data-community-rows></div><details class="cw-playlist-submit-v1"><summary>＋ Submit original</summary><form data-original-music-form><label>Song title<input name="title" maxlength="140" required></label><label>Artist<input name="artist" maxlength="140" required></label><label>Audio file<input type="file" name="audio" accept="audio/*" required></label><label><input type="checkbox" name="consent" required> I made this recording, have rights to share it, and want it queued on this device.</label><button type="submit">Queue song</button></form></details>';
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
    rowsNode.innerHTML=arranged.length?arranged.map(markup).join(''):'<p>No community songs yet.</p>';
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
