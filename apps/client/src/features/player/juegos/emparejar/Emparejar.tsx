import type { IconoJuego, Juego } from '@apollo/schemas'
import { Link2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { asignacionesGuardadas } from '../interaccion/asignaciones'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { Destino, Elemento, ZonaJuego } from '../interaccion'

type Pieza = Extract<Juego, { tipo: 'emparejar' }>['pares'][number]['izquierda'] & {
  icono?: IconoJuego
}
type Origen = { id: string; izquierda: Pieza; opcionesIds?: string[] }
const prefijoDestino = 'pareja:'

const etiquetaPieza = (pieza: Pieza, indice: number) =>
  pieza.tipo === 'texto' ? pieza.texto : (pieza.textoAlternativo ?? `Imagen ${indice + 1}`)

function ContenidoPieza({ pieza, etiqueta }: { pieza: Pieza; etiqueta: string }) {
  return pieza.tipo === 'texto' ? (
    <EtiquetaJuego texto={pieza.texto} icono={pieza.icono} />
  ) : (
    <span className="grid gap-1">
      <img
        src={pieza.url}
        alt=""
        draggable={false}
        className="h-16 max-w-full object-contain"
        onError={(event) => {
          event.currentTarget.hidden = true
        }}
      />
      {etiqueta}
    </span>
  )
}

function MarcaPareja({ indice }: { indice: number }) {
  return (
    <span className="ht18-marca-pareja" data-color={indice % 3} aria-hidden="true">
      {String.fromCharCode(65 + indice)}
    </span>
  )
}

export function Emparejar({
  juego,
  onVerify,
  borrador,
  alCambiar,
}: {
  juego:
    | Extract<Juego, { tipo: 'emparejar' }>
    | {
        pares: Origen[]
        opciones: { id: string; derecha: Pieza }[]
      }
  onVerify?: (answers: { itemId: string; opcionId: string }[]) => void
  /** HU-47: parejas que llevaba (origen → destino). */
  borrador?: unknown
  alCambiar?: (parejas: Partial<Record<string, string>>) => void
}) {
  const origenes: Origen[] = juego.pares
  const opciones =
    'opciones' in juego ? juego.opciones : [...juego.pares.slice(1), ...juego.pares.slice(0, 1)]
  const [parejas, setParejas] = useState<Partial<Record<string, string>>>(() => {
    const usados = new Set<string>()
    // Cada destino recibe una sola pieza.
    return Object.fromEntries(
      Object.entries(
        asignacionesGuardadas(
          borrador,
          origenes,
          opciones.map(({ id }) => id),
        ),
      ).filter(([, destino]) => !usados.has(destino!) && usados.add(destino!)),
    )
  })
  const [aviso, setAviso] = useState('')
  useEffect(() => {
    alCambiar?.(parejas)
  }, [parejas, alCambiar])
  const asignadas = new Map(Object.entries(parejas).map(([origen, destino]) => [destino, origen]))

  function emparejar(id: string, destinoInteraccion: string): false | void {
    const destino = destinoInteraccion.slice(prefijoDestino.length)
    const origen = origenes.find((pieza) => pieza.id === id)
    const opcion = opciones.find((pieza) => pieza.id === destino)
    if (!origen || !opcion) return false
    if (origen.opcionesIds && !origen.opcionesIds.includes(destino)) {
      setAviso('Esta pieza no se puede colocar en ese destino. Elige otra opción.')
      return false
    }
    setAviso('')
    setParejas((previo) => {
      const siguiente = { ...previo, [id]: destino }
      const idDesplazada = Object.keys(previo).find(
        (clave) => clave !== id && previo[clave] === destino,
      )
      if (!idDesplazada) return siguiente
      const anterior = previo[id]
      const permitidos = origenes.find((pieza) => pieza.id === idDesplazada)?.opcionesIds
      if (anterior && (!permitidos || permitidos.includes(anterior)))
        siguiente[idDesplazada] = anterior
      else delete siguiente[idDesplazada]
      return siguiente
    })
  }

  return (
    <ZonaJuego etiqueta="Emparejar" onMover={emparejar}>
      <div className="curso-columnas grid gap-4 md:grid-cols-2">
        <ul aria-label="Piezas" className="space-y-2">
          {origenes.map(({ id, izquierda }, indice) => {
            const etiqueta = etiquetaPieza(izquierda, indice)
            return (
              <li key={id}>
                <Elemento id={id} etiqueta={etiqueta}>
                  <span className="ht18-pareja">
                    <MarcaPareja indice={indice} />
                    <ContenidoPieza pieza={izquierda} etiqueta={etiqueta} />
                  </span>
                </Elemento>
              </li>
            )
          })}
        </ul>
        <ul aria-label="Opciones" className="space-y-2">
          {opciones.map(({ id, derecha }, indice) => {
            const etiqueta = etiquetaPieza(derecha, indice)
            const indiceAsignada = origenes.findIndex(
              ({ id: piezaId }) => piezaId === asignadas.get(id),
            )
            const pieza = origenes[indiceAsignada]
            return (
              <li key={id} className="ht18-opcion-pareja" data-asignada={!!pieza || undefined}>
                <Destino
                  id={`${prefijoDestino}${id}`}
                  etiqueta={etiqueta}
                  descripcion={
                    pieza
                      ? `Emparejada con ${etiquetaPieza(pieza.izquierda, indiceAsignada)}`
                      : 'Sin emparejar'
                  }
                >
                  <span className="ht18-pareja ht18-pareja-destino">
                    <ContenidoPieza pieza={derecha} etiqueta={etiqueta} />
                    {pieza ? (
                      <MarcaPareja indice={indiceAsignada} />
                    ) : (
                      <Link2 size={17} aria-hidden="true" />
                    )}
                  </span>
                </Destino>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="text-sm text-ds-text-secondary">
        {asignadas.size} de {origenes.length} parejas asignadas
      </p>
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
      {onVerify && (
        <button
          className="curso-boton curso-boton-principal w-fit"
          type="button"
          disabled={juego.pares.some(({ id }) => !parejas[id])}
          onClick={() =>
            onVerify(juego.pares.map(({ id }) => ({ itemId: id, opcionId: parejas[id]! })))
          }
        >
          Comprobar parejas
        </button>
      )}
    </ZonaJuego>
  )
}
