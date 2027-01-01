(()=>{
'use strict';

const VERSION='1.0.138-host-node-session-v8-first-guild-continuation';
const SESSION_KEY='civweave.host-capacity.sessions.v1';
const CREDENTIAL_KEY='civweave.host-node.credentials.v1';
const SELECTION_KEY='civweave.host-node.selection.v1';
const HOST_ENDPOINT_KEY='federation-finder.physical-node-endpoint';
const STEWARD_KEY='civweave.host-steward.v1';
const MOBILE_GUILD_KEY='civweave.mobile-guild.v1';
const SIGNED_OUT_KEY='civweave.host-node.signed-out.v1';
const DEFAULT_NEURONS_PER_CHAT=12;
const guildHostOnboardingInFlight=new Map();

if(globalThis.CivweaveHostNodeSessionV1?.version===VERSION)return;

const clean=(value,max=12000)=>String(value??'').trim().slice(0,max);
const parse=(value,fallback)=>{try{return JSON.parse(value)??fallback}catch{return fallback}};
const clone=value=>value==null?value:structuredClone(value);
const finite=value=>Number.isFinite(Number(value))&&Number(value)>=0?Math.floor(Number(value)):null;

function normalizedOrigin(value){try{const url=new URL(clean(value,2000));return url.protocol==='https:'&&!url.username&&!url.password?url.origin:''}catch{return''}}
function storageObject(storage,key){try{const value=parse(storage.getItem(key),{});return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}}
function randomToken(bytes=32){const data=crypto.getRandomValues(new Uint8Array(bytes));let binary='';for(const byte of data)binary+=String.fromCharCode(byte);return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/g,'')}
function credentials(){return storageObject(localStorage,CREDENTIAL_KEY)}
function saveCredentials(value){try{localStorage.setItem(CREDENTIAL_KEY,JSON.stringify(value));return true}catch{return false}}
function credentialFor(origin,{create=false,nodeId=''}={}){const host=normalizedOrigin(origin);if(!host)return null;const key=nodeId?`${host}#${clean(nodeId,180)}`:host,all=credentials(),saved=all[key]||all[host];if(saved?.userId&&saved?.credential)return saved;if(!create)return null;const next={schema:'civweave.host-node-device-login.v1',userId:`cwres:${randomToken(18)}`,credential:randomToken(32),createdAt:new Date().toISOString()};all[key]=next;if(!saveCredentials(all))throw new Error('This browser blocked persistent Guild login storage.');return next}
function isSignedOut(origin,nodeId){const all=storageObject(localStorage,SIGNED_OUT_KEY);return Boolean(all[normalizedOrigin(origin)+'#'+clean(nodeId,180)])}
function clearSignedOut(origin,nodeId){const all=storageObject(localStorage,SIGNED_OUT_KEY);delete all[normalizedOrigin(origin)+'#'+clean(nodeId,180)];localStorage.setItem(SIGNED_OUT_KEY,JSON.stringify(all))}
function sessions(){return storageObject(sessionStorage,SESSION_KEY)}
function saveSessions(value){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(value));return true}catch{return false}}
function sessionFor(selector=''){const all=sessions(),wanted=clean(selector,2000),wantedOrigin=normalizedOrigin(wanted);const rows=Object.values(all).filter(item=>item?.nodeId&&item?.token&&normalizedOrigin(item.origin)&&(!item.expiresAt||Date.parse(item.expiresAt)>Date.now()));return wanted?(rows.find(item=>item.nodeId===wanted||item.origin===wantedOrigin)||null):(rows[0]||null)}
function telemetryFor(selector=''){const session=sessionFor(selector);return session?.telemetry?clone(session.telemetry):null}
function setSession(envelope,{quota=null,emit=true}={}){const source=envelope?.capacitySession||envelope;const nodeId=clean(source?.nodeId,180),token=clean(source?.token,20000),origin=normalizedOrigin(source?.origin),userId=clean(source?.userId,180);if(!nodeId||!token||!origin||!userId)throw new TypeError('Guild capacity session must include nodeId, userId, HTTPS origin, and token.');const all=sessions(),prior=all[nodeId]||{},remaining=finite(quota?.includedRemainingNeurons);all[nodeId]={nodeId,userId,origin,token,seatClass:clean(source?.seatClass,40)||prior.seatClass||null,authMode:clean(source?.authMode,80)||prior.authMode||null,expiresAt:source.expiresAt||null,telemetry:{...prior.telemetry,...(remaining==null?{}:{remainingNeurons:remaining,approximateTurnsLeft:Math.floor(remaining/Math.max(1,Number(prior?.telemetry?.averageNeuronsPerTurn)||DEFAULT_NEURONS_PER_CHAT))}),updatedAt:new Date().toISOString()}};if(!saveSessions(all))throw new Error('This browser blocked the temporary Guild session.');if(emit)dispatchEvent(new CustomEvent('civweave:capacity-session-ready',{detail:{nodeId,userId,origin,authMode:all[nodeId].authMode,expiresAt:source.expiresAt||null,quota:clone(quota)}}));return clone(all[nodeId])}
function clearSession(selector=''){const all=sessions(),wanted=clean(selector,2000),wantedOrigin=normalizedOrigin(wanted);for(const [nodeId,item]of Object.entries(all))if(!wanted||nodeId===wanted||item?.origin===wantedOrigin)delete all[nodeId];saveSessions(all);dispatchEvent(new CustomEvent('civweave:capacity-session-cleared',{detail:{selector:wanted||null}}));return true}
function stewardBrowser(){try{return localStorage.getItem(STEWARD_KEY)==='1'}catch{return false}}
function legacyGuildkeeperCredential(origin,nodeId=''){
  const host=normalizedOrigin(origin);if(!host)return null;
  let state={};try{state=parse(localStorage.getItem(MOBILE_GUILD_KEY),{})||{}}catch{}
  if(state?.cloudAttached!==true||normalizedOrigin(state?.primaryOrigin||state?.primaryGateway)!==host)return null;
  const membershipKey=clean(state?.membershipKey,400),guildId=clean(state?.guildId,180),deviceId=clean(state?.deviceId,180),wanted=clean(nodeId,180),starterNodes=Array.isArray(state?.cloudFabric?.starterNodes)?state.cloudFabric.starterNodes.map(row=>clean(row?.nodeId,180)).filter(Boolean):[];
  if(!/^[A-Za-z0-9_-]{40,200}$/.test(membershipKey)||!guildId||!deviceId)return null;
  if(wanted&&wanted!==guildId&&!starterNodes.includes(wanted))return null;
  return Object.freeze({token:membershipKey,nodeId:wanted||starterNodes[0]||guildId,userId:deviceId,guildId,displayName:clean(state?.displayName,180)||guildId,authMode:'legacy-guildkeeper'});
}
async function ensureGuildHostOnboarding(session){if(!stewardBrowser()||!session?.nodeId||!session?.origin)return null;
  // Mobile creation already owns this Pocket Guild's enrollment. A resident
  // starter-node ID must never replace the founding Guild identity or sync key.
  if(legacyGuildkeeperCredential(session.origin,session.nodeId))return null;
  const key=`${session.origin}#${session.nodeId}`;if(guildHostOnboardingInFlight.has(key))return guildHostOnboardingInFlight.get(key);const task=import('/app/guild-host-onboarding-v1.mjs').then(async module=>{const prior=module.onboardingStatus?.();if(prior?.guildId===session.nodeId&&(prior.pocketNodeEnrolled===true||prior.selectedRoute==='persistent-local-node'))return prior;const result=await module.completeGuildHostOnboarding({guildId:session.nodeId,primaryOrigin:session.origin,route:'auto'});dispatchEvent(new CustomEvent('civweave:guild-host-ready',{detail:{guildId:session.nodeId,origin:session.origin,route:result.selectedRoute,pocketNodeEnrolled:Boolean(result.pocketNodeEnrolled)}}));return result}).catch(error=>{dispatchEvent(new CustomEvent('civweave:guild-host-onboarding-unavailable',{detail:{guildId:session.nodeId,origin:session.origin,error:String(error?.message||error)}}));return null}).finally(()=>guildHostOnboardingInFlight.delete(key));guildHostOnboardingInFlight.set(key,task);return task}
