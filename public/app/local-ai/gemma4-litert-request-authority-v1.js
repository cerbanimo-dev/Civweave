(()=>{
'use strict';

const VERSION='1.2.34-local-litert-request-authority-v1-idempotent-tracker';
const LOCAL_CHAT_SRC='/app/local-chat-runtime-v295.js?v=1.0.134-cancellable-structured-generation';
const LOCAL_CHAT_REVISION='v312-runtime-first-bootstrap';
const FAST_EXTENSION_VERSION='1.1.1-gemma4-litert-fast-extension-v1-browser-handoff-guard';
const FAST_EXTENSION_SRC='/app/local-ai/gemma4-litert-fast-extension-v1.js?v=1.1.1-browser-handoff-guard';
const FAST_RUNTIME_VERSION='1.8.6-litert-runtime-v1-qwen-streaming-metadata-diagnostic';
const FAST_RUNTIME_SRC='/app/local-ai/litert-gemma4-fast-runtime-v1.js?v=1.8.6-qwen-streaming-metadata-diagnostic';
const FAST_STRUCTURED_TOOL_ADAPTER_VERSION='1.0.0-litert-web-dual-tool-shape-json-fallback';
const TRACKER_VERSION='1.2.23-guide-generation-tracker-v1-universal-artifact-rail';
const TRACKER_SRC='/app/guide-generation-tracker-v1.js?v=1.2.23-universal-artifact-rail';
const WEAVE_PIPELINE_VERSION='1.3.10-weave-draft-pipeline-v1-bounded-quest-sections';
const WEAVE_PIPELINE_SRC='/app/local-ai/gemma4-weave-draft-pipeline-v1.js?v=1.3.10-bounded-quest-sections';
const GEMMA_FAST_MODEL='gemma4-e2b-it-litert-web';
const GEMMA_DEEP_MODEL='gemma4-e4b-it-litert-web';
const QWEN_FAST_MODEL='qwen35-4b-litert-web';
const QWEN_DEEP_MODEL='qwen35-9b-litert-web';
const QWEN_IDS=new Set([QWEN_FAST_MODEL,QWEN_DEEP_MODEL]);
const FAST_IDS=new Set([GEMMA_FAST_MODEL,GEMMA_DEEP_MODEL,QWEN_FAST_MODEL,QWEN_DEEP_MODEL]);
const SELECTION_KEY='civweave.local-ai.selection.v266';
const COMPOSITION_KEYS=Object.freeze([
  '__civweaveLocalProviderAuthorityV1',
  '__civweaveLocalProviderAuthorityVersion',
  '__cwLocalGuideControlBypassV1',
  '__cwLocalGuideControlBypassVersion',
  '__cwWeavelingAIQuestRequiredV1',
  '__cwWeavelingStructuredQuestRouteV1',
  '__cwPlatformGuideGuardsV1',
  '__cwUnifiedChatSystemV1',
  '__weavelingPlanJsonV190',
  '__guideIdentityIntegrityV216',
  '__cwGuideCapabilityPassoverV1',
  '__deterministicModeV175',
  '__cwMossLearningGoalPlannerV1'
]);

if(globalThis.CivweaveGemma4LiteRTRequestAuthorityV1?.version===VERSION){
  globalThis.CivweaveGemma4LiteRTRequestAuthorityV1.schedule?.();
  return;
}

let ensureFlight=null;
let trackerFlight=null;
let assistantTarget=null;
let fastAdapterTarget=null;
let unifiedTarget=null;
let familyLoaderTarget=null;
let queued=false;
const parse=(value,fallback)=>{try{return JSON.parse(value)??fallback}catch{return fallback}};
const clean=(value,max=1200)=>String(value??'').trim().slice(0,max);
function selected(){
  try{
    const live=globalThis.CivweaveLocalModelDownloadV266?.selection?.();
    if(live?.active&&live.id)return live;
  }catch{}
  try{
    const saved=parse(localStorage.getItem(SELECTION_KEY),{});
    return saved?.active&&saved.id?saved:null;
  }catch{return null}
}
function selectedFast(){
  try{const loader=globalThis.CivweaveFamilyAILoaderV105;if(typeof loader?.localRequested==='function'&&!loader.localRequested())return false}catch{return false}
  const pick=selected();
  // A policy-supported pair includes experimental Llama ONNX; policy support
  // is NOT evidence that a LiteRT profile exists. Never bootstrap LiteRT
  // or install its handlers for Transformers/ONNX/WASM selections.
  const id=clean(pick?.id,240),spec=globalThis.CivweaveLocalModelRegistryV266?.byId?.(id);
  if(!pick?.active)return false;
  if(spec?.runtime)return spec.runtime==='litert-lm-web'&&FAST_IDS.has(id);
  return FAST_IDS.has(id);
}
function qwenSelected(){const pick=selected();return Boolean(pick?.active&&QWEN_IDS.has(clean(pick.id,240)))}
function fastRoleModel(){return globalThis.CivweaveLocalGenerationModelPolicyV1?.resolve?.('fast')||(qwenSelected()?QWEN_FAST_MODEL:GEMMA_FAST_MODEL)}
function deepRoleModel(){return globalThis.CivweaveLocalGenerationModelPolicyV1?.resolve?.('deep')||(qwenSelected()?QWEN_DEEP_MODEL:GEMMA_DEEP_MODEL)}
function emit(type,detail={}){
  try{dispatchEvent(new CustomEvent(type,{detail:{version:VERSION,at:new Date().toISOString(),...detail}}))}catch{}
}
function normalizedStructuredTool(value){
  if(!value||typeof value!=='object')return null;
  const source=value.type==='function'&&value.function?.name?value.function:value.name?value:null;
  const name=clean(source?.name||value.name,120);if(!name)return null;
  const description=clean(source?.description||value.description,600);
  const parameters=source?.parameters||value.parameters||{type:'object',properties:{}};
  return{type:'function',name,description,parameters,function:{name,description,parameters}};
}
function installFastStructuredToolAdapter(){
  const api=globalThis.CivweaveLiteRTGemma4FastRuntimeV1;
  if(!api?.runFast)return false;
  if(api.__civweaveStructuredToolAdapterV1===FAST_STRUCTURED_TOOL_ADAPTER_VERSION){fastAdapterTarget=api;return true}
  const prior=api.runFast.bind(api);
  const runFast=async(args={},forcedModelId='')=>{
    const tool=normalizedStructuredTool(args?.structuredTool);
    if(!tool)return prior(args,forcedModelId);
    if(qwenSelected())return prior({...args,structuredTool:tool},forcedModelId);
    const toolContract=`STRUCTURED TOOL CONTRACT: You MUST respond by calling the ${tool.name} tool exactly once. Put the complete structured result in that tool's arguments. Do not answer with prose or raw JSON outside the tool call.`;
    const systemPrompt=[clean(args.systemPrompt,12000),toolContract].filter(Boolean).join('\n\n');
    try{return await prior({...args,structuredTool:tool,systemPrompt},forcedModelId)}catch(error){
      if(error?.code!=='LITERT_FORMATTED_OUTPUT_MISSING')throw error;
      emit('civweave:litert-structured-tool-text-fallback',{model:forcedModelId||selected()?.id||'',tool:tool.name,reason:error.code});
      const fallbackPrompt=[clean(args.systemPrompt,12000),`The Web LiteRT tool-call parser did not surface ${tool.name}. Stay on the same model and return ONLY one JSON object matching the ${tool.name} parameter schema. No markdown, prose, code fences, or commentary.`].filter(Boolean).join('\n\n');
      const result=await prior({...args,structuredTool:null,systemPrompt:fallbackPrompt},forcedModelId);
      return{...result,formattedOutput:{used:false,constrainedDecoding:false,toolName:tool.name,fallback:'same-model-json-text'},structuredToolFallback:true,diagnostics:[...(Array.isArray(result?.diagnostics)?result.diagnostics:[]),{kind:'litert-web-tool-call-not-surfaced',tool:tool.name,sameModel:true}]};
    }
  };
  const next=Object.freeze({...api,runFast,__civweaveStructuredToolAdapterV1:FAST_STRUCTURED_TOOL_ADAPTER_VERSION,litertStructuredToolDualShape:true,litertStructuredJsonFallbackSameModel:true});
  try{globalThis.CivweaveLiteRTGemma4FastRuntimeV1=next}catch{return false}
  fastAdapterTarget=next;
  emit('civweave:litert-structured-tool-adapter-ready',{adapter:FAST_STRUCTURED_TOOL_ADAPTER_VERSION,dualShape:true,sameModelJsonFallback:true});
  return true;
}
function installLearningPlanMetadataAdapter(){
  const api=globalThis.CivweaveUnifiedChatSystemV1,current=api?.generateLivingSchoolPlan;
  if(!api||typeof current!=='function')return false;
  if(current.__civweaveE4BHandoffMetadataV1===VERSION){unifiedTarget=api;return true}
  const prior=current.bind(api);
  const generateLivingSchoolPlan=async(...args)=>{
    const result=await prior(...args),options=args[0]||{};
    if(options?.__civweaveE4BIntakeCompleted===true){
      const deep=result?.executionModel||result?.actual?.model||deepRoleModel();
      return{...result,requestedProvider:'downloaded-local',provider:'downloaded-local',model:deep,structuredGenerationModel:deep,intakeModel:deep,deepGenerationModel:deep};
    }
    return result;
  };
  generateLivingSchoolPlan.__civweaveE4BHandoffMetadataV1=VERSION;
  generateLivingSchoolPlan.__prior=current;
  const next=Object.freeze({...api,generateLivingSchoolPlan,e4bIntakeHandoffMetadata:true});
  try{globalThis.CivweaveUnifiedChatSystemV1=next}catch{return false}
  unifiedTarget=next;
  emit('civweave:e4b-learning-plan-metadata-ready',{model:deepRoleModel(),fastModel:fastRoleModel(),qwen35:qwenSelected()});
  return true;
}
function scriptFor(path){
  try{return [...(document.scripts||[])].find(node=>new URL(node.src,location.href).pathname===path)||null}catch{return null}
}
function loadScript(src,ready,label){
  if(ready())return Promise.resolve(true);
  return new Promise((resolve,reject)=>{
    const target=new URL(src,location.href),path=target.pathname;
    const existing=scriptFor(path);
    if(existing&&!ready())try{existing.remove()}catch{}
    const script=document.createElement('script');
    let settled=false;
    const finish=(ok,error)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      ok?resolve(true):reject(error);
    };
    const timer=setTimeout(
      ()=>finish(false,Object.assign(new Error(`${label} did not become ready.`),{code:'LOCAL_GEMMA4_LITERT_STARTUP_TIMEOUT',component:label})),
      20000
    );
    script.src=`${src}${src.includes('?')?'&':'?'}cwGemmaFirst=${Date.now()}`;
    script.async=false;
    script.dataset.civweaveGemma4FirstRequest='v1';
    script.onload=()=>finish(
      ready(),
      Object.assign(new Error(`${label} loaded without satisfying its runtime contract.`),{code:'LOCAL_GEMMA4_LITERT_STARTUP_CONTRACT',component:label})
    );
    script.onerror=()=>finish(false,Object.assign(new Error(`${label} could not load.`),{code:'LOCAL_GEMMA4_LITERT_STARTUP_LOAD',component:label}));
    const head=document.head;
    if(!head?.isConnected){
      finish(false,Object.assign(new Error(`${label} could not mount because the document is leaving.`),{code:'LOCAL_GEMMA4_LITERT_STARTUP_LOAD',component:label}));
      return;
    }
    head.append(script);
  });
}
function localChatReady(){
  const runtime=globalThis.CivweaveLocalChatRuntimeV295;
  return Boolean(runtime?.generate&&runtime?.revision===LOCAL_CHAT_REVISION&&runtime?.inferenceCoreFirst===true);
}
async function ensureLocalChat(onProgress){
  if(!localChatReady())await loadScript(LOCAL_CHAT_SRC,localChatReady,'downloaded-local chat runtime');
  const runtime=globalThis.CivweaveLocalChatRuntimeV295;
  if(typeof runtime?.ready==='function')await runtime.ready(onProgress);
  if(!localChatReady())throw Object.assign(new Error('The downloaded-local chat runtime did not become inference-core ready.'),{code:'LOCAL_GEMMA4_LITERT_STARTUP_CONTRACT',component:'local-chat-runtime'});
  return runtime;
}
function fastExtensionReady(){return globalThis.CivweaveGemma4LiteRTFastExtensionV1?.version===FAST_EXTENSION_VERSION}
function fastRuntimeReady(){return globalThis.CivweaveLiteRTGemma4FastRuntimeV1?.version===FAST_RUNTIME_VERSION}
function fastWrapperReady(){return globalThis.CivweaveLocalChatRuntimeV295?.__civweaveLiteRTGemma4FastV1===FAST_RUNTIME_VERSION}
function trackerReady(){return globalThis.CivweaveGuideGenerationTrackerV1?.version===TRACKER_VERSION}
function weavePipelineReady(){return globalThis.CivweaveGemma4WeaveDraftPipelineV1?.version===WEAVE_PIPELINE_VERSION}
function ensureTracker(){
  if(trackerReady()){globalThis.CivweaveGuideGenerationTrackerV1?.install?.();return Promise.resolve(true)}
  if(trackerFlight)return trackerFlight;
  trackerFlight=loadScript(TRACKER_SRC,trackerReady,'live guide response tracker').then(()=>{globalThis.CivweaveGuideGenerationTrackerV1?.install?.();return true}).finally(()=>{trackerFlight=null});
  return trackerFlight;
}
async function ensureWeaveLayers(){
  await ensureTracker();
  if(!weavePipelineReady())await loadScript(WEAVE_PIPELINE_SRC,weavePipelineReady,'local planning compiler');
  globalThis.CivweaveGemma4WeaveDraftPipelineV1?.install?.();
  if(!trackerReady()||!weavePipelineReady())throw Object.assign(new Error('The Weave Draft generation layers did not become ready.'),{code:'LOCAL_GEMMA4_WEAVE_PIPELINE_NOT_READY'});
  return true;
}
function installFamilyLoaderWeaveRebind(){
  const loader=globalThis.CivweaveFamilyAILoaderV105,current=loader?.ensure;
  if(!loader||typeof current!=='function')return false;
  if(current.__civweaveWeavePostEnsureV1===VERSION){familyLoaderTarget=loader;return true}
  const prior=current.bind(loader);
  const ensure=async(...args)=>{
    const result=await prior(...args);
    if(selectedFast()){
      await ensureWeaveLayers();
      const pipeline=globalThis.CivweaveGemma4WeaveDraftPipelineV1;
      if(!pipeline?.installRuntime?.())throw Object.assign(new Error('The family AI loader completed but the local Weave runtime did not reattach.'),{code:'LOCAL_GEMMA4_WEAVE_POST_LOADER_REBIND_FAILED'});
      emit('civweave:gemma4-weave-post-loader-rebind',{selected:selected()?.id||'',runtimeBound:true});
    }
    return result;
  };
  ensure.__civweaveWeavePostEnsureV1=VERSION;
  ensure.__prior=current;
  try{
    loader.ensure=ensure;
    if(loader.ensure!==ensure)throw new Error('family loader assignment did not stick');
    familyLoaderTarget=loader;
    return true;
  }catch{}
  try{
    const next={...loader,ensure};
    globalThis.CivweaveFamilyAILoaderV105=next;
    familyLoaderTarget=next;
    return globalThis.CivweaveFamilyAILoaderV105?.ensure===ensure;
  }catch{return false}
}
async function ensure({onProgress,reason='local-request'}={}){
  if(!selectedFast())return globalThis.CivweaveLocalChatRuntimeV295||null;
  installFamilyLoaderWeaveRebind();
  if(ensureFlight)return ensureFlight;
  ensureFlight=(async()=>{
    const pick=selected();
    emit('civweave:gemma4-litert-first-request-start',{reason,model:pick?.id||''});
    await ensureLocalChat(onProgress);
    if(!fastExtensionReady())await loadScript(FAST_EXTENSION_SRC,fastExtensionReady,'Gemma 4 LiteRT model extension');
    try{globalThis.CivweaveGemma4LiteRTFastExtensionV1?.watch?.()}catch{}
    try{globalThis.CivweaveGemma4CurrentRegistryAuthorityV1?.repairRegistry?.()}catch{}
    if(!fastRuntimeReady())await loadScript(FAST_RUNTIME_SRC,fastRuntimeReady,'Gemma 4 LiteRT inference runtime');
    globalThis.CivweaveLiteRTGemma4FastRuntimeV1?.install?.();
    if(!fastWrapperReady()){
      await Promise.resolve();
      globalThis.CivweaveLiteRTGemma4FastRuntimeV1?.install?.();
    }
    if(!fastWrapperReady()){
      throw Object.assign(new Error('Gemma 4 LiteRT loaded, but it did not take ownership of the selected local model before inference.'),{code:'LOCAL_GEMMA4_LITERT_OWNERSHIP_FAILED',component:'litert-fast-runtime'});
    }
    installFastStructuredToolAdapter();
    installLearningPlanMetadataAdapter();
    await ensureWeaveLayers();
    installFamilyLoaderWeaveRebind();
    globalThis.CivweaveGemma4WeaveDraftPipelineV1?.installRuntime?.();
    emit('civweave:gemma4-litert-first-request-ready',{reason,model:pick?.id||'',firstRequestOwned:true,structuredToolAdapter:true,weaveDraftPipeline:true,liveTracker:true,familyLoaderRebind:true});
    return globalThis.CivweaveLocalChatRuntimeV295;
  })().catch(error=>{
    emit('civweave:gemma4-litert-first-request-failed',{reason,model:selected()?.id||'',code:error?.code||'LOCAL_GEMMA4_LITERT_STARTUP_FAILED',message:String(error?.message||error)});
    throw error;
  }).finally(()=>{ensureFlight=null});
  return ensureFlight;
}
function copyCompositionMetadata(target,source){
  for(const key of new Set([...COMPOSITION_KEYS,...Object.keys(source||{})])){
    if(source?.[key]!==undefined)target[key]=source[key];
  }
  return target;
}
function hasLayer(fn,flag){const seen=new Set();for(let depth=0;typeof fn==='function'&&depth<32&&!seen.has(fn);depth++,fn=fn.__prior){if(fn[flag]===VERSION)return true;seen.add(fn)}return false}
function installAssistant(){
  installFastStructuredToolAdapter();
  installLearningPlanMetadataAdapter();
  installFamilyLoaderWeaveRebind();
  try{globalThis.CivweaveGuideGenerationTrackerV1?.install?.()}catch{}
  try{globalThis.CivweaveGemma4WeaveDraftPipelineV1?.install?.()}catch{}
  const api=globalThis.CivweaveAssistantV141;
  if(!api?.respond)return false;
  if(hasLayer(api.respond,'__civweaveGemma4LiteRTFirstRequest')){assistantTarget=api;return true}
  const prior=api.respond;
  const respond=async args=>{
    if(selectedFast())await ensure({onProgress:args?.onProgress,reason:'guide-request'});
    installFastStructuredToolAdapter();
    installLearningPlanMetadataAdapter();
    installFamilyLoaderWeaveRebind();
    globalThis.CivweaveGemma4WeaveDraftPipelineV1?.install?.();
    return prior.call(api,args);
  };
  copyCompositionMetadata(respond,prior);
  respond.__civweaveGemma4LiteRTFirstRequest=VERSION;
  respond.__civweaveGemma4LiteRTStableComposition=true;
  respond.__prior=prior;
  const next={...api,respond,gemma4LiteRTFirstRequestAuthority:VERSION,gemma4LiteRTStableComposition:true};
  try{globalThis.CivweaveAssistantV141=next}catch{return false}
  assistantTarget=next;
  emit('civweave:gemma4-litert-request-authority-installed',{compositionPreserved:true,selectedFast:selectedFast(),structuredToolAdapter:Boolean(fastAdapterTarget),weaveDraftPipeline:weavePipelineReady(),liveTracker:trackerReady(),familyLoaderRebind:Boolean(familyLoaderTarget)});
  return true;
}
function schedule(){
  if(queued)return;
  queued=true;
  queueMicrotask(()=>{
    queued=false;
    void ensureTracker().catch(()=>{});
    installFastStructuredToolAdapter();installLearningPlanMetadataAdapter();installFamilyLoaderWeaveRebind();
    try{globalThis.CivweaveGemma4WeaveDraftPipelineV1?.install?.()}catch{}
    installAssistant();
  });
}
function prewarm(){
  if(!selectedFast())return Promise.resolve(false);
  return ensure({reason:'explicit-prewarm'}).then(()=>true,()=>false);
}
for(const name of [
  'civweave:assistant-runtime-ready',
  'civweave:unified-chat-system-ready',
  'civweave:guide-chat-ready',
  'civweave:local-model-selection',
  'civweave:guide-loader-reset',
  'civweave:local-provider-authority-installed',
  'civweave:local-guide-control-bypass-ready',
  'civweave:guide-capability-passover-ready',
  'civweave:gemma4-litert-fast-runtime-ready',
  'civweave:structured-task-authority-ready',
  'pageshow'
])addEventListener(name,schedule);
for(const delay of [0,40,160,500,1200,2600,5200,9000,15000])setTimeout(schedule,delay);

globalThis.CivweaveGemma4LiteRTRequestAuthorityV1=Object.freeze({
  version:VERSION,
  fastRuntimeVersion:FAST_RUNTIME_VERSION,
  fastExtensionVersion:FAST_EXTENSION_VERSION,
  structuredToolAdapterVersion:FAST_STRUCTURED_TOOL_ADAPTER_VERSION,
  trackerVersion:TRACKER_VERSION,
  weavePipelineVersion:WEAVE_PIPELINE_VERSION,
  selected,selectedFast,qwenSelected,fastRoleModel,deepRoleModel,ensure,prewarm,ensureTracker,ensureWeaveLayers,installAssistant,installFamilyLoaderWeaveRebind,schedule,copyCompositionMetadata,normalizedStructuredTool,installFastStructuredToolAdapter,installLearningPlanMetadataAdapter,
  firstRequestOwnership:true,
  requestTriggeredOwnership:true,
  passivePrewarm:false,
  genericTransformersBypass:true,
  stableAssistantComposition:true,
  structuredToolDualShape:true,
  sameModelJsonFallback:true,
  e4bLearningPlanMetadata:true,
  weaveDraftPipeline:true,
  liveGenerationTracker:true,
  globalFinalResponseStreaming:true,
  familyLoaderWeaveRebind:true,
  compositionKeys:COMPOSITION_KEYS,
  state:()=>Object.freeze({
    selected:selected()?.id||'',selectedFast:selectedFast(),localChatReady:localChatReady(),fastExtensionReady:fastExtensionReady(),fastRuntimeReady:fastRuntimeReady(),fastWrapperReady:fastWrapperReady(),trackerReady:trackerReady(),weavePipelineReady:weavePipelineReady(),ensuring:Boolean(ensureFlight),assistantWrapped:Boolean(assistantTarget),fastStructuredAdapter:Boolean(fastAdapterTarget),learningPlanMetadataAdapter:Boolean(unifiedTarget),familyLoaderWeaveRebind:Boolean(familyLoaderTarget),compositionPreserved:Boolean(globalThis.CivweaveAssistantV141?.respond?.__civweaveGemma4LiteRTStableComposition)
  })
});
schedule();
})();
