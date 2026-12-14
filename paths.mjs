import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {homedir} from 'node:os'
export const root=dirname(fileURLToPath(import.meta.url))
const hostinger=root.match(/^(.*?\/domains\/[^/]+)\/(?:hbuilds|nodejs)(?:\/|$)/)
const base=hostinger?hostinger[1]:homedir()
export const dir=process.env.MC_DATA?resolve(process.env.MC_DATA):join(base,'.mundo-comida-tv')
if(/\/(?:hbuilds|public_html)(?:\/|$)/.test(dir))throw Error('Elige una ubicación persistente y privada para MC_DATA.')
