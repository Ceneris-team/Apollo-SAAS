import { useMemo, useState } from 'react'
import { notify } from '../../shared/lib/toast'
import { Archive, Clapperboard, Plus, Trash2 } from 'lucide-react'
import type { PreguntaDto, PreguntasDto, TipoPregunta } from '@apollo/shared/src/dtos/pregunta.dto'
import { Button, IconButton } from '../../shared/components/ui/Button'
import { Alerta, Field } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { SelectorMomento } from './SelectorMomento'
import { TarjetaPregunta } from './TarjetaPregunta'
import {
  borradorDe,
  borradorVacio,
  cambiarTipo,
  cuerpo,
  ErrorApi,
  nuevaOpcion,
  opcionesVisibles,
  preguntasApi,
  REGLAS,
  TIPOS_PREGUNTA,
  validar,
  type Borrador,
  type CampoError,
} from './preguntas'

/**
 * CA1 de HU-26: formulario de la pregunta con vista previa en vivo.
 * CA2: si va dentro del video, se elige la cápsula y el momento mirando el video.
 */
export function EditorPregunta({
  cursoId,
  datos,
  pregunta,
  capsulaInicial,
  compacto = false,
  onCancelar,
  onGuardado,
  onConflicto,
}: {
  cursoId: string
  datos: PreguntasDto
  pregunta: PreguntaDto | null
  capsulaInicial?: string
  compacto?: boolean
  onCancelar: () => void
  onGuardado: (r: PreguntasDto) => void
  onConflicto: (e: unknown) => void
}) {
  const [b, setB] = useState<Borrador>(() => {
    if (pregunta) return borradorDe(pregunta)
    const nuevo = borradorVacio()
    return datos.capsulasVideo.some((c) => c.id === capsulaInicial)
      ? { ...nuevo, enVideo: true, capsulaId: capsulaInicial! }
      : nuevo
  })
  const [enviado, setEnviado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (parcial: Partial<Borrador>) => setB((x) => ({ ...x, ...parcial }))

  const otras = useMemo(
    () =>
      datos.preguntas
        .filter((p) => p.id !== pregunta?.id && p.capsulaId === b.capsulaId && p.segundo !== null)
        .map((p) => ({ id: p.id, segundo: p.segundo!, enunciado: p.enunciado })),
    [datos.preguntas, pregunta?.id, b.capsulaId],
  )
  const fragmento = datos.capsulasVideo.find((c) => c.id === b.capsulaId)
  /**
   * HU-25: una pregunta puede estar anclada a una pantalla propia o a una cápsula
   * de diapositivas del material (ahí la ancla la IA). Las dos van sin momento de
   * video, así que comparten el selector.
   */
  const pantallas = useMemo(
    () => [
      ...(datos.capsulasDiapositivas ?? []).map(({ id, titulo, desde, hasta }) => ({
        id,
        titulo: `${titulo} · ${hasta ? `diapositivas ${desde}–${hasta}` : `desde la diapositiva ${desde}`}`,
      })),
      ...(datos.capsulasPantalla ?? []).map(({ id, titulo }) => ({ id, titulo })),
    ],
    [datos.capsulasDiapositivas, datos.capsulasPantalla],
  )
  const etiquetaPantallas = datos.capsulasDiapositivas?.length
    ? 'En una diapositiva o pantalla'
    : 'En una pantalla propia'
  const errores = validar(
    b,
    otras.map((o) => o.segundo),
    fragmento,
  )
  const mostrar = (c: CampoError) => (enviado ? errores[c] : undefined)
  const multiple = b.tipo === 'OPCION_MULTIPLE'
  const sinVideo = !datos.capsulasVideo.length

  async function guardar() {
    setEnviado(true)
    setError('')
    const primero = (
      ['enunciado', 'opciones', 'correctas', 'explicacion', 'momento'] as CampoError[]
    ).find((c) => errores[c])
    if (primero) {
      document.getElementById(`pregunta-${primero}`)?.focus()
      notify.error('Revisa los campos de la pregunta', { message: errores[primero] })
      return
    }
    setGuardando(true)
    try {
      const r = pregunta
        ? await preguntasApi<PreguntasDto>(cursoId, pregunta.id, 'PUT', cuerpo(b, datos.version))
        : await preguntasApi<PreguntasDto>(cursoId, '', 'POST', cuerpo(b, datos.version))
      onGuardado(r)
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 409) onConflicto(e)
      else {
        const detalle = e instanceof Error ? e.message : 'No se pudo guardar la pregunta.'
        setError(detalle)
        notify.error('No se pudo guardar la pregunta', { message: detalle })
      }
    } finally {
      setGuardando(false)
    }
  }

  function marcarCorrecta(clave: string) {
    cambiar({
      opciones: b.opciones.map((o) =>
        multiple
          ? o.clave === clave
            ? { ...o, correcta: !o.correcta }
            : o
          : { ...o, correcta: o.clave === clave },
      ),
    })
  }

  return (
    <section
      aria-labelledby="titulo-editor"
      className={cn(!compacto && 'rounded-ds-card bg-ds-surface')}
    >
      {!compacto && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-border px-5 py-4">
          <div>
            <h2 id="titulo-editor" className="font-semibold text-ds-text">
              {pregunta ? `Editar pregunta ${pregunta.orden}` : 'Agregar pregunta'}
            </h2>
            <p className="mt-0.5 text-xs text-ds-text-secondary">
              {pregunta
                ? 'Los cambios se aplican al guardar.'
                : 'Se guardará al final del banco de la capacitación.'}
            </p>
          </div>
          {pregunta?.origen === 'IA' && (
            <span className="rounded-ds-control bg-ds-accent-subtle px-2.5 py-1 text-xs font-medium text-ds-accent">
              Generada por IA
            </span>
          )}
        </div>
      )}

      <div
        className={cn(
          'grid grid-cols-[minmax(0,1fr)] gap-6',
          compacto ? 'p-0' : 'p-5 lg:grid-cols-[minmax(0,1fr)_340px]',
        )}
      >
        <form
          className="flex min-w-0 flex-col gap-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void guardar()
          }}
        >
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ds-text">Tipo de pregunta</legend>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              role="radiogroup"
              aria-label="Tipo de pregunta"
            >
              {(Object.keys(TIPOS_PREGUNTA) as TipoPregunta[]).map((t) => {
                const info = TIPOS_PREGUNTA[t]
                const I = info.icono
                const activo = b.tipo === t
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    aria-label={info.nombre}
                    onClick={() => setB((x) => cambiarTipo(x, t))}
                    className={cn(
                      'flex flex-col gap-1.5 rounded-ds-card border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-accent/15',
                      activo
                        ? 'border-ds-accent bg-ds-accent-subtle/50'
                        : 'border-ds-border hover:border-ds-input-border hover:bg-ds-bg',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-ds-control [&_svg]:size-[18px]',
                        activo
                          ? 'bg-ds-accent text-white'
                          : 'bg-ds-secondary text-ds-text-secondary',
                      )}
                      aria-hidden
                    >
                      <I />
                    </span>
                    <span className="text-sm font-medium text-ds-text">{info.nombre}</span>
                    <span className="text-[12px] leading-snug text-ds-text-secondary">
                      {info.descripcion}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <Field
            id="pregunta-enunciado"
            label={b.tipo === 'VERDADERO_FALSO' ? 'Afirmación' : 'Enunciado'}
            error={mostrar('enunciado')}
          >
            <textarea
              id="pregunta-enunciado"
              data-autofocus
              className={cn(claseControl, 'h-auto min-h-[76px] resize-y py-2.5')}
              value={b.enunciado}
              maxLength={REGLAS.maxEnunciado}
              onChange={(e) => cambiar({ enunciado: e.target.value })}
              placeholder={
                b.tipo === 'VERDADERO_FALSO'
                  ? 'Ej. El arnés se revisa solo una vez al mes.'
                  : 'Ej. ¿Cuándo se debe revisar el arnés?'
              }
            />
          </Field>

          {b.tipo === 'VERDADERO_FALSO' ? (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-ds-text">
                La afirmación es…
              </legend>
              <div
                id="pregunta-correctas"
                tabIndex={-1}
                className="grid grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="La afirmación es"
              >
                {([true, false] as const).map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    role="radio"
                    aria-checked={b.esVerdadera === v}
                    onClick={() => cambiar({ esVerdadera: v })}
                    className={cn(
                      'h-11 rounded-ds-control border text-sm font-medium transition-colors',
                      b.esVerdadera === v
                        ? 'border-ds-active bg-ds-active-bg text-ds-active'
                        : 'border-ds-border text-ds-text hover:bg-ds-bg',
                    )}
                  >
                    {v ? 'Verdadera' : 'Falsa'}
                  </button>
                ))}
              </div>
              {mostrar('correctas') && (
                <p role="alert" className="mt-1.5 text-[12px] text-ds-danger">
                  {mostrar('correctas')}
                </p>
              )}
            </fieldset>
          ) : (
            <fieldset>
              <legend className="mb-1 text-[13px] font-medium text-ds-text">Opciones</legend>
              <p className="mb-2 text-[12px] text-ds-text-secondary">
                {multiple
                  ? 'Marca todas las correctas (al menos dos, y deja al menos una incorrecta).'
                  : 'Marca la opción correcta.'}
              </p>
              <ul id="pregunta-opciones" tabIndex={-1} className="flex flex-col gap-2">
                {b.opciones.map((o, i) => (
                  <li key={o.clave} className="flex items-center gap-2">
                    <label
                      className={cn(
                        'flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-ds-control border transition-colors',
                        o.correcta
                          ? 'border-ds-active bg-ds-active-bg'
                          : 'border-ds-border hover:bg-ds-bg',
                      )}
                      title={o.correcta ? 'Correcta' : 'Marcar como correcta'}
                    >
                      <input
                        type={multiple ? 'checkbox' : 'radio'}
                        name="pregunta-correcta"
                        checked={o.correcta}
                        onChange={() => marcarCorrecta(o.clave)}
                        className="size-4 accent-[var(--color-ds-active)]"
                        aria-label={`Opción ${'ABCDEF'[i]} correcta`}
                      />
                    </label>
                    <input
                      className={cn(claseControl, 'min-w-0 flex-1')}
                      value={o.texto}
                      maxLength={REGLAS.maxTextoOpcion}
                      placeholder={`Opción ${'ABCDEF'[i]}`}
                      aria-label={`Texto de la opción ${'ABCDEF'[i]}`}
                      onChange={(e) =>
                        cambiar({
                          opciones: b.opciones.map((x) =>
                            x.clave === o.clave ? { ...x, texto: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <IconButton
                      etiqueta={`Quitar la opción ${'ABCDEF'[i]}`}
                      disabled={
                        b.opciones.length <=
                        (multiple ? REGLAS.minOpciones + 1 : REGLAS.minOpciones)
                      }
                      onClick={() =>
                        cambiar({ opciones: b.opciones.filter((x) => x.clave !== o.clave) })
                      }
                    >
                      <Trash2 />
                    </IconButton>
                  </li>
                ))}
              </ul>
              {(mostrar('opciones') || mostrar('correctas')) && (
                <p role="alert" className="mt-1.5 text-[12px] text-ds-danger">
                  {mostrar('opciones') ?? mostrar('correctas')}
                </p>
              )}
              {b.opciones.length < REGLAS.maxOpciones && (
                <Button
                  variante="ghost"
                  className="mt-2 h-9"
                  onClick={() => cambiar({ opciones: [...b.opciones, nuevaOpcion()] })}
                >
                  <Plus />
                  Agregar opción
                </Button>
              )}
            </fieldset>
          )}

          <Field
            id="pregunta-explicacion"
            label="Explicación"
            error={mostrar('explicacion')}
            ayuda={
              !mostrar('explicacion') ? 'El trabajador la verá después de responder.' : undefined
            }
          >
            <textarea
              id="pregunta-explicacion"
              className={cn(claseControl, 'h-auto min-h-[76px] resize-y py-2.5')}
              value={b.explicacion}
              maxLength={REGLAS.maxExplicacion}
              onChange={(e) => cambiar({ explicacion: e.target.value })}
              placeholder="Ej. El arnés se revisa antes de cada uso para detectar cortes o costuras sueltas."
            />
          </Field>

          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ds-text">¿Dónde aparece?</legend>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              role="radiogroup"
              aria-label="Dónde aparece la pregunta"
            >
              {([false, true] as const).map((enVideo) => {
                const I = enVideo ? Clapperboard : Archive
                const activo = !b.enPantalla && b.enVideo === enVideo
                const bloqueado = enVideo && sinVideo
                return (
                  <button
                    key={String(enVideo)}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    aria-label={enVideo ? 'Dentro del video' : 'Solo en el banco'}
                    disabled={bloqueado}
                    onClick={() =>
                      cambiar(
                        enVideo
                          ? {
                              enVideo,
                              enPantalla: false,
                              capsulaId:
                                fragmento?.id ||
                                (datos.capsulasVideo.length === 1 ? datos.capsulasVideo[0].id : ''),
                            }
                          : { enVideo, enPantalla: false, capsulaId: '', segundo: null },
                      )
                    }
                    className={cn(
                      'flex items-start gap-3 rounded-ds-card border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                      activo
                        ? 'border-ds-accent bg-ds-accent-subtle/50'
                        : 'border-ds-border enabled:hover:bg-ds-bg',
                    )}
                  >
                    <I
                      className={cn(
                        'mt-0.5 size-[18px] shrink-0',
                        activo ? 'text-ds-accent' : 'text-ds-text-secondary',
                      )}
                      aria-hidden
                    />
                    <span>
                      <span className="block text-sm font-medium text-ds-text">
                        {enVideo ? 'Dentro del video' : 'Solo en el banco'}
                      </span>
                      <span className="block text-[12px] text-ds-text-secondary">
                        {enVideo
                          ? sinVideo
                            ? 'Crea primero una cápsula de video.'
                            : 'El video se pausa en el momento que elijas.'
                          : 'Queda disponible para la evaluación.'}
                      </span>
                    </span>
                  </button>
                )
              })}
              {!!pantallas.length && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={!!b.enPantalla}
                  className={cn(
                    'rounded-ds-card border p-3 text-left text-sm',
                    b.enPantalla ? 'border-ds-accent bg-ds-accent-subtle' : 'border-ds-border',
                  )}
                  onClick={() =>
                    cambiar({
                      enVideo: false,
                      enPantalla: true,
                      capsulaId: b.capsulaId || pantallas[0].id,
                      segundo: null,
                    })
                  }
                >
                  {etiquetaPantallas}
                </button>
              )}
            </div>
          </fieldset>

          {b.enPantalla && (
            <label id="pregunta-momento" className="grid gap-2 text-sm">
              {etiquetaPantallas}
              <select
                value={b.capsulaId}
                onChange={(e) => cambiar({ capsulaId: e.target.value })}
                className="rounded-ds-control border p-2"
              >
                <option value="">Selecciona una opción</option>
                {pantallas.map(({ id, titulo }) => (
                  <option key={id} value={id}>
                    {titulo}
                  </option>
                ))}
              </select>
              {mostrar('momento') && <span role="alert">{mostrar('momento')}</span>}
            </label>
          )}
          {b.enVideo && (
            <div
              id="pregunta-momento"
              tabIndex={-1}
              className="rounded-ds-control bg-ds-secondary p-4"
            >
              <SelectorMomento
                cursoId={cursoId}
                capsulas={datos.capsulasVideo}
                capsulaId={b.capsulaId}
                segundo={b.segundo}
                otras={otras}
                error={mostrar('momento')}
                onCambiar={(c) => cambiar(c)}
              />
            </div>
          )}

          {error && <Alerta>{error}</Alerta>}
          <div className="flex flex-wrap justify-end gap-3 border-t border-ds-border pt-4">
            <Button variante="secondary" onClick={onCancelar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              {pregunta ? 'Guardar cambios' : 'Guardar pregunta'}
            </Button>
          </div>
        </form>

        {!compacto && (
          <aside aria-label="Vista previa" className="lg:sticky lg:top-4 lg:self-start">
            <p className="mb-2 text-[13px] font-medium text-ds-text">Así la verá el trabajador</p>
            <div className="rounded-ds-control bg-ds-secondary p-3">
              <TarjetaPregunta
                modo="vista"
                pregunta={{
                  tipo: b.tipo,
                  enunciado: b.enunciado,
                  opciones: opcionesVisibles(b),
                  explicacion: b.explicacion,
                }}
              />
            </div>
            <p className="mt-2 text-[12px] text-ds-text-secondary">
              {b.enVideo && b.segundo !== null && fragmento
                ? `Aparecerá sobre el video «${fragmento.titulo}».`
                : b.enVideo
                  ? 'Elige el momento del video.'
                  : b.enPantalla
                    ? 'Aparecerá en la pantalla seleccionada.'
                    : 'Las respuestas correctas se resaltan solo aquí.'}
            </p>
          </aside>
        )}
      </div>
    </section>
  )
}
