import { useEffect, useState } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, CircleHelp, GripVertical } from 'lucide-react'
import type { CapsulaDto } from '@apollo/shared/src/dtos/capsula.dto'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { Button, IconButton } from '../../../shared/components/ui/Button'
import { notify } from '../../../shared/lib/toast'
import { ErrorApi, preguntasApi } from '../../preguntas/preguntas'

export function OrdenPreguntas({
  cursoId,
  capsulas,
  editable,
  base,
}: {
  cursoId: string
  capsulas: CapsulaDto[]
  editable: boolean
  base: string
}) {
  const [banco, setBanco] = useState<PreguntasDto>()
  const [orden, setOrden] = useState<string[]>([])
  const [grupo, setGrupo] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function aplicar(datos: PreguntasDto) {
    setBanco(datos)
    setOrden(datos.preguntas.map(({ id }) => id))
  }

  useEffect(() => {
    let vigente = true
    void preguntasApi<PreguntasDto>(cursoId)
      .then((datos) => {
        if (vigente) aplicar(datos)
      })
      .catch((fallo: Error) => {
        if (vigente) setError(fallo.message)
      })
    return () => {
      vigente = false
    }
  }, [cursoId])

  const porId = new Map(banco?.preguntas.map((p) => [p.id, p]))
  const ids = orden.filter((id) => {
    const p = porId.get(id)
    return p && p.segundo === null && (p.capsulaId ?? '') === grupo
  })
  const propias = capsulas.filter((c) => c.tipo === 'DIAPOSITIVAS' && 'texto' in c.contenido)
  const modificado = orden.some((id, i) => id !== banco?.preguntas[i]?.id)

  function mover(origen: number, destino: number) {
    if (
      !editable ||
      ocupado ||
      origen < 0 ||
      destino < 0 ||
      destino >= ids.length ||
      origen === destino
    )
      return
    const nuevos = arrayMove(ids, origen, destino)
    const anteriores = new Set(ids)
    let i = 0
    setOrden((actual) => actual.map((id) => (anteriores.has(id) ? nuevos[i++] : id)))
  }

  async function guardar() {
    if (!banco) return
    setOcupado(true)
    setError('')
    try {
      aplicar(
        await preguntasApi<PreguntasDto>(cursoId, 'orden', 'PUT', {
          version: banco.version,
          ids: orden,
        }),
      )
      notify.success('Orden de preguntas guardado')
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 409) {
        try {
          aplicar(await preguntasApi<PreguntasDto>(cursoId))
          setError('El banco cambió. Cargamos el orden actual para que puedas volver a editarlo.')
        } catch (recarga) {
          setError(recarga instanceof Error ? recarga.message : 'No se pudo recargar el banco.')
        }
      } else {
        setError(fallo instanceof Error ? fallo.message : 'No se pudo guardar el orden.')
      }
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section
      className="grid gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-5"
      aria-labelledby="orden-preguntas"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="orden-preguntas" className="flex items-center gap-2 font-semibold">
          <CircleHelp className="size-5 text-ds-accent" /> Orden de preguntas
        </h2>
        <Button asChild variante="outline">
          <a href={`${base}/preguntas`}>Banco de preguntas</a>
        </Button>
      </div>
      <p className="text-sm text-ds-text-secondary">
        Ordena las preguntas sueltas y las de cada pantalla. Las preguntas de video se muestran en
        el segundo configurado.
      </p>
      <label className="grid w-fit max-w-full gap-1 text-sm">
        Ubicación
        <select
          className="rounded-ds-control border border-ds-border bg-ds-bg p-2"
          value={grupo}
          onChange={(e) => setGrupo(e.target.value)}
        >
          <option value="">Preguntas sueltas</option>
          {propias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.titulo}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {!banco && !error && (
        <p role="status" className="text-sm">
          Cargando preguntas…
        </p>
      )}
      {banco && !ids.length && (
        <p className="text-sm text-ds-text-secondary">Esta sección aún no tiene preguntas.</p>
      )}
      <DndContext
        sensors={sensores}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          if (over) mover(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-2">
            {ids.map((id, i) => (
              <FilaPregunta
                key={id}
                pregunta={porId.get(id)!}
                indice={i}
                total={ids.length}
                editable={editable && !ocupado}
                mover={(paso) => mover(i, i + paso)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {modificado && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variante="ghost" disabled={ocupado} onClick={() => banco && aplicar(banco)}>
            Descartar
          </Button>
          <Button cargando={ocupado} onClick={() => void guardar()}>
            Guardar orden de preguntas
          </Button>
        </div>
      )}
    </section>
  )
}

function FilaPregunta({
  pregunta,
  indice,
  total,
  editable,
  mover,
}: {
  pregunta: PreguntaDto
  indice: number
  total: number
  editable: boolean
  mover: (paso: -1 | 1) => void
}) {
  const sortable = useSortable({ id: pregunta.id, disabled: !editable })
  return (
    <li
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className="relative flex items-center gap-2 rounded-ds-control border border-ds-border bg-ds-bg p-2"
    >
      {editable && (
        <button
          ref={sortable.setActivatorNodeRef}
          type="button"
          {...sortable.attributes}
          {...sortable.listeners}
          aria-label={`Arrastrar pregunta ${indice + 1}`}
          className="cursor-grab touch-none rounded p-2 active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      )}
      <span className="rounded bg-ds-accent-subtle px-2 py-1 text-xs text-ds-accent">
        {indice + 1}
      </span>
      <span className="min-w-0 flex-1 break-words text-sm">{pregunta.enunciado}</span>
      {editable && (
        <>
          <IconButton
            etiqueta={`Subir pregunta ${indice + 1}`}
            disabled={indice === 0}
            onClick={() => mover(-1)}
          >
            <ArrowUp />
          </IconButton>
          <IconButton
            etiqueta={`Bajar pregunta ${indice + 1}`}
            disabled={indice === total - 1}
            onClick={() => mover(1)}
          >
            <ArrowDown />
          </IconButton>
        </>
      )}
    </li>
  )
}
