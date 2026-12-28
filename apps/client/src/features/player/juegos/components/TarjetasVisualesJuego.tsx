import type { GameContract } from '@apollo/schemas'
import { srcSetImagenBanco } from '../../../../shared/lib/imagenBanco'
import { TarjetaSoloTexto } from '../../../admin/capacitaciones/TarjetaSoloTexto'

function tarjetasVisualesJuego(activity: GameContract) {
  if (activity.templateId === 'document_viewer') return []
  const assets = activity.assets ?? {}
  const espacios = activity.espaciosImagen ?? []
  const tarjetas: {
    id: string
    descripcion: string
    imagenUrl?: string
    soloTexto?: boolean
  }[] = []
  const cubiertos = new Set<string>()

  for (const espacio of espacios) {
    if (Object.hasOwn(assets, espacio.id)) {
      tarjetas.push({
        id: espacio.id,
        descripcion: espacio.descripcion,
        imagenUrl: assets[espacio.id],
      })
      cubiertos.add(espacio.id)
    } else if (espacio.soloTexto) {
      tarjetas.push({
        id: espacio.id,
        descripcion: espacio.descripcion,
        soloTexto: true,
      })
      cubiertos.add(espacio.id)
    }
  }

  for (const [id, url] of Object.entries(assets)) {
    if (!cubiertos.has(id)) {
      tarjetas.push({ id, descripcion: id, imagenUrl: url })
    }
  }

  return tarjetas
}

/**
 * DEF-203: muestra las tarjetas de foto 4:3 (y tarjetas solo texto) asignadas a un juego,
 * tanto en GameEngine (vista previa y juegos estándar) como en TemporizadoServidor (Verdadero o Falso).
 */
export function TarjetasVisualesJuego({ activity }: { activity: GameContract }) {
  const tarjetas = tarjetasVisualesJuego(activity)
  if (tarjetas.length === 0) return null

  return (
    <section
      aria-label="Imágenes de la actividad"
      className="mb-4 grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      {tarjetas.map((tarjeta) => (
        <figure
          key={tarjeta.id}
          className="min-w-0 rounded-ds-control border border-ds-border bg-ds-surface"
        >
          {tarjeta.imagenUrl ? (
            <div className="aspect-[4/3] w-full overflow-hidden rounded-t-ds-control bg-ds-surface-subtle">
              <img
                src={tarjeta.imagenUrl}
                srcSet={srcSetImagenBanco(tarjeta.imagenUrl)}
                sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                alt={tarjeta.descripcion}
                className="size-full object-cover"
              />
            </div>
          ) : (
            <TarjetaSoloTexto descripcion={tarjeta.descripcion} />
          )}
          {tarjeta.imagenUrl && tarjeta.descripcion !== tarjeta.id && (
            <figcaption className="px-3 py-2 text-xs text-ds-text-secondary">
              {tarjeta.descripcion}
            </figcaption>
          )}
        </figure>
      ))}
    </section>
  )
}
