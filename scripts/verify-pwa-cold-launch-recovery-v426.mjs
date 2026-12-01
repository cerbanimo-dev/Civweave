import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const version=(await read('VERSION')).trim();
const [entryHtml, entryJs, recoveryHtml, worker, recoveryWorker] = await Promise.all([
  read('public/app/installed-entry-v146.html'), read('public/app/installed-entry-v146.js'), read('public/app/recovery-v426.html'), read('public/service-worker-v203.js'), read('public/service-worker-boot-recovery-v426.js')
]);
assert.match(entryHtml, /id="boot-recovery"[^>]*hidden/);
assert.match(entryHtml, /setTimeout\(\(\)=>showRecovery\([^)]*\),4500\)/);
assert.match(entryHtml, /civweave\.boot-recovery\.attempt\.v426/);
assert.match(entryHtml, /\/app\/recovery-v426\.html/);
const bootstrapTag=entryHtml.match(/<script\b[^>]*src="(\/app\/installed-entry-v146\.js\?[^\"]+)"[^>]*>/)?.[0];
const bootstrapUrl=bootstrapTag?.match(/src="([^\"]+)"/)?.[1];
assert.ok(bootstrapUrl&&/\bdefer\b/.test(bootstrapTag),'The recovery controls must parse before a deferred, revisioned bootstrap.');
assert.ok(new URL(bootstrapUrl,'https://civweave.invalid').searchParams.get('v')?.startsWith(`${version}-boot-recovery-`),'Compatibility bootstrap must carry the current release and a recovery cache identity.');
assert.ok(entryHtml.indexOf('<body>') < entryHtml.indexOf('installed-entry-v146.js'), 'recovery UI must parse before external bootstrap');
assert.doesNotMatch(entryHtml, /cw-reward-ledger-v2\.js|cw-reward-receivers-v2\.js|cerbanimo-commerce-distribution-v1\.js/);
assert.match(entryJs, /RELEASE_TIMEOUT_MS=1500/);
assert.match(entryJs, /WORKER_STEP_TIMEOUT_MS=1800/);
assert.match(entryJs, /ROUTE_TIMEOUT_MS=2200/);
assert.match(entryJs, /bounded\(navigator\.serviceWorker\.register/);
assert.match(entryJs, /recoveryUi\(\)\?\.showRecovery/);
assert.match(entryJs, /safeRecoveryRequested/);
assert.match(entryJs, /ui\?\.markRouted\?\.\(\)/);
assert.match(recoveryHtml, /Civweave can recover without reinstalling/);
assert.match(recoveryHtml, /Open Working Campus safely/);
assert.match(recoveryHtml, /REPAIR_DEVICE_PACKAGE/);
assert.match(recoveryHtml, /Reset startup state only/);
assert.doesNotMatch(recoveryHtml, /localStorage\.clear|indexedDB\.deleteDatabase|caches\.delete/);
assert.match(worker, /service-worker-local-ai-coherence-v307\.js/);
const recoveryImport=worker.match(/service-worker-boot-recovery-v426\.js\?v=([^'"]+)/)?.[1];
const recoveryRevision=recoveryWorker.match(/const REVISION='([^']+)'/)?.[1];
assert.ok(recoveryImport?.startsWith('boot-recovery-')&&recoveryRevision?.endsWith(recoveryImport.slice('boot-recovery-'.length)),'The worker must request the current recovery lifecycle revision.');
assert.ok(worker.indexOf('service-worker-boot-recovery-v426.js') > worker.indexOf('service-worker-navigation-safety-v224.js'), 'boot recovery must wrap final stable entry path');
assert.match(recoveryWorker, /LAUNCH_BUDGET_MS=2200/);
assert.match(recoveryWorker, /RECOVERY_CACHE='cwrecovery-v426'/);
assert.match(recoveryWorker, /stableAppEntry=async function bootRecoveryStableAppEntry/);
assert.match(recoveryWorker, /cachedRecoveryResponse/);
assert.match(recoveryWorker, /syntheticRecovery/);
assert.doesNotMatch(recoveryWorker, /caches\.delete|indexedDB\.deleteDatabase/);
const recoveryEvents=new Map();
let recoveryFetches=0;
const recoveryContext={
  URL,Request,Response,Headers,setTimeout,clearTimeout,
  stableAppEntry:async()=>{throw new Error('Bootstrap unavailable');},
  networkFirst:async()=>new Response('ordinary response'),
  caches:{open:async()=>{throw new Error('Storage unavailable');}},
  fetch:async()=>{recoveryFetches++;throw new Error('Offline');},
  self:{location:new URL('https://civweave.invalid/service-worker.js'),addEventListener:(type,fn)=>recoveryEvents.set(type,fn)},
};
vm.runInNewContext(recoveryWorker,recoveryContext,{filename:'service-worker-boot-recovery-v426.js'});
const recovered=await recoveryContext.stableAppEntry(new Request('https://civweave.invalid/app/installed-entry-v146.html'));
assert.equal(recovered.status,200,'Failed startup without cache or network must still render recovery.');
assert.match(recovered.headers.get('content-type'),/text\/html/);
assert.match(await recovered.text(),/Open Working Campus safely/);
let installation;
recoveryEvents.get('install')({waitUntil:promise=>{installation=promise;}});
await installation;
assert.equal(recoveryFetches,0,'Recovery installation must not block on network warming.');
// The manifest now starts through the bounded launcher. Preserve the old-entry
// recovery guarantees above while testing the route new installations use.
const launch=spawnSync(process.execPath,['--test',new URL('./test-pwa-start-bounded-launch-v1.mjs',import.meta.url).pathname],{stdio:'inherit'});
assert.equal(launch.status,0,'The active manifest launcher must recover from stalled worker startup and preserve direct navigation.');
console.log('PWA active-launch and compatibility cold-launch recovery verified.');
