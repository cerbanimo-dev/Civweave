import {COMMONS_BETWEEN,COMMONS_BETWEEN_ID} from './shared/worldweaver-universe-v1.mjs';
import {normalizePortableUniverse,validatePortableExperience,exportPortableUniverseHtml} from './shared/worldweaver-portable-client-v1.mjs';

const validId=value=>typeof value==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(value);
const guideNames={weaveling:'Weaveling',moss:'Moss',kamiya:'Kamiya',rook:'Rook',merlin:'Merlin'};
const sampleRoomArt=Object.freeze({
  'starling-commons':'/app/assets/ai/chat/weaveling-face-v255.webp',
  'anarchadia-forum':'/app/assets/ai/chat/merlin-face-v255.webp',
  'convergence-stage':'/app/assets/generated/civweave-navigation-icons/civweave-route.png'
});
const pipelineCopy={started:'Preparing your experience…',generating:'Weaving the Quest and rooms…',streaming:'Weaving the Quest and rooms…',repairing:'Checking the structure…',validating:'Checking the Quest and room details…',validated:'Saving your experience…',saved:'Opening the saved experience…'};

function sourceFrom(params){
  const quest=params.get('quest')||'',guild=params.get('guild')||'',publication=params.get('publication')||'';
  if(guild&&!validId(guild))throw new Error('The Guild link is invalid. Choose a Guild from the Guild Map.');
  if(quest&&publication)throw new Error('This link names both a local Quest and a Guild publication. Open one exact experience.');
  if(params.has('quest')&&!validId(quest))throw new Error('The saved Quest link is invalid.');
  if(params.has('publication')&&(!guild||!/^guild-quest:[a-f0-9]{64}$/.test(publication)))throw new Error('A Guild publication needs its exact Guild and publication link.');
  return{quest,guild,publication};
}

// These are presentation hints only. The configured shared runtime remains the
// authority for provider availability, consent, credentials and each request.
function routeReady(state,session,guildId){
  if(!state||['deterministic','manual'].includes(state.route))return false;
  if(state.route==='downloaded-local')return true;
  let local=false;
  try{local=['localhost','127.0.0.1','[::1]'].includes(new URL(state.endpoint).hostname)}catch{}
  if(['ollama','openai-compatible'].includes(state.route)&&(local||state.localApiFlavor))return true;
  if(['gemini','openai-compatible'].includes(state.route))return state.consent===true&&state.hasKey===true;
  if(state.route==='cloudflare-workers-ai')return state.consent===true&&Boolean(session)&&state.guildNodeId===guildId&&state.guildOrigin===session.origin;
  return state.route==='server-auto'&&state.consent===true&&Boolean(session||state.endpoint);
}

