import {receiveInventory,storageView,requestRemoval,executable} from './inventory.mjs'
import {weather} from './weather.mjs'
import {storage} from './storage.mjs'
import fs from 'node:fs'
import {scryptSync,randomBytes,randomInt,createHash,timingSafeEqual} from 'node:crypto'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Readable,Transform} from 'node:stream'
import {pipeline} from 'node:stream/promises'
const root=dirname(fileURLToPath(import.meta.url)),pub=join(root,'public')
const read=name=>fs.readFileSync(join(pub,name),'utf8')
const main=read('index.html').replace('const SERVER=false','const SERVER=true')
const css=[...main.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n')
const template=read('tv.html').replace('/*WEB_UPDATE*/',()=>read('player-update.js')).replace('/*LOCAL_MEDIA*/',()=>read('local-media.js')).replace('/*STYLE*/',()=>css).replace('/*PLAYER*/',()=>main.split('// PLAYER START')[1].split('// PLAYER END')[0])
const {seed,changeFleet}=Function('const SERVER=true;'+main.slice(main.indexOf('function initial()'),main.indexOf('const uid='))+';return {seed:initial(),changeFleet}')()
const token=()=>randomBytes(32).toString('hex')
const digest=s=>createHash('sha256').update(s).digest('hex')
const webBuild=digest(template+'\n'+read('tv-worker.js')).slice(0,12)
const player=template.replaceAll('__MCTV_BUILD__',webBuild)
function runtimeInfo(value,agent){
 if(!value||typeof value.build!=='string'||!/^[a-f0-9]{12}$/.test(value.build)||typeof value.page!=='string'||!/^[a-z0-9-]{6,45}$/.test(value.page))return null
 const native=agent.match(/MundoTV\/([0-9.]{1,10}) (FireTV|AndroidTV) Auto\/(on|off) Start\/(boot|manual)/)
 const platform=native?(native[2]==='FireTV'?'Fire TV':'Android TV'):/Tizen/i.test(agent)?'Samsung Tizen':/web[o0]s/i.test(agent)?'LG webOS':/AFT|FireTV/i.test(agent)?'Fire TV':/Android/i.test(agent)?'Android':'Web'
 return {build:value.build,page:value.page,status:['waiting','downloading','retry'].includes(value.status)?value.status:'',
  platform,apk:native?.[1],automatic:native?native[3]==='on':null,boot:native?.[4]==='boot'}
}
const allowed=['image/jpeg','image/webp','image/png','video/mp4']
function need(v,msg='Datos no válidos',status=400){if(!v)throw Object.assign(Error(msg),{status})}
const key=id=>typeof id==='string'&&/^u[a-z0-9]{6,36}$/.test(id)
const text=(s,n)=>typeof s==='string'&&s.length<=n
function attachment(name,mime){
 const ext={'image/svg+xml':'svg','image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'}[mime]
 let file=name.toWellFormed().replace(/[\x00-\x1f\x7f/\\:"*?<>|\u202a-\u202e\u2066-\u2069]/g,'_').trim().replace(/^\.+/,'')||'archivo'
 if(!file.toLowerCase().endsWith('.'+ext)&&!(ext==='jpg'&&/\.jpeg$/i.test(file)))file+='.'+ext
 const ascii=file.normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\x20-\x7e]|%/g,'_')
 const utf=encodeURIComponent(file).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))
 return 'attachment; filename="'+ascii+'"; filename*=UTF-8\'\''+utf
}
// SHA-256 of consecutive 2 MiB SHA-256 digests. Bound memory on both server and TV.
async function videoProof(file){
 const f=await fs.promises.open(file,'r'),buf=Buffer.allocUnsafe(2*1024*1024),hash=createHash('sha256')
 try{
  let used=0
  for(;;){
   const {bytesRead}=await f.read(buf,used,buf.length-used,null)
   used+=bytesRead
   if(used===buf.length||(!bytesRead&&used)){
    hash.update(createHash('sha256').update(buf.subarray(0,used)).digest());used=0
   }
   if(!bytesRead)return hash.digest('hex')
  }
 }finally{await f.close()}
}
function currentProgram(db,t,now){
 const active=[...db.events].reverse().find(e=>e.ids.includes(t.id)&&e.start<=now&&now<e.end)||t
 const used=new Set(active.zones.flatMap(z=>z.items.map(m=>m.id)))
 const media=db.media.filter(m=>used.has(m.id))
 const plan={widgets:t.widgets,layout:active.layout,axis:active.axis,zones:active.zones,rotation:t.rotation,media}
 return {...plan,planId:digest(JSON.stringify(plan)).slice(0,24)}
}
function validate(d,dir){
 need(Array.isArray(d?.tvs)&&Array.isArray(d.places)&&d.places.every(n=>text(n,60)&&n.trim())&&Array.isArray(d.media)&&Array.isArray(d.events))
 const ids=new Set()
 for(const m of d.media){
  need(text(m.name,120)&&!ids.has(m.id)&&['image','video'].includes(m.type))
  if(key(m.id)){
   need(m.url==='/media/'+m.id&&fs.existsSync(join(dir,m.id))&&fs.readFileSync(join(dir,m.id+'.type'),'utf8').startsWith(m.type+'/'))
  }else need(seed.media.some(x=>x.id===m.id&&x.url===m.url&&x.type===m.type))
  ids.add(m.id)
 }
 const screens=new Set(),names=new Set()
 for(const t of d.tvs){
  need(text(t.id,37)&&/^s[a-z0-9]+$/.test(t.id)&&!screens.has(t.id)&&Number.isInteger(t.place)&&t.place>=0&&t.place<d.places.length&&text(t.name,30)&&t.name.trim()&&text(t.model,95)&&[0,90,-90].includes(t.rotation))
  const key=t.place+'|'+t.name.trim().toLowerCase()
  need(!names.has(key),'Ya hay una TV con ese nombre en este local.')
  screens.add(t.id);names.add(key)
 }
 for(const {widgets:w} of d.tvs)if(w){
  need([w.clock,w.temperature].every(v=>['','tl','tr','bl','br'].includes(v))&&Number.isInteger(w.opacity)&&w.opacity>=15&&w.opacity<=90)
  for(const name of ['clock','temperature']){
   const style=w[name+'Style'],size=w[name+'Size']
   need(style===undefined||['classic','pill','card','round'].includes(style))
   need(size===undefined||[75,100,130,160].includes(size))
  }
 }
 for(const e of d.events)need(/^e[a-z0-9]+$/.test(e.id)&&Array.isArray(e.ids)&&e.ids.every(id=>d.tvs.some(t=>t.id===id))&&Number.isFinite(e.start)&&Number.isFinite(e.end)&&e.start<e.end)
 for(const p of [...d.tvs,...d.events]){
  need(['1','11','12','21','111'].includes(p.layout)&&['x','y'].includes(p.axis)&&p.zones.length===p.layout.length&&text(p.title??'',80))
  for(const z of p.zones)need(typeof z.loop==='boolean'&&Array.isArray(z.items)&&z.items.every(it=>ids.has(it.id)&&Number.isInteger(it.seconds)&&it.seconds>0&&it.seconds<=86400))
 }
}
export function application({dir,password,secure=false}){
 need(password?.length>=12,'Configura MC_PASSWORD con un mínimo de 12 caracteres.')
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const sessions=new Map(),pins=new Map(),attempts=new Map()
 const mirrors=new Map(),inspections=new Map()
 let viewingUntil=0
 const defaults=()=>({volume:35,muted:true,paused:false,restart:0,version:0})
 const sqlite=storage(dir,seed),health=sqlite.health
 const initSalt='mundo-comida-tv/init/v1'
 const stretch=(value,salt)=>scryptSync(value,salt,64).toString('hex')
 const initialHash=stretch(password,initSalt)
 function setPass(value){
  const salt=token()
  sqlite.setPassword(initialHash,salt,stretch(value,salt))
 }
 if(sqlite.account()?.inicio!==initialHash)setPass(password)
 function matches(value){
  if(!text(value,256))return false
  const row=sqlite.account()
  return timingSafeEqual(Buffer.from(stretch(value,row.sal)),Buffer.from(row.hash))
 }
 function clearScreen(id){
  delete health[id];delete sqlite.controls[id];mirrors.delete(id);inspections.delete(id)
 }
 let state=sqlite.state
 function save(s){sqlite.persist(s,s.rev===state.rev?'Vinculación':'Edición');state=s}
 const cookie=(k,v,age)=>k+'='+v+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(secure?'; Secure':'')
 const proofs=new Map()
 async function verifiedItem(m){
  if(m.type!=='video')return m
  const file=join(dir,m.id),info=await fs.promises.stat(file)
  const stamp=info.ino+'-'+info.mtimeMs+'-'+info.size
  if(proofs.get(m.id)?.stamp!==stamp){
   const pending=videoProof(file).catch(e=>{proofs.delete(m.id);throw e})
   proofs.set(m.id,{stamp,pending})
  }
  return {...m,proof:await proofs.get(m.id).pending}
 }
 function serveFile(req,file,mime){
  const n=fs.statSync(file).size,r=req.headers.get('range')
  const h={'X-Mundo-Sent-At':String(Date.now()),'Content-Type':mime,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=86400'}
  let start=0,end=n-1
  if(r){
   const a=/^bytes=(\d*)-(\d*)$/.exec(r)
   if(!a)return new Response(null,{status:416})
   if(a[1]){start=+a[1];if(a[2])end=Math.min(end,+a[2])}else start=Math.max(0,n-Number(a[2]))
   if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}})
   h['Content-Range']='bytes '+start+'-'+end+'/'+n
  }
  h['Content-Length']=String(end-start+1)
  return new Response(req.method==='HEAD'?null:Readable.toWeb(fs.createReadStream(file,{start,end})),{status:r?206:200,headers:h})
 }
 async function handle(req,ip){
  const u=new URL(req.url),p=u.pathname,post=req.method==='POST',now=Date.now(),db=state.db
  const html=s=>new Response(s,{headers:{'Content-Type':'text/html; charset=utf-8'}})
  const json=(x,c)=>Response.json(x,{headers:c?{'Set-Cookie':c}:{}})
  const cookies=Object.fromEntries((req.headers.get('cookie')||'').split(/;\s*/).map(s=>s.split('=')))
  for(const [k,v] of sessions)if(v<now)sessions.delete(k)
  const admin=sessions.get(cookies.mc)>now,device=digest(cookies.player||'')
  const id=Object.keys(state.devices).find(i=>state.devices[i]===device)
  if(!['GET','HEAD'].includes(req.method))need(req.headers.get('x-mundo')==='1','Solicitud rechazada',403)
  const body=async()=>{need(Number(req.headers.get('content-length'))<=2e6,'Datos demasiado grandes',413);let b='';for await(const chunk of req.body){b+=Buffer.from(chunk).toString('latin1');need(b.length<=2e6)}return JSON.parse(Buffer.from(b,'latin1').toString('utf8'))}
  function limit(max){
   const k=p+ip,a=attempts.get(k)||{until:0,n:0}
   if(a.until<now){a.until=now+60000;a.n=0}
   attempts.set(k,a);need(++a.n<=max,'Espera un minuto',429)
  }
  if(p==='/api/weather'){need(admin||id,'Acceso denegado',403);return json(await weather())}
  if(p==='/health')return json({ok:true})
  if(p==='/')return html(admin?main:read('login.html'))
  if(p==='/password.js')return new Response(read('password.js'),{headers:{'Content-Type':'text/javascript; charset=utf-8'}})
  if(p==='/tv-worker.js')return new Response(read('tv-worker.js'),{headers:{'Content-Type':'text/javascript; charset=utf-8'}})
  if(p==='/tv'){const r=html(player);r.headers.set('X-Mundo-Player','1');r.headers.set('X-Mundo-Version',webBuild);return r}
  if(p==='/mundo-comida.png'||/^\/poster[0-5]\.svg$/.test(p))return serveFile(req,join(pub,p.slice(1)),p.endsWith('png')?'image/png':'image/svg+xml')
  if(p==='/api/login'&&post){
   limit(8);const b=await body()
   need(matches(b.password)&&b.user==='oficina.central','Usuario o contraseña incorrectos',401)
   const k=token();sessions.set(k,now+43200000);return json({},cookie('mc',k,43200))
  }
  const binding=()=>digest('local:'+device).slice(0,20)
  const viewFor=screen=>storageView(sqlite,state.db,screen,Date.now(),state.devices,health)
  if(p==='/api/device-storage'&&post){
   const b=await body()
   need(id&&state.devices[id]===device&&b.binding===binding(),'Reproductor no vinculado',403)
   receiveInventory(sqlite,state.db,id,b,Date.now())
   inspections.delete(id)
   return json({ok:true})
  }
  if(p==='/api/poll'&&post){
   const b=await body()
   if(!id){
    for(const [pin,v] of pins)if(v.until<now)pins.delete(pin)
    for(const [pin,v] of pins)if(v.device===device)return json({pin})
    limit(30)
    let pin;do{pin=String(randomInt(100000,1000000))}while(pins.has(pin))
    const k=token();pins.set(pin,{device:digest(k),until:now+600000})
    return json({pin},cookie('player',k,31536000))
   }
   if(state.devices[id]!==device)return json({expired:true})
   sqlite.ping(id,now,String(b.error||'').slice(0,120))
   const runtime=runtimeInfo(b.runtime,req.headers.get('user-agent')||'')
   health[id].runtime=runtime
   const reload=sqlite.controls[id]?.reloadPage
   const release=runtime?{build:webBuild,reload:reload===runtime.page?reload:undefined}:undefined
   const storage=b.storageV===1?{inspect:inspections.has(id),cleanup:sqlite.hasPending(id)?executable(viewFor(id)):null}:undefined
   const watch=viewingUntil>now
   const frame=watch&&text(b.frame,170000)&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(b.frame)?b.frame:null
   mirrors.set(id,{frame,at:now,program:/^[a-f0-9]{24}$/.test(b.program||'')?b.program:null,localState:text(b.localState,100)?b.localState:"",applied:Number(b.applied)||0,audioBlocked:b.audioBlocked===true})
   const t=db.tvs.find(t=>t.id===id)
   const plan=currentProgram(db,t,now),media=plan.media.slice()
   if(b.verifyV===1)for(let i=0;i<media.length;i++)media[i]=await verifiedItem(media[i])
   if(state.devices[id]!==device)return json({expired:true})
   return json({watch,storage,release,binding:binding(),control:sqlite.controls[id]||defaults(),...plan,media})
  }
  if(p.startsWith('/media/')){
   const name=p.slice(7)
   need(key(name)&&db.media.some(m=>m.id===name),'Archivo no encontrado',404)
   need(admin||(id&&[db.tvs.find(t=>t.id===id),...db.events.filter(e=>e.ids.includes(id))].some(t=>t.zones.some(z=>z.items.some(it=>it.id===name)))),'Acceso denegado',403)
   return serveFile(req,join(dir,name),fs.readFileSync(join(dir,name+'.type'),'utf8'))
  }
  need(admin,'Inicia sesión',401)
  if(p.startsWith('/api/download/')){
   need(['GET','HEAD'].includes(req.method),'Método no permitido',405)
   const m=db.media.find(m=>m.id===p.slice('/api/download/'.length))
   need(m,'Archivo no encontrado',404)
   const sample=seed.media.find(x=>x.id===m.id)
   const file=sample?join(pub,sample.url):join(dir,m.id)
   const mime=sample?'image/svg+xml':fs.readFileSync(file+'.type','utf8')
   const response=serveFile(req,file,mime)
   response.headers.set('Content-Disposition',attachment(m.name,mime))
   response.headers.set('Cache-Control','private, no-store')
   return response
  }
  if(p==='/api/storage'&&post){
   const b=await body(),screen=b.id
   const view=viewFor(screen),deviceTag=digest('inventory:'+state.devices[screen]).slice(0,20)
   if(['delete','retire'].includes(b.action))need(b.device===deviceTag,'El reproductor ha cambiado. Actualiza el inventario.',409)
   if(b.action==='inspect')inspections.set(screen,true)
   else if(b.action==='delete'){
    requestRemoval(sqlite,screen,view,b,token())
   }else if(b.action==='retire'){
    need(b.rev===state.rev&&view.available&&!view.pending,'Actualiza la lista antes de continuar.',409)
    const file=view.files.find(f=>f.id===b.mediaId)
    need(file&&file.usage==='normal'&&file.sentAt===b.sentAt,'El archivo ha cambiado o está programado.',409)
    const next=structuredClone(state.db),t=next.tvs.find(t=>t.id===screen)
    for(const z of t.zones)z.items=z.items.filter(item=>item.id!==file.id)
    need(t.layout==='1'||t.zones.every(z=>z.items.length),'Sustituye el último archivo de la zona en Editar.',409)
    if(!t.zones[0].items.length)t.title=''
    else if(t.title===file.name.slice(0,80))t.title=next.media.find(m=>m.id===t.zones[0].items[0].id).name.slice(0,80)
    save({...state,db:next,rev:state.rev+1})
    const data=sqlite.inventory(screen)
    sqlite.report(screen,{...data,pending:{token:token(),targets:[{id:file.id,sentAt:file.sentAt}]},result:null})
   }else need(b.action==='read')
   return json({...viewFor(screen),device:deviceTag,rev:state.rev})
  }
  if(p==='/api/password'&&post){
   limit(6)
   const b=await body()
   need(matches(b.current),'Contraseña actual incorrecta',403)
   need(text(b.next,128)&&b.next.trim().length>=12&&b.next!==b.current,'Elige una nueva contraseña de 12 a 128 caracteres.')
   setPass(b.next)
   sessions.clear()
   return json({},cookie('mc','',0))
  }
  if(p==='/api/control'&&post){
   const b=await body(),id=b.id
   need(db.tvs.some(t=>t.id===id)&&state.devices[id],'Vincula la pantalla antes de usar el mando.')
   const control={...(sqlite.controls[id]||defaults())}
   if(b.action==='reloadWeb'){
    const current=health[id]
    need(current?.runtime&&Date.now()-current.last<35000,'Vuelve a abrir la aplicación en la TV para activar las actualizaciones.',409)
    need(current.runtime.page===b.page,'La TV ya ha cambiado de sesión. Actualiza el panel.',409)
    control.reloadPage=current.runtime.page
   }
   else if(b.action==='restart'){control.restart++;control.paused=false}
   else if(b.action==='volume'){need(Number.isInteger(b.value)&&b.value>=0&&b.value<=100);control.volume=b.value}
   else if(['muted','paused'].includes(b.action)&&typeof b.value==='boolean')control[b.action]=b.value
   else need(false)
   control.version++
   sqlite.setControl(id,control);return json({control})
  }
  if(p==='/api/monitor'){
   viewingUntil=now+12000
   const screens={}
   for(const id of Object.keys(state.devices)){
    const info=mirrors.get(id)
    screens[id]={control:sqlite.controls[id]||defaults(),...(info&&now-info.at<16000?info:{}),expectedProgram:currentProgram(db,db.tvs.find(t=>t.id===id),now).planId,last:health[id]?.last||0}
   }
   return json({screens})
  }
  if(p==='/api/logout'&&post){sessions.delete(cookies.mc);return json({},cookie('mc','',0))}
  if(p.startsWith('/downloads/')){
   const name=p.slice(11)
   const types={'MundoComidaTV.apk':'application/vnd.android.package-archive','MundoComidaLG.ipk':'application/octet-stream','MundoComidaSamsung.wgt':'application/widget'}
   need(req.method==='GET'&&Object.hasOwn(types,name),'Descarga no disponible',404)
   const bytes=fs.readFileSync(join(root,'downloads',name))
   return new Response(bytes,{headers:{'Content-Type':types[name],'Content-Disposition':'attachment; filename="'+name+'"','Content-Length':String(bytes.length),'Cache-Control':'private, no-store'}})
  }
  if(p==='/api/fleet'&&post){
   const b=await body()
   need(b.rev===state.rev,'Hay cambios en otra sesión. Vuelve a abrir el panel.',409)
   const next=structuredClone(state.db),devices={...state.devices}
   changeFleet(next,b,'s'+token().slice(0,22))
   validate(next,dir)
   if(b.action==='deleteTV')delete devices[b.id]
   save({db:next,rev:state.rev+1,devices})
   if(b.action==='deleteTV')clearScreen(b.id)
   return json({rev:state.rev})
  }
  if(p==='/api/state'){
   if(post){
    const b=await body()
    need(b.rev===state.rev,'Hay cambios en otra sesión. Vuelve a abrir el panel.',409)
    validate(b.db,dir)
    need(JSON.stringify(b.db.places)===JSON.stringify(state.db.places)&&b.db.tvs.length===state.db.tvs.length&&b.db.tvs.every((t,i)=>t.id===state.db.tvs[i].id),'Gestiona los locales y las altas o bajas de TV desde Locales.')
    save({...state,db:b.db,rev:state.rev+1});return json({rev:state.rev})
   }
   return json({db,rev:state.rev,webBuild,health:Object.fromEntries(Object.keys(state.devices).map(k=>{
    const h=health[k]||{last:0}
    return [k,{...h,reloading:!!h.runtime&&h.runtime.page===sqlite.controls[k]?.reloadPage}]
   }))})
  }
  if((p==='/api/pair'||p==='/api/unpair')&&post){
   const {id,pin,rev,model}=await body()
   need(rev===undefined||rev===state.rev,'La configuración ha cambiado. Actualiza el panel.',409)
   const next=structuredClone(state.db),screen=next.tvs.find(t=>t.id===id)
   need(screen)
   if(model!==undefined){need(text(model,95));screen.model=model.trim()}
   const devices={...state.devices};delete devices[id]
   if(p==='/api/pair'){
    const v=pins.get(pin);need(v&&v.until>Date.now(),'Código incorrecto o caducado')
    devices[id]=v.device
   }
   save({db:next,devices,rev:state.rev+Number(rev!==undefined||model!==undefined)})
   if(p==='/api/pair')pins.delete(pin)
   clearScreen(id)
   return json({})
  }
  if(p.startsWith('/api/file/')){
   const name=p.slice(10);need(key(name));const file=join(dir,name)
   if(req.method==='DELETE'){
    need(!state.db.media.some(m=>m.id===name));fs.rmSync(file,{force:true});fs.rmSync(file+'.type',{force:true});return json({})
   }
   const mime=req.headers.get('content-type'),max=200*1024*1024
   need(post&&allowed.includes(mime)&&Number(req.headers.get('content-length'))<=max&&req.body)
   need(!fs.existsSync(file),'Archivo duplicado',409)
   let size=0;const tmp=file+'.'+token()
   try{
    await pipeline(Readable.fromWeb(req.body),new Transform({transform(chunk,enc,cb){size+=chunk.length;cb(size>max?Error('Límite'):null,chunk)}}),fs.createWriteStream(tmp,{flags:'wx',mode:0o600}))
    need(size>0);fs.renameSync(tmp,file);fs.writeFileSync(file+'.type',mime)
   }finally{fs.rmSync(tmp,{force:true})}
   return json({})
  }
  return new Response(null,{status:404})
 }
 const handler=async(req,ip='test')=>{
  try{const r=await handle(req,ip);r.headers.set('X-Content-Type-Options','nosniff');r.headers.set('X-Frame-Options','DENY');r.headers.set('Referrer-Policy','no-referrer');r.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'");if(!r.headers.has('cache-control'))r.headers.set('Cache-Control','no-store');return r}
  catch(e){return Response.json({error:e.status?e.message:'No se pudo completar la solicitud'},{status:e.status||500})}
 }
 handler.close=sqlite.close
 return handler
}
export function start(dir,app){
 const host=process.env.MC_HOST||'0.0.0.0',port=Number(process.env.PORT||8787)
 const handle=application({dir,password:process.env.MC_PASSWORD,secure:process.env.MC_HTTPS!=='0'})
 console.log('Directorio persistente:',dir)
 app.use(async(req,res)=>{
  try{
   const r=await handle(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Readable.toWeb(req),duplex:'half'}),req.socket.remoteAddress)
   res.writeHead(r.status,Object.fromEntries(r.headers));if(r.body)await pipeline(Readable.fromWeb(r.body),res);else res.end()
  }catch{res.destroy()}
 })
 return app.listen(port,host,()=>console.log('Mundo Comida TV · http://'+host+':'+port))
}
