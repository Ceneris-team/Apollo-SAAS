import type { DiapositivasDto } from '@apollo/shared/src/dtos/capsula.dto'
import { precargarApi } from '../../shared/lib/sesion'
import { anchosDisponibles, elegirAncho } from './zoom'

/**
 * DEF-183: la primera respuesta, ya leída. El visor empieza con ella en vez de dibujarse
 * vacío y volver a dibujarse: en un celular lento cada pasada cuesta unos 100 ms. Es solo
 * para el primer montaje al abrir el enlace; después el visor consulta como siempre.
 */
const VIDA_PRIMERA_MS = 10_000
const primeras = new Map<string, { datos: DiapositivasDto; en: number }>()

export function primeraRespuesta(cursoId: string, capsulaId: string) {
  const previa = primeras.get(`${cursoId}/${capsulaId}`)
  return previa && Date.now() - previa.en < VIDA_PRIMERA_MS ? previa.datos : undefined
}

export function olvidarPrimeraRespuesta(cursoId: string, capsulaId: string) {
  primeras.delete(`${cursoId}/${capsulaId}`)
}

/**
 * DEF-183 (HU-20 · CA1): con un enlace directo al visor, antes todo iba en fila
 * —descargar la app, comprobar la sesión, pedir las diapositivas y recién entonces
 * la imagen—, y con 4G lento la primera diapositiva pasaba de 3 s.
 *
 * Esto arranca en cuanto se ejecuta el paquete principal, sin esperar a que React
 * monte nada: pide los datos de la cápsula y, al llegar, la imagen de la primera
 * diapositiva. Las dos quedan en la caché del navegador (las imágenes son
 * inmutables), así que el visor las encuentra ya descargadas.
 *
 * Todo es «si se puede»: cualquier fallo se ignora y el visor pide lo suyo como
 * siempre. El permiso lo sigue comprobando la API en cada petición.
 */
export function precargarPrimeraDiapositiva(cursoId: string, capsulaId: string) {
  const url = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/diapositivas?desde=1&cantidad=6`
  void precargarApi(url)
    .then(async (r) => {
      if (!r.ok) return
      const datos = (await r.clone().json()) as DiapositivasDto
      if (datos.estado === 'LISTO')
        primeras.set(`${cursoId}/${capsulaId}`, { datos, en: Date.now() })
      const hoja = datos.diapositivas?.[0]
      if (datos.estado !== 'LISTO' || !hoja?.urls) return
      // La diapositiva se dibuja tan ancha como deja la ventana: el mismo ancho que
      // elegirá el visor al montarse.
      const ancho = elegirAncho(
        window.innerWidth,
        window.devicePixelRatio || 1,
        1,
        false,
        anchosDisponibles(hoja.urls, hoja.ancho),
      )
      const src = hoja.urls[ancho]
      if (!src) return
      const imagen = new Image()
      imagen.decoding = 'async'
      imagen.fetchPriority = 'high'
      imagen.src = src
    })
    .catch(() => {
      /* sin precarga: el visor pedirá los datos al montarse */
    })
}

/**
 * DEF-183: sin «?consulta=1» la cápsula se abre dentro de la ventana del curso, que
 * antes de mostrarla descargaba su pantalla y pedía dos consultas más, una detrás de
 * otra. Se lanzan ya, en paralelo con el resto.
 */
export function precargarCursoDelTrabajador(cursoId: string) {
  precargarApi('/api/mis-capacitaciones', { cache: 'no-store' })
  precargarApi(`/api/mis-capacitaciones/${cursoId}/capsulas`)
}
