import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile('public/app/local-ai/bootstrap-v266.js','utf8');
new Function(source);

assert.match(source,/selfHealingBootstrap===true&&existing\?\.smoothFitRuntime===true.*?mutableComponentCapabilityReadiness===true&&existing\?\.readyState!=='failed'/,'a previously failed or pre-capability bootstrap must never short-circuit a fresh script execution');
assert.match(source,/for\(let pass=0;pass<2;pass\+\+\)/,'bootstrap must retry the component graph once before declaring local AI unavailable');
assert.match(source,/civweave:local-ai-recovering/,'bootstrap must expose the recovery pass');
assert.match(source,/function retry\(\)/,'bootstrap must expose a manual retry entry point');
assert.match(source,/componentStatus/,'bootstrap must preserve per-component compatibility diagnostics');
assert.match(source,/get readyState\(\)/,'bootstrap must expose resolved startup state instead of only a promise');
assert.match(source,/get lastError\(\)/,'bootstrap must retain the actual component failure');
assert.match(source,/componentCompatibility:'capability-contract-v324'/,'self-healing must preserve the current component capability contract');
assert.match(source,/mutableComponentCapabilityReadiness:true/,'bootstrap must advertise mutable support-module capability readiness');
assert.match(source,/fastInteractiveSpineContract:'capability-v313'/,'bootstrap must expose the current fast interactive spine contract');
assert.match(source,/const fastInteractiveReady=.*?runtime-spine-v271.*?register.*?diagnostics.*?serverAuto.*?localResultNeedsFailover/s,'fast interactive readiness must follow capabilities rather than an obsolete exact release string');
assert.match(source,/fast-interactive-runtime-v192\.js\?v=1\.0\.124-v313-runtime-spine-contract/,'bootstrap must rotate the fast runtime asset epoch');
assert.doesNotMatch(source,/CivweaveFastInteractiveV192\?\.version==='1\.0\.67-runtime-spine-v271'/,'bootstrap must not reject the shipping server-auto runtime using the retired exact version');
assert.match(source,/adaptiveResidency===true.*?adaptiveWasmThreads===true.*?intentPrewarm===true.*?compatibilityPromptCap===true/s,'bootstrap must require the smooth-fit runtime contract');
assert.match(source,/deviceFitRecommendations===true/,'bootstrap must require device-fit recommendations');
if(source.includes('delegatedBrowserTools:true')){
  assert.match(source,/browser-tool-v1\.js/,'browser-enabled bootstrap must load the delegated browser tool');
  assert.match(source,/browser-agent-v1\.js/,'browser-enabled bootstrap must load the local browser agent');
  assert.match(source,/offlineArchiveSearch:true/,'browser-enabled bootstrap must advertise offline archive search');
}

const events=[];
let runtimeLoads=0,removedTags=0;
const runtime=()=>({
  version:'1.0.115-local-ai-runtime-v302-session-handoff',
  revision:'1.0.88-local-ai-runtime-v283-small-model-fast-path',
  smallModelFastPath:true,
  canonicalCausalLM:true,
  stalledWebGPUFallback:true,
  freshWorkerFallback:true,
  phaseAwareErrors:true,
  promptBudgetEnforced:true,
  terminalCancellation:true,
  settingsTeardown:true,
  adaptiveResidency:true,
  adaptiveWasmThreads:true,
  intentPrewarm:true,
  compatibilityPromptCap:true,
  shutdown(){}
});
const context={
  console,
  setTimeout,
  clearTimeout,
  queueMicrotask,
  Promise,
  Object,
  Error,
  String,
  Boolean,
  CustomEvent:class CustomEvent{constructor(type,{detail}={}){this.type=type;this.detail=detail}},
  dispatchEvent(event){events.push(event)},
  CivweaveAICapabilityBrokerV268:{version:'1.0.67-ai-capability-broker-v271-semantics'},
  CivweaveFastInteractiveV192:{version:'1.0.116-runtime-spine-v271-server-auto-v301',register(){},diagnostics(){},serverAuto(){return false},localResultNeedsFailover(){return false}},
  CivweaveLocalModelRegistryV266:{version:'1.0.119-local-ai-registry-v306-qwen35-released-artifact',installable(){},byId(){},directUrl(){},artifactRevision(){},sourceUrl(){},gemma3OptimizedQ4:true},
  CivweaveLocalModelDownloadV266:{version:'1.0.71-local-ai-download-v324-qwen4-chunked-import',start(){},status(){},selection(){},state(){},syncBackgroundJobs(){},packageRevisionGuard:true,largeExternalDataForeground:true,metadataOnlyRepair:true,metadataRepairRaceSafe:true,explicitSyncOnly:true,autoSyncOnLoad:false},
  CivweaveLocalModelPackageRevisionGuardV307:{version:'1.0.121-local-model-package-revision-guard-v307'},
  CivweaveLocalModelDownloadPolicyV278:{version:'1.0.82-local-ai-download-policy-v322-explicit-sync',start(){},sync(){},forceForeground(){return true},explicitSyncOnly:true,autoSyncOnLoad:false},
  CivweaveLocalModelMetadataRepairV276:{version:'1.0.81-local-ai-metadata-repair-v277-race-safe'},
  CivweaveLocalSmallModelPolicyV283:{version:'1.0.85-local-ai-small-model-policy-v283'},
  CivweaveLocalModelBridgeV266:{version:'1.0.83-local-ai-bridge-v282-health-fallback',revision:'1.0.88-local-ai-bridge-v283-small-model-fast-path',continuationValidation:true,explicitStructuredTransportDelegation:true},
  CivweaveBrowserToolV1:{version:'1.0.0-browser-tool-v1'},
  CivweaveLocalBrowserAgentV1:{version:'1.0.1-local-browser-agent-v1'},
  CivweaveLocalAISettingsV266:{version:'1.0.118-local-ai-settings-v323-view-only',truthfulCompletion:true,cacheIntegrityOnDemand:true,snapshotOnlyView:true,settingsClickOwnership:false,settingsPresentationOwnership:false,canonicalSlotOnly:true},
  CivweaveLocalAIPrimaryRouteV283:{version:'1.0.85-local-ai-primary-route-v283'},
  CivweaveLocalModelHardwareTierUIV278:{version:'1.0.82-local-ai-hardware-tier-ui-v321-settings-open-idle',deviceFitRecommendations:true,lowEndGeneratorAware:true,observerFeedbackBounded:true,settingsOpenGpuProbe:false,explicitHardwareProbe:true},
  CivweaveLocalModelTestPulseV269:{version:'1.0.117-local-model-test-pulse-v303-mobile-safe'},
};
context.globalThis=context;
context.document={
  createElement(){return{dataset:{},async:false,src:'',onload:null,onerror:null,remove(){removedTags++}}},
  head:{append(script){
    if(String(script.src).includes('/app/local-ai/runtime-v266.js')){
      runtimeLoads++;
      if(runtimeLoads>=2)context.CivweaveLocalModelRuntimeV266=runtime();
    }
    queueMicrotask(()=>script.onload?.());
  }}
};

