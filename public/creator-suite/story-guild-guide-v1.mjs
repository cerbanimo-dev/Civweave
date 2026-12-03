const KEY='civweave.story-guild-guide.v1';
const ID=/^[A-Za-z0-9:_-]{1,180}$/;
const TASK=/^guild-task:[a-f0-9]{64}$/;
const ART='/app/assets/generated/cerbanimo-icons/';
const STEPS=[['🛡','Guild'],['✉','Ask'],['↻','Wait'],['✓','Reply']];
const $=id=>document.getElementById(id);
function selection(){
  const owner=globalThis.CivweaveHostNodeSessionV1;
  if(!owner)return null;
  const origin=owner.selectedOrigin();
  if(!origin)return null;
  let saved;try{saved=JSON.parse(localStorage.getItem(owner.selectionKey)||'{}')}catch{return null}
  const session=owner.sessionFor(saved?.nodeId||origin);
  if(!session||session.origin!==origin||!ID.test(session.nodeId)||!ID.test(session.userId))return null;
  return {origin,nodeId:session.nodeId,userId:session.userId,name:saved?.displayName||new URL(origin).hostname};
}
const same=(a,b)=>a&&b&&a.origin===b.origin&&a.nodeId===b.nodeId&&a.userId===b.userId;
const data=()=>{try{const value=JSON.parse(localStorage.getItem(KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}};
const key=(s,id)=>JSON.stringify([s.origin,s.nodeId,s.userId,id]);
function save(s,id,row){
  const store=data(),k=key(s,id);
  // Retain request receipts, never source text or feedback.
  const next=Object.fromEntries(Object.entries({...store,[k]:row}).slice(-100));
  localStorage.setItem(KEY,JSON.stringify(next));
}
async function taskId(guildId,userId,requestId){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${guildId}\n${userId}\ncreative-review\n${requestId}`));
  return 'guild-task:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export function installStoryGuildGuide({scene,back,solo,unlock}){
  let scope=null,guildId='',task=null,receipt=null,review=null,open=false,busy=false,epoch=0;
  const guide=$('guild-guide'),form=$('guild-request-form'),client=()=>globalThis.CivweaveGuildQuestsV1;
  const status=(message='')=>{$('guild-guide-status').textContent=message};
  const current=t=>open&&t===epoch&&same(scope,selection());
  function stage(name,title,art,index,{focus=true}={}){
    for(const part of guide.querySelectorAll('[data-guide-stage]'))part.hidden=part.dataset.guideStage!==name;
    $('guild-guide-title').textContent=title;
    const picture=$('guild-guide-picture');picture.src=ART+art;
    $('guild-guide-step').textContent=`Step ${index+1} of 4 · ${STEPS[index][1]}`;
    [...$('guild-guide-progress').children].forEach((li,i)=>{
      li.classList.toggle('reached',i<=index);
      if(i===index)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
    });
    if(focus)$('guild-guide-title').focus();
  }
  function setBusy(value){
    busy=value;
    for(const control of guide.querySelectorAll('button:not([data-guide-exit]), input, textarea'))control.disabled=value;
    guide.setAttribute('aria-busy',String(value));
  }
  function exit(fn){open=false;epoch++;scope=null;setBusy(false);guide.hidden=true;status();fn()}
  function showReceipt({focus=true}={}){
    if(task?.feedback&&task.status==='done'){
      $('guild-return-text').textContent=task.feedback.text;
      $('guild-return-author').textContent='From member '+task.feedback.authorUserId;
      stage('reply','Your feedback is here','state-completed.png',3,{focus});return;
    }
    const ended=['declined','cancelled'].includes(task?.status);
    $('guild-retry-draft').hidden=Boolean(task);
    $('guild-start-over').hidden=!ended;
    const wait=task?(ended?(task.status==='declined'?'The member declined.':'This request was cancelled.'):'On their phone: open Tasks in this Guild, then tap Write feedback.'): 'Send wasn’t confirmed. Check for a reply or reopen the unsent draft.';
    $('guild-wait-note').textContent=wait;
    stage('wait',ended?'Request closed':task?'Waiting for feedback':'Check your request','state-new-task.png',2,{focus});
  }
  async function check({focus=true}={}){
    if(busy||!receipt||!scope)return;
    const t=epoch, pinned=scope, id=receipt.id;setBusy(true);status('Checking the Guild…');
    try{
      const packet=await client().readTask(pinned.nodeId,id);
      if(!current(t))return;
      if(packet.guildId!==guildId||packet.task.kind!=='creative-review'||packet.task.senderUserId!==pinned.userId)throw new Error('That request is outside this Guild visit.');
      task=packet.task;status();showReceipt({focus});
    }catch(e){
      if(current(t)){status(e.status===404&&!task?'No request found yet. Retry the same request from your draft.':e.message);showReceipt({focus});}
    }finally{if(t===epoch)setBusy(false)}
  }
  async function connect(){
    if(busy)return;
    status();scope=selection();const t=epoch;
    const sessionOwner=globalThis.CivweaveHostNodeSessionV1;
    if(!scope&&sessionOwner?.selectedOrigin()){
      const before=sessionOwner.selectedOrigin();
      setBusy(true);
      try{await sessionOwner.ensureSelected()}catch(e){if(t===epoch)status(e.message)}
      finally{if(t===epoch)setBusy(false)}
      if(t!==epoch)return;
      if(sessionOwner.selectedOrigin()!==before)return resetScope();
      scope=selection();
    }
    const s=scope;
    if(!s||!client()){
      $('guild-login-link').hidden=false;status('Join or reconnect to a Guild, then come back here.');return;
    }
    $('guild-login-link').hidden=true;setBusy(true);
    let resume=false;
    try{
      const cap=await client().creativeCapability(s.nodeId);
      if(!current(t))return;
      guildId=cap.guildId;receipt=data()[key(s,scene().id)]||null;
      if(receipt&&(!TASK.test(receipt.id)||!ID.test(receipt.requestId)||receipt.guildId!==guildId))receipt=null;
      if(receipt){showReceipt();resume=true}
      else stage('edit','Ask one collaborator','state-new-task.png',1);
    }catch(e){if(current(t))status(e.status===404||e.status===405?'This Guild server needs the creative review update. Your scene stays here.':e.message)}
    finally{if(t===epoch)setBusy(false)}
    if(resume&&current(t))void check({focus:false});
  }
  function start(){
    const beat=scene();if(!beat?.id||beat.status!=='approved')return;
    epoch++;open=true;busy=false;scope=null;receipt=null;task=null;review=null;guildId='';
    form.reset();$('guild-review-title').value=$('guild-review-title').defaultValue;$('guild-excerpt').value=beat.synopsis?.length<=1200?beat.synopsis:'';
    guide.hidden=false;status();setBusy(false);
    const s=selection();$('guild-selected').textContent=s?s.name:'No Guild selected';
    $('guild-login-link').hidden=Boolean(s);
    stage('connect','Start with your Guild','state-ready-build.png',0);
  }
  for(const [mark,label] of STEPS){
    const li=document.createElement('li');li.textContent=mark;li.setAttribute('aria-label',label);$('guild-guide-progress').append(li);
  }
  $('guild-guide-connect').addEventListener('click',()=>void connect());
  form.addEventListener('submit',e=>{
    e.preventDefault();if(busy)return;
    if(!same(scope,selection()))return resetScope();
    const recipientUserId=$('guild-recipient').value.trim(), excerpt=$('guild-excerpt').value.trim(),prompt=$('guild-prompt').value.trim();
    if(!ID.test(recipientUserId)||recipientUserId===scope.userId||!excerpt||!prompt){status('Enter a different member’s ID, an excerpt, and one question.');return}
    review={recipientUserId,prompt,excerpt};
    $('guild-review-content').textContent=review.excerpt;
    $('guild-review-question').textContent=review.prompt;
    $('guild-review-recipient').textContent=recipientUserId;
    $('guild-review-scope').textContent=scope.name;
    status();stage('review','Check what you’ll share','state-new-task.png',1);
  });
  $('guild-review-back').addEventListener('click',()=>{status();stage('edit','Ask one collaborator','state-new-task.png',1)});
  $('guild-send').addEventListener('click',async()=>{
    if(busy||!review)return;
    if(!same(scope,selection()))return resetScope();
    const field=$('guild-review-title'),sceneTitle=field.value.trim();
    if(!sceneTitle||sceneTitle.length>140){status('Enter a shared title (up to 140 characters).');field.focus();return}
    const t=epoch,s=scope,beat=scene(),body={...review,sceneTitle},hadReceipt=Boolean(receipt);setBusy(true);status('Sending to your Guild…');
    try{
      if(!receipt){
        // Stable initial ID per scene keeps simultaneous tabs idempotent. A new
        // ID is generated only by the explicit restart after a closed request.
        const checkpoint=data()[key(s,beat.id)];
        const requestId=checkpoint?.guildId===guildId&&ID.test(checkpoint?.requestId)?checkpoint.requestId:beat.id;
        const id=await taskId(guildId,s.userId,requestId);
        if(!current(t))return;
        const next={id,requestId,guildId};save(s,beat.id,next);receipt=next;
      }
      if(!current(t))return;
      const packet=await client().requestCreative(s.nodeId,{...body,requestId:receipt.requestId});
      if(!current(t))return;
      if(packet.guildId!==guildId||packet.task.id!==receipt.id)throw new Error('The Guild did not confirm the request. Check before sending again.');
      task=packet.task;status();showReceipt();
    }catch(e){
      if(current(t)){
        if(receipt && !hadReceipt && [400,403,404].includes(e.status)){
          // A clean rejection never created a request. Allow fixing an invalid member.
          try{save(s,beat.id,{guildId,requestId:receipt.requestId});receipt=null}catch{}
          stage('edit','Ask one collaborator','state-new-task.png',1);
        }else if(receipt)showReceipt();
        status(e.message);
      }
    }finally{if(t===epoch)setBusy(false)}
  });
  $('guild-check').addEventListener('click',()=>void check());
  $('guild-retry-draft').addEventListener('click',()=>{status();stage('edit','Ask one collaborator','state-new-task.png',1)});
  $('guild-start-over').addEventListener('click',()=>{
    try{if(!same(scope,selection()))return resetScope();save(scope,scene().id,{guildId,requestId:crypto.randomUUID()});start()}catch{status('Could not save local progress.')}
  });
  $('guild-read-done').addEventListener('click',()=>{
    if(!same(scope,selection()))return resetScope();
    if(!receipt||!task?.feedback||task.status!=='done')return;
    try{save(scope,scene().id,{...receipt,complete:true});exit(unlock)}catch{status('Could not save local progress.')}
  });
  $('guild-guide-back').addEventListener('click',()=>exit(back));
  $('guild-guide-solo').addEventListener('click',()=>exit(solo));
  function resetScope(){if(open){start();status('Your Guild changed. Confirm where to continue. If a send was in progress, check it in the original Guild.');}}
  window.addEventListener('storage',e=>{if(!e.key||['civweave.host-node.selection.v1','civweave.host-capacity.sessions.v1','civweave.host-node.signed-out.v1'].includes(e.key))if(open&&scope&&!same(scope,selection()))resetScope()});
  for(const event of ['civweave:host-node-selected','civweave:capacity-session-cleared'])window.addEventListener(event,()=>{if(open&&scope&&!same(scope,selection()))resetScope()});
  return {start,reconnect:connect,canResume(){const s=selection();return Boolean(s&&scene()?.id&&TASK.test(data()[key(s,scene().id)]?.id))},complete(){const s=selection();if(!s)return false;const prefix=key(s,'').slice(0,-3);return Object.entries(data()).some(([k,row])=>k.startsWith(prefix)&&row?.complete===true)}};
}
