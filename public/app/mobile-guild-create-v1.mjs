import {completeGuildHostOnboarding} from './guild-host-onboarding-v1.mjs';
import {normalizeFoundingIntention} from './shared/starling-collective-v1.mjs';
import {CivweavePocketGuildNodeV1} from './pocket-guild-node-v1.mjs';

export const MOBILE_GUILD_CREATE_SCHEMA='civweave.mobile-guild-create.v3';
export const MOBILE_GUILD_EDGE_TEMPLATE_PATH='cloudflare/mobile-guild-edge';
const STATE_KEY='civweave.mobile-guild.v1';
const STEWARD_KEY='civweave.host-steward.v1';
const DIRECTORY_STATUS_KEY='civweave.mobile-guild.directory-status.v1';
const DIRECTORY_REGISTER_PATH='/api/guild-directory-register';
const DIRECTORY_PROOF_KIND='civweave.guild-directory-registration.v1';
const HISTORICAL_DIRECTORY_KINDS=new Set(['civweave.guild-genesis.v1','civweave.guild-edge-attachment.v1','civweave.guild-location-update.v1']);
const clean=(value,max=240)=>String(value??'').trim().slice(0,max);
const now=()=>new Date().toISOString();
const slug=value=>clean(value,120).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,42)||'guild';
const randomSuffix=()=>{try{return [...crypto.getRandomValues(new Uint8Array(5))].map(value=>value.toString(36)).join('').slice(0,8)}catch{return Math.random().toString(36).slice(2,10)}};
const b64url=bytes=>{let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/g,'')};
const randomSecret=()=>{const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);return b64url(bytes)};
const read=()=>{try{return JSON.parse(globalThis.localStorage?.getItem(STATE_KEY)||'null')}catch{return null}};
const write=value=>{try{globalThis.localStorage?.setItem(STATE_KEY,JSON.stringify(value));globalThis.localStorage?.setItem(STEWARD_KEY,'1')}catch{}return value};
function urlCharterContext(){try{const params=new URLSearchParams(globalThis.location?.search||'');const charterId=clean(params.get('charter'),180);if(!charterId)return null;const route=clean(params.get('charterRoute'),40);const sourceGuildId=clean(params.get('charterSource'),180);return Object.freeze({schema:'civweave.guild-charter-provenance.v1',charterId,route:['founder-transfer','mentor-direct'].includes(route)?route:null,sourceGuildId:sourceGuildId||null,capturedAt:now()})}catch{return null}}
function normalizeCharterContext(value){if(!value)return urlCharterContext();const charterId=clean(value.charterId||value.id,180);if(!charterId)return urlCharterContext();const route=clean(value.route,40);return Object.freeze({schema:'civweave.guild-charter-provenance.v1',charterId,route:['founder-transfer','mentor-direct'].includes(route)?route:null,sourceGuildId:clean(value.sourceGuildId||value.charterkeeperNodeId,180)||null,capturedAt:now()})}

