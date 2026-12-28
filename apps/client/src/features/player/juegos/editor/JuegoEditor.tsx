import { useId } from 'react'
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react'
import { iconosJuego, puntajeMaximoJuego } from '@apollo/schemas'
import { srcSetImagenBanco } from '../../../../shared/lib/imagenBanco'
import { Button } from '../../../../shared/components/ui/Button'
import { claseControl } from '../../../../shared/components/ui/estilos'
import {
  moverElemento,
  nuevoElemento,
  nuevoItem,
  nuevoPaso,
  plantillasJuego,
  type Elemento,
  type Item,
  type JuegoDraft,
  type Paso,
} from './juegoDraft'

type Props = { juego: JuegoDraft; onChange: (juego: JuegoDraft) => void; lectura: boolean }
const panel = 'grid min-w-0 gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5'
const input = `${claseControl} min-h-11 w-full min-w-0`
const campo = 'grid min-w-0 gap-1.5 text-sm font-medium text-ds-text'
const iconoEtiqueta = 'text-xs text-ds-text-secondary'
const nombresIcono: Record<Elemento['icono'] & string, string> = {
  'hard-hat': 'Casco',
  headphones: 'Protección auditiva',
  glasses: 'Gafas',
  eye: 'Vista',
  hand: 'Mano',
  ear: 'Oído',
  'shield-check': 'Seguridad',
  lock: 'Candado',
  power: 'Encendido',
  zap: 'Electricidad',
  'zap-off': 'Sin energía',
  'triangle-alert': 'Advertencia',
  'circle-check': 'Correcto',
  'circle-x': 'Incorrecto',
  'file-text': 'Documento',
  wrench: 'Herramienta',
}

function Texto({
  etiqueta,
  valor,
  cambiar,
  multilinea = false,
}: {
  etiqueta: string
  valor: string
  cambiar: (s: string) => void
  multilinea?: boolean
}) {
  const id = useId()
  return (
    <label htmlFor={id} className={campo}>
      {etiqueta}
      {multilinea ? (
        <textarea
          id={id}
          rows={3}
          className={`${input} resize-y py-2`}
          value={valor}
          onChange={(e) => cambiar(e.target.value)}
        />
      ) : (
        <input id={id} className={input} value={valor} onChange={(e) => cambiar(e.target.value)} />
      )}
    </label>
  )
}

function ImagenPieza({
  elemento,
  cambiar,
}: {
  elemento: Elemento
  cambiar: (e: Elemento) => void
}) {
  const url = elemento.imagenUrl ?? ''
  const valida = /^https?:\/\//i.test(url) || (url.startsWith('/') && !url.startsWith('//'))
  return (
    <div className="grid gap-2">
      <Texto
        etiqueta="URL de imagen (opcional)"
        valor={url}
        cambiar={(imagenUrl) => cambiar({ ...elemento, imagenUrl: imagenUrl || undefined })}
      />
      {valida && (
        <img
          key={url}
          src={url}
          srcSet={srcSetImagenBanco(url)}
          sizes="(max-width: 639px) 100vw, 24rem"
          alt={elemento.texto || 'Vista previa de la imagen'}
          referrerPolicy="no-referrer"
          className="h-24 w-full rounded-ds-control border border-ds-border bg-ds-bg object-contain"
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
        />
      )}
      <p className="text-xs text-ds-text-secondary">
        El texto identifica la imagen y sirve como descripción accesible.
      </p>
    </div>
  )
}

function Icono({ elemento, cambiar }: { elemento: Elemento; cambiar: (e: Elemento) => void }) {
  return (
    <label className={`${campo} ${iconoEtiqueta}`}>
      Icono (opcional)
      <select
        className={input}
        value={elemento.icono ?? ''}
        onChange={(e) => {
          const { icono: anterior, ...resto } = elemento
          void anterior
          cambiar(e.target.value ? { ...resto, icono: e.target.value as Elemento['icono'] } : resto)
        }}
      >
        <option value="">Sin icono</option>
        {iconosJuego.map((i) => (
          <option key={i} value={i}>
            {nombresIcono[i]}
          </option>
        ))}
      </select>
    </label>
  )
}

