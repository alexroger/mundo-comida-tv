import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
export function storage(dir,seed){
 const sql=new DatabaseSync(join(dir,'mundo.sqlite'))
 sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 const up=sql.prepare('INSERT OR REPLACE INTO meta VALUES (1,?)')
 const tv=sql.prepare('INSERT INTO pantallas VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET local_id=excluded.local_id,nombre=excluded.nombre,modelo=excluded.modelo,giro=excluded.giro,programa=excluded.programa')
 const media=sql.prepare('INSERT INTO medios VALUES (?,?,?,?)')
 const event=sql.prepare('INSERT INTO emisiones VALUES (?,?,?,?)')
 const bind=sql.prepare('INSERT INTO dispositivos(pantalla,huella) VALUES (?,?) ON CONFLICT(pantalla) DO UPDATE SET huella=excluded.huella,ultima_senal=0,error=\'\' WHERE dispositivos.huella<>excluded.huella')
 const drop=sql.prepare('DELETE FROM dispositivos WHERE pantalla=?')
 const log=sql.prepare('INSERT INTO registro(fecha,accion,revision) VALUES (?,?,?)')
 const ping=sql.prepare('UPDATE dispositivos SET ultima_senal=?,error=? WHERE pantalla=?')
 const sites=sql.prepare('INSERT INTO locales VALUES (?,?) ON CONFLICT(id) DO UPDATE SET nombre=excluded.nombre')
 const removeSite=sql.prepare('DELETE FROM locales WHERE id>=?')
 const removeTV=sql.prepare('DELETE FROM pantallas WHERE id=?')
 const removeControl=sql.prepare('DELETE FROM mandos WHERE pantalla=?')
 const all=t=>sql.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()
 const health={}
 function persist({db,rev,devices},action){
  sql.exec('BEGIN IMMEDIATE')
  try{
   up.run(rev)
   db.places.forEach((name,i)=>sites.run(i,name))
   const keep=new Set(db.tvs.map(t=>t.id))
   for(const {pantalla,huella} of all('dispositivos'))if(devices[pantalla]!==huella)removeControl.run(pantalla)
   for(const {id} of all('pantallas'))if(!keep.has(id)){
    drop.run(id);removeControl.run(id);removeTV.run(id)
   }
   for(const {id,place,name,model,rotation,...p} of db.tvs)tv.run(id,place,name,model,rotation,JSON.stringify(p))
   removeSite.run(db.places.length)
   sql.exec('DELETE FROM medios; DELETE FROM emisiones;')
   for(const m of db.media)media.run(m.id,m.name,m.type,m.url)
   for(const e of db.events)event.run(e.id,e.start,e.end,JSON.stringify(e))
   for(const {id} of db.tvs)if(devices[id])bind.run(id,devices[id]);else drop.run(id)
   log.run(Date.now(),action,rev)
   sql.exec('COMMIT')
  }catch(e){sql.exec('ROLLBACK');throw e}
 }
 if(!all('meta').length)persist({db:seed,rev:0,devices:{}},'Alta inicial')
 const db={
 places:all('locales').map(s=>s.nombre),
 tvs:all('pantallas').map(t=>({id:t.id,place:t.local_id,name:t.nombre,model:t.modelo,rotation:t.giro,...JSON.parse(t.programa)})),
 media:all('medios').map(m=>({id:m.id,name:m.nombre,type:m.tipo,url:m.url})),
 events:all('emisiones').map(e=>JSON.parse(e.programa))}
 const devices={}
 for(const d of all('dispositivos')){devices[d.pantalla]=d.huella;health[d.pantalla]={last:d.ultima_senal,error:d.error}}
 const controls=Object.fromEntries(all('mandos').map(row=>[row.pantalla,JSON.parse(row.ajustes)]))
 const setting=sql.prepare('INSERT OR REPLACE INTO mandos VALUES(?,?)')
 const setControl=(id,value)=>{setting.run(id,JSON.stringify(value));controls[id]=value}
 const getInventory=sql.prepare('SELECT datos FROM inventario WHERE pantalla=?')
 const putInventory=sql.prepare('INSERT OR REPLACE INTO inventario VALUES (?,?)')
 const pendingStmt=sql.prepare("SELECT 1 FROM inventario WHERE pantalla=? AND json_extract(datos,'$.pending.token') IS NOT NULL")
 const hasPending=id=>!!pendingStmt.get(id)
 const inventory=id=>JSON.parse(getInventory.get(id)?.datos||'{"files":[],"checked":0}')
 const report=(id,data)=>putInventory.run(id,JSON.stringify(data))
 const account=()=>sql.prepare('SELECT * FROM cuenta WHERE id=1').get()
 const setPassword=(inicio,sal,hash)=>sql.prepare('INSERT OR REPLACE INTO cuenta VALUES (1,?,?,?)').run(inicio,sal,hash)
 return {inventory,report,hasPending,account,setPassword,controls,setControl,state:{db,devices,rev:all('meta')[0].revision},health,persist,close:()=>sql.close(),ping:(id,last,error)=>{health[id]={last,error};ping.run(last,error,id)}}
}
