import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const [livingSchool,shell,shellAssets,reportUi,bubble,standalone,sharedGuide,guildContext]=await Promise.all([
  read('public/app/cabinets/living-school/index.html'),
  read('public/app/persistent-system-shell-v1.html'),
  read('public/service-worker-shell-assets-v1.js'),
  read('public/app/living-school-generation-report-ui-v1.js'),
  read('public/app/human-message-bubble-v1.js'),
  read('public/app/human-chat-standalone-v2.js'),
  read('public/app/shared-guide-surface-v236.js'),
  read('public/app/human-chat-guild-context-v1.js')
]);

const checks=[];
const check=(name,condition)=>{assert.ok(condition,name);checks.push(name)};

// The workbench owner, awaited boot ordering and support readiness are the
// contract; independently versioned cache query strings are not.
const workbenchImport=livingSchool.match(/await import\('\/app\/cabinets\/living-school\/living-school-cleanroom-v218\.mjs\?v=structured-single-v221-[^']+'\)/)?.[0]||'';
const supportWarm='const supportReady=ensureSupportRuntime()';
const importAt=workbenchImport?livingSchool.indexOf(workbenchImport):-1;
const warmAt=livingSchool.indexOf(supportWarm);
check('Living School identifies the workbench-first boot revision',livingSchool.includes('data-living-school-revision="structured-single-v221-boot-first-v2"'));
check('workbench renderer starts before generation support warming',importAt>=0&&warmAt>importAt);
check('generation support is no longer a blocking pre-workbench defer chain',!livingSchool.includes('<script src="/app/living-school-generation-budget-v3.js')&&!livingSchool.includes('<script src="/app/living-school-active-run-ui-v2.js')&&!livingSchool.includes('<script src="/app/living-school-generation-report-ui-v1.js'));
for(const path of [
  '/app/minilm-response-router-v347.js',
  '/app/family-ai-loader-v105.js',
  '/app/gemini-task-tier-router-v213.js',
  '/app/living-school-route-lock-v1.js',
  '/app/living-school-grounded-design-v337.js',
  '/app/living-school-grounded-compiler-v336.js',
  '/app/living-school-assessment-curator-v337.js',
  '/app/living-school-runtime-route-v2.js',
  '/app/living-school-generation-budget-v3.js',
  '/app/living-school-active-run-ui-v2.js',
  '/app/living-school-generation-report-ui-v1.js',
  '/app/living-school-pack-offer-authority-v1.js'
])check(`post-boot support list retains ${path}`,livingSchool.includes(`'${path}`));
check('support runtime reports ready only after sequential support loads',livingSchool.includes('for(const src of supportScripts)await loadSupportScript(src)')&&livingSchool.includes("dataset.livingSchoolSupportRuntime='ready'"));
check('support runtime failures cannot return the workbench to the startup card',livingSchool.includes("supportReady.catch(error=>console.warn('[Living School support runtime]',error))"));

// Run the exact support loader code from the page against a controllable script
// host. This catches failure/retry, duplicate loading, readiness and timeout
// behavior rather than treating script insertion as successful initialization.
const loaderSource=livingSchool.slice(livingSchool.indexOf('  const scriptPath='),livingSchool.indexOf('  const ensureSupportRuntime='));
const runtimeGlobals={},elements=[],timers=new Map();let nextTimer=0;
const fakeDocument={
  scripts:elements,
  createElement(){return {dataset:{},remove(){const index=elements.indexOf(this);if(index>=0)elements.splice(index,1)}}},
  head:{append(node){elements.push(node)}}
};
const load=new Function('document','location','globalThis','setTimeout','clearTimeout',loaderSource+'\nreturn loadSupportScript;')(
  fakeDocument,{href:'https://test.invalid/app/cabinets/living-school/'},runtimeGlobals,
  fn=>{const id=++nextTimer;timers.set(id,fn);return id},id=>timers.delete(id)
);
const source='/app/minilm-response-router-v347.js?v=test';
const first=load(source),same=load(source);
check('concurrent support requests share one loading promise',first===same&&elements.length===1);
elements[0].onerror();await assert.rejects(first,/could not load/);
check('failed support tags are evicted',elements.length===0&&timers.size===0);
const retry=load(source);runtimeGlobals.CivweaveResponseRouterV347={ready:true};elements[0].onload();await retry;
check('support retry initializes and verifies the expected owner',elements.length===1&&elements[0].dataset.livingSchoolSupportState==='ready');
await load(source);check('initialized modules are not appended twice',elements.length===1);
const missing=load('/app/family-ai-loader-v105.js?v=test');elements.at(-1).onload();await assert.rejects(missing,/did not initialize/);
check('load event without canonical API is not ready',elements.length===1);
const stalled=load('/app/family-ai-loader-v105.js?v=test');[...timers.values()][0]();await assert.rejects(stalled,/timed out/);
check('stalled support requests terminate and can be retried',elements.length===1&&timers.size===0);

const bubbleVersion=bubble.match(/const VERSION='([^']+)'/)?.[1];
check('persistent shell directly owns the stable human message launcher',bubbleVersion==='1.1.1-human-message-chat-icon'&&shell.includes(`/app/human-message-bubble-v1.js?v=${bubbleVersion}`));
check('shared guide loads the current human owner with matching readiness',sharedGuide.includes(`/app/human-message-bubble-v1.js?v=${bubbleVersion}`)&&sharedGuide.includes(`CivweaveHumanMessageBubbleV1?.version==='${bubbleVersion}'`));
check('persistent shell directly owns human chat transport',shell.includes('/app/human-chat-network-v1.js?v=1.0.1-human-chat-network-v1-guarded-chat-copies'));
const guildContextVersion=guildContext.match(/const VERSION='([^']+)'/)?.[1];
check('persistent shell directly owns current guild chat context',Boolean(guildContextVersion)&&shell.includes(`/app/human-chat-guild-context-v1.js?v=${guildContextVersion}`));
check('standalone human chat runtime remains available',standalone.includes("const VERSION='1.0.4-human-chat-standalone-v2-honest-delivery'")&&standalone.includes('open:openWhenReady,openDraft,close,render')&&standalone.includes("presentation:'standalone-v2',sharesGuideSurface:false,usesNetworkShow:false"));

for(const path of [
  '/app/human-message-bubble-v1.js',
  '/app/human-chat-network-v1.js',
  '/app/human-chat-guild-context-v1.js',
  '/app/human-chat-standalone-v2.js'
])check(`installed shell requires ${path}`,shellAssets.includes(`'${path}'`)&&shellAssets.includes('requiredHumanChat:[...REQUIRED_HUMAN_CHAT]'));
check('human chat launcher is no longer classified as optional shell chrome',!shellAssets.match(/const OPTIONAL_HUMAN_CHAT=\[[\s\S]*?'\/app\/human-message-bubble-v1\.js'/));

check('generation report observer is idempotent',reportUi.includes('if(strong.textContent!==next)strong.textContent=next'));
check('generation report dataset write is idempotent',reportUi.includes("if(panel.dataset.providerNeutralReport!=='true')panel.dataset.providerNeutralReport='true'"));

console.log(JSON.stringify({
  ok:true,
  checks:checks.length,
  livingSchoolStartup:'workbench-first',
  generationSupport:'post-ready-warm',
  humanChatLauncher:'persistent-shell-direct',
  offlineHumanChatCore:'required',
  reportObserver:'idempotent'
},null,2));
