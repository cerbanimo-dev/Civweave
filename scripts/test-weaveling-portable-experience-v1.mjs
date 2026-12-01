import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=new URL('../',import.meta.url),key='civweave.intentions.v127';
const source=path=>readFileSync(new URL(path,root),'utf8');
const value=()=>({title:'Restore the garden together',wish:'Create a cooperative garden experience',
  outcome:'The participants agree on a safe first repair and record the next step.',
  assumptions:['The garden is fictional and participation is voluntary.'],
  paths:[{type:'skilled-labor',realm:'cerbanimo',title:'Help the garden',purpose:'Choose and record a useful shared action.',
    steps:['Inspect the fallen trellis together.','Agree on the first safe repair.'],
    completionCriteria:'One agreed repair is recorded.',evidence:['A shared repair note']}],
  governance:{included:false,title:'',purpose:'',agreements:[],reviewQuestion:''},
  portableExperience:{schema:'civweave.portable-universe.v1',id:'garden-common',title:'A shared garden',
    premise:'Two people help a fictional garden recover after a storm.',
    rooms:[{id:'garden',title:'The garden',description:'A sheltered bed with a fallen trellis.',guide:'kamiya',
      stations:[{title:'Trellis repair',kind:'practice',instructions:'Agree on a repair, then record the first safe step.'}]}],
    prompts:['Which plant needs help first?']}});

function harness({output=value(),config={provider:'cloudflare-workers-ai',model:'@cf/fixture/model',guildNodeId:'guild-one',guildOrigin:'https://guild.example'},generate,local=false,installedSpine=false}={}){
  const storage=new Map(),calls=[],localCalls=[],genericLocalCalls=[];
  const ctx={console,Date,Math,structuredClone,URL,AbortController,DOMException,crypto:globalThis.crypto,performance:globalThis.performance,setTimeout:(fn,ms)=>{const timer=setTimeout(fn,ms);timer.unref();return timer},clearTimeout,
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    sessionStorage:{getItem:()=>null,setItem(){}},location:{href:'https://civweave.test/app/commons-between.html',origin:'https://civweave.test'},
    addEventListener(){},dispatchEvent(){},queueMicrotask:fn=>fn(),CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail}}};
  ctx.globalThis=ctx;vm.createContext(ctx);
  const load=path=>vm.runInContext(source(path),ctx,{filename:fileURLToPath(new URL(path,root)),importModuleDynamically:vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER});
  load('public/app/intention-planner-v141.js');
  if(local){
    config={provider:'downloaded-local',model:'fixture-local'};
    ctx.CivweaveLocalModelDownloadV266={selection:()=>({active:true,id:'fixture-local'})};
    ctx.CivweaveLocalChatRuntimeV295={generate:async args=>{localCalls.push(args);return generate?generate(args):{outputText:JSON.stringify(output),model:{id:'fixture-local'}}}};
    load('public/app/shared/civweave-model-runtime.js');
    const base=ctx.CivweaveModelRuntime.generate;
    ctx.CivweaveModelRuntime={...ctx.CivweaveModelRuntime,generate:request=>{calls.push(request);return base(request)}};
    if(installedSpine){
      ctx.CivweaveLocalModelRuntimeV266={activeSpec:()=>({id:'fixture-local'}),generate:async request=>{genericLocalCalls.push(request);throw new Error('Generic local slicing intercepted the explicit structured adapter.')}};
      load('public/app/fast-interactive-runtime-v192.js');load('public/app/local-ai/runtime-bridge-v266.js');
    }
    // Install the existing fixed Quest compiler to prove this capability uses
    // the selected structured adapter without entering that incompatible path.
    load('public/app/local-ai/gemma4-weave-draft-pipeline-v1.js');
    ctx.CivweaveGemma4WeaveDraftPipelineV1.installRuntime();
  }else ctx.CivweaveModelRuntime={readSharedConfig:()=>config,generate:async request=>{
    calls.push(request);return generate?generate(request):{status:'success',structured:{valid:true},outputJson:structuredClone(output),actual:{provider:'cloudflare-workers-ai',model:'@cf/actual/model'}};
  }};
  load('public/extensions/civweave-weaveling-plan-json-v190.js');
  const api=ctx.CivweaveWeavelingPlanJsonV190,assistant={selectedConfig:()=>({...config})};
  return{ctx,storage,calls,localCalls,genericLocalCalls,api,load,create:(options={})=>api.createModelPlan({text:'Create a cooperative garden experience',history:[],systemId:'civweave',portableExperience:true,...options},assistant)};
}

