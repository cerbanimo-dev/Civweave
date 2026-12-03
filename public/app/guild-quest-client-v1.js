(()=>{
'use strict';
if(globalThis.CivweaveGuildQuestsV1)return;
const VERSION='1.2.0-portable-guild-experience';
const clean=(value,max=1800)=>String(value??'').trim().slice(0,max);
const field=(value,max=180)=>typeof value==='string'?value.trim().slice(0,max):'';
const list=value=>Array.isArray(value)?value:[];
function nodeIdentifier(value){if(value==null||value==='')return'';if(typeof value!=='string'||!/^[A-Za-z0-9:_-]{1,180}$/.test(value.trim()))throw new TypeError('Shared Quest node identifiers must be valid and bounded.');return value.trim()}
function dependencyFields(node){
  const key=node&&typeof node==='object'&&['dependsOn','dependencies','dependencyIds'].find(key=>Object.hasOwn(node,key));if(!key)return{};
  const raw=node[key],refs=typeof raw==='string'?[raw]:raw;if(!Array.isArray(refs)||refs.length>16)throw new TypeError('Shared Quest dependencies must contain at most 16 identifiers.');
  const ids=refs.map(ref=>{const id=nodeIdentifier(typeof ref==='string'?ref:ref?.id||ref?.taskId);if(!id)throw new TypeError('A valid dependency identifier is required.');return id});
  if(new Set(ids).size!==ids.length)throw new TypeError('Shared Quest dependency identifiers must be unique.');return{dependsOn:ids};
}
function uniqueNodes(paths){const ids=new Set();for(const path of paths)for(const node of[path,...path.steps.filter(step=>typeof step==='object')])if(node.id){if(ids.has(node.id))throw new TypeError('Shared Quest node identifiers must be unique.');ids.add(node.id)}}
function sessionOwner(){try{if(parent!==globalThis&&parent.location.origin===location.origin&&parent.CivweaveHostNodeSessionV1)return parent.CivweaveHostNodeSessionV1}catch{}return globalThis.CivweaveHostNodeSessionV1||null}
function sessionForGuild(guild){
  const id=clean(typeof guild==='string'?guild:guild?.id||guild?.nodeId,180);
  const session=id?sessionOwner()?.sessionFor?.(id):null;
  if(!session||session.nodeId!==id||!session.userId||!session.token||session.expiresAt&&Date.parse(session.expiresAt)<=Date.now())return null;
  try{const url=new URL(session.origin);if(url.protocol!=='https:'||url.username||url.password)return null;return session}catch{return null}
}
function projectPortableExperience(value) {
  const fail = message => { throw new TypeError(message); };
  const object = (row, fields, label) => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !fields.includes(key)) || fields.some(key => !Object.hasOwn(row, key))) fail(`Portable experience ${label} has invalid fields.`);
  };
  const text = (value, max, label) => { if (typeof value !== 'string' || !value.trim() || value.length > max) fail(`Portable experience ${label} is invalid or too long.`); return value.trim(); };
  const id = value => { if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(value)) fail('Portable experience room or world ID is invalid.'); return value; };
  object(value, ['schema', 'id', 'title', 'premise', 'rooms', 'prompts'], 'world');
  if (value.schema !== 'civweave.portable-universe.v1') fail('Portable experience schema is invalid.');
  if (!Array.isArray(value.rooms) || value.rooms.length < 1 || value.rooms.length > 6) fail('Portable experience requires 1–6 rooms.');
  if (!Array.isArray(value.prompts) || value.prompts.length < 1 || value.prompts.length > 8) fail('Portable experience requires 1–8 story prompts.');
  const seen = new Set(), rooms = Array.from(value.rooms).map(room => {
    object(room, ['id', 'title', 'description', 'guide', 'stations'], 'room');
    const roomId = id(room.id); if (seen.has(roomId)) fail('Portable experience room IDs must be unique.'); seen.add(roomId);
    if (!['weaveling', 'moss', 'kamiya', 'rook', 'merlin'].includes(room.guide)) fail('Portable experience guide is invalid.');
    if (!Array.isArray(room.stations) || room.stations.length < 1 || room.stations.length > 4) fail('Portable experience rooms require 1–4 stations.');
    return { id: roomId, title: text(room.title, 120, 'room title'), description: text(room.description, 900, 'room description'), guide: room.guide, stations: Array.from(room.stations).map(station => {
      object(station, ['title', 'kind', 'instructions'], 'station');
      return { title: text(station.title, 120, 'station title'), kind: text(station.kind, 50, 'station kind'), instructions: text(station.instructions, 600, 'station instructions') };
    }) };
  });
  return { schema: value.schema, id: id(value.id), title: text(value.title, 160, 'title'), premise: text(value.premise, 1000, 'premise'), rooms, prompts: Array.from(value.prompts).map(prompt => text(prompt, 600, 'story prompt')) };
}

