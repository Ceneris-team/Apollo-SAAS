import { lazy, type ComponentType } from 'react'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import type { CursoModulosPage } from './CursoModulosPage'

type Pagina = ComponentType<Parameters<typeof CursoModulosPage>[0]>

const descargar = () => import('./CursoModulosPage').then((m) => m.CursoModulosPage)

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

/**
 * DEF-183 (HU-20 · CA1): con `lazy`, aunque la pantalla ya estuviera descargada, React
 * pintaba antes «Cargando…» y con un celular lento eso costaba unos 0,35 s. En un enlace
 * directo se espera su descarga (ya en curso desde index.html) y se monta sin pasar por ahí.
 *
 * En una pestaña nueva tampoco hay usuario guardado: se recoge aquí la sesión que index.html
 * ya pidió, para no pintar antes «Verificando tu sesión…». La app la vuelve a comprobar.
 */
export async function prepararCursoDirecto() {
  let montada = false
  await Promise.race([
    Promise.all([
      descargar().then((pagina) => {
        if (!montada) paginaCurso.Pagina = pagina
      }),
      obtenerUsuarioSesion() ? undefined : apiFetch('/api/auth/me'),
    ]).catch(() => undefined),
    new Promise((resolver) => setTimeout(resolver, ESPERA_MAXIMA_MS)),
  ])
  montada = true
}
