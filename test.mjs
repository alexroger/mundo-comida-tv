import {application} from './server.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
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
  Object.assign(db.tvs[0],{widgets:{clock:'br',temperature:'tr',opacity:60},layout:'12',axis:'x',zones:[zone,{loop:false,items:[{id:'m3',seconds:8}]}]})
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
  await request('/api/poll',{frame,applied:3},tv)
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
  r=await request('/media/uvideo001',null,tv,{range:'bytes=4-7'})
  assert.equal(r.status,206);assert.equal(await r.text(),'ftyp')
  const s=await request('/api/poll',{}),c2=cookie(s)
  assert.equal((await request('/api/pair',{pin:(await s.json()).pin,id:'s1'},admin)).status,200)
  assert.equal((await poll(c2)).layout,'111')
  handle.close();handle=application({dir,password,secure:true})
  admin=cookie(await request('/api/login',{user:'oficina.central',password}))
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
