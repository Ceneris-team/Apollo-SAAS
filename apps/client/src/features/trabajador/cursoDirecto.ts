import { lazy, type ComponentType } from 'react'
import type {
  CapsulasDeMiCapacitacionDto,
  MisCapacitacionesDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch, obtenerUsuarioSesion, precargarApi } from '../../shared/lib/sesion'
import type { VisorDiapositivasPage } from '../diapositivas/VisorDiapositivasPage'
import type { CursoModulosPage } from './CursoModulosPage'

type Pagina = ComponentType<Parameters<typeof CursoModulosPage>[0]>
type Visor = ComponentType<Parameters<typeof VisorDiapositivasPage>[0]>

const descargar = () => import('./CursoModulosPage').then((m) => m.CursoModulosPage)
const descargarVisor = () =>
  import('../diapositivas/VisorDiapositivasPage').then((m) => m.VisorDiapositivasPage)

/** Tope de la espera: si la red va peor, la app arranca igual y muestra «Cargando…». */
const ESPERA_MAXIMA_MS = 1500

/**
 * Pantalla del curso. Es un objeto y no una variable suelta para que `prepararCursoDirecto`
 * pueda cambiarla antes del primer render; después no cambia, porque React volvería a
 * montar el visor desde cero.
 */
export const paginaCurso: { Pagina: Pagina } = {
  Pagina: lazy(() => descargar().then((pagina) => ({ default: pagina }))),
}

/** El visor dentro de la ventana del curso: mismo motivo y misma regla que `paginaCurso`. */
export const visorCurso: { Visor: Visor } = {
  Visor: lazy(() => descargarVisor().then((visor) => ({ default: visor }))),
}

/**
 * Datos del curso que index.html ya pidió. Con ellos la pantalla se dibuja de una vez, sin
 * pasar antes por «Cargando la capacitación…». Sirven solo para el primer montaje.
 */
export const datosCurso: {
  actual?: {
    cursoId: string
    recorrido: CapsulasDeMiCapacitacionDto
    mias: MisCapacitacionesDto
  }
} = {}

async function leerPrecarga<T>(url: string) {
  const r = await precargarApi(url)
  return r.ok ? ((await r.clone().json()) as T) : undefined
}

async function recogerDatos(cursoId: string) {
  const [recorrido, mias] = await Promise.all([
    leerPrecarga<CapsulasDeMiCapacitacionDto>(`/api/mis-capacitaciones/${cursoId}/capsulas`),
    leerPrecarga<MisCapacitacionesDto>('/api/mis-capacitaciones'),
  ])
  return recorrido && mias ? { cursoId, recorrido, mias } : undefined
}

/**
 * DEF-183 (HU-20 · CA1): con `lazy`, aunque la pantalla ya estuviera descargada, React
 * pintaba antes «Cargando…» y con un celular lento eso costaba unos 0,35 s. En un enlace
 * directo se espera su descarga (ya en curso desde index.html) y se monta sin pasar por ahí.
 *
 * En una pestaña nueva tampoco hay usuario guardado: se recoge aquí la sesión que index.html
 * ya pidió, para no pintar antes «Verificando tu sesión…». La app la vuelve a comprobar.
 */
export async function prepararCursoDirecto(cursoId?: string) {
  let montada = false
  await Promise.race([
    Promise.all([
      descargar().then((pagina) => {
        if (!montada) paginaCurso.Pagina = pagina
      }),
      descargarVisor().then((visor) => {
        if (!montada) visorCurso.Visor = visor
      }),
      // Sin estos datos no pasa nada: la pantalla los pide como siempre.
      cursoId &&
        recogerDatos(cursoId)
          .then((datos) => {
            if (!montada) datosCurso.actual = datos
          })
          .catch(() => undefined),
      obtenerUsuarioSesion() ? undefined : apiFetch('/api/auth/me'),
      // La primera diapositiva se ve en la pantalla de carga: montar la app antes de que se
      // pinte la retrasaría, porque las dos cosas compiten por el procesador.
      (window as Window & { __apolloPrimera?: Promise<unknown> }).__apolloPrimera,
    ]).catch(() => undefined),
    new Promise((resolver) => setTimeout(resolver, ESPERA_MAXIMA_MS)),
  ])
  montada = true
}
