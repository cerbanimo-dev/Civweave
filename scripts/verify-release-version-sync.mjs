import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=relative=>readFile(new URL(relative,root),'utf8');
const version=(await read('VERSION')).trim();
assert.match(version,/^\d+\.\d+\.\d+$/,'VERSION must contain a semantic release version.');
const [packageText,launcher,manifestText,installer,installRuntime,entryHtml,entryRuntime,routesSource,nav,boundary,workerCore,workerWrapper,rootWorker,navbarWorker,integrityText,headers,ownershipText]=await Promise.all([
  'package.json','public/index.html','public/app/manifest.webmanifest',
  'public/app/index.html','public/install-v130.js','public/app/installed-entry-v146.html',
  'public/app/installed-entry-v146.js','public/app/system-routes-v227.js',
  'public/app/themed-system-nav-v178.js','public/app/install-boundary-v146.js',
  'public/service-worker-core-v208.js','public/service-worker-v203.js','public/service-worker.js',
  'public/service-worker-canonical-navbar-v1.js','public/app/shell-integrity-v281.json',
  'public/_headers','config/system-ownership.json',
].map(read));
const manifest=JSON.parse(manifestText),integrity=JSON.parse(integrityText),ownership=JSON.parse(ownershipText);
const declared=(source,name)=>source.match(new RegExp(`const\\s+${name}\\s*=\\s*['"]([^'"]+)['"]`))?.[1];
const origin='https://civweave.invalid';
const localUrl=value=>{
  const url=new URL(value,origin);
  assert.equal(url.origin,origin,'Launch dependencies must remain same-origin.');
  assert.ok(!url.pathname.startsWith('/archive/')&&!url.pathname.startsWith('/releases/'),'The live browser graph must use canonical source.');
  return url;
};

// Release identity and independently versioned components have separate jobs.
// Do not rewrite a component back to an old release-era implementation merely
// because its cache token or functional revision differs from VERSION.
assert.equal(JSON.parse(packageText).version,version,'package.json release version');
assert.equal(manifest.name,`Civweave v${version}`,'manifest release name');
assert.equal(integrity.version,version,'shell integrity release');
for(const [label,source,name] of [
  ['installer runtime',installRuntime,'VERSION'],['installed compatibility entry',entryRuntime,'FALLBACK_VERSION'],
  ['install boundary',boundary,'VERSION'],['service-worker core',workerCore,'VERSION'],
])assert.equal(declared(source,name),version,`${label} release identity`);

const start=localUrl(manifest.start_url);
assert.match(start.pathname,/^\/app\/[^/]+\.html$/,'The manifest needs a concrete app launch document.');
const startHtml=await read(`public${start.pathname}`);
assert.equal(declared(startHtml,'VERSION'),version,'manifest launcher release identity');
assert.ok(launcher.includes(start.pathname),'The public launcher must reach the manifest launch owner.');
const workerUrl=localUrl(declared(startHtml,'SHELL_WORKER_URL'));
assert.equal(workerUrl.pathname,'/service-worker-v203.js','The launcher must use the canonical worker wrapper.');
assert.equal(workerUrl.searchParams.get('v'),version,'The launch worker request must carry the current release.');
assert.ok(startHtml.includes("const LAUNCH_SESSION_KEY='civweave.pwa.launch-session.v1'"),'The launcher must retain session-scoped installed launch continuity.');