async function jsonRequest(url,options={}){const response=await fetch(url,{cache:'no-store',...options,headers:{accept:'application/json',...(options.headers||{})}});const payload=await response.json().catch(()=>({}));if(!response.ok){const error=new Error(clean(payload?.error||`Guild returned HTTP ${response.status}.`,1200));error.status=response.status;error.payload=payload;throw error}return payload}
function activateLegacyGuildkeeper(host,requestedNodeId=''){
  const legacy=legacyGuildkeeperCredential(host,requestedNodeId);if(!legacy)return null;
  const session=setSession({nodeId:legacy.nodeId,userId:legacy.userId,origin:host,token:legacy.token,seatClass:'guildkeeper',authMode:legacy.authMode},{quota:null});clearSignedOut(host,session.nodeId);
  const packet={ok:true,schema:'civweave.legacy-mobile-guildkeeper-session.v1',legacy:true,idempotent:true,nodeId:session.nodeId,userId:session.userId,member:{nodeId:session.nodeId,userId:session.userId,seatClass:'guildkeeper',billingStatus:'guild-owned'},quota:null,session};
  dispatchEvent(new CustomEvent('civweave:host-node-logged-in',{detail:{nodeId:session.nodeId,userId:session.userId,origin:session.origin,quota:null,idempotent:true,authMode:legacy.authMode}}));
  void ensureGuildHostOnboarding(session);return packet;
}
function reconnectLegacyGuildkeeper(origin,nodeId=''){
  const host=normalizedOrigin(origin);
  const packet=host&&activateLegacyGuildkeeper(host,clean(nodeId,180));
  if(!packet)throw new Error('This device has no founding Guildkeeper credential for that Guild.');
  return packet;
}
async function join(origin,{createCredential=true,nodeId='',requireMemberSession=false}={}){
  const host=normalizedOrigin(origin);if(!host)throw new TypeError('A valid HTTPS Guild origin is required.');
  const requestedNodeId=clean(nodeId,180),identity=credentialFor(host,{create:createCredential,nodeId:requestedNodeId});
  if(!identity)throw new Error('This device has no saved login for that Guild.');
  const endpoint=new URL('/api/ai/node/session',host);if(requestedNodeId)endpoint.searchParams.set('nodeId',requestedNodeId);
  try{
    const packet=await jsonRequest(endpoint,{method:'POST',...(requireMemberSession?{redirect:'error',signal:globalThis.AbortSignal?.timeout?.(15000)}:{}),headers:{'content-type':'application/json',...(requestedNodeId?{'x-civweave-node-id':requestedNodeId}:{})},body:JSON.stringify({userId:identity.userId,credential:identity.credential})});
    if(requireMemberSession){
      const source=packet?.capacitySession,member=packet?.member;
      if(packet?.ok!==true||packet.legacy===true||source?.authMode==='legacy-guildkeeper'||normalizedOrigin(source?.origin)!==host||source?.userId!==identity.userId||!source?.nodeId||(requestedNodeId&&source.nodeId!==requestedNodeId)||member?.nodeId!==source.nodeId||member?.userId!==identity.userId||!Number.isFinite(Date.parse(source?.expiresAt))||Date.parse(source.expiresAt)<=Date.now())
        throw new Error('The Guild member session does not match this device and the requested Guild.');
    }
    const session=setSession(packet,{quota:packet.quota||null});clearSignedOut(host,session.nodeId);
    dispatchEvent(new CustomEvent('civweave:host-node-logged-in',{detail:{nodeId:session.nodeId,userId:session.userId,origin:session.origin,quota:clone(packet.quota||null),idempotent:Boolean(packet.idempotent)}}));
    void ensureGuildHostOnboarding(session);return{...packet,session};
  }catch(error){
    if(!requireMemberSession&&(error?.status===404||error?.status===405)){const legacy=activateLegacyGuildkeeper(host,requestedNodeId);if(legacy)return legacy}
    throw error;
  }
}
async function status(selector='',{requireMemberSession=false}={}){const session=sessionFor(selector);if(!session)throw new Error('This device is not logged in to a Guild.');if(requireMemberSession&&session.authMode==='legacy-guildkeeper')throw new Error('A verified member session is required.');try{if(session.authMode==='legacy-guildkeeper'){const packet=await jsonRequest(new URL('/api/fabric/capacity',session.origin));dispatchEvent(new CustomEvent('civweave:host-node-health',{detail:{nodeId:session.nodeId,origin:session.origin,member:{nodeId:session.nodeId,userId:session.userId,seatClass:'guildkeeper'},capacity:clone(packet||null),quota:null,authMode:session.authMode,at:new Date().toISOString()}}));return{ok:true,legacy:true,nodeId:session.nodeId,userId:session.userId,capacity:packet,quota:null}}const endpoint=new URL('/api/ai/node/session',session.origin);endpoint.searchParams.set('nodeId',session.nodeId);const packet=await jsonRequest(endpoint,{...(requireMemberSession?{redirect:'error',signal:globalThis.AbortSignal?.timeout?.(15000)}:{}),headers:{authorization:`Bearer ${session.token}`,'x-civweave-node-id':session.nodeId}});const updated=setSession({...session,seatClass:packet.member?.seatClass||session.seatClass},{quota:packet.quota||null,emit:false});dispatchEvent(new CustomEvent('civweave:host-node-health',{detail:{nodeId:updated.nodeId,origin:updated.origin,member:clone(packet.member||null),capacity:clone(packet.capacity||null),quota:clone(packet.quota||null),at:new Date().toISOString()}}));return packet}catch(error){if(error.status===401||error.status===403)clearSession(session.nodeId);throw error}}
function selectedRecord(){try{const saved=parse(localStorage.getItem(SELECTION_KEY),{}),origin=normalizedOrigin(saved?.origin)||normalizedOrigin(localStorage.getItem(HOST_ENDPOINT_KEY)||'');return{origin,nodeId:clean(saved?.nodeId,180)}}catch{return{origin:'',nodeId:''}}}
function selectedOrigin(){return selectedRecord().origin}
function selectSession({origin,nodeId='',displayName=''}={}){
  const host=normalizedOrigin(origin);
  if(!host)throw new TypeError('Select a valid HTTPS Guild.');
  const id=clean(nodeId,180);
  const session=sessionFor(id||host);
  if(!session)throw new Error('You must be logged in to this Guild before selecting it.');
  if(session.origin!==host||(id&&session.nodeId!==id))throw new Error('Selected Guild session does not belong to this Guild.');
  const selection=Object.freeze({schema:'civweave.host-node-selection.v1',origin:host,nodeId:session.nodeId,
    displayName:clean(displayName,160)||null,selectedAt:new Date().toISOString(),source:'guild-tab-access-v1'});
  localStorage.setItem(SELECTION_KEY,JSON.stringify(selection));
  localStorage.setItem(HOST_ENDPOINT_KEY,host);
  dispatchEvent(new CustomEvent('civweave:host-node-selected',{detail:selection}));
  return selection;
}
function deselectGuild(){
  localStorage.removeItem(SELECTION_KEY);
  localStorage.removeItem(HOST_ENDPOINT_KEY);
  dispatchEvent(new CustomEvent('civweave:host-node-selected',{detail:{schema:'civweave.host-node-selection.v1',origin:null,nodeId:null,source:'guild-tab-access-v1',deselected:true}}));
  void globalThis.CivweaveHostNodeStatusSelectionV1?.clearReleaseSource?.('guild-deselected');
  return true;
}
function signOut(selector=''){
  const selected=selectedRecord();
  const target=selector||selected.nodeId||selected.origin;
  const session=target&&sessionFor(target);
  if(!session)throw new Error('No logged-in Guild session is available to sign out.');
  const all=storageObject(localStorage,SIGNED_OUT_KEY);all[session.origin+'#'+session.nodeId]=true;
  localStorage.setItem(SIGNED_OUT_KEY,JSON.stringify(all));
  return clearSession(target);
}
async function leaveGuild(selector=''){
  const selected=selectedRecord(),session=sessionFor(selector||selected.nodeId||selected.origin);
  if(!session)throw new Error('Log in to a Guild before requesting departure.');
  if(session.authMode==='legacy-guildkeeper'||session.seatClass==='guildkeeper')
    throw new Error('Guildkeeper founders cannot relinquish their Guild through resident departure.');
  const endpoint=new URL('/api/ai/node/session',session.origin);
  endpoint.searchParams.set('nodeId',session.nodeId);
  // A remote departure requires server authorization; do not falsely treat a
  // local logout or network error as releasing an occupied Guild seat.
  const result=await jsonRequest(endpoint,{method:'DELETE',headers:{authorization:'Bearer '+session.token,'x-civweave-node-id':session.nodeId}});
  if(result?.left!==true)throw new Error('The Guild did not confirm this resident departure.');
  clearSession(session.nodeId);
  forgetCredential(session.origin,session.nodeId);
  forgetCredential(session.origin);
  if(selected.origin===session.origin&&(selected.nodeId===session.nodeId||!selected.nodeId))deselectGuild();
  dispatchEvent(new CustomEvent('civweave:host-node-left',{detail:{nodeId:session.nodeId,origin:session.origin}}));
  return result;
}
async function ensureSelected(){const selected=selectedRecord();if(!selected.origin)return null;const candidate=sessionFor(selected.nodeId||selected.origin),active=candidate?.origin===selected.origin&&(!selected.nodeId||candidate.nodeId===selected.nodeId)?candidate:null;if(active){void ensureGuildHostOnboarding(active);return active}if(isSignedOut(selected.origin,selected.nodeId))return null;const saved=credentialFor(selected.origin,{nodeId:selected.nodeId}),legacy=legacyGuildkeeperCredential(selected.origin,selected.nodeId);if(!saved&&!legacy)return null;const packet=await join(selected.origin,{createCredential:!saved&&Boolean(legacy),nodeId:selected.nodeId});return packet.session}
function recordUsage({nodeId='',chargedNeurons=0,quota=null}={}){const session=sessionFor(nodeId);if(!session)return null;const all=sessions(),row=all[session.nodeId];if(!row)return null;const charged=Math.max(0,finite(chargedNeurons)||0),priorAverage=Number(row?.telemetry?.averageNeuronsPerTurn)||DEFAULT_NEURONS_PER_CHAT;const turns=Math.max(0,Number(row?.telemetry?.measuredTurns)||0),average=charged>0?(turns?priorAverage*.65+charged*.35:charged):priorAverage;const remaining=finite(quota?.includedRemainingNeurons)??finite(row?.telemetry?.remainingNeurons);const telemetry={chargedNeurons:charged,remainingNeurons:remaining,averageNeuronsPerTurn:Number(average.toFixed(2)),measuredTurns:turns+(charged>0?1:0),approximateTurnsLeft:remaining==null?null:Math.max(0,Math.floor(remaining/Math.max(1,average))),updatedAt:new Date().toISOString()};row.telemetry=telemetry;all[session.nodeId]=row;saveSessions(all);dispatchEvent(new CustomEvent('civweave:ai-neuron-usage',{detail:{nodeId:session.nodeId,origin:session.origin,...clone(telemetry)}}));return clone(telemetry)}
function forgetCredential(origin,nodeId=''){const host=normalizedOrigin(origin);if(!host)return false;const all=credentials();delete all[nodeId?`${host}#${clean(nodeId,180)}`:host];return saveCredentials(all)}
function publicStatus(){return{version:VERSION,selectedOrigin:selectedOrigin(),sessions:Object.values(sessions()).map(item=>({nodeId:item.nodeId,userId:item.userId,origin:item.origin,seatClass:item.seatClass||null,authMode:item.authMode||null,expiresAt:item.expiresAt||null,active:!item.expiresAt||Date.parse(item.expiresAt)>Date.now(),telemetry:clone(item.telemetry||null)}))}}
function loadPaidJoinExtension(){if(typeof document==='undefined'||location.pathname.startsWith('/creator-suite/')||location.pathname.startsWith('/MUD/'))return false;const assets=[['/app/host-node-paid-join-v1.js?v=paid-only-hub-join-v2-citizen-patron','civweavePaidHubJoin','v2'],['/app/host-node-status-selection-v1.js?v=paid-only-hub-join-v1','civweaveHostStatusSelection','v1']];let loaded=false;for(const[src,key,value]of assets){if(document.querySelector(`script[data-${key.replace(/[A-Z]/g,letter=>`-${letter.toLowerCase()}`)}]`))continue;const script=document.createElement('script');script.src=src;script.async=true;script.dataset[key]=value;document.head.append(script);loaded=true}return loaded}

globalThis.CivweaveHostNodeSessionV1=Object.freeze({version:VERSION,verifiedMemberLogin:true,sessionKey:SESSION_KEY,credentialKey:CREDENTIAL_KEY,selectionKey:SELECTION_KEY,join,status,ensureSelected,setSession,sessionFor,telemetryFor,recordUsage,clearSession,selectedOrigin,selectSession,deselectGuild,signOut,leaveGuild,hasCredential:(origin,nodeId='')=>Boolean(credentialFor(origin,{nodeId})||legacyGuildkeeperCredential(origin,nodeId)),forgetCredential,publicStatus,ensureGuildHostOnboarding,legacyGuildkeeperCredential,reconnectLegacyGuildkeeper});
dispatchEvent(new CustomEvent('civweave:host-node-session-ready',{detail:{version:VERSION,sessionCount:publicStatus().sessions.length}}));
loadPaidJoinExtension();
})();
