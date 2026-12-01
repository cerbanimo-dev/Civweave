import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/service-worker-release-generation-v1.js',import.meta.url),'utf8');
const storage=source.slice(source.indexOf('function openDb(){'),source.indexOf('async function allAnchors()'));
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve()};
function clock(){const timers=new Map();let time=0,id=0;return {timers,setTimeout(fn,ms){const key=++id;timers.set(key,{at:time+ms,fn});return key},clearTimeout(key){timers.delete(key)},async advance(ms){const target=time+ms;for(;;){await flush();const next=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;time=next[1].at;timers.delete(next[0]);next[1].fn()}time=target;await flush()}}}
function harness(){const c=clock(),opens=[],requests=[],transactions=[];let closes=0,aborts=0;const db={close(){closes++},objectStoreNames:{contains:()=>true},transaction(){const request={},tx={objectStore(){return {get(){requests.push(request);return request},put(){requests.push(request);return request},delete(){requests.push(request);return request}}},abort(){aborts++;tx.onabort?.()}};transactions.push(tx);return tx}};const env={Promise,Error,STORAGE_OPEN_TIMEOUT_MS:1200,STORAGE_TRANSACTION_TIMEOUT_MS:1200,DB_NAME:'release-fixture',DB_VERSION:1,STORE:'state',setTimeout:c.setTimeout,clearTimeout:c.clearTimeout,indexedDB:{open(){const request={};opens.push(request);return request}}};vm.runInNewContext(storage,env);return {...c,env,opens,requests,transactions,db,get closes(){return closes},get aborts(){return aborts},success(request=opens.at(-1)){request.result=db;request.onsuccess?.()}}}
test('pending and blocked storage opens reject on a bound while late success closes the database',async()=>{
 for(const blocked of [false,true]){const h=harness();let error;h.env.dbGet('guild').catch(e=>error=e);if(blocked)h.opens[0].onblocked?.();else await h.advance(1200);await flush();assert.ok(error,/storage must settle/);assert.match(error.message,/release|storage|database/i);h.success();await flush();assert.equal(h.closes,1);assert.equal(h.transactions.length,0);assert.equal(h.timers.size,0)}
});
test('failed opens clear their deadline and never become a missing Guild selection',async()=>{
 const h=harness();let error;h.env.dbGet('guild').catch(e=>error=e);h.opens[0].error=Error('database unavailable');h.opens[0].onerror();await flush();assert.ok(error);assert.equal(h.timers.size,0);assert.equal(h.transactions.length,0);
});
test('a timed out late schema upgrade is aborted without creating or deleting user stores',async()=>{
 const h=harness();h.env.dbGet('guild').catch(()=>{});await h.advance(1200);let created=0,aborted=0;h.opens[0].result={objectStoreNames:{contains:()=>false},createObjectStore(){created++},close(){}};h.opens[0].transaction={abort(){aborted++}};h.opens[0].onupgradeneeded();assert.equal(created,0);assert.equal(aborted,1);
});
test('a stalled read transaction is aborted and late result cannot claim a successful read',async()=>{
 const h=harness();let result,error;h.env.dbGet('guild').then(v=>result=v,e=>error=e);h.success();await flush();assert.equal(h.requests.length,1);await h.advance(1200);assert.ok(error);assert.equal(h.aborts,1);assert.equal(h.closes,1);h.requests[0].result={origin:'https://unexpected.test'};h.requests[0].onsuccess?.();h.transactions[0].oncomplete?.();await flush();assert.equal(result,undefined);assert.equal(h.timers.size,0);
});
test('successful reads and write commits release their connection and all timers',async()=>{
 for(const write of [false,true]){const h=harness();let result,error;const pending=write?h.env.dbPut('guild',{origin:'https://guild.test'}):h.env.dbGet('guild');pending.then(v=>result=v,e=>error=e);h.success();await flush();h.requests[0].result=write?'guild':null;h.requests[0].onsuccess?.();h.transactions[0].oncomplete?.();await flush();assert.equal(error,undefined);assert.equal(write?result.origin:result,write?'https://guild.test':null);assert.equal(h.closes,1);assert.equal(h.timers.size,0)}
});
test('pending writes abort without reporting a committed authority change',async()=>{
 const h=harness();let result,error;h.env.dbPut('guild',{origin:'https://guild.test'}).then(v=>result=v,e=>error=e);h.success();await flush();await h.advance(1200);assert.ok(error);assert.equal(result,undefined);assert.equal(h.aborts,1);assert.equal(h.closes,1);
});
test('storage constructor and request failures reject as UNKNOWN and close any opened connection',async()=>{
 const unopened=harness();unopened.env.indexedDB.open=()=>{throw Error('open constructor failed')};let error;await unopened.env.dbGet('guild').catch(e=>error=e);assert.equal(error.code,'CIVWEAVE_RELEASE_STORAGE_UNAVAILABLE');assert.equal(unopened.timers.size,0);
 for(const constructor of [true,false]){const h=harness();if(constructor)h.db.transaction=()=>{throw Error('transaction constructor failed')};let failed;const pending=h.env.dbGet('guild').catch(e=>failed=e);h.success();await flush();if(!constructor){h.requests[0].error=Error('read failed');h.requests[0].onerror()}await pending;assert.equal(failed.code,'CIVWEAVE_RELEASE_STORAGE_UNAVAILABLE');assert.equal(h.closes,1);assert.equal(h.timers.size,0)}
});
function workerHarness(mode){const c=clock(),handlers={},network=[],writes=[],opens=[];let claims=0;const db={close(){},objectStoreNames:{contains:()=>true},transaction(){const tx={objectStore(){return {get(key){const r={};queueMicrotask(()=>{r.result=mode==='signed'?(key==='guild'?{origin:'https://guild.test'}:key==='activeRelease'?{cacheName:'signed-cache',releaseId:'trusted'}:undefined):null;r.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.())});return r}}},abort(){tx.onabort?.()}};return tx}};const env={URL,Request,Response,Headers,TextEncoder,Uint8Array,Map,Set,Promise,AbortController,setTimeout:c.setTimeout,clearTimeout:c.clearTimeout,console:{warn(){}},indexedDB:{open(){if(mode==='constructor')throw Error('database constructor failed');const r={};opens.push(r);if(mode!=='pending')queueMicrotask(()=>{if(mode==='error'){r.error=Error('selection database unavailable');r.onerror?.()}else if(mode==='blocked')r.onblocked?.();else{r.result=db;r.onsuccess?.()}});return r}},fetch:async request=>{network.push(request);return new Response('ORIGIN',{headers:{'content-type':'text/html'}})},caches:{open:async name=>({put:async()=>writes.push(name),match:async request=>name==='signed-cache'?new Response('SIGNED',{headers:{'content-type':new URL(request.url).pathname.endsWith('.png')?'image/png':new URL(request.url).pathname.endsWith('.webp')?'image/webp':/\.m?js$/.test(new URL(request.url).pathname)?'application/javascript':new URL(request.url).pathname.endsWith('.css')?'text/css':'text/html'}}):null})},self:{location:{origin:'https://civweave.test',hostname:'civweave.test'},addEventListener(type,fn){(handlers[type]??=[]).push(fn)},clients:{matchAll:async()=>[],claim:async()=>{claims++}}}};vm.runInNewContext(source,env);let response;return {...c,network,writes,opens,get claims(){return claims},activate(){let task;handlers.activate[0]({waitUntil(p){task=p}});return task},request(){handlers.fetch[0]({request:{method:'GET',mode:'navigate',url:'https://civweave.test/app/working-campus-v440.html'},stopImmediatePropagation(){},waitUntil(p){p.catch(()=>{})},respondWith(p){response=p}});return response}}}
for(const mode of ['pending','blocked','error','constructor'])test('unreadable release selection ('+mode+') returns visible recovery and never bypasses unknown Guild authority',async()=>{const h=workerHarness(mode),pending=h.request();if(mode==='pending')await h.advance(1200);await flush();const response=await pending;assert.equal(response.status,503);assert.match(await response.text(),/navigation recovery|could not open|recovery/i);assert.equal(h.network.length,0);assert.equal(h.writes.length,0)});
test('a readable empty selection retains origin transport while a complete signed Guild remains exclusive',async()=>{for(const mode of ['origin','signed']){const h=workerHarness(mode),response=await h.request();assert.equal(response.status,200);assert.equal(await response.text(),mode==='signed'?'SIGNED':'ORIGIN');assert.equal(h.network.length,mode==='signed'?0:1)}});
test('unreadable storage can activate the fail-closed recovery worker without warming, purging or replacing authority',async()=>{
 for(const mode of ['pending','blocked','error','constructor']){const h=workerHarness(mode);let error;const activation=h.activate().catch(e=>error=e);if(mode==='pending')await h.advance(1200);await activation;assert.equal(error,undefined);assert.equal(h.claims,1);assert.equal(h.network.length,0);assert.equal(h.writes.length,0);const responsePromise=h.request();if(mode==='pending')await h.advance(1200);assert.equal((await responsePromise).status,503);assert.equal(h.network.length,0)}
});