/** A presentation of existing Quest, Settings, generation and Guild owners. */
export function mountCommonsBetween(win=globalThis){
  const doc=win.document,$=id=>doc.getElementById(id),params=new URLSearchParams(win.location.search),listeners=[],downloadUrls=new Set();
  let source,guildId='',disposed=false,ticket=0,controller=null,busy=false,choicePending=false,world=null,item=null,publication=null,activeRoom=null,mapDispose=null,showAIError=false,generationSession='',generationRoute='',publicationSession='';
  const on=(target,type,handler)=>{target.addEventListener(type,handler);listeners.push(()=>target.removeEventListener(type,handler))};
  const make=(tag,text,className)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node};
  const session=()=>guildId?win.CivweaveGuildQuestsV1?.sessionForGuild?.(guildId):null;
  const sessionIdentity=()=>{const row=session();return row?JSON.stringify([row.nodeId,row.origin,row.userId,row.token]):''};
  const settings=()=>win.CivweaveSettingsV320;
  const currentRoute=()=>{try{return settings()?.readState?.()}catch{return null}};
  const routeIdentity=()=>{const row=currentRoute()||{};return JSON.stringify([row.route,row.model,row.endpoint,row.consent,row.hasKey,row.localApiFlavor,row.guildNodeId,row.guildOrigin])};
  const readyRoute=()=>routeReady(currentRoute(),session(),guildId);
  function status(message,state='idle'){$('generation-status').textContent=message;$('generation-status').dataset.state=state}
  function syncAI(){
    const ready=readyRoute(),canUseGuild=!ready&&Boolean(session())&&typeof settings()?.selectGuildAI==='function';
    $('ai-options').hidden=ready&&!showAIError;
    $('ai-status').textContent=ready?'Your saved AI choice is available. You can change it in Settings.':'Choose an AI before generating. Your brief stays here while you set it up.';
    $('use-guild-ai').hidden=!canUseGuild;$('guild-ai-consent').hidden=!canUseGuild;
    $('use-guild-ai').disabled=busy||choicePending;
  }
  function syncGuild(){
    if(busy&&generationRoute!==routeIdentity())stop('Generation stopped because your AI settings changed. Review the brief before trying again.');
    if(busy&&generationSession!==sessionIdentity())stop('Generation stopped because your Guild session changed. Review your AI choice before trying again.');
    if(publication&&publicationSession!==sessionIdentity())contentError(new Error('Your Guild session changed. Reopen this publication after signing in to the same Guild.'));
    const current=session(),name=(params.get('name')||'').trim().slice(0,180);
    $('entry-status-title').textContent=guildId?(name||'Selected Guild'):'Your Guild experience';
    $('guild-meta').textContent=guildId?`${guildId} · ${current?'Signed in':'Sign in to share'}`:'Private on this device until you share.';
    syncAI();
  }
  function setBusy(value){
    busy=value;$('experience-form').setAttribute('aria-busy',String(value));$('generate-experience').disabled=value;$('experience-brief').disabled=value;$('stop-generation').hidden=!value;$('create-experience').disabled=value;syncAI();
  }
  function openComposer(){
    $('experience-form').hidden=false;$('create-experience').setAttribute('aria-expanded','true');syncAI();$('experience-brief').focus();
  }
  function experienceUrl(){
    const url=new URL('/app/commons-between.html',win.location.origin);
    if(guildId)url.searchParams.set('guild',guildId);
    if(publication)url.searchParams.set('publication',publication.id);else if(item)url.searchParams.set('quest',item.id);
    return url;
  }
  function boardUrl(){
    const url=new URL('/app/persistent-system-shell-v1.html',win.location.origin);
    url.searchParams.set('system','civweave');url.searchParams.set('installed','1');url.searchParams.set('nativePage','guild-quests');
    if(guildId)url.searchParams.set('guild',guildId);
    if(item&&!publication)url.searchParams.set('submitQuest',item.id);
    return url;
  }
  function displayRoom(){
    const room=world?.rooms.find(row=>row.id===activeRoom),detail=$('room-detail');detail.replaceChildren();detail.hidden=!room;if(!room)return;
    const guide=guideNames[room.guide]||'Guide',heading=make('div',undefined,'room-guide'),face=make('img');
    if(guideNames[room.guide]){face.src=`/app/assets/ai/chat/${room.guide}-face-v255.webp`;face.alt='';face.width=64;face.height=64;heading.append(face)}
    const copy=make('div');copy.append(make('div',guide,'meta'),make('h3',room.title));heading.append(copy);detail.append(heading,make('p',room.description));
    for(const station of room.stations){const section=make('section',undefined,'station');section.append(make('h4',station.title),make('div',station.kind,'meta'),make('p',station.instructions));detail.append(section)}
  }
  function renderRooms(){
    const host=$('rooms');host.replaceChildren();
    for(const room of world?.rooms||[]){
      const selected=room.id===activeRoom, article=make('article',undefined,'room'+(selected?' active':'')),button=make('button',undefined,'cw-room-door');
      const authoredArt=host.dataset.worldKind==='sample'?sampleRoomArt[room.id]:null;
      const face=make('img');face.src=authoredArt||(guideNames[room.guide]?`/app/assets/ai/chat/${room.guide}-face-v255.webp`:'/app/assets/generated/civweave-navigation-icons/civweave-route.png');face.alt='';face.width=43;face.height=43;
      const status=make('span',selected?'✓ Here':'→','cw-room-here');status.setAttribute('aria-hidden','true');
      button.type='button';button.dataset.roomId=room.id;button.setAttribute('aria-label',room.title);button.setAttribute('aria-pressed',String(selected));
      button.append(face,make('span',room.title),status);article.append(button);host.append(article);
    }
    displayRoom();
  }
  function inspectMap(action){
    if(action.action!=='inspect'||!item)return;
    const path=(item.plan.paths||item.plan.tracks||[])[action.pathIndex];if(!path)return;
    const step=action.stepIndex==null?null:(path.steps||path.tasks||[])[action.stepIndex],title=typeof step==='string'?step:step?.title||step?.description||path.title;
    const text=step&&typeof step==='object'?step.description:path.purpose||path.completionCriteria;
    $('map-inspection').textContent=[title,text].filter(Boolean).join('\n');$('map-inspection').hidden=false;
  }
  function renderMap(){
    mapDispose?.();mapDispose=null;$('quest-map').replaceChildren();$('map-inspection').hidden=true;
    const owner=win.CivweaveQuestPathwayMapV1;$('quest-map-panel').hidden=!item||!owner?.render;
    if(!item||!owner?.render)return;
    // The shared presenter escapes its source data and owns map gestures.
    $('quest-map').innerHTML=owner.render({...item.plan,state:item.state||item.plan.state},{actions:['inspect'],reported:Boolean(publication),scope:publication?'Shared Guild experience':'Saved Quest · review before sharing'});
    mapDispose=owner.bind($('quest-map'),inspectMap);
  }
  function showWorld(next,{record=null,published=null,sample=false}={}){
    world=next;item=record;publication=published;publicationSession=published?sessionIdentity():'';activeRoom=world.rooms[0]?.id||null;
    // Preserve only the existing sample's room preference. Saved content and
    // publications are always read from their canonical owners above.
    if(sample){try{const prior=win.localStorage.getItem('civweave.commons-between.last-room.v1.'+(guildId||'standalone'));if(world.rooms.some(room=>room.id===prior))activeRoom=prior}catch{}}
    $('content-error').hidden=true;$('rooms-title').hidden=false;$('story-section').hidden=false;
    $('rooms').dataset.worldKind=sample?'sample':publication?'published':'saved';
    $('story-section').open=false;
    $('content-kind').textContent=sample?'Sample':publication?'Published Guild experience':'Saved on this device';
    $('experience-title').textContent=world.title;$('experience-premise').hidden=sample;$('experience-premise').textContent=sample?'':world.premise;
    $('sample-premise').hidden=!sample;$('sample-premise').textContent=sample?world.premise:'';
    $('portal-count').textContent=sample?`${COMMONS_BETWEEN.storyPortals.count} story prompts`:'';
    $('story-prompts').replaceChildren(...world.prompts.map(prompt=>make('li',prompt)));
    $('story-note').textContent=sample?'An example world.':'Story prompts don’t change the Quest.';
    $('saved-actions').hidden=!item;
    for(const id of['review-quest','reopen-experience','export-experience'])$(id).hidden=!item;
    if(item){$('review-quest').href=boardUrl().href;$('review-quest').textContent=publication?'Open Guild Quest board':'Review Quest and publish…';$('reopen-experience').href=experienceUrl().href;$('reopen-experience').textContent=publication?'Reopen Guild experience':'Reopen saved experience';$('save-note').textContent=publication?`Published revision ${publication.revision}. Guild access is required to reopen.`:'Saved locally as a Quest. The review screen shows exactly what will be shared.'}
    $('universe-foot').textContent=sample?`Authored sample · ${COMMONS_BETWEEN.title} · ${COMMONS_BETWEEN.status}`:publication?`Guild publication · revision ${publication.revision} · ${world.title}`:`Saved Quest · ${item.id} · ${world.title}`;
    renderRooms();renderMap();
  }
  function showSaved(record,published=null){
    if(!record||record.kind!=='weave-plan'||record.plan?.schema!=='civweave.intention-weave.v1'||!validId(record.id)||record.plan.id!==record.id)throw new Error('This saved content is not a valid Weaveling Quest.');
    const experience=validatePortableExperience(record.plan.portableExperience);showWorld(experience,{record,published});
  }
  function contentError(error){
    world=null;item=null;publication=null;delete $('rooms').dataset.worldKind;$('experience-premise').hidden=false;$('content-kind').textContent='Experience unavailable';$('experience-title').textContent='This experience could not be opened';$('experience-premise').textContent='The requested content has not been replaced with an example.';
    $('content-error').textContent=String(error?.message||error).slice(0,1200);$('content-error').hidden=false;$('rooms').replaceChildren();$('room-detail').hidden=true;$('rooms-title').hidden=true;$('story-section').hidden=true;$('saved-actions').hidden=true;
    for(const id of['review-quest','reopen-experience','export-experience'])$(id).hidden=true;
    renderMap();$('universe-foot').textContent='Open the original device or Guild link, or create a new experience.';
  }
  async function ensureGeneration(signal){
    const check=()=>{if(signal.aborted)throw new win.DOMException('Generation stopped.','AbortError')};
    check();if(!win.CivweaveFamilyAILoaderV105)await import('./family-ai-loader-v105.js?v=1.0.158-guild-content-generation');check();
    await win.CivweaveFamilyAILoaderV105.ensure();
    check();if(currentRoute()?.route==='downloaded-local'){
      if(!await win.CivweaveFamilyAILoaderV105.ensureLocalChatRuntime())throw new Error('Choose a downloaded local model in Settings before generating.');
    }
    check();if(!win.CivweaveUnifiedChatSystemV1)await import('./unified-chat-system-v1.js?v=1.2.21-guild-content-generation');check();
    if(!await win.CivweaveUnifiedChatSystemV1.ensureWeavelingOrchestrator())throw new Error('The Quest generator is not ready. Reload and try again.');
    check();
    if(typeof win.CivweaveWeavelingPlanJsonV190?.createModelPlan!=='function')throw new Error('The Quest generator is unavailable. Reload and try again.');
  }
  async function generate(event){
    event.preventDefault();if(busy||disposed||choicePending)return;
    const text=$('experience-brief').value.trim();if(text.length<12||text.length>4000){status('Describe who this is for and what you want to explore or make together.','error');$('experience-brief').focus();return}
    showAIError=false;if(!readyRoute()){status('Choose an AI, then press Generate. Your brief is still here.','error');syncAI();return}
    const run=++ticket;controller=new win.AbortController();const signal=controller.signal;generationSession=sessionIdentity();generationRoute=routeIdentity();setBusy(true);status('Preparing your experience…','working');
    const active=()=>!disposed&&ticket===run&&!signal.aborted;
    try{
      await ensureGeneration(signal);if(!active())return;
      const result=await win.CivweaveWeavelingPlanJsonV190.createModelPlan({text,history:[],systemId:'civweave',portableExperience:true,signal,onPipeline:progress=>{if(active()&&pipelineCopy[progress?.phase])status(pipelineCopy[progress.phase],'working')}},win.CivweaveAssistantV141);
      if(!active())return;
      if(!validId(result?.planItemId))throw new Error('Generation did not return a saved Quest. Your previous experience is still available.');
      const saved=win.CivweaveIntentionPlanner?.read?.(result.planItemId);if(!saved||saved.id!==result.planItemId)throw new Error('The generated Quest could not be reopened from this device.');
      showSaved(saved);source={quest:saved.id,guild:guildId,publication:''};win.history.replaceState(null,'',experienceUrl().href);
      status('Saved on this device. Explore it, then review the Quest before publishing to a Guild.','saved');
    }catch(error){if(active()){showAIError=true;status(String(error?.message||error).slice(0,1200),'error')}}
    finally{if(!disposed&&ticket===run){controller=null;setBusy(false)}}
  }
  function stop(message='Generation stopped. You can edit the brief and try again.'){
    if(!busy)return;ticket++;controller?.abort();controller=null;setBusy(false);status(message,'stopped');
  }
  async function useGuildAI(){
    if(busy||disposed||choicePending||!session()||!settings()?.selectGuildAI)return;
    choicePending=true;$('use-guild-ai').disabled=true;
    try{await settings().selectGuildAI({nodeId:guildId});if(disposed)return;showAIError=false;status('This Guild’s AI is selected. Press Generate when your brief is ready.');syncAI();$('generate-experience').focus()}
    catch(error){if(!disposed)status(String(error?.message||error).slice(0,1200),'error')}
    finally{choicePending=false;if(!disposed)syncAI()}
  }
  function exportExperience(){
    if(!item||!world)return;
    try{
      const canonical=validatePortableExperience(item.plan.portableExperience),html=exportPortableUniverseHtml(canonical),url=win.URL.createObjectURL(new win.Blob([html],{type:'text/html;charset=utf-8'}));downloadUrls.add(url);
      const link=make('a');link.href=url;link.download=`${canonical.id}.civweave.html`;link.hidden=true;doc.body.append(link);link.click();link.remove();
      win.setTimeout(()=>{win.URL.revokeObjectURL(url);downloadUrls.delete(url)},1000);
    }catch(error){status(String(error?.message||error).slice(0,1200),'error');$('experience-form').hidden=false}
  }
  on($('create-experience'),'click',openComposer);on($('experience-form'),'submit',generate);on($('stop-generation'),'click',()=>stop());on($('use-guild-ai'),'click',useGuildAI);on($('export-experience'),'click',exportExperience);
  on($('choose-ai'),'click',()=>{const api=settings();if(api?.openAISetup)api.openAISetup($('choose-ai'));else api?.open?.($('choose-ai'))});
  on($('rooms'),'click',event=>{
    const button=event.target.closest('[data-room-id]');if(!button||!world?.rooms.some(room=>room.id===button.dataset.roomId))return;
    activeRoom=button.dataset.roomId;renderRooms();$('rooms').querySelector(`[data-room-id="${activeRoom}"]`)?.focus();
    win.dispatchEvent(new win.CustomEvent('civweave:commons-between-room',{detail:{guildId:guildId||null,universeId:world.id||COMMONS_BETWEEN_ID,questId:item?.id||null,publicationId:publication?.id||null,roomId:activeRoom}}));
  });
  on(win,'civweave:model-config-changed',()=>{if(busy)stop('Generation stopped because your AI settings changed. Review the brief before trying again.');syncGuild()});
  on(win,'civweave:host-node-selected',()=>{if(busy)stop('Generation stopped because the selected Guild changed. Reopen the experience in the Guild you want to use.');syncGuild()});
  for(const type of['civweave:capacity-session-ready','civweave:capacity-session-cleared','civweave:host-node-left','civweave:host-node-session-ready','focus','storage'])on(win,type,syncGuild);
  function dispose(){if(disposed)return;disposed=true;ticket++;controller?.abort();controller=null;mapDispose?.();for(const remove of listeners)remove();for(const url of downloadUrls)win.URL.revokeObjectURL(url);downloadUrls.clear()}
  on(win,'pagehide',event=>{if(event.persisted)stop();else dispose()});
  const ready=(async()=>{
    try{source=sourceFrom(params);guildId=source.guild;if(!source.quest&&!source.publication)showWorld(normalizePortableUniverse(COMMONS_BETWEEN),{sample:true});else if(source.quest)showSaved(win.CivweaveIntentionPlanner?.read?.(source.quest));}
    catch(error){contentError(error);syncGuild();return}
    const openingSource=source;
    try{const restored=await win.CivweaveGuildQuestsV1?.restoreSelected?.();if(disposed)return;if(!guildId&&validId(restored?.nodeId))guildId=restored.nodeId;syncGuild();
      if(openingSource.publication){const packet=await win.CivweaveGuildQuestsV1.read(guildId,openingSource.publication);if(disposed||source!==openingSource)return;const row=packet?.publication;if(row?.id!==openingSource.publication||row.status!=='published')throw new Error('This Guild experience is unavailable or has been withdrawn.');showSaved(row.quest,row)}
      else if(item){$('review-quest').href=boardUrl().href;$('reopen-experience').href=experienceUrl().href}
    }catch(error){if(!disposed){if(source===openingSource&&openingSource.publication)contentError(error);syncGuild()}}
    if(!disposed&&params.get('create')==='1')openComposer();
  })();
  return{ready,dispose};
}

if(typeof window!=='undefined'&&window.document?.getElementById('experience-form'))mountCommonsBetween(window);
