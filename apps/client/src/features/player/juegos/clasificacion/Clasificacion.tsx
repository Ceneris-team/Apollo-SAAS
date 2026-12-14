import { useEffect, useState } from 'react'
import type { ElementoJuego } from '@apollo/schemas'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { Destino, Elemento, ZonaJuego } from '../interaccion'
import { asignacionesGuardadas } from '../interaccion/asignaciones'

export function Clasificacion({
  juego,
  onVerify,
  borrador,
  alCambiar,
}: {
  juego: { columnas: ElementoJuego[]; tarjetas: (ElementoJuego & { opcionesIds?: string[] })[] }
  onVerify?: (answers: { itemId: string; opcionId: string }[]) => void
  /** HU-47: tarjeta → columna que llevaba; se descarta lo que ya no existe. */
  borrador?: unknown
  alCambiar?: (ubicaciones: Partial<Record<string, string>>) => void
}) {
  const [ubicaciones, setUbicaciones] = useState<Partial<Record<string, string>>>(() =>
    asignacionesGuardadas(
      borrador,
      juego.tarjetas,
      juego.columnas.map(({ id }) => id),
    ),
  )
  useEffect(() => {
    alCambiar?.(ubicaciones)
  }, [ubicaciones, alCambiar])
  const [aviso, setAviso] = useState('')

  return (
    <ZonaJuego
      etiqueta="Clasificación"
      onMover={(tarjeta, columna) => {
        const opciones = juego.tarjetas.find(({ id }) => id === tarjeta)?.opcionesIds
        if (opciones && !opciones.includes(columna)) {
          setAviso('Esta tarjeta no se puede colocar en esa columna. Elige otra opción.')
          return false
        }
        setAviso('')
        setUbicaciones((previo) => ({ ...previo, [tarjeta]: columna }))
      }}
    >
      <div className="curso-columnas grid gap-4 md:grid-cols-2">
        <ul aria-label="Tarjetas" className="space-y-2">
          {juego.tarjetas.map(({ id, texto, icono }) => (
            <li key={id}>
              <Elemento id={id} etiqueta={texto}>
                <EtiquetaJuego texto={texto} icono={icono} />
              </Elemento>
              <p className="px-2 text-sm text-ds-text-secondary">
                {juego.columnas.find((columna) => columna.id === ubicaciones[id])?.texto ??
                  'Sin clasificar'}
              </p>
            </li>
          ))}
        </ul>
        <ul aria-label="Columnas" className="space-y-2">
          {juego.columnas.map(({ id, texto, icono }) => (
            <li key={id} className="rounded-ds-control bg-ds-secondary p-2">
              <Destino id={id} etiqueta={texto}>
                <EtiquetaJuego texto={texto} icono={icono} />
              </Destino>
              <ul aria-label={`Tarjetas en ${texto}`} className="space-y-1 px-2">
                {juego.tarjetas
                  .filter((tarjeta) => ubicaciones[tarjeta.id] === id)
                  .map((tarjeta) => (
                    <li key={tarjeta.id}>{tarjeta.texto}</li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
      {onVerify && (
        <button
          className="curso-boton curso-boton-principal w-fit"
          type="button"
          disabled={juego.tarjetas.some(({ id }) => !ubicaciones[id])}
          onClick={() =>
            onVerify(juego.tarjetas.map(({ id }) => ({ itemId: id, opcionId: ubicaciones[id]! })))
          }
        >
          Comprobar clasificación
        </button>
      )}
    </ZonaJuego>
  )
}
