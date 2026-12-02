import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const repoRoot=resolve(fileURLToPath(new URL('..',import.meta.url)));
const templateRoot=join(repoRoot,'cloudflare/mobile-guild-edge');
const config=JSON.parse(readFileSync(join(templateRoot,'civweave-update.json'),'utf8'));
const workflow=readFileSync(join(templateRoot,'.github/workflows/civweave-auto-update.yml'),'utf8');
const wrangler=JSON.parse(readFileSync(join(templateRoot,'wrangler.jsonc'),'utf8'));
const relay=readFileSync(join(templateRoot,'src/release-relay-entry.mjs'),'utf8');
const sw=readFileSync(join(repoRoot,'public/service-worker-release-generation-v1.js'),'utf8');
const selection=readFileSync(join(repoRoot,'public/app/host-node-status-selection-v1.js'),'utf8');
const builder=readFileSync(join(repoRoot,'scripts/build-guild-release-package-v1.mjs'),'utf8');

assert.equal(config.schema,'civweave.guild-partner-release-relay.v1');
assert.equal(config.mode,'partner-relay');
assert.equal(config.automaticCentralUpstream,false);
assert.equal(config.releaseManifestSchema,'civweave.guild-release-manifest.v1');
assert.equal(config.trustBundleSchema,'civweave.release-trust-bundle.v1');
assert.equal(wrangler.main,'src/release-relay-entry.mjs');

assert.doesNotMatch(workflow,/schedule\s*:/);
assert.doesNotMatch(JSON.stringify(config)+'\n'+relay,/cerbanimo-dev\/Civweave|git clone|sourceRepository|SOURCE_CHANNEL/);
assert.match(workflow,/workflow_dispatch/);
assert.match(workflow,/contents:\s*read/);

for(const route of [
  '/api/civweave-release/current',
  '/api/civweave-release/asset',
  '/api/civweave-release/import',
  '/api/civweave-release/relay',
  '/api/civweave-trust/bundle',
  '/api/civweave-trust/import'
]) assert.ok(relay.includes(route),`Guild release relay route missing: ${route}`);
assert.match(relay,/authenticateGuild/);
assert.match(relay,/membershipHash/);
assert.match(relay,/Partner release asset hash mismatch/);

assert.match(sw,/civweave\.release-trust-bundle\.v1/);
assert.match(sw,/civweave\.release-key-delegation\.v1/);
assert.match(sw,/civweave\.release-key-revocation\.v1/);
assert.match(sw,/explicit-local-import/);
assert.match(sw,/signer\.capabilities\.includes\('release'\)/);
assert.match(sw,/issuer\.capabilities\.includes\('delegate'\)/);
assert.match(sw,/issuer\.capabilities\.includes\('revoke'\)/);
assert.match(sw,/Guild release asset hash mismatch/);
assert.match(sw,/async function activeGuildRelease\(\)/);
assert.match(sw,/if\(active\)return activeGuildResponse\(pathname,request\.method,active\)/);
assert.match(sw,/A selected Guild does not become exclusive application transport until a complete signed release is installed/);
assert.match(sw,/CIVWEAVE_GUILD_RELEASE_CLEAR/);
assert.doesNotMatch(sw,/\/api\/.*(?:root|central).*key/i);

assert.match(selection,/CIVWEAVE_GUILD_RELEASE_CONFIG/);
assert.match(selection,/CIVWEAVE_RELEASE_TRUST_ANCHOR/);
assert.match(selection,/explicit:true/);
assert.match(selection,/trustReleasePartner/);
assert.match(selection,/legacy-mobile-guild-not-release-capable/);
assert.match(selection,/CIVWEAVE_GUILD_RELEASE_CLEAR/);

for(const path of [
  '/app/generation-lifecycle-v2.js',
  '/app/settings-local-route-v331.js',
  '/app/settings-local-loader-v337.js',
  '/app/shared-guide-surface-v236.js',
  '/app/guide-chat-surface-v350.js',
  '/app/local-ai/gemma4-current-registry-authority-v1.js',
  '/app/local-ai/gemma4-weave-draft-pipeline-v1.js',
  '/app/generation-failure-inspector-v1.js',
  '/app/human-message-bubble-v1.js',
  '/app/human-chat-network-v1.js',
  '/app/human-chat-guild-context-v1.js'
]) {
  assert.ok(sw.includes(`'${path}'`),`release worker missing required shell path ${path}`);
  assert.ok(builder.includes(`'${path}'`),`signed package builder missing required shell path ${path}`);
}