vm.createContext(context);
vm.runInContext(source,context,{filename:'bootstrap-v266.js'});
const ok=await context.CivweaveLocalAIBootstrapV266.ready;
assert.equal(ok,true,'second component pass should recover a transient runtime compatibility failure');
assert.equal(context.CivweaveLocalAIBootstrapV266.readyState,'ready');
assert.equal(runtimeLoads,2,'runtime should be loaded again after its first compatibility failure');
assert.equal(context.CivweaveLocalAIBootstrapV266.lastError,'');
assert.ok(events.some(event=>event.type==='civweave:local-ai-recovering'),'first failed pass should publish recovery state');
const readyEvent=events.findLast(event=>event.type==='civweave:local-ai-ready');
assert.equal(readyEvent?.detail?.recoveredBootstrap,true,'successful retry should be observable');
assert.equal(readyEvent?.detail?.fastInteractiveSpineContract,'capability-v313','ready event must report the repaired fast runtime contract');
assert.equal(readyEvent?.detail?.componentCompatibility,'capability-contract-v324','ready event must report the mutable-component contract');
assert.equal(readyEvent?.detail?.mutableComponentCapabilityReadiness,true,'ready event must expose support-module capability gating');
assert.equal(readyEvent?.detail?.smoothFitRuntime,true,'ready event must advertise the tuned runtime contract');
if(source.includes('delegatedBrowserTools:true'))assert.equal(readyEvent?.detail?.delegatedBrowserTools,true,'ready event must advertise delegated browser tools');

assert.equal(removedTags,1,'failed runtime tag must be removed before retry');
const bootstrap=context.CivweaveLocalAIBootstrapV266;
delete context.CivweaveLocalModelRuntimeV266;
assert.equal(await bootstrap.retry(),true,'manual recovery must revalidate a previously ready bootstrap');
assert.equal(runtimeLoads,3,'lost runtime must be reloaded rather than reported ready');
assert.equal(bootstrap.componentStatus().CivweaveLocalModelRuntimeV266.ready,true);
assert.equal(await bootstrap.retry(),true,'healthy runtime remains available');
assert.equal(runtimeLoads,3,'healthy runtime is reused without another script load');

console.log(JSON.stringify({
  ok:true,
  revision:'local-ai-bootstrap-retry-v324-capability-readiness',
  contract:'capability-contract-v324',
  fastInteractiveSpineContract:'capability-v313',
  transientCompatibilityFailure:'recovered-on-second-pass',
  failedBootstrapShortCircuit:'blocked',
  mutableSupportModules:'capability-gated',
  shippingFastRuntimeAccepted:true,
  smoothFitRuntime:true,
  delegatedBrowserTools:source.includes('delegatedBrowserTools:true'),
  componentDiagnostics:true
},null,2));