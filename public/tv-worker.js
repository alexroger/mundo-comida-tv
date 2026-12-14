// Only the public player shell is available offline. Never serve the admin panel or API from cache.
const shell='mundo-shell-v1'
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(shell)
 const r=await fetch('/tv',{cache:'no-store'})
 if(!r.ok||!r.headers.get('Content-Type')?.startsWith('text/html')||!r.headers.get('X-Mundo-Player'))throw Error()
 await cache.put('/tv',r)
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url)
 if(req.mode!=='navigate'||u.origin!==self.location.origin||u.pathname!=='/tv')return
 event.respondWith((async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5500)
  try{
   const r=await fetch(req,{signal:controller.signal})
   if(r.ok&&r.headers.has('X-Mundo-Player')){
    const copy=r.clone()
    try{await (await caches.open(shell)).put('/tv',copy)}catch{}
   }
   if(r.status<500)return r
  }catch{}finally{clearTimeout(timer)}
  return (await (await caches.open(shell)).match('/tv'))||Response.error()
 })())
})