function Acciones({
  indice,
  total,
  mover,
  eliminar,
  etiqueta,
}: {
  indice: number
  total: number
  mover: (paso: -1 | 1) => void
  eliminar: () => void
  etiqueta: string
}) {
  return (
    <div className="flex shrink-0 flex-wrap gap-1">
      <Button
        variante="outline"
        className="h-11 w-11 p-0"
        aria-label={`Subir ${etiqueta}`}
        disabled={indice === 0}
        onClick={() => mover(-1)}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        variante="outline"
        className="h-11 w-11 p-0"
        aria-label={`Bajar ${etiqueta}`}
        disabled={indice === total - 1}
        onClick={() => mover(1)}
      >
        <ArrowDown aria-hidden />
      </Button>
      <Button
        variante="outline"
        className="h-11 w-11 p-0 text-ds-danger"
        aria-label={`Eliminar ${etiqueta}`}
        onClick={eliminar}
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  )
}

function Explicacion({ paso, cambiar }: { paso: Paso; cambiar: (e: string) => void }) {
  return (
    <Texto
      etiqueta="Explicación de la respuesta correcta (obligatoria)"
      valor={paso.explanation}
      cambiar={cambiar}
      multilinea
    />
  )
}

function reemplazar<T>(lista: T[], indice: number, valor: T) {
  return lista.map((e, i) => (i === indice ? valor : e))
}

function OrdenEditor({
  juego,
  onChange,
  lectura,
}: Props & { juego: Extract<JuegoDraft, { templateId: 'drag_drop_blocks' }> }) {
  const steps = juego.data.steps
  const cambiar = (lista: Paso[]) => onChange({ ...juego, data: { ...juego.data, steps: lista } })
  return (
    <section className="grid gap-3" aria-label="Secuencia correcta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Secuencia correcta</h2>
          <p className="text-sm text-ds-text-secondary">
            Ordena de arriba hacia abajo los 3 a 10 pasos. El juego los mezclará al iniciar.
          </p>
        </div>
        {!lectura && (
          <Button
            variante="outline"
            disabled={steps.length >= 10}
            onClick={() => cambiar([...steps, nuevoPaso()])}
          >
            <Plus /> Agregar paso
          </Button>
        )}
      </div>
      {steps.map((step, indice) => (
        <article key={step.id} className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Posición {indice + 1}</h3>
            {!lectura && (
              <Acciones
                indice={indice}
                total={steps.length}
                etiqueta={`paso ${indice + 1}`}
                mover={(n) => cambiar(moverElemento(steps, indice, n))}
                eliminar={() => cambiar(steps.filter((_, i) => i !== indice))}
              />
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)]">
            <Texto
              etiqueta={`Texto del paso ${indice + 1}`}
              valor={step.texto}
              cambiar={(texto) => cambiar(reemplazar(steps, indice, { ...step, texto }))}
            />
            <Icono
              elemento={step}
              cambiar={(e) =>
                cambiar(reemplazar(steps, indice, { ...e, explanation: step.explanation }))
              }
            />
          </div>
          <Explicacion
            paso={step}
            cambiar={(explanation) => cambiar(reemplazar(steps, indice, { ...step, explanation }))}
          />
        </article>
      ))}
    </section>
  )
}

