(()=>{
'use strict';
if(globalThis.CivweaveFulfillmentEconomyV2)return;

const VERSION='2.1.0-activity-only';
const SCHEMA='civweave.fulfillment-economy.v2';
const STATE_KEY='civweave.fulfillment-economy.v1';
const MARKET_KEY='fellowfare.marketplace.v2';
const REWARD_PER_QUEST=5;
const ASSETS={acorns:{ledger:'acorn',symbol:'🌰',label:'Acorns'},buttons:{ledger:'button',symbol:'🔘',label:'Buttons'}};
const now=()=>new Date().toISOString();
const clean=(value,max=4000)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const parse=(value,fallback)=>{try{return JSON.parse(value)??fallback}catch{return fallback}};
const copy=value=>JSON.parse(JSON.stringify(value));
const localDay=()=>{const d=new Date(),y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return`${y}-${m}-${day}`};
const hash=value=>{let h=2166136261;for(const c of String(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};

const QUEST_POOL=Object.freeze([
  {id:'finish-learning-module',bucket:'progress',event:'learning_complete',target:1,title:'Finish a learning module',rewardAsset:'acorns',noBalance:true},
  {id:'finish-cerbanimo-quest',bucket:'progress',event:'cerbanimo_quest_complete',target:1,title:'Finish a Cerbanimo quest',rewardAsset:'buttons',noBalance:true},
  {id:'help-someone-learn',bucket:'progress',event:'teaching_complete',target:1,title:'Help someone finish a learning activity',rewardAsset:'acorns',noBalance:true},
  {id:'complete-service-arrangement',bucket:'fulfillment',event:'service_complete',target:1,title:'Complete a service arrangement',rewardAsset:'buttons',noBalance:true},
  {id:'post-need',bucket:'community',event:'post_need',target:1,title:'Post a need',rewardAsset:'acorns',noBalance:true},
  {id:'post-offering',bucket:'community',event:'post_offering',target:1,title:'Post an offering',rewardAsset:'buttons',noBalance:true},
  {id:'answer-need',bucket:'community',event:'answer_need',target:1,title:'Respond to a community need',rewardAsset:'buttons',noBalance:true},
  {id:'validate-contribution',bucket:'community',event:'validate_contribution',target:1,title:'Validate a contribution',rewardAsset:'buttons',noBalance:true},
  {id:'contribute-project-resource',bucket:'community',event:'project_resource',target:1,title:'Contribute a useful project resource',rewardAsset:'acorns',noBalance:true}
]);

function emptyState(){return{schema:'civweave.fulfillment-economy.v1',version:2,lifetimeFulfilled:{acorns:0,buttons:0},days:{},activities:[],seenActivityKeys:[],seenListingIds:[],seenLearningSourceIds:[],contributions:[],migration:{},updatedAt:now()}}
function readState(){const raw=parse(localStorage.getItem(STATE_KEY),null);if(raw?.schema!=='civweave.fulfillment-economy.v1')return emptyState();const state={...emptyState(),...raw};state.lifetimeFulfilled={...emptyState().lifetimeFulfilled,...(raw.lifetimeFulfilled||{})};state.days=raw.days&&typeof raw.days==='object'?raw.days:{};state.activities=Array.isArray(raw.activities)?raw.activities:[];state.seenActivityKeys=Array.isArray(raw.seenActivityKeys)?raw.seenActivityKeys:[];state.seenListingIds=Array.isArray(raw.seenListingIds)?raw.seenListingIds:[];state.seenLearningSourceIds=Array.isArray(raw.seenLearningSourceIds)?raw.seenLearningSourceIds:[];state.contributions=Array.isArray(raw.contributions)?raw.contributions:[];return state}
let state=readState();
function writeState(reason='update'){state.updatedAt=now();state.activities=state.activities.slice(-1000);state.seenActivityKeys=state.seenActivityKeys.slice(-2500);state.seenListingIds=state.seenListingIds.slice(-2500);state.seenLearningSourceIds=state.seenLearningSourceIds.slice(-2500);state.contributions=state.contributions.slice(-1000);localStorage.setItem(STATE_KEY,JSON.stringify(state));try{dispatchEvent(new CustomEvent('civweave:fulfillment-economy-changed',{detail:{reason,state:copy(state)}}))}catch{}return state}
function ledger(){const api=globalThis.CivweaveCanonicalRewardsV2;if(!api?.appendEntry||!api?.project)throw new Error('Canonical Acorn/Button ledger is unavailable.');return api}
function balances(){const p=ledger().project();return{acorns:Number(p.acorns||0),buttons:Number(p.buttons||0)}}
function questForDay(day=localDay()){const buckets=['progress','fulfillment','community'];return buckets.map((bucket,index)=>{const rows=QUEST_POOL.filter(q=>q.bucket===bucket);return rows[hash(`${day}:${bucket}:${index}`)%rows.length]})}
function ensureDay(day=localDay()){const selected=questForDay(day),prior=state.days[day]&&typeof state.days[day]==='object'?state.days[day]:{},progress=prior.progress&&typeof prior.progress==='object'?prior.progress:{};for(const quest of selected)progress[quest.id]={count:Number(progress[quest.id]?.count||0),completed:Boolean(progress[quest.id]?.completed),rewardedAt:progress[quest.id]?.rewardedAt||null};const service=progress['complete-service-arrangement'];
 if(service&&!service.rewardedAt){const priorAward=['fulfill-20-acorns','fulfill-20-buttons'].map(key=>progress[key]?.rewardedAt).find(Boolean);if(priorAward)Object.assign(service,{completed:true,count:1,rewardedAt:priorAward})}
 state.days[day]={date:day,questIds:selected.map(q=>q.id),progress,createdAt:prior.createdAt||now(),updatedAt:now()};return state.days[day]}
async function awardQuest(day,quest){const record=ensureDay(day).progress[quest.id];if(record.rewardedAt)return false;const asset=ASSETS[quest.rewardAsset];await ledger().appendEntry({accountId:'passport:local',assetType:asset.ledger,amount:REWARD_PER_QUEST,sourceSystem:'fellowfare',sourceKind:'doing',sourceId:`daily-quest:${day}:${quest.id}`,sourceKey:`fellowfare:daily-quest:${day}:${quest.id}:${asset.ledger}`,metadata:{operation:'daily-quest-reward',questId:quest.id,day,fixedReward:true,amount:REWARD_PER_QUEST}});record.rewardedAt=now();record.completed=true;writeState('daily-quest-reward');return true}
async function recordActivity(type,context={}){const event=clean(type,80);if(!event)return false;const day=clean(context.day||localDay(),20),sourceId=clean(context.sourceId||context.id||context.listingId||context.orderId||context.moduleId||'',220),amount=Math.max(1,Number(context.amount||1)),activityKey=clean(context.activityKey||`${day}:${event}:${sourceId||clean(context.note||'',120)}`,500);if(sourceId&&state.seenActivityKeys.includes(activityKey))return false;if(sourceId)state.seenActivityKeys.push(activityKey);state.activities.push({event,sourceId:sourceId||null,amount,day,at:now(),metadata:context.metadata&&typeof context.metadata==='object'?copy(context.metadata):{}});const daily=ensureDay(day),selected=QUEST_POOL.filter(q=>daily.questIds.includes(q.id)&&q.event===event);for(const quest of selected){const row=daily.progress[quest.id];if(row.completed)continue;row.count=Math.min(quest.target,Number(row.count||0)+amount);if(row.count>=quest.target){row.completed=true;await awardQuest(day,quest)}}writeState('activity');return true}
function marketState(){const raw=parse(localStorage.getItem(MARKET_KEY),{});return raw&&typeof raw==='object'?raw:{}}
function questView(day=localDay()){const daily=ensureDay(day);return daily.questIds.map(id=>{const quest=QUEST_POOL.find(q=>q.id===id),progress=daily.progress[id]||{count:0};return{...quest,count:Number(progress.count||0),completed:Boolean(progress.completed),rewardedAt:progress.rewardedAt||null}})}
function renderQuestPanel(){
 const route=document.body.dataset.ffRoute||location.hash.slice(1),host=document.querySelector('#main');
 if(route!=='inbox'||!host||!host.querySelector('.ffv2-policy-note'))return;
 let panel=document.querySelector('#ffFulfillmentDaily');
 if(!panel){panel=document.createElement('section');panel.id='ffFulfillmentDaily';panel.className='ff-fulfillment-daily';host.insertBefore(panel,host.children[1]||null)}
 const quests=questView();
 const markup=`<div class="ffv2-section-head"><div><h2>Today's activities</h2></div><span>${quests.filter(q=>q.completed).length}/3</span></div><div class="ff-fulfillment-quest-grid">${quests.map(q=>`<article><strong>${q.completed?'✓ ':''}${q.title}</strong><span>${Math.min(q.count,q.target)} / ${q.target}</span><small>Reward: +${REWARD_PER_QUEST} ${ASSETS[q.rewardAsset].symbol}</small></article>`).join('')}</div>`;
 if(panel.innerHTML!==markup)panel.innerHTML=markup;
}
function installStyles(){
 if(document.querySelector('#ffFulfillmentEconomyStylesV2'))return;
 const style=document.createElement('style');style.id='ffFulfillmentEconomyStylesV2';
 style.textContent='.ff-fulfillment-daily{margin:1rem 0;padding:1rem;border:1px solid currentColor;border-radius:16px}.ff-fulfillment-quest-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem}.ff-fulfillment-quest-grid article{display:grid;gap:.25rem;padding:.8rem;border:1px solid currentColor;border-radius:12px}@media(max-width:640px){.ff-fulfillment-quest-grid{grid-template-columns:1fr}}';
 document.head.append(style);
}
function captureNewListingActivity(detail={}){
 if(detail.reason!=='listing-published')return;
 const listing=(marketState().listings||[]).find(row=>row?.ownerId==='me'&&!state.seenListingIds.includes(row.id));
 if(!listing)return;
 state.seenListingIds.push(listing.id);
 recordActivity(listing.mode==='need'?'post_need':'post_offering',{sourceId:listing.id}).catch(()=>{});
}
function scanLearningRewards(){
 let entries=[];try{entries=globalThis.CivweaveCanonicalRewardsV2?.readLedger?.()?.entries||[]}catch{return}
 for(const entry of entries){
  if(entry?.assetType!=='skill-xp'||entry?.sourceKind!=='learning'||Number(entry.amount)<=0)continue;
  const id=clean(entry.sourceId,220);if(!id||state.seenLearningSourceIds.includes(id))continue;
  state.seenLearningSourceIds.push(id);
  recordActivity('learning_complete',{sourceId:id,moduleId:id}).catch(()=>{});
 }
}
async function completeArrangement(orderId){
 const order=(marketState().orders||[]).find(x=>x?.id===orderId);
 const listing=(globalThis.CivweaveFellowFareMarketplaceV2?.listings?.()||[]).find(x=>x?.id===order?.listingId);
 if(!order||order.status!=='fulfilled')return false;
 if(!globalThis.CivweaveFellowFareMarketplaceV2?.updateOrder?.(orderId,'completed'))return false;
 if(listing&&!state.contributions.some(x=>x?.orderId===orderId)){
  state.contributions.push({orderId,listingId:listing.id,kind:listing.kind,providerId:listing.ownerId||null,localRole:listing.ownerId==='me'?'provider':'requester',completedAt:now(),directTokenTransfer:false,cashSettlementHandledBy:null});
  writeState('arrangement-complete');
  globalThis.CivweaveFellowFareMarketplaceV2.render();
  if(listing.kind==='service'||listing.kind==='tutoring')await recordActivity('service_complete',{sourceId:`order:${orderId}:complete`});
 }
 return true;
}
function captureOrderCompletion(event){
 const button=event.target.closest?.('[data-ff-order-action="completed"]');
 if(!button)return;
 event.preventDefault();event.stopImmediatePropagation();
 completeArrangement(button.dataset.ffOrderId).catch(()=>{});
}
function bindExternalActivityEvents(){const bindings=[['civweave:learning-module-completed','learning_complete'],['living-school:module-completed','learning_complete'],['civweave:cerbanimo-quest-completed','cerbanimo_quest_complete'],['cerbanimo:quest-completed','cerbanimo_quest_complete'],['civweave:contribution-validated','validate_contribution'],['civweave:project-resource-contributed','project_resource'],['fellowfare:need-answered','answer_need']];for(const[eventName,eventType]of bindings)addEventListener(eventName,event=>{const d=event.detail||{};recordActivity(eventType,{sourceId:d.sourceId||d.id||d.moduleId||d.questId||d.contributionId||`${eventName}:${Date.now()}`,metadata:d}).catch(()=>{})})}
const SELF_MUTATION_SELECTOR='#ffFulfillmentDaily';
let enhanceFrame=0;
function scheduleEnhance(){cancelAnimationFrame(enhanceFrame);enhanceFrame=requestAnimationFrame(renderQuestPanel)}
const observer=new MutationObserver(records=>{if(records.length&&records.every(record=>record.target?.closest?.(SELF_MUTATION_SELECTOR)))return;scheduleEnhance()});
function start(){
 ensureDay();
 const market=marketState();
 if(!state.migration.initialListingsSeen){state.seenListingIds=(market.listings||[]).map(x=>x?.id).filter(Boolean).slice(-2500);state.migration.initialListingsSeen=now();writeState('initial-listing-baseline')}
 installStyles();
 document.addEventListener('click',captureOrderCompletion,true);
 addEventListener('fellowfare:marketplace-changed',event=>{captureNewListingActivity(event.detail||{});scheduleEnhance()});
 addEventListener('civweave:canonical-rewards-changed',()=>{scanLearningRewards();scheduleEnhance()});
 addEventListener('hashchange',scheduleEnhance);
 bindExternalActivityEvents();
 observer.observe(document.querySelector('#main')||document.body,{childList:true,subtree:true});
 scanLearningRewards();renderQuestPanel();
}
const api=Object.freeze({version:VERSION,schema:SCHEMA,stateKey:STATE_KEY,rewardPerQuest:REWARD_PER_QUEST,questPool:()=>copy(QUEST_POOL),today:()=>copy(questView()),balances,read:()=>copy(state),recordActivity,completeArrangement});
globalThis.CivweaveFulfillmentEconomyV2=api;
globalThis.CivweaveFulfillmentEconomyV1=api;
if(document.readyState==='loading')addEventListener('DOMContentLoaded',start,{once:true});else start();
})();