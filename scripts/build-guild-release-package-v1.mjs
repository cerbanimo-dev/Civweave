import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const {subtle}=webcrypto;
const encoder=new TextEncoder();
const repoRoot=resolve(fileURLToPath(new URL('..',import.meta.url)));
const REQUIRED_PATHS=Object.freeze([
  '/index.html',
  '/app/',
  '/app/pwa-start-v436.html',
  '/app/persistent-system-shell-v1.html',
  '/app/persistent-system-shell-v1.js',
  '/app/system-routes-v227.js',
  '/app/themed-system-nav-v178.js',
  '/app/five-system-direct-navigation-v1.js',
  '/app/persistent-system-context-v1.js',
  '/app/persistent-shell-actions-v1.js',
  '/app/generation-lifecycle-v2.js',
  '/app/subsystem-avatar-state-v347.js',
  '/app/settings-local-route-v331.js',
  '/app/settings-local-loader-v337.js',
  '/app/settings-local-route-v325.js',
  '/app/settings-gateway-v317.js',
  '/app/shared-guide-surface-v236.js',
  '/app/guide-chat-surface-v350.js',
  '/app/local-ai/gemma4-current-registry-authority-v1.js',
  '/app/local-ai/gemma4-structured-quest-completion-v1.js',
  '/app/local-ai/gemma4-litert-request-authority-v1.js',
  '/app/local-ai/gemma4-structured-quest-compact-envelope-v1.js',
  '/app/local-ai/gemma4-structured-task-authority-v1.js',
  '/app/local-ai/gemma4-weave-draft-pipeline-v1.js',
  '/app/local-ai/gemma4-first-request-intake-bridge-v1.js',
  '/app/local-ai/gemma4-route-integrity-v1.js',
  '/app/local-ai/gemma4-learning-plan-entry-authority-v1.js',
  '/app/generation-failure-inspector-v1.js',
  '/app/human-message-bubble-v1.js',
  '/app/human-chat-network-v1.js',
  '/app/human-chat-guild-context-v1.js',
  '/app/platform-experience-v160.css',
  '/app/working-campus-v440.html',
  '/app/realm-console-v140.html',
  '/app/realm-console-v140.css',
  '/app/cerbanimo-quest-engine-v144.css',
  '/app/shared/civweave-parity-runtime.js',
  '/app/realm-console-v140.js',
  '/app/cerbanimo-quest-engine-v144.js',
  '/app/cerbanimo-quest-path-v266.js',
  '/app/cerbanimo-proof-attachments-v165.js',
  '/app/cerbanimo-video-task-contract-v1.mjs',
  '/app/cw-reward-ledger-v2.js',
  '/app/civweave-basic-value-v1.js',
  '/app/cw-reward-receivers-v2.js',
  '/app/civweave-basic-value-model-v1.js',
  '/app/fellowfare-cabinet-v144.html',
  '/app/anarchadia-console-v139.html',
  '/app/anarchadia-console-v139.css',
  '/app/anarchadia-console-v158.js',
  '/app/anarchadia-runtime-stability-v159.js',
  '/app/anarchadia-passport-v193.css',
  '/app/anarchadia-passport-v193.js',
  '/app/anarchadia-chat-stability-v158.css',
  '/app/anarchadia-governance-v145.html',
  '/app/anarchadia-governance-v145.css',
  '/app/anarchadia-governance-v145.js',
  '/app/anarchadia-governance-kernel-v145.js',
  '/app/anarchadia-governance-store-v145.js',
  '/app/services/anarchadia/workbench.html',
  '/app/services/anarchadia/styles.css',
  '/app/services/anarchadia/cabinet-workbench-v144.css',
  '/app/services/anarchadia/cabinet-workbench-loader-v144.js',
  '/app/services/anarchadia/civweave-handoff-consumer.js',
  '/app/services/anarchadia/civweave-quest-path-v266.js',
  '/app/services/anarchadia/civweave-presence.js',
  '/app/services/anarchadia/docs/PROVISIONAL_CONSTITUTION.md',
  '/app/services/anarchadia/src/app.js',
  '/app/services/anarchadia/src/domain.js',
  '/app/services/anarchadia/src/store.js',
  '/app/services/anarchadia/src/ai.js',
  '/app/services/anarchadia/src/export.js',
  '/app/fellowfare-cabinet-v144.js',
  '/app/services/fellowfare/marketplace-v2.js',
  '/app/services/fellowfare/marketplace-v2-capabilities.js',
  '/app/services/fellowfare/fulfillment-economy-v2.js',
  '/app/cabinets/living-school/index.html',
  '/finder/index.html',
  '/app/hub-map-v1.html',
  '/app/federation-finder-map-v275.html',
  '/app/civweave-hub-map-v1.js',
  '/app/civweave-guild-map-runtime-v2.js',
  '/app/civweave-map-service-v275.js',
  '/app/civweave-map-bootstrap-v1.js',
  '/app/civweave-map-mesh-v276.js',
  '/app/civweave-map-mesh-bridge-v276.js',
  '/app/civweave-map-coverage-v277.js',
  '/app/civweave-map-storage-v1.js',
  '/app/civweave-map-offline-v1.js',
  '/app/civweave-map-ui-v1.js',
  // First-Guild admission, native Quest publication, Commons rendering, and
  // the existing shared family loader owners. No model weights or demo tree.
  '/app/assistant-runtime-v141.css',
  '/app/assistant-runtime-v141.js',
  '/app/cerbanimo-intention-landscape-v1.css',
  '/app/cerbanimo-intention-landscape-v1.js',
  '/app/civweave-basic-value-review-v1.js',
  '/app/civweave-basic-value-systems-v1.js',
  '/app/civweave-brand.js',
  '/app/civweave-economic-policy-v1.js',
  '/app/civweave-guild-quest-embed-v1.html',
  '/app/commons-between-entry-v1.mjs',
  '/app/commons-between.html',
  '/app/core-loop-v152.js',
  '/app/deterministic-mode-v175.js',
  '/app/emergency-ai-host-v1.mjs',
  '/app/emergency-ai-mesh-v1.mjs',
  '/app/family-ai-loader-v105.js',
  '/app/fast-interactive-runtime-v192.js',
  '/app/front-door-prismatic-v301.css',
  '/app/guide-contracts-v141.js',
  '/app/guild-host-onboarding-v1.mjs',
  '/app/guild-quest-client-v1.js',
  '/app/host-node-paid-join-v1.js',
  '/app/host-node-session-v1.js',
  '/app/host-node-status-selection-v1.js',
  '/app/index.html',
  '/app/installer-quest-threshold-v1.css',
  '/app/installer-repair-only-v2.js',
  '/app/intention-planner-v141.js',
  '/app/intention-ui-v138.css',
  '/app/intention-ui-v138.js',
  '/app/knowledge-encyclopedia-bridge-v271.js',
  '/app/knowledge-school-installer-v1.css',
  '/app/knowledge-school-runtime-v243.mjs',
  '/app/learning-source-pack-runtime-v1.mjs',
  '/app/local-object-mesh-v146.js',
  '/app/minilm-context-router-v344.js',
  '/app/minilm-response-router-v347.js',
  '/app/mobile-guild-create-v1.mjs',
  '/app/offline-campus-status-v211.js',
  '/app/pocket-guild-node-v1.mjs',
  '/app/pwa-install-prompt-v250.js',
  '/app/server-ai-router-v301.js',
  '/app/shared/civweave-model-runtime.js',
  '/app/shared/guild-host-resilience-v1.mjs',
  '/app/shared/knowledge-encyclopedia-v271.mjs',
  '/app/shared/quest-pathway-map-v1.css',
  '/app/shared/quest-pathway-map-v1.js',
  '/app/shared/starling-cloud-report-bridge-v1.mjs',
  '/app/shared/starling-collective-v1.mjs',
  '/app/shared/starling-daily-report-v1.mjs',
  '/app/shared/starling-report-producers-v1.mjs',
  '/app/shared/worldweaver-avatar-v1.mjs',
  '/app/shared/worldweaver-convergence-cast-v1.mjs',
  '/app/shared/worldweaver-core-v1.mjs',
  '/app/shared/worldweaver-map-2d-v1.mjs',
  '/app/shared/worldweaver-opensim-geometry-v1.mjs',
  '/app/shared/worldweaver-performance-studio-v1.mjs',
  '/app/shared/worldweaver-portable-client-v1.mjs',
  '/app/shared/worldweaver-screen-v1.mjs',
  '/app/shared/worldweaver-story-seeds-v1.mjs',
  '/app/shared/worldweaver-universe-v1.mjs',
  '/app/shared/worldweaver-visual-scene-v1.mjs',
  '/app/unified-chat-system-v1.js',
  '/app/validation-cloud-optin-v1.js',
  '/app/weaveling-memory-bridge-v191.js',
  '/app/weaveling-memory-v191.js',
  '/extensions/civweave-weaveling-plan-json-v190.js',
  // Explicit local generation uses this canonical wrapper/core/bootstrap.
  // Staged engine text is an optional builder addition; weights stay separate.
  '/app/ai-capability-broker-v268.js',
  '/app/browser-tool-v1.js',
  '/app/guide-generation-tracker-v1.js',
  '/app/local-ai/bootstrap-v266.js',
  '/app/local-ai/browser-agent-v1.js',
  '/app/local-ai/browser-pack-download-v1.js',
  '/app/local-ai/browser-pack-import-worker-v1.js',
  '/app/local-ai/download-manager-v267.js',
  '/app/local-ai/download-policy-v278.js',
  '/app/local-ai/gemma4-browser-pack-coherence-v2.js',
  '/app/local-ai/gemma4-litert-fast-extension-v1.js',
  '/app/local-ai/hardware-tier-ui-v278.js',
  '/app/local-ai/litert-gemma4-fast-runtime-v1.js',
  '/app/local-ai/llama32-chunked-model-storage-v1.js',
  '/app/local-ai/llama32-structured-constraints-v1.js',
  '/app/local-ai/metadata-repair-v276.js',
  '/app/local-ai/model-packs-v1.js',
  '/app/local-ai/model-registry-v266.js',
  '/app/local-ai/package-revision-guard-v307.js',
  '/app/local-ai/primary-route-v283.js',
  '/app/local-ai/runtime-bridge-v266.js',
  '/app/local-ai/runtime-v266.js',
  '/app/local-ai/settings-panel-v267.js',
  '/app/local-ai/small-model-policy-v283.js',
  '/app/local-ai/test-pulse-v269.js',
  '/app/local-ai/worker-v266.js',
  '/app/local-chat-runtime-v295.js',
  // Picture navigation, task states, and explicit read-aloud travel with the UI.
  '/app/shared/worldweaver-portable-reconcile-v1.mjs',
  '/app/arcade-v1.js',
  '/app/arcade-v1.css',
  '/app/guide-voice-runtime-v1.js',
  '/app/working-campus-v156.css',
  '/app/working-campus-v156.js',
  '/app/working-campus-v156.part1.txt',
  '/app/working-campus-v156.part2.txt',
  '/app/working-campus-v156.part3.txt',
  '/app/working-campus-v156.part4.txt',
  '/app/working-campus-home-declutter-v1.js',
  '/app/intent-arena-v1.css',
  '/app/intent-arena-v1.js',
  '/app/assets/ai/weaveling-review-sprites-v1.png',
  '/app/assets/ai/moss-review-sprites-v1.png',
  '/app/assets/ai/kamiya-review-sprites-v1.png',
  '/app/assets/ai/rook-review-sprites-v1.png',
  '/app/assets/ai/merlin-review-sprites-v1.png',
  '/app/assets/ai/lari-review-sprites-v1.png',
  '/app/weaveling-hub-v233.js',
  '/app/action-board-v1.mjs',
  '/app/action-board-v1.css',
  '/app/shared/action-board-core-v1.mjs',
  '/app/shared/task-lane-organizer-v1.mjs',
  '/app/shared/task-lane-organizer-v1.css',
  '/app/assets/ai/chat/kamiya-face-v255.webp',
  '/app/assets/ai/chat/merlin-face-v255.webp',
  '/app/assets/ai/chat/moss-face-v255.webp',
  '/app/assets/ai/chat/rook-face-v255.webp',
  '/app/assets/ai/chat/weaveling-face-v255.webp',
  '/app/assets/ai/kamiya.png',
  '/app/assets/ai/merlin.png',
  '/app/assets/ai/moss.png',
  '/app/assets/ai/rook.png',
  '/app/assets/ai/weaveling.png',
  '/app/assets/generated/cerbanimo-icons-2/add-create.png',
  '/app/assets/generated/cerbanimo-icons-2/close.png',
  '/app/assets/generated/cerbanimo-icons-2/confirm.png',
  '/app/assets/generated/cerbanimo-icons-2/resume-mission.png',
  '/app/assets/generated/cerbanimo-icons-and-nav-tray/settings.png',
  '/app/assets/generated/cerbanimo-icons/connection-online.png',
  '/app/assets/generated/cerbanimo-icons/state-blocked.png',
  '/app/assets/generated/cerbanimo-icons/state-completed.png',
  '/app/assets/generated/cerbanimo-icons/state-new-task.png',
  '/app/assets/generated/cerbanimo-icons/state-ready-build.png',
  '/app/assets/generated/cerbanimo-icons/state-reviewed.png',
  '/app/assets/generated/cerbanimo-icons/state-system.png',
  '/app/assets/generated/civweave-navigation-icons/arcade-play.png',
  '/app/assets/generated/civweave-navigation-icons/civweave-journal.png',
  '/app/assets/generated/civweave-navigation-icons/civweave-passport.png',
  '/app/assets/generated/civweave-navigation-icons/civweave-route.png',
  '/app/assets/generated/civweave-navigation-icons/weaveling-compass.png',
  '/app/assets/generated/fellowfare-assets-2/favorites-pinboard.png',
  '/app/assets/generated/fellowfare-assets/button-brass.png',
  '/app/assets/guild-symbol.png',
  '/app/assets/map-symbol-v1.png',
  '/app/services/living-school/visual-assets/wave2/icons/lesson-book.png',
  '/app/services/living-school/visual-assets/wave2/icons/progress-tree.png',
  '/app/services/living-school/visual-assets/wave2/rewards/xp-acorn.png',
  '/app/browser-connection-v1.js',
  '/app/campus-background-download-v241.js',
  '/app/document-lifecycle-v221.js',
  '/app/guild-democratic-governance-v1.js',
  '/app/guild-node-community-check-v1.js',
  '/app/guild-owner-management-v1.js',
  '/app/guild-symbol-v1.js',
  '/app/headquarters-starling-funding-v1.js',
  '/app/japanese-mode-v1.js',
  '/app/japanese-shell-copy-v1.js',
  '/app/local-ai/local-generation-model-policy-v1.js',
  '/app/local-ai/model-performance-observer-v1.js',
  '/app/merlinites-semantic-planner-v164.js',
  '/app/mobile-ai-hardening-v302.js',
  '/app/model-settings-controller-v173.js',
  '/app/new-user-onboarding-v1.css',
  '/app/new-user-onboarding-v1.js',
  '/app/open-learning-media-cache-v1.mjs',
  '/app/platform-experience-v160.js',
  '/app/release-version-v2.js',
  '/app/settings-local-route-v327.js',
  '/app/shared-review-surface-v234.js',
  '/app/shared/guide-outcome-scene-v1.css',
  '/app/shared/guide-outcome-scene-v1.js',
  '/app/system-interface-v157.css',
  '/app/system-radio-agent-v233.js',
  '/app/canonical-playlists-v1.js',
  '/app/radio-playlist-governance-v1.js',
  '/app/working-campus-home-relocation-v441.js',
  '/app/working-campus-topbar-v243.js',
  '/app/working-campus-v156.part5.txt',
  // The direct Tasks route and arcade entry must remain usable after signed cutover.
  '/app/civweave-guild-quest-v1.html',
  '/app/civweave-ledger-contract-v1.js',
  '/app/install-boundary-v146.js',
  '/app/family-shell-v104.css',
  '/app/family-shell-v104.js',
  '/app/platform-stability-v159.css',
  '/app/platform-stability-v159.js',
  '/app/mobile-regression-v170.css',
  '/app/mobile-regression-v170.js',
  '/app/local-first-policy-v131.js',
  '/app/maggieverse-reader.html',
  '/app/shared/maggieverse-reader-core.mjs',
  '/app/shared/maggieverse-reader-library.mjs',
]);
const normalized=value=>{if(Array.isArray(value))return value.map(normalized);if(value&&typeof value==='object'){const out={};for(const key of Object.keys(value).sort())if(value[key]!==undefined)out[key]=normalized(value[key]);return out}return value};
const canonical=value=>JSON.stringify(normalized(value));
const b64url=bytes=>Buffer.from(bytes).toString('base64url');
const sha256=async value=>b64url(await subtle.digest('SHA-256',value instanceof Uint8Array?value:encoder.encode(String(value??''))));
const args=Object.fromEntries(process.argv.slice(2).reduce((rows,item,index,list)=>{if(item.startsWith('--'))rows.push([item.slice(2),list[index+1]&&!list[index+1].startsWith('--')?list[index+1]:true]);return rows},[]));
const publicJwkFrom=value=>({kty:'EC',crv:'P-256',x:value.x,y:value.y,ext:true,key_ops:['verify']});
const contentType=path=>path.endsWith('.png')?'image/png':path.endsWith('.webp')?'image/webp':/\.jpe?g$/.test(path)?'image/jpeg':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.html')||path.endsWith('/')?'text/html; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':/\.m?js$/.test(path)?'text/javascript; charset=utf-8':path.endsWith('.json')?'application/json; charset=utf-8':'application/octet-stream';
const localPath=path=>path==='/app/'?join(repoRoot,'public/app/index.html'):join(repoRoot,'public',path.replace(/^\//,''));
// Vendor inventories belong to their existing staging scripts. The optional
// browser-engine package follows those manifests instead of exporting vendor/
// wholesale or treating a missing engine as permission to use origin code.
const LOCAL_RUNTIME_STAGES=Object.freeze([
  ['/app/vendor/transformers/stage-manifest.json','civweave.transformers-stage.v3','stage-transformers-assets.mjs','/app/vendor/transformers/transformers.min.js','stagedFiles'],
  ['/app/vendor/transformers-v4/stage-manifest.json','civweave.transformers-stage.v7','stage-transformers-v4-assets.mjs','/app/vendor/transformers-v4/transformers.min.js','stagedFiles'],
  ['/app/vendor/transformers-v4/stage-manifest-asyncify-v8.json','civweave.transformers-stage.v8','stage-transformers-v4-assets.mjs','/app/vendor/transformers-v4/transformers.min.js','stagedFiles'],
  ['/app/vendor/transformers-structured-output-v4/stage-manifest.json','civweave.structured-decoding-companion.v1','stage-llama-structured-output-v1.mjs','/app/vendor/transformers-structured-output-v4/index.js',null],
  ['/app/vendor/litert-lm/stage-manifest.json','civweave.litert-lm-web-stage.v1','stage-litert-lm-web-assets.mjs','/app/vendor/litert-lm/dist/index.js','files']
]);
export function collectGuildReleasePaths({includeLocalRuntime=false,publicRoot=join(repoRoot,'public')}={}){
  const paths=new Set(REQUIRED_PATHS),fileFor=path=>join(publicRoot,path==='/app/'?'app/index.html':path.replace(/^\//,''));
  if(includeLocalRuntime)for(const [manifestPath,schema,stage,entry,field]of LOCAL_RUNTIME_STAGES){
    const prerequisite=reason=>new Error(`Local runtime staging is incomplete (${reason}). Run node scripts/${stage} before --include-local-runtime.`);
    let manifest;try{manifest=JSON.parse(readFileSync(fileFor(manifestPath),'utf8'))}catch{throw prerequisite(manifestPath)}
    if(manifest?.schema!==schema||manifest.entry!==entry)throw prerequisite(`unsupported ${manifestPath}`);
    const root=dirname(manifestPath),rows=field?manifest[field]:[entry.slice(root.length+1)];
    if(!Array.isArray(rows)||!rows.length||rows.length>600)throw prerequisite(`missing inventory in ${manifestPath}`);
    paths.add(manifestPath);
    for(const value of rows){
      if(typeof value!=='string'||!value||value.startsWith('/')||!/^[A-Za-z0-9_.\/-]+$/.test(value)||value.split('/').some(part=>!part||part==='.'||part==='..'))throw new Error(`Unsafe staged runtime path in ${manifestPath}.`);
      const path=`${root}/${value}`;
      let stat;try{stat=statSync(fileFor(path))}catch{throw prerequisite(`missing ${path}`)}
      if(!stat.isFile()||stat.size===0)throw prerequisite(`empty ${path}`);
      if(/\.(?:m?js|json)$/i.test(path))paths.add(path);
    }
    if(!paths.has(entry))throw prerequisite(`entry absent from ${manifestPath}`);
  }
  if(paths.size>600)throw new Error('Guild release exceeds the existing 600-asset relay limit.');
  let totalBytes=0;
  for(const path of paths){
    const bytes=statSync(fileFor(path)).size;
    if(bytes>8*1024*1024)throw new Error(`Guild release asset exceeds the existing 8 MiB relay limit: ${path}`);
    totalBytes+=bytes;
  }
  if(totalBytes>96*1024*1024)throw new Error('Guild release exceeds the existing 96 MiB relay limit.');
  return [...paths];
}

async function generate(prefix){
  const pair=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const privateJwk=await subtle.exportKey('jwk',pair.privateKey),publicJwk=publicJwkFrom(await subtle.exportKey('jwk',pair.publicKey));
  const keyId=`p256:${(await sha256(canonical(publicJwk))).slice(0,32)}`;
  const anchor={schema:'civweave.local-release-trust-anchor.v1',keyId,publicKey:publicJwk,capabilities:['release','delegate','revoke'],label:keyId};
  writeFileSync(`${prefix}.private.jwk`,`${JSON.stringify(privateJwk,null,2)}\n`,{mode:0o600});
  writeFileSync(`${prefix}.anchor.json`,`${JSON.stringify(anchor,null,2)}\n`);
  console.log(JSON.stringify({ok:true,keyId,privateKey:`${prefix}.private.jwk`,anchor:`${prefix}.anchor.json`}));
}

async function build(){
  if(!args['private-key']||!args['release-id']||!args.out)throw new Error('Usage: node scripts/build-guild-release-package-v1.mjs --private-key <jwk> --release-id <id> --out <json> [--trust-bundle <json>] [--include-local-runtime]');
  const paths=collectGuildReleasePaths({includeLocalRuntime:Boolean(args['include-local-runtime'])});
  const privateJwk=JSON.parse(readFileSync(resolve(String(args['private-key'])),'utf8')),publicJwk=publicJwkFrom(privateJwk);
  const signerKeyId=`p256:${(await sha256(canonical(publicJwk))).slice(0,32)}`;
  const assets=[];
  const manifestAssets=[];
  for(const path of paths){
    const body=new Uint8Array(readFileSync(localPath(path))),digest=await sha256(body),type=contentType(path);
    manifestAssets.push({path,sha256:digest,contentType:type,required:true});
    assets.push({path,sha256:digest,contentType:type,bodyBase64Url:b64url(body)});
  }
  const unsigned={schema:'civweave.guild-release-manifest.v1',releaseId:String(args['release-id']),createdAt:new Date().toISOString(),signerKeyId,assets:manifestAssets};
  const privateKey=await subtle.importKey('jwk',privateJwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const signature=b64url(await subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,encoder.encode(canonical(unsigned))));
  const packet={schema:'civweave.guild-release-package.v1',manifest:{...unsigned,signature},assets};
  if(args['trust-bundle'])packet.trustBundle=JSON.parse(readFileSync(resolve(String(args['trust-bundle'])),'utf8'));
  writeFileSync(resolve(String(args.out)),`${JSON.stringify(packet)}\n`);
  console.log(JSON.stringify({ok:true,releaseId:unsigned.releaseId,signerKeyId,assetCount:assets.length,out:resolve(String(args.out))}));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(args['generate-key'])await generate(resolve(String(args['generate-key'])));else await build();
}
