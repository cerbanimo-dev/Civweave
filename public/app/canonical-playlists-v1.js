(()=>{
'use strict';
if(globalThis.CivweaveCanonicalPlaylistsV1)return;

const VERSION='1.2.0-community-local-v1';
const SCHEMA='civweave.canonical-playlists.v1';
const PROPOSAL_SCHEMA='civweave.canonical-playlist-proposal.v1';
const TRACK_SCHEMA='civweave.canonical-track.v1';
const RIGHTS_SCHEMA='civweave.cerbanimo-family-music-rights.v1';
const STORE_KEY='civweave.canonical-playlists.v1';
const CHANNEL='civweave.canonical-playlists.v1';
const OPEN_MUSIC_BATCH='/downloads/hub-media/open-music/daily-batch.json';
const OPEN_MUSIC_MANIFEST='/downloads/hub-media/open-music/lazy-manifest.json';
const FAMILY_MUSIC_POLICY='/downloads/hub-media/cerbanimo-family-music-policy.json';
const ALLOWED_OPEN_LICENSES=new Set(['PUBLIC-DOMAIN','CC0','CC-BY','CC-BY-SA']);
const PROVIDERS=['spotify','appleMusic','youtubeMusic','youtube','bandcamp','soundcloud','tidal','deezer'];
const FAMILY_PRODUCTS=Object.freeze(['cerbanimo','civweave','living-school','fellowfare','anarchadia','commonweave']);
const PLAYLISTS=Object.freeze({
  anarchadia:Object.freeze({id:'anarchadia',label:'Anarchadia',spotifyPlaylistId:'2AsCLZiAPlUYHOcogllTia'}),
  cerbanimo:Object.freeze({id:'cerbanimo',label:'Cerbanimo',spotifyPlaylistId:'1CB3LLMSnuDwD013B1ZY3M'}),
  'living-school':Object.freeze({id:'living-school',label:'Living School',spotifyPlaylistId:'2MwmQdjHyRBIu8Wy9iXWUm'}),
  fellowfare:Object.freeze({id:'fellowfare',label:'FellowFare',spotifyPlaylistId:'1q6YDYRU6hekl2MkHkI2X3'}),
  civweave:Object.freeze({id:'civweave',label:'Civweave',spotifyPlaylistId:'2BLWIhSfHdbcfG5rP8IqoX'})
});
const clean=(value,max=4000)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const copy=value=>globalThis.structuredClone?structuredClone(value):JSON.parse(JSON.stringify(value));
const uid=prefix=>`${prefix}:${globalThis.crypto?.randomUUID?.()||`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
const now=()=>new Date().toISOString();
const clamp01=value=>Math.max(0,Math.min(1,Number(value)||0));
const integer=(value,max=86400)=>{const n=Math.round(Number(value)||0);return Math.max(0,Math.min(max,n))};
function parse(raw,fallback){try{return JSON.parse(raw)??fallback}catch{return fallback}}
function spotifyTrackId(value){
  const raw=clean(value,1000);if(!raw)return'';
  const uri=raw.match(/^spotify:track:([A-Za-z0-9]{22})$/i);if(uri)return uri[1];
  const url=raw.match(/open\.spotify\.com\/track\/([A-Za-z0-9]{22})/i);if(url)return url[1];
  return /^[A-Za-z0-9]{22}$/.test(raw)?raw:'';
}
function spotifyTrackUrl(value){const id=spotifyTrackId(value);return id?`https://open.spotify.com/track/${id}`:''}
function normalizedProviderLinks(input={}){
  const links={};
  for(const provider of PROVIDERS){
    const raw=clean(input?.[provider]||input?.[`${provider}Url`]||'',1800);
    if(raw)links[provider]=raw;
  }
  const spotify=spotifyTrackUrl(links.spotify||input.spotify||input.spotifyUrl||input.spotifyTrackId);
  if(spotify)links.spotify=spotify;
  return links;
}
function cerbanimoFamilyRights(source={}){
  const createdAt=clean(source.createdAt||source.creationAt||'',80)||now();
  return {
    schema:RIGHTS_SCHEMA,
    grant:'cerbanimo-family-stream-and-store',
    trigger:'cerbanimo-created',
    grantBasis:'cerbanimo-creation-terms',
    grantedAt:clean(source.rights?.grantedAt||createdAt,80),
    licensee:'cerbanimo-family',
    products:[...FAMILY_PRODUCTS],
    ownership:'creator-retained',
    exclusive:false,
    streaming:{allowed:true,pricePolicy:'free',chargeAllowed:false},
    storage:{allowed:true,hubServers:true,userDevices:true,creatorMayCharge:true,freeAllowed:true,pricePolicy:'creator-may-charge'},
    publicRedistribution:false,
    policyPath:FAMILY_MUSIC_POLICY
  };
}
function trustedCerbanimoSource(source={}){
  if(clean(source.system,80).toLowerCase()!=='cerbanimo'||!Boolean(source.firstPartyProvenance))return false;
  const rights=source.rights&&typeof source.rights==='object'?source.rights:cerbanimoFamilyRights(source);
  return rights.schema===RIGHTS_SCHEMA&&rights.licensee==='cerbanimo-family'&&rights.streaming?.allowed===true&&rights.storage?.allowed===true;
}
function normalizeLicense(input={}){
  const id=clean(input.spdx||input.id||input.license,80).toUpperCase();
  return {id,label:clean(input.label||id,160),url:clean(input.url||input.licenseUrl,1200),evidence:clean(input.evidence,1600),redistributionAllowed:ALLOWED_OPEN_LICENSES.has(id)};
}
function normalizeTrack(input={},source={}){
  const links=normalizedProviderLinks(input.providerLinks||input.links||input);
  const spotifyId=spotifyTrackId(links.spotify||input.spotifyTrackId||input.spotifyUrl);
  const firstParty=trustedCerbanimoSource(source);
  if(!spotifyId&&!firstParty)throw new TypeError('A Spotify track link is required for playlist nominations outside the trusted Cerbanimo creator lane.');
  const title=clean(input.title,240),artist=clean(input.artist||input.primaryArtist,240);
  if(!title||!artist)throw new TypeError('Track title and primary artist are required.');
  const isrc=clean(input.isrc,32).toUpperCase().replace(/[^A-Z0-9]/g,'');
  const durationSeconds=integer(input.durationSeconds||input.duration_seconds,7200);
  const identityKey=isrc?`isrc:${isrc}`:(spotifyId?`spotify:${spotifyId}`:`cerbanimo:${clean(source.artifactHash||source.sourceId||`${artist}:${title}`,320).toLowerCase()}`);
  return {
    schema:TRACK_SCHEMA,
    identityKey,
    title,
    artist,
    album:clean(input.album,240),
    isrc,
    durationSeconds,
    explicit:Boolean(input.explicit),
    spotifyTrackId:spotifyId,
    spotifyPending:!spotifyId&&firstParty,
    providerLinks:links,
    providerMappings:Array.isArray(input.providerMappings)?input.providerMappings.map(row=>({provider:clean(row.provider,80),url:clean(row.url,1800),providerId:clean(row.providerId,300),confidence:clamp01(row.confidence),provenance:clean(row.provenance,120)})).filter(row=>row.provider&&row.url):[],
    rights:firstParty?cerbanimoFamilyRights(source):null,
    createdAt:now()
  };
}
function blankState(){return{schema:SCHEMA,version:1,tracks:{},proposals:[],approvedEvents:[],syncReceipts:[],openMusicCandidates:[],updatedAt:now()}}
function readState(){
  const raw=parse(globalThis.localStorage?.getItem?.(STORE_KEY)||'',null);
  if(!raw||raw.schema!==SCHEMA)return blankState();
  return {...blankState(),...raw,tracks:raw.tracks&&typeof raw.tracks==='object'?raw.tracks:{},proposals:Array.isArray(raw.proposals)?raw.proposals:[],approvedEvents:Array.isArray(raw.approvedEvents)?raw.approvedEvents:[],syncReceipts:Array.isArray(raw.syncReceipts)?raw.syncReceipts:[],openMusicCandidates:Array.isArray(raw.openMusicCandidates)?raw.openMusicCandidates:[]};
}
let state=readState();
let channel=null;try{channel=typeof BroadcastChannel==='function'?new BroadcastChannel(CHANNEL):null}catch{}
function announce(type,detail){const safe=copy(detail);try{globalThis.dispatchEvent?.(new CustomEvent(type,{detail:safe}))}catch{}try{channel?.postMessage?.({type,detail:safe,at:now()})}catch{}}
function writeState(reason='update'){
  state.updatedAt=now();
  state.proposals=state.proposals.slice(-1500);state.approvedEvents=state.approvedEvents.slice(-1500);state.syncReceipts=state.syncReceipts.slice(-3000);state.openMusicCandidates=state.openMusicCandidates.slice(-2000);
  try{globalThis.localStorage?.setItem?.(STORE_KEY,JSON.stringify(state))}catch{}
  announce('civweave:canonical-playlists:changed',{reason,state:copy(state)});return state;
}
function activeElectorate(input=[]){
  const direct=Array.isArray(input)?input:[];
  const inferred=direct.length?direct:(globalThis.CivweaveActiveMeshElectorate?.members?.()||[]);
  return [...new Set(inferred.map(row=>clean(typeof row==='string'?row:row?.actorId||row?.id,220)).filter(Boolean))].slice(0,10000);
}
function playlist(value){const id=clean(value,80).toLowerCase().replace('_','-');const found=PLAYLISTS[id];if(!found)throw new RangeError(`Unknown canonical playlist: ${value}`);return found}
function registerTrack(track){state.tracks[track.identityKey]={...(state.tracks[track.identityKey]||{}),...track,providerLinks:{...(state.tracks[track.identityKey]?.providerLinks||{}),...(track.providerLinks||{})}};return state.tracks[track.identityKey]}
function proposalPayload(input={},options={}){
  const target=playlist(input.playlistId||input.playlist);
  const source=input.source&&typeof input.source==='object'?copy(input.source):{};
  if(clean(source.system,80).toLowerCase()==='cerbanimo'&&source.firstPartyProvenance)source.rights=cerbanimoFamilyRights(source);
  const track=normalizeTrack(input.track||input,source);
  const action=clean(input.action||'add',20).toLowerCase();if(!['add','remove'].includes(action))throw new TypeError('Playlist proposal action must be add or remove.');
  const electorate=activeElectorate(options.electorate||input.electorate||[]);
  const quorum=clamp01(options.quorum??input.quorum??0.5),threshold=clamp01(options.threshold??input.threshold??0.5);
  const trusted=trustedCerbanimoSource(source);
  return {
    schema:PROPOSAL_SCHEMA,id:uid('playlistProposal'),action,playlistId:target.id,playlistLabel:target.label,spotifyPlaylistId:target.spotifyPlaylistId,
    track:copy(track),source:{system:clean(source.system||'user',80),sourceId:clean(source.sourceId||source.artifactId,240),artifactHash:clean(source.artifactHash,220),firstPartyProvenance:Boolean(source.firstPartyProvenance),rights:trusted?cerbanimoFamilyRights(source):null,qualityGate:trusted?'cerbanimo-first-party':'spotify-catalog-anchor'},
    rationale:clean(input.rationale,1200),
    governance:{system:'anarchadia',scope:'mesh-wide',electorateMode:'recently-active-eligible',electorateSnapshot:electorate,quorum,threshold},
    votes:[],status:electorate.length?'voting':'awaiting-electorate',createdAt:now(),updatedAt:now(),approvedAt:null,rejectedAt:null
  };
}
function createProposal(input={},options={}){
  const proposal=proposalPayload(input,options);registerTrack(proposal.track);
  const duplicate=state.proposals.find(row=>['voting','awaiting-electorate','approved'].includes(row.status)&&row.action===proposal.action&&row.playlistId===proposal.playlistId&&row.track?.identityKey===proposal.track.identityKey);
  if(duplicate)return copy(duplicate);
  state.proposals.push(proposal);writeState('proposal-created');
  announce('civweave:anarchadia-playlist-proposal',{proposal:copy(proposal)});
  return copy(proposal);
}
function suggestTrack(input={},options={}){return createProposal({...input,action:'add'},options)}
function setElectorate(proposalId,members=[]){
  const proposal=state.proposals.find(row=>row.id===proposalId);if(!proposal)throw new Error('Playlist proposal not found.');if(proposal.votes.length)throw new Error('Electorate snapshot cannot change after voting begins.');
  proposal.governance.electorateSnapshot=activeElectorate(members);proposal.status=proposal.governance.electorateSnapshot.length?'voting':'awaiting-electorate';proposal.updatedAt=now();writeState('electorate-snapshotted');return copy(proposal);
}
function tallyProposal(proposal){
  const electorate=new Set(proposal.governance?.electorateSnapshot||[]),valid=(proposal.votes||[]).filter(v=>electorate.has(v.actorId));
  const totals={approve:0,reject:0,abstain:0};for(const vote of valid)if(totals[vote.choice]!==undefined)totals[vote.choice]++;
  const eligible=electorate.size,cast=valid.length,decisive=totals.approve+totals.reject,participation=eligible?cast/eligible:0,approval=decisive?totals.approve/decisive:0;
  return {eligible,cast,decisive,participation,approval,totals,quorumMet:eligible>0&&participation>=Number(proposal.governance?.quorum||0),thresholdMet:decisive>0&&approval>=Number(proposal.governance?.threshold||0)};
}
function enqueueApproved(proposal){
  const key=`${proposal.action}:${proposal.playlistId}:${proposal.track.identityKey}:${proposal.id}`;
  if(state.approvedEvents.some(row=>row.key===key))return;
  state.approvedEvents.push({schema:'civweave.canonical-playlist-approved-event.v1',id:uid('playlistApproval'),key,proposalId:proposal.id,action:proposal.action,playlistId:proposal.playlistId,spotifyPlaylistId:proposal.spotifyPlaylistId,trackIdentityKey:proposal.track.identityKey,track:copy(state.tracks[proposal.track.identityKey]||proposal.track),approvedAt:proposal.approvedAt||now(),syncState:'pending',syncAttempts:0,lastError:''});
  announce('civweave:canonical-playlists:approved',{proposal:copy(proposal),event:copy(state.approvedEvents.at(-1))});
}
function castVote(proposalId,actorId,choice){
  const proposal=state.proposals.find(row=>row.id===proposalId);if(!proposal)throw new Error('Playlist proposal not found.');if(!['voting','awaiting-electorate'].includes(proposal.status))throw new Error('Playlist proposal is not open for voting.');
  const actor=clean(actorId,220),decision=clean(choice,20).toLowerCase();if(!['approve','reject','abstain'].includes(decision))throw new TypeError('Vote must be approve, reject, or abstain.');
  if(!(proposal.governance.electorateSnapshot||[]).includes(actor))throw new Error('Actor is not in the frozen active electorate snapshot.');
  proposal.votes=(proposal.votes||[]).filter(row=>row.actorId!==actor);proposal.votes.push({actorId:actor,choice:decision,castAt:now()});proposal.updatedAt=now();
  const tally=tallyProposal(proposal);
  if(tally.quorumMet&&tally.decisive>0){if(tally.thresholdMet){proposal.status='approved';proposal.approvedAt=now();enqueueApproved(proposal)}else{proposal.status='rejected';proposal.rejectedAt=now()}}
  writeState('vote-cast');return{proposal:copy(proposal),tally};
}
function pendingSync(){return copy(state.approvedEvents.filter(row=>row.syncState!=='synced'))}
function markSynced(eventId,receipt={}){const event=state.approvedEvents.find(row=>row.id===eventId);if(!event)throw new Error('Approved playlist event not found.');event.syncState='synced';event.syncedAt=now();event.lastError='';state.syncReceipts.push({schema:'civweave.canonical-playlist-sync-receipt.v1',eventId,at:event.syncedAt,...copy(receipt)});writeState('sync-receipt');return copy(event)}
function markSyncFailure(eventId,error=''){const event=state.approvedEvents.find(row=>row.id===eventId);if(!event)throw new Error('Approved playlist event not found.');event.syncAttempts=Number(event.syncAttempts||0)+1;event.syncState='retry';event.lastError=clean(error,1000);event.lastAttemptAt=now();writeState('sync-failed');return copy(event)}
function attachProviderMapping(identityKey,mapping={}){
  const track=state.tracks[identityKey];if(!track)throw new Error('Canonical track not found.');const provider=clean(mapping.provider,80),url=clean(mapping.url,1800);if(!provider||!url)throw new TypeError('Provider mapping requires provider and URL.');
  const row={provider,url,providerId:clean(mapping.providerId,300),confidence:clamp01(mapping.confidence??1),provenance:clean(mapping.provenance||'daily-enrichment',120),matchedAt:now()};
  track.providerMappings=(track.providerMappings||[]).filter(item=>item.provider!==provider);track.providerMappings.push(row);track.providerLinks={...(track.providerLinks||{}),[provider]:url};if(provider==='spotify'){track.spotifyTrackId=spotifyTrackId(url);track.spotifyPending=!track.spotifyTrackId}writeState('provider-mapping');return copy(track);
}
function registerCerbanimoCreatedTrack(input={}){
  const source={...(input.source||{}),system:'cerbanimo',firstPartyProvenance:true,artifactHash:input.source?.artifactHash||input.artifactHash,sourceId:input.source?.sourceId||input.sourceId,createdAt:input.source?.createdAt||input.createdAt};
  source.rights=cerbanimoFamilyRights(source);
  const track=normalizeTrack(input.track||input,source);registerTrack(track);writeState('cerbanimo-track-registered');
  announce('civweave:cerbanimo-family-music-rights-granted',{track:copy(track),rights:copy(track.rights)});return copy(track);
}
function nominateCerbanimoTrack(input={},options={}){
  const source={...(input.source||{}),system:'cerbanimo',firstPartyProvenance:true,artifactHash:input.source?.artifactHash||input.artifactHash,sourceId:input.source?.sourceId||input.sourceId,createdAt:input.source?.createdAt||input.createdAt};
  source.rights=cerbanimoFamilyRights(source);
  return createProposal({...input,source},{...options});
}
function validateOpenCandidate(candidate){
  const license=normalizeLicense(candidate.license||{});if(!license.redistributionAllowed)return{ok:false,reason:'license-not-allowed'};
  const files=Array.isArray(candidate.files)?candidate.files.filter(row=>clean(row?.url,1800)):[];if(!files.length)return{ok:false,reason:'no-download'};
  if(!clean(candidate.source_url||candidate.sourceUrl,1800)||!clean(license.evidence,1600))return{ok:false,reason:'missing-rights-evidence'};
  return{ok:true,license,files};
}
function ingestOpenMusicBatch(batch={}){
  if(batch?.schema!=='civweave.open-music-daily-batch.v1'||!Array.isArray(batch.candidates))throw new TypeError('Invalid Civweave open-music daily batch.');let accepted=0,rejected=0;
  for(const candidate of batch.candidates){const check=validateOpenCandidate(candidate);if(!check.ok){rejected++;continue}const key=clean(candidate.candidate_id||candidate.identity_key||`${candidate.provider}:${candidate.provider_id}`,300);if(!key){rejected++;continue}const row={...copy(candidate),candidate_id:key,license:check.license,files:check.files,ingestedAt:now()};const index=state.openMusicCandidates.findIndex(item=>item.candidate_id===key);if(index>=0)state.openMusicCandidates[index]=row;else state.openMusicCandidates.push(row);accepted++}
  writeState('open-music-batch-ingested');return{accepted,rejected};
}
async function loadOpenMusicBatch(){const response=await fetch(OPEN_MUSIC_BATCH,{cache:'no-store'});if(!response.ok)throw new Error(`Open music batch returned ${response.status}.`);const batch=await response.json();return{batch,result:ingestOpenMusicBatch(batch)}}
async function loadLazyManifest(){const response=await fetch(OPEN_MUSIC_MANIFEST,{cache:'force-cache'});if(!response.ok)throw new Error(`Open music manifest returned ${response.status}.`);const manifest=await response.json();if(manifest?.schema!=='civweave.open-music-lazy-manifest.v1')throw new Error('Open music manifest schema is invalid.');return manifest}
async function loadFamilyMusicPolicy(){const response=await fetch(FAMILY_MUSIC_POLICY,{cache:'force-cache'});if(!response.ok)throw new Error(`Cerbanimo family music policy returned ${response.status}.`);const policy=await response.json();if(policy?.schema!==RIGHTS_SCHEMA)throw new Error('Cerbanimo family music policy schema is invalid.');return policy}
function exportQueue(){return{schema:'civweave.canonical-playlist-sync-queue.v1',exportedAt:now(),events:pendingSync()}}
function read(){return copy(state)}

/* Local community catalog is intentionally separate from the legacy external playlist archive. */
const MUSIC_DB='civweave.community-music-v1';
const LOCAL_PROFILE='passport:local';
const AUDIO_LIMIT=24*1024*1024;
const MUSIC_FORMATS=new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/ogg','audio/opus','audio/webm','audio/mp4','audio/flac','audio/x-flac','audio/aac']);
const DIGEST=/^sha256:([a-f0-9]{64})$/i;
const LOCAL_TRACK_ID=/^community:[a-f0-9]{64}$/;
let communityDbPromise=null;
function accountFromDocument(doc){
  return clean(doc?.documentElement?.dataset?.passportAccountId||doc?.body?.dataset?.passportAccountId,180);
}
function linkedMusicAccount(win){
  const api=win?.CivweaveHubPassportAccountV1;
  return api?.identity?.()?.userId?clean(api.current?.()?.accountId,180):'';
}
function communityMusicAccount(){
  try{
    const current=accountFromDocument(globalThis.document);if(current)return current;
    const parent=globalThis.parent;
    if(parent&&parent!==globalThis&&parent.location?.origin===globalThis.location?.origin){
      const shell=accountFromDocument(parent.document);if(shell)return shell;
      const parentAccount=linkedMusicAccount(parent);if(parentAccount)return parentAccount;
    }
    const localAccount=linkedMusicAccount(globalThis);if(localAccount)return localAccount;
  }catch{}
  return LOCAL_PROFILE;
}
function openMusicDb(){
  if(communityDbPromise)return communityDbPromise;
  communityDbPromise=new Promise((resolve,reject)=>{
    const dbRequest=globalThis.indexedDB?.open?.(MUSIC_DB,1);
    if(!dbRequest){reject(new Error('Community music storage is unavailable on this device.'));return}
    dbRequest.onerror=()=>reject(dbRequest.error||new Error('Could not open community music storage.'));
    dbRequest.onblocked=()=>reject(new Error('Close other Civweave tabs to open community music storage.'));
    dbRequest.onupgradeneeded=()=>{
      const db=dbRequest.result;
      const tracks=db.createObjectStore('tracks',{keyPath:'id'});
      tracks.createIndex('createdAt','createdAt');
      db.createObjectStore('audio',{keyPath:'id'});
      const votes=db.createObjectStore('votes',{keyPath:['account','id']});
      votes.createIndex('account','account');
    };
    dbRequest.onsuccess=()=>{
      const db=dbRequest.result;
      db.onversionchange=()=>{db.close();communityDbPromise=null};
      resolve(db);
    };
  }).catch(error=>{communityDbPromise=null;throw error});
  return communityDbPromise;
}
function finishMusicTx(tx){
  const settled=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error||new Error('Could not save community music.'));
  });
  // A request may throw before its caller awaits the transaction result.
  settled.catch(()=>{});
  return settled;
}
function musicRequest(request){
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Could not read community music.'));
  });
}
function hasMagic(bytes,type){
  const ascii=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
  if(type==='audio/wav'||type==='audio/x-wav')return ascii(0,'RIFF')&&ascii(8,'WAVE');
  if(type==='audio/ogg'||type==='audio/opus')return ascii(0,'OggS');
  if(type==='audio/mpeg')return ascii(0,'ID3')||(bytes[0]===255&&(bytes[1]&224)===224&&(bytes[1]&6)!==0);
  if(type==='audio/webm')return bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163;
  if(type==='audio/mp4')return ascii(4,'ftyp');
  if(type==='audio/flac'||type==='audio/x-flac')return ascii(0,'fLaC');
  return bytes[0]===255&&(bytes[1]&246)===240;
}
async function inspectCommunityAudio(blob){
  if(typeof globalThis.Blob!=='function'||!(blob instanceof globalThis.Blob)||!MUSIC_FORMATS.has(blob.type)||blob.size<16||blob.size>AUDIO_LIMIT||!globalThis.crypto?.subtle)throw new TypeError('Supply supported local audio up to 24 MB.');
  const data=await blob.arrayBuffer();
  if(!hasMagic(new Uint8Array(data,0,16),blob.type))throw new TypeError('The local file is not recognized audio.');
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
async function verifyCommunityAudio(blob,digest){
  if(await inspectCommunityAudio(blob)!==digest)throw new TypeError('The audio does not match this Cerbanimo artifact.');
}
function communityChanged(){announce('civweave:community-music:changed',{localOnly:true})}
function isCommunityTrack(row){
  return LOCAL_TRACK_ID.test(row?.id||'')&&row.origin==='cerbanimo-local-v1'&&row.rights===RIGHTS_SCHEMA&&row.creatorOptIn===true&&MUSIC_FORMATS.has(row.mime)&&Number.isSafeInteger(row.byteLength)&&row.byteLength>=16&&row.byteLength<=AUDIO_LIMIT&&typeof row.title==='string'&&typeof row.artist==='string';
}
function musicSummary(row,decision='pending'){
  return {id:row.id,title:row.title,artist:row.artist,durationSeconds:row.durationSeconds,mime:row.mime,byteLength:row.byteLength,decision};
}
async function submitOriginalCommunitySong({audio,title,artist,creatorAttested=false}={}){
  if(creatorAttested!==true)throw new TypeError('Confirm that you made the recording and have rights to share it here.');
  const digest=await inspectCommunityAudio(audio);
  return queueCerbanimoCommunitySong({
    title,artist,audio,communityOptIn:true,
    source:{system:'cerbanimo',sourceId:'local-original:'+digest,artifactHash:'sha256:'+digest,firstPartyProvenance:true,rights:cerbanimoFamilyRights()}
  });
}
async function queueCerbanimoCommunitySong(input={}){
  const source=input.source||{}, meta=input.track||input;
  const sourceId=clean(source.sourceId||input.sourceId,200);
  const sha=clean(source.artifactHash||input.artifactHash,72).match(DIGEST)?.[1]?.toLowerCase();
  // This is an explicit local creator handoff. Neither old registry/provider metadata,
  // nor an approving mesh vote, can enter the personal playback catalog.
  if(input.communityOptIn!==true||source.system!=='cerbanimo'||source.firstPartyProvenance!==true||!sourceId||!sha||!trustedCerbanimoSource(source)||source.rights?.storage?.userDevices!==true)throw new TypeError('A consenting local Cerbanimo creation and its family rights are required.');
  const title=clean(meta.title,240),artist=clean(meta.artist||meta.primaryArtist,240);
  if(!title||!artist)throw new TypeError('Track title and artist are required.');
  const blob=input.audio||input.communityAudio;
  await verifyCommunityAudio(blob,sha);
  const id='community:'+sha,db=await openMusicDb(),tx=db.transaction(['tracks','audio'],'readwrite'),done=finishMusicTx(tx);
  const tracks=tx.objectStore('tracks'),audio=tx.objectStore('audio');
  const previous=await musicRequest(tracks.get(id));
  const row=previous||{id,title,artist,durationSeconds:integer(meta.durationSeconds,7200),mime:blob.type,byteLength:blob.size,origin:'cerbanimo-local-v1',rights:RIGHTS_SCHEMA,creatorOptIn:true,sourceId,createdAt:now()};
  if(!previous){tracks.add(row);audio.add({id,blob})}
  await done;
  if(!isCommunityTrack(row))throw new Error('This community track is unavailable.');
  if(!previous)communityChanged();
  return musicSummary(row);
}
async function personalMusicQueue(){
  const account=communityMusicAccount(),db=await openMusicDb(),tx=db.transaction(['tracks','votes'],'readonly');
  const [tracks,votes]=await Promise.all([musicRequest(tx.objectStore('tracks').getAll()),musicRequest(tx.objectStore('votes').index('account').getAll(account))]);
  if(account!==communityMusicAccount())return [];
  const decisions=new Map(votes.map(vote=>[vote.id,vote.decision]));
  return tracks.filter(isCommunityTrack).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||a.id.localeCompare(b.id)).map(row=>{
    const d=decisions.get(row.id);
    return musicSummary(row,d==='add'||d==='veto'?d:'pending');
  });
}
async function personalMusicPlaylist(){return (await personalMusicQueue()).filter(row=>row.decision==='add')}
async function decidePersonalMusic(id,decision,{expectedAccount=communityMusicAccount()}={}){
  if(!LOCAL_TRACK_ID.test(id)||!['add','veto'].includes(decision))throw new TypeError('Choose Add or Veto for an available community song.');
  const db=await openMusicDb();
  if(expectedAccount!==communityMusicAccount())throw new Error('Your Passport changed. Open the queue again.');
  const tx=db.transaction(['tracks','votes'],'readwrite'),done=finishMusicTx(tx);
  const row=await musicRequest(tx.objectStore('tracks').get(id));
  if(!isCommunityTrack(row)||expectedAccount!==communityMusicAccount()){await done;throw new Error('This song or Passport is no longer active.')}
  tx.objectStore('votes').put({account:expectedAccount,id,decision,at:now()});
  await done;communityChanged();
  return musicSummary(row,decision);
}
async function personalMusicAudio(id){
  if(!LOCAL_TRACK_ID.test(id))return null;
  const account=communityMusicAccount(),db=await openMusicDb(),tx=db.transaction(['tracks','audio','votes'],'readonly');
  const [row,file,vote]=await Promise.all([musicRequest(tx.objectStore('tracks').get(id)),musicRequest(tx.objectStore('audio').get(id)),musicRequest(tx.objectStore('votes').get([account,id]))]);
  if(!isCommunityTrack(row)||vote?.decision!=='add'||file?.blob?.type!==row.mime||file.blob.size!==row.byteLength||account!==communityMusicAccount())return null;
  try{await verifyCommunityAudio(file.blob,id.slice('community:'.length))}catch{return null}
  // A veto committed during hashing must prevent playback.
  const latest=await musicRequest(db.transaction('votes','readonly').objectStore('votes').get([account,id]));
  return latest?.decision==='add'&&account===communityMusicAccount()?file.blob:null;
}
try{
  if(channel)channel.addEventListener?.('message',event=>{
    if(event.data?.type==='civweave:community-music:changed')try{globalThis.dispatchEvent?.(new CustomEvent('civweave:community-music:changed',{detail:{localOnly:true}}))}catch{}
  });
}catch{}