async function loadClassic(src,globalName){
  if(globalThis[globalName])return globalThis[globalName];
  if(typeof document==='undefined')throw new Error(`${globalName} is not available in this runtime.`);
  await new Promise((resolve,reject)=>{
    const existing=[...(document.scripts||[])].find(script=>String(script.src||'').includes(src)),script=existing||document.createElement('script');
    const finish=error=>{clearTimeout(timer);script.removeEventListener('load',loaded);script.removeEventListener('error',failed);if(error){script.remove();reject(error)}else resolve()};
    const loaded=()=>finish(globalThis[globalName]?null:new Error(`${globalName} did not become available.`)),failed=()=>finish(new Error(`Could not load ${src}. Check your connection and try again.`));
    const timer=setTimeout(()=>finish(new Error(`Loading ${src} timed out. Check your connection and try again.`)),15000);
    script.addEventListener('load',loaded,{once:true});script.addEventListener('error',failed,{once:true});
    if(!existing){script.src=src;script.async=true;document.head.append(script)}
  });
  if(!globalThis[globalName])throw new Error(`${globalName} did not become available.`);return globalThis[globalName];
}
export async function ensurePocketMesh(){return loadClassic('/app/local-object-mesh-v146.js','CivweaveLocalMeshV146')}
export function createGuildId(displayName){return `${slug(displayName)}-${randomSuffix()}`}
function normalizeEdgeOrigin(value){const url=new URL(clean(value,2000));if(url.protocol!=='https:')throw new TypeError('The Guild public edge must use HTTPS.');url.pathname='/';url.search='';url.hash='';return url.origin}
function normalizeCloudUrl(value){try{const url=new URL(clean(value,2000));return url.protocol==='https:'?url.href.replace(/\/$/,''):null}catch{return null}}
function normalizeCloudFabric(value,origin){if(!value||typeof value!=='object')return null;const starterNodes=Array.isArray(value.starterNodes)?value.starterNodes.slice(0,12).map(node=>{const nodeId=clean(node?.nodeId,180),publicOrigin=normalizeCloudUrl(node?.publicOrigin);if(!nodeId||!publicOrigin)return null;return Object.freeze({nodeId,publicOrigin,runtime:clean(node?.runtime,80)||'cloudflare-workers-ai'})}).filter(Boolean):[];return Object.freeze({schema:clean(value.schema,120)||'civweave.guild-cloud-fabric.v1',status:clean(value.status,40)||'unknown',capacityOrigin:normalizeCloudUrl(value.capacityOrigin)||`${origin}/api/fabric/capacity`,manifestOrigin:normalizeCloudUrl(value.manifestOrigin)||`${origin}/api/fabric/manifest`,aiEnabled:Boolean(value.aiEnabled),starterNodes})}
function deployTemplateRef(){const explicit=clean(globalThis.CIVWEAVE_GUILD_EDGE_TEMPLATE_REF,120);if(explicit)return explicit;const host=clean(globalThis.location?.hostname,300).toLowerCase();return host.includes('staging')?'staging':'main'}
export function cloudflareDeployUrl(){const repo=`https://github.com/cerbanimo-dev/Civweave/tree/${encodeURIComponent(deployTemplateRef())}/${MOBILE_GUILD_EDGE_TEMPLATE_PATH}`;return `https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(repo)}`}
function withCloudCredentials(input){const state=input&&typeof input==='object'?{...input}:null;if(!state)return null;if(state.cloudAttached)return state;let changed=false;if(!/^[A-Za-z0-9_-]{40,200}$/.test(state.ownerKey||'')){state.ownerKey=randomSecret();changed=true}if(!/^[A-Za-z0-9_-]{40,200}$/.test(state.membershipKey||'')){state.membershipKey=randomSecret();changed=true}if(!/^[A-Za-z0-9_-]{40,200}$/.test(state.cloudPairingCode||'')){state.cloudPairingCode=randomSecret();changed=true}if(state.schema!==MOBILE_GUILD_CREATE_SCHEMA){state.schema=MOBILE_GUILD_CREATE_SCHEMA;changed=true}if(!state.cloudStage){state.cloudStage='ready-to-connect';changed=true}if(changed){state.updatedAt=now();write(state)}return state}
export function prepareCloudflareEdge(){const state=withCloudCredentials(read());if(!state)throw new Error('Create the local Guild before connecting Cloudflare.');return Object.freeze({...state,deployUrl:cloudflareDeployUrl()})}

