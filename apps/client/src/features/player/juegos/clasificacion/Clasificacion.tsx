import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ElementoJuego } from '@apollo/schemas'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { Destino, Elemento, ZonaJuego } from '../interaccion'
import { asignacionesGuardadas } from '../interaccion/asignaciones'

const prefijoColumna = 'columna:'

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
  const botones = useRef(new Map<string, HTMLButtonElement>())
  const focoPendiente = useRef<string | null>(null)
  const pendientes = juego.tarjetas.filter(({ id }) => !ubicaciones[id])

  useLayoutEffect(() => {
    if (focoPendiente.current !== null) {
      botones.current.get(focoPendiente.current)?.focus()
      focoPendiente.current = null
    }
  }, [ubicaciones])

  function tarjeta({ id, texto, icono }: ElementoJuego) {
    return (
      <li key={id}>
        <Elemento
          id={id}
          etiqueta={texto}
          refSeleccion={(boton) => {
            if (boton) botones.current.set(id, boton)
            else botones.current.delete(id)
          }}
        >
          <EtiquetaJuego texto={texto} icono={icono} />
        </Elemento>
      </li>
    )
  }

  return (
    <ZonaJuego
      etiqueta="Clasificación"
      restaurarFocoArrastre={false}
      onMover={(tarjetaId, destino) => {
        const columna = destino.slice(prefijoColumna.length)
        const opciones = juego.tarjetas.find(({ id }) => id === tarjetaId)?.opcionesIds
        if (opciones && !opciones.includes(columna)) {
          setAviso('Esta tarjeta no se puede colocar en esa columna. Elige otra opción.')
          return false
        }
        setAviso('')
        if (ubicaciones[tarjetaId] === columna) return
        if (botones.current.get(tarjetaId)?.parentElement?.contains(document.activeElement)) {
          focoPendiente.current = tarjetaId
        }
        setUbicaciones((previo) => ({ ...previo, [tarjetaId]: columna }))
      }}
    >
      <div className="ht18-avance">
        <p role="status">
          {juego.tarjetas.length - pendientes.length} de {juego.tarjetas.length} tarjetas
          clasificadas
        </p>
        <progress
          aria-label="Tarjetas clasificadas"
          value={juego.tarjetas.length - pendientes.length}
          max={juego.tarjetas.length}
        />
      </div>
      <div className="ht18-tablero-clasificacion">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Por clasificar</h3>
          <ul aria-label="Tarjetas" className="space-y-2">
            {pendientes.map(tarjeta)}
          </ul>
          {pendientes.length === 0 && (
            <p className="text-sm text-ds-text-secondary">Todas las tarjetas están clasificadas.</p>
          )}
        </div>
        <ul aria-label="Columnas" className="ht18-columnas-clasificacion">
          {juego.columnas.map(({ id, texto, icono }) => (
            <li key={id} className="rounded-ds-control bg-ds-secondary p-2">
              <Destino
                id={`${prefijoColumna}${id}`}
                etiqueta={texto}
                descripcion={`${juego.tarjetas.filter((pieza) => ubicaciones[pieza.id] === id).length} tarjetas`}
                contenidoInferior={
                  <ul aria-label={`Tarjetas en ${texto}`} className="mt-2 space-y-2 empty:mt-0">
                    {juego.tarjetas.filter((pieza) => ubicaciones[pieza.id] === id).map(tarjeta)}
                  </ul>
                }
              >
                <EtiquetaJuego texto={texto} icono={icono} />
              </Destino>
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
          className="curso-boton curso-boton-principal ht18-accion"
          type="button"
          disabled={pendientes.length > 0}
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