const routeContext={URL,URLSearchParams};
vm.runInNewContext(routesSource,routeContext,{filename:'system-routes-v227.js'});
const routes=routeContext.CivweaveSystemRoutesV227;
const systems=['civweave','living-school','cerbanimo','fellowfare','anarchadia'];
assert.deepEqual(Array.from(routes.systems),systems,'The canonical route owner must retain all five systems.');
const launchRoutesSource=startHtml.match(/const ROUTES=Object\.freeze\((\{[\s\S]*?\n\})\);/)?.[1];
assert.ok(launchRoutesSource,'The bounded launcher must expose its explicit route snapshot.');
const launchRoutes=vm.runInNewContext(`(${launchRoutesSource})`);
assert.deepEqual(Object.keys(launchRoutes),systems,'The bounded launcher must cover every canonical system.');
for(const system of systems){
  const route=routes.routeFor(system),url=routes.urlFor(system,{origin,version});
  localUrl(url);
  assert.equal(url.searchParams.get('version'),version,'Route callers must be able to propagate the release identity.');
  assert.equal(launchRoutes[system][0],route.pathname,`${system} launch snapshot must reach its canonical route.`);
  assert.deepEqual(JSON.parse(JSON.stringify(launchRoutes[system][1])),JSON.parse(JSON.stringify(route.params)),`${system} launch parameters must preserve its owner contract.`);
  await read(`public${route.pathname}`);
}
assert.deepEqual(manifest.shortcuts.map(item=>localUrl(item.url).searchParams.get('system')),systems,'Manifest shortcuts must preserve all five guide destinations.');
for(const shortcut of manifest.shortcuts)assert.equal(localUrl(shortcut.url).pathname,start.pathname,'Shortcuts must use the same bounded launch owner.');

const campus=await read(`public${routes.routeFor('civweave').pathname}`);
for(const marker of campus.matchAll(/(?:<title>[^<]*\bv|class="version-chip">v)(\d+\.\d+\.\d+)/g)){
  assert.equal(marker[1],version,'Any displayed campus release must match VERSION.');
}
assert.equal(ownership.systems['family-navigation'].owner,'public/app/themed-system-nav-v178.js');
assert.equal(ownership.systems['family-navigation'].routeContract,'public/app/system-routes-v227.js');
assert.ok(nav.includes('owner:true')&&nav.includes("routeContract:'system-routes-v227'"),'The shared navigation owner must use the canonical route contract.');
assert.ok(!nav.includes('cwf104-tray'),'The retired realm-local navigation owner must not return.');

for(const asset of ['/app/pwa-install-prompt-v250.js','/app/installer-repair-only-v2.js'])assert.ok(installer.includes(asset),`Installer lost ${asset}.`);
for(const retired of ['/app/pwa-install-prompt-v249.js','/app/installer-repair-only-v1.js','/app/installer-online-fallback-v225.js','open-online-campus-v225']){
  assert.ok(!installer.includes(retired),`Installer loads a superseded owner: ${retired}`);
}
assert.ok(entryHtml.includes('globalThis.launchQueue.setConsumer'),'Compatibility startup must retain the browser Launch Handler.');
assert.ok(entryRuntime.includes('async function installedLaunchAuthorized()'),'Compatibility startup must verify an installed display or launch session.');
assert.ok(entryRuntime.includes("browserRuntimePolicy:'installed-display-or-pwa-launch-session'"));
assert.ok(!entryHtml.includes('localStorage.setItem(INSTALL_CAPABILITY_KEY)'),'Launch authorization must not become a durable local-storage capability.');
assert.ok(!boundary.includes('civweave.pwa.installed-capability.v1'),'The retired durable runtime capability must stay absent.');
assert.ok(boundary.includes('installedQueryIsAuthorization:false'),'A presentation query must not grant account or installed-runtime authority.');
assert.ok(boundary.includes("browserRuntimePolicy:'browser-first-install-optional'"),'Current public browser entry must remain usable independently of offline installation.');

const rootRevision=declared(rootWorker,'CIVWEAVE_ROOT_WORKER_BRIDGE');
assert.ok(rootRevision&&rootWorker.includes(`importScripts('/service-worker-v203.js?v=${rootRevision}');`),'The root worker bridge must request its matching wrapper generation.');
const navRevision=declared(navbarWorker,'VERSION');
assert.ok(navRevision&&workerWrapper.includes(`/service-worker-canonical-navbar-v1.js?v=${navRevision}`),'The wrapper must request the current canonical navigation cache generation.');
assert.ok(workerWrapper.indexOf('/service-worker-canonical-navbar-v1.js')<workerWrapper.indexOf('/service-worker-core-v208.js'),'Canonical navigation interception must precede the generic shell cache.');
assert.ok(!workerWrapper.includes('service-worker-shell-repair-v225.js'),'Retired shell repair ownership must not return.');
assert.ok(workerWrapper.includes('/service-worker-shell-repair-v293.js'),'The current shell repair owner must remain present.');
for(const kind of ['shell','runtime','offline']){
  assert.ok(workerCore.includes('`civweave-'+kind+'-${VERSION}-${BUILD}`'),`${kind} cache must be isolated by release and build generation.`);
}