function publicLocationFromPosition(position,{precise=false}={}){
  const latitude=Number(position?.coords?.latitude),longitude=Number(position?.coords?.longitude),accuracyMeters=Number(position?.coords?.accuracy),capturedAt=new Date(position?.timestamp||Date.now()).toISOString();
  if(!Number.isFinite(latitude)||latitude<-90||latitude>90||!Number.isFinite(longitude)||longitude<-180||longitude>180)throw new Error('The Guild location reading was invalid.');
  if(!Number.isFinite(accuracyMeters)||accuracyMeters<=0||accuracyMeters>5000)throw new Error('The Guild location reading is too broad. Move outdoors or near a window and try again.');
  if(precise&&accuracyMeters>250)throw new Error('A precise public Guild pin needs a location reading within 250 meters.');
  const coordinateDecimals=precise?6:3;
  return Object.freeze({schema:'civweave.hub-location.v1',latitude:Number(latitude.toFixed(coordinateDecimals)),longitude:Number(longitude.toFixed(coordinateDecimals)),precisionMeters:precise?Math.max(1,Math.ceil(accuracyMeters)):Math.max(100,Math.ceil(accuracyMeters/100)*100),coordinateDecimals,source:'guildkeeper-browser-geolocation',capturedAt,syncedAt:now()});
}
export function bestGuildLocation(){
  return new Promise((resolve,reject)=>{
    if(globalThis.isSecureContext===false)return reject(new Error('Guild setup needs an HTTPS page before it can request location.'));
    const geolocation=globalThis.navigator?.geolocation;if(!geolocation)return reject(new Error('This device cannot provide the Guild location. Location is required during Guild setup.'));
    let best=null,finished=false,watchId=null;
    const finish=(error=null)=>{if(finished)return;finished=true;if(watchId!==null)geolocation.clearWatch?.(watchId);clearTimeout(timer);if(best)return resolve(best);reject(error||new Error('No Guild location reading was available.'))};
    const timer=setTimeout(()=>finish(new Error('The Guild location did not settle. Move outdoors or near a window and try again.')),15000);
    watchId=geolocation.watchPosition(position=>{if(!best||position.coords.accuracy<best.coords.accuracy)best=position;if(best.coords.accuracy<=50)finish()},error=>finish(new Error(error?.code===1?'Location permission is required to create a Guild. Enable it for Civweave and try again.':'The Guild location could not be read. Move outdoors or near a window and try again.')),{enableHighAccuracy:true,maximumAge:0,timeout:14000});
  });
}
export async function captureGuildLocation({precise=false,position=null}={}){return publicLocationFromPosition(position||await bestGuildLocation(),{precise})}

