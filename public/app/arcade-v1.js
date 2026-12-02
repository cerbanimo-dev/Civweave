(()=>{
'use strict';
if(globalThis.CivweaveArcadeV1)return;

const VERSION='1.0.2',ID='cw-arcade-v1',PREFIX='civweave.arcade.session.v1:',SCHEMA='civweave.arcade-session.v1';
// The standard single-module Living School completion grant is fixed at
// 10 Acorns in CivweaveBasicValueV1.guide.learning. Exclude validation bonuses.
const FEE_POLICY='either-10-acorns-or-1-button-v1';
const FEE_OPTIONS=Object.freeze({
 button:Object.freeze({asset:'button',amount:1,field:'buttons',label:'1 Button'}),
 acorn:Object.freeze({asset:'acorn',amount:10,field:'acorns',label:'10 Acorns'})
});
const PRICE_TEXT='1 Button or 10 Acorns';
const ownsFee=asset=>Object.prototype.hasOwnProperty.call(FEE_OPTIONS,asset);
const canPay=(balance,asset)=>ownsFee(asset)&&Number(balance[FEE_OPTIONS[asset].field])>=FEE_OPTIONS[asset].amount;
const ART=Object.freeze({
 acorn:'/app/services/living-school/visual-assets/wave2/rewards/xp-acorn.png',
 button:'/app/assets/generated/fellowfare-assets/button-brass.png',
 play:'/app/assets/generated/civweave-navigation-icons/arcade-play.png',
 close:'/app/assets/generated/cerbanimo-icons-2/close.png'
});
const THEMES=Object.freeze({
 civweave:{guide:'Weaveling',label:'Civweave',accent:'#bcefe5',art:'/app/assets/ai/weaveling.png'},
 'living-school':{guide:'Moss',label:'Living School',accent:'#b9e58c',art:'/app/assets/ai/moss.png'},
 cerbanimo:{guide:'Kamiya',label:'Cerbanimo',accent:'#e4a2ff',art:'/app/assets/ai/kamiya.png'},
 fellowfare:{guide:'Rook',label:'FellowFare',accent:'#ffd385',art:'/app/assets/ai/rook.png'},
 anarchadia:{guide:'Merlin',label:'Anarchadia',accent:'#ffabd1',art:'/app/assets/ai/merlin.png'}
});
const TILES=Object.freeze([['✦','Star'],['❀','Flower'],['☾','Moon'],['◆','Gem'],['☀','Sun'],['♥','Heart']]);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const copy=value=>JSON.parse(JSON.stringify(value)),now=()=>new Date().toISOString();
const account=()=>String(document.documentElement?.dataset.passportAccountId||document.body?.dataset.passportAccountId||'passport:local').trim().slice(0,180);
const storageKey=(accountId,system)=>`${PREFIX}${encodeURIComponent(accountId)}:${system}`;
const feeKey=session=>`arcade:${session.accountId}:${session.id}`;
const ledger=()=>globalThis.CivweaveCanonicalRewardsV2;
let dialog=null,system='',openedAccount='',returnFocus=null,busy=false,message='',narrationText='',selectedCurrency='';

function readSession(accountId,lane){
 const raw=localStorage.getItem(storageKey(accountId,lane));if(!raw)return null;
 let session;try{if(raw.length>12000)throw Error();session=JSON.parse(raw)}catch{throw Error('This saved round could not be read. It has been kept on this device.');}
 const indices=rows=>Array.isArray(rows)&&rows.length<=12&&new Set(rows).size===rows.length&&rows.every(index=>Number.isInteger(index)&&index>=0&&index<12);
 const cards=session?.cards,matched=session?.matched,revealed=session?.revealed;
 if(session?.schema!==SCHEMA||session.accountId!==accountId||session.system!==lane||!/^arcade:[a-z0-9-]{1,80}$/i.test(session.id||'')||
   !['pending','playing','complete'].includes(session.status)||!Array.isArray(cards)||cards.length!==12||cards.some(value=>!Number.isInteger(value)||value<0||value>5)||
   TILES.some((_,value)=>cards.filter(card=>card===value).length!==2)||!indices(matched)||!indices(revealed)||revealed.length>2||revealed.some(index=>matched.includes(index))||
   TILES.some((_,value)=>![0,2].includes(matched.filter(index=>cards[index]===value).length))||!Number.isInteger(session.moves)||session.moves<0||session.moves>100000||
   (session.fee!==undefined&&(!ownsFee(session.fee?.asset)||session.fee.policy!==FEE_POLICY||session.fee.amount!==FEE_OPTIONS[session.fee.asset].amount))||
   (session.status==='complete'&&matched.length!==12)||(session.status==='pending'&&(matched.length||revealed.length||session.moves)))throw Error('This saved round is incomplete. It has been kept on this device.');
 return session;
}
function saveSession(session){session.updatedAt=now();localStorage.setItem(storageKey(session.accountId,session.system),JSON.stringify(session));return session}
function feeReceipt(session){
 if(!session)return null;
 const entries=ledger()?.readLedger?.().entries||[];
 const rows=['acorn','button'].map(assetType=>entries.find(entry=>entry.sourceKey===`${feeKey(session)}:${assetType}`));
 if(rows.every(row=>!row))return null;
 const valid=(entry,asset,amount,policy)=>entry&&entry.operation==='burn'&&entry.amount===amount&&entry.accountId===session.accountId&&entry.sourceId===session.id&&entry.sourceKind==='arcade'&&entry.assetType===asset&&entry.metadata?.system===session.system&&entry.metadata?.feePolicy===policy;
 if(session.fee){
  const {asset,amount,policy}=session.fee,i=asset==='acorn'?0:1;
  if(!rows[1-i]&&valid(rows[i],asset,amount,policy))return [rows[i]];
 }else if(valid(rows[0],'acorn',1,undefined)&&valid(rows[1],'button',1,undefined))return rows;
 throw Error('This round’s entry receipt could not be confirmed. Your balance has not been changed.');
}
function shuffledCards(){
 const cards=[0,1,2,3,4,5,0,1,2,3,4,5],random=new Uint32Array(1);
 for(let i=cards.length-1;i>0;i--){crypto.getRandomValues(random);const j=random[0]%(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}
 return cards;
}
function newSession(accountId,lane){return{schema:SCHEMA,id:`arcade:${crypto.randomUUID()}`,accountId,system:lane,game:'memory-pairs',status:'pending',cards:shuffledCards(),matched:[],revealed:[],moves:0,createdAt:now(),updatedAt:now()}}
function assertAccount(accountId){if(account()!==accountId)throw Error('Your account changed. Close the arcade and open it again.');}
function locked(accountId,lane,operation){
 if(typeof navigator.locks?.request!=='function')return Promise.reject(Error('Paid play is unavailable in this browser. Your balance is unchanged.'));
 return navigator.locks.request(storageKey(accountId,lane),{mode:'exclusive'},operation);
}
function emit(name,lane){dispatchEvent(new CustomEvent(name,{detail:{system:lane}}))}
function voiceReader(){
 try{
  const owner=globalThis.CivweaveFamilyNavigationV178;
  if(typeof owner?.readAloud==='function')return owner.readAloud.bind(owner);
  const parent=globalThis.parent;
  if(parent&&parent!==globalThis&&parent.location.origin===location.origin&&typeof parent.CivweaveFamilyNavigationV178?.readAloud==='function')return parent.CivweaveFamilyNavigationV178.readAloud.bind(parent.CivweaveFamilyNavigationV178);
 }catch{}
 return null;
}
async function readInstructions(){
 const reader=voiceReader(),lane=system;if(!reader||!lane)return false;
 try{if(await reader(narrationText,{guide:lane})!==false)return true}catch{}
 if(system===lane){message='Voice is unavailable on this device.';render()}
 return false;
}
function ensureDialog(){
 if(dialog?.isConnected)return dialog;
 dialog=document.createElement('dialog');dialog.id=ID;dialog.setAttribute('aria-labelledby','cw-arcade-title');dialog.setAttribute('aria-describedby','cw-arcade-instructions');
 dialog.innerHTML=`<div class="cw-arcade-grip" aria-hidden="true"></div><button type="button" class="cw-arcade-close" data-arcade-action="close" aria-label="Close arcade"><img src="${ART.close}" alt=""></button><div data-arcade-content></div>`;
 dialog.addEventListener('click',event=>{
  const control=event.target.closest?.('[data-arcade-action]');
  const action=control?.dataset.arcadeAction;
  if(action==='close'){close();return}
  if(action==='start'){void startRound(control.dataset.arcadeCurrency);return}
  if(action==='currency'&&!busy&&ownsFee(control.dataset.arcadeCurrency)){
   selectedCurrency=control.dataset.arcadeCurrency;render();
   dialog.querySelector(`[data-arcade-action="currency"][data-arcade-currency="${selectedCurrency}"]`)?.focus({preventScroll:true});return;
  }
  if(action==='listen'){void readInstructions();return}
  const card=event.target.closest?.('[data-arcade-card]');if(card)void flipCard(Number(card.dataset.arcadeCard));
 });
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
 // Native close events are queued. A prior dialog close must not clear a round
 // that has already been reopened in this same presentation root.
 dialog.addEventListener('close',()=>{if(!dialog.open)finishClose()});
 document.body.append(dialog);return dialog;
}
function finishClose(){
 if(!system)return;const previous=system;system='';openedAccount='';message='';
 if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;
 emit('civweave:arcade-closed',previous);
}
function close(){if(!dialog?.open)return false;dialog.close();finishClose();return true}
function open(lane,{returnFocus:target=document.activeElement}={}){
 if(!Object.prototype.hasOwnProperty.call(THEMES,lane)||busy)return false;
 ensureDialog();
 if(system&&!dialog.open)finishClose();
 if(dialog.open&&system!==lane)close();
 system=lane;openedAccount=account();returnFocus=target;message='';selectedCurrency='';render();
 if(!dialog.open)dialog.showModal();
 const start=dialog.querySelector('[data-arcade-action="start"]');
 (start&&!start.disabled?start:dialog.querySelector('[data-arcade-action="close"]'))?.focus({preventScroll:true});
 emit('civweave:arcade-opened',lane);return true;
}
function render({focusCard=null}={}){
 if(!system||!dialog)return;
 const theme=THEMES[system],content=dialog.querySelector('[data-arcade-content]');
 dialog.dataset.system=system;dialog.style.setProperty('--arcade-accent',theme.accent);content.setAttribute('aria-busy',String(busy));
 let session=null,receipt=null,problem='',balance={acorns:0,buttons:0};
 try{assertAccount(openedAccount);session=readSession(openedAccount,system);receipt=feeReceipt(session);balance=ledger()?.project?.(undefined,{accountId:openedAccount})||balance}catch(error){problem=error.message}
 const paid=Boolean(receipt),playing=paid&&session?.status!=='pending',complete=playing&&session.status==='complete';
 const available=typeof ledger()?.burnBundle==='function'&&ledger()?.lockingAvailable?.()===true;
 const currency=selectedCurrency||(canPay(balance,'button')?'button':canPay(balance,'acorn')?'acorn':'button');
 const enough=canPay(balance,currency), either=canPay(balance,'acorn')||canPay(balance,'button');
 const resumePaid=paid&&session?.status==='pending';
 const entryLabel=resumePaid?'Resume paid round. No extra charge.':`${complete?'Another round.':'Play.'} Spend ${FEE_OPTIONS[currency].label}.`;
 const unavailable=!available?'Paid play is unavailable in this browser. Your balance is unchanged.':!either?`You need ${PRICE_TEXT} to enter. Your progress through learning and work builds your balance.`:'';
 const status=problem||message||(complete?'All six pairs found. Nicely played.':playing?session.revealed.length===2?'Different cards. Choose another tile to keep going.':'Find the pairs, at your own pace.':paid?'Your entry is paid. Resume this round at no extra cost.':unavailable||'Pick one currency and press Play.');
 const instructions=`Turn over two tiles. Find all six pairs. ${paid&&!complete?'Entry paid. Resume this round without spending again.':`Choose ${PRICE_TEXT}, then press Play. Only the selected currency is spent.`} Matching tiles does not award currency.`;
 const visibleStatus=problem||message||(!playing&&!paid&&unavailable?available?'Not enough yet':'Unavailable':'');
 narrationText=`${theme.guide}'s memory match. ${instructions} Your balance is ${balance.acorns} Acorns and ${balance.buttons} Buttons. ${status}`;
 content.innerHTML=`<header class="cw-arcade-head"><img class="cw-arcade-guide" src="${theme.art}" alt=""><div><h2 id="cw-arcade-title">Memory match</h2><p class="cw-arcade-eyebrow">${theme.guide}</p></div><button type="button" class="cw-arcade-listen" data-arcade-action="listen" aria-label="Hear game instructions and entry cost"${voiceReader()?'':' hidden'}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header><p id="cw-arcade-instructions" class="cw-arcade-sr-only">${esc(instructions)}</p>
  ${problem?'':`<div class="cw-arcade-balance" aria-label="Your current balance: ${esc(balance.acorns)} Acorns and ${esc(balance.buttons)} Buttons"><span><img src="${ART.acorn}" alt="Acorns"><b>${esc(balance.acorns)}</b></span><span><img src="${ART.button}" alt="Buttons"><b>${esc(balance.buttons)}</b></span>${paid&&!complete?'<span class="cw-arcade-paid"><i aria-hidden="true">✓</i><span class="cw-arcade-sr-only">Entry paid</span></span>':''}</div>`}
  ${!problem&&playing?`<div class="cw-arcade-round"><span aria-label="${session.matched.length/2} of 6 pairs matched"><i aria-hidden="true">✦✦</i> ${session.matched.length/2} / 6</span><span aria-label="${session.moves} turns"><i aria-hidden="true">↻</i> ${session.moves}</span></div><div class="cw-arcade-board" role="group" aria-label="Memory tiles">${session.cards.map((value,index)=>{
   const matched=session.matched.includes(index),shown=matched||session.revealed.includes(index),[symbol,label]=TILES[value];
   return`<button type="button" class="cw-arcade-tile${shown?' is-revealed':''}${matched?' is-matched':''}" data-arcade-card="${index}" aria-label="Card ${index+1}, ${shown?label:'face down'}${matched?', matched':''}"${busy||matched||session.revealed.includes(index)?' disabled':''}><span aria-hidden="true">${shown?symbol:'✧'}</span>${matched?'<small aria-hidden="true">✓</small>':''}</button>`;
  }).join('')}</div>`:!problem?'<div class="cw-arcade-preview" aria-hidden="true"><span>✦</span><b>=</b><span>✦</span></div>':''}
  <p class="${visibleStatus?'cw-arcade-status has-message':'cw-arcade-sr-only'}" role="status" aria-live="polite">${esc(visibleStatus||status)}${visibleStatus&&visibleStatus!==status?`<span class="cw-arcade-sr-only"> ${esc(status)}</span>`:''}</p>
  ${!problem&&(!playing||complete)?`<div class="cw-arcade-entry-cost" data-arcade-entry-cost role="group" aria-label="${resumePaid?'Entry paid. No extra charge.':`Choose ${PRICE_TEXT}. No currency prizes.`}">${resumePaid?'<span class="cw-arcade-resume" aria-hidden="true">✓</span><span>Paid</span>':['button','acorn'].map(asset=>{const option=FEE_OPTIONS[asset];return `<button type="button" data-arcade-cost="${asset}" data-arcade-action="currency" data-arcade-currency="${asset}" aria-pressed="${currency===asset}" aria-label="${option.label}"${busy||!canPay(balance,asset)?' disabled':''}><i aria-hidden="true">${currency===asset?'✓':'○'}</i><b>${option.amount}</b><img src="${ART[asset]}" alt=""></button>`}).join('<i aria-hidden="true">or</i>')}</div><button type="button" class="cw-arcade-start" data-arcade-action="start" data-arcade-currency="${resumePaid?'':currency}" aria-label="${esc(busy?'Saving your round':entryLabel)}"${busy||!available||(!resumePaid&&!enough)?' disabled':''}><img src="${ART.play}" alt=""><span>${resumePaid?'Resume':'Play'}</span></button>${resumePaid?'':'<p class="cw-arcade-note">No prizes</p>'}`:''}
  ${!problem&&playing&&!complete?'<p class="cw-arcade-sr-only">Round saved on this device. Close whenever you need to.</p>':''}`;
 if(focusCard!==null){const selected=content.querySelector(`[data-arcade-card="${focusCard}"]`);(selected&&!selected.disabled?selected:content.querySelector('[data-arcade-card]:not(:disabled)')||content.querySelector('[data-arcade-action="start"]'))?.focus({preventScroll:true})}
}
async function startRound(currency){
 if(busy||!system)return;const lane=system,accountId=openedAccount;busy=true;message='';render();
 try{
  assertAccount(accountId);
  await locked(accountId,lane,async()=>{
   assertAccount(accountId);if(typeof ledger()?.burnBundle!=='function')throw Error('The arcade is still loading. Try again in a moment.');
   let session=readSession(accountId,lane);
   let receipt=feeReceipt(session);
   if(session&&session.status!=='pending'&&!receipt)throw Error('This round’s entry receipt could not be confirmed. Your balance has not been changed.');
   if(!session||session.status==='complete'||!receipt){
    if(!ownsFee(currency))throw Error('No paid round to resume. Pick a currency to play.');
    const option=FEE_OPTIONS[currency],balance=ledger().project(undefined,{accountId});
    if(!canPay(balance,currency))throw Error(`You need ${option.label} for this choice.`);
    if(!session||session.status==='complete')session=newSession(accountId,lane);
    session.fee={asset:option.asset,amount:option.amount,policy:FEE_POLICY};
    saveSession(session);
    await ledger().burnBundle({[option.field]:option.amount},{accountId,sourceSystem:lane,sourceKind:'arcade',sourceId:session.id,sourceKey:feeKey(session),metadata:{game:'memory-pairs',system:lane,feePolicy:FEE_POLICY}});
    receipt=feeReceipt(session);
    if(!receipt)throw Error('No paid receipt was found. Try again.');
   }
   session.status='playing';session.receiptIds=receipt.map(entry=>entry.id);saveSession(session);
  });
 }catch(error){
  message=String(error.message||'This round could not start. Try again.');
  try{const saved=readSession(accountId,lane);if(saved&&feeReceipt(saved))message=`Your entry is paid and the round is saved. Resume to continue. ${message}`}catch{}
 }finally{busy=false;if(system===lane)render({focusCard:0})}
}
async function flipCard(index){
 if(busy||!system||!Number.isInteger(index)||index<0||index>=12)return;
 const lane=system,accountId=openedAccount;busy=true;message='';render();
 try{
  assertAccount(accountId);
  await locked(accountId,lane,async()=>{
   assertAccount(accountId);const session=readSession(accountId,lane);
   if(!session||session.status!=='playing'||!feeReceipt(session))throw Error('Open your saved round again to continue.');
   if(session.matched.includes(index))return;
   if(session.revealed.length===2)session.revealed=[];
   if(session.revealed.includes(index))return;
   session.revealed.push(index);
   if(session.revealed.length===2){
    session.moves++;const [a,b]=session.revealed;
    if(session.cards[a]===session.cards[b]){session.matched.push(a,b);session.revealed=[]}
    if(session.matched.length===12)session.status='complete';
   }
   saveSession(session);
  });
 }catch(error){message=String(error.message||'Your move could not be saved. Try again.')}
 finally{busy=false;if(system===lane)render({focusCard:index})}
}

globalThis.CivweaveArcadeV1=Object.freeze({version:VERSION,open,close,snapshot:lane=>Object.prototype.hasOwnProperty.call(THEMES,lane)?copy(readSession(account(),lane)):null});
addEventListener('civweave:canonical-rewards-changed',()=>{if(dialog?.open&&!busy)render()});
addEventListener('storage',event=>{if(dialog?.open&&!busy&&(event.key===ledger()?.storageKey||event.key===storageKey(openedAccount,system)))render()});
})();