function SeleccionEditor({
  juego,
  onChange,
  lectura,
}: Props & {
  juego: Extract<
    JuegoDraft,
    { templateId: 'match_pairs' | 'classify_blocks' | 'true_false' | 'decision_scenario' }
  >
}) {
  const { opciones, items } = juego.data
  const pareja = juego.templateId === 'match_pairs'
  const clasificacion = juego.templateId === 'classify_blocks'
  const binario = juego.templateId === 'true_false'
  const escenario = juego.templateId === 'decision_scenario'
  const nombreOpcion = pareja ? 'Pareja' : clasificacion ? 'Categoría' : 'Opción'
  const nombreItem = pareja
    ? 'Pieza'
    : clasificacion
      ? 'Tarjeta'
      : binario
        ? 'Afirmación'
        : 'Situación'
  const actualizar = (o: Elemento[], i: Item[]) =>
    onChange({ ...juego, data: { ...juego.data, opciones: o, items: i } })
  const editarItem = (indice: number, item: Item) =>
    actualizar(opciones, reemplazar(items, indice, item))
  const agregarOpcion = () => {
    const opcion = nuevoElemento()
    actualizar(
      [...opciones, opcion],
      items.map((i) => (escenario ? i : { ...i, opcionesIds: [...i.opcionesIds, opcion.id] })),
    )
  }
  const eliminarOpcion = (id: string) =>
    actualizar(
      opciones.filter((o) => o.id !== id),
      items.map((i) => ({
        ...i,
        opcionesIds: i.opcionesIds.filter((o) => o !== id),
        correctaId: i.correctaId === id ? '' : i.correctaId,
      })),
    )
  return (
    <div className="grid gap-5">
      <section className={panel} aria-label="Opciones del juego">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">
              {pareja
                ? 'Piezas del lado derecho'
                : clasificacion
                  ? 'Columnas de clasificación'
                  : 'Opciones de respuesta'}
            </h2>
            <p className="text-sm text-ds-text-secondary">
              {pareja
                ? 'Cada pieza del lado izquierdo debe tener una pareja distinta.'
                : clasificacion
                  ? 'Cada categoría debe tener al menos una tarjeta correcta.'
                  : escenario
                    ? 'Agrega las decisiones posibles y selecciónalas en cada situación.'
                    : 'Las afirmaciones usan estas opciones.'}
            </p>
          </div>
          {!lectura && !binario && (
            <Button
              variante="outline"
              disabled={opciones.length >= (pareja ? 8 : clasificacion || escenario ? 4 : 24)}
              onClick={agregarOpcion}
            >
              <Plus /> Agregar {nombreOpcion.toLowerCase()}
            </Button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {opciones.map((opcion, indice) => (
            <article
              key={opcion.id}
              className="grid min-w-0 gap-2 rounded-ds-control border border-ds-border bg-ds-bg p-3"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-ds-text-secondary">
                  {nombreOpcion} {indice + 1}
                </span>
                {!lectura && !binario && (
                  <Button
                    variante="outline"
                    className="h-11 w-11 p-0 text-ds-danger"
                    disabled={opciones.length <= 2}
                    aria-label={`Eliminar opción ${indice + 1}`}
                    onClick={() => eliminarOpcion(opcion.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </div>
              <Texto
                etiqueta={`${nombreOpcion} ${indice + 1}`}
                valor={opcion.texto}
                cambiar={(texto) =>
                  actualizar(reemplazar(opciones, indice, { ...opcion, texto }), items)
                }
              />
              {escenario && (
                <Texto
                  etiqueta={`Consecuencia de ${nombreOpcion.toLowerCase()} ${indice + 1}`}
                  valor={opcion.consecuencia ?? ''}
                  cambiar={(consecuencia) =>
                    actualizar(reemplazar(opciones, indice, { ...opcion, consecuencia }), items)
                  }
                  multilinea
                />
              )}
              <Icono
                elemento={opcion}
                cambiar={(e) => actualizar(reemplazar(opciones, indice, e), items)}
              />
              {pareja && (
                <ImagenPieza
                  elemento={opcion}
                  cambiar={(e) => actualizar(reemplazar(opciones, indice, e), items)}
                />
              )}
            </article>
          ))}
        </div>
        {binario && (
          <label className={campo}>
            Tiempo por afirmación (segundos, obligatorio)
            <input
              type="number"
              min={5}
              max={120}
              className={`${input} max-w-48`}
              placeholder="Sin límite"
              value={juego.data.segundos ?? ''}
              onChange={(e) =>
                onChange({
                  ...juego,
                  data: {
                    ...juego.data,
                    segundos: e.target.value ? Number(e.target.value) : undefined,
                  },
                })
              }
            />
          </label>
        )}
      </section>
      <section className="grid gap-3" aria-label="Elementos y soluciones">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {pareja
              ? 'Piezas y parejas correctas'
              : clasificacion
                ? 'Tarjetas y categorías correctas'
                : binario
                  ? 'Afirmaciones'
                  : 'Situaciones y decisiones'}
          </h2>
          {!lectura && (
            <Button
              variante="outline"
              disabled={items.length >= (pareja ? 8 : clasificacion ? 12 : binario ? 15 : 24)}
              onClick={() => actualizar(opciones, [...items, nuevoItem(opciones)])}
            >
              <Plus /> Agregar {nombreItem.toLowerCase()}
            </Button>
          )}
        </div>
        {items.map((item, indice) => (
          <article key={item.id} className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {nombreItem} {indice + 1}
              </h3>
              {!lectura && (
                <Acciones
                  indice={indice}
                  total={items.length}
                  etiqueta={`elemento ${indice + 1}`}
                  mover={(n) => actualizar(opciones, moverElemento(items, indice, n))}
                  eliminar={() =>
                    actualizar(
                      opciones,
                      items.filter((_, i) => i !== indice),
                    )
                  }
                />
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)]">
              <Texto
                etiqueta={`Texto de ${nombreItem.toLowerCase()} ${indice + 1}`}
                valor={item.texto}
                cambiar={(texto) => editarItem(indice, { ...item, texto })}
                multilinea={escenario}
              />
              <Icono
                elemento={item}
                cambiar={(e) => editarItem(indice, { ...item, ...e, icono: e.icono })}
              />
            </div>
            {pareja && (
              <ImagenPieza elemento={item} cambiar={(e) => editarItem(indice, { ...item, ...e })} />
            )}
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-semibold">
                {pareja
                  ? 'Pareja correcta'
                  : clasificacion
                    ? 'Categoría correcta'
                    : 'Respuesta correcta'}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {opciones.map((opcion, n) => {
                  const disponible = item.opcionesIds.includes(opcion.id)
                  const correcta = item.correctaId === opcion.id
                  const usada =
                    pareja &&
                    items.some((otro) => otro.id !== item.id && otro.correctaId === opcion.id)
                  return (
                    <div
                      key={opcion.id}
                      className={`grid gap-1 rounded-ds-control border p-2 ${correcta ? 'border-ds-accent bg-ds-accent-subtle' : 'border-ds-border bg-ds-bg'}`}
                    >
                      {escenario && (
                        <label className="flex min-h-9 items-center gap-2 text-xs text-ds-text-secondary">
                          <input
                            type="checkbox"
                            checked={disponible}
                            disabled={
                              (!disponible && item.opcionesIds.length >= 4) ||
                              (disponible && item.opcionesIds.length <= 2)
                            }
                            onChange={(e) =>
                              editarItem(indice, {
                                ...item,
                                opcionesIds: e.target.checked
                                  ? [...item.opcionesIds, opcion.id]
                                  : item.opcionesIds.filter((id) => id !== opcion.id),
                                correctaId: !e.target.checked && correcta ? '' : item.correctaId,
                              })
                            }
                          />{' '}
                          Incluir opción
                        </label>
                      )}
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 break-words text-sm">
                        <input
                          type="radio"
                          name={`correcta-${item.id}`}
                          checked={correcta}
                          disabled={(escenario && !disponible) || usada}
                          onChange={() =>
                            editarItem(indice, {
                              ...item,
                              correctaId: opcion.id,
                              opcionesIds: disponible
                                ? item.opcionesIds
                                : [...item.opcionesIds, opcion.id],
                            })
                          }
                        />
                        <span className="min-w-0 flex-1">
                          {opcion.texto || `${nombreOpcion} ${n + 1}`}
                        </span>
                        {correcta && <Check aria-hidden className="size-4 text-ds-accent" />}
                      </label>
                    </div>
                  )
                })}
              </div>
              {pareja && !lectura && item.correctaId && (
                <Button
                  variante="outline"
                  className="justify-self-start"
                  onClick={() => editarItem(indice, { ...item, correctaId: '' })}
                >
                  Quitar pareja correcta
                </Button>
              )}
            </fieldset>
            <Explicacion
              paso={item}
              cambiar={(explanation) => editarItem(indice, { ...item, explanation })}
            />
          </article>
        ))}
      </section>
    </div>
  )
}

export function JuegoEditor({ juego, onChange, lectura }: Props) {
  const maximo = puntajeMaximoJuego(juego)
  const minimo = juego.config.passingScore
  const invalido = minimo > maximo
  return (
    <fieldset disabled={lectura} className="grid min-w-0 gap-5">
      <section className={panel}>
        <div>
          <h2 className="font-semibold">{plantillasJuego[juego.templateId].titulo}</h2>
          <p className="text-sm text-ds-text-secondary">
            {plantillasJuego[juego.templateId].descripcion}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={campo}>
            Puntos por acierto
            <input
              type="number"
              min={0}
              max={1000000}
              step="0.01"
              className={input}
              value={juego.config.pointsPerHit}
              onChange={(e) =>
                onChange({
                  ...juego,
                  config: { ...juego.config, pointsPerHit: Number(e.target.value) },
                })
              }
            />
          </label>
          <label className={campo}>
            Puntaje mínimo
            <input
              type="number"
              min={0}
              max={1000000}
              step="0.01"
              className={input}
              value={juego.config.passingScore}
              aria-invalid={invalido || undefined}
              onChange={(e) =>
                onChange({
                  ...juego,
                  config: { ...juego.config, passingScore: Number(e.target.value) },
                })
              }
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ds-text-secondary">
          <span>
            Puntaje mínimo configurado <strong className="text-ds-text">{minimo}</strong>
          </span>
          <span>
            Puntaje máximo alcanzable <strong className="text-ds-text">{maximo}</strong>
          </span>
        </div>
        {invalido && (
          <div
            className="grid gap-2 rounded-ds-control border border-ds-danger/30 bg-ds-danger-bg p-3 text-sm text-ds-danger"
            role="status"
          >
            <p>
              El puntaje mínimo de {minimo} supera el máximo alcanzable de {maximo}. Ningún
              trabajador podría aprobar.
            </p>
            <p>
              Valor ajustado sugerido: <strong>{maximo}</strong>.
            </p>
            {!lectura && (
              <Button
                variante="outline"
                className="w-fit"
                onClick={() =>
                  onChange({ ...juego, config: { ...juego.config, passingScore: maximo } })
                }
              >
                Aplicar {maximo} puntos
              </Button>
            )}
          </div>
        )}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={juego.config.requireCompletion}
            onChange={(e) =>
              onChange({
                ...juego,
                config: { ...juego.config, requireCompletion: e.target.checked },
              })
            }
          />{' '}
          Exigir que se complete toda la actividad
        </label>
      </section>
      {juego.templateId === 'drag_drop_blocks' ? (
        <OrdenEditor juego={juego} onChange={onChange} lectura={lectura} />
      ) : juego.templateId === 'document_viewer' ? (
        <section className={panel} aria-label="Documento PDF">
          <Texto
            etiqueta="Título del documento"
            valor={juego.data.title}
            cambiar={(title) => onChange({ ...juego, data: { ...juego.data, title } })}
          />
          <Texto
            etiqueta="URL del PDF"
            valor={juego.assets[juego.data.documentAsset] ?? ''}
            cambiar={(url) =>
              onChange({ ...juego, assets: { ...juego.assets, [juego.data.documentAsset]: url } })
            }
          />
          <label className={campo}>
            Número de páginas
            <input
              type="number"
              min={1}
              max={10000}
              className={`${input} max-w-48`}
              value={juego.data.pages}
              onChange={(e) =>
                onChange({ ...juego, data: { ...juego.data, pages: Number(e.target.value) } })
              }
            />
          </label>
        </section>
      ) : (
        <SeleccionEditor juego={juego} onChange={onChange} lectura={lectura} />
      )}
    </fieldset>
  )
}
