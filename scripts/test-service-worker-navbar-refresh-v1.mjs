import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');

const [rootWorker,wrapper,navbarWorker]=await Promise.all([
  read('public/service-worker.js'),
  read('public/service-worker-v203.js'),
  read('public/service-worker-canonical-navbar-v1.js')
]);

const ROOT_REV=rootWorker.match(/const CIVWEAVE_ROOT_WORKER_BRIDGE='([^']+)'/)?.[1];
assert.ok(ROOT_REV,'root worker must declare its bridge revision');
const NAV_REV=navbarWorker.match(/const VERSION='([^']+)'/)?.[1];
const NAV_CACHE=navbarWorker.match(/const CACHE='([^']+)'/)?.[1];
assert.match(NAV_REV||'',/^canonical-navbar-cache-first-v\d+-[a-z0-9-]+$/,'The canonical owner must declare a revisioned navbar generation.');
assert.equal(NAV_CACHE,`cw-nav-canonical-${NAV_REV.replace('canonical-navbar-cache-first-','')}`,'Navbar cache and runtime must belong to the same generation.');

assert.ok(rootWorker.includes(`const CIVWEAVE_ROOT_WORKER_BRIDGE='${ROOT_REV}';`),'Root service worker bridge revision must advance so installed clients detect a new worker generation.');
assert.ok(rootWorker.includes(`importScripts('/service-worker-v203.js?v=${ROOT_REV}');`),'Root bridge must request the current v203 wrapper with the same generation token.');
assert.ok(wrapper.includes(`importScripts('/service-worker-canonical-navbar-v1.js?v=${NAV_REV}');`),'v203 must request a fresh canonical-navbar worker generation.');
assert.ok(navbarWorker.includes(`const VERSION='${NAV_REV}';`),'Canonical navbar worker version must match the v203 import revision.');
assert.ok(navbarWorker.includes(`const CACHE='${NAV_CACHE}';`),'Canonical navbar assets must use a fresh cache namespace instead of reusing the stale rail cache.');
assert.ok(navbarWorker.includes("self.addEventListener('install',event=>event.waitUntil(warm()"),'Fresh navbar generation must warm current protected assets during install.');

// Exercise the real worker: an old rail cache must never satisfy a current
// request, and install must populate the owner generation for offline use.
const origin='https://civweave.test',stores=new Map(),opened=[],network=[],handlers={};
let online=false,globalSearches=0;
const key=value=>new URL(typeof value==='string'?value:value.url,origin).pathname;
const context={URL,Request,Response,Headers,AbortController,setTimeout,clearTimeout,
  self:{location:{origin},addEventListener(type,handler){handlers[type]=handler}},
  caches:{
    async open(name){opened.push(name);if(!stores.has(name))stores.set(name,new Map());const rows=stores.get(name);return{async match(value){return rows.get(key(value))?.clone()||null},async put(value,response){rows.set(key(value),response.clone())}}},
    async match(){globalSearches++;throw new Error('A current navbar must not search arbitrary cache generations.');}
  },
  async fetch(request){network.push(request);assert.equal(request.cache,'no-store');if(!online)throw new Error('offline fixture');const path=key(request);return new Response(`CURRENT:${path}`,{headers:{'content-type':path.endsWith('.css')?'text/css':'application/javascript'}})}
};
vm.runInNewContext(navbarWorker,context);
const owner=context.self.CivweaveCanonicalNavbarV1;
assert.equal(owner.version,NAV_REV);assert.equal(owner.cache,NAV_CACHE);
const oldCache='cw-nav-canonical-previous-fixture';
stores.set(oldCache,new Map([[owner.path,new Response('STALE NAVBAR',{headers:{'content-type':'application/javascript'}})]]));
async function requestNavbar(){let response,intercepted=false;handlers.fetch({request:new Request(`${origin}${owner.path}?v=${NAV_REV}`),stopImmediatePropagation(){intercepted=true},respondWith(value){response=value}});assert.equal(intercepted,true);return response}
assert.equal((await requestNavbar()).status,503,'An offline miss in this generation must not serve the older rail.');
online=true;let installed;handlers.install({waitUntil(value){installed=value}});await installed;
assert.deepEqual([...stores.get(NAV_CACHE).keys()].sort(),[...owner.paths].sort(),'Install must warm every protected navbar dependency in the current cache.');
online=false;const fetched=network.length,response=await requestNavbar();
assert.equal(response.status,200);assert.equal(await response.text(),`CURRENT:${owner.path}`);
assert.equal(network.length,fetched,'A warmed current navbar must work offline without waiting for network.');
stores.get(NAV_CACHE).set(owner.path,new Response('<html>wrong fallback</html>',{headers:{'content-type':'text/html'}}));
assert.equal((await requestNavbar()).status,503,'HTML cannot satisfy a JavaScript dependency, even when another generation is cached.');
assert.equal(globalSearches,0);assert.ok(opened.every(name=>name===NAV_CACHE),'The worker may only read and write its declared cache generation.');
assert.equal(await stores.get(oldCache).get(owner.path).text(),'STALE NAVBAR','Warming a new navbar must not overwrite other generations.');

console.log(JSON.stringify({ok:true,rootRevision:ROOT_REV,navbarRevision:NAV_REV,navbarCache:NAV_CACHE},null,2));
