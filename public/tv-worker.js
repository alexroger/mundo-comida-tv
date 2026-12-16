// Only the public TV player can be served offline. Keep the last complete shell on error.
const shell='mundo-shell-v1'
async function validPage(response){
 if(!response.ok||response.headers.get('X-Mundo-Player')!=='1'||!response.headers.get('Content-Type')?.startsWith('text/html'))return false
 const version=response.headers.get('X-Mundo-Version')
 if(!version||!/^[a-f0-9]{12}$/.test(version))return false
 const text=await response.clone().text()
 return text.includes("const webBuild='"+version+"'")&&text.trimEnd().endsWith('</script></html>')
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(shell)
 const r=await fetch('/tv',{cache:'no-store',redirect:'error'})
 if(!await validPage(r))throw Error()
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
   const r=await fetch(req,{signal:controller.signal,cache:'no-store'})
   if(await validPage(r)){
    try{await (await caches.open(shell)).put('/tv',r.clone())}catch{}
    return r
   }
  }catch{}finally{clearTimeout(timer)}
  return (await (await caches.open(shell)).match('/tv'))||Response.error()
 })())
})