function handleSuggestionEvent(event){
  const detail=event?.detail&&typeof event.detail==='object'?event.detail:{};
  try{const proposal=suggestTrack(detail,detail.options||{});announce('civweave:canonical-playlist-suggestion-opened',{proposal})}catch(error){announce('civweave:canonical-playlist-suggestion-error',{message:clean(error?.message||error,1000),detail:copy(detail)})}
}
function handleCerbanimoCreatedEvent(event){
  const detail=event?.detail&&typeof event.detail==='object'?event.detail:{};
  try{
    const track=registerCerbanimoCreatedTrack(detail);
    if(detail.communityOptIn===true&&(detail.audio||detail.communityAudio)){
      const source={...detail.source,system:'cerbanimo',firstPartyProvenance:true,rights:track.rights};
      void queueCerbanimoCommunitySong({...detail,track,source}).catch(error=>announce('civweave:community-music:error',{message:clean(error?.message||error,300)}));
    }
  }catch(error){announce('civweave:cerbanimo-family-music-rights-error',{message:clean(error?.message||error,1000),detail:copy(detail)})}
}
try{globalThis.addEventListener?.('civweave:canonical-playlist-suggest',handleSuggestionEvent);globalThis.addEventListener?.('civweave:playlist-song-suggested',handleSuggestionEvent);globalThis.addEventListener?.('civweave:cerbanimo-song-created',handleCerbanimoCreatedEvent);globalThis.addEventListener?.('civweave:cerbanimo-music-created',handleCerbanimoCreatedEvent)}catch{}
const api=Object.freeze({version:VERSION,schema:SCHEMA,rightsSchema:RIGHTS_SCHEMA,storeKey:STORE_KEY,playlists:PLAYLISTS,providerKeys:Object.freeze(PROVIDERS.slice()),familyProducts:FAMILY_PRODUCTS,familyMusicPolicyPath:FAMILY_MUSIC_POLICY,allowedOpenLicenses:Object.freeze([...ALLOWED_OPEN_LICENSES]),spotifyTrackId,spotifyTrackUrl,normalizeTrack,normalizeLicense,cerbanimoFamilyRights,validateOpenCandidate,createProposal,suggestTrack,registerCerbanimoCreatedTrack,nominateCerbanimoTrack,setElectorate,castVote,tallyProposal,pendingSync,markSynced,markSyncFailure,attachProviderMapping,ingestOpenMusicBatch,loadOpenMusicBatch,loadLazyManifest,loadFamilyMusicPolicy,exportQueue,read,communityMusicAccount,queueCerbanimoCommunitySong,personalMusicQueue,personalMusicPlaylist,decidePersonalMusic,personalMusicAudio,submitOriginalCommunitySong});
globalThis.CivweaveCanonicalPlaylistsV1=api;
announce('civweave:canonical-playlists:ready',{version:VERSION,playlists:Object.keys(PLAYLISTS),spotifyRequiredForStandardNominations:true,cerbanimoTrustedCreatorLane:true,cerbanimoFamilyMusicRights:true,streamingPricePolicy:'free',storagePricePolicy:'creator-may-charge',governance:'anarchadia-mesh-wide'});
})();