// Inspect the existing package/worker owners without generating signing keys or
// a release artifact. Their identical boundary must contain the actual first-
// Guild routes and the canonical owners those routes load.
function declaredPaths(source,name){
  const declaration=source.match(new RegExp(`const ${name}=Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);`));
  assert.ok(declaration,`Missing ${name} declaration`);
  return Array.from(vm.runInNewContext(declaration[1]));
}
const packagePaths=declaredPaths(builder,'REQUIRED_PATHS'),workerPaths=declaredPaths(sw,'WARM_PATHS');
assert.equal(new Set(packagePaths).size,packagePaths.length,'The signed package must not repeat assets');
assert.deepEqual([...packagePaths].sort(),[...workerPaths].sort(),'Package and atomic worker compatibility boundaries must agree');
const packaged=new Set(packagePaths);
const featureRoots=[
  '/app/persistent-system-shell-v1.html','/app/working-campus-v440.html',
  '/app/themed-system-nav-v178.js','/app/persistent-shell-actions-v1.js',
  '/app/index.html','/app/mobile-guild-create-v1.mjs','/app/host-node-session-v1.js',
  '/app/host-node-paid-join-v1.js','/app/host-node-status-selection-v1.js',
  '/app/local-object-mesh-v146.js','/app/civweave-guild-quest-embed-v1.html',
  '/app/civweave-guild-quest-v1.html','/app/civweave-ledger-contract-v1.js',
  '/app/maggieverse-reader.html',
  '/app/commons-between.html','/app/commons-between-entry-v1.mjs',
  '/app/intention-planner-v141.js','/app/guild-quest-client-v1.js',
  '/app/shared/worldweaver-portable-client-v1.mjs','/app/family-ai-loader-v105.js','/app/unified-chat-system-v1.js',
  '/app/local-chat-runtime-v295.js','/app/local-ai/worker-v266.js',
  '/app/local-ai/llama32-chunked-model-storage-v1.js','/app/local-ai/llama32-structured-constraints-v1.js',
  '/extensions/civweave-weaveling-plan-json-v190.js',
  '/app/arcade-v1.js','/app/arcade-v1.css','/app/guide-voice-runtime-v1.js',
  '/app/working-campus-v156.css','/app/working-campus-v156.js',
  '/app/working-campus-v156.part1.txt','/app/working-campus-v156.part2.txt',
  '/app/working-campus-v156.part3.txt','/app/working-campus-v156.part4.txt',
  '/app/working-campus-v156.part5.txt',
  '/app/working-campus-home-declutter-v1.js','/app/weaveling-hub-v233.js',
  '/app/intent-arena-v1.css','/app/intent-arena-v1.js',
  '/app/action-board-v1.mjs','/app/action-board-v1.css','/app/shared/action-board-core-v1.mjs'
];
for(const path of featureRoots)assert.ok(packaged.has(path),`Signed first-Guild runtime is missing ${path}`);
const localFile=path=>join(repoRoot,'public',path==='/app/'?'app/index.html':path.replace(/^\//,''));
const pictureOwners=['themed-system-nav-v178.js','persistent-shell-actions-v1.js','working-campus-v156.part2.txt','working-campus-v156.part3.txt','working-campus-home-declutter-v1.js','weaveling-hub-v233.js','action-board-v1.mjs','arcade-v1.js','cerbanimo-intention-landscape-v1.js','intent-arena-v1.js','intent-arena-v1.css'];
const pictures=new Set();
for(const owner of pictureOwners){
  const source=readFileSync(localFile(`/app/${owner}`),'utf8');
  for(const match of source.matchAll(/(\/app\/[^\s'"`<>]+?\.(?:png|webp|jpe?g|svg))/g))pictures.add(match[1]);
}
// The arena derives its portrait and sprite URLs from guide keys.
for(const guide of ['weaveling','moss','kamiya','rook','merlin']){
  pictures.add('/app/assets/ai/'+guide+'.png');
  pictures.add('/app/assets/ai/'+guide+'-review-sprites-v1.png');
}
assert.ok(pictures.size>=30,'Exercise the real home, navigation, task and arcade artwork pool.');
for(const picture of pictures)assert.ok(packaged.has(picture),`Picture controls need their signed artwork offline: ${picture}`);
const queue=[...featureRoots],visited=new Set();
while(queue.length){
  const path=queue.shift();if(visited.has(path))continue;visited.add(path);
  const source=readFileSync(localFile(path),'utf8'),dependencies=[];
  // Static module imports and entry document scripts/styles are mandatory;
  // optional model/download URLs remain with their existing package owners.
  for(const match of source.matchAll(/(?:import|export)\s+[^;\n]*?\bfrom\s*['"]([^'"]+)['"]/g))dependencies.push(match[1]);
  if(path.endsWith('.html'))for(const match of source.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/g))dependencies.push(match[1]);
  for(const value of dependencies){
    const url=new URL(value,`https://civweave.test${path}`);
    if(url.origin!=='https://civweave.test'||!/^\/(app|extensions)\//.test(url.pathname)||! /\.(?:m?js|css)$/.test(url.pathname))continue;
    assert.ok(packaged.has(url.pathname),`${path} requires signed runtime dependency ${url.pathname}`);
    queue.push(url.pathname);
  }
}
const family=readFileSync(join(repoRoot,'public/app/family-ai-loader-v105.js'),'utf8');
for(const name of ['CSS','PREREQUISITES','VALUE_CORE','VALUE_MODEL','FAST_RUNTIME','SERVER_AI_ROUTER','RESPONSE_ROUTER','ASSISTANT','PATCHES','OPTIONAL','LOCAL_CHAT_RUNTIME']){
  const declaration=family.match(new RegExp(`const ${name}=(\\[[\\s\\S]*?\\]);`));assert.ok(declaration,`Canonical family loader is missing ${name}`);
  for(const match of declaration[1].matchAll(/['"](\/app\/[^'"?]+)(?:\?[^'"]*)?['"]/g))assert.ok(packaged.has(match[1]),`Family loader ${name} requires signed runtime dependency ${match[1]}`);
}
for(const owner of ['/app/local-chat-runtime-v295.js','/app/local-ai/bootstrap-v266.js']){
  const source=readFileSync(localFile(owner),'utf8');
  for(const match of source.matchAll(/['"](\/app\/[^'"?]+\.m?js)(?:\?[^'"]*)?['"]/g))assert.ok(packaged.has(match[1]),`${owner} requires signed runtime dependency ${match[1]}`);
}
assert.ok(packagePaths.length<=600,'Package must fit the existing Guild relay asset-count bound');
let totalBytes=0;
for(const path of packagePaths){
  assert.ok(pictures.has(path)||['/index.html','/app/'].includes(path)||/^\/(?:app|extensions|finder)\/.*\.(?:html?|css|m?js|json|webmanifest|txt|md)$/.test(path),`Asset is outside the signed runtime and explicitly required picture boundary: ${path}`);
  const bytes=readFileSync(localFile(path)).byteLength;assert.ok(bytes<=8*1024*1024,`Asset exceeds relay limit: ${path}`);totalBytes+=bytes;
}
assert.ok(totalBytes<=96*1024*1024,'Package must fit the existing Guild relay byte bound');
const pathBoundary=sw.slice(sw.indexOf('function ownedRuntimePath(pathname){'),sw.indexOf('async function verifyManifest(manifest,bundle){'));
const pathContext={URL,Error,self:{location:{origin:'https://civweave.test'}},WARM_PATHS:workerPaths,OWNED_PREFIXES:['/app/','/extensions/','/finder/'],TEXT_ASSET:/\.(?:html?|css|m?js|json|webmanifest|txt|md)$/i};
vm.runInNewContext(pathBoundary,pathContext);
for(const path of packagePaths)assert.equal(pathContext.releaseAssetPath(path),path,`Every packaged asset must pass the worker's runtime boundary: ${path}`);
assert.throws(()=>pathContext.releaseAssetPath('/app/arbitrary-unlisted-picture.png'),/outside/,'Picture support must not widen the signed boundary to arbitrary binary assets.');
assert.throws(()=>pathContext.releaseAssetPath('/app/arbitrary-model.bin'),/outside/,'Model files keep their separate package ownership.');
const validity=sw.slice(sw.indexOf('function valid(response,pathname){'),sw.indexOf('function head(response){'));
vm.runInNewContext(validity,pathContext);
for(const picture of pictures){
  assert.equal(pathContext.valid(new Response('wrong page',{headers:{'content-type':'text/html'}}),picture),false,'A successful HTML fallback cannot satisfy a required picture.');
  assert.equal(pathContext.valid(new Response(readFileSync(localFile(picture)),{headers:{'content-type':picture.endsWith('.webp')?'image/webp':'image/png'}}),picture),true);
}

// The local-engine option reads the existing staging manifests. These are tiny
// fictional files: no model download, engine execution, key or signed release.
const {collectGuildReleasePaths}=await import('./build-guild-release-package-v1.mjs');
assert.equal(typeof collectGuildReleasePaths,'function');
assert.deepEqual(collectGuildReleasePaths(),packagePaths);
const fixture=mkdtempSync(join(tmpdir(),'civweave-release-preflight-'));
const put=(path,body)=>{const file=join(fixture,path.replace(/^\//,''));mkdirSync(dirname(file),{recursive:true});writeFileSync(file,typeof body==='string'?body:JSON.stringify(body));};
try{
  for(const path of packagePaths)put(path==='/app/'?'/app/index.html':path,'fixture source');
  assert.throws(()=>collectGuildReleasePaths({includeLocalRuntime:true,publicRoot:fixture}),/stage-transformers-assets/);
  const manifests=[
    ['/app/vendor/transformers/stage-manifest.json',{schema:'civweave.transformers-stage.v3',entry:'/app/vendor/transformers/transformers.min.js',stagedFiles:['transformers.min.js','wasm/runtime.mjs','wasm/runtime.wasm']}],
    ['/app/vendor/transformers-v4/stage-manifest.json',{schema:'civweave.transformers-stage.v7',entry:'/app/vendor/transformers-v4/transformers.min.js',stagedFiles:['transformers.min.js','wasm/runtime.mjs','wasm/runtime.wasm']}],
    ['/app/vendor/transformers-v4/stage-manifest-asyncify-v8.json',{schema:'civweave.transformers-stage.v8',entry:'/app/vendor/transformers-v4/transformers.min.js',stagedFiles:['transformers.min.js','wasm/runtime.mjs','wasm/runtime.wasm']}],
    ['/app/vendor/transformers-structured-output-v4/stage-manifest.json',{schema:'civweave.structured-decoding-companion.v1',entry:'/app/vendor/transformers-structured-output-v4/index.js'}],
    ['/app/vendor/litert-lm/stage-manifest.json',{schema:'civweave.litert-lm-web-stage.v1',entry:'/app/vendor/litert-lm/dist/index.js',files:['dist/index.js','wasm-utils/dist/index.js','wasm/runtime.mjs','wasm/runtime.wasm']}]
  ];
  for(const [path,manifest]of manifests){put(path,manifest);for(const file of manifest.stagedFiles||manifest.files||['index.js'])put(`${dirname(path)}/${file}`,'fixture engine');}
  const paths=collectGuildReleasePaths({includeLocalRuntime:true,publicRoot:fixture});
  for(const [path,manifest]of manifests){assert.ok(paths.includes(path));assert.ok(paths.includes(manifest.entry));}
  assert.ok(paths.includes('/app/vendor/litert-lm/wasm-utils/dist/index.js'));
  assert.ok(paths.includes('/app/vendor/transformers-v4/wasm/runtime.mjs'));
  assert.ok(!paths.some(path=>/\.(?:wasm|onnx|litertlm)$/.test(path)),'Model/engine binaries keep their existing delivery owners');
  rmSync(join(fixture,'app/vendor/litert-lm/wasm-utils/dist/index.js'));
  assert.throws(()=>collectGuildReleasePaths({includeLocalRuntime:true,publicRoot:fixture}),/stage-litert-lm-web-assets/);
  put('/app/vendor/litert-lm/wasm-utils/dist/index.js','fixture engine');
  put(manifests[0][0],{...manifests[0][1],stagedFiles:['../../escape.js']});
  assert.throws(()=>collectGuildReleasePaths({includeLocalRuntime:true,publicRoot:fixture}),/Unsafe staged runtime path/);
  put(manifests[0][0],manifests[0][1]);
  put(manifests[1][0],{...manifests[1][1],schema:'civweave.transformers-stage.v6'});
  assert.throws(()=>collectGuildReleasePaths({includeLocalRuntime:true,publicRoot:fixture}),/stage-transformers-v4-assets/);
}finally{rmSync(fixture,{recursive:true,force:true});}

console.log(JSON.stringify({
  ok:true,
  schema:'civweave.decentralized-guild-release.test.v1',
  centralReleaseAuthority:false,
  centralKeyAuthority:false,
  guildRelay:true,
  localTrustAnchors:true,
  delegatedPartnerKeys:true,
  signedRevocations:true,
  guildOnlyTransportAfterCompatibleSignedRelease:true,
  legacyGuildSafeCutover:true,
  firstGuildContentAssets:true,
  assetCount:packagePaths.length,
  rawAssetBytes:totalBytes
}));
