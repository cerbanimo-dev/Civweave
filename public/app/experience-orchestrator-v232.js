(()=>{
'use strict';
const VERSION='1.0.9';
const REVISION='experience-orchestrator-v355-minilm-submit-gate';
const DEFAULT_TTL_MS=18000;
const PROTECTED_ROUTE_RE=/(?:^|\/)(?:checkout|payment|billing|auth|login|sign[-_]?in|sign[-_]?up|submit|confirmation?|destructive|recovery|error)(?:\/|$)/i;
const RESPONSE_ROUTER=['/app/minilm-response-router-v347.js?v=1.3.2-bounded-classification',()=>globalThis.CivweaveResponseRouterV347];
const CHAT_MODULES=[
 ['/app/chat-fullscreen-v295.js',()=>globalThis.CivweaveChatFullscreenV295?.version==='1.0.108-chat-fullscreen-v299'&&globalThis.CivweaveChatFullscreenV295?.revision==='saved-tabs-grid-v351'],
 ['/app/saved-chat-store-v295.js?rev=1.0.164-thread-tabs-v352',()=>globalThis.CivweaveSavedChatStoreV295?.version==='1.0.164-saved-chat-store-v352'],
 ['/app/saved-chat-ui-v295.js?rev=1.0.166-thread-tabs-v354',()=>globalThis.CivweaveSavedChatUIV295?.version==='1.0.166-saved-chat-ui-v354'],
 ['/app/local-chat-runtime-v295.js?v=1.0.134-cancellable-structured-generation',()=>globalThis.CivweaveLocalChatRuntimeV295?.version==='1.0.120-local-chat-runtime-v305-moss-core-readiness'&&globalThis.CivweaveLocalChatRuntimeV295?.revision==='v312-runtime-first-bootstrap'&&globalThis.CivweaveLocalChatRuntimeV295?.smoothFitRuntime===true&&globalThis.CivweaveLocalChatRuntimeV295?.inferenceCoreFirst===true&&globalThis.CivweaveLocalChatRuntimeV295?.abortSignalGeneration===true],
 ['/app/local-chat-owner-v295.js?v=1.0.159-live-thread-render-v351',()=>globalThis.CivweaveLocalChatOwnerV295?.version==='1.0.158-local-chat-owner-v303-submit-only'&&globalThis.CivweaveLocalChatOwnerV295?.revision==='live-thread-render-v351'&&globalThis.CivweaveLocalChatOwnerV295?.generativePrewarmDisabled===true&&globalThis.CivweaveLocalChatOwnerV295?.generativeStartsOnSubmit===true&&globalThis.CivweaveLocalChatOwnerV295?.liveThreadRender===true]
];
const CHAT_UI_MODULES=CHAT_MODULES.slice(0,3);
const GENERATIVE_CHAT_MODULES=CHAT_MODULES.slice(3);
const LOCAL_SELECTION_KEY='civweave.local-ai.selection.v266';
let activeSlot=null,tokenCounter=0,chatPromise=null,chatUiPromise=null,routerPromise=null;
function now(){return Date.now()}
function routeText(value){return String(value||`${location.pathname}${location.search}`).slice(0,1800)}
function markedProtected(){const root=document.documentElement,body=document.body;if(root?.dataset?.protectedFlow==='true'||body?.dataset?.protectedFlow==='true')return true;return Boolean(document.querySelector?.('[data-protected-flow="true"],[data-critical-flow="true"],[data-destructive-confirmation="true"]'))}
function protectedFlow(context={}){if(context.userInteractionState?.critical===true||context.protectedFlow===true)return true;return PROTECTED_ROUTE_RE.test(routeText(context.route))||markedProtected()}
function clearExpired(){if(activeSlot&&activeSlot.expiresAt<=now())activeSlot=null}
function emit(type,detail={}){const event={type,source:'experience-orchestrator',timestamp:new Date().toISOString(),...detail};globalThis.dispatchEvent?.(new CustomEvent('civweave:experience-orchestrator',{detail:event}));return event}
function claim(experienceId,options={}){const id=String(experienceId||'').trim();if(!id)return Object.freeze({ok:false,reason:'missing_experience_id'});if(protectedFlow(options.context||{}))return Object.freeze({ok:false,reason:'protected_flow'});clearExpired();if(activeSlot&&activeSlot.experienceId!==id)return Object.freeze({ok:false,reason:'another_experience_active',activeExperience:activeSlot.experienceId});const token=`${id}:${++tokenCounter}:${now().toString(36)}`;activeSlot={experienceId:id,token,priority:Number(options.priority||0),expiresAt:now()+Math.max(1000,Number(options.ttlMs||DEFAULT_TTL_MS))};emit('EXPERIENCE_SLOT_CLAIMED',{experienceId:id,token,priority:activeSlot.priority});return Object.freeze({ok:true,token,experienceId:id})}
function release(tokenOrExperienceId){clearExpired();if(!activeSlot)return false;const value=String(tokenOrExperienceId||'');if(value!==activeSlot.token&&value!==activeSlot.experienceId)return false;const released=activeSlot;activeSlot=null;emit('EXPERIENCE_SLOT_RELEASED',{experienceId:released.experienceId});return true}
function status(){clearExpired();return Object.freeze({version:VERSION,revision:REVISION,active:activeSlot?{...activeSlot}:null,protectedFlow:protectedFlow(),chatReady:CHAT_MODULES.every(([,ready])=>ready?.()),chatUiReady:CHAT_UI_MODULES.every(([,ready])=>ready?.()),responseRouterReady:Boolean(globalThis.CivweaveResponseRouterV347?.classify),settingsOwner:'settings-gateway-v317',runtimeFirstBootstrap:true,runtimeOwnedWebGPUFallback:true,generativePrewarm:false,generativeStartsOnSubmit:true,minilmBeforeLocalFastPath:true})}
function appendScript(src,ready){return new Promise((resolve,reject)=>{const s=document.createElement('script'),joiner=src.includes('?')?'&':'?';s.src=`${src}${joiner}v=1.0.167-minilm-submit-gate`;s.async=false;const path=new URL(src,location.href).pathname,timer=setTimeout(()=>reject(new Error(`${path} did not become ready.`)),8000);s.onload=()=>{clearTimeout(timer);ready?.()?resolve(true):reject(new Error(`${path} loaded without becoming ready.`))};s.onerror=()=>{clearTimeout(timer);reject(new Error(`Could not load ${path}.`))};if(!document.head?.isConnected){clearTimeout(timer);reject(new Error(`${path} could not mount because the document is leaving.`));return}document.head.append(s)})}
function loadOne(src,ready){return ready?.()?Promise.resolve(true):appendScript(src,ready)}
function ensureResponseRouter(){if(RESPONSE_ROUTER[1]())return Promise.resolve(globalThis.CivweaveResponseRouterV347);if(routerPromise)return routerPromise;routerPromise=loadOne(...RESPONSE_ROUTER).then(()=>globalThis.CivweaveResponseRouterV347).catch(error=>{emit('MINILM_ROUTE_FAILED',{message:String(error?.message||error)});return null}).finally(()=>{routerPromise=null});return routerPromise}
function ensureChatUiModules(){if(CHAT_UI_MODULES.every(([,ready])=>ready?.()))return Promise.resolve(true);if(chatUiPromise)return chatUiPromise;chatUiPromise=(async()=>{for(const [src,ready] of CHAT_UI_MODULES)await loadOne(src,ready);globalThis.CivweaveChatFullscreenV295?.settleViewport?.();globalThis.CivweaveSavedChatUIV295?.render?.();emit('CHAT_UI_READY',{revision:'saved-tabs-on-open-v354',savedTabs:true,generativeWorkStarted:false});return true})().catch(error=>{chatUiPromise=null;emit('CHAT_UI_FAILED',{revision:'saved-tabs-on-open-v354',message:String(error?.message||error)});return false});return chatUiPromise}
function ensureChatModules(){if(CHAT_MODULES.every(([,ready])=>ready?.()))return Promise.resolve(true);if(chatPromise)return chatPromise;chatPromise=(async()=>{const uiReady=await ensureChatUiModules();if(!uiReady)throw new Error('Lightweight chat UI modules did not become ready.');for(const [src,ready] of GENERATIVE_CHAT_MODULES)await loadOne(src,ready);globalThis.CivweaveChatFullscreenV295?.settleViewport?.();emit('CHAT_READINESS_READY',{revision:'submit-only-v1',fiveChats:true,savedTabs:true,localFastPath:true,minilmBeforeLocalFastPath:true,runtimeOwnedWebGPUFallback:true,runtimeFirstBootstrap:true,bootstrapAuxiliaryFailureNonFatal:true,generativePrewarm:false,generativeStartsOnSubmit:true,smoothFitRuntime:true,liveThreadRender:true});return true})().catch(error=>{chatPromise=null;emit('CHAT_READINESS_FAILED',{revision:'submit-only-v1',message:String(error?.message||error)});return false});return chatPromise}
function localSelection(){try{return globalThis.CivweaveLocalModelDownloadV266?.selection?.()||JSON.parse(localStorage.getItem(LOCAL_SELECTION_KEY)||'{}')}catch{return null}}
function localSelected(){const v=localSelection();return Boolean(v?.active&&v?.id)}
function activeSystem(){const s=globalThis.CivweavePersistentGuideChatV215?.activeWindow?.()||globalThis.CivweaveGuideWorkspaceV242?.state?.().activeWindow||document.documentElement.dataset.civweaveSystemRoute;return['civweave','living-school','cerbanimo','fellowfare','anarchadia'].includes(s)?s:'civweave'}
function recentConversation(system){try{return(globalThis.CivweaveRealmSessionIntegrityV237?.readThread?.(system)?.messages||[]).filter(row=>!row?.pending&&!row?.queuePending&&['user','assistant'].includes(row?.role)).slice(-16).map(row=>({role:row.role,text:String(row?.text||'').trim().slice(0,5000)})).filter(row=>row.text)}catch{return[]}}
async function localRouteDecision(system,text){
 const router=await ensureResponseRouter();if(!router?.classify)return{local:false,route:null,reason:'router-unavailable'};
 try{
  const route=await router.classify(text,{purpose:`${system}-guide-chat-v350`,executionProfile:'interactive',context:{guide:{system},recentConversation:recentConversation(system)},task:{kind:'dialogue',systemId:system,requirements:{planning:false}}});
  const local=Boolean(route&&!route.networkRequired&&route.taskClass==='ordinary'&&!route.artifactClass);
  emit(local?'MINILM_LOCAL_FAST_PATH':'MINILM_CANONICAL_ROUTE',{system,taskClass:route?.taskClass||'',artifactClass:route?.artifactClass||'',networkRequired:Boolean(route?.networkRequired),routeSource:route?.source||'',lengthClass:route?.lengthClass||''});
  return{local,route,reason:local?'ordinary-local-safe':'canonical-route'};
 }catch(error){emit('MINILM_ROUTE_FAILED',{system,message:String(error?.message||error)});return{local:false,route:null,reason:'classifier-error'}}
}
function delegateCanonical(system,text,input){const surface=globalThis.CivweaveGuideChatSurfaceV350||globalThis.CivweavePersistentGuideChatV215;if(surface?.submitText){void surface.submitText(text,system);return true}if(input&&!input.value)input.value=text;return false}
function earlyLocalSubmit(event){
 const form=event.target instanceof HTMLFormElement?event.target:null;if(!form?.matches?.('#cw-persistent-guide-chat-v215 [data-persistent-form]')||!localSelected())return;
 const input=form.querySelector('textarea,input[type="text"]'),text=String(input?.value||'').trim();if(!text)return;const system=activeSystem();event.preventDefault();event.stopImmediatePropagation();if(input)input.value='';
 void localRouteDecision(system,text).then(async decision=>{
  if(!decision.local){delegateCanonical(system,text,input);return}
  const ready=await ensureChatModules(),accepted=Boolean(ready&&globalThis.CivweaveLocalChatOwnerV295?.enqueue?.(system,text,form));if(!accepted)delegateCanonical(system,text,input)
 });
}
function onGuideChatOpened(){void ensureChatUiModules()}
globalThis.addEventListener('submit',earlyLocalSubmit,true);
globalThis.addEventListener('civweave:guide-chat-opened',onGuideChatOpened);
const api=Object.freeze({version:VERSION,revision:REVISION,claim,release,status,protectedFlow,ensureChatUiModules,ensureChatModules,ensureResponseRouter,localRouteDecision,settingsInputOwnership:false,settingsOwner:'settings-gateway-v317',settingsLaunchWork:'none',runtimeFirstBootstrap:true,bootstrapAuxiliaryFailureNonFatal:true,runtimeOwnedWebGPUFallback:true,generativePrewarm:false,generativeStartsOnSubmit:true,minilmBeforeLocalFastPath:true,chatUiOnOpen:true,chatUiGenerativeWork:false});
globalThis.CivweaveExperienceOrchestratorV232=api;
globalThis.dispatchEvent?.(new CustomEvent('civweave:experience-orchestrator-ready',{detail:{version:VERSION,revision:REVISION,settingsInputOwnership:false,settingsOwner:'settings-gateway-v317',runtimeFirstBootstrap:true,runtimeOwnedWebGPUFallback:true,generativePrewarm:false,generativeStartsOnSubmit:true,minilmBeforeLocalFastPath:true,chatUiOnOpen:true,chatUiGenerativeWork:false}}));
})();
