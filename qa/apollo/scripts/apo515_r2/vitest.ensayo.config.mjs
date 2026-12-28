// QA APO-515 R2: pruebas del dev con el ensayo de la corrección sugerida para DEF-238 y DEF-239, en memoria (no toca el código del repo).
import base from '../../../../apps/client/vite.config.ts'
const C={'shared/lib/sesion.ts':[
 // DEF-238: «redirigirSesion: false» solo evita redirigir el 401; los bloqueos y la clave temporal (403) siguen el flujo normal.
 ["} else if (redirigirSesion && renovacion?.status === 403) {\n      respuesta = renovacion\n    }","} else if (renovacion?.status === 403 || (renovacion?.status ?? 0) >= 500) {\n      respuesta = renovacion!\n    } else if (versionSolicitud === versionSesion && !renovacion) {\n      throw new TypeError('No se pudo renovar la sesión')\n    }"],
 ["if (redirigirSesion && (respuesta.status === 401 || respuesta.status === 403)) {","if ((redirigirSesion && respuesta.status === 401) || respuesta.status === 403) {"]],
 'features/certificados/CertificadoPage.tsx':[["if (respuesta.status === 404) return { error: 'no-encontrado' } as const","if (seInicioRedireccionSesion(respuesta)) return undefined\n        if (respuesta.status === 404) return { error: 'no-encontrado' } as const"],["import { apiFetch, obtenerUsuarioSesion }","import { apiFetch, obtenerUsuarioSesion, seInicioRedireccionSesion }"]]}
 // El simulacro de la prueba no trae seInicioRedireccionSesion: hay que añadirla (el dev también).
C['features/certificados/CertificadoPage.test.tsx']=[["obtenerUsuarioSesion: vi.fn(),","obtenerUsuarioSesion: vi.fn(),\n  seInicioRedireccionSesion: vi.fn(() => false),"]]
export default {...base,root:process.cwd(),plugins:[{name:'qa-ensayo',enforce:'pre',transform(c,id){const f=Object.keys(C).find(k=>id.replace(/\\/g,'/').split('?')[0].endsWith('/src/'+k));if(!f)return;c=c.replace(/\r\n/g,'\n');for(const [a,b] of C[f]){if(!c.includes(a))throw Error('no se encontró en '+f+': '+a);c=c.replace(a,()=>b)}return c}},...(base.plugins??[])]}