// Verify the current cache-first policy behavior. A missing current-generation
// asset must fail visibly, never search arbitrary older caches for a substitute.
const listeners=new Map(),ownedCache=new Map();
let networkResponse=null,networkCalls=0,globalCacheSearches=0;
const navbarContext={
  URL,Request,Response,AbortController,setTimeout,clearTimeout,
  self:{location:new URL(`${origin}/service-worker.js`),addEventListener:(type,listener)=>listeners.set(type,listener)},
  caches:{
    open:async name=>{
      assert.equal(name,declared(navbarWorker,'CACHE'),'Navigation may only read its own generation cache.');
      return {match:async path=>ownedCache.get(path)?.clone(),put:async(path,response)=>ownedCache.set(path,response.clone())};
    },
    match:async()=>{globalCacheSearches++;return new Response('stale retired navigation');},
  },
  fetch:async request=>{
    networkCalls++;
    assert.equal(request.cache,'no-store','Fresh navigation assets must revalidate rather than use HTTP cache.');
    if(!networkResponse)throw new Error('offline');
    return networkResponse.clone();
  },
};
vm.runInNewContext(navbarWorker,navbarContext,{filename:'service-worker-canonical-navbar-v1.js'});
const navbarApi=navbarContext.self.CivweaveCanonicalNavbarV1;
assert.ok(navbarApi.paths.includes('/app/themed-system-nav-v178.js')&&navbarApi.paths.includes('/app/system-routes-v227.js'),'Canonical navigation must protect both its owner and route contract.');
assert.ok(navbarApi.fetchTimeoutMs>0&&navbarApi.fetchTimeoutMs<=5000,'Navigation fetches must remain bounded.');
async function navigationAsset(){
  let stopped=0,response;
  listeners.get('fetch')({request:new Request(`${origin}${navbarApi.path}`),stopImmediatePropagation(){stopped++;},respondWith(value){response=value;}});
  assert.equal(stopped,1,'Protected assets must not fall through to old generic shell caches.');
  assert.ok(response,'The canonical worker must answer its protected asset.');
  return response;
}
assert.equal((await navigationAsset()).status,503,'Missing offline navigation must fail visibly.');
networkResponse=new Response('<html>wrong resource</html>',{headers:{'content-type':'text/html'}});
assert.equal((await navigationAsset()).status,503,'HTML responses must not be cached as executable navigation.');
networkResponse=new Response('current navigation',{headers:{'content-type':'application/javascript'}});
assert.equal(await(await navigationAsset()).text(),'current navigation');
networkResponse=null;
const callsBeforeCache=networkCalls;
assert.equal(await(await navigationAsset()).text(),'current navigation','Offline navigation must use the current generation cache.');
assert.equal(networkCalls,callsBeforeCache,'Current cache-first navigation must not wait for network on every render.');
assert.equal(globalCacheSearches,0,'Navigation must never search arbitrary retired caches.');

for(const pathname of [start.pathname,'/app/manifest.webmanifest','/service-worker.js','/service-worker-v203.js','/app/install-boundary-v146.js','/app/installed-entry-v146.html']){
  const block=headers.split('\n').findIndex(line=>line===pathname);
  assert.ok(block>=0&&/Cache-Control: (?:no-cache|no-store)/.test(headers.split('\n')[block+1]||''),`${pathname} must revalidate its release boundary.`);
}

// Hash exactly the active shell graph. Verification never regenerates it first.
await import('./verify-shell-integrity-current-v344.mjs');
console.log(JSON.stringify({ok:true,version,committedTreeVerified:true,verifierMutation:false,shellIntegrityCoherent:true,activeManifestStart:start.pathname,canonicalSystems:systems.length,componentVersionsIndependent:true,browserRuntime:'browser-first-install-optional',queryAuthorization:false,canonicalNavbar:'current-generation-cache-first-fail-visible',cacheIsolationExercised:true},null,2));