function directoryRegisterUrl(){
  try{
    const hostname=clean(globalThis.location?.hostname,300).toLowerCase(),origin=clean(globalThis.location?.origin,1000);
    if(!hostname||!/^https?:\/\//i.test(origin))return null;
    if(['localhost','127.0.0.1','::1','[::1]'].includes(hostname))return new URL(DIRECTORY_REGISTER_PATH,origin);
    const coreOrigin=hostname.includes('staging')?'https://civweave-core-staging.cerbanimo.workers.dev':'https://civweave-core.cerbanimo.workers.dev';
    return new URL('/api/guild-directory/register',coreOrigin);
  }catch{return null}
}
function writeDirectoryStatus(value,state=read()){
  const packet=Object.freeze({schema:'civweave.mobile-guild-directory-status.v1',guildId:state?.guildId||null,publicOrigin:state?.primaryOrigin||null,ok:Boolean(value?.ok),status:clean(value?.status,80)||'pending',error:value?.error?clean(value.error,600):null,registration:value?.registration||null,updatedAt:now()});
  try{globalThis.localStorage?.setItem(DIRECTORY_STATUS_KEY,JSON.stringify(packet))}catch{}
  const node=globalThis.document?.getElementById?.('mobile-guild-cloud-status'),button=globalThis.document?.getElementById?.('attach-mobile-guild-edge');
  if(node&&state?.cloudAttached){
    const needsLocation=packet.status==='location-required';
    node.dataset.state=packet.ok?'ready':'failed';
    node.textContent=packet.ok
      ?`Guild online and published to the Guild Map. ${state.primaryOrigin||''}`.trim()
      :needsLocation
        ?'Guild online. Set this older Guild’s approximate Guild Map location on the founding phone to publish it.'
        :`Guild online, but Guild Map listing is pending: ${packet.error||'directory publication did not complete.'}`;
    if(button){
      button.disabled=packet.ok;
      button.textContent=packet.ok?'Public edge paired':needsLocation?'Set Guild Map location':'Retry Guild Map publish';
    }
  }
  try{globalThis.dispatchEvent?.(new CustomEvent('civweave:mobile-guild-directory-status',{detail:packet}))}catch{}
  return packet;
}
async function directoryRegistrationProof(current,mesh=null){
  const runtime=mesh||await ensurePocketMesh(),publicOrigin=normalizeEdgeOrigin(current.primaryOrigin),requestedAt=now();
  const proof=await runtime.createObject({id:`guild-directory-registration:${current.guildId}:${Date.now()}`,revision:1,kind:DIRECTORY_PROOF_KIND,purpose:'Authorize this founding device to publish the Guild location into the public Civweave Guild directory.',consent:'public',audience:[],publish:false,hopLimit:0,payload:{schema:DIRECTORY_PROOF_KIND,guildId:current.guildId,displayName:current.displayName,publicOrigin,location:current.location,requestedAt}});
  if(current.deviceId&&proof?.origin?.nodeId!==current.deviceId)throw new Error('The current signing key is not the Guild founding-device key.');
  return proof;
}
async function historicalDirectoryProofs(current,mesh){
  const rows=[],seen=new Set(),add=value=>{if(!value||!HISTORICAL_DIRECTORY_KINDS.has(clean(value.kind,160))||clean(value?.payload?.guildId,180)!==clean(current.guildId,180))return;if(value.revisionHash&&seen.has(value.revisionHash))return;if(value.revisionHash)seen.add(value.revisionHash);rows.push(value)};
  for(const id of [current.edgeAttachmentObjectId,current.genesisObjectId])if(id)try{add(await mesh.getObject(id))}catch{}
  try{for(const object of await mesh.listObjects())add(object)}catch{}
  rows.sort((a,b)=>{const priority=kind=>kind==='civweave.guild-location-update.v1'?3:kind==='civweave.guild-edge-attachment.v1'?2:1;return priority(b.kind)-priority(a.kind)||Date.parse(b.updatedAt||b.createdAt||0)-Date.parse(a.updatedAt||a.createdAt||0)});
  return rows.slice(0,12);
}
export async function registerMobileGuildDirectory(input=read()){
  const current=input&&typeof input==='object'?input:read();
  if(!current?.cloudAttached||!current?.primaryOrigin){const result=Object.freeze({ok:false,status:'not-public-yet'});writeDirectoryStatus(result,current);return result}
  if(!current.location){const result=Object.freeze({ok:false,status:'location-required',error:'A Guild Map location is required before this Guild can be published.'});writeDirectoryStatus(result,current);return result}
  const endpoint=directoryRegisterUrl();if(!endpoint){const result=Object.freeze({ok:false,status:'browser-route-unavailable',error:'The Guild directory route is unavailable in this browser context.'});writeDirectoryStatus(result,current);return result}
  const mesh=await ensurePocketMesh();let proof=null,freshProofError=null;
  try{proof=await directoryRegistrationProof(current,mesh)}catch(error){freshProofError=String(error?.message||error)}
  const historicalProofs=await historicalDirectoryProofs(current,mesh);
  if(!proof&&!historicalProofs.length)throw new Error(freshProofError||'No founding-device signed Guild record remains on this device for directory recovery.');
  const response=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({publicOrigin:normalizeEdgeOrigin(current.primaryOrigin),...(proof?{proof}:{}),historicalProofs})}),payload=await response.json().catch(()=>({}));
  if(!response.ok||payload?.ok!==true)throw new Error(payload?.error||payload?.message||freshProofError||`Guild directory returned HTTP ${response.status}.`);
  const result=Object.freeze({ok:true,status:'registered',registration:payload.registration||null});writeDirectoryStatus(result,current);
  try{globalThis.dispatchEvent?.(new CustomEvent('civweave:mobile-guild-directory-registered',{detail:{guildId:current.guildId,registration:payload.registration||null,at:now()}}))}catch{}
  return result;
}
async function registerDirectoryBestEffort(state){try{return await registerMobileGuildDirectory(state)}catch(error){const result=Object.freeze({ok:false,status:'pending',error:String(error?.message||error)});writeDirectoryStatus(result,state);return result}}