function preview(raw){
  if(raw?.kind!=='weave-plan'||raw?.plan?.schema!=='civweave.intention-weave.v1')throw new TypeError('Only a saved Weaveling Quest can be submitted to a Guild.');
  const source=raw.plan,id=field(raw.id||source.id),title=field(source.title||raw.text,240);
  if(!id||!/^[A-Za-z0-9:_-]+$/.test(id))throw new TypeError('A valid Quest identifier is required.');
  if(source.id&&source.id!==id)throw new TypeError('Quest and plan identifiers must match.');
  if(!title)throw new TypeError('A Quest title is required.');
  const state=field(raw.state||source.state,40)||'review',paths=list(source.paths||source.tracks);
  if(paths.length>12)throw new TypeError('A shared Quest may contain at most 12 paths.');
  const projectedPaths=paths.map(path=>{
    const sourceSteps=list(path?.steps||path?.tasks);if(sourceSteps.length>64)throw new TypeError('A shared Quest path may contain at most 64 steps.');
    const indexedSteps=sourceSteps.map((step,index)=>({index,step:typeof step==='string'?field(step,2000):{id:nodeIdentifier(step?.id||step?.taskId),title:field(step?.title||step?.name||step?.label||step?.description,2000),description:field(step?.description,2000),status:field(step?.status,40),...dependencyFields(step)}})).filter(({step})=>typeof step==='string'?Boolean(step):Boolean(step.title));
    const steps=indexedSteps.map(({step})=>step),progressIndices=new Map(indexedSteps.map(({index},projectedIndex)=>[index,projectedIndex]));
    return{id:nodeIdentifier(path?.id),type:field(path?.type,80),realm:field(path?.realm||path?.system,80),title:field(path?.title,240),purpose:field(path?.purpose,2000),status:field(path?.status,40),completionCriteria:field(path?.completionCriteria,2000),steps,progress:[...new Set(list(path?.progress).filter(index=>Number.isSafeInteger(index)&&progressIndices.has(index)).map(index=>progressIndices.get(index)))],...dependencyFields(path)};
  });
  uniqueNodes(projectedPaths);
  const needs=list(raw.needs||source.needs);if(needs.length>32)throw new TypeError('A shared Quest may contain at most 32 open needs.');
  return{id,kind:'weave-plan',text:title,state,plan:{schema:'civweave.intention-weave.v1',id,title,outcome:field(source.outcome,4000),state,paths:projectedPaths,...(Object.hasOwn(source,'portableExperience')?{portableExperience:projectPortableExperience(source.portableExperience)}:{})},needs:needs.map(need=>typeof need==='string'?field(need,2000):{title:field(need?.title||need?.name||need?.description,2000),realm:field(need?.realm||need?.system,80),status:field(need?.status,40)}).filter(need=>typeof need==='string'?Boolean(need):Boolean(need.title))};
}
function validPublication(row,guildId=''){
  try{preview(row?.quest)}catch{return false}
  const identifier=value=>typeof value==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(value);
  return row?.schema==='civweave.guild-quest-publication.v1'&&/^guild-quest:[a-f0-9]{64}$/.test(row.id)&&identifier(row.guildId)&&identifier(row.nodeId)&&identifier(row.authorUserId)&&(!guildId||row.guildId===guildId)&&Number.isSafeInteger(row.revision)&&row.revision>0&&['published','withdrawn'].includes(row.status)&&row.quest?.kind==='weave-plan'&&row.quest?.plan?.schema==='civweave.intention-weave.v1';
}
function validTask(row,session,guildId=''){
  const id=value=>typeof value==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(value);
  const source=row?.kind==='creative-review'
    ? typeof row.description==='string'&&row.description.length>0&&row.description.length<=1200&&
      (row.status==='done'?row.feedback?.authorUserId===row.recipientUserId&&typeof row.feedback.text==='string'&&row.feedback.text.length>0&&row.feedback.text.length<=600&&Number.isFinite(Date.parse(row.feedback.submittedAt)):row.feedback==null)
    : /^guild-quest:[a-f0-9]{64}$/.test(row?.publicationId)&&Number.isSafeInteger(row?.sourceRevision)&&row.sourceRevision>0;
  return source&&row?.schema==='civweave.guild-quest-task.v1'&&/^guild-task:[a-f0-9]{64}$/.test(row.id)&&id(row.guildId)&&id(row.nodeId)&&id(row.senderUserId)&&id(row.recipientUserId)&&[row.senderUserId,row.recipientUserId].includes(session.userId)&&(!guildId||row.guildId===guildId)&&Number.isSafeInteger(row.revision)&&row.revision>0&&['pending','in-progress','done','declined','cancelled'].includes(row.status)&&typeof row.title==='string'&&row.title.length>0&&row.title.length<=2000&&typeof row.questTitle==='string'&&row.questTitle.length<=240&&Number.isFinite(Date.parse(row.updatedAt));
}
async function request(guild,path,{method='GET',body=null,cursor='',creative=false}={}){
  const session=sessionForGuild(guild);if(!session)throw new Error('Log in to this Guild to view or submit its Quests.');
  if(navigator.onLine===false)throw new Error('Reconnect to load or send Guild work. Your local Quests remain on this device.');
  const url=new URL(path,session.origin);url.searchParams.set('nodeId',session.nodeId);if(cursor)url.searchParams.set('cursor',clean(cursor,2000));if(creative)url.searchParams.set('creative','1');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(url,{method,cache:'no-store',credentials:'omit',signal:controller.signal,headers:{accept:'application/json',authorization:`Bearer ${session.token}`,'x-civweave-node-id':session.nodeId,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const payload=await response.json().catch(()=>({}));
    const current=sessionForGuild(guild);if(!current||current.userId!==session.userId||current.token!==session.token)throw new Error('Your Guild session changed. Reopen its board.');
    if(!response.ok||payload.ok!==true){const unavailable=path.startsWith('/api/node/quests/tasks')&&(response.status===405||response.status===501||response.status===404&&path==='/api/node/quests/tasks'&&method==='GET');const error=new Error(unavailable?'Guild tasks are not available on this server yet. Your local work is still available.':clean(payload.error||`Guild returned HTTP ${response.status}.`,1200));error.status=response.status;throw error}
    if(payload.nodeId&&payload.nodeId!==session.nodeId)throw new Error('The Guild returned a Quest for a different session.');
    if(path==='/api/node/quests'&&(payload.nodeId!==session.nodeId||!payload.guildId||!Array.isArray(payload.quests)||payload.quests.length>100||payload.quests.some(row=>!validPublication(row,payload.guildId)||row.status!=='published')))throw new Error('The Guild returned an invalid shared Quest board.');
    if(payload.publication&&!validPublication(payload.publication))throw new Error('The Guild returned an invalid Quest publication.');
    if(path==='/api/node/quests/tasks'&&method==='GET'&&(payload.nodeId!==session.nodeId||!payload.guildId||!Array.isArray(payload.tasks)||payload.tasks.length>100||payload.tasks.some(row=>!validTask(row,session,payload.guildId))))throw new Error('The Guild returned an invalid task list.');
    if(path==='/api/node/quests/tasks/creative'&&method==='GET'){
      if(payload.nodeId!==session.nodeId||payload.creativeReview!==1||!payload.guildId)throw new Error('This Guild server needs the creative review update. Nothing was sent.');
      return payload;
    }
    if(path.startsWith('/api/node/quests/tasks')&&!(path==='/api/node/quests/tasks'&&method==='GET')&&(!payload.guildId||payload.nodeId!==session.nodeId||!validTask(payload.task,session,payload.guildId)))throw new Error('The Guild did not confirm this task.');
    return payload;
  }catch(error){if(error.name==='AbortError')throw new Error('The Guild did not respond. Retry when it is available.');throw error}finally{clearTimeout(timeout)}
}
async function read(guild,id){
  if(typeof id!=='string'||!/^guild-quest:[a-f0-9]{64}$/.test(id))throw new TypeError('A valid publication identifier is required.');
  const packet=await request(guild,`/api/node/quests/${encodeURIComponent(id)}`),session=sessionForGuild(guild),row=packet.publication;
  if(!row||row.id!==id||session?.guildId&&row.guildId!==session.guildId)throw new Error('The Guild returned a different publication from the one requested.');
  return packet;
}
async function publish(guild,quest,{expectedRevision=0}={}){
  const snapshot=preview(quest),session=sessionForGuild(guild),packet=await request(guild,'/api/node/quests/publish',{method:'POST',body:{quest:snapshot,expectedRevision}}),row=packet.publication;
  if(!row||row.status!=='published'||row.authorUserId!==session?.userId||JSON.stringify(preview(row.quest))!==JSON.stringify(snapshot))throw new Error('The Guild server did not confirm the complete reviewed snapshot and experience. Keep your local Quest and retry after the server is updated.');
  return packet;
}
async function ownPublication(guild,quest,{guildId}={}){
  const session=sessionForGuild(guild);if(!session)throw new Error('Log in to this Guild before submitting a Quest.');
  if(!guildId)throw new Error('Refresh Guild Quests before preparing this submission.');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${guildId}\n${session.userId}\n${quest.id}`)),id='guild-quest:'+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  try{const packet=await request(guild,`/api/node/quests/${encodeURIComponent(id)}`),row=packet.publication;if(!row||row.id!==id||row.guildId!==guildId||row.authorUserId!==session.userId)throw new Error('The Guild returned a different author’s Quest.');return row}catch(error){if(error.status===404)return null;throw error}
}
const api=Object.freeze({version:VERSION,preview,read,sessionForGuild,ownPublication,restoreSelected:()=>sessionOwner()?.ensureSelected?.()||Promise.resolve(null),list:(guild,{cursor=''}={})=>request(guild,'/api/node/quests',{cursor}),publish,withdraw:(guild,publication)=>request(guild,`/api/node/quests/${encodeURIComponent(publication.id)}/withdraw`,{method:'POST',body:{expectedRevision:publication.revision}}),tasks:(guild,{cursor='',creative=false}={})=>request(guild,'/api/node/quests/tasks',{cursor,creative}),creativeCapability:guild=>request(guild,'/api/node/quests/tasks/creative'),async requestCreative(guild,input){
  const session=sessionForGuild(guild),packet=await request(guild,'/api/node/quests/tasks/creative',{method:'POST',body:input}), task=packet.task;
  if(task?.kind!=='creative-review'||task.senderUserId!==session?.userId||task.recipientUserId!==input.recipientUserId||task.title!==input.prompt||task.description!==input.excerpt||task.questTitle!==input.sceneTitle)throw new Error('The Guild did not confirm this exact request.');
  return packet;
}, async readTask(guild,id){
  if(!/^guild-task:[a-f0-9]{64}$/.test(id))throw new Error('Invalid task.');
  const packet=await request(guild,`/api/node/quests/tasks/${encodeURIComponent(id)}`);
  if(packet.task.id!==id)throw new Error('The Guild returned a different request.');
  return packet;
},assign:(guild,input)=>request(guild,'/api/node/quests/tasks',{method:'POST',body:{requestId:nodeIdentifier(input.requestId),publicationId:nodeIdentifier(input.publicationId),expectedPublicationRevision:input.expectedPublicationRevision,pathIndex:input.pathIndex,stepIndex:input.stepIndex,recipientUserId:nodeIdentifier(input.recipientUserId),recipientLabel:field(input.recipientLabel,60)}}),reportTask:(guild,task,status,{feedback}={})=>request(guild,`/api/node/quests/tasks/${encodeURIComponent(task.id)}/progress`,{method:'POST',body:{status,expectedRevision:task.revision,...(feedback===undefined?{}:{feedback})}})});
globalThis.CivweaveGuildQuestsV1=api;
})();
