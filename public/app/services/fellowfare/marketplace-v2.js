(()=>{
'use strict';
if(globalThis.CivweaveFellowFareMarketplaceV2)return;

const VERSION='2.2.0-posts-only';
const SCHEMA='fellowfare.marketplace.v2';
const LISTING_SCHEMA='fellowfare.listing.v2';
const STORE_KEY='fellowfare.marketplace.v2';
const DRAFT_KEY='civweave.fellowfare.listing-drafts.v1';
const LEGACY_KEY='fellowfare.mvp.state.v3';
const COMMERCE_RECEIPTS_KEY='civweave.cerbanimo-commerce-receipts.v1';
const ROUTES=['market','loom','assemblies','inbox','profile'];
const KINDS=['product','service','learning','tutoring','resource','request','collective'];
const KIND_LABELS={product:'Product',service:'Service',learning:'Learning module',tutoring:'Tutoring',resource:'Material / resource',request:'Need / request',collective:'Collective'};
const ACTIVE_STATUSES=new Set(['open','active','forming','assembling','pending','accepted','in-progress','in_progress']);
const ORDER_ARRANGING=new Set(['pending','proposed','forming','assembling']);
const ORDER_DELIVERY=new Set(['active','accepted','in-progress','in_progress','fulfilled','review','review-required','revision-required']);
const ORDER_COMPLETE=new Set(['complete','completed']);
const ORDER_ENDED=new Set(['complete','completed','closed','cancelled','canceled','settled']);
const now=()=>new Date().toISOString();
const parse=(value,fallback)=>{try{return JSON.parse(value)??fallback}catch{return fallback}};
const copy=value=>JSON.parse(JSON.stringify(value));
const clean=(value,max=4000)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const moneyMinor=value=>Number.isSafeInteger(Number(value))&&Number(value)>0?`$${(Number(value)/100).toFixed(2)}`:'';
const uid=prefix=>`${prefix}:${crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
const storageEvent=detail=>dispatchEvent(new CustomEvent('fellowfare:marketplace-changed',{detail}));

const DEMO_THREADS=new Map([
 ['t1','Pickup truck and hauling help'],['t2','Reclaimed windows for greenhouse build'],['t3','Weekly local bread buying circle'],
 ['t4','Two hours of household reset help'],['t5','Shared workshop space one evening a week'],['t6','Flyer and one-page web design']
]);
const DEMO_PEOPLE=new Map([['p1','Mara Velez'],['p2','Jules Chen'],['p3','Noah Adebayo'],['p4','Tess Morgan'],['p5','River Patel']]);
const DEMO_ASSEMBLIES=new Map([['a1','Friday bread circle'],['a2','North Country maker room']]);
const DEMO_PROPOSALS=new Set(['pr1','pr2']);
const DEMO_MESSAGES=new Set(['m1','m2','m3']);
const DEMO_ACTIVITY=new Set(['ev1','ev2']);

function blankState(){return{schema:SCHEMA,version:2,profile:{id:'me',name:'',area:'',bio:'',userEdited:false},listings:[],orders:[],settings:{marketRadius:'',showClosed:false},migration:{},updatedAt:now()}}
function readState(){const raw=parse(localStorage.getItem(STORE_KEY),null);if(raw?.schema===SCHEMA)return{...blankState(),...raw,profile:{...blankState().profile,...(raw.profile||{})},listings:Array.isArray(raw.listings)?raw.listings:[],orders:Array.isArray(raw.orders)?raw.orders:[],migration:{...(raw.migration||{})}};return blankState()}
function saveState(reason='update') {state.updatedAt=now();localStorage.setItem(STORE_KEY,JSON.stringify(state));storageEvent({reason,updatedAt:state.updatedAt});return state}

function looksLikeSeedProfile(profile){
 if(!profile||profile.userEdited||profile.source||profile.updatedAt)return false;
 const trust=profile.trust||{};
 return profile.name==='Cami'&&profile.area==='Watertown, NY'&&profile.bio==='Builder, designer, organizer, and neighbor.'&&Number(profile.credits)===24&&Number(profile.completed)===17&&Number(trust.communication)===92&&Number(trust.reliability)===88&&Number(trust.quality)===90&&Number(trust.repair)===96;
}
function scrubLegacyDemoState(){
 const legacy=parse(localStorage.getItem(LEGACY_KEY),null);if(!legacy||typeof legacy!=='object')return false;
 let changed=false;
 const filterExact=(rows,matcher)=>Array.isArray(rows)?rows.filter(row=>{const remove=matcher(row);if(remove)changed=true;return!remove}):rows;
 legacy.people=filterExact(legacy.people,row=>DEMO_PEOPLE.get(row?.id)===row?.name);
 legacy.threads=filterExact(legacy.threads,row=>DEMO_THREADS.get(row?.id)===row?.title);
 legacy.proposals=filterExact(legacy.proposals,row=>DEMO_PROPOSALS.has(row?.id)&&['t2','t3'].includes(row?.threadId));
 legacy.agreements=filterExact(legacy.agreements,row=>row?.id==='ag1'&&row?.title==='Weekly local bread buying circle');
 legacy.assemblies=filterExact(legacy.assemblies,row=>DEMO_ASSEMBLIES.get(row?.id)===row?.title);
 legacy.messages=filterExact(legacy.messages,row=>DEMO_MESSAGES.has(row?.id));
 legacy.activity=filterExact(legacy.activity,row=>DEMO_ACTIVITY.has(row?.id));
 if(looksLikeSeedProfile(legacy.profile)){
   const preservedSettings=legacy.profile?.settings&&typeof legacy.profile.settings==='object'?legacy.profile.settings:{};
   legacy.profile={id:'me',name:'',area:'',bio:'',initials:'',trust:{},settings:preservedSettings};changed=true;
 }
 if(changed){legacy.migrations={...(legacy.migrations||{}),fellowfareMarketplaceV2SeedScrubbedAt:now()};localStorage.setItem(LEGACY_KEY,JSON.stringify(legacy));}
 return changed;
}

let state=readState();
if(!state.migration?.legacySeedScrubbedAt){const changed=scrubLegacyDemoState();state.migration.legacySeedScrubbedAt=now();state.migration.legacySeedRecordsRemoved=Boolean(changed);saveState('legacy-seed-scrub')}

function legacyState(){return parse(localStorage.getItem(LEGACY_KEY),{})||{}}
function legacyKind(thread){
 if(thread?.mode==='need')return'request';
 if(thread?.mode==='collective')return'collective';
 const category=clean(thread?.category,80).toLowerCase();
 if(/service|work|repair|transport/.test(category))return'service';
 if(/learning|teach|tutor/.test(category))return'tutoring';
 return'resource';
}
function normalizeLegacyThread(thread){
 const numeric=Number(thread?.amount);
 const amountMinor=Number.isFinite(numeric)&&numeric>0?Math.round(numeric*100):0;
 return{schema:LISTING_SCHEMA,id:`legacy:${clean(thread?.id,180)}`,legacyId:clean(thread?.id,180),kind:legacyKind(thread),mode:thread?.mode==='need'?'need':'offer',title:clean(thread?.title,180)||'Untitled listing',description:clean(thread?.description,2400),pricing:{usdMinor:amountMinor,buttons:0,acorns:0,gift:Array.isArray(thread?.methods)&&thread.methods.includes('Gift'),barter:Array.isArray(thread?.methods)&&thread.methods.includes('Barter'),legacyLabel:clean(thread?.amountLabel,100)},fulfillment:{area:clean(thread?.area,160),timing:clean(thread?.when,160),quantity:clean(thread?.quantity,160),partial:Boolean(thread?.partial)},source:{system:'fellowfare',sourceId:clean(thread?.id,180),legacy:true},ownerId:clean(thread?.ownerId,180)||'unknown',status:clean(thread?.status,80)||'open',createdAt:thread?.createdAt||'',updatedAt:thread?.updatedAt||thread?.createdAt||''};
}
function allListings(){
 const own=(state.listings||[]).filter(Boolean).map(row=>({...row,source:{system:'fellowfare',...(row.source||{})}}));
 const seen=new Set(own.map(row=>row.source?.sourceId||row.legacyId).filter(Boolean));
 const legacy=(legacyState().threads||[]).filter(row=>row&&DEMO_THREADS.get(row.id)!==row.title&&!seen.has(row.id)).map(normalizeLegacyThread);
 return[...own,...legacy].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
}
function profile(){
 if(state.profile?.userEdited)return state.profile;
 const legacy=legacyState().profile||{};
 if(legacy.userEdited||legacy.source||legacy.updatedAt)return{id:'me',name:clean(legacy.name,120),area:clean(legacy.area,160),bio:clean(legacy.bio,400),userEdited:true};
 return state.profile;
}
function rewardProjection(){
 try{const projection=globalThis.CivweaveCanonicalRewardsV2?.project?.();if(projection)return projection}catch{}
 const raw=parse(localStorage.getItem('civweave.reward-ledger.v2'),{}),entries=Array.isArray(raw?.entries)?raw.entries:[];
 return entries.reduce((out,row)=>{const amount=Number(row?.amount)||0;if(row?.assetType==='acorn')out.acorns+=amount;if(row?.assetType==='button')out.buttons+=amount;if(row?.assetType==='skill-xp')out.skillXp+=amount;return out},{acorns:0,buttons:0,skillXp:0,entries});
}
function commerceReceipts(){const raw=parse(localStorage.getItem(COMMERCE_RECEIPTS_KEY),{});return Array.isArray(raw)?raw:Array.isArray(raw?.receipts)?raw.receipts:[]}
function draftRows(){const rows=parse(localStorage.getItem(DRAFT_KEY),[]);return Array.isArray(rows)?rows.filter(Boolean):[]}
function explicitFlag(row){return Boolean(row?.readyForSale||row?.readyForMarket||row?.marketplaceDraft||row?.marketDraft||row?.publishToFellowfare||row?.fellowfareListingDraft||row?.commerce?.readyForSale)}
function crossRealmCandidates(){
 const rows=[...draftRows().map(row=>({...row,_draftSource:'queue'}))];
 const cerb=parse(localStorage.getItem('cerbanimo-pocket-constellary-v0.6'),{}),living=parse(localStorage.getItem('living-academy-v19-state'),{});
 const add=(source,items)=>{for(const row of Array.isArray(items)?items:[]){if(row&&explicitFlag(row))rows.push({...row,_draftSource:source})}};
 add('cerbanimo',cerb?.products);add('cerbanimo',cerb?.services);add('cerbanimo',cerb?.outcomes);add('cerbanimo',cerb?.projects);
 add('living',living?.modules);add('living',living?.learningModules);add('living',living?.courses);add('living',living?.curricula);
 const seen=new Set();
 return rows.map((row,index)=>{
   const id=clean(row?.id||row?.draftId||row?.sourceId||`${row._draftSource||'draft'}:${index}`,200);
   if(seen.has(id))return null;seen.add(id);
   let kind=clean(row?.kind||row?.listingKind||row?.outcomeType||row?.type,40).toLowerCase();
   if(row?._draftSource==='living'&&!['learning','tutoring'].includes(kind))kind='learning';
   if(!KINDS.includes(kind))kind='resource';
   return{id,title:clean(row?.title||row?.name||row?.subject,180)||'Untitled market draft',description:clean(row?.description||row?.summary||row?.intent,2000),kind,sourceSystem:clean(row?.sourceSystem||row?._draftSource||'civweave',80),sourceId:clean(row?.sourceId||row?.id,180),endeavorId:clean(row?.endeavorId||row?.projectId||row?.questId,180),mode:row?.mode==='need'?'need':'offer',terms:clean(row?.terms,800),fulfillment:row?.fulfillment||{},raw:row};
 }).filter(Boolean);
}
function active(listing){return !listing?.status||ACTIVE_STATUSES.has(clean(listing.status,50).toLowerCase())}
function ownListing(listing){return listing?.ownerId==='me'}
function tradeTerms(listing){return clean(listing?.terms,800)}
function sourceLabel(listing){const s=listing?.source?.system||'fellowfare';return({cerbanimo:'Cerbanimo',living:'Living School','node-ai':'Node AI',fellowfare:'FellowFare'})[s]||s}
function marketStats(){const listings=allListings().filter(active);return{active:listings.length,offers:listings.filter(row=>row.mode!=='need').length,requests:listings.filter(row=>row.mode==='need'||row.kind==='request').length}}
function notify(text){let node=document.querySelector('#ffv2Toast');if(!node){node=document.createElement('div');node.id='ffv2Toast';node.className='ffv2-toast';document.body.append(node)}node.textContent=clean(text,300);node.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>node.hidden=true,3200)}

const main=document.querySelector('#main');
function routeName(){const hash=location.hash.slice(1);return ROUTES.includes(hash)?hash:'market'}
function routeTo(route){const next=ROUTES.includes(route)?route:'market';if(location.hash!==`#${next}`)history.replaceState(null,'',`#${next}`);render(next);window.scrollTo({top:0,behavior:'smooth'})}

function renderShellTitle(eyebrow,title,body,actions=''){return`<header class="ffv2-page-head"><div><p class="ffv2-eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p>${esc(body)}</p></div>${actions?`<div class="ffv2-head-actions">${actions}</div>`:''}</header>${['market','loom','assemblies'].includes(document.body.dataset.ffRoute)?renderWorkflow():''}`}
function workflowRows(){
 const listings=allListings(),listedSources=new Set(listings.map(row=>row.source?.sourceId).filter(Boolean)),orders=orderRows();
 return{drafts:crossRealmCandidates().filter(row=>!listedSources.has(row.sourceId||row.id)),listings:listings.filter(active),arranging:orders.filter(row=>ORDER_ARRANGING.has(clean(row.status,60).toLowerCase())),delivery:orders.filter(row=>ORDER_DELIVERY.has(clean(row.status,60).toLowerCase())),completed:orders.filter(row=>ORDER_COMPLETE.has(clean(row.status,60).toLowerCase())),cancelled:orders.filter(row=>['cancelled','canceled'].includes(clean(row.status,60).toLowerCase())),closed:orders.filter(row=>['closed','settled'].includes(clean(row.status,60).toLowerCase()))};
}
function fulfillmentContribution(orderId){
 let records;try{records=globalThis.CivweaveFulfillmentEconomyV2?.read?.()?.contributions}catch{}
 if(!Array.isArray(records))records=parse(localStorage.getItem('civweave.fulfillment-economy.v1'),{})?.contributions;
 return(Array.isArray(records)?records:[]).filter(row=>row?.orderId===orderId&&clean(row.completedAt,80)&&Number.isFinite(Date.parse(row.completedAt))).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)))[0]||null;
}
function fulfillmentOutcome(order){
 if(!order||!ORDER_COMPLETE.has(clean(order.status,60).toLowerCase()))return null;
 const contribution=fulfillmentContribution(order.id);if(!contribution)return null;
 return{guide:'fellowfare',outcome:'accepted',receiptId:clean(contribution.id,220)||`ff:${order.id}:${Date.parse(contribution.completedAt)}`,label:'Fulfillment recorded',title:order.title||'Arrangement completed',note:'This fulfillment was recorded on this device. Payment and independent verification have their own records.',scope:'Locally recorded fulfillment',progressText:'Completion saved in the local fulfillment record',art:globalThis.CivweaveLudModeV1?.isEnabled?.()!==true&&document.documentElement.dataset.civweaveOperatingMode!=='lud',fresh:false};
}
function renderWorkflow(){
 const rows=workflowRows(),awaiting=rows.delivery.filter(row=>clean(row.status,60).toLowerCase()==='fulfilled').length;
 const stages=[['draft','01','Review drafts',rows.drafts.length,'loom','Ready to shape','Drafts'],['listing','02','Open listings',rows.listings.length,'market','Inspect the offer or need','Listed'],['arrange','03','Arrange',rows.arranging.length,'assemblies','Terms to agree','Arrange'],['delivery','04','Deliver & review',rows.delivery.length,'assemblies',`${awaiting} awaiting confirmation`,'Deliver'],['complete','05','Recorded complete',rows.completed.length,'assemblies','Local completion status','Done']];
 const nextOrder=rows.delivery.find(row=>clean(row.status,60).toLowerCase()==='fulfilled')||rows.arranging[0]||rows.delivery[0],draft=rows.drafts[0],listing=rows.listings[0];
 const next=[draft?`<button type="button" data-ff-flow-next="draft" data-use-draft="${esc(draft.id)}"><span>Review draft</span><strong>${esc(draft.title)}</strong><small>Open the listing form</small></button>`:'',listing?`<button type="button" data-ff-flow-next="listing" data-view-listing="${esc(listing.id)}"><span>Inspect listing</span><strong>${esc(listing.title)}</strong><small>${esc(KIND_LABELS[listing.kind]||'Listing')} · ${esc(listing.status||'open')}</small></button>`:'',nextOrder?`<button type="button" data-ff-flow-next="order" data-open-order="${esc(nextOrder.id)}"><span>${clean(nextOrder.status,60).toLowerCase()==='fulfilled'?'Review delivery':'Open arrangement'}</span><strong>${esc(nextOrder.title)}</strong><small>${esc(nextOrder.status)} · view terms and controls</small></button>`:''].filter(Boolean).join('');
 const latest=rows.completed.map(order=>({order,contribution:fulfillmentContribution(order.id)})).filter(row=>row.contribution).sort((a,b)=>String(b.contribution.completedAt).localeCompare(String(a.contribution.completedAt)))[0],outcome=latest?fulfillmentOutcome(latest.order):null;
 const scene=outcome?(globalThis.CivweaveGuideOutcomeSceneV1?.render?.(outcome)||`<p class="ffv2-flow-record">${esc(outcome.scope)}: ${esc(outcome.title)}</p>`):'';
 return`<section class="ffv2-flow-map" aria-labelledby="ffv2FlowTitle"><div class="ffv2-flow-heading"><div><p class="ffv2-eyebrow">ROOK'S FLIGHT PATH</p><h2 id="ffv2FlowTitle">Your market flow</h2></div><span>Local records</span></div><nav aria-label="Trade workflow"><ol class="ffv2-flow-stages">${stages.map(([key,number,label,count,route,note,short])=>`<li><button type="button" data-ff-flow-stage="${key}" data-route-jump="${route}" aria-label="${esc(label)}: ${count}. ${esc(note)}"><span class="ffv2-flow-number" aria-hidden="true">${number}</span><strong>${count}</strong><span class="ffv2-flow-label"><span class="ffv2-flow-full">${esc(label)}</span><span class="ffv2-flow-short" aria-hidden="true">${esc(short)}</span></span><small>${esc(note)}</small></button></li>`).join('')}</ol></nav><p class="ffv2-flow-caption">Tap a stage to open its workspace. Totals describe separate records; completion does not establish payment. ${rows.cancelled.length} cancelled · ${rows.closed.length} closed.</p>${next?`<div class="ffv2-flow-next" aria-label="Quick access to your work">${next}</div>`:'<div class="ffv2-flow-start"><p>Start with an offer or a need, then review the terms before publishing.</p><button type="button" data-open-composer="offer">Draft an offer</button><button type="button" data-open-composer="need">Draft a need</button></div>'}${scene}</section>`;
}
function metric(label,value,note=''){return`<article class="ffv2-metric"><strong>${esc(value)}</strong><span>${esc(label)}</span>${note?`<small>${esc(note)}</small>`:''}</article>`}
function emptyState(title,body,action=''){return`<section class="ffv2-empty"><span aria-hidden="true">◇</span><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</section>`}
function listingCard(listing){
 const p=tradeTerms(listing),kind=KIND_LABELS[listing.kind]||'Listing',mine=ownListing(listing),status=clean(listing.status||'open',60);
 return`<article class="ffv2-listing" data-listing-id="${esc(listing.id)}">
   <div class="ffv2-listing-top"><div><span class="ffv2-chip">${esc(kind)}</span><span class="ffv2-source">${esc(sourceLabel(listing))}</span></div><span class="ffv2-status">${esc(status)}</span></div>
   <h3>${esc(listing.title)}</h3><p>${esc(listing.description||'No description supplied.')}</p>
   ${p?`<p><strong>Trade terms:</strong> ${esc(p)}</p>`:''}
   <dl class="ffv2-meta"><div><dt>Where</dt><dd>${esc(listing.fulfillment?.area||'Not specified')}</dd></div><div><dt>When</dt><dd>${esc(listing.fulfillment?.timing||'Flexible / not specified')}</dd></div></dl>
   <div class="ffv2-card-actions">${mine?`<button type="button" data-close-listing="${esc(listing.id)}">${active(listing)?'Close listing':'Closed'}</button>`:`<button type="button" data-arrange-listing="${esc(listing.id)}">Start arrangement</button>`}<button type="button" class="quiet" data-view-listing="${esc(listing.id)}">Details</button></div>
 </article>`;
}

