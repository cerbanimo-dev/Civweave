import {readFile} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=relative=>readFile(path.join(root,relative),'utf8');
const assert=(condition,message)=>{if(!condition)throw new Error(message)};
const parts=['public/app/working-campus-v156.part1.txt','public/app/working-campus-v156.part2.txt','public/app/working-campus-v156.part3.txt','public/app/working-campus-v156.part4.txt','public/app/working-campus-v156.part5.txt'];
const [host,html,css,loader,entry,settings,routes,onboarding,onboardingCss,offlineManifest,serviceWorker,familyLoader,identityGuide,sharedGuide,...sources]=await Promise.all([
  read('public/app/fullscreen-family-v104.html'),
  read('public/app/working-campus-v156.html'),
  read('public/app/working-campus-v156.css'),
  read('public/app/working-campus-v156.js'),
  read('public/app/installed-entry-v146.js'),
  read('public/app/model-settings-controller-v173.js'),
  read('public/app/system-routes-v227.js'),
  read('public/app/new-user-onboarding-v1.js'),
  read('public/app/new-user-onboarding-v1.css'),
  read('public/app/offline-package-v208.json'),
  read('public/service-worker-core-v208.js'),
  read('public/app/family-ai-loader-v105.js'),
  read('public/app/guide-identity-integrity-v216.js'),
  read('public/app/shared-guide-surface-v236-core-v244.js'),
  ...parts.map(read)
]);
const source=sources.join(''),surface=`${html}\n${css}\n${source}`;
for(const token of [
  'Civweave Working Campus','What Quest do you want to begin?','Aptitude and learning choice',
  'Build reviewable Quest','Activate Quest','Guided rails','Free roam',
  'civweave.working-campus.v1','civweave.intentions.v127',
  'civweave.realm-inbox.v1','civweave.context.v1',
  'civweave.active-handoff.v1','civweave.intention-weave.v1',
  '/app/assets/ai/weaveling.png','/Living-School-moss-sprites.png','/Cerbanimo-kamiya-sprites.png',
  '/FellowFare-rook-sprites.png','/Anarchadia-merlin-sprites.png'
])assert(surface.toLowerCase().includes(token.toLowerCase()),`Working Campus is missing ${token}`);

for(const token of [
  "activation:'settings-gateway-v317'",
  "route:'deterministic'",
  'civweave-model-profiles-v1',
  'Credential lifetime',
  'Remember on this device',
  'S.A.F.E. mode',
  'Nothing probes, starts, or tests a model merely because this panel opened.'
])assert(settings.includes(token),`Canonical AI settings are missing ${token}`);
assert(settings.includes('gemini-3.5-flash-lite')&&settings.includes('https://generativelanguage.googleapis.com/v1beta'),'Canonical settings must retain the explicit Gemini option without making it the startup default.');
assert(!surface.includes('Test Gemini')&&!surface.includes('Test Antigravity'),'Working Campus should not own retired provider-test controls.');

for(const path of ['/app/new-user-onboarding-v1.css','/app/new-user-onboarding-v1.js'])assert(html.includes(path),`Working Campus must declare ${path} directly.`);
for(const token of ['Hero','Quest','Party','Guild','Guildkeeper','Quartermaster','Skip tour','soloAllowed:true','partyEncouraged:true'])assert(onboarding.includes(token),`Hero onboarding is missing ${token}.`);
for(const sprite of ['/Civweave-weaveling-sprites.png','/Living-School-moss-sprites.png','/Cerbanimo-kamiya-sprites.png','/FellowFare-rook-sprites.png','/Anarchadia-merlin-sprites.png'])assert(onboarding.includes(sprite),`Hero onboarding is missing sprite sheet ${sprite}.`);
const stepSource=onboarding.slice(onboarding.indexOf('const STEPS='),onboarding.indexOf('let root='));
let prior=-1;
for(const system of ["system:'civweave'","system:'living-school'","system:'cerbanimo'","system:'fellowfare'","system:'anarchadia'"]){const at=stepSource.indexOf(system);assert(at>prior,`Hero onboarding handoff order is wrong at ${system}.`);prior=at}
assert(onboarding.includes("get('onboarding')")&&onboarding.includes("value==='replay'"),'The legacy orientation API may honor explicit replay without making replay automatic.');
for(const asset of ['/app/intent-arena-v1.css','/app/intent-arena-v1.js','/app/working-campus-home-declutter-v1.js'])assert(html.includes(asset),`Guild workflow entry is missing its canonical owner ${asset}.`);
assert(html.includes('id="brand-home"')&&!html.includes('data-cw-onboarding-replay'),'Guild choices must remain reachable through Home without promoting the legacy Tour.');
assert(onboarding.includes("record?.status==='completed'||record?.status==='skipped'"),'Hero onboarding must remember both completion and skip choices.');
assert(onboarding.includes("hasRows('civweave.intentions.v127')")&&onboarding.includes("hasRows('civweave.cerbanimo.quest-queue.v1')"),'Hero onboarding must avoid auto-opening over established Quest activity.');
assert(onboarding.includes("guildStewardLore:'Guildkeeper'"),'Hero onboarding must call Guild Stewards Guildkeepers in the story-world.');
assert(!onboarding.includes("document.createElement('script')")&&!onboarding.includes('MutationObserver')&&!onboarding.includes('setInterval(')&&!onboarding.includes('fetch('),'Hero onboarding must remain a static presentation owner and must not start models, inject runtimes, poll, or fetch its own dependencies.');
assert(onboardingCss.includes('.cw-onboarding-rail')&&onboardingCss.includes('grid-template-columns:repeat(5'),'Hero onboarding must visibly preserve the five-guide left-to-right rail.');
assert(offlineManifest.includes('"/app/working-campus-v156.html"'),'Offline campus must retain Working Campus as a seed for recursive onboarding dependency discovery.');
assert(serviceWorker.includes('discoverReferences')&&serviceWorker.includes("'/app/'")&&serviceWorker.includes("'/extensions/'"),'Offline campus worker must continue recursively discovering same-origin Working Campus CSS/JS dependencies.');
for(const [name,guideSource] of [['family loader',familyLoader],['identity boundary',identityGuide],['shared guide surface',sharedGuide]]){
  assert(guideSource.includes("name:'Rook'")&&/role:'(?:Quartermaster|quartermaster) and exchange guide'/.test(guideSource),`${name} must describe Rook as the Quartermaster and exchange guide.`);
}

