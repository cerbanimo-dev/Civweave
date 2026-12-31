const cacheName='cerbanimo-tarot-15-1'
const root=new URL('./',self.location.href)
const files=['./','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(name=>new URL(name,root).href)
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())
))
self.addEventListener('activate',event=>event.waitUntil(
  caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith('cerbanimo-tarot-')&&n!==cacheName).map(n=>caches.delete(n)))).then(()=>self.clients.claim())
))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(event.request.method!=='GET'||url.origin!==root.origin||url.pathname.startsWith(root.pathname+'api/'))return
  const asset=url.origin+url.pathname
  if(!files.includes(asset))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    if(asset!==root.href)return (await cache.match(asset))||fetch(event.request)
    try{
      const res=await fetch(event.request)
      if(res.ok&&!res.redirected)await cache.put(root.href,res.clone())
      return res
    }catch{return (await cache.match(root.href))||Response.error()}
  })())
})
