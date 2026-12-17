// Keep the public player shell and verified media of its saved plan available offline.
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
// Native webOS video playback requires HTTP URLs, not blob URLs on some
// firmware. Serve narrow, valid HTTP ranges from the saved plan only.
// If the media engine bypasses the worker, the original authorized HTTP
// endpoint remains usable; a missing local file never grants server access.
async function cachedVideo(req,u){
 const online=()=>fetch(req)
 try{
  const cache=await caches.open('mundo-media-v1')
  const manifest=await cache.match('/tv/local-plan')
  if(!manifest)return online()
  const plan=await manifest.json(),origin=self.location.origin
  const item=plan.media?.find(m=>m.type==='video'&&new URL(m.url,origin).origin===origin&&new URL(m.url,origin).pathname===u.pathname)
  if(!plan.binding||!item)return online()
  const r=await cache.match(new URL(item.url,origin).href)
  if(!r||!r.headers.get('Content-Type')?.startsWith('video/'))return online()
  const blob=await r.blob(),length=blob.size,expected=Number(r.headers.get('X-Mundo-Bytes'))
  if(!length||(expected&&length!==expected))return online()
  const headers={'Content-Type':r.headers.get('Content-Type'),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','Content-Length':String(length)}
  const range=req.headers.get('Range')
  if(!range)return new Response(blob,{headers})
  const m=/^bytes=(\d*)-(\d*)$/.exec(range)
  const unsatisfied=()=>new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length,'Accept-Ranges':'bytes'}})
  if(!m||(!m[1]&&!m[2]))return unsatisfied()
  let start,end
  if(m[1]){start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),length-1):length-1}
  else {start=Math.max(0,length-Number(m[2]));end=length-1}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=length||start>end)return unsatisfied()
  headers['Content-Range']='bytes '+start+'-'+end+'/'+length
  headers['Content-Length']=String(end-start+1)
  return new Response(blob.slice(start,end+1),{status:206,headers})
 }catch{return online()}
}
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url)
 if(req.method==='GET'&&req.mode!=='navigate'&&u.origin===self.location.origin&&/^\/media\/u[a-z0-9]{6,36}$/.test(u.pathname)&&u.searchParams.get('mc-local')==='1'){
  event.respondWith(cachedVideo(req,u));return
 }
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
