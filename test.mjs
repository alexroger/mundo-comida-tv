import {application} from './server.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,createHash,webcrypto} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
import vm from 'node:vm'
const script=html=>[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n')
const page=readFileSync(new URL('./public/index.html',import.meta.url),'utf8')
test('Panel, emparejamiento, permisos, rangos, programación, copia y persistencia SQLite',async()=>{
 const base=mkdtempSync(join(tmpdir(),'mc-tv-')),dir=join(base,'datos'),password=randomBytes(20).toString('hex')
 let handle=application({dir,password,secure:true})
 const request=(path,body,cookie='',headers={},method)=>handle(new Request('https://gestiontv.bebyte.net'+path,{method:method||(body?'POST':'GET'),headers:{cookie,'x-mundo':'1',...headers},body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 try{
  for(const path of ['/','/tv']){const r=await request(path);assert.equal(r.status,200);new Function(script(await r.text()))}
  assert.equal((await request('/api/state')).status,401)
  assert.equal((await request('/api/login',{password:'incorrecta'})).status,401)
  assert.equal((await request('/api/login',{user:'local',password})).status,401)
  let admin=cookie(await request('/api/login',{user:'oficina.central',password}))
  const home=await (await request('/',null,admin)).text()
  assert.match(home,/const SERVER=true/);new Function(script(home))
  const state=()=>request('/api/state',null,admin).then(r=>r.json())
  const {db,rev}=await state()
  assert.deepEqual(db.tvs.map(t=>t.place),[0,0,1,2,3])
  assert.match(db.tvs[2].model,/Xiaomi/)
  let r=await request('/api/poll',{}),tv=cookie(r),{pin}=await r.json()
  assert.equal(pin.length,6)
  assert.equal((await request('/api/pair',{pin,id:'s0'},admin)).status,200)
  assert.equal((await request('/api/pair',{pin,id:'s1'},admin)).status,400)
  assert.equal((await request('/api/state',null,tv)).status,401)
  const video=Buffer.from('0000ftypisom-unit-test')
  assert.equal((await request('/api/file/uvideo001',video,admin,{'content-type':'video/mp4'})).status,200)
  db.media.push({id:'uvideo001',url:'/media/uvideo001',type:'video',name:'Vídeo'})
  const zone={loop:true,fill:false,items:[{id:'m0',seconds:5},{id:'uvideo001',seconds:10},{id:'m2',seconds:7},{id:'uvideo001',seconds:10}]}
  Object.assign(db.tvs[0],{widgets:{clock:'br',temperature:'tr',opacity:60,clockStyle:'round',clockSize:160,temperatureStyle:'card',temperatureSize:75},layout:'12',axis:'x',zones:[zone,{loop:false,items:[{id:'m3',seconds:8}]}]})
  for(const param of [{clockSize:200},{temperatureStyle:'broken'}]){
   const bad=structuredClone(db)
   Object.assign(bad.tvs[0].widgets,param)
   assert.equal((await request('/api/state',{db:bad,rev},admin)).status,400)
  }
  db.events.push({id:'eevento',ids:['s1'],start:Date.now()-4000,end:Date.now()+60000,title:'Hoy',layout:'111',axis:'y',zones:[zone,zone,zone]})
  assert.equal((await request('/api/state',{db,rev},admin)).status,200)
  assert.equal((await request('/api/state',{db,rev},admin)).status,409)
  const poll=async c=>(await request('/api/poll',{},c)).json()
  assert.equal((await request('/api/control',{id:'s0',action:'muted',value:false},tv)).status,401)
  assert.equal((await request('/api/monitor',null,tv)).status,401)
  const monitor=()=>request('/api/monitor',null,admin).then(r=>r.json()).then(j=>j.screens.s0)
  assert.equal((await monitor()).control.muted,true)
  const cmd=(action,value)=>request('/api/control',{id:'s0',action,value},admin)
  assert.equal((await cmd('volume',110)).status,400)
  for(const [a,v] of [['volume',42],['muted',false],['paused',true]])assert.equal((await cmd(a,v)).status,200)
  const control=(await poll(tv)).control
  assert.deepEqual(control,{muted:false,volume:42,paused:true,restart:0,version:3})
  const frame='data:image/jpeg;base64,/9j/2Q=='
  await request('/api/poll',{frame,applied:3,localState:'Guardado en la TV'},tv)
  assert.equal((await monitor()).localState,'Guardado en la TV')
  assert.equal((await monitor()).frame,frame)
  assert.equal((await monitor()).applied,3)
  await cmd('restart')
  const plan=await poll(tv)
  assert.equal(plan.watch,true);assert.equal(plan.widgets.clock,'br');assert.equal(plan.widgets.opacity,60)
  assert.equal(plan.control.paused,false)
  assert.equal(plan.control.restart,1)
  assert.equal(plan.layout,'12');assert.deepEqual(plan.zones[0],zone)
  assert.equal(plan.media.length,4)
  assert.equal((await request('/media/uvideo001')).status,403)
  const path='/api/download/uvideo001'
  assert.equal((await request(path)).status,401)
  assert.equal((await request(path,null,tv)).status,401)
  assert.equal((await request('/api/download/unknown',null,admin)).status,404)
  const download=await request(path,null,admin)
  assert.match(download.headers.get('Content-Disposition'),/attachment; filename="Video.mp4"; filename\*=UTF-8''V%C3%ADdeo.mp4/)
  assert.deepEqual(Buffer.from(await download.arrayBuffer()),video)
  const poster=await request('/api/download/m0',null,admin)
  assert.match(poster.headers.get('Content-Disposition'),/\.svg/)
  assert.deepEqual(Buffer.from(await poster.arrayBuffer()),readFileSync('public/poster0.svg'))
  const check=await (await request('/api/poll',{verifyV:1},tv)).json()
  const hash=v=>createHash('sha256').update(v).digest()
  assert.equal(check.media.find(m=>m.id==='uvideo001').proof,hash(hash(video)).toString('hex'))
  r=await request('/media/uvideo001',null,tv,{range:'bytes=4-7'})
  assert.equal(r.status,206);assert.equal(await r.text(),'ftyp')
  const s=await request('/api/poll',{}),c2=cookie(s)
  assert.equal((await request('/api/pair',{pin:(await s.json()).pin,id:'s1'},admin)).status,200)
  assert.equal((await poll(c2)).layout,'111')
  handle.close();handle=application({dir,password,secure:true})
  admin=cookie(await request('/api/login',{user:'oficina.central',password}))
  assert.deepEqual((await poll(tv)).widgets,db.tvs[0].widgets)
  assert.equal((await poll(tv)).layout,'12')
  assert.equal((await poll(tv)).control.volume,42)
  assert.equal((await state()).db.events[0].axis,'y')
  assert.equal((await request('/api/unpair',{id:'s0'},admin)).status,200)
  assert.ok((await poll(tv)).pin)
  const next=randomBytes(22).toString('hex')
  assert.equal((await request('/api/password',{current:password,next},admin)).status,200)
  assert.equal((await request('/api/state',null,admin)).status,401)
  handle.close();handle=application({dir,password,secure:true})
  assert.equal((await request('/api/login',{user:'oficina.central',password})).status,401)
  assert.equal((await request('/api/login',{user:'oficina.central',password:next})).status,200)
  const copy=spawnSync(process.execPath,['backup.mjs'],{env:{...process.env,MC_DATA:dir},encoding:'utf8'})
  assert.equal(copy.status,0,copy.stderr);assert.match(copy.stdout,/ok/)
  const sql=new DatabaseSync(join(dir,'mundo.sqlite'),{readOnly:true})
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM pantallas').get().n,5)
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  sql.close()
 }finally{handle.close();rmSync(base,{recursive:true,force:true})}
})
test('Editor de cinco pantallas y combinaciones de distribución',()=>{
 const nodes={}
 const node=k=>nodes[k]??={innerHTML:'',addEventListener(){},showModal(){this.open=true},classList:{add(){}}}
 const env={document:{querySelector:node,querySelectorAll:()=>[]},clearTimeout(){},setTimeout(){},assert}
 vm.runInNewContext(script(page).split('boot().catch')[0]+`
 db=initial()
 for(tab=0;tab<4;tab++){render();assert.ok(main.innerHTML.length>100)}
 tab=0;render();assert.equal(main.innerHTML.match(/<article/g).length,5)
 const check=html=>{for(const m of html.matchAll(/on(?:click|input|change)="([^"]*)"/g))new Function(m[1].replace(/&#39;/g,"'").replace(/&quot;/g,'"'))}
 check(main.innerHTML)
 for(const t of db.tvs){settings(t.id);check(modal.innerHTML);editor(t.id);check(modal.innerHTML)}
 for(const axis of ['x','y'])for(const layout of ['1','11','12','21','111']){
  draft.axis=axis;changeLayout(layout);check(modal.innerHTML)
  for(let i=0;i<layout.length;i++){zoneSelect(i);addItem('m2')}
  valid();assert.equal(stageHTML(draft).match(/class="zone"/g).length,layout.length)
 }
 destinations();check(modal.innerHTML)
 `,env)
})
test('Secuencia imagen, vídeo completo, imagen, vídeo y repetición opcional',()=>{
 const block=page.split('// PLAYER START')[1].split('// PLAYER END')[0]
 for(const loop of [true,false]){
 let ticks=[],nodes=[]
 const document={createElement(type){let n={type,style:{},classList:{add(){}},append(){},getBoundingClientRect(){},remove(){},querySelectorAll(){return []},play(){return Promise.resolve()}};if(type!=='div')nodes.push(n);return n}}
 const env={document,clearTimeout(){},setTimeout(f,ms){ticks.push([f,ms]);return ticks.length}}
 const play=vm.runInNewContext(block+';playback',env)
 const stop=play({replaceChildren(){}},{axis:'x',layout:'1',zones:[{loop,items:['a','v','b','v'].map((id,i)=>({id,seconds:i+4}))}]},id=>({type:id==='v'?'video':'image',src:id}))
 nodes[0].onload();ticks.find(t=>t[1]===4000)[0]();nodes[1].onplaying();assert.equal(nodes.length,2)
 nodes[1].onended();nodes[2].onload();ticks.find(t=>t[1]===6000)[0]();nodes[3].onplaying();nodes[3].onended()
 assert.equal(nodes.length,loop?5:4);if(loop)assert.equal(nodes[4].src,'a');stop()
 }
})

test('El panel conectado muestra el mando y permite abrirlo',()=>{
 const nodes={}
 const node=k=>nodes[k]??={innerHTML:'',addEventListener(){},showModal(){this.open=true},classList:{add(){}}}
 const env={document:{querySelector:node,querySelectorAll:()=>[],hidden:true},clearTimeout(){},setTimeout(){},setInterval(){},assert}
 vm.runInNewContext(script(page).split('boot().catch')[0].replace('const SERVER=false','const SERVER=true')+`
 db=initial();health.s0={last:Date.now()};render()
 assert.match(main.innerHTML,/openRemote/);assert.match(main.innerHTML,/feed[s]0/)
 openRemote('s0');assert.match(modal.innerHTML,/volumeRemote/);assert.match(modal.innerHTML,/pauseRemote/)
 `,env)
})

test('Hora de Málaga, cambio estacional y caducidad de la previsión',async()=>{
 const {hourly}=await import('./weather.mjs')
 const time=vm.runInNewContext(page.split('// PLAYER START')[1].split('function overlay')[0]+';malagaTime',{})
 assert.equal(time(new Date('2026-01-15T10:00:00Z')),'11:00')
 assert.equal(time(new Date('2026-07-15T10:00:00Z')),'12:00')
 const now=Date.now(),data={properties:{timeseries:[{time:new Date(now).toISOString(),data:{instant:{details:{air_temperature:19.8}}}}]}}
 assert.equal(hourly(data,now).value,20);assert.equal(hourly(data,now+7200000),null)
})

test('Descarga local, actualización parcial, vuelta sin red y limpieza al desvincular',async()=>{
 const base=mkdtempSync(join(tmpdir(),'mc-offline-'))
 const handle=application({dir:base,password:randomBytes(20).toString('hex')})
 const files=new Map(),storage=new Map()
 const site='https://gestiontv.bebyte.net'
 const cache={
  async match(key){return files.get(key)?.clone()},
  async put(key,r){files.set(key,r.clone())},
  async keys(){return Array.from(files.keys(),k=>new Request(new URL(k,site)))},
  async delete(request){files.delete(request.url)}
 }
 const caches={async open(){return cache},async delete(){files.clear()}}
 const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
 const downloads=[],loaded=[]
 const image={id:'a',type:'image',url:'poster1.svg'},video={id:'v',type:'video',url:'/media/uvideo001'}
 const plan={control:{restart:0,version:1},media:[image,video],layout:'11',axis:'x',zones:[image,video].map(m=>({loop:true,items:[{id:m.id,seconds:4}]}))}
 let offline=false,answer=plan
 const fetch=async(path,options={})=>{
  if(offline)throw Error('offline')
  if(path==='/api/poll')return Response.json(answer)
  if(options.method!=='HEAD')downloads.push(path)
  if(path.endsWith('/broken')||(path.endsWith('/stream-only')&&options.method!=='HEAD'))throw Error('fallo de red')
  return new Response('123456',{headers:{'Content-Type':path.endsWith('.svg')?'image/svg+xml':'video/mp4'}})
 }
 try{
  const res=await handle(new Request(site+'/tv'))
  assert.equal(res.headers.get('X-Mundo-Player'),'1')
  const js=script(await res.text())
  const start=async()=>{
   const document={getElementById(){return {style:{},replaceChildren(){}}}}
   const env={document,location:{origin:site},navigator:{},window:{caches},caches,localStorage,fetch,URL,AbortController,Response,setTimeout(){},clearTimeout(){},loaded}
   const run=vm.runInNewContext(js.slice(0,js.lastIndexOf('sync()'))+`
    playback=(root,p,lookup)=>{loaded.push(p.media.map(m=>lookup(m.id).src));return ()=>{}}
    ;(async()=>{await sync();await queue;return {mode,localState,last}})
   `,env)
   return {run,result:await run()}
  }
  const first=await start()
  assert.equal(first.result.mode,'local')
  assert.equal(downloads.length,2)
  assert.ok(loaded[0].every(url=>url.startsWith('blob:')))
  await first.run();assert.equal(loaded.length,1)
  plan.control.restart++;await first.run();assert.equal(downloads.length,2)
  answer={...plan,media:[image,{...video,url:'/broken'}]}
  const failed=await first.run()
  assert.equal(failed.mode,'local');assert.match(failed.localState,/interrumpida/)
  assert.equal(downloads.length,3)
  offline=true
  const restart=await start()
  assert.equal(restart.result.mode,'local')
  assert.match(restart.result.last,/uvideo001/);assert.doesNotMatch(restart.result.last,/broken/)
  assert.equal(downloads.length,3)
  offline=false;answer={...plan,media:[image,{...video,url:'/media/uvideo002'}]}
  assert.equal((await restart.run()).mode,'local')
  assert.equal(downloads.length,4)
  assert.ok(!files.has(site+video.url))
  answer={...plan,media:[image,{...video,url:'/stream-only'}]}
  const online=await restart.run()
  assert.equal(online.mode,'network')
  assert.match(online.localState,/Nueva emisión en línea/)
  assert.match(online.last,/stream-only/)
  assert.equal(loaded.at(-1)[1],'/stream-only')
  assert.match((await files.get('/tv/local-plan').json()).media[1].url,/uvideo002/)
  answer={pin:'000001'}
  assert.equal((await restart.run()).mode,'empty');assert.equal(files.size,0)
 }finally{handle.close();rmSync(base,{recursive:true,force:true})}
})

test('El ojo permite mostrar y ocultar sin alterar ni enviar la contraseña',()=>{
 const button={style:{},lastElementChild:{lastElementChild:{style:{}}},setAttribute(){}}
 const field={id:'pass',style:{},value:'ejemplo',type:'password',before(){},setAttribute(){}}
 const env={document:{createElement:t=>t==='button'?button:{style:{},append(){}}}}
 const eyes=vm.runInNewContext(readFileSync('public/password.js','utf8')+';passwordEyes',env)
 eyes({querySelectorAll:()=>[field]})
 assert.equal(button.type,'button');assert.equal(button.title,'Mostrar contraseña')
 button.onclick();assert.equal(field.type,'text');assert.equal(button.title,'Ocultar contraseña')
 button.onclick();assert.equal(field.type,'password');assert.equal(field.value,'ejemplo')
})

test('El reproductor sin red solo recupera la página pública de la TV',async()=>{
 const handlers={},self={location:{origin:'https://gestiontv.bebyte.net'},addEventListener:(k,f)=>handlers[k]=f}
 const caches={open:async()=>({match:async k=>k==='/tv'?'página local':null})}
 const env={self,caches,URL,Response,AbortController,setTimeout,clearTimeout,fetch:async()=>{throw Error()}}
 vm.runInNewContext(readFileSync('public/tv-worker.js','utf8'),env)
 for(const path of ['/','/api/state','/tv-worker.js','/tv']){
  let result
  handlers.fetch({request:{mode:'navigate',url:self.location.origin+path},respondWith:r=>result=r})
  assert.equal(await result,path==='/tv'?'página local':undefined)
 }
})

test('Modelos y tamaños en ambas orientaciones sin salir de la pantalla',()=>{
 const script=page.split('// PLAYER START')[1].split('// PLAYER END')[0]
 for(const portrait of [true,false])for(const style of ['classic','pill','card','round'])for(const size of [75,100,130,160]){
  const drawn=[]
  const ctx=new Proxy({translate:(x,y)=>drawn.push([x,y])},{get:(o,k)=>o[k]||(()=>{})})
  const canvas={style:{},remove(){},getContext:()=>ctx}
  const env={document:{createElement:()=>canvas},location:{protocol:'file:'},setInterval(){},clearInterval(){}}
  const overlay=vm.runInNewContext(script+';overlay',env)
  const opts={clock:'br',temperature:'br',clockStyle:style,temperatureStyle:style,clockSize:size,temperatureSize:size,opacity:70}
  overlay({clientWidth:100,clientHeight:portrait?170:55,append(){}},opts,true)()
  assert.ok(drawn.length>=2)
  assert.ok(drawn.every(([x,y])=>x>=0&&y>=0&&x<canvas.width&&y<canvas.height))
 }
})

test('Inventario real por pantalla, órdenes sin conexión, retirada y cambio de aparato',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-inventario-')),password=randomBytes(22).toString('hex')
 const site='https://gestiontv.bebyte.net'
 let handle=application({dir,password,secure:true})
 const request=(path,body,cookie='')=>handle(new Request(new URL(path,site),{method:body?'POST':'GET',headers:{cookie,'x-mundo':'1'},body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 const login=async()=>cookie(await request('/api/login',{user:'oficina.central',password}))
 let admin=await login()
 async function pair(id){
  const res=await request('/api/poll',{}),device=cookie(res)
  assert.equal((await request('/api/pair',{pin:(await res.json()).pin,id},admin)).status,200)
  return device
 }
 const info=(action='read',extra={})=>request('/api/storage',{action,id:'s0',...extra},admin).then(r=>r.json())
 try{
  const tv=await pair('s0'),other=await pair('s1')
  const {db,rev}=await (await request('/api/state',null,admin)).json()
  const items=['m0','m2','m0'].map(id=>({id,seconds:10}))
  for(const t of db.tvs.slice(0,2))t.zones[0].items=items
  db.events.push({id:'ex1',ids:['s0'],start:Date.now()+60000,end:Date.now()+120000,title:'Mañana',layout:'1',axis:'x',zones:[{loop:true,items:[{id:'m4',seconds:10}]}]})
  assert.equal((await request('/api/state',{db,rev},admin)).status,200)
  assert.equal((await request('/api/storage',{id:'s0',action:'read'},tv)).status,401)
  const wrong=(await (await request('/api/poll',{},other)).json()).binding
  assert.equal((await request('/api/device-storage',{binding:wrong,available:true,files:[]},tv)).status,403)
  const js=script(await (await request('/tv')).text())
  const files=new Map()
  const cache={
   async match(key){return files.get(key)?.clone()},
   async put(key,r){files.set(key,r.clone())},
   async keys(){return Array.from(files.keys(),k=>new Request(new URL(k,site)))},
   async delete(request){files.delete(request.url||request)}
  }
  const caches={async open(){return cache},async delete(){files.clear()}}
  const fetch=async (path,options={})=>request(path,options.body?JSON.parse(options.body):null,tv)
  const document={getElementById(){return {style:{},replaceChildren(){}}}}
  const env={document,location:{origin:site},navigator:{},window:{caches},caches,localStorage:{setItem(){},getItem(){}},fetch,URL,AbortController,Response,setTimeout(){},clearTimeout(){}}
  const tick=vm.runInNewContext(js.slice(0,js.lastIndexOf('sync()'))+`
    playback=()=>()=>{}
    ;(async()=>{await sync();await queue})
  `,env)
  await tick()
  const first=await info()
  assert.equal(first.files.length,2)
  const poster=first.files.find(m=>m.id==='m0')
  assert.equal(poster.name,db.media[0].name)
  assert.equal(poster.bytes,readFileSync('public/poster0.svg').length)
  assert.ok(poster.sentAt>0);assert.equal(poster.usage,'normal')
  const leftover=site+'/media/uvideo001'
  await cache.put(leftover,new Response('123456',{headers:{'Content-Type':'video/mp4','X-Mundo-Name':encodeURIComponent('Menú.mp4')}}))
  await cache.put(site+'/poster4.svg',new Response('123',{headers:{'Content-Type':'image/svg+xml'}}))
  await info('inspect');await tick()
  const view=await info()
  assert.equal(view.files.find(f=>f.id==='m4').usage,'scheduled')
  const old=view.files.find(f=>f.id==='uvideo001')
  assert.deepEqual(old,{id:'uvideo001',bytes:6,name:'Menú.mp4',sentAt:null,type:'video',inPlan:false,usage:'unused'})
  for(const targets of [[poster],[{id:'m4',sentAt:null}],[{...old,sentAt:99}]]){
   assert.equal((await request('/api/storage',{action:'delete',device:view.device,id:'s0',targets},admin)).status,409)
  }
  const pending=await info('delete',{device:view.device,targets:[old]})
  assert.ok(pending.pending.token)
  assert.equal((await (await request('/api/poll',{storageV:1},other)).json()).storage.cleanup,null)
  handle.close();handle=application({dir,password,secure:true});admin=await login()
  assert.equal((await info()).pending.token,pending.pending.token)
  await tick()
  assert.equal(files.has(leftover),false);assert.equal(files.has(site+'/poster4.svg'),true)
  const after=await info()
  assert.equal(after.result.removed,1);assert.equal(after.pending,null)
  assert.equal((await info('retire',{device:after.device,rev:after.rev,mediaId:'m0',sentAt:poster.sentAt})).pending.targets.length,1)
  await tick()
  const updated=await info()
  assert.equal(updated.result.removed,1);assert.equal(updated.files.length,1)
  const current=(await (await request('/api/state',null,admin)).json()).db
  assert.deepEqual(current.tvs[0].zones[0].items,[items[1]])
  assert.deepEqual(current.tvs[1].zones[0].items,items)
  assert.deepEqual(current.media,db.media)
  await pair('s0')
  assert.equal((await info()).checked,0)
  assert.equal((await request('/api/storage',{action:'delete',device:view.device,id:'s0',targets:[old]},admin)).status,409)
  assert.equal((await request('/api/device-storage',{binding:wrong,available:true,files:[]},tv)).status,403)
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('El panel diferencia copias, vídeos, fotos, inventario pendiente y nombres de archivo',()=>{
 const nodes={}
 const node=k=>nodes[k]??={innerHTML:'',addEventListener(){},showModal(){this.open=true},classList:{add(){}}}
 const env={document:{querySelector:node,querySelectorAll:()=>[],hidden:true},clearTimeout(){},setTimeout(){},setInterval(){},assert}
 vm.runInNewContext(script(page).split('boot().catch')[0].replace('const SERVER=false','const SERVER=true')+`
 db=initial();health.s0={last:Date.now()};render()
 assert.match(main.innerHTML,/Almacenamiento/)
 const report={available:true,lastRead:Date.now(),checked:Date.now(),files:[
  {name:'<foto>.jpg',bytes:1048576,type:'image',sentAt:null,usage:'normal'},
  {name:'menú.mp4',bytes:512,type:'video',sentAt:Date.now(),usage:'unused'}]}
 const html=diskHTML(report)
 for(const label of ['1 MB','Imagen','Vídeo','Sin fecha','Retirar de esta TV','Borrar sin uso','Borrar copia','Sin conexión'])assert.ok(html.includes(label),label)
 assert.ok(!html.includes('<foto>'))
 assert.ok(!diskHTML({...report,pending:{targets:[]}}).includes('Borrar copia'))
 assert.ok(diskHTML({files:[]}).includes('primer inventario'))
 `,env)
})

test('Locales dinámicos, traslados, sustitución y bajas conservan las demás pantallas',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-places-')),password=randomBytes(18).toString('hex')
 let handle=application({dir,password}),admin
 const request=(path,body,cookie=admin||'')=>handle(new Request('https://gestiontv.bebyte.net/'+path,{method:body?'POST':'GET',headers:{cookie,'x-mundo':'1'},body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 const login=async()=>admin=cookie(await request('api/login',{user:'oficina.central',password},''))
 const state=()=>request('api/state').then(r=>r.json())
 const fleet=async(b,status=200)=>{
  const r=await request('api/fleet',{rev:(await state()).rev,...b})
  assert.equal(r.status,status,await r.text())
 }
 const pair=async(id,model)=>{
  const tv=await request('api/poll',{},'')
  const {pin}=await tv.json()
  assert.equal((await request('api/pair',{rev:(await state()).rev,pin,id,model})).status,200)
  return cookie(tv)
 }
 try{
  await login()
  for(const name of ['MundoComidaTV.apk','MundoComidaLG.ipk','MundoComidaSamsung.wgt']){
   assert.equal((await request('downloads/'+name,null,'')).status,401)
   const r=await request('downloads/'+name)
   assert.equal(r.status,200);assert.ok(r.headers.get('content-disposition').includes('attachment'))
   assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync(new URL('./downloads/'+name,import.meta.url)))
  }
  assert.equal((await request('downloads/secret.key')).status,404)
  assert.equal((await request('api/fleet',{action:'deleteTV',id:'s0',rev:0},'')).status,401)
  const keep=await pair('s4')
  await fleet({action:'addPlace',name:' Málaga Centro '})
  await fleet({action:'addPlace',name:'málaga centro'},400)
  await fleet({action:'renamePlace',place:4,name:'Mercado'})
  await fleet({action:'removePlace',place:4,rev:0},409)
  await fleet({action:'addTV',place:4,name:'Barra',rotation:90,model:'LG'})
  await fleet({action:'addTV',place:4,name:'barra',rotation:0,model:''},400)
  await fleet({action:'removePlace',place:4},400)
  const {db,rev}=await state(),screen=db.tvs.at(-1),id=screen.id
  assert.equal(db.places[4],'Mercado');assert.equal(db.tvs.length,6)
  assert.equal((await request('api/state',{rev,db:{...db,tvs:db.tvs.slice(1)}})).status,400)
  screen.name='Frente';screen.place=1
  screen.zones[0].items=[{id:'m0',seconds:12}]
  const ev={start:Date.now()+60000,end:Date.now()+80000,layout:'1',axis:'x',zones:screen.zones}
  db.events=[{...ev,id:'e1',ids:[id,'s0']},{...ev,id:'e2',ids:[id]}]
  assert.equal((await request('api/state',{rev,db})).status,200)
  const old=await pair(id)
  await request('api/control',{id,action:'volume',value:87})
  assert.equal((await request('api/pair',{id,rev:(await state()).rev,pin:'000000',model:'X'})).status,400)
  assert.equal((await (await request('api/poll',{},old)).json()).control.volume,87)
  const replacement=await pair(id,'Fire TV')
  assert.ok((await (await request('api/poll',{},old)).json()).pin)
  const playing=await (await request('api/poll',{},replacement)).json()
  assert.equal(playing.control.volume,35);assert.deepEqual(playing.zones,screen.zones)
  await fleet({action:'removePlace',place:4})
  handle.close();handle=application({dir,password});await login()
  const restored=(await state()).db
  assert.equal(restored.tvs.at(-1).model,'Fire TV');assert.equal(restored.tvs.at(-1).place,1)
  assert.equal(restored.events.length,2)
  await request('api/control',{id,action:'paused',value:true})
  await fleet({action:'deleteTV',id})
  assert.ok((await (await request('api/poll',{},replacement)).json()).pin)
  await fleet({action:'deleteTV',id:'s2'})
  await fleet({action:'removePlace',place:1})
  handle.close();handle=application({dir,password});await login()
  const after=(await state()).db
  assert.equal(after.tvs.at(-1).place,2)
  assert.deepEqual(after.places,['La Juana','Inboxe','Casa DBandeira'])
  assert.deepEqual(after.events.map(e=>e.ids),[['s0']])
  assert.deepEqual(after.media,db.media)
  assert.ok((await (await request('api/poll',{},keep)).json()).binding)
  for(const t of after.tvs)await fleet({action:'deleteTV',id:t.id})
  for(const _ of after.places)await fleet({action:'removePlace',place:0})
  handle.close();handle=application({dir,password});await login()
  assert.deepEqual((await state()).db.places,[])
  await fleet({action:'addPlace',name:'Nuevo'})
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})
test('Locales ofrece cuatro guías, vídeos y diálogos con nombres escapados',()=>{
 const nodes={}
 const node=k=>nodes[k]??={innerHTML:'',addEventListener(){},showModal(){this.open=true},classList:{add(){}}}
 const env={document:{querySelector:node,querySelectorAll:()=>[]},clearTimeout(){},setTimeout(){},setInterval(){},assert,location:{origin:'https://gestiontv.bebyte.net'}}
 vm.runInNewContext(script(page).replace('const SERVER=false','const SERVER=true').split('boot().catch')[0]+`
 db=initial();tab=3;health.s0={last:Date.now()}
 db.places[1]='<u>Prueba</u>'
 render()
 const check=html=>{
  assert.ok(!html.includes('<u>Prueba'))
  for(const m of html.matchAll(/on(?:click|input|change)="([^"]*)"/g))new Function(m[1].replace(/&#39;/g,"'").replace(/&quot;/g,'"'))
 }
 check(main.innerHTML)
 assert.match(main.innerHTML,/Sustituir/);assert.match(main.innerHTML,/Descargar WGT/)
 for(let i=0;i<4;i++){guide(i);check(modal.innerHTML);assert.ok(modal.innerHTML.includes('youtube.com/watch?v='));assert.match(modal.innerHTML,/Vincular con la oficina central/)}
 guide(2);assert.match(modal.innerHTML,/Aviso repetido de conexión de un dispositivo móvil/);assert.match(modal.innerHTML,/ares-launch --device LA_JUANA_1 --running/);assert.match(modal.innerHTML,/No borres el vínculo/)
 guide(0);assert.doesNotMatch(modal.innerHTML,/Aviso repetido de conexión de un dispositivo móvil/)
 for(const show of [()=>placeBox(),()=>placeBox(1),()=>removePlaceBox(1),()=>addTVBox(1),()=>removeTVBox('s2'),()=>replaceBox('s0'),()=>settings('s2'),()=>pair('s2')]){show();check(modal.innerHTML)}
 assert.equal($('#target').value,'s2')
 db.tvs=[];db.places=[];render();assert.match(main.innerHTML,/primer establecimiento/)
 `,env)
})

test('Versiones en los cuatro sistemas y recarga limitada a la sesión de la TV elegida',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-version-')),password=randomBytes(18).toString('hex')
 const handle=application({dir,password})
 const request=(path,body,cookie='',ua='')=>handle(new Request('https://gestiontv.bebyte.net/'+path,{method:body?'POST':'GET',headers:{cookie,'x-mundo':'1','user-agent':ua},body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 try{
  const admin=cookie(await request('api/login',{user:'oficina.central',password}))
  const state=()=>request('api/state',null,admin).then(r=>r.json())
  const {webBuild:build}=await state()
  const page=await request('tv')
  assert.match(build,/^[a-f0-9]{12}$/)
  assert.equal(page.headers.get('X-Mundo-Version'),build)
  const html=await page.text()
  assert.ok(html.includes("const webBuild='"+build+"'"))
  assert.ok(html.includes('Reproductor web · '+build))
  assert.ok(!html.includes('__MCTV_BUILD__'))
  const join=async id=>{
   const r=await request('api/poll',{}),{pin}=await r.json()
   assert.equal((await request('api/pair',{pin,id},admin)).status,200)
   return cookie(r)
  }
  const one=await join('s0'),two=await join('s1')
  const ask={action:'reloadWeb',id:'s0',page:'session-1'}
  assert.equal((await request('api/control',ask,admin)).status,409)
  assert.ok(!(await (await request('api/poll',{},one)).json()).release)
  const poll=async(c,ua='',page='session-1')=>(await request('api/poll',{runtime:{page,build,status:''}},c,ua)).json()
  for(const [ua,platform] of [['Web0S.TV-2025','LG webOS'],['Tizen 7.0','Samsung Tizen'],['MundoTV/2.0 AndroidTV Auto/off Start/manual','Android TV'],['MundoTV/2.0 FireTV Auto/on Start/boot','Fire TV']]){
   const out=await poll(one,ua)
   assert.equal(out.release.build,build)
   assert.equal((await state()).health.s0.runtime.platform,platform)
  }
  const report=(await state()).health.s0.runtime
  assert.ok(report.boot&&report.automatic)
  assert.equal(report.apk,'2.0')
  assert.equal((await request('api/control',ask,one)).status,401)
  assert.equal((await request('api/control',ask,admin)).status,200)
  assert.equal((await poll(two)).release.reload,undefined)
  assert.equal((await poll(one)).release.reload,ask.page)
  assert.equal((await state()).health.s0.reloading,true)
  assert.equal((await poll(one,'','session-2')).release.reload,undefined)
  assert.equal((await state()).health.s0.reloading,false)
  assert.equal((await request('api/control',ask,admin)).status,409)
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('Un cambio web se verifica antes de recargar y una descarga incompleta no interrumpe el contenido',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-upgrade-')),handle=application({dir,password:randomBytes(18).toString('hex')})
 try{
  const response=await handle(new Request('https://gestiontv.bebyte.net/tv'))
  const build=response.headers.get('X-Mundo-Version'),body=await response.text()
  const runtime=readFileSync('public/player-update.js','utf8').replace('__MCTV_BUILD__','bbbb11112222')
  let reloads=0,downloads=0,stored=0
  const load=(content,active=true)=>{
   const caches={open:async name=>({put:async(key,r)=>{
    assert.equal(name,'mundo-shell-v1');assert.equal(key,'/tv');assert.equal(await r.text(),body);stored++
   }})}
   const env={document:{hidden:false},location:{reload(){reloads++}},navigator:{serviceWorker:{controller:active}},caches,window:{caches},AbortController,clearTimeout,setTimeout,
    fetch:async path=>{assert.equal(path,'/tv');downloads++;return new Response(content,{headers:response.headers})}}
   return vm.runInNewContext('let loading=false,reporting=false;'+runtime+';({checkUpdate,runtimeReport,busy:v=>loading=v})',env)
  }
  const bad=load(body.slice(0,-14))
  await bad.checkUpdate({build});await bad.checkUpdate({build});await bad.checkUpdate({build})
  assert.equal(reloads,0);assert.equal(stored,0);assert.equal(downloads,1);assert.equal(bad.runtimeReport().status,'retry')
  const next=load(body)
  await next.checkUpdate({build:next.runtimeReport().build})
  await next.checkUpdate({build})
  next.busy(true);await next.checkUpdate({build});assert.equal(downloads,1)
  next.busy(false);await next.checkUpdate({build});await next.checkUpdate({build})
  assert.equal(downloads,2);assert.equal(reloads,1);assert.equal(stored,1)
  const offline=load(body,false)
  await offline.checkUpdate({build,reload:offline.runtimeReport().page});assert.equal(reloads,2)
  assert.equal(stored,1)
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('Al volver del modo de espera se reanuda el vídeo y se consulta el panel sin perder los ajustes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-wake-')),handle=application({dir,password:randomBytes(18).toString('hex')})
 try{
  const js=script(await (await handle(new Request('https://gestiontv.bebyte.net/tv'))).text())
  const events={},calls=[],addEventListener=(key,cb)=>events[key]=cb
  const document={hidden:true,addEventListener,getElementById:()=>({})}
  const env={document,window:{addEventListener},navigator:{},calls,clearTimeout(){}}
  vm.runInNewContext(js.slice(0,js.lastIndexOf('sync()'))+"control={paused:true};stop.set=c=>calls.push(c.paused);sync=()=>calls.push('sync')",env)
  events.visibilitychange();assert.deepEqual(calls,[])
  document.hidden=false
  for(const name of ['visibilitychange','webOSRelaunch','mundotvresume','online'])events[name]()
  events.pageshow({persisted:true})
  assert.deepEqual(calls,Array(5).fill([true,'sync']).flat())
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('El reproductor enlazado procesa una recarga real una sola vez sin borrar archivos',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-reload-')),password=randomBytes(18).toString('hex')
 const handle=application({dir,password})
 const site='https://gestiontv.bebyte.net'
 const request=(path,body,cookie='')=>handle(new Request(site+path,{method:body?'POST':'GET',headers:{cookie,'x-mundo':'1'},body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 try{
  const admin=cookie(await request('/api/login',{user:'oficina.central',password}))
  const state=()=>request('/api/state',null,admin).then(r=>r.json())
  const login=await request('/api/poll',{}),tv=cookie(login)
  const {pin}=await login.json()
  await request('/api/pair',{pin,id:'s0'},admin)
  const {db,rev}=await state()
  db.tvs[0].zones[0].items=[{id:'m0',seconds:10}]
  assert.equal((await request('/api/state',{rev,db},admin)).status,200)
  const js=script(await (await request('/tv')).text())
  const files=new Map()
  const cache={match:async k=>files.get(k)?.clone(),put:async(k,v)=>files.set(k,v.clone()),keys:async()=>Array.from(files.keys(),k=>new Request(new URL(k,site)))}
  const caches={open:async()=>cache}
  let downloaded=0,reloaded=0
  const fetch=(path,o={})=>{
   const url=new URL(path,site)
   if(url.pathname.includes('poster'))downloaded++
   return request(url.pathname,o.body?JSON.parse(o.body):undefined,tv)
  }
  const start=()=>vm.runInNewContext(js.slice(0,js.lastIndexOf('sync()'))+'playback=()=>()=>{}; (async()=>{await sync();await queue})',{
    document:{getElementById:()=>({style:{},replaceChildren(){}})},location:{origin:site,reload(){reloaded++}},navigator:{},window:{caches},caches,
    localStorage:{setItem(){},getItem(){}},fetch,URL,AbortController,Response,setTimeout(){},clearTimeout(){}
  })
  const run=start()
  await run();await run()
  const page=(await state()).health.s0.runtime.page
  assert.equal((await request('/api/control',{id:'s0',action:'reloadWeb',page},admin)).status,200)
  await run();await run()
  assert.equal(reloaded,1)
  const reopened=start()
  await reopened();await reopened()
  assert.equal(downloaded,1);assert.equal(reloaded,1);assert.equal((await state()).health.s0.reloading,false)
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('Biblioteca abre el original con controles, permite descargar y libera el vídeo',()=>{
 const nodes={},node=k=>nodes[k]??={innerHTML:'',addEventListener(){},showModal(){this.open=true},classList:{add(){}}}
 const env={document:{querySelector:node,getElementById:k=>Object.assign(node('#'+k),{play(){this.played=1},pause(){this.stopped=true},removeAttribute(){},load(){}}),querySelectorAll:()=>[],hidden:true},clearTimeout(){},setTimeout(){},setInterval(){},assert}
 vm.runInNewContext(script(page).split('boot().catch')[0].replace('const SERVER=false','const SERVER=true')+`
 db=initial();tab=1;db.media.push({id:'uvideo001',type:'video',name:'Menú "<h1>"',url:'/media/uvideo001'});render()
 assert.match(main.innerHTML,/Reproducir Menú/);assert.doesNotMatch(main.innerHTML,/Menú "<h1>/)
 assert.match(main.innerHTML,/api\\/download\\/m0/);assert.match(main.innerHTML,/api\\/download\\/uvideo001/)
 openOriginal('uvideo001')
 const video=$('#libraryOriginal')
 assert.equal(video.src,'/media/uvideo001');assert.equal(video.played,1)
 assert.match(modal.innerHTML,/controls playsinline/);assert.match(modal.innerHTML,/Descargar/)
 modal.onclose();assert.ok(video.stopped)
 `,env)
})

test('Un solo vídeo usa bucle nativo. El siguiente espera un fotograma sin solapar decodificadores',()=>{
 for(const single of [true,false]){
  const videos=[],timers=[]
  const document={createElement(type){
   const el={style:{},classList:{add(){el.visible=true}},append(){},getBoundingClientRect(){},remove(){el.removed=true},querySelectorAll(){return []},getContext(){return {drawImage(){}}}}
   if(type==='video'){
    Object.assign(el,{videoWidth:1920,videoHeight:1080,play(){return Promise.resolve()},pause(){},removeAttribute(){},load(){el.released=true},requestVideoFrameCallback(f){el.frame=f}})
    videos.push(el)
   }
   return el
  }}
  const play=vm.runInNewContext(page.split('// PLAYER START')[1].split('// PLAYER END')[0]+';playback',{document,clearTimeout(){},setTimeout(f,ms){timers.push({f,ms});return timers.length}})
  const visible=[]
  const stop=play({replaceChildren(){}},{axis:'x',layout:'1',zones:[{loop:true,items:(single?['a']:['a','b']).map(id=>({id}))}]},id=>({type:'video',src:id}),()=>{},i=>visible.push(i))
  const v=videos[0];assert.equal(v.loop,single);v.onplaying();assert.ok(!v.visible);assert.equal(visible.length,0);v.frame();assert.ok(v.visible);assert.deepEqual(visible,[0])
  assert.equal(stop.quality(),'1920×1080')
  v.ended=true;v.onended()
  if(single){assert.equal(videos.length,1);assert.equal(v.currentTime,0);assert.ok(!v.released)}
  else{assert.ok(v.released);assert.equal(videos.length,2);videos[1].onplaying();assert.ok(!videos[1].visible);videos[1].frame();assert.ok(videos[1].visible)}
  stop()
 }
})

test('Recupera una copia corrupta del mismo tamaño y rechaza una descarga alterada',async()=>{
 const original=randomBytes(2097152+31),bad=Buffer.from(original);bad[2097152]^=1
 const hash=v=>createHash('sha256').update(v).digest()
 const proof=hash(Buffer.concat([hash(original.subarray(0,2097152)),hash(original.subarray(2097152))])).toString('hex')
 const plan={media:[{id:'ufilm000',type:'video',url:'/media/ufilm000',proof}]}
 const media=v=>new Response(v,{headers:{'Content-Type':'video/mp4'}})
 let cached=media(bad),network=bad,n=0
 const store={match:()=>cached.clone(),put:(k,r)=>{cached=r}}
 const env={location:{origin:'https://gestiontv.bebyte.net'},URL,Response,crypto:webcrypto,setTimeout,clearTimeout,fetch(){n++;return media(network)}}
 const prepare=vm.runInNewContext(readFileSync('public/local-media.js','utf8')+';prepareMedia',env)
 const controller=new AbortController()
 await assert.rejects(prepare(store,plan,controller.signal,controller),/dañado/)
 network=original
 for(let i=0;i<2;i++){
  const urls=await prepare(store,plan,controller.signal,controller)
  assert.deepEqual(Buffer.from(await cached.clone().arrayBuffer()),original)
  URL.revokeObjectURL(urls.get('ufilm000'))
 }
 assert.equal(n,2)
})

test('El panel diferencia la emisión deseada de la realmente aplicada, sin perder vinculación',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-ack-')),password=randomBytes(18).toString('hex')
 const handle=application({dir,password})
 const request=(path,body,cookie='')=>handle(new Request('https://gestiontv.bebyte.net'+path,{method:body?'POST':'GET',headers:{cookie,'x-mundo':'1'},body:body?JSON.stringify(body):undefined}))
 const cookie=r=>r.headers.get('set-cookie').split(';')[0]
 try{
  const admin=cookie(await request('/api/login',{user:'oficina.central',password}))
  const login=await request('/api/poll',{}),tv=cookie(login)
  await request('/api/pair',{pin:(await login.json()).pin,id:'s0'},admin)
  const poll=async body=>(await request('/api/poll',body,tv)).json()
  const original=await poll({})
  const before=await (await request('/api/state',null,admin)).json()
  before.db.tvs[0].zones[0].items=[{id:'m4',seconds:7}]
  assert.equal((await request('/api/state',{rev:before.rev,db:before.db},admin)).status,200)
  const next=await poll({program:original.planId})
  assert.notEqual(next.planId,original.planId)
  const monitor=()=>request('/api/monitor',null,admin).then(r=>r.json()).then(j=>j.screens.s0)
  assert.equal((await monitor()).program,original.planId)
  assert.equal((await monitor()).expectedProgram,next.planId)
  await poll({program:next.planId})
  assert.equal((await monitor()).program,(await monitor()).expectedProgram)
  assert.equal((await poll({})).binding,original.binding)
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('Un archivo verificado se reproduce en memoria si no se puede persistir, sin sustituir el manifiesto offline',async()=>{
 const old={binding:'x',media:[]}
 const next={binding:'x',media:[{id:'m1',type:'image',url:'/poster1.svg'}]}
 const files=new Map([['/tv/local-plan',Response.json(old)]])
 const store={match:async k=>files.get(k)?.clone(),keys:async()=>[],put:async(k,v)=>{
  if(k!=='/tv/local-plan')throw Error('cache write failed')
  files.set(k,v.clone())
 }}
 const env={location:{origin:'https://gestiontv.bebyte.net'},URL,Response,AbortController,setTimeout,clearTimeout,fetch:()=>new Response('image',{headers:{'Content-Type':'image/svg+xml'}})}
 const stage=vm.runInNewContext(readFileSync('public/local-media.js','utf8')+';stagePlan',env)
 const urls=await stage(store,next,new AbortController())
 assert.equal(urls.persisted,false)
 assert.match(urls.get('m1'),/^blob:/)
 assert.deepEqual(await files.get('/tv/local-plan').json(),old)
 URL.revokeObjectURL(urls.get('m1'))
})

test('Un MP4 cuya descarga completa falla se obtiene mediante rangos pequeños, conserva su integridad y se reproduce localmente',async()=>{
 const original=randomBytes(2097152+137),hash=v=>createHash('sha256').update(v).digest()
 const proof=hash(Buffer.concat([hash(original.subarray(0,2097152)),hash(original.subarray(2097152))])).toString('hex')
 const item={id:'uvideo123',type:'video',name:'Web v4.mp4',url:'/media/uvideo123',proof}
 const files=new Map(),ranges=[]
 const store={match:async k=>files.get(k)?.clone(),put:async(k,v)=>files.set(k,v.clone())}
 const env={location:{origin:'https://gestiontv.bebyte.net'},URL,Response,Blob,crypto:webcrypto,setTimeout,clearTimeout,fetch:async(url,options)=>{
  if(!options.headers?.Range)throw TypeError('Failed to fetch')
  const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(options.headers.Range)
  const start=+a,end=Math.min(+b,original.length-1)
  ranges.push([start,end])
  return new Response(original.subarray(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${original.length}`}})
 }}
 const prepare=vm.runInNewContext(readFileSync('public/local-media.js','utf8')+';prepareMedia',env)
 const controller=new AbortController()
 const urls=await prepare(store,{media:[item]},controller.signal,controller)
 assert.deepEqual(ranges,[[0,2097151],[2097152,original.length-1]])
 assert.deepEqual(Buffer.from(await files.get('https://gestiontv.bebyte.net/media/uvideo123').arrayBuffer()),original)
 assert.match(urls.get(item.id),/^blob:/)
 URL.revokeObjectURL(urls.get(item.id))
})

test('LG recibe URL de vídeo HTTP compatible y los demás reproductores conservan la copia blob',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-lg-source-')),handle=application({dir,password:randomBytes(18).toString('hex')})
 try{
  const js=script(await (await handle(new Request('https://gestiontv.bebyte.net/tv'))).text())
  const select=vm.runInNewContext(js.slice(0,js.lastIndexOf('sync()'))+';playerMediaSource',{
   document:{getElementById:()=>({})},window:{},URL,navigator:{userAgent:'Mozilla/5.0 (Web0S; Linux/SmartTV)'},location:{origin:'https://gestiontv.bebyte.net'}
  })
  const media={id:'uvideo123',url:'/media/uvideo123',type:'video'}
  const urls=new Map([[media.id,'blob:cache']])
  assert.equal(select(media,urls,'local'),'https://gestiontv.bebyte.net/media/uvideo123?mc-local=1')
  assert.equal(select(media,urls,'network'),'/media/uvideo123')
  assert.equal(select({...media,type:'image'},urls,'local'),'blob:cache')
 }finally{handle.close();rmSync(dir,{recursive:true,force:true})}
})

test('El worker sirve rangos MP4 del manifiesto local sin conexión y no expone archivos ajenos',async()=>{
 const site='https://gestiontv.bebyte.net',video=site+'/media/uvideo123',other=site+'/media/uvideo999'
 const content=Buffer.from('0123456789')
 const handlers={},self={location:{origin:site},addEventListener:(k,f)=>handlers[k]=f}
 const files=new Map([['/tv/local-plan',Response.json({binding:'paired',media:[{id:'uvideo123',url:'/media/uvideo123',type:'video'}]})],[video,new Response(content,{headers:{'Content-Type':'video/mp4','X-Mundo-Bytes':'10'}})],[other,new Response('other',{headers:{'Content-Type':'video/mp4'}})]])
 const env={self,caches:{open:async()=>({match:async k=>files.get(k)?.clone()})},URL,Response,Headers,AbortController,setTimeout,clearTimeout,fetch:async()=>new Response('network',{status:403})}
 vm.runInNewContext(readFileSync('public/tv-worker.js','utf8'),env)
 async function simulate(url,range){
  let result
  handlers.fetch({request:new Request(url,{headers:range?{range}:{}}),respondWith:v=>result=v})
  return await result
 }
 for(const [range,expected,body] of [['bytes=2-5','bytes 2-5/10','2345'],['bytes=8-','bytes 8-9/10','89'],['bytes=-3','bytes 7-9/10','789']]){
  const r=await simulate(video+'?mc-local=1',range)
  assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),expected);assert.equal(await r.text(),body)
 }
 const full=await simulate(video+'?mc-local=1')
 assert.equal(full.status,200);assert.equal(await full.text(),'0123456789')
 assert.equal((await simulate(video+'?mc-local=1','bytes=10-11')).status,416)
 assert.equal((await simulate(other+'?mc-local=1','bytes=0-1')).status,403)
 assert.equal(await simulate(video,'bytes=0-1'),undefined)
})
