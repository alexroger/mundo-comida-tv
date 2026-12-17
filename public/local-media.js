// Each player keeps one complete published plan. A failed transfer never promotes a partial plan.
const localStore='mundo-media-v1',manifestPath='/tv/local-plan'
function mediaKey(item){return new URL(item.url,location.origin).href}
function disposeUrls(urls){for(const url of urls.values())URL.revokeObjectURL(url)}
function assertActive(signal){if(signal.aborted)throw new Error('Cancelado')}
async function validVideo(blob,item,signal){
 if(!item.proof||!globalThis.crypto?.subtle||!blob.arrayBuffer)return true
 const size=2*1024*1024,parts=new Uint8Array(32*Math.ceil(blob.size/size))
 for(let i=0;i<blob.size;i+=size){
  assertActive(signal)
  const data=await blob.slice(i,i+size).arrayBuffer()
  parts.set(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),32*(i/size))
 }
 const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',parts))
 return Array.from(sum,x=>x.toString(16).padStart(2,'0')).join('')===item.proof
}
// The LG HTTP stack can reject a single long fetch. Keep video transfers
// bounded and resumable within the same attempt, validating every response.
async function binaryRequest(url,signal,range){
 const headers=range?{Range:range}:{}
 try{return await fetch(url,{signal,headers,cache:'no-store',credentials:'same-origin'})}
 catch(e){
  assertActive(signal)
  if(typeof XMLHttpRequest!=='function')throw e
  return await new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest()
   const abort=()=>xhr.abort()
   const finish=()=>signal.removeEventListener('abort',abort)
   xhr.open('GET',url,true);xhr.responseType='blob';xhr.timeout=45000
   if(range)xhr.setRequestHeader('Range',range)
   xhr.onload=()=>{
    finish()
    try{
     const h={}
     for(const name of ['Content-Type','Content-Range','Content-Length','Content-Encoding','X-Mundo-Sent-At']){
      const value=xhr.getResponseHeader(name);if(value)h[name]=value
     }
     resolve(new Response(xhr.response,{status:xhr.status,headers:h}))
    }catch(error){reject(error)}
   }
   xhr.onerror=xhr.ontimeout=xhr.onabort=()=>{finish();reject(Error('Transferencia HTTP interrumpida'))}
   signal.addEventListener('abort',abort,{once:true});xhr.send()
  })
 }
}
async function downloadFile(key,item,signal){
 if(item.type!=='video'){
  const r=await binaryRequest(key,signal)
  if(r.status!==200||!r.headers.get('Content-Type')?.startsWith(item.type+'/'))throw Error('Archivo no disponible (HTTP '+r.status+')')
  const blob=await r.blob(),size=Number(r.headers.get('Content-Length'))
  if(!blob.size||(size&&!r.headers.has('Content-Encoding')&&size!==blob.size))throw Error('Archivo incompleto')
  return {blob,headers:r.headers}
 }
 const chunk=2*1024*1024,max=200*1024*1024,parts=[]
 let total=0,start=0,headers
 do{
  assertActive(signal)
  const r=await binaryRequest(key,signal,'bytes='+start+'-'+(start+chunk-1))
  if(![200,206].includes(r.status)||!r.headers.get('Content-Type')?.startsWith('video/'))throw Error('Vídeo no disponible (HTTP '+r.status+')')
  const blob=await r.blob()
  if(r.status===200){
   // A proxy may ignore Range. Accept a complete 200 only at offset zero.
   const expected=Number(r.headers.get('Content-Length'))
   if(start||!blob.size||blob.size>max||(expected&&!r.headers.has('Content-Encoding')&&expected!==blob.size))throw Error('Respuesta de vídeo incompleta')
   return {blob,headers:r.headers}
  }
  const span=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('Content-Range')||'')
  if(!span)throw Error('Rango de vídeo inválido')
  const first=+span[1],end=+span[2],size=+span[3]
  if(first!==start||end<first||end>=size||end!==Math.min(start+chunk-1,size-1)||size>max||size<=0||blob.size!==end-first+1||(total&&size!==total))throw Error('Fragmento de vídeo incompleto')
  total=size;if(!headers)headers=r.headers
  parts.push(blob);start=end+1
 }while(start<total)
 return {blob:new Blob(parts,{type:headers.get('Content-Type')}),headers}
}
async function prepareMedia(store,plan,signal,download,progress){
 const urls=new Map()
 try{
  for(const item of plan.media){
   assertActive(signal)
   const key=mediaKey(item)
   let r=await store.match(key),blob
   if(r){
    try{
     blob=await r.blob()
     const bytes=Number(r.headers.get('X-Mundo-Bytes'))
     if(!blob.size||(bytes&&bytes!==blob.size)||!await validVideo(blob,item,signal))blob=null
    }catch(e){blob=null;if(!download)throw e}
   }
   assertActive(signal)
   if(!blob&&download){
    const timer=setTimeout(()=>download.abort(),300000)
    try{
     const received=await downloadFile(key,item,signal)
     blob=received.blob
     if(!await validVideo(blob,item,signal))throw Error('Vídeo dañado')
     assertActive(signal)
     const headers={'Content-Type':blob.type,'X-Mundo-Bytes':String(blob.size),
      'X-Mundo-Name':encodeURIComponent(Array.from(item.name||item.id,c=>c.length===1&&/[\uD800-\uDFFF]/.test(c)?'�':c).join('')),
      'X-Mundo-Sent-At':received.headers.get('X-Mundo-Sent-At')||String(Date.now())}
     try{await store.put(key,new Response(blob,{headers}))}
     catch(e){
      // A verified, complete file is playable even if webOS refuses a cache write.
      // Do not commit the manifest or erase the previous offline programme in this case.
      urls.persisted=false
     }
    }finally{clearTimeout(timer)}
   }
   if(!blob)throw Error('Falta el archivo local o está dañado')
   assertActive(signal)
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
 await prune(store,[...(previous?.media||[]),...plan.media]).catch(()=>{})
 const urls=await prepareMedia(store,plan,signal,controller,progress)
 try{
  assertActive(signal)
  if(urls.persisted!==false)try{await store.put(manifestPath,new Response(JSON.stringify(plan),{headers:{'Content-Type':'application/json'}}))}catch{urls.persisted=false}
 }catch(e){disposeUrls(urls);throw e}
 return urls
}

// Inspect the actual cache, including interrupted transfers and entries from older players.
async function inspectMedia(store,plan,command){
 const saved=await readPlan(store)
 const protectedKeys=new Set((saved?.media||[]).map(mediaKey))
 const assigned=new Set(plan.media.map(mediaKey))
 const known=new Map([...(saved?.media||[]),...plan.media].map(m=>[mediaKey(m),m]))
 const targets=new Map((command?.targets||[]).map(t=>[t.id,t]))
 const files=[]
 for(const req of await store.keys()){
  const u=new URL(req.url)
  if(u.origin!==location.origin||u.pathname===manifestPath)continue
  const id=/^\/media\/(u[a-z0-9]{6,36})$/.exec(u.pathname)?.[1]||(/^\/poster([0-5])\.svg$/.test(u.pathname)?'m'+u.pathname[7]:null)
  if(!id)continue
  const r=await store.match(req.url)
  if(!r)continue
  const inPlan=protectedKeys.has(req.url)
  const sentAt=Number(r.headers.get('X-Mundo-Sent-At'))||null
  const target=targets.get(id)
  if(target&&target.sentAt===sentAt&&!inPlan&&!assigned.has(req.url)){
   await store.delete(req)
   if(!await store.match(req.url))continue
  }
  let name=known.get(req.url)?.name
  if(!name)try{name=decodeURIComponent(r.headers.get('X-Mundo-Name')||'')}catch{}
  const bytes=Number(r.headers.get('X-Mundo-Bytes'))||(await r.blob()).size
  const type=r.headers.get('Content-Type')?.startsWith('video/')?'video':'image'
  files.push({id,name:name||u.pathname.split('/').pop(),type,sentAt,bytes,inPlan})
 }
 return files
}
