// Device reports describe only the media cache of this player. Commands never contain paths.
function check(ok,message='Inventario no válido',status=400){
 if(!ok)throw Object.assign(Error(message),{status})
}
function mediaIds(program){return new Set(program.zones.flatMap(zone=>zone.items.map(m=>m.id)))}
function classify(db,id,now,files){
 const t=db.tvs.find(t=>t.id===id)
 const normal=mediaIds(t)
 const scheduled=new Set(db.events.filter(e=>e.ids.includes(id)&&e.end>now).flatMap(e=>[...mediaIds(e)]))
 const lastItems=new Set(t.zones.map(z=>new Set(z.items.map(m=>m.id))).filter(ids=>ids.size===1).map(ids=>[...ids][0]))
 return files.map(f=>{
  const usage=scheduled.has(f.id)?'scheduled':normal.has(f.id)?'normal':f.inPlan?'backup':'unused'
  return usage==='normal'&&lastItems.has(f.id)?{...f,usage,empties:t.layout==='1'?'screen':'zone'}:{...f,usage}
 })
}
export function receiveInventory(sqlite,db,id,report,now){
 const previous=sqlite.inventory(id)
 check(Array.isArray(report.files)&&report.files.length<=5000&&typeof report.available==='boolean')
 const known=new Map(db.media.map(m=>[m.id,m])),ids=new Set()
 const files=report.files.map(f=>{
  check(f&&typeof f.id==='string'&&/^(u[a-z0-9]{6,36}|m[0-5])$/.test(f.id)&&!ids.has(f.id))
  ids.add(f.id)
  check(Number.isSafeInteger(f.bytes)&&f.bytes>=0&&f.bytes<=210000000)
  check(f.sentAt===null||Number.isSafeInteger(f.sentAt)&&f.sentAt>0&&f.sentAt<8640000000000000)
  check(typeof f.name==='string'&&f.name.length<=120&&['image','video'].includes(f.type)&&typeof f.inPlan==='boolean')
  const m=known.get(f.id)
  return {id:f.id,name:m?.name||f.name||f.id,type:m?.type||f.type,bytes:f.bytes,sentAt:f.sentAt,inPlan:f.inPlan}
 })
 let {pending,result}=previous
 if(pending&&report.available&&pending.token===report.ack){
  const remaining=pending.targets.filter(x=>ids.has(x.id)).length
  result={at:now,removed:pending.targets.length-remaining,remaining}
  pending=null
 }
 sqlite.report(id,{checked:now,files:report.available?files:previous.files,available:report.available,lastRead:report.available?now:previous.lastRead,pending,result})
}
export function storageView(sqlite,db,id,now,devices,health){
 check(db.tvs.some(t=>t.id===id)&&devices[id],'Vincula la pantalla antes de consultar el almacenamiento.',404)
 const view=sqlite.inventory(id)
 const last=health[id]?.last||0
 return {...view,last,online:now-last<35000,files:classify(db,id,now,view.files)}
}
export function requestRemoval(sqlite,id,view,request,token){
 check(view.available&&!view.pending,'Espera la confirmación de la TV.',409)
 check(Array.isArray(request.targets)&&request.targets.length>0&&request.targets.length<=view.files.length)
 const byId=new Map(view.files.map(f=>[f.id,f]))
 const targets=request.targets.map(x=>{
  const file=byId.get(x?.id)
  check(file&&file.usage==='unused'&&file.sentAt===x.sentAt,'El archivo ha cambiado o está en uso. Actualiza el inventario.',409)
  return {id:file.id,sentAt:file.sentAt}
 })
 check(new Set(targets.map(t=>t.id)).size===targets.length)
 const data=sqlite.inventory(id)
 sqlite.report(id,{...data,pending:{token,targets},result:null})
}
export function executable(view){
 if(!view.pending)return null
 const unused=new Set(view.files.filter(f=>f.usage==='unused').map(f=>f.id))
 return {token:view.pending.token,targets:view.pending.targets.filter(t=>unused.has(t.id))}
}