async function recordLocationObject(mesh,state,location){try{return await mesh.createObject({id:`guild-location:${state.guildId}:${Date.now()}`,revision:1,kind:'civweave.guild-location-update.v1',purpose:'Record the Guildkeeper-published map location for this Guild.',consent:'group',audience:[`guild:${state.guildId}`],publish:true,priority:100,payload:{schema:'civweave.guild-location-update.v1',guildId:state.guildId,location,updatedAt:now()}})}catch{return null}}
export async function updateMobileGuildLocation({precise=false,position=null}={}){
  const current=withCloudCredentials(read());if(!current)throw new Error('Create the local Guild before updating its location.');
  const proposed=await captureGuildLocation({precise,position});let location=proposed;
  if(current.cloudAttached&&current.primaryOrigin){
    const response=await fetch(new URL('/api/fabric/location',current.primaryOrigin),{method:'POST',headers:{'content-type':'application/json','authorization':`Bearer ${current.membershipKey}`},body:JSON.stringify({...proposed,publicPrecision:precise?'precise':'rounded',accuracyMeters:proposed.precisionMeters})}),payload=await response.json().catch(()=>({}));
    if(response.ok&&payload?.ok===true){if(payload.location)location=payload.location}else if(![404,405].includes(response.status))throw new Error(payload?.error||`Guild public edge returned HTTP ${response.status}.`);
  }
  const updatedAt=location.syncedAt||now(),next=Object.freeze({...current,schema:MOBILE_GUILD_CREATE_SCHEMA,location,updatedAt});write(next);
  const mesh=await ensurePocketMesh();await recordLocationObject(mesh,next,location);if(next.cloudAttached)await registerDirectoryBestEffort(next);
  if(typeof globalThis.CustomEvent==='function')globalThis.dispatchEvent?.(new CustomEvent('civweave:mobile-guild-location-updated',{detail:next}));
  return Object.freeze({...next,deployUrl:cloudflareDeployUrl()});
}

export async function createMobileGuild({displayName,guildId='',charter=null,foundingIntention}={}){
  const name=clean(displayName,120);if(!name)throw new TypeError('Give the Guild a name first.');
  const initialIntention=normalizeFoundingIntention(foundingIntention);
  const location=await captureGuildLocation({precise:false});
  const id=clean(guildId,180)||createGuildId(name),membershipKey=randomSecret(),cloudPairingCode=randomSecret(),charterContext=normalizeCharterContext(charter);
  const mesh=await ensurePocketMesh();
  const onboarding=await completeGuildHostOnboarding({guildId:id,primaryOrigin:null,membershipKey,route:'pocket-node',enablePocketNode:true});
  if(!onboarding.pocketNodeEnrolled)throw new Error(onboarding.pocketNodeError||'This device could not enroll as the Pocket Guild host.');
  const deviceId=await mesh.deviceId(),createdAt=now();
  const genesis=await mesh.createObject({id:`guild-genesis:${id}`,revision:1,kind:'civweave.guild-genesis.v1',purpose:'Create a Pocket-first Guild whose canonical identity begins on this device.',consent:'group',audience:[`guild:${id}`],publish:true,priority:100,payload:{schema:'civweave.guild-genesis.v1',guildId:id,displayName:name,foundingDeviceId:deviceId,hostRoute:'pocket-node',cloudAttached:false,workerCreated:false,downloadOriginUsedAsBackend:false,charter:charterContext,foundingIntention:initialIntention,location,createdAt}});
  const state=Object.freeze({schema:MOBILE_GUILD_CREATE_SCHEMA,guildId:id,displayName:name,deviceId,route:'pocket-node',cloudAttached:false,workerCreated:false,cloudStage:'ready-to-connect',membershipKey,ownerKey:randomSecret(),cloudPairingCode,downloadOriginUsedAsBackend:false,charter:charterContext,foundingIntention:initialIntention,location,createdAt,updatedAt:createdAt,genesisObjectId:genesis.id});write(state);
  if(typeof globalThis.CustomEvent==='function')globalThis.dispatchEvent?.(new CustomEvent('civweave:mobile-guild-created',{detail:state}));
  return Object.freeze({...state,deployUrl:cloudflareDeployUrl()});
}

