import type { IconoJuego, Juego } from '@apollo/schemas'
import { Link2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { srcSetImagenBanco } from '../../../../shared/lib/imagenBanco'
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
    <span className="grid min-w-0 gap-2 text-center">
      <img
        src={pieza.url}
        srcSet={srcSetImagenBanco(pieza.url)}
        sizes="(max-width: 639px) 10rem, 10rem"
        alt=""
        draggable={false}
        className="mx-auto h-24 w-full max-w-40 rounded-ds-control bg-ds-bg object-contain sm:h-32"
        referrerPolicy="no-referrer"
        onError={(event) => {
          event.currentTarget.hidden = true
        }}
      />
      {etiqueta}
    </span>
  )
}

function MarcaPareja({ indice, asignada }: { indice: number; asignada: boolean }) {
  return (
    <span
      className="ht18-marca-pareja"
      data-color={asignada ? indice % 3 : undefined}
      aria-hidden="true"
    >
      {indice + 1}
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

  function quitarPareja(origen: string) {
    setParejas((previo) => {
      const siguiente = { ...previo }
      delete siguiente[origen]
      return siguiente
    })
    setAviso('')
  }

  return (
    <ZonaJuego
      etiqueta="Emparejar"
      instrucciones="Toca un elemento y luego su pareja, o usa el asa para arrastrarlo. Toca una opción ya emparejada para deshacer la unión."
      onMover={emparejar}
    >
      <div className="ht18-avance">
        <p role="status">
          {asignadas.size} de {origenes.length} parejas asignadas
        </p>
        <progress aria-label="Parejas asignadas" value={asignadas.size} max={origenes.length} />
      </div>
      <div className="ht18-tablero-parejas">
        <div>
          <h3>Elementos</h3>
          <ul aria-label="Piezas" className="ht18-lista-parejas">
            {origenes.map(({ id, izquierda }, indice) => {
              const etiqueta = etiquetaPieza(izquierda, indice)
              const asignada = Boolean(parejas[id])
              return (
                <li key={id} data-asignada={asignada || undefined}>
                  <Elemento id={id} etiqueta={etiqueta}>
                    <span className="ht18-pareja">
                      <MarcaPareja indice={indice} asignada={asignada} />
                      <ContenidoPieza pieza={izquierda} etiqueta={etiqueta} />
                    </span>
                  </Elemento>
                </li>
              )
            })}
          </ul>
        </div>
        <div>
          <h3>Parejas</h3>
          <ul aria-label="Opciones" className="ht18-lista-parejas">
            {opciones.map(({ id, derecha }, indice) => {
              const etiqueta = etiquetaPieza(derecha, indice)
              const indiceAsignada = origenes.findIndex(
                ({ id: piezaId }) => piezaId === asignadas.get(id),
              )
              const pieza = origenes[indiceAsignada]
              return (
                <li key={id} data-asignada={!!pieza || undefined}>
                  <Destino
                    id={`${prefijoDestino}${id}`}
                    etiqueta={etiqueta}
                    descripcion={
                      pieza
                        ? `Emparejada con ${etiquetaPieza(pieza.izquierda, indiceAsignada)}`
                        : 'Sin emparejar'
                    }
                    alPulsarSinSeleccion={pieza ? () => quitarPareja(pieza.id) : undefined}
                  >
                    <span className="ht18-pareja">
                      {pieza ? (
                        <MarcaPareja indice={indiceAsignada} asignada />
                      ) : (
                        <span className="ht18-marca-pareja" aria-hidden="true">
                          <Link2 size={17} />
                        </span>
                      )}
                      <ContenidoPieza pieza={derecha} etiqueta={etiqueta} />
                    </span>
                  </Destino>
                </li>
              )
            })}
          </ul>
        </div>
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