test('one model-authored Quest and portable experience save together and reopen through the canonical planner',async()=>{
  const app=harness(),result=await app.create(),rows=JSON.parse(app.storage.get(key));
  assert.equal(app.calls.length,1);assert.equal(app.calls[0].purpose,'civweave-weaveling-portable-experience-v1');
  assert.ok(app.calls[0].schema.required.includes('portableExperience'));
  assert.equal(app.calls[0].config.guildNodeId,'guild-one');assert.equal(app.calls[0].config.guildOrigin,'https://guild.example');
  assert.equal(rows.length,1);assert.equal(rows[0].id,result.planItemId);assert.equal(rows[0].state,'review');
  assert.deepEqual(rows[0].plan.portableExperience,{...value().portableExperience,id:result.plan.portableExperience.id});
  assert.match(result.plan.portableExperience.id,/^quest-world-[0-9a-f-]{36}$/);
  assert.equal(rows[0].plan.authoring.mode,'model-structured-json');assert.equal(rows[0].plan.authoring.provider,'cloudflare-workers-ai');assert.equal(rows[0].plan.authoring.model,'@cf/actual/model');
  const saved=JSON.stringify(rows[0]);app.load('public/app/intention-planner-v141.js');
  assert.equal(JSON.stringify(app.ctx.CivweaveIntentionPlanner.restore(rows[0].plan)),saved);
  assert.equal(JSON.parse(app.storage.get(key)).length,1,'Reopening the canonical record must not duplicate it.');
});

for(const [label,change] of [
  ['missing experience',raw=>{delete raw.portableExperience}],
  ['incomplete experience',raw=>{delete raw.portableExperience.rooms[0].stations[0].instructions}],
  ['private extra field',raw=>{raw.portableExperience.sessionToken='private'}],
  ['invalid Quest',raw=>{raw.paths[0].steps=[]}]
])test('invalid combined model output saves neither part: '+label,async()=>{
  const output=value();change(output);const app=harness({output});
  await assert.rejects(app.create());assert.equal(app.storage.has(key),false);
});

test('cancelled generation cannot save after model completion or a final progress callback',async()=>{
  for(const at of ['before-request','during-model','validated']){
    const controller=new AbortController();if(at==='before-request')controller.abort();
    const app=harness({generate:async()=>{if(at==='during-model')controller.abort();return{status:'success',outputJson:value(),actual:{provider:'cloudflare-workers-ai',model:'fixture'}}}});
    await assert.rejects(app.create({signal:controller.signal,onPipeline:event=>{if(at==='validated'&&event.phase==='validated')controller.abort()}}),error=>error.name==='AbortError');
    assert.equal(app.storage.has(key),false);if(at==='before-request')assert.equal(app.calls.length,0);
  }
});

test('provider failure and deterministic fallback cannot create a portable experience',async()=>{
  for(const result of [{status:'provider-error',error:{message:'Offline'}},{status:'fallback',outputJson:value(),actual:{provider:'cloudflare-workers-ai'}},{status:'success',outputJson:value(),actual:{provider:'deterministic'}}]){
    const app=harness({generate:async()=>result});await assert.rejects(app.create());assert.equal(app.storage.has(key),false);
  }
});

test('portable generation requires actual provider and model metadata instead of inferring them from requested settings',async()=>{
  for(const actual of [undefined,{}, {provider:'cloudflare-workers-ai'}, {model:'fixture'}, {provider:' ',model:'fixture'}, {provider:'cloudflare-workers-ai',model:' '}]){
    const app=harness({generate:async()=>({status:'success',outputJson:value(),actual})});
    await assert.rejects(app.create(),/actual provider and model/i);assert.equal(app.storage.has(key),false);
  }
});