function releaseBoundaryHarness({active=true,missing=false}={}){
 const state={activeRelease:active?{cacheName:'trusted-cache',releaseId:'previous-signed-release',guildOrigin:'https://guild.test'}:null},deleted=[],notices=[];let originRequests=0;
 const block=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
 const env={Map,Response,Headers,Request,URL,REVISION:'fixture-first-guild-content',WARM_PATHS:['/index.html','/app/commons-between-entry-v1.mjs'],
  dbGet:async key=>state[key],dbDelete:async key=>{deleted.push(key);delete state[key]},notifyClients:async message=>notices.push(message),
  cacheKey:path=>path,valid:response=>Boolean(response?.ok),head:response=>new Response(null,{status:response.status,headers:response.headers}),
  caches:{open:async()=>({match:async path=>missing&&path==='/app/commons-between-entry-v1.mjs'?null:new Response('SIGNED')})},
  guildConfig:async()=>({origin:'https://guild.test'}),self:{},
  network:async()=>{originRequests++;return new Response('ORIGIN')},freshCached:async()=>null,legacyFallback:async()=>null
 };
 vm.runInNewContext(block('const guildCompatibility=new Map();','async function remoteTrustBundle(guild){')+block('async function activeGuildResponse(pathname,method,active){','async function network(request,pathname){')+block('async function responseFor(request,pathname){','async function warmOne(cache,pathname){'),env);
 return {env,state,deleted,notices,get originRequests(){return originRequests},request:path=>env.responseFor({method:'GET',mode:'navigate'},path)};
}
test('an installed signed release missing a new capability stays selected and fails visibly without origin mixing',async()=>{
 const h=releaseBoundaryHarness({missing:true});
 for(const path of ['/app/commons-between.html','/app/commons-between-entry-v1.mjs']){
  const response=await h.request(path);assert.equal(response.status,503);
  assert.equal(response.headers.get('x-civweave-recovery'),'guild-release-incompatible');
  assert.match(await response.text(),/complete.*signed.*package|signed.*release.*incomplete/i);
 }
 assert.equal(h.originRequests,0);assert.deepEqual(h.deleted,[]);
 assert.equal(h.state.activeRelease.releaseId,'previous-signed-release');
 assert.equal(h.notices.length,1,'An incompatible generation announces once, not on every asset request');
 assert.equal(h.notices[0].type,'CIVWEAVE_GUILD_RELEASE_INCOMPATIBLE');
});
test('first selection without any installed signed package still uses the existing origin runtime',async()=>{
 const h=releaseBoundaryHarness({active:false,missing:true}),response=await h.request('/app/commons-between.html');
 assert.equal(response.status,200);assert.equal(await response.text(),'ORIGIN');assert.equal(h.originRequests,1);assert.deepEqual(h.deleted,[]);
});
test('a complete current signed package remains the exclusive runtime',async()=>{
 const h=releaseBoundaryHarness(),response=await h.request('/app/commons-between.html');
 assert.equal(response.status,200);assert.equal(await response.text(),'SIGNED');assert.equal(h.originRequests,0);assert.deepEqual(h.deleted,[]);
});
test('an incomplete installed cache can retry the same complete signed package without declaring it current',async()=>{
 const manifest={releaseId:'same-signed-release'},calls=[];
 const active={releaseId:manifest.releaseId,guildOrigin:'https://guild.test',cacheName:'trusted-cache'};
 const start=source.indexOf('async function checkGuildRelease({force=false}={}){'),end=source.indexOf('async function notifyClients(message){',start);
 const env={Date,Number,Request,Error,GUILD_CHECK_INTERVAL_MS:600000,NETWORK_TIMEOUT_MS:3200,
  guildConfig:async()=>({origin:'https://guild.test'}),dbGet:async key=>key==='activeRelease'?active:null,dbPut:async()=>{},
  remoteTrustBundle:async()=>({}),boundedFetch:async()=>({ok:true,status:200,json:async()=>manifest}),verifyManifest:async()=>{},
  activeGuildRelease:async()=>({...active,compatible:false}),
  installGuildRelease:async()=>{calls.push('install');return {releaseId:manifest.releaseId,cacheName:active.cacheName}},notifyClients:async()=>{}
 };
 vm.runInNewContext(source.slice(start,end),env);
 const result=await env.checkGuildRelease({force:true});assert.equal(result.reason,'installed');assert.deepEqual(calls,['install']);
});
