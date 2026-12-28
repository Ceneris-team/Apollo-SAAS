// QA APO-515 R2: las pruebas nuevas del dev contra el código de la ronda 1 (1dd323e), sustituido en memoria. Deben fallar.
import {execFileSync} from 'node:child_process'
import base from '../../../../apps/client/vite.config.ts'
const V=['shared/hooks/useVigilanteSesion.ts','shared/lib/sesion.ts','features/certificados/CertificadoPage.tsx']
const viejo=f=>execFileSync('git',['show','1dd323e:apps/client/src/'+f],{encoding:'utf8'})
export default {...base,root:process.cwd(),plugins:[{name:'qa-sin-arreglo',enforce:'pre',load(id){const f=V.find(v=>id.replace(/\\/g,'/').split('?')[0].endsWith('/src/'+v));if(f)return viejo(f)+(f.endsWith('sesion.ts')&&f.includes('lib')?'\nexport const seInicioRedireccionSesion=()=>false\n':'')}},...(base.plugins??[])]}
