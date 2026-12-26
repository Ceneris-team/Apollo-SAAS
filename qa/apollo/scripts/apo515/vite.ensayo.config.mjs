// QA APO-515: ensayo de las correcciones sugeridas. Se aplican en memoria al compilar y la salida va fuera del repo; no cambia ningún archivo del producto.
import base from '../../../../apps/client/vite.config.ts'
const CAMBIOS={
 'lib/sesion.ts':[[`    const renovar = () =>
      fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).then((respuesta) => {
        if (!respuesta.ok) return false
        versionSesion += 1
        return true
      })`,`    // DEF-235: una sola renovación entre todas las pestañas; si otra ya renovó, se usa su cookie.
    const pedir = async () => {
      const vigente = await fetch('/api/auth/me', { credentials: 'include' })
      if (!vigente.ok && vigente.status !== 401) return false
      if (!vigente.ok && !(await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })).ok) return false
      versionSesion += 1
      return true
    }
    const renovar = () => (navigator.locks ? navigator.locks.request('apollo-renovar-sesion', pedir) : pedir())`],['function renovarSesion()','export function renovarSesion()']],
 'certificados/CertificadoPage.tsx':[["import { apiFetch, obtenerUsuarioSesion }","import { apiFetch, obtenerUsuarioSesion, renovarSesion }"],["const solicitar = documento && obtenerUsuarioSesion() ? apiFetch : fetch",`const conRenovacion = async (url: string, init?: RequestInit) => {
      const r = await fetch(url, init)
      return r.status === 401 && (await renovarSesion()) ? fetch(url, init) : r
    }
    const solicitar = !documento ? fetch : obtenerUsuarioSesion() ? apiFetch : conRenovacion`]],
 'hooks/useVigilanteSesion.ts':[["if (respuesta.status === 401) return",`if (respuesta.status === 401) return
        if (respuesta.status === 403 && /suspendida|desactivado/i.test(String((await respuesta.clone().json().catch(() => null))?.message))) return`]]}
export default {...base,root:process.cwd(),build:{...base.build,outDir:process.env.QA_TMP+'/ensayo-dist',emptyOutDir:true},plugins:[{name:'qa-ensayo',enforce:'pre',transform(c,id){const a=Object.keys(CAMBIOS).find(k=>id.replace(/\\/g,'/').endsWith(k));if(!a)return;let s=c.replace(/\r\n/g,'\n');for(const [de,por] of CAMBIOS[a]){if(!s.includes(de))throw Error('no se encontró el texto en '+a);s=s.replace(de,()=>por)}return s}},...(base.plugins??[])]}