test('separate generated Quests cannot reuse a model-selected portable storage namespace',async()=>{
  const app=harness(),garden=await app.create(),harbor=await app.create({text:'Create a cooperative harbor experience'});
  assert.notEqual(garden.planItemId,harbor.planItemId);
  assert.notEqual(garden.plan.portableExperience.id,harbor.plan.portableExperience.id);
  assert.notEqual(garden.plan.portableExperience.id,value().portableExperience.id);
  assert.equal(JSON.parse(app.storage.get(key)).length,2);
});

test('regenerating a deduplicated Quest preserves its canonical portable namespace and returns the stored record',async()=>{
  const output=value(),app=harness({output}),first=await app.create();
  output.portableExperience.premise='A revised fictional garden with a new shared challenge.';
  const second=await app.create(),saved=JSON.parse(app.storage.get(key));
  assert.equal(saved.length,1);assert.equal(second.planItemId,first.planItemId);
  assert.equal(second.plan.portableExperience.id,first.plan.portableExperience.id);
  assert.equal(second.plan.portableExperience.premise,output.portableExperience.premise);
  assert.deepEqual(JSON.parse(JSON.stringify(second.plan)),saved[0].plan);
});

test('an ordinary Quest revision preserves an attached experience instead of implicitly deleting it',async()=>{
  const app=harness(),first=await app.create(),before=structuredClone(first.plan.portableExperience),revised=await app.create({portableExperience:false});
  assert.equal(revised.planItemId,first.planItemId);
  assert.deepEqual(JSON.parse(JSON.stringify(revised.plan)).portableExperience,before);
  assert.deepEqual(JSON.parse(app.storage.get(key))[0].plan.portableExperience,before);
  const malformed=structuredClone(revised.plan);malformed.portableExperience=null;
  assert.throws(()=>app.ctx.CivweaveIntentionPlanner.persist(malformed),/portable experience/i);
  assert.deepEqual(JSON.parse(app.storage.get(key))[0].plan.portableExperience,before,'A malformed attachment cannot act as an implicit detach command.');
});

test('restoring an existing canonical portable snapshot preserves its namespace without trusting an unrelated collision',async()=>{
  const app=harness(),first=await app.create(),snapshot=structuredClone(first.plan),id=snapshot.portableExperience.id;
  app.storage.clear();const restored=app.ctx.CivweaveIntentionPlanner.restore(snapshot);
  assert.equal(restored.plan.portableExperience.id,id);
  const unrelated={...snapshot,id:'weave:unrelated-import',title:'Unrelated imported Quest'};
  const second=app.ctx.CivweaveIntentionPlanner.restore(unrelated);
  assert.notEqual(second.plan.portableExperience.id,id);
  assert.equal(app.ctx.CivweaveIntentionPlanner.read(restored.id).plan.portableExperience.id,id,'Reading must not change an existing namespace.');
});

test('the existing selected local adapter receives the complete experience contract without the fixed Quest compiler',async()=>{
  const app=harness({local:true}),result=await app.create();
  assert.equal(app.localCalls.length,1);assert.equal(app.calls.length,1);
  assert.match(app.localCalls[0].systemPrompt,/portableExperience/);
  assert.match(app.localCalls[0].messages.map(row=>row.content).join('\n'),/garden/);
  assert.ok(app.localCalls[0].maxNewTokens>=3000);assert.ok(app.localCalls[0].maxNewTokens<=4096);
  assert.equal(result.plan.authoring.provider,'downloaded-local');assert.equal(result.plan.authoring.model,'fixture-local');
  assert.deepEqual(JSON.parse(JSON.stringify(result.plan.portableExperience)),{...value().portableExperience,id:result.plan.portableExperience.id});
  assert.equal(app.storage.has('civweave.weave-draft-pipeline.v1.latest'),false,'The fixed three-section Quest compiler must not consume this content request.');
});

test('a selected local adapter cannot promote a nested fallback into model-authored experience content',async()=>{
  const app=harness({local:true,generate:async()=>({status:'fallback',outputText:JSON.stringify(value()),fallback:{used:true}})});
  await assert.rejects(app.create());assert.equal(app.storage.has(key),false);
});

