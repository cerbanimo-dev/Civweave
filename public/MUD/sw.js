const prefix='mirror-blade-shell-',name=prefix+'4';
const files=['/MUD/','/MUD/manifest.webmanifest','/MUD/icon.svg','/MUD/icon-192.png','/MUD/icon-512.png',
 '/app/settings-gateway-v317.js','/app/settings-direct-entry-v339.js','/MUD/page.mjs','/MUD/sky.mjs','/MUD/style.css','/app/host-node-session-v1.js','/app/shared/civweave-model-runtime.js',
 '/app/local-chat-runtime-v295.js?v=1.0.134-cancellable-structured-generation',
 '/creator-suite/story-production-tools-v1.mjs','/creator-suite/shared/native-server-control-v1.mjs',
 '/creator-suite/shared/code-inference-route-v1.mjs','/creator-suite/shared/creator-inference-loaders-v1.mjs',
 ...['actor','engine','sync','world'].map(f=>'/app/shared/mud/'+f+'.mjs')];
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting?.())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const path=['/MUD/','/MUD/index.html'].includes(u.pathname)?'/MUD/':u.pathname+u.search;
 if(files.includes(path))e.respondWith(caches.open(name).then(async cache=>await cache.match(path)||fetch(e.request)));
});