export async function attachCloudflareEdge({primaryOrigin}={}){
  let state=withCloudCredentials(read());if(!state)throw new Error('Create the local Guild before pairing a public edge.');
  if(state.cloudAttached){
    if(!state.location){const migrated=await updateMobileGuildLocation({precise:false});setTimeout(()=>{const current=read();if(current?.location)void registerDirectoryBestEffort(current)},0);return migrated}
    await registerDirectoryBestEffort(state);setTimeout(()=>void registerDirectoryBestEffort(read()),0);return Object.freeze({...state,deployUrl:cloudflareDeployUrl()})
  }
  if(!state.location){state=await updateMobileGuildLocation({precise:false})}
  const origin=normalizeEdgeOrigin(primaryOrigin),response=await fetch(new URL('/api/guild/claim',origin),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({guildId:state.guildId,displayName:state.displayName,foundingDeviceId:state.deviceId,claimToken:state.cloudPairingCode,membershipKey:state.membershipKey,ownerKey:state.ownerKey,charter:state.charter||undefined,location:state.location})});
  const payload=await response.json().catch(()=>({}));if(!response.ok||payload?.ok!==true)throw new Error(payload?.error||`Guild public edge returned HTTP ${response.status}.`);if(payload.guildId&&payload.guildId!==state.guildId)throw new Error('The deployed public edge belongs to a different Guild ID.');
  const cloudFabric=normalizeCloudFabric(payload.infrastructure,origin);await CivweavePocketGuildNodeV1.attachPrimary(origin,{membershipKey:state.membershipKey});
  const mesh=await ensurePocketMesh(),attachedAt=now();
  const attachment=await mesh.createObject({id:`guild-edge:${state.guildId}`,revision:1,kind:'civweave.guild-edge-attachment.v1',purpose:'Attach this Guild identity to its Guildkeeper-owned always-online Cloudflare Guild fabric.',consent:'group',audience:[`guild:${state.guildId}`],publish:true,priority:100,payload:{schema:'civweave.guild-edge-attachment.v1',guildId:state.guildId,primaryOrigin:origin,cloudProvider:'cloudflare',workerCreated:true,downloadOriginUsedAsBackend:false,cloudFabric,charter:state.charter||null,location:payload.location||state.location,attachedAt}});
  const next=Object.freeze({...state,schema:MOBILE_GUILD_CREATE_SCHEMA,cloudAttached:true,workerCreated:true,cloudStage:'online',primaryOrigin:origin,primaryGateway:payload.primaryGateway||origin,cloudFabric,location:payload.location||state.location,cloudPairingCode:null,edgeAttachmentObjectId:attachment.id,attachedAt,updatedAt:attachedAt});write(next);
  try{await CivweavePocketGuildNodeV1.syncPrimary()}catch{}await registerDirectoryBestEffort(next);
  if(typeof globalThis.CustomEvent==='function')globalThis.dispatchEvent?.(new CustomEvent('civweave:mobile-guild-cloud-attached',{detail:next}));
  return Object.freeze({...next,deployUrl:cloudflareDeployUrl()});
}

export function mobileGuildStatus(){const state=read();return state?Object.freeze({...state,deployUrl:cloudflareDeployUrl()}):null}

