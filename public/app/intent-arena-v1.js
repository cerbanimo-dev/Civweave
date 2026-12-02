(()=>{
'use strict';
const KEY='civweave.intent-arena.seen.v1';
const CAST=Object.freeze([
  ['civweave','Weaveling','weaveling','#a6f5db'],['living-school','Moss','moss','#c4ed7a'],
  ['cerbanimo','Kamiya','kamiya','#e5b7ff'],['fellowfare','Rook','rook','#ffd693'],['anarchadia','Merlin','merlin','#ffabd8']
].map(Object.freeze));
const TILES=Object.freeze([
  ['track','Track','Track a Quest and see progress','civweave','quest','/app/assets/generated/civweave-navigation-icons/civweave-route.png'],
  ['learn','Learn','Learn with Moss','living-school','continue','/app/services/living-school/visual-assets/wave2/icons/lesson-book.png'],
  ['do','Do','Make and do work with Kamiya','cerbanimo','mission-room','/app/assets/generated/cerbanimo-icons/state-new-task.png'],
  ['give','Give / Receive','Give or receive in FellowFare','fellowfare','market','/app/assets/generated/fellowfare-assets-2/favorites-pinboard.png'],
  ['participate','Participate','Participate in Anarchadia','anarchadia','proposals','/app/assets/map-symbol-v1.png'],
  ['play','Play','Open the selected guide’s Arcade','civweave','arcade','/app/assets/generated/civweave-navigation-icons/arcade-play.png']
].map(Object.freeze));
const narrate='Track a Quest. Learn with Moss. Do work with Kamiya. Give or receive in FellowFare. Participate in Anarchadia. Play in the Arcade.';
function tiles({choose=false}={}){
  return '<div class="cw-intent-tiles" role="group" aria-label="Choose what to do">'+TILES.map(([id,label,description,,,art])=>
    '<button type="button" data-cw-intent="'+id+'" aria-label="'+description+'"'+(choose?' aria-pressed="false"':'')+'><img src="'+art+'" alt="" width="64" height="64"><span>'+label+'</span></button>'
  ).join('')+'</div>';
}
function act(id,guide='civweave'){
  const row=TILES.find(item=>item[0]===id);
  if(!row)return false; // No intent leaves Weaveling home as-is.
  const system=id==='play'&&CAST.some(item=>item[0]===guide)?guide:row[3];
  let nav=globalThis.CivweaveFamilyNavigationV178;
  try{nav ||= window.parent?.CivweaveFamilyNavigationV178}catch{}
  return Boolean(nav?.activateFeature?.(system,row[4]));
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
    if(sessionStorage.getItem(KEY)==='1')return false;
    return true;
  }catch{return false}
}
let mounted=null;
function open({automatic=false,returnFocus=document.activeElement}={}){
  if(mounted?.open)return false;
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return false;
  dialog.className='cw-intent-arena';
  dialog.setAttribute('aria-labelledby','cw-arena-title');
  dialog.innerHTML='<article class="cw-arena-panel"><header class="cw-arena-head"><div><span class="cw-arena-kicker">CIVWEAVE · PRACTICE ROUND</span><h2 id="cw-arena-title">Choose your guide</h2></div><button type="button" data-arena-skip aria-label="Skip intro">Skip</button></header>'
    +'<div class="cw-arena-loader" role="status" aria-label="Loading Civweave"><span></span><small>Opening the world</small></div>'
    +'<section class="cw-arena-select" aria-label="Guide selection"><div class="cw-arena-cast">'+CAST.map(([id,name,key,color])=>'<button type="button" data-arena-guide="'+id+'" style="--fighter-accent:'+color+'"><img width="108" height="108" src="/app/assets/ai/'+key+'.png" alt=""><span>'+name+'</span></button>').join('')+'</div><button type="button" class="cw-arena-default" data-arena-guide="civweave">Start with Weaveling</button></section>'
    +'<section class="cw-arena-round" hidden><div class="cw-arena-intent">'+tiles({choose:true})+'</div>'
    +'<div class="cw-arena-stage" aria-hidden="true"><b class="cw-arena-player"></b><b class="cw-arena-opponent">Lari</b><div class="cw-arena-fighter"></div><div class="cw-arena-lari"></div><i class="cw-arena-spark">✦</i></div>'
    +'<div class="cw-arena-clock"><output aria-label="Countdown" aria-live="off" data-arena-clock>10</output><span role="status" data-arena-announcer></span><button type="button" data-arena-pause aria-pressed="false">Pause</button><button type="button" data-arena-go>Go now</button></div></section></article>';
  document.body.append(dialog);
  try{dialog.showModal()}catch{dialog.remove();return false}
  mounted=dialog;
  if(automatic)try{sessionStorage.setItem(KEY,'1')}catch{}
  const q=selector=>dialog.querySelector(selector);
  const timer=q('[data-arena-clock]'),announcer=q('[data-arena-announcer]'),pause=q('[data-arena-pause]');
  let guide='civweave',intent='',phase='choose',remaining=10000,previous=null,paused=false,frame=0,goTimer=0,listening=false,didAct=false;
  const loadDone=()=>{const row=q('.cw-arena-loader');if(row){row.hidden=true;row.removeAttribute('aria-label')}};
  const ready=()=>!!globalThis.CivweaveFamilyNavigationV178?.activateFeature;
  if(document.readyState==='complete')loadDone();else window.addEventListener('load',loadDone,{once:true});
  function stop(){
    cancelAnimationFrame(frame);clearTimeout(goTimer);
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('load',loadDone);
    window.removeEventListener('pagehide',onLeave);
    window.removeEventListener('civweave:working-campus-runtime-ready',apply);
    if(listening)document.removeEventListener('DOMContentLoaded',apply);
  }
  function close(){
    if(phase==='closed')return;
    phase='closed';stop();dialog.close();dialog.remove();mounted=null;
    if(returnFocus?.isConnected&&returnFocus!==document.body)returnFocus.focus({preventScroll:true});
    else document.querySelector('#brand-home')?.focus({preventScroll:true});
  }
  function onLeave(){close()}
  function apply(){
    if(phase!=='go'||didAct||(intent&&!ready()))return;
    didAct=true;
    close();
    if(intent)act(intent,guide);
  }
  function finish(){
    if(phase!=='round')return;
    phase='go';cancelAnimationFrame(frame);dialog.dataset.arenaMotion='off';
    q('[data-arena-pause]').disabled=true;q('[data-arena-go]').disabled=true;
    timer.textContent='Round 1, Go!';announcer.textContent='Round 1, Go!';
    // Keep the cue visible before releasing the native dialog. Slow boot falls
    // back to the home screen instead of holding navigation indefinitely.
    goTimer=setTimeout(()=>{
      if(ready()||!intent){apply();return}
      listening=true;
      document.addEventListener('DOMContentLoaded',apply,{once:true});
      window.addEventListener('civweave:working-campus-runtime-ready',apply);
      goTimer=setTimeout(close,1500);
    },780);
  }
  function renderClock(){const number=Math.max(1,Math.ceil(remaining/1000));if(timer.textContent!==String(number))timer.textContent=String(number)}
  function tick(now){
    if(phase!=='round'||paused||document.hidden)return;
    if(previous!==null)remaining-=now-previous;
    previous=now;
    if(remaining<=0){finish();return}
    renderClock();frame=requestAnimationFrame(tick);
  }
  function syncClock(){
    cancelAnimationFrame(frame);previous=null;
    const running=phase==='round'&&!paused&&!document.hidden;
    dialog.dataset.arenaMotion=running?'on':'off';
    if(running)frame=requestAnimationFrame(tick);
  }
  function visibility(){syncClock()}
  function choose(id){
    const fighter=CAST.find(row=>row[0]===id);if(!fighter||phase!=='choose')return;
    guide=id;phase='round';q('#cw-arena-title').textContent='Choose your path';
    q('.cw-arena-select').hidden=true;q('.cw-arena-round').hidden=false;
    q('.cw-arena-player').textContent=fighter[1];
    q('.cw-arena-stage').style.setProperty('--fighter-accent',fighter[3]);
    q('.cw-arena-fighter').style.setProperty('--fighter-sheet','url("/app/assets/ai/'+fighter[2]+'-review-sprites-v1.png")');
    announcer.textContent='Choose a path, pause, or go now.';
    q('[data-cw-intent]')?.focus();syncClock();
  }
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',onLeave,{once:true});
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  dialog.addEventListener('click',event=>{
    const control=event.target.closest('button');
    if(!control)return;
    if(control.matches('[data-arena-skip]')){close();return}
    if(control.dataset.arenaGuide){choose(control.dataset.arenaGuide);return}
    if(phase!=='round')return;
    if(control.dataset.cwIntent){intent=intent===control.dataset.cwIntent?'':control.dataset.cwIntent;q('.cw-intent-tiles').querySelectorAll('[data-cw-intent]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.cwIntent===intent)));return}
    if(control.matches('[data-arena-pause]')){paused=!paused;pause.textContent=paused?'Resume':'Pause';pause.setAttribute('aria-pressed',String(paused));syncClock();return}
    if(control.matches('[data-arena-go]'))finish();
  });
  q('[data-arena-guide]')?.focus();
  return true;
}
globalThis.CivweaveIntentArenaV1=Object.freeze({version:'1.0.0',open,tiles,act,narrate});
if(coldDoor())open({automatic:true});
})();