test('an installed local runtime spine delegates to the explicit structured experience adapter',async()=>{
  const app=harness({local:true,installedSpine:true}),result=await app.create();
  assert.equal(app.localCalls.length,1);assert.equal(app.genericLocalCalls.length,0);
  assert.equal(result.plan.authoring.provider,'downloaded-local');
  assert.equal(JSON.parse(app.storage.get(key))[0].plan.portableExperience.title,value().portableExperience.title);
});

function localCore(app){
  const ctx=app.ctx;
  ctx.CivweaveLocalModelRegistryV266={version:'1.0.119-local-ai-registry-v306-qwen35-released-artifact',installable(){},byId:()=>({id:'fixture-local',workingContextTokens:2048}),directUrl(){},artifactRevision(){},sourceUrl(){},gemma3OptimizedQ4:true,llama32StructuredTrialId:'llama32-3b-instruct-q4f16'};
  Object.assign(ctx.CivweaveLocalModelDownloadV266,{version:'1.0.71-fixture',start(){},status(){},select(){},state(){},syncBackgroundJobs(){},explicitSyncOnly:true,autoSyncOnLoad:false,packageRevisionGuard:true,largeExternalDataForeground:true,metadataOnlyRepair:true,metadataRepairRaceSafe:true});
  return{version:'1.0.115-local-ai-runtime-v302-session-handoff',revision:'1.0.88-local-ai-runtime-v283-small-model-fast-path',smallModelFastPath:true,canonicalCausalLM:true,stalledWebGPUFallback:true,freshWorkerFallback:true,phaseAwareErrors:true,promptBudgetEnforced:true,terminalCancellation:true,settingsTeardown:true,adaptiveResidency:true,adaptiveWasmThreads:true,intentPrewarm:true,compatibilityPromptCap:true,shutdown(){},generate:async()=>({text:JSON.stringify(value()),model:{id:'fixture-local'}})};
}

test('a same-version bootstrap replaces its old ready result and reloads the bridge missing structured delegation',async()=>{
  const app=harness({local:true,installedSpine:true}),ctx=app.ctx,loaded=[];
  ctx.CivweaveLocalModelRuntimeV266=localCore(app);
  Object.assign(ctx,{
    CivweaveAICapabilityBrokerV268:{version:'1.0.67-ai-capability-broker-v271-semantics'},
    CivweaveLocalModelPackageRevisionGuardV307:{version:'1.0.121-local-model-package-revision-guard-v307'},
    CivweaveLocalModelDownloadPolicyV278:{start(){},sync(){},forceForeground(){},explicitSyncOnly:true,autoSyncOnLoad:false},
    CivweaveLocalModelMetadataRepairV276:{version:'1.0.81-local-ai-metadata-repair-v277-race-safe'},
    CivweaveLocalSmallModelPolicyV283:{version:'1.0.85-local-ai-small-model-policy-v283'},
    CivweaveBrowserToolV1:{version:'1.0.0-browser-tool-v1'},CivweaveLocalBrowserAgentV1:{version:'1.0.1-local-browser-agent-v1'},
    CivweaveLocalAISettingsV266:{truthfulCompletion:true,cacheIntegrityOnDemand:true,snapshotOnlyView:true,settingsClickOwnership:false,settingsPresentationOwnership:false,canonicalSlotOnly:true},
    CivweaveLocalAIPrimaryRouteV283:{version:'1.0.85-local-ai-primary-route-v283'},
    CivweaveLocalModelHardwareTierUIV278:{deviceFitRecommendations:true,lowEndGeneratorAware:true,observerFeedbackBounded:true,settingsOpenGpuProbe:false,explicitHardwareProbe:true},
    CivweaveLocalModelTestPulseV269:{version:'1.0.117-local-model-test-pulse-v303-mobile-safe'}
  });
  ctx.CivweaveLocalModelBridgeV266={...ctx.CivweaveLocalModelBridgeV266,explicitStructuredTransportDelegation:undefined};
  const old={version:'1.0.84-local-ai-bootstrap-v324-capability-readiness',revision:'1.0.115-local-ai-bootstrap-v302-session-handoff',freshWorkerFallback:true,settingsTeardown:true,boundedStartup:true,coherenceReload:true,packageRevisionGuard:true,selfHealingBootstrap:true,smoothFitRuntime:true,delegatedBrowserTools:true,mutableComponentCapabilityReadiness:true,readyState:'ready',ready:Promise.resolve(true)};
  ctx.CivweaveLocalAIBootstrapV266=old;
  ctx.document={createElement:()=>({dataset:{}}),head:{append(script){loaded.push(script.src);if(new URL(script.src,'https://civweave.test').pathname==='/app/local-ai/runtime-bridge-v266.js'){app.load('public/app/local-ai/runtime-bridge-v266.js');script.onload()}else script.onerror()}}};
  app.load('public/app/local-ai/bootstrap-v266.js');
  const current=ctx.CivweaveLocalAIBootstrapV266;
  assert.notEqual(current,old,'The old resolved readiness cannot bypass the new capability gate.');
  assert.equal(await current.ready,true);assert.equal(current.explicitStructuredTransportDelegation,true);
  assert.equal(loaded.length,1);assert.match(loaded[0],/runtime-bridge-v266\.js/);
  assert.equal(ctx.CivweaveLocalModelBridgeV266.explicitStructuredTransportDelegation,true);
});