// An explicit continuation uses the same resident admission and selection owner
// as the Guild tab. Founding credentials never become a resident session.
export async function continueMobileGuild(){
  const state=read();
  if(!state?.guildId||state.cloudAttached!==true||!state.primaryOrigin)throw new Error('Pair this local Guild with its public edge before signing in. Your local Guild remains on this device.');
  const url=new URL(state.primaryOrigin);
  if(url.protocol!=='https:'||url.username||url.password)throw new Error('This Guild needs its own valid HTTPS public edge before signing in.');
  const origin=url.origin,guildId=clean(state.guildId,180),deviceId=clean(state.deviceId,300);
  const assertCurrentGuild=()=>{
    const current=read();
    if(current?.cloudAttached!==true||current?.guildId!==guildId||current?.deviceId!==state.deviceId||current?.primaryOrigin!==state.primaryOrigin)throw new Error('The local Guild changed during sign-in. Check the current Guild and try again.');
  };
  const response=await fetch(new URL('/api/guild/status',origin),{cache:'no-store',redirect:'error',credentials:'omit',signal:globalThis.AbortSignal?.timeout?.(15000),headers:{accept:'application/json'}}),live=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(live?.error||`This Guild could not be reached (HTTP ${response.status}). Its local identity and public-edge pairing are still saved.`);
  if(live?.ok!==true||live.claimed!==true||live.guildId!==guildId||!deviceId||live.foundingDeviceId!==deviceId)throw new Error('The public edge does not match this local Guild and its founding device. Check the paired Guild before signing in.');
  const nodes=(Array.isArray(live.infrastructure?.starterNodes)?live.infrastructure.starterNodes:[]).slice(0,12).filter(row=>{
    try{const nodeUrl=new URL(row.publicOrigin);return /^[A-Za-z0-9_-]{1,180}$/.test(row.nodeId)&&nodeUrl.protocol==='https:'&&!nodeUrl.username&&!nodeUrl.password&&nodeUrl.origin===origin}catch{return false}
  });
  if(live.infrastructure?.status!=='ready'||!nodes.length)throw new Error('This Guild public edge is paired, but its member service is not ready yet. Try again after the Guild Cloud finishes setup.');
  const access=await loadClassic('/app/host-node-session-v1.js?v=1.0.138-first-guild-continuation','CivweaveHostNodeSessionV1');
  if(access.verifiedMemberLogin!==true||!access.join||!access.status||!access.selectSession)throw new Error('Refresh Civweave to load the current Guild member sign-in, then try again.');
  assertCurrentGuild();
  const priorSelection=access.selectedOrigin(),prior=access.sessionFor(origin),requestedNodeId=nodes.some(row=>row.nodeId===prior?.nodeId)?prior.nodeId:nodes[0].nodeId;
  let joined;
  try{joined=await access.join(origin,{nodeId:requestedNodeId,requireMemberSession:true})}
  catch(error){if([404,405].includes(error?.status))throw new Error('This older Guild Cloud does not support member sign-in yet. Update its Guild Cloud, then try again. Your local Guild and pairing remain saved.');throw error}
  const session=joined?.session;
  if(joined?.legacy===true||session?.authMode==='legacy-guildkeeper'||session?.origin!==origin||session?.nodeId!==requestedNodeId||!session?.userId)throw new Error('The Guild did not return a matching authenticated member session.');
  const verified=await access.status(session.nodeId,{requireMemberSession:true});
  if(verified?.ok!==true||verified.legacy===true||verified.nodeId!==session.nodeId||verified.userId!==session.userId||verified.member?.nodeId!==session.nodeId||verified.member?.userId!==session.userId||verified.capacity?.guildId!==guildId)throw new Error('The member status does not match this Guild. Sign-in is not ready; try again.');
  assertCurrentGuild();
  if(access.selectedOrigin()!==priorSelection&&access.selectedOrigin()!==origin)throw new Error('Your selected Guild changed during sign-in. Return here when you want to continue into this Guild.');
  access.selectSession({origin,nodeId:session.nodeId,displayName:state.displayName});
  return Object.freeze({guildId,nodeId:session.nodeId,displayName:clean(state.displayName,120)||guildId,memberReady:true});
}

async function geolocationPermissionState(){try{return clean((await globalThis.navigator?.permissions?.query?.({name:'geolocation'}))?.state,40)||'prompt'}catch{return'prompt'}}
function selfHealPublicDirectory(){
  const eligible=()=>{const state=read();return state?.cloudAttached&&state?.primaryOrigin?state:null};
  if(!eligible())return false;
  let running=false;
  const run=async()=>{
    const state=eligible();if(!state||running)return;running=true;
    try{
      if(!state.location){
        if(await geolocationPermissionState()==='granted'){
          try{await updateMobileGuildLocation({precise:false});return}catch(error){writeDirectoryStatus({ok:false,status:'location-required',error:String(error?.message||error)},state);return}
        }
        writeDirectoryStatus({ok:false,status:'location-required',error:'Set this Guild’s approximate map location on the founding phone to publish it.'},state);return;
      }
      await registerDirectoryBestEffort(state);
    }finally{running=false}
  };
  const schedule=()=>[250,2500,8000].forEach(delay=>setTimeout(()=>void run(),delay));
  if(typeof document!=='undefined'&&document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
  globalThis.addEventListener?.('pageshow',()=>setTimeout(()=>void run(),250));
  globalThis.addEventListener?.('online',()=>setTimeout(()=>void run(),250));
  return true;
}

export const CivweaveMobileGuildCreateV1=Object.freeze({schema:MOBILE_GUILD_CREATE_SCHEMA,ensurePocketMesh,createGuildId,cloudflareDeployUrl,prepareCloudflareEdge,bestGuildLocation,captureGuildLocation,registerMobileGuildDirectory,updateMobileGuildLocation,createMobileGuild,attachCloudflareEdge,mobileGuildStatus,continueMobileGuild,urlCharterContext,selfHealPublicDirectory});
globalThis.CivweaveMobileGuildCreateV1=CivweaveMobileGuildCreateV1;
selfHealPublicDirectory();