const expectedRoutes={
  civweave:'/app/working-campus-v156.html',
  'living-school':'/app/cabinets/living-school/index.html',
  cerbanimo:'/app/realm-console-v140.html',
  fellowfare:'/app/fellowfare-cabinet-v144.html',
  anarchadia:'/app/anarchadia-console-v139.html'
};
for(const [system,pathname] of Object.entries(expectedRoutes)){
  assert(routes.includes(`${system==='living-school'?"'living-school'":system}:Object.freeze`)||routes.includes(`'${system}':Object.freeze`),`Canonical route contract is missing ${system}.`);
  assert(routes.includes(`pathname:'${pathname}'`),`Canonical route contract is missing ${system} pathname ${pathname}.`);
}
assert(routes.includes("cerbanimo:Object.freeze({id:'cerbanimo'")&&routes.includes("params:Object.freeze({system:'cerbanimo',cabinet:'1'})"),'Cerbanimo canonical route must retain its system and cabinet parameters.');
assert(routes.includes("'living-school':Object.freeze")&&routes.includes("params:Object.freeze({cabinet:'1'})"),'Living School canonical route must remain cabinet-scoped.');
assert(host.includes('location.replace')&&!host.includes('<iframe'),'Compatibility host must remain direct and iframe-free.');
assert(loader.includes("source.join('')")&&parts.every(file=>loader.includes('/app/'+path.basename(file))),'Working Campus loader does not assemble every cached source part.');
assert(entry.includes("const requested=params.get('system')||params.get('target')||'civweave'")&&entry.includes('routes.urlFor(')&&entry.includes("new URL('/app/working-campus-v156.html',location.origin)"),'Installed entry does not route Civweave through the canonical five-system contract with a direct Working Campus fallback.');
assert(entry.includes("bounded(registration.update(),WORKER_STEP_TIMEOUT_MS,'service worker update')"),'Installed entry must bound service-worker update so startup cannot hang indefinitely.');
new vm.Script(source,{filename:'working-campus-v156.js'});
new vm.Script(loader,{filename:'working-campus-v156-loader.js'});
new vm.Script(settings,{filename:'model-settings-controller-v173.js'});
new vm.Script(routes,{filename:'system-routes-v227.js'});
new vm.Script(onboarding,{filename:'new-user-onboarding-v1.js'});
new vm.Script(familyLoader,{filename:'family-ai-loader-v105.js'});
new vm.Script(identityGuide,{filename:'guide-identity-integrity-v216.js'});
new vm.Script(sharedGuide,{filename:'shared-guide-surface-v236-core-v244.js'});
console.log(JSON.stringify({ok:true,surface:'working-campus-v156',sourceFiles:parts.length,coreLoop:'intention -> aptitude -> review -> activation -> realm handoffs',onboarding:'guild launch, management and task selection through the canonical entry owner',onboardingPolicy:'dismissible entry and Home choices; unpromoted optional legacy orientation API; no model startup',guideLore:'Rook is Quartermaster; Guild Steward is Guildkeeper',aiSettings:'gateway-activated deterministic-default clean-room controller with explicit provider options',providerTests:'retired from Working Campus',navigation:'canonical five-system route owner with direct Working Campus fallback',installedBoot:'bounded service-worker update before routing',offlineState:'local canonical with recursive onboarding JS/CSS discovery and lazy visual sprites'},null,2));