function renderMarket(){
 const stats=marketStats(),listings=allListings().filter(row=>state.settings.showClosed||active(row));
 main.innerHTML=`${renderShellTitle('FELLOWFARE MARKET','Offers & needs','Post what you offer or need. Agree on terms and trade directly with the other person. FellowFare does not take payment or a share.','<button type="button" class="ffv2-primary" data-open-composer="offer">List something</button>')}
 <section class="ffv2-metrics" aria-label="Live market totals">${metric('active listings',stats.active)}${metric('offers',stats.offers)}${metric('open requests',stats.requests)}</section>
 <section class="ffv2-toolbar"><label class="ffv2-search"><span>Search</span><input id="ffv2Search" type="search" placeholder="Search actual listings"></label><label><span>Type</span><select id="ffv2Kind"><option value="all">Everything</option>${KINDS.map(kind=>`<option value="${kind}">${esc(KIND_LABELS[kind])}</option>`).join('')}</select></label><label class="ffv2-check"><input id="ffv2Closed" type="checkbox" ${state.settings.showClosed?'checked':''}><span>Show closed</span></label></section>
 <section><div class="ffv2-section-head"><div><p class="ffv2-eyebrow">DISCOVERY</p><h2>Available now</h2></div><p id="ffv2ResultCount">${listings.length} listing${listings.length===1?'':'s'}</p></div><div id="ffv2ListingGrid" class="ffv2-listing-grid">${listings.length?listings.map(listingCard).join(''):emptyState('No listings loaded','Nothing is being padded out with sample inventory. Create a listing, import a reviewed handoff, or connect to real marketplace data to populate this screen.','<button type="button" data-open-composer="offer">Create the first listing</button>')}</div></section>
`;
 bindMarketFilters(listings);
}
function bindMarketFilters(rows){
 const search=document.querySelector('#ffv2Search'),kind=document.querySelector('#ffv2Kind'),grid=document.querySelector('#ffv2ListingGrid'),count=document.querySelector('#ffv2ResultCount');
 const update=()=>{const q=clean(search?.value,200).toLowerCase(),k=kind?.value||'all';const filtered=rows.filter(row=>(k==='all'||row.kind===k)&&(!q||[row.title,row.description,row.fulfillment?.area,KIND_LABELS[row.kind],sourceLabel(row)].join(' ').toLowerCase().includes(q)));grid.innerHTML=filtered.length?filtered.map(listingCard).join(''):emptyState('No matching listings','The loaded market has no records matching these filters.');count.textContent=`${filtered.length} listing${filtered.length===1?'':'s'}`};
 search?.addEventListener('input',update);kind?.addEventListener('change',update);document.querySelector('#ffv2Closed')?.addEventListener('change',event=>{state.settings.showClosed=event.target.checked;saveState('show-closed');render()});
}

