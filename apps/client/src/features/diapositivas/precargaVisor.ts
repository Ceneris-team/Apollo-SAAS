import type { DiapositivasDto } from '@apollo/shared/src/dtos/capsula.dto'
import { precargarApi } from '../../shared/lib/precargaApi'
import { anchosDisponibles, elegirAncho } from './zoom'

/**
 * DEF-183 (HU-20 · CA1): con un enlace directo al visor, antes todo iba en fila
 * —descargar la app, comprobar la sesión, pedir las diapositivas y recién
 * entonces la imagen—, y con 4G lento la primera diapositiva pasaba de 3 s.
 *
 * Esto arranca en cuanto se ejecuta el paquete principal: pide los datos de la
 * cápsula y, al llegar, la imagen de la primera diapositiva, sin esperar a que
 * React monte el visor. Las dos quedan en la caché del navegador (las imágenes
 * son inmutables), así que el visor las encuentra ya descargadas.
 *
 * Todo es «si se puede»: cualquier fallo se ignora y el visor pide lo suyo como
 * siempre. El permiso lo sigue comprobando la API en cada petición.
 */
export function precargarPrimeraDiapositiva(cursoId: string, capsulaId: string) {
  const url = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/diapositivas?desde=1&cantidad=6`
  const respuesta = precargarApi(url)
  if (!respuesta) return
  void respuesta
    .then(async (r) => {
      if (!r.ok) return
      const datos = (await r.clone().json()) as DiapositivasDto
      const hoja = datos.diapositivas?.[0]
      if (datos.estado !== 'LISTO' || !hoja?.urls) return
      // El visor suelto ocupa toda la ventana, así que la diapositiva se dibuja
      // tan ancha como ella: el mismo ancho que elegirá al montarse.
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
