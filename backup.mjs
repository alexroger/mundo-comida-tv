import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir} from './paths.mjs'
const out=dir+'-backup-'+Date.now()
mkdirSync(out,{mode:0o700})
const db=new DatabaseSync(join(dir,'mundo.sqlite'),{readOnly:true})
await backup(db,join(out,'mundo.sqlite'))
db.close()
const copy=new DatabaseSync(join(out,'mundo.sqlite'),{readOnly:true})
for(const {id} of copy.prepare("SELECT id FROM medios WHERE id LIKE 'u%'").all()){
 if(!/^u[a-z0-9]+$/.test(id))throw Error('Nombre no válido')
 for(const suffix of ['','.type'])copyFileSync(join(dir,id+suffix),join(out,id+suffix))
}
console.log(out,copy.prepare('PRAGMA integrity_check').get())
copy.close()