function candidateCard(draft){return`<button type="button" class="ffv2-draft-card" data-use-draft="${esc(draft.id)}"><span>${esc(KIND_LABELS[draft.kind]||draft.kind)}</span><strong>${esc(draft.title)}</strong><small>${esc(draft.sourceSystem)} · explicitly marked for market use</small></button>`}
function renderSell(){
 const candidates=crossRealmCandidates();
 main.innerHTML=`${renderShellTitle('POST WITH ROOK','Make an offer or ask for help','Write any trade terms in your own words. Confirm payment and delivery directly with the other person.','<button type="button" class="ffv2-primary" data-open-composer="offer">New listing</button>')}
 <section><div class="ffv2-section-head"><div><p class="ffv2-eyebrow">READY FROM OTHER REALMS</p><h2>Reviewed market drafts</h2></div><span>${candidates.length}</span></div>${candidates.length?`<div class="ffv2-draft-grid">${candidates.map(candidateCard).join('')}</div>`:emptyState('No cross-realm sale drafts','Cerbanimo or Living School records appear here only when they are explicitly marked ready for FellowFare. Ordinary projects and learning records are never silently advertised.')}</section>`;
}

function orderRows(){
 const rows=[];
 for(const order of state.orders||[])rows.push({id:order.id,type:'order',title:order.title||'Arrangement',status:order.status||'pending',detail:order.note||'',updatedAt:order.updatedAt||order.createdAt||'',source:'FellowFare v2'});
 const legacy=legacyState();
 for(const row of legacy.proposals||[])rows.push({id:`proposal:${row.id}`,type:'proposal',title:allListings().find(x=>x.legacyId===row.threadId)?.title||'Exchange proposal',status:row.status||'pending',detail:row.message||'',updatedAt:row.updatedAt||row.createdAt||'',source:'Legacy exchange'});
 for(const row of legacy.agreements||[])rows.push({id:`agreement:${row.id}`,type:'agreement',title:row.title||'Agreement',status:row.status||'active',detail:row.terms?.scope||'',updatedAt:row.updatedAt||row.createdAt||'',source:'Exchange ledger'});
 for(const row of legacy.assemblies||[])rows.push({id:`assembly:${row.id}`,type:'assembly',title:row.title||'Assembly',status:row.status||'forming',detail:Array.isArray(row.commitments)?`${row.commitments.length} recorded commitment${row.commitments.length===1?'':'s'}`:'',updatedAt:row.updatedAt||row.createdAt||'',source:'Collective exchange'});
 return rows.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
function orderCard(row){return`<article class="ffv2-order" data-order-record="${esc(row.id)}" tabindex="-1"><div><span class="ffv2-chip">${esc(row.type)}</span><span class="ffv2-status">${esc(row.status)}</span></div><h3>${esc(row.title)}</h3><p>${esc(row.detail||'No additional detail recorded.')}</p><small>${esc(row.source)}</small></article>`}
function renderOrders(){const rows=orderRows(),activeRows=rows.filter(row=>!ORDER_ENDED.has(clean(row.status,60).toLowerCase())),done=rows.filter(row=>!activeRows.includes(row));main.innerHTML=`${renderShellTitle('ARRANGEMENTS','Your arrangements','Track progress here. These notes are on this device; they do not send a message, confirm payment, or bind the other person.')}
 <section class="ffv2-metrics">${metric('needs action',activeRows.filter(row=>/(pending|proposed|review|required)/i.test(row.status)).length)}${metric('in progress',activeRows.length)}${metric('completed / closed',done.length)}</section>
 <section><div class="ffv2-section-head"><div><p class="ffv2-eyebrow">CURRENT</p><h2>Active arrangements</h2></div><span>${activeRows.length}</span></div>${activeRows.length?`<div class="ffv2-order-grid">${activeRows.map(orderCard).join('')}</div>`:emptyState('Nothing is in motion','Accepted proposals, buyer arrangements, collective commitments, and agreements will appear here when they actually exist.')}</section>
 ${done.length?`<section><div class="ffv2-section-head"><div><p class="ffv2-eyebrow">HISTORY</p><h2>Completed and closed</h2></div><span>${done.length}</span></div><div class="ffv2-order-grid">${done.map(orderCard).join('')}</div></section>`:''}`}

function renderActivity(){
 main.innerHTML=renderShellTitle('ACTIVITY','Daily activities','Points earned here are in-app rewards, not money or payment. They cannot be traded.')
  +'<section class="ffv2-policy-note"><h2>Direct trade only</h2><p>FellowFare posts describe offers and needs. There is no wallet, checkout, or share taken from a trade. Membership and AI top-ups are separate.</p></section>';
}

function ownStats(){const listings=allListings().filter(ownListing),orders=state.orders||[];return{listings:listings.length,open:listings.filter(active).length,orders:orders.length}}
function renderProfile(){const p=profile(),stats=ownStats();main.innerHTML=`${renderShellTitle('YOUR MARKET IDENTITY','Portable where it is real. Empty where it is not.','Profile fields are user-supplied. FellowFare no longer creates a fake reputation score, location, completed-cycle count, or credit balance.')}
 <section class="ffv2-profile-card"><div class="ffv2-avatar">${esc((p.name||'?').split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'?')}</div><div><h2>${esc(p.name||'No marketplace name set')}</h2><p>${esc(p.bio||'No marketplace bio set.')}</p><small>${esc(p.area||'No area set')}</small></div></section>
 <section class="ffv2-metrics">${metric('your listings',stats.listings)}${metric('open now',stats.open)}${metric('v2 arrangements',stats.orders)}</section>
 <form id="ffv2ProfileForm" class="ffv2-form"><div class="ffv2-section-head"><div><p class="ffv2-eyebrow">PROFILE</p><h2>Edit marketplace identity</h2></div></div><label><span>Name</span><input name="name" maxlength="120" value="${esc(p.name||'')}"></label><label><span>Area</span><input name="area" maxlength="160" value="${esc(p.area||'')}" placeholder="Optional city, region, remote, or delivery area"></label><label class="wide"><span>Bio</span><textarea name="bio" maxlength="400" rows="4">${esc(p.bio||'')}</textarea></label><div class="ffv2-form-actions wide"><button type="submit" class="ffv2-primary">Save profile</button><button type="button" data-export-market>Export my FellowFare data</button><label class="ffv2-import"><span>Import FellowFare v2 data</span><input type="file" data-import-market accept="application/json,.json"></label></div></form>
 <section class="ffv2-trust-empty"><p class="ffv2-eyebrow">CONTEXTUAL TRUST</p><h2>No score without evidence.</h2><p>Reviews and fulfillment evidence can be summarized here when they exist. A fresh profile starts blank rather than at a flattering invented percentage.</p></section>`}

function render(route=routeName()){
 const previousRoot=document.createDocumentFragment();previousRoot.append(...main.childNodes);
 document.body.dataset.ffRoute=route;
 document.querySelectorAll('[data-route], [data-ffc-command]').forEach(button=>{const current=(button.dataset.route||button.dataset.ffcCommand)===route;button.classList.toggle('is-active',current);if(current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')});
 if(route==='market')renderMarket();else if(route==='loom')renderSell();else if(route==='assemblies')renderOrders();else if(route==='inbox')renderActivity();else renderProfile();
 globalThis.CivweaveGuideOutcomeSceneV1?.preserve?.(previousRoot,main);globalThis.CivweaveGuideOutcomeSceneV1?.bind?.(main);
}

function normalizeListing(input={}){
 const kind=KINDS.includes(clean(input.kind,40).toLowerCase())?clean(input.kind,40).toLowerCase():'resource';
 const mode=kind==='request'?'need':clean(input.mode,20)==='need'?'need':'offer';
 const title=clean(input.title,180);if(!title)throw new Error('A listing title is required.');
 return{schema:LISTING_SCHEMA,id:clean(input.id,220)||uid('listing'),kind,mode,title,description:clean(input.description,2400),terms:clean(input.terms,800),fulfillment:{area:clean(input.fulfillment?.area||input.area,160),timing:clean(input.fulfillment?.timing||input.timing,160),quantity:clean(input.fulfillment?.quantity||input.quantity,160),partial:Boolean(input.fulfillment?.partial??input.partial)},source:{system:clean(input.source?.system||input.sourceSystem||'fellowfare',80),sourceId:clean(input.source?.sourceId||input.sourceId,180)||null,endeavorId:clean(input.source?.endeavorId||input.endeavorId,180)||null},ownerId:clean(input.ownerId,180)||'me',status:clean(input.status,60)||'open',createdAt:input.createdAt||now(),updatedAt:now()};
}
function publishListing(input){const listing=normalizeListing(input);state.listings.unshift(listing);saveState('listing-published');render(routeName());return listing}
function enqueueDraft(input){const rows=draftRows(),draft={...copy(input),draftId:clean(input?.draftId||input?.id,180)||uid('draft'),marketplaceDraft:true,createdAt:input?.createdAt||now()};rows.unshift(draft);localStorage.setItem(DRAFT_KEY,JSON.stringify(rows.slice(0,500)));storageEvent({reason:'draft-enqueued',draftId:draft.draftId});return draft}
function closeListing(id){const listing=state.listings.find(row=>row.id===id);if(!listing)return false;listing.status='closed';listing.updatedAt=now();saveState('listing-closed');render(routeName());return true}
function startArrangement(listingId,note=''){const listing=allListings().find(row=>row.id===listingId);if(!listing)throw new Error('Listing not found.');const order={schema:'fellowfare.arrangement.v2',id:uid('arrangement'),listingId:listing.id,title:listing.title,note:clean(note,1200),status:'pending',createdAt:now(),updatedAt:now(),counterpartyOwnerId:listing.ownerId||'unknown'};state.orders.unshift(order);saveState('arrangement-started');return order}
// Persistence and rendering must share state; storage events skip the writer.
function updateOrder(id,status){state=readState();const order=state.orders.find(row=>row?.id===id);if(!order)return false;const prior=clean(order.status,60)||'pending';order.status=status;order.updatedAt=now();order.statusHistory=Array.isArray(order.statusHistory)?order.statusHistory:[];order.statusHistory.push({from:prior,to:status,at:order.updatedAt,actor:'me'});saveState('arrangement-status');if(!ORDER_COMPLETE.has(prior.toLowerCase())){const outcome=fulfillmentOutcome(order);if(outcome)globalThis.CivweaveGuideOutcomeSceneV1?.markFresh?.(outcome.receiptId)}render(routeName());return true}

function ensureDialogs(){if(document.querySelector('#ffv2Composer'))return;document.body.insertAdjacentHTML('beforeend',`<dialog id="ffv2Composer" class="ffv2-dialog"><form method="dialog" id="ffv2ComposerForm" class="ffv2-dialog-card"><header><div><p class="ffv2-eyebrow">NEW LISTING</p><h2>Put something real on FellowFare</h2></div><button value="cancel" class="ffv2-icon" aria-label="Close">×</button></header><div class="ffv2-dialog-body"><input type="hidden" name="draftId"><div class="ffv2-grid-2"><label><span>Type</span><select name="kind">${KINDS.map(k=>`<option value="${k}">${esc(KIND_LABELS[k])}</option>`).join('')}</select></label><label><span>Side</span><select name="mode"><option value="offer">I offer this</option><option value="need">I need this</option></select></label></div><label><span>Title</span><input name="title" maxlength="180" required></label><label><span>Description</span><textarea name="description" rows="4" maxlength="2400"></textarea></label><label><span>Trade terms (optional)</span><textarea name="terms" rows="2" maxlength="800" placeholder="For example: trade for seeds, or discuss terms directly"></textarea></label><div class="ffv2-grid-2"><label><span>Area / delivery</span><input name="area" maxlength="160"></label><label><span>Timing</span><input name="timing" maxlength="160"></label></div><label><span>Quantity / scope</span><input name="quantity" maxlength="160"></label><div class="ffv2-check-row"><label><input type="checkbox" name="partial"><span>Partial fulfillment helps</span></label></div><p class="ffv2-advice">This saves a local post. Share it when ready. Arrange any trade directly.</p><button type="submit" value="publish" class="ffv2-primary">Publish listing</button></div></form></dialog><dialog id="ffv2Detail" class="ffv2-dialog"><article class="ffv2-dialog-card" id="ffv2DetailBody"></article></dialog><dialog id="ffv2Arrange" class="ffv2-dialog"><form method="dialog" id="ffv2ArrangeForm" class="ffv2-dialog-card"><header><div><p class="ffv2-eyebrow">ARRANGEMENT</p><h2 id="ffv2ArrangeTitle">Start arrangement</h2></div><button value="cancel" class="ffv2-icon" aria-label="Close">×</button></header><div class="ffv2-dialog-body"><input type="hidden" name="listingId"><label><span>Message / terms to carry forward</span><textarea name="note" rows="5" maxlength="1200" placeholder="What would you like to arrange?"></textarea></label><p class="ffv2-advice">This creates a pending local arrangement. It does not pay, accept terms for another person, or claim the seller agreed.</p><button type="submit" value="start" class="ffv2-primary">Create pending arrangement</button></div></form></dialog>`)}
function openComposer(mode='offer',draft=null){ensureDialogs();const dialog=document.querySelector('#ffv2Composer'),form=document.querySelector('#ffv2ComposerForm');form.reset();form.elements.mode.value=['need','offer'].includes(mode)?mode:'offer';if(mode==='need')form.elements.kind.value='request';if(draft){form.elements.draftId.value=draft.id||'';form.elements.kind.value=KINDS.includes(draft.kind)?draft.kind:'resource';form.elements.mode.value=draft.kind==='request'||draft.mode==='need'?'need':'offer';form.elements.title.value=draft.title||'';form.elements.description.value=draft.description||'';form.elements.terms.value=clean(draft.terms,800);for(const field of ['area','timing','quantity'])form.elements[field].value=clean(draft.fulfillment?.[field],160);form.elements.partial.checked=draft.fulfillment?.partial===true;form.dataset.sourceSystem=draft.sourceSystem||'';form.dataset.sourceId=draft.sourceId||draft.id||'';form.dataset.endeavorId=draft.endeavorId||''}else{delete form.dataset.sourceSystem;delete form.dataset.sourceId;delete form.dataset.endeavorId}dialog.showModal()}
function viewListing(id){const listing=allListings().find(row=>row.id===id);if(!listing)return;ensureDialogs();const body=document.querySelector('#ffv2DetailBody');body.innerHTML=`<header><div><p class="ffv2-eyebrow">${esc(KIND_LABELS[listing.kind]||'LISTING')} · ${esc(sourceLabel(listing))}</p><h2>${esc(listing.title)}</h2></div><button type="button" class="ffv2-icon" data-close-detail aria-label="Close">×</button></header><div class="ffv2-dialog-body"><p>${esc(listing.description||'No description supplied.')}</p>${tradeTerms(listing)?`<p><strong>Trade terms:</strong> ${esc(tradeTerms(listing))}</p>`:''}<dl class="ffv2-detail-list"><div><dt>Area</dt><dd>${esc(listing.fulfillment?.area||'Not specified')}</dd></div><div><dt>Timing</dt><dd>${esc(listing.fulfillment?.timing||'Not specified')}</dd></div><div><dt>Quantity / scope</dt><dd>${esc(listing.fulfillment?.quantity||'Not specified')}</dd></div><div><dt>Source</dt><dd>${esc(sourceLabel(listing))}</dd></div></dl><p class="ffv2-advice">Arrange directly with the other person.</p></div>`;document.querySelector('#ffv2Detail').showModal()}
function openArrangement(id){const listing=allListings().find(row=>row.id===id);if(!listing)return;ensureDialogs();const dialog=document.querySelector('#ffv2Arrange'),form=document.querySelector('#ffv2ArrangeForm');form.reset();form.elements.listingId.value=id;document.querySelector('#ffv2ArrangeTitle').textContent=`Arrange: ${listing.title}`;dialog.showModal()}

function exportData(){const payload={schema:SCHEMA,exportedAt:now(),state,legacyExchange:legacyState(),commerceReceipts:commerceReceipts(),rewardProjection:rewardProjection()};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`fellowfare-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function importData(file){const text=await file.text(),payload=parse(text,null);if(!payload||payload.schema!==SCHEMA||!payload.state||payload.state.schema!==SCHEMA)throw new Error('This is not a FellowFare marketplace v2 export.');const incoming=payload.state;state={...blankState(),...incoming,profile:{...blankState().profile,...(incoming.profile||{})},listings:Array.isArray(incoming.listings)?incoming.listings.map(row=>({...row,...normalizeListing(row)})):[],orders:Array.isArray(incoming.orders)?incoming.orders:[],migration:{...(incoming.migration||{})},updatedAt:now()};saveState('import');render(routeName())}

function onClick(event){
 const route=event.target.closest?.('[data-route]')?.dataset.route;if(route){event.preventDefault();routeTo(route);return}
 const jump=event.target.closest?.('[data-route-jump]')?.dataset.routeJump;if(jump){routeTo(jump);return}
 const orderId=event.target.closest?.('[data-open-order]')?.dataset.openOrder;if(orderId){routeTo('assemblies');const card=[...main.querySelectorAll('[data-order-record]')].find(row=>row.dataset.orderRecord===orderId);card?.focus({preventScroll:true});card?.scrollIntoView({block:'center',behavior:'smooth'});return}
 const open=event.target.closest?.('[data-open-composer]');if(open){openComposer(open.dataset.openComposer||'offer');return}
 const draftId=event.target.closest?.('[data-use-draft]')?.dataset.useDraft;if(draftId){const draft=crossRealmCandidates().find(row=>row.id===draftId);if(draft)openComposer('offer',draft);return}
 const closeId=event.target.closest?.('[data-close-listing]')?.dataset.closeListing;if(closeId){closeListing(closeId);notify('Listing closed.');return}
 const arrangeId=event.target.closest?.('[data-arrange-listing]')?.dataset.arrangeListing;if(arrangeId){openArrangement(arrangeId);return}
 const viewId=event.target.closest?.('[data-view-listing]')?.dataset.viewListing;if(viewId){viewListing(viewId);return}
 if(event.target.closest?.('[data-close-detail]')){document.querySelector('#ffv2Detail')?.close();return}
 if(event.target.closest?.('[data-export-market]')){exportData();return}
}
function onSubmit(event){
 if(event.target.id==='ffv2ComposerForm'){
   event.preventDefault();const form=event.target,fd=new FormData(form),kind=clean(fd.get('kind'),40);publishListing({kind,mode:fd.get('mode'),title:fd.get('title'),description:fd.get('description'),terms:fd.get('terms'),fulfillment:{area:fd.get('area'),timing:fd.get('timing'),quantity:fd.get('quantity'),partial:fd.get('partial')==='on'},source:{system:form.dataset.sourceSystem||'fellowfare',sourceId:form.dataset.sourceId||null,endeavorId:form.dataset.endeavorId||null},ownerId:'me'});form.closest('dialog').close();notify('Post saved on this device. Share it when ready.');return;
 }
 if(event.target.id==='ffv2ArrangeForm'){event.preventDefault();const fd=new FormData(event.target);startArrangement(clean(fd.get('listingId'),220),fd.get('note'));event.target.closest('dialog').close();notify('Arrangement note saved here. Nothing was sent or paid.');routeTo('assemblies');return}
 if(event.target.id==='ffv2ProfileForm'){event.preventDefault();const fd=new FormData(event.target);state.profile={id:'me',name:clean(fd.get('name'),120),area:clean(fd.get('area'),160),bio:clean(fd.get('bio'),400),userEdited:true,updatedAt:now()};saveState('profile-saved');notify('Marketplace profile saved.');render();return}
}
function onChange(event){if(event.target?.matches('[data-import-market]')&&event.target.files?.[0])importData(event.target.files[0]).then(()=>notify('FellowFare v2 data imported.')).catch(error=>notify(error.message))}

function consumeMessage(event){if(event.origin!==location.origin||!event.data||typeof event.data!=='object')return;if(event.data.type==='civweave:fellowfare-listing-draft'){enqueueDraft(event.data.draft||event.data.payload||{});render()}}
function start(){ensureDialogs();document.addEventListener('click',onClick);document.addEventListener('submit',onSubmit);document.addEventListener('change',onChange);addEventListener('hashchange',()=>render(routeName()));addEventListener('storage',event=>{if([STORE_KEY,LEGACY_KEY,DRAFT_KEY,COMMERCE_RECEIPTS_KEY,'civweave.reward-ledger.v2'].includes(event.key)){state=readState();render(routeName())}});addEventListener('message',consumeMessage);addEventListener('civweave:canonical-rewards-changed',()=>{if(routeName()==='market'||routeName()==='inbox')render(routeName())});render(routeName())}

const api=Object.freeze({version:VERSION,schema:SCHEMA,storeKey:STORE_KEY,draftKey:DRAFT_KEY,read:()=>copy(state),listings:()=>copy(allListings()),publishListing,enqueueDraft,closeListing,startArrangement,updateOrder,openComposer,render,routeTo,scrubLegacyDemoState});
globalThis.CivweaveFellowFareMarketplaceV2=api;
if(document.readyState==='loading')addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
