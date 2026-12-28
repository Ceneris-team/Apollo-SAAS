// QA APO-515 R4: las pruebas nuevas del dev contra el código anterior al arreglo (73a787f), sustituido en memoria. Deben fallar.
import {execFileSync} from 'node:child_process'
import base from '../../../../apps/client/vite.config.ts'
const V=["shared/lib/sesion.ts","features/certificados/CertificadoPage.tsx"]
const viejo=f=>execFileSync('git',['show','73a787f:apps/client/src/'+f],{encoding:'utf8'})
export default {...base,root:process.cwd(),plugins:[{name:'qa-sin-arreglo',enforce:'pre',load(id){const f=V.find(v=>id.replace(/\\/g,'/').split('?')[0].endsWith('/src/'+v));if(f)return viejo(f)}},...(base.plugins??[])]}
