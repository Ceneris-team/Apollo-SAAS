import { useEffect, useState } from 'react'
import { notify } from '../../../shared/lib/toast'
import type { FormEvent } from 'react'
import { ArrowRight, Monitor, Plus } from 'lucide-react'
import type {
  CapsulaDto,
  CapsulasDto,
  PantallaCapsulaDto,
} from '@apollo/shared/src/dtos/capsula.dto'
import { revisionCursoApi } from './revisionCursoApi'
import { Button } from '../../../shared/components/ui/Button'

type Edicion = PantallaCapsulaDto & { id?: string; titulo: string }
const vacia = (): Edicion => ({ titulo: '', texto: '', imagenUrl: '', imagenRequerida: false })
const campo = 'rounded-ds-control border border-ds-border bg-ds-surface p-2'
const boton = 'w-fit rounded-ds-control border border-ds-border px-3 py-2 disabled:opacity-50'

export function PantallasEdicion({
  cursoId,
  base,
  editable,
  onGuardar,
}: {
  cursoId: string
  base: string
  editable: boolean
  onGuardar: () => void
}) {
  const [datos, setDatos] = useState<CapsulasDto | null>(null)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [pantallaInicial, setPantallaInicial] = useState(() =>
    new URLSearchParams(window.location.search).get('pantalla'),
  )

  useEffect(() => {
    let vigente = true
    void revisionCursoApi<CapsulasDto>(cursoId, 'capsulas')
      .then((r) => {
        if (vigente) setDatos(r)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [cursoId])

  function editar(capsula: CapsulaDto, contenido: PantallaCapsulaDto) {
    setError('')
    setEdicion({ ...contenido, id: capsula.id, titulo: capsula.titulo })
  }

  useEffect(() => {
    if (!datos || !pantallaInicial) return
    const pantalla = datos.capsulas.find(
      (c) => c.id === pantallaInicial && c.tipo === 'DIAPOSITIVAS' && 'texto' in c.contenido,
    )
    if (pantalla) {
      document.getElementById(`pantalla-${pantalla.id}`)?.scrollIntoView?.({ block: 'center' })
      if (editable)
        setEdicion({
          ...(pantalla.contenido as PantallaCapsulaDto),
          id: pantalla.id,
          titulo: pantalla.titulo,
        })
    }
    setPantallaInicial(null)
  }, [datos, editable, pantallaInicial])

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!edicion || !datos || !editable || ocupado) return
    const { id, titulo, texto, imagenUrl, imagenRequerida } = edicion
    setOcupado(true)
    setError('')
    try {
      const siguiente = await revisionCursoApi<CapsulasDto>(
        cursoId,
        id ? `capsulas/${id}` : 'capsulas',
        id ? 'PATCH' : 'POST',
        {
          ...(id ? {} : { tipo: 'DIAPOSITIVAS' }),
          titulo,
          version: datos.version,
          pantalla: {
            texto,
            ...(imagenUrl?.trim() ? { imagenUrl: imagenUrl.trim() } : {}),
            imagenRequerida,
          },
        },
      )
      setDatos(siguiente)
      setEdicion(null)
      notify.success(id ? 'Pantalla actualizada correctamente' : 'Pantalla creada correctamente')
      onGuardar()
    } catch (err) {
      const detalle = err instanceof Error ? err.message : 'No se pudo guardar la pantalla.'
      setError(detalle)
      notify.error('No se pudo guardar la pantalla', { message: detalle })
    } finally {
      setOcupado(false)
    }
  }

  const pantallas =
    datos?.capsulas.filter((c) => c.tipo === 'DIAPOSITIVAS' && 'texto' in c.contenido) ?? []
  return (
    <section
      id="pantallas"
      className="grid gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Monitor className="size-9 rounded-ds-control bg-ds-accent-subtle p-2 text-ds-accent" />{' '}
          Pantallas propias
        </h2>
        {editable && !edicion && (
          <Button variante="outline" disabled={!datos} onClick={() => setEdicion(vacia())}>
            <Plus /> Agregar pantalla
          </Button>
        )}
      </header>
      <p className="text-sm text-ds-text-secondary">
        Agrega una pantalla y enlaza preguntas desde el{' '}
        <a className="text-ds-accent underline" href={`${base}/preguntas`}>
          banco de preguntas
        </a>
        .
      </p>
      {error && (
        <p role="alert" className="whitespace-pre-line">
          {error}
        </p>
      )}
      {datos && !pantallas.length && (
        <p className="text-sm text-ds-text-secondary">Aún no hay pantallas propias.</p>
      )}
      <ul className="space-y-2">
        {pantallas.map((p) => (
          <li
            key={p.id}
            id={`pantalla-${p.id}`}
            className="flex flex-wrap items-center gap-2 rounded-ds-control border border-ds-border bg-ds-bg p-3 text-sm"
          >
            <span className="rounded-ds-control bg-ds-accent-subtle px-2 py-1 text-ds-accent">
              {p.orden}
            </span>
            <span className="min-w-0 flex-1 break-words font-medium">{p.titulo}</span>
            <a
              className="inline-flex items-center gap-1 text-ds-accent hover:underline"
              href={`${base}/capsulas/${p.id}/pantalla`}
            >
              Ver pantalla <ArrowRight className="size-3" />
            </a>
            {editable && (
              <button
                className="text-ds-accent underline"
                type="button"
                onClick={() => editar(p, p.contenido as PantallaCapsulaDto)}
              >
                Editar
              </button>
            )}
          </li>
        ))}
      </ul>
      {edicion && editable && (
        <form onSubmit={(e) => void guardar(e)} className="grid gap-3">
          <label className="grid gap-1">
            Título
            <input
              required
              maxLength={120}
              className={campo}
              value={edicion.titulo}
              onChange={(e) => setEdicion({ ...edicion, titulo: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            Texto
            <textarea
              maxLength={5000}
              rows={4}
              className={campo}
              value={edicion.texto}
              onChange={(e) => setEdicion({ ...edicion, texto: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            URL de imagen
            <input
              type="url"
              maxLength={2048}
              className={campo}
              value={edicion.imagenUrl ?? ''}
              onChange={(e) => setEdicion({ ...edicion, imagenUrl: e.target.value })}
            />
          </label>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={!!edicion.imagenRequerida}
              onChange={(e) => setEdicion({ ...edicion, imagenRequerida: e.target.checked })}
            />
            Requerir imagen para publicar
          </label>
          <div className="flex gap-3">
            <button className={boton} disabled={ocupado} type="submit">
              Guardar pantalla
            </button>
            <button
              className={boton}
              type="button"
              disabled={ocupado}
              onClick={() => setEdicion(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
