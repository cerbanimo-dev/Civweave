(()=>{
'use strict';
const VERSION='2.0.1-community-only-v1',PREFS='civweave.radio.preferences.v1';
const LAUNCHER_ID='cw-radio-station-launcher-v1',PANEL_ID='cw-radio-station-panel-v1';
const ALLOWED_AUDIO=new Set(['audio/wav','audio/x-wav','audio/ogg','audio/mpeg','audio/mp4','audio/webm','audio/aac','audio/flac','audio/x-flac','audio/opus']);
try{
 if(parent!==globalThis&&parent.location.origin===location.origin&&parent.document.documentElement.hasAttribute('data-persistent-system')){
  const inherit=()=>{
   globalThis.CivweaveRadioRecommendationAgentV233=parent.CivweaveRadioRecommendationAgentV233;
   globalThis.CivweaveRadioRecommendationAgentV232=parent.CivweaveRadioRecommendationAgentV233;
   globalThis.CivweaveRadioStationSurfaceV1=parent.CivweaveRadioStationSurfaceV1;
  };
  if(parent.CivweaveRadioStationSurfaceV1)inherit();else parent.addEventListener('civweave:radio-agent-ready',inherit,{once:true});
  return;
 }
}catch{}
if(globalThis.CivweaveRadioStationSurfaceV1?.version===VERSION)return;
const names={'civweave':'Civweave','living-school':'Living School','cerbanimo':'Cerbanimo','fellowfare':'FellowFare','anarchadia':'Anarchadia'};
const registry=Object.freeze(Object.fromEntries(Object.entries(names).map(([id,name])=>[id,Object.freeze({id,name,tracks:Object.freeze([])})])));
const act=()=>globalThis.CivweaveCanonicalPlaylistsV1;
const account=()=>act()?.communityMusicAccount?.()||'passport:local';
function detectSystem(){
 const id=globalThis.CivweavePersistentSystemShellV1?.current?.()||
  globalThis.CivweaveSystemRoutesV227?.identify?.(location.pathname)||
  document.documentElement.dataset.civweaveSystemRoute||document.documentElement.dataset.civweaveSystem||
  (/working-campus-v(?:156|440)/.test(location.pathname)?'civweave':'');
 return Object.hasOwn(names,id)?id:'';
}
function preferences(){try{return {enabled:true,...JSON.parse(localStorage.getItem(PREFS)||'{}')}}catch{return{enabled:true}}}
function setEnabled(enabled){try{localStorage.setItem(PREFS,JSON.stringify({...preferences(),enabled:Boolean(enabled)}))}catch{return false}refresh();return Boolean(enabled)}
function safeModeEnabled(){
 try{const api=globalThis.CivweaveSafeModeV1;if(api?.read)return Boolean(api.read()?.enabled)}catch{}
 try{const x=localStorage.getItem('civweave.safe-mode.v1');return x==='1'||x==='true'||JSON.parse(x||'{}')?.enabled===true}catch{return true}
}
function make(tag,value){const x=document.createElement(tag);if(value)x.textContent=value;return x;}
function button(label,fn){const b=make('button',label);b.type='button';b.addEventListener('click',fn);return b;}
let launcher,panel,list,audio,now,status,link,opened=false,rows=[],owner='',playing='',objectUrl='',restoreFocus=true,actions=0,revisions=0,started=false;
const publish=(name,detail)=>dispatchEvent(new CustomEvent(name,{detail}));
function stop(){
 actions++;playing='';
 audio?.pause();
 if(audio?.hasAttribute('src')){audio.removeAttribute('src');audio.load()}
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=''}
 if(now)now.textContent='';
}
function style(){
 if(document.getElementById('cw-radio-community-style-v1'))return;
 const css=make('style');css.id='cw-radio-community-style-v1';css.textContent=`
 #${LAUNCHER_ID}{position:fixed;z-index:2147483608;left:max(12px,env(safe-area-inset-left));bottom:calc(var(--cw-themed-nav-height,100px) + env(safe-area-inset-bottom) + 12px);display:grid;place-items:center;width:50px;height:50px;border-radius:16px;border:1px solid #ffe0a2;background:#ffe0a2;color:#271b30;font-size:24px;cursor:pointer;box-shadow:0 6px 18px #030421b0}
 #${PANEL_ID}{width:min(calc(100% - 24px),465px);max-height:calc(100% - 24px);box-sizing:border-box;padding:14px;border-radius:20px;border:1px solid #f5cf8b;background:radial-gradient(ellipse at 0 0,#383052,#19172a 55%);color:#fff7ed;font:16px/1.4 system-ui,sans-serif}
 #${LAUNCHER_ID}[hidden]{display:none}#${PANEL_ID}::backdrop{background:#060914bc}#${PANEL_ID} header{display:flex;align-items:center;justify-content:space-between;gap:8px}#${PANEL_ID} h2{margin:0}#${PANEL_ID} button{min-height:48px;min-width:48px;padding:5px 12px;border-radius:10px;border:1px solid #b0bdca;background:#262a48;color:#fff;cursor:pointer;font:650 1rem system-ui}#${PANEL_ID} button:focus-visible,#${LAUNCHER_ID}:focus-visible{outline:3px solid #ffcf84;outline-offset:2px}#${PANEL_ID} [data-radio-review]{background:#f5cf8b;color:#231d36}
 #${PANEL_ID} header h2{margin-inline-end:auto}#${PANEL_ID} [data-music-glyph]{display:grid;place-items:center;width:42px;height:42px;flex:none;border-radius:13px;background:#ffe0a2;color:#271b30;font-size:25px}#${PANEL_ID} [data-radio-review]{width:100%}#${PANEL_ID} li[data-radio-empty]{display:grid;justify-content:center;justify-items:center;text-align:center;padding:18px 10px;border:1px dashed #b7a4ce;color:#f6e6fa}#${PANEL_ID} [data-radio-empty] span[aria-hidden]{color:#ffe0a2;font-size:2rem}
 #${PANEL_ID} audio{width:100%}#${PANEL_ID} ul{list-style:none;padding:0}#${PANEL_ID} li{display:flex;gap:8px;justify-content:space-between;align-items:center;margin:5px 0;border:1px solid #a7acd86b;border-radius:10px;padding:5px 8px}#${PANEL_ID} span{overflow-wrap:anywhere}#${PANEL_ID} p:empty{display:none}
 `;document.head.append(css);
}
function ensure(){
 if(!document.body||!detectSystem())return false;
 style();
 if(!launcher?.isConnected){
  launcher=button('♫',()=>toggle());launcher.id=LAUNCHER_ID;launcher.setAttribute('aria-label','Open community music');launcher.setAttribute('aria-haspopup','dialog');launcher.setAttribute('aria-expanded','false');
  document.body.append(launcher);
 }
 if(!panel?.isConnected){
  panel=make('dialog');panel.id=PANEL_ID;panel.setAttribute('aria-labelledby','cw-radio-community-title');
  const header=make('header'),title=make('h2','My music');title.id='cw-radio-community-title';
  const glyph=make('span','♫');glyph.dataset.musicGlyph='';glyph.setAttribute('aria-hidden','true');
  header.append(glyph,title,button('Close',()=>close()));
  const explanation=make('p','Only community songs you add in Anarchadia appear here.');
  link=button('Review in Anarchadia',()=>{
   close(false);publish('civweave:playlist-governance-open',{mode:'personal-community'});
  });link.dataset.radioReview='';
  list=make('ul');list.setAttribute('aria-label','My approved songs');
  now=make('p');status=make('p');status.setAttribute('role','status');
  audio=make('audio');audio.controls=true;audio.hidden=true;audio.preload='none';audio.setAttribute('aria-label','Community song player');
  audio.addEventListener('ended',()=>{stop();audio.hidden=true});
  audio.addEventListener('error',()=>{if(playing)stop();audio.hidden=true;status.textContent='Couldn’t play that recording.'});
  panel.addEventListener('close',()=>{opened=false;launcher?.setAttribute('aria-expanded','false');if(restoreFocus)launcher?.focus({preventScroll:true})});
  panel.append(header,explanation,link,list,now,audio,status);document.body.append(panel);
 }
 launcher.hidden=!preferences().enabled;
 document.documentElement.dataset.civweaveRadioSurface='community-only-v1';
 return preferences().enabled;
}
function render(){
 if(!list)return;list.replaceChildren();
 if(!rows.length){
  const empty=make('li');empty.dataset.radioEmpty='';
  const glyph=make('span','♫');glyph.setAttribute('aria-hidden','true');
  empty.append(glyph,make('span',safeModeEnabled()?'No S.A.F.E.-reviewed songs yet.':'Your playlist is empty.'));list.append(empty);return;
 }
 for(const row of rows){
  const item=make('li'),label=make('span',row.title+' · '+row.artist);
  const play=button('Play',()=>void playTrack(row.id));play.dataset.radioTrackPlay=row.id;play.setAttribute('aria-label','Play '+row.title);
  item.append(label,play);list.append(item);
 }
}
function playable(row){return row&&typeof row.id==='string'&&typeof row.title==='string'&&typeof row.artist==='string'&&ALLOWED_AUDIO.has(row.mime)&&!row.url&&!row.audioUrl&&!row.sourceUrl&&!row.providerLinks&&(!safeModeEnabled()||row.safeApproved===true);}
async function update(){
 const epoch=++revisions,current=account();if(owner&&owner!==current){stop();if(audio)audio.hidden=true;rows=[];render()}owner=current;
 try{
  const next=(await act()?.personalMusicPlaylist?.()||[]).filter(playable);
  if(epoch!==revisions||current!==account())return false;
  if(playing&&!next.some(x=>x.id===playing)){stop();audio.hidden=true;}
  rows=next;render();return true;
 }catch{if(epoch===revisions){stop();if(audio)audio.hidden=true;rows=[];render()}return false}
}
async function playTrack(id){
 if(!ensure())return false;
 const my=account(),token=++actions;if(!await update()||token!==actions||my!==account())return false;
 if(!rows.some(x=>x.id===id))return false;
 try{
  const blob=await act()?.personalMusicAudio?.(id);
  if(token!==actions||my!==account()||!rows.some(x=>x.id===id)||!(blob instanceof Blob)||!ALLOWED_AUDIO.has(blob.type)||!blob.size)return false;
  stop();const playToken=actions;
  playing=id;objectUrl=URL.createObjectURL(blob);audio.src=objectUrl;audio.hidden=false;now.textContent=rows.find(x=>x.id===id).title;status.textContent='';
  await audio.play();
  return playToken===actions;
 }catch(error){
  if(error?.name==='NotAllowedError'&&playing===id&&my===account()){status.textContent='Tap Play on the audio controls.';return false;}
  if(token===actions||playing===id){stop();audio.hidden=true;status.textContent='Couldn’t play that recording.'}
  return false;
 }
}
function open(){
 if(!ensure())return false;restoreFocus=true;opened=true;if(!panel.open)panel.showModal();
 launcher.setAttribute('aria-expanded','true');void update();return true;
}
function close(restore=true){if(!panel?.open)return false;restoreFocus=restore;panel.close();opened=false;return true}
function toggle(){return opened?close():open()}
function refresh(){
 const enabled=ensure();if(!enabled){stop();if(audio)audio.hidden=true;close();return false;}
 if(owner!==account()||opened||playing)void update();return true;
}
const surface=Object.freeze({version:VERSION,open,close,toggle,refresh,detectSystem,safeModeEnabled,radioEnabled:()=>preferences().enabled,mode:()=> 'community',stations:registry,station:id=>registry[id]||null,tracksFor:()=>rows.slice(),playTrack});
globalThis.CivweaveRadioStationSurfaceV1=surface;
const legacy=Object.freeze({version:VERSION,revision:VERSION,registry,activeSystem:detectSystem,verifiedRadio:id=>registry[id]||null,autoRecommend:false,preferences,setEnabled,evaluate:async()=>({action:open()?'show':'suppress'}),start:refresh});
globalThis.CivweaveRadioRecommendationAgentV233=legacy;globalThis.CivweaveRadioRecommendationAgentV232=legacy;
function start(){
 if(started)return;started=true;refresh();
 for(const name of ['civweave:community-music:changed','civweave:system-route-changed','civweave:capacity-session-ready','civweave:capacity-session-cleared','civweave:passport-account','civweave:passport-account-linked','civweave:host-node-signed-out','civweave:host-node-selected','civweave:safe-mode-changed','storage','pageshow'])addEventListener(name,refresh);
 addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 addEventListener('pagehide',stop);
 addEventListener('civweave:radio-station-open-request',open);
 publish('civweave:radio-agent-ready',{version:VERSION});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
