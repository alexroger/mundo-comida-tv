// Each player keeps one complete published plan. A failed transfer never promotes a partial plan.
const localStore='mundo-media-v1',manifestPath='/tv/local-plan'
function mediaKey(item){return new URL(item.url,location.origin).href}
function disposeUrls(urls){for(const url of urls.values())URL.revokeObjectURL(url)}
function assertActive(signal){if(signal.aborted)throw new Error('Cancelado')}
async function prepareMedia(store,plan,signal,download,progress){
 const urls=new Map()
 try{
  for(const item of plan.media){
   assertActive(signal)
   const key=mediaKey(item)
   let r=await store.match(key)
   if(!r&&download){
    const timer=setTimeout(()=>download.abort(),300000)
    try{
     r=await fetch(key,{signal,cache:'no-store'})
     if(r.status!==200||!r.headers.get('Content-Type')?.startsWith(item.type+'/'))throw Error('Archivo no disponible')
     // Read the complete response before committing it, even on a connection that ends early.
     const blob=await r.blob()
     const expected=Number(r.headers.get('Content-Length'))
     if(!blob.size||(expected&&!r.headers.has('Content-Encoding')&&expected!==blob.size))throw Error('Archivo incompleto')
     assertActive(signal)
     await store.put(key,new Response(blob,{headers:{'Content-Type':blob.type}}))
     r=await store.match(key)
    }finally{clearTimeout(timer)}
   }
   if(!r)throw Error('Falta el archivo local')
   const blob=await r.blob()
   assertActive(signal)
   if(!blob.size)throw Error('Archivo vacío')
   urls.set(item.id,URL.createObjectURL(blob))
   progress?.(urls.size)
  }
  return urls
 }catch(e){disposeUrls(urls);throw e}
}
async function prune(store,keep){
 const keys=new Set(keep.map(mediaKey))
 for(const request of await store.keys()){
  if(new URL(request.url).pathname!==manifestPath&&!keys.has(request.url))await store.delete(request)
 }
}
async function readPlan(store){
 const r=await store.match(manifestPath)
 return r?await r.json():null
}
async function stagePlan(store,plan,controller,progress){
 let previous=await readPlan(store)
 if(previous&&previous.binding!==plan.binding){
  await store.delete(manifestPath);await prune(store,[]);previous=null
 }
 const {signal}=controller
 await prune(store,[...(previous?.media||[]),...plan.media])
 const urls=await prepareMedia(store,plan,signal,controller,progress)
 try{
  assertActive(signal)
  await store.put(manifestPath,new Response(JSON.stringify(plan),{headers:{'Content-Type':'application/json'}}))
 }catch(e){disposeUrls(urls);throw e}
 return urls
}