test('Stop during local inference-core loading prevents inference after the runtime becomes ready',async()=>{
  const app=harness({local:true}),ctx=app.ctx,controller=new AbortController(),runtime=localCore(app);
  let inferred=0,release,markLoading;const loading=new Promise(resolve=>{markLoading=resolve});
  runtime.generate=async()=>{inferred++;return{text:JSON.stringify(value()),model:{id:'fixture-local'}}};
  ctx.CivweaveLocalAIBootstrapV266={revision:'1.0.115-local-ai-bootstrap-v302-session-handoff',ready:Promise.resolve(true)};
  ctx.document={scripts:[],createElement:()=>({dataset:{}}),head:{isConnected:true,append(script){release=()=>{ctx.CivweaveLocalModelRuntimeV266=runtime;script.onload()};markLoading()}}};
  app.load('public/app/local-chat-runtime-v295.js');
  const pending=app.create({signal:controller.signal});await loading;controller.abort();release();
  await assert.rejects(pending,error=>error.name==='AbortError');
  assert.equal(inferred,0,'A cancelled request must not begin real model work after dependency loading.');
  assert.equal(app.storage.has(key),false);
});

test('Stop during local inference cancels through its owner without waiting for a late model result',async()=>{
  const app=harness({local:true}),ctx=app.ctx,controller=new AbortController(),runtime=localCore(app);
  let shutdowns=0,finish,markStarted;const started=new Promise(resolve=>{markStarted=resolve});
  runtime.shutdown=()=>{shutdowns++};runtime.generate=()=>new Promise(resolve=>{finish=()=>resolve({text:JSON.stringify(value()),model:{id:'fixture-local'}});markStarted()});
  ctx.CivweaveLocalModelRuntimeV266=runtime;
  ctx.CivweaveLocalAIBootstrapV266={revision:'1.0.115-local-ai-bootstrap-v302-session-handoff',ready:Promise.resolve(true)};
  app.load('public/app/local-chat-runtime-v295.js');
  const pending=app.create({signal:controller.signal});await started;controller.abort();
  await assert.rejects(pending,error=>error.name==='AbortError');
  assert.equal(shutdowns,1,'The local inference owner handles cancellation exactly once.');
  finish();await Promise.resolve();assert.equal(app.storage.has(key),false);
});

test('normal Quest generation retains its existing purpose and does not copy unsolicited experience fields',async()=>{
  const app=harness(),result=await app.create({portableExperience:false});
  assert.equal(app.calls[0].purpose,'civweave-weaveling-intention-json-v190');
  assert.equal(app.calls[0].schema.required.includes('portableExperience'),false);
  assert.equal(Object.hasOwn(result.plan,'portableExperience'),false);
});
